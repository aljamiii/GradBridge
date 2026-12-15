// Rate limits on the endpoints that cost something: login/register (brute
// force) and anything that calls Gemini (free-tier quota shared by everyone).
//
// Keys matter more than numbers here. Many people share one public IP — a
// university lab, or a whole room of judges on venue Wi-Fi — so:
//   • signed-in routes (AI, reports) are limited PER ACCOUNT, not per IP;
//   • login is limited per IP + email (stops guessing one account's password
//     without locking out a room of different people), with a looser per-IP
//     ceiling on top;
//   • anonymous routes (MCP, cron) fall back to the IP.
// Render sits behind a proxy, so app.js sets `trust proxy`.
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import jwt from "jsonwebtoken";

const ipKey = (req) => ipKeyGenerator(req.ip ?? "");

// The signed-in user's id from the bearer token, or the IP if there is none.
// Only used to pick a bucket — `protect` still does the real auth check.
const userOrIpKey = (req) => {
  const header = req.get("authorization") ?? "";
  if (header.startsWith("Bearer ")) {
    try {
      return `user:${jwt.verify(header.slice(7), process.env.JWT_SECRET).id}`;
    } catch {
      /* invalid token: fall through to the IP */
    }
  }
  return `ip:${ipKey(req)}`;
};

const limiter = (windowMinutes, limit, message, keyGenerator = ipKey, extra = {}) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    keyGenerator,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message },
    ...extra,
  });

// Login / register: per IP + email, plus a per-IP ceiling for a busy room.
// Only POSTs count: GET /api/auth/me runs on every page load and must never
// be limited here (it was, and ~10 page loads logged people out).
const onlyPosts = (req) => req.method !== "POST";
const authPerAccount = limiter(15, 10, "Too many attempts for this account. Please wait 15 minutes and try again.",
  (req) => `${ipKey(req)}|${String(req.body?.email ?? "").toLowerCase().slice(0, 120)}`,
  { skip: onlyPosts, skipSuccessfulRequests: true }); // only wrong passwords count
const authPerIp = limiter(15, 200, "Too many login attempts from this network. Please wait a few minutes.", ipKey,
  { skip: onlyPosts });
export const authLimiter = [authPerIp, authPerAccount];

export const aiLimiter = limiter(10, 40, "You're sending AI requests very quickly. Please wait a few minutes.", userOrIpKey);
export const reportLimiter = limiter(10, 8, "Too many reports in a short time. Please wait a few minutes.", userOrIpKey);
export const mcpLimiter = limiter(10, 60, "MCP rate limit reached. Please slow down.");
export const cronLimiter = limiter(15, 20, "Too many requests.");
export const publicLimiter = limiter(10, 60, "Too many requests. Please wait a few minutes.");
