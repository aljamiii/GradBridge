// CONTROLLER: Country Decision Report (agent-driven, see services/decisionAgent.js).
import { runDecisionReport } from "../services/decisionAgent.js";
import { COUNTRIES } from "../services/agentTools.js";
import { getIO } from "../socket.js";
import crypto from "node:crypto";
import mongoose from "mongoose";
import DecisionReport from "../models/DecisionReport.js";
import User from "../models/User.js";
import { familySnapshot, writeBanglaSummary } from "../services/familyReport.js";

const cache = new Map(); // `${userId}|${input}` → { data, expires }
const TTL_MS = 30 * 60 * 1000;
const running = new Set(); // one report at a time per student (free-tier quota)

// GET /api/reports/options — what the report form can offer
export const getReportOptions = (req, res) => {
  res.json({ success: true, countries: COUNTRIES, maxCountries: 3 });
};

// POST /api/reports/decision
// body: { countries: [], degreeLevel, field, budgetUSD, lifestyle, age, yearsExperience, requestId }
// Progress is pushed live over Socket.io as "report:progress" to the student's
// own room; the HTTP response carries the finished report.
export const createDecisionReport = async (req, res, next) => {
  const userId = String(req.user.id);
  const p = req.user.studentProfile ?? {};
  if (p.cgpa == null) {
    return res.status(400).json({
      success: false,
      message: "Add your CGPA (and English test, if you have one) to your profile first. The report scores eligibility from it.",
    });
  }
  if (running.has(userId)) {
    return res.status(429).json({ success: false, message: "A report is already being prepared for you. Please wait for it to finish." });
  }

  const input = {
    countries: Array.isArray(req.body.countries) ? req.body.countries.map(String) : [],
    degreeLevel: req.body.degreeLevel,
    field: req.body.field,
    budgetUSD: req.body.budgetUSD ?? p.budgetUSD,
    lifestyle: req.body.lifestyle,
    age: req.body.age,
    yearsExperience: req.body.yearsExperience,
  };
  const requestId = String(req.body.requestId || "").slice(0, 64);
  const key = `${userId}|${JSON.stringify(input)}|${p.cgpa}|${p.englishTest?.name}|${p.englishTest?.score}|${p.researchExperience?.months}`;
  const hit = cache.get(key);
  // Drop expired entries so the cache can't grow without bound.
  if (cache.size > 200) for (const [k, v] of cache) if (v.expires <= Date.now()) cache.delete(k);
  if (hit && hit.expires > Date.now()) {
    return res.json({ success: true, cached: true, report: hit.data });
  }

  const room = `user:${userId}`;
  const onProgress = (event) => getIO()?.to(room).emit("report:progress", { requestId, ...event });

  running.add(userId);
  try {
    const report = await runDecisionReport({ user: req.user, input, onProgress });
    // Keep it so it can be shared with family later (best-effort).
    const saved = await DecisionReport.create({ owner: req.user._id, report }).catch(() => null);
    report.id = saved?._id ?? null;
    cache.set(key, { data: report, expires: Date.now() + TTL_MS });
    res.json({ success: true, cached: false, report });
  } catch (err) {
    next(err);
  } finally {
    running.delete(userId);
  }
};

// ---------------------------------------------------------------- sharing
const ownReport = (req) =>
  mongoose.isValidObjectId(req.params.id)
    ? DecisionReport.findOne({ _id: req.params.id, owner: req.user._id })
    : null;

// POST /api/reports/:id/share → a read-only family link, explained in Bangla.
// Sharing again returns the same link.
export const shareReport = async (req, res, next) => {
  try {
    const doc = await ownReport(req);
    if (!doc) return res.status(404).json({ success: false, message: "Report not found. Generate it again, then share." });

    if (!doc.shareToken) {
      const snapshot = familySnapshot(req.user, doc.report);
      const bn = await writeBanglaSummary(snapshot, doc.report.narrative);
      doc.family = { ...snapshot, bn };
      doc.shareToken = crypto.randomBytes(16).toString("base64url");
      await doc.save();
    }
    res.json({ success: true, token: doc.shareToken, path: `/r/${doc.shareToken}`, aiText: Boolean(doc.family?.bn) });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/reports/:id/share → the link stops working immediately.
export const unshareReport = async (req, res, next) => {
  try {
    const doc = await ownReport(req);
    if (!doc) return res.status(404).json({ success: false, message: "Report not found." });
    doc.shareToken = undefined;
    doc.family = null;
    await doc.save();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

// GET /api/public/reports/:token — no login; only the family snapshot.
export const getSharedReport = async (req, res, next) => {
  try {
    const token = String(req.params.token || "");
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) {
      return res.status(404).json({ success: false, message: "This link is not valid." });
    }
    const doc = await DecisionReport.findOne({ shareToken: token }).select("family createdAt expiresAt").lean();
    if (!doc?.family) {
      return res.status(404).json({ success: false, message: "This link has expired or was turned off by the student." });
    }
    res.set("Cache-Control", "no-store");
    res.set("X-Robots-Tag", "noindex");
    res.json({ success: true, report: doc.family, expiresAt: doc.expiresAt });
  } catch (err) {
    next(err);
  }
};

// ------------------------------------------------- people to talk to there
// GET /api/reports/people?country=Canada&field=Computer Science
// Real people already in that country who chose to be reachable: students
// who opted in to the Network Map, and approved, visible mentors. Same
// people students can already find on the map and mentor pages.
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getPeopleThere = async (req, res, next) => {
  try {
    const country = String(req.query.country || "");
    if (!COUNTRIES.includes(country)) {
      return res.status(400).json({ success: false, message: "Unknown country." });
    }
    const field = String(req.query.field || "").trim().slice(0, 60);
    const countryRe = new RegExp(`^${escapeRe(country)}$`, "i");
    const fieldWords = field.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);

    const [students, mentors] = await Promise.all([
      User.find({
        role: "student",
        _id: { $ne: req.user._id },
        "studentProfile.abroad.optIn": true,
        "studentProfile.abroad.country": countryRe,
      })
        .select("name studentProfile.abroad")
        .limit(60)
        .lean(),
      User.find({
        role: "mentor",
        "mentorProfile.verificationStatus": "approved",
        "mentorProfile.isVisible": true,
        "mentorProfile.country": countryRe,
      })
        .select("name mentorProfile.university mentorProfile.city mentorProfile.expertise")
        .limit(10)
        .lean(),
    ]);

    // Same subject first, then those who offer the most kinds of help.
    const sameField = (a) =>
      fieldWords.length > 0 && fieldWords.some((w) => String(a.subject || "").toLowerCase().includes(w));
    const ranked = students
      .map((s) => ({ s, a: s.studentProfile.abroad }))
      .sort((x, y) => sameField(y.a) - sameField(x.a) || (y.a.helpWith?.length ?? 0) - (x.a.helpWith?.length ?? 0));

    res.json({
      success: true,
      country,
      totalStudents: students.length,
      students: ranked.slice(0, 3).map(({ s, a }) => ({
        id: s._id,
        name: s.name,
        university: a.university,
        city: a.city,
        subject: a.subject,
        degreeLevel: a.degreeLevel,
        helpWith: a.helpWith ?? [],
        sameField: sameField(a),
      })),
      mentors: mentors.slice(0, 2).map((m) => ({
        id: m._id,
        name: m.name,
        university: m.mentorProfile?.university,
        city: m.mentorProfile?.city,
        expertise: (m.mentorProfile?.expertise ?? []).slice(0, 3),
      })),
    });
  } catch (err) {
    next(err);
  }
};
