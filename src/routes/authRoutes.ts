import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import {
  getMockOnboardingProgress,
  getMockUserById,
  saveMockOnboardingProgress,
  updateMockUserProfile,
  type OnboardingProgress,
} from "../mockRepository";

const router = express.Router();

function requestBody(req: express.Request): Record<string, unknown> {
  return req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
}

function publicUser(user: Record<string, any>) {
  return {
    id: Number(user.id),
    ...(typeof user.clerk_id === "string" ? { clerk_id: user.clerk_id } : {}),
    name: user.name,
    email: user.email,
    role: user.role || "student",
    ...(user.created_at ? { created_at: user.created_at } : {}),
  };
}

router.get("/me", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });

  if (USE_MOCK_DATA) {
    const user = getMockUserById(userId);
    if (!user) return res.status(404).json({ message: "User not found." });
    const onboardingProgress = getMockOnboardingProgress(userId);
    return res.json({
      ...publicUser(user),
      fullName: user.fullName || user.name || "",
      onboardingProgress,
    });
  }

  try {
    const result = await pool.query(
      "SELECT id, clerk_id, name, email, role, created_at FROM users WHERE id = $1",
      [userId],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: "User not found." });
    return res.json(publicUser(result.rows[0]));
  } catch (err) {
    console.error("Profile could not be loaded:", err);
    return res.status(500).json({ message: "We could not load your profile. Please try again." });
  }
});

router.get("/me/onboarding", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });

  if (USE_MOCK_DATA) {
    return res.json(getMockOnboardingProgress(userId));
  }

  try {
    const result = await pool.query(
      "SELECT onboarding_progress FROM user_preferences WHERE user_id = $1",
      [userId],
    );
    return res.json(result.rows[0]?.onboarding_progress || { step: 0, completed: false, collectedData: {} });
  } catch {
    return res.status(500).json({ message: "We could not load onboarding progress." });
  }
});

router.put("/me/onboarding", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });

  const progress = req.body as OnboardingProgress;
  if (USE_MOCK_DATA) {
    return res.json(saveMockOnboardingProgress(userId, progress));
  }

  try {
    const result = await pool.query(
      `INSERT INTO user_preferences (user_id, onboarding_progress, updated_at)
       VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE SET
         onboarding_progress = EXCLUDED.onboarding_progress,
         updated_at = CURRENT_TIMESTAMP
       RETURNING onboarding_progress`,
      [userId, JSON.stringify(progress || { step: 0, completed: false, collectedData: {} })],
    );
    return res.json(result.rows[0]?.onboarding_progress || progress);
  } catch {
    return res.status(500).json({ message: "We could not save onboarding progress." });
  }
});

router.put("/me", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });

  const body = requestBody(req);
  const rawName = typeof body.name === "string" ? body.name : typeof body.fullName === "string" ? body.fullName : "";
  const name = rawName.trim();
  if (!name || name.length > 100) {
    return res.status(400).json({ message: "Enter your name (up to 100 characters)." });
  }

  if (USE_MOCK_DATA) {
    const updated = updateMockUserProfile(userId, { name, fullName: name });
    return updated ? res.json(publicUser(updated)) : res.status(404).json({ message: "User not found." });
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET name = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id, clerk_id, name, email, role, created_at`,
      [name, userId],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: "User not found." });
    return res.json(publicUser(result.rows[0]));
  } catch (err) {
    console.error("Profile could not be updated:", err);
    return res.status(500).json({ message: "We could not update your profile. Please try again." });
  }
});

export default router;
