"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession, useActiveCampusFilter } from "@/lib/session";
import { useMyCampus, useCampuses, useSwitchMyCampus } from "@/lib/api/campuses";
import { useAlerts } from "@/lib/api/dashboard";
import { useInbox } from "@/lib/api/messaging";
import { getPathPrefixForRole } from "@/lib/nav";
import { Avatar } from "../ui/avatar";
import { Icon } from "../ui/icon";

export function Topbar({
  title,
  subtitle,
  onOpenMobileNav,
}: {
  title: string;
  subtitle?: string;
  onOpenMobileNav?: () => void;
}) {
  const { user, logout } = useSession();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [campusMenuOpen, setCampusMenuOpen] = useState(false);
  const { data: campus } = useMyCampus();
  // Only a cross-campus role ever renders the campus-switcher dropdown
  // this list feeds — fetching it for everyone else would just 403
  // (no campuses:view permission) on every page load for no benefit.
  const { data: campuses = [] } = useCampuses(!!user?.isCrossCampus);
  const switchCampus = useSwitchMyCampus();
  const campusId = useActiveCampusFilter();
  const isSuperAdmin = user?.role === "super_admin";
  const { data: alerts = [] } = useAlerts(isSuperAdmin ? campusId : undefined);
  const { data: inboxData } = useInbox();
  const hasNotifications = isSuperAdmin ? alerts.length > 0 : (inboxData?.messages.length ?? 0) > 0;
  if (!user) return null;
  const notificationsHref = `${getPathPrefixForRole(user.role)}/notifications`;
  // "All Campuses" mode gates the notifications page too (see access.ts),
  // so hide the bell rather than have it bounce back to the dashboard.
  const showNotifications = !(user.isCrossCampus && !campusId);

  const handleSwitchCampus = async (campusId: string | null) => {
    setCampusMenuOpen(false);
    if (campusId === (campus?.id ?? null)) return;
    try {
      await switchCampus.mutateAsync(campusId);
      // A genuine full reload makes the switch unmistakable — every
      // campus-scoped query refetches from scratch against the new active
      // campus and the Topbar badge confirms it, instead of half-stale
      // client state quietly persisting across the switch.
      window.location.reload();
    } catch {
      // Best-effort — the badge simply won't change if this fails; no
      // dedicated error UI here since it's a low-stakes convenience switch.
    }
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-white/95 backdrop-blur print:hidden">
      <div className="flex items-center gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="rounded-lg p-2 text-navy-900 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold text-navy-900 sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-0.5 hidden truncate text-sm text-muted sm:block">{subtitle}</p>}
        </div>

        {campus && !user.isCrossCampus && (
          <span className="hidden items-center gap-1.5 rounded-full border border-border bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900 md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {campus.name.split(",")[0]}
          </span>
        )}

        {user.isCrossCampus && (
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setCampusMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
              {campus ? campus.name.split(",")[0] : "All Campuses"}
              <Icon name="chevron-down" size={12} className="text-slate-400" />
            </button>
            {campusMenuOpen && (
              <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-border bg-white p-1.5 shadow-lg">
                <p className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Switch Active Campus</p>
                <button
                  type="button"
                  onClick={() => handleSwitchCampus(null)}
                  disabled={switchCampus.isPending}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-50 ${
                    !campus ? "font-semibold text-brand-600" : "text-navy-900"
                  }`}
                >
                  All Campuses
                  {!campus && <Icon name="check-circle" size={14} />}
                </button>
                <div className="my-1 border-t border-border" />
                {campuses
                  .filter((c) => c.status === "Active")
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSwitchCampus(c.id)}
                      disabled={switchCampus.isPending}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-50 ${
                        c.id === campus?.id ? "font-semibold text-brand-600" : "text-navy-900"
                      }`}
                    >
                      {c.name}
                      {c.id === campus?.id && <Icon name="check-circle" size={14} />}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        {showNotifications && (
          <Link href={notificationsHref} className="relative rounded-lg p-2 text-navy-900 hover:bg-slate-100" aria-label="Notifications">
            <Icon name="bell" size={20} />
            {hasNotifications && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-critical" />}
          </Link>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2.5 rounded-lg border border-border px-2 py-1.5 pr-3 hover:bg-slate-50"
          >
            <Avatar seed={user.avatarInitials} size={34} />
            <span className="hidden text-left sm:block">
              <span className="block text-sm font-semibold text-navy-900">{user.name}</span>
              <span className="block text-xs text-muted">{user.roleName}</span>
            </span>
            <Icon name="chevron-down" size={14} className="text-slate-400" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-border bg-white p-2 shadow-lg">
              <div className="px-3 py-2">
                <p className="text-sm font-semibold text-navy-900">{user.name}</p>
                <p className="text-xs text-muted">{user.email}</p>
              </div>
              <div className="my-1 border-t border-border" />
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-critical hover:bg-critical/5"
              >
                <Icon name="logout" size={16} />
                Log Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
