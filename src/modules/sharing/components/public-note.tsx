/**
 * Module 7 - rendu serveur d'une note publique/partagée par lien (lecture).
 * Rendu simple et sûr des blocs (aucun HTML brut : le texte est échappé par
 * React ; seules les images https externes sont affichées).
 */
import * as React from "react";
import type { GaiaBlock } from "@/modules/editor/domain/block-schema";
import { Checkbox } from "@/components/ui/checkbox";

function BlockView({ block }: { block: GaiaBlock }) {
  switch (block.type) {
    case "h1":
      return <h1 className="mt-6 text-3xl font-bold">{block.text}</h1>;
    case "h2":
      return <h2 className="mt-5 text-2xl font-semibold">{block.text}</h2>;
    case "h3":
      return <h3 className="mt-4 text-xl font-semibold">{block.text}</h3>;
    case "bullet":
      return (
        <li className="ml-6 list-disc">
          {block.text}
          {block.children?.map((child) => <BlockView key={child.id} block={child} />)}
        </li>
      );
    case "numbered":
      return <li className="ml-6 list-decimal">{block.text}</li>;
    case "todo":
      return (
        <p className="flex items-center gap-2">
          <Checkbox checked={Boolean(block.checked)} onCheckedChange={() => {}} disabled className="size-3.5 disabled:opacity-100" />
          <span className={block.checked ? "line-through opacity-60" : ""}>{block.text}</span>
        </p>
      );
    case "quote":
      return (
        <blockquote className="border-l-4 border-muted pl-4 italic text-muted-foreground">
          {block.text}
        </blockquote>
      );
    case "callout":
      return <div className="rounded-lg bg-muted/60 p-3">{block.text}</div>;
    case "code":
      return (
        <pre className="overflow-auto rounded-lg bg-muted p-3 text-sm">
          <code>{block.text}</code>
        </pre>
      );
    case "divider":
      return <hr className="my-4" />;
    case "image":
      return block.src && /^https:\/\//.test(block.src) ? (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.src} alt={block.alt ?? ""} className="rounded-lg" />
          {block.caption ? <figcaption className="text-sm text-muted-foreground">{block.caption}</figcaption> : null}
        </figure>
      ) : null;
    case "table":
      return (
        <div className="overflow-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>
              {(block.rows ?? []).map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) =>
                    rowIndex === 0 ? (
                      <th key={cellIndex} className="border px-2 py-1 text-left font-semibold">{cell}</th>
                    ) : (
                      <td key={cellIndex} className="border px-2 py-1">{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "toggle":
      return (
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer font-medium">{block.text}</summary>
          <div className="mt-2 space-y-2">
            {block.children?.map((child) => <BlockView key={child.id} block={child} />)}
          </div>
        </details>
      );
    case "embed":
      return block.src && /^https:\/\//.test(block.src) ? (
        <p>
          <a href={block.src} className="underline" target="_blank" rel="noreferrer">
            {block.text || block.src}
          </a>
        </p>
      ) : null;
    default:
      return block.text ? <p className="whitespace-pre-wrap">{block.text}</p> : null;
  }
}

export function PublicNoteView({ title, blocks }: { title: string; blocks: GaiaBlock[] }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-4xl font-bold">{title || "Untitled"}</h1>
      <div className="space-y-3">
        {blocks.map((block) => (
          <BlockView key={block.id} block={block} />
        ))}
      </div>
      <footer className="mt-10 border-t pt-4 text-sm text-muted-foreground">Shared with Gaïa</footer>
    </main>
  );
}
