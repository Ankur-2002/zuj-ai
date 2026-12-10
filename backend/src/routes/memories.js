import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { toHttpError } from "../lib/errors.js";
import { config } from "../config.js";
import {
  createBucket,
  createMediaItem,
  createTextItem,
  deleteBucket,
  deleteItem,
  getStorageSummary,
  listBuckets,
  listItems,
  updateTextItem,
} from "../domains/memories/memoryService.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.upload.maxFileBytes },
});

router.use(requireAuth);

router.get("/storage", async (req, res) => {
  try {
    const summary = await getStorageSummary(req.user._id);
    res.json(summary);
  } catch (err) {
    toHttpError(err, res);
  }
});

router.get("/buckets", async (req, res) => {
  try {
    const buckets = await listBuckets(req.user._id);
    res.json({ buckets });
  } catch (err) {
    toHttpError(err, res);
  }
});

router.post("/buckets", async (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid bucket data" });
  }
  try {
    const bucket = await createBucket(req.user._id, parsed.data);
    res.status(201).json({ bucket });
  } catch (err) {
    toHttpError(err, res);
  }
});

router.delete("/buckets/:bucketId", async (req, res) => {
  try {
    const result = await deleteBucket(req.user._id, req.params.bucketId);
    res.json(result);
  } catch (err) {
    toHttpError(err, res);
  }
});

router.get("/buckets/:bucketId/items", async (req, res) => {
  try {
    const items = await listItems(req.user._id, req.params.bucketId);
    res.json({ items });
  } catch (err) {
    toHttpError(err, res);
  }
});

router.post("/buckets/:bucketId/items/text", async (req, res) => {
  const schema = z.object({
    title: z.string().max(200).optional(),
    textContent: z.string().min(1).max(100_000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid text item" });
  }
  try {
    const item = await createTextItem(req.user._id, req.params.bucketId, parsed.data);
    res.status(201).json({ item });
  } catch (err) {
    toHttpError(err, res);
  }
});

router.post(
  "/buckets/:bucketId/items/upload",
  upload.single("file"),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "File required" });
    }
    try {
      const item = await createMediaItem(req.user._id, req.params.bucketId, req.file);
      res.status(201).json({ item });
    } catch (err) {
      toHttpError(err, res);
    }
  }
);

router.patch("/buckets/:bucketId/items/:itemId", async (req, res) => {
  const schema = z.object({
    title: z.string().max(200).optional(),
    textContent: z.string().min(1).max(100_000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid update" });
  }
  try {
    const item = await updateTextItem(
      req.user._id,
      req.params.bucketId,
      req.params.itemId,
      parsed.data
    );
    res.json({ item });
  } catch (err) {
    toHttpError(err, res);
  }
});

router.delete("/buckets/:bucketId/items/:itemId", async (req, res) => {
  try {
    const result = await deleteItem(
      req.user._id,
      req.params.bucketId,
      req.params.itemId
    );
    res.json(result);
  } catch (err) {
    toHttpError(err, res);
  }
});

export default router;