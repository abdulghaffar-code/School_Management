"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./api-client";
import { useSession } from "./session";
export type Action = "view" | "create" | "edit" | "delete";
export interface Access {
  role: string;
  isCrossCampus: boolean;
  permissions: ({ moduleKey: string } & Record<Action, boolean>)[];
}
export function can(access: Access | undefined, module: string, action: Action = "view") {
  return !!access && (access.isCrossCampus || access.permissions.some((p) => p.moduleKey === module && p[action]));
}
export function useAccess() {
  const { user } = useSession();
  return useQuery({ queryKey: ["access", user?.id], queryFn: () => apiFetch<Access>("/auth/permissions"), enabled: !!user });
}

// Administrative pages are shared by staff roles; student/parent portals remain owner-scoped.
export function canVisit(access: Access | undefined, path: string): boolean {
  if (!access) return false;
  if (path === "/workspace") return true;
  if (path.startsWith("/super-admin")) {
    if (["student", "parent"].includes(access.role)) return false;
    const routes: [string, string[]][] = [
      ["/super-admin/settings/roles/new", ["settings", "settings.rolesAndPermissions"]],
      ["/super-admin/settings/roles", ["settings", "settings.rolesAndPermissions"]],
      ["/super-admin/settings/departments", ["settings", "settings.departments"]],
      ["/super-admin/settings/period", ["timetable", "timetable.academicSchedules"]],
      ["/super-admin/settings/subjects-fee", ["students", "students.academicStructure"]],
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
