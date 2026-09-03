/**
 * Canonical catalog of permission modules, seeded into PermissionModule.
 * Extending the system with a new protected area means adding a row here
 * (and re-seeding) — RolePermission rows reference this by `key`, so a
 * typo'd module name is a foreign-key violation instead of a silently
 * ignored no-op permission check.
 */
const PERMISSION_MODULES = [
  { key: "students", label: "Student Management", description: "Profiles, enrollments, transfers", lockedByDefault: false },
  { key: "teachers", label: "Teacher Management", description: "Staff profiles, employment, department allocation", lockedByDefault: false },
  { key: "fee", label: "Fee Management", description: "Student invoices, payments, and financial reporting", lockedByDefault: false },
  { key: "payroll", label: "Payroll", description: "Teacher salary assignment and disbursement", lockedByDefault: false },
  { key: "attendance", label: "Attendance", description: "Student and staff daily logs", lockedByDefault: false },
  { key: "messaging", label: "Messaging", description: "Internal comms, SMS/WhatsApp broadcasts", lockedByDefault: false },
  { key: "campuses", label: "Campus Management", description: "Campus configuration and switching", lockedByDefault: true },
  { key: "timetable", label: "Timetable", description: "Period schedules and class assignments", lockedByDefault: false },
  { key: "reports", label: "Reports", description: "Financial and attendance report exports", lockedByDefault: false },
  { key: "settings", label: "System Settings", description: "Global config, roles, permissions", lockedByDefault: true },
];

module.exports = { PERMISSION_MODULES };
