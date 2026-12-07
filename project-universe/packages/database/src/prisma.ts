import { PrismaPg } from "@prisma/adapter-pg";
import {
  ActivityEntrySchema,
  NexusMemorySchema,
  NexusMessageSchema,
  PlayerStateSchema,
  QuestCompletionSchema,
  QuestSchema,
  ResourceBagSchema,
  RewardRuleSchema,
  type ActivityEntry,
  type NexusMemory,
  type NexusMessage,
  type PlayerState,
  type Quest,
  type QuestCompletion,
  type RewardRule,
} from "@universe/shared";
import { Prisma, PrismaClient } from "./generated/prisma/client.js";
import { CorruptDataError, DuplicateError, VersionConflictError } from "./errors.js";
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

type Json = Prisma.InputJsonValue;
const json = (value: unknown): Json => value as Json;
const iso = (date: Date) => date.toISOString();

function parseOrCorrupt<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } }, value: unknown, what: string): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new CorruptDataError(`Stored ${what} failed validation`);
  return result.data;
}

function isUniqueViolation(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function uniqueTarget(error: Prisma.PrismaClientKnownRequestError): string {
  const meta = error.meta as { target?: unknown; modelName?: string } | undefined;
  const target = meta?.target;
  const text = Array.isArray(target) ? target.join(",") : String(target ?? "");
  return text || error.message;
}

// ---------------- Row mappers ----------------

type QuestRow = Prisma.QuestGetPayload<object>;
type CompletionRow = Prisma.QuestCompletionGetPayload<object>;
type ActivityRow = Prisma.ActivityEntryGetPayload<object>;

const toQuest = (row: QuestRow): Quest =>
  parseOrCorrupt(
    QuestSchema,
    {
      id: row.id,
      title: row.title,
      description: row.description,
      recurrence: row.recurrence,
      origin: row.origin,
      category: row.category,
      difficulty: row.difficulty,
      reward: row.reward,
      status: row.status,
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
      expiresAt: row.expiresAt ? iso(row.expiresAt) : null,
    },
    "quest",
  );

const questData = (playerId: string, q: Quest) => ({
  playerId,
  title: q.title,
  description: q.description,
  recurrence: q.recurrence,
  origin: q.origin,
  category: q.category,
  difficulty: q.difficulty,
  reward: json(q.reward),
  status: q.status,
  expiresAt: q.expiresAt ? new Date(q.expiresAt) : null,
  createdAt: new Date(q.createdAt),
  updatedAt: new Date(q.updatedAt),
});

const toCompletion = (row: CompletionRow): QuestCompletion =>
  parseOrCorrupt(
    QuestCompletionSchema,
    {
      id: row.id,
      questId: row.questId,
      playerId: row.playerId,
      periodKey: row.periodKey,
      idempotencyKey: row.idempotencyKey,
      reward: row.reward,
      completedAt: iso(row.completedAt),
    },
    "quest completion",
  );

const toActivity = (row: ActivityRow): ActivityEntry =>
  parseOrCorrupt(
    ActivityEntrySchema,
    {
      id: row.id,
      playerId: row.playerId,
      type: row.type,
      minutes: row.minutes,
      count: row.count,
      note: row.note,
      reward: row.reward,
      idempotencyKey: row.idempotencyKey,
      dayKey: row.dayKey,
      createdAt: iso(row.createdAt),
    },
    "activity",
  );

/** PostgreSQL storage via Prisma 7 (driver adapter `@prisma/adapter-pg`). */
export class PrismaStorage implements Storage {
  readonly driver: StorageDriver = "postgres";
  private readonly prisma: PrismaClient;

  constructor(databaseUrl: string) {
    this.prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  }

  async init(): Promise<void> {
    await this.prisma.$connect();
    // Fail fast with a clear message if migrations were not applied.
    try {
      await this.prisma.setting.findFirst();
    } catch (error) {
      throw new Error(
        `Database not ready (${(error as Error).message.split("\n")[0]}). Run \`pnpm db:deploy\` first.`,
      );
    }
  }

  async close(): Promise<void> {
    await this.prisma.$disconnect();
  }

  // ---------------- Player ----------------

  async getPlayer(id: string): Promise<PlayerState | null> {
    const row = await this.prisma.player.findUnique({ where: { id } });
    if (!row) return null;
    return parseOrCorrupt(PlayerStateSchema, { ...(row.data as object), version: row.version }, "player");
  }

  async savePlayer(player: PlayerState, expectedVersion: number | null): Promise<PlayerState> {
    return this.writePlayer(this.prisma, player, expectedVersion);
  }

  private async writePlayer(
    db: Prisma.TransactionClient | PrismaClient,
    player: PlayerState,
    expectedVersion: number | null,
  ): Promise<PlayerState> {
    const version = expectedVersion === null ? 1 : expectedVersion + 1;
    const saved = { ...player, version };
    if (expectedVersion === null) {
      try {
        await db.player.create({ data: { id: player.id, data: json(saved), version } });
      } catch (error) {
        if (isUniqueViolation(error)) throw new DuplicateError("player");
        throw error;
      }
    } else {
      const result = await db.player.updateMany({
        where: { id: player.id, version: expectedVersion },
        data: { data: json(saved), version },
      });
      if (result.count !== 1) throw new VersionConflictError(`Player ${player.id} was modified concurrently`);
    }
    return saved;
  }

  // ---------------- Quests ----------------

  async listQuests(playerId: string): Promise<Quest[]> {
    const rows = await this.prisma.quest.findMany({ where: { playerId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    return rows.map(toQuest);
  }

  async getQuest(id: string): Promise<Quest | null> {
    const row = await this.prisma.quest.findUnique({ where: { id } });
    return row ? toQuest(row) : null;
  }

  async saveQuest(playerId: string, quest: Quest): Promise<void> {
    const data = questData(playerId, quest);
    await this.prisma.quest.upsert({ where: { id: quest.id }, create: { id: quest.id, ...data }, update: data });
  }

  // ---------------- Completions & activities ----------------

  async listCompletions(playerId: string, query: CompletionQuery = {}): Promise<QuestCompletion[]> {
    const rows = await this.prisma.questCompletion.findMany({
      where: {
        playerId,
        ...(query.questId ? { questId: query.questId } : {}),
        ...(query.since ? { completedAt: { gte: new Date(query.since) } } : {}),
      },
      orderBy: { completedAt: "desc" },
      ...(query.limit ? { take: query.limit } : {}),
    });
    return rows.map(toCompletion);
  }

  async findCompletionByIdempotencyKey(key: string): Promise<QuestCompletion | null> {
    const row = await this.prisma.questCompletion.findUnique({ where: { idempotencyKey: key } });
    return row ? toCompletion(row) : null;
  }

  async listActivities(playerId: string, query: ActivityQuery = {}): Promise<ActivityEntry[]> {
    const rows = await this.prisma.activityEntry.findMany({
      where: { playerId, ...(query.dayKey ? { dayKey: query.dayKey } : {}) },
      orderBy: { createdAt: "desc" },
      ...(query.limit ? { take: query.limit } : {}),
    });
    return rows.map(toActivity);
  }

  async findActivityByIdempotencyKey(key: string): Promise<ActivityEntry | null> {
    const row = await this.prisma.activityEntry.findUnique({ where: { idempotencyKey: key } });
    return row ? toActivity(row) : null;
  }

  async commitReward(commit: RewardCommit): Promise<RewardCommitResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const player = await this.writePlayer(tx, commit.player, commit.expectedVersion);
        if (commit.completion) {
          const c = commit.completion;
          await tx.questCompletion.create({
            data: {
              id: c.id,
              questId: c.questId,
              playerId: c.playerId,
              periodKey: c.periodKey,
              idempotencyKey: c.idempotencyKey,
              reward: json(c.reward),
              completedAt: new Date(c.completedAt),
            },
          });
        }
        if (commit.activity) {
          const a = commit.activity;
          await tx.activityEntry.create({
            data: {
              id: a.id,
              playerId: a.playerId,
              type: a.type,
              minutes: a.minutes,
              count: a.count,
              note: a.note,
              reward: json(a.reward),
              idempotencyKey: a.idempotencyKey,
              dayKey: a.dayKey,
              createdAt: new Date(a.createdAt),
            },
          });
        }
        if (commit.quest) {
          const existing = await tx.quest.findUnique({ where: { id: commit.quest.id }, select: { playerId: true } });
          const data = questData(existing?.playerId ?? commit.player.id, commit.quest);
          await tx.quest.upsert({ where: { id: commit.quest.id }, create: { id: commit.quest.id, ...data }, update: data });
        }
        let worldGrant: WorldGrantRecord | null = null;
        if (commit.worldGrant) {
          const row = await tx.worldGrant.create({
            data: {
              worldId: commit.worldGrant.worldId,
              source: commit.worldGrant.source,
              sourceId: commit.worldGrant.sourceId,
              resources: json(commit.worldGrant.resources),
            },
          });
          worldGrant = { ...commit.worldGrant, seq: row.seq, createdAt: iso(row.createdAt) };
        }
        return { player, worldGrant };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const target = uniqueTarget(error);
        if (target.includes("idempotencyKey")) throw new DuplicateError("idempotencyKey");
        if (target.includes("periodKey") || target.includes("questId")) throw new DuplicateError("completion");
        throw new DuplicateError("activity");
      }
      throw error;
    }
  }

  // ---------------- Reward rules ----------------

  async listRewardRules(): Promise<RewardRule[]> {
    const rows = await this.prisma.rewardRule.findMany({ orderBy: { activityType: "asc" } });
    return rows.map((row) => parseOrCorrupt(RewardRuleSchema, row, "reward rule"));
  }

  async saveRewardRule(rule: RewardRule): Promise<void> {
    const data = { ...rule, reward: json(rule.reward) };
    await this.prisma.rewardRule.upsert({ where: { activityType: rule.activityType }, create: data, update: data });
  }

  async replaceRewardRules(rules: RewardRule[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.rewardRule.deleteMany({}),
      this.prisma.rewardRule.createMany({ data: rules.map((r) => ({ ...r, reward: json(r.reward) })) }),
    ]);
  }

  // ---------------- World ----------------

  async saveWorldSnapshot(snapshot: WorldSnapshotInput, retain: number): Promise<StoredWorldSnapshot> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.worldSnapshot.create({ data: snapshot });
      const keep = await tx.worldSnapshot.findMany({
        where: { worldId: snapshot.worldId },
        orderBy: { id: "desc" },
        take: Math.max(1, retain),
        select: { id: true },
      });
      await tx.worldSnapshot.deleteMany({
        where: { worldId: snapshot.worldId, id: { notIn: keep.map((k) => k.id) } },
      });
      return { ...snapshot, id: row.id, savedAt: iso(row.savedAt) };
    });
  }

  async listWorldSnapshots(worldId: string, limit: number): Promise<StoredWorldSnapshot[]> {
    const rows = await this.prisma.worldSnapshot.findMany({ where: { worldId }, orderBy: { id: "desc" }, take: limit });
    return rows.map((r) => ({
      id: r.id,
      worldId: r.worldId,
      tick: r.tick,
      schemaVersion: r.schemaVersion,
      checksum: r.checksum,
      data: r.data,
      savedAt: iso(r.savedAt),
    }));
  }

  async listWorldGrants(worldId: string, afterSeq: number): Promise<WorldGrantRecord[]> {
    const rows = await this.prisma.worldGrant.findMany({
      where: { worldId, seq: { gt: afterSeq } },
      orderBy: { seq: "asc" },
    });
    return rows.map((r) => ({
      seq: r.seq,
      worldId: r.worldId,
      source: r.source,
      sourceId: r.sourceId,
      resources: parseOrCorrupt(ResourceBagSchema, r.resources, "world grant"),
      createdAt: iso(r.createdAt),
    }));
  }

  // ---------------- Nexus ----------------

  async appendNexusMessages(playerId: string, messages: NexusMessage[]): Promise<void> {
    if (messages.length === 0) return;
    await this.prisma.nexusMessage.createMany({
      data: messages.map((m) => ({
        id: m.id,
        playerId,
        role: m.role,
        content: m.content,
        intent: m.intent,
        provider: m.provider,
        actions: json(m.actions),
        createdAt: new Date(m.createdAt),
      })),
    });
  }

  async listNexusMessages(playerId: string, limit: number): Promise<NexusMessage[]> {
    const rows = await this.prisma.nexusMessage.findMany({
      where: { playerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return rows
      .reverse()
      .map((r) =>
        parseOrCorrupt(
          NexusMessageSchema,
          { ...r, createdAt: iso(r.createdAt), playerId: undefined },
          "nexus message",
        ),
      );
  }

  async saveMemory(playerId: string, memory: NexusMemory): Promise<void> {
    const data = { ...memory, playerId, createdAt: new Date(memory.createdAt) };
    await this.prisma.nexusMemory.upsert({ where: { id: memory.id }, create: data, update: data });
  }

  async listMemories(playerId: string): Promise<NexusMemory[]> {
    const rows = await this.prisma.nexusMemory.findMany({ where: { playerId }, orderBy: { createdAt: "asc" } });
    return rows.map((r) => parseOrCorrupt(NexusMemorySchema, { ...r, createdAt: iso(r.createdAt) }, "memory"));
  }

  async deleteMemory(playerId: string, id: string): Promise<boolean> {
    const result = await this.prisma.nexusMemory.deleteMany({ where: { id, playerId } });
    return result.count > 0;
  }

  // ---------------- Settings ----------------

  async getSetting(key: string): Promise<unknown> {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    return row ? row.value : null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    await this.prisma.setting.upsert({ where: { key }, create: { key, value: json(value) }, update: { value: json(value) } });
  }
}
