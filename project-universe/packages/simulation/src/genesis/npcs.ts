import type {
  Npc,
  NpcGoal,
  NpcGoalKind,
  NpcMemory,
  NpcSkills,
  Personality,
  Profession,
  Relationship,
  Vec2,
} from "@universe/shared";
import { NPC_SKILLS } from "@universe/shared";
import type { Rng } from "../random.js";
import { MAX_NPC_MEMORIES, PROFESSION_INFO } from "./definitions.js";

const FIRST_NAMES = [
  "Mara", "Jonas", "Ilka", "Theo", "Lena", "Emil", "Nora", "Finn", "Aylin", "Luca",
  "Sofia", "Milan", "Greta", "Noah", "Elif", "Paul", "Ida", "Mats", "Yara", "Ben",
  "Lotta", "Karim", "Hanna", "Jakob", "Zoe", "Anton", "Mira", "Levi", "Frieda", "Oskar",
] as const;
const LAST_NAMES = [
  "Holm", "Brink", "Stein", "Lind", "Berg", "Wald", "Krüger", "Fischer", "Sommer", "Winter",
  "Hagen", "Rohde", "Vogt", "Lorenz", "Marx", "Seidel", "Arnold", "Kraus", "Ernst", "Frank",
] as const;

/** Profession mix for the initial 20 NPCs. */
export const INITIAL_PROFESSIONS: readonly Profession[] = [
  ...Array<Profession>(6).fill("farmer"),
  ...Array<Profession>(4).fill("woodcutter"),
  ...Array<Profession>(3).fill("miner"),
  ...Array<Profession>(4).fill("builder"),
  ...Array<Profession>(3).fill("scholar"),
];

export const r2 = (value: number) => Math.round(value * 100) / 100;
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function uniqueNames(rng: Rng, count: number): string[] {
  const names = new Set<string>();
  while (names.size < count) names.add(`${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`);
  return [...names];
}

function randomPersonality(rng: Rng): Personality {
  const t = () => r2(rng.range(0.1, 0.9));
  return { openness: t(), conscientiousness: t(), extraversion: t(), agreeableness: t(), neuroticism: t() };
}

function initialSkills(rng: Rng, profession: Profession, personality: Personality): NpcSkills {
  const skills = Object.fromEntries(NPC_SKILLS.map((s) => [s, rng.int(5, 30)])) as NpcSkills;
  skills[PROFESSION_INFO[profession].skill] = rng.int(35, 60);
  skills.social = Math.round(10 + personality.extraversion * 40);
  return skills;
}

export function goalDescription(kind: NpcGoalKind, targetValue: number, targetName?: string): string {
  switch (kind) {
    case "masterSkill":
      return `Stufe ${targetValue} im eigenen Handwerk erreichen`;
    case "makeFriend":
      return targetName ? `Freundschaft mit ${targetName} schließen` : "Eine enge Freundschaft schließen";
    case "saveCoins":
      return `${targetValue} Münzen ansparen`;
    case "findHome":
      return "Ein eigenes Zuhause finden";
  }
}

export function makeGoal(id: string, kind: NpcGoalKind, npc: Pick<Npc, "skills" | "profession" | "possessions">): NpcGoal {
  const skill = npc.skills[PROFESSION_INFO[npc.profession].skill];
  const targetValue =
    kind === "masterSkill"
      ? Math.min(100, Math.ceil((skill + 15) / 5) * 5)
      : kind === "saveCoins"
        ? Math.ceil((npc.possessions.coins + 30) / 10) * 10
        : kind === "makeFriend"
          ? 50
          : 1;
  return {
    id,
    kind,
    description: goalDescription(kind, targetValue),
    progress: 0,
    targetValue,
    targetNpcId: null,
    completedAtTick: null,
  };
}

/** Pick a goal kind that fits the personality (and is not already active). */
export function pickGoalKind(rng: Rng, npc: Pick<Npc, "personality" | "goals" | "homeId">): NpcGoalKind {
  const active = new Set(npc.goals.filter((g) => g.completedAtTick === null).map((g) => g.kind));
  const options: [NpcGoalKind, number][] = [
    ["masterSkill", 0.4 + npc.personality.openness],
    ["makeFriend", 0.3 + npc.personality.extraversion],
    ["saveCoins", 0.3 + npc.personality.conscientiousness],
    ["findHome", npc.homeId === null ? 3 : 0],
  ];
  const filtered = options.filter(([kind, w]) => w > 0 && !active.has(kind));
  return filtered.length > 0 ? rng.weighted(filtered) : "masterSkill";
}

export interface CreateNpcInput {
  id: string;
  name: string;
  profession: Profession;
  position: Vec2;
  homeId: string | null;
}

export function createNpc(rng: Rng, input: CreateNpcInput, tick: number): Npc {
  const personality = randomPersonality(rng);
  const wakeHour = 7 - Math.round(personality.conscientiousness * 2);
  const workStartHour = wakeHour + 1;
  return {
    id: input.id,
    name: input.name,
    age: rng.int(18, 65),
    personality,
    profession: input.profession,
    skills: initialSkills(rng, input.profession, personality),
    needs: { hunger: rng.int(60, 90), energy: rng.int(70, 95), social: rng.int(50, 80), comfort: rng.int(60, 85) },
    relationships: [],
    memories: [],
    schedule: {
      wakeHour,
      workStartHour,
      workEndHour: workStartHour + 8,
      sleepHour: 21 + Math.round(personality.extraversion * 2),
    },
    position: { ...input.position },
    action: { type: "idle", targetId: null, target: null, startedAtTick: tick, untilTick: tick, reason: "erwacht" },
    goals: [],
    mood: 60,
    possessions: { coins: rng.int(0, 15), food: rng.int(0, 2), items: [] },
    homeId: input.homeId,
    workplaceId: null,
    stats: { mealsEaten: 0, ticksWorked: 0, conversations: 0 },
  };
}

export function addMemory(npc: Npc, memory: NpcMemory): void {
  npc.memories.push(memory);
  if (npc.memories.length > MAX_NPC_MEMORIES) {
    // Drop the least important memory among the older half.
    const half = Math.floor(npc.memories.length / 2);
    let dropIndex = 0;
    for (let i = 1; i < half; i++) {
      if (npc.memories[i]!.importance < npc.memories[dropIndex]!.importance) dropIndex = i;
    }
    npc.memories.splice(dropIndex, 1);
  }
}

export function getRelationship(npc: Npc, otherId: string): Relationship {
  let rel = npc.relationships.find((r) => r.npcId === otherId);
  if (!rel) {
    rel = { npcId: otherId, affinity: 0, familiarity: 0, lastInteractionTick: null };
    npc.relationships.push(rel);
  }
  return rel;
}

export function moodLabel(mood: number): string {
  if (mood >= 80) return "glücklich";
  if (mood >= 60) return "zufrieden";
  if (mood >= 40) return "ausgeglichen";
  if (mood >= 20) return "bedrückt";
  return "verzweifelt";
}
