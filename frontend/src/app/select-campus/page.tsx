"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { useCampuses } from "@/lib/api/campuses";

export default function SelectCampusPage() {
  const router = useRouter();
  const { data: campuses = [], isLoading } = useCampuses();

  return (
    <div className="flex min-h-screen flex-col items-center bg-surface px-4 py-16">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold uppercase tracking-wide text-navy-900">Select Campus</h1>
        <p className="mt-2 text-sm text-muted">
          Choose a campus branch to manage its academic and administrative operations.
        </p>
      </div>

      {isLoading && <p className="mt-10 text-sm text-muted">Loading campuses...</p>}

      <div className="mt-10 grid w-full max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {campuses.map((campus) => (
          <div key={campus.id} className="flex flex-col rounded-2xl border border-border bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-border bg-slate-50 px-6 py-5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm">
                <Icon name="building" size={20} />
              </span>
              <p className="text-lg font-bold text-navy-900">{campus.name}</p>
            </div>
            <div className="flex-1 space-y-2 px-6 py-5 text-sm text-muted">
              <p className="flex items-center gap-2">
                <Icon name="pin" size={15} />
                {campus.location}
              </p>
              <p className="flex items-center gap-2">
                <Icon name="users" size={15} />
                {campus.activeStudents.toLocaleString()} Active Students
              </p>
            </div>
            <div className="px-6 pb-6">
              <Button className="w-full" onClick={() => router.push("/super-admin/dashboard")}>
                Enter Dashboard
                <Icon name="arrow-right" size={15} />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Link href="/" className="mt-10 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700">
        <Icon name="arrow-left" size={14} />
        Back to Home
      </Link>
    </div>
  );
}
