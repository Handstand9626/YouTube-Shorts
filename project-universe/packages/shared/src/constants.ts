/** Shared constants. Changing any of these is a contract change – update docs/API.md. */

export const API_PREFIX = "/api/v1" as const;
export const WS_PATH = "/ws" as const;
/** Bumped on breaking WebSocket protocol changes. */
export const WS_PROTOCOL_VERSION = 1 as const;

export const LOCAL_PLAYER_ID = "local" as const;
export const MAIN_WORLD_ID = "main" as const;

/** Header for idempotent reward requests (alternative to `idempotencyKey` in the body). */
export const IDEMPOTENCY_HEADER = "idempotency-key" as const;

// ---------- Game time ----------
/** One simulation tick = 10 in-game minutes. */
export const MINUTES_PER_TICK = 10;
export const TICKS_PER_HOUR = 60 / MINUTES_PER_TICK; // 6
export const HOURS_PER_DAY = 24;
export const TICKS_PER_DAY = TICKS_PER_HOUR * HOURS_PER_DAY; // 144
export const DAYS_PER_SEASON = 7;
export const SEASONS_PER_YEAR = 4;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS_PER_YEAR; // 28
/** New worlds start on day 0 at 06:00. */
export const START_TICK = 6 * TICKS_PER_HOUR;

// ---------- World ----------
export const WORLD_WIDTH = 48;
export const WORLD_HEIGHT = 48;
export const INITIAL_NPC_COUNT = 20;

// ---------- EVOLVE ----------
export const MAX_PLAYER_LEVEL = 100;
export const CURRENCY = { name: "Aether", symbol: "Æ" } as const;
/** Upper bound for a single logged activity (prevents typos like 3000 minutes). */
export const MAX_ACTIVITY_MINUTES = 600;
export const MAX_ACTIVITY_COUNT = 50;
