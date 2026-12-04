import { OAuth2Client } from "google-auth-library";

const googleClient = new OAuth2Client();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ID_TOKEN_LENGTH = 8192;

export class GoogleIdentityNotConfiguredError extends Error {
  constructor() {
    super("Google Sign-In is not configured.");
    this.name = "GoogleIdentityNotConfiguredError";
  }
}

export class GoogleIdentityTokenError extends Error {
  constructor() {
    super("The Google sign-in token is invalid.");
    this.name = "GoogleIdentityTokenError";
  }
}

export interface VerifiedGoogleIdentity {
  subject: string;
  email: string;
  name: string;
}

export async function verifyGoogleIdToken(idToken: unknown): Promise<VerifiedGoogleIdentity> {
  const clientId = process.env.GOOGLE_SIGNIN_CLIENT_ID?.trim();
  if (!clientId) throw new GoogleIdentityNotConfiguredError();
  if (typeof idToken !== "string" || idToken.length === 0 || idToken.length > MAX_ID_TOKEN_LENGTH) {
    throw new GoogleIdentityTokenError();
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: clientId });
    payload = ticket.getPayload();
  } catch {
    throw new GoogleIdentityTokenError();
  }

  const email = payload?.email?.trim().toLowerCase();
  const subject = payload?.sub;
  if (
    !payload
    || payload.aud !== clientId
    || (payload.iss !== "accounts.google.com" && payload.iss !== "https://accounts.google.com")
    || typeof payload.exp !== "number"
    || payload.exp * 1000 <= Date.now()
    || payload.email_verified !== true
    || typeof email !== "string"
    || email.length > 100
    || !emailPattern.test(email)
    || typeof subject !== "string"
    || subject.length === 0
    || subject.length > 255
  ) {
    throw new GoogleIdentityTokenError();
  }

  const suppliedName = payload.name?.trim();
  const name = suppliedName && suppliedName.length <= 100
    ? suppliedName
    : (email.split("@", 1)[0] || "Student").slice(0, 100);

  return { subject, email, name };
}
