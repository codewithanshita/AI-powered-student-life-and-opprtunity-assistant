import express from "express";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { getMockIntegration, listMockIntegrations, removeMockIntegration, saveMockIntegration } from "../mockRepository";

const router = express.Router();
const withoutCredentials = (integration: any) => {
  if (!integration) return integration;
  const { access_token: _accessToken, refresh_token: _refreshToken, ...safeIntegration } = integration;
  return safeIntegration;
};

// ===== CONNECT INTEGRATION =====
router.post("/connect", async (req, res) => {
  const userId = (req as any).user?.userId;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const allowedPlatforms = ["Google account", "Gmail", "Google Calendar", "Google Classroom", "WhatsApp", "LinkedIn", "GitHub", "Instagram"];
  if (typeof req.body?.platform !== "string" || req.body.platform.trim().length < 2 || req.body.platform.length > 100) {
    return res.status(400).json({ message: "Choose a supported integration platform." });
  }
  const platform = req.body.platform.trim();
  if (!allowedPlatforms.includes(platform)) {
    return res.status(400).json({ message: "Choose a supported integration platform." });
  }
  if (USE_MOCK_DATA) {
    const integration = saveMockIntegration(userId, {
      platform,
      platformUserId: null,
      permissions: [{ name: "OAuth approval required", granted: false }],
    });
    integration.status = "oauth_required";
    return res.status(201).json({
      message: "Sample integration state created. No real account was connected.",
      integration,
    });
  }
  return res.status(501).json({
    message: "OAuth connection is not configured for this platform. No account has been connected.",
    code: "INTEGRATION_OAUTH_NOT_CONFIGURED",
  });
});

// ===== DISCONNECT INTEGRATION =====
router.post("/disconnect", async (req, res) => {
  try {
    const { platform } = req.body;
    const userId = (req as any).user?.userId;

    if (!userId || !platform) {
      return res.status(400).json({ message: "User ID and platform are required" });
    }

    if (USE_MOCK_DATA) {
      removeMockIntegration(userId, platform);
      return res.json({ message: "Integration disconnected successfully" });
    }

    await pool.query(
      "DELETE FROM user_integrations WHERE user_id = $1 AND platform = $2",
      [userId, platform]
    );

    res.json({ message: "Integration disconnected successfully" });
  } catch (err) {
    console.error("Error disconnecting integration:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ===== GET USER'S INTEGRATIONS =====
router.get("/", async (req, res) => {
  try {
    const userId = (req as any).user?.userId;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (USE_MOCK_DATA) {
      return res.json({ integrations: listMockIntegrations(userId) });
    }

    const result = await pool.query(
      "SELECT * FROM user_integrations WHERE user_id = $1",
      [userId]
    );

    res.json({ integrations: result.rows.map(withoutCredentials) });
  } catch (err) {
    console.error("Error fetching integrations:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ===== FETCH DATA FROM INTEGRATION =====
router.get("/:platform/data", async (req, res) => {
  try {
    const { platform } = req.params;
    const userId = (req as any).user?.userId;

    if (!userId || !platform) {
      return res.status(400).json({ message: "User ID and platform are required" });
    }

    if (USE_MOCK_DATA) {
      const integration = getMockIntegration(userId, platform);
      if (!integration) return res.status(404).json({ message: "Integration not found" });
      const allowedPermissions = (integration.permissions || []).filter((permission: any) => permission.granted);
      return res.json({
        integration,
        allowedPermissions,
        message: "Integration found - sample data is available in development mode",
      });
    }

    // Get integration status
    const integration = await pool.query(
      "SELECT * FROM user_integrations WHERE user_id = $1 AND platform = $2",
      [userId, platform]
    );

    if (integration.rows.length === 0) {
      return res.status(404).json({ message: "Integration not found" });
    }

    const { access_token, permissions } = integration.rows[0];

    // Check permissions
    const allowedPermissions = (permissions || []).filter((p: any) => p.granted);
    
    res.json({
      integration: withoutCredentials(integration.rows[0]),
      allowedPermissions,
      message: "Integration found - data fetching depends on platform"
    });
  } catch (err) {
    console.error("Error fetching integration data:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;