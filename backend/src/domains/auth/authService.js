import { User } from "../../models/User.js";
import { sendOtpToEmail, verifyOtp } from "../../services/otpService.js";
import { signAuthToken, verifyAuthToken } from "../../services/tokens.js";
import { config } from "../../config.js";
import { AppError } from "../../lib/errors.js";
import { userToDto } from "./userDto.js";
import { getGoogleClient, isGoogleConfigured } from "./googleOAuth.js";

export async function requestEmailOtp(email) {
  const normalized = email.toLowerCase().trim();
  await sendOtpToEmail(normalized);
  return { ok: true, message: "Code sent" };
}

export async function verifyEmailOtpAndSignIn(email, code) {
  const normalized = email.toLowerCase().trim();
  const result = await verifyOtp(normalized, code);
  if (!result.ok) {
    throw new AppError(result.error, { code: "OTP_INVALID" });
  }

  let user = await User.findOne({ email: normalized });
  if (!user) {
    user = await User.create({ email: normalized, authProvider: "email" });
  }
  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user);
  return { token, user: userToDto(user) };
}

export function createSessionToken(user) {
  return signAuthToken(user);
}

export async function getUserById(id) {
  return User.findById(id);
}

export async function getUserFromAccessToken(token) {
  if (!token) return null;
  try {
    const payload = verifyAuthToken(token);
    const user = await User.findById(payload.sub);
    return user || null;
  } catch {
    return null;
  }
}

export async function requireUserFromAccessToken(token) {
  const user = await getUserFromAccessToken(token);
  if (!user) {
    throw new AppError("Unauthorized", { code: "UNAUTHORIZED", status: 401 });
  }
  return user;
}

export function getGoogleAuthorizationUrl() {
  if (!isGoogleConfigured()) {
    throw new AppError("Google sign-in is not configured", {
      code: "GOOGLE_DISABLED",
      status: 503,
    });
  }
  const googleClient = getGoogleClient();
  return googleClient.generateAuthUrl({
    access_type: "offline",
    scope: ["openid", "email", "profile"],
    prompt: "consent",
  });
}

export async function completeGoogleOAuth(code) {
  if (!code) {
    throw new AppError("Missing authorization code", { code: "GOOGLE_CANCELLED" });
  }

  const googleClient = getGoogleClient();
  const { tokens } = await googleClient.getToken(code);
  const ticket = await googleClient.verifyIdToken({
    idToken: tokens.id_token,
    audience: config.google.clientId,
  });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email) {
    throw new AppError("Invalid Google profile", { code: "GOOGLE_PROFILE" });
  }

  let user = await User.findOne({
    $or: [{ googleId: payload.sub }, { email: payload.email.toLowerCase() }],
  });
  if (!user) {
    user = await User.create({
      email: payload.email.toLowerCase(),
      googleId: payload.sub,
      name: payload.name,
      picture: payload.picture,
      authProvider: "google",
    });
  } else {
    user.googleId = user.googleId || payload.sub;
    user.name = user.name || payload.name;
    user.picture = user.picture || payload.picture;
    if (!user.email) user.email = payload.email.toLowerCase();
    user.lastLoginAt = new Date();
    await user.save();
  }

  const token = signAuthToken(user);
  return {
    token,
    user: userToDto(user),
    redirectUrl: `${config.frontendUrl}/app?token=${encodeURIComponent(token)}`,
  };
}

export { userToDto };