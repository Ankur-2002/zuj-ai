import mongoose from "mongoose";
import { Bucket } from "../../models/Bucket.js";
import { MemoryItem } from "../../models/MemoryItem.js";
import { AppError } from "../../lib/errors.js";
import { assertAllowedMediaMime } from "../../lib/mimePolicy.js";
import { deleteFromR2, getR2ViewUrl, uploadToR2, isR2Configured } from "../../adapters/r2.js";
import {
  deleteMemoryVector,
  deleteMemoryVectorsByItemId,
} from "../../adapters/weaviate.js";
import { extractTextFromFile } from "../../ingestion/textExtraction.js";
import { ingestMemoryItem } from "../../ingestion/ingestMemoryItem.js";

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function itemDto(item, viewUrl = null) {
  return {
    id: item._id,
    bucketId: item.bucketId,
    kind: item.kind,
    title: item.title,
    textContent: item.kind === "text" ? item.textContent : undefined,
    mimeType: item.mimeType,
    fileName: item.fileName,
    sizeBytes: item.sizeBytes,
    sizeLabel: formatBytes(item.sizeBytes),
    chunkCount: item.chunkCount,
    ingestionStatus: item.ingestionStatus,
    viewUrl,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function bucketDto(bucket) {
  return {
    id: bucket._id,
    name: bucket.name,
    description: bucket.description,
    sizeBytes: bucket.sizeBytes,
    sizeLabel: formatBytes(bucket.sizeBytes),
    itemCount: bucket.itemCount,
    createdAt: bucket.createdAt,
    updatedAt: bucket.updatedAt,
  };
}

async function assertBucketOwner(bucketId, userId) {
  const bucket = await Bucket.findOne({ _id: bucketId, userId });
  if (!bucket) {
    throw new AppError("Bucket not found", { code: "NOT_FOUND", status: 404 });
  }
  return bucket;
}

async function recomputeBucketStats(bucketId) {
  const bucketOid = new mongoose.Types.ObjectId(bucketId);
  const agg = await MemoryItem.aggregate([
    { $match: { bucketId: bucketOid } },
    {
      $group: {
        _id: "$bucketId",
        sizeBytes: { $sum: "$sizeBytes" },
        itemCount: { $sum: 1 },
      },
    },
  ]);
  const stats = agg[0] || { sizeBytes: 0, itemCount: 0 };
  await Bucket.updateOne(
    { _id: bucketId },
    { sizeBytes: stats.sizeBytes, itemCount: stats.itemCount }
  );
  return stats;
}

async function purgeVectorsForItem(item) {
  await deleteMemoryVectorsByItemId(item._id);
  if (item.weaviateId) await deleteMemoryVector(item.weaviateId);
}

async function runIngestion(item, bodyText, meta = {}) {
  item.ingestionStatus = "pending";
  item.ingestionError = "";
  try {
    await ingestMemoryItem(item, {
      bodyText,
      fileName: meta.fileName,
      mimeType: meta.mimeType,
    });
  } catch (err) {
    item.ingestionStatus = "failed";
    item.ingestionError = err.message || "Ingestion failed";
    await item.save();
    throw err;
  }
}

export async function listBuckets(userId) {
  const buckets = await Bucket.find({ userId }).sort({ updatedAt: -1 });
  return buckets.map(bucketDto);
}

export async function getStorageSummary(userId) {
  const buckets = await Bucket.find({ userId });
  const totalBytes = buckets.reduce((s, b) => s + (b.sizeBytes || 0), 0);
  const itemCount = buckets.reduce((s, b) => s + (b.itemCount || 0), 0);
  return {
    bucketCount: buckets.length,
    itemCount,
    totalBytes,
    totalLabel: formatBytes(totalBytes),
  };
}

export async function createBucket(userId, { name, description }) {
  const trimmed = name?.trim();
  if (!trimmed) {
    throw new AppError("Bucket name is required", { code: "VALIDATION" });
  }
  const bucket = await Bucket.create({
    userId,
    name: trimmed,
    description: description?.trim() || "",
  });
  return bucketDto(bucket);
}

export async function deleteBucket(userId, bucketId) {
  const bucket = await assertBucketOwner(bucketId, userId);
  const items = await MemoryItem.find({ bucketId: bucket._id });
  for (const item of items) {
    if (item.r2Key) await deleteFromR2(item.r2Key);
    await purgeVectorsForItem(item);
  }
  await MemoryItem.deleteMany({ bucketId: bucket._id });
  await bucket.deleteOne();
  return { ok: true };
}

export async function listItems(userId, bucketId) {
  await assertBucketOwner(bucketId, userId);
  const items = await MemoryItem.find({ bucketId }).sort({ createdAt: -1 });
  const dtos = [];
  for (const item of items) {
    let viewUrl = null;
    if (item.kind === "media" && item.r2Key) {
      viewUrl = await getR2ViewUrl(item.r2Key);
    }
    dtos.push(itemDto(item, viewUrl));
  }
  return dtos;
}

export async function createTextItem(userId, bucketId, { title, textContent }) {
  await assertBucketOwner(bucketId, userId);
  const body = (textContent || "").trim();
  if (!body) {
    throw new AppError("Text content is required", { code: "VALIDATION" });
  }
  const sizeBytes = Buffer.byteLength(body, "utf8");
  const item = await MemoryItem.create({
    userId,
    bucketId,
    kind: "text",
    title: title?.trim() || "Untitled note",
    textContent: body,
    extractedText: body,
    sizeBytes,
    ingestionStatus: "pending",
  });
  await runIngestion(item, body);
  await recomputeBucketStats(bucketId);
  return itemDto(item);
}

export async function createMediaItem(userId, bucketId, file) {
  await assertBucketOwner(bucketId, userId);
  if (!isR2Configured()) {
    throw new AppError("R2 storage is not configured", { code: "R2_DISABLED", status: 503 });
  }
  assertAllowedMediaMime(file.mimetype, file.originalname);

  const extracted = await extractTextFromFile({
    buffer: file.buffer,
    mimeType: file.mimetype,
    fileName: file.originalname,
  });

  const { key, sizeBytes } = await uploadToR2({
    userId,
    bucketId,
    fileName: file.originalname,
    mimeType: file.mimetype,
    body: file.buffer,
  });

  const item = await MemoryItem.create({
    userId,
    bucketId,
    kind: "media",
    title: file.originalname,
    fileName: file.originalname,
    mimeType: file.mimetype,
    r2Key: key,
    sizeBytes,
    extractedText: extracted,
    ingestionStatus: "pending",
  });

  await runIngestion(item, extracted, {
    fileName: file.originalname,
    mimeType: file.mimetype,
  });
  await recomputeBucketStats(bucketId);
  const viewUrl = await getR2ViewUrl(key);
  return itemDto(item, viewUrl);
}

export async function updateTextItem(userId, bucketId, itemId, { title, textContent }) {
  await assertBucketOwner(bucketId, userId);
  const item = await MemoryItem.findOne({ _id: itemId, bucketId, userId, kind: "text" });
  if (!item) {
    throw new AppError("Text item not found", { code: "NOT_FOUND", status: 404 });
  }
  if (title !== undefined) item.title = title.trim() || item.title;
  if (textContent !== undefined) {
    const body = textContent.trim();
    if (!body) throw new AppError("Text content cannot be empty", { code: "VALIDATION" });
    item.textContent = body;
    item.extractedText = body;
    item.sizeBytes = Buffer.byteLength(body, "utf8");
  }
  await item.save();
  await runIngestion(item, item.extractedText);
  await recomputeBucketStats(bucketId);
  return itemDto(item);
}

export async function deleteItem(userId, bucketId, itemId) {
  await assertBucketOwner(bucketId, userId);
  const item = await MemoryItem.findOne({ _id: itemId, bucketId, userId });
  if (!item) {
    throw new AppError("Item not found", { code: "NOT_FOUND", status: 404 });
  }
  if (item.r2Key) await deleteFromR2(item.r2Key);
  await purgeVectorsForItem(item);
  await item.deleteOne();
  await recomputeBucketStats(bucketId);
  return { ok: true };
}