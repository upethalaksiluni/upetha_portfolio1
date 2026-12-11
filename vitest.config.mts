import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  test: {
    name: "portfolio-unit",

    environment: "node",

    include: ["tests/unit/**/*.test.{ts,tsx}"],

    clearMocks: true,

    restoreMocks: true,

    testTimeout: 10000,

    hookTimeout: 10000,

    coverage: {
      provider: "v8",

      reporter: ["text", "html", "json-summary"],

      reportsDirectory: "./coverage",

      include: ["src/**/*.{ts,tsx}"],

      exclude: ["src/**/*.d.ts"],
    },
  },
});
