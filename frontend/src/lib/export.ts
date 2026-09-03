export interface ReportSection {
  title: string;
  headers: string[];
  rows: (string | number)[][];
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function escapeHtmlCell(value: string | number): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Builds a single CSV file from one or more report sections and downloads it. */
export function downloadCsvReport(filename: string, sections: ReportSection[]) {
  const lines: string[] = [];
  sections.forEach((section, index) => {
    if (index > 0) lines.push("");
    lines.push(section.title);
    lines.push(section.headers.map(escapeCsvCell).join(","));
    section.rows.forEach((row) => {
      lines.push(row.map(escapeCsvCell).join(","));
    });
  });
  downloadBlob(lines.join("\r\n"), filename, "text/csv;charset=utf-8;");
}

/** Builds an HTML table workbook that Excel opens natively, and downloads it
 * with an .xls extension. This avoids pulling in a spreadsheet library while
 * still producing a real file Excel, Sheets, and Numbers can all open. */
export function downloadExcelReport(filename: string, sections: ReportSection[]) {
  const tables = sections
    .map((section) => {
      const headerRow = section.headers.map((h) => `<th style="background:#0d1c3a;color:#fff;padding:6px 10px;text-align:left;">${escapeHtmlCell(h)}</th>`).join("");
      const bodyRows = section.rows
        .map(
          (row) =>
            `<tr>${row.map((cell) => `<td style="padding:6px 10px;border:1px solid #e3e7f0;">${escapeHtmlCell(cell)}</td>`).join("")}</tr>`,
        )
        .join("");
      return `<h3 style="font-family:sans-serif;">${escapeHtmlCell(section.title)}</h3><table style="border-collapse:collapse;font-family:sans-serif;font-size:13px;margin-bottom:24px;"><thead><tr>${headerRow}</tr></thead><tbody>${bodyRows}</tbody></table>`;
    })
    .join("");

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body>${tables}</body></html>`;
  downloadBlob(html, filename, "application/vnd.ms-excel;charset=utf-8;");
}

/** Opens the browser's native print dialog on the current page, so the user
 * can save the on-screen report as a PDF without any server or PDF library. */
export function printCurrentPage() {
  window.print();
}

/** Builds a real, multi page PDF from one or more report sections and
 * downloads it directly, no print dialog and no navigation required. */
export async function downloadPdfReport(
  filename: string,
  reportTitle: string,
  rangeLabel: string,
  sections: ReportSection[],
) {
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new JsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  doc.setFillColor(13, 28, 58);
  doc.rect(0, 0, pageWidth, 70, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text("EWE School", margin, 32);
  doc.setFontSize(10);
  doc.text("Main Campus, London Central", margin, 50);

  doc.setTextColor(15, 30, 60);
  doc.setFontSize(14);
  doc.text(reportTitle, margin, 100);
  doc.setFontSize(10);
  doc.setTextColor(100, 110, 130);
  doc.text(`Reporting Period: ${rangeLabel}`, margin, 118);
  doc.text(`Generated on ${new Date().toLocaleString("en-US")}`, margin, 132);

  let cursorY = 155;

  sections.forEach((section) => {
    doc.setFontSize(12);
    doc.setTextColor(15, 30, 60);
    doc.text(section.title, margin, cursorY);

    autoTable(doc, {
      startY: cursorY + 10,
      head: [section.headers],
      body: section.rows.map((row) => row.map(String)),
      margin: { left: margin, right: margin },
      headStyles: { fillColor: [13, 28, 58], textColor: [255, 255, 255], fontSize: 9 },
      bodyStyles: { fontSize: 9, textColor: [15, 30, 60] },
      alternateRowStyles: { fillColor: [245, 247, 251] },
    });

    // jspdf-autotable attaches the final cursor position onto the doc instance.
    const withAutoTable = doc as unknown as { lastAutoTable?: { finalY: number } };
    cursorY = (withAutoTable.lastAutoTable?.finalY ?? cursorY) + 30;

    if (cursorY > doc.internal.pageSize.getHeight() - 100) {
      doc.addPage();
      cursorY = 40;
    }
  });

  doc.save(filename);
}
