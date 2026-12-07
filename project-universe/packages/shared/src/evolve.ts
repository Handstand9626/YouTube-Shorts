import { z } from "zod";
import {
  DayKeySchema,
  IdSchema,
  IsoDateTimeSchema,
  ResourceAmountsSchema,
  ResourceBagSchema,
  RewardSchema,
} from "./common.js";
import {
  ActivityTypeSchema,
  AttributeSchema,
  LanguageSchema,
  QuestCategorySchema,
  QuestDifficultySchema,
  QuestOriginSchema,
  QuestRecurrenceSchema,
  QuestStatusSchema,
  RewardUnitSchema,
} from "./enums.js";

// ---------------------------------------------------------------------------
// EVOLVE – Real Life RPG
// ---------------------------------------------------------------------------

export const AttributeProgressSchema = z.object({
  xp: z.number().int().nonnegative(),
  level: z.number().int().positive(),
});
export type AttributeProgress = z.infer<typeof AttributeProgressSchema>;

export const AttributesSchema = z.object({
  intelligence: AttributeProgressSchema,
  strength: AttributeProgressSchema,
  creativity: AttributeProgressSchema,
  focus: AttributeProgressSchema,
  communication: AttributeProgressSchema,
  programming: AttributeProgressSchema,
  knowledge: AttributeProgressSchema,
});
export type Attributes = z.infer<typeof AttributesSchema>;

export const LevelProgressSchema = z.object({
  level: z.number().int().positive(),
  totalXp: z.number().int().nonnegative(),
  /** XP earned inside the current level. */
  xpIntoLevel: z.number().int().nonnegative(),
  /** XP needed to go from `level` to `level + 1` (0 at max level). */
  xpForNextLevel: z.number().int().nonnegative(),
  /** 0..1 progress bar value. */
  progress: z.number().min(0).max(1),
});
export type LevelProgress = z.infer<typeof LevelProgressSchema>;

export const InventoryItemSchema = z.object({
  itemId: IdSchema,
  name: z.string(),
  description: z.string(),
  quantity: z.number().int().nonnegative(),
  /** Consumable items can be used via `POST /player/inventory/:itemId/use`. */
  consumable: z.boolean(),
});
export type InventoryItem = z.infer<typeof InventoryItemSchema>;

export const StreakSchema = z.object({
  current: z.number().int().nonnegative(),
  best: z.number().int().nonnegative(),
  lastActiveDay: DayKeySchema.nullable(),
});
export type Streak = z.infer<typeof StreakSchema>;

export const PlayerStatsSchema = z.object({
  questsCompleted: z.number().int().nonnegative(),
  activitiesLogged: z.number().int().nonnegative(),
  minutesByActivity: z.partialRecord(ActivityTypeSchema, z.number().int().nonnegative()),
  totalXpEarned: z.number().int().nonnegative(),
  currencyEarned: z.number().int().nonnegative(),
  /** Resources the player sent to the GENESIS world through real-life progress. */
  resourcesContributed: ResourceAmountsSchema,
  streak: StreakSchema,
});
export type PlayerStats = z.infer<typeof PlayerStatsSchema>;

export const PauseIntervalSchema = z.object({
  start: IsoDateTimeSchema,
  end: IsoDateTimeSchema,
});
export type PauseInterval = z.infer<typeof PauseIntervalSchema>;

/**
 * Pause mode ("Pausen ohne Fortschrittsverlust"): while paused, streaks are protected and
 * Nexus does not nag. Quests can still be completed.
 */
export const PauseStateSchema = z.object({
  active: z.boolean(),
  since: IsoDateTimeSchema.nullable(),
  /** Optional planned end; pause ends automatically after this time. */
  until: IsoDateTimeSchema.nullable(),
  reason: z.string().max(200).nullable(),
  history: z.array(PauseIntervalSchema),
});
export type PauseState = z.infer<typeof PauseStateSchema>;

export const PlayerSettingsSchema = z.object({
  /** IANA time zone, e.g. `Europe/Berlin`. Defines quest periods and streak days. */
  timezone: z.string().min(1),
  language: LanguageSchema,
});
export type PlayerSettings = z.infer<typeof PlayerSettingsSchema>;

export const UnlockedAchievementSchema = z.object({
  id: IdSchema,
  unlockedAt: IsoDateTimeSchema,
});
export type UnlockedAchievement = z.infer<typeof UnlockedAchievementSchema>;

/** Persisted player document (save format). */
export const PlayerStateSchema = z.object({
  schemaVersion: z.literal(1),
  id: IdSchema,
  name: z.string().min(1).max(60),
  totalXp: z.number().int().nonnegative(),
  level: z.number().int().positive(),
  currency: z.number().int().nonnegative(),
  attributes: AttributesSchema,
  unlockedTitles: z.array(IdSchema),
  activeTitle: IdSchema.nullable(),
  inventory: z.array(InventoryItemSchema),
  achievements: z.array(UnlockedAchievementSchema),
  stats: PlayerStatsSchema,
  pause: PauseStateSchema,
  settings: PlayerSettingsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  /** Optimistic-concurrency counter, incremented on every save. */
  version: z.number().int().nonnegative(),
});
export type PlayerState = z.infer<typeof PlayerStateSchema>;

export const TitleSchema = z.object({
  id: IdSchema,
  name: z.string(),
  description: z.string(),
});
export type Title = z.infer<typeof TitleSchema>;

/** Player as returned by the API (`GET /player`). */
export const PlayerViewSchema = PlayerStateSchema.omit({ schemaVersion: true }).extend({
  levelProgress: LevelProgressSchema,
  titles: z.array(TitleSchema),
});
export type PlayerView = z.infer<typeof PlayerViewSchema>;

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------

export const QuestSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(120),
  description: z.string().max(1000),
  recurrence: QuestRecurrenceSchema,
  origin: QuestOriginSchema,
  category: QuestCategorySchema,
  difficulty: QuestDifficultySchema,
  reward: RewardSchema,
  status: QuestStatusSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  /** Generated quests expire; others usually have `null`. */
  expiresAt: IsoDateTimeSchema.nullable(),
});
export type Quest = z.infer<typeof QuestSchema>;

/** Quest as returned by the API, enriched with the state of the current period. */
export const QuestViewSchema = QuestSchema.extend({
  /** `D:2026-12-07` (daily), `W:2026-W49` (weekly) or `ONCE`. */
  periodKey: z.string(),
  completedThisPeriod: z.boolean(),
  lastCompletedAt: IsoDateTimeSchema.nullable(),
  /** True when the quest can be completed right now. */
  available: z.boolean(),
});
export type QuestView = z.infer<typeof QuestViewSchema>;

export const QuestCompletionSchema = z.object({
  id: IdSchema,
  questId: IdSchema,
  playerId: IdSchema,
  periodKey: z.string(),
  idempotencyKey: z.string().nullable(),
  /** Snapshot of the reward that was granted. */
  reward: RewardSchema,
  completedAt: IsoDateTimeSchema,
});
export type QuestCompletion = z.infer<typeof QuestCompletionSchema>;

// ---------------------------------------------------------------------------
// Activities & configurable reward rules
// ---------------------------------------------------------------------------

export const ActivityEntrySchema = z.object({
  id: IdSchema,
  playerId: IdSchema,
  type: ActivityTypeSchema,
  minutes: z.number().int().positive().nullable(),
  count: z.number().int().positive().nullable(),
  note: z.string().max(500).nullable(),
  reward: RewardSchema,
  idempotencyKey: z.string().nullable(),
  dayKey: DayKeySchema,
  createdAt: IsoDateTimeSchema,
});
export type ActivityEntry = z.infer<typeof ActivityEntrySchema>;

/**
 * Configurable reward rule: `reward` is granted per `unitSize` units (pro rata, floored).
 * Example: programming, unit=minutes, unitSize=30, reward = +100 XP, +25 research.
 */
export const RewardRuleSchema = z.object({
  activityType: ActivityTypeSchema,
  label: z.string().min(1).max(60),
  unit: RewardUnitSchema,
  unitSize: z.number().int().positive(),
  reward: RewardSchema,
  /** Max units per day that still earn rewards (`null` = unlimited). */
  dailyUnitCap: z.number().int().positive().nullable(),
  enabled: z.boolean(),
});
export type RewardRule = z.infer<typeof RewardRuleSchema>;

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

export const AchievementDefinitionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  description: z.string(),
  hidden: z.boolean(),
  reward: RewardSchema,
  /** Title unlocked together with the achievement. */
  titleId: IdSchema.nullable(),
});
export type AchievementDefinition = z.infer<typeof AchievementDefinitionSchema>;

export const AchievementViewSchema = AchievementDefinitionSchema.extend({
  unlockedAt: IsoDateTimeSchema.nullable(),
});
export type AchievementView = z.infer<typeof AchievementViewSchema>;

// ---------------------------------------------------------------------------
// Reward outcome (returned after quest completion / activity logging)
// ---------------------------------------------------------------------------

export const WorldGrantInfoSchema = z.object({
  /** Monotonic sequence number of the world grant (outbox). */
  seq: z.number().int().positive(),
  resources: ResourceBagSchema,
});
export type WorldGrantInfo = z.infer<typeof WorldGrantInfoSchema>;

export const RewardOutcomeSchema = z.object({
  /** Total granted, including achievement and level-up bonuses. */
  granted: RewardSchema,
  levelBefore: z.number().int().positive(),
  levelAfter: z.number().int().positive(),
  attributeLevelUps: z.array(z.object({ attribute: AttributeSchema, level: z.number().int().positive() })),
  achievementsUnlocked: z.array(AchievementDefinitionSchema),
  /** Resources delivered to the GENESIS world (null if none). */
  worldGrant: WorldGrantInfoSchema.nullable(),
  player: PlayerViewSchema,
});
export type RewardOutcome = z.infer<typeof RewardOutcomeSchema>;
