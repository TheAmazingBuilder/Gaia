"use client";

/**
 * Gaïa - dialogue d'import (Module 8) : Markdown, HTML, texte, ou ZIP
 * (vault Obsidian / export Notion). Les fichiers sont lus côté client pour
 * le contenu texte ; le ZIP part en multipart.
 */
import * as React from "react";
import { FileUp, Import } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useImportGaiaContent,
  useImportGaiaZip,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

export function ImportButton({ onOpenNote }: { onOpenNote: (noteId: string) => void }) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [status, setStatus] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const importContent = useImportGaiaContent();
  const importZip = useImportGaiaZip();
  const busy = importContent.isPending || importZip.isPending;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setStatus(null);
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith(".zip")) {
        const report = await importZip.mutateAsync(file);
        setStatus(
          `${report.imported.length} ${tr("gaia.import.importedNotes")}` +
            (report.skipped.length > 0 ? ` · ${report.skipped.length} ${tr("gaia.import.skippedFiles")}` : ""),
        );
        if (report.imported.length === 1) onOpenNote(report.imported[0].noteId);
      } else {
        const content = await file.text();
        const kind = lower.endsWith(".html") || lower.endsWith(".htm")
          ? "html"
          : lower.endsWith(".md") || lower.endsWith(".markdown")
            ? "markdown"
            : "text";
        const result = await importContent.mutateAsync({
          kind,
          content,
          title: file.name.replace(/\.[^.]+$/, ""),
        });
        setStatus(`${tr("gaia.import.importedNotes")}: ${result.title}`);
        onOpenNote(result.noteId);
      }
    } catch {
      setError(tr("gaia.import.error"));
    }
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Import className="size-4" aria-hidden="true" />
        {tr("gaia.import.button")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("gaia.import.title")}</DialogTitle>
            <DialogDescription>{tr("gaia.import.hint")}</DialogDescription>
          </DialogHeader>
          <input
            ref={fileRef}
            type="file"
            accept=".md,.markdown,.html,.htm,.txt,.zip"
            disabled={busy}
            hidden
            onChange={(event) => {
              setFileName(event.target.files?.[0]?.name ?? null);
              void handleFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              <FileUp className="size-4" aria-hidden="true" />
              {tr("gaia.import.chooseFile")}
            </Button>
            {fileName ? <span className="truncate text-sm text-muted-foreground">{fileName}</span> : null}
          </div>
          {busy ? <p className="text-sm text-muted-foreground">{tr("gaia.import.working")}</p> : null}
          {status ? <p className="text-sm">{status}</p> : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
