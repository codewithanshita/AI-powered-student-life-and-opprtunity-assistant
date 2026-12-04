import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { createRecord, deleteRecord, listCatalogRecords, listRecords, updateMockScholarshipTracking, updateRecord } from "../mockRepository";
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

// Get all scholarships with matching
router.get("/", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) return res.json(listCatalogRecords("scholarships", userId));
    
    const result = await pool.query(
      `SELECT s.id, s.name, s.provider, s.description, s.amount, s.deadline, s.eligibility, s.documents,
              s.state, s.category, s.link, s.created_at,
              COALESCE(t.saved, FALSE) AS saved, t.application_status
       FROM scholarships s
       LEFT JOIN user_scholarship_tracking t ON t.scholarship_id = s.id AND t.user_id = $1
       WHERE s.user_id IS NULL OR s.user_id = $1
       ORDER BY s.deadline ASC`,
      [userId],
    );
    
    const scholarships = result.rows;
    
    // Compute matches for each scholarship
    const profile = computeCompatibilityProfile(userId, [], scholarships);
    
    const matchedScholarships = scholarships.map((sch) => {
      const { overall, skillsMatch, eligibilityMatch, locationMatch, deadlineProximity } = computeMatchScore(
        profile,
        {
          eligibility: sch.eligibility,
          category: sch.category,
          description: sch.description,
          location: sch.state,
          deadline: new Date(sch.deadline),
        }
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
        deadlineProximity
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
    
    res.json(matchedScholarships);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Save/unsave a scholarship or track its application progress for the signed-in user.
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

// Create scholarship
router.post("/", async (req, res) => {
  const {
    name,
    provider,
    description,
    eligibility,
    documents,
    deadline,
    amount,
    state,
    category,
  } = req.body;
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      return res.status(201).json(createRecord("scholarships", {
        name, provider, description, eligibility, documents, deadline, amount, state, category,
      }, userId));
    }
    const result = await pool.query(
      "INSERT INTO scholarships (name, provider, description, eligibility, documents, deadline, amount, state, category, user_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *",
      [
        name,
        provider,
        description,
        eligibility,
        documents,
        deadline,
        amount,
        state,
        category,
        userId,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Update scholarship
router.put("/:id", async (req, res) => {
  const {
    name,
    provider,
    description,
    eligibility,
    documents,
    deadline,
    amount,
    state,
    category,
  } = req.body;
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      const scholarship = updateRecord("scholarships", Number(req.params.id), {
        name, provider, description, eligibility, documents, deadline, amount, state, category,
      }, userId);
      if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });
      return res.json(scholarship);
    }
    const result = await pool.query(
      "UPDATE scholarships SET name = $1, provider = $2, description = $3, eligibility = $4, documents = $5, deadline = $6, amount = $7, state = $8, category = $9 WHERE id = $10 AND user_id = $11 RETURNING *",
      [
        name,
        provider,
        description,
        eligibility,
        documents,
        deadline,
        amount,
        state,
        category,
        req.params.id,
        userId,
      ]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Scholarship not found" });
    }
    res.json(result.rows[0]);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Delete scholarship
router.delete("/:id", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      const scholarship = deleteRecord("scholarships", Number(req.params.id), userId);
      if (!scholarship) return res.status(404).json({ message: "Scholarship not found" });
      return res.json({ message: "Scholarship removed" });
    }
    const result = await pool.query(
      "DELETE FROM scholarships WHERE id = $1 AND user_id = $2 RETURNING *",
      [req.params.id, userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Scholarship not found" });
    }
    res.json({ message: "Scholarship removed" });
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// Get scholarships by state
router.get("/state/:state", async (req, res) => {
  try {
    const userId = (req as any).user?.userId as number | undefined;
    if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
    if (USE_MOCK_DATA) {
      const state = req.params.state.toLowerCase();
      return res.json(listRecords("scholarships", "deadline", "asc", userId).filter((item) =>
        item.state?.toLowerCase() === state || item.state === "All States"
      ));
    }
    const result = await pool.query(
      "SELECT * FROM scholarships WHERE user_id = $1 AND state = $2 ORDER BY deadline ASC",
      [userId, req.params.state]
    );
    res.json(result.rows);
  } catch (err: any) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

export default router;