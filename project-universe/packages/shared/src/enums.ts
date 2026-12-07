import { z } from "zod";

/**
 * Enumerations shared by backend (Claude) and frontend (Codex).
 * Every list is a readonly tuple + Zod enum + inferred TS type.
 * Adding a value is non-breaking for the API only if the frontend handles unknown values
 * gracefully – announce additions in docs/HANDOFF.md.
 */

// ---------- EVOLVE ----------
export const ATTRIBUTES = [
  "intelligence",
  "strength",
  "creativity",
  "focus",
  "communication",
  "programming",
  "knowledge",
] as const;
export const AttributeSchema = z.enum(ATTRIBUTES);
export type Attribute = z.infer<typeof AttributeSchema>;

export const ACTIVITY_TYPES = [
  "programming",
  "reading",
  "exercise",
  "personalTask",
  "learning",
  "creative",
  "social",
  "meditation",
] as const;
export const ActivityTypeSchema = z.enum(ACTIVITY_TYPES);
export type ActivityType = z.infer<typeof ActivityTypeSchema>;

export const QUEST_CATEGORIES = [...ACTIVITY_TYPES, "general"] as const;
export const QuestCategorySchema = z.enum(QUEST_CATEGORIES);
export type QuestCategory = z.infer<typeof QuestCategorySchema>;

export const QUEST_RECURRENCES = ["daily", "weekly", "once"] as const;
export const QuestRecurrenceSchema = z.enum(QUEST_RECURRENCES);
export type QuestRecurrence = z.infer<typeof QuestRecurrenceSchema>;

export const QUEST_ORIGINS = ["system", "custom", "generated"] as const;
export const QuestOriginSchema = z.enum(QUEST_ORIGINS);
export type QuestOrigin = z.infer<typeof QuestOriginSchema>;

export const QUEST_STATUSES = ["active", "completed", "archived", "expired"] as const;
export const QuestStatusSchema = z.enum(QUEST_STATUSES);
export type QuestStatus = z.infer<typeof QuestStatusSchema>;

export const QUEST_DIFFICULTIES = ["easy", "normal", "hard"] as const;
export const QuestDifficultySchema = z.enum(QUEST_DIFFICULTIES);
export type QuestDifficulty = z.infer<typeof QuestDifficultySchema>;

export const REWARD_UNITS = ["minutes", "count"] as const;
export const RewardUnitSchema = z.enum(REWARD_UNITS);
export type RewardUnit = z.infer<typeof RewardUnitSchema>;

// ---------- GENESIS ----------
export const RESOURCE_TYPES = ["food", "wood", "stone", "research"] as const;
export const ResourceTypeSchema = z.enum(RESOURCE_TYPES);
export type ResourceType = z.infer<typeof ResourceTypeSchema>;

export const BUILDING_TYPES = ["house", "farm", "lumberCamp", "quarry", "library"] as const;
export const BuildingTypeSchema = z.enum(BUILDING_TYPES);
export type BuildingType = z.infer<typeof BuildingTypeSchema>;

export const BUILDING_STATUSES = ["construction", "active"] as const;
export const BuildingStatusSchema = z.enum(BUILDING_STATUSES);
export type BuildingStatus = z.infer<typeof BuildingStatusSchema>;

export const PROFESSIONS = ["farmer", "woodcutter", "miner", "builder", "scholar"] as const;
export const ProfessionSchema = z.enum(PROFESSIONS);
export type Profession = z.infer<typeof ProfessionSchema>;

export const NPC_SKILLS = ["farming", "woodcutting", "mining", "building", "research", "social"] as const;
export const NpcSkillSchema = z.enum(NPC_SKILLS);
export type NpcSkill = z.infer<typeof NpcSkillSchema>;

/** Needs are satisfaction values 0..100 (100 = fully satisfied, 0 = desperate). */
export const NPC_NEEDS = ["hunger", "energy", "social", "comfort"] as const;
export const NpcNeedSchema = z.enum(NPC_NEEDS);
export type NpcNeed = z.infer<typeof NpcNeedSchema>;

export const NPC_ACTION_TYPES = [
  "idle",
  "sleep",
  "eat",
  "work",
  "build",
  "socialize",
  "wander",
  "forage",
  "goHome",
] as const;
export const NpcActionTypeSchema = z.enum(NPC_ACTION_TYPES);
export type NpcActionType = z.infer<typeof NpcActionTypeSchema>;

export const NPC_MEMORY_KINDS = ["social", "work", "event", "need", "player", "goal", "building"] as const;
export const NpcMemoryKindSchema = z.enum(NPC_MEMORY_KINDS);
export type NpcMemoryKind = z.infer<typeof NpcMemoryKindSchema>;

export const NPC_GOAL_KINDS = ["masterSkill", "makeFriend", "saveCoins", "findHome"] as const;
export const NpcGoalKindSchema = z.enum(NPC_GOAL_KINDS);
export type NpcGoalKind = z.infer<typeof NpcGoalKindSchema>;

export const BIOMES = ["deepWater", "water", "beach", "grassland", "forest", "hills", "mountain"] as const;
export const BiomeSchema = z.enum(BIOMES);
export type Biome = z.infer<typeof BiomeSchema>;

/** One character per tile in `WorldMap.tiles` (row-major, index = y * width + x). */
export const BIOME_CODES: Readonly<Record<Biome, string>> = {
  deepWater: "~",
  water: "w",
  beach: "b",
  grassland: "g",
  forest: "f",
  hills: "h",
  mountain: "m",
};

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export const SeasonSchema = z.enum(SEASONS);
export type Season = z.infer<typeof SeasonSchema>;

export const WEATHER_TYPES = ["sunny", "cloudy", "rain", "storm", "snow"] as const;
export const WeatherTypeSchema = z.enum(WEATHER_TYPES);
export type WeatherType = z.infer<typeof WeatherTypeSchema>;

export const WORLD_EVENT_TYPES = [
  "bountifulHarvest",
  "storm",
  "travelingMerchant",
  "festival",
  "illness",
  "discovery",
  "playerGift",
] as const;
export const WorldEventTypeSchema = z.enum(WORLD_EVENT_TYPES);
export type WorldEventType = z.infer<typeof WorldEventTypeSchema>;

export const WORLD_LOG_KINDS = ["event", "building", "research", "npc", "player", "season", "system"] as const;
export const WorldLogKindSchema = z.enum(WORLD_LOG_KINDS);
export type WorldLogKind = z.infer<typeof WorldLogKindSchema>;

// ---------- ORIGIN ----------
export const TECH_IDS = ["cropRotation", "betterTools", "masonry", "writing", "granary"] as const;
export const TechIdSchema = z.enum(TECH_IDS);
export type TechId = z.infer<typeof TechIdSchema>;

/** Simulation speed multiplier. 0 = paused. */
export const SIM_SPEEDS = [0, 1, 2, 5, 10] as const;
export const SimSpeedSchema = z.literal(SIM_SPEEDS);
export type SimSpeed = z.infer<typeof SimSpeedSchema>;

// ---------- NEXUS ----------
export const PERMISSION_SCOPES = [
  "player.read",
  "world.read",
  "quests.write",
  "memory.write",
  "ai.local",
  "ai.remote",
  "external.web",
  "external.notifications",
] as const;
export const PermissionScopeSchema = z.enum(PERMISSION_SCOPES);
export type PermissionScope = z.infer<typeof PermissionScopeSchema>;

export const PERMISSION_LEVELS = ["allow", "ask", "deny"] as const;
export const PermissionLevelSchema = z.enum(PERMISSION_LEVELS);
export type PermissionLevel = z.infer<typeof PermissionLevelSchema>;

export const AI_PROVIDER_IDS = ["rules", "ollama", "openai"] as const;
export const AiProviderIdSchema = z.enum(AI_PROVIDER_IDS);
export type AiProviderId = z.infer<typeof AiProviderIdSchema>;

export const NEXUS_TONES = ["friendly", "professional", "playful", "stoic"] as const;
export const NexusToneSchema = z.enum(NEXUS_TONES);
export type NexusTone = z.infer<typeof NexusToneSchema>;

export const NEXUS_VERBOSITY = ["short", "normal", "detailed"] as const;
export const NexusVerbositySchema = z.enum(NEXUS_VERBOSITY);
export type NexusVerbosity = z.infer<typeof NexusVerbositySchema>;

export const NEXUS_MEMORY_KINDS = ["fact", "preference", "goal", "note"] as const;
export const NexusMemoryKindSchema = z.enum(NEXUS_MEMORY_KINDS);
export type NexusMemoryKind = z.infer<typeof NexusMemoryKindSchema>;

export const NEXUS_ACTION_TYPES = [
  "questSuggested",
  "questCreated",
  "memoryStored",
  "memoryDeleted",
  "permissionRequired",
  "navigate",
] as const;
export const NexusActionTypeSchema = z.enum(NEXUS_ACTION_TYPES);
export type NexusActionType = z.infer<typeof NexusActionTypeSchema>;

export const LANGUAGES = ["de"] as const;
export const LanguageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof LanguageSchema>;
