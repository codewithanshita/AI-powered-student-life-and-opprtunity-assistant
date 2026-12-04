import { isOnboardingComplete, isProfileCompleted, getMockOnboardingProgress, saveMockOnboardingProgress } from "../mockRepository";
import type { StudentProfile } from "../types";
import type { OnboardingProgress } from "../mockRepository";
import express from "express";
import { randomBytes } from "crypto";
import jwt from "jsonwebtoken";
import { pool } from "../db";
import { USE_MOCK_DATA } from "../config";
import { clearAuthCookie, setAuthCookie } from "../authCookies";
import { issueSession, revokeSession, SESSION_LIFETIME_MS } from "../authSession";
import { createMockUser, findMockUserByEmail, getMockUserById, updateMockUserProfile } from "../mockRepository";
import { GoogleIdentityNotConfiguredError, GoogleIdentityTokenError, verifyGoogleIdToken } from "../googleIdentity";

function hasField(body: Record<string, unknown>, field: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, field);
}

const profileFields: Array<{ column: string; value: any }> = [];

const router = express.Router();
const bcrypt = require("bcryptjs") as {
  hash(value: string, rounds: number): Promise<string>;
  compare(value: string, hash: string): Promise<boolean>;
};
const dummyPasswordHash = bcrypt.hash(randomBytes(32).toString("hex"), 12);

const JWT_ISSUER = "student-assistant-api";
const JWT_AUDIENCE = "student-assistant-web";
const SESSION_LIFETIME_SECONDS = SESSION_LIFETIME_MS / 1000;

function getSaltRounds(): number {
  const configured = Number(process.env.BCRYPT_SALT_ROUNDS || 12);
  if (!Number.isInteger(configured) || configured < 10 || configured > 14) {
    throw new Error("BCRYPT_SALT_ROUNDS must be an integer from 10 to 14.");
  }
  return configured;
}

function publicUser(user: any) {
  return {
    id: Number(user.id),
    name: user.name,
    email: user.email,
    role: user.role || "student",
    ...(user.created_at ? { created_at: user.created_at } : {}),
  };
}

function issueJwt(userId: number, sessionId: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Authentication is not configured.");
  return jwt.sign({ userId, jti: sessionId }, secret, {
    expiresIn: SESSION_LIFETIME_SECONDS,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

function requestBody(req: express.Request): Record<string, unknown> {
  return req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
}

function validPassword(password: unknown): password is string {
  return typeof password === "string" && password.length >= 8 && Buffer.byteLength(password, "utf8") <= 72;
}

// Register a new student. Only the bcrypt hash is persisted; the password is never returned.
router.post("/register", async (req, res) => {
  const body = requestBody(req);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body.password;

  if (!name || name.length > 100) {
    return res.status(400).json({ message: "Enter your name (up to 100 characters)." });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (!validPassword(password)) {
    return res.status(400).json({ message: "Password must be at least 8 characters and no more than 72 UTF-8 bytes." });
  }

  try {
    const existing = USE_MOCK_DATA
      ? findMockUserByEmail(email)
      : (await pool.query("SELECT id FROM users WHERE LOWER(email) = $1", [email])).rows[0];
    if (existing) return res.status(409).json({ message: "An account with this email already exists." });

    const passwordHash = await bcrypt.hash(password, getSaltRounds());
    const user = USE_MOCK_DATA
      ? createMockUser(name, email, passwordHash)
      : publicUser((await pool.query(
          `INSERT INTO users (name, email, password, role)
           VALUES ($1, $2, $3, 'student')
           RETURNING id, name, email, role, created_at`,
          [name, email, passwordHash],
        )).rows[0]);

    const session = await issueSession(user.id);
    setAuthCookie(res, issueJwt(user.id, session.id));
    return res.status(201).json({ user });
  } catch (error: any) {
    if (error?.code === "23505") {
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    console.error("Registration could not be completed.");
    return res.status(500).json({ message: "We could not create your account. Please try again." });
  }
});

// Sign in using bcrypt password verification; session JWT is sent only in an HttpOnly cookie.
router.post("/login", async (req, res) => {
  const body = requestBody(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== "string" || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ message: "Enter your email and password." });
  }

  try {
    const user = USE_MOCK_DATA
      ? findMockUserByEmail(email)
      : (await pool.query(
          "SELECT id, name, email, password, role, created_at FROM users WHERE LOWER(email) = $1",
          [email],
        )).rows[0];

    // Keep the response the same for unknown emails and incorrect passwords.
    const storedHash = typeof user?.password === "string" ? user.password : await dummyPasswordHash;
    const passwordMatches = await bcrypt.compare(password, storedHash);
    if (!user || !passwordMatches) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    const safeUser = publicUser(user);
    const session = await issueSession(safeUser.id);
    setAuthCookie(res, issueJwt(safeUser.id, session.id));
    return res.json({ user: safeUser });
  } catch {
    console.error("Login could not be completed.");
    return res.status(500).json({ message: "We could not sign you in. Please try again." });
  }
});

router.post("/google", async (req, res) => {
  const body = requestBody(req);
  if (typeof body.credential !== "string" || body.credential.length === 0 || body.credential.length > 8192) {
    return res.status(400).json({ message: "A Google ID token is required." });
  }

  try {
    const identity = await verifyGoogleIdToken(body.credential);
    let user = USE_MOCK_DATA
      ? findMockUserByEmail(identity.email)
      : (await pool.query(
          "SELECT id, name, email, role, created_at FROM users WHERE LOWER(email) = $1",
          [identity.email],
        )).rows[0];

    if (!user) {
      const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), getSaltRounds());
      if (USE_MOCK_DATA) {
        user = findMockUserByEmail(identity.email)
          || createMockUser(identity.name, identity.email, passwordHash);
      } else {
        const inserted = await pool.query(
          `INSERT INTO users (name, email, password, role)
           VALUES ($1, $2, $3, 'student')
           ON CONFLICT (email) DO NOTHING
           RETURNING id, name, email, role, created_at`,
          [identity.name, identity.email, passwordHash],
        );
        user = inserted.rows[0] || (await pool.query(
          "SELECT id, name, email, role, created_at FROM users WHERE LOWER(email) = $1",
          [identity.email],
        )).rows[0];
        if (!user) throw new Error("Google account could not be resolved after insert.");
      }
    }

    const safeUser = publicUser(user);
    const session = await issueSession(safeUser.id);
    setAuthCookie(res, issueJwt(safeUser.id, session.id));
    return res.json({ user: safeUser });
  } catch (error) {
    if (error instanceof GoogleIdentityNotConfiguredError) {
      return res.status(503).json({ message: "Google Sign-In is not configured on this server." });
    }
    if (error instanceof GoogleIdentityTokenError) {
      return res.status(401).json({ message: "Google could not verify your sign-in. Please try again." });
    }
    console.error("Google sign-in could not be completed.");
    return res.status(500).json({ message: "We could not complete Google sign-in. Please try again." });
  }
});

router.post("/logout", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  const sessionId = (req as any).sessionId as string | undefined;
  if (!userId || !sessionId) {
    clearAuthCookie(res);
    return res.status(401).json({ message: "You are already signed out." });
  }

  try {
    await revokeSession(sessionId, userId);
    clearAuthCookie(res);
    return res.json({ message: "You have been signed out." });
  } catch {
    console.error("Logout could not be completed.");
    clearAuthCookie(res);
    return res.status(500).json({ message: "Your browser session was cleared, but the server could not revoke it." });
  }
});

router.get("/me", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });

  if (USE_MOCK_DATA) {
    const user = getMockUserById(userId);
    if (!user) return res.status(404).json({ message: "User not found." });
    // Return full profile - merge with default profile fields
    const defaultProfile: StudentProfile = {
      fullName: user.name || "",
      collegeUniversity: user.collegeUniversity,
      degree: user.degree,
      branchFieldOfStudy: user.branchFieldOfStudy,
      currentAcademicYear: user.currentAcademicYear,
      graduationYear: user.graduationYear,
      cGPA: user.cGPA,
      technicalSkills: user.technicalSkills || [],
      softSkills: user.softSkills || [],
      areasOfInterest: user.areasOfInterest || [],
      preferredJobRoles: user.preferredJobRoles || [],
      preferredInternshipDomains: user.preferredInternshipDomains || [],
      preferredLocations: user.preferredLocations || [],
      workPreference: user.workPreference || "onsite",
      relevantExperienceAndProjects: user.relevantExperienceAndProjects || [],
      certifications: user.certifications || [],
    };
    const onboardingProgress = getMockOnboardingProgress(userId);
    return res.json({ ...user, ...defaultProfile, onboardingProgress });
  }

  try {
    const result = await pool.query(
      `SELECT id, name, email, role, created_at,
        collegeUniversity, degree, branchFieldOfStudy, currentAcademicYear, graduationYear, cGPA,
        technicalSkills, softSkills, areasOfInterest, preferredJobRoles, preferredInternshipDomains, preferredLocations, workPreference, relevantExperienceAndProjects, certifications
       FROM users WHERE id = $1`,
      [userId],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: "User not found." });
    const user = result.rows[0];
    // Ensure arrays are properly parsed
    const profile = {
      ...user,
      technicalSkills: user.technicalSkills ? JSON.parse(user.technicalSkills) : [],
      softSkills: user.softSkills ? JSON.parse(user.softSkills) : [],
      areasOfInterest: user.areasOfInterest ? JSON.parse(user.areasOfInterest) : [],
      preferredJobRoles: user.preferredJobRoles ? JSON.parse(user.preferredJobRoles) : [],
      preferredInternshipDomains: user.preferredInternshipDomains ? JSON.parse(user.preferredInternshipDomains) : [],
      preferredLocations: user.preferredLocations ? JSON.parse(user.preferredLocations) : [],
      relevantExperienceAndProjects: user.relevantExperienceAndProjects ? JSON.parse(user.relevantExperienceAndProjects) : [],
      certifications: user.certifications ? JSON.parse(user.certifications) : [],
    };
    return res.json(profile);
  } catch (err) {
    console.error("Profile could not be loaded.:", err);
    return res.status(500).json({ message: "We could not load your profile. Please try again." });
  }
});

// Update onboarding progress
router.put("/me/onboarding", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });

  if (USE_MOCK_DATA) {
    const progress = req.body as OnboardingProgress;
    const saved = saveMockOnboardingProgress(userId, progress);
    return res.json(saved);
  }

  // For database mode, onboarding progress would be stored in a separate table
  // For now, return the progress as-is (no persistence in database mode)
  return res.json(req.body);
});

router.put("/me", async (req, res) => {
  const userId = (req as any).user?.userId as number | undefined;
  if (!userId) return res.status(401).json({ message: "Please sign in to continue." });
  const body = requestBody(req);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) {
    return res.status(400).json({ message: "Enter your name (up to 100 characters)." });
  }

    if (USE_MOCK_DATA) {
      // Map 'name' to 'fullName' for compatibility with updateMockUserProfile
      const profileBody = { ...body };
      if (body.name !== undefined && profileBody.fullName === undefined) {
        profileBody.fullName = body.name;
        profileBody.name = body.name;
      }
      const result = updateMockUserProfile(userId, profileBody as Partial<StudentProfile>);
      return result ? res.json(result) : res.status(404).json({ message: "User not found." });
    }
    let setClause = "";
    const values: any[] = [];

    // fullName
    if (hasField(body, "fullName")) {
      const fn = body.fullName;
      if (fn === null) {
        profileFields.push({ column: "fullName", value: null });
      } else if (typeof fn === "string") {
        const trimmed = fn.trim();
        if (!trimmed) return res.status(400).json({ message: "fullName must not be empty." });
        if (trimmed.length > 100) return res.status(400).json({ message: "fullName must be 100 characters or fewer." });
        profileFields.push({ column: "fullName", value: trimmed });
      }
    }

    // collegeUniversity
    if (hasField(body, "collegeUniversity")) {
      const cu = body.collegeUniversity;
      if (cu === null) {
        profileFields.push({ column: "collegeUniversity", value: null });
      } else if (typeof cu === "string") {
        const trimmed = cu.trim();
        if (!trimmed) return res.status(400).json({ message: "collegeUniversity must not be empty." });
        if (trimmed.length > 100) return res.status(400).json({ message: "collegeUniversity must be 100 characters or fewer." });
        profileFields.push({ column: "collegeUniversity", value: trimmed });
      }
    }

    // degree
    if (hasField(body, "degree")) {
      const d = body.degree;
      if (d === null) {
        profileFields.push({ column: "degree", value: null });
      } else if (typeof d === "string") {
        const trimmed = d.trim();
        if (!trimmed) return res.status(400).json({ message: "degree must not be empty." });
        if (trimmed.length > 100) return res.status(400).json({ message: "degree must be 100 characters or fewer." });
        profileFields.push({ column: "degree", value: trimmed });
      }
    }

    // branchFieldOfStudy
    if (hasField(body, "branchFieldOfStudy")) {
      const bfs = body.branchFieldOfStudy;
      if (bfs === null) {
        profileFields.push({ column: "branchFieldOfStudy", value: null });
      } else if (typeof bfs === "string") {
        const trimmed = bfs.trim();
        if (!trimmed) return res.status(400).json({ message: "branchFieldOfStudy must not be empty." });
        if (trimmed.length > 100) return res.status(400).json({ message: "branchFieldOfStudy must be 100 characters or fewer." });
        profileFields.push({ column: "branchFieldOfStudy", value: trimmed });
      }
    }

    // currentAcademicYear
    if (hasField(body, "currentAcademicYear")) {
      const cay = body.currentAcademicYear;
      if (cay === null) {
        profileFields.push({ column: "currentAcademicYear", value: null });
      } else if (typeof cay === "number" && Number.isInteger(cay) && cay > 0) {
        profileFields.push({ column: "currentAcademicYear", value: cay });
      } else if (typeof cay === "string" && /^\d+$/.test(cay) && Number(cay) > 0) {
        profileFields.push({ column: "currentAcademicYear", value: Number(cay) });
      } else {
        return res.status(400).json({ message: "currentAcademicYear must be a positive number." });
      }
    }

    // graduationYear
    if (hasField(body, "graduationYear")) {
      const gy = body.graduationYear;
      if (gy === null) {
        profileFields.push({ column: "graduationYear", value: null });
      } else if (typeof gy === "number" && Number.isInteger(gy) && gy > 0) {
        profileFields.push({ column: "graduationYear", value: gy });
      } else if (typeof gy === "string" && /^\d{4}$/.test(gy)) {
        profileFields.push({ column: "graduationYear", value: Number(gy) });
      } else {
        return res.status(400).json({ message: "graduationYear must be a valid year (YYYY)." });
      }
    }
});

export default router;
