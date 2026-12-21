import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@intelligent-ui/core": fileURLToPath(new URL("../core/src/index.ts", import.meta.url)),
      "@intelligent-ui/runtime": fileURLToPath(new URL("../runtime/src/index.ts", import.meta.url)),
      "@intelligent-ui/renderer-web": fileURLToPath(new URL("../renderer-web/src/index.ts", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
  },
});
