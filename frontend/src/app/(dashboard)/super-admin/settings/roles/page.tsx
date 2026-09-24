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
import { useRoles, useUpdateRoleModulePermissions } from "@/lib/api/roles";
import { ApiError } from "@/lib/api-client";
import { SELF_SERVICE_NOTES } from "@/lib/permission-notes";
import type { Role, RolePermission } from "@/lib/types";

const ACTION_FIELDS = ["view", "create", "edit", "delete"] as const;
type ActionField = (typeof ACTION_FIELDS)[number];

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

/** A section (parent module + sub-features) is identified by the role and
 * the parent module key. */
const sectionKey = (roleId: string, module: string) => `${roleId}::${module}`;

/** A row is individually changeable when it isn't locked and supports at
 * least one action. */
const hasEditableActions = (perm: RolePermission) =>
  !perm.locked && (!perm.supportedActions || perm.supportedActions.length > 0);

export default function RolePermissionsPage() {
  const { data: fetchedRoles = [], isLoading, isError, refetch } = useRoles();
  const { data: access } = useAccess();
  const canEdit = can(access, "settings", "edit") && can(access, "settings.rolesAndPermissions", "edit");
  // Per-section editing: when Edit is clicked on a module row, we snapshot
  // that section (the parent permission row plus its sub-feature rows) into
  // `drafts`. Toggles elsewhere on the page stay read-only, and saving
  // patches only this section's rows — other modules of the role are never
  // part of the request.
  const [drafts, setDrafts] = useState<Record<string, RolePermission[]>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const updateModulePermissions = useUpdateRoleModulePermissions();
  const roles: Role[] = fetchedRoles.map((role) => ({
    ...role,
    permissions: role.permissions.map((perm) => {
      const key = sectionKey(role.id, perm.parentModuleKey ?? perm.module);
      return drafts[key]?.find((d) => d.module === perm.module) ?? perm;
    }),
  }));
  const [expanded, setExpanded] = useState<string | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const isEditing = (roleId: string, module: string) => Boolean(drafts[sectionKey(roleId, module)]);

  const togglePermission = (roleId: string, moduleId: string, field: ActionField) => {
    const role = roles.find((r) => r.id === roleId);
    if (!role || savingKey) return;
    const perm = role.permissions.find((p) => p.module === moduleId);
    if (!perm) return;
    // Edits only land while the section containing this row is open.
    const key = sectionKey(roleId, perm.parentModuleKey ?? perm.module);
    if (!drafts[key]) return;
    setDrafts((prev) => ({
      ...prev,
      [key]: prev[key].map((d) => (d.module === moduleId && !d.locked ? { ...d, [field]: !d[field] } : d)),
    }));
  };

  const startEdit = (roleId: string, parent: RolePermission, children: RolePermission[]) => {
    setDrafts((prev) => ({ ...prev, [sectionKey(roleId, parent.module)]: [parent, ...children.map((c) => ({ ...c }))] }));
  };

  const cancelEdit = (key: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const saveSection = async (roleId: string, roleName: string, label: string, key: string) => {
    const role = fetchedRoles.find((r) => r.id === roleId);
    const rows = drafts[key];
    if (!role || !rows || savingKey) return;
    setSavingKey(key);
    try {
      await updateModulePermissions.mutateAsync({
        roleId,
        expectedVersion: role.permissionsVersion,
        permissions: rows.map(({ module, view, create, edit, delete: del }) => ({ module, view, create, edit, delete: del })),
      });
      cancelEdit(key);
      showToast("Permissions saved", `${label} updated for ${roleName}.`);
    } catch (err) {
      showToast("Something went wrong", `${label} was not saved. ${err instanceof ApiError ? err.message : "Please try again."}`, "critical");
    } finally {
      setSavingKey(null);
    }
  };

  // Warn before leaving with an unsaved section open — section drafts
  // live only in this component's state.
  const dirtyCount = Object.keys(drafts).length;
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirtyCount) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyCount]);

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
            and cannot be changed. Every module section carries its own Edit control: click Edit, adjust the
            View / Create / Edit / Delete toggles of that section (its sub-features included), then Save or Cancel
            for that section alone. Locked rows on any role (marked with a lock icon) are enforced server-side.
          </p>
        </div>
      </Card>

      <Card>
        <p className="border-b border-border px-6 py-4 text-xs font-semibold uppercase tracking-wide text-muted">Roles</p>
        {isError ? <div className="p-6 text-critical">Unable to load roles. <Button variant="outline" onClick={() => refetch()}>Retry</Button></div> : isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading roles...</p>
        ) : (
          <div className="divide-y divide-border">
            {roles.map((role) => {
              const roleEditing = Object.keys(drafts).some((k) => k.startsWith(`${role.id}::`));
              return (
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
                    <span className="flex items-center gap-2">
                      {roleEditing && <span className="rounded-full bg-info/10 px-2 py-0.5 text-xs font-semibold text-info">Unsaved</span>}
                      <Icon name={expanded === role.id ? "chevron-up" : "chevron-down"} size={18} className="text-slate-400" />
                    </span>
                  </button>

                  {expanded === role.id && (
                    <div className="px-6 pb-6">
                      <RoleDetails role={role} roles={fetchedRoles} disabled={savingKey !== null || roleEditing} />
                      {roleEditing && <p className="mb-3 text-sm text-info">One or more sections are being edited. Save or cancel each section before editing role details.</p>}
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
                                const key = sectionKey(role.id, perm.module);
                                const editing = Boolean(drafts[key]);
                                // A section is editable when the viewer has
                                // edit rights, the role isn't Super Admin,
                                // and the parent or any sub-feature still
                                // has a changeable action (a locked parent
                                // can hold unlocked sub-features).
                                const sectionEditable = canEdit && !role.isCrossCampus && [perm, ...children].some(hasEditableActions);
                                return (
                                  <Fragment key={perm.module}>
                                    <Tr className={editing ? "bg-brand-50/40" : undefined}>
                                      <Td className="align-top">
                                        <span className="flex items-center gap-2 font-semibold">
                                          {perm.label}
                                          {perm.locked && <Icon name="lock" size={12} className="text-slate-400" />}
                                        </span>
                                        <span className="block text-xs text-muted">{perm.description}</span>
                                        {note && <span className="mt-2 block text-xs italic text-muted">{note}</span>}
                                        {sectionEditable && !editing && (
                                          <button
                                            type="button"
                                            onClick={() => startEdit(role.id, perm, children)}
                                            disabled={savingKey !== null}
                                            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
                                          >
                                            <Icon name="pencil" size={12} />
                                            Edit
                                          </button>
                                        )}
                                        {editing && (
                                          <span className="mt-2 flex items-center gap-3">
                                            <button
                                              type="button"
                                              onClick={() => saveSection(role.id, role.name, perm.label, key)}
                                              disabled={savingKey !== null}
                                              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                              <Icon name="check" size={13} />
                                              Save
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => cancelEdit(key)}
                                              disabled={savingKey !== null}
                                              className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-critical disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                              <Icon name="close" size={13} />
                                              Cancel
                                            </button>
                                            {savingKey === key && <Icon name="loader" size={13} className="animate-spin text-brand-600" />}
                                          </span>
                                        )}
                                      </Td>
                                      {ACTION_FIELDS.map((field) => (
                                        <Td key={field} className="[&_label>span:last-child]:sr-only text-center align-top pt-4">
                                          <Toggle
                                            checked={perm[field]}
                                            label={`${perm.label}: ${field}`}
                                            onChange={() => togglePermission(role.id, perm.module, field)}
                                            disabled={!editing || savingKey !== null || perm.locked || role.isCrossCampus || (perm.supportedActions && !perm.supportedActions.includes(field))}
                                          />
                                        </Td>
                                      ))}
                                    </Tr>
                                    {children.map((child) => (
                                      <Tr key={child.module} className={editing ? "bg-brand-50/40" : "bg-slate-50/50"}>
                                        <Td className="py-3 pl-10 align-top">
                                          <span className="flex items-center gap-2 text-sm font-medium text-navy-900">
                                            {child.label}
                                            {child.locked && <Icon name="lock" size={12} className="text-slate-400" />}
                                          </span>
                                          <span className="block text-xs text-muted">{Object.entries(child.dependencies ?? {}).map(([action, dep]) => `${action} also requires ${role.permissions.find((p) => p.module === dep.moduleKey)?.label ?? dep.moduleKey}: ${dep.action}`).join("; ")}</span>
                                        </Td>
                                        {ACTION_FIELDS.map((field) => (
                                          <Td key={field} className="[&_label>span:last-child]:sr-only text-center align-top py-3">
                                            <Toggle
                                              checked={child[field]}
                                              label={`${child.label}: ${field}`}
                                              onChange={() => togglePermission(role.id, child.module, field)}
                                              disabled={!editing || savingKey !== null || child.locked || role.isCrossCampus || (child.supportedActions && !child.supportedActions.includes(field))}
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
              );
            })}
          </div>
        )}
      </Card>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
