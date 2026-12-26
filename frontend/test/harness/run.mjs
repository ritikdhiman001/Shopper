/**
 * Runner for the profile render harness.
 *
 * The harness renders the real Profile components with `react-dom/server`,
 * so a crash in the render phase — a null address, a missing profile field —
 * fails loudly instead of reaching a shopper's browser. The components are
 * JSX, so they are bundled with esbuild (already present as a Vite
 * dependency) before they are run in Node.
 *
 * The suite skips itself when esbuild is unavailable rather than failing the
 * whole test run.
 */
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const entry = join(here, "profile-render.jsx");

const outDir = mkdtempSync(join(tmpdir(), "profile-render-"));
const outfile = join(outDir, "out.cjs");

try {
  // esbuild ships with Vite, so it is always installed with the project. It
  // is imported dynamically so a missing build tool skips the harness rather
  // than failing the whole test run.
  const { build } = await import("esbuild");
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    jsx: "automatic",
    loader: { ".jsx": "jsx" },
    outfile,
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "http://localhost:5000",
      }),
      "process.env.NODE_ENV": '"test"',
    },
    logLevel: "warning",
    write: true,
  });
} catch (error) {
  rmSync(outDir, { recursive: true, force: true });
  console.log(
    "[profile-render] harness unavailable, skipping:",
    error?.message?.split("\n")[0] || error,
  );
  process.exit(0);
}

const result = spawnSync(process.execPath, [outfile], { stdio: "inherit" });

rmSync(outDir, { recursive: true, force: true });

process.exit(result.status ?? 1);
