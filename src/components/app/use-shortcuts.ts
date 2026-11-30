"use client";

import * as React from "react";
import { eventMatchesCombo, parseCombo } from "@/shared/ui/shortcuts-domain";

/**
 * Module 10 - UX06 : gestionnaire central de raccourcis globaux.
 * Un seul écouteur keydown sur window dispatche vers les handlers
 * enregistrés. Les raccourcis sans modificateur (ex. "?") sont ignorés
 * quand l'utilisateur tape dans un champ ou l'éditeur.
 */

type Handler = (event: KeyboardEvent) => void;

interface Registration {
  combo: string;
  handler: Handler;
}

const registrations = new Set<Registration>();
let listening = false;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function onKeyDown(event: KeyboardEvent): void {
  for (const reg of registrations) {
    if (!eventMatchesCombo(event, reg.combo)) continue;
    const parsed = parseCombo(reg.combo);
    if (!parsed.mod && isTypingTarget(event.target)) continue;
    event.preventDefault();
    reg.handler(event);
    return;
  }
}

function ensureListener(): void {
  if (listening || typeof window === "undefined") return;
  window.addEventListener("keydown", onKeyDown);
  listening = true;
}

export function useGlobalShortcut(combo: string, handler: Handler): void {
  const handlerRef = React.useRef(handler);
  React.useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);
  React.useEffect(() => {
    ensureListener();
    const reg: Registration = { combo, handler: (e) => handlerRef.current(e) };
    registrations.add(reg);
    return () => {
      registrations.delete(reg);
    };
  }, [combo]);
}
