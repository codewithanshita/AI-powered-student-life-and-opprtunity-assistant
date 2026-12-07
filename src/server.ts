import fs from "fs";
import path from "path";
import dotenv from "dotenv";
dotenv.config();
dotenv.config({ path: ".env.local", override: true });
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import rateLimit from "express-rate-limit";
import { clerkClient as defaultClerkClient, clerkMiddleware, getAuth, type ClerkMiddlewareOptions } from "@clerk/express";
import { USE_MOCK_DATA } from "./config";
import { pool } from "./db";
import { findMockUserByClerkId, findOrCreateMockUserByClerkId } from "./mockRepository";
import { runMigrations } from "./migrate";
import authRoutes from "./routes/authRoutes";
import integrationRoutes from "./routes/integrationRoutes";
import dashboardRoutes from "./routes/dashboardRoutes";
import assignmentRoutes from "./routes/assignmentRoutes";
import taskRoutes from "./routes/taskRoutes";
import opportunityRoutes from "./routes/opportunityRoutes";
import scholarshipRoutes from "./routes/scholarshipRoutes";
import aiRoutes from "./routes/aiRoutes";
import notificationRoutes from "./routes/notificationRoutes";
import gmailRoutes from "./routes/gmailRoutes";
import healthRoute from "./routes/healthRoute";
import { errorHandler } from "./middleware/errorMiddleware";

export interface CreateAppOptions {
  clerkClient?: ClerkMiddlewareOptions["clerkClient"];
}

type ClerkUserDirectory = {
  users?: {
    getUser: (userId: string) => Promise<{
      firstName?: string | null;
      lastName?: string | null;
      username?: string | null;
      primaryEmailAddressId?: string | null;
      emailAddresses?: Array<{ id: string; emailAddress: string }>;
    }>;
  };
};

async function fetchClerkIdentity(
  clerkUserId: string,
  client: ClerkUserDirectory,
): Promise<{ name?: string; email?: string }> {
  if (!client.users?.getUser) return {};
  try {
    const user = await client.users.getUser(clerkUserId);
    const primaryEmail = user.emailAddresses?.find((entry) => entry.id === user.primaryEmailAddressId)?.emailAddress
      || user.emailAddresses?.[0]?.emailAddress;
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim()
      || user.username?.trim()
      || primaryEmail?.split("@", 1)[0];
    return {
      ...(fullName ? { name: fullName.slice(0, 100) } : {}),
      ...(primaryEmail ? { email: primaryEmail.trim().toLowerCase().slice(0, 100) } : {}),
    };
  } catch {
    return {};
  }
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  const production = process.env.NODE_ENV === "production";
  if (production) app.set("trust proxy", 1);
  const clerkClientInstance = (options.clerkClient || defaultClerkClient) as ClerkUserDirectory;
  const rawPublishableKey = [
    process.env.VITE_CLERK_PUBLISHABLE_KEY,
    process.env.CLERK_PUBLISHABLE_KEY,
  ]
    .map((value) => value?.trim() || "")
    .find((value) => value && !value.includes("your_publishable_key_here"));
  const clerkPublishableKey = rawPublishableKey;
  const clerkSecretKey = process.env.CLERK_SECRET_KEY?.trim();

  if (production && !clerkSecretKey && !options.clerkClient) {
    throw new Error("CLERK_SECRET_KEY environment variable is not set.");
  }

  const allowedOrigins = new Set<string>();
  if (process.env.FRONTEND_URL) {
    try {
      allowedOrigins.add(new URL(process.env.FRONTEND_URL).origin);
    } catch {
      throw new Error("FRONTEND_URL must be a valid absolute URL.");
    }
  }
  if (!production || USE_MOCK_DATA) {
    allowedOrigins.add("http://localhost:5173");
    allowedOrigins.add("http://127.0.0.1:5173");
  }

  app.use(cors({
    origin(origin, callback) {
      if (!origin) return callback(null, false);
      let normalizedOrigin: string;
      try {
        normalizedOrigin = new URL(origin).origin;
      } catch {
        return callback(null, false);
      }
      return callback(null, allowedOrigins.has(normalizedOrigin));
    },
    credentials: true,
  }));
  app.use(bodyParser.json({ limit: "32kb" }));
  app.use(bodyParser.urlencoded({ extended: true, limit: "32kb" }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many requests. Please wait and try again." },
  });
  app.use("/api", apiLimiter);

  app.use((req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origin = req.get("origin");
    let normalizedOrigin: string | undefined;
    try {
      if (origin) normalizedOrigin = new URL(origin).origin;
    } catch {
      normalizedOrigin = undefined;
    }
    if (!normalizedOrigin || !allowedOrigins.has(normalizedOrigin)) {
      return res.status(403).json({ message: "Request origin is not allowed." });
    }
    return next();
  });

  const publicDir = path.join(__dirname, "public");
  if (production && fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
  }

  const middlewareOptions: ClerkMiddlewareOptions = {
    ...(clerkPublishableKey ? { publishableKey: clerkPublishableKey } : {}),
    ...(clerkSecretKey ? { secretKey: clerkSecretKey } : {}),
    ...(options.clerkClient ? { clerkClient: options.clerkClient } : {}),
  };
  app.use(clerkMiddleware(middlewareOptions));

  const publicPaths = new Set([
    "/",
    "/api",
    "/api/health",
    "/api/integrations/gmail/callback",
  ]);

  const inFlightUsers = new Map<string, Promise<number>>();

  async function resolveLocalUserId(clerkUserId: string): Promise<number> {
    if (USE_MOCK_DATA) {
      const existing = findMockUserByClerkId(clerkUserId);
      if (existing) return Number(existing.id);

      const pending = inFlightUsers.get(clerkUserId);
      if (pending) return pending;

      const task = (async () => {
        const identity = await fetchClerkIdentity(clerkUserId, clerkClientInstance);
        const created = findOrCreateMockUserByClerkId(clerkUserId, identity);
        return Number(created.id);
      })().finally(() => {
        inFlightUsers.delete(clerkUserId);
      });
      inFlightUsers.set(clerkUserId, task);
      return task;
    }

    const existing = await pool.query("SELECT id FROM users WHERE clerk_id = $1", [clerkUserId]);
    if (existing.rows[0]) return Number(existing.rows[0].id);

    const pending = inFlightUsers.get(clerkUserId);
    if (pending) return pending;

    const task = (async () => {
      const identity = await fetchClerkIdentity(clerkUserId, clerkClientInstance);
      const name = identity.name || "Student";
      const email = identity.email || `${clerkUserId}@clerk.local`;
      const inserted = await pool.query(
        `INSERT INTO users (clerk_id, name, email, role)
         VALUES ($1, $2, $3, 'student')
         ON CONFLICT (email) DO UPDATE SET clerk_id = EXCLUDED.clerk_id
         RETURNING id`,
        [clerkUserId, name, email],
      );
      if (inserted.rows[0]) return Number(inserted.rows[0].id);
      const resolved = await pool.query("SELECT id FROM users WHERE clerk_id = $1", [clerkUserId]);
      if (!resolved.rows[0]) throw new Error("User record could not be resolved.");
      return Number(resolved.rows[0].id);
    })().finally(() => {
      inFlightUsers.delete(clerkUserId);
    });
    inFlightUsers.set(clerkUserId, task);
    return task;
  }

  async function authenticateRequest(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ): Promise<void> {
    if (!req.path.startsWith("/api") || publicPaths.has(req.path)) {
      next();
      return;
    }

    const auth = getAuth(req);
    if (!auth.isAuthenticated || !auth.userId) {
      res.status(401).json({ message: "Please sign in to continue." });
      return;
    }

    try {
      const userId = await resolveLocalUserId(auth.userId);
      Object.assign(req, { user: { userId, clerkUserId: auth.userId } });
      next();
    } catch {
      console.error("User resolution failed during authentication.");
      res.status(503).json({ message: "Authentication is temporarily unavailable. Please try again." });
    }
  }

  app.use((req, res, next) => {
    void authenticateRequest(req, res, next).catch(next);
  });

  app.use("/api/health", healthRoute);
  app.use("/api/auth", authRoutes);
  app.use("/api/integrations", integrationRoutes);
  app.use("/api/integrations/gmail", gmailRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/assignments", assignmentRoutes);
  app.use("/api/tasks", taskRoutes);
  app.use("/api/opportunities", opportunityRoutes);
  app.use("/api/scholarships", scholarshipRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/notifications", notificationRoutes);

  app.get("/", (_req, res) => {
    const publicIndex = path.join(__dirname, "public", "index.html");
    if (production && fs.existsSync(publicIndex)) {
      res.sendFile(publicIndex);
      return;
    }
    res.json({ message: "Unified AI-Powered Student Life Platform API" });
  });
  app.get("/api", (_req, res) => {
    res.json({
      name: "Unified AI-Powered Student Life Platform",
      version: "2.0.0",
      description: "Centralized platform connecting student's applications with AI assistance",
      dataMode: USE_MOCK_DATA ? "development-mock" : "postgresql",
      authProvider: "clerk",
      endpoints: {
        auth: "/api/auth",
        health: "/api/health",
        integrations: "/api/integrations",
        dashboard: "/api/dashboard",
        assignments: "/api/assignments",
        tasks: "/api/tasks",
        opportunities: "/api/opportunities",
        scholarships: "/api/scholarships",
        notifications: "/api/notifications",
        ai: {
          "assignment-analysis": "/api/ai/assignment-analysis",
          chat: "/api/ai/chat",
        },
      },
    });
  });
  app.use(errorHandler);

  return app;
}

if (USE_MOCK_DATA) {
  console.log("Development mock data enabled; PostgreSQL will not be contacted.");
} else {
  pool.on("connect", () => console.log("Database connected"));
  pool.on("error", () => {
    console.error("Database connection failed.");
    process.exit(-1);
  });
}

const PORT = Number(process.env.PORT) || 5000;
const HOST = USE_MOCK_DATA ? "127.0.0.1" : process.env.HOST || "0.0.0.0";
const app = createApp();

export { app };

export async function startServer() {
  if (!USE_MOCK_DATA) await runMigrations();
  return app.listen(PORT, HOST, () => console.log(`Server running on ${HOST}:${PORT}`));
}

if (require.main === module || process.env.START_SERVER === "true") {
  startServer().catch(() => {
    console.error("Server startup failed. Check database and application configuration.");
    process.exit(1);
  });
}
