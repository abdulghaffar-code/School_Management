"use client";

import { useState, type ChangeEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { downloadCsvReport } from "@/lib/export";
import { ApiError } from "@/lib/api-client";
import {
  downloadImportTemplate,
  useImportStudents,
  useImportTeachers,
  type BulkImportFailure,
  type BulkImportResult,
} from "@/lib/api/bulkImport";

type Step = "intro" | "upload" | "results";

/** Which entity this copy of the wizard serves — the Students page mounts
 * it with "students", the Teachers page with "teachers", so each download
 * is a single-sheet template and each upload runs one endpoint. */
export type BulkImportEntity = "students" | "teachers";

const ENTITY_LABEL = { students: "Students", teachers: "Teachers" } as const;

interface ImportRun {
  label: "Students" | "Teachers";
  result: BulkImportResult<{ row: number; name: string }>;
}

/**
 * Self-service bulk import wizard: download a template (server-generated,
 * required columns marked red — see bulkImport.service.js on the
 * backend), fill it in, upload it back. The `entity` prop scopes the whole
 * flow to one section — Students page → students-only template + student
 * import, Teachers page → teachers-only template + teacher import — so
 * staff never see the other section's sheet at all. Each result is a
 * partial-success report (X created, Y failed with per-row reasons),
 * never all-or-nothing, so a handful of bad rows never blocks the rest.
 */
export function BulkImportModal({
  open,
  onClose,
  entity = "students",
}: {
  open: boolean;
  onClose: () => void;
  entity?: BulkImportEntity;
}) {
  const label = ENTITY_LABEL[entity];
  const [step, setStep] = useState<Step>("intro");
  const [file, setFile] = useState<File | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [runs, setRuns] = useState<ImportRun[]>([]);

  const importStudents = useImportStudents();
  const importTeachers = useImportTeachers();
  const activeImport = entity === "students" ? importStudents : importTeachers;
  const isPending = activeImport.isPending;

  const resetAndClose = () => {
    setStep("intro");
    setFile(null);
    setError("");
    setRuns([]);
    onClose();
  };

  const handleDownloadTemplate = async () => {
    setDownloading(true);
    setError("");
    try {
      await downloadImportTemplate(entity);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to download the template. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFile(e.target.files?.[0] ?? null);
    setError("");
  };

  const runImport = async () => {
    if (!file) {
      setError("Please choose the filled-in template file first.");
      return;
    }
    setError("");
    try {
      const mutation = entity === "students" ? importStudents : importTeachers;
      const result = await mutation.mutateAsync(file);
      setRuns((prev) => [...prev, { label, result }]);
      setStep("results");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Unable to import ${label.toLowerCase()}. Please try again.`);
    }
  };

  const downloadFailedReport = (run: ImportRun) => {
    downloadCsvReport(`bulk-import-${run.label.toLowerCase()}-failed-rows.csv`, [
      {
        title: `${run.label} — rows that failed to import`,
        headers: ["Row", "Name", "Reason"],
        rows: run.result.failed.map((f) => [f.row, f.name, f.error]),
      },
    ]);
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Import from Excel"
      description={`Bulk-add ${label.toLowerCase()} from a spreadsheet`}
      width="max-w-3xl"
      footer={
        step === "results" ? (
          <>
            <Button variant="outline" onClick={() => setStep("upload")}>
              Import Another File
            </Button>
            <Button onClick={resetAndClose}>Done</Button>
          </>
        ) : (
          <Button variant="outline" onClick={resetAndClose}>
            Close
          </Button>
        )
      }
    >
      {step === "intro" && (
        <div className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Step 1</p>
            <p className="mt-1 text-sm text-navy-900">
              Download the {label.toLowerCase()} template. It has just the one {label.toLowerCase()} sheet (required
              fields marked in red, optional in grey) plus an Instructions sheet listing your existing
              {entity === "students" ? " campuses and grades" : " campuses and departments"}. Fill in one row per
              {entity === "students" ? " student" : " teacher"}.
            </p>
            <Button variant="outline" className="mt-3" onClick={handleDownloadTemplate} disabled={downloading}>
              <Icon name="download" size={15} />
              {downloading ? "Preparing..." : "Download Template"}
            </Button>
          </div>
          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Step 2</p>
            <p className="mt-1 text-sm text-navy-900">
              Come back here and upload the filled-in file. Campus names must already exist;
              {entity === "students" ? " Grade" : " Department"} and
              {entity === "students" ? " Section" : " Subject"} names are created automatically if they&apos;re new.
            </p>
            <Button className="mt-3" onClick={() => setStep("upload")}>
              <Icon name="upload" size={15} />
              I have my file — Continue
            </Button>
          </div>
          {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
        </div>
      )}

      {step === "upload" && (
        <div className="space-y-5">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-navy-900">Filled-in template file</span>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="block w-full rounded-lg border border-dashed border-border px-3.5 py-6 text-sm text-navy-900 file:mr-4 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
            />
            {file && <p className="mt-1.5 text-xs text-muted">Selected: {file.name}</p>}
          </div>

          <Button variant="outline" className="w-full" onClick={runImport} disabled={isPending}>
            <Icon name={entity === "students" ? "user-plus" : "user-check"} size={15} />
            {isPending ? "Importing..." : `Import ${label} from this file`}
          </Button>

          <p className="text-xs text-muted">
            This import reads the {label} sheet of the uploaded workbook — rows in any other sheet are ignored.
          </p>

          {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
        </div>
      )}

      {step === "results" && (
        <div className="space-y-6">
          {runs.map((run, index) => (
            <div key={index}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-navy-900">{run.label}</p>
                <div className="flex items-center gap-4 text-sm">
                  <span className="font-semibold text-good">{run.result.summary.created} created</span>
                  {run.result.summary.failed > 0 && (
                    <span className="font-semibold text-critical">{run.result.summary.failed} failed</span>
                  )}
                </div>
              </div>

              {run.result.failed.length > 0 && (
                <>
                  <Table className="mt-3">
                    <THead>
                      <tr>
                        <Th>Row</Th>
                        <Th>Name</Th>
                        <Th>Reason</Th>
                      </tr>
                    </THead>
                    <tbody>
                      {run.result.failed.map((f: BulkImportFailure) => (
                        <Tr key={f.row}>
                          <Td>{f.row}</Td>
                          <Td>{f.name}</Td>
                          <Td className="text-critical">{f.error}</Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => downloadFailedReport(run)}>
                    <Icon name="download" size={14} />
                    Download failed-rows report
                  </Button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
