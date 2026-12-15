// MODEL: a finished Country Decision Report, kept so the student can share a
// read-only family version (in Bangla) by link. Deleted automatically after
// 60 days.
import mongoose from "mongoose";

const decisionReportSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    report: { type: Object, required: true },
    // Set only when the student shares it. Long and random, so links can't be guessed.
    shareToken: { type: String, unique: true, sparse: true },
    // What the public family page shows: a reduced snapshot (no email, no
    // agent trace) plus the Bangla explanation, frozen at share time.
    family: { type: Object, default: null },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

export default mongoose.model("DecisionReport", decisionReportSchema);
