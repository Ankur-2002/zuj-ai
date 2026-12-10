import { Router } from "express";
import { emailSchema, verifyOtpSchema } from "../domains/auth/authSchemas.js";
import {
  completeGoogleOAuth,
  getGoogleAuthorizationUrl,
  requestEmailOtp,
  userToDto,
  verifyEmailOtpAndSignIn,
} from "../domains/auth/authService.js";
import { requireAuth } from "../middleware/auth.js";
import { toHttpError } from "../lib/errors.js";
import { config } from "../config.js";

const router = Router();

function issueCookie(res, token) {
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.post("/otp/send", async (req, res) => {
  const parsed = emailSchema.safeParse(req.body?.email);
  if (!parsed.success) {
    return res.status(400).json({ error: "Valid email required" });
  }
  try {
    const result = await requestEmailOtp(parsed.data);
    res.json(result);
  } catch (err) {
    toHttpError(err, res);
  }
});

router.post("/otp/verify", async (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Email and 6-digit code required" });
  }
  try {
    const { token, user } = await verifyEmailOtpAndSignIn(
      parsed.data.email,
      parsed.data.code
    );
    issueCookie(res, token);
    res.json({ token, user });
  } catch (err) {
    toHttpError(err, res);
  }
});

router.get("/google", (req, res) => {
  try {
    const returnTo =
      typeof req.query.return_to === "string" ? req.query.return_to : null;
    if (returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")) {
      res.cookie("oauth_return_to", returnTo, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 15 * 60 * 1000,
        path: "/",
      });
    }
    const url = getGoogleAuthorizationUrl();
    res.redirect(url);
  } catch (err) {
    toHttpError(err, res);
  }
});

router.get("/google/callback", async (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : null;
  if (!code) {
    return res.redirect(`${config.frontendUrl}/?error=google_cancelled`);
  }
  try {
    const { token, redirectUrl } = await completeGoogleOAuth(code);
    const returnTo = req.cookies?.oauth_return_to;
    if (typeof returnTo === "string" && returnTo.startsWith("/")) {
      res.clearCookie("oauth_return_to");
    }
    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    const finalRedirect =
      typeof returnTo === "string" && returnTo.startsWith("/")
        ? `${config.frontendUrl}${returnTo}${returnTo.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`
        : redirectUrl;
    res.redirect(finalRedirect);
  } catch (err) {
    console.error(err);
    res.redirect(`${config.frontendUrl}/?error=google_failed`);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: userToDto(req.user) });
});

router.post("/logout", (_req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});

export default router;