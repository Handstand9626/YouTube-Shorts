import { TECH_IDS, type TechId, type TechView, type WorldState } from "@universe/shared";
import { TECHS } from "../genesis/definitions.js";

export function isTechAvailable(state: Pick<WorldState, "research">, id: TechId): boolean {
  if (state.research.unlocked.includes(id)) return false;
  return TECHS[id].requires.every((req) => state.research.unlocked.includes(req));
}

export function hasTech(state: Pick<WorldState, "research">, id: TechId): boolean {
  return state.research.unlocked.includes(id);
}

/** Cheapest available tech (autonomous research choice of the settlement). */
export function autoSelectTech(state: Pick<WorldState, "research">): TechId | null {
  const available = TECH_IDS.filter((id) => isTechAvailable(state, id));
  available.sort((a, b) => TECHS[a].cost - TECHS[b].cost);
  return available[0] ?? null;
}

export function techViews(state: Pick<WorldState, "research">): TechView[] {
  return TECH_IDS.map((id) => {
    const def = TECHS[id];
    const status = state.research.unlocked.includes(id)
      ? "unlocked"
      : state.research.activeTechId === id
        ? "active"
        : isTechAvailable(state, id)
          ? "available"
          : "locked";
    return { ...def, requires: [...def.requires], status, progress: state.research.progress[id] ?? 0 };
  });
}
