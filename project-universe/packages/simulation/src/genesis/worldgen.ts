import {
  BIOME_CODES,
  INITIAL_NPC_COUNT,
  START_TICK,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type Biome,
  type BuildingType,
  type Vec2,
  type WorldMap,
  type WorldState,
} from "@universe/shared";
import { Rng } from "../random.js";
import { assignJobsAndHomes } from "./assignment.js";
import { createBuilding, checkPlacement, placementEfficiency } from "./buildings.js";
import { START_RESOURCES, START_TREASURY } from "./definitions.js";
import { biomeAt, distance, isLand } from "./map.js";
import { INITIAL_PROFESSIONS, createNpc, getRelationship, makeGoal, pickGoalKind, r2, uniqueNames } from "./npcs.js";

export const WORLD_SCHEMA_VERSION = 1 as const;

// ---------------------------------------------------------------------------
// Noise
// ---------------------------------------------------------------------------

function hash2(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function valueNoise(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const a = hash2(seed, x0, y0);
  const b = hash2(seed, x0 + 1, y0);
  const c = hash2(seed, x0, y0 + 1);
  const d = hash2(seed, x0 + 1, y0 + 1);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

function fractalNoise(seed: number, x: number, y: number, octaves: number, scale: number): number {
  let amplitude = 1;
  let frequency = 1 / scale;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * valueNoise(seed + i * 1013, x * frequency, y * frequency);
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------

function classify(elevation: number, moisture: number): Biome {
  if (elevation < 0.3) return "deepWater";
  if (elevation < 0.38) return "water";
  if (elevation < 0.42) return "beach";
  if (elevation > 0.8) return "mountain";
  if (elevation > 0.71) return "hills";
  return moisture > 0.52 ? "forest" : "grassland";
}

function buildMap(rng: Rng, width: number, height: number): WorldMap {
  const elevationSeed = rng.int(1, 2 ** 30);
  const moistureSeed = rng.int(1, 2 ** 30);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const maxR = Math.min(width, height) / 2;
  let tiles = "";
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - cx, y - cy) / maxR; // 0 center .. ~1.4 corner
      const falloff = 1 - Math.pow(Math.min(1, d / 0.92), 2);
      const n = fractalNoise(elevationSeed, x, y, 4, 12);
      const elevation = n * 0.5 + falloff * 0.5 - 0.02;
      const moisture = fractalNoise(moistureSeed, x, y, 3, 10);
      tiles += BIOME_CODES[classify(elevation, moisture)];
    }
  }
  return { width, height, tiles };
}

function mapQuality(map: WorldMap): { land: number; forest: number; rocky: number; grass: number } {
  let land = 0;
  let forest = 0;
  let rocky = 0;
  let grass = 0;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const b = biomeAt(map, x, y);
      if (isLand(b)) land++;
      if (b === "forest") forest++;
      if (b === "hills" || b === "mountain") rocky++;
      if (b === "grassland") grass++;
    }
  }
  return { land: land / (map.width * map.height), forest, rocky, grass };
}

/** Generates a playable island: retries until there is enough land, forest, rock and grassland. */
export function generateMap(seed: string, width = WORLD_WIDTH, height = WORLD_HEIGHT): WorldMap {
  let fallback: WorldMap | null = null;
  for (let attempt = 0; attempt < 50; attempt++) {
    const rng = Rng.fromSeed(attempt === 0 ? `${seed}:map` : `${seed}:map#${attempt}`);
    const map = buildMap(rng, width, height);
    const q = mapQuality(map);
    fallback ??= map;
    if (q.land >= 0.3 && q.forest >= 40 && q.rocky >= 15 && q.grass >= 60) return map;
  }
  return fallback!;
}

/** Grassland tile closest to the centroid of all land tiles. */
function findTownCenter(map: WorldMap): Vec2 {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (isLand(biomeAt(map, x, y))) {
        sx += x;
        sy += y;
        n++;
      }
    }
  }
  const centroid = { x: Math.round(sx / Math.max(1, n)), y: Math.round(sy / Math.max(1, n)) };
  let best: Vec2 = centroid;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (biomeAt(map, x, y) !== "grassland") continue;
      const d = Math.hypot(x - centroid.x, y - centroid.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------

export interface CreateWorldOptions {
  id: string;
  name: string;
  seed: string;
}

/** Creates a new world: island, starting settlement (8 buildings) and 20 NPCs. Deterministic. */
export function createWorld(options: CreateWorldOptions): WorldState {
  const map = generateMap(options.seed);
  const rng = Rng.fromSeed(`${options.seed}:world`);
  const tick = START_TICK;
  const center = findTownCenter(map);

  const state: WorldState = {
    schemaVersion: WORLD_SCHEMA_VERSION,
    id: options.id,
    name: options.name,
    seed: options.seed,
    tick,
    rng: [0, 0, 0, 0],
    map,
    resources: { ...START_RESOURCES },
    buildings: [],
    npcs: [],
    weather: { current: "sunny", temperature: 14, sinceTick: tick, nextChangeTick: tick + 36 },
    activeEvents: [],
    log: [],
    research: { activeTechId: null, progress: {}, unlocked: [] },
    economy: { prices: { food: 1, wood: 1, stone: 1.5, research: 2 }, treasury: START_TREASURY, lastUpdatedDay: 0 },
    stats: {
      producedTotal: { food: 0, wood: 0, stone: 0, research: 0 },
      consumedTotal: { food: 0, wood: 0, stone: 0, research: 0 },
      producedToday: { food: 0, wood: 0, stone: 0, research: 0 },
      consumedToday: { food: 0, wood: 0, stone: 0, research: 0 },
      producedLastDay: { food: 0, wood: 0, stone: 0, research: 0 },
      receivedFromPlayer: { food: 0, wood: 0, stone: 0, research: 0 },
    },
    lastGrantSeq: 0,
    counters: { building: 0, event: 0, log: 0, goal: 0 },
    sim: { speed: 1, paused: false },
  };

  // Starting settlement: best-efficiency spot near the center for each building.
  const plan: BuildingType[] = ["house", "farm", "lumberCamp", "quarry", "library", "house", "house", "house"];
  for (const type of plan) {
    let best: { x: number; y: number; score: number } | null = null;
    for (let y = center.y - 7; y <= center.y + 7; y++) {
      for (let x = center.x - 7; x <= center.x + 7; x++) {
        if (checkPlacement(state, type, x, y) !== null) continue;
        // Keep a free tile between buildings for readability.
        if (state.buildings.some((b) => distance(b, { x, y }) < 2)) continue;
        const efficiency = placementEfficiency(state, type, x, y);
        const score = efficiency * 10 - distance(center, { x, y }) * (type === "house" ? 1.5 : 0.6);
        if (!best || score > best.score) best = { x, y, score };
      }
    }
    if (!best) continue;
    state.counters.building += 1;
    state.buildings.push(
      createBuilding(
        `b_${state.counters.building}`,
        type,
        best.x,
        best.y,
        tick,
        placementEfficiency(state, type, best.x, best.y),
        true,
      ),
    );
  }

  // NPCs
  const names = uniqueNames(rng, INITIAL_NPC_COUNT);
  const professions = rng.shuffle([...INITIAL_PROFESSIONS]);
  const houses = state.buildings.filter((b) => b.type === "house");
  for (let i = 0; i < INITIAL_NPC_COUNT; i++) {
    const house = houses.find((h) => h.residentIds.length < 4) ?? null;
    const npc = createNpc(
      rng,
      {
        id: `npc_${i + 1}`,
        name: names[i]!,
        profession: professions[i]!,
        position: house ? { x: house.x, y: house.y } : { ...center },
        homeId: house?.id ?? null,
      },
      tick,
    );
    house?.residentIds.push(npc.id);
    state.npcs.push(npc);
  }

  // Initial acquaintances and goals.
  for (const npc of state.npcs) {
    const others = rng.shuffle(state.npcs.filter((o) => o.id !== npc.id)).slice(0, 3);
    for (const other of others) {
      const rel = getRelationship(npc, other.id);
      rel.affinity = Math.max(rel.affinity, rng.int(0, 30));
      rel.familiarity = Math.max(rel.familiarity, rng.int(10, 40));
      const back = getRelationship(other, npc.id);
      back.affinity = Math.max(back.affinity, r2(rel.affinity * 0.8));
      back.familiarity = Math.max(back.familiarity, rel.familiarity);
    }
  }
  for (const npc of state.npcs) {
    state.counters.goal += 1;
    npc.goals.push(makeGoal(`g_${state.counters.goal}`, pickGoalKind(rng, npc), npc));
  }

  assignJobsAndHomes(state);
  state.rng = rng.getState();
  return state;
}
