// ROUTES: survival guide.
import { Router } from "express";
import { getSurvivalGuide, suggest } from "../controllers/survival.controller.js";
import { protect, authorize } from "../middleware/auth.js";

const router = Router();

router.get("/suggest", protect, authorize("student"), suggest); // GET /api/survival-guide/suggest?q=
router.get("/", protect, authorize("student"), getSurvivalGuide); // GET /api/survival-guide

export default router;
