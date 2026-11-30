"use client";

/**
 * Gaïa — suivi des habitudes (Module 6, P08).
 *
 * Chaque habitude affiche les 7 derniers jours (cochables) et ses
 * séries courante/meilleure, calculées côté serveur.
 */
import * as React from "react";
import { Flame, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaHabit,
  useDeleteGaiaHabit,
  useGaiaHabits,
  useSetGaiaHabitCheck,
  type GaiaT,
  GaiaEmptyState,
} from "@/modules/editor/components/gaia-shared";

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function lastSevenDays(): { key: string; label: string; isToday: boolean }[] {
  const today = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - i));
    return {
      key: dateKey(date),
      label: date.toLocaleDateString(undefined, { weekday: "narrow" }),
      isToday: i === 6,
    };
  });
}

export function HabitsPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const habitsQuery = useGaiaHabits();
  const createHabit = useCreateGaiaHabit();
  const deleteHabit = useDeleteGaiaHabit();
  const setCheck = useSetGaiaHabitCheck();
  const [name, setName] = React.useState("");
  const [icon, setIcon] = React.useState("");
  const days = lastSevenDays();
  const habits = habitsQuery.data?.habits ?? [];
  const onError = (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) });

  const submitCreate = () => {
    if (name.trim() === "") return;
    void createHabit
      .mutateAsync({ name: name.trim(), icon: icon.trim() === "" ? null : icon.trim() })
      .then(() => {
        setName("");
        setIcon("");
      }, onError);
  };

  return (
    <div data-testid="gaia-habits-panel" className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
        <Input
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
          placeholder="🔥"
          aria-label={tr("gaia.habits.icon")}
          className="w-16"
          maxLength={16}
        />
        <div className="min-w-48 flex-1">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
            }}
            placeholder={tr("gaia.habits.newPlaceholder")}
            aria-label={tr("gaia.habits.newPlaceholder")}
          />
        </div>
        <Button type="button" size="sm" onClick={submitCreate} disabled={name.trim() === ""}>
          <Plus className="size-4" aria-hidden="true" /> {tr("gaia.habits.add")}
        </Button>
      </div>

      {habitsQuery.isLoading ? (
        <p className="py-8 text-sm text-muted-foreground">{tr("gaia.habits.loading")}</p>
      ) : habits.length === 0 ? (
        <GaiaEmptyState
          icon={<Flame className="size-8" aria-hidden="true" />}
          title={tr("gaia.habits.emptyTitle")}
          body={tr("gaia.habits.emptyBody")}
        />
      ) : (
        <div className="space-y-2">
          {habits.map((habit) => (
            <div key={habit.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
              <span className="text-lg leading-none" aria-hidden="true">
                {habit.icon ?? "🔥"}
              </span>
              <div className="min-w-32 flex-1">
                <p className="text-sm font-medium">{habit.name}</p>
                <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Flame className="size-3.5 text-brand-coral" aria-hidden="true" />
                  {tr("gaia.habits.streak")
                    .replace("{current}", String(habit.currentStreak))
                    .replace("{best}", String(habit.bestStreak))}
                </p>
              </div>
              <div className="flex gap-1">
                {days.map((day) => {
                  const checked = habit.checkedDates.includes(day.key);
                  return (
                    <button
                      key={day.key}
                      type="button"
                      aria-label={`${habit.name} — ${day.key}`}
                      aria-pressed={checked}
                      onClick={() =>
                        void setCheck
                          .mutateAsync({ habitId: habit.id, date: day.key, checked: !checked })
                          .catch(onError)
                      }
                      className={`flex size-9 flex-col items-center justify-center rounded-md border text-[10px] ${
                        checked
                          ? "border-brand-coral/50 bg-brand-coral/15 text-brand-coral-deep dark:text-brand-coral"
                          : "border-border bg-muted/40 text-muted-foreground"
                      } ${day.isToday ? "ring-1 ring-brand-cyan/60" : ""}`}
                    >
                      {day.label}
                      <span aria-hidden="true">{checked ? "✓" : "·"}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                aria-label={tr("gaia.habits.delete")}
                onClick={() => void deleteHabit.mutateAsync(habit.id).catch(onError)}
                className="rounded-md p-1 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
