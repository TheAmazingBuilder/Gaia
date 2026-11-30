/**
 * Module 10 - UX02/UX03 : hors ligne et synchronisation.
 *
 * - File de mutations : les sauvegardes de notes qui échouent faute de
 *   réseau sont conservées dans IndexedDB (dernière version par note) et
 *   rejouées à la reconnexion, en « last-write-wins » (sans le garde
 *   expectedUpdatedAt, inadapté après une coupure).
 * - Persistance du cache React Query dans IndexedDB pour relire ses
 *   notes hors ligne (voir providers.tsx).
 */

const DB_NAME = "gaia-offline";
const STORE = "kv";
const PENDING_KEY = "pending-note-updates";
export const QUERY_CACHE_KEY = "query-cache";

export class OfflineQueuedError extends Error {
  constructor() {
    super("OFFLINE_QUEUED");
    this.name = "OfflineQueuedError";
  }
}

export interface PendingNoteUpdate {
  noteId: string;
  patch: Record<string, unknown>;
  queuedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Quota ou IndexedDB indisponible : le hors ligne est best-effort.
  }
}

const pendingListeners = new Set<(count: number) => void>();
let pendingCache: PendingNoteUpdate[] | null = null;

async function loadPending(): Promise<PendingNoteUpdate[]> {
  if (pendingCache) return pendingCache;
  pendingCache = (await idbGet<PendingNoteUpdate[]>(PENDING_KEY)) ?? [];
  return pendingCache;
}

async function savePending(list: PendingNoteUpdate[]): Promise<void> {
  pendingCache = list;
  await idbSet(PENDING_KEY, list);
  for (const listener of pendingListeners) listener(list.length);
}

export function subscribePending(listener: (count: number) => void): () => void {
  pendingListeners.add(listener);
  void loadPending().then((list) => listener(list.length));
  return () => {
    pendingListeners.delete(listener);
  };
}

export async function enqueueNoteUpdate(noteId: string, patch: Record<string, unknown>): Promise<void> {
  const list = await loadPending();
  const withoutCas = { ...patch };
  delete withoutCas.expectedUpdatedAt;
  const next = list.filter((item) => item.noteId !== noteId);
  next.push({ noteId, patch: withoutCas, queuedAt: new Date().toISOString() });
  await savePending(next);
}

export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  return error instanceof TypeError; // fetch rejette en TypeError hors ligne
}

/**
 * Rejoue les sauvegardes en attente. Retourne le nombre rejoué.
 * Les échecs réseau conservent l'entrée ; les autres erreurs (4xx)
 * la retirent pour ne pas boucler indéfiniment.
 */
export async function flushPendingUpdates(): Promise<number> {
  const list = await loadPending();
  if (list.length === 0) return 0;
  const { apiFetch, ApiClientError } = await import("@/lib/api-client");
  let flushed = 0;
  const remaining: PendingNoteUpdate[] = [];
  for (const item of list) {
    try {
      await apiFetch(`/api/gaia/notes/${item.noteId}`, {
        method: "PATCH",
        body: JSON.stringify(item.patch),
      });
      flushed += 1;
    } catch (error) {
      if (isNetworkError(error) && !(error instanceof ApiClientError)) {
        remaining.push(item);
      }
      // Erreur applicative : on abandonne l'entrée (donnée rejetée par le serveur).
    }
  }
  await savePending(remaining);
  return flushed;
}
