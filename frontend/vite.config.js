import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Pre-bundle every runtime dependency up front. Without this, a lazily loaded
  // admin chunk (e.g. Sales) can trigger a mid-session re-optimization, which
  // rewrites the hashed dep URLs; open tabs then request the old URLs and fail
  // with "Failed to fetch dynamically imported module".
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-router-dom",
      "react-hot-toast",
      "lucide-react",
      "jwt-decode",
    ],
  },
  server: {
    host: true,
    port: 4000,
    allowedHosts: true,
  },
  preview: {
    host: true,
    port: 4000,
    allowedHosts: true,
  },
});
