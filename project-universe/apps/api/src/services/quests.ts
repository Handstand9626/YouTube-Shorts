import type { Quest, QuestCompletion, QuestDraft, QuestView } from "@universe/shared";
import { createQuest, defaultQuestReward, questRewardViolations, toQuestView } from "@universe/simulation";
import type { Storage } from "@universe/database";
import { ApiError, notFound } from "../lib/errors.js";
import { newId, type Clock } from "../lib/util.js";
import type { RealtimeHub } from "../realtime/hub.js";
import type { PlayerService } from "./player.js";

export type QuestStatusFilter = "active" | "completed" | "archived" | "expired" | "all";

/** Completions considered for period state / lastCompletedAt (MVP scale; see ROADMAP). */
const COMPLETION_SCAN_LIMIT = 5000;

/** Rejects client-supplied rewards above the limits for the difficulty (anti-exploit). */
function assertRewardWithinLimits(reward: Quest["reward"], difficulty: Quest["difficulty"]): void {
  const problems = questRewardViolations(reward, difficulty);
  if (problems.length > 0) {
    throw new ApiError("VALIDATION_ERROR", `Belohnung zu hoch für Schwierigkeit „${difficulty}“: ${problems.join(", ")}.`, {
      difficulty,
      problems,
    });
  }
}

export class QuestService {
  constructor(
    private readonly storage: Storage,
    private readonly players: PlayerService,
    private readonly clock: Clock,
    private readonly hub: RealtimeHub,
  ) {}

  async completions(): Promise<QuestCompletion[]> {
    return this.storage.listCompletions(this.players.id, { limit: COMPLETION_SCAN_LIMIT });
  }

  async timezone(): Promise<string> {
    return (await this.players.load()).settings.timezone;
  }

  async views(filter: { status: QuestStatusFilter; recurrence?: Quest["recurrence"] | undefined }): Promise<QuestView[]> {
    const [quests, completions, tz] = await Promise.all([
      this.storage.listQuests(this.players.id),
      this.completions(),
      this.timezone(),
    ]);
    const now = this.clock.now();
    // Group once instead of scanning all completions for every quest (O(quests + completions)).
    const byQuest = new Map<string, QuestCompletion[]>();
    for (const completion of completions) {
      const list = byQuest.get(completion.questId);
      if (list) list.push(completion);
      else byQuest.set(completion.questId, [completion]);
    }
    return quests
      .map((q) => toQuestView(q, byQuest.get(q.id) ?? [], now, tz))
      .filter((q) => filter.status === "all" || q.status === filter.status)
      .filter((q) => !filter.recurrence || q.recurrence === filter.recurrence)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }

  async require(id: string): Promise<Quest> {
    const quest = await this.storage.getQuest(id);
    if (!quest) throw notFound(`Quest ${id}`);
    return quest;
  }

  async view(quest: Quest): Promise<QuestView> {
    const completions = await this.storage.listCompletions(this.players.id, { questId: quest.id, limit: 50 });
    return toQuestView(quest, completions, this.clock.now(), await this.timezone());
  }

  async create(input: {
    title: string;
    description: string;
    recurrence: Quest["recurrence"];
    category: Quest["category"];
    difficulty: Quest["difficulty"];
    reward?: Quest["reward"] | undefined;
    expiresAt?: string | null | undefined;
    origin?: Quest["origin"];
  }): Promise<QuestView> {
    if (input.reward) assertRewardWithinLimits(input.reward, input.difficulty);
    const quest = createQuest({
      id: newId("q"),
      title: input.title,
      description: input.description,
      recurrence: input.recurrence,
      category: input.category,
      difficulty: input.difficulty,
      origin: input.origin ?? "custom",
      reward: input.reward,
      expiresAt: input.expiresAt ?? null,
      now: this.clock.now(),
    });
    await this.storage.saveQuest(this.players.id, quest);
    const view = await this.view(quest);
    this.hub.emit("quest.updated", { change: "created", quest: view });
    return view;
  }

  async update(id: string, patch: Partial<Pick<Quest, "title" | "description" | "recurrence" | "category" | "difficulty" | "reward" | "expiresAt">>): Promise<QuestView> {
    const quest = await this.require(id);
    if (quest.status === "archived") throw new ApiError("QUEST_NOT_AVAILABLE", "Archivierte Quests können nicht bearbeitet werden.");
    const updated: Quest = { ...quest, updatedAt: this.clock.now().toISOString() };
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) (updated as Record<string, unknown>)[key] = value;
    }
    if (patch.reward) {
      assertRewardWithinLimits(updated.reward, updated.difficulty);
    } else if (patch.difficulty !== undefined || patch.category !== undefined) {
      // Changing difficulty/category without a new reward recomputes the default reward, so
      // "hard" rewards cannot be kept on a quest that was downgraded to "easy" (and vice versa).
      updated.reward = defaultQuestReward(updated.category, updated.difficulty);
    }
    await this.storage.saveQuest(this.players.id, updated);
    const view = await this.view(updated);
    this.hub.emit("quest.updated", { change: "updated", quest: view });
    return view;
  }

  /** Soft delete: completions and rewards stay intact. */
  async archive(id: string): Promise<QuestView> {
    const quest = await this.require(id);
    const archived: Quest = { ...quest, status: "archived", updatedAt: this.clock.now().toISOString() };
    await this.storage.saveQuest(this.players.id, archived);
    const view = await this.view(archived);
    this.hub.emit("quest.updated", { change: "archived", quest: view });
    return view;
  }

  async createFromDrafts(drafts: QuestDraft[]): Promise<QuestView[]> {
    const created: QuestView[] = [];
    for (const draft of drafts) {
      created.push(
        await this.create({
          title: draft.title,
          description: draft.description,
          recurrence: draft.recurrence,
          category: draft.category,
          difficulty: draft.difficulty,
          reward: draft.reward,
          expiresAt: draft.expiresAt,
          origin: "generated",
        }),
      );
    }
    return created;
  }
}
