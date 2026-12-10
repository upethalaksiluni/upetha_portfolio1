import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,

  ...nextTypeScript,

  {
    files: ["scripts/validation/**/*.cjs"],

    languageOptions: {
      sourceType: "commonjs",
    },

    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },

  globalIgnores([
    "node_modules/**",
    ".next/**",
    "out/**",
    "build/**",
    "dist/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "docs/reports/**",
    "next-env.d.ts",
  ]),
]);
