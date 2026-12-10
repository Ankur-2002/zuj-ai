import { AppError } from "../lib/errors.js";
import { detectDocumentKind } from "../lib/documentTypes.js";

async function extractPdf(buffer) {
  const mod = await import("pdf-parse");
  const pdfParse = mod.default ?? mod;
  const data = await pdfParse(buffer);
  return (data.text || "").trim();
}

async function extractDocx(buffer) {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return (result.value || "").trim();
}

async function extractDoc(buffer) {
  const { default: WordExtractor } = await import("word-extractor");
  const extractor = new WordExtractor();
  const doc = await extractor.extract(buffer);
  return [doc.getBody(), doc.getFootnotes(), doc.getEndnotes(), doc.getHeaders(), doc.getFooters()]
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

async function extractRtf(buffer) {
  const { stripRtf } = await import("rtf-to-text");
  return stripRtf(buffer.toString("latin1")).trim();
}

async function extractOfficeOpenXml(buffer) {
  const officeParser = await import("officeparser");
  const mod = officeParser.default ?? officeParser;
  const parse = mod.parseOfficeAsync ?? mod.parseOffice;
  if (!parse) {
    throw new AppError("Office parser unavailable", { code: "EXTRACTOR_MISSING" });
  }
  const text = await new Promise((resolve, reject) => {
    if (mod.parseOfficeAsync) {
      mod.parseOfficeAsync(buffer).then(resolve).catch(reject);
      return;
    }
    parse(buffer, (err, data) => (err ? reject(err) : resolve(data)));
  });
  return (typeof text === "string" ? text : String(text || "")).trim();
}

async function extractSpreadsheet(buffer) {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  return wb.SheetNames.map((name) => {
    const sheet = wb.Sheets[name];
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    return `Sheet: ${name}\n${csv}`;
  })
    .join("\n\n")
    .trim();
}

async function extractEpub(buffer) {
  const JSZip = (await import("jszip")).default;
  const { convert } = await import("html-to-text");
  const zip = await JSZip.loadAsync(buffer);
  const parts = [];
  for (const [path, file] of Object.entries(zip.files)) {
    if (file.dir) continue;
    if (!/\.(xhtml|html|htm)$/i.test(path)) continue;
    const html = await file.async("string");
    const text = convert(html, { wordwrap: false, selectors: [{ selector: "img", format: "skip" }] });
    if (text.trim()) parts.push(text.trim());
  }
  return parts.join("\n\n").trim();
}

async function extractHtml(buffer) {
  const { convert } = await import("html-to-text");
  return convert(buffer.toString("utf8"), { wordwrap: false }).trim();
}

function extractPlain(buffer) {
  return buffer.toString("utf8").trim();
}

function extractJson(buffer) {
  try {
    return JSON.stringify(JSON.parse(buffer.toString("utf8")), null, 2);
  } catch {
    return buffer.toString("utf8").trim();
  }
}

/**
 * Convert an allowed document upload into plain text (MongoDB + vector ingestion).
 */
export async function extractTextFromFile({ buffer, mimeType, fileName }) {
  const kind = detectDocumentKind(fileName, mimeType);
  if (!kind) {
    throw new AppError("Unsupported file type for extraction", { code: "MIME_NOT_ALLOWED" });
  }

  let text = "";
  try {
    switch (kind) {
      case "pdf":
        text = await extractPdf(buffer);
        break;
      case "docx":
        text = await extractDocx(buffer);
        break;
      case "doc":
        text = await extractDoc(buffer);
        break;
      case "rtf":
        text = await extractRtf(buffer);
        break;
      case "odt":
      case "presentation":
        text = await extractOfficeOpenXml(buffer);
        break;
      case "spreadsheet":
        text = await extractSpreadsheet(buffer);
        break;
      case "epub":
        text = await extractEpub(buffer);
        break;
      case "html":
        text = await extractHtml(buffer);
        break;
      case "json":
        text = extractJson(buffer);
        break;
      case "txt":
      case "markdown":
      default:
        text = extractPlain(buffer);
        break;
    }
  } catch (err) {
    throw new AppError(`Text extraction failed: ${err.message}`, { code: "EXTRACTION_FAILED" });
  }

  if (!text) {
    throw new AppError("No text could be extracted from this file", { code: "EXTRACTION_EMPTY" });
  }

  return text;
}