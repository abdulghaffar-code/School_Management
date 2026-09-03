"use client";

import { Fragment, useEffect, useState } from "react";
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
  const { data: fetchedRoles = [], isLoading } = useRoles();
  const updatePermissions = useUpdateRolePermissions();
  const [roles, setRoles] = useState<Role[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast, showToast, dismiss } = useToast();

  // Seed local editable state once the real roles arrive — a plain
  // assignment (not a merge) each time the query refetches, so a save
  // elsewhere in the app is reflected here on next load.
  useEffect(() => {
    if (fetchedRoles.length > 0) setRoles(fetchedRoles);
  }, [fetchedRoles]);

  const togglePermission = (roleId: string, moduleId: string, field: "view" | "create" | "edit" | "delete") => {
    setRoles((prev) =>
      prev.map((role) =>
        role.id !== roleId
          ? role
          : {
              ...role,
              permissions: role.permissions.map((perm) =>
                perm.module !== moduleId || perm.locked ? perm : { ...perm, [field]: !perm[field] },
              ),
            },
      ),
    );
  };

  const discardChanges = () => setRoles(fetchedRoles);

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
      for (const role of changed) {
        await updatePermissions.mutateAsync({ roleId: role.id, permissions: role.permissions });
      }
      showToast("Permissions saved", "Role permissions have been updated across the institution.");
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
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
          <Link href="/super-admin/settings/roles/new">
            <Button>
              <Icon name="user-plus" size={15} />
              Assign New Role
            </Button>
          </Link>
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
        {isLoading ? (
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
                    {role.permissions.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
                        This is a cross-campus role — it always has full access to every module, so there is nothing to configure here.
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
                                      <Td key={field} className="text-center align-top pt-4">
                                        <Toggle
                                          checked={perm[field]}
                                          onChange={() => togglePermission(role.id, perm.module, field)}
                                          disabled={perm.locked}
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
                                      </Td>
                                      {(["view", "create", "edit", "delete"] as const).map((field) => (
                                        <Td key={field} className="text-center align-top py-3">
                                          <Toggle
                                            checked={child[field]}
                                            onChange={() => togglePermission(role.id, child.module, field)}
                                            disabled={child.locked}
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
          <Button onClick={saveAll} disabled={saving}>
            <Icon name="save" size={15} />
            {saving ? "Saving..." : "Save Role Permissions"}
          </Button>
        </div>
      </Card>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
