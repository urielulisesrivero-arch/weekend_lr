import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores([".next/**", ".open-next/**", ".wrangler/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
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
