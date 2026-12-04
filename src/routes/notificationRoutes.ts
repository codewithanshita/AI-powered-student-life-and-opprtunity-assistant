import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { listMockNotifications, markMockNotificationRead } from "../mockRepository";

const router = express.Router();

router.get("/", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  try {
    if (USE_MOCK_DATA) return res.json(listMockNotifications(userId));
    const result = await pool.query(
      "SELECT id, title, message, type, read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC",
      [userId],
    );
    return res.json(result.rows);
  } catch {
    console.error("Notifications could not be loaded.");
    return res.status(500).json({ message: "We could not load notifications. Please try again." });
  }
});

router.put("/:id/read", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  const id = Number(req.params.id);
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: "Notification ID must be a positive number." });
  try {
    if (USE_MOCK_DATA) {
      const notification = markMockNotificationRead(userId, id);
      return notification ? res.json(notification) : res.status(404).json({ message: "Notification not found." });
    }
    const result = await pool.query(
      "UPDATE notifications SET read = TRUE WHERE id = $1 AND user_id = $2 RETURNING id, title, message, type, read, created_at",
      [id, userId],
    );
    return result.rows[0] ? res.json(result.rows[0]) : res.status(404).json({ message: "Notification not found." });
  } catch {
    console.error("Notification could not be updated.");
    return res.status(500).json({ message: "We could not update that notification. Please try again." });
  }
});

export default router;
