// SERVICE: one audited scholarship-ingestion run.
// Every path that starts the scraper — the admin button, the in-process cron
// and the external scheduler (GitHub Actions → POST /api/cron/scrape) — goes
// through here, so every run leaves a ScrapeRun audit record.
import ScrapeRun from "../models/ScrapeRun.js";
import { runScraper } from "./scraper.js";

let inFlight = null; // never run two ingestions at once

export async function runAuditedScrape(trigger = "manual") {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const scrapeRun = await ScrapeRun.create({ status: "running", trigger, startedAt: new Date() });
    try {
      const report = await runScraper();
      const sum = (k) => report.reduce((s, item) => s + (item[k] ?? 0), 0);
      Object.assign(scrapeRun, {
        status: "completed",
        completedAt: new Date(),
        results: report,
        totalFound: sum("found"),
        totalAdded: sum("added"),
        totalDuplicates: sum("duplicates"),
        totalFlagged: sum("flagged"),
      });
      await scrapeRun.save();
      return { report, scrapeRun };
    } catch (err) {
      Object.assign(scrapeRun, { status: "failed", completedAt: new Date(), errorMessage: err.message });
      await scrapeRun.save();
      throw err;
    }
  })();
  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

export const isScrapeRunning = () => Boolean(inFlight);
