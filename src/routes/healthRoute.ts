import express from "express";
import { pool } from "../db";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    // Safe status check - no secrets, no database credentials, no internal errors
    const status = {
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
    };
    res.json({ ...status, project: "AI-Powered Student Life Assistant" });
  } catch (error) {
    // Never expose errors in production health check
    res.status(503).json({ status: "unhealthy", timestamp: new Date().toISOString() });
  }
});

export default router;