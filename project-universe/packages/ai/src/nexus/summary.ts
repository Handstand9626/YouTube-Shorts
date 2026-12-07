import {
  ACTIVITY_TYPES,
  type ActivityEntry,
  type ActivityType,
  type Attribute,
  type AttributeBag,
  type DailySummary,
  type DayKey,
  type NexusPersonality,
  type PlayerState,
  type Quest,
  type QuestCompletion,
  type QuestDraft,
  type ResourceBag,
  type ResourceType,
  type WorldState,
} from "@universe/shared";
import {
  ACTIVITY_LABELS,
  ATTRIBUTE_INFO,
  RESOURCE_LABELS,
  SEASON_LABELS,
  dayKeyOf,
  effectiveStreak,
  gameTimeOf,
  levelProgress,
  settlementSummary,
} from "@universe/simulation";
import { Voice, formatNumber, listJoin } from "./voice.js";

export interface DailySummaryInput {
  dayKey: DayKey;
  now: Date;
  timeZone: string;
  player: PlayerState;
  quests: readonly Quest[];
  /** May contain other days; filtered by `dayKey` in the player's time zone. */
  completions: readonly QuestCompletion[];
  /** May contain other days; filtered by `dayKey`. */
  activities: readonly ActivityEntry[];
  world: WorldState;
  suggestions: QuestDraft[];
  personality: NexusPersonality;
}

const HIGHLIGHT_KINDS = new Set(["building", "research", "event", "season"]);

function addBag<K extends string>(target: Partial<Record<K, number>>, source: Partial<Record<K, number>>): void {
  for (const [key, value] of Object.entries(source) as [K, number | undefined][]) {
    if (value) target[key] = (target[key] ?? 0) + value;
  }
}

function formatDay(dayKey: DayKey): string {
  const [y, m, d] = dayKey.split("-");
  return `${d}.${m}.${y}`;
}

export function buildDailySummary(input: DailySummaryInput): DailySummary {
  const { player, world, dayKey, timeZone } = input;
  const completions = input.completions.filter((c) => dayKeyOf(new Date(c.completedAt), timeZone) === dayKey);
  const activities = input.activities.filter((a) => a.dayKey === dayKey);
  const titles = new Map(input.quests.map((q) => [q.id, q.title]));

  let xpGained = 0;
  let currencyGained = 0;
  const attributeGains: AttributeBag = {};
  const resourcesContributed: ResourceBag = {};
  for (const entry of [...completions, ...activities]) {
    xpGained += entry.reward.xp;
    currencyGained += entry.reward.currency;
    addBag<Attribute>(attributeGains, entry.reward.attributes);
    addBag<ResourceType>(resourcesContributed, entry.reward.resources);
  }

  const byType = new Map<ActivityType, { minutes: number; count: number }>();
  for (const activity of activities) {
    const current = byType.get(activity.type) ?? { minutes: 0, count: 0 };
    current.minutes += activity.minutes ?? 0;
    current.count += activity.count ?? 0;
    byType.set(activity.type, current);
  }
  const activitySummary = ACTIVITY_TYPES.filter((t) => byType.has(t)).map((type) => ({ type, ...byType.get(type)! }));

  const questsCompleted = completions.map((c) => ({ questId: c.questId, title: titles.get(c.questId) ?? c.questId }));
  const streak = { ...player.stats.streak, current: effectiveStreak(player, input.now) };
  const progress = levelProgress(player.totalXp);
  const time = gameTimeOf(world.tick);
  const settlement = settlementSummary(world);
  const highlights = world.log
    .filter((entry) => HIGHLIGHT_KINDS.has(entry.kind))
    .slice(-5)
    .map((entry) => entry.message);

  // ---- text ----
  const voice = new Voice(input.personality, `summary:${player.id}:${dayKey}`);
  const isToday = dayKeyOf(input.now, timeZone) === dayKey;
  const totalMinutes = activitySummary.reduce((sum, a) => sum + a.minutes, 0);
  const nothing = completions.length === 0 && activities.length === 0;
  const headline = nothing
    ? isToday
      ? "Heute ist noch nichts eingetragen – der Tag ist noch jung."
      : `Am ${formatDay(dayKey)} hast du nichts eingetragen. Pausen gehören dazu.`
    : `${isToday ? "Dein Tag bisher" : `Dein ${formatDay(dayKey)}`}: ${formatNumber(xpGained)} XP aus ${questsCompleted.length} ${
        questsCompleted.length === 1 ? "Quest" : "Quests"
      } und ${activities.length} ${activities.length === 1 ? "Aktivität" : "Aktivitäten"}${totalMinutes > 0 ? ` (${totalMinutes} Minuten)` : ""}.`;

  const details: string[] = [];
  if (questsCompleted.length > 0) details.push(`Erledigt: ${listJoin(questsCompleted.map((q) => `„${q.title}“`))}.`);
  if (activitySummary.length > 0) {
    details.push(
      `Aktivitäten: ${listJoin(
        activitySummary.map((a) => `${ACTIVITY_LABELS[a.type]} ${a.minutes > 0 ? `${a.minutes} Minuten` : `${a.count}×`}`),
      )}.`,
    );
  }
  const attrs = Object.entries(attributeGains) as [Attribute, number][];
  if (attrs.length > 0) details.push(`Attribute: ${listJoin(attrs.map(([a, v]) => `+${v} ${ATTRIBUTE_INFO[a].label}`))}.`);
  const res = Object.entries(resourcesContributed) as [ResourceType, number][];
  if (res.length > 0) details.push(`Für ${world.name}: ${listJoin(res.map(([r, v]) => `+${v} ${RESOURCE_LABELS[r]}`))}.`);
  details.push(
    progress.xpForNextLevel > 0
      ? `Stufe ${progress.level}: noch ${formatNumber(progress.xpForNextLevel - progress.xpIntoLevel)} XP bis Stufe ${progress.level + 1}.`
      : `Stufe ${progress.level} – Maximalstufe erreicht.`,
  );
  if (streak.current > 0) details.push(`Serie: ${streak.current} ${streak.current === 1 ? "Tag" : "Tage"} (Rekord ${streak.best}).`);
  details.push(
    `${world.name}: Tag ${time.dayOfSeason} im ${SEASON_LABELS[time.season]}, ${settlement.population} Bewohner, Stimmung ${Math.round(
      settlement.averageMood,
    )} %${settlement.foodDaysLeft !== null ? `, Nahrung für ${formatNumber(settlement.foodDaysLeft, 1)} Tage` : ""}.`,
  );
  if (highlights.length > 0) details.push(`Auf der Insel: ${highlights[highlights.length - 1]}`);
  const firstSuggestion = input.suggestions[0];
  const extras = [
    firstSuggestion ? `Vorschlag: „${firstSuggestion.title}“ – ${firstSuggestion.reason}` : null,
    player.pause.active ? null : voice.maybeEncourage(),
  ];

  return {
    dayKey,
    generatedAt: input.now.toISOString(),
    xpGained,
    currencyGained,
    questsCompleted,
    activities: activitySummary,
    attributeGains,
    resourcesContributed,
    streak,
    levelProgress: progress,
    world: { time, settlement, highlights },
    suggestions: input.suggestions,
    text: voice.compose({ tag: "summary", headline, details, extras }),
  };
}
