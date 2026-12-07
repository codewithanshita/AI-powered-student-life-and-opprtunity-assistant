import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { createRecord, deleteRecord, listCatalogRecords, listRecords, updateMockScholarshipTracking, updateRecord } from "../mockRepository";
import { parseCatalogId, validTrackingPatch } from "../applicationTracking";
import { validateScholarshipInput } from "../recordValidation";
import {
  computeCompatibilityProfile,
  computeMatchScore,
  generateMatchExplanation,
  matchCategoryFromScore,
  assessEligibility,
  deadlineStatus,
} from "../matchingService";

const router = express.Router();
const scholarshipColumns = ["name", "provider", "description", "eligibility", "documents", "deadline", "amount", "state", "category", "link"] as const;

router.get("/", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) return res.json(listCatalogRecords("scholarships", userId));

    const [result, signalsResult] = await Promise.all([
      pool.query(
        `SELECT s.id, s.name, s.provider, s.description, s.amount, s.deadline, s.eligibility, s.documents,
                s.state, s.category, s.link, s.created_at,
                COALESCE(t.saved, FALSE) AS saved, t.application_status
         FROM scholarships s
         LEFT JOIN user_scholarship_tracking t ON t.scholarship_id = s.id AND t.user_id = $1
         WHERE s.user_id IS NULL OR s.user_id = $1
         ORDER BY s.deadline ASC`,
        [userId],
      ),
      pool.query(
        `SELECT DISTINCT category FROM assignments WHERE user_id = $1 AND category IS NOT NULL
         UNION
         SELECT DISTINCT category FROM tasks WHERE user_id = $1 AND category IS NOT NULL`,
        [userId],
      ),
    ]);

    const scholarships = result.rows;
    const categories = signalsResult.rows.map((row: any) => row.category).filter((v: unknown): v is string => typeof v === "string");
    const profile = computeCompatibilityProfile(userId, [], scholarships, { categories });

    const matchedScholarships = scholarships.map((sch) => {
      const { overall, skillsMatch, eligibilityMatch, locationMatch, deadlineProximity } = computeMatchScore(
        profile,
        {
          eligibility: sch.eligibility,
          category: sch.category,
          description: sch.description,
          location: sch.state,
          deadline: new Date(sch.deadline),
        },
      );

      const category = matchCategoryFromScore(overall);
      const eligibility = assessEligibility(profile, sch.eligibility);
      const dlStatus = deadlineStatus(new Date(sch.deadline));
      const explanation = generateMatchExplanation(
        overall,
        category,
        eligibility,
        dlStatus,
        skillsMatch,
        eligibilityMatch,
        locationMatch,
        deadlineProximity,
      );

      return {
        ...sch,
        matchScore: overall,
        matchCategory: category,
        eligible: eligibility.eligible,
        missingRequirements: eligibility.missingRequirements,
        deadlineStatus: dlStatus,
        matchExplanation: explanation,
        matchFactors: { skillsMatch, eligibilityMatch, locationMatch, deadlineProximity },
      };
    });

    return res.json(matchedScholarships);
  } catch (err) {
    console.error("Scholarships could not be loaded:", err);
    return res.status(500).json({ message: "We could not load scholarships. Please try again." });
  }
});

router.put("/:id/tracking", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!Number.isSafeInteger(userId) || !userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = parseCatalogId(req.params.id);
  if (!id) return res.status(400).json({ message: "Scholarship ID must be a positive number." });
  if (!validTrackingPatch(req.body)) return res.status(400).json({ message: "Choose a valid saved flag or application status." });

  try {
    if (USE_MOCK_DATA) {
      const tracking = updateMockScholarshipTracking(userId, id, req.body);
      return tracking ? res.json({ id, ...tracking }) : res.status(404).json({ message: "Scholarship not found." });
    }
    const catalogItem = await pool.query("SELECT id FROM scholarships WHERE id = $1 AND (user_id IS NULL OR user_id = $2)", [id, userId]);
    if (!catalogItem.rows[0]) return res.status(404).json({ message: "Scholarship not found." });
    const saved = Object.prototype.hasOwnProperty.call(req.body, "saved") ? req.body.saved : null;
    const status = Object.prototype.hasOwnProperty.call(req.body, "application_status") ? req.body.application_status : null;
    const result = await pool.query(
      `INSERT INTO user_scholarship_tracking (user_id, scholarship_id, saved, application_status, updated_at)
       VALUES ($1, $2, COALESCE($3, FALSE), $4, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id, scholarship_id) DO UPDATE SET
         saved = COALESCE($3, user_scholarship_tracking.saved),
         application_status = CASE WHEN $5 THEN $4 ELSE user_scholarship_tracking.application_status END,
         updated_at = CURRENT_TIMESTAMP
       RETURNING scholarship_id AS id, saved, application_status, updated_at`,
      [userId, id, saved, status, Object.prototype.hasOwnProperty.call(req.body, "application_status")],
    );
    return res.json(result.rows[0]);
  } catch {
    console.error("Scholarship tracking could not be updated.");
    return res.status(500).json({ message: "We could not update that scholarship. Please try again." });
  }
});

router.post("/", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const parsed = validateScholarshipInput(req.body, true);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) return res.status(201).json(createRecord("scholarships", parsed.value, userId));
    const v = parsed.value;
    const result = await pool.query(
      `INSERT INTO scholarships (name, provider, description, eligibility, documents, deadline, amount, state, category, link, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, name, provider, description, eligibility, documents, deadline, amount, state, category, link, user_id, created_at`,
      [v.name, v.provider ?? null, v.description ?? null, v.eligibility ?? null, v.documents ?? null, v.deadline, v.amount ?? null, v.state ?? null, v.category ?? null, v.link ?? null, userId],
    );
    return res.status(201).json(result.rows[0]);
  } catch {
    console.error("Scholarship could not be created.");
    return res.status(500).json({ message: "We could not create that scholarship. Please try again." });
  }
});

router.put("/:id", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = parseCatalogId(req.params.id);
  if (!id) return res.status(400).json({ message: "Scholarship ID must be a positive number." });
  const parsed = validateScholarshipInput(req.body);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) {
      const scholarship = updateRecord("scholarships", id, parsed.value, userId);
      return scholarship ? res.json(scholarship) : res.status(404).json({ message: "Scholarship not found." });
    }
    const entries = scholarshipColumns.filter((column) => Object.prototype.hasOwnProperty.call(parsed.value, column));
    const setClause = entries.map((column, index) => `${column} = $${index + 1}`).join(", ");
    const values = entries.map((column) => parsed.value[column]);
    const result = await pool.query(
      `UPDATE scholarships SET ${setClause} WHERE id = $${entries.length + 1} AND user_id = $${entries.length + 2}
       RETURNING id, name, provider, description, eligibility, documents, deadline, amount, state, category, link, user_id, created_at`,
      [...values, id, userId],
    );
    return result.rows[0] ? res.json(result.rows[0]) : res.status(404).json({ message: "Scholarship not found." });
  } catch {
    console.error("Scholarship could not be updated.");
    return res.status(500).json({ message: "We could not update that scholarship. Please try again." });
  }
});

router.delete("/:id", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = parseCatalogId(req.params.id);
  if (!id) return res.status(400).json({ message: "Scholarship ID must be a positive number." });

  try {
    if (USE_MOCK_DATA) {
      const scholarship = deleteRecord("scholarships", id, userId);
      return scholarship ? res.json({ message: "Scholarship removed." }) : res.status(404).json({ message: "Scholarship not found." });
    }
    const result = await pool.query(
      "DELETE FROM scholarships WHERE id = $1 AND user_id = $2 RETURNING id",
      [id, userId],
    );
    return result.rows[0] ? res.json({ message: "Scholarship removed." }) : res.status(404).json({ message: "Scholarship not found." });
  } catch {
    console.error("Scholarship could not be deleted.");
    return res.status(500).json({ message: "We could not delete that scholarship. Please try again." });
  }
});

router.get("/state/:state", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      const state = req.params.state.toLowerCase();
      return res.json(listRecords("scholarships", "deadline", "asc", userId).filter((item) =>
        item.state?.toLowerCase() === state || item.state === "All States",
      ));
    }
    const result = await pool.query(
      "SELECT id, name, provider, description, amount, deadline, eligibility, documents, state, category, link, created_at FROM scholarships WHERE (user_id IS NULL OR user_id = $1) AND (LOWER(state) = LOWER($2) OR state = 'All States') ORDER BY deadline ASC",
      [userId, req.params.state],
    );
    return res.json(result.rows);
  } catch {
    console.error("Scholarships by state could not be loaded.");
    return res.status(500).json({ message: "We could not load scholarships. Please try again." });
  }
});

export default router;
