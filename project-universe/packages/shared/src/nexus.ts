import { z } from "zod";
import {
  AttributeBagSchema,
  DayKeySchema,
  IdSchema,
  IsoDateTimeSchema,
  ResourceBagSchema,
  RewardSchema,
} from "./common.js";
import {
  ActivityTypeSchema,
  AiProviderIdSchema,
  LanguageSchema,
  NexusActionTypeSchema,
  NexusMemoryKindSchema,
  NexusToneSchema,
  NexusVerbositySchema,
  PermissionLevelSchema,
  PermissionScopeSchema,
  QuestCategorySchema,
  QuestDifficultySchema,
  QuestRecurrenceSchema,
} from "./enums.js";
import { LevelProgressSchema, StreakSchema } from "./evolve.js";
import { GameTimeSchema, SettlementSummarySchema } from "./world.js";

// ---------------------------------------------------------------------------
// NEXUS – Personal AI Assistant
// ---------------------------------------------------------------------------

export const NexusPersonalitySchema = z.object({
  /** Display name of the assistant. */
  name: z.string().min(1).max(40),
  tone: NexusToneSchema,
  verbosity: NexusVerbositySchema,
  /** 0..1 – how often jokes/playful remarks appear. */
  humor: z.number().min(0).max(1),
  /** 0..1 – how strongly Nexus motivates. */
  encouragement: z.number().min(0).max(1),
  useEmoji: z.boolean(),
  language: LanguageSchema,
});
export type NexusPersonality = z.infer<typeof NexusPersonalitySchema>;

export const NexusActionSchema = z.object({
  type: NexusActionTypeSchema,
  label: z.string(),
  /** Action-specific data, e.g. `{ questId }` or `{ scope }` or `{ route: "/world" }`. */
  payload: z.record(z.string(), z.unknown()),
});
export type NexusAction = z.infer<typeof NexusActionSchema>;

export const NexusMessageSchema = z.object({
  id: IdSchema,
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
  createdAt: IsoDateTimeSchema,
  /** Detected intent for user messages / handled intent for replies. */
  intent: z.string().nullable(),
  /** Which provider produced an assistant message (`rules` for the built-in engine). */
  provider: AiProviderIdSchema.nullable(),
  actions: z.array(NexusActionSchema),
});
export type NexusMessage = z.infer<typeof NexusMessageSchema>;

export const NexusMemorySchema = z.object({
  id: IdSchema,
  kind: NexusMemoryKindSchema,
  content: z.string().min(1).max(500),
  source: z.enum(["user", "nexus"]),
  importance: z.number().min(0).max(1),
  createdAt: IsoDateTimeSchema,
});
export type NexusMemory = z.infer<typeof NexusMemorySchema>;

/** A quest proposal from Nexus' dynamic quest generator (not persisted until accepted). */
export const QuestDraftSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(1000),
  category: QuestCategorySchema,
  recurrence: QuestRecurrenceSchema,
  difficulty: QuestDifficultySchema,
  reward: RewardSchema,
  /** Why Nexus suggests this quest (shown to the player). */
  reason: z.string(),
  expiresAt: IsoDateTimeSchema.nullable(),
});
export type QuestDraft = z.infer<typeof QuestDraftSchema>;

export const DailySummarySchema = z.object({
  dayKey: DayKeySchema,
  generatedAt: IsoDateTimeSchema,
  xpGained: z.number().int().nonnegative(),
  currencyGained: z.number().int().nonnegative(),
  questsCompleted: z.array(z.object({ questId: IdSchema, title: z.string() })),
  activities: z.array(
    z.object({
      type: ActivityTypeSchema,
      minutes: z.number().int().nonnegative(),
      count: z.number().int().nonnegative(),
    }),
  ),
  attributeGains: AttributeBagSchema,
  resourcesContributed: ResourceBagSchema,
  streak: StreakSchema,
  levelProgress: LevelProgressSchema,
  world: z.object({
    time: GameTimeSchema,
    settlement: SettlementSummarySchema,
    highlights: z.array(z.string()),
  }),
  suggestions: z.array(QuestDraftSchema),
  /** Ready-to-display text in Nexus' current personality. */
  text: z.string(),
});
export type DailySummary = z.infer<typeof DailySummarySchema>;

export const PermissionGrantSchema = z.object({
  scope: PermissionScopeSchema,
  level: PermissionLevelSchema,
  description: z.string(),
});
export type PermissionGrant = z.infer<typeof PermissionGrantSchema>;

export const AiProviderStatusSchema = z.object({
  id: AiProviderIdSchema,
  label: z.string(),
  /** Configured via AI_PROVIDER (+ credentials where needed). */
  enabled: z.boolean(),
  /** Result of the last health probe (`null` = not probed). */
  available: z.boolean().nullable(),
  local: z.boolean(),
  costs: z.enum(["free", "paid"]),
  model: z.string().nullable(),
});
export type AiProviderStatus = z.infer<typeof AiProviderStatusSchema>;

export const NpcThoughtSchema = z.object({
  npcId: IdSchema,
  text: z.string(),
  source: z.enum(["rules", "llm"]),
  tick: z.number().int().nonnegative(),
});
export type NpcThought = z.infer<typeof NpcThoughtSchema>;
