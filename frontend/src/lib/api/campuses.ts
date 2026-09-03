import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, updateStoredUser, type StoredUser } from "../api-client";
import { useSession } from "../session";
import type { Campus } from "../types";

/** Backend campus shape, before mapping to the frontend's `Campus` type. */
interface ApiCampus {
  id: string;
  campusCode: string;
  sequenceNumber: number;
  name: string;
  location: string;
  address: string;
  city: string;
  postalCode: string | null;
  contactNumber: string;
  shift: string;
  rooms: number;
  initialCapacity: number | null;
  facilities: string[];
  principalId: string | null;
  status: "ACTIVE" | "ARCHIVED";
  activeStudents: number;
}

function mapCampus(c: ApiCampus): Campus {
  return {
    id: c.id,
    name: c.name,
    location: c.location,
    activeStudents: c.activeStudents,
    rooms: c.rooms,
    shift: c.shift,
    facilities: c.facilities,
    status: c.status === "ACTIVE" ? "Active" : "Archived",
    campusCode: c.campusCode,
    contactNumber: c.contactNumber,
    address: c.address,
    city: c.city,
    postalCode: c.postalCode ?? undefined,
    initialCapacity: c.initialCapacity ?? undefined,
    principalId: c.principalId ?? undefined,
  };
}

export interface CampusInput {
  name: string;
  location: string;
  address: string;
  city: string;
  postalCode?: string;
  contactNumber: string;
  shift: string;
  rooms?: number;
  initialCapacity?: number;
  facilities?: string[];
  principalId?: string;
}

async function fetchCampuses(): Promise<Campus[]> {
  const rows = await apiFetch<ApiCampus[]>("/campuses", { query: { pageSize: 100 } });
  return rows.map(mapCampus);
}

/** `enabled` defaults to true (every existing call site is super-admin-only
 * UI that always needs the list). Topbar is the one shared-across-every-role
 * consumer — the full campus list is only ever used there for a
 * cross-campus role's campus-switcher dropdown, and `/campuses` 403s for
 * any role without the `campuses:view` permission, so it passes
 * `enabled: user.isCrossCampus` to avoid firing a doomed request (and a
 * console error) on every single page load for a teacher/student/parent/
 * accountant. */
export function useCampuses(enabled = true) {
  return useQuery({ queryKey: ["campuses"], queryFn: fetchCampuses, enabled });
}

/** Self-service — the current user's own campus, regardless of whether
 * their role has the "campuses" permission (e.g. for a topbar badge).
 * Resolves to null for a cross-campus account with no single home campus. */
export function useMyCampus() {
  return useQuery({
    queryKey: ["campuses", "me"],
    queryFn: () => apiFetch<ApiCampus | null>("/campuses/me").then((c) => (c ? mapCampus(c) : null)),
  });
}

export function useCreateCampus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CampusInput) => apiFetch<ApiCampus>("/campuses", { method: "POST", body: input }).then(mapCampus),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campuses"] }),
  });
}

export function useUpdateCampus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<CampusInput> }) =>
      apiFetch<ApiCampus>(`/campuses/${id}`, { method: "PATCH", body: input }).then(mapCampus),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campuses"] }),
  });
}

/** Self-service — lets a cross-campus user (super-admin) switch which
 * campus they're currently working in. Keeps localStorage, the in-memory
 * session context, and every "me"-scoped query in sync immediately, so the
 * Topbar badge (and anything reading useSession().user.campusId) updates
 * without a reload. Purely a working-context default: a cross-campus
 * actor's actual data access is unaffected either way. */
export function useSwitchMyCampus() {
  const queryClient = useQueryClient();
  const { setUser } = useSession();
  return useMutation({
    mutationFn: (campusId: string | null) =>
      apiFetch<{ user: StoredUser }>("/users/me/campus", { method: "PATCH", body: { campusId } }).then((r) => r.user),
    onSuccess: (user) => {
      updateStoredUser(user);
      setUser(user);
      queryClient.invalidateQueries({ queryKey: ["campuses", "me"] });
    },
  });
}

export function useToggleArchiveCampus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<ApiCampus>(`/campuses/${id}/archive`, { method: "PATCH" }).then(mapCampus),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campuses"] }),
  });
}

/** Genuinely, irreversibly deletes a campus — Super-Admin-only, and only
 * when it's completely empty (see permanentlyDeleteCampus in
 * campus.service.js). Archive (above) is the everyday, reversible action. */
export function useDeleteCampus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/campuses/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campuses"] }),
  });
}
