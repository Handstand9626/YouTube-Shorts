import type { Npc, WorldState } from "@universe/shared";
import { BUILDING_DEFINITIONS, PROFESSION_INFO } from "./definitions.js";
import { addMemory } from "./npcs.js";

/**
 * Fill free job slots and homes. Deterministic: buildings in array order, candidates sorted by
 * skill (desc) then id. Returns the NPCs that just found a home (for logging).
 */
export function assignJobsAndHomes(state: WorldState): Npc[] {
  const byId = new Map(state.npcs.map((n) => [n.id, n]));

  // Clean up stale references.
  for (const building of state.buildings) {
    building.workerIds = building.workerIds.filter((id) => byId.get(id)?.workplaceId === building.id);
    building.residentIds = building.residentIds.filter((id) => byId.get(id)?.homeId === building.id);
  }

  for (const building of state.buildings) {
    if (building.status !== "active") continue;
    const def = BUILDING_DEFINITIONS[building.type];
    if (def.jobs === 0 || def.jobProfession === null) continue;
    const skill = PROFESSION_INFO[def.jobProfession].skill;
    const candidates = state.npcs
      .filter((n) => n.profession === def.jobProfession && n.workplaceId === null)
      .sort((a, b) => b.skills[skill] - a.skills[skill] || a.id.localeCompare(b.id));
    for (const npc of candidates) {
      if (building.workerIds.length >= def.jobs) break;
      npc.workplaceId = building.id;
      building.workerIds.push(npc.id);
    }
  }

  const housed: Npc[] = [];
  for (const npc of state.npcs) {
    if (npc.homeId !== null) continue;
    const house = state.buildings.find(
      (b) => b.status === "active" && b.residentIds.length < BUILDING_DEFINITIONS[b.type].housing,
    );
    if (!house) break;
    npc.homeId = house.id;
    house.residentIds.push(npc.id);
    addMemory(npc, {
      tick: state.tick,
      kind: "building",
      text: "Hat endlich ein eigenes Zuhause gefunden.",
      importance: 0.8,
      npcId: null,
    });
    npc.needs.comfort = Math.min(100, npc.needs.comfort + 20);
    housed.push(npc);
  }
  return housed;
}
