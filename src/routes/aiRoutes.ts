import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import {
  AiProviderNotConfiguredError,
  AiProviderUnavailableError,
  AiRateLimitExhaustedError,
  analyzeAssignment,
  InvalidAiResponseError,
  validateAssignmentInstructions,
} from "../ai/assignmentAnalysis";
import {
  AiChatNotConfiguredError,
  AiChatUnavailableError,
  AiChatRateLimitExhaustedError,
  AiChatInvalidResponseError,
  chatAssistant,
  type ChatContext,
} from "../ai/aiChat";

const router = express.Router();

router.post("/assignment-analysis", async (req, res) => {
  const userId = (req as any).user?.userId;
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return res.status(401).json({ message: "Please sign in to use the assignment assistant." });
  }

  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body as Record<string, unknown> : {};
  const input = validateAssignmentInstructions(body.instructions);
  if (!input.valid) return res.status(400).json({ message: input.message });

  try {
    const analysis = await analyzeAssignment(input.text);
    return res.json({ analysis });
  } catch (error) {
    if (error instanceof AiRateLimitExhaustedError) {
      return res.status(429).json({
        message: error.message,
        code: "AI_RATE_LIMITED",
        ...(error.retryAfterSeconds != null ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
      });
    }
    if (error instanceof AiProviderNotConfiguredError) {
      return res.status(503).json({ message: error.message, code: "AI_NOT_CONFIGURED" });
    }
    if (error instanceof InvalidAiResponseError) {
      return res.status(502).json({ message: error.message });
    }
    if (error instanceof AiProviderUnavailableError) {
      return res.status(502).json({ message: error.message });
    }
    console.error("Assignment analysis failed.");
    return res.status(500).json({ message: "We could not analyze these instructions. Please try again." });
  }
});

// Helper: fetch the signed-in user's upcoming assignments and tasks for AI context.
async function getChatContext(userId: number): Promise<ChatContext> {
  if (USE_MOCK_DATA) {
    const { listRecords } = await import("../mockRepository");
    const assignments = listRecords("assignments", "due_date", "asc", userId).filter((a: any) => !a.completed);
    const tasks = listRecords("tasks", "due_date", "asc", userId).filter((t: any) => !t.completed);
    return {
      upcomingAssignments: assignments.map((a: any) => ({
        id: a.id,
        title: a.title,
        due_date: a.due_date,
        category: a.category ?? null,
        completed: a.completed,
      })),
      upcomingTasks: tasks.map((t: any) => ({
        id: t.id,
        title: t.title,
        due_date: t.due_date,
        priority: t.priority ?? null,
        category: t.category ?? null,
        completed: t.completed,
      })),
    };
  }
  const [assignmentsResult, tasksResult] = await Promise.all([
    pool.query(
      "SELECT id, title, due_date, category, completed FROM assignments WHERE user_id = $1 AND completed = FALSE ORDER BY due_date ASC LIMIT 10",
      [userId],
    ),
    pool.query(
      "SELECT id, title, due_date, priority, category, completed FROM tasks WHERE user_id = $1 AND completed = FALSE ORDER BY due_date ASC LIMIT 10",
      [userId],
    ),
  ]);
  return {
    upcomingAssignments: assignmentsResult.rows.map((row: any) => ({
      id: row.id,
      title: row.title,
      due_date: row.due_date,
      category: row.category ?? null,
      completed: row.completed,
    })),
    upcomingTasks: tasksResult.rows.map((row: any) => ({
      id: row.id,
      title: row.title,
      due_date: row.due_date,
      priority: row.priority ?? null,
      category: row.category ?? null,
      completed: row.completed,
    })),
  };
}

router.post("/chat", async (req, res) => {
  const userId = (req as any).user?.userId;
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return res.status(401).json({ message: "Please sign in to use the AI assistant." });
  }

  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body as Record<string, unknown> : {};
  const message = typeof body.message === "string" ? body.message : "";
  if (!message.trim()) {
    return res.status(400).json({ message: "Type a message to send to the assistant." });
  }

  try {
    const context = await getChatContext(userId);
    const reply = await chatAssistant(message, context);
    return res.json({ reply });
  } catch (error) {
    if (error instanceof AiChatRateLimitExhaustedError) {
      return res.status(429).json({
        message: error.message,
        code: "AI_RATE_LIMITED",
        ...(error.retryAfterSeconds != null ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
      });
    }
    if (error instanceof AiChatNotConfiguredError) {
      return res.status(503).json({ message: error.message, code: "AI_NOT_CONFIGURED" });
    }
    if (error instanceof AiChatInvalidResponseError) {
      return res.status(502).json({ message: error.message });
    }
    if (error instanceof AiChatUnavailableError) {
      return res.status(502).json({ message: error.message });
    }
    if (error instanceof AiProviderNotConfiguredError) {
      return res.status(503).json({ message: error.message, code: "AI_NOT_CONFIGURED" });
    }
    if (error instanceof InvalidAiResponseError) {
      return res.status(502).json({ message: error.message });
    }
    if (error instanceof AiProviderUnavailableError) {
      return res.status(502).json({ message: error.message });
    }
    console.error("AI assistant chat failed.");
    return res.status(500).json({ message: "We could not get a response from the assistant. Please try again." });
  }
});

export default router;
