import mongoose from "mongoose";

const mcpOAuthConsentRequestSchema = new mongoose.Schema(
  {
    ticket: { type: String, required: true, unique: true, index: true },
    clientId: { type: String, required: true },
    redirectUri: { type: String, required: true },
    codeChallenge: { type: String, required: true },
    scopes: { type: [String], default: [] },
    resource: { type: String },
    state: { type: String },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

mcpOAuthConsentRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const McpOAuthConsentRequest = mongoose.model(
  "McpOAuthConsentRequest",
  mcpOAuthConsentRequestSchema
);