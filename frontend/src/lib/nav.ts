import type { RoleId } from "./types";

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export const roleLabels: Record<string, string> = {
  super_admin: "Super Admin",
  teacher: "Teacher",
  student: "Student",
  parent: "Parent",
  accountant: "Accountant",
};

export const roleHome: Record<string, string> = {
  super_admin: "/super-admin/dashboard",
  teacher: "/teacher/dashboard",
  student: "/student/dashboard",
  parent: "/parent/dashboard",
  accountant: "/accountant/dashboard",
};

const superAdminNav: NavItem[] = [
  { label: "Dashboard", href: "/super-admin/dashboard", icon: "grid" },
  { label: "Campus", href: "/super-admin/campus", icon: "building" },
  { label: "Classes", href: "/super-admin/classes", icon: "layers" },
  { label: "Students", href: "/super-admin/students", icon: "users" },
  { label: "Staff", href: "/super-admin/teachers", icon: "user-check" },
  { label: "Attendance", href: "/super-admin/attendance", icon: "calendar-check" },
  { label: "Fee Management", href: "/super-admin/fee", icon: "wallet" },
  { label: "Salary", href: "/super-admin/salary", icon: "landmark" },
  { label: "Messages", href: "/super-admin/messages", icon: "message-circle" },
];

const teacherNav: NavItem[] = [
  { label: "Dashboard", href: "/teacher/dashboard", icon: "grid" },
  { label: "My Classes", href: "/teacher/classes", icon: "layers" },
  { label: "Attendance", href: "/teacher/attendance", icon: "calendar-check" },
  { label: "Students", href: "/teacher/students", icon: "users" },
  { label: "My Salary", href: "/teacher/salary", icon: "landmark" },
  { label: "Schedule", href: "/teacher/schedule", icon: "clock" },
  { label: "Messages", href: "/teacher/messages", icon: "message-circle" },
];

const studentNav: NavItem[] = [
  { label: "Dashboard", href: "/student/dashboard", icon: "grid" },
  { label: "Attendance", href: "/student/attendance", icon: "calendar-check" },
  { label: "Fees", href: "/student/fees", icon: "wallet" },
  { label: "Schedule", href: "/student/schedule", icon: "clock" },
  { label: "Messages", href: "/student/messages", icon: "message-circle" },
];

const parentNav: NavItem[] = [
  { label: "Dashboard", href: "/parent/dashboard", icon: "grid" },
  { label: "Attendance", href: "/parent/attendance", icon: "calendar-check" },
  { label: "Fees", href: "/parent/fees", icon: "wallet" },
  { label: "Messages", href: "/parent/messages", icon: "message-circle" },
];

const accountantNav: NavItem[] = [
  { label: "Dashboard", href: "/accountant/dashboard", icon: "grid" },
  { label: "Fee Collection", href: "/accountant/fee", icon: "wallet" },
  { label: "Attendance", href: "/accountant/attendance", icon: "calendar-check" },
  { label: "Salary", href: "/accountant/salary", icon: "landmark" },
  { label: "Reports", href: "/accountant/reports", icon: "file-bar-chart" },
  { label: "Messages", href: "/accountant/messages", icon: "message-circle" },
];

export const navByRole: Record<string, NavItem[]> = {
  super_admin: superAdminNav,
  teacher: teacherNav,
  student: studentNav,
  parent: parentNav,
  accountant: accountantNav,
};

export function getNavForRole(role: RoleId): NavItem[] {
  return navByRole[role] ?? [];
}

const rolePathPrefixes: [string, RoleId][] = [
  ["/super-admin", "super_admin"],
  ["/teacher", "teacher"],
  ["/student", "student"],
  ["/parent", "parent"],
  ["/accountant", "accountant"],
];

/** Determines which role's shell should render based on the current URL, so a
 * direct link or refresh always shows the correct navigation regardless of the
 * demo session state. Falls back to null when the path is not role scoped. */
export function getRoleFromPath(pathname: string): RoleId | null {
  const match = rolePathPrefixes.find(([prefix]) => pathname.startsWith(prefix));
  return match ? match[1] : null;
}

/** The reverse of getRoleFromPath — the URL prefix a given role's pages
 * live under (e.g. for building a link to a shared page like
 * Notifications from within the Topbar, which doesn't know the current
 * route's exact page). */
export function getPathPrefixForRole(role: RoleId): string {
  return rolePathPrefixes.find(([, r]) => r === role)?.[0] ?? "/super-admin";
}

/** Shared staff destinations; access.ts decides which ones the caller may open. */
export const sharedStaffNav: NavItem[] = [
  ...superAdminNav,
  { label: "Periods and Schedules", href: "/super-admin/settings/period", icon: "clock" },
  { label: "Subjects and Fees", href: "/super-admin/settings/subjects-fee", icon: "layers" },
  { label: "Class Promotion", href: "/super-admin/settings/class-migration", icon: "layers" },
  { label: "Departments", href: "/super-admin/settings/departments", icon: "building" },
  { label: "Holidays", href: "/super-admin/settings/holidays", icon: "calendar-check" },
  { label: "Broadcast Messages", href: "/super-admin/settings/messaging", icon: "message-circle" },
  { label: "Roles and Permissions", href: "/super-admin/settings/roles", icon: "settings" },
];
