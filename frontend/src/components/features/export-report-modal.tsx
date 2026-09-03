"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Icon, type IconName } from "@/components/ui/icon";
import { reportModules, getReportSections, REPORT_DATE_RANGES, type ReportModuleId, type ReportDateRange } from "@/lib/report-data";
import { downloadCsvReport, downloadExcelReport, downloadPdfReport } from "@/lib/export";

const formats: { id: "pdf" | "excel" | "csv"; label: string; icon: IconName }[] = [
  { id: "pdf", label: "PDF", icon: "file-bar-chart" },
  { id: "excel", label: "Excel", icon: "clipboard" },
  { id: "csv", label: "CSV", icon: "list-checks" },
];


export function ExportReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [selected, setSelected] = useState<ReportModuleId[]>(["financial"]);
  const [format, setFormat] = useState<"pdf" | "excel" | "csv">("pdf");
  const [range, setRange] = useState<ReportDateRange>("this-month");
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);

  const toggleModule = (id: ReportModuleId) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));
    setError("");
  };

  const rangeLabel = REPORT_DATE_RANGES.find((r) => r.id === range)?.label ?? range;

  const handleDownload = async () => {
    if (selected.length === 0) {
      setError("Select at least one report module before exporting.");
      return;
    }

    setError("");
    setGenerating(true);
    try {
      const sections = await getReportSections(selected, range);
      const stamp = new Date().toISOString().slice(0, 10);

      if (format === "csv") {
        downloadCsvReport(`ewe-report-${stamp}.csv`, sections);
      } else if (format === "excel") {
        downloadExcelReport(`ewe-report-${stamp}.xls`, sections);
      } else {
        // PDF: build and download a real .pdf file directly, no print dialog.
        await downloadPdfReport(`ewe-report-${stamp}.pdf`, "Comprehensive School Report", rangeLabel, sections);
      }
      onClose();
    } catch {
      setError("Unable to generate the report. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const handlePreviewAndPrint = () => {
    if (selected.length === 0) {
      setError("Select at least one report module before previewing.");
      return;
    }
    const params = new URLSearchParams({ modules: selected.join(","), range });
    onClose();
    router.push(`/super-admin/reports?${params.toString()}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export Dashboard Report"
      description="Select your preferred file format and data range for export"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {format === "pdf" && (
            <Button variant="outline" onClick={handlePreviewAndPrint}>
              <Icon name="printer" size={15} />
              Preview and Print
            </Button>
          )}
          <Button onClick={handleDownload} disabled={generating}>
            <Icon name="download" size={15} />
            {generating ? "Generating..." : "Download Report"}
          </Button>
        </>
      }
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Report Modules</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {reportModules.map((mod) => (
            <label
              key={mod.id}
              className="flex items-center gap-2.5 rounded-lg border border-border px-3.5 py-3 text-sm text-navy-900 hover:border-brand-200"
            >
              <input
                type="checkbox"
                checked={selected.includes(mod.id)}
                onChange={() => toggleModule(mod.id)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              {mod.label}
            </label>
          ))}
        </div>
        {error && <p className="mt-2 text-sm text-critical">{error}</p>}

        <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted">Date Range</p>
        <Select className="mt-3" value={range} onChange={(e) => setRange(e.target.value as ReportDateRange)}>
          {REPORT_DATE_RANGES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </Select>

        <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted">File Format</p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          {formats.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFormat(item.id)}
              className={`flex flex-col items-center gap-2 rounded-lg border px-4 py-4 text-sm font-semibold ${
                format === item.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border text-navy-900 hover:bg-slate-50"
              }`}
            >
              <Icon name={item.icon} size={18} />
              {item.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          {format === "pdf"
            ? "Download saves a real .pdf file directly. Preview and Print opens a print ready page instead."
            : `Downloads a real .${format === "excel" ? "xls" : "csv"} file with the selected modules.`}
        </p>
      </div>
    </Modal>
  );
}
