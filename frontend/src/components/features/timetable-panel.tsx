import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { useWorkingDays } from "@/lib/api/timetable";
import type { WeeklyTimetableSlot } from "@/lib/types";

/** Renders a weekly schedule, grouped by day, from a set of timetable
 * slots. Pass `showTeacher` to display each slot's teacher (for a
 * student or class view) or `showClass` to display each slot's class
 * (for a teacher view) — both are already resolved server-side on the
 * slot itself, no separate lookup needed. */
export function TimetablePanel({
  slots,
  showTeacher,
  showClass,
  emptyMessage = "No periods have been scheduled yet.",
}: {
  slots: WeeklyTimetableSlot[];
  showTeacher?: boolean;
  showClass?: boolean;
  emptyMessage?: string;
}) {
  const { data: workingDays = [] } = useWorkingDays();

  if (slots.length === 0) {
    return <p className="mt-4 text-sm text-muted">{emptyMessage}</p>;
  }

  return (
    <div className="mt-4 space-y-4">
      {workingDays.map((day) => {
        const daySlots = slots.filter((slot) => slot.day === day).sort((a, b) => a.start.localeCompare(b.start));
        if (daySlots.length === 0) return null;

        return (
          <div key={day}>
            <p className="text-sm font-bold text-navy-900">{day}</p>
            <Card className="mt-2 divide-y divide-border">
              {daySlots.map((slot, index) => (
                <div key={index} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="flex items-center gap-3">
                    <span className="rounded-md bg-brand-50 px-2 py-1 text-xs font-bold text-brand-700">
                      {slot.periodLabel}
                    </span>
                    <span className="flex items-center gap-1.5 text-muted">
                      <Icon name="clock" size={13} />
                      {slot.start} to {slot.end}
                    </span>
                  </span>
                  <span className="font-semibold text-navy-900">{slot.subject}</span>
                  {showTeacher && <span className="text-muted">{slot.teacherName || "Unassigned"}</span>}
                  {showClass && <span className="text-muted">{slot.className || "Unassigned"}</span>}
                </div>
              ))}
            </Card>
          </div>
        );
      })}
    </div>
  );
}
