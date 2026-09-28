"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { useAccess, can } from "@/lib/access";
import { useDepartments } from "@/lib/api/departments";
import { AddLoginAccountModal } from "@/components/features/add-login-account-modal";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Field, Select, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import type { Role } from "@/lib/types";

export function RoleDetails({ role, roles, disabled, onAccountCreated }: { role: Role; roles: Role[]; disabled: boolean; onAccountCreated?: () => void }) {
  const [mode, setMode] = useState<"edit" | "delete" | "users" | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description);
  const [departmentId, setDepartmentId] = useState(role.departmentId ?? "");
  const [reportsToRoleId, setReportsToRoleId] = useState(role.reportsToRoleId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const { data: access } = useAccess();
  const { data: departments = [] } = useDepartments();
  const users = useQuery({ queryKey: ["role-users", role.id, page], enabled: mode === "users", queryFn: () => apiFetch<{ id: string; email: string; status: string }[]>(`/users?roleId=${encodeURIComponent(role.id)}&page=${page}&pageSize=20`) });
  const editAllowed = can(access, "settings", "edit") && can(access, "settings.rolesAndPermissions", "edit") && !role.isCrossCampus;
  // Creating a standalone login for this role (e.g. a second Super Admin)
  // — same permission the backend's POST /users gate requires; the server
  // re-checks it anyway, this is just to avoid a doomed button.
  const accountAllowed = can(access, "settings", "edit") && can(access, "settings.userAccounts", "edit");
  const removeAllowed = can(access, "settings", "delete") && can(access, "settings.rolesAndPermissions", "delete") && !role.builtIn && !role.userCount;
  const save = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      await apiFetch(`/roles/${role.id}`, mode === "delete" ? { method: "DELETE" } : { method: "PATCH", body: { name, description, departmentId: departmentId || null, reportsToRoleId: reportsToRoleId || null, expectedVersion: role.permissionsVersion } });
      await client.invalidateQueries({ queryKey: ["roles"] });
      setMode(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save role."); }
    finally { setBusy(false); }
  };
  const openEdit = () => { setName(role.name); setDescription(role.description); setDepartmentId(role.departmentId ?? ""); setReportsToRoleId(role.reportsToRoleId ?? ""); setError(""); setMode("edit"); };
  return <>
    <p className="mb-3 text-sm text-muted">{role.description}</p>
    <div className="mb-4 flex flex-wrap gap-2">
      {editAllowed && <Button variant="outline" disabled={disabled} onClick={openEdit}>Edit details</Button>}
      {can(access, "settings") && can(access, "settings.userAccounts") && <Button variant="outline" onClick={() => { setError(""); setPage(1); setMode("users"); }}>View assigned users ({role.userCount})</Button>}
      {accountAllowed && <Button variant="outline" onClick={() => setAccountModalOpen(true)}><Icon name="user-plus" size={14} />Add login account</Button>}
      {removeAllowed && <Button variant="danger" disabled={disabled} onClick={() => { setError(""); setMode("delete"); }}>Delete role</Button>}
    </div>
    <Modal open={mode !== null} onClose={() => { if (!busy) setMode(null); }} title={mode === "edit" ? "Edit role details" : mode === "delete" ? "Delete role" : "Assigned users"} footer={mode !== "users" ? <Button disabled={busy || (mode === "edit" && (!name.trim() || !description.trim()))} onClick={save}>{busy ? "Saving…" : mode === "delete" ? "Confirm deletion" : "Save details"}</Button> : undefined}>
      {mode === "edit" && <div className="space-y-4">
        <Field label="Name" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Description" required><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Department"><Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}><option value="">None</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
        <Field label="Reports to" hint="Reporting reference only; permissions are configured separately."><Select value={reportsToRoleId} onChange={(e) => setReportsToRoleId(e.target.value)}><option value="">None</option>{roles.filter((r) => r.id !== role.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
      </div>}
      {mode === "delete" && <p>Delete {role.name}? This cannot be undone. Roles with assigned users cannot be deleted.</p>}
      {mode === "users" && <div className="space-y-3">
        <p className="text-sm text-muted">Accounts visible in your campus scope. Assign or change staff roles from Staff → Edit profile.</p>
        {users.isLoading ? <p>Loading…</p> : users.isError ? <Button onClick={() => users.refetch()}>Unable to load users. Retry</Button> : users.data?.length ? users.data.map((u) => <div key={u.id} className="flex justify-between border-b py-2"><span>{u.email}</span><span>{u.status}</span></div>) : <p>No assigned users in this campus scope.</p>}
        <div className="flex gap-3"><Button disabled={page === 1 || users.isFetching} onClick={() => setPage((p) => p - 1)}>Previous</Button><span>Page {page}</span><Button disabled={users.isFetching || (users.data?.length ?? 0) < 20} onClick={() => setPage((p) => p + 1)}>Next</Button></div>
      </div>}
      {error && <p role="alert" className="mt-3 text-critical">{error}</p>}
    </Modal>
    <AddLoginAccountModal
      role={role}
      open={accountModalOpen}
      onClose={() => setAccountModalOpen(false)}
      onCreated={() => { onAccountCreated?.(); }}
    />
  </>;
}
