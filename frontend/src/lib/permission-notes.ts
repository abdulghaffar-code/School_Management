/** A short, muted note shown under a module's row on the Role & Permissions
 * grid for the handful of capabilities that are deliberately NOT governed
 * by any toggle — genuine self-service routes (a user viewing their own
 * fees/attendance/schedule/inbox), gated by identity, not role. Kept
 * intentionally tiny — this is not a place to redescribe what a module's
 * real toggles already do; see backend route comments (e.g.
 * students.routes.js's "/me") for why each of these is exempt. */
export const SELF_SERVICE_NOTES: Record<string, string> = {
  fee: "My Fees requires Fee Management View access. Records are restricted to the student or guardian.",
  attendance: "My Attendance requires Student Management View and Attendance View access. Records are restricted to the student or guardian.",
  timetable: "A teacher's or student's own \"My Weekly Schedule\" is always available to that person and isn't controlled by this grid.",
  messaging: "Reading one's own Inbox is always available to every user and isn't controlled by this grid.",
};
