"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ExportReportModal } from "@/components/features/export-report-modal";

export default function AccountantReportsPage() {
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <div>
      <PageHeader
        title="Financial Reports"
        description="Generate and export monthly financial and attendance reports."
        actions={
          <Button onClick={() => setExportOpen(true)}>
            <Icon name="download" size={15} />
            Generate Report
          </Button>
        }
      />

      <Card className="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Icon name="file-bar-chart" size={22} />
        </span>
        <p className="text-base font-bold text-navy-900">Reports are generated on demand</p>
        <p className="max-w-md text-sm text-muted">
          Choose a date range, the modules to include, and a file format — the report is built from live data and
          downloaded (or opened for print preview) immediately, so there's no stored history to browse here.
        </p>
        <Button className="mt-2" onClick={() => setExportOpen(true)}>
          <Icon name="download" size={15} />
          Generate Report
        </Button>
      </Card>

      <ExportReportModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
}
