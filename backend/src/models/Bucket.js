import mongoose from "mongoose";

const bucketSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    sizeBytes: { type: Number, default: 0 },
    itemCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

bucketSchema.index({ userId: 1, name: 1 });

export const Bucket = mongoose.model("Bucket", bucketSchema);