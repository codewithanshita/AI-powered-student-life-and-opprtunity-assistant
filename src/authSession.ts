import { randomUUID } from "crypto";
import { pool } from "./db";
import { USE_MOCK_DATA } from "./config";
import { createMockSession, deleteMockSession, hasMockSession } from "./mockRepository";

export const SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000;

export interface IssuedSession {
  id: string;
  expiresAt: Date;
}

export async function issueSession(userId: number): Promise<IssuedSession> {
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);

  if (USE_MOCK_DATA) {
    createMockSession(id, userId, expiresAt);
  } else {
    await pool.query(
      "INSERT INTO user_sessions (id, user_id, expires_at) VALUES ($1, $2, $3)",
      [id, userId, expiresAt],
    );
  }

  return { id, expiresAt };
}

export async function isSessionActive(id: string, userId: number): Promise<boolean> {
  if (USE_MOCK_DATA) return hasMockSession(id, userId);

  const result = await pool.query(
    "SELECT 1 FROM user_sessions WHERE id = $1 AND user_id = $2 AND expires_at > CURRENT_TIMESTAMP",
    [id, userId],
  );
  return result.rows.length > 0;
}

export async function revokeSession(id: string, userId: number): Promise<void> {
  if (USE_MOCK_DATA) {
    deleteMockSession(id, userId);
    return;
  }

  await pool.query("DELETE FROM user_sessions WHERE id = $1 AND user_id = $2", [id, userId]);
}
