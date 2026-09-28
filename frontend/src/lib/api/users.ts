import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch, storeUser, type StoredUser } from "../api-client";
import { useSession } from "../session";

/** POST /users — a standalone portal login (email + role, no student or
 * teacher profile attached). This is how a second (third, ...) Super Admin
 * account is created: `roleId` may be the Super Admin role, server-side
 * guarded so only a Super Admin can assign it. `campusId` is only needed
 * when the target role isn't cross-campus. */
export interface CreateAccountInput {
  email: string;
  roleId: string;
  campusId?: string;
}

export interface CreatedAccount {
  user: { id: string; email: string; role: string; roleName: string };
  credentials: { label: string; email: string; roleName: string; password: string }[];
  emailAttempted: boolean;
}

export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAccountInput) => apiFetch<CreatedAccount>("/users", { method: "POST", body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["role-users"] });
    },
  });
}

export interface UpdateMyProfileInput {
  phone?: string;
  email?: string;
  currentPassword?: string;
  newPassword?: string;
}

/** Settings > Profile's real save action — phone changes freely; email or
 * a new password require currentPassword (enforced server-side in
 * user.service.js#updateMyProfile) so a few seconds of access to an
 * already-unlocked session can't silently take over the account. A
 * password change rotates the httpOnly session cookies server-side (see
 * the controller) — nothing for this hook to do about that beyond
 * refreshing the cached display profile and the in-memory session. */
export function useUpdateMyProfile() {
  const queryClient = useQueryClient();
  const { setUser } = useSession();
  return useMutation({
    mutationFn: (input: UpdateMyProfileInput) => apiFetch<{ user: StoredUser }>("/users/me/profile", { method: "PATCH", body: input }).then((r) => r.user),
    onSuccess: (user) => {
      storeUser(user);
      setUser(user);
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}
