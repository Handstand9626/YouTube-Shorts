/**
 * ⚠️ MOCK DATA – for frontend development and tests only. Not produced by the real backend.
 *
 * Every mock is validated against its Zod schema in `mocks.test.ts`, so these objects are
 * guaranteed to match the API contract. The real API returns a 48×48 island with 20 NPCs;
 * this mock world is a small 16×12 excerpt with 4 NPCs to keep it readable.
 */
import { BIOME_CODES } from "../enums.js";
import type {
  AchievementView,
  ActivityEntry,
  PlayerView,
  QuestView,
  RewardRule,
} from "../evolve.js";
import type { DailySummary, NexusMessage, NexusPersonality, PermissionGrant, QuestDraft } from "../nexus.js";
import type { Npc, WorldView } from "../world.js";
import type { ServerEvent } from "../ws.js";

export const MOCK_NOW = "2026-12-07T18:00:00.000Z";

const attr = (xp: number) => ({ xp, level: 1 + Math.floor(Math.sqrt(xp / 50)) });

export const MOCK_PLAYER: PlayerView = {
  id: "local",
  name: "Reisende Person",
  totalXp: 450,
  level: 3,
  currency: 180,
  attributes: {
    intelligence: attr(60),
    strength: attr(40),
    creativity: attr(20),
    focus: attr(85),
    communication: attr(15),
    programming: attr(220),
    knowledge: attr(90),
  },
  unlockedTitles: ["adventurer"],
  activeTitle: "adventurer",
  inventory: [
    {
      itemId: "supply_crate",
      name: "Versorgungskiste",
      description: "Schickt 30 Nahrung, 20 Holz und 20 Stein auf die Insel.",
      quantity: 2,
      consumable: true,
    },
  ],
  achievements: [{ id: "first_quest", unlockedAt: "2026-12-05T09:12:00.000Z" }],
  stats: {
    questsCompleted: 7,
    activitiesLogged: 12,
    minutesByActivity: { programming: 330, reading: 120, exercise: 90 },
    totalXpEarned: 450,
    currencyEarned: 180,
    resourcesContributed: { food: 60, wood: 40, stone: 40, research: 275 },
    streak: { current: 3, best: 3, lastActiveDay: "2026-12-07" },
  },
  pause: { active: false, since: null, until: null, reason: null, history: [] },
  settings: { timezone: "Europe/Berlin", language: "de" },
  createdAt: "2026-12-05T08:00:00.000Z",
  updatedAt: MOCK_NOW,
  version: 19,
  levelProgress: { level: 3, totalXp: 450, xpIntoLevel: 68, xpForNextLevel: 519, progress: 0.131 },
  titles: [{ id: "adventurer", name: "Abenteuerherz", description: "Erste Quest abgeschlossen." }],
};

const reward = (xp: number, extra: Partial<QuestView["reward"]> = {}): QuestView["reward"] => ({
  xp,
  currency: Math.round(xp / 5),
  attributes: {},
  resources: {},
  items: [],
  ...extra,
});

export const MOCK_QUESTS: QuestView[] = [
  {
    id: "q_daily_code",
    title: "30 Minuten programmieren",
    description: "Arbeite fokussiert an einem Projekt.",
    recurrence: "daily",
    origin: "system",
    category: "programming",
    difficulty: "normal",
    reward: reward(100, { attributes: { programming: 20 }, resources: { research: 25 } }),
    status: "active",
    createdAt: "2026-12-05T08:00:00.000Z",
    updatedAt: "2026-12-05T08:00:00.000Z",
    expiresAt: null,
    periodKey: "D:2026-12-07",
    completedThisPeriod: true,
    lastCompletedAt: "2026-12-07T10:30:00.000Z",
    available: false,
  },
  {
    id: "q_daily_read",
    title: "20 Minuten lesen",
    description: "Ein Buch, ein Paper oder eine gute Doku.",
    recurrence: "daily",
    origin: "system",
    category: "reading",
    difficulty: "easy",
    reward: reward(50, { attributes: { knowledge: 10 }, resources: { research: 5 } }),
    status: "active",
    createdAt: "2026-12-05T08:00:00.000Z",
    updatedAt: "2026-12-05T08:00:00.000Z",
    expiresAt: null,
    periodKey: "D:2026-12-07",
    completedThisPeriod: false,
    lastCompletedAt: "2026-12-06T21:00:00.000Z",
    available: true,
  },
  {
    id: "q_weekly_sport",
    title: "3× Sport diese Woche",
    description: "Drei Trainingseinheiten à 30 Minuten.",
    recurrence: "weekly",
    origin: "system",
    category: "exercise",
    difficulty: "hard",
    reward: reward(250, { attributes: { strength: 40 }, resources: { food: 60 } }),
    status: "active",
    createdAt: "2026-12-05T08:00:00.000Z",
    updatedAt: "2026-12-05T08:00:00.000Z",
    expiresAt: null,
    periodKey: "W:2026-W50",
    completedThisPeriod: false,
    lastCompletedAt: null,
    available: true,
  },
  {
    id: "q_custom_taxes",
    title: "Steuerunterlagen sortieren",
    description: "Eigene Aufgabe.",
    recurrence: "once",
    origin: "custom",
    category: "personalTask",
    difficulty: "normal",
    reward: reward(50, { resources: { wood: 10, stone: 10 } }),
    status: "active",
    createdAt: "2026-12-06T12:00:00.000Z",
    updatedAt: "2026-12-06T12:00:00.000Z",
    expiresAt: null,
    periodKey: "ONCE",
    completedThisPeriod: false,
    lastCompletedAt: null,
    available: true,
  },
];

export const MOCK_REWARD_RULES: RewardRule[] = [
  {
    activityType: "programming",
    label: "Programmieren",
    unit: "minutes",
    unitSize: 30,
    reward: reward(100, { currency: 10, attributes: { programming: 20, focus: 5 }, resources: { research: 25 } }),
    dailyUnitCap: null,
    enabled: true,
  },
  {
    activityType: "reading",
    label: "Lesen",
    unit: "minutes",
    unitSize: 20,
    reward: reward(50, { currency: 5, attributes: { knowledge: 10 }, resources: { research: 5 } }),
    dailyUnitCap: null,
    enabled: true,
  },
];

export const MOCK_ACTIVITIES: ActivityEntry[] = [
  {
    id: "act_1",
    playerId: "local",
    type: "programming",
    minutes: 60,
    count: null,
    note: "API-Endpunkte gebaut",
    reward: reward(200, { currency: 20, attributes: { programming: 40, focus: 10 }, resources: { research: 50 } }),
    idempotencyKey: "mock-activity-0001",
    dayKey: "2026-12-07",
    createdAt: "2026-12-07T10:30:00.000Z",
  },
];

export const MOCK_ACHIEVEMENTS: AchievementView[] = [
  {
    id: "first_quest",
    name: "Erste Schritte",
    description: "Schließe deine erste Quest ab.",
    hidden: false,
    reward: reward(25),
    titleId: "adventurer",
    unlockedAt: "2026-12-05T09:12:00.000Z",
  },
  {
    id: "quests_10",
    name: "Pflichtbewusst",
    description: "Schließe 10 Quests ab.",
    hidden: false,
    reward: reward(100),
    titleId: "dutiful",
    unlockedAt: null,
  },
];

// ---------- World ----------
const MAP_ROWS = [
  "~~~~~~~~~~~~~~~~",
  "~~~~wwbbbbww~~~~",
  "~~~wbbgggffbw~~~",
  "~~wbggggfffhbw~~",
  "~~wbgggggffhhw~~",
  "~wbgggggggfhmhw~",
  "~wbggggggffhmhw~",
  "~~wbgggggfffhw~~",
  "~~wbbggggffbbw~~",
  "~~~wwbbbbbbww~~~",
  "~~~~~wwwwww~~~~~",
  "~~~~~~~~~~~~~~~~",
];
if (MAP_ROWS.some((r) => [...r].some((c) => !Object.values(BIOME_CODES).includes(c)))) {
  throw new Error("invalid mock map");
}

const npc = (
  id: string,
  name: string,
  profession: Npc["profession"],
  x: number,
  y: number,
  action: Npc["action"]["type"],
  mood: number,
): Npc => ({
  id,
  name,
  age: 31,
  personality: { openness: 0.6, conscientiousness: 0.7, extraversion: 0.4, agreeableness: 0.8, neuroticism: 0.3 },
  profession,
  skills: { farming: 30, woodcutting: 20, mining: 15, building: 25, research: 20, social: 40 },
  needs: { hunger: 72, energy: 64, social: 55, comfort: 80 },
  relationships: [{ npcId: id === "npc_1" ? "npc_2" : "npc_1", affinity: 35, familiarity: 40, lastInteractionTick: 1250 }],
  memories: [
    { tick: 1200, kind: "player", text: "Reisende Person hat uns 25 Forschungspunkte geschickt.", importance: 0.7, npcId: null },
  ],
  schedule: { wakeHour: 6, workStartHour: 7, workEndHour: 15, sleepHour: 22 },
  position: { x, y },
  action: {
    type: action,
    targetId: null,
    target: { x, y },
    startedAtTick: 1290,
    untilTick: 1300,
    reason: "Arbeitszeit",
  },
  goals: [
    {
      id: "goal_1",
      kind: "masterSkill",
      description: "Stufe 60 im eigenen Handwerk erreichen",
      progress: 0.4,
      targetValue: 60,
      targetNpcId: null,
      completedAtTick: null,
    },
  ],
  mood,
  possessions: { coins: 12, food: 0, items: [] },
  homeId: "b_1",
  workplaceId: profession === "farmer" ? "b_2" : null,
  stats: { mealsEaten: 24, ticksWorked: 400, conversations: 9 },
});

export const MOCK_NPCS: Npc[] = [
  npc("npc_1", "Mara Holm", "farmer", 6, 5, "work", 74),
  npc("npc_2", "Jonas Brink", "woodcutter", 9, 4, "work", 61),
  npc("npc_3", "Ilka Stein", "miner", 11, 5, "eat", 55),
  npc("npc_4", "Theo Lind", "scholar", 5, 6, "socialize", 82),
];

export const MOCK_WORLD: WorldView = {
  id: "main",
  name: "Aurora",
  seed: "mock-seed",
  time: {
    tick: 1290,
    day: 8,
    year: 1,
    season: "summer",
    dayOfSeason: 2,
    hour: 23,
    minute: 0,
    daylight: 0,
    isNight: true,
  },
  weather: { current: "sunny", temperature: 21, sinceTick: 1260, nextChangeTick: 1296 },
  map: { width: 16, height: 12, tiles: MAP_ROWS.join("") },
  resources: { food: 212, wood: 96, stone: 54, research: 31 },
  buildings: [
    {
      id: "b_1",
      type: "house",
      x: 5,
      y: 4,
      status: "active",
      progress: 40,
      workRequired: 40,
      workerIds: [],
      residentIds: ["npc_1", "npc_2", "npc_3", "npc_4"],
      efficiency: 1,
      createdAtTick: 36,
      completedAtTick: 36,
    },
    {
      id: "b_2",
      type: "farm",
      x: 6,
      y: 6,
      status: "active",
      progress: 30,
      workRequired: 30,
      workerIds: ["npc_1"],
      residentIds: [],
      efficiency: 1.1,
      createdAtTick: 36,
      completedAtTick: 36,
    },
    {
      id: "b_3",
      type: "library",
      x: 7,
      y: 3,
      status: "construction",
      progress: 18,
      workRequired: 60,
      workerIds: [],
      residentIds: [],
      efficiency: 1,
      createdAtTick: 1100,
      completedAtTick: null,
    },
  ],
  npcs: MOCK_NPCS.map(({ id, name, age, profession, position, action, mood, needs, homeId, workplaceId }) => ({
    id,
    name,
    age,
    profession,
    position,
    action,
    mood,
    needs,
    homeId,
    workplaceId,
  })),
  activeEvents: [
    {
      id: "ev_3",
      type: "bountifulHarvest",
      title: "Reiche Ernte",
      description: "Die Felder tragen besonders gut. Farmen +50 %.",
      startedAtTick: 1152,
      endsAtTick: 1440,
    },
  ],
  research: { activeTechId: "cropRotation", progress: { cropRotation: 22 }, unlocked: [] },
  economy: { prices: { food: 0.9, wood: 1.1, stone: 1.3, research: 2 }, treasury: 140, lastUpdatedDay: 8 },
  settlement: {
    population: 4,
    housingCapacity: 4,
    homeless: 0,
    employed: 1,
    unemployed: 3,
    averageMood: 68,
    foodConsumptionPerDay: 12,
    foodDaysLeft: 17.6,
    productionLastDay: { food: 14, wood: 9, stone: 4, research: 3 },
    constructionSites: 1,
  },
  simulation: {
    tick: 1290,
    speed: 1,
    paused: false,
    tickIntervalMs: 1000,
    lastSavedAt: "2026-12-07T17:59:00.000Z",
    lastSavedTick: 1260,
    lastOfflineReport: null,
  },
};

// ---------- Nexus ----------
export const MOCK_PERSONALITY: NexusPersonality = {
  name: "Nexus",
  tone: "friendly",
  verbosity: "normal",
  humor: 0.3,
  encouragement: 0.7,
  useEmoji: false,
  language: "de",
};

export const MOCK_QUEST_DRAFTS: QuestDraft[] = [
  {
    title: "15 Minuten Kommunikation üben",
    description: "Ruf jemanden an oder schreib eine durchdachte Nachricht.",
    category: "social",
    recurrence: "once",
    difficulty: "easy",
    reward: reward(40, { attributes: { communication: 15 }, resources: { food: 10 } }),
    reason: "Kommunikation ist dein schwächstes Attribut.",
    expiresAt: "2026-12-08T23:59:59.000Z",
  },
];

export const MOCK_MESSAGES: NexusMessage[] = [
  {
    id: "msg_1",
    role: "user",
    content: "Wie geht es meiner Insel?",
    createdAt: "2026-12-07T17:58:00.000Z",
    intent: "world_status",
    provider: null,
    actions: [],
  },
  {
    id: "msg_2",
    role: "assistant",
    content:
      "Aurora hat 4 Bewohner, die Stimmung liegt bei 68 %. Nahrung reicht für etwa 17 Tage. Eine Bibliothek ist im Bau.",
    createdAt: "2026-12-07T17:58:01.000Z",
    intent: "world_status",
    provider: "rules",
    actions: [{ type: "navigate", label: "Zur Welt", payload: { route: "/world" } }],
  },
];

export const MOCK_PERMISSIONS: PermissionGrant[] = [
  { scope: "player.read", level: "allow", description: "Spielerprofil lesen" },
  { scope: "ai.remote", level: "deny", description: "Kostenpflichtige Cloud-KI verwenden" },
];

export const MOCK_DAILY_SUMMARY: DailySummary = {
  dayKey: "2026-12-07",
  generatedAt: MOCK_NOW,
  xpGained: 200,
  currencyGained: 20,
  questsCompleted: [{ questId: "q_daily_code", title: "30 Minuten programmieren" }],
  activities: [{ type: "programming", minutes: 60, count: 0 }],
  attributeGains: { programming: 40, focus: 10 },
  resourcesContributed: { research: 50 },
  streak: { current: 3, best: 3, lastActiveDay: "2026-12-07" },
  levelProgress: MOCK_PLAYER.levelProgress,
  world: {
    time: MOCK_WORLD.time,
    settlement: MOCK_WORLD.settlement,
    highlights: ["Reiche Ernte auf Aurora", "Bibliothek zu 30 % fertig"],
  },
  suggestions: MOCK_QUEST_DRAFTS,
  text: "Starker Tag! 60 Minuten Code brachten 200 XP und 50 Forschungspunkte für Aurora.",
};

// ---------- WebSocket ----------
export const MOCK_WS_EVENTS: ServerEvent[] = [
  {
    type: "hello",
    ts: MOCK_NOW,
    payload: { protocolVersion: 1, serverVersion: "0.1.0", playerId: "local", worldId: "main" },
  },
  { type: "world.snapshot", ts: MOCK_NOW, payload: MOCK_WORLD },
  {
    type: "world.tick",
    ts: MOCK_NOW,
    payload: {
      time: { ...MOCK_WORLD.time, tick: 1291, minute: 10 },
      resources: MOCK_WORLD.resources,
      weather: MOCK_WORLD.weather,
      npcs: MOCK_NPCS.map((n) => ({
        id: n.id,
        position: n.position,
        action: n.action.type,
        moving: false,
        mood: n.mood,
      })),
      buildingsChanged: [],
    },
  },
  {
    type: "notification",
    ts: MOCK_NOW,
    payload: { level: "success", title: "Quest abgeschlossen", message: "+100 XP, +25 Forschung für Aurora" },
  },
];
