import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * A build used only to measure the size of the bundles.
 *
 * It prints the biggest modules of every chunk so a change to the viewer can
 * be compared against the previous build.
 */
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "analyze",
      generateBundle(_options, bundle) {
        for (const [file, chunk] of Object.entries(bundle)) {
          if (chunk.type !== "chunk" || !file.endsWith(".js")) continue;

          const groups = new Map();
          for (const moduleId of Object.keys(chunk.modules)) {
            const name = moduleId
              .replace(/^.*node_modules\//, "")
              .replace(/^.*\/src\//, "src/");
            const size = chunk.modules[moduleId].renderedLength;
            const key = name.startsWith("three-stdlib")
              ? "three-stdlib"
              : name.startsWith("three/build")
                ? "three (build)"
                : name.startsWith("three/examples")
                  ? "three (examples/jsm)"
                  : name.startsWith("@react-three/drei")
                    ? "@react-three/drei"
                    : name.startsWith("@react-three/fiber")
                      ? "@react-three/fiber"
                      : name.startsWith("src/")
                        ? "app code"
                        : name.split("/")[0];
            groups.set(key, (groups.get(key) || 0) + size);
          }

          const sorted = [...groups.entries()].sort((a, b) => b[1] - a[1]);
          console.log(
            `\n=== ${file} — ${Math.round(chunk.code.length / 1024)} kB minified ===`,
          );
          for (const [key, size] of sorted) {
            console.log(
              `  ${String(Math.round(size / 1024)).padStart(6)} kB  ${key}`,
            );
          }
        }
      },
    },
  ],
});
