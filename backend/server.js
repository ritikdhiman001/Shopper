import app from "./app.js";
import dotenv from "dotenv/config";
import { startEmailWorker } from "./src/lib/email/service.js";

const port = process.env.PORT || 5000;

if (!process.env.USERSECRETKEY) {
  console.warn(
    "[config] USERSECRETKEY is not set — authentication tokens cannot be signed or verified.",
  );
}
if (!process.env.DATABASE_URL) {
  console.warn("[config] DATABASE_URL is not set — database calls will fail.");
}
if (process.env.NODE_ENV === "production" && !process.env.RESEND_API_KEY) {
  console.warn(
    "[config] RESEND_API_KEY is not set — transactional email cannot be delivered.",
  );
}

app.listen(port, () => {
  console.log(`Server is running ${port}`);
  startEmailWorker();
});
