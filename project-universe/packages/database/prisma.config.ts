import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 7 does not read .env automatically; load the monorepo root .env if present.
try {
  process.loadEnvFile(path.resolve(import.meta.dirname, "../../.env"));
} catch {
  // no .env – rely on the process environment
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // Fallback only lets `prisma generate` run without a database; migrations need a real URL.
    url: process.env.DATABASE_URL ?? "postgresql://universe:universe@localhost:5432/universe?schema=public",
  },
});
