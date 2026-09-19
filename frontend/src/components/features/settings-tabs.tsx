"use client";

import { useAccess, canVisit } from "@/lib/access";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Card } from "@/components/ui/card";

const tabs = [
  { label: "Role", href: "/super-admin/settings/roles" },
  { label: "Period", href: "/super-admin/settings/period" },
  { label: "Profile", href: "/super-admin/settings/profile" },
  { label: "Departments", href: "/super-admin/settings/departments" },
  { label: "Subject and Fee", href: "/super-admin/settings/subjects-fee" },
  { label: "Class Migrate", href: "/super-admin/settings/class-migration" },
  { label: "Holidays", href: "/super-admin/settings/holidays" },
  { label: "Message setup", href: "/super-admin/settings/messaging" },
  { label: "Trash", href: "/super-admin/settings/trash" },
];

export function SettingsTabs() {
  const pathname = usePathname();
  const { data: access } = useAccess();

  return (
    <Card className="mb-6 p-1.5">
      <div className="flex flex-wrap gap-1.5">
        {tabs.filter((tab) => canVisit(access, tab.href)).map((tab) => {
          const active = pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                active ? "bg-brand-500 text-white shadow-sm" : "text-navy-900 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </Card>
  );
}
