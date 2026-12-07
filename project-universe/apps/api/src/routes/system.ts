import type { FastifyInstance } from "fastify";
import {
  ACTIVITY_TYPES,
  ATTRIBUTES,
  BIOMES,
  BIOME_CODES,
  BUILDING_TYPES,
  CURRENCY,
  DAYS_PER_SEASON,
  MINUTES_PER_TICK,
  PERMISSION_SCOPES,
  PROFESSIONS,
  RESOURCE_TYPES,
  SEASONS,
  SIM_SPEEDS,
  TECH_IDS,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type HealthResponse,
  type MetaResponse,
} from "@universe/shared";
import {
  ACTIVITY_LABELS,
  ATTRIBUTE_INFO,
  BIOME_INFO,
  BUILDING_DEFINITIONS,
  PROFESSION_INFO,
  RESOURCE_LABELS,
  TECHS,
  achievementDefinitions,
} from "@universe/simulation";
import { PERMISSION_DESCRIPTIONS } from "@universe/ai";
import { SERVER_VERSION, type AppContext } from "../context.js";

export function systemRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get("/health", async (): Promise<HealthResponse> => ({
    status: "ok",
    version: SERVER_VERSION,
    uptimeSeconds: Math.round((Date.now() - ctx.startedAt) / 1000),
    storage: ctx.storage.driver,
    simulation: { running: ctx.world.isRunning, tick: ctx.world.engine.tick },
  }));

  const meta: MetaResponse = {
    version: SERVER_VERSION,
    currency: { ...CURRENCY },
    attributes: ATTRIBUTES.map((id) => ({ id, ...ATTRIBUTE_INFO[id] })),
    activityTypes: ACTIVITY_TYPES.map((id) => ({ id, label: ACTIVITY_LABELS[id] })),
    resources: RESOURCE_TYPES.map((id) => ({ id, label: RESOURCE_LABELS[id] })),
    professions: PROFESSIONS.map((id) => ({ id, label: PROFESSION_INFO[id].label })),
    biomes: BIOMES.map((id) => ({ id, code: BIOME_CODES[id], ...BIOME_INFO[id] })),
    buildings: BUILDING_TYPES.map((type) => BUILDING_DEFINITIONS[type]),
    techs: TECH_IDS.map((id) => TECHS[id]),
    achievements: achievementDefinitions(),
    time: {
      minutesPerTick: MINUTES_PER_TICK,
      ticksPerHour: TICKS_PER_HOUR,
      ticksPerDay: TICKS_PER_DAY,
      daysPerSeason: DAYS_PER_SEASON,
      seasons: [...SEASONS],
    },
    simSpeeds: [...SIM_SPEEDS],
    permissionScopes: PERMISSION_SCOPES.map((id) => ({ id, description: PERMISSION_DESCRIPTIONS[id] })),
  };
  app.get("/meta", async () => meta);
}
