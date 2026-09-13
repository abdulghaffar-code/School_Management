"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthShell } from "@/components/layout/auth-shell";
import { Field, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { requestPasswordRecovery } from "@/lib/auth";
import { ApiError } from "@/lib/api-client";

const schema = z.object({
  email: z.string().min(1, "Email address is required").email("Enter a valid email address"),
});

type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError("");
    setSubmitting(true);
    try {
      const result = await requestPasswordRecovery(email);
      // The backend only ever includes devOtp in non-production (where no
      // email provider exists), so the dev banner below shows up locally
      // and disappears in a production build entirely — the OTP never
      // crosses the wire in production (see auth.controller.js#recover).
      const query = result.devOtp
        ? `?email=${encodeURIComponent(email)}&devOtp=${encodeURIComponent(result.devOtp)}`
        : `?email=${encodeURIComponent(email)}`;
      router.push(`/verify-otp${query}`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to send the code. Please try again.");
      setSubmitting(false);
    }
  });

  return (
    <AuthShell
      icon="shield"
      title="Password Recovery"
      description="Enter your registered email address to receive a secure OTP for password reset."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field label="Email Address" required>
          <Input icon="mail" type="email" placeholder="student@ewe.edu" {...register("email")} />
          {errors.email && <p className="mt-1.5 text-sm text-critical">{errors.email.message}</p>}
        </Field>

        {formError && (
          <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{formError}</p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? "Sending..." : "Send OTP"}
        </Button>
      </form>
    </AuthShell>
  );
}
