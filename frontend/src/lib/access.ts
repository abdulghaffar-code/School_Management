"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./api-client";
import { useSession } from "./session";
export type Action = "view" | "create" | "edit" | "delete";
export interface Access {
  role: string;
  isCrossCampus: boolean;
  /** The session's active-campus selection, merged in by useAccess (the
   * /auth/permissions payload itself doesn't carry it). Null/undefined =
   * "All Campuses" mode for a cross-campus role. */
  campusId?: string | null;
  permissions: ({ moduleKey: string } & Record<Action, boolean>)[];
}
export function can(access: Access | undefined, module: string, action: Action = "view") {
  return !!access && (access.isCrossCampus || access.permissions.some((p) => p.moduleKey === module && p[action]));
}
export function useAccess() {
  const { user } = useSession();
  return useQuery({
    // campusId rides in the key so switching campuses (or clearing to All
    // Campuses) refetches immediately and every canVisit() consumer sees
    // the new mode without a reload.
    queryKey: ["access", user?.id, user?.campusId ?? null],
    queryFn: async () => {
      const access = await apiFetch<Access>("/auth/permissions");
      return { ...access, campusId: user?.campusId ?? null };
    },
    enabled: !!user,
  });
}

/** "All Campuses" mode — a cross-campus user with NO campus selected.
 * They only get the aggregate Dashboard, Campus management (so the first
 * campus can be created and picked from the Topbar switcher), and their
 * own profile settings. Every other module is campus data that doesn't
 * exist until a campus is picked from the Topbar switcher. Non-cross-campus
 * roles always have a home campus and are never in this mode. */
export function allCampusesMode(access: Access | undefined): boolean {
  return !!access && access.isCrossCampus && !access.campusId;
}

const ALL_CAMPUSES_ALLOWED_PATHS = ["/super-admin/dashboard", "/super-admin/campus", "/super-admin/settings/profile"];

// Administrative pages are shared by staff roles; student/parent portals remain owner-scoped.
export function canVisit(access: Access | undefined, path: string): boolean {
  if (!access) return false;
  if (path === "/workspace") return true;
  if (allCampusesMode(access) && !ALL_CAMPUSES_ALLOWED_PATHS.some((p) => path === p || path.startsWith(p + "/"))) {
    return false;
  }
  if (path.startsWith("/super-admin")) {
    if (["student", "parent"].includes(access.role)) return false;
    const routes: [string, string[]][] = [
      ["/super-admin/settings/roles/new", ["settings", "settings.rolesAndPermissions"]],
      ["/super-admin/settings/roles", ["settings", "settings.rolesAndPermissions"]],
      ["/super-admin/settings/departments", ["settings", "settings.departments"]],
      ["/super-admin/settings/period", ["timetable", "timetable.academicSchedules"]],
      ["/super-admin/settings/subjects-fee", ["students", "students.academicStructure"]],
      ["/super-admin/settings/trash", ["students", "students.academicStructure"]],
      ["/super-admin/settings/class-migration", ["students", "students.classSections"]],
      ["/super-admin/settings/holidays", ["attendance"]],
      ["/super-admin/settings/messaging", ["messaging", "settings.messageSetup"]],
      ["/super-admin/settings/profile", []],
      ["/super-admin/campus", ["campuses"]],
      ["/super-admin/classes", ["students", "students.classSections"]],
      ["/super-admin/students", ["students"]],
      ["/super-admin/teachers", ["teachers"]],
      ["/super-admin/attendance", ["attendance"]],
      ["/super-admin/fee", ["fee"]],
      ["/super-admin/salary", ["payroll"]],
      ["/super-admin/reports", ["reports"]],
      ["/super-admin/messages", []],
      ["/super-admin/notifications", []],
      ["/super-admin/dashboard", []],
    ];
    const rule = routes.find(([prefix]) => path === prefix || path.startsWith(prefix + "/"));
    if (!rule) return false;
    if (path.endsWith("/roles/new")) return rule[1].every((key) => can(access, key) && can(access, key, "create"));
    if (path === "/super-admin/dashboard" && !access.isCrossCampus) return false;
    return rule[1].every((key) => can(access, key));
  }
  if (!path.startsWith(`/${access.role}/`)) return false;
  const part = path.split("/")[2];
  if (["student", "parent"].includes(access.role) && ["attendance", "fees"].includes(part) && !can(access, "students")) return false;
  const permissionModule = ({ students: "students", classes: "students", attendance: "attendance", fees: "fee", fee: "fee", reports: "reports" } as Record<string, string>)[part];
  if (part === "salary" && access.role === "accountant") return can(access, "payroll");
  return !permissionModule || can(access, permissionModule);
}
