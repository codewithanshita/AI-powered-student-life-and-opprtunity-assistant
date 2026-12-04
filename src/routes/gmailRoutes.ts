import express from "express";
import {
  generateOAuthState,
  validateOAuthState,
  generateGoogleAuthorizationUrl,
  exchangeAuthorizationCode,
  tokenStore,
  fetchEmails,
} from "../services/gmailOAuthService";

const router = express.Router();

const FRONTEND_URL = process.env.FRONTEND_URL || "http://127.0.0.1:5173";

function userKey(req: express.Request): string | undefined {
  const userId = (req as any).user?.userId;
  return typeof userId === "number" && Number.isSafeInteger(userId) && userId > 0
    ? String(userId)
    : undefined;
}

function isConfigured(): boolean {
  return ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"]
    .every((key) => Boolean(process.env[key]?.trim()));
}

router.get("/status", (req, res) => {
  const userId = userKey(req);
  if (!userId) {
    return res.status(401).json({ message: "Please sign in to continue." });
  }
  res.json({ connected: tokenStore.has(userId), configured: isConfigured() });
});

router.get("/connect", (req, res) => {
  const userId = userKey(req);
  if (!userId) {
    return res.status(401).json({ message: "Please sign in to continue." });
  }
  if (!isConfigured()) {
    return res.status(503).json({
      message: "Gmail OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.",
      code: "GMAIL_OAUTH_NOT_CONFIGURED",
    });
  }
  const state = generateOAuthState(userId);
  try {
    return res.redirect(generateGoogleAuthorizationUrl(state));
  } catch {
    return res.status(503).json({
      message: "Gmail OAuth could not be started. Check the server configuration.",
      code: "GMAIL_OAUTH_NOT_CONFIGURED",
    });
  }
});

router.get("/callback", async (req, res) => {
  const code = (req.query as any).code as string | undefined;
  const state = (req.query as any).state as string | undefined;
  if (!state) return res.status(400).json({ message: "Missing OAuth state parameter." });
  const validated = validateOAuthState(state);
  if (!validated) {
    return res.status(400).json({ message: "Invalid or expired OAuth state." });
  }

  if ((req.query as any).error) {
    return res.redirect(`${FRONTEND_URL}/?gmail=cancelled`);
  }
  if (!code) return res.status(400).json({ message: "Missing authorization code." });

  const userId = validated.userId;
  let tokenData: Awaited<ReturnType<typeof exchangeAuthorizationCode>>;
  try {
    tokenData = await exchangeAuthorizationCode(code);
  } catch {
    return res.redirect(`${FRONTEND_URL}/?gmail=error`);
  }
  if (!tokenData || !tokenData.access_token) {
    return res.redirect(`${FRONTEND_URL}/?gmail=error`);
  }

  tokenStore.set(userId, {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || "",
    expiresAt: Date.now() + Math.max(0, tokenData.expires_in) * 1000,
  });
  return res.redirect(`${FRONTEND_URL}/?gmail=connected`);
});

router.delete("/disconnect", (req, res) => {
  const userId = userKey(req);
  if (!userId) {
    return res.status(401).json({ message: "Please sign in to continue." });
  }
  tokenStore.delete(userId);
  return res.json({ message: "Gmail connection disconnected successfully." });
});

router.get("/emails", async (req, res) => {
  const userId = userKey(req);
  if (!userId) {
    return res.status(401).json({ message: "Please sign in to continue." });
  }
  if (!tokenStore.has(userId)) {
    return res.status(409).json({ message: "Connect a Gmail account before requesting messages." });
  }
  const rawLimit = (req.query as any).limit;
  const limit = rawLimit === undefined ? 10 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) {
    return res.status(400).json({ message: "Email limit must be a whole number from 1 to 25." });
  }
  try {
    const emails = await fetchEmails(userId, limit);
    return res.json({ emails });
  } catch {
    return res.status(502).json({ message: "Gmail could not be reached. Please reconnect or try again." });
  }
});

export default router;