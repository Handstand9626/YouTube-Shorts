import {
  RESOURCE_TYPES,
  type AchievementDefinition,
  type ActivityType,
  type Attribute,
  type PlayerState,
  type QuestCategory,
  type QuestDifficulty,
  type ResourceBag,
  type Reward,
  type RewardInput,
  type RewardRule,
  type Title,
} from "@universe/shared";

export function reward(input: RewardInput = {}): Reward {
  return {
    xp: input.xp ?? 0,
    currency: input.currency ?? 0,
    attributes: { ...(input.attributes ?? {}) },
    resources: { ...(input.resources ?? {}) },
    items: [...(input.items ?? [])],
  };
}

// ---------------------------------------------------------------------------
// Labels (German, served via GET /meta)
// ---------------------------------------------------------------------------

export const ATTRIBUTE_INFO: Record<Attribute, { label: string; description: string }> = {
  intelligence: { label: "Intelligenz", description: "Problemlösen und Denkvermögen" },
  strength: { label: "Stärke", description: "Körperliche Fitness" },
  creativity: { label: "Kreativität", description: "Gestalten, Schreiben, Musik" },
  focus: { label: "Fokus", description: "Konzentration und Disziplin" },
  communication: { label: "Kommunikation", description: "Gespräche, Präsentationen, Kontakte" },
  programming: { label: "Programmierung", description: "Code schreiben und Software bauen" },
  knowledge: { label: "Wissen", description: "Lesen und Lernen" },
};

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  programming: "Programmieren",
  reading: "Lesen",
  exercise: "Sport",
  personalTask: "Persönliche Aufgabe",
  learning: "Lernen",
  creative: "Kreativ",
  social: "Sozial",
  meditation: "Meditation",
};

// ---------------------------------------------------------------------------
// Default reward rules (configurable at runtime via /rewards/rules)
// ---------------------------------------------------------------------------

/**
 * Default daily caps (minutes or count) above which an activity is still logged but earns
 * nothing more. Keeps XP and the island economy plausible; adjustable via `PUT /rewards/rules`.
 */
export const DEFAULT_DAILY_UNIT_CAPS: Record<ActivityType, number> = {
  programming: 600,
  reading: 300,
  personalTask: 20,
  exercise: 240,
  learning: 480,
  creative: 360,
  social: 360,
  meditation: 120,
};

export function defaultRewardRules(): RewardRule[] {
  const rule = (
    activityType: ActivityType,
    unit: RewardRule["unit"],
    unitSize: number,
    r: RewardInput,
  ): RewardRule => ({
    activityType,
    label: ACTIVITY_LABELS[activityType],
    unit,
    unitSize,
    reward: reward(r),
    dailyUnitCap: DEFAULT_DAILY_UNIT_CAPS[activityType],
    enabled: true,
  });
  return [
    rule("programming", "minutes", 30, {
      xp: 100,
      currency: 10,
      attributes: { programming: 20, focus: 5 },
      resources: { research: 25 },
    }),
    rule("reading", "minutes", 20, { xp: 50, currency: 5, attributes: { knowledge: 10 }, resources: { research: 5 } }),
    rule("personalTask", "count", 1, {
      xp: 50,
      currency: 5,
      attributes: { focus: 5 },
      resources: { wood: 10, stone: 10 },
    }),
    rule("exercise", "minutes", 30, { xp: 80, currency: 8, attributes: { strength: 20 }, resources: { food: 20 } }),
    rule("learning", "minutes", 30, {
      xp: 80,
      currency: 8,
      attributes: { intelligence: 15, knowledge: 5 },
      resources: { research: 15 },
    }),
    rule("creative", "minutes", 30, {
      xp: 70,
      currency: 7,
      attributes: { creativity: 20 },
      resources: { wood: 5, stone: 5 },
    }),
    rule("social", "minutes", 30, { xp: 50, currency: 5, attributes: { communication: 15 }, resources: { food: 10 } }),
    rule("meditation", "minutes", 15, { xp: 30, currency: 3, attributes: { focus: 10 } }),
  ];
}

// ---------------------------------------------------------------------------
// Default quest rewards by category + difficulty
// ---------------------------------------------------------------------------

const DIFFICULTY_XP: Record<QuestDifficulty, number> = { easy: 25, normal: 50, hard: 100 };

const CATEGORY_PROFILE: Record<QuestCategory, { attribute: Attribute; resources: ResourceBag }> = {
  // resources are fractions of XP
  programming: { attribute: "programming", resources: { research: 0.4 } },
  reading: { attribute: "knowledge", resources: { research: 0.2 } },
  exercise: { attribute: "strength", resources: { food: 0.4 } },
  personalTask: { attribute: "focus", resources: { wood: 0.2, stone: 0.2 } },
  learning: { attribute: "intelligence", resources: { research: 0.3 } },
  creative: { attribute: "creativity", resources: { wood: 0.2, stone: 0.1 } },
  social: { attribute: "communication", resources: { food: 0.3 } },
  meditation: { attribute: "focus", resources: { food: 0.1 } },
  general: { attribute: "focus", resources: { food: 0.2, wood: 0.2 } },
};

export function defaultQuestReward(category: QuestCategory, difficulty: QuestDifficulty): Reward {
  const xp = DIFFICULTY_XP[difficulty];
  const profile = CATEGORY_PROFILE[category];
  const resources: ResourceBag = {};
  for (const type of RESOURCE_TYPES) {
    const factor = profile.resources[type];
    if (factor) resources[type] = Math.floor(xp * factor);
  }
  return reward({
    xp,
    currency: Math.floor(xp / 10),
    attributes: { [profile.attribute]: Math.floor(xp / 5) },
    resources,
  });
}

/** Upper bounds for a client-supplied quest reward (custom quests, edits). */
export interface RewardLimits {
  xp: number;
  currency: number;
  attributesTotal: number;
  resourcesTotal: number;
}

/**
 * Client-supplied rewards may be at most twice the default for the difficulty. Without this
 * bound a single custom quest could grant unlimited XP and world resources.
 */
export function questRewardLimits(difficulty: QuestDifficulty): RewardLimits {
  const xp = DIFFICULTY_XP[difficulty] * 2;
  return { xp, currency: Math.floor(xp / 5), attributesTotal: Math.floor(xp / 2), resourcesTotal: xp };
}

/** Returns human-readable violations (German); empty when the reward is within the limits. */
export function questRewardViolations(reward: Reward, difficulty: QuestDifficulty): string[] {
  const limits = questRewardLimits(difficulty);
  const sum = (bag: Partial<Record<string, number>>) => Object.values(bag).reduce<number>((s, v) => s + (v ?? 0), 0);
  const problems: string[] = [];
  if (reward.xp > limits.xp) problems.push(`höchstens ${limits.xp} XP`);
  if (reward.currency > limits.currency) problems.push(`höchstens ${limits.currency} Währung`);
  if (sum(reward.attributes) > limits.attributesTotal) problems.push(`höchstens ${limits.attributesTotal} Attributpunkte`);
  if (sum(reward.resources) > limits.resourcesTotal) problems.push(`höchstens ${limits.resourcesTotal} Ressourcen`);
  if (reward.items.length > 0) problems.push("keine Gegenstände");
  return problems;
}

// ---------------------------------------------------------------------------
// Titles, achievements, items
// ---------------------------------------------------------------------------

export const TITLES: Title[] = [
  { id: "adventurer", name: "Abenteuerherz", description: "Erste Quest abgeschlossen." },
  { id: "dutiful", name: "Pflichtbewusst", description: "10 Quests abgeschlossen." },
  { id: "questmaster", name: "Questlegende", description: "50 Quests abgeschlossen." },
  { id: "climber", name: "Aufstrebend", description: "Level 5 erreicht." },
  { id: "veteran", name: "Erfahren", description: "Level 10 erreicht." },
  { id: "codesmith", name: "Code-Talent", description: "10 Stunden programmiert." },
  { id: "bookworm", name: "Bücherwurm", description: "10 Stunden gelesen." },
  { id: "athlete", name: "Sportskanone", description: "10 Stunden Sport." },
  { id: "steadfast", name: "Beständig", description: "7 Tage Serie." },
  { id: "founder", name: "Herz der Insel", description: "500 Ressourcen an die Insel geschickt." },
];

export interface AchievementRule extends AchievementDefinition {
  condition: (player: PlayerState) => boolean;
}

const totalContributed = (p: PlayerState) =>
  RESOURCE_TYPES.reduce((sum, r) => sum + p.stats.resourcesContributed[r], 0);

export const ACHIEVEMENTS: AchievementRule[] = [
  {
    id: "first_quest",
    name: "Erste Schritte",
    description: "Schließe deine erste Quest ab.",
    hidden: false,
    reward: reward({ xp: 25 }),
    titleId: "adventurer",
    condition: (p) => p.stats.questsCompleted >= 1,
  },
  {
    id: "quests_10",
    name: "Pflichtbewusst",
    description: "Schließe 10 Quests ab.",
    hidden: false,
    reward: reward({ xp: 100 }),
    titleId: "dutiful",
    condition: (p) => p.stats.questsCompleted >= 10,
  },
  {
    id: "quests_50",
    name: "Questlegende",
    description: "Schließe 50 Quests ab.",
    hidden: false,
    reward: reward({ xp: 300 }),
    titleId: "questmaster",
    condition: (p) => p.stats.questsCompleted >= 50,
  },
  {
    id: "level_5",
    name: "Aufstrebend",
    description: "Erreiche Level 5.",
    hidden: false,
    reward: reward({ currency: 100 }),
    titleId: "climber",
    condition: (p) => p.level >= 5,
  },
  {
    id: "level_10",
    name: "Erfahren",
    description: "Erreiche Level 10.",
    hidden: false,
    reward: reward({ currency: 250 }),
    titleId: "veteran",
    condition: (p) => p.level >= 10,
  },
  {
    id: "code_10h",
    name: "Code-Talent",
    description: "Programmiere insgesamt 10 Stunden.",
    hidden: false,
    reward: reward({ xp: 150 }),
    titleId: "codesmith",
    condition: (p) => (p.stats.minutesByActivity.programming ?? 0) >= 600,
  },
  {
    id: "reader_10h",
    name: "Bücherwurm",
    description: "Lies insgesamt 10 Stunden.",
    hidden: false,
    reward: reward({ xp: 150 }),
    titleId: "bookworm",
    condition: (p) => (p.stats.minutesByActivity.reading ?? 0) >= 600,
  },
  {
    id: "athlete_10h",
    name: "Sportskanone",
    description: "Treibe insgesamt 10 Stunden Sport.",
    hidden: false,
    reward: reward({ xp: 150 }),
    titleId: "athlete",
    condition: (p) => (p.stats.minutesByActivity.exercise ?? 0) >= 600,
  },
  {
    id: "streak_7",
    name: "Beständig",
    description: "Halte eine Serie von 7 Tagen.",
    hidden: false,
    reward: reward({ xp: 200 }),
    titleId: "steadfast",
    condition: (p) => p.stats.streak.best >= 7,
  },
  {
    id: "founder",
    name: "Herz der Insel",
    description: "Schicke insgesamt 500 Ressourcen an deine Insel.",
    hidden: false,
    reward: reward({ xp: 200 }),
    titleId: "founder",
    condition: (p) => totalContributed(p) >= 500,
  },
];

export function achievementDefinitions(): AchievementDefinition[] {
  return ACHIEVEMENTS.map(({ condition: _condition, ...definition }) => definition);
}

export interface ItemDefinition {
  itemId: string;
  name: string;
  description: string;
  consumable: boolean;
  /** Resources sent to the world when the item is used. */
  worldResources: ResourceBag;
}

export const ITEMS: Record<string, ItemDefinition> = {
  supply_crate: {
    itemId: "supply_crate",
    name: "Versorgungskiste",
    description: "Schickt 30 Nahrung, 20 Holz und 20 Stein auf die Insel.",
    consumable: true,
    worldResources: { food: 30, wood: 20, stone: 20 },
  },
};
