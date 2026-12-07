import { describe, expect, it } from "vitest";
import {
  DailySummarySchema,
  NexusActionSchema,
  QuestDraftSchema,
  type NexusMemory,
  type PlayerState,
  type WorldState,
} from "@universe/shared";
import {
  WorldEngine,
  createPlayer,
  defaultQuests,
  questRewardViolations,
  toQuestView,
} from "@universe/simulation";
import {
  CallBudget,
  DEFAULT_PERMISSIONS,
  DEFAULT_PERSONALITY,
  Nexus,
  NpcThinker,
  OllamaProvider,
  ProviderError,
  buildDailySummary,
  createProviders,
  detectIntent,
  generateQuestDrafts,
  normalizePermissions,
  respondWithRules,
  toMainClause,
  type AiProvider,
  type NexusContext,
  type PermissionLevels,
} from "./index.js";

const NOW = new Date("2026-12-07T18:00:00.000Z");
const TZ = "Europe/Berlin";

function world(): WorldState {
  const engine = WorldEngine.create({ id: "main", name: "Aurora", seed: "nexus-test" });
  engine.step(30);
  return engine.snapshot();
}

function context(overrides: Partial<NexusContext> = {}): NexusContext {
  const player = createPlayer({ id: "local", name: "Alex", timezone: TZ, now: NOW });
  return {
    now: NOW,
    timeZone: TZ,
    personality: DEFAULT_PERSONALITY,
    permissions: { ...DEFAULT_PERMISSIONS },
    player,
    quests: defaultQuests(NOW).map((q) => toQuestView(q, [], NOW, TZ)),
    completions: [],
    activities: [],
    memories: [],
    world: world(),
    ...overrides,
  };
}

class FakeProvider implements AiProvider {
  readonly label = "Fake";
  readonly costs = "free" as const;
  readonly model = "fake";
  calls = 0;
  constructor(
    readonly id: "ollama" | "openai",
    readonly local: boolean,
    private readonly behaviour: "ok" | "fail" = "ok",
  ) {}
  isEnabled() {
    return true;
  }
  async generate() {
    this.calls++;
    if (this.behaviour === "fail") throw new ProviderError(this.id, "down");
    return "Antwort vom Modell";
  }
  async probe() {
    return true;
  }
}

describe("intent detection", () => {
  const npcs = [{ id: "npc_1", name: "Mara" }];
  it.each([
    ["Hallo", "greeting"],
    ["Wie ist mein Status?", "status"],
    ["Welche Quests habe ich?", "quests"],
    ["Schlag mir eine Quest vor", "suggest_quest"],
    ["Wie war mein Tag?", "daily_summary"],
    ["Wie geht es der Insel?", "world_status"],
    ["Wie ist das Wetter?", "weather"],
    ["Wie geht es Mara?", "npc_info"],
    ["Wer lebt auf der Insel?", "npcs_list"],
    ["Merke dir, dass ich morgens am besten lerne", "remember"],
    ["Was weißt du über mich?", "recall"],
    ["Vergiss, dass ich Kaffee mag", "forget"],
    ["Forschung", "research"],
    ["Was wird gebaut? Gebäude bitte", "buildings"],
    ["Ich brauche eine Pause", "pause"],
    ["Ich habe keine Lust mehr", "motivation"],
    ["Danke!", "thanks"],
    ["Hilfe", "help"],
    ["Blubb", "unknown"],
  ])("%s → %s", (text, intent) => {
    expect(detectIntent(text, npcs).intent).toBe(intent);
  });

  it("extracts the memory text and converts subordinate clauses", () => {
    expect(detectIntent("Merke dir, dass ich morgens am besten lerne", []).argument).toBe("dass ich morgens am besten lerne");
    expect(toMainClause("dass ich morgens am besten lerne")).toBe("Ich lerne morgens am besten");
    expect(toMainClause("dass mein Lieblingsessen Pizza ist")).toBe("Mein Lieblingsessen ist Pizza");
    expect(toMainClause("Ich trinke keinen Kaffee.")).toBe("Ich trinke keinen Kaffee");
  });
});

describe("rule-based Nexus", () => {
  it("answers status, quests and world questions with valid actions", () => {
    const ctx = context();
    for (const text of ["Wie ist mein Status?", "Welche Quests habe ich?", "Wie geht es der Insel?", "Wie ist das Wetter?", "Forschung", "Gebäude", "Wer lebt auf der Insel?"]) {
      const reply = respondWithRules(ctx, text);
      expect(reply.text.length).toBeGreaterThan(10);
      expect(reply.provider).toBe("rules");
      for (const action of reply.actions) expect(NexusActionSchema.safeParse(action).success).toBe(true);
    }
    expect(respondWithRules(ctx, "Welche Quests habe ich?").text).toContain("5 von 5 Quests sind offen");
  });

  it("knows NPCs by name", () => {
    const ctx = context();
    const npc = ctx.world!.npcs[0]!;
    const reply = respondWithRules(ctx, `Wie geht es ${npc.name}?`);
    expect(reply.intent).toBe("npc_info");
    expect(reply.text).toContain(npc.name);
  });

  it("is deterministic for the same input", () => {
    const ctx = context({ personality: { ...DEFAULT_PERSONALITY, humor: 1, encouragement: 0.5 } });
    expect(respondWithRules(ctx, "Hallo").text).toBe(respondWithRules(ctx, "Hallo").text);
  });

  it("respects verbosity and emoji settings", () => {
    const short = respondWithRules(context({ personality: { ...DEFAULT_PERSONALITY, verbosity: "short" } }), "Status");
    const detailed = respondWithRules(context({ personality: { ...DEFAULT_PERSONALITY, verbosity: "detailed", useEmoji: true } }), "Status");
    expect(short.text.split("\n")).toHaveLength(1);
    expect(detailed.text.split("\n").length).toBeGreaterThan(3);
    expect(detailed.text.startsWith("📊")).toBe(true);
  });

  it("stores, recalls and forgets memories via effects", () => {
    const stored = respondWithRules(context(), "Merke dir, dass ich morgens am besten lerne");
    expect(stored.effects).toEqual([
      { type: "storeMemory", memory: { kind: "note", content: "Ich lerne morgens am besten", importance: 0.6 } },
    ]);
    const memory: NexusMemory = {
      id: "mem_1",
      kind: "preference",
      content: "Ich mag grünen Tee",
      source: "user",
      importance: 0.6,
      createdAt: NOW.toISOString(),
    };
    const ctx = context({ memories: [memory] });
    expect(respondWithRules(ctx, "Was weißt du über mich?").text).toContain("grünen Tee");
    expect(respondWithRules(ctx, "Was weißt du über Tee?").text).toContain("grünen Tee");
    expect(respondWithRules(ctx, "Vergiss, dass ich Tee mag").effects).toEqual([{ type: "deleteMemory", memoryId: "mem_1" }]);
    expect(respondWithRules(ctx, "Vergiss alles").effects).toEqual([]);
  });

  it("learns passively from statements", () => {
    const reply = respondWithRules(context(), "Ich mag Schach.");
    expect(reply.effects).toEqual([{ type: "storeMemory", memory: { kind: "preference", content: "Ich mag Schach", importance: 0.5 } }]);
  });

  it("enforces permissions (ask → approval button, deny → refusal, no effects)", () => {
    const ask: PermissionLevels = { ...DEFAULT_PERMISSIONS, "memory.write": "ask", "world.read": "deny" };
    const ctx = context({ permissions: ask });
    const remember = respondWithRules(ctx, "Merke dir: Ich trinke keinen Kaffee");
    expect(remember.effects).toEqual([]);
    expect(remember.actions).toContainEqual({ type: "permissionRequired", label: "Erlauben", payload: { scope: "memory.write" } });
    const world = respondWithRules(ctx, "Wie geht es der Insel?");
    expect(world.text).toContain("gesperrt");
    expect(respondWithRules(ctx, "Ich mag Schach.").effects).toEqual([]);
  });

  it("suggests valid quest drafts referenced by actions", () => {
    const reply = respondWithRules(context(), "Schlag mir eine Quest vor");
    expect(reply.suggestions.length).toBeGreaterThan(0);
    for (const draft of reply.suggestions) expect(QuestDraftSchema.safeParse(draft).success).toBe(true);
    expect(reply.actions.filter((a) => a.type === "questSuggested")).toHaveLength(reply.suggestions.length);
  });
});

describe("dynamic quest generator", () => {
  function player(mutate: (p: PlayerState) => void = () => {}): PlayerState {
    const p = createPlayer({ id: "local", name: "Alex", timezone: TZ, now: NOW });
    mutate(p);
    return p;
  }

  it("targets the weakest attribute and avoids duplicates", () => {
    const p = player((pl) => {
      for (const attr of Object.values(pl.attributes)) attr.xp = 500;
      pl.attributes.communication.xp = 0;
    });
    const drafts = generateQuestDrafts({ now: NOW, timeZone: TZ, player: p, quests: [], world: null, count: 3 });
    expect(drafts.some((d) => d.category === "social" && d.reason.includes("Kommunikation"))).toBe(true);
    expect(new Set(drafts.map((d) => d.title)).size).toBe(drafts.length);
    // Deterministic for the same day.
    expect(generateQuestDrafts({ now: NOW, timeZone: TZ, player: p, quests: [], world: null, count: 3 })).toEqual(drafts);
  });

  it("reacts to world needs with resource bonuses", () => {
    const w = world();
    w.resources.food = 5;
    w.npcs[0]!.homeId = null;
    const drafts = generateQuestDrafts({ now: NOW, timeZone: TZ, player: player(), quests: [], world: w, count: 5 });
    expect(drafts.some((d) => (d.reward.resources.food ?? 0) >= 40)).toBe(true);
    for (const draft of drafts) {
      expect(draft.recurrence).toBe("once");
      expect(draft.expiresAt).not.toBeNull();
    }
  });

  it("keeps every suggestion within the limits for client-supplied rewards", () => {
    // Accepting a suggestion posts its reward to POST /quests, which enforces these limits.
    const worlds = [null, world(), (() => { const w = world(); w.resources.food = 0; w.resources.wood = 0; w.npcs[0]!.homeId = null; return w; })()];
    for (const w of worlds) {
      for (let day = 0; day < 20; day++) {
        const now = new Date(NOW.getTime() + day * 86_400_000);
        for (const draft of generateQuestDrafts({ now, timeZone: TZ, player: player(), quests: [], world: w, count: 5 })) {
          expect(questRewardViolations(draft.reward, draft.difficulty)).toEqual([]);
        }
      }
    }
  });

  it("only suggests gentle quests during a pause", () => {
    const p = player((pl) => {
      pl.pause.active = true;
      pl.pause.since = NOW.toISOString();
    });
    const drafts = generateQuestDrafts({ now: NOW, timeZone: TZ, player: p, quests: [], world: world(), count: 3 });
    expect(drafts).toHaveLength(1);
    expect(drafts[0]!.difficulty).toBe("easy");
  });
});

describe("daily summary", () => {
  it("aggregates the day and validates against the contract", () => {
    const ctx = context();
    const summary = buildDailySummary({
      dayKey: "2026-12-07",
      now: NOW,
      timeZone: TZ,
      player: ctx.player,
      quests: ctx.quests,
      completions: [
        {
          id: "c1",
          questId: "q_daily_code",
          playerId: "local",
          periodKey: "D:2026-12-07",
          idempotencyKey: null,
          reward: { xp: 100, currency: 10, attributes: { programming: 20 }, resources: { research: 25 }, items: [] },
          completedAt: "2026-12-07T10:00:00.000Z",
        },
        {
          id: "c0",
          questId: "q_daily_read",
          playerId: "local",
          periodKey: "D:2026-12-06",
          idempotencyKey: null,
          reward: { xp: 50, currency: 5, attributes: {}, resources: {}, items: [] },
          completedAt: "2026-12-06T10:00:00.000Z",
        },
      ],
      activities: [
        {
          id: "a1",
          playerId: "local",
          type: "reading",
          minutes: 20,
          count: null,
          note: null,
          reward: { xp: 50, currency: 5, attributes: { knowledge: 10 }, resources: { research: 5 }, items: [] },
          idempotencyKey: null,
          dayKey: "2026-12-07",
          createdAt: "2026-12-07T12:00:00.000Z",
        },
      ],
      world: ctx.world!,
      suggestions: [],
      personality: DEFAULT_PERSONALITY,
    });
    expect(DailySummarySchema.safeParse(summary).success).toBe(true);
    expect(summary.xpGained).toBe(150);
    expect(summary.resourcesContributed).toEqual({ research: 30 });
    expect(summary.questsCompleted).toEqual([{ questId: "q_daily_code", title: "30 Minuten programmieren" }]);
    expect(summary.text).toContain("150 XP");
  });
});

describe("providers and LLM fallback", () => {
  it("never activates the paid provider without an API key", () => {
    const registry = createProviders({
      AI_PROVIDER: "openai",
      OLLAMA_URL: "http://localhost:11434",
      OLLAMA_MODEL: "llama3.2",
      OPENAI_BASE_URL: "https://api.openai.com/v1",
      OPENAI_MODEL: "gpt-4o-mini",
    });
    expect(registry.active.id).toBe("rules");
    expect(registry.all.find((p) => p.id === "openai")?.isEnabled()).toBe(false);
  });

  it("talks to Ollama via /api/chat", async () => {
    const requests: string[] = [];
    const provider = new OllamaProvider("http://ollama:11434/", "llama3.2", async (url, init) => {
      requests.push(`${init?.method ?? "GET"} ${url}`);
      return new Response(JSON.stringify({ message: { content: " Hallo! " } }), { status: 200 });
    });
    expect(await provider.generate([{ role: "user", content: "Hi" }])).toBe("Hallo!");
    expect(requests).toEqual(["POST http://ollama:11434/api/chat"]);
  });

  it("uses the LLM only for open conversation and only when allowed", async () => {
    const local = new FakeProvider("ollama", true);
    const nexus = new Nexus({ provider: local });
    const llm = await nexus.chat(context(), "Erzähl mir etwas über Sterne");
    expect(llm.provider).toBe("ollama");
    expect(llm.text).toBe("Antwort vom Modell");
    // Facts stay rule-based.
    expect((await nexus.chat(context(), "Wie ist mein Status?")).provider).toBe("rules");
    expect(local.calls).toBe(1);

    const remote = new FakeProvider("openai", false);
    const denied = await new Nexus({ provider: remote }).chat(context(), "Erzähl mir etwas über Sterne");
    expect(denied.provider).toBe("rules");
    expect(remote.calls).toBe(0);
  });

  it("falls back to rules when the provider fails", async () => {
    const reply = await new Nexus({ provider: new FakeProvider("ollama", true, "fail") }).chat(context(), "Erzähl mir etwas");
    expect(reply.provider).toBe("rules");
    expect(reply.text).toContain("nicht verstanden");
  });

  it("normalizes stored permissions", () => {
    expect(normalizePermissions({ "ai.remote": "allow", "external.web": "bogus" })).toEqual({
      ...DEFAULT_PERMISSIONS,
      "ai.remote": "allow",
    });
    expect(normalizePermissions(null)).toEqual(DEFAULT_PERMISSIONS);
  });
});

describe("NPC thoughts", () => {
  it("are rule-based by default and LLM-based only within the hourly budget", async () => {
    const w = world();
    const rulesOnly = new NpcThinker({ provider: new FakeProvider("ollama", true), permissions: () => DEFAULT_PERMISSIONS, maxCallsPerHour: 0 });
    const thought = await rulesOnly.think(w.npcs[0]!, w);
    expect(thought.source).toBe("rules");
    expect(thought.text.length).toBeGreaterThan(3);

    const provider = new FakeProvider("ollama", true);
    const thinker = new NpcThinker({ provider, permissions: () => DEFAULT_PERMISSIONS, maxCallsPerHour: 1 });
    expect((await thinker.think(w.npcs[0]!, w)).source).toBe("llm");
    expect((await thinker.think(w.npcs[0]!, w)).source).toBe("llm"); // cached, no new call
    expect((await thinker.think(w.npcs[1]!, w)).source).toBe("rules"); // budget exhausted
    expect(provider.calls).toBe(1);
  });

  it("budget window slides after one hour", () => {
    let now = 0;
    const budget = new CallBudget(2, () => now);
    expect(budget.tryConsume()).toBe(true);
    expect(budget.tryConsume()).toBe(true);
    expect(budget.tryConsume()).toBe(false);
    now = 3_600_001;
    expect(budget.remaining).toBe(2);
    expect(budget.tryConsume()).toBe(true);
  });
});
