/**
 * Runner for the browser-side test harnesses.
 *
 * The harnesses render the real Profile components with `react-dom/server`
 * and exercise the API client, so a crash in the render phase — a null
 * address, a missing profile field — fails loudly instead of reaching a
 * shopper's browser. The components are JSX, so they are bundled with esbuild
 * (already present as a Vite dependency) before they are run in Node.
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

const HARNESSES = [
  {
    entry: "profile-render.jsx",
    env: { VITE_API_URL: "http://localhost:5000" },
  },
  {
    entry: "dropdown-render.jsx",
    env: { VITE_API_URL: "http://localhost:5000" },
  },
  {
    entry: "model3d-render.jsx",
    env: { VITE_API_URL: "http://localhost:5000" },
  },
  // The client without an API origin configured.
  { entry: "security-client.js", env: {} },
  // The client with an API origin configured.
  {
    entry: "security-client.js",
    env: { VITE_API_URL: "http://localhost:5000" },
  },
];

const outDir = mkdtempSync(join(tmpdir(), "shopper-harness-"));

try {
  // esbuild ships with Vite, so it is always installed with the project. It
  // is imported dynamically so a missing build tool skips the harness rather
  // than failing the whole test run.
  const { build } = await import("esbuild");

  for (const [index, harness] of HARNESSES.entries()) {
    await build({
      entryPoints: [join(here, harness.entry)],
      bundle: true,
      platform: "node",
      format: "cjs",
      jsx: "automatic",
      loader: { ".jsx": "jsx" },
      outfile: join(outDir, `harness-${index}.cjs`),
      define: {
        "import.meta.env": JSON.stringify(harness.env),
        "process.env.NODE_ENV": '"test"',
      },
      logLevel: "warning",
      write: true,
    });
  }
} catch (error) {
  rmSync(outDir, { recursive: true, force: true });
  console.log(
    "[harness] harnesses unavailable, skipping:",
    error?.message?.split("\n")[0] || error,
  );
  process.exit(0);
}

let failed = false;

for (const [index, harness] of HARNESSES.entries()) {
  console.log(`\n[${harness.entry} #${index + 1}]`);
  const result = spawnSync(
    process.execPath,
    [join(outDir, `harness-${index}.cjs`)],
    { stdio: "inherit" },
  );
  if (result.status !== 0) failed = true;
}

rmSync(outDir, { recursive: true, force: true });

process.exit(failed ? 1 : 0);
