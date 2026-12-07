import type {
  QuestCategory,
  QuestCompletion,
  QuestDifficulty,
  QuestRecurrence,
  Quest,
  QuestView,
  Reward,
  RewardRule,
} from "@universe/shared";
import { defaultQuestReward, reward } from "./catalog.js";
import { scaleReward } from "./player.js";
import { periodKeyFor } from "./periods.js";

export function isQuestExpired(quest: Quest, now: Date): boolean {
  return quest.expiresAt !== null && new Date(quest.expiresAt).getTime() <= now.getTime();
}

/**
 * Enrich a quest with the state of the current period.
 * `completions` may contain any completions of this quest (only the matching period counts).
 */
export function toQuestView(quest: Quest, completions: readonly QuestCompletion[], now: Date, timezone: string): QuestView {
  const periodKey = periodKeyFor(quest.recurrence, now, timezone);
  const own = completions.filter((c) => c.questId === quest.id);
  const completedThisPeriod = own.some((c) => c.periodKey === periodKey);
  const lastCompletedAt = own.reduce<string | null>(
    (latest, c) => (latest === null || c.completedAt > latest ? c.completedAt : latest),
    null,
  );
  const status = quest.status === "active" && isQuestExpired(quest, now) ? "expired" : quest.status;
  return {
    ...quest,
    status,
    periodKey,
    completedThisPeriod,
    lastCompletedAt,
    available: status === "active" && !completedThisPeriod,
  };
}

export interface NewQuestInput {
  id: string;
  title: string;
  description: string;
  recurrence: QuestRecurrence;
  category: QuestCategory;
  difficulty: QuestDifficulty;
  origin: Quest["origin"];
  reward?: Reward | undefined;
  expiresAt?: string | null | undefined;
  now: Date;
}

export function createQuest(input: NewQuestInput): Quest {
  const iso = input.now.toISOString();
  return {
    id: input.id,
    title: input.title,
    description: input.description,
    recurrence: input.recurrence,
    origin: input.origin,
    category: input.category,
    difficulty: input.difficulty,
    reward: input.reward ?? defaultQuestReward(input.category, input.difficulty),
    status: "active",
    createdAt: iso,
    updatedAt: iso,
    expiresAt: input.expiresAt ?? null,
  };
}

/** Start quests for a new player ("system" origin). IDs are stable so seeding is idempotent. */
export function defaultQuests(now: Date): Quest[] {
  const q = (
    id: string,
    title: string,
    description: string,
    recurrence: QuestRecurrence,
    category: QuestCategory,
    difficulty: QuestDifficulty,
    r?: Reward,
  ) => createQuest({ id, title, description, recurrence, category, difficulty, origin: "system", reward: r, now });
  return [
    q(
      "q_daily_code",
      "30 Minuten programmieren",
      "Arbeite fokussiert an einem Projekt.",
      "daily",
      "programming",
      "normal",
      reward({ xp: 100, currency: 10, attributes: { programming: 20, focus: 5 }, resources: { research: 25 } }),
    ),
    q(
      "q_daily_read",
      "20 Minuten lesen",
      "Ein Buch, ein Paper oder eine gute Doku.",
      "daily",
      "reading",
      "easy",
      reward({ xp: 50, currency: 5, attributes: { knowledge: 10 }, resources: { research: 5 } }),
    ),
    q(
      "q_daily_task",
      "Eine persönliche Aufgabe erledigen",
      "Etwas, das du schon länger vor dir herschiebst.",
      "daily",
      "personalTask",
      "normal",
      reward({ xp: 50, currency: 5, attributes: { focus: 5 }, resources: { wood: 10, stone: 10 } }),
    ),
    q(
      "q_weekly_sport",
      "3× Sport diese Woche",
      "Drei Trainingseinheiten à 30 Minuten.",
      "weekly",
      "exercise",
      "hard",
      reward({ xp: 250, currency: 25, attributes: { strength: 40 }, resources: { food: 60 } }),
    ),
    q(
      "q_weekly_review",
      "Wochenrückblick schreiben",
      "Was lief gut, was willst du nächste Woche anders machen?",
      "weekly",
      "creative",
      "normal",
    ),
  ];
}

/**
 * Reward for an activity according to a rule: pro rata `amount / unitSize`, limited by the
 * optional daily unit cap (`unitsAlreadyToday` = units already logged today for this type).
 */
export function computeActivityReward(rule: RewardRule, amount: number, unitsAlreadyToday: number): Reward {
  if (!rule.enabled || amount <= 0) return reward();
  let units = amount;
  if (rule.dailyUnitCap !== null) units = Math.max(0, Math.min(units, rule.dailyUnitCap - unitsAlreadyToday));
  return scaleReward(rule.reward, units / rule.unitSize);
}
