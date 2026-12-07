import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

/**
 * Typed application configuration from environment variables (see `.env.example`).
 * Secrets (OPENAI_API_KEY) are only read from the environment, never from code.
 */

const bool = z
  .enum(["true", "false", "1", "0", "yes", "no"])
  .transform((v) => v === "true" || v === "1" || v === "yes");

export const ConfigSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(0).max(65535).default(3001),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),

  STORAGE_DRIVER: z.enum(["postgres", "file", "memory"]).default("file"),
  DATABASE_URL: z.string().optional(),
  DATA_DIR: z.string().default(".data"),

  PLAYER_NAME: z.string().min(1).max(60).default("Reisende Person"),
  PLAYER_TIMEZONE: z.string().default("Europe/Berlin"),

  WORLD_SEED: z.string().min(1).default("universe-001"),
  WORLD_NAME: z.string().min(1).default("Aurora"),
  TICK_INTERVAL_MS: z.coerce.number().int().min(50).max(600_000).default(1000),
  AUTOSAVE_EVERY_TICKS: z.coerce.number().int().min(1).default(60),
  OFFLINE_MAX_TICKS: z.coerce.number().int().min(0).max(100_000).default(288),
  SNAPSHOT_RETENTION: z.coerce.number().int().min(1).max(1000).default(10),
  /** Start the tick loop automatically (tests disable it). */
  SIMULATION_AUTOSTART: bool.default(true),

  AI_PROVIDER: z.enum(["rules", "ollama", "openai"]).default("rules"),
  OLLAMA_URL: z.string().url().default("http://127.0.0.1:11434"),
  OLLAMA_MODEL: z.string().default("llama3.2"),
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
  OPENAI_API_KEY: z.string().optional(),
  AI_NPC_MAX_CALLS_PER_HOUR: z.coerce.number().int().min(0).default(0),
});

export type AppConfig = z.infer<typeof ConfigSchema>;

export class ConfigError extends Error {
  constructor(readonly issues: z.core.$ZodIssue[]) {
    super(
      "Invalid configuration:\n" + issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n"),
    );
    this.name = "ConfigError";
  }
}

/** Parse config from an env object. Empty strings count as "not set". */
export function parseConfig(env: Record<string, string | undefined>): AppConfig {
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ""));
  const result = ConfigSchema.safeParse(cleaned);
  if (!result.success) throw new ConfigError(result.error.issues);
  const config = result.data;
  if (config.STORAGE_DRIVER === "postgres" && !config.DATABASE_URL) {
    throw new ConfigError([
      { code: "custom", path: ["DATABASE_URL"], message: "required when STORAGE_DRIVER=postgres", input: undefined },
    ]);
  }
  return config;
}

/**
 * Load `.env` from the monorepo root (if present, without overriding real env vars) and parse.
 * Uses Node's built-in `process.loadEnvFile` – no dotenv dependency.
 * A relative `DATA_DIR` is resolved against the monorepo root, so the save file is the same
 * no matter from which directory the API is started.
 */
export function loadConfig(options: { envFile?: string; rootDir?: string } = {}): AppConfig {
  const rootDir = options.rootDir ?? findRoot(process.cwd());
  const envFile = options.envFile ?? (rootDir ? path.join(rootDir, ".env") : null);
  if (envFile && existsSync(envFile)) {
    const before = { ...process.env };
    process.loadEnvFile(envFile);
    // Real environment variables win over .env values.
    for (const [key, value] of Object.entries(before)) process.env[key] = value;
  }
  const config = parseConfig(process.env);
  if (rootDir && !path.isAbsolute(config.DATA_DIR)) config.DATA_DIR = path.resolve(rootDir, config.DATA_DIR);
  return config;
}

/** Monorepo root = nearest ancestor containing `pnpm-workspace.yaml`. */
export function findRoot(start: string): string | null {
  let dir = start;
  for (let i = 0; i < 5; i++) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** Config without secrets, safe to log. */
export function redactConfig(config: AppConfig): Record<string, unknown> {
  return {
    ...config,
    DATABASE_URL: config.DATABASE_URL ? config.DATABASE_URL.replace(/\/\/([^:@/]+):([^@/]+)@/, "//$1:***@") : undefined,
    OPENAI_API_KEY: config.OPENAI_API_KEY ? "***" : undefined,
  };
}
