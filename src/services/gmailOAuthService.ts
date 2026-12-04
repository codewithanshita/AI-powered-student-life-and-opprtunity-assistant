import crypto from "crypto";

interface OAuthStateStore {
  [key: string]: { userId: string; timestamp: number };
}

interface TokenRecord {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // timestamp when access token expires
}

// In-memory state store with 10-minute expiration
// Resets after backend restart
// Exported for testing access; note: replaces the internal stateStore
// Use generateOAuthState/validateOAuthState instead of directly manipulating
export const stateStore: OAuthStateStore = {};

// In-memory token store keyed by user ID (resets after backend restart)
export const tokenStore: Map<string, TokenRecord> = new Map();

const STATE_EXPIRATION_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Generate a cryptographically secure random state, associate it with the user ID
 * and store it temporarily in memory with a 10-minute expiration.
 */
export function generateOAuthState(userId: string): string {
  const state = crypto.randomUUID();
  stateStore[state] = { userId, timestamp: Date.now() };
  return state;
}

/**
 * Validate the state, check expiration, return the associated user ID
 * and invalidate the state after successful use.
 */
export function validateOAuthState(state: string): { userId: string } | null {
  const entry = stateStore[state];
  if (!entry) {
    return null; // Invalid state
  }
  // Check expiration
  if (Date.now() - entry.timestamp > STATE_EXPIRATION_MS) {
    delete stateStore[state];
    return null; // Expired state
  }
  // Invalidate state after successful use
  delete stateStore[state];
  return { userId: entry.userId };
}

/**
 * Generate the official Google OAuth authorization URL with:
 * - GOOGLE_CLIENT_ID
 * - GOOGLE_REDIRECT_URI
 * - response_type=code
 * - scope=https://www.googleapis.com/auth/gmail.readonly
 * - access_type=offline
 * - state
 */
export function generateGoogleAuthorizationUrl(state: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured");
  }
  if (!redirectUri) {
    throw new Error("GOOGLE_REDIRECT_URI is not configured");
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/gmail.readonly",
    access_type: "offline",
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Exchange the authorization code using Google's official token endpoint
 * and backend-only client credentials.
 * Return token data internally to the backend only. Never log or expose it.
 */
export async function exchangeAuthorizationCode(code: string): Promise<
  {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
    token_type: string;
  } | null
> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured");
  }
  if (!clientSecret) {
    throw new Error("GOOGLE_CLIENT_SECRET is not configured");
  }
  if (!redirectUri) {
    throw new Error("GOOGLE_REDIRECT_URI is not configured");
  }

  const tokenResponse = await globalThis.fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text();
    throw new Error(
      `Failed to exchange authorization code: ${tokenResponse.status} - ${errorText}`
    );
  }

  const tokenData = (await tokenResponse.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
    token_type: string;
  };

  return tokenData;
}

/** Get the access token for a user, refreshing if necessary.
 * Returns the access token and updates the token record if refreshed.
 * Returns null if no connection exists or refresh fails.
 */
export async function getAccessToken(userId: string): Promise<{ accessToken: string; tokenRecord: TokenRecord } | null> {
  const record = tokenStore.get(userId);
  if (!record) {
    return null; // No Gmail connection for this user
  }

  // Check if token is still valid (hasn't expired)
  if (record.expiresAt && Date.now() < record.expiresAt - 60000) {
    // Token is valid (with 1-minute buffer)
    return { accessToken: record.accessToken, tokenRecord: record };
  }

  // Token is expired or about to expire - try to refresh
  if (!record.refreshToken) {
    return null; // No refresh token available
  }

  try {
    const refreshed = await refreshAccessToken(record.refreshToken);
    if (!refreshed) {
      return null; // Refresh failed
    }
    // Update the token store with refreshed tokens
    tokenStore.set(userId, {
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken || record.refreshToken,
      expiresAt: refreshed.expiresAt,
    });
    const updatedRecord = tokenStore.get(userId);
    if (!updatedRecord) {
      return null;
    }
    return { accessToken: refreshed.accessToken, tokenRecord: updatedRecord };
  } catch (error) {
    console.error("Gmail access token refresh failed.");
    return null; // Refresh failed
  }
}

/** Refresh an access token using the refresh token.
 * Returns new token data or null on failure.
 */
async function refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresAt: number } | null> {
  try {
    const tokenResponse = await globalThis.fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!tokenResponse.ok) {
      throw new Error(`Gmail token refresh failed with HTTP ${tokenResponse.status}.`);
    }

    const tokenData = (await tokenResponse.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };

    const expiresAt = Date.now() + (tokenData.expires_in * 1000);

    // Google may or may not return a new refresh token
    const newRefreshToken = tokenData.refresh_token || refreshToken;

    return {
      accessToken: tokenData.access_token,
      refreshToken: newRefreshToken,
      expiresAt,
    };
  } catch (error) {
    console.error("Error refreshing Gmail access token:", error);
    return null;
  }
}

/** Fetch recent emails from Gmail API for an authenticated user.
 * Returns message metadata only (no bodies or attachments).
 */
export async function fetchEmails(userId: string, limit: number = 10): Promise<EmailMessage[]> {
  // Validate limit
  const safeLimit = Math.min(Math.max(limit, 1), 25);

  // Get valid access token (may refresh if expired)
  const authResult = await getAccessToken(userId);
  if (!authResult) {
    throw new Error("Gmail connection is missing or needs authorization again.");
  }

  const accessToken = authResult.accessToken;

  try {
    // List recent messages
    const listResponse = await globalThis.fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${safeLimit}&format=metadata&metadataHeaders=from,subject,date`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!listResponse.ok) {
      throw new Error(`Gmail message listing failed with HTTP ${listResponse.status}.`);
    }

    const listData = await listResponse.json();
    const messages = listData.messages || [];

    // Fetch metadata for each message
    const emailMessages: EmailMessage[] = [];

    for (const msg of messages) {
      const getResponse = await globalThis.fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=from,subject,date`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      if (!getResponse.ok) {
        throw new Error(`Gmail message metadata request failed with HTTP ${getResponse.status}.`);
      }

      const msgData = await getResponse.json();

      // Extract headers
      const headers: Record<string, string> = {};
      if (msgData.payload && msgData.payload.headers) {
        for (const header of msgData.payload.headers) {
          headers[header.name] = header.value;
        }
      }

      emailMessages.push({
        id: msgData.id,
        from: headers["From"] || "",
        subject: headers["Subject"] || "",
        snippet: msgData.snippet || "",
        date: headers["Date"] || "",
        gmailMessageId: msg.id,
      });
    }

    return emailMessages;
  } catch {
    throw new Error("Unable to retrieve Gmail message metadata.");
  }
}

/** Email message metadata returned from Gmail API */
export interface EmailMessage {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
  gmailMessageId: string;
}