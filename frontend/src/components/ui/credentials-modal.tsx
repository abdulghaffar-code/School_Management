"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";

export interface CredentialAccount {
  label: string;
  email: string;
  roleName: string;
  password: string;
}

/** Shown right after a student, parent, or teacher portal account is
 * created — surfaces the login address, assigned role, and generated
 * temporary password. `emailAttempted` reflects whether the backend
 * actually tried to send a real onboarding email (see mailer.service.js) —
 * false whenever SMTP isn't configured yet, in which case these
 * credentials are the only way the admin has to hand them over. */
export function CredentialsModal({
  open,
  onClose,
  accounts,
  emailAttempted = true,
}: {
  open: boolean;
  onClose: () => void;
  accounts: CredentialAccount[];
  emailAttempted?: boolean;
}) {
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  if (!open || accounts.length === 0) return null;

  const handleCopy = async (account: CredentialAccount) => {
    try {
      await navigator.clipboard.writeText(`Email: ${account.email}\nPassword: ${account.password}`);
      setCopiedEmail(account.email);
      window.setTimeout(() => setCopiedEmail((prev) => (prev === account.email ? null : prev)), 2000);
    } catch {
      // Clipboard access can fail (permissions, insecure context) — the
      // credentials are still visible on screen either way, so this is a
      // silent no-op rather than an error the admin needs to act on.
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Login Credentials"
      description={
        emailAttempted
          ? "An onboarding email has been sent to each address below with the details shown here."
          : "Email isn't configured yet — share these credentials with each recipient directly."
      }
      width="max-w-lg"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="space-y-4">
        {accounts.map((account) => (
          <div key={account.email} className="rounded-xl border border-border p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-navy-900">{account.label}</span>
              <Badge tone="info">{account.roleName}</Badge>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center gap-2 text-muted">
                <Icon name="mail" size={14} className="shrink-0" />
                <span className="text-navy-900">{account.email}</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <Icon name="lock" size={14} className="shrink-0" />
                Temporary Password
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-navy-900">
                  {account.password}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(account)}
                  aria-label={`Copy email and password for ${account.label}`}
                  className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-brand-600 hover:bg-brand-50"
                >
                  <Icon name={copiedEmail === account.email ? "check-circle" : "copy"} size={13} />
                  {copiedEmail === account.email ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        ))}
        <p className="text-xs text-muted">Recipients will be asked to set a new password on their first login.</p>
      </div>
    </Modal>
  );
}
