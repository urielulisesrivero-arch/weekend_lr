import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    // The viewer comes ready to use, and is not edited here.
    "public/cortes-360/**",
  ]),
  {
    files: ["src/shared/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["@/features/*", "@/app/*"] }],
    },
  },
  {
    files: ["src/features/*/domain/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["next", "next/*", "@supabase/*", "@/app/*"] }],
    },
  },
]);
