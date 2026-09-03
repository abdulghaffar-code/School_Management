"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useToast, Toast } from "@/components/ui/toast";
import { CampusFormFields } from "@/components/features/campus-form-fields";
import { campusFormSchema, formValuesToCampusInput, type CampusFormValues } from "@/lib/campus-form";
import { useCreateCampus } from "@/lib/api/campuses";
import { ApiError } from "@/lib/api-client";

export default function AddNewCampusPage() {
  const router = useRouter();
  const { toast, showToast, dismiss } = useToast();
  const createCampus = useCreateCampus();
  const [submitError, setSubmitError] = useState("");
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<CampusFormValues>({ resolver: zodResolver(campusFormSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    try {
      await createCampus.mutateAsync(formValuesToCampusInput(values));
      showToast("Campus registered", "The new campus has been added to Campus Configuration.");
      window.setTimeout(() => router.push("/super-admin/campus"), 900);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to register the campus. Please try again.");
    }
  });

  return (
    <div>
      <PageHeader
        title="Register New Campus"
        description="Configure physical location, operational shifts, and administrative details for a new branch."
        breadcrumb="Settings > Campuses > Add New Campus"
        showBack
      />

      <form onSubmit={onSubmit} noValidate>
        <Card className="p-6">
          <CampusFormFields register={register} errors={errors} control={control} setValue={setValue} />

          {submitError && (
            <p className="mt-4 rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
          )}

          <div className="mt-8 flex items-center justify-end gap-3 border-t border-border pt-6">
            <Button type="button" variant="outline" onClick={() => router.push("/super-admin/campus")}>
              Cancel
            </Button>
            <Button type="submit" disabled={createCampus.isPending}>
              <Icon name="save" size={15} />
              {createCampus.isPending ? "Saving..." : "Save and Register Campus"}
            </Button>
          </div>
        </Card>
      </form>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
