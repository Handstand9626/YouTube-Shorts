import { describe, expect, it } from "vitest";
import { ConfigError, parseConfig, redactConfig } from "./index.js";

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
});
