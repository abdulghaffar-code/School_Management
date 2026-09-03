"use client";

import { useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { useToast, Toast } from "@/components/ui/toast";
import { useEffectiveUser } from "@/lib/session";
import { useUpdateMyProfile } from "@/lib/api/users";
import { ApiError } from "@/lib/api-client";

const schema = z
  .object({
    email: z.string().trim().min(1, "Email address is required").email("Enter a valid email address"),
    phone: z.string().trim().optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().optional(),
    confirmNewPassword: z.string().optional(),
  })
  .refine((d) => !d.newPassword || d.newPassword.length >= 8, {
    message: "Password must be at least 8 characters",
    path: ["newPassword"],
  })
  .refine((d) => !d.newPassword || d.newPassword === d.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  });

type FormValues = z.infer<typeof schema>;

export default function AdminProfilePage() {
  const user = useEffectiveUser();
  const { toast, showToast, dismiss } = useToast();
  const updateProfile = useUpdateMyProfile();
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: user.email, phone: "", currentPassword: "", newPassword: "", confirmNewPassword: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    const changingEmail = values.email !== user.email;
    const changingPassword = !!values.newPassword;

    // currentPassword is only actually required when something
    // security-sensitive is changing — checked here (client-side, against
    // the account's real current email) rather than in the zod schema, so
    // a plain phone-number edit doesn't demand it. The server enforces the
    // same rule independently either way.
    if ((changingEmail || changingPassword) && !values.currentPassword) {
      showToast(
        "Current password required",
        "Enter your current password to change your email or set a new one.",
        "critical",
      );
      return;
    }

    try {
      await updateProfile.mutateAsync({
        phone: values.phone || undefined,
        email: changingEmail ? values.email : undefined,
        currentPassword: values.currentPassword || undefined,
        newPassword: changingPassword ? values.newPassword : undefined,
      });
      showToast("Profile updated", "Your administrator profile has been saved.");
      reset({ email: changingEmail ? values.email : user.email, phone: values.phone, currentPassword: "", newPassword: "", confirmNewPassword: "" });
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  });

  return (
    <div>
      <SettingsTabs />
      <PageHeader title="Administrator Profile" description="Manage your personal information and account preferences." />

      <form onSubmit={onSubmit} noValidate>
        <Card>
          <CardHeader className="flex flex-row items-center gap-4">
            <Avatar seed={user.avatarInitials} size={56} />
            <div>
              <CardTitle>{user.name}</CardTitle>
              <p className="text-sm text-muted">{user.roleName}</p>
            </div>
          </CardHeader>
          <CardBody className="grid gap-5 sm:grid-cols-2">
            <Field label="Full Name" hint="Derived from your account — not separately editable.">
              <Input defaultValue={user.name} disabled icon="lock" />
            </Field>
            <Field label="Email Address" required>
              <Input icon="mail" type="email" {...register("email")} />
              {errors.email && <p className="mt-1.5 text-sm text-critical">{errors.email.message}</p>}
            </Field>
            <Field label="Phone Number">
              <Input icon="phone" placeholder="+1 (555) 000 0000" {...register("phone")} />
            </Field>
            <Field label="Primary Campus">
              <Input defaultValue="Main Campus, City Branch" disabled icon="lock" />
            </Field>
          </CardBody>

          <div className="border-t border-border px-6 py-5">
            <p className="mb-1 text-sm font-bold text-navy-900">Change Password</p>
            <p className="mb-4 text-sm text-muted">Leave the new-password fields blank to keep your current password.</p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Current Password" hint="Required to change your email or set a new password.">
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
              </Field>
              <div className="hidden sm:block" />
              <Field label="New Password">
                <Input icon="lock" type={showPassword ? "text" : "password"} placeholder="Leave blank to keep current" {...register("newPassword")} />
                {errors.newPassword && <p className="mt-1.5 text-sm text-critical">{errors.newPassword.message}</p>}
              </Field>
              <Field label="Confirm New Password">
                <Input icon="lock" type={showPassword ? "text" : "password"} placeholder="Re-enter the new password" {...register("confirmNewPassword")} />
                {errors.confirmNewPassword && <p className="mt-1.5 text-sm text-critical">{errors.confirmNewPassword.message}</p>}
              </Field>
            </div>
          </div>

          <div className="flex justify-end border-t border-border px-6 py-5">
            <Button type="submit" disabled={updateProfile.isPending}>
              <Icon name="save" size={15} />
              {updateProfile.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </Card>
      </form>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
