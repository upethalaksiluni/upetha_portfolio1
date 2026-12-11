import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  test: {
    name: "portfolio-animation",

    environment: "node",

    include: ["tests/unit/animation.test.ts"],

    clearMocks: true,

    restoreMocks: true,
  },
});
