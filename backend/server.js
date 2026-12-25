import app from "./app.js";
import dotenv from "dotenv/config";

const port = process.env.PORT || 5000;

if (!process.env.USERSECRETKEY) {
  console.warn(
    "[config] USERSECRETKEY is not set — authentication tokens cannot be signed or verified.",
  );
}
if (!process.env.DATABASE_URL) {
  console.warn("[config] DATABASE_URL is not set — database calls will fail.");
}

app.listen(port, () => console.log(`Server is running ${port}`));
