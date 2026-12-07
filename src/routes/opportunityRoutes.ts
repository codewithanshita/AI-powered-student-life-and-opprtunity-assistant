import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { createRecord, deleteRecord, listCatalogRecords, updateMockOpportunityTracking, updateRecord } from "../mockRepository";
import { parseCatalogId, validTrackingPatch } from "../applicationTracking";
import { validateOpportunityInput } from "../recordValidation";
import {
  computeCompatibilityProfile,
  computeMatchScore,
  generateMatchExplanation,
  matchCategoryFromScore,
  assessEligibility,
  deadlineStatus,
} from "../matchingService";

const router = express.Router();
const opportunityColumns = ["title", "description", "source", "deadline", "category", "eligibility", "location", "link"] as const;

router.get("/", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) return res.json(listCatalogRecords("opportunities", userId));

    const [result, signalsResult] = await Promise.all([
      pool.query(
        `SELECT o.id, o.title, o.description, o.deadline, o.category, o.source, o.eligibility, o.location, o.link, o.created_at,
                COALESCE(t.saved, FALSE) AS saved, t.application_status
         FROM opportunities o
         LEFT JOIN user_opportunity_tracking t ON t.opportunity_id = o.id AND t.user_id = $1
         WHERE o.user_id IS NULL OR o.user_id = $1
         ORDER BY o.deadline ASC`,
        [userId],
      ),
      pool.query(
        `SELECT DISTINCT category FROM assignments WHERE user_id = $1 AND category IS NOT NULL
         UNION
         SELECT DISTINCT category FROM tasks WHERE user_id = $1 AND category IS NOT NULL`,
        [userId],
      ),
    ]);

    const opportunities = result.rows;
    const categories = signalsResult.rows.map((row: any) => row.category).filter((v: unknown): v is string => typeof v === "string");
    const profile = computeCompatibilityProfile(userId, opportunities, [], { categories });

    const matchedOpportunities = opportunities.map((opp) => {
      const { overall, skillsMatch, eligibilityMatch, locationMatch, deadlineProximity } = computeMatchScore(
        profile,
        {
          eligibility: opp.eligibility,
          category: opp.category,
          description: opp.description,
          location: opp.location,
          deadline: new Date(opp.deadline),
        },
      );

      const category = matchCategoryFromScore(overall);
      const eligibility = assessEligibility(profile, opp.eligibility);
      const dlStatus = deadlineStatus(new Date(opp.deadline));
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
        ...opp,
        matchScore: overall,
        matchCategory: category,
        eligible: eligibility.eligible,
        missingRequirements: eligibility.missingRequirements,
        deadlineStatus: dlStatus,
        matchExplanation: explanation,
        matchFactors: { skillsMatch, eligibilityMatch, locationMatch, deadlineProximity },
      };
    });

    return res.json(matchedOpportunities);
  } catch (err) {
    console.error("Opportunities could not be loaded:", err);
    return res.status(500).json({ message: "We could not load opportunities. Please try again." });
  }
});

router.put("/:id/tracking", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!Number.isSafeInteger(userId) || !userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = parseCatalogId(req.params.id);
  if (!id) return res.status(400).json({ message: "Opportunity ID must be a positive number." });
  if (!validTrackingPatch(req.body)) return res.status(400).json({ message: "Choose a valid saved flag or application status." });

  try {
    if (USE_MOCK_DATA) {
      const tracking = updateMockOpportunityTracking(userId, id, req.body);
      return tracking ? res.json({ id, ...tracking }) : res.status(404).json({ message: "Opportunity not found." });
    }
    const catalogItem = await pool.query("SELECT id FROM opportunities WHERE id = $1 AND (user_id IS NULL OR user_id = $2)", [id, userId]);
    if (!catalogItem.rows[0]) return res.status(404).json({ message: "Opportunity not found." });
    const saved = Object.prototype.hasOwnProperty.call(req.body, "saved") ? req.body.saved : null;
    const status = Object.prototype.hasOwnProperty.call(req.body, "application_status") ? req.body.application_status : null;
    const result = await pool.query(
      `INSERT INTO user_opportunity_tracking (user_id, opportunity_id, saved, application_status, updated_at)
       VALUES ($1, $2, COALESCE($3, FALSE), $4, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id, opportunity_id) DO UPDATE SET
         saved = COALESCE($3, user_opportunity_tracking.saved),
         application_status = CASE WHEN $5 THEN $4 ELSE user_opportunity_tracking.application_status END,
         updated_at = CURRENT_TIMESTAMP
       RETURNING opportunity_id AS id, saved, application_status, updated_at`,
      [userId, id, saved, status, Object.prototype.hasOwnProperty.call(req.body, "application_status")],
    );
    return res.json(result.rows[0]);
  } catch {
    console.error("Opportunity tracking could not be updated.");
    return res.status(500).json({ message: "We could not update that opportunity. Please try again." });
  }
});

router.post("/", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const parsed = validateOpportunityInput(req.body, true);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) return res.status(201).json(createRecord("opportunities", parsed.value, userId));
    const v = parsed.value;
    const result = await pool.query(
      `INSERT INTO opportunities (title, description, source, deadline, category, eligibility, location, link, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, title, description, source, deadline, category, eligibility, location, link, user_id, created_at`,
      [v.title, v.description ?? null, v.source ?? null, v.deadline, v.category ?? null, v.eligibility ?? null, v.location ?? null, v.link ?? null, userId],
    );
    return res.status(201).json(result.rows[0]);
  } catch {
    console.error("Opportunity could not be created.");
    return res.status(500).json({ message: "We could not create that opportunity. Please try again." });
  }
});

router.put("/:id", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = parseCatalogId(req.params.id);
  if (!id) return res.status(400).json({ message: "Opportunity ID must be a positive number." });
  const parsed = validateOpportunityInput(req.body);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) {
      const opportunity = updateRecord("opportunities", id, parsed.value, userId);
      return opportunity ? res.json(opportunity) : res.status(404).json({ message: "Opportunity not found." });
    }
    const entries = opportunityColumns.filter((column) => Object.prototype.hasOwnProperty.call(parsed.value, column));
    const setClause = entries.map((column, index) => `${column} = $${index + 1}`).join(", ");
    const values = entries.map((column) => parsed.value[column]);
    const result = await pool.query(
      `UPDATE opportunities SET ${setClause} WHERE id = $${entries.length + 1} AND user_id = $${entries.length + 2}
       RETURNING id, title, description, source, deadline, category, eligibility, location, link, user_id, created_at`,
      [...values, id, userId],
    );
    return result.rows[0] ? res.json(result.rows[0]) : res.status(404).json({ message: "Opportunity not found." });
  } catch {
    console.error("Opportunity could not be updated.");
    return res.status(500).json({ message: "We could not update that opportunity. Please try again." });
  }
});

router.delete("/:id", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = parseCatalogId(req.params.id);
  if (!id) return res.status(400).json({ message: "Opportunity ID must be a positive number." });

  try {
    if (USE_MOCK_DATA) {
      const opportunity = deleteRecord("opportunities", id, userId);
      return opportunity ? res.json({ message: "Opportunity removed." }) : res.status(404).json({ message: "Opportunity not found." });
    }
    const result = await pool.query(
      "DELETE FROM opportunities WHERE id = $1 AND user_id = $2 RETURNING id",
      [id, userId],
    );
    return result.rows[0] ? res.json({ message: "Opportunity removed." }) : res.status(404).json({ message: "Opportunity not found." });
  } catch {
    console.error("Opportunity could not be deleted.");
    return res.status(500).json({ message: "We could not delete that opportunity. Please try again." });
  }
});

export default router;
