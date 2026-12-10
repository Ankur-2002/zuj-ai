import { connectDb } from "./db.js";
import { ensureWeaviateSchema } from "./adapters/weaviate.js";

/** Shared startup for the HTTP API (including Streamable HTTP MCP). */
export async function bootstrap() {
  await connectDb();
  try {
    await ensureWeaviateSchema();
  } catch (err) {
    console.warn("Weaviate unavailable at startup:", err.message);
  }
  return {
    async shutdown() {
      const mongoose = (await import("mongoose")).default;
      await mongoose.disconnect();
    },
  };
}