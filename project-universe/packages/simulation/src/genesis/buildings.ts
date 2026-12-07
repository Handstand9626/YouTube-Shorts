import type { Building, BuildingType, PlacementCandidate, WorldState } from "@universe/shared";
import { BUILDING_DEFINITIONS, MAX_BUILD_DISTANCE } from "./definitions.js";
import { biomeAt, countBiomesAround, distance } from "./map.js";

export type PlacementError =
  | { code: "INVALID_PLACEMENT"; message: string }
  | { code: "INSUFFICIENT_RESOURCES"; message: string; missing: Partial<Record<string, number>> };

/** Terrain efficiency 0.25..1.25 from matching biomes within radius 3. */
export function placementEfficiency(state: Pick<WorldState, "map">, type: BuildingType, x: number, y: number): number {
  const def = BUILDING_DEFINITIONS[type];
  if (def.nearbyBiomes.length === 0) return 1;
  const count = countBiomesAround(state.map, x, y, 3, def.nearbyBiomes);
  return Math.round(Math.min(1.25, Math.max(0.25, 0.25 + count / 12)) * 100) / 100;
}

/** Checks terrain, occupancy and distance to the settlement (not resources). */
export function checkPlacement(
  state: Pick<WorldState, "map" | "buildings">,
  type: BuildingType,
  x: number,
  y: number,
): PlacementError | null {
  const def = BUILDING_DEFINITIONS[type];
  const biome = biomeAt(state.map, x, y);
  if (biome === null) return { code: "INVALID_PLACEMENT", message: "Position liegt außerhalb der Karte." };
  if (!def.allowedBiomes.includes(biome)) {
    return { code: "INVALID_PLACEMENT", message: `${def.name} kann nicht auf diesem Gelände (${biome}) gebaut werden.` };
  }
  if (state.buildings.some((b) => b.x === x && b.y === y)) {
    return { code: "INVALID_PLACEMENT", message: "Das Feld ist bereits bebaut." };
  }
  if (state.buildings.length > 0 && !state.buildings.some((b) => distance(b, { x, y }) <= MAX_BUILD_DISTANCE)) {
    return {
      code: "INVALID_PLACEMENT",
      message: `Zu weit von der Siedlung entfernt (max. ${MAX_BUILD_DISTANCE} Felder).`,
    };
  }
  return null;
}

export function placementCandidates(
  state: Pick<WorldState, "map" | "buildings">,
  type: BuildingType,
): PlacementCandidate[] {
  const result: PlacementCandidate[] = [];
  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      if (checkPlacement(state, type, x, y) === null) {
        result.push({ x, y, efficiency: placementEfficiency(state, type, x, y) });
      }
    }
  }
  return result;
}

export function createBuilding(
  id: string,
  type: BuildingType,
  x: number,
  y: number,
  tick: number,
  efficiency: number,
  completed: boolean,
): Building {
  const def = BUILDING_DEFINITIONS[type];
  return {
    id,
    type,
    x,
    y,
    status: completed ? "active" : "construction",
    progress: completed ? def.workRequired : 0,
    workRequired: def.workRequired,
    workerIds: [],
    residentIds: [],
    efficiency,
    createdAtTick: tick,
    completedAtTick: completed ? tick : null,
  };
}
