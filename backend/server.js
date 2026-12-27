import app from "./app.js";
import dotenv from "dotenv/config";
import { reportCorsConfiguration } from "./src/config/cors.js";
import { isWeakSecret } from "./src/lib/tokens.js";

const port = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === "production";

if (!process.env.USERSECRETKEY) {
  console.error(
    "[config] USERSECRETKEY is not set — authentication tokens cannot be signed or verified.",
  );
  if (isProduction) {
    console.error("[config] Refusing to start in production without a signing secret.");
    process.exit(1);
  }
} else if (isWeakSecret()) {
  console.warn(
    "[config] USERSECRETKEY is shorter than 32 characters — use a long random secret.",
  );
}

if (!process.env.DATABASE_URL) {
  console.warn("[config] DATABASE_URL is not set — database calls will fail.");
}

reportCorsConfiguration();

app.listen(port, () => console.log(`Server is running ${port}`));
