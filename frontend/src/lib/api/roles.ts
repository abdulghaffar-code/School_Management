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

export function useUpdateRolePermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    // Locked rows are dropped before sending — the backend rejects the
    // whole request if a locked module's row is present at all (that's
    // what makes "locked" a real, server-enforced guarantee rather than a
    // UI-only hint), so a locked permission never needs to round-trip.
    mutationFn: ({ roleId, permissions }: { roleId: string; permissions: RolePermission[] }) =>
      apiFetch<Role>(`/roles/${roleId}`, {
        method: "PATCH",
        body: { permissions: permissions.filter((p) => !p.locked).map((p) => ({ moduleKey: p.module, view: p.view, create: p.create, edit: p.edit, delete: p.delete })) },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["roles"] }),
  });
}
