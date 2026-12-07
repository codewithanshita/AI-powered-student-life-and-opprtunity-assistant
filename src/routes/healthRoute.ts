import express from "express";
import { USE_MOCK_DATA } from "../config";
import { pool } from "../db";

const router = express.Router();

router.get("/", async (_req, res) => {
  try {
    if (!USE_MOCK_DATA) {
      await pool.query("SELECT 1");
    }
    const status = {
      status: "ok",
      database: USE_MOCK_DATA ? "mock" : "postgresql",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
    };
    res.json({ ...status, project: "AI-Powered Student Life Assistant" });
  } catch {
    res.status(503).json({ status: "unhealthy", database: "error", timestamp: new Date().toISOString() });
  }
});

export default router;
