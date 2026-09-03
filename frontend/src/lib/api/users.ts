import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch, storeUser, type StoredUser } from "../api-client";
import { useSession } from "../session";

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
