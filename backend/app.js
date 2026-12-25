import express from "express";
import routes from "./src/routes/Route.js";
import cors from "cors";
import dotenv from "dotenv/config";

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true,
  }),
);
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
