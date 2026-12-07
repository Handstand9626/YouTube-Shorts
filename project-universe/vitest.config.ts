import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/api/src/**/*.test.ts"],
    environment: "node",
    pool: "forks",
    testTimeout: 20_000,
    // Test files share one PostgreSQL test database (TEST_DATABASE_URL) and truncate it,
    // so they must not run in parallel. The whole suite still takes only a few seconds.
    fileParallelism: false,
  },
});
