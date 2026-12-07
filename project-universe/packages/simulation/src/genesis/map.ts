import { BIOME_CODES, BIOMES, type Biome, type Vec2, type WorldMap } from "@universe/shared";
import { BIOME_INFO } from "./definitions.js";

const CODE_TO_BIOME = new Map<string, Biome>(BIOMES.map((b) => [BIOME_CODES[b], b]));

export function biomeAt(map: WorldMap, x: number, y: number): Biome | null {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
  return CODE_TO_BIOME.get(map.tiles[y * map.width + x] ?? "") ?? null;
}

export function isWalkable(map: WorldMap, x: number, y: number): boolean {
  const biome = biomeAt(map, x, y);
  return biome !== null && BIOME_INFO[biome].walkable;
}

export function isLand(biome: Biome | null): boolean {
  return biome !== null && biome !== "water" && biome !== "deepWater";
}

/** Chebyshev distance (diagonal moves cost 1). */
export function distance(a: Vec2, b: Vec2): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function countBiomesAround(map: WorldMap, x: number, y: number, radius: number, biomes: readonly Biome[]): number {
  let count = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx === 0 && dy === 0) continue;
      const b = biomeAt(map, x + dx, y + dy);
      if (b && biomes.includes(b)) count++;
    }
  }
  return count;
}

const DIRECTIONS: readonly Vec2[] = [
  { x: 1, y: 1 },
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * One greedy step from `from` towards `to` over walkable tiles (deterministic order).
 * Returns `null` when no step reduces the distance (target reached or blocked).
 */
export function stepTowards(map: WorldMap, from: Vec2, to: Vec2): Vec2 | null {
  const current = distance(from, to);
  if (current === 0) return null;
  let best: Vec2 | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const d of DIRECTIONS) {
    const next = { x: from.x + d.x, y: from.y + d.y };
    if (!isWalkable(map, next.x, next.y)) continue;
    const dist = distance(next, to);
    if (dist >= current) continue;
    const score = dist * 100 + Math.abs(next.x - to.x) + Math.abs(next.y - to.y);
    if (score < bestScore) {
      bestScore = score;
      best = next;
    }
  }
  return best;
}

/** Nearest walkable tile to `target` (spiral search), used to keep targets reachable. */
export function nearestWalkable(map: WorldMap, target: Vec2, maxRadius = 6): Vec2 | null {
  if (isWalkable(map, target.x, target.y)) return { ...target };
  for (let r = 1; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (isWalkable(map, target.x + dx, target.y + dy)) return { x: target.x + dx, y: target.y + dy };
      }
    }
  }
  return null;
}
