import { McpOAuthClient } from "../../models/McpOAuthClient.js";

function toSdkClient(doc) {
  return {
    client_id: doc.client_id,
    client_secret: doc.client_secret,
    client_secret_expires_at: doc.client_secret_expires_at,
    redirect_uris: doc.redirect_uris,
    client_name: doc.client_name,
    token_endpoint_auth_method: doc.token_endpoint_auth_method,
    grant_types: doc.grant_types,
    response_types: doc.response_types,
    scope: doc.scope,
    client_id_issued_at: doc.client_id_issued_at,
  };
}

export class MongoMcpOAuthClientsStore {
  async getClient(clientId) {
    const doc = await McpOAuthClient.findOne({ client_id: clientId });
    return doc ? toSdkClient(doc) : undefined;
  }

  async registerClient(clientMetadata) {
    const doc = await McpOAuthClient.create({
      client_id: clientMetadata.client_id,
      client_secret: clientMetadata.client_secret,
      client_secret_expires_at: clientMetadata.client_secret_expires_at,
      redirect_uris: clientMetadata.redirect_uris,
      client_name: clientMetadata.client_name,
      token_endpoint_auth_method: clientMetadata.token_endpoint_auth_method,
      grant_types: clientMetadata.grant_types,
      response_types: clientMetadata.response_types,
      scope: clientMetadata.scope,
      client_id_issued_at: clientMetadata.client_id_issued_at,
    });
    return toSdkClient(doc);
  }
}