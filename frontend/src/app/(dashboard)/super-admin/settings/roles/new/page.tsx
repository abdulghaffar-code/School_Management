"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useToast, Toast } from "@/components/ui/toast";
import { useDepartments } from "@/lib/api/departments";
import { useRoles, usePermissionModules, useCreateRole, type PermissionModule } from "@/lib/api/roles";
import { SELF_SERVICE_NOTES } from "@/lib/permission-notes";
import { ApiError } from "@/lib/api-client";

/** Same split as the Role and Permissions hub's groupPermissions — top-level
 * modules and their nested sub-features, grouped by parent for display. */
function groupModules(modules: PermissionModule[]) {
  const parents = modules.filter((m) => !m.parentModuleKey);
  const childrenByParent = new Map<string, PermissionModule[]>();
  for (const mod of modules) {
    if (!mod.parentModuleKey) continue;
    const list = childrenByParent.get(mod.parentModuleKey) ?? [];
    list.push(mod);
    childrenByParent.set(mod.parentModuleKey, list);
  }
  return { parents, childrenByParent };
}

const steps = [
  { title: "Basic Details" },
  { title: "Scope and Hierarchy" },
  { title: "Granular Permissions" },
  { title: "Review and Deploy" },
];

const SHORT_CODE_PATTERN = /^[a-z0-9_]+$/;

type PermissionState = Record<string, { view: boolean; create: boolean; edit: boolean; delete: boolean }>;

export default function NewRoleAssignmentPage() {
  const router = useRouter();
  const { data: departments = [] } = useDepartments();
  const { data: existingRoles = [] } = useRoles();
  const { data: modules = [], isLoading: modulesLoading, isError: modulesError } = usePermissionModules();
  const createRole = useCreateRole();
  const { toast, showToast, dismiss } = useToast();

  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [description, setDescription] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [reportsToRoleId, setReportsToRoleId] = useState("");
  const [permissions, setPermissions] = useState<PermissionState>({});
  const [error, setError] = useState("");

  const next = () => setStep((s) => Math.min(steps.length - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));

  const togglePermission = (moduleKey: string, field: "view" | "create" | "edit" | "delete") => {
    setPermissions((prev) => {
      const current = prev[moduleKey] ?? { view: false, create: false, edit: false, delete: false };
      return { ...prev, [moduleKey]: { ...current, [field]: !current[field] } };
    });
  };

  const grantedModuleCount = Object.values(permissions).filter((p) => p.view || p.create || p.edit || p.delete).length;

  const step0Valid = name.trim().length > 0 && SHORT_CODE_PATTERN.test(shortCode.trim()) && description.trim().length > 0;

  const deploy = async () => {
    setError("");
    try {
      await createRole.mutateAsync({
        name: name.trim(),
        shortCode: shortCode.trim(),
        description: description.trim(),
        departmentId: departmentId || undefined,
        reportsToRoleId: reportsToRoleId || undefined,
        permissions: modules.map((m) => ({
          moduleKey: m.key,
          ...(permissions[m.key] ?? { view: false, create: false, edit: false, delete: false }),
        })),
      });
      showToast("Role deployed", `${name} has been added to Role and Feature Assignment Hub.`);
      router.push("/super-admin/settings/roles");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to create this role. Please try again.");
    }
  };

  return (
    <div>
      <PageHeader
        title="New Role Assignment Portal"
        description="Configure and deploy new administrative and academic roles within the EWE School framework. Please follow the steps to ensure proper security compliance."
        showBack
      />

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <Card className="h-fit p-6">
          <p className="text-base font-bold text-navy-900">Role Setup</p>
          <div className="mt-5 space-y-6">
            {steps.map((s, index) => (
              <div key={s.title} className="flex items-start gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    index <= step ? "bg-brand-500 text-white" : "border border-border text-muted"
                  }`}
                >
                  {index < step ? <Icon name="check" size={14} /> : index + 1}
                </span>
                <div>
                  <p className={`text-sm font-semibold ${index === step ? "text-navy-900" : "text-muted"}`}>Step {index + 1}</p>
                  <p className={`text-sm ${index === step ? "font-semibold text-navy-900" : "text-muted"}`}>{s.title}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between border-b border-border px-6 py-5">
            <h3 className="text-lg font-bold text-navy-900">{steps[step].title}</h3>
            {step < 2 && <Badge>Required</Badge>}
          </div>

          <div className="p-6">
            {step === 0 && (
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Role Title" required>
                  <Input placeholder="e.g. Senior Academic Advisor" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Short Code" required hint="Lowercase letters, numbers, underscores only — e.g. senior_advisor.">
                  <Input placeholder="e.g. senior_advisor" value={shortCode} onChange={(e) => setShortCode(e.target.value.toLowerCase())} />
                  {shortCode && !SHORT_CODE_PATTERN.test(shortCode) && (
                    <p className="mt-1.5 text-sm text-critical">Only lowercase letters, numbers, and underscores.</p>
                  )}
                </Field>
                <Field label="Description" required className="sm:col-span-2">
                  <Textarea
                    placeholder="What does this role do, and who typically holds it?"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </Field>
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Department" hint="Optional.">
                  <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                    <option value="">No department</option>
                    {departments.map((dep) => (
                      <option key={dep.id} value={dep.id}>
                        {dep.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Reports To" hint="Optional reporting reference; does not grant permissions or route approvals.">
                  <Select value={reportsToRoleId} onChange={(e) => setReportsToRoleId(e.target.value)}>
                    <option value="">No reporting role</option>
                    {existingRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}

            {step === 2 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm text-muted">Select which modules this role can view, create, edit, or delete.</p>
                  <Badge>Security Matrix</Badge>
                </div>
                {modulesError ? <p className="text-critical">Unable to load permissions. Reload this page to try again.</p> : modulesLoading ? (
                  <p className="py-8 text-center text-sm text-muted">Loading permission modules...</p>
                ) : (
                  <div className="overflow-hidden rounded-lg border border-border">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-muted">
                        <tr>
                          <th className="px-4 py-3">Module</th>
                          <th className="px-4 py-3 text-center">View</th>
                          <th className="px-4 py-3 text-center">Create</th>
                          <th className="px-4 py-3 text-center">Edit</th>
                          <th className="px-4 py-3 text-center">Delete</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const { parents, childrenByParent } = groupModules(modules);
                          return parents.map((m) => {
                            const children = childrenByParent.get(m.key) ?? [];
                            const note = SELF_SERVICE_NOTES[m.key];
                            return (
                              <Fragment key={m.key}>
                                <tr className="border-t border-border align-top">
                                  <td className="px-4 py-3">
                                    <span className="font-medium text-navy-900">{m.label}</span>
                                    <span className="block text-xs text-muted">{m.description}</span>
                                    {note && <span className="mt-2 block text-xs italic text-muted">{note}</span>}
                                  </td>
                                  {(["view", "create", "edit", "delete"] as const).map((field) => (
                                    <td key={field} className="px-4 py-3 text-center">
                                      <input
                                        type="checkbox"
                                        disabled={m.supportedActions && !m.supportedActions.includes(field)}
                                        aria-label={`${m.label}: ${field}`}
                                        checked={permissions[m.key]?.[field] ?? false}
                                        onChange={() => togglePermission(m.key, field)}
                                        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                                      />
                                    </td>
                                  ))}
                                </tr>
                                {children.map((child) => (
                                  <tr key={child.key} className="border-t border-border bg-slate-50/50 align-top">
                                    <td className="py-2.5 pl-8 pr-4">
                                      <span className="text-sm font-medium text-navy-900">{child.label}</span><span className="block text-xs text-muted">{Object.entries(child.dependencies ?? {}).map(([action, dep]) => `${action} also requires ${modules.find((m) => m.key === dep.moduleKey)?.label ?? dep.moduleKey}: ${dep.action}`).join("; ")}</span>
                                    </td>
                                    {(["view", "create", "edit", "delete"] as const).map((field) => (
                                      <td key={field} className="px-4 py-2.5 text-center">
                                        <input
                                          type="checkbox"
                                          disabled={child.supportedActions && !child.supportedActions.includes(field)}
                                          aria-label={`${child.label}: ${field}`}
                                          checked={permissions[child.key]?.[field] ?? false}
                                          onChange={() => togglePermission(child.key, field)}
                                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                                        />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </Fragment>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-lg border border-good/30 bg-good-bg p-4 text-sm text-navy-900">
                  <p className="flex items-center gap-2 font-semibold text-good">
                    <Icon name="check-circle" size={16} />
                    Ready to deploy
                  </p>
                  <p className="mt-1 text-navy-900/80">
                    <span className="font-semibold">{name || "This role"}</span> ({shortCode}) will be created with access granted on{" "}
                    {grantedModuleCount} module{grantedModuleCount === 1 ? "" : "s"}.
                    {departmentId && <> Assigned to {departments.find((d) => d.id === departmentId)?.name}.</>}
                    {reportsToRoleId && <> Reports to {existingRoles.find((r) => r.id === reportsToRoleId)?.name}.</>} It can be edited at any
                    time from the Role and Feature Assignment Hub.
                  </p>
                </div>
                {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-6 py-5">
            <Button variant="outline" onClick={back} disabled={step === 0}>
              <Icon name="arrow-left" size={15} />
              Back
            </Button>
            {step < steps.length - 1 ? (
              <Button onClick={next} disabled={(step === 0 && !step0Valid) || (step === 2 && (modulesLoading || modulesError || !modules.length))}>
                Next Step
                <Icon name="arrow-right" size={15} />
              </Button>
            ) : (
              <Button onClick={deploy} disabled={createRole.isPending || modulesLoading || modulesError || !modules.length}>
                <Icon name="rocket" size={15} />
                {createRole.isPending ? "Deploying..." : "Review and Deploy"}
              </Button>
            )}
          </div>
        </Card>
      </div>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-info-bg px-2.5 py-1 text-xs font-semibold text-info">
      <Icon name="info" size={11} />
      {children}
    </span>
  );
}
