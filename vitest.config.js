import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["test/golden/**/*.test.ts", "test/unit/**/*.test.ts"], testTimeout: 240_000 },
});
