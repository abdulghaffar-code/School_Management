"use client";

import { useState } from "react";

export type ViewMode = "grid" | "rows";

/** Boxes-vs-rows toggles remember the user's last choice per page via
 * localStorage, so a refresh keeps whichever view they left the page in.
 * The first paint uses the default (matching the server render), then
 * adopts the saved choice with the documented "adjust state during
 * render" pattern — no effect, no hydration mismatch. Writes happen at
 * toggle time. */
export function usePersistentViewMode(storageKey: string, initial: ViewMode = "grid") {
  const [view, setView] = useState<ViewMode>(initial);
  const [adopted, setAdopted] = useState(false);
  if (!adopted) {
    setAdopted(true);
    try {
      const saved = typeof window === "undefined" ? null : window.localStorage.getItem(`view-mode:${storageKey}`);
      if (saved === "grid" || saved === "rows") setView(saved);
    } catch {
      // storage unavailable (private mode etc.) — keep the default
    }
  }
  const setViewMode = (next: ViewMode) => {
    setView(next);
    try {
      window.localStorage.setItem(`view-mode:${storageKey}`, next);
    } catch {
      // ignore quota/unavailable storage — the in-memory choice still works
    }
  };
  return [view, setViewMode] as const;
}
