import {
  NexusPersonalitySchema,
  type AiProviderStatus,
  type ChatResponse,
  type DailySummary,
  type DayKey,
  type NexusMemory,
  type NexusMemoryKind,
  type NexusMessage,
  type NexusPersonality,
  type NpcThought,
  type PermissionGrant,
  type PermissionLevel,
  type PermissionScope,
  type ProvidersResponse,
  type QuestDraft,
  type QuestView,
  type WorldState,
} from "@universe/shared";
import {
  DEFAULT_PERSONALITY,
  Nexus,
  NpcThinker,
  PERMISSION_DESCRIPTIONS,
  buildDailySummary,
  checkPermission,
  createProviders,
  generateQuestDrafts,
  normalizePermissions,
  permissionGrants,
  providerStatus,
  scopeForProvider,
  type AiProvider,
  type FetchFn,
  type NexusContext,
  type PermissionLevels,
  type ProviderConfig,
} from "@universe/ai";
import { dayKeyOf } from "@universe/simulation";
import type { Storage } from "@universe/database";
import { ApiError } from "../lib/errors.js";
import { newId, type Clock } from "../lib/util.js";
import type { RealtimeHub } from "../realtime/hub.js";
import type { PlayerService } from "./player.js";
import type { QuestService } from "./quests.js";
import type { Logger, WorldRunner } from "./world.js";

const PERSONALITY_KEY = "nexus.personality";
const PERMISSIONS_KEY = "nexus.permissions";
const HISTORY_LIMIT = 100;
const PROBE_TTL_MS = 30_000;

export interface NexusServiceConfig extends ProviderConfig {
  AI_NPC_MAX_CALLS_PER_HOUR: number;
}

export class NexusService {
  private readonly providers: { active: AiProvider; all: AiProvider[] };
  private readonly nexus: Nexus;
  private readonly thinker: NpcThinker;
  private permissionCache: PermissionLevels = normalizePermissions(null);
  private probeCache = new Map<string, { at: number; available: boolean }>();

  constructor(
    private readonly storage: Storage,
    private readonly players: PlayerService,
    private readonly quests: QuestService,
    private readonly world: WorldRunner,
    private readonly clock: Clock,
    private readonly hub: RealtimeHub,
    config: NexusServiceConfig,
    logger: Logger,
    fetchFn?: FetchFn,
  ) {
    this.providers = createProviders(config, fetchFn);
    this.nexus = new Nexus({ provider: this.providers.active, logger });
    this.thinker = new NpcThinker({
      provider: this.providers.active,
      permissions: () => this.permissionCache,
      maxCallsPerHour: config.AI_NPC_MAX_CALLS_PER_HOUR,
    });
  }

  async init(): Promise<void> {
    this.permissionCache = await this.permissions();
  }

  // ---------------------------------------------------------------- settings

  async personality(): Promise<NexusPersonality> {
    const parsed = NexusPersonalitySchema.safeParse(await this.storage.getSetting(PERSONALITY_KEY));
    return parsed.success ? parsed.data : DEFAULT_PERSONALITY;
  }

  async updatePersonality(patch: Partial<NexusPersonality>): Promise<NexusPersonality> {
    const next = NexusPersonalitySchema.parse({ ...(await this.personality()), ...stripUndefined(patch) });
    await this.storage.setSetting(PERSONALITY_KEY, next);
    return next;
  }

  async permissions(): Promise<PermissionLevels> {
    return normalizePermissions(await this.storage.getSetting(PERMISSIONS_KEY));
  }

  async permissionList(): Promise<PermissionGrant[]> {
    return permissionGrants(await this.permissions());
  }

  async setPermission(scope: PermissionScope, level: PermissionLevel): Promise<PermissionGrant> {
    const next = { ...(await this.permissions()), [scope]: level };
    await this.storage.setSetting(PERMISSIONS_KEY, next);
    this.permissionCache = next;
    return { scope, level, description: PERMISSION_DESCRIPTIONS[scope] };
  }

  /** Throws PERMISSION_DENIED unless the scope is `allow`. */
  async requirePermission(scope: PermissionScope): Promise<void> {
    const decision = checkPermission(await this.permissions(), scope);
    if (decision === "allowed") return;
    throw new ApiError(
      "PERMISSION_DENIED",
      decision === "needsApproval"
        ? `Nexus braucht dafür deine Erlaubnis (${PERMISSION_DESCRIPTIONS[scope]}).`
        : `Nexus darf das nicht: ${PERMISSION_DESCRIPTIONS[scope]} ist gesperrt.`,
      { scope, level: decision === "needsApproval" ? "ask" : "deny" },
    );
  }

  // ---------------------------------------------------------------- memories

  async memories(): Promise<NexusMemory[]> {
    return this.storage.listMemories(this.players.id);
  }

  async createMemory(input: { content: string; kind: NexusMemoryKind; source?: "user" | "nexus"; importance?: number }): Promise<NexusMemory> {
    const memory: NexusMemory = {
      id: newId("mem"),
      kind: input.kind,
      content: input.content,
      source: input.source ?? "user",
      importance: input.importance ?? 0.6,
      createdAt: this.clock.now().toISOString(),
    };
    await this.storage.saveMemory(this.players.id, memory);
    return memory;
  }

  async deleteMemory(id: string): Promise<void> {
    if (!(await this.storage.deleteMemory(this.players.id, id))) throw new ApiError("NOT_FOUND", "Erinnerung nicht gefunden.");
  }

  // ---------------------------------------------------------------- chat

  private worldState(): WorldState {
    // Read-only use; Nexus never mutates the world.
    return this.world.engine.peek() as WorldState;
  }

  async context(): Promise<NexusContext> {
    const player = await this.players.load();
    const now = this.clock.now();
    const since = new Date(now.getTime() - 8 * 86_400_000).toISOString();
    const [personality, permissions, quests, completions, activities, memories] = await Promise.all([
      this.personality(),
      this.permissions(),
      this.quests.views({ status: "all" }),
      this.storage.listCompletions(this.players.id, { since, limit: 500 }),
      this.storage.listActivities(this.players.id, { limit: 300 }),
      this.memories(),
    ]);
    this.permissionCache = permissions;
    return {
      now,
      timeZone: player.settings.timezone,
      personality,
      permissions,
      player,
      quests: quests.filter((q: QuestView) => q.status !== "archived"),
      completions,
      activities,
      memories,
      world: this.worldState(),
    };
  }

  async chat(text: string): Promise<ChatResponse> {
    const ctx = await this.context();
    const history = await this.storage.listNexusMessages(this.players.id, 20);
    const reply = await this.nexus.chat(ctx, text, history);

    // Execute side effects requested by the rules (permission already checked there).
    for (const effect of reply.effects) {
      if (effect.type === "storeMemory") {
        const memory = await this.createMemory({ ...effect.memory, source: "nexus" });
        const action = reply.actions.find((a) => a.type === "memoryStored" && a.payload.content === memory.content);
        if (action) action.payload.memoryId = memory.id;
      } else {
        await this.storage.deleteMemory(this.players.id, effect.memoryId);
      }
    }

    const createdAt = this.clock.now().toISOString();
    const userMessage: NexusMessage = {
      id: newId("msg"),
      role: "user",
      content: text,
      createdAt,
      intent: reply.intent,
      provider: null,
      actions: [],
    };
    const replyMessage: NexusMessage = {
      id: newId("msg"),
      role: "assistant",
      content: reply.text,
      createdAt,
      intent: reply.intent,
      provider: reply.provider,
      actions: reply.actions,
    };
    await this.storage.appendNexusMessages(this.players.id, [userMessage, replyMessage]);
    this.hub.emit("nexus.message", userMessage);
    this.hub.emit("nexus.message", replyMessage);
    return { userMessage, reply: replyMessage, suggestions: reply.suggestions };
  }

  async messages(): Promise<NexusMessage[]> {
    return this.storage.listNexusMessages(this.players.id, HISTORY_LIMIT);
  }

  // ---------------------------------------------------------------- summaries & quests

  async suggestions(count = 3): Promise<QuestDraft[]> {
    await this.requirePermission("player.read");
    const ctx = await this.context();
    return generateQuestDrafts({
      now: ctx.now,
      timeZone: ctx.timeZone,
      player: ctx.player,
      quests: ctx.quests,
      world: checkPermission(ctx.permissions, "world.read") === "allowed" ? ctx.world : null,
      count,
    });
  }

  /** `POST /quests/generate`: stores drafts as `generated` quests (needs `quests.write`). */
  async generateQuests(count: number): Promise<QuestView[]> {
    await this.requirePermission("quests.write");
    return this.quests.createFromDrafts(await this.suggestions(count));
  }

  async dailySummary(day?: DayKey): Promise<DailySummary> {
    await this.requirePermission("player.read");
    const ctx = await this.context();
    const dayKey = day ?? dayKeyOf(ctx.now, ctx.timeZone);
    const dayStart = new Date(`${dayKey}T00:00:00.000Z`).getTime();
    const [completions, activities] = await Promise.all([
      this.storage.listCompletions(this.players.id, { since: new Date(dayStart - 86_400_000).toISOString(), limit: 1000 }),
      this.storage.listActivities(this.players.id, { dayKey, limit: 500 }),
    ]);
    const suggestions = dayKey === dayKeyOf(ctx.now, ctx.timeZone) ? await this.suggestions(2) : [];
    return buildDailySummary({
      dayKey,
      now: ctx.now,
      timeZone: ctx.timeZone,
      player: ctx.player,
      quests: ctx.quests,
      completions,
      activities,
      world: ctx.world ?? this.worldState(),
      suggestions,
      personality: ctx.personality,
    });
  }

  // ---------------------------------------------------------------- providers & NPC thoughts

  async providerStatus(): Promise<ProvidersResponse> {
    const permissions = await this.permissions();
    const statuses: AiProviderStatus[] = [];
    for (const provider of this.providers.all) {
      let available: boolean | null = null;
      // Never contact a provider the user has not allowed (no surprise network calls / costs).
      if (provider.id === "rules") available = true;
      else if (provider.isEnabled() && checkPermission(permissions, scopeForProvider(provider)) === "allowed") {
        const cached = this.probeCache.get(provider.id);
        if (cached && Date.now() - cached.at < PROBE_TTL_MS) available = cached.available;
        else {
          available = await provider.probe();
          this.probeCache.set(provider.id, { at: Date.now(), available });
        }
      }
      statuses.push(providerStatus(provider, available));
    }
    return { active: this.providers.active.id, providers: statuses };
  }

  async npcThought(npcId: string): Promise<NpcThought> {
    await this.requirePermission("world.read");
    const npc = this.world.requireNpc(npcId);
    return this.thinker.think(structuredClone(npc), this.worldState());
  }
}

function stripUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
