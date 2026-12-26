import express from "express";
import routes from "./src/routes/Route.js";
import cors from "cors";
import dotenv from "dotenv/config";
import { corsOptions } from "./src/config/cors.js";
import { securityHeaders } from "./src/middleware/securityHeaders.js";

const app = express();

// Do not advertise the server technology.
app.disable("x-powered-by");

app.use(securityHeaders);

// The storefront runs on a different origin, so CORS has to be explicit.
// `corsOptions()` reads the allow list from `CLIENT_ORIGINS` on every request
// and refuses unknown origins in production.
app.use(cors(corsOptions()));

// Behind a proxy the client IP arrives in X-Forwarded-For; the rate limiter
// needs it to key buckets per client instead of per proxy.
if (process.env.TRUST_PROXY !== "false") {
  app.set("trust proxy", 1);
}

// The Razorpay webhook is signed over the RAW request body. The exact bytes
// are kept on `req.rawBody` before the JSON parser rewrites them —
// re-serialising the parsed body would change the bytes and break the
// signature. Only the webhook path keeps the copy, so other requests do not
// hold on to a buffer.
app.use(
  express.json({
    limit: "1mb",
    verify: (req, res, buf) => {
      if (req.originalUrl?.startsWith("/api/payments/razorpay/webhook")) {
        req.rawBody = buf;
      }
    },
  }),
);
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
const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: "Image is too large",
  LIMIT_FILE_COUNT: "Too many images uploaded",
  LIMIT_UNEXPECTED_FILE: "Unexpected file field",
  LIMIT_PART_COUNT: "Too many parts in the upload",
  LIMIT_FIELD_COUNT: "Too many fields in the upload",
};

app.use((error, req, res, next) => {
  if (MULTER_MESSAGES[error.code]) {
    return res.status(400).json({
      success: false,
      message: MULTER_MESSAGES[error.code],
    });
  }

  const status = Number(error.status) || 500;
  if (status >= 500) {
    console.error("Unhandled error:", error);
    // Internal details stay in the server log — the client only learns that
    // the request could not be completed.
    return res.status(status).json({
      success: false,
      message: "Something went wrong",
    });
  }

  return res.status(status).json({
    success: false,
    message: error.message || "Request could not be processed",
  });
});

export default app;
