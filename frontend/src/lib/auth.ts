import { apiFetch, storeUser, clearSession, type StoredUser } from "./api-client";

interface LoginResponse {
  user: StoredUser;
}

export async function login(email: string, password: string): Promise<StoredUser> {
  // The backend sets the accessToken/refreshToken httpOnly cookies on this
  // same response (see auth.controller.js) — nothing token-shaped comes
  // back in the body for this code to handle.
  const data = await apiFetch<LoginResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
    auth: false,
  });
  storeUser(data.user);
  return data.user;
}

export async function logout() {
  // No body — the httpOnly refreshToken cookie (scoped to /api/auth)
  // travels automatically. Best-effort: revoke it server-side so it can't
  // be replayed, but don't block the local logout on a network failure.
  apiFetch("/auth/logout", { method: "POST", auth: false }).catch(() => {});
  clearSession();
}

export async function fetchMe(): Promise<StoredUser> {
  const data = await apiFetch<{ user: StoredUser }>("/auth/me");
  return data.user;
}

/** Redeems a welcome-email login link — same cookie-setting shape as
 * login(), just a different entry point (see /welcome). */
export async function magicLogin(token: string): Promise<StoredUser> {
  const data = await apiFetch<LoginResponse>("/auth/magic-login", {
    method: "POST",
    body: { token },
    auth: false,
  });
  storeUser(data.user);
  return data.user;
}

/** The optional "set a new password" step after a first login while
 * mustChangePassword is still true — OR a normal password change with
 * confirmation, which requires the current password (the backend rejects
 * a session-cookie-only change). currentPassword is omitted exactly when
 * the account is still in the first-login flow. */
export async function changePassword(newPassword: string, currentPassword?: string): Promise<StoredUser> {
  const data = await apiFetch<LoginResponse>("/auth/change-password", {
    method: "POST",
    body: currentPassword ? { newPassword, currentPassword } : { newPassword },
  });
  storeUser(data.user);
  return data.user;
}

/** The "keep my current password" path — just clears the prompt flag. */
export async function acknowledgePasswordChange(): Promise<StoredUser> {
  const data = await apiFetch<LoginResponse>("/auth/acknowledge-password", { method: "POST" });
  storeUser(data.user);
  return data.user;
}

export async function requestPasswordRecovery(email: string) {
  return apiFetch<{ message: string; devOtp?: string }>("/auth/recover", {
    method: "POST",
    body: { email },
    auth: false,
  });
}

export async function verifyOtp(email: string, otp: string) {
  return apiFetch<{ resetToken: string }>("/auth/verify-otp", {
    method: "POST",
    body: { email, otp },
    auth: false,
  });
}

export async function resetPassword(resetToken: string, newPassword: string) {
  return apiFetch<{ message: string }>("/auth/reset-password", {
    method: "POST",
    body: { resetToken, newPassword },
    auth: false,
  });
}
