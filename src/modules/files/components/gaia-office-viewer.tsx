"use client";

/**
 * Gaïa - aperçu des documents Office (Module 3, F11).
 *
 * .docx : conversion HTML via mammoth (chargé dynamiquement).
 * .xlsx/.xls/.ods : feuilles rendues en tableaux via SheetJS (@e965/xlsx,
 * fork publié sur npm - le paquet "xlsx" d'origine n'a plus de correctifs),
 * avec onglets quand le classeur contient plusieurs feuilles.
 * Les autres formats (pptx, doc binaire…) retombent sur le message
 * « pas d'aperçu » de FilePreview.
 */
import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  gaiaFileDownloadUrl,
  type GaiaFileDetailDTO,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

export type OfficeFormat = "docx" | "spreadsheet" | null;

export function officeFormatOf(file: GaiaFileDetailDTO): OfficeFormat {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "docx") return "docx";
  if (ext === "xlsx" || ext === "xls" || ext === "ods") return "spreadsheet";
  return null;
}

type SheetData = { name: string; html: string };

const MAX_OFFICE_BYTES = 10 * 1024 * 1024;

export function GaiaOfficeViewer({ file, t }: { file: GaiaFileDetailDTO; t: GaiaT }) {
  const format = officeFormatOf(file);
  const [html, setHtml] = React.useState<string | null>(null);
  const [sheets, setSheets] = React.useState<SheetData[] | null>(null);
  const [activeSheet, setActiveSheet] = React.useState(0);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    if (!format || file.size > MAX_OFFICE_BYTES) {
      setFailed(true);
      return;
    }
    (async () => {
      const response = await fetch(gaiaFileDownloadUrl(file.id));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      if (format === "docx") {
        const mammoth = (await import("mammoth")).default;
        const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
        if (!cancelled) setHtml(result.value);
      } else {
        const XLSX = await import("@e965/xlsx");
        const workbook = XLSX.read(buffer, { type: "array" });
        const parsed = workbook.SheetNames.map((name) => ({
          name,
          html: XLSX.utils.sheet_to_html(workbook.Sheets[name], { editable: false }),
        }));
        if (!cancelled) setSheets(parsed);
      }
    })().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [file.id, file.size, format]);

  if (failed) {
    return (
      <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
        {t("gaia.files.noPreview")}
      </div>
    );
  }

  if (format === "spreadsheet" && sheets) {
    const sheet = sheets[activeSheet];
    return (
      <div className="overflow-hidden rounded-md border bg-card">
        {sheets.length > 1 ? (
          <div className="flex flex-wrap gap-1 border-b px-2 py-1.5" role="tablist">
            {sheets.map((s, i) => (
              <button
                key={s.name}
                type="button"
                role="tab"
                aria-selected={i === activeSheet}
                onClick={() => setActiveSheet(i)}
                className={`rounded-md px-2.5 py-1 text-xs ${
                  i === activeSheet
                    ? "bg-brand-cyan/15 font-medium text-brand-cyan-deep dark:text-brand-cyan"
                    : "text-muted-foreground hover:bg-muted/50"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        ) : null}
        <div
          className="max-h-[480px] overflow-auto p-3 text-xs [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1"
          dangerouslySetInnerHTML={{ __html: sheet?.html ?? "" }}
        />
      </div>
    );
  }

  if (format === "docx" && html !== null) {
    return (
      <div
        className="max-h-[480px] overflow-auto rounded-md border bg-card p-5 text-sm leading-relaxed [&_a]:text-brand-cyan-deep [&_a]:underline dark:[&_a]:text-brand-cyan [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:mt-3 [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mb-2 [&_table]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_ul]:list-disc"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-md border p-4 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {t("gaia.files.loading")}
    </div>
  );
}
