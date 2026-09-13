"use client";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { useAccess, canVisit } from "@/lib/access";
import { sharedStaffNav } from "@/lib/nav";
import { useSession } from "@/lib/session";

export default function WorkspacePage() {
  const { user } = useSession();
  const { data: access } = useAccess();
  const items = sharedStaffNav.filter((item) => canVisit(access, item.href));
  return <div><PageHeader title="Your workspace" description={`Signed in as ${user?.roleName ?? "Staff"}. Open an available module below.`} />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((item) => <Link key={item.href} href={item.href}><Card className="p-6 font-semibold hover:bg-slate-50">{item.label}</Card></Link>)}</div>
    {items.length === 0 && <p className="text-muted">No modules are available. Ask your school administrator to review your role permissions.</p>}
  </div>;
}
