// ROUTES: pages anyone with the link can open, no login (rate-limited in app.js).
import { Router } from "express";
import { getSharedReport } from "../controllers/report.controller.js";

const router = Router();

router.get("/reports/:token", getSharedReport); // GET /api/public/reports/:token

export default router;
