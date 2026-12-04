import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { createRecord, deleteRecord, listCatalogRecords, listRecords, updateMockOpportunityTracking, updateRecord } from "../mockRepository";
import { parseCatalogId, validTrackingPatch } from "../applicationTracking";
import {
  computeCompatibilityProfile,
  computeMatchScore,
  generateMatchExplanation,
  matchCategoryFromScore,
  assessEligibility,
  deadlineStatus,
} from "../matchingService";

const router = express.Router();

// Get all opportunities with matching
router.get("/", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) return res.json(listCatalogRecords("opportunities", userId));
    
    const result = await pool.query(
      `SELECT o.id, o.title, o.description, o.deadline, o.category, o.source, o.eligibility, o.location, o.link, o.created_at,
              COALESCE(t.saved, FALSE) AS saved, t.application_status
       FROM opportunities o
       LEFT JOIN user_opportunity_tracking t ON t.opportunity_id = o.id AND t.user_id = $1
       WHERE o.user_id IS NULL OR o.user_id = $1
       ORDER BY o.deadline ASC`,
      [userId],
    );
    
    const opportunities = result.rows;
    
    // Compute matches for each opportunity
    const profile = computeCompatibilityProfile(userId, opportunities, []);
    
    const matchedOpporunities = opportunities.map((opp) => {
      const { overall, skillsMatch, eligibilityMatch, locationMatch, deadlineProximity } = computeMatchScore(
        profile,
        {
          eligibility: opp.eligibility,
          category: opp.category,
          description: opp.description,
          location: opp.location,
          deadline: new Date(opp.deadline),
        }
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
        deadlineProximity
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
    
    res.json(matchedOpporunities);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Save/unsave an opportunity or track its application progress for the signed-in user.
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

// Create opportunity
router.post("/", async (req, res) => {
  const { title, description, source, deadline, category, eligibility, location, link } = req.body;
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      return res.status(201).json(createRecord("opportunities", { title, description, source, deadline, category, eligibility, location, link }, userId));
    }
    const result = await pool.query(
      "INSERT INTO opportunities (title, description, source, deadline, category, eligibility, location, link, user_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *",
      [title, description, source, deadline, category, eligibility, location, link, userId]
    );
    res.status(201).json(result.rows[0]);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Update opportunity
router.put("/:id", async (req, res) => {
  const { title, description, source, deadline, category, eligibility, location, link } = req.body;
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      const opportunity = updateRecord("opportunities", Number(req.params.id), { title, description, source, deadline, category, eligibility, location, link }, userId);
      if (!opportunity) return res.status(404).json({ message: "Opportunity not found" });
      return res.json(opportunity);
    }
    const result = await pool.query(
      "UPDATE opportunities SET title = $1, description = $2, source = $3, deadline = $4, category = $5, eligibility = $6, location = $7, link = $8 WHERE id = $9 AND user_id = $10 RETURNING *",
      [title, description, source, deadline, category, eligibility, location, link, req.params.id, userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Opportunity not found" });
    }
    res.json(result.rows[0]);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Delete opportunity
router.delete("/:id", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      const opportunity = deleteRecord("opportunities", Number(req.params.id), userId);
      if (!opportunity) return res.status(404).json({ message: "Opportunity not found" });
      return res.json({ message: "Opportunity removed" });
    }
    const result = await pool.query(
      "DELETE FROM opportunities WHERE id = $1 AND user_id = $2 RETURNING *",
      [req.params.id, userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Opportunity not found" });
    }
    res.json({ message: "Opportunity removed" });
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Get high priority tasks
router.get("/priority/high", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      return res.json(listRecords("tasks", "due_date", "asc", userId).filter((task) => task.priority === "High"));
    }
    const result = await pool.query(
      "SELECT * FROM tasks WHERE user_id = $1 AND priority = 'High' ORDER BY due_date ASC",
      [userId]
    );
    res.json(result.rows);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

export default router;