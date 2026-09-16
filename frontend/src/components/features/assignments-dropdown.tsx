"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { classLabel } from "@/lib/class-label";

/** One version's assignments, shaped for the dropdown. */
export interface VersionAssignmentGroups {
  groups: {
    section: { id: string; grade: string; section: string };
    slots: { id: string; day: string; periodLabel: string; start: string; end: string; subject: string; teacherName: string }[];
  }[];
  count: number;
}

/**
 * Professional dropdown menu for a period schedule version's assignments —
 * replaces the old expand-in-place "Assignments (N)" pill. A trigger
 * button opens an anchored panel listing every class with its assigned
 * slots (day, period, timing, subject, teacher); closes on outside click
 * or Escape. Multiple panels can't be open at once because the open state
 * lives here per component — callers render one per version card, and the
 * page toggles which card's panel is open via openId.
 */
export function AssignmentsDropdown({
  open,
  onOpenChange,
  assignments,
  label = "Assignments",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignments: VersionAssignmentGroups;
  label?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [nudgeLeft, setNudgeLeft] = useState(0);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  // Keep the panel inside the viewport: measure after opening and shift it
  // left if its right edge would overflow (panels are right-anchored).
  useEffect(() => {
    if (!open) {
      setNudgeLeft(0);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const panel = el.querySelector("[data-panel]") as HTMLElement | null;
    if (!panel) return;
    const overflow = panel.getBoundingClientRect().right - window.innerWidth + 8;
    setNudgeLeft(overflow > 0 ? overflow : 0);
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-sm transition-colors ${
          open ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white text-navy-900 hover:bg-slate-50"
        }`}
      >
        <Icon name="list-checks" size={13} className={open ? "text-brand-600" : "text-muted"} />
        {label}
        <Icon name="chevron-down" size={13} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          data-panel
          role="menu"
          style={{ transform: `translateX(-${nudgeLeft}px)` }}
          className="absolute right-0 z-40 mt-2 w-[380px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-border bg-slate-50 px-4 py-2.5">
            <p className="text-xs font-bold uppercase tracking-wide text-navy-900">Class Assignments</p>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">{assignments.count} assigned</span>
          </div>

          <div className="max-h-[320px] overflow-y-auto">
            {assignments.count === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No classes or teachers are assigned to this schedule yet. Assign them from the grid below.
              </p>
            ) : (
              assignments.groups.map(({ section, slots }) => (
                <div key={section.id} className="border-b border-border last:border-0">
                  <p className="bg-white px-4 pb-1 pt-3 text-xs font-bold text-navy-900">{classLabel(section.grade, section.section)}</p>
                  <table className="w-full text-left text-xs">
                    <tbody>
                      {slots.map((slot) => (
                        <tr key={slot.id} className="border-t border-dashed border-border">
                          <td className="px-4 py-1.5 text-muted">{slot.day.slice(0, 3)}</td>
                          <td className="py-1.5 pr-2 font-semibold text-navy-900">{slot.periodLabel}</td>
                          <td className="py-1.5 pr-2 text-[11px] text-muted">
                            {slot.start}–{slot.end}
                          </td>
                          <td className="py-1.5 pr-2 text-navy-900">{slot.subject}</td>
                          <td className="py-1.5 pr-4 text-navy-900">{slot.teacherName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
