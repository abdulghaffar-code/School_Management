/**
 * Sub-feature permission catalog — the second, nested level under each
 * top-level PermissionModule (see PERMISSION_MODULES in ./permissionModules).
 * Each entry becomes its own PermissionModule row (via its own `key`,
 * pointing back at `parentModuleKey`) and is otherwise an ordinary module:
 * RolePermission rows against it go through the exact same table, upsert
 * path, `locked` column, and permission cache as a top-level module.
 *
 * Kept in a separate file from permissionModules.js on purpose — that file
 * is the stable, flat "10 modules" catalog referenced all over the codebase
 * (comments, docs, the `requirePermission(moduleKey, ...)` call sites); this
 * one is a structurally different, faster-moving list (each entry also
 * carries seeding instructions, see `fields` below) that grows as routes
 * gain finer-grained checks.
 *
 * `fields`: for each of view/create/edit/delete this sub-feature actually
 * uses, `{ from: <existing moduleKey>, action: <view|create|edit|delete> }`
 * names the already-seeded RolePermission value to copy at seed time. This
 * is usually the sub-feature's own parent module + the matching action
 * (e.g. students.classSections.view mirrors students.view) — but several
 * sub-features are enforced by (and so must mirror) a *different* module
 * than the one they're displayed under, because that's what actually gates
 * the underlying route today (e.g. "Contact Guardian" is displayed under
 * Students but its real enforcement point is the Messaging module's
 * send-message endpoint). Booleans with no entry in `fields` stay `false`
 * and unused — most sub-features are one bundled capability, not four
 * independent CRUD actions.
 */
const PERMISSION_SUB_FEATURES = [
  // --- students ---------------------------------------------------------
  {
    key: "students.classSections",
    label: "Classes and Sections, Class Roster",
    description: "Create, edit, archive, and view class sections and their student rosters.",
    parentModuleKey: "students",
    fields: {
      view: { from: "students", action: "view" },
      create: { from: "students", action: "create" },
      edit: { from: "students", action: "edit" },
      delete: { from: "students", action: "delete" },
    },
  },
  {
    key: "students.academicStructure",
    label: "Subject and Grade Setup",
    description: "Manage the grade and subject catalog that class sections and fee structures are built on.",
    parentModuleKey: "students",
    fields: {
      view: { from: "students", action: "view" },
      create: { from: "students", action: "create" },
      edit: { from: "students", action: "edit" },
    },
  },
  {
    key: "students.gradeFeeSetup",
    label: "Grade Fee Setup",
    description: "Set the fee-head structure for a grade — enforced as a Fee Management action, shown here for context.",
    parentModuleKey: "students",
    fields: { edit: { from: "fee", action: "edit" } },
  },
  {
    key: "students.migration",
    label: "Class Migration and Promotion",
    description: "Move students between class sections or campuses, individually or in bulk.",
    parentModuleKey: "students",
    fields: { edit: { from: "students", action: "edit" } },
  },
  {
    key: "students.contactGuardian",
    label: "Contact Guardian",
    description: "Send a direct message to a student's guardian from their profile — enforced as a Messaging action, shown here for context.",
    parentModuleKey: "students",
    fields: { view: { from: "messaging", action: "create" } },
  },

  // --- teachers -----------------------------------------------------------
  {
    key: "teachers.contactTeacher",
    label: "Contact Teacher",
    description: "Send a direct message to a teacher from their profile — enforced as a Messaging action, shown here for context.",
    parentModuleKey: "teachers",
    fields: { view: { from: "messaging", action: "create" } },
  },

  // --- fee ------------------------------------------------------------------
  {
    key: "fee.collectPayment",
    label: "Collect Fee Payment",
    description: "Record a fee payment against a student's account.",
    parentModuleKey: "fee",
    fields: { create: { from: "fee", action: "create" } },
  },
  {
    key: "fee.transactionManagement",
    label: "Fee Transaction Detail, Reverse Transaction",
    description: "View a transaction's full receipt detail and reverse it if needed.",
    parentModuleKey: "fee",
    fields: {
      view: { from: "fee", action: "view" },
      delete: { from: "fee", action: "delete" },
    },
  },
  {
    key: "fee.expenses",
    label: "Expense Ledger",
    description: "Record, view, and reverse institutional expenses.",
    parentModuleKey: "fee",
    fields: {
      view: { from: "fee", action: "view" },
      create: { from: "fee", action: "create" },
      delete: { from: "fee", action: "delete" },
    },
  },

  // --- payroll --------------------------------------------------------------
  {
    key: "payroll.assignSalary",
    label: "Assign Monthly Salary",
    description: "Set a teacher's base monthly salary — enforced as a Teacher Management action, shown here for context.",
    parentModuleKey: "payroll",
    fields: { edit: { from: "teachers", action: "edit" } },
  },
  {
    key: "payroll.paySalary",
    label: "Pay Teacher Salary",
    description: "Record a salary disbursement against a teacher's payroll record.",
    parentModuleKey: "payroll",
    fields: { create: { from: "payroll", action: "create" } },
  },
  {
    key: "payroll.salaryHistory",
    label: "Teacher Salary History",
    description: "View a teacher's full payroll ledger and base-rate change history.",
    parentModuleKey: "payroll",
    fields: { view: { from: "payroll", action: "view" } },
  },

  // --- attendance -------------------------------------------------------
  {
    key: "attendance.markStudents",
    label: "Mark Student Attendance",
    description: "Record daily attendance for a class of students.",
    parentModuleKey: "attendance",
    fields: { create: { from: "attendance", action: "create" } },
  },
  {
    key: "attendance.markTeachers",
    label: "Mark Teacher Attendance",
    description: "Record daily attendance for teaching staff.",
    parentModuleKey: "attendance",
    fields: { create: { from: "attendance", action: "create" } },
  },

  // --- timetable ----------------------------------------------------------
  {
    key: "timetable.academicSchedules",
    label: "Academic Schedules (working days, period versions)",
    description: "Configure the school's working days and period schedule versions.",
    parentModuleKey: "timetable",
    fields: {
      view: { from: "timetable", action: "view" },
      create: { from: "timetable", action: "create" },
      edit: { from: "timetable", action: "edit" },
    },
  },
  {
    key: "timetable.classAssignment",
    label: "Class Assignment Grid",
    description: "View and edit which teacher/subject is assigned to each period slot.",
    parentModuleKey: "timetable",
    fields: {
      view: { from: "timetable", action: "view" },
      edit: { from: "timetable", action: "edit" },
    },
  },

  // --- settings -----------------------------------------------------------
  {
    key: "settings.rolesAndPermissions",
    label: "Role and Permissions",
    description: "Create roles and configure what each role can access.",
    parentModuleKey: "settings",
    fields: {
      view: { from: "settings", action: "view" },
      create: { from: "settings", action: "create" },
      edit: { from: "settings", action: "edit" },
      delete: { from: "settings", action: "delete" },
    },
  },
  {
    key: "settings.departments",
    label: "Departments",
    description: "Manage the department catalog.",
    parentModuleKey: "settings",
    fields: {
      view: { from: "settings", action: "view" },
      create: { from: "settings", action: "create" },
      edit: { from: "settings", action: "edit" },
      delete: { from: "settings", action: "delete" },
    },
  },
  {
    key: "settings.messageSetup",
    label: "Message Setup",
    description: "Compose and review broadcast messages — enforced as a Messaging action, shown here for context.",
    parentModuleKey: "settings",
    fields: {
      view: { from: "messaging", action: "view" },
      create: { from: "messaging", action: "create" },
    },
  },
  {
    key: "settings.userAccounts",
    label: "User Account Management",
    description: "View every portal account and activate or suspend one.",
    parentModuleKey: "settings",
    fields: {
      view: { from: "settings", action: "view" },
      edit: { from: "settings", action: "edit" },
    },
  },
];

module.exports = { PERMISSION_SUB_FEATURES };
