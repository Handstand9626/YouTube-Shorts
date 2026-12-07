import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  RESOURCE_TYPES,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Building,
  type BuildingType,
  type Npc,
  type NpcActionType,
  type ResourceBag,
  type ResourceType,
  type Season,
  type SimSpeed,
  type TechId,
  type Vec2,
  type WeatherType,
  type WorldEvent,
  type WorldEventType,
  type WorldLogEntry,
  type WorldLogKind,
  type WorldState,
} from "@universe/shared";
import { Rng } from "../random.js";
import { dayOf, gameTimeOf, hourInWindow, hourOf, isDayStart, seasonOf } from "../time.js";
import { autoSelectTech, hasTech, isTechAvailable } from "../origin/research.js";
import { computePrices, productionValue, settlementSummary, surplusAndDeficit } from "../origin/economy.js";
import { assignJobsAndHomes } from "./assignment.js";
import { checkPlacement, createBuilding, placementCandidates, placementEfficiency } from "./buildings.js";
import {
  BUILDER_RATE,
  BUILDING_DEFINITIONS,
  FORAGE_RATE,
  MAX_WORLD_LOG,
  MEAL_HUNGER,
  PROFESSION_INFO,
  RESEARCH_TRANSFER_PER_TICK,
  RESOURCE_LABELS,
  SEASON_LABELS,
  TECHS,
} from "./definitions.js";
import { biomeAt, distance, isWalkable, nearestWalkable, stepTowards } from "./map.js";
import { addMemory, clamp, getRelationship, goalDescription, makeGoal, pickGoalKind, r2 } from "./npcs.js";
import { createWorld, type CreateWorldOptions } from "./worldgen.js";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type DomainEvent =
  | { type: "building.placed"; building: Building }
  | { type: "building.completed"; building: Building }
  | { type: "world.event.started"; event: WorldEvent }
  | { type: "world.event.ended"; event: WorldEvent }
  | { type: "research.completed"; techId: TechId }
  | { type: "log"; entry: WorldLogEntry }
  | { type: "grant.applied"; seq: number; resources: ResourceBag }
  | { type: "day.started"; day: number }
  | { type: "season.changed"; season: Season };

export type CommandErrorCode = "INVALID_PLACEMENT" | "INSUFFICIENT_RESOURCES" | "NOT_FOUND" | "VALIDATION_ERROR";

export class CommandError extends Error {
  constructor(
    readonly code: CommandErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "CommandError";
  }
}

export interface WorldGrant {
  seq: number;
  resources: ResourceBag;
  /** Display name of the sender (the player). */
  fromName: string;
}

// ---------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------

const STEPS_PER_TICK = 2;
const WORK_BLOCK_TICKS = 2 * TICKS_PER_HOUR;
const MEAL_TICKS = 3;
const MEAL_HOURS = [7, 12, 18];
const BAD_WEATHER: readonly WeatherType[] = ["rain", "storm", "snow"];

const WEATHER_TRANSITIONS: Record<Season, [WeatherType, number][]> = {
  spring: [["sunny", 0.4], ["cloudy", 0.3], ["rain", 0.25], ["storm", 0.05]],
  summer: [["sunny", 0.6], ["cloudy", 0.2], ["rain", 0.15], ["storm", 0.05]],
  autumn: [["sunny", 0.25], ["cloudy", 0.35], ["rain", 0.3], ["storm", 0.1]],
  winter: [["sunny", 0.2], ["cloudy", 0.35], ["snow", 0.35], ["storm", 0.1]],
};
const SEASON_TEMPERATURE: Record<Season, number> = { spring: 12, summer: 22, autumn: 10, winter: -1 };
const WEATHER_TEMPERATURE: Record<WeatherType, number> = { sunny: 2, cloudy: 0, rain: -2, storm: -3, snow: -3 };
const FARM_SEASON: Record<Season, number> = { spring: 1, summer: 1.2, autumn: 1.1, winter: 0.25 };

interface Candidate {
  type: NpcActionType;
  score: number;
  target: Vec2 | null;
  targetId: string | null;
  duration: number;
  reason: string;
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

/**
 * GENESIS world engine. Owns a mutable copy of the world state and advances it tick by tick.
 * Deterministic: all randomness comes from the world RNG stored in the state.
 */
export class WorldEngine {
  private readonly s: WorldState;
  private readonly rng: Rng;
  private events: DomainEvent[] = [];
  private changedBuildings = new Set<string>();

  constructor(state: WorldState) {
    this.s = structuredClone(state);
    this.rng = new Rng(state.rng);
  }

  static create(options: CreateWorldOptions): WorldEngine {
    return new WorldEngine(createWorld(options));
  }

  get tick(): number {
    return this.s.tick;
  }

  /** Deep copy of the full state (save format). */
  snapshot(): WorldState {
    this.s.rng = this.rng.getState();
    return structuredClone(this.s);
  }

  /** Read-only access without copying. Never mutate the returned object. */
  peek(): Readonly<WorldState> {
    this.s.rng = this.rng.getState();
    return this.s;
  }

  /** Advance `ticks` ticks and return all domain events produced (also those of earlier commands). */
  step(ticks = 1): DomainEvent[] {
    for (let i = 0; i < ticks; i++) this.tickOnce();
    return this.drainEvents();
  }

  drainEvents(): DomainEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  /** Buildings whose progress/status/workers changed since the last call. */
  drainChangedBuildings(): Building[] {
    const ids = this.changedBuildings;
    this.changedBuildings = new Set();
    return this.s.buildings.filter((b) => ids.has(b.id)).map((b) => structuredClone(b));
  }

  // -------------------------------------------------------------------------
  // Commands
  // -------------------------------------------------------------------------

  setSimulation(speed: SimSpeed, paused: boolean): void {
    this.s.sim = { speed, paused };
  }

  placeBuilding(type: BuildingType, x: number, y: number): Building {
    const error = checkPlacement(this.s, type, x, y);
    if (error) throw new CommandError("INVALID_PLACEMENT", error.message);
    const def = BUILDING_DEFINITIONS[type];
    const missing: ResourceBag = {};
    for (const r of RESOURCE_TYPES) {
      const need = def.cost[r] ?? 0;
      if (this.s.resources[r] < need) missing[r] = r2(need - this.s.resources[r]);
    }
    if (Object.keys(missing).length > 0) {
      throw new CommandError("INSUFFICIENT_RESOURCES", `Nicht genug Ressourcen für ${def.name}.`, { missing });
    }
    for (const r of RESOURCE_TYPES) this.consume(r, def.cost[r] ?? 0);
    this.s.counters.building += 1;
    const building = createBuilding(
      `b_${this.s.counters.building}`,
      type,
      x,
      y,
      this.s.tick,
      placementEfficiency(this.s, type, x, y),
      false,
    );
    this.s.buildings.push(building);
    this.changedBuildings.add(building.id);
    this.events.push({ type: "building.placed", building: structuredClone(building) });
    this.log("building", `Baustelle eröffnet: ${def.name} bei (${x}, ${y}).`, building.id);
    return structuredClone(building);
  }

  placementCandidates(type: BuildingType) {
    return placementCandidates(this.s, type);
  }

  setResearch(techId: TechId | null): void {
    if (techId !== null && !isTechAvailable(this.s, techId)) {
      throw new CommandError("VALIDATION_ERROR", `${TECHS[techId].name} ist nicht verfügbar.`);
    }
    this.s.research.activeTechId = techId;
    if (techId) this.log("research", `Forschungsziel gesetzt: ${TECHS[techId].name}.`, null);
  }

  /** Apply a world grant from the real world exactly once (by sequence number). */
  applyGrant(grant: WorldGrant): boolean {
    if (grant.seq <= this.s.lastGrantSeq) return false;
    const parts: string[] = [];
    for (const r of RESOURCE_TYPES) {
      const amount = grant.resources[r] ?? 0;
      if (amount <= 0) continue;
      this.s.resources[r] = r2(this.s.resources[r] + amount);
      this.s.stats.receivedFromPlayer[r] = r2(this.s.stats.receivedFromPlayer[r] + amount);
      parts.push(`${amount} ${RESOURCE_LABELS[r]}`);
    }
    this.s.lastGrantSeq = grant.seq;
    this.events.push({ type: "grant.applied", seq: grant.seq, resources: { ...grant.resources } });
    if (parts.length === 0) return true;
    const text = parts.join(", ");
    this.log("player", `${grant.fromName} hat ${text} geschickt.`, null);
    this.startEvent("playerGift", "Geschenk aus der echten Welt", `${grant.fromName} schickt ${text}.`, TICKS_PER_HOUR);
    const witnesses = this.rng.shuffle([...this.s.npcs]).slice(0, 5);
    for (const npc of witnesses) {
      addMemory(npc, {
        tick: this.s.tick,
        kind: "player",
        text: `${grant.fromName} hat uns ${text} geschickt.`,
        importance: 0.6,
        npcId: null,
      });
    }
    for (const npc of this.s.npcs) npc.mood = r2(clamp(npc.mood + 3, 0, 100));
    return true;
  }

  // -------------------------------------------------------------------------
  // Tick
  // -------------------------------------------------------------------------

  private tickOnce(): void {
    this.s.tick += 1;
    if (isDayStart(this.s.tick)) this.onDayStart();
    this.updateWeather();
    this.expireEvents();
    for (const npc of this.s.npcs) this.updateNpc(npc);
    this.updateResearch();
  }

  private log(kind: WorldLogKind, message: string, refId: string | null): void {
    this.s.counters.log += 1;
    const entry: WorldLogEntry = { id: `log_${this.s.counters.log}`, tick: this.s.tick, kind, message, refId };
    this.s.log.push(entry);
    if (this.s.log.length > MAX_WORLD_LOG) this.s.log.splice(0, this.s.log.length - MAX_WORLD_LOG);
    this.events.push({ type: "log", entry });
  }

  private produce(resource: ResourceType, amount: number): void {
    if (amount <= 0) return;
    this.s.resources[resource] = r2(this.s.resources[resource] + amount);
    this.s.stats.producedToday[resource] = r2(this.s.stats.producedToday[resource] + amount);
    this.s.stats.producedTotal[resource] = r2(this.s.stats.producedTotal[resource] + amount);
  }

  private consume(resource: ResourceType, amount: number): void {
    if (amount <= 0) return;
    this.s.resources[resource] = r2(Math.max(0, this.s.resources[resource] - amount));
    this.s.stats.consumedToday[resource] = r2(this.s.stats.consumedToday[resource] + amount);
    this.s.stats.consumedTotal[resource] = r2(this.s.stats.consumedTotal[resource] + amount);
  }

  private hasEvent(type: WorldEventType): boolean {
    return this.s.activeEvents.some((e) => e.type === type);
  }

  private startEvent(type: WorldEventType, title: string, description: string, durationTicks: number | null): WorldEvent {
    this.s.counters.event += 1;
    const event: WorldEvent = {
      id: `ev_${this.s.counters.event}`,
      type,
      title,
      description,
      startedAtTick: this.s.tick,
      endsAtTick: durationTicks === null ? null : this.s.tick + durationTicks,
    };
    this.s.activeEvents.push(event);
    this.events.push({ type: "world.event.started", event: structuredClone(event) });
    if (type !== "playerGift") this.log("event", `${title}: ${description}`, event.id);
    return event;
  }

  private expireEvents(): void {
    const t = this.s.tick;
    const ended = this.s.activeEvents.filter((e) => e.endsAtTick !== null && e.endsAtTick <= t);
    if (ended.length === 0) return;
    this.s.activeEvents = this.s.activeEvents.filter((e) => !ended.includes(e));
    for (const event of ended) this.events.push({ type: "world.event.ended", event });
  }

  // ---------------- Day start ----------------

  private onDayStart(): void {
    const t = this.s.tick;
    const day = dayOf(t);
    const stats = this.s.stats;
    stats.producedLastDay = { ...stats.producedToday };
    stats.producedToday = { food: 0, wood: 0, stone: 0, research: 0 };
    stats.consumedToday = { food: 0, wood: 0, stone: 0, research: 0 };
    this.events.push({ type: "day.started", day });

    const season = seasonOf(t);
    if (day % DAYS_PER_SEASON === 0) {
      this.events.push({ type: "season.changed", season });
      this.log("season", `Der ${SEASON_LABELS[season]} beginnt.`, null);
    }
    if (day > 0 && day % DAYS_PER_YEAR === 0) {
      for (const npc of this.s.npcs) npc.age += 1;
      this.log("season", `Ein neues Jahr beginnt: Jahr ${day / DAYS_PER_YEAR + 1}.`, null);
    }

    // Winter heating.
    if (season === "winter") {
      const houses = this.s.buildings.filter((b) => b.type === "house" && b.status === "active").length;
      const need = houses * 2;
      const available = this.s.resources.wood;
      this.consume("wood", Math.min(need, available));
      if (available < need) {
        for (const npc of this.s.npcs) npc.needs.comfort = r2(clamp(npc.needs.comfort - 15, 0, 100));
        this.log("event", "Nicht genug Holz zum Heizen – die Bewohner frieren.", null);
      }
    }

    // Economy: prices from supply/demand, treasury income from yesterday's production.
    this.s.economy.prices = computePrices(this.s);
    this.s.economy.treasury = r2(
      this.s.economy.treasury + productionValue(stats.producedLastDay, this.s.economy.prices) * 0.1,
    );
    this.s.economy.lastUpdatedDay = day;

    for (const npc of assignJobsAndHomes(this.s)) {
      this.log("npc", `${npc.name} ist eingezogen.`, npc.id);
    }
    this.updateGoals();
    if (day > 0) this.rollDailyEvents(season, day);
  }

  private updateGoals(): void {
    const t = this.s.tick;
    for (const npc of this.s.npcs) {
      for (const goal of npc.goals) {
        if (goal.completedAtTick !== null) continue;
        let progress = 0;
        switch (goal.kind) {
          case "masterSkill":
            progress = npc.skills[PROFESSION_INFO[npc.profession].skill] / goal.targetValue;
            break;
          case "makeFriend": {
            if (goal.targetNpcId === null) {
              // Befriend the closest acquaintance who is not a close friend yet.
              const candidates = npc.relationships
                .filter((r) => r.affinity < goal.targetValue)
                .sort((a, b) => b.affinity - a.affinity || a.npcId.localeCompare(b.npcId));
              const targetId = candidates[0]?.npcId ?? this.rng.pick(this.s.npcs.filter((o) => o.id !== npc.id)).id;
              goal.targetNpcId = targetId;
              const name = this.s.npcs.find((o) => o.id === targetId)?.name;
              goal.description = goalDescription("makeFriend", goal.targetValue, name);
            }
            const rel = npc.relationships.find((r) => r.npcId === goal.targetNpcId);
            progress = (rel?.affinity ?? 0) / goal.targetValue;
            break;
          }
          case "saveCoins":
            progress = npc.possessions.coins / goal.targetValue;
            break;
          case "findHome":
            progress = npc.homeId ? 1 : 0;
            break;
        }
        goal.progress = r2(clamp(progress, 0, 1));
        if (goal.progress >= 1) {
          goal.completedAtTick = t;
          addMemory(npc, { tick: t, kind: "goal", text: `Ziel erreicht: ${goal.description}.`, importance: 0.9, npcId: null });
          npc.mood = r2(clamp(npc.mood + 10, 0, 100));
          this.log("npc", `${npc.name} hat ein Ziel erreicht: ${goal.description}.`, npc.id);
        }
      }
      if (npc.goals.every((g) => g.completedAtTick !== null)) {
        this.s.counters.goal += 1;
        npc.goals.push(makeGoal(`g_${this.s.counters.goal}`, pickGoalKind(this.rng, npc), npc));
      }
      while (npc.goals.length > 5) {
        const index = npc.goals.findIndex((g) => g.completedAtTick !== null);
        if (index < 0) break;
        npc.goals.splice(index, 1);
      }
    }
  }

  private rollDailyEvents(season: Season, day: number): void {
    const rng = this.rng;
    if ((season === "summer" || season === "autumn") && !this.hasEvent("bountifulHarvest") && rng.chance(0.12)) {
      this.startEvent("bountifulHarvest", "Reiche Ernte", "Die Felder tragen besonders gut. Farmen +50 %.", 2 * TICKS_PER_DAY);
    }
    if (rng.chance(0.1)) this.travelingMerchant();
    const summary = settlementSummary(this.s);
    if ((day % DAYS_PER_SEASON) === DAYS_PER_SEASON - 1 && summary.averageMood >= 45 && this.s.resources.food >= 60) {
      this.consume("food", 20);
      this.startEvent("festival", "Fest", "Die Siedlung feiert das Ende der Jahreszeit. Stimmung steigt.", TICKS_PER_DAY);
      for (const npc of this.s.npcs) {
        npc.needs.social = r2(clamp(npc.needs.social + 30, 0, 100));
        addMemory(npc, { tick: this.s.tick, kind: "event", text: "Hat beim Fest gefeiert.", importance: 0.6, npcId: null });
      }
    }
    if (season === "winter" && rng.chance(0.1) && this.s.npcs.length > 0) {
      const npc = rng.pick(this.s.npcs);
      npc.needs.energy = r2(clamp(npc.needs.energy - 30, 0, 100));
      npc.needs.comfort = r2(clamp(npc.needs.comfort - 20, 0, 100));
      addMemory(npc, { tick: this.s.tick, kind: "need", text: "War krank und fühlte sich schwach.", importance: 0.7, npcId: null });
      this.startEvent("illness", "Krankheit", `${npc.name} ist erkrankt.`, TICKS_PER_DAY);
    }
    const library = this.s.buildings.some((b) => b.type === "library" && b.status === "active");
    if (library && rng.chance(0.06)) {
      this.produce("research", 15);
      this.startEvent("discovery", "Entdeckung", "Die Gelehrten machen eine Entdeckung: +15 Forschungspunkte.", 3 * TICKS_PER_HOUR);
    }
  }

  private travelingMerchant(): void {
    const { surplus, deficit } = surplusAndDeficit(this.s);
    const prices = this.s.economy.prices;
    if (surplus === deficit || this.s.resources[surplus] < 40) return;
    const give = Math.floor(Math.min(20, this.s.resources[surplus] * 0.2));
    const get = Math.floor((give * prices[surplus]) / Math.max(0.01, prices[deficit]));
    if (give <= 0 || get <= 0) return;
    this.consume(surplus, give);
    this.s.resources[deficit] = r2(this.s.resources[deficit] + get);
    this.s.economy.treasury = r2(this.s.economy.treasury + 5);
    this.startEvent(
      "travelingMerchant",
      "Händler",
      `Ein Händler tauscht ${give} ${RESOURCE_LABELS[surplus]} gegen ${get} ${RESOURCE_LABELS[deficit]}.`,
      12 * TICKS_PER_HOUR,
    );
  }

  // ---------------- Weather ----------------

  private updateWeather(): void {
    const t = this.s.tick;
    const weather = this.s.weather;
    const season = seasonOf(t);
    if (t >= weather.nextChangeTick) {
      const next = this.rng.chance(0.4) && weather.current !== "snow" ? weather.current : this.rng.weighted(WEATHER_TRANSITIONS[season]);
      const valid = WEATHER_TRANSITIONS[season].some(([w]) => w === next) ? next : "cloudy";
      if (valid !== weather.current) {
        weather.current = valid;
        weather.sinceTick = t;
        if (valid === "storm") {
          const loss = Math.floor(Math.min(15, this.s.resources.wood * 0.05));
          this.consume("wood", loss);
          this.startEvent("storm", "Sturm", `Ein Sturm zieht über die Insel. ${loss} Holz gehen verloren.`, 6 * TICKS_PER_HOUR);
        }
      }
      weather.nextChangeTick = t + 6 * TICKS_PER_HOUR;
    }
    const hour = (t % TICKS_PER_DAY) / TICKS_PER_HOUR;
    const daily = 4 * Math.sin(((hour - 9) / 24) * 2 * Math.PI);
    weather.temperature = Math.round((SEASON_TEMPERATURE[season] + WEATHER_TEMPERATURE[weather.current] + daily) * 10) / 10;
  }

  // ---------------- Research ----------------

  private updateResearch(): void {
    const research = this.s.research;
    if (research.activeTechId === null) {
      if (this.s.resources.research < 1) return;
      const next = autoSelectTech(this.s);
      if (!next) return;
      research.activeTechId = next;
      this.log("research", `Die Siedlung erforscht nun: ${TECHS[next].name}.`, null);
    }
    const tech = research.activeTechId;
    if (tech === null) return;
    const transfer = Math.min(this.s.resources.research, RESEARCH_TRANSFER_PER_TICK);
    if (transfer <= 0) return;
    this.consume("research", transfer);
    research.progress[tech] = r2((research.progress[tech] ?? 0) + transfer);
    if ((research.progress[tech] ?? 0) >= TECHS[tech].cost) {
      research.unlocked.push(tech);
      research.activeTechId = null;
      this.events.push({ type: "research.completed", techId: tech });
      this.log("research", `Erforscht: ${TECHS[tech].name} – ${TECHS[tech].description}`, null);
    }
  }

  // ---------------- NPCs ----------------

  private home(npc: Npc): Building | undefined {
    return npc.homeId ? this.s.buildings.find((b) => b.id === npc.homeId) : undefined;
  }

  private atTarget(npc: Npc): boolean {
    const target = npc.action.target;
    return target === null || (target.x === npc.position.x && target.y === npc.position.y);
  }

  private isOutdoorsInBadWeather(npc: Npc): boolean {
    if (!BAD_WEATHER.includes(this.s.weather.current)) return false;
    const home = this.home(npc);
    return !(home && home.x === npc.position.x && home.y === npc.position.y);
  }

  private updateNpc(npc: Npc): void {
    const t = this.s.tick;
    const arrived = this.atTarget(npc);
    const asleep = npc.action.type === "sleep" && arrived;
    const home = this.home(npc);
    const atHome = home !== undefined && home.x === npc.position.x && home.y === npc.position.y;
    const n = npc.needs;

    // Needs decay.
    n.hunger -= asleep ? 0.35 : 0.7;
    n.energy += asleep ? (atHome ? 1.9 : 1.3) : -(0.9 + (npc.action.type === "work" || npc.action.type === "build" ? 0.3 : 0));
    n.social -= 0.35;
    if (npc.homeId === null) n.comfort -= 0.25;
    if (this.isOutdoorsInBadWeather(npc)) n.comfort -= 0.4;
    else if (atHome) n.comfort += 0.6;
    else if (n.comfort < 60) n.comfort += 0.1;
    n.hunger = r2(clamp(n.hunger, 0, 100));
    n.energy = r2(clamp(n.energy, 0, 100));
    n.social = r2(clamp(n.social, 0, 100));
    n.comfort = r2(clamp(n.comfort, 0, 100));

    const emergency =
      (n.hunger < 15 && npc.action.type !== "eat" && this.foodAvailable(npc)) ||
      (n.energy < 10 && npc.action.type !== "sleep");
    if (emergency || npc.action.untilTick === null || t >= npc.action.untilTick) this.decide(npc);

    if (!this.atTarget(npc)) this.move(npc);
    if (this.atTarget(npc)) this.perform(npc);

    // Mood follows needs, personality and events.
    let target = 0.3 * n.hunger + 0.25 * n.energy + 0.2 * n.social + 0.25 * n.comfort;
    target -= npc.personality.neuroticism * 12;
    if (this.hasEvent("festival")) target += 12;
    if (npc.homeId === null) target -= 8;
    npc.mood = r2(clamp(npc.mood + (clamp(target, 0, 100) - npc.mood) * 0.04, 0, 100));
  }

  private foodAvailable(npc: Npc): boolean {
    return this.s.resources.food >= 0.34 || npc.possessions.food >= 0.34;
  }

  private ticksUntilHour(hour: number): number {
    const t = this.s.tick;
    let target = Math.floor(t / TICKS_PER_DAY) * TICKS_PER_DAY + hour * TICKS_PER_HOUR;
    if (target <= t) target += TICKS_PER_DAY;
    return target - t;
  }

  private travelTicks(npc: Npc, target: Vec2 | null): number {
    return target ? Math.ceil(distance(npc.position, target) / STEPS_PER_TICK) : 0;
  }

  private randomTileNear(origin: Vec2, radius: number, filter?: (x: number, y: number) => boolean): Vec2 {
    for (let i = 0; i < 12; i++) {
      const x = origin.x + this.rng.int(-radius, radius);
      const y = origin.y + this.rng.int(-radius, radius);
      if (isWalkable(this.s.map, x, y) && (!filter || filter(x, y))) return { x, y };
    }
    return { ...origin };
  }

  private decide(npc: Npc): void {
    const t = this.s.tick;
    const hour = hourOf(t);
    const sch = npc.schedule;
    const p = npc.personality;
    const n = npc.needs;
    const inSleep = hourInWindow(hour, sch.sleepHour, sch.wakeHour);
    const inWork = hourInWindow(hour, sch.workStartHour, sch.workEndHour);
    const evening = hourInWindow(hour, sch.workEndHour, sch.sleepHour);
    const weather = this.s.weather.current;
    const badWeather = BAD_WEATHER.includes(weather);
    const outdoorFactor = weather === "storm" ? 0.6 : badWeather ? 0.85 : 1;
    const home = this.home(npc);
    const homePos = home ? { x: home.x, y: home.y } : null;
    const tiredPenalty = n.energy < 25 ? 0.4 : 0;
    const hungryPenalty = n.hunger < 30 ? 0.3 : 0;
    const candidates: Candidate[] = [];

    // Sleep
    {
      let score = Math.pow(1 - n.energy / 100, 1.5) + (inSleep ? 0.9 : 0) - (inWork ? 0.3 : 0);
      if (n.energy < 10) score = 3;
      const duration = inSleep ? this.ticksUntilHour(sch.wakeHour) : 12;
      candidates.push({
        type: "sleep",
        score,
        target: homePos ?? { ...npc.position },
        targetId: home?.id ?? null,
        duration,
        reason: inSleep ? "Schlafenszeit" : "erschöpft",
      });
    }

    // Eat
    if (this.foodAvailable(npc) && n.hunger <= 85) {
      let score = Math.pow(1 - n.hunger / 100, 1.3) * 1.3 + (MEAL_HOURS.includes(hour) && n.hunger < 80 ? 0.2 : 0);
      if (n.hunger < 15) score = 3;
      candidates.push({
        type: "eat",
        score,
        target: homePos ?? this.nearestBuilding(npc, "farm") ?? { ...npc.position },
        targetId: null,
        duration: MEAL_TICKS,
        reason: n.hunger < 30 ? "hat großen Hunger" : "Essenszeit",
      });
    }

    // Work
    const workplace = npc.workplaceId ? this.s.buildings.find((b) => b.id === npc.workplaceId) : undefined;
    if (workplace && workplace.status === "active" && inWork) {
      const outdoor = PROFESSION_INFO[npc.profession].outdoor ? outdoorFactor : 1;
      candidates.push({
        type: "work",
        score: (0.55 + p.conscientiousness * 0.35 - tiredPenalty - hungryPenalty) * outdoor,
        target: { x: workplace.x, y: workplace.y },
        targetId: workplace.id,
        duration: Math.min(WORK_BLOCK_TICKS, this.ticksUntilHour(sch.workEndHour)),
        reason: "Arbeitszeit",
      });
    }

    // Build
    const site = this.nearestSite(npc);
    if (site && inWork) {
      const base = npc.profession === "builder" ? 0.6 + p.conscientiousness * 0.3 : npc.workplaceId === null ? 0.3 + p.conscientiousness * 0.2 : 0;
      if (base > 0) {
        candidates.push({
          type: "build",
          score: (base - tiredPenalty - hungryPenalty) * outdoorFactor,
          target: { x: site.x, y: site.y },
          targetId: site.id,
          duration: Math.min(WORK_BLOCK_TICKS, this.ticksUntilHour(sch.workEndHour)),
          reason: npc.profession === "builder" ? "baut an der Baustelle" : "hilft beim Bau",
        });
      }
    }

    // Forage (unemployed during work hours)
    if (!workplace && inWork && !(npc.profession === "builder" && site)) {
      const summary = this.s.resources.food / Math.max(1, this.s.npcs.length * 2);
      const target = this.randomTileNear(homePos ?? npc.position, 5, (x, y) => {
        const b = biomeAt(this.s.map, x, y);
        return b === "forest" || b === "grassland";
      });
      candidates.push({
        type: "forage",
        score: (0.3 + p.conscientiousness * 0.2 + (summary < 3 ? 0.25 : 0) - tiredPenalty) * outdoorFactor,
        target,
        targetId: null,
        duration: 8,
        reason: "sammelt Beeren und Kräuter",
      });
    }

    // Socialize
    if (!inSleep || n.social < 20) {
      const partner = this.choosePartner(npc);
      if (partner) {
        candidates.push({
          type: "socialize",
          score: ((1 - n.social / 100) * (0.4 + p.extraversion * 0.6) + (evening ? 0.2 : 0)) * (weather === "storm" ? 0.6 : 1),
          target: { ...partner.position },
          targetId: partner.id,
          duration: 6,
          reason: `möchte mit ${partner.name} reden`,
        });
      }
    }

    // Wander
    {
      let score = 0.1 + p.openness * 0.15;
      if (badWeather) score *= 0.4;
      if (inSleep) score *= 0.2;
      candidates.push({
        type: "wander",
        score,
        target: this.randomTileNear(npc.position, 6),
        targetId: null,
        duration: 4,
        reason: "geht spazieren",
      });
    }

    // Go home
    if (homePos) {
      candidates.push({
        type: "goHome",
        score: (1 - n.comfort / 100) * 0.6 + (badWeather ? 0.25 : 0) + (evening ? 0.1 : 0),
        target: homePos,
        targetId: home?.id ?? null,
        duration: 6,
        reason: badWeather ? "sucht Schutz vor dem Wetter" : "möchte nach Hause",
      });
    }

    candidates.push({ type: "idle", score: 0.05, target: null, targetId: null, duration: 2, reason: "ruht sich kurz aus" });

    let best = candidates[0]!;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const c of candidates) {
      const score = c.score + this.rng.range(0, 0.08);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    const target = best.target ? nearestWalkable(this.s.map, best.target) ?? { ...npc.position } : null;
    npc.action = {
      type: best.type,
      targetId: best.targetId,
      target,
      startedAtTick: t,
      untilTick: t + this.travelTicks(npc, target) + Math.max(1, best.duration),
      reason: best.reason,
    };
  }

  private nearestBuilding(npc: Npc, type: BuildingType): Vec2 | null {
    let best: Building | null = null;
    for (const b of this.s.buildings) {
      if (b.type !== type || b.status !== "active") continue;
      if (!best || distance(npc.position, b) < distance(npc.position, best)) best = b;
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  private nearestSite(npc: Npc): Building | null {
    let best: Building | null = null;
    for (const b of this.s.buildings) {
      if (b.status !== "construction") continue;
      if (!best || distance(npc.position, b) < distance(npc.position, best)) best = b;
    }
    return best;
  }

  private choosePartner(npc: Npc): Npc | null {
    let best: Npc | null = null;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const other of this.s.npcs) {
      if (other.id === npc.id || other.action.type === "sleep") continue;
      const affinity = npc.relationships.find((r) => r.npcId === other.id)?.affinity ?? 0;
      const score = affinity / 100 + 0.5 - distance(npc.position, other.position) / 40;
      if (score > bestScore) {
        bestScore = score;
        best = other;
      }
    }
    return best;
  }

  private move(npc: Npc): void {
    const target = npc.action.target;
    if (!target) return;
    // Socializing NPCs follow their partner.
    if (npc.action.type === "socialize" && npc.action.targetId) {
      const partner = this.s.npcs.find((o) => o.id === npc.action.targetId);
      if (partner) npc.action.target = { ...partner.position };
    }
    for (let i = 0; i < STEPS_PER_TICK; i++) {
      const goal = npc.action.target!;
      if (npc.action.type === "socialize" && distance(npc.position, goal) <= 1) {
        npc.action.target = { ...npc.position };
        return;
      }
      const next = stepTowards(this.s.map, npc.position, goal);
      if (!next) {
        // Blocked: give up on the exact tile and act where we are.
        npc.action.target = { ...npc.position };
        return;
      }
      npc.position = next;
    }
  }

  private skillFactor(skill: number): number {
    return 0.6 + (skill / 100) * 0.8;
  }

  private perform(npc: Npc): void {
    const t = this.s.tick;
    const n = npc.needs;
    const lastTick = npc.action.untilTick !== null && t + 1 >= npc.action.untilTick;
    switch (npc.action.type) {
      case "sleep": {
        const hour = hourOf(t);
        if (n.energy >= 100 && !hourInWindow(hour, npc.schedule.sleepHour, npc.schedule.wakeHour)) npc.action.untilTick = t;
        break;
      }
      case "eat": {
        const portion = 1 / MEAL_TICKS;
        if (this.s.resources.food >= portion) this.consume("food", portion);
        else if (npc.possessions.food >= portion) npc.possessions.food = r2(npc.possessions.food - portion);
        else {
          npc.action.untilTick = t;
          if (n.hunger < 20) {
            addMemory(npc, { tick: t, kind: "need", text: "Fand nichts zu essen.", importance: 0.6, npcId: null });
          }
          break;
        }
        n.hunger = r2(clamp(n.hunger + MEAL_HUNGER / MEAL_TICKS, 0, 100));
        if (lastTick) {
          npc.stats.mealsEaten += 1;
          if (this.s.resources.food > 150 && npc.possessions.food < 2) {
            this.consume("food", 1);
            npc.possessions.food = r2(npc.possessions.food + 1);
          }
        }
        break;
      }
      case "work": {
        const building = this.s.buildings.find((b) => b.id === npc.action.targetId);
        if (!building || building.status !== "active") {
          npc.action.untilTick = t;
          break;
        }
        const def = BUILDING_DEFINITIONS[building.type];
        if (def.produces) {
          const skillName = PROFESSION_INFO[npc.profession].skill;
          const amount =
            def.baseRatePerWorkerTick *
            this.skillFactor(npc.skills[skillName]) *
            building.efficiency *
            this.productionModifier(building.type) *
            (n.energy < 20 ? 0.5 : 1) *
            (0.75 + npc.mood / 200);
          this.produce(def.produces, amount);
          npc.skills[skillName] = r2(clamp(npc.skills[skillName] + 0.02 * (0.5 + npc.personality.openness), 0, 100));
        }
        npc.stats.ticksWorked += 1;
        this.payWage(npc, 0.05);
        break;
      }
      case "build": {
        const site = this.s.buildings.find((b) => b.id === npc.action.targetId);
        if (!site || site.status !== "construction") {
          npc.action.untilTick = t;
          break;
        }
        const weather = this.s.weather.current === "storm" ? 0.5 : 1;
        const masonry = hasTech(this.s, "masonry") ? 1.25 : 1;
        site.progress = r2(site.progress + BUILDER_RATE * this.skillFactor(npc.skills.building) * masonry * weather);
        this.changedBuildings.add(site.id);
        npc.skills.building = r2(clamp(npc.skills.building + 0.03, 0, 100));
        npc.stats.ticksWorked += 1;
        this.payWage(npc, 0.05);
        if (site.progress >= site.workRequired) this.completeBuilding(site);
        break;
      }
      case "forage": {
        const season = seasonOf(t);
        const factor = season === "winter" ? 0.3 : season === "autumn" ? 1.3 : 1;
        this.produce("food", FORAGE_RATE * factor);
        break;
      }
      case "socialize": {
        const partner = this.s.npcs.find((o) => o.id === npc.action.targetId);
        if (!partner || partner.action.type === "sleep") {
          npc.action.untilTick = t;
          break;
        }
        if (distance(npc.position, partner.position) > 1) break;
        this.interact(npc, partner, lastTick);
        break;
      }
      case "goHome": {
        n.comfort = r2(clamp(n.comfort + 0.8, 0, 100));
        break;
      }
      case "wander":
      case "idle":
        break;
    }
  }

  private productionModifier(type: BuildingType): number {
    const season = seasonOf(this.s.tick);
    const weather = this.s.weather.current;
    switch (type) {
      case "farm": {
        let m = season === "winter" ? (hasTech(this.s, "granary") ? 0.4 : FARM_SEASON.winter) : FARM_SEASON[season];
        if (weather === "rain") m *= 1.1;
        if (weather === "storm") m *= 0.5;
        if (weather === "snow") m *= 0.6;
        if (hasTech(this.s, "cropRotation")) m *= 1.2;
        if (this.hasEvent("bountifulHarvest")) m *= 1.5;
        return m;
      }
      case "lumberCamp":
      case "quarry": {
        let m = weather === "storm" ? 0.5 : weather === "snow" ? 0.7 : 1;
        if (hasTech(this.s, "betterTools")) m *= 1.2;
        return m;
      }
      case "library":
        return hasTech(this.s, "writing") ? 1.25 : 1;
      case "house":
        return 0;
    }
  }

  private payWage(npc: Npc, amount: number): void {
    if (this.s.economy.treasury < amount) return;
    this.s.economy.treasury = r2(this.s.economy.treasury - amount);
    npc.possessions.coins = r2(npc.possessions.coins + amount);
  }

  private interact(a: Npc, b: Npc, lastTick: boolean): void {
    const t = this.s.tick;
    a.needs.social = r2(clamp(a.needs.social + 4, 0, 100));
    b.needs.social = r2(clamp(b.needs.social + 2, 0, 100));
    const compat =
      1 -
      Math.abs(a.personality.agreeableness - b.personality.agreeableness) * 0.5 -
      Math.abs(a.personality.extraversion - b.personality.extraversion) * 0.3;
    let delta = (compat - 0.45) * 0.6;
    if (a.mood < 25 || b.mood < 25) delta -= 0.3;
    for (const [self, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const rel = getRelationship(self, other.id);
      const before = rel.affinity;
      rel.affinity = r2(clamp(rel.affinity + delta, -100, 100));
      rel.familiarity = r2(clamp(rel.familiarity + 0.4, 0, 100));
      rel.lastInteractionTick = t;
      for (const threshold of [25, 50, 75]) {
        if (before < threshold && rel.affinity >= threshold) {
          addMemory(self, {
            tick: t,
            kind: "social",
            text: threshold >= 50 ? `Ist eng mit ${other.name} befreundet.` : `Versteht sich gut mit ${other.name}.`,
            importance: threshold >= 50 ? 0.7 : 0.5,
            npcId: other.id,
          });
        }
      }
      if (before > -20 && rel.affinity <= -20) {
        addMemory(self, { tick: t, kind: "social", text: `Hatte Streit mit ${other.name}.`, importance: 0.6, npcId: other.id });
      }
    }
    a.skills.social = r2(clamp(a.skills.social + 0.05, 0, 100));
    if (lastTick) a.stats.conversations += 1;
  }

  private completeBuilding(site: Building): void {
    const def = BUILDING_DEFINITIONS[site.type];
    site.status = "active";
    site.progress = site.workRequired;
    site.completedAtTick = this.s.tick;
    this.changedBuildings.add(site.id);
    for (const npc of this.s.npcs) {
      if (npc.action.type === "build" && npc.action.targetId === site.id) {
        addMemory(npc, {
          tick: this.s.tick,
          kind: "building",
          text: `Hat beim Bau eines Gebäudes (${def.name}) geholfen.`,
          importance: 0.6,
          npcId: null,
        });
        npc.action.untilTick = this.s.tick;
      }
    }
    for (const npc of assignJobsAndHomes(this.s)) this.log("npc", `${npc.name} ist eingezogen.`, npc.id);
    for (const b of this.s.buildings) if (b.workerIds.length > 0 || b.residentIds.length > 0) this.changedBuildings.add(b.id);
    this.events.push({ type: "building.completed", building: structuredClone(site) });
    this.log("building", `Fertiggestellt: ${def.name} bei (${site.x}, ${site.y}).`, site.id);
  }

  // -------------------------------------------------------------------------
  // Convenience
  // -------------------------------------------------------------------------

  time() {
    return gameTimeOf(this.s.tick);
  }
}
