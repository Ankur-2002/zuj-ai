import mongoose from "mongoose";

const mcpOAuthRefreshTokenSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true, index: true },
    clientId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    scopes: { type: [String], default: [] },
    resource: { type: String },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

mcpOAuthRefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const McpOAuthRefreshToken = mongoose.model(
  "McpOAuthRefreshToken",
  mcpOAuthRefreshTokenSchema
);