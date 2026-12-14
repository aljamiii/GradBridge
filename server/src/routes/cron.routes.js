// ROUTES: machine-to-machine jobs, protected by a shared secret (not a user JWT).
// Called by GitHub Actions on a schedule — see .github/workflows/scrape.yml.
import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { runAuditedScrape, isScrapeRunning } from "../services/scrapeJob.js";

const router = Router();

const secretOk = (given) => {
  const expected = process.env.CRON_SECRET;
  if (!expected || !given) return false;
  const a = Buffer.from(String(given));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

// POST /api/cron/scrape   header: x-cron-secret: <CRON_SECRET>
// Answers 202 immediately and runs the ingestion in the background, so the
// caller doesn't hold a connection open for the whole crawl.
router.post("/scrape", (req, res) => {
  if (!process.env.CRON_SECRET) {
    return res.status(503).json({ success: false, message: "CRON_SECRET is not configured on the server." });
  }
  if (!secretOk(req.get("x-cron-secret"))) {
    return res.status(401).json({ success: false, message: "Invalid cron secret." });
  }
  if (isScrapeRunning()) {
    return res.status(202).json({ success: true, message: "An ingestion run is already in progress." });
  }
  runAuditedScrape("scheduled").catch((err) => console.error("[cron] scrape failed:", err.message));
  res.status(202).json({ success: true, message: "Scholarship ingestion started; see the admin dashboard for the ScrapeRun record." });
});

export default router;
