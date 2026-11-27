// In the packaged Electron app, environment variables are injected by the
// Electron main process (electron/main.js → configureRuntimeEnv) before this
// server is spawned. dotenv is only needed for standalone `npm run dev` usage.
if (process.env.NODE_ENV !== "production") {
  try { require("dotenv").config(); } catch { /* dotenv not installed — fine in prod */ }
}
/** @type {import("express")} */
const express = require("express");
/** @type {import("cors")} */
const cors = require("cors");
const helmet =
  /** @type {(options?: any) => import("express").RequestHandler} */ (
    /** @type {unknown} */ (require("helmet"))
  );

// Import services and middleware
/** @type {import("@prisma/client").PrismaClient} */
const prisma = require("./db");
const errorHandler = require("./middleware/errorHandler");
const { startSyncDaemon, getSyncStatus } = require("./services/syncDaemon");
const {
  loadActive: loadPrinter,
  getPrinterStatus,
} = require("./services/hardware/printerRegistry");

const { authenticate, requireRole } = require("./middleware/auth");

// Import routes
const authRoutes = require("./routes/auth");
const categoriesRoutes = require("./routes/categories");
const customersRoutes = require("./routes/customers");
const dashboardRoutes = require("./routes/dashboard");
const hardwareRoutes = require("./routes/hardware");
const insightsRoutes = require("./routes/insights");
const salesRoutes = require("./routes/sales");
const settingsRoutes = require("./routes/settings");
const usersRoutes = require("./routes/users");
const vehiclesRoutes = require("./routes/vehicles");

// Initialize Express app
const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Validate environment variables on startup
function validateEnvironment() {
  const requiredEnvVars = ["DATABASE_URL", "JWT_SECRET", "NODE_ENV", "PORT"];

  const missing = [];
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      missing.push(envVar);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }

  console.log("[Server] Environment validation passed");
}

function describeDatabaseUrl(rawUrl) {
  if (!rawUrl) return { provider: "unknown" };
  if (rawUrl.startsWith("file:")) {
    let location = rawUrl.replace(/^file:/, "");
    if (location.startsWith("//")) {
      try {
        const parsed = new URL(rawUrl);
        location = decodeURIComponent(parsed.pathname || "");
        if (process.platform === "win32" && location.startsWith("/")) {
          location = location.slice(1);
        }
      } catch {
        // fallback to raw file string
      }
    }
    return { provider: "sqlite", location };
  }

  try {
    const parsed = new URL(rawUrl);
    return {
      provider: parsed.protocol.replace(":", ""),
      host: parsed.hostname,
      database: parsed.pathname.replace(/^\/+/, "") || undefined,
    };
  } catch {
    return { provider: "unknown" };
  }
}

// Health checks
app.get(
  "/api/health",
  (
    /** @type {import("express").Request} */ req,
    /** @type {import("express").Response} */ res,
    /** @type {import("express").NextFunction} */ next,
  ) => {
    try {
      res.json({
        status: "ok",
        timestamp: new Date(),
        environment: process.env.NODE_ENV,
        database: describeDatabaseUrl(process.env.DATABASE_URL),
        aiInsightsEnabled: !!process.env.ANTHROPIC_API_KEY,
        syncStatus: getSyncStatus(),
        printerStatus: getPrinterStatus(),
      });
    } catch (error) {
      next(error);
    }
  },
);

// API Routes
//   /api/auth and /api/health are public.
//   All other routes require a valid token (authenticate) and at least
//   the role specified by requireRole(). Routes themselves can apply
//   tighter per-handler guards if needed (e.g. user management endpoints).
app.use("/api/auth", authRoutes);

app.use("/api/vehicles", authenticate, requireRole("SALES"), vehiclesRoutes);
app.use("/api/categories", authenticate, requireRole("SALES"), categoriesRoutes);
app.use("/api/customers", authenticate, requireRole("SALES"), customersRoutes);
app.use("/api/sales", authenticate, requireRole("SALES"), salesRoutes);
app.use("/api/settings", authenticate, requireRole("SALES"), settingsRoutes);
app.use("/api/hardware", authenticate, requireRole("SALES"), hardwareRoutes);

app.use("/api/dashboard", authenticate, requireRole("MANAGER"), dashboardRoutes);
app.use("/api/insights", authenticate, requireRole("MANAGER"), insightsRoutes);

app.use("/api/users", authenticate, requireRole("ADMIN"), usersRoutes);

// Error handling middleware (must be last)
app.use(errorHandler);

// Graceful shutdown
async function shutdown() {
  console.log("[Server] Shutting down gracefully...");
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// Start server
async function start() {
  try {
    validateEnvironment();

    // Test database connection
    await prisma.$queryRaw`SELECT 1`;
    console.log("[Server] Database connection successful");

    // Initialize printer (non-critical — receipt printing fails gracefully if unavailable)
    try {
      await loadPrinter();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(
        "[Server] Printer initialization failed (non-critical):",
        message,
      );
      console.warn(
        "[Server] Continuing without receipt printing. Set printer.type='noop' in printerConfig.json for a logging-only fallback.",
      );
    }

    // Start sync daemon for offline-first
    startSyncDaemon();

    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
      console.log(`[Server] Running on port ${PORT}`);
      console.log(`[Server] Environment: ${process.env.NODE_ENV}`);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[Server] Startup failed:", message);
    process.exit(1);
  }
}

start();
