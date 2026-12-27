import { defineConfig } from "vitest/config";

// Apart from the other tests, because this one deletes everything in the local Supabase.
export default defineConfig({
  test: { include: ["tests/backup/**/*.test.ts"], testTimeout: 180_000, hookTimeout: 60_000 },
});
