import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { createRecord, deleteRecord, listRecords, updateRecord } from "../mockRepository";
import { validateTaskInput } from "../recordValidation";

const router = express.Router();
const columns = ["title", "description", "due_date", "priority", "category", "completed"] as const;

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
    if (USE_MOCK_DATA) return res.json(listRecords("tasks", "due_date", "asc", userId));
    const result = await pool.query(
      "SELECT id, title, description, due_date, priority, category, completed, user_id, created_at FROM tasks WHERE user_id = $1 ORDER BY due_date ASC",
      [userId],
    );
    return res.json(result.rows);
  } catch {
    console.error("Tasks could not be loaded.");
    return res.status(500).json({ message: "We could not load tasks. Please try again." });
  }
});

router.post("/", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const parsed = validateTaskInput(req.body, true);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) return res.status(201).json(createRecord("tasks", parsed.value, userId));
    const result = await pool.query(
      `INSERT INTO tasks (title, description, due_date, priority, category, completed, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, title, description, due_date, priority, category, completed, user_id, created_at`,
      [parsed.value.title, parsed.value.description ?? null, parsed.value.due_date, parsed.value.priority, parsed.value.category ?? null, parsed.value.completed, userId],
    );
    return res.status(201).json(result.rows[0]);
  } catch {
    console.error("Task could not be created.");
    return res.status(500).json({ message: "We could not create that task. Please try again." });
  }
});

router.put("/:id", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = recordId(req);
  if (!id) return res.status(400).json({ message: "Task ID must be a positive number." });
  const parsed = validateTaskInput(req.body);
  if (!parsed.valid) return res.status(400).json({ message: parsed.message });

  try {
    if (USE_MOCK_DATA) {
      const task = updateRecord("tasks", id, parsed.value, userId);
      return task ? res.json(task) : res.status(404).json({ message: "Task not found." });
    }
    const entries = columns.filter((column) => Object.prototype.hasOwnProperty.call(parsed.value, column));
    const setClause = entries.map((column, index) => `${column} = $${index + 1}`).join(", ");
    const values = entries.map((column) => parsed.value[column]);
    const result = await pool.query(
      `UPDATE tasks SET ${setClause} WHERE id = $${entries.length + 1} AND user_id = $${entries.length + 2}
       RETURNING id, title, description, due_date, priority, category, completed, user_id, created_at`,
      [...values, id, userId],
    );
    return result.rows[0] ? res.json(result.rows[0]) : res.status(404).json({ message: "Task not found." });
  } catch {
    console.error("Task could not be updated.");
    return res.status(500).json({ message: "We could not update that task. Please try again." });
  }
});

router.delete("/:id", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const id = recordId(req);
  if (!id) return res.status(400).json({ message: "Task ID must be a positive number." });

  try {
    if (USE_MOCK_DATA) {
      const task = deleteRecord("tasks", id, userId);
      return task ? res.json({ message: "Task removed." }) : res.status(404).json({ message: "Task not found." });
    }
    const result = await pool.query("DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id", [id, userId]);
    return result.rows[0] ? res.json({ message: "Task removed." }) : res.status(404).json({ message: "Task not found." });
  } catch {
    console.error("Task could not be deleted.");
    return res.status(500).json({ message: "We could not delete that task. Please try again." });
  }
});

router.get("/priority/high", async (req, res) => {
  const userId = authenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  try {
    if (USE_MOCK_DATA) {
      return res.json(listRecords("tasks", "due_date", "asc", userId).filter((task) => task.priority === "High"));
    }
    const result = await pool.query(
      "SELECT id, title, description, due_date, priority, category, completed, user_id, created_at FROM tasks WHERE user_id = $1 AND priority = 'High' ORDER BY due_date ASC",
      [userId],
    );
    return res.json(result.rows);
  } catch {
    console.error("High priority tasks could not be loaded.");
    return res.status(500).json({ message: "We could not load high-priority tasks. Please try again." });
  }
});

export default router;
