"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Sélecteur de date harmonisé avec le reste de l'interface (bouton +
 * popover + grille de calendrier), en remplacement de l'input natif
 * type="date" dont le rendu dépend du navigateur.
 * Valeur au format "YYYY-MM-DD" (chaîne vide = aucune date).
 */

function toKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseKey(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function DatePicker({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
  size = "default",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  size?: "sm" | "default";
}) {
  const t = useTranslations();
  const locale = useLocale();
  const selected = parseKey(value);
  const [open, setOpen] = React.useState(false);
  const [viewMonth, setViewMonth] = React.useState<Date>(() => {
    const base = selected ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  React.useEffect(() => {
    if (open && selected) {
      setViewMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  }).format(viewMonth);

  const weekdays = React.useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: "short" });
    // Lundi = premier jour (2024-01-01 est un lundi).
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 1 + i)));
  }, [locale]);

  const days = React.useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // lundi = 0
    const start = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [viewMonth]);

  const todayKey = toKey(new Date());
  const display = selected
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(selected)
    : (placeholder ?? t("gaia.datePicker.placeholder"));

  function shiftMonth(delta: number) {
    setViewMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  }

  function pick(date: Date) {
    onChange(toKey(date));
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={size}
          aria-label={ariaLabel}
          className={cn("justify-start gap-2 font-normal", !selected && "text-muted-foreground", className)}
        >
          <CalendarDays className="size-4 shrink-0 opacity-60" aria-hidden="true" />
          <span className="truncate">{display}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3" align="start">
        <div className="mb-2 flex items-center justify-between">
          <Button type="button" variant="ghost" size="icon" className="size-7" onClick={() => shiftMonth(-1)} aria-label={t("gaia.datePicker.previousMonth")}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <p className="text-sm font-medium capitalize">{monthLabel}</p>
          <Button type="button" variant="ghost" size="icon" className="size-7" onClick={() => shiftMonth(1)} aria-label={t("gaia.datePicker.nextMonth")}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-muted-foreground">
          {weekdays.map((day) => (
            <span key={day} className="py-1 capitalize">{day}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {days.map((date) => {
            const key = toKey(date);
            const inMonth = date.getMonth() === viewMonth.getMonth();
            const isSelected = key === value;
            const isToday = key === todayKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => pick(date)}
                aria-label={key}
                aria-pressed={isSelected}
                className={cn(
                  "rounded-md py-1.5 text-xs transition-colors hover:bg-muted",
                  !inMonth && "text-muted-foreground/50",
                  isToday && !isSelected && "ring-1 ring-ring",
                  isSelected && "bg-primary font-medium text-primary-foreground hover:bg-primary/90",
                )}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between border-t pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            {t("gaia.datePicker.clear")}
          </Button>
          <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => pick(new Date())}>
            {t("gaia.datePicker.today")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
