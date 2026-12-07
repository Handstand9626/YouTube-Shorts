import { describe, expect, it } from "vitest";
import {
  INITIAL_NPC_COUNT,
  TICKS_PER_DAY,
  WorldStateSchema,
  WorldTickPayloadSchema,
  WorldViewSchema,
  type SimulationState,
} from "@universe/shared";
import { Rng } from "../random.js";
import { gameTimeOf } from "../time.js";
import { CommandError, WorldEngine } from "./engine.js";
import { biomeAt, isLand } from "./map.js";
import { toWorldTickPayload, toWorldView } from "./views.js";
import { createWorld, generateMap } from "./worldgen.js";

const SEED = "test-seed-42";
const SIM: SimulationState = {
  tick: 0,
  speed: 1,
  paused: false,
  tickIntervalMs: 1000,
  lastSavedAt: null,
  lastSavedTick: null,
  lastOfflineReport: null,
};

const newEngine = (seed = SEED) => WorldEngine.create({ id: "main", name: "Testinsel", seed });

describe("rng", () => {
  it("is deterministic and resumable from its state", () => {
    const a = Rng.fromSeed("x");
    const values = [a.next(), a.next()];
    const b = Rng.fromSeed("x");
    expect([b.next(), b.next()]).toEqual(values);
    const c = new Rng(a.getState());
    expect(c.next()).toBe(a.next());
  });
});

describe("world generation", () => {
  it("creates the same island for the same seed", () => {
    expect(generateMap(SEED)).toEqual(generateMap(SEED));
    expect(generateMap(SEED).tiles).not.toEqual(generateMap("other").tiles);
  });

  it("creates a valid world with 20 NPCs, 8 buildings and a water border", () => {
    const world = createWorld({ id: "main", name: "Testinsel", seed: SEED });
    expect(() => WorldStateSchema.parse(world)).not.toThrow();
    expect(world.npcs).toHaveLength(INITIAL_NPC_COUNT);
    expect(world.buildings.map((b) => b.type).sort()).toEqual(
      ["farm", "house", "house", "house", "house", "library", "lumberCamp", "quarry"].sort(),
    );
    expect(new Set(world.npcs.map((n) => n.name)).size).toBe(INITIAL_NPC_COUNT);
    // corners are water
    expect(isLand(biomeAt(world.map, 0, 0))).toBe(false);
    // 16 housed, 4 homeless (incentive to build)
    expect(world.npcs.filter((n) => n.homeId === null)).toHaveLength(4);
    // jobs assigned (4 farm + 3 lumber + 3 quarry + 2 library)
    expect(world.npcs.filter((n) => n.workplaceId !== null)).toHaveLength(12);
    for (const npc of world.npcs) expect(isLand(biomeAt(world.map, npc.position.x, npc.position.y))).toBe(true);
  });
});

describe("world engine", () => {
  it("is deterministic: same seed + same ticks = identical state", () => {
    const a = newEngine();
    const b = newEngine();
    a.step(500);
    b.step(500);
    expect(a.snapshot()).toEqual(b.snapshot());
  });

  it("save/load continues exactly like an uninterrupted run", () => {
    const continuous = newEngine();
    continuous.step(300);
    const saved = JSON.parse(JSON.stringify(continuous.snapshot()));
    continuous.step(300);

    const restored = new WorldEngine(WorldStateSchema.parse(saved));
    restored.step(300);
    expect(restored.snapshot()).toEqual(continuous.snapshot());
  });

  it("runs 10 in-game days with a living, consistent settlement", () => {
    const engine = newEngine();
    engine.step(10 * TICKS_PER_DAY);
    const state = engine.snapshot();
    expect(() => WorldStateSchema.parse(state)).not.toThrow();
    expect(state.stats.producedTotal.food).toBeGreaterThan(100);
    expect(state.stats.producedTotal.wood).toBeGreaterThan(50);
    expect(state.stats.producedTotal.stone).toBeGreaterThan(30);
    expect(state.stats.producedTotal.research).toBeGreaterThan(5);
    const meals = state.npcs.reduce((sum, n) => sum + n.stats.mealsEaten, 0);
    expect(meals).toBeGreaterThan(INITIAL_NPC_COUNT * 10);
    expect(state.npcs.every((n) => n.needs.hunger > 0)).toBe(true);
    expect(state.npcs.some((n) => n.stats.conversations > 0)).toBe(true);
    expect(state.log.length).toBeGreaterThan(0);
    for (const npc of state.npcs) expect(isLand(biomeAt(state.map, npc.position.x, npc.position.y))).toBe(true);
  });

  it("NPCs follow a daily routine: asleep at night, working during the day", () => {
    const engine = newEngine();
    // advance to day 2, 03:00
    engine.step(2 * TICKS_PER_DAY + 3 * 6 - engine.tick);
    const night = engine.peek().npcs.filter((n) => n.action.type === "sleep").length;
    // advance to 10:00
    engine.step(7 * 6);
    const day = engine.peek().npcs.filter((n) => ["work", "build", "forage"].includes(n.action.type)).length;
    expect(gameTimeOf(engine.tick).hour).toBe(10);
    expect(night).toBeGreaterThanOrEqual(15);
    expect(day).toBeGreaterThanOrEqual(10);
  });

  it("hungry NPC decides to eat", () => {
    const engine = newEngine();
    const state = engine.snapshot();
    state.npcs[0]!.needs.hunger = 5;
    const e2 = new WorldEngine(state);
    e2.step(1);
    expect(e2.peek().npcs[0]!.action.type).toBe("eat");
  });

  it("places, builds and completes a house; homeless NPCs move in", () => {
    const engine = newEngine();
    const [spot] = engine.placementCandidates("house");
    expect(spot).toBeDefined();
    const woodBefore = engine.peek().resources.wood;
    const building = engine.placeBuilding("house", spot!.x, spot!.y);
    expect(building.status).toBe("construction");
    expect(engine.peek().resources.wood).toBe(woodBefore - 30);
    const events = engine.step(3 * TICKS_PER_DAY);
    expect(events.some((e) => e.type === "building.completed" && e.building.id === building.id)).toBe(true);
    const state = engine.peek();
    expect(state.buildings.find((b) => b.id === building.id)!.residentIds).toHaveLength(4);
    expect(state.npcs.filter((n) => n.homeId === null)).toHaveLength(0);
  });

  it("rejects invalid placements and missing resources", () => {
    const engine = newEngine();
    expect(() => engine.placeBuilding("farm", 0, 0)).toThrow(CommandError);
    const existing = engine.peek().buildings[0]!;
    expect(() => engine.placeBuilding("house", existing.x, existing.y)).toThrow(/bebaut/);
    const state = engine.snapshot();
    state.resources.wood = 0;
    const poor = new WorldEngine(state);
    const [spot] = poor.placementCandidates("library");
    try {
      poor.placeBuilding("library", spot!.x, spot!.y);
      expect.fail("should throw");
    } catch (error) {
      expect((error as CommandError).code).toBe("INSUFFICIENT_RESOURCES");
    }
  });

  it("applies world grants exactly once and NPCs remember them", () => {
    const engine = newEngine();
    const before = engine.peek().resources.research;
    expect(engine.applyGrant({ seq: 1, resources: { research: 25 }, fromName: "Alex" })).toBe(true);
    expect(engine.applyGrant({ seq: 1, resources: { research: 25 }, fromName: "Alex" })).toBe(false);
    const state = engine.peek();
    expect(state.resources.research).toBe(before + 25);
    expect(state.lastGrantSeq).toBe(1);
    expect(state.npcs.some((n) => n.memories.some((m) => m.kind === "player" && m.text.includes("Alex")))).toBe(true);
    expect(state.activeEvents.some((e) => e.type === "playerGift")).toBe(true);
  });

  it("research consumes points and unlocks technologies", () => {
    const engine = newEngine();
    engine.setResearch("cropRotation");
    engine.applyGrant({ seq: 1, resources: { research: 100 }, fromName: "Alex" });
    const events = engine.step(200);
    expect(events.some((e) => e.type === "research.completed" && e.techId === "cropRotation")).toBe(true);
    expect(engine.peek().research.unlocked).toContain("cropRotation");
    expect(() => engine.setResearch("cropRotation")).toThrow(CommandError);
  });

  it("produces contract-valid views and tick payloads", () => {
    const engine = newEngine();
    engine.step(50);
    expect(() => WorldViewSchema.parse(toWorldView(engine.peek(), { ...SIM, tick: engine.tick }))).not.toThrow();
    expect(() => WorldTickPayloadSchema.parse(toWorldTickPayload(engine.peek(), engine.drainChangedBuildings()))).not.toThrow();
  });

  it("survives a full in-game year (seasons, winter heating, events)", () => {
    const engine = newEngine("year-run");
    const events = engine.step(28 * TICKS_PER_DAY);
    const state = engine.snapshot();
    expect(() => WorldStateSchema.parse(state)).not.toThrow();
    expect(events.filter((e) => e.type === "season.changed")).toHaveLength(4);
    expect(state.npcs).toHaveLength(INITIAL_NPC_COUNT);
    expect(state.npcs.every((n) => n.age >= 18)).toBe(true);
  });
});
