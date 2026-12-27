import base from "./vite.config.js";

export default {
  ...base,
  build: {
    ...base.build,
    outDir: "dist-browsertest",
    rollupOptions: {
      input: {
        main: "index.html",
        viewer: "browser-test.html",
        lazy: "browser-lazy.html",
      },
    },
  },
};
