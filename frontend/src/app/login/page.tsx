"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthShell } from "@/components/layout/auth-shell";
import { Field, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useSession } from "@/lib/session";
import { roleHome } from "@/lib/nav";
import { login } from "@/lib/auth";
import { ApiError } from "@/lib/api-client";

const schema = z.object({
  email: z.string().min(1, "Email address is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required").min(6, "Password must be at least 6 characters"),
});

type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useSession();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError("");
    setSubmitting(true);
    try {
      const user = await login(email, password);
      setUser(user);
      // A fresh account (or one that skipped it last time is impossible —
      // acknowledging/changing clears the flag for good) lands on the
      // optional Change Password step first, same as the welcome-email
      // magic-login path — gated by the one flag regardless of how the
      // person logged in.
      router.push(user.mustChangePassword ? "/change-password" : (roleHome[user.role] ?? "/workspace"));
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to sign in. Please try again.");
      setSubmitting(false);
    }
  });

  return (
    <AuthShell
      title="Welcome Back"
      description="Sign in to access your administrative dashboard"
      footerHref="/"
      footerLabel="Back to Home"
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field label="Email Address" required>
          <Input
            icon="mail"
            type="email"
            placeholder="Enter your email"
            {...register("email")}
          />
          {errors.email && <p className="mt-1.5 text-sm text-critical">{errors.email.message}</p>}
        </Field>

        <Field label="Password" required>
          <div className="relative">
            <Input
              icon="lock"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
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

        {formError && (
          <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{formError}</p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? "Signing In..." : "Sign In"}
        </Button>

        <p className="text-center">
          <Link href="/forgot-password" className="text-sm font-medium text-brand-600 hover:text-brand-700">
            Forgot password?
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
