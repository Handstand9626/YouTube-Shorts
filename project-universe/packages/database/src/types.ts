import type {
  ActivityEntry,
  NexusMemory,
  NexusMessage,
  PlayerState,
  Quest,
  QuestCompletion,
  ResourceBag,
  RewardRule,
} from "@universe/shared";

export type StorageDriver = "postgres" | "file" | "memory";

export interface WorldSnapshotInput {
  worldId: string;
  tick: number;
  schemaVersion: number;
  /** sha256 of `data`. */
  checksum: string;
  /** Exact JSON text of the WorldState. */
  data: string;
}

export interface StoredWorldSnapshot extends WorldSnapshotInput {
  id: number;
  savedAt: string;
}

export interface NewWorldGrant {
  worldId: string;
  /** e.g. `quest`, `activity`, `item`. */
  source: string;
  sourceId: string;
  resources: ResourceBag;
}

export interface WorldGrantRecord extends NewWorldGrant {
  /** Monotonic sequence number (outbox order). */
  seq: number;
  createdAt: string;
}

/**
 * Everything that must be persisted atomically when a reward is granted.
 * Either all of it is stored or nothing (DuplicateError / VersionConflictError).
 */
export interface RewardCommit {
  /** New player state. Its `version` is ignored; the stored version becomes expectedVersion + 1. */
  player: PlayerState;
  expectedVersion: number;
  completion?: QuestCompletion;
  activity?: ActivityEntry;
  /** Optional quest update in the same transaction (e.g. once-quest → completed). */
  quest?: Quest;
  worldGrant?: NewWorldGrant;
}

export interface RewardCommitResult {
  player: PlayerState;
  worldGrant: WorldGrantRecord | null;
}

export interface CompletionQuery {
  questId?: string;
  limit?: number;
  /** ISO timestamp; only completions at/after it. */
  since?: string;
}

export interface ActivityQuery {
  limit?: number;
  dayKey?: string;
}

/** Persistence boundary. All implementations must pass `runStorageContract` (contract.ts). */
export interface Storage {
  readonly driver: StorageDriver;
  init(): Promise<void>;
  close(): Promise<void>;

  // Player document
  getPlayer(id: string): Promise<PlayerState | null>;
  /**
   * Insert (`expectedVersion === null`) or optimistic update. Returns the stored player with
   * the new version. Throws VersionConflictError / DuplicateError.
   */
  savePlayer(player: PlayerState, expectedVersion: number | null): Promise<PlayerState>;

  // Quests
  listQuests(playerId: string): Promise<Quest[]>;
  getQuest(id: string): Promise<Quest | null>;
  saveQuest(playerId: string, quest: Quest): Promise<void>;

  // Completions / activities (newest first)
  listCompletions(playerId: string, query?: CompletionQuery): Promise<QuestCompletion[]>;
  findCompletionByIdempotencyKey(key: string): Promise<QuestCompletion | null>;
  listActivities(playerId: string, query?: ActivityQuery): Promise<ActivityEntry[]>;
  findActivityByIdempotencyKey(key: string): Promise<ActivityEntry | null>;

  /** Atomic reward transaction (see RewardCommit). */
  commitReward(commit: RewardCommit): Promise<RewardCommitResult>;

  // Reward rules
  listRewardRules(): Promise<RewardRule[]>;
  saveRewardRule(rule: RewardRule): Promise<void>;
  replaceRewardRules(rules: RewardRule[]): Promise<void>;

  // World
  saveWorldSnapshot(snapshot: WorldSnapshotInput, retain: number): Promise<StoredWorldSnapshot>;
  /** Newest first. */
  listWorldSnapshots(worldId: string, limit: number): Promise<StoredWorldSnapshot[]>;
  /** Grants with seq > afterSeq, ascending. */
  listWorldGrants(worldId: string, afterSeq: number): Promise<WorldGrantRecord[]>;

  // Nexus
  appendNexusMessages(playerId: string, messages: NexusMessage[]): Promise<void>;
  /** The latest `limit` messages, oldest first. */
  listNexusMessages(playerId: string, limit: number): Promise<NexusMessage[]>;
  saveMemory(playerId: string, memory: NexusMemory): Promise<void>;
  listMemories(playerId: string): Promise<NexusMemory[]>;
  deleteMemory(playerId: string, id: string): Promise<boolean>;

  // Settings (key/value JSON)
  getSetting(key: string): Promise<unknown>;
  setSetting(key: string, value: unknown): Promise<void>;
}
