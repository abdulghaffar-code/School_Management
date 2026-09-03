"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthShell } from "@/components/layout/auth-shell";
import { Field, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { resetPassword } from "@/lib/auth";
import { ApiError } from "@/lib/api-client";

const schema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long")
      .regex(/[0-9]/, "Password must include a number"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type FormValues = z.infer<typeof schema>;

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetToken = searchParams.get("resetToken") ?? "";

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!resetToken) router.replace("/forgot-password");
  }, [resetToken, router]);

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError("");
    setSubmitting(true);
    try {
      await resetPassword(resetToken, password);
      router.push("/login");
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to reset your password. Please try again.");
      setSubmitting(false);
    }
  });

  return (
    <AuthShell icon="lock" title="Reset Your Password" description="Enter your new password below to secure your account.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field label="New Password" required>
          <div className="relative">
            <Input
              icon="lock"
              type={showPassword ? "text" : "password"}
              placeholder="Enter new password"
              className="pr-10"
              {...register("password")}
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
          {errors.password && <p className="mt-1.5 text-sm text-critical">{errors.password.message}</p>}
        </Field>

        <Field label="Confirm Password" required>
          <div className="relative">
            <Input
              icon="lock"
              type={showConfirm ? "text" : "password"}
              placeholder="Confirm new password"
              className="pr-10"
              {...register("confirmPassword")}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
              aria-label={showConfirm ? "Hide password" : "Show password"}
            >
              <Icon name={showConfirm ? "eye-off" : "eye"} size={16} />
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="mt-1.5 text-sm text-critical">{errors.confirmPassword.message}</p>
          )}
        </Field>

        <p className="text-xs font-medium text-muted">
          Password must be at least 8 characters long and include a number.
        </p>

        {formError && (
          <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{formError}</p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? "Updating..." : "Update Password"}
        </Button>
      </form>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
