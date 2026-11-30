"use client";

/**
 * Autosave de l'éditeur (LOT D2) — extrait de gaia-editor.tsx, comportement
 * inchangé : debounce 900 ms, sauvegardes sérialisées (un flush pendant une
 * requête en vol attend puis persiste le dernier brouillon), suivi de
 * révision pour ne jamais écraser une frappe plus récente, CAS serveur via
 * expectedUpdatedAt, conflit multi-sessions remonté via onConflict (LOT C2).
 */
import * as React from "react";
import { OfflineQueuedError } from "@/lib/offline-sync";
import type { useTranslations } from "next-intl";
import { ApiClientError } from "@/lib/api-client";
import type { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useUpdateGaiaNote,
} from "@/modules/editor/components/gaia-shared";
import type { DraftState } from "@/modules/editor/domain/editor-helpers";
import type { SaveStatus } from "@/modules/editor/components/gaia-editor";

export interface UseNoteAutosaveParams {
  noteId: string;
  draftRef: React.RefObject<DraftState | null>;
  updateNote: ReturnType<typeof useUpdateGaiaNote>;
  toast: ReturnType<typeof useToast>["toast"];
  t: ReturnType<typeof useTranslations>;
  setStatus: (status: SaveStatus) => void;
  setSavedAt: (savedAt: string | null) => void;
  onConflict: () => void;
  /** Module 7 : false = accès lecture seule, aucune sauvegarde. */
  enabled?: boolean;
}

export function useNoteAutosave({
  noteId,
  draftRef,
  updateNote,
  toast,
  t,
  setStatus,
  setSavedAt,
  onConflict,
  enabled = true,
}: UseNoteAutosaveParams) {
  const dirtyRef = React.useRef(false);
  const draftRevisionRef = React.useRef(0);
  const saveInFlightRef = React.useRef<Promise<void> | null>(null);
  const saveErrorRef = React.useRef(false);
  const saveTimerRef = React.useRef<number | null>(null);
  const lastAdoptedUpdatedAtRef = React.useRef<string | null>(null);

  const flushSave = React.useCallback(async () => {
    if (!enabled) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    // Serialize autosaves. A timer or unmount flush that fires while a request
    // is active waits for it, then persists the latest draft if it changed.
    const pending = saveInFlightRef.current;
    if (pending) {
      await pending;
      if (dirtyRef.current && !saveErrorRef.current) {
        await flushSaveRef.current();
      }
      return;
    }

    const current = draftRef.current;
    if (!current || !dirtyRef.current) return;

    const revision = draftRevisionRef.current;
    setStatus("saving");
    const saveHolder: { promise: Promise<void> | null } = { promise: null };
    saveHolder.promise = (async () => {
      try {
        const res = await updateNote.mutateAsync({
          noteId,
          patch: {
            title: current.title,
            icon: current.icon,
            folderId: current.folderId,
            tagIds: current.tagIds,
            favorite: current.favorite,
            blocks: current.blocks,
            cover: current.cover,
            wordGoal: current.wordGoal,
            properties: current.properties,
            expectedUpdatedAt: lastAdoptedUpdatedAtRef.current ?? undefined,
          },
        });
        lastAdoptedUpdatedAtRef.current = res.note.updatedAt;
        setSavedAt(res.note.updatedAt);
        if (res.syncPropagationFailed) {
          toast({
            title: t("gaia.editor.syncPendingTitle"),
            description: t("gaia.editor.syncFailureDescription"),
          });
        } else if (res.syncPropagationPendingNoteIds?.length) {
          toast({
            title: t("gaia.editor.syncPendingTitle"),
            description: t("gaia.editor.syncPendingDescription", {
              count: res.syncPropagationPendingNoteIds.length,
            }),
          });
        }
        if (draftRevisionRef.current === revision) {
          dirtyRef.current = false;
          saveErrorRef.current = false;
          setStatus("saved");
        } else {
          // The server accepted an older snapshot while the user kept typing.
          // Keep the newer local revision dirty so it is never discarded.
          dirtyRef.current = true;
          setStatus("dirty");
        }
      } catch (err) {
        dirtyRef.current = true;
        saveErrorRef.current = true;
        setStatus("error");
        if (err instanceof OfflineQueuedError) {
          // UX03 : sauvegarde mise en file locale, rejouée à la reconnexion.
          saveErrorRef.current = false;
          setStatus("dirty");
        } else if (err instanceof ApiClientError && err.code === "NOTE_EDIT_CONFLICT") {
          // Conflit multi-sessions (LOT C2) : le brouillon local est conservé,
          // l'utilisateur choisit via le bandeau (recharger ou écraser).
          onConflict();
        } else {
          toast({ variant: "destructive", title: gaiaErrorMessage(err) });
        }
      } finally {
        if (saveInFlightRef.current === saveHolder.promise) {
          saveInFlightRef.current = null;
        }
      }
    })();
    saveInFlightRef.current = saveHolder.promise;
    await saveHolder.promise;

    if (dirtyRef.current && !saveErrorRef.current) {
      await flushSaveRef.current();
    }
  }, [noteId, toast, updateNote, draftRef, setStatus, setSavedAt, t, onConflict]);

  // UX03 : au retour de la connexion, tenter de sauvegarder le brouillon.
  React.useEffect(() => {
    const onOnline = () => {
      if (dirtyRef.current) void flushSaveRef.current();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const flushSaveRef = React.useRef(flushSave);
  React.useEffect(() => {
    flushSaveRef.current = flushSave;
  });

  const scheduleSave = React.useCallback(() => {
    if (!enabled) return;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => void flushSaveRef.current(), 900);
  }, []);

  return {
    flushSave,
    flushSaveRef,
    scheduleSave,
    dirtyRef,
    draftRevisionRef,
    saveErrorRef,
    saveTimerRef,
    lastAdoptedUpdatedAtRef,
  };
}
