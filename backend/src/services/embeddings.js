import { config } from "../config.js";
import { AppError } from "../lib/errors.js";

const BATCH_SIZE = 64;

function requireOpenAi() {
  if (!config.openai.apiKey) {
    throw new AppError(
      "OPENAI_API_KEY is required for text extraction embeddings",
      { code: "OPENAI_REQUIRED", status: 503 }
    );
  }
}

export async function embedText(text) {
  const [vector] = await embedTexts([text]);
  return vector;
}

/**
 * Batch embeddings via OpenAI API (used by ingestion pipeline).
 */
export async function embedTexts(texts) {
  requireOpenAi();
  const inputs = texts.map((t) => (t || "").trim().slice(0, 8000)).filter(Boolean);
  if (!inputs.length) {
    throw new AppError("Nothing to embed", { code: "EMBEDDING_EMPTY" });
  }
  if (inputs.length !== texts.length) {
    throw new AppError("Empty chunk text detected", { code: "EMBEDDING_EMPTY" });
  }

  const { default: OpenAI } = await import("openai");
  const openai = new OpenAI({ apiKey: config.openai.apiKey });
  const vectors = [];

  for (let i = 0; i < inputs.length; i += BATCH_SIZE) {
    const batch = inputs.slice(i, i + BATCH_SIZE);
    const res = await openai.embeddings.create({
      model: config.openai.embeddingModel,
      input: batch,
    });
    const sorted = [...res.data].sort((a, b) => a.index - b.index);
    for (const row of sorted) {
      vectors.push(row.embedding);
    }
  }

  return vectors;
}