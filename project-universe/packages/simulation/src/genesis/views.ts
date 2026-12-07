import type {
  Building,
  Npc,
  NpcSummary,
  NpcTickState,
  SimulationState,
  WorldState,
  WorldTickPayload,
  WorldView,
} from "@universe/shared";
import { settlementSummary } from "../origin/economy.js";
import { gameTimeOf } from "../time.js";

export function toNpcSummary(npc: Npc): NpcSummary {
  return {
    id: npc.id,
    name: npc.name,
    age: npc.age,
    profession: npc.profession,
    position: { ...npc.position },
    action: structuredClone(npc.action),
    mood: npc.mood,
    needs: { ...npc.needs },
    homeId: npc.homeId,
    workplaceId: npc.workplaceId,
  };
}

export function toNpcTickState(npc: Npc): NpcTickState {
  const target = npc.action.target;
  return {
    id: npc.id,
    position: { ...npc.position },
    action: npc.action.type,
    moving: target !== null && (target.x !== npc.position.x || target.y !== npc.position.y),
    mood: npc.mood,
  };
}

export function toWorldView(state: Readonly<WorldState>, simulation: SimulationState): WorldView {
  return {
    id: state.id,
    name: state.name,
    seed: state.seed,
    time: gameTimeOf(state.tick),
    weather: { ...state.weather },
    map: { ...state.map },
    resources: { ...state.resources },
    buildings: structuredClone(state.buildings),
    npcs: state.npcs.map(toNpcSummary),
    activeEvents: structuredClone(state.activeEvents),
    research: structuredClone(state.research),
    economy: structuredClone(state.economy),
    settlement: settlementSummary(state as WorldState),
    simulation,
  };
}

export function toWorldTickPayload(state: Readonly<WorldState>, buildingsChanged: Building[]): WorldTickPayload {
  return {
    time: gameTimeOf(state.tick),
    resources: { ...state.resources },
    weather: { ...state.weather },
    npcs: state.npcs.map(toNpcTickState),
    buildingsChanged,
  };
}
