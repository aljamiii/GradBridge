// Which browser origins may call the API (Express) and open a socket.
// Production frontend + local dev by default; add more with CORS_ORIGINS
// (comma-separated) — e.g. a Vercel preview URL — without a code change.
// Non-browser clients (curl, MCP clients, cron) send no Origin and are allowed.
const defaults = [
  "https://grad-bridge-theta.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

export const allowedOrigins = [
  ...defaults,
  ...(process.env.CORS_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
];

export function corsOrigin(origin, callback) {
  if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(null, false); // no CORS headers → the browser blocks it
}
