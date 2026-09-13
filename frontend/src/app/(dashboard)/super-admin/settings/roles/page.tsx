"use client";

import { Fragment, useEffect, useState } from "react";
import { RoleDetails } from "@/components/features/role-details";
import { useAccess, can } from "@/lib/access";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useToast, Toast } from "@/components/ui/toast";
import { useRoles, useUpdateRolePermissions } from "@/lib/api/roles";
import { ApiError } from "@/lib/api-client";
import { SELF_SERVICE_NOTES } from "@/lib/permission-notes";
import type { Role, RolePermission } from "@/lib/types";

/** Splits a role's flat permission list into top-level modules and their
 * nested sub-features, grouped by parent — the API returns both in one
 * flat array (they're all just RolePermission rows), the grouping is
 * purely a display concern. */
function groupPermissions(permissions: RolePermission[]) {
  const parents = permissions.filter((p) => !p.parentModuleKey);
  const childrenByParent = new Map<string, RolePermission[]>();
  for (const perm of permissions) {
    if (!perm.parentModuleKey) continue;
    const list = childrenByParent.get(perm.parentModuleKey) ?? [];
    list.push(perm);
    childrenByParent.set(perm.parentModuleKey, list);
  }
  return { parents, childrenByParent };
}

export default function RolePermissionsPage() {
  const { data: fetchedRoles = [], isLoading, isError, refetch } = useRoles();
  const { data: access } = useAccess();
  const canEdit = can(access, "settings", "edit") && can(access, "settings.rolesAndPermissions", "edit");
  const [drafts, setDrafts] = useState<Record<string, Role>>({});
  const dirtyCount = Object.keys(drafts).length;
  const updatePermissions = useUpdateRolePermissions();
  const roles = fetchedRoles.map((role) => drafts[role.id] ?? role);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast, showToast, dismiss } = useToast();

  const togglePermission = (roleId: string, moduleId: string, field: "view" | "create" | "edit" | "delete") => {
    const role = roles.find((r) => r.id === roleId);
    if (!role || saving || !canEdit || role.isCrossCampus) return;
    setDrafts((prev) => ({ ...prev, [roleId]: { ...role, permissions: role.permissions.map((perm) => perm.module !== moduleId || perm.locked ? perm : { ...perm, [field]: !perm[field] }) } }));
  };
  const discardChanges = () => { setDrafts({}); refetch(); };
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirtyCount) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyCount]);

  const saveAll = async () => {
    setSaving(true);
    try {
      // Only PATCH roles whose permissions actually differ from what was
      // fetched — the backend bumps permissionsVersion (invalidating the
      // in-memory permission cache) on every save, so an unnecessary PATCH
      // isn't harmless, just wasted work.
      const changed = roles.filter((role) => {
        const original = fetchedRoles.find((r) => r.id === role.id);
        return original && JSON.stringify(original.permissions) !== JSON.stringify(role.permissions);
      });
      if (!changed.length) { setDrafts({}); return; }
      await updatePermissions.mutateAsync(changed.map((role) => ({ ...role, permissions: role.permissions.filter((permission) => {
        const previous = fetchedRoles.find((r) => r.id === role.id)?.permissions.find((p) => p.module === permission.module);
        return !permission.locked && JSON.stringify(previous) !== JSON.stringify(permission);
      }) })));
      setDrafts({});
      showToast("Permissions saved", "Role permissions have been updated across the institution.");
    } catch (err) {
      showToast("Something went wrong", `No roles were saved. ${err instanceof ApiError ? err.message : "Please try again."}`, "critical");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <SettingsTabs />
      <PageHeader
        breadcrumb="Settings > Role and Permissions"
        title="Role and Feature Assignment Hub"
        description="Define access control and grant feature permissions for administrative and academic roles across the institution."
        actions={
          can(access, "settings", "create") && can(access, "settings.rolesAndPermissions", "create") ? <Link href="/super-admin/settings/roles/new">
            <Button>
              <Icon name="user-plus" size={15} />
              Assign New Role
            </Button>
          </Link> : undefined
        }
      />

      <Card className="mb-6 flex items-start gap-3 border-brand-100 bg-brand-50 p-5">
        <Icon name="info" size={18} className="mt-0.5 shrink-0 text-brand-600" />
        <div>
          <p className="text-sm font-bold text-navy-900">Super Admin Role Inherits All Permissions</p>
          <p className="mt-1 text-sm text-brand-900/70">
            The Super Admin role is cross-campus and always has full access — its permission rows below are locked
            and cannot be changed. Locked rows on any role (marked with a lock icon) are enforced server-side.
          </p>
        </div>
      </Card>

      <Card>
        <p className="border-b border-border px-6 py-4 text-xs font-semibold uppercase tracking-wide text-muted">Roles</p>
        {isError ? <div className="p-6 text-critical">Unable to load roles. <Button variant="outline" onClick={() => refetch()}>Retry</Button></div> : isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading roles...</p>
        ) : (
          <div className="divide-y divide-border">
            {roles.map((role) => (
              <div key={role.id}>
                <button
                  type="button"
                  onClick={() => setExpanded(expanded === role.id ? null : role.id)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                      <Icon name="users" size={16} />
                    </span>
                    <span>
                      <span className="block text-base font-bold text-navy-900">{role.name}</span>
                      <span className="block text-xs text-muted">{role.userCount.toLocaleString()} users assigned</span>
                    </span>
                  </span>
                  <Icon name={expanded === role.id ? "chevron-up" : "chevron-down"} size={18} className="text-slate-400" />
                </button>

                {expanded === role.id && (
                  <div className="px-6 pb-6">
                    <RoleDetails role={role} roles={fetchedRoles} disabled={saving || !!drafts[role.id]} />
                    {!!drafts[role.id] && <p className="mb-3 text-sm text-info">Unsaved permissions. Save or discard before editing role details.</p>}
                    {role.permissions.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
                        {role.isCrossCampus ? "This role has full access to every module." : "No permission rows are configured for this role. It has no module access."}
                      </p>
                    ) : (
                      <Table>
                        <THead>
                          <tr>
                            <Th>Feature or Module</Th>
                            <Th className="text-center">View</Th>
                            <Th className="text-center">Create</Th>
                            <Th className="text-center">Edit</Th>
                            <Th className="text-center">Delete</Th>
                          </tr>
                        </THead>
                        <tbody>
                          {(() => {
                            const { parents, childrenByParent } = groupPermissions(role.permissions);
                            return parents.map((perm) => {
                              const children = childrenByParent.get(perm.module) ?? [];
                              const note = SELF_SERVICE_NOTES[perm.module];
                              return (
                                <Fragment key={perm.module}>
                                  <Tr>
                                    <Td className="align-top">
                                      <span className="flex items-center gap-2 font-semibold">
                                        {perm.label}
                                        {perm.locked && <Icon name="lock" size={12} className="text-slate-400" />}
                                      </span>
                                      <span className="block text-xs text-muted">{perm.description}</span>
                                      {note && <span className="mt-2 block text-xs italic text-muted">{note}</span>}
                                    </Td>
                                    {(["view", "create", "edit", "delete"] as const).map((field) => (
                                      <Td key={field} className="[&_label>span:last-child]:sr-only text-center align-top pt-4">
                                        <Toggle
                                          checked={perm[field]}
                                          label={`${perm.label}: ${field}`}
                                          onChange={() => togglePermission(role.id, perm.module, field)}
                                          disabled={saving || !canEdit || perm.locked || role.isCrossCampus || (perm.supportedActions && !perm.supportedActions.includes(field))}
                                        />
                                      </Td>
                                    ))}
                                  </Tr>
                                  {children.map((child) => (
                                    <Tr key={child.module} className="bg-slate-50/50">
                                      <Td className="py-3 pl-10 align-top">
                                        <span className="flex items-center gap-2 text-sm font-medium text-navy-900">
                                          {child.label}
                                          {child.locked && <Icon name="lock" size={12} className="text-slate-400" />}
                                        </span>
                                        <span className="block text-xs text-muted">{Object.entries(child.dependencies ?? {}).map(([action, dep]) => `${action} also requires ${role.permissions.find((p) => p.module === dep.moduleKey)?.label ?? dep.moduleKey}: ${dep.action}`).join("; ")}</span>
                                      </Td>
                                      {(["view", "create", "edit", "delete"] as const).map((field) => (
                                        <Td key={field} className="[&_label>span:last-child]:sr-only text-center align-top py-3">
                                          <Toggle
                                            checked={child[field]}
                                            label={`${child.label}: ${field}`}
                                            onChange={() => togglePermission(role.id, child.module, field)}
                                            disabled={saving || !canEdit || child.locked || role.isCrossCampus || (child.supportedActions && !child.supportedActions.includes(field))}
                                          />
                                        </Td>
                                      ))}
                                    </Tr>
                                  ))}
                                </Fragment>
                              );
                            });
                          })()}
                        </tbody>
                      </Table>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-border px-6 py-5">
          <Button variant="outline" onClick={discardChanges} disabled={saving}>
            Discard Changes
          </Button>
          <Button onClick={saveAll} disabled={saving || !canEdit || !dirtyCount || isError}>
            <Icon name="save" size={15} />
            {saving ? "Saving..." : "Save Role Permissions"}
          </Button>
        </div>
      </Card>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
