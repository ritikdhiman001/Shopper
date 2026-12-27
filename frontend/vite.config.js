import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

/**
 * The Draco decoder is served from `public/draco`, so the copy that three.js
 * carries along is never fetched at runtime.
 *
 * three.js points at its own decoder files with `new URL(..., import.meta.url)`,
 * which makes the bundler copy them into the build as well. They are dead
 * weight there, so they are dropped once the bundle is written.
 */
const dropUnusedDracoDecoder = () => ({
  name: "drop-unused-draco-decoder",
  apply: "build",
  closeBundle() {
    const assets = join(process.cwd(), "dist", "assets");
    let names = [];
    try {
      names = readdirSync(assets);
    } catch {
      return;
    }
    for (const name of names) {
      if (/^draco_(decoder|wasm_wrapper)-.+\.(js|wasm)$/.test(name)) {
        rmSync(join(assets, name), { force: true });
      }
    }
  },
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), dropUnusedDracoDecoder()],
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
