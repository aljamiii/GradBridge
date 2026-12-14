// ROUTES: Country Decision Report — student-only.
import { Router } from "express";
import { getReportOptions, createDecisionReport } from "../controllers/report.controller.js";
import { protect, authorize } from "../middleware/auth.js";

const router = Router();

router.use(protect, authorize("student"));

router.get("/options", getReportOptions);          // GET  /api/reports/options
router.post("/decision", createDecisionReport);    // POST /api/reports/decision

export default router;
