import {
  RESOURCE_TYPES,
  type ResourceAmounts,
  type ResourceType,
  type SettlementSummary,
  type WorldState,
} from "@universe/shared";
import { BUILDING_DEFINITIONS } from "../genesis/definitions.js";
import { seasonOf } from "../time.js";

export const BASE_PRICES: ResourceAmounts = { food: 1, wood: 1, stone: 1.5, research: 2 };
/** Average meals per NPC per day (used for demand / food-days estimates). */
export const MEALS_PER_NPC_PER_DAY = 2;

export function dailyDemand(state: WorldState): ResourceAmounts {
  const houses = state.buildings.filter((b) => b.type === "house" && b.status === "active").length;
  const winter = seasonOf(state.tick) === "winter";
  return {
    food: Math.max(10, state.npcs.length * MEALS_PER_NPC_PER_DAY),
    wood: 10 + (winter ? houses * 2 : 0),
    stone: 6,
    research: 5,
  };
}

/** Supply/demand pricing: price = base * sqrt(demand * 5 / stock), clamped to [0.25×, 4×] base. */
export function computePrices(state: WorldState): ResourceAmounts {
  const demand = dailyDemand(state);
  const prices = { ...BASE_PRICES };
  for (const r of RESOURCE_TYPES) {
    const raw = BASE_PRICES[r] * Math.sqrt((demand[r] * 5) / Math.max(1, state.resources[r]));
    prices[r] = Math.round(Math.min(BASE_PRICES[r] * 4, Math.max(BASE_PRICES[r] * 0.25, raw)) * 100) / 100;
  }
  return prices;
}

export function productionValue(amounts: ResourceAmounts, prices: ResourceAmounts): number {
  return RESOURCE_TYPES.reduce((sum, r) => sum + amounts[r] * prices[r], 0);
}

/** Resource with the most / least stock relative to demand (excluding research). */
export function surplusAndDeficit(state: WorldState): { surplus: ResourceType; deficit: ResourceType } {
  const demand = dailyDemand(state);
  const tradable: ResourceType[] = ["food", "wood", "stone"];
  const ratio = (r: ResourceType) => state.resources[r] / Math.max(1, demand[r]);
  const sorted = [...tradable].sort((a, b) => ratio(b) - ratio(a));
  return { surplus: sorted[0]!, deficit: sorted[sorted.length - 1]! };
}

export function settlementSummary(state: WorldState): SettlementSummary {
  const housingCapacity = state.buildings
    .filter((b) => b.status === "active")
    .reduce((sum, b) => sum + BUILDING_DEFINITIONS[b.type].housing, 0);
  const homeless = state.npcs.filter((n) => n.homeId === null).length;
  const employed = state.npcs.filter((n) => n.workplaceId !== null).length;
  const consumption = state.npcs.length * MEALS_PER_NPC_PER_DAY;
  const averageMood =
    state.npcs.length === 0 ? 0 : state.npcs.reduce((sum, n) => sum + n.mood, 0) / state.npcs.length;
  return {
    population: state.npcs.length,
    housingCapacity,
    homeless,
    employed,
    unemployed: state.npcs.length - employed,
    averageMood: Math.round(averageMood * 10) / 10,
    foodConsumptionPerDay: consumption,
    foodDaysLeft: consumption > 0 ? Math.round((state.resources.food / consumption) * 10) / 10 : null,
    productionLastDay: { ...state.stats.producedLastDay },
    constructionSites: state.buildings.filter((b) => b.status === "construction").length,
  };
}
