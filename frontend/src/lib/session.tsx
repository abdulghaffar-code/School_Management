"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getStoredUser, clearSession, ApiError, type StoredUser } from "./api-client";
import { fetchMe, logout as logoutRequest } from "./auth";
import type { SessionUser } from "./types";

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase() || "?";
}

function toSessionUser(user: StoredUser): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roleName: user.roleName,
    avatarInitials: initials(user.name),
    campusId: user.campusId,
    isCrossCampus: user.isCrossCampus,
    mustChangePassword: user.mustChangePassword,
  };
}

interface SessionContextValue {
  /** null once `ready` is true and no one is logged in. */
  user: SessionUser | null;
  isAuthenticated: boolean;
  /** False until the stored session has been checked (and, if present, revalidated against the server). */
  ready: boolean;
  logout: () => Promise<void>;
  /** Called after a successful login page submission to push the new user into context immediately. */
  setUser: (user: StoredUser) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      // There's no client-readable way to check "is there a session" up
      // front anymore — the tokens live in httpOnly cookies, invisible to
      // this code by design. If a non-sensitive cached user profile is
      // sitting in localStorage, show it immediately so a reload paints
      // the signed-in UI instantly instead of blanking to a spinner...
      const stored = getStoredUser();
      if (stored && !cancelled) setUserState(toSessionUser(stored));
      // ...then /auth/me is the real source of truth either way: it
      // succeeds only if the browser actually still holds a valid
      // accessToken cookie (refreshed via api-client's 401 handling if
      // needed), and fails cleanly — same as before — for no session, an
      // expired one, or one invalidated elsewhere (e.g. a password reset).
      try {
        const fresh = await fetchMe();
        if (!cancelled) setUserState(toSessionUser(fresh));
      } catch (err) {
        if (!cancelled) {
          // Only a definitive session failure — a 401 that survived the
          // token-refresh attempt — means "logged out". Transient
          // failures (a dropped mobile connection, a 5xx, the backend
          // still cold-starting on Render's free tier) keep the cached
          // user instead of bouncing a perfectly valid session to the
          // login page; the next successful /auth/me revalidates it.
          if (err instanceof ApiError && err.status === 401 && !err.transient) {
            clearSession();
            setUserState(null);
          }
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const setUser = (next: StoredUser) => setUserState(toSessionUser(next));

  const logout = async () => {
    await logoutRequest();
    setUserState(null);
  };

  const value = useMemo<SessionContextValue>(
    () => ({ user, isAuthenticated: user !== null, ready, logout, setUser }),
    [user, ready],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within a SessionProvider");
  }
  return context;
}

/** Convenience accessor for pages that assume a user is present (i.e. pages
 * already behind the authenticated app shell, which redirects unauthenticated
 * visitors to /login before children ever render). */
export function useEffectiveUser(): SessionUser {
  const { user } = useSession();
  if (!user) {
    throw new Error("useEffectiveUser called outside an authenticated session.");
  }
  return user;
}

/** The campus every list/overview hook should filter to — the admin's
 * active-campus selection for a cross-campus role, or undefined (no
 * filter) for "All Campuses" or for a non-cross-campus role (their own
 * server-side campusScope already handles their scoping). */
export function useActiveCampusFilter(): string | undefined {
  const { user } = useSession();
  return user?.isCrossCampus ? user.campusId || undefined : undefined;
}
