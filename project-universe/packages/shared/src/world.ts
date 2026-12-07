import { z } from "zod";
import { IdSchema, IsoDateTimeSchema, ResourceAmountsSchema, ResourceBagSchema, Vec2Schema } from "./common.js";
import {
  BiomeSchema,
  BuildingStatusSchema,
  BuildingTypeSchema,
  NpcActionTypeSchema,
  NpcGoalKindSchema,
  NpcMemoryKindSchema,
  ProfessionSchema,
  ResourceTypeSchema,
  SeasonSchema,
  SimSpeedSchema,
  TechIdSchema,
  WeatherTypeSchema,
  WorldEventTypeSchema,
  WorldLogKindSchema,
} from "./enums.js";

// ---------------------------------------------------------------------------
// GENESIS – Living Virtual World
// ---------------------------------------------------------------------------

const unit = z.number().min(0).max(1);
const percent = z.number().min(0).max(100);

export const GameTimeSchema = z.object({
  tick: z.number().int().nonnegative(),
  /** Absolute in-game day, starting at 0. */
  day: z.number().int().nonnegative(),
  /** In-game year, starting at 1. */
  year: z.number().int().positive(),
  season: SeasonSchema,
  /** 1-based day inside the season. */
  dayOfSeason: z.number().int().positive(),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
  /** 0 (night) .. 1 (noon) – drive lighting from this. */
  daylight: unit,
  isNight: z.boolean(),
});
export type GameTime = z.infer<typeof GameTimeSchema>;

export const WorldMapSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Row-major string, one `BIOME_CODES` character per tile; index = y * width + x. */
  tiles: z.string(),
});
export type WorldMap = z.infer<typeof WorldMapSchema>;

export const BuildingSchema = z.object({
  id: IdSchema,
  type: BuildingTypeSchema,
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  status: BuildingStatusSchema,
  /** Construction work units done so far. */
  progress: z.number().nonnegative(),
  workRequired: z.number().positive(),
  workerIds: z.array(IdSchema),
  residentIds: z.array(IdSchema),
  /** Production multiplier from surrounding terrain (0.25..1.25). */
  efficiency: z.number().min(0),
  createdAtTick: z.number().int().nonnegative(),
  completedAtTick: z.number().int().nonnegative().nullable(),
});
export type Building = z.infer<typeof BuildingSchema>;

export const BuildingDefinitionSchema = z.object({
  type: BuildingTypeSchema,
  name: z.string(),
  description: z.string(),
  cost: ResourceBagSchema,
  workRequired: z.number().positive(),
  jobs: z.number().int().nonnegative(),
  jobProfession: ProfessionSchema.nullable(),
  housing: z.number().int().nonnegative(),
  produces: ResourceTypeSchema.nullable(),
  /** Units produced per worker per tick at skill 50, efficiency 1, no modifiers. */
  baseRatePerWorkerTick: z.number().nonnegative(),
  /** Biomes the building may be placed on. */
  allowedBiomes: z.array(BiomeSchema),
  /** Biomes within radius 3 that raise efficiency (empty = always 1). */
  nearbyBiomes: z.array(BiomeSchema),
});
export type BuildingDefinition = z.infer<typeof BuildingDefinitionSchema>;

export const PersonalitySchema = z.object({
  openness: unit,
  conscientiousness: unit,
  extraversion: unit,
  agreeableness: unit,
  neuroticism: unit,
});
export type Personality = z.infer<typeof PersonalitySchema>;

export const NpcNeedsSchema = z.object({
  hunger: percent,
  energy: percent,
  social: percent,
  comfort: percent,
});
export type NpcNeeds = z.infer<typeof NpcNeedsSchema>;

export const NpcSkillsSchema = z.object({
  farming: percent,
  woodcutting: percent,
  mining: percent,
  building: percent,
  research: percent,
  social: percent,
});
export type NpcSkills = z.infer<typeof NpcSkillsSchema>;

export const RelationshipSchema = z.object({
  npcId: IdSchema,
  /** -100 (enemy) .. 100 (best friend). */
  affinity: z.number().min(-100).max(100),
  /** 0..100, grows with every interaction. */
  familiarity: percent,
  lastInteractionTick: z.number().int().nonnegative().nullable(),
});
export type Relationship = z.infer<typeof RelationshipSchema>;

export const NpcMemorySchema = z.object({
  tick: z.number().int().nonnegative(),
  kind: NpcMemoryKindSchema,
  text: z.string(),
  importance: unit,
  npcId: IdSchema.nullable(),
});
export type NpcMemory = z.infer<typeof NpcMemorySchema>;

export const NpcScheduleSchema = z.object({
  wakeHour: z.number().int().min(0).max(23),
  workStartHour: z.number().int().min(0).max(23),
  workEndHour: z.number().int().min(0).max(23),
  sleepHour: z.number().int().min(0).max(23),
});
export type NpcSchedule = z.infer<typeof NpcScheduleSchema>;

export const NpcGoalSchema = z.object({
  id: IdSchema,
  kind: NpcGoalKindSchema,
  description: z.string(),
  progress: unit,
  targetValue: z.number(),
  targetNpcId: IdSchema.nullable(),
  completedAtTick: z.number().int().nonnegative().nullable(),
});
export type NpcGoal = z.infer<typeof NpcGoalSchema>;

export const NpcActionSchema = z.object({
  type: NpcActionTypeSchema,
  /** Building or NPC the action refers to. */
  targetId: IdSchema.nullable(),
  /** Tile the NPC walks to before performing the action. */
  target: Vec2Schema.nullable(),
  startedAtTick: z.number().int().nonnegative(),
  untilTick: z.number().int().nonnegative().nullable(),
  /** Short human-readable reason (German), e.g. "hat Hunger". */
  reason: z.string(),
});
export type NpcAction = z.infer<typeof NpcActionSchema>;

export const NpcPossessionsSchema = z.object({
  coins: z.number().nonnegative(),
  food: z.number().nonnegative(),
  items: z.array(z.string()),
});
export type NpcPossessions = z.infer<typeof NpcPossessionsSchema>;

export const NpcSchema = z.object({
  id: IdSchema,
  name: z.string(),
  age: z.number().int().nonnegative(),
  personality: PersonalitySchema,
  profession: ProfessionSchema,
  skills: NpcSkillsSchema,
  needs: NpcNeedsSchema,
  relationships: z.array(RelationshipSchema),
  /** Most recent last; capped (default 30). */
  memories: z.array(NpcMemorySchema),
  schedule: NpcScheduleSchema,
  position: Vec2Schema,
  action: NpcActionSchema,
  goals: z.array(NpcGoalSchema),
  /** 0 (miserable) .. 100 (elated). */
  mood: percent,
  possessions: NpcPossessionsSchema,
  homeId: IdSchema.nullable(),
  workplaceId: IdSchema.nullable(),
  stats: z.object({
    mealsEaten: z.number().int().nonnegative(),
    ticksWorked: z.number().int().nonnegative(),
    conversations: z.number().int().nonnegative(),
  }),
});
export type Npc = z.infer<typeof NpcSchema>;

/** Compact NPC used in lists and the world snapshot. */
export const NpcSummarySchema = NpcSchema.pick({
  id: true,
  name: true,
  age: true,
  profession: true,
  position: true,
  action: true,
  mood: true,
  needs: true,
  homeId: true,
  workplaceId: true,
});
export type NpcSummary = z.infer<typeof NpcSummarySchema>;

/** Minimal per-tick NPC state for `world.tick` WebSocket events. */
export const NpcTickStateSchema = z.object({
  id: IdSchema,
  position: Vec2Schema,
  action: NpcActionTypeSchema,
  /** True while walking towards `action.target`. */
  moving: z.boolean(),
  mood: percent,
});
export type NpcTickState = z.infer<typeof NpcTickStateSchema>;

export const WeatherStateSchema = z.object({
  current: WeatherTypeSchema,
  /** Degrees Celsius. */
  temperature: z.number(),
  sinceTick: z.number().int().nonnegative(),
  nextChangeTick: z.number().int().nonnegative(),
});
export type WeatherState = z.infer<typeof WeatherStateSchema>;

export const WorldEventSchema = z.object({
  id: IdSchema,
  type: WorldEventTypeSchema,
  title: z.string(),
  description: z.string(),
  startedAtTick: z.number().int().nonnegative(),
  endsAtTick: z.number().int().nonnegative().nullable(),
});
export type WorldEvent = z.infer<typeof WorldEventSchema>;

export const WorldLogEntrySchema = z.object({
  id: IdSchema,
  tick: z.number().int().nonnegative(),
  kind: WorldLogKindSchema,
  message: z.string(),
  refId: IdSchema.nullable(),
});
export type WorldLogEntry = z.infer<typeof WorldLogEntrySchema>;

// ---------------------------------------------------------------------------
// ORIGIN – research, economy, settlement
// ---------------------------------------------------------------------------

export const TechDefinitionSchema = z.object({
  id: TechIdSchema,
  name: z.string(),
  description: z.string(),
  cost: z.number().positive(),
  requires: z.array(TechIdSchema),
});
export type TechDefinition = z.infer<typeof TechDefinitionSchema>;

export const ResearchStateSchema = z.object({
  activeTechId: TechIdSchema.nullable(),
  /** Research points invested per tech. */
  progress: z.partialRecord(TechIdSchema, z.number().nonnegative()),
  unlocked: z.array(TechIdSchema),
});
export type ResearchState = z.infer<typeof ResearchStateSchema>;

export const TechViewSchema = TechDefinitionSchema.extend({
  status: z.enum(["locked", "available", "active", "unlocked"]),
  progress: z.number().nonnegative(),
});
export type TechView = z.infer<typeof TechViewSchema>;

export const EconomyStateSchema = z.object({
  /** Relative price per unit (supply/demand), base 1.0. */
  prices: ResourceAmountsSchema,
  /** Communal coins (wages are paid from here, merchants pay into it). */
  treasury: z.number(),
  lastUpdatedDay: z.number().int().nonnegative(),
});
export type EconomyState = z.infer<typeof EconomyStateSchema>;

export const SettlementSummarySchema = z.object({
  population: z.number().int().nonnegative(),
  housingCapacity: z.number().int().nonnegative(),
  homeless: z.number().int().nonnegative(),
  employed: z.number().int().nonnegative(),
  unemployed: z.number().int().nonnegative(),
  averageMood: percent,
  /** Estimated food consumption per in-game day. */
  foodConsumptionPerDay: z.number().nonnegative(),
  /** Stock / consumption; `null` when consumption is 0. */
  foodDaysLeft: z.number().nonnegative().nullable(),
  /** Production during the last completed in-game day. */
  productionLastDay: ResourceAmountsSchema,
  constructionSites: z.number().int().nonnegative(),
});
export type SettlementSummary = z.infer<typeof SettlementSummarySchema>;

export const OfflineReportSchema = z.object({
  ticksSimulated: z.number().int().nonnegative(),
  realSecondsAway: z.number().nonnegative(),
  /** True when the offline time exceeded OFFLINE_MAX_TICKS. */
  capped: z.boolean(),
  resourcesDelta: ResourceAmountsSchema,
});
export type OfflineReport = z.infer<typeof OfflineReportSchema>;

export const SimulationStateSchema = z.object({
  tick: z.number().int().nonnegative(),
  speed: SimSpeedSchema,
  paused: z.boolean(),
  /** Real ms per tick at speed 1. */
  tickIntervalMs: z.number().int().positive(),
  lastSavedAt: IsoDateTimeSchema.nullable(),
  lastSavedTick: z.number().int().nonnegative().nullable(),
  lastOfflineReport: OfflineReportSchema.nullable(),
});
export type SimulationState = z.infer<typeof SimulationStateSchema>;

export const WorldStatsSchema = z.object({
  producedTotal: ResourceAmountsSchema,
  consumedTotal: ResourceAmountsSchema,
  producedToday: ResourceAmountsSchema,
  consumedToday: ResourceAmountsSchema,
  producedLastDay: ResourceAmountsSchema,
  receivedFromPlayer: ResourceAmountsSchema,
});
export type WorldStats = z.infer<typeof WorldStatsSchema>;

/**
 * Persisted world document (save format, `schemaVersion` 1). Contains internal fields
 * (`rng`, `counters`, `lastGrantSeq`) that the API does not expose – use `WorldView`.
 */
export const WorldStateSchema = z.object({
  schemaVersion: z.literal(1),
  id: IdSchema,
  name: z.string(),
  seed: z.string(),
  tick: z.number().int().nonnegative(),
  /** PRNG state (sfc32, 4×uint32) – makes the simulation reproducible across saves. */
  rng: z.tuple([z.number().int(), z.number().int(), z.number().int(), z.number().int()]),
  map: WorldMapSchema,
  resources: ResourceAmountsSchema,
  buildings: z.array(BuildingSchema),
  npcs: z.array(NpcSchema),
  weather: WeatherStateSchema,
  activeEvents: z.array(WorldEventSchema),
  /** Most recent last; capped (default 200). */
  log: z.array(WorldLogEntrySchema),
  research: ResearchStateSchema,
  economy: EconomyStateSchema,
  stats: WorldStatsSchema,
  /** Highest world-grant sequence number already applied (exactly-once outbox). */
  lastGrantSeq: z.number().int().nonnegative(),
  counters: z.object({
    building: z.number().int().nonnegative(),
    event: z.number().int().nonnegative(),
    log: z.number().int().nonnegative(),
    goal: z.number().int().nonnegative(),
  }),
  sim: z.object({ speed: SimSpeedSchema, paused: z.boolean() }),
});
export type WorldState = z.infer<typeof WorldStateSchema>;

/** World as returned by `GET /world` and the `world.snapshot` WebSocket event. */
export const WorldViewSchema = z.object({
  id: IdSchema,
  name: z.string(),
  seed: z.string(),
  time: GameTimeSchema,
  weather: WeatherStateSchema,
  map: WorldMapSchema,
  resources: ResourceAmountsSchema,
  buildings: z.array(BuildingSchema),
  npcs: z.array(NpcSummarySchema),
  activeEvents: z.array(WorldEventSchema),
  research: ResearchStateSchema,
  economy: EconomyStateSchema,
  settlement: SettlementSummarySchema,
  simulation: SimulationStateSchema,
});
export type WorldView = z.infer<typeof WorldViewSchema>;

/** Payload of the `world.tick` WebSocket event (sent every tick, throttled to ≤ 5/s). */
export const WorldTickPayloadSchema = z.object({
  time: GameTimeSchema,
  resources: ResourceAmountsSchema,
  weather: WeatherStateSchema,
  npcs: z.array(NpcTickStateSchema),
  /** Only buildings whose progress/status/workers changed since the last tick event. */
  buildingsChanged: z.array(BuildingSchema),
});
export type WorldTickPayload = z.infer<typeof WorldTickPayloadSchema>;

export const PlacementCandidateSchema = z.object({
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  efficiency: z.number().min(0),
});
export type PlacementCandidate = z.infer<typeof PlacementCandidateSchema>;
