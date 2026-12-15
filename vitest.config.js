import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["test/golden/**/*.test.js", "test/unit/**/*.test.js"], testTimeout: 240_000 },
});
