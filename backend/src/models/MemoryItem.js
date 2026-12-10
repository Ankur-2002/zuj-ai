import mongoose from "mongoose";

const memoryItemSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    bucketId: { type: mongoose.Schema.Types.ObjectId, ref: "Bucket", required: true, index: true },
    kind: { type: String, enum: ["text", "media"], required: true },
    title: { type: String, trim: true, maxlength: 200, default: "" },
    textContent: { type: String, default: "" },
    extractedText: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    fileName: { type: String, default: "" },
    r2Key: { type: String, default: "" },
    sizeBytes: { type: Number, default: 0 },
    chunkCount: { type: Number, default: 0 },
    weaviateChunkIds: { type: [String], default: [] },
    ingestionStatus: {
      type: String,
      enum: ["pending", "ready", "failed"],
      default: "pending",
    },
    ingestionError: { type: String, default: "" },
    /** legacy single-vector id */
    weaviateId: { type: String, default: "" },
    vectorText: { type: String, default: "" },
  },
  { timestamps: true }
);

export const MemoryItem = mongoose.model("MemoryItem", memoryItemSchema);