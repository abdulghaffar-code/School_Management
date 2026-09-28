/**
 * Thin fetch wrapper around the real EWE backend (Express + Prisma +
 * PostgreSQL, see /backend). Handles the app's response envelope
 * ({ success, data } / { success: false, error }), and transparently
 * refreshes an expired access token once before giving up and forcing a
 * re-login.
 *
 * Auth tokens are NOT handled here at all — they live in httpOnly cookies
 * set by the backend (see backend/src/utils/cookies.js), which no page
 * script (this file included) can read or write. `credentials: "include"`
 * on every request is what makes the browser attach them; there is no
 * Authorization header and nothing token-shaped in localStorage.
 */

// Production calls the same-origin `/api` path, which next.config.ts
// rewrites to the real backend — this keeps the auth cookies first-party
// (iOS Safari blocks the cross-origin third-party cookies the backend used
// to set, which made login bounce straight back to the sign-in page).
// Local dev keeps using the absolute localhost URL so it works without the
// rewrite plumbing.
// Production ALWAYS talks to this origin's own /api path (next.config.ts
// rewrites it to the real backend), even when NEXT_PUBLIC_API_URL is set
// to an absolute backend URL. Going cross-origin in production is a
// footgun: the API becomes a second origin, so every call — login
// included — needs the backend's CORS_ORIGIN to list this exact Vercel
// domain. A domain missing from that list blocks login outright with a
// CORS error no matter how correct the credentials are (which is exactly
// what happened on a freshly-renamed Vercel domain), and the session
// cookies become third-party, which iOS Safari drops. Dev keeps honoring
// NEXT_PUBLIC_API_URL (defaulting to http://localhost:5000/api).
const API_BASE_URL =
  process.env.NODE_ENV === "production"
    ? "/api"
    : process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api";

const USER_KEY = "ewe.auth.user";

export class ApiError extends Error {
  status: number;
  details?: Record<string, string[]>;
  /** True when the failure was a network/server hiccup rather than a
   * definitive rejection — session hydration must NOT treat this as a
   * logged-out condition. */
  transient: boolean;

  constructor(status: number, message: string, details?: Record<string, string[]>, transient = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    this.transient = transient;
  }
}

// ---------------------------------------------------------------------------
// User cache — localStorage, but only ever the non-sensitive display
// profile (id/name/email/role/campusId), never a credential. This is
// purely a UX optimization so a reload can paint the signed-in UI
// instantly instead of blanking to a spinner while /auth/me confirms the
// session — session.tsx always revalidates it against the server anyway.
// Every access is guarded because these helpers can run during SSR/build
// where `window` does not exist.
// ---------------------------------------------------------------------------

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: string;
  roleName: string;
  campusId: string | null;
  isCrossCampus: boolean;
  mustChangePassword: boolean;
}

export function getStoredUser(): StoredUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as StoredUser) : null;
  } catch {
    return null;
  }
}

export function storeUser(user: StoredUser) {
  try {
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // localStorage unavailable (private browsing, etc.) — the in-memory
    // session context still updates; this just won't survive a reload.
  }
}

/** Same as storeUser — kept as an alias so call sites that only ever mean
 * "refresh the cached user" (e.g. after switching active campus) read
 * clearly without implying anything token-related happens here. */
export const updateStoredUser = storeUser;

export function clearSession() {
  try {
    window.localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Request helper
// ---------------------------------------------------------------------------

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  /** Set false for endpoints where a 401 is an expected outcome to surface
   * directly (wrong password on login, an unknown email on recover, etc.)
   * rather than something to retry after a token refresh. */
  auth?: boolean;
  /** Internal — prevents infinite refresh loops. */
  _isRetry?: boolean;
}

// Multiple requests can 401 at the same moment (e.g. a page firing several
// fetches right as the access token expires); they all await the same
// in-flight refresh instead of each racing to refresh separately.
let refreshPromise: Promise<boolean> | null = null;

async function performRefresh(): Promise<boolean> {
  let res: Response;
  try {
    // No body, no Authorization header — the httpOnly refreshToken cookie
    // (scoped to /api/auth) travels automatically because of
    // credentials: "include". If it's missing or expired the backend just
    // 401s and this returns false, same as before.
    res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Network-level failure (dropped mobile connection, etc.) — the
    // refresh token may still be perfectly valid. This is NOT a logged-out
    // condition: throw so the caller keeps the session instead of bouncing
    // to the login page over a flaky link.
    throw new ApiError(0, "Network error while renewing your session. Please try again.", undefined, true);
  }

  let json: { success?: boolean; data?: { user?: StoredUser } } = {};
  try {
    json = await res.json();
  } catch {
    // Non-JSON body (proxy hiccup, backend still booting) — same story as
    // a network error: the token may be fine, the response just wasn't.
  }

  // A 401 from /auth/refresh is the ONE definitive "session is gone"
  // signal (missing, expired, or revoked refresh token). Anything else —
  // 5xx, empty/malformed body — is a server-side hiccup (e.g. Render's
  // free tier cold-starting for 30-50s) and must NOT log the user out.
  if (res.status === 401) return false;
  if (!res.ok || !json.success || !json.data?.user) {
    throw new ApiError(res.status, "Unable to renew your session. Please try again.", undefined, true);
  }

  storeUser(json.data.user);
  return true;
}

function buildUrl(path: string, query?: RequestOptions["query"]) {
  // `new URL` needs an absolute input; a relative API base (production's
  // "/api") is resolved against the current origin.
  const base = API_BASE_URL.startsWith("/")
    ? `${typeof window !== "undefined" ? window.location.origin : ""}${API_BASE_URL}`
    : API_BASE_URL;
  const url = new URL(`${base}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** Shared by apiFetch and apiFetchMultipart below: unwraps the app's
 * { success, data } / { success: false, error } envelope, and on a 401
 * transparently refreshes the access token once before retrying — the one
 * piece of logic both request shapes need identically. `retry(isRetry)`
 * re-issues the original request (JSON or multipart) with `_isRetry: true`
 * baked in, so a still-401 response after a successful refresh doesn't
 * loop forever. */
async function handleResponse<T>(res: Response, auth: boolean, isRetry: boolean, retry: (isRetry: true) => Promise<T>): Promise<T> {
  // A 204 or an empty body has nothing to parse.
  const text = await res.text();
  let json: { success?: boolean; data?: unknown; error?: { message?: string; details?: Record<string, string[]> } };
  try {
    json = text ? JSON.parse(text) : { success: res.ok };
  } catch {
    // Non-JSON body — the one real-world case is Vercel's edge firewall
    // answering a challenged request with its "Security Checkpoint" HTML
    // page (403, X-Vercel-Mitigated: challenge). An XHR can never solve
    // that JS challenge, so surface a clear, retryable message instead of
    // letting JSON.parse throw a raw SyntaxError at the UI. Marked
    // transient so session hydration doesn't read it as "logged out".
    throw new ApiError(
      res.status,
      res.status === 403
        ? "A security check blocked this request. Please refresh the page and try again."
        : "Unexpected server response. Please try again.",
      undefined,
      true,
    );
  }

  if (res.status === 401 && auth && !isRetry) {
    let refreshed: boolean;
    try {
      refreshed = await (refreshPromise ??= performRefresh().finally(() => {
        refreshPromise = null;
      }));
    } catch {
      // The refresh request itself failed (network drop, backend cold
      // start...). The session may still be valid, so this is NOT a
      // logout: surface a transient 401 to the caller without clearing
      // the session or redirecting — the next request will try to refresh
      // again and succeed once the connection recovers.
      throw new ApiError(401, "Unable to renew your session. Please check your connection and try again.", undefined, true);
    }
    if (refreshed) {
      return retry(true);
    }
    clearSession();
    // A hard navigation (not router.push) is deliberate here: this is a
    // plain module with no access to a Next.js router, and a full reload
    // guarantees every component's in-memory state is wiped along with the
    // expired session rather than just the URL changing underneath it.
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
    throw new ApiError(401, "Your session has expired. Please log in again.");
  }

  if (!json.success) {
    throw new ApiError(res.status, json.error?.message ?? "Something went wrong.", json.error?.details);
  }

  return json.data as T;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, query, auth = true, _isRetry = false } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";

  // credentials: "include" on every request (not just auth-required ones)
  // — the accessToken cookie simply won't exist yet before login, so it's
  // harmless to include here too, and login's own response needs this to
  // even be present for the browser to accept ITS Set-Cookie in the first
  // place (frontend and backend are different origins — different ports —
  // so cookies aren't sent or stored cross-origin without this).
  const res = await fetch(buildUrl(path, query), {
    method,
    headers,
    credentials: "include",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  return handleResponse<T>(res, auth, _isRetry, () => apiFetch<T>(path, { ...options, _isRetry: true }));
}

/** Multipart-form-data variant of apiFetch, used only by the bulk-import
 * file upload — everything else in this app sends plain JSON. Deliberately
 * omits the Content-Type header so the browser sets the multipart boundary
 * itself; setting it manually here would produce a malformed request the
 * backend's multer middleware can't parse. */
export async function apiFetchMultipart<T>(
  path: string,
  formData: FormData,
  options: { auth?: boolean; _isRetry?: boolean } = {},
): Promise<T> {
  const { auth = true, _isRetry = false } = options;

  const res = await fetch(buildUrl(path), {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  return handleResponse<T>(res, auth, _isRetry, () => apiFetchMultipart<T>(path, formData, { ...options, _isRetry: true }));
}

export { API_BASE_URL };
