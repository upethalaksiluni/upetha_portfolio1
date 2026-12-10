import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(
        new URL("./src", import.meta.url),
      ),
    },
  },

  test: {
    name: "portfolio-navigation",

    environment: "node",

    include: [
      "tests/unit/navigation.test.ts",
    ],

    clearMocks: true,

    restoreMocks: true,
  },
});
