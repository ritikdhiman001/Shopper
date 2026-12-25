import express from "express";
import routes from "./src/routes/Route.js";
import cors from "cors";
import dotenv from "dotenv/config";

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !allowedOrigins.length) {
  console.warn(
    "[cors] CLIENT_ORIGINS is not set. Every origin is currently allowed. " +
      "Set CLIENT_ORIGINS to a comma separated allow-list before going live.",
  );
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Same-origin requests and non-browser clients (curl, health checks)
      // send no Origin header.
      if (!origin) return callback(null, true);
      if (allowedOrigins.length) {
        // `false` sends no CORS headers, so the browser blocks the response.
        return callback(null, allowedOrigins.includes(origin));
      }
      // No allow-list configured — allow any origin. The API authenticates
      // with a bearer token rather than cookies, so there is no ambient
      // credential for another site to ride on.
      return callback(null, true);
    },
    // The storefront authenticates with `Authorization: Bearer <jwt>`.
    // Cookies are never used, so cross-origin credentials are not needed.
    credentials: false,
  }),
);

// Behind a proxy the client IP arrives in X-Forwarded-For; the rate limiter
// needs it to key buckets per client instead of per proxy.
if (process.env.TRUST_PROXY !== "false") {
  app.set("trust proxy", 1);
}

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.status(200).json({ success: true, status: "ok" });
});

app.use("/api", routes);

// Unknown API route
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint not found",
  });
});

// Global error handler (multer + unexpected errors)
app.use((error, req, res, next) => {
  const status = error.status || 500;
  if (status >= 500) {
    console.error("Unhandled error:", error);
  }
  res.status(status).json({
    success: false,
    message:
      error.code === "LIMIT_FILE_SIZE"
        ? "Image is too large"
        : error.message || "Something went wrong",
  });
});

export default app;
