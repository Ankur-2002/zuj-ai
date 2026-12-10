import { getUserFromAccessToken } from "../domains/auth/authService.js";

function extractToken(req) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return req.cookies?.token;
}

export async function requireAuth(req, res, next) {
  const user = await getUserFromAccessToken(extractToken(req));
  if (!user) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.user = user;
  next();
}