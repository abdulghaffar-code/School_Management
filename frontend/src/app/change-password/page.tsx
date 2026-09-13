"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthShell } from "@/components/layout/auth-shell";
import { Field, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useSession } from "@/lib/session";
import { roleHome } from "@/lib/nav";
import { changePassword, acknowledgePasswordChange } from "@/lib/auth";
import { ApiError, type StoredUser } from "@/lib/api-client";

const schema = z
  .object({
    // Only required when the account is NOT in the first-login flow — a
    // first-login user's current password is a school-assigned temporary
    // one they may have never even seen typed in, so re-verifying it
    // would add nothing (the backend enforces the same rule).
    currentPassword: z.string().optional(),
    newPassword: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type FormValues = z.infer<typeof schema>;

/** The optional "set a new password" step shown right after a first login
 * (welcome-email link or manual) while the account still has
 * mustChangePassword set — see login/page.tsx and welcome/page.tsx, both
 * of which route here. Genuinely optional: "Skip" just clears the flag
 * and keeps the temporary password, exactly as the school admin promised
 * in the welcome email. */
export default function ChangePasswordPage() {
  const router = useRouter();
  const { user, ready, setUser } = useSession();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);

  if (!ready || !user) {
    return (
      <AuthShell icon="cap" title="Change Password">
        <div className="flex justify-center py-4">
          <Icon name="loader" size={28} className="animate-spin text-brand-500" />
        </div>
      </AuthShell>
    );
  }

  const goHome = (updatedUser: StoredUser) => router.push(roleHome[updatedUser.role] ?? "/workspace");

  const onSubmit = handleSubmit(async ({ newPassword, currentPassword }) => {
    setFormError("");
    setSubmitting(true);
    try {
      // First-login flow (mustChangePassword still set) skips the current-
      // password step; every other change requires it, same as the backend.
      const updated = await changePassword(newPassword, user.mustChangePassword ? undefined : currentPassword);
      setUser(updated);
      goHome(updated);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to update your password. Please try again.");
      setSubmitting(false);
    }
  });

  const handleSkip = async () => {
    setFormError("");
    setSubmitting(true);
    try {
      const updated = await acknowledgePasswordChange();
      setUser(updated);
      goHome(updated);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Set a New Password"
      description="You can change your temporary password now, or skip and keep using it."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {!user.mustChangePassword && (
          <Field label="Current Password" required>
            <div className="relative">
              <Input
                icon="lock"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your current password"
                className="pr-10"
                {...register("currentPassword")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <Icon name={showPassword ? "eye-off" : "eye"} size={16} />
              </button>
            </div>
            {errors.currentPassword && <p className="mt-1.5 text-sm text-critical">{errors.currentPassword.message}</p>}
          </Field>
        )}

        <Field label="New Password" required>
          <div className="relative">
            <Input
              icon="lock"
              type={showPassword ? "text" : "password"}
              placeholder="Enter a new password"
              className="pr-10"
              {...register("newPassword")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              <Icon name={showPassword ? "eye-off" : "eye"} size={16} />
            </button>
          </div>
          {errors.newPassword && <p className="mt-1.5 text-sm text-critical">{errors.newPassword.message}</p>}
        </Field>

        <Field label="Confirm New Password" required>
          <Input icon="lock" type={showPassword ? "text" : "password"} placeholder="Re-enter the new password" {...register("confirmPassword")} />
          {errors.confirmPassword && <p className="mt-1.5 text-sm text-critical">{errors.confirmPassword.message}</p>}
        </Field>

        {formError && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{formError}</p>}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? "Saving..." : "Update Password"}
        </Button>

        <button
          type="button"
          onClick={handleSkip}
          disabled={submitting}
          className="w-full text-center text-sm font-medium text-brand-600 hover:text-brand-700 disabled:opacity-60"
        >
          Skip — keep my current password
        </button>
      </form>
    </AuthShell>
  );
}
