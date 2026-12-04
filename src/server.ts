import "dotenv/config";
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import jwt, { type JwtPayload } from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { USE_MOCK_DATA } from "./config";
import { pool } from "./db";
import { clearAuthCookie, readAuthCookie } from "./authCookies";
import { isSessionActive } from "./authSession";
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
import { errorHandler } from "./middleware/errorMiddleware";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const HOST = USE_MOCK_DATA ? "127.0.0.1" : process.env.HOST || "0.0.0.0";
const jwtSecret = process.env.JWT_SECRET || "";
const jwtIssuer = "student-assistant-api";
const jwtAudience = "student-assistant-web";
const production = process.env.NODE_ENV === "production";

if (!jwtSecret) throw new Error("JWT_SECRET environment variable is not set.");
if (production && Buffer.byteLength(jwtSecret, "utf8") < 32) {
  throw new Error("Production JWT_SECRET must contain at least 32 bytes.");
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

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many authentication requests. Please wait and try again." },
});
app.use(["/api/auth/login", "/api/auth/register", "/api/auth/google"], authLimiter);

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

const publicPaths = new Set([
  "/",
  "/api",
  "/api/auth/register",
  "/api/auth/login",
  "/api/auth/google",
  "/api/integrations/gmail/callback",
]);

async function authenticateRequest(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> {
  if (publicPaths.has(req.path)) {
    next();
    return;
  }

  const token = readAuthCookie(req);
  if (!token) {
    res.status(401).json({ message: "Please sign in to continue." });
    return;
  }

  let claims: string | JwtPayload;
  try {
    claims = jwt.verify(token, jwtSecret, { issuer: jwtIssuer, audience: jwtAudience });
  } catch {
    clearAuthCookie(res);
    res.status(401).json({ message: "Your session is invalid or has expired. Please sign in again." });
    return;
  }

  const userId = typeof claims === "object" && claims !== null ? claims.userId : undefined;
  const sessionId = typeof claims === "object" && claims !== null ? claims.jti : undefined;
  if (typeof userId !== "number" || !Number.isSafeInteger(userId) || userId < 1 || typeof sessionId !== "string") {
    clearAuthCookie(res);
    res.status(401).json({ message: "Your session is invalid. Please sign in again." });
    return;
  }

  try {
    if (!(await isSessionActive(sessionId, userId))) {
      clearAuthCookie(res);
      res.status(401).json({ message: "Your session has ended. Please sign in again." });
      return;
    }
  } catch {
    console.error("Session validation is temporarily unavailable.");
    res.status(503).json({ message: "Authentication is temporarily unavailable. Please try again." });
    return;
  }

  Object.assign(req, { user: { userId }, sessionId });
  next();
}

app.use((req, res, next) => {
  void authenticateRequest(req, res, next).catch(next);
});

if (USE_MOCK_DATA) {
  console.log("Development mock data enabled; PostgreSQL will not be contacted.");
} else {
  pool.on("connect", () => console.log("Database connected"));
  pool.on("error", () => {
    console.error("Database connection failed.");
    process.exit(-1);
  });
}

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
  res.json({ message: "Unified AI-Powered Student Life Platform API" });
});
app.get("/api", (_req, res) => {
  res.json({
    name: "Unified AI-Powered Student Life Platform",
    version: "2.0.0",
    description: "Centralized platform connecting student's applications with AI assistance",
    dataMode: USE_MOCK_DATA ? "development-mock" : "postgresql",
    endpoints: {
      auth: "/api/auth",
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
