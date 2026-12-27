import { v2 as cloudinary } from "cloudinary";

// Credentials are read from the environment only. They are never committed
// to source control — set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and
// CLOUDINARY_API_SECRET in the deployment environment.
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

const missing = [
  ["CLOUDINARY_CLOUD_NAME", cloudName],
  ["CLOUDINARY_API_KEY", apiKey],
  ["CLOUDINARY_API_SECRET", apiSecret],
].filter(([, value]) => !value);

if (missing.length) {
  console.warn(
    `[cloudinary] Missing environment variable(s): ${missing
      .map(([name]) => name)
      .join(", ")}. Image uploads will fail until they are set.`,
  );
}

cloudinary.config({
  cloud_name: cloudName || "",
  api_key: apiKey || "",
  api_secret: apiSecret || "",
});

export const isCloudinaryConfigured = () => missing.length === 0;

export default cloudinary;
