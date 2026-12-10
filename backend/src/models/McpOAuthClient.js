import mongoose from "mongoose";

const mcpOAuthClientSchema = new mongoose.Schema(
  {
    client_id: { type: String, required: true, unique: true, index: true },
    client_secret: { type: String },
    client_secret_expires_at: { type: Number },
    redirect_uris: { type: [String], required: true },
    client_name: { type: String },
    token_endpoint_auth_method: { type: String },
    grant_types: { type: [String] },
    response_types: { type: [String] },
    scope: { type: String },
    client_id_issued_at: { type: Number, required: true },
  },
  { timestamps: true }
);

export const McpOAuthClient = mongoose.model("McpOAuthClient", mcpOAuthClientSchema);