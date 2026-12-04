import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { createRecord, deleteRecord, listRecords, updateRecord } from "../mockRepository";
import { validateAssignmentInput } from "../recordValidation";

const router = express.Router();
const columns = ["title", "description", "due_date", "category", "completed"] as const;

function authenticatedUserId(req: express.Request): number | undefined {
  const userId = (req as any).user?.userId;
  return Number.isSafeInteger(userId) && userId > 0 ? userId : undefined;
}

function recordId(req: express.Request): number | undefined {
  const id = Number(req.params.id);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

router.get("/", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  try {
    if (USE_MOCK_DATA) return res.json(listRecords("assignments", "due_date", "asc", userId));
    const result = await pool.query(
      "SELECT id, title, description, due_date, category, completed, user_id, created_at FROM assignments WHERE user_id = $1 ORDER BY due_date ASC",
      [userId],
    );
    return res.json(result.rows);
  } catch {
    console.error("Assignments could not be loaded.");
    return res.status(500).json({ message: "We could not load assignments. Please try again." });
  }
});

router.post("/", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const parsed = validateAssignmentInput(req.body, true);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) return res.status(201).json(createRecord("assignments", parsed.value, userId));
    const result = await pool.query(
      `INSERT INTO assignments (title, description, due_date, category, completed, user_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, description, due_date, category, completed, user_id, created_at`,
      [parsed.value.title, parsed.value.description ?? null, parsed.value.due_date, parsed.value.category ?? null, parsed.value.completed, userId],
    );
    return res.status(201).json(result.rows[0]);
  } catch {
    console.error("Assignment could not be created.");
    return res.status(500).json({ message: "We could not create that assignment. Please try again." });
  }
});

router.put("/:id", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = recordId(req);
  if (!id) return res.status(400).json({ message: "Assignment ID must be a positive number." });
  const parsed = validateAssignmentInput(req.body);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) {
      const assignment = updateRecord("assignments", id, parsed.value, userId);
      return assignment ? res.json(assignment) : res.status(404).json({ message: "Assignment not found." });
    }
    const entries = columns.filter((column) => Object.prototype.hasOwnProperty.call(parsed.value, column));
    const setClause = entries.map((column, index) => `${column} = $${index + 1}`).join(", ");
    const values = entries.map((column) => parsed.value[column]);
    const result = await pool.query(
      `UPDATE assignments SET ${setClause} WHERE id = $${entries.length + 1} AND user_id = $${entries.length + 2}
       RETURNING id, title, description, due_date, category, completed, user_id, created_at`,
      [...values, id, userId],
    );
    return result.rows[0] ? res.json(result.rows[0]) : res.status(404).json({ message: "Assignment not found." });
  } catch {
    console.error("Assignment could not be updated.");
    return res.status(500).json({ message: "We could not update that assignment. Please try again." });
  }
});

router.delete("/:id", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = recordId(req);
  if (!id) return res.status(400).json({ message: "Assignment ID must be a positive number." });

  try {
    if (USE_MOCK_DATA) {
      const assignment = deleteRecord("assignments", id, userId);
      return assignment ? res.json({ message: "Assignment removed." }) : res.status(404).json({ message: "Assignment not found." });
    }
    const result = await pool.query(
      "DELETE FROM assignments WHERE id = $1 AND user_id = $2 RETURNING id",
      [id, userId],
    );
    return result.rows[0] ? res.json({ message: "Assignment removed." }) : res.status(404).json({ message: "Assignment not found." });
  } catch {
    console.error("Assignment could not be deleted.");
    return res.status(500).json({ message: "We could not delete that assignment. Please try again." });
  }
});

export default router;
