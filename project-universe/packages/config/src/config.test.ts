import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, findRoot, loadConfig, parseConfig, redactConfig } from "./index.js";

describe("config", () => {
  it("applies defaults (file storage, rules AI, no autostart override)", () => {
    const config = parseConfig({});
    expect(config.PORT).toBe(3001);
    expect(config.STORAGE_DRIVER).toBe("file");
    expect(config.AI_PROVIDER).toBe("rules");
    expect(config.SIMULATION_AUTOSTART).toBe(true);
    expect(config.AI_NPC_MAX_CALLS_PER_HOUR).toBe(0);
  });

  it("coerces numbers and booleans, ignores empty strings", () => {
    const config = parseConfig({ PORT: "4000", SIMULATION_AUTOSTART: "false", OPENAI_API_KEY: "" });
    expect(config.PORT).toBe(4000);
    expect(config.SIMULATION_AUTOSTART).toBe(false);
    expect(config.OPENAI_API_KEY).toBeUndefined();
  });

  it("requires DATABASE_URL for postgres", () => {
    expect(() => parseConfig({ STORAGE_DRIVER: "postgres" })).toThrow(ConfigError);
    expect(parseConfig({ STORAGE_DRIVER: "postgres", DATABASE_URL: "postgresql://a:b@h/db" }).DATABASE_URL).toBeDefined();
  });

  it("rejects invalid values with readable errors", () => {
    expect(() => parseConfig({ AI_PROVIDER: "skynet" })).toThrow(/AI_PROVIDER/);
  });

  it("redacts secrets", () => {
    const redacted = redactConfig(
      parseConfig({ STORAGE_DRIVER: "postgres", DATABASE_URL: "postgresql://user:secret@host/db", OPENAI_API_KEY: "sk-x" }),
    );
    expect(JSON.stringify(redacted)).not.toContain("secret");
    expect(JSON.stringify(redacted)).not.toContain("sk-x");
  });

  it("loads .env from the monorepo root and resolves DATA_DIR against it", () => {
    const root = mkdtempSync(path.join(tmpdir(), "universe-cfg-"));
    try {
      writeFileSync(path.join(root, "pnpm-workspace.yaml"), "packages: []\n");
      writeFileSync(path.join(root, ".env"), "DATA_DIR=saves\nWORLD_NAME=Testinsel\n");
      const nested = path.join(root, "apps", "api");
      mkdirSync(nested, { recursive: true });
      expect(findRoot(nested)).toBe(root);
      const saved = { DATA_DIR: process.env.DATA_DIR, WORLD_NAME: process.env.WORLD_NAME };
      delete process.env.DATA_DIR;
      delete process.env.WORLD_NAME;
      try {
        const config = loadConfig({ rootDir: root });
        expect(config.DATA_DIR).toBe(path.join(root, "saves"));
        expect(config.WORLD_NAME).toBe("Testinsel");
      } finally {
        for (const [key, value] of Object.entries(saved)) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
