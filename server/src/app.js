// The Express app: global middleware + route mounting live here.
// Keeping this separate from server.js makes the app easy to test later.
import express from "express";
import cors from "cors";
import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import universityRoutes from "./routes/university.routes.js";
import favoriteRoutes from "./routes/favorite.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import mentorRoutes from "./routes/mentor.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import connectionRoutes from "./routes/connection.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import survivalRoutes from "./routes/survival.routes.js";
import forumRoutes from "./routes/forum.routes.js";
import toolsRoutes from "./routes/tools.routes.js";
import scholarshipRoutes from "./routes/scholarship.routes.js";
import successPathRoutes from "./routes/successPath.routes.js";
import reportRoutes from "./routes/report.routes.js";
import publicRoutes from "./routes/public.routes.js";
import cronRoutes from "./routes/cron.routes.js";
import errorHandler from "./middleware/errorHandler.js";
import { corsOrigin } from "./config/cors.js";
import { authLimiter, aiLimiter, mcpLimiter, cronLimiter, publicLimiter } from "./middleware/rateLimits.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpServer } from "./mcp/gradbridgeMcp.js";

const app = express();

// --- Global middleware ---
app.disable("x-powered-by"); // don't advertise the framework
// Basic security headers (what helmet would set for a JSON API).
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
  });
  if (req.secure) res.set("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  next();
});
app.set("trust proxy", 1);  // Render terminates TLS in front of us — needed for per-IP rate limits
app.use(cors({ origin: corsOrigin })); // production frontend + localhost only (config/cors.js)
app.use(express.json({ limit: "100kb" })); // parse JSON request bodies into req.body

// This is an API-only server — the React app is deployed separately. Without
// a root route Express answers "Cannot GET /", which reads as a dead service
// to anyone who opens the base URL. Answer with a short index instead.
app.get("/", (req, res) => {
  res.json({
    service: "GradBridge API",
    status: "running",
    docs: "All endpoints live under /api",
    health: "/api/health",
    mcp: "POST /mcp (Model Context Protocol, Streamable HTTP, read-only)",
    frontend: "https://grad-bridge-theta.vercel.app",
  });
});

// --- Routes (each feature gets its own file in src/routes) ---
app.use("/api/health", healthRoutes);
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/universities", universityRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/ai", aiLimiter, aiRoutes);
app.use("/api/mentors", mentorRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/connections", connectionRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/survival-guide", survivalRoutes);
app.use("/api/forum", forumRoutes);
app.use("/api/tools", toolsRoutes);
app.use("/api/scholarships", scholarshipRoutes);
app.use("/api/success-path", successPathRoutes);
app.use("/api/reports", reportRoutes); // the expensive POST /decision is limited inside
app.use("/api/public", publicLimiter, publicRoutes); // shared family reports, no login
app.use("/api/cron", cronLimiter, cronRoutes); // shared-secret jobs (GitHub Actions)

// --- MCP (Model Context Protocol) over Streamable HTTP ---
// Stateless: a fresh server + transport per request, so nothing is kept
// between calls and the endpoint scales like any other route.
app.post("/mcp", mcpLimiter, async (req, res, next) => {
  try {
    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    next(err);
  }
});
// Stateless mode has no server-initiated stream or sessions to delete.
app.all("/mcp", (req, res) =>
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. Use POST." }, id: null })
);

// --- Unknown routes: JSON 404 instead of Express's HTML page ---
app.use((req, res) => {
  res.status(404).json({ success: false, message: `No route for ${req.method} ${req.path}` });
});

// --- Error handling (must be registered last) ---
app.use(errorHandler);

export default app;
