import weaviate, { vectors, Filters } from "weaviate-client";
import { config } from "../config.js";

let client;
/** Resolved after startup (respects Weaviate Cloud 1-collection limit). */
let activeCollection = config.weaviate.collection;

function normalizeClusterUrl(url) {
  return url.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function getWeaviateCollectionName() {
  return activeCollection;
}

export async function getWeaviateClient() {
  if (client) return client;

  const { url, apiKey, useLocal, localHost } = config.weaviate;

  if (useLocal) {
    const [host, portStr] = localHost.split(":");
    client = await weaviate.connectToLocal({
      host: host || "localhost",
      port: Number(portStr) || 8080,
    });
    return client;
  }

  if (!url || !apiKey) {
    throw new Error(
      "Weaviate Cloud: set WEAVIATE_URL and WEAVIATE_API_KEY in .env (Weaviate Console → cluster → API keys)"
    );
  }

  client = await weaviate.connectToWeaviateCloud(normalizeClusterUrl(url), {
    authCredentials: new weaviate.ApiKey(apiKey),
  });
  return client;
}

const BASE_PROPERTIES = [
  { name: "userId", dataType: "text", skipVectorization: true },
  { name: "bucketId", dataType: "text", skipVectorization: true },
  { name: "itemId", dataType: "text", skipVectorization: true },
  { name: "kind", dataType: "text", skipVectorization: true },
  { name: "title", dataType: "text", skipVectorization: true },
  { name: "content", dataType: "text", skipVectorization: true },
  { name: "chunkIndex", dataType: "int", skipVectorization: true },
  { name: "totalChunks", dataType: "int", skipVectorization: true },
];

async function listCollectionNames(w) {
  const all = await w.collections.listAll();
  return all.map((c) => c.name);
}

function isCollectionLimitError(err) {
  const msg = JSON.stringify(err?.message ?? err);
  return (
    msg.includes("USAGE_LIMIT_EXCEEDED") ||
    msg.includes("collections count limit") ||
    msg.includes('"limit":"collections"')
  );
}

async function ensureChunkProperties(collection) {
  for (const prop of [
    { name: "chunkIndex", dataType: "int", skipVectorization: true },
    { name: "totalChunks", dataType: "int", skipVectorization: true },
  ]) {
    try {
      await collection.config.addProperty(prop);
    } catch {
      /* already defined */
    }
  }
}

export async function ensureWeaviateSchema() {
  const w = await getWeaviateClient();
  const desired = config.weaviate.collection;

  if (await w.collections.exists(desired)) {
    activeCollection = desired;
    await ensureChunkProperties(w.collections.get(desired));
    return;
  }

  try {
    await w.collections.create({
      name: desired,
      vectorizers: vectors.none(),
      properties: BASE_PROPERTIES,
    });
    activeCollection = desired;
    console.error(`Weaviate collection created: ${desired}`);
    return;
  } catch (err) {
    if (!isCollectionLimitError(err)) throw err;
  }

  const existing = await listCollectionNames(w);
  if (!existing.length) {
    throw new Error(
      "Weaviate Cloud: 1-collection limit reached. Create or restore a collection in the console, then set WEAVIATE_COLLECTION to its name."
    );
  }

  const pick =
    existing.find((n) => n === "MemoryChunk") ??
    existing.find((n) => n === desired) ??
    existing[0];

  activeCollection = pick;
  await ensureChunkProperties(w.collections.get(pick));

  console.warn(
    `Weaviate Cloud allows 1 collection; reusing "${pick}" instead of creating "${desired}". Set WEAVIATE_COLLECTION=${pick} in .env to silence this.`
  );
}

function collection() {
  return getWeaviateClient().then((w) => w.collections.get(getWeaviateCollectionName()));
}

export async function deleteMemoryVectorsByItemId(itemId) {
  const col = await collection();
  const itemKey = String(itemId);
  try {
    await col.data.deleteMany(col.filter.byProperty("itemId").equal(itemKey));
  } catch {
    /* empty */
  }
}

export async function replaceMemoryChunks({
  userId,
  bucketId,
  itemId,
  kind,
  title,
  chunks,
}) {
  const col = await collection();

  for (const chunk of chunks) {
    await col.data.insert({
      id: chunk.id,
      properties: {
        userId: String(userId),
        bucketId: String(bucketId),
        itemId: String(itemId),
        kind,
        title: title || "",
        content: chunk.content,
        chunkIndex: chunk.chunkIndex,
        totalChunks: chunk.totalChunks,
      },
      vectors: chunk.vector,
    });
  }
}

export async function deleteMemoryVector(weaviateId) {
  if (!weaviateId) return;
  const col = await collection();
  try {
    await col.data.deleteById(weaviateId);
  } catch {
    /* already gone */
  }
}

/**
 * Vector similarity search over memory chunks, scoped by user and optionally buckets.
 */
export async function searchMemoryChunks({
  userId,
  bucketIds,
  queryVector,
  limit = 10,
}) {
  const col = await collection();
  const userFilter = col.filter.byProperty("userId").equal(String(userId));

  let filters = userFilter;
  if (bucketIds?.length) {
    const bucketFilter = col.filter
      .byProperty("bucketId")
      .containsAny(bucketIds.map(String));
    filters = Filters.and(userFilter, bucketFilter);
  }

  const response = await col.query.nearVector(queryVector, {
    limit,
    filters,
    returnMetadata: ["distance", "certainty"],
    returnProperties: [
      "bucketId",
      "itemId",
      "kind",
      "title",
      "content",
      "chunkIndex",
      "totalChunks",
    ],
  });

  return response.objects ?? [];
}