import { randomUUID } from "crypto";
import { config } from "../config.js";
import { AppError } from "../lib/errors.js";
import { embedTexts } from "../services/embeddings.js";
import {
  deleteMemoryVectorsByItemId,
  replaceMemoryChunks,
} from "../adapters/weaviate.js";
import { buildCanonicalDocument, chunkText } from "./chunking.js";

const MAX_STORED_TEXT = 500_000;

function chunkEmbedPayload({ title, kind, chunk }) {
  return [
    `Kind: ${kind}`,
    title ? `Title: ${title}` : "",
    `Chunk: ${chunk.index + 1}`,
    "---",
    chunk.text,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Extract → canonical document → chunk → OpenAI embeddings → Weaviate (multi-chunk).
 */
export async function ingestMemoryItem(item, { bodyText, fileName, mimeType }) {
  const canonical = buildCanonicalDocument({
    title: item.title,
    fileName: fileName || item.fileName,
    mimeType: mimeType || item.mimeType,
    body: bodyText,
  });

  if (!canonical.trim()) {
    throw new AppError("No text produced for ingestion", { code: "INGESTION_EMPTY" });
  }

  const chunks = chunkText(canonical);
  if (!chunks.length) {
    throw new AppError("Chunking produced no segments", { code: "INGESTION_CHUNK" });
  }

  const embedInputs = chunks.map((chunk) =>
    chunkEmbedPayload({ title: item.title, kind: item.kind, chunk })
  );

  let vectors;
  try {
    vectors = await embedTexts(embedInputs);
  } catch (err) {
    throw new AppError(`Embedding API failed: ${err.message}`, {
      code: "EMBEDDING_FAILED",
      status: 503,
    });
  }

  if (vectors.length !== chunks.length) {
    throw new AppError("Embedding count mismatch", { code: "EMBEDDING_MISMATCH" });
  }

  const weaviateChunks = chunks.map((chunk, i) => ({
    id: randomUUID(),
    chunkIndex: chunk.index,
    totalChunks: chunks.length,
    content: embedInputs[i],
    vector: vectors[i],
  }));

  try {
    await deleteMemoryVectorsByItemId(item._id);
    await replaceMemoryChunks({
      userId: item.userId,
      bucketId: item.bucketId,
      itemId: item._id,
      kind: item.kind,
      title: item.title || "",
      chunks: weaviateChunks,
    });
  } catch (err) {
    throw new AppError(`Vector database sync failed: ${err.message}`, {
      code: "WEAVIATE_SYNC",
      status: 503,
    });
  }

  item.extractedText = canonical.slice(0, MAX_STORED_TEXT);
  item.chunkCount = chunks.length;
  item.weaviateChunkIds = weaviateChunks.map((c) => c.id);
  item.ingestionStatus = "ready";
  item.ingestionError = "";
  await item.save();

  return { chunkCount: chunks.length };
}