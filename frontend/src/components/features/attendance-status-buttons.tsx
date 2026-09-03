"use client";

const statusOptions = ["Present", "Absent", "Late", "Leave"] as const;
export type AttendanceStatus = (typeof statusOptions)[number];

const API_STATUS: Record<AttendanceStatus, "PRESENT" | "ABSENT" | "LATE" | "LEAVE"> = {
  Present: "PRESENT",
  Absent: "ABSENT",
  Late: "LATE",
  Leave: "LEAVE",
};

export function toApiStatus(status: AttendanceStatus) {
  return API_STATUS[status];
}

export function fromApiStatus(status: string): AttendanceStatus {
  const found = statusOptions.find((s) => API_STATUS[s] === status);
  return found ?? "Present";
}

export const attendanceStatusToneClasses: Record<AttendanceStatus, string> = {
  Present: "bg-good-bg text-good border-good/30",
  Absent: "bg-critical-bg text-critical border-critical/30",
  Late: "bg-warning-bg text-warning border-warning/30",
  Leave: "bg-info-bg text-info border-info/30",
};

export function AttendanceStatusButtons({
  value,
  onChange,
  disabled = false,
}: {
  value: AttendanceStatus;
  onChange: (status: AttendanceStatus) => void;
  /** Read-only mode — e.g. a non-super-admin viewing a past date they're
   * not allowed to edit. Buttons still show the recorded status, just
   * can't be clicked. */
  disabled?: boolean;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1.5">
      {statusOptions.map((status) => (
        <button
          key={status}
          type="button"
          disabled={disabled}
          onClick={() => onChange(status)}
          className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
            value === status ? attendanceStatusToneClasses[status] : "border-border bg-white text-navy-900 hover:bg-slate-50"
          } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
        >
          {status}
        </button>
      ))}
    </div>
  );
}
