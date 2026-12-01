"use client";

import * as React from "react";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Case à cocher harmonisée avec le reste de l'interface, en remplacement
 * de l'input natif dont la boîte est rendue par le navigateur/OS.
 * Bouton avec role="checkbox" : clavier (Espace/Entrée) et lecteurs
 * d'écran gérés nativement.
 */
export function Checkbox({
  checked,
  onCheckedChange,
  disabled,
  className,
  id,
  ...props
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      id={id}
      aria-checked={checked}
      aria-label={props["aria-label"]}
      data-testid={props["data-testid"]}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "peer flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input bg-background shadow-xs transition-colors outline-none",
        "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        checked && "border-primary bg-primary text-primary-foreground",
        className,
      )}
    >
      {checked ? <Check className="size-3.5" aria-hidden="true" /> : null}
    </button>
  );
}
