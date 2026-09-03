import { z } from "zod";
import type { Campus } from "./types";

export const campusFormSchema = z.object({
  campusName: z.string().min(1, "Campus name is required"),
  contactNumber: z.string().min(1, "Official contact number is required"),
  currentLocation: z.string().optional(),
  address: z.string().min(1, "Physical location is required"),
  city: z.string().min(1, "City is required"),
  postalCode: z.string().optional(),
  rooms: z.string().optional(),
  shift: z.string().min(1, "Please select or add an operating shift"),
  initialCapacity: z.string().optional(),
  principal: z.string().optional(),
});

export type CampusFormValues = z.infer<typeof campusFormSchema>;

export const SHIFT_PRESETS = ["Morning Shift Only", "Evening Shift Only", "Morning and Evening Shifts"];

export function campusToFormValues(campus: Campus): CampusFormValues {
  return {
    campusName: campus.name,
    contactNumber: campus.contactNumber ?? "",
    currentLocation: campus.currentLocation ?? "",
    address: campus.address ?? "",
    city: campus.city ?? "",
    postalCode: campus.postalCode ?? "",
    rooms: String(campus.rooms ?? ""),
    shift: campus.shift ?? "",
    initialCapacity: campus.initialCapacity ? String(campus.initialCapacity) : "",
    principal: campus.principalId ?? "",
  };
}

/** Maps the form's string-typed values to the shape the backend's
 * create/update campus endpoints expect. `location` mirrors `address`
 * (the frontend form only collects one "physical location" field; the
 * backend's `location` — used as the short display label — and `address`
 * — the full street address — are kept separate server-side). */
export function formValuesToCampusInput(values: CampusFormValues) {
  return {
    name: values.campusName,
    location: values.address,
    address: values.address,
    city: values.city,
    postalCode: values.postalCode || undefined,
    contactNumber: values.contactNumber,
    shift: values.shift,
    rooms: values.rooms ? Number(values.rooms) : undefined,
    initialCapacity: values.initialCapacity ? Number(values.initialCapacity) : undefined,
    principalId: values.principal || undefined,
  };
}

/** Reverse geocodes coordinates into a short, human readable place name using
 * the free OpenStreetMap Nominatim API, no key or backend required. Falls
 * back to a generic label if the lookup fails. */
export async function reverseGeocode(latitude: number, longitude: number): Promise<string> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=16&addressdetails=1`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) throw new Error("Reverse geocoding failed");
    const data = await response.json();
    const addr = data.address ?? {};
    const parts = [
      addr.suburb || addr.neighbourhood || addr.road,
      addr.city || addr.town || addr.village || addr.county,
      addr.state,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : (data.display_name ?? "Current location detected");
  } catch {
    return "Current location detected";
  }
}
