"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAccess, canVisit } from "@/lib/access";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { Icon } from "../ui/icon";
import { getNavForRole, getRoleFromPath, roleHome } from "@/lib/nav";
import { useSession } from "@/lib/session";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, ready } = useSession();
  const { data: access, isLoading: accessLoading, isError: accessError, refetch } = useAccess();
  const pathRole = getRoleFromPath(pathname);

  // Route guard: every page under this shell requires a real, logged-in
  // session, and a role only ever sees its own section — the backend
  // independently enforces this on every request too (RBAC + campus
  // scoping), so this redirect is purely a UX shortcut, not the real
  // security boundary.
  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (access && !canVisit(access, pathname)) {
      const home = roleHome[user.role];
      router.replace(home && canVisit(access, home) ? home : "/workspace");
    }
  }, [ready, user, access, pathname, router]);

  if (accessError && user) return <div className="p-8">Unable to load your permissions. <button onClick={() => refetch()}>Retry</button></div>;

  if (!ready || !user || accessLoading || !canVisit(access, pathname)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <Icon name="loader" size={24} className="animate-spin text-brand-500" />
      </div>
    );
  }

  const effectiveRole = pathRole ?? user.role;
  const items = getNavForRole(effectiveRole);
  const activeItem =
    items.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)) ?? items[0];
  const moduleTitle = activeItem ? `EWE ${activeItem.label}` : "EWE School";

  return (
    <div className="min-h-screen bg-surface">
      <Sidebar />

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative">
            <Sidebar variant="mobile" onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-64 print:pl-0">
        <Topbar title={moduleTitle} onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
  showBack = false,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  breadcrumb?: React.ReactNode;
  showBack?: boolean;
}) {
  const router = useRouter();

  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        {breadcrumb && <div className="mb-2 text-sm text-muted">{breadcrumb}</div>}
        <div className="flex items-center gap-3">
          {showBack && (
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Go back"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-white text-navy-900 shadow-sm hover:bg-slate-50 print:hidden"
            >
              <Icon name="arrow-left" size={17} />
            </button>
          )}
          <h2 className="min-w-0 text-2xl font-extrabold text-navy-900 sm:text-3xl">{title}</h2>
        </div>
        {description && (
          <p className={`mt-1.5 max-w-2xl text-sm text-muted ${showBack ? "sm:ml-12" : ""}`}>{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-3 print:hidden">{actions}</div>}
    </div>
  );
}
