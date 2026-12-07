/**
 * Generates realistic API fixtures from the real backend (in-memory storage, fixed clock,
 * fixed world seed) for frontend development without a running server.
 *
 *   pnpm mocks:generate
 *
 * Output: packages/shared/fixtures/api/<routeName>.json (+ ws-events.json). Every fixture is
 * validated against its contract schema before it is written. The data is MOCK data.
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseConfig } from "@universe/config";
import { MemoryStorage } from "@universe/database";
import { API_ROUTES, ServerEventSchema, type ApiRouteName, type ServerEvent } from "@universe/shared";
import { buildApp } from "../app.js";
import type { HubSocket } from "../realtime/hub.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "../../../../packages/shared/fixtures");
const NOW = new Date("2026-12-07T18:00:00.000Z");

async function main(): Promise<void> {
  let now = NOW;
  const clock = { now: () => new Date(now) };
  const config = parseConfig({
    STORAGE_DRIVER: "memory",
    LOG_LEVEL: "silent",
    SIMULATION_AUTOSTART: "false",
    NODE_ENV: "development",
    WORLD_SEED: "universe-001",
    WORLD_NAME: "Aurora",
    PLAYER_NAME: "Reisende Person",
  });
  const { app, ctx } = await buildApp({ config, storage: new MemoryStorage(), clock });

  // Capture WebSocket events through a fake socket.
  const wsEvents: ServerEvent[] = [];
  const socket: HubSocket = {
    readyState: 1,
    send: (data) => void wsEvents.push(ServerEventSchema.parse(JSON.parse(data))),
    close: () => {},
    on: () => undefined,
  };
  ctx.hub.attach(socket, []);

  const fixtures = new Map<string, unknown>();
  async function call(name: ApiRouteName, opts: { params?: Record<string, string>; body?: unknown; query?: string } = {}) {
    const def = API_ROUTES[name];
    let url = `/api/v1${def.path}`;
    for (const [k, v] of Object.entries(opts.params ?? {})) url = url.replace(`:${k}`, v);
    if (opts.query) url += `?${opts.query}`;
    const res = await app.inject({ method: def.method, url, ...(opts.body !== undefined ? { payload: opts.body as object } : {}) });
    if (res.statusCode >= 400) throw new Error(`${name}: HTTP ${res.statusCode} ${res.body}`);
    const json = res.body ? res.json() : null;
    if ("response" in def) def.response.parse(json);
    fixtures.set(name, json);
    return json;
  }

  // ---- Scenario: two days of real-life progress and a living island ----
  now = new Date("2026-12-06T09:00:00.000Z");
  await call("completeQuest", { params: { id: "q_daily_read" }, body: { idempotencyKey: "mock-day1-read" } });
  await call("logActivity", { body: { type: "exercise", minutes: 30 } });
  await call("stepSimulation", { body: { ticks: 144 } });
  now = NOW;
  await call("completeQuest", { params: { id: "q_daily_code" }, body: { idempotencyKey: "mock-day2-code" } });
  await call("logActivity", { body: { type: "programming", minutes: 60, note: "API gebaut" } });
  await call("chat", { body: { message: "Merke dir, dass ich morgens am besten lerne" } });
  const candidates = await call("placements", { query: "type=house" });
  const spot = candidates.candidates[0];
  await call("placeBuilding", { body: { type: "house", x: spot.x, y: spot.y } });
  await call("stepSimulation", { body: { ticks: 60 } });
  await call("createQuest", { body: { title: "Gitarre üben", category: "creative", recurrence: "daily", difficulty: "easy" } });
  await call("generateQuests", { body: { count: 2 } });
  await call("chat", { body: { message: "Wie geht es der Insel?" } });

  // ---- Read endpoints ----
  const npcs = await call("listNpcs");
  const npcId = npcs.npcs[0].id as string;
  for (const name of [
    "health", "meta", "getPlayer", "listCompletions", "listActivities", "listRewardRules", "listAchievements",
    "getWorld", "listBuildings", "getResearch", "getSimulation", "listMessages", "suggestions",
    "getPersonality", "listMemories", "listPermissions", "providers",
  ] as const) {
    await call(name);
  }
  await call("listQuests", { query: "status=all" });
  await call("getQuest", { params: { id: "q_daily_code" } });
  await call("worldLog", { query: "limit=30" });
  await call("dailySummary");
  await call("getNpc", { params: { id: npcId } });
  await call("getNpcThought", { params: { id: npcId } });

  await rm(path.join(outDir, "api"), { recursive: true, force: true });
  await mkdir(path.join(outDir, "api"), { recursive: true });
  for (const [name, json] of [...fixtures].sort(([a], [b]) => a.localeCompare(b))) {
    await writeFile(path.join(outDir, "api", `${name}.json`), `${JSON.stringify(json, null, 2)}\n`, "utf8");
  }
  // Keep one example per event type (ticks are frequent and large).
  const byType = new Map<string, ServerEvent>();
  for (const event of wsEvents) if (!byType.has(event.type)) byType.set(event.type, event);
  await writeFile(path.join(outDir, "ws-events.json"), `${JSON.stringify([...byType.values()], null, 2)}\n`, "utf8");

  await app.close();
  console.log(`Wrote ${fixtures.size} API fixtures and ${byType.size} WebSocket examples to ${path.relative(process.cwd(), outDir)}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
