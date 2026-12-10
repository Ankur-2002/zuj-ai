/** Supported upload types for memory buckets (documents only — no image/video/audio). */

export const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "txt",
  "rtf",
  "odt",
  "epub",
  "xls",
  "xlsx",
  "csv",
  "ppt",
  "pptx",
  "md",
  "json",
  "html",
  "htm",
]);

const EXT_TO_KIND = {
  pdf: "pdf",
  doc: "doc",
  docx: "docx",
  txt: "txt",
  rtf: "rtf",
  odt: "odt",
  epub: "epub",
  xls: "spreadsheet",
  xlsx: "spreadsheet",
  csv: "spreadsheet",
  ppt: "presentation",
  pptx: "presentation",
  md: "markdown",
  json: "json",
  html: "html",
  htm: "html",
};

const MIME_TO_KIND = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "application/rtf": "rtf",
  "text/rtf": "rtf",
  "application/vnd.oasis.opendocument.text": "odt",
  "application/epub+zip": "epub",
  "application/vnd.ms-excel": "spreadsheet",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "spreadsheet",
  "text/csv": "spreadsheet",
  "application/vnd.ms-powerpoint": "presentation",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "presentation",
  "text/markdown": "markdown",
  "application/json": "json",
  "text/html": "html",
};

const BLOCKED_PREFIXES = ["image/", "video/", "audio/"];

export function fileExtension(fileName) {
  const base = (fileName || "").toLowerCase().trim();
  const i = base.lastIndexOf(".");
  return i >= 0 ? base.slice(i + 1) : "";
}

export function detectDocumentKind(fileName, mimeType) {
  const mime = (mimeType || "").toLowerCase();
  const ext = fileExtension(fileName);

  if (BLOCKED_PREFIXES.some((p) => mime.startsWith(p))) {
    return null;
  }

  if (ext && EXT_TO_KIND[ext]) return EXT_TO_KIND[ext];
  if (mime && MIME_TO_KIND[mime]) return MIME_TO_KIND[mime];

  if (mime === "text/csv" || ext === "csv") return "spreadsheet";
  if (mime.startsWith("text/") && ext === "md") return "markdown";

  return null;
}

export function isAllowedDocument(fileName, mimeType) {
  return detectDocumentKind(fileName, mimeType) !== null;
}

export function allowedFormatsLabel() {
  return "PDF, DOC, DOCX, TXT, RTF, ODT, EPUB, XLS, XLSX, CSV, PPT, PPTX, MD, JSON, HTML";
}