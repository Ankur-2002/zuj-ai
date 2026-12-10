import jwt from "jsonwebtoken";
import { config } from "../config.js";

export function signAuthToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, provider: user.authProvider },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, config.jwtSecret);
}