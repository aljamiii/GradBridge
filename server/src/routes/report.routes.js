// ROUTES: Country Decision Report — student-only.
import { Router } from "express";
import {
  getReportOptions, createDecisionReport, shareReport, unshareReport, getPeopleThere,
} from "../controllers/report.controller.js";
import { protect, authorize } from "../middleware/auth.js";
import { reportLimiter, aiLimiter } from "../middleware/rateLimits.js";

const router = Router();

router.use(protect, authorize("student"));

router.get("/options", getReportOptions);          // GET    /api/reports/options
router.get("/people", getPeopleThere);             // GET    /api/reports/people?country=&field=
router.post("/decision", reportLimiter, createDecisionReport); // POST /api/reports/decision (8 per 10 min)
router.post("/:id/share", aiLimiter, shareReport); // POST   /api/reports/:id/share (writes Bangla text)
router.delete("/:id/share", unshareReport);        // DELETE /api/reports/:id/share

export default router;
