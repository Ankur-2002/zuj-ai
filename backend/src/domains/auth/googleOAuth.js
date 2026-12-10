import { OAuth2Client } from "google-auth-library";
import { config } from "../../config.js";

let client;

export function getGoogleClient() {
  if (!client) {
    client = new OAuth2Client(
      config.google.clientId,
      config.google.clientSecret,
      config.google.redirectUri
    );
  }
  return client;
}

export function isGoogleConfigured() {
  return Boolean(config.google.clientId && config.google.clientSecret);
}