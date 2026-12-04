import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { getMockDashboard, getMockDashboardCategory } from "../mockRepository";

const router = express.Router();

// ===== GET UNIFIED DASHBOARD DATA =====
router.get("/", async (req, res) => {
  try {
    const userId = (req as any).user?.userId;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (USE_MOCK_DATA) return res.json(getMockDashboard(userId));

    // Fetch user's integrations
    const integrationsResult = await pool.query(
      "SELECT * FROM user_integrations WHERE user_id = $1",
      [userId]
    );

    const integrations = integrationsResult.rows;

    // Fetch recent integration data for each platform
    const integrationIds = integrations
      .filter((i: any) => i.status === "connected")
      .map((i: any) => i.id);

    const dashboardData: any = {
      userId,
      summary: {
        importantMessages: [],
        collegeNotices: [],
        pendingAssignments: [],
        pendingDeadlines: [],
        internshipOpportunities: [],
        jobOpportunities: [],
        savedResources: [],
        githubActivity: [],
        events: []
      },
      integrations: []
    };

    // For each connected integration, fetch relevant data
    for (const integration of integrations) {
      if (integration.status !== "connected") continue;

      const platform = integration.platform;
      const integrationDataResult = await pool.query(
        `SELECT * FROM integration_data WHERE integration_id = $1 ORDER BY fetched_at DESC LIMIT 10`,
        [integration.id]
      );

      dashboardData.integrations.push({
        platform,
        data: integrationDataResult.rows
      });

      // Categorize data based on platform and data_type
      for (const data of integrationDataResult.rows) {
        if (data.data_type === "message" || data.data_type === "notice") {
          dashboardData.summary.collegeNotices.push({
            ...data,
            platform
          });
        } else if (data.data_type === "assignment") {
          dashboardData.summary.pendingAssignments.push({
            ...data,
            platform
          });
        } else if (data.data_type === "deadline") {
          dashboardData.summary.pendingDeadlines.push({
            ...data,
            platform
          });
        } else if (data.data_type === "internship" || data.data_type === "job") {
          dashboardData.summary.internshipOpportunities.push({
            ...data,
            platform
          });
        } else if (data.data_type === "resource") {
          dashboardData.summary.savedResources.push({
            ...data,
            platform
          });
        } else if (data.data_type === "github") {
          dashboardData.summary.githubActivity.push({
            ...data,
            platform
          });
        } else if (data.data_type === "event") {
          dashboardData.summary.events.push({
            ...data,
            platform
          });
        }
      }
    }

    // Sort deadlines by date
    dashboardData.summary.pendingDeadlines.sort(
      (a: any, b: any) => new Date(a.fetched_at).getTime() - new Date(b.fetched_at).getTime()
    );

    res.json(dashboardData);
  } catch (err) {
    console.error("Error fetching dashboard data:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ===== GET SPECIFIC CATEGORY FROM DASHBOARD =====
router.get("/category/:category", async (req, res) => {
  try {
    const userId = (req as any).user?.userId;
    const { category } = req.params;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const allowedCategories = [
      "importantMessages", "collegeNotices", "pendingAssignments",
      "pendingDeadlines", "internshipOpportunities", "jobOpportunities",
      "savedResources", "githubActivity", "events"
    ];

    if (!allowedCategories.includes(category)) {
      return res.status(400).json({ message: "Invalid category" });
    }

    if (USE_MOCK_DATA) {
      return res.json({ category, data: getMockDashboardCategory(userId, category).slice(0, 50) });
    }

    // Fetch integration data for this category
    const integrationsResult = await pool.query(
      "SELECT * FROM user_integrations WHERE user_id = $1 AND status = 'connected'",
      [userId]
    );

    const allData: any[] = [];

    for (const integration of integrationsResult.rows) {
      const dataResult = await pool.query(
        `SELECT * FROM integration_data WHERE integration_id = $1 AND data_type = $2 ORDER BY fetched_at DESC LIMIT 20`,
        [integration.id, category]
      );

      for (const data of dataResult.rows) {
        allData.push({
          ...data,
          platform: integration.platform
        });
      }
    }

    // Sort by fetched_at descending
    allData.sort((a: any, b: any) => new Date(b.fetched_at).getTime() - new Date(a.fetched_at).getTime());

    res.json({
      category,
      data: allData.slice(0, 50)
    });
  } catch (err) {
    console.error("Error fetching dashboard category:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;