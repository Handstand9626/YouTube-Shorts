import { z } from "zod";
import { DayKeySchema, IdSchema, IsoDateTimeSchema, RewardSchema } from "./common.js";
import {
  ActivityTypeSchema,
  AiProviderIdSchema,
  AttributeSchema,
  BiomeSchema,
  BuildingTypeSchema,
  NexusMemoryKindSchema,
  PermissionLevelSchema,
  PermissionScopeSchema,
  ProfessionSchema,
  QuestCategorySchema,
  QuestDifficultySchema,
  QuestRecurrenceSchema,
  ResourceTypeSchema,
  SeasonSchema,
  SimSpeedSchema,
  TechIdSchema,
} from "./enums.js";
import {
  AchievementDefinitionSchema,
  AchievementViewSchema,
  ActivityEntrySchema,
  PlayerViewSchema,
  QuestCompletionSchema,
  QuestViewSchema,
  RewardOutcomeSchema,
  RewardRuleSchema,
} from "./evolve.js";
import {
  AiProviderStatusSchema,
  DailySummarySchema,
  NexusMemorySchema,
  NexusMessageSchema,
  NexusPersonalitySchema,
  NpcThoughtSchema,
  PermissionGrantSchema,
  QuestDraftSchema,
} from "./nexus.js";
import {
  BuildingDefinitionSchema,
  BuildingSchema,
  NpcSchema,
  NpcSummarySchema,
  PlacementCandidateSchema,
  ResearchStateSchema,
  SimulationStateSchema,
  TechDefinitionSchema,
  TechViewSchema,
  WorldLogEntrySchema,
  WorldViewSchema,
} from "./world.js";

/*
 * REST contract. All paths are relative to API_PREFIX (`/api/v1`).
 * Request schemas describe what the server accepts (use `z.input<>` for client payloads),
 * response schemas describe what it returns. Errors always use `ApiErrorSchema`.
 */

const limitQuery = z.coerce.number().int().min(1).max(500).optional();

// ---------- System ----------
export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  storage: z.enum(["postgres", "file", "memory"]),
  simulation: z.object({ running: z.boolean(), tick: z.number().int().nonnegative() }),
});

export const MetaResponseSchema = z.object({
  version: z.string(),
  currency: z.object({ name: z.string(), symbol: z.string() }),
  attributes: z.array(z.object({ id: AttributeSchema, label: z.string(), description: z.string() })),
  activityTypes: z.array(z.object({ id: ActivityTypeSchema, label: z.string() })),
  resources: z.array(z.object({ id: ResourceTypeSchema, label: z.string() })),
  professions: z.array(z.object({ id: ProfessionSchema, label: z.string() })),
  biomes: z.array(z.object({ id: BiomeSchema, code: z.string().length(1), label: z.string(), walkable: z.boolean() })),
  buildings: z.array(BuildingDefinitionSchema),
  techs: z.array(TechDefinitionSchema),
  achievements: z.array(AchievementDefinitionSchema),
  time: z.object({
    minutesPerTick: z.number().int().positive(),
    ticksPerHour: z.number().int().positive(),
    ticksPerDay: z.number().int().positive(),
    daysPerSeason: z.number().int().positive(),
    seasons: z.array(SeasonSchema),
  }),
  simSpeeds: z.array(SimSpeedSchema),
  permissionScopes: z.array(z.object({ id: PermissionScopeSchema, description: z.string() })),
});

// ---------- Player ----------
export const UpdatePlayerRequestSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  timezone: z.string().min(1).optional(),
  /** Must be one of `unlockedTitles`; `null` removes the title. */
  activeTitle: IdSchema.nullable().optional(),
});
export const PausePlayerRequestSchema = z.object({
  reason: z.string().max(200).optional(),
  until: IsoDateTimeSchema.optional(),
});
export const UseItemResponseSchema = z.object({
  player: PlayerViewSchema,
  message: z.string(),
  worldGrant: z.object({ seq: z.number().int().positive() }).nullable(),
});

// ---------- Quests ----------
export const ListQuestsQuerySchema = z.object({
  status: z.enum(["active", "completed", "archived", "expired", "all"]).default("active"),
  recurrence: QuestRecurrenceSchema.optional(),
});
export const ListQuestsResponseSchema = z.object({ quests: z.array(QuestViewSchema) });

export const CreateQuestRequestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).default(""),
  recurrence: QuestRecurrenceSchema.default("once"),
  category: QuestCategorySchema.default("general"),
  difficulty: QuestDifficultySchema.default("normal"),
  /** Omit to use the default reward for category + difficulty. */
  reward: RewardSchema.optional(),
  expiresAt: IsoDateTimeSchema.nullable().optional(),
});
export const UpdateQuestRequestSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(1000).optional(),
  recurrence: QuestRecurrenceSchema.optional(),
  category: QuestCategorySchema.optional(),
  difficulty: QuestDifficultySchema.optional(),
  reward: RewardSchema.optional(),
  expiresAt: IsoDateTimeSchema.nullable().optional(),
});
export const CompleteQuestRequestSchema = z.object({
  /** Client-generated key (e.g. UUID). Retries with the same key never pay twice. */
  idempotencyKey: z.string().min(8).max(128).optional(),
});
export const CompleteQuestResponseSchema = z.object({
  quest: QuestViewSchema,
  completion: QuestCompletionSchema,
  outcome: RewardOutcomeSchema,
  /** True when this response replays an earlier completion with the same idempotency key. */
  replayed: z.boolean(),
});
export const GenerateQuestsRequestSchema = z.object({
  count: z.number().int().min(1).max(5).default(3),
});
export const ListCompletionsResponseSchema = z.object({ completions: z.array(QuestCompletionSchema) });

// ---------- Activities & reward rules ----------
export const LogActivityRequestSchema = z
  .object({
    type: ActivityTypeSchema,
    minutes: z.number().int().min(1).max(600).optional(),
    count: z.number().int().min(1).max(50).optional(),
    note: z.string().max(500).optional(),
    idempotencyKey: z.string().min(8).max(128).optional(),
  })
  .refine((v) => v.minutes !== undefined || v.count !== undefined, {
    message: "either minutes or count is required",
  });
export const LogActivityResponseSchema = z.object({
  activity: ActivityEntrySchema,
  outcome: RewardOutcomeSchema,
  replayed: z.boolean(),
});
export const ListActivitiesQuerySchema = z.object({ limit: limitQuery, day: DayKeySchema.optional() });
export const ListActivitiesResponseSchema = z.object({ activities: z.array(ActivityEntrySchema) });

export const ListRewardRulesResponseSchema = z.object({ rules: z.array(RewardRuleSchema) });
export const UpdateRewardRuleRequestSchema = RewardRuleSchema.omit({ activityType: true }).partial();

export const ListAchievementsResponseSchema = z.object({ achievements: z.array(AchievementViewSchema) });

// ---------- World ----------
export const GetWorldResponseSchema = WorldViewSchema;
export const ListNpcsResponseSchema = z.object({ npcs: z.array(NpcSummarySchema) });
export const GetNpcResponseSchema = z.object({
  npc: NpcSchema,
  /** Names for `npc.relationships[].npcId`, for display. */
  relationshipNames: z.record(z.string(), z.string()),
});
export const ListBuildingsResponseSchema = z.object({ buildings: z.array(BuildingSchema) });
export const PlaceBuildingRequestSchema = z.object({
  type: BuildingTypeSchema,
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
});
export const PlaceBuildingResponseSchema = z.object({ building: BuildingSchema });
export const PlacementQuerySchema = z.object({ type: BuildingTypeSchema });
export const PlacementResponseSchema = z.object({
  type: BuildingTypeSchema,
  candidates: z.array(PlacementCandidateSchema),
});
export const WorldLogQuerySchema = z.object({ limit: limitQuery });
export const WorldLogResponseSchema = z.object({ entries: z.array(WorldLogEntrySchema) });
export const ResearchResponseSchema = z.object({ research: ResearchStateSchema, techs: z.array(TechViewSchema) });
export const SetResearchRequestSchema = z.object({ techId: TechIdSchema.nullable() });
export const NpcThoughtResponseSchema = NpcThoughtSchema;

// ---------- Simulation ----------
export const SimulationResponseSchema = SimulationStateSchema;
export const SetSpeedRequestSchema = z.object({ speed: SimSpeedSchema });
export const StepSimulationRequestSchema = z.object({ ticks: z.number().int().min(1).max(2000).default(1) });
export const SaveResponseSchema = z.object({ savedAt: IsoDateTimeSchema, tick: z.number().int().nonnegative() });

// ---------- Nexus ----------
export const ChatRequestSchema = z.object({ message: z.string().trim().min(1).max(2000) });
export const ChatResponseSchema = z.object({
  userMessage: NexusMessageSchema,
  reply: NexusMessageSchema,
  /** Quest drafts if the reply suggests quests (accept via `POST /quests` or `POST /quests/generate`). */
  suggestions: z.array(QuestDraftSchema),
});
export const ListMessagesResponseSchema = z.object({ messages: z.array(NexusMessageSchema) });
export const DailySummaryQuerySchema = z.object({ day: DayKeySchema.optional() });
export const DailySummaryResponseSchema = DailySummarySchema;
export const SuggestionsResponseSchema = z.object({ suggestions: z.array(QuestDraftSchema) });
export const UpdatePersonalityRequestSchema = NexusPersonalitySchema.partial();
export const ListMemoriesResponseSchema = z.object({ memories: z.array(NexusMemorySchema) });
export const CreateMemoryRequestSchema = z.object({
  content: z.string().trim().min(1).max(500),
  kind: NexusMemoryKindSchema.default("note"),
});
export const ListPermissionsResponseSchema = z.object({ permissions: z.array(PermissionGrantSchema) });
export const UpdatePermissionRequestSchema = z.object({ level: PermissionLevelSchema });
export const ProvidersResponseSchema = z.object({
  active: AiProviderIdSchema,
  providers: z.array(AiProviderStatusSchema),
});

export const IdParamsSchema = z.object({ id: IdSchema });

/**
 * Machine-readable route catalogue (method, path, schemas). Codex can build a typed client
 * from this. Path params use `:name`.
 */
export const API_ROUTES = {
  health: { method: "GET", path: "/health", response: HealthResponseSchema },
  meta: { method: "GET", path: "/meta", response: MetaResponseSchema },

  getPlayer: { method: "GET", path: "/player", response: PlayerViewSchema },
  updatePlayer: { method: "PATCH", path: "/player", body: UpdatePlayerRequestSchema, response: PlayerViewSchema },
  pausePlayer: { method: "POST", path: "/player/pause", body: PausePlayerRequestSchema, response: PlayerViewSchema },
  resumePlayer: { method: "POST", path: "/player/resume", response: PlayerViewSchema },
  useItem: { method: "POST", path: "/player/inventory/:itemId/use", response: UseItemResponseSchema },

  listQuests: { method: "GET", path: "/quests", query: ListQuestsQuerySchema, response: ListQuestsResponseSchema },
  createQuest: { method: "POST", path: "/quests", body: CreateQuestRequestSchema, response: QuestViewSchema },
  getQuest: { method: "GET", path: "/quests/:id", response: QuestViewSchema },
  updateQuest: { method: "PATCH", path: "/quests/:id", body: UpdateQuestRequestSchema, response: QuestViewSchema },
  archiveQuest: { method: "DELETE", path: "/quests/:id", response: QuestViewSchema },
  completeQuest: {
    method: "POST",
    path: "/quests/:id/complete",
    body: CompleteQuestRequestSchema,
    response: CompleteQuestResponseSchema,
  },
  generateQuests: {
    method: "POST",
    path: "/quests/generate",
    body: GenerateQuestsRequestSchema,
    response: ListQuestsResponseSchema,
  },
  listCompletions: { method: "GET", path: "/quests/completions", response: ListCompletionsResponseSchema },

  listActivities: {
    method: "GET",
    path: "/activities",
    query: ListActivitiesQuerySchema,
    response: ListActivitiesResponseSchema,
  },
  logActivity: { method: "POST", path: "/activities", body: LogActivityRequestSchema, response: LogActivityResponseSchema },
  listRewardRules: { method: "GET", path: "/rewards/rules", response: ListRewardRulesResponseSchema },
  updateRewardRule: {
    method: "PUT",
    path: "/rewards/rules/:activityType",
    body: UpdateRewardRuleRequestSchema,
    response: RewardRuleSchema,
  },
  resetRewardRules: { method: "POST", path: "/rewards/rules/reset", response: ListRewardRulesResponseSchema },
  listAchievements: { method: "GET", path: "/achievements", response: ListAchievementsResponseSchema },

  getWorld: { method: "GET", path: "/world", response: GetWorldResponseSchema },
  listNpcs: { method: "GET", path: "/world/npcs", response: ListNpcsResponseSchema },
  getNpc: { method: "GET", path: "/world/npcs/:id", response: GetNpcResponseSchema },
  getNpcThought: { method: "GET", path: "/world/npcs/:id/thought", response: NpcThoughtResponseSchema },
  listBuildings: { method: "GET", path: "/world/buildings", response: ListBuildingsResponseSchema },
  placeBuilding: {
    method: "POST",
    path: "/world/buildings",
    body: PlaceBuildingRequestSchema,
    response: PlaceBuildingResponseSchema,
  },
  placements: {
    method: "GET",
    path: "/world/buildings/placements",
    query: PlacementQuerySchema,
    response: PlacementResponseSchema,
  },
  worldLog: { method: "GET", path: "/world/log", query: WorldLogQuerySchema, response: WorldLogResponseSchema },
  getResearch: { method: "GET", path: "/world/research", response: ResearchResponseSchema },
  setResearch: { method: "PUT", path: "/world/research", body: SetResearchRequestSchema, response: ResearchResponseSchema },

  getSimulation: { method: "GET", path: "/simulation", response: SimulationResponseSchema },
  setSpeed: { method: "PUT", path: "/simulation/speed", body: SetSpeedRequestSchema, response: SimulationResponseSchema },
  pauseSimulation: { method: "POST", path: "/simulation/pause", response: SimulationResponseSchema },
  resumeSimulation: { method: "POST", path: "/simulation/resume", response: SimulationResponseSchema },
  saveSimulation: { method: "POST", path: "/simulation/save", response: SaveResponseSchema },
  stepSimulation: {
    method: "POST",
    path: "/simulation/step",
    body: StepSimulationRequestSchema,
    response: SimulationResponseSchema,
  },

  chat: { method: "POST", path: "/nexus/chat", body: ChatRequestSchema, response: ChatResponseSchema },
  listMessages: { method: "GET", path: "/nexus/messages", response: ListMessagesResponseSchema },
  dailySummary: {
    method: "GET",
    path: "/nexus/summary/daily",
    query: DailySummaryQuerySchema,
    response: DailySummaryResponseSchema,
  },
  suggestions: { method: "GET", path: "/nexus/suggestions", response: SuggestionsResponseSchema },
  getPersonality: { method: "GET", path: "/nexus/personality", response: NexusPersonalitySchema },
  updatePersonality: {
    method: "PUT",
    path: "/nexus/personality",
    body: UpdatePersonalityRequestSchema,
    response: NexusPersonalitySchema,
  },
  listMemories: { method: "GET", path: "/nexus/memories", response: ListMemoriesResponseSchema },
  createMemory: { method: "POST", path: "/nexus/memories", body: CreateMemoryRequestSchema, response: NexusMemorySchema },
  deleteMemory: { method: "DELETE", path: "/nexus/memories/:id" },
  listPermissions: { method: "GET", path: "/nexus/permissions", response: ListPermissionsResponseSchema },
  updatePermission: {
    method: "PUT",
    path: "/nexus/permissions/:scope",
    body: UpdatePermissionRequestSchema,
    response: PermissionGrantSchema,
  },
  providers: { method: "GET", path: "/nexus/providers", response: ProvidersResponseSchema },
} as const;

export type ApiRouteName = keyof typeof API_ROUTES;

// Convenient inferred types for clients.
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type MetaResponse = z.infer<typeof MetaResponseSchema>;
export type UpdatePlayerRequest = z.input<typeof UpdatePlayerRequestSchema>;
export type PausePlayerRequest = z.input<typeof PausePlayerRequestSchema>;
export type UseItemResponse = z.infer<typeof UseItemResponseSchema>;
export type ListQuestsQuery = z.input<typeof ListQuestsQuerySchema>;
export type ListQuestsResponse = z.infer<typeof ListQuestsResponseSchema>;
export type CreateQuestRequest = z.input<typeof CreateQuestRequestSchema>;
export type UpdateQuestRequest = z.input<typeof UpdateQuestRequestSchema>;
export type CompleteQuestRequest = z.input<typeof CompleteQuestRequestSchema>;
export type CompleteQuestResponse = z.infer<typeof CompleteQuestResponseSchema>;
export type GenerateQuestsRequest = z.input<typeof GenerateQuestsRequestSchema>;
export type ListCompletionsResponse = z.infer<typeof ListCompletionsResponseSchema>;
export type LogActivityRequest = z.input<typeof LogActivityRequestSchema>;
export type LogActivityResponse = z.infer<typeof LogActivityResponseSchema>;
export type ListActivitiesResponse = z.infer<typeof ListActivitiesResponseSchema>;
export type ListRewardRulesResponse = z.infer<typeof ListRewardRulesResponseSchema>;
export type UpdateRewardRuleRequest = z.input<typeof UpdateRewardRuleRequestSchema>;
export type ListAchievementsResponse = z.infer<typeof ListAchievementsResponseSchema>;
export type GetWorldResponse = z.infer<typeof GetWorldResponseSchema>;
export type ListNpcsResponse = z.infer<typeof ListNpcsResponseSchema>;
export type GetNpcResponse = z.infer<typeof GetNpcResponseSchema>;
export type ListBuildingsResponse = z.infer<typeof ListBuildingsResponseSchema>;
export type PlaceBuildingRequest = z.input<typeof PlaceBuildingRequestSchema>;
export type PlaceBuildingResponse = z.infer<typeof PlaceBuildingResponseSchema>;
export type PlacementResponse = z.infer<typeof PlacementResponseSchema>;
export type WorldLogResponse = z.infer<typeof WorldLogResponseSchema>;
export type ResearchResponse = z.infer<typeof ResearchResponseSchema>;
export type SetResearchRequest = z.input<typeof SetResearchRequestSchema>;
export type SetSpeedRequest = z.input<typeof SetSpeedRequestSchema>;
export type StepSimulationRequest = z.input<typeof StepSimulationRequestSchema>;
export type SaveResponse = z.infer<typeof SaveResponseSchema>;
export type ChatRequest = z.input<typeof ChatRequestSchema>;
export type ChatResponse = z.infer<typeof ChatResponseSchema>;
export type ListMessagesResponse = z.infer<typeof ListMessagesResponseSchema>;
export type SuggestionsResponse = z.infer<typeof SuggestionsResponseSchema>;
export type UpdatePersonalityRequest = z.input<typeof UpdatePersonalityRequestSchema>;
export type ListMemoriesResponse = z.infer<typeof ListMemoriesResponseSchema>;
export type CreateMemoryRequest = z.input<typeof CreateMemoryRequestSchema>;
export type ListPermissionsResponse = z.infer<typeof ListPermissionsResponseSchema>;
export type UpdatePermissionRequest = z.input<typeof UpdatePermissionRequestSchema>;
export type ProvidersResponse = z.infer<typeof ProvidersResponseSchema>;
