"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { CampusFormFields } from "./campus-form-fields";
import { campusFormSchema, campusToFormValues, formValuesToCampusInput, type CampusFormValues } from "@/lib/campus-form";
import { useUpdateCampus } from "@/lib/api/campuses";
import { ApiError } from "@/lib/api-client";
import type { Campus } from "@/lib/types";

export function CampusEditModal({
  campus,
  onClose,
  onSaved,
}: {
  campus: Campus | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const updateCampus = useUpdateCampus();
  const [submitError, setSubmitError] = useState("");
  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CampusFormValues>({ resolver: zodResolver(campusFormSchema) });

  useEffect(() => {
    if (campus) {
      setSubmitError("");
      reset(campusToFormValues(campus));
    }
  }, [campus, reset]);

  if (!campus) return null;

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    try {
      await updateCampus.mutateAsync({ id: campus.id, input: formValuesToCampusInput(values) });
      onSaved?.();
      onClose();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to save changes. Please try again.");
    }
  });

  return (
    <Modal
      open={!!campus}
      onClose={onClose}
      title="Edit Campus"
      description="Update the full profile for this campus, same details captured when it was registered."
      width="max-w-3xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={updateCampus.isPending}>
            <Icon name="save" size={15} />
            {updateCampus.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <CampusFormFields register={register} errors={errors} control={control} setValue={setValue} />
        {submitError && (
          <p className="mt-4 rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
        )}
      </form>
    </Modal>
  );
}
