import {
  type ActivityEntry,
  type ActivityType,
  type CompleteQuestResponse,
  type LogActivityResponse,
  type PlayerState,
  type QuestCompletion,
  type Reward,
  type RewardOutcome,
  type RewardRule,
} from "@universe/shared";
import {
  ACTIVITY_LABELS,
  applyReward,
  computeActivityReward,
  dayKeyOf,
  defaultRewardRules,
  isEmptyResources,
  questRewardViolations,
  toQuestView,
  type AppliedReward,
} from "@universe/simulation";
import { DuplicateError, type RewardCommit, type Storage, type WorldGrantRecord } from "@universe/database";
import { ApiError } from "../lib/errors.js";
import { newId, type Clock } from "../lib/util.js";
import type { RealtimeHub } from "../realtime/hub.js";
import type { PlayerService } from "./player.js";
import type { QuestService } from "./quests.js";
import type { WorldRunner } from "./world.js";

export interface LogActivityInput {
  type: ActivityType;
  minutes?: number | undefined;
  count?: number | undefined;
  note?: string | undefined;
  idempotencyKey?: string | undefined;
}

/** Smallest allowed minute block for a reward rule (prevents 1-minute blocks × max reward). */
const MIN_MINUTE_UNIT_SIZE = 10;

function formatGrant(reward: Reward): string {
  const parts = [`+${reward.xp} XP`];
  if (reward.currency > 0) parts.push(`+${reward.currency} Æ`);
  return parts.join(", ");
}

/**
 * The only place where rewards are granted (see CLAUDE.md). Guarantees:
 * 1. per-player mutex (no interleaving read-modify-write),
 * 2. idempotency keys → replay instead of a second payout,
 * 3. storage-level unique constraints (quest + period) and optimistic player version,
 * 4. player, completion/activity and world grant are committed atomically (outbox).
 */
export class RewardService {
  constructor(
    private readonly storage: Storage,
    private readonly players: PlayerService,
    private readonly quests: QuestService,
    private readonly world: WorldRunner,
    private readonly clock: Clock,
    private readonly hub: RealtimeHub,
  ) {}

  // ---------------------------------------------------------------- rules

  async rules(): Promise<RewardRule[]> {
    const rules = await this.storage.listRewardRules();
    return rules.length > 0 ? rules : defaultRewardRules();
  }

  async updateRule(activityType: ActivityType, patch: Partial<Omit<RewardRule, "activityType">>): Promise<RewardRule> {
    const current = (await this.rules()).find((r) => r.activityType === activityType);
    if (!current) throw new ApiError("NOT_FOUND", `Keine Regel für ${activityType}.`);
    const next: RewardRule = { ...current };
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) (next as Record<string, unknown>)[key] = value;
    }
    // Same ceiling as a "hard" quest per unit block; tiny blocks would multiply it.
    const problems = questRewardViolations(next.reward, "hard");
    if (next.unit === "minutes" && next.unitSize < MIN_MINUTE_UNIT_SIZE) problems.push(`Einheit mindestens ${MIN_MINUTE_UNIT_SIZE} Minuten`);
    if (problems.length > 0) {
      throw new ApiError("VALIDATION_ERROR", `Regel zu großzügig: ${problems.join(", ")}.`, { problems });
    }
    await this.storage.saveRewardRule(next);
    return next;
  }

  async resetRules(): Promise<RewardRule[]> {
    const rules = defaultRewardRules();
    await this.storage.replaceRewardRules(rules);
    return rules;
  }

  // ---------------------------------------------------------------- helpers

  private outcome(applied: AppliedReward, player: PlayerState, grant: WorldGrantRecord | null): RewardOutcome {
    return {
      granted: applied.granted,
      levelBefore: applied.levelBefore,
      levelAfter: applied.levelAfter,
      attributeLevelUps: applied.attributeLevelUps,
      achievementsUnlocked: applied.achievementsUnlocked,
      worldGrant: grant ? { seq: grant.seq, resources: grant.resources } : null,
      player: this.players.view(player),
    };
  }

  /** Replays report the originally stored base reward and the current player (no new payout). */
  private replayOutcome(reward: Reward, player: PlayerState): RewardOutcome {
    return {
      granted: reward,
      levelBefore: player.level,
      levelAfter: player.level,
      attributeLevelUps: [],
      achievementsUnlocked: [],
      worldGrant: null,
      player: this.players.view(player),
    };
  }

  private async commit(commit: RewardCommit, applied: AppliedReward) {
    const result = await this.storage.commitReward(commit);
    return { player: result.player, grant: result.worldGrant, applied };
  }

  /** Everything after a successful commit: world grant, realtime events, notification. */
  private async publish(player: PlayerState, applied: AppliedReward, title: string): Promise<void> {
    await this.world.syncGrants();
    this.hub.emit("player.updated", this.players.view(player));
    for (const achievement of applied.achievementsUnlocked) this.hub.emit("achievement.unlocked", { achievement });
    this.hub.emit("notification", {
      level: "success",
      title,
      message: formatGrant(applied.granted) + (applied.levelAfter > applied.levelBefore ? ` · Stufe ${applied.levelAfter}!` : ""),
    });
  }

  private worldGrant(sourceKind: string, sourceId: string, applied: AppliedReward) {
    return isEmptyResources(applied.worldResources)
      ? undefined
      : { worldId: this.world.engine.peek().id, source: sourceKind, sourceId, resources: applied.worldResources };
  }

  // ---------------------------------------------------------------- quests

  async completeQuest(questId: string, idempotencyKey: string | undefined): Promise<CompleteQuestResponse> {
    const result = await this.players.lock.run(async () => {
      if (idempotencyKey) {
        const replay = await this.replayCompletion(questId, idempotencyKey);
        if (replay) return { replay };
      }
      const quest = await this.quests.require(questId);
      const player = await this.players.load();
      const now = this.clock.now();
      const tz = player.settings.timezone;
      const completions = await this.storage.listCompletions(this.players.id, { questId, limit: 50 });
      const view = toQuestView(quest, completions, now, tz);
      if (view.status !== "active") {
        throw new ApiError("QUEST_NOT_AVAILABLE", `Die Quest ist ${view.status === "expired" ? "abgelaufen" : "nicht aktiv"}.`);
      }
      if (view.completedThisPeriod) {
        throw new ApiError("ALREADY_COMPLETED", "Diese Quest wurde in diesem Zeitraum bereits abgeschlossen.");
      }
      const applied = applyReward(player, quest.reward, { now, kind: "quest" });
      const completion: QuestCompletion = {
        id: newId("qc"),
        questId,
        playerId: this.players.id,
        periodKey: view.periodKey,
        idempotencyKey: idempotencyKey ?? null,
        reward: quest.reward,
        completedAt: now.toISOString(),
      };
      const questUpdate =
        quest.recurrence === "once" ? { ...quest, status: "completed" as const, updatedAt: now.toISOString() } : undefined;
      const grant = this.worldGrant("quest", completion.id, applied);
      try {
        const committed = await this.commit(
          {
            player: applied.player,
            expectedVersion: player.version,
            completion,
            ...(questUpdate ? { quest: questUpdate } : {}),
            ...(grant ? { worldGrant: grant } : {}),
          },
          applied,
        );
        const finalQuest = questUpdate ?? quest;
        return { committed, completion, questView: toQuestView(finalQuest, [completion, ...completions], now, tz) };
      } catch (error) {
        // Lost a race against an identical request with the same key → replay it.
        if (error instanceof DuplicateError && error.kind === "idempotencyKey" && idempotencyKey) {
          const replay = await this.replayCompletion(questId, idempotencyKey);
          if (replay) return { replay };
        }
        throw error;
      }
    });

    if (result.replay) return result.replay;
    const { committed, completion, questView } = result;
    const outcome = this.outcome(committed.applied, committed.player, committed.grant);
    await this.publish(committed.player, committed.applied, `Quest erledigt: ${questView.title}`);
    this.hub.emit("quest.completed", { quest: questView, completion, outcome });
    return { quest: questView, completion, outcome, replayed: false };
  }

  private async replayCompletion(questId: string, key: string): Promise<CompleteQuestResponse | null> {
    const existing = await this.storage.findCompletionByIdempotencyKey(key);
    if (!existing) return null;
    if (existing.questId !== questId) {
      throw new ApiError("CONFLICT", "Dieser Idempotency-Key wurde bereits für eine andere Quest verwendet.");
    }
    const quest = await this.quests.require(questId);
    const player = await this.players.load();
    return {
      quest: await this.quests.view(quest),
      completion: existing,
      outcome: this.replayOutcome(existing.reward, player),
      replayed: true,
    };
  }

  // ---------------------------------------------------------------- activities

  async logActivity(input: LogActivityInput): Promise<LogActivityResponse> {
    const result = await this.players.lock.run(async () => {
      if (input.idempotencyKey) {
        const replay = await this.replayActivity(input.type, input.idempotencyKey);
        if (replay) return { replay };
      }
      const rule = (await this.rules()).find((r) => r.activityType === input.type);
      if (!rule) throw new ApiError("NOT_FOUND", `Keine Belohnungsregel für ${input.type}.`);
      const amount = rule.unit === "minutes" ? input.minutes : input.count;
      if (amount === undefined) {
        throw new ApiError(
          "VALIDATION_ERROR",
          `${ACTIVITY_LABELS[input.type]} wird in ${rule.unit === "minutes" ? "Minuten (minutes)" : "Anzahl (count)"} erfasst.`,
        );
      }
      const player = await this.players.load();
      const now = this.clock.now();
      const dayKey = dayKeyOf(now, player.settings.timezone);
      // No limit: the query is scoped to one day, and a cut-off list would let the daily cap be bypassed.
      const today = await this.storage.listActivities(this.players.id, { dayKey });
      const unitsToday = today
        .filter((a) => a.type === input.type)
        .reduce((sum, a) => sum + ((rule.unit === "minutes" ? a.minutes : a.count) ?? 0), 0);
      const reward = computeActivityReward(rule, amount, unitsToday);
      const applied = applyReward(player, reward, {
        now,
        kind: "activity",
        activity: { type: input.type, minutes: input.minutes ?? null },
      });
      const activity: ActivityEntry = {
        id: newId("act"),
        playerId: this.players.id,
        type: input.type,
        minutes: input.minutes ?? null,
        count: input.count ?? null,
        note: input.note ?? null,
        reward,
        idempotencyKey: input.idempotencyKey ?? null,
        dayKey,
        createdAt: now.toISOString(),
      };
      const grant = this.worldGrant("activity", activity.id, applied);
      try {
        const committed = await this.commit(
          { player: applied.player, expectedVersion: player.version, activity, ...(grant ? { worldGrant: grant } : {}) },
          applied,
        );
        return { committed, activity };
      } catch (error) {
        if (error instanceof DuplicateError && error.kind === "idempotencyKey" && input.idempotencyKey) {
          const replay = await this.replayActivity(input.type, input.idempotencyKey);
          if (replay) return { replay };
        }
        throw error;
      }
    });

    if (result.replay) return result.replay;
    const { committed, activity } = result;
    await this.publish(committed.player, committed.applied, `${ACTIVITY_LABELS[activity.type]} eingetragen`);
    return { activity, outcome: this.outcome(committed.applied, committed.player, committed.grant), replayed: false };
  }

  private async replayActivity(type: ActivityType, key: string): Promise<LogActivityResponse | null> {
    const existing = await this.storage.findActivityByIdempotencyKey(key);
    if (!existing) return null;
    if (existing.type !== type) {
      throw new ApiError("CONFLICT", "Dieser Idempotency-Key wurde bereits für eine andere Aktivität verwendet.");
    }
    const player = await this.players.load();
    return { activity: existing, outcome: this.replayOutcome(existing.reward, player), replayed: true };
  }
}
