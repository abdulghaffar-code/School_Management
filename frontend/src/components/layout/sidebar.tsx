"use client";

import { useAccess, canVisit, allCampusesMode } from "@/lib/access";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon, type IconName } from "../ui/icon";
import { getNavForRole, sharedStaffNav } from "@/lib/nav";
import { useSession } from "@/lib/session";
import { RegistrationChooserModal } from "@/components/features/registration-chooser-modal";
import { AddStudentModal } from "@/components/features/add-student-modal";
import { AddTeacherModal } from "@/components/features/add-teacher-modal";
import { useToast, Toast } from "@/components/ui/toast";

export function Sidebar({
  variant = "desktop",
  onNavigate,
}: {
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useSession();
  const [chooserOpen, setChooserOpen] = useState(false);
  const [registering, setRegistering] = useState<"staff" | "student" | null>(null);
  const { toast, showToast, dismiss } = useToast();
  const { data: access } = useAccess();
  if (!user) return null;
  const ownItems = getNavForRole(user.role);
  const extraItems = ["student", "parent", "super_admin"].includes(user.role) ? [] : sharedStaffNav;
  const items = [...ownItems, ...extraItems].filter((item, index, all) => canVisit(access, item.href) && all.findIndex((other) => other.href === item.href) === index);
  if (!ownItems.length) items.unshift({label: "Workspace", href: "/workspace", icon: "grid"});
  // "All Campuses" mode: the sidebar collapses to the two modules that make
  // sense without a campus selected (aggregate Dashboard, Campus management
  // for creating/picking the first one) — same allowlist as canVisit's gate.
  if (allCampusesMode(access) && !items.some((item) => item.href === "/super-admin/campus")) {
    items.push({ label: "Campus", href: "/super-admin/campus", icon: "building" });
  }

  const handleLogout = async () => {
    onNavigate?.();
    await logout();
    router.push("/login");
  };

  return (
    <>
    <aside
      className={
        variant === "desktop"
          ? "fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-navy-950 text-white lg:flex print:hidden"
          : "flex h-full w-72 flex-col bg-navy-950 text-white print:hidden"
      }
    >
      <div className="flex items-center gap-3 px-6 py-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500">
          <Icon name="cap" size={20} />
        </span>
        <div>
          <p className="text-lg font-bold leading-tight">EWE School</p>
          <p className="text-xs text-white/50">Academic Excellence</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-4 pb-4">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? "bg-brand-500 text-white shadow-sm" : "text-white/70 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon name={item.icon as IconName} size={18} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-4 px-4 pb-6">
        {user.role === "super_admin" && (
          <button
            type="button"
            onClick={() => setChooserOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            <Icon name="plus" size={16} />
            New Registration
          </button>
        )}
        <div className="space-y-1 border-t border-white/10 pt-4">
          {canVisit(access, "/super-admin/settings/roles") && (
            <Link
              href="/super-admin/settings/roles"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/70 hover:bg-white/5 hover:text-white"
            >
              <Icon name="settings" size={18} />
              Settings
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/70 hover:bg-white/5 hover:text-white"
          >
            <Icon name="logout" size={18} />
            Logout
          </button>
        </div>
      </div>
    </aside>

    {/* Only ever opened via the "New Registration" button above, which is
        itself super-admin-gated — not mounting these for other roles avoids
        their internal useCampuses()/etc. queries firing (and 403ing) on
        every single page load for a teacher/student/parent/accountant,
        since a mounted component's hooks run regardless of its `open` prop. */}
    {user.role === "super_admin" && (
      <>
        <RegistrationChooserModal
          open={chooserOpen}
          onClose={() => setChooserOpen(false)}
          onPick={(kind) => {
            setChooserOpen(false);
            setRegistering(kind);
          }}
        />
        <AddStudentModal
          open={registering === "student"}
          onClose={() => setRegistering(null)}
          onEnrolled={(student) => {
            setRegistering(null);
            showToast("Student enrolled", `${student.name} has been added to ${student.className}.`);
          }}
        />
        <AddTeacherModal
          open={registering === "staff"}
          onClose={() => setRegistering(null)}
          onAdded={(teacher) => {
            setRegistering(null);
            showToast("Teacher added", `${teacher.name} has been added.`);
          }}
        />
      </>
    )}
    <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}
