import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { config } from "../config.js";
import { randomUUID } from "crypto";

let client;

function getClient() {
  if (client) return client;
  const { accessKeyId, secretAccessKey, endpoint } = config.r2;
  if (!accessKeyId || !secretAccessKey || !endpoint || !config.r2.bucket) {
    return null;
  }
  client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
  return client;
}

export function isR2Configured() {
  return Boolean(getClient());
}

export async function uploadToR2({ userId, bucketId, fileName, mimeType, body }) {
  const s3 = getClient();
  if (!s3) {
    throw new Error("R2 storage is not configured");
  }
  const safeName = fileName.replace(/[^\w.\-]+/g, "_");
  const key = `users/${userId}/buckets/${bucketId}/${randomUUID()}-${safeName}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: config.r2.bucket,
      Key: key,
      Body: body,
      ContentType: mimeType,
    })
  );
  return { key, sizeBytes: body.length };
}

export async function deleteFromR2(key) {
  const s3 = getClient();
  if (!s3 || !key) return;
  await s3.send(
    new DeleteObjectCommand({
      Bucket: config.r2.bucket,
      Key: key,
    })
  );
}

export async function getR2ViewUrl(key) {
  const s3 = getClient();
  if (!s3 || !key) return null;
  if (config.r2.publicBaseUrl) {
    return `${config.r2.publicBaseUrl.replace(/\/$/, "")}/${key}`;
  }
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: config.r2.bucket, Key: key }),
    { expiresIn: 3600 }
  );
}