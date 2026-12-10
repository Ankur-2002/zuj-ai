import { config } from "../config.js";

function normalizeWhitespace(text) {
  return (text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[ \u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitParagraphs(text) {
  return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

function splitSentences(paragraph) {
  const parts = paragraph.split(/(?<=[.!?])\s+(?=[A-Z0-9"(\[])/);
  return parts.map((s) => s.trim()).filter(Boolean);
}

/**
 * Recursive split for oversized paragraphs/sentences.
 */
function hardSplit(text, maxChars) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    let end = Math.min(i + maxChars, text.length);
    if (end < text.length) {
      const slice = text.slice(i, end);
      const lastSpace = slice.lastIndexOf(" ");
      if (lastSpace > maxChars * 0.5) end = i + lastSpace;
    }
    const piece = text.slice(i, end).trim();
    if (piece) out.push(piece);
    i = end;
  }
  return out;
}

/**
 * Chunk plain text with paragraph/sentence boundaries and overlap.
 */
export function chunkText(text, options = {}) {
  const maxChars = options.maxChars ?? config.ingestion.chunkSizeChars;
  const overlap = options.overlap ?? config.ingestion.chunkOverlapChars;
  const maxChunks = options.maxChunks ?? config.ingestion.maxChunksPerItem;

  const normalized = normalizeWhitespace(text);
  if (!normalized) return [];

  if (normalized.length <= maxChars) {
    return [{ index: 0, text: normalized }];
  }

  const units = [];
  for (const para of splitParagraphs(normalized)) {
    if (para.length <= maxChars) {
      units.push(para);
      continue;
    }
    for (const sentence of splitSentences(para)) {
      if (sentence.length <= maxChars) {
        units.push(sentence);
      } else {
        units.push(...hardSplit(sentence, maxChars));
      }
    }
  }

  const chunks = [];
  let current = "";

  const flush = () => {
    const body = current.trim();
    if (!body) return;
    chunks.push(body);
    if (chunks.length >= maxChunks) return true;
    const tail = body.length <= overlap ? body : body.slice(-overlap);
    current = tail;
    return false;
  };

  for (const unit of units) {
    const candidate = current ? `${current}\n\n${unit}` : unit;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) {
      const stop = flush();
      if (stop) break;
    }
    if (unit.length <= maxChars) {
      current = current ? `${current}\n\n${unit}` : unit;
    } else {
      for (const piece of hardSplit(unit, maxChars)) {
        current = current ? `${current}\n\n${piece}` : piece;
        if (current.length >= maxChars * 0.9) {
          const stop = flush();
          if (stop) break;
        }
      }
    }
  }

  if (chunks.length < maxChunks && current.trim()) {
    const last = current.trim();
    if (!chunks.length || chunks[chunks.length - 1] !== last) {
      chunks.push(last);
    }
  }

  return chunks.slice(0, maxChunks).map((t, index) => ({ index, text: t }));
}

export function buildCanonicalDocument({ title, fileName, mimeType, body }) {
  const header = [
    title ? `Title: ${title}` : "",
    fileName ? `File: ${fileName}` : "",
    mimeType ? `Type: ${mimeType}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const content = normalizeWhitespace(body);
  if (!header) return content;
  if (!content) return header;
  return `${header}\n\n---\n\n${content}`;
}