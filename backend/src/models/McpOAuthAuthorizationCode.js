import mongoose from "mongoose";

const mcpOAuthAuthorizationCodeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    clientId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    redirectUri: { type: String, required: true },
    codeChallenge: { type: String, required: true },
    scopes: { type: [String], default: [] },
    resource: { type: String },
    state: { type: String },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

mcpOAuthAuthorizationCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const McpOAuthAuthorizationCode = mongoose.model(
  "McpOAuthAuthorizationCode",
  mcpOAuthAuthorizationCodeSchema
);