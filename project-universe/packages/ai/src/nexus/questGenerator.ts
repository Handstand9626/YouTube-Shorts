import {
  ATTRIBUTES,
  type Attribute,
  type PlayerState,
  type Quest,
  type QuestCategory,
  type QuestDifficulty,
  type QuestDraft,
  type ResourceBag,
  type WorldState,
} from "@universe/shared";
import {
  ATTRIBUTE_INFO,
  RESOURCE_LABELS,
  Rng,
  TECHS,
  addRewards,
  dayKeyOf,
  defaultQuestReward,
  endOfDayIso,
  reward,
  settlementSummary,
} from "@universe/simulation";

/** Which quest category trains which attribute. */
export const ATTRIBUTE_CATEGORY: Record<Attribute, QuestCategory> = {
  intelligence: "learning",
  strength: "exercise",
  creativity: "creative",
  focus: "meditation",
  communication: "social",
  programming: "programming",
  knowledge: "reading",
};

const TEMPLATES: Record<QuestCategory, readonly { title: string; description: string }[]> = {
  programming: [
    { title: "25 Minuten an einem Code-Projekt arbeiten", description: "Ein Timer, ein Problem, volle Konzentration." },
    { title: "Ein kleines Programmierproblem lösen", description: "Eine Übungsaufgabe, ein Bugfix oder ein kleines Skript." },
  ],
  reading: [
    { title: "15 Seiten lesen", description: "Sachbuch, Roman oder Fachartikel – Hauptsache bewusst gelesen." },
    { title: "Einen langen Artikel lesen", description: "Lies einen Artikel zu Ende und notiere eine Erkenntnis." },
  ],
  exercise: [
    { title: "20 Minuten Bewegung", description: "Laufen, Radfahren, Training – Hauptsache, der Puls steigt." },
    { title: "30 Minuten spazieren gehen", description: "Frische Luft, kein Bildschirm." },
  ],
  personalTask: [
    { title: "Eine aufgeschobene Aufgabe erledigen", description: "Die eine Sache, die schon zu lange wartet." },
    { title: "15 Minuten aufräumen", description: "Schreibtisch, Postfach oder ein Regal." },
  ],
  learning: [
    { title: "20 Minuten etwas Neues lernen", description: "Ein Kurs, eine Sprache, ein Tutorial – mit Notizen." },
    { title: "Ein Konzept in eigenen Worten erklären", description: "Schreib auf, was du heute verstanden hast." },
  ],
  creative: [
    { title: "15 Minuten kreativ sein", description: "Zeichnen, schreiben, musizieren oder etwas bauen." },
    { title: "Eine Idee skizzieren", description: "Halte eine Idee als Skizze, Mindmap oder Text fest." },
  ],
  social: [
    { title: "Einer Person eine nette Nachricht schreiben", description: "Ein ehrliches Dankeschön oder ein kurzes Hallo." },
    { title: "Ein echtes Gespräch führen", description: "Mit jemandem, den du länger nicht gesprochen hast." },
  ],
  meditation: [
    { title: "10 Minuten meditieren", description: "Ruhig sitzen, atmen, beobachten." },
    { title: "5 Minuten bewusst atmen", description: "Eine kurze Pause nur für dich." },
  ],
  general: [{ title: "Einen kleinen Sieg erringen", description: "Erledige heute bewusst eine Sache, die dir guttut." }],
};

export interface QuestGeneratorInput {
  now: Date;
  timeZone: string;
  player: PlayerState;
  /** Existing quests – drafts with the same title as an active quest are skipped. */
  quests: readonly Quest[];
  world: WorldState | null;
  count: number;
}

interface Candidate {
  category: QuestCategory;
  difficulty: QuestDifficulty;
  reason: string;
  bonus: ResourceBag;
  weight: number;
}

export function weakestAttribute(player: PlayerState): Attribute {
  return [...ATTRIBUTES].sort((a, b) => player.attributes[a].xp - player.attributes[b].xp || a.localeCompare(b))[0]!;
}

function baseDifficulty(player: PlayerState, rng: Rng): QuestDifficulty {
  if (player.pause.active) return "easy";
  if (player.level < 5) return rng.chance(0.6) ? "easy" : "normal";
  if (player.level < 15) return rng.chance(0.6) ? "normal" : "easy";
  return rng.chance(0.5) ? "hard" : "normal";
}

function candidates(input: QuestGeneratorInput, rng: Rng): Candidate[] {
  const { player, world } = input;
  const list: Candidate[] = [];
  const today = dayKeyOf(input.now, input.timeZone);

  if (player.pause.active) {
    list.push({
      category: rng.pick(["meditation", "reading"] as const),
      difficulty: "easy",
      reason: "Du bist im Pausenmodus – nur ein sanfter Vorschlag, ganz ohne Druck.",
      bonus: {},
      weight: 10,
    });
    return list;
  }

  const weakest = weakestAttribute(player);
  list.push({
    category: ATTRIBUTE_CATEGORY[weakest],
    difficulty: baseDifficulty(player, rng),
    reason: `${ATTRIBUTE_INFO[weakest].label} ist dein schwächstes Attribut (Stufe ${player.attributes[weakest].level}).`,
    bonus: {},
    weight: 5,
  });

  if (player.stats.streak.current > 0 && player.stats.streak.lastActiveDay !== today) {
    list.push({
      category: rng.pick(["meditation", "reading", "personalTask"] as const),
      difficulty: "easy",
      reason: `Halte deine Serie von ${player.stats.streak.current} ${player.stats.streak.current === 1 ? "Tag" : "Tagen"} am Leben.`,
      bonus: {},
      weight: 6,
    });
  }

  if (world) {
    const summary = settlementSummary(world);
    if (summary.foodDaysLeft !== null && summary.foodDaysLeft < 4) {
      list.push({
        category: rng.pick(["exercise", "social"] as const),
        difficulty: "normal",
        reason: `Die Nahrung auf ${world.name} reicht nur noch für etwa ${Math.max(0, Math.floor(summary.foodDaysLeft))} Tage.`,
        bonus: { food: 40 },
        weight: 8,
      });
    }
    if (summary.homeless > 0) {
      list.push({
        category: "personalTask",
        difficulty: "normal",
        reason: `${summary.homeless} ${summary.homeless === 1 ? "Person hat" : "Personen haben"} auf ${world.name} noch kein Zuhause – Holz und Stein helfen beim Bauen.`,
        bonus: { wood: 25, stone: 15 },
        weight: 7,
      });
    }
    const active = world.research.activeTechId;
    if (active) {
      const tech = TECHS[active];
      const progress = Math.floor(world.research.progress[active] ?? 0);
      list.push({
        category: rng.pick(["learning", "reading"] as const),
        difficulty: baseDifficulty(player, rng),
        reason: `Die Bibliothek erforscht „${tech.name}“ (${progress}/${tech.cost}) – dein Lernen beschleunigt die Forschung.`,
        bonus: { research: 15 },
        weight: 4,
      });
    }
    const deficit = (["food", "wood", "stone"] as const).find((r) => world.resources[r] < 20);
    if (deficit) {
      const category: QuestCategory = deficit === "food" ? "exercise" : "personalTask";
      list.push({
        category,
        difficulty: "normal",
        reason: `${RESOURCE_LABELS[deficit]} wird auf ${world.name} knapp.`,
        bonus: { [deficit]: 30 },
        weight: 6,
      });
    }
  }

  // Variety: one random category the player has spent the least time on.
  const minutes = player.stats.minutesByActivity;
  const leastPracticed = (["programming", "reading", "exercise", "learning", "creative", "social", "meditation"] as const)
    .slice()
    .sort((a, b) => (minutes[a] ?? 0) - (minutes[b] ?? 0) || a.localeCompare(b))[0]!;
  list.push({
    category: leastPracticed,
    difficulty: baseDifficulty(player, rng),
    reason: "Etwas Abwechslung: Darin hast du bisher am wenigsten Zeit investiert.",
    bonus: {},
    weight: 2,
  });
  return list;
}

/**
 * Dynamic quest generation (rule-based, deterministic per player and day).
 * Drafts are not persisted – `POST /quests/generate` stores them as `generated` quests that
 * expire at the end of the player's day.
 */
export function generateQuestDrafts(input: QuestGeneratorInput): QuestDraft[] {
  const today = dayKeyOf(input.now, input.timeZone);
  const rng = Rng.fromSeed(`quests:${input.player.id}:${today}:${input.player.stats.questsCompleted}`);
  const pool = candidates(input, rng);
  const takenTitles = new Set(input.quests.filter((q) => q.status === "active").map((q) => q.title));
  const usedCategories = new Set<QuestCategory>();
  const drafts: QuestDraft[] = [];
  const expiresAt = endOfDayIso(input.now, input.timeZone);

  const remaining = [...pool];
  while (drafts.length < input.count && remaining.length > 0) {
    const candidate = rng.weighted(remaining.map((c) => [c, c.weight] as const));
    remaining.splice(remaining.indexOf(candidate), 1);
    if (usedCategories.has(candidate.category) && remaining.length > 0) continue;
    const options = TEMPLATES[candidate.category].filter((t) => !takenTitles.has(t.title));
    if (options.length === 0) continue;
    const template = rng.pick(options);
    takenTitles.add(template.title);
    usedCategories.add(candidate.category);
    drafts.push({
      title: template.title,
      description: template.description,
      category: candidate.category,
      recurrence: "once",
      difficulty: candidate.difficulty,
      reward: addRewards(defaultQuestReward(candidate.category, candidate.difficulty), reward({ resources: candidate.bonus })),
      reason: candidate.reason,
      expiresAt,
    });
  }
  return drafts;
}
