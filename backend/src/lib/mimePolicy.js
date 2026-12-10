import { AppError } from "./errors.js";
import { isAllowedDocument, allowedFormatsLabel } from "./documentTypes.js";

export function assertAllowedMediaMime(mime, fileName = "") {
  const normalized = (mime || "").toLowerCase();
  if (normalized.startsWith("image/") || normalized.startsWith("video/") || normalized.startsWith("audio/")) {
    throw new AppError("Images, video, and audio are not allowed", { code: "MIME_BLOCKED" });
  }
  if (!isAllowedDocument(fileName, mime)) {
    throw new AppError(`Allowed formats: ${allowedFormatsLabel()}`, { code: "MIME_NOT_ALLOWED" });
  }
}