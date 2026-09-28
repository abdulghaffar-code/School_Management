"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { CredentialsModal, type CredentialAccount } from "@/components/ui/credentials-modal";
import { useCampuses } from "@/lib/api/campuses";
import { useCreateAccount } from "@/lib/api/users";
import { useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import type { Role } from "@/lib/types";

/**
 * Creates a standalone portal login (email + the role whose card this was
 * opened from) — the "add another Super Admin" flow. The role itself is
 * fixed by the caller; only the email is entered here.
 *
 * Campus is shown only when it's actually a decision to make: a
 * cross-campus actor creating a campus-scoped account picks the campus
 * (a campus-scoped actor's own scope is applied server-side, and
 * scopeCampus would reject any other value anyway). Cross-campus target
 * roles (Super Admin) never show it — they're "All Campuses" by nature.
 */
export function AddLoginAccountModal({
  role,
  open,
  onClose,
  onCreated,
}: {
  role: Role;
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}) {
  const { user } = useSession();
  const needsCampusChoice = !role.isCrossCampus && !!user?.isCrossCampus;
  const { data: campuses = [] } = useCampuses(needsCampusChoice && open);
  const createAccount = useCreateAccount();

  const [email, setEmail] = useState("");
  const [campusId, setCampusId] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [credentialAccounts, setCredentialAccounts] = useState<CredentialAccount[]>([]);
  const [emailAttempted, setEmailAttempted] = useState(true);

  useEffect(() => {
    if (open) {
      setEmail("");
      setCampusId("");
      setSubmitError("");
      // Default to the admin's active campus (Topbar switcher) — still freely changeable.
      if (needsCampusChoice && user?.campusId) setCampusId(user.campusId);
    }
  }, [open, needsCampusChoice, user?.campusId]);

  const submit = async () => {
    if (createAccount.isPending) return;
    setSubmitError("");
    try {
      const result = await createAccount.mutateAsync({
        email: email.trim(),
        roleId: role.id,
        ...(needsCampusChoice && campusId ? { campusId } : {}),
      });
      setEmailAttempted(result.emailAttempted);
      setCredentialAccounts(result.credentials);
      onCreated?.();
      onClose();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to create the account. Please try again.");
    }
  };

  return (
    <>
      <Modal
        open={open && credentialAccounts.length === 0}
        onClose={onClose}
        title={`Add ${role.name} Login`}
        description={`Create a new ${role.name} account — a temporary password will be generated for it.`}
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={createAccount.isPending || !email.trim()}>
              <Icon name="user-plus" size={15} />
              {createAccount.isPending ? "Creating..." : "Create Account"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-900/80">
            <span className="font-semibold text-navy-900">{role.name}</span> — {role.description}
          </div>

          <Field label="Email Address" required hint="This is the login email for the new account.">
            <Input type="email" placeholder="admin@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>

          {needsCampusChoice && (
            <Field label="Campus" required hint="The campus this account will be scoped to.">
              <Select value={campusId} onChange={(e) => setCampusId(e.target.value)}>
                <option value="" disabled>
                  Select campus...
                </option>
                {campuses.map((campus) => (
                  <option key={campus.id} value={campus.id}>
                    {campus.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          {submitError && (
            <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
          )}
        </div>
      </Modal>

      <CredentialsModal
        open={credentialAccounts.length > 0}
        onClose={() => setCredentialAccounts([])}
        accounts={credentialAccounts}
        emailAttempted={emailAttempted}
      />
    </>
  );
}
