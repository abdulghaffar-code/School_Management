/**
 * Defensive reader for bulk-import workbooks.
 *
 * ExcelJS's SAX-based parser is namespace-prefix-sensitive: it only
 * recognizes the DEFAULT-namespace form of SpreadsheetML
 * (`<worksheet xmlns="...">`), which is what Excel itself and ExcelJS's
 * own writer emit. Some third-party tools (WPS Office, older Numbers,
 * certain reporting/export libraries) write the exact same XML with a
 * bound PREFIX (`<x:worksheet xmlns:x="...">`). Those files open fine in
 * Excel and Excel Online, but ExcelJS's middlewares never match their
 * tags — the workbook model comes back with no sheets and
 * `wb.xlsx.load()` throws "Cannot read properties of undefined
 * (reading 'sheets')", which the bulk import surfaces as a generic 500.
 *
 * readWorkbookBuffer() first tries the plain load. Only when that fails
 * does it unpack the ZIP, rewrite every SpreadsheetML part to the
 * default-namespace form (strip the prefix, drop the xmlns:x binding),
 * and fix the relationship Target ("/xl/workbook.xml" ->
 * "xl/workbook.xml" — another quirk of the same producers). The
 * normalized buffer is then loaded normally. A file written correctly
 * never pays the repair cost.
 */

const ExcelJS = require("exceljs");
const JSZip = require("jszip");

// The prefix binding these producers emit — used both to DETECT the
// non-standard form (cheap) and to strip it during repair.
const PREFIXED_NS = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';

function normalizeSpreadsheetXml(xml) {
  return xml
    .replace(/^\uFEFF/, "") // BOM left by some producers confuses ExcelJS's XML prolog matching
    .replace(/<x:/g, "<")
    .replace(/<\/x:/g, "</")
    .replace(new RegExp(`\\s${PREFIXED_NS.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g"), "");
}

/** Repairs one prefixed-namespace .xlsx buffer into the default-namespace
 * form ExcelJS parses. XML parts are rewritten; everything else (no XML
 * parts exist in an .xlsx today, but be future-proof) passes through. */
async function normalizeWorkbookBuffer(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const out = new JSZip();
  for (const name of Object.keys(zip.files)) {
    const entry = zip.files[name];
    if (entry.dir) continue;
    let content = await entry.async("nodebuffer");
    if (name.endsWith(".xml") || name.endsWith(".rels")) {
      let xml = content.toString("utf8");
      if (xml.includes(PREFIXED_NS)) xml = normalizeSpreadsheetXml(xml);
      // These producers write an absolute Target ("/xl/workbook.xml");
      // the OPC spec's Pack URI resolution handles it, ExcelJS's
      // relationship parser does not.
      xml = xml.replace('Target="/xl/workbook.xml"', 'Target="xl/workbook.xml"');
      content = Buffer.from(xml, "utf8");
    }
    out.file(name, content);
  }
  return out.generateAsync({ type: "nodebuffer" });
}

/** Loads an uploaded .xlsx with ExcelJS, transparently repairing
 * prefixed-namespace workbooks that would otherwise crash the parser. */
async function readWorkbookBuffer(buffer) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
    return workbook;
  } catch {
    // Fall through to the repair path and retry once.
  }
  const repaired = await normalizeWorkbookBuffer(buffer);
  const repairedWorkbook = new ExcelJS.Workbook();
  await repairedWorkbook.xlsx.load(repaired); // if this also fails, the file is genuinely corrupt — let it throw
  return repairedWorkbook;
}

module.exports = { readWorkbookBuffer, normalizeWorkbookBuffer };
