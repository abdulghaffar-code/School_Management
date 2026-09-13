"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { printCurrentPage } from "@/lib/export";
import { useSession } from "@/lib/session";
import { useAccess, canVisit } from "@/lib/access";
import {
  getReportSections,
  REPORT_DATE_RANGES,
  type ReportModuleId,
  type ReportDateRange,
} from "@/lib/report-data";

const allModuleIds: ReportModuleId[] = ["financial", "attendance", "fee", "salaries"];

const today = new Date();
const generatedOn = today.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
const generatedAt = today.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

function numericCell(value: string | number): number {
  return Number(String(value).replace(/[^0-9.-]/g, "")) || 0;
}

function ReportSectionTable({
  icon,
  title,
  headers,
  rows,
  totalLabel,
  totalValue,
}: {
  icon: "wallet" | "users" | "landmark";
  title: string;
  headers: string[];
  rows: (string | number)[][];
  totalLabel?: string;
  totalValue?: string;
}) {
  return (
    <div className="mt-8 break-inside-avoid">
      <p className="flex items-center gap-2 text-base font-bold text-navy-900">
        <Icon name={icon} size={17} />
        {title}
      </p>
      <div className="mt-3 overflow-hidden rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-navy-900 text-white">
            <tr>
              {headers.map((h, i) => (
                <th key={h} className={`px-4 py-2.5 font-semibold ${i === 0 ? "text-left" : "text-right"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={headers.length} className="px-4 py-6 text-center text-muted">
                  No data for this period.
                </td>
              </tr>
            )}
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-border">
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className={`px-4 py-2.5 text-navy-900 ${cellIndex === 0 ? "text-left" : "text-right"}`}
                  >
                    {typeof cell === "string" && ["Cleared", "Paid", "Success", "Delivered"].includes(cell) ? (
                      <Badge tone="good">{cell}</Badge>
                    ) : typeof cell === "string" && ["Pending", "Late"].includes(cell) ? (
                      <Badge tone="warning">{cell}</Badge>
                    ) : typeof cell === "string" && ["Failed", "Overdue", "Reversed"].includes(cell) ? (
                      <Badge tone="critical">{cell}</Badge>
                    ) : (
                      cell
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {totalLabel && rows.length > 0 && (
              <tr className="border-t border-border bg-brand-50 font-bold text-navy-900">
                <td className="px-4 py-3">{totalLabel}</td>
                <td className="px-4 py-3 text-right" colSpan={headers.length - 1}>
                  {totalValue}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ReportPreviewContent() {
  const searchParams = useSearchParams();
  const { user, ready } = useSession();
  const { data: access, isLoading: accessLoading } = useAccess();
  const router = useRouter();

  // This page lives OUTSIDE the (dashboard) route group, so the AppShell's
  // route guard never runs for it — a signed-out visitor (or a student who
  // guessed the URL) would otherwise see the full financial report render
  // against their (nonexistent) session. Same checks, applied locally:
  // must be logged in AND pass the same reports permission rule.
  const allowed = !!access && canVisit(access, "/super-admin/reports");
  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace("/login");
    } else if (!accessLoading && !allowed) {
      router.replace("/workspace");
    }
  }, [ready, user, accessLoading, allowed, router]);

  const modulesParam = searchParams.get("modules");
  const selectedModules: ReportModuleId[] = modulesParam
    ? modulesParam.split(",").filter((m): m is ReportModuleId => allModuleIds.includes(m as ReportModuleId))
    : allModuleIds;
  const range = (searchParams.get("range") as ReportDateRange | null) ?? "this-month";
  const rangeLabel = REPORT_DATE_RANGES.find((r) => r.id === range)?.label ?? range;

  // Hooks must run unconditionally (rules-of-hooks) — the auth guard's
  // early return below happens AFTER all hooks, and this query stays idle
  // (enabled: false) until the caller is actually authorized.
  const { data: sections, isLoading } = useQuery({
    queryKey: ["report-preview", selectedModules.join(","), range],
    queryFn: () => getReportSections(selectedModules.length ? selectedModules : allModuleIds, range),
    enabled: allowed,
  });

  if (!ready || !user || accessLoading || !allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <Icon name="loader" size={24} className="animate-spin text-brand-500" />
      </div>
    );
  }

  const byModule = Object.fromEntries((sections ?? []).map((s, i) => [selectedModules[i] ?? allModuleIds[i], s]));
  const financial = byModule.financial;
  const attendance = byModule.attendance;
  const fee = byModule.fee;
  const salaries = byModule.salaries;

  const financialTotal = financial ? financial.rows.reduce((sum, row) => sum + numericCell(row[1]), 0) : 0;
  // Only count rows that actually represent money collected/paid out — a
  // reversed transaction and a still-pending salary shouldn't inflate
  // "Total Collected" / "Total Disbursed".
  const feeTotal = fee ? fee.rows.filter((row) => row[4] === "Success").reduce((sum, row) => sum + numericCell(row[1]), 0) : 0;
  const salariesTotal = salaries ? salaries.rows.filter((row) => row[3] === "Paid").reduce((sum, row) => sum + numericCell(row[2]), 0) : 0;
  const attendanceAvg = attendance && attendance.rows.length
    ? Math.round(attendance.rows.reduce((sum, row) => sum + numericCell(row[1]), 0) / attendance.rows.length)
    : null;

  return (
    <div className="min-h-screen bg-surface">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-brand-50 px-6 py-4 print:hidden">
        <Link href="/super-admin/dashboard" className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          <Icon name="arrow-left" size={16} />
          Back to Dashboard
        </Link>
        <p className="hidden text-sm font-bold text-navy-900 sm:block">EWE Report System</p>
        <Button size="sm" onClick={printCurrentPage} disabled={isLoading}>
          <Icon name="printer" size={14} />
          Print
        </Button>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-10 print:max-w-none print:px-0 print:py-0">
        <div className="rounded-2xl border-t-4 border-navy-900 bg-white p-8 shadow-sm print:rounded-none print:border-t-0 print:shadow-none">
          <div className="flex items-start justify-between border-b border-border pb-5">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <Icon name="cap" size={24} />
              </span>
              <div>
                <p className="text-xl font-extrabold text-navy-900">EWE School</p>
                <p className="text-sm font-semibold text-brand-600">Main Campus, London Central</p>
              </div>
            </div>
            <div className="text-right">
              <Badge tone="info">Official Document</Badge>
              <p className="mt-2 text-xs text-muted">Generated on</p>
              <p className="text-sm font-semibold text-navy-900">{generatedOn}, {generatedAt}</p>
            </div>
          </div>

          <div className="mt-6 text-center">
            <h1 className="text-xl font-extrabold uppercase tracking-wide text-navy-900">
              Comprehensive School Report
            </h1>
            <p className="mt-2 border-t border-border pt-3 text-sm text-muted">Reporting Period: {rangeLabel}</p>
          </div>

          {isLoading ? (
            <p className="mt-8 text-center text-sm text-muted">Loading report data...</p>
          ) : (
            <>
              {selectedModules.includes("financial") && financial && (
                <ReportSectionTable
                  icon="wallet"
                  title={financial.title}
                  headers={financial.headers}
                  rows={financial.rows}
                  totalLabel="Total Net"
                  totalValue={`PKR ${financialTotal.toLocaleString()}`}
                />
              )}

              {selectedModules.includes("attendance") && attendance && (
                <ReportSectionTable
                  icon="users"
                  title={attendance.title}
                  headers={attendance.headers}
                  rows={attendance.rows}
                  totalLabel="Average Student Attendance"
                  totalValue={attendanceAvg !== null ? `${attendanceAvg}%` : "—"}
                />
              )}

              {selectedModules.includes("fee") && fee && (
                <ReportSectionTable
                  icon="wallet"
                  title={fee.title}
                  headers={fee.headers}
                  rows={fee.rows}
                  totalLabel="Total Collected"
                  totalValue={`PKR ${feeTotal.toLocaleString()}`}
                />
              )}

              {selectedModules.includes("salaries") && salaries && (
                <ReportSectionTable
                  icon="landmark"
                  title={salaries.title}
                  headers={salaries.headers}
                  rows={salaries.rows}
                  totalLabel="Total Disbursed"
                  totalValue={`PKR ${salariesTotal.toLocaleString()}`}
                />
              )}

              {selectedModules.length === 0 && (
                <p className="mt-8 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">
                  No report modules were selected for this export.
                </p>
              )}
            </>
          )}

          <div className="mt-10 flex flex-col justify-between gap-6 border-t border-border pt-6 text-sm text-muted sm:flex-row">
            <p className="max-w-sm">
              This report is system generated and verified by the central administration office. For
              discrepancies, please contact finance@eweschool.edu.
            </p>
            <div className="text-center">
              <p className="text-lg font-bold italic text-slate-300">Verified</p>
              <p className="mt-1 border-t border-border pt-1 text-xs font-semibold text-navy-900">Authorized Signature</p>
              <p className="text-xs text-muted">Office of the Principal</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ExportedReportPreviewPage() {
  return (
    <Suspense fallback={null}>
      <ReportPreviewContent />
    </Suspense>
  );
}
