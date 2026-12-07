import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { FastifyInstance } from "fastify";
import { parseConfig } from "@universe/config";
import { FileStorage, MemoryStorage, createStorage, type Storage } from "@universe/database";
import {
  API_ROUTES,
  ApiErrorSchema,
  ServerEventSchema,
  type ApiRouteName,
  type ServerEvent,
} from "@universe/shared";
import { buildApp, isOriginAllowed, type BuiltApp } from "./app.js";
import { RealtimeHub, type HubSocket } from "./realtime/hub.js";
import type { Clock } from "./lib/util.js";

const PREFIX = "/api/v1";

class TestClock implements Clock {
  constructor(public current = new Date("2026-12-07T10:00:00.000Z")) {}
  now() {
    return new Date(this.current);
  }
  advanceDays(days: number) {
    this.current = new Date(this.current.getTime() + days * 86_400_000);
  }
}

const opened: FastifyInstance[] = [];
afterEach(async () => {
  while (opened.length) await opened.pop()!.close();
});

async function setup(options: { storage?: Storage; clock?: TestClock; env?: Record<string, string> } = {}) {
  const config = parseConfig({
    STORAGE_DRIVER: "memory",
    LOG_LEVEL: "silent",
    SIMULATION_AUTOSTART: "false",
    NODE_ENV: "test",
    WORLD_SEED: "api-test",
    ...options.env,
  });
  const clock = options.clock ?? new TestClock();
  const built = await buildApp({ config, storage: options.storage ?? new MemoryStorage(), clock });
  opened.push(built.app);
  return { ...built, clock };
}

/** Calls a route and validates the response against the contract schema from API_ROUTES. */
async function call(
  built: BuiltApp,
  route: ApiRouteName,
  options: { params?: Record<string, string>; body?: unknown; query?: string; headers?: Record<string, string> } = {},
) {
  const def = API_ROUTES[route];
  let url = PREFIX + def.path;
  for (const [key, value] of Object.entries(options.params ?? {})) url = url.replace(`:${key}`, value);
  if (options.query) url += `?${options.query}`;
  const response = await built.app.inject({
    method: def.method,
    url,
    headers: options.headers,
    ...(options.body !== undefined ? { payload: options.body as object } : {}),
  });
  const json = response.body ? response.json() : null;
  if (response.statusCode < 300 && "response" in def) {
    const parsed = def.response.safeParse(json);
    if (!parsed.success) throw new Error(`${route}: response violates contract: ${JSON.stringify(parsed.error.issues.slice(0, 3))}`);
  } else if (response.statusCode >= 400) {
    expect(ApiErrorSchema.safeParse(json).success).toBe(true);
  }
  return { status: response.statusCode, json };
}

describe("system", () => {
  it("health and meta follow the contract", async () => {
    const app = await setup();
    expect((await call(app, "health")).json.storage).toBe("memory");
    const meta = await call(app, "meta");
    expect(meta.json.buildings).toHaveLength(5);
    expect(meta.json.techs.length).toBeGreaterThan(0);
  });

  it("returns contract errors for validation problems and unknown routes", async () => {
    const app = await setup();
    const invalid = await call(app, "createQuest", { body: {} });
    expect(invalid.status).toBe(400);
    expect(invalid.json.error.code).toBe("VALIDATION_ERROR");
    const missing = await app.app.inject({ method: "GET", url: `${PREFIX}/nope` });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe("NOT_FOUND");
    const badJson = await app.app.inject({
      method: "POST",
      url: `${PREFIX}/quests`,
      headers: { "content-type": "application/json" },
      payload: "{oops",
    });
    expect(badJson.statusCode).toBe(400);
  });

  it("accepts empty JSON bodies on action endpoints", async () => {
    const app = await setup();
    const res = await app.app.inject({
      method: "POST",
      url: `${PREFIX}/player/resume`,
      headers: { "content-type": "application/json" },
    });
    expect(res.statusCode).toBe(200);
  });
});

describe("EVOLVE: quests and rewards", () => {
  it("seeds the player and default quests", async () => {
    const app = await setup();
    expect((await call(app, "getPlayer")).json.level).toBe(1);
    const quests = await call(app, "listQuests");
    expect(quests.json.quests.map((q: { id: string }) => q.id)).toContain("q_daily_code");
  });

  it("completes a quest once per period and sends resources to the world", async () => {
    const app = await setup();
    const researchBefore = app.ctx.world.engine.peek().resources.research;
    const done = await call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} });
    expect(done.status).toBe(200);
    expect(done.json.replayed).toBe(false);
    expect(done.json.outcome.granted.xp).toBe(125); // 100 + first_quest achievement
    expect(done.json.outcome.achievementsUnlocked.map((a: { id: string }) => a.id)).toEqual(["first_quest"]);
    expect(done.json.outcome.worldGrant).toEqual({ seq: 1, resources: { research: 25 } });
    expect(app.ctx.world.engine.peek().resources.research).toBe(researchBefore + 25);

    const again = await call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} });
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe("ALREADY_COMPLETED");

    // Next day the daily quest is available again.
    app.clock.advanceDays(1);
    expect((await call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} })).status).toBe(200);
    expect((await call(app, "getPlayer")).json.stats.streak.current).toBe(2);
  });

  it("replays idempotent retries without paying twice", async () => {
    const app = await setup();
    const key = "retry-key-0001";
    const first = await call(app, "completeQuest", { params: { id: "q_daily_read" }, headers: { "idempotency-key": key } });
    const second = await call(app, "completeQuest", { params: { id: "q_daily_read" }, body: { idempotencyKey: key } });
    expect(first.json.replayed).toBe(false);
    expect(second.status).toBe(200);
    expect(second.json.replayed).toBe(true);
    expect(second.json.completion.id).toBe(first.json.completion.id);
    expect((await call(app, "getPlayer")).json.totalXp).toBe(first.json.outcome.player.totalXp);
    const otherQuest = await call(app, "completeQuest", { params: { id: "q_daily_task" }, body: { idempotencyKey: key } });
    expect(otherQuest.status).toBe(409);
    expect(otherQuest.json.error.code).toBe("CONFLICT");
  });

  it("pays exactly once under concurrent requests", async () => {
    const app = await setup();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} })),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
    expect((await call(app, "getPlayer")).json.stats.questsCompleted).toBe(1);
    expect((await call(app, "listCompletions")).json.completions).toHaveLength(1);
  });

  it("manages custom quests (create, update, complete once, archive)", async () => {
    const app = await setup();
    const created = await call(app, "createQuest", { body: { title: "Steuererklärung", category: "personalTask" } });
    expect(created.status).toBe(201);
    expect(created.json.origin).toBe("custom");
    expect(created.json.reward.xp).toBe(50);
    const id = created.json.id as string;
    expect((await call(app, "updateQuest", { params: { id }, body: { difficulty: "hard" } })).json.difficulty).toBe("hard");
    const done = await call(app, "completeQuest", { params: { id }, body: {} });
    expect(done.json.quest.status).toBe("completed");
    expect((await call(app, "listQuests", { query: "status=completed" })).json.quests).toHaveLength(1);
    expect((await call(app, "archiveQuest", { params: { id } })).json.status).toBe("archived");
    const archived = await call(app, "completeQuest", { params: { id }, body: {} });
    expect(archived.json.error.code).toBe("QUEST_NOT_AVAILABLE");
  });

  it("rejects inflated custom rewards and recomputes the reward when the difficulty changes", async () => {
    const app = await setup();
    const inflated = await call(app, "createQuest", {
      body: { title: "Exploit", difficulty: "easy", reward: { xp: 1_000_000, resources: { food: 99_999 } } },
    });
    expect(inflated.status).toBe(400);
    expect(inflated.json.error.code).toBe("VALIDATION_ERROR");
    const items = await call(app, "createQuest", { body: { title: "Kiste", reward: { xp: 10, items: [{ itemId: "supply_crate", quantity: 99 }] } } });
    expect(items.status).toBe(400);
    const fair = await call(app, "createQuest", { body: { title: "Fair", difficulty: "hard", reward: { xp: 200, resources: { wood: 100 } } } });
    expect(fair.status).toBe(201);
    const id = fair.json.id as string;
    expect((await call(app, "updateQuest", { params: { id }, body: { reward: { xp: 5000 } } })).status).toBe(400);
    const downgraded = await call(app, "updateQuest", { params: { id }, body: { difficulty: "easy" } });
    expect(downgraded.status).toBe(200);
    expect(downgraded.json.reward.xp).toBe(25);
  });

  it("bounds reward rule edits", async () => {
    const app = await setup();
    const greedy = await call(app, "updateRewardRule", { params: { activityType: "programming" }, body: { reward: { xp: 100_000 } } });
    expect(greedy.status).toBe(400);
    const tiny = await call(app, "updateRewardRule", { params: { activityType: "programming" }, body: { unitSize: 1 } });
    expect(tiny.status).toBe(400);
    const ok = await call(app, "updateRewardRule", { params: { activityType: "programming" }, body: { unitSize: 15 } });
    expect(ok.json.unitSize).toBe(15);
  });

  it("logs activities with configurable reward rules", async () => {
    const app = await setup();
    const logged = await call(app, "logActivity", { body: { type: "programming", minutes: 30 } });
    expect(logged.status).toBe(201);
    expect(logged.json.activity.reward.xp).toBe(100);
    expect(logged.json.outcome.worldGrant.resources).toEqual({ research: 25 });

    const wrongUnit = await call(app, "logActivity", { body: { type: "programming", count: 2 } });
    expect(wrongUnit.status).toBe(400);

    const rule = await call(app, "updateRewardRule", { params: { activityType: "reading" }, body: { dailyUnitCap: 20 } });
    expect(rule.json.dailyUnitCap).toBe(20);
    await call(app, "logActivity", { body: { type: "reading", minutes: 20 } });
    const capped = await call(app, "logActivity", { body: { type: "reading", minutes: 20 } });
    expect(capped.json.activity.reward.xp).toBe(0);

    const key = "activity-key-01";
    const a = await call(app, "logActivity", { body: { type: "personalTask", count: 1, idempotencyKey: key } });
    const b = await call(app, "logActivity", { body: { type: "personalTask", count: 1, idempotencyKey: key } });
    expect(b.status).toBe(200);
    expect(b.json.replayed).toBe(true);
    expect(b.json.activity.id).toBe(a.json.activity.id);
    expect((await call(app, "listActivities")).json.activities).toHaveLength(4);
    expect((await call(app, "resetRewardRules")).json.rules.find((r: { activityType: string }) => r.activityType === "reading").dailyUnitCap).toBe(300);
  });

  it("levels up, grants a supply crate and lets the player use it", async () => {
    const app = await setup();
    const result = await call(app, "logActivity", { body: { type: "programming", minutes: 90 } });
    expect(result.json.outcome.levelAfter).toBeGreaterThan(1);
    const player = (await call(app, "getPlayer")).json;
    expect(player.inventory.find((i: { itemId: string }) => i.itemId === "supply_crate")?.quantity).toBeGreaterThan(0);
    const foodBefore = app.ctx.world.engine.peek().resources.food;
    const used = await call(app, "useItem", { params: { itemId: "supply_crate" } });
    expect(used.json.worldGrant).not.toBeNull();
    expect(app.ctx.world.engine.peek().resources.food).toBe(foodBefore + 30);
    expect((await call(app, "useItem", { params: { itemId: "unknown" } })).status).toBe(404);
  });

  it("pauses and resumes without losing progress", async () => {
    const app = await setup();
    const paused = await call(app, "pausePlayer", { body: { reason: "Urlaub" } });
    expect(paused.json.pause.active).toBe(true);
    expect((await call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} })).status).toBe(200);
    const resumed = await call(app, "resumePlayer");
    expect(resumed.json.pause.active).toBe(false);
    expect(resumed.json.pause.history).toHaveLength(1);
    const pastUntil = await call(app, "pausePlayer", { body: { until: "2020-01-01T00:00:00.000Z" } });
    expect(pastUntil.status).toBe(400);
  });

  it("updates the profile and validates titles and time zones", async () => {
    const app = await setup();
    expect((await call(app, "updatePlayer", { body: { name: "Alex" } })).json.name).toBe("Alex");
    expect((await call(app, "updatePlayer", { body: { timezone: "Mars/Olympus" } })).status).toBe(400);
    expect((await call(app, "updatePlayer", { body: { activeTitle: "veteran" } })).status).toBe(400);
    const achievements = await call(app, "listAchievements");
    expect(achievements.json.achievements.every((a: { unlockedAt: string | null }) => a.unlockedAt === null)).toBe(true);
  });
});

describe("GENESIS / ORIGIN: world and simulation", () => {
  it("exposes the world, NPCs and research", async () => {
    const app = await setup();
    const world = await call(app, "getWorld");
    expect(world.json.npcs).toHaveLength(20);
    const npcId = world.json.npcs[0].id as string;
    const npc = await call(app, "getNpc", { params: { id: npcId } });
    expect(Object.keys(npc.json.relationshipNames).length).toBeGreaterThan(0);
    expect((await call(app, "getNpcThought", { params: { id: npcId } })).json.source).toBe("rules");
    expect((await call(app, "getNpc", { params: { id: "npc_missing" } })).status).toBe(404);
    expect((await call(app, "listNpcs")).json.npcs).toHaveLength(20);
    expect((await call(app, "worldLog", { query: "limit=5" })).json.entries.length).toBeLessThanOrEqual(5);
    const research = await call(app, "getResearch");
    const available = research.json.techs.find((t: { status: string }) => t.status === "available" || t.status === "active");
    expect((await call(app, "setResearch", { body: { techId: available.id } })).json.research.activeTechId).toBe(available.id);
  });

  it("places buildings on valid tiles only", async () => {
    const app = await setup();
    const candidates = await call(app, "placements", { query: "type=house" });
    expect(candidates.json.candidates.length).toBeGreaterThan(0);
    const spot = candidates.json.candidates[0];
    const placed = await call(app, "placeBuilding", { body: { type: "house", x: spot.x, y: spot.y } });
    expect(placed.status).toBe(201);
    expect(placed.json.building.status).toBe("construction");
    const sameSpot = await call(app, "placeBuilding", { body: { type: "house", x: spot.x, y: spot.y } });
    expect(sameSpot.status).toBe(422);
    expect(sameSpot.json.error.code).toBe("INVALID_PLACEMENT");
    expect((await call(app, "placeBuilding", { body: { type: "castle", x: 1, y: 1 } })).status).toBe(400);
  });

  it("controls the simulation", async () => {
    const app = await setup();
    const before = (await call(app, "getSimulation")).json.tick as number;
    expect((await call(app, "stepSimulation", { body: { ticks: 12 } })).json.tick).toBe(before + 12);
    expect((await call(app, "setSpeed", { body: { speed: 5 } })).json.speed).toBe(5);
    expect((await call(app, "setSpeed", { body: { speed: 3 } })).status).toBe(400);
    expect((await call(app, "pauseSimulation")).json.paused).toBe(true);
    expect((await call(app, "resumeSimulation")).json.paused).toBe(false);
    const saved = await call(app, "saveSimulation");
    expect(saved.json.tick).toBe(before + 12);
  });

  it("disables the debug step endpoint in production", async () => {
    const app = await setup({ env: { NODE_ENV: "production" } });
    const res = await call(app, "stepSimulation", { body: { ticks: 1 } });
    expect(res.status).toBe(403);
    expect(res.json.error.code).toBe("NOT_ALLOWED_IN_PRODUCTION");
  });
});

describe("NEXUS", () => {
  it("chats, remembers and forgets", async () => {
    const app = await setup();
    const status = await call(app, "chat", { body: { message: "Wie ist mein Status?" } });
    expect(status.json.reply.intent).toBe("status");
    expect(status.json.reply.provider).toBe("rules");
    const remember = await call(app, "chat", { body: { message: "Merke dir, dass ich morgens am besten lerne" } });
    expect(remember.json.reply.actions[0].payload.memoryId).toMatch(/^mem_/);
    expect((await call(app, "listMemories")).json.memories[0].content).toBe("Ich lerne morgens am besten");
    await call(app, "chat", { body: { message: "Vergiss, dass ich morgens lerne" } });
    expect((await call(app, "listMemories")).json.memories).toHaveLength(0);
    expect((await call(app, "listMessages")).json.messages).toHaveLength(6);
  });

  it("generates quests, summaries and suggestions", async () => {
    const app = await setup();
    expect((await call(app, "suggestions")).json.suggestions.length).toBeGreaterThan(0);
    const generated = await call(app, "generateQuests", { body: { count: 2 } });
    expect(generated.status).toBe(201);
    expect(generated.json.quests.every((q: { origin: string }) => q.origin === "generated")).toBe(true);
    await call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} });
    const summary = await call(app, "dailySummary");
    expect(summary.json.xpGained).toBe(100);
    expect(summary.json.questsCompleted).toHaveLength(1);
    expect((await call(app, "dailySummary", { query: "day=2026-12-01" })).json.xpGained).toBe(0);
  });

  it("respects permissions and personality settings", async () => {
    const app = await setup();
    const denied = await call(app, "updatePermission", { params: { scope: "quests.write" }, body: { level: "deny" } });
    expect(denied.json.level).toBe("deny");
    const generate = await call(app, "generateQuests", { body: {} });
    expect(generate.status).toBe(403);
    expect(generate.json.error.code).toBe("PERMISSION_DENIED");
    const permissions = await call(app, "listPermissions");
    expect(permissions.json.permissions.find((p: { scope: string }) => p.scope === "ai.remote").level).toBe("deny");

    const personality = await call(app, "updatePersonality", { body: { tone: "stoic", verbosity: "short" } });
    expect(personality.json.tone).toBe("stoic");
    expect((await call(app, "updatePersonality", { body: { humor: 7 } })).status).toBe(400);
    const providers = await call(app, "providers");
    expect(providers.json.active).toBe("rules");
    expect(providers.json.providers.find((p: { id: string }) => p.id === "openai").enabled).toBe(false);
  });

  it("manages memories via REST", async () => {
    const app = await setup();
    const memory = await call(app, "createMemory", { body: { content: "Ich spiele Gitarre", kind: "fact" } });
    expect(memory.status).toBe(201);
    expect((await call(app, "deleteMemory", { params: { id: memory.json.id } })).status).toBe(204);
    expect((await call(app, "deleteMemory", { params: { id: memory.json.id } })).status).toBe(404);
  });
});

describe("persistence and recovery", () => {
  it("restores player and world after a restart (file storage)", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "universe-api-"));
    try {
      const first = await setup({ storage: new FileStorage(dir) });
      await call(first, "completeQuest", { params: { id: "q_daily_code" }, body: {} });
      await call(first, "stepSimulation", { body: { ticks: 30 } });
      const tick = first.ctx.world.engine.tick;
      const research = first.ctx.world.engine.peek().resources.research;
      await first.app.close();
      opened.splice(opened.indexOf(first.app), 1);

      // Same clock → no time passed → no offline ticks.
      const second = await setup({ storage: new FileStorage(dir), clock: first.clock });
      expect(second.ctx.world.engine.tick).toBe(tick);
      expect(second.ctx.world.engine.peek().resources.research).toBe(research);
      expect((await call(second, "getPlayer")).json.totalXp).toBe(125);
      expect((await call(second, "completeQuest", { params: { id: "q_daily_code" }, body: {} })).status).toBe(409);
      await second.app.close();
      opened.splice(opened.indexOf(second.app), 1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("applies world grants exactly once after a crash before the world was saved", async () => {
    const storage = new MemoryStorage();
    const first = await setup({ storage });
    const savedResearch = first.ctx.world.engine.peek().resources.research;
    await call(first, "completeQuest", { params: { id: "q_daily_code" }, body: {} });
    // Simulated crash: no shutdown save. The newest snapshot predates the grant.
    opened.splice(opened.indexOf(first.app), 1);

    const second = await setup({ storage });
    expect(second.ctx.world.engine.peek().lastGrantSeq).toBe(1);
    expect(second.ctx.world.engine.peek().resources.research).toBe(savedResearch + 25);
    await second.ctx.world.save();

    const third = await setup({ storage });
    expect(third.ctx.world.engine.peek().resources.research).toBe(savedResearch + 25);
  });

  it("simulates offline time with a cap", async () => {
    const storage = new MemoryStorage();
    const clock = new TestClock();
    const first = await setup({ storage, clock, env: { TICK_INTERVAL_MS: "1000", OFFLINE_MAX_TICKS: "40" } });
    const tick = first.ctx.world.engine.tick;
    await first.app.close();
    opened.splice(opened.indexOf(first.app), 1);
    clock.advanceDays(1);
    const second = await setup({ storage, clock, env: { TICK_INTERVAL_MS: "1000", OFFLINE_MAX_TICKS: "40" } });
    const report = (await call(second, "getSimulation")).json.lastOfflineReport;
    expect(report).toMatchObject({ ticksSimulated: 40, capped: true });
    expect(second.ctx.world.engine.tick).toBe(tick + 40);
  });
});

describe("WebSocket", () => {
  it("greets, answers pings and streams contract-valid events", async () => {
    const app = await setup();
    await app.app.listen({ host: "127.0.0.1", port: 0 });
    const address = app.app.server.address() as { port: number };
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    const events: ServerEvent[] = [];
    const waitFor = (predicate: (e: ServerEvent) => boolean) =>
      new Promise<ServerEvent>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout waiting for event")), 3000);
        const check = () => {
          const found = events.find(predicate);
          if (found) {
            clearTimeout(timer);
            resolve(found);
          } else setTimeout(check, 10);
        };
        check();
      });
    socket.on("message", (data) => {
      const parsed = ServerEventSchema.safeParse(JSON.parse(String(data)));
      if (!parsed.success) throw new Error(`invalid server event: ${String(data).slice(0, 200)}`);
      events.push(parsed.data);
    });
    await new Promise((resolve) => socket.once("open", resolve));

    await waitFor((e) => e.type === "simulation.state");
    expect(events.slice(0, 3).map((e) => e.type)).toEqual(["hello", "world.snapshot", "simulation.state"]);

    socket.send(JSON.stringify({ type: "ping", nonce: "n1" }));
    expect((await waitFor((e) => e.type === "pong")).payload).toEqual({ nonce: "n1" });

    socket.send(JSON.stringify({ type: "nonsense" }));
    await waitFor((e) => e.type === "error");

    await call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} });
    await waitFor((e) => e.type === "quest.completed");
    await waitFor((e) => e.type === "achievement.unlocked");
    await waitFor((e) => e.type === "player.updated");

    await call(app, "stepSimulation", { body: { ticks: 3 } });
    await waitFor((e) => e.type === "world.tick");

    // Unsubscribe from ticks: no more world.tick events.
    socket.send(JSON.stringify({ type: "subscribe", channels: ["player"] }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const ticksBefore = events.filter((e) => e.type === "world.tick").length;
    await call(app, "stepSimulation", { body: { ticks: 3 } });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(events.filter((e) => e.type === "world.tick").length).toBe(ticksBefore);

    socket.send(JSON.stringify({ type: "simulation.setSpeed", speed: 2 }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(app.ctx.world.simulationState().speed).toBe(2);
    socket.close();
  });
});

// Same guarantees against real PostgreSQL (runs only with TEST_DATABASE_URL).
const pgUrl = process.env.TEST_DATABASE_URL;
describe("WebSocket security", () => {
  it("allows CLI clients, listed and same-origin browsers only", () => {
    const allowed = ["http://localhost:5173"];
    expect(isOriginAllowed(undefined, "127.0.0.1:3001", allowed)).toBe(true);
    expect(isOriginAllowed("http://localhost:5173", "127.0.0.1:3001", allowed)).toBe(true);
    expect(isOriginAllowed("http://192.168.1.5:5173", "192.168.1.5:5173", allowed)).toBe(true);
    expect(isOriginAllowed("https://evil.example", "127.0.0.1:3001", allowed)).toBe(false);
    expect(isOriginAllowed("not a url", "127.0.0.1:3001", allowed)).toBe(false);
  });

  it("refuses the upgrade for foreign origins", async () => {
    const app = await setup();
    await app.app.listen({ host: "127.0.0.1", port: 0 });
    const { port } = app.app.server.address() as { port: number };
    const status = await new Promise<number>((resolve) => {
      const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: "https://evil.example" });
      socket.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
      socket.on("open", () => {
        socket.close();
        resolve(101);
      });
      socket.on("error", () => {});
    });
    expect(status).toBe(403);
  });

  it("drops message floods and hides internal error details", async () => {
    let now = 0;
    let handled = 0;
    const errors: unknown[] = [];
    const hub = new RealtimeHub(
      () => {
        handled++;
        if (handled === 1) throw new Error("secret stack detail");
      },
      (error) => errors.push(error),
      () => now,
    );
    const sent: string[] = [];
    const listeners: Record<string, (data?: unknown) => void> = {};
    const socket: HubSocket = {
      readyState: 1,
      send: (data) => sent.push(data),
      close: () => {},
      on: (event: string, listener: (data?: unknown) => void) => {
        listeners[event] = listener;
        return socket;
      },
    } as HubSocket;
    hub.attach(socket, []);
    for (let i = 0; i < 100; i++) listeners.message!(JSON.stringify({ type: "world.requestSnapshot" }));
    await new Promise((r) => setTimeout(r, 10));
    expect(handled).toBe(30);
    expect(errors).toHaveLength(1);
    expect(sent.join("")).not.toContain("secret");
    now = 1000;
    listeners.message!(JSON.stringify({ type: "world.requestSnapshot" }));
    await new Promise((r) => setTimeout(r, 10));
    expect(handled).toBe(31);
  });
});

describe.skipIf(!pgUrl)("PostgreSQL storage", () => {
  async function freshPostgres(): Promise<Storage> {
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: pgUrl });
    await client.connect();
    await client.query(
      'TRUNCATE "Player","Quest","QuestCompletion","ActivityEntry","RewardRule","WorldSnapshot","WorldGrant","NexusMessage","NexusMemory","Setting" RESTART IDENTITY CASCADE',
    );
    await client.end();
    return createStorage({ driver: "postgres", databaseUrl: pgUrl });
  }

  it("pays exactly once under concurrency and survives a restart", async () => {
    const app = await setup({ storage: await freshPostgres(), env: { STORAGE_DRIVER: "postgres", DATABASE_URL: pgUrl! } });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => call(app, "completeQuest", { params: { id: "q_daily_code" }, body: {} })),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    await call(app, "logActivity", { body: { type: "exercise", minutes: 30 } });
    const tick = app.ctx.world.engine.tick;
    await app.app.close();
    opened.splice(opened.indexOf(app.app), 1);

    const again = await setup({ storage: await createStorage({ driver: "postgres", databaseUrl: pgUrl }), clock: app.clock, env: { STORAGE_DRIVER: "postgres", DATABASE_URL: pgUrl! } });
    expect(again.ctx.world.engine.tick).toBe(tick);
    const player = (await call(again, "getPlayer")).json;
    expect(player.stats.questsCompleted).toBe(1);
    expect(player.totalXp).toBe(125 + 80);
    expect(again.ctx.world.engine.peek().lastGrantSeq).toBe(2);
  });
});
