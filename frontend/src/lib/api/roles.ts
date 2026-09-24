import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { Role, RolePermission } from "../types";

async function fetchRoles(): Promise<Role[]> {
  return apiFetch<Role[]>("/roles");
}

export function useRoles() {
  return useQuery({ queryKey: ["roles"], queryFn: fetchRoles });
}

export interface PermissionModule {
  key: string;
  label: string;
  description: string;
  /** Null for a top-level module; set to the parent's key for a nested
   * sub-feature (see RolePermission.parentModuleKey in ../types). */
  parentModuleKey: string | null;
  supportedActions?: RolePermission["supportedActions"];
  dependencies?: RolePermission["dependencies"];
}

/** The real permission-module catalog — backs the "Assign New Role"
 * wizard's permission grid, independent of any one role's current values. */
export function usePermissionModules() {
  return useQuery({ queryKey: ["roles", "permission-modules"], queryFn: () => apiFetch<PermissionModule[]>("/roles/permission-modules") });
}

export interface CreateRoleInput {
  name: string;
  shortCode: string;
  description: string;
  departmentId?: string;
  reportsToRoleId?: string;
  permissions: { moduleKey: string; view: boolean; create: boolean; edit: boolean; delete: boolean }[];
}

export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRoleInput) => apiFetch<Role>("/roles", { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["roles"] }),
  });
}

/** Save one module section (a parent module row plus any sub-feature
 * rows) for one role — partial update, the backend upserts only the rows
 * sent. Used by the per-section Edit control on the roles page so a
 * section can be saved without touching other modules of the role. */
export function useUpdateRoleModulePermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { roleId: string; expectedVersion: number; permissions: Pick<RolePermission, "module" | "view" | "create" | "edit" | "delete">[] }) => apiFetch<Role[]>("/roles/permissions/batch", {
      method: "PATCH",
      body: { roles: [{ roleId: input.roleId, expectedVersion: input.expectedVersion, permissions: input.permissions.map((p) => ({ moduleKey: p.module, view: p.view, create: p.create, edit: p.edit, delete: p.delete })) }] },
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["roles"] }); queryClient.invalidateQueries({ queryKey: ["access"] }); },
  });
}

export function useUpdateRolePermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (roles: Role[]) => apiFetch<Role[]>("/roles/permissions/batch", {
      method: "PATCH",
      body: { roles: roles.map((role) => ({ roleId: role.id, expectedVersion: role.permissionsVersion, permissions: role.permissions.filter((p) => !p.locked).map((p) => ({ moduleKey: p.module, view: p.view, create: p.create, edit: p.edit, delete: p.delete })) })) },
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["roles"] }); queryClient.invalidateQueries({ queryKey: ["access"] }); },
  });
}
