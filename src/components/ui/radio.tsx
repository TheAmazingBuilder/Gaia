"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Bouton radio harmonisé avec le reste de l'interface, en remplacement
 * de l'input natif rendu par le navigateur/OS.
 * Bouton avec role="radio" ; le regroupement logique reste géré par
 * l'appelant (état partagé), comme avec les inputs natifs nommés.
 */
export function Radio({
  checked,
  onSelect,
  disabled,
  className,
  ...props
}: {
  checked: boolean;
  onSelect: () => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={props["aria-label"]}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full border border-input bg-background shadow-xs transition-colors outline-none",
        "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        checked && "border-primary",
        className,
      )}
    >
      {checked ? <span className="size-2 rounded-full bg-primary" aria-hidden="true" /> : null}
    </button>
  );
}
