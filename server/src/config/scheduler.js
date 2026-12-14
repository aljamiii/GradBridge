// Scheduled jobs (spec: node-cron for scraper refresh).
//
// Two schedulers, on purpose:
//   • in-process node-cron (below) — works on any always-on host;
//   • GitHub Actions → POST /api/cron/scrape (.github/workflows/scrape.yml) —
//     needed on Render's free tier, where the instance sleeps when idle and an
//     in-process timer never fires. Both go through runAuditedScrape(), which
//     refuses to run twice at once and writes a ScrapeRun audit record.
import cron from "node-cron";
import { runAuditedScrape } from "../services/scrapeJob.js";

export const startScheduler = () => {
  // Every day at 06:00 server time: refresh scholarship data.
  cron.schedule("0 6 * * *", async () => {
    console.log("⏰ [cron] Running scheduled scholarship scrape...");
    try {
      const { report } = await runAuditedScrape("scheduled");
      for (const r of report) {
        console.log(
          `   ${r.source}: found ${r.found}, added ${r.added}, dupes ${r.duplicates}, flagged ${r.flagged}${r.error ? `, ERROR: ${r.error}` : ""}`
        );
      }
    } catch (err) {
      console.error("   [cron] scrape failed:", err.message);
    }
  });
  console.log("⏰ Scheduler active: scholarship scrape daily at 06:00");
};
