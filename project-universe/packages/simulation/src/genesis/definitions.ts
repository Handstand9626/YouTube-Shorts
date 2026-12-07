import type {
  Biome,
  BuildingDefinition,
  BuildingType,
  Profession,
  ResourceType,
  NpcSkill,
  TechDefinition,
  TechId,
  WeatherType,
  Season,
} from "@universe/shared";

export const BUILDING_DEFINITIONS: Record<BuildingType, BuildingDefinition> = {
  house: {
    type: "house",
    name: "Wohnhaus",
    description: "Zuhause für 4 Bewohner. Erhöht Komfort und Erholung.",
    cost: { wood: 30, stone: 10 },
    workRequired: 40,
    jobs: 0,
    jobProfession: null,
    housing: 4,
    produces: null,
    baseRatePerWorkerTick: 0,
    allowedBiomes: ["grassland", "beach", "forest"],
    nearbyBiomes: [],
  },
  farm: {
    type: "farm",
    name: "Farm",
    description: "Bauern erzeugen Nahrung. Stark abhängig von Jahreszeit und Wetter.",
    cost: { wood: 20, stone: 5 },
    workRequired: 30,
    jobs: 4,
    jobProfession: "farmer",
    housing: 0,
    produces: "food",
    baseRatePerWorkerTick: 0.15,
    allowedBiomes: ["grassland"],
    nearbyBiomes: ["grassland"],
  },
  lumberCamp: {
    type: "lumberCamp",
    name: "Holzfällerlager",
    description: "Holzfäller schlagen Holz im umliegenden Wald.",
    cost: { wood: 10, stone: 10 },
    workRequired: 30,
    jobs: 3,
    jobProfession: "woodcutter",
    housing: 0,
    produces: "wood",
    baseRatePerWorkerTick: 0.11,
    allowedBiomes: ["grassland", "forest"],
    nearbyBiomes: ["forest"],
  },
  quarry: {
    type: "quarry",
    name: "Steinbruch",
    description: "Bergleute brechen Stein aus Hügeln und Bergen.",
    cost: { wood: 25 },
    workRequired: 35,
    jobs: 3,
    jobProfession: "miner",
    housing: 0,
    produces: "stone",
    baseRatePerWorkerTick: 0.08,
    allowedBiomes: ["grassland", "hills"],
    nearbyBiomes: ["hills", "mountain"],
  },
  library: {
    type: "library",
    name: "Bibliothek",
    description: "Gelehrte erzeugen Forschungspunkte.",
    cost: { wood: 40, stone: 30 },
    workRequired: 60,
    jobs: 2,
    jobProfession: "scholar",
    housing: 0,
    produces: "research",
    baseRatePerWorkerTick: 0.07,
    allowedBiomes: ["grassland", "beach"],
    nearbyBiomes: [],
  },
};

export const TECHS: Record<TechId, TechDefinition> = {
  cropRotation: {
    id: "cropRotation",
    name: "Fruchtwechsel",
    description: "Farmen produzieren 20 % mehr Nahrung.",
    cost: 60,
    requires: [],
  },
  betterTools: {
    id: "betterTools",
    name: "Bessere Werkzeuge",
    description: "Holzfällerlager und Steinbrüche produzieren 20 % mehr.",
    cost: 80,
    requires: [],
  },
  masonry: {
    id: "masonry",
    name: "Steinmetzkunst",
    description: "Baustellen kommen 25 % schneller voran.",
    cost: 100,
    requires: [],
  },
  writing: {
    id: "writing",
    name: "Schrift",
    description: "Bibliotheken erzeugen 25 % mehr Forschung.",
    cost: 120,
    requires: [],
  },
  granary: {
    id: "granary",
    name: "Kornspeicher",
    description: "Im Winter liefern Farmen 40 % statt 25 % ihres Ertrags.",
    cost: 150,
    requires: ["cropRotation"],
  },
};

export const PROFESSION_INFO: Record<Profession, { label: string; skill: NpcSkill; outdoor: boolean }> = {
  farmer: { label: "Bauer/Bäuerin", skill: "farming", outdoor: true },
  woodcutter: { label: "Holzfäller/in", skill: "woodcutting", outdoor: true },
  miner: { label: "Bergmann/-frau", skill: "mining", outdoor: true },
  builder: { label: "Baumeister/in", skill: "building", outdoor: true },
  scholar: { label: "Gelehrte/r", skill: "research", outdoor: false },
};

export const RESOURCE_LABELS: Record<ResourceType, string> = {
  food: "Nahrung",
  wood: "Holz",
  stone: "Stein",
  research: "Forschungspunkte",
};

export const BIOME_INFO: Record<Biome, { label: string; walkable: boolean }> = {
  deepWater: { label: "Tiefsee", walkable: false },
  water: { label: "Wasser", walkable: false },
  beach: { label: "Strand", walkable: true },
  grassland: { label: "Grasland", walkable: true },
  forest: { label: "Wald", walkable: true },
  hills: { label: "Hügel", walkable: true },
  mountain: { label: "Berg", walkable: true },
};

export const WEATHER_LABELS: Record<WeatherType, string> = {
  sunny: "sonnig",
  cloudy: "bewölkt",
  rain: "Regen",
  storm: "Sturm",
  snow: "Schnee",
};

export const SEASON_LABELS: Record<Season, string> = {
  spring: "Frühling",
  summer: "Sommer",
  autumn: "Herbst",
  winter: "Winter",
};

/** Starting stockpile of a new world. */
export const START_RESOURCES = { food: 220, wood: 80, stone: 40, research: 0 } as const;
/** Starting communal treasury (coins). */
export const START_TREASURY = 200;

/** Construction work per builder tick at building skill 50. */
export const BUILDER_RATE = 0.35;
/** Food foraged per tick by unemployed NPCs. */
export const FORAGE_RATE = 0.04;
/** Research points transferred from stock into the active tech per tick. */
export const RESEARCH_TRANSFER_PER_TICK = 0.5;
/** Hunger restored by one meal (spread over the meal duration). */
export const MEAL_HUNGER = 45;
export const MAX_NPC_MEMORIES = 30;
export const MAX_WORLD_LOG = 200;
/** Max Chebyshev distance of a new building to an existing one. */
export const MAX_BUILD_DISTANCE = 10;
