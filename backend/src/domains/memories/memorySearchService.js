import mongoose from "mongoose";
import { Bucket } from "../../models/Bucket.js";
import { searchMemoryChunks } from "../../adapters/weaviate.js";
import { embedText } from "../../services/embeddings.js";
import { AppError } from "../../lib/errors.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 10;

function isObjectId(value) {
  return typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
}

/**
 * Resolve bucket names and/or ids to bucket documents owned by the user.
 */
async function resolveBuckets(userId, bucketNamesOrIds) {
  if (!bucketNamesOrIds?.length) return { buckets: [], unmatched: [] };

  const userOid = new mongoose.Types.ObjectId(userId);
  const allUserBuckets = await Bucket.find({ userId: userOid });
  const byId = new Map(allUserBuckets.map((b) => [String(b._id), b]));
  const byNameLower = new Map(
    allUserBuckets.map((b) => [b.name.trim().toLowerCase(), b])
  );

  const matched = new Map();
  const unmatched = [];

  for (const raw of bucketNamesOrIds) {
    const token = String(raw || "").trim();
    if (!token) continue;

    let bucket;
    if (isObjectId(token)) {
      bucket = byId.get(token);
    } else {
      bucket = byNameLower.get(token.toLowerCase());
    }

    if (bucket) {
      matched.set(String(bucket._id), bucket);
    } else {
      unmatched.push(token);
    }
  }

  return { buckets: [...matched.values()], unmatched };
}

function hitToRow(obj, bucketNameById, rank) {
  const props = obj.properties ?? {};
  const bucketId = props.bucketId ?? "";
  const distance = obj.metadata?.distance;
  const certainty = obj.metadata?.certainty;

  return {
    rank,
    bucketId,
    bucketName: bucketNameById.get(bucketId) ?? "",
    itemId: props.itemId ?? "",
    kind: props.kind ?? "",
    title: props.title ?? "",
    chunkIndex: props.chunkIndex ?? 0,
    totalChunks: props.totalChunks ?? 1,
    content: props.content ?? "",
    ...(certainty != null ? { certainty } : {}),
    ...(distance != null ? { distance } : {}),
  };
}

/**
 * Semantic search over ingested memory chunks (Weaviate).
 * @param {string} userId
 * @param {string} query
 * @param {{ bucketNames?: string[], limit?: number }} options
 */
export async function searchMemoryContext(userId, query, options = {}) {
  const trimmedQuery = (query || "").trim();
  if (!trimmedQuery) {
    throw new AppError("Search query is required", { code: "VALIDATION" });
  }

  const limit = Math.min(
    Math.max(1, Number(options.limit) || DEFAULT_LIMIT),
    MAX_LIMIT
  );

  const bucketNamesOrIds = options.bucketNames;
  const hasBucketScope = Array.isArray(bucketNamesOrIds) && bucketNamesOrIds.length > 0;

  const { buckets, unmatched } = hasBucketScope
    ? await resolveBuckets(userId, bucketNamesOrIds)
    : { buckets: [], unmatched: [] };

  if (hasBucketScope && !buckets.length) {
    throw new AppError("No matching buckets found for this account", {
      code: "NOT_FOUND",
      status: 404,
    });
  }

  const bucketIds = buckets.map((b) => String(b._id));
  const bucketNameById = new Map(buckets.map((b) => [String(b._id), b.name]));

  if (!hasBucketScope) {
    const all = await Bucket.find({ userId });
    for (const b of all) {
      bucketNameById.set(String(b._id), b.name);
    }
  }

  const vector = await embedText(trimmedQuery);
  const hits = await searchMemoryChunks({
    userId: String(userId),
    bucketIds: hasBucketScope ? bucketIds : null,
    queryVector: vector,
    limit,
  });

  const results = hits.map((obj, i) => hitToRow(obj, bucketNameById, i + 1));

  return {
    query: trimmedQuery,
    scope: hasBucketScope ? "buckets" : "global",
    limit,
    bucketNames: hasBucketScope ? buckets.map((b) => b.name) : undefined,
    unmatchedBuckets: unmatched.length ? unmatched : undefined,
    resultCount: results.length,
    results,
  };
}

export async function listBucketsForMcp(userId) {
  const buckets = await Bucket.find({ userId }).sort({ updatedAt: -1 });
  return buckets.map((b) => ({
    id: b._id,
    name: b.name,
    description: b.description,
    itemCount: b.itemCount,
  }));
}