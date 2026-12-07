import type { ActivityEntry, NexusMemory, NexusMessage, PlayerState, Quest, QuestCompletion, RewardRule } from "@universe/shared";
import { DuplicateError, VersionConflictError } from "./errors.js";
import type {
  ActivityQuery,
  CompletionQuery,
  RewardCommit,
  RewardCommitResult,
  Storage,
  StorageDriver,
  StoredWorldSnapshot,
  WorldGrantRecord,
  WorldSnapshotInput,
} from "./types.js";

export interface MemoryData {
  formatVersion: 1;
  players: Record<string, PlayerState>;
  quests: { playerId: string; quest: Quest }[];
  completions: QuestCompletion[];
  activities: ActivityEntry[];
  rewardRules: RewardRule[];
  snapshots: StoredWorldSnapshot[];
  grants: WorldGrantRecord[];
  nexusMessages: { playerId: string; message: NexusMessage }[];
  memories: { playerId: string; memory: NexusMemory }[];
  settings: Record<string, unknown>;
  sequences: { snapshot: number; grant: number };
}

export function emptyMemoryData(): MemoryData {
  return {
    formatVersion: 1,
    players: {},
    quests: [],
    completions: [],
    activities: [],
    rewardRules: [],
    snapshots: [],
    grants: [],
    nexusMessages: [],
    memories: [],
    settings: {},
    sequences: { snapshot: 0, grant: 0 },
  };
}

const MAX_MESSAGES_PER_PLAYER = 1000;
const clone = <T>(value: T): T => structuredClone(value);
const newestFirst = <T extends { createdAt?: string; completedAt?: string }>(a: T, b: T) =>
  (b.completedAt ?? b.createdAt ?? "").localeCompare(a.completedAt ?? a.createdAt ?? "");

/**
 * In-memory storage. Used for tests and as the base of FileStorage. Every method works on
 * deep copies, and `commitReward` validates all constraints before mutating anything, so it is
 * atomic within the single-threaded event loop.
 */
export class MemoryStorage implements Storage {
  readonly driver: StorageDriver = "memory";
  protected data: MemoryData;

  constructor(initial?: MemoryData) {
    this.data = initial ? clone(initial) : emptyMemoryData();
  }

  async init(): Promise<void> {}
  async close(): Promise<void> {}

  /** Hook for persistent subclasses; called after every successful mutation. */
  protected async afterMutation(): Promise<void> {}

  // ---------------- Player ----------------

  async getPlayer(id: string): Promise<PlayerState | null> {
    const p = this.data.players[id];
    return p ? clone(p) : null;
  }

  async savePlayer(player: PlayerState, expectedVersion: number | null): Promise<PlayerState> {
    const saved = this.applyPlayer(player, expectedVersion);
    await this.afterMutation();
    return clone(saved);
  }

  private checkPlayerVersion(id: string, expectedVersion: number | null): void {
    const existing = this.data.players[id];
    if (expectedVersion === null) {
      if (existing) throw new DuplicateError("player", `Player ${id} already exists`);
    } else if (!existing || existing.version !== expectedVersion) {
      throw new VersionConflictError(`Player ${id} was modified concurrently`);
    }
  }

  private applyPlayer(player: PlayerState, expectedVersion: number | null): PlayerState {
    this.checkPlayerVersion(player.id, expectedVersion);
    const saved = { ...clone(player), version: expectedVersion === null ? 1 : expectedVersion + 1 };
    this.data.players[player.id] = saved;
    return saved;
  }

  // ---------------- Quests ----------------

  async listQuests(playerId: string): Promise<Quest[]> {
    return this.data.quests
      .filter((q) => q.playerId === playerId)
      .map((q) => clone(q.quest))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }

  async getQuest(id: string): Promise<Quest | null> {
    const entry = this.data.quests.find((q) => q.quest.id === id);
    return entry ? clone(entry.quest) : null;
  }

  async saveQuest(playerId: string, quest: Quest): Promise<void> {
    this.upsertQuest(playerId, quest);
    await this.afterMutation();
  }

  private upsertQuest(playerId: string, quest: Quest): void {
    const index = this.data.quests.findIndex((q) => q.quest.id === quest.id);
    const entry = { playerId, quest: clone(quest) };
    if (index >= 0) this.data.quests[index] = entry;
    else this.data.quests.push(entry);
  }

  // ---------------- Completions & activities ----------------

  async listCompletions(playerId: string, query: CompletionQuery = {}): Promise<QuestCompletion[]> {
    return this.data.completions
      .filter(
        (c) =>
          c.playerId === playerId &&
          (!query.questId || c.questId === query.questId) &&
          (!query.since || c.completedAt >= query.since),
      )
      .sort(newestFirst)
      .slice(0, query.limit ?? Number.MAX_SAFE_INTEGER)
      .map(clone);
  }

  async findCompletionByIdempotencyKey(key: string): Promise<QuestCompletion | null> {
    const c = this.data.completions.find((x) => x.idempotencyKey === key);
    return c ? clone(c) : null;
  }

  async listActivities(playerId: string, query: ActivityQuery = {}): Promise<ActivityEntry[]> {
    return this.data.activities
      .filter((a) => a.playerId === playerId && (!query.dayKey || a.dayKey === query.dayKey))
      .sort(newestFirst)
      .slice(0, query.limit ?? Number.MAX_SAFE_INTEGER)
      .map(clone);
  }

  async findActivityByIdempotencyKey(key: string): Promise<ActivityEntry | null> {
    const a = this.data.activities.find((x) => x.idempotencyKey === key);
    return a ? clone(a) : null;
  }

  async commitReward(commit: RewardCommit): Promise<RewardCommitResult> {
    // 1. Validate every constraint first (no partial writes).
    this.checkPlayerVersion(commit.player.id, commit.expectedVersion);
    const { completion, activity } = commit;
    if (completion) {
      if (this.data.completions.some((c) => c.questId === completion.questId && c.periodKey === completion.periodKey)) {
        throw new DuplicateError("completion", "Quest already completed in this period");
      }
      if (completion.idempotencyKey && this.data.completions.some((c) => c.idempotencyKey === completion.idempotencyKey)) {
        throw new DuplicateError("idempotencyKey");
      }
    }
    if (activity?.idempotencyKey && this.data.activities.some((a) => a.idempotencyKey === activity.idempotencyKey)) {
      throw new DuplicateError("idempotencyKey");
    }
    if (activity && this.data.activities.some((a) => a.id === activity.id)) throw new DuplicateError("activity");

    // 2. Apply.
    const player = this.applyPlayer(commit.player, commit.expectedVersion);
    if (completion) this.data.completions.push(clone(completion));
    if (activity) this.data.activities.push(clone(activity));
    if (commit.quest) {
      const owner = this.data.quests.find((q) => q.quest.id === commit.quest!.id)?.playerId ?? commit.player.id;
      this.upsertQuest(owner, commit.quest);
    }
    let grant: WorldGrantRecord | null = null;
    if (commit.worldGrant) {
      this.data.sequences.grant += 1;
      grant = { ...clone(commit.worldGrant), seq: this.data.sequences.grant, createdAt: new Date().toISOString() };
      this.data.grants.push(grant);
    }
    await this.afterMutation();
    return { player: clone(player), worldGrant: grant ? clone(grant) : null };
  }

  // ---------------- Reward rules ----------------

  async listRewardRules(): Promise<RewardRule[]> {
    return this.data.rewardRules.map(clone);
  }

  async saveRewardRule(rule: RewardRule): Promise<void> {
    const index = this.data.rewardRules.findIndex((r) => r.activityType === rule.activityType);
    if (index >= 0) this.data.rewardRules[index] = clone(rule);
    else this.data.rewardRules.push(clone(rule));
    await this.afterMutation();
  }

  async replaceRewardRules(rules: RewardRule[]): Promise<void> {
    this.data.rewardRules = rules.map(clone);
    await this.afterMutation();
  }

  // ---------------- World ----------------

  async saveWorldSnapshot(snapshot: WorldSnapshotInput, retain: number): Promise<StoredWorldSnapshot> {
    this.data.sequences.snapshot += 1;
    const stored: StoredWorldSnapshot = {
      ...snapshot,
      id: this.data.sequences.snapshot,
      savedAt: new Date().toISOString(),
    };
    this.data.snapshots.push(stored);
    const own = this.data.snapshots.filter((s) => s.worldId === snapshot.worldId).sort((a, b) => b.id - a.id);
    const keep = new Set(own.slice(0, Math.max(1, retain)).map((s) => s.id));
    this.data.snapshots = this.data.snapshots.filter((s) => s.worldId !== snapshot.worldId || keep.has(s.id));
    await this.afterMutation();
    return clone(stored);
  }

  async listWorldSnapshots(worldId: string, limit: number): Promise<StoredWorldSnapshot[]> {
    return this.data.snapshots
      .filter((s) => s.worldId === worldId)
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map(clone);
  }

  async listWorldGrants(worldId: string, afterSeq: number): Promise<WorldGrantRecord[]> {
    return this.data.grants
      .filter((g) => g.worldId === worldId && g.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq)
      .map(clone);
  }

  // ---------------- Nexus ----------------

  async appendNexusMessages(playerId: string, messages: NexusMessage[]): Promise<void> {
    for (const message of messages) this.data.nexusMessages.push({ playerId, message: clone(message) });
    const own = this.data.nexusMessages.filter((m) => m.playerId === playerId);
    if (own.length > MAX_MESSAGES_PER_PLAYER) {
      const drop = new Set(own.slice(0, own.length - MAX_MESSAGES_PER_PLAYER));
      this.data.nexusMessages = this.data.nexusMessages.filter((m) => !drop.has(m));
    }
    await this.afterMutation();
  }

  async listNexusMessages(playerId: string, limit: number): Promise<NexusMessage[]> {
    const own = this.data.nexusMessages.filter((m) => m.playerId === playerId).map((m) => m.message);
    return own.slice(Math.max(0, own.length - limit)).map(clone);
  }

  async saveMemory(playerId: string, memory: NexusMemory): Promise<void> {
    const index = this.data.memories.findIndex((m) => m.memory.id === memory.id);
    const entry = { playerId, memory: clone(memory) };
    if (index >= 0) this.data.memories[index] = entry;
    else this.data.memories.push(entry);
    await this.afterMutation();
  }

  async listMemories(playerId: string): Promise<NexusMemory[]> {
    return this.data.memories.filter((m) => m.playerId === playerId).map((m) => clone(m.memory));
  }

  async deleteMemory(playerId: string, id: string): Promise<boolean> {
    const before = this.data.memories.length;
    this.data.memories = this.data.memories.filter((m) => !(m.playerId === playerId && m.memory.id === id));
    const deleted = this.data.memories.length < before;
    if (deleted) await this.afterMutation();
    return deleted;
  }

  // ---------------- Settings ----------------

  async getSetting(key: string): Promise<unknown> {
    return key in this.data.settings ? clone(this.data.settings[key]) : null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    this.data.settings[key] = clone(value);
    await this.afterMutation();
  }
}
