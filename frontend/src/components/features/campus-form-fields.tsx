"use client";

import { useState } from "react";
import { Controller, type Control, type UseFormRegister, type UseFormSetValue, type FieldErrors } from "react-hook-form";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EditableSelect } from "@/components/ui/editable-select";
import { Icon } from "@/components/ui/icon";
import { useToast, Toast } from "@/components/ui/toast";
import { useTeachers } from "@/lib/api/teachers";
import { SHIFT_PRESETS, reverseGeocode, type CampusFormValues } from "@/lib/campus-form";

function SectionHeading({ icon, children }: { icon: "building" | "pin" | "clock" | "shield"; children: React.ReactNode }) {
  return (
    <p className="mb-4 flex items-center gap-2 border-b border-border pb-3 text-sm font-bold uppercase tracking-wide text-navy-900">
      <Icon name={icon} size={16} className="text-brand-600" />
      {children}
    </p>
  );
}

export function CampusFormFields({
  register,
  errors,
  control,
  setValue,
  className = "",
}: {
  register: UseFormRegister<CampusFormValues>;
  errors: FieldErrors<CampusFormValues>;
  control: Control<CampusFormValues>;
  setValue: UseFormSetValue<CampusFormValues>;
  className?: string;
}) {
  const [locating, setLocating] = useState(false);
  const { toast, showToast, dismiss } = useToast();
  const { data: teachers = [] } = useTeachers();

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      showToast("Location unavailable", "Your browser does not support geolocation.", "critical");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const label = await reverseGeocode(latitude, longitude);
        setValue("currentLocation", label, { shouldValidate: true });
        showToast("Location detected", `Set to ${label}.`);
        setLocating(false);
      },
      () => {
        showToast("Location permission denied", "Enable location access in your browser to use this feature.", "critical");
        setLocating(false);
      },
    );
  };

  return (
    <div className={`space-y-8 ${className}`}>
      <div>
        <SectionHeading icon="building">General Information</SectionHeading>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Campus Name" required>
            <Input placeholder="e.g., North Nazimabad Branch" {...register("campusName")} />
            {errors.campusName && <p className="mt-1.5 text-sm text-critical">{errors.campusName.message}</p>}
          </Field>
          <Field label="Official Contact Number" required>
            <Input icon="phone" placeholder="03000000000" {...register("contactNumber")} />
            {errors.contactNumber && <p className="mt-1.5 text-sm text-critical">{errors.contactNumber.message}</p>}
          </Field>
        </div>
      </div>

      <div>
        <SectionHeading icon="pin">Location and Address</SectionHeading>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Current Location" hint="Optional. Detected from your device, shown as a place name." className="sm:col-span-2">
            <div className="relative">
              <Input
                placeholder="Not detected yet"
                className="pr-11"
                {...register("currentLocation")}
              />
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={locating}
                title="Detect my current location"
                aria-label="Detect my current location"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-brand-600 disabled:opacity-50"
              >
                <Icon name="locate" size={17} className={locating ? "animate-pulse" : ""} />
              </button>
            </div>
          </Field>
          <Field label="Physical Location" required hint="The complete street address for this campus." className="sm:col-span-2">
            <Textarea placeholder="Enter full address details..." {...register("address")} />
            {errors.address && <p className="mt-1.5 text-sm text-critical">{errors.address.message}</p>}
          </Field>
          <Field label="City" required>
            <Input placeholder="e.g., Karachi" {...register("city")} />
            {errors.city && <p className="mt-1.5 text-sm text-critical">{errors.city.message}</p>}
          </Field>
          <Field label="Postal Code">
            <Input placeholder="e.g., 74700" {...register("postalCode")} />
          </Field>
        </div>
      </div>

      <div>
        <SectionHeading icon="clock">Operational Setup</SectionHeading>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Operating Shift" required>
            <Controller
              name="shift"
              control={control}
              render={({ field }) => (
                <EditableSelect
                  value={field.value}
                  onChange={field.onChange}
                  presets={SHIFT_PRESETS}
                  selectPlaceholder="Select Shift"
                  customOptionLabel="Add custom shift"
                  customPlaceholder="e.g., Weekend Only, 9 AM to 1 PM"
                />
              )}
            />
            {errors.shift && <p className="mt-1.5 text-sm text-critical">{errors.shift.message}</p>}
          </Field>
          <Field label="Rooms Total">
            <Input type="number" placeholder="0" {...register("rooms")} />
          </Field>
          <Field label="Initial Capacity">
            <Input type="number" placeholder="e.g., 500" {...register("initialCapacity")} />
          </Field>
        </div>
      </div>

      <div>
        <SectionHeading icon="shield">Administrative Details</SectionHeading>
        <Field label="Designated Principal or Head" hint="You can assign this later if not yet decided.">
          <Select defaultValue="" {...register("principal")}>
            <option value="">Assign a Head Administrator...</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
