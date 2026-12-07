import {
  RESOURCE_TYPES,
  type Building,
  type BuildingType,
  type OfflineReport,
  type ResourceAmounts,
  type SimSpeed,
  type SimulationState,
  type TechId,
  type WorldView,
} from "@universe/shared";
import { WorldEngine, r2, toWorldTickPayload, toWorldView, type DomainEvent } from "@universe/simulation";
import { createSnapshotInput, loadLatestValidWorld, type Storage } from "@universe/database";
import type { RealtimeHub } from "../realtime/hub.js";
import { Mutex, type Clock } from "../lib/util.js";
import { ApiError } from "../lib/errors.js";

export interface WorldRunnerConfig {
  worldId: string;
  WORLD_SEED: string;
  WORLD_NAME: string;
  TICK_INTERVAL_MS: number;
  AUTOSAVE_EVERY_TICKS: number;
  OFFLINE_MAX_TICKS: number;
  SNAPSHOT_RETENTION: number;
}

export interface Logger {
  info(obj: object | string, msg?: string): void;
  warn(obj: object | string, msg?: string): void;
  error(obj: object | string, msg?: string): void;
}

/** Max. `world.tick` broadcasts per second (fast speeds skip intermediate frames). */
const MAX_TICK_BROADCASTS_PER_SECOND = 5;

function resourceDelta(before: ResourceAmounts, after: ResourceAmounts): ResourceAmounts {
  const delta = { ...after };
  for (const r of RESOURCE_TYPES) delta[r] = r2(after[r] - before[r]);
  return delta;
}

/**
 * Owns the GENESIS engine at runtime: tick loop, autosave, offline catch-up, world grants
 * (exactly once via the storage outbox), commands, and WebSocket publishing.
 */
export class WorldRunner {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private ticksSinceSave = 0;
  /** True while an autosave is in flight (slow storage must not queue one save per tick). */
  private autosaving = false;
  private lastTickBroadcast = 0;
  private lastSavedAt: string | null = null;
  private lastSavedTick: number | null = null;
  private lastOfflineReport: OfflineReport | null = null;
  private readonly saveLock = new Mutex();
  private readonly grantLock = new Mutex();

  private constructor(
    readonly engine: WorldEngine,
    private readonly storage: Storage,
    private readonly config: WorldRunnerConfig,
    private readonly clock: Clock,
    private readonly hub: RealtimeHub,
    private readonly logger: Logger,
    private readonly senderName: () => string,
  ) {}

  /**
   * Load the newest valid snapshot (or generate the world from the seed), catch up offline time
   * (capped by OFFLINE_MAX_TICKS), apply pending grants and save.
   */
  static async load(deps: {
    storage: Storage;
    config: WorldRunnerConfig;
    clock: Clock;
    hub: RealtimeHub;
    logger: Logger;
    senderName: () => string;
  }): Promise<WorldRunner> {
    const { storage, config, clock, logger } = deps;
    const loaded = await loadLatestValidWorld(storage, config.worldId);
    let engine: WorldEngine;
    let offline: OfflineReport | null = null;
    if (loaded) {
      for (const problem of loaded.skipped) logger.warn(problem, "Skipped invalid world snapshot");
      engine = new WorldEngine(loaded.state);
      logger.info({ tick: loaded.state.tick, savedAt: loaded.snapshot.savedAt }, "World loaded");
    } else {
      engine = WorldEngine.create({ id: config.worldId, name: config.WORLD_NAME, seed: config.WORLD_SEED });
      logger.info({ seed: config.WORLD_SEED }, "New world generated");
    }
    const runner = new WorldRunner(engine, storage, config, clock, deps.hub, logger, deps.senderName);
    if (loaded) runner.lastSavedAt = loaded.snapshot.savedAt;
    if (loaded) runner.lastSavedTick = loaded.snapshot.tick;

    await runner.syncGrants();
    if (loaded) {
      const { speed, paused } = engine.peek().sim;
      const awayMs = Math.max(0, clock.now().getTime() - new Date(loaded.snapshot.savedAt).getTime());
      const wanted = paused || speed === 0 ? 0 : Math.floor((awayMs * speed) / config.TICK_INTERVAL_MS);
      const ticks = Math.min(wanted, config.OFFLINE_MAX_TICKS);
      const before = { ...engine.peek().resources };
      if (ticks > 0) engine.step(ticks);
      engine.drainChangedBuildings();
      offline = {
        ticksSimulated: ticks,
        realSecondsAway: Math.round(awayMs / 1000),
        capped: wanted > ticks,
        resourcesDelta: resourceDelta(before, engine.peek().resources),
      };
      if (ticks > 0) logger.info(offline, "Offline time simulated");
    }
    runner.lastOfflineReport = offline;
    await runner.save();
    return runner;
  }

  // ------------------------------------------------------------------ state

  get isRunning(): boolean {
    const { speed, paused } = this.engine.peek().sim;
    return this.running && !paused && speed > 0;
  }

  simulationState(): SimulationState {
    const { speed, paused } = this.engine.peek().sim;
    return {
      tick: this.engine.tick,
      speed,
      paused,
      tickIntervalMs: this.config.TICK_INTERVAL_MS,
      lastSavedAt: this.lastSavedAt,
      lastSavedTick: this.lastSavedTick,
      lastOfflineReport: this.lastOfflineReport,
    };
  }

  view(): WorldView {
    return toWorldView(this.engine.peek(), this.simulationState());
  }

  // ------------------------------------------------------------------ loop

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule();
  }

  /** Stops the loop and saves (graceful shutdown). */
  async stop(): Promise<void> {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.save();
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.isRunning) return;
    const delay = this.config.TICK_INTERVAL_MS / this.engine.peek().sim.speed;
    this.timer = setTimeout(() => this.loop(), delay);
  }

  private loop(): void {
    this.timer = null;
    try {
      this.advance(1);
    } catch (error) {
      this.logger.error({ err: error }, "Simulation tick failed");
    }
    if (this.ticksSinceSave >= this.config.AUTOSAVE_EVERY_TICKS && !this.autosaving) {
      this.autosaving = true;
      void this.save()
        .catch((error) => this.logger.error({ err: error }, "Autosave failed"))
        .finally(() => {
          this.autosaving = false;
        });
    }
    this.schedule();
  }

  /** Advance the world and publish everything that happened. */
  private advance(ticks: number): void {
    const events = this.engine.step(ticks);
    this.ticksSinceSave += ticks;
    this.publish(events);
    const changed = this.engine.drainChangedBuildings();
    const now = this.clock.now().getTime();
    if (now - this.lastTickBroadcast >= 1000 / MAX_TICK_BROADCASTS_PER_SECOND || ticks > 1) {
      this.lastTickBroadcast = now;
      this.hub.emit("world.tick", toWorldTickPayload(this.engine.peek(), changed));
    }
  }

  private publish(events: DomainEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case "building.placed":
          this.hub.emit("building.updated", { change: "placed", building: event.building });
          break;
        case "building.completed":
          this.hub.emit("building.updated", { change: "completed", building: event.building });
          break;
        case "world.event.started":
          this.hub.emit("world.event", { phase: "started", event: event.event });
          break;
        case "world.event.ended":
          this.hub.emit("world.event", { phase: "ended", event: event.event });
          break;
        case "research.completed":
          this.hub.emit("research.completed", { techId: event.techId });
          break;
        case "log":
          this.hub.emit("world.log", event.entry);
          break;
        case "grant.applied":
        case "day.started":
        case "season.changed":
          // Visible through world.log / world.tick.
          break;
      }
    }
  }

  // ------------------------------------------------------------------ persistence

  async save(): Promise<{ savedAt: string; tick: number }> {
    return this.saveLock.run(async () => {
      const ticksCovered = this.ticksSinceSave;
      const stored = await this.storage.saveWorldSnapshot(
        createSnapshotInput(this.engine.snapshot()),
        this.config.SNAPSHOT_RETENTION,
      );
      // Ticks simulated while the write was in flight are not in this snapshot.
      this.ticksSinceSave = Math.max(0, this.ticksSinceSave - ticksCovered);
      this.lastSavedAt = stored.savedAt;
      this.lastSavedTick = stored.tick;
      return { savedAt: stored.savedAt, tick: stored.tick };
    });
  }

  /** Apply all outbox grants not yet in the world (idempotent by sequence number). */
  async syncGrants(): Promise<number> {
    return this.grantLock.run(async () => {
      const pending = await this.storage.listWorldGrants(this.config.worldId, this.engine.peek().lastGrantSeq);
      let applied = 0;
      for (const grant of pending) {
        if (this.engine.applyGrant({ seq: grant.seq, resources: grant.resources, fromName: this.senderName() })) applied++;
      }
      if (applied > 0) {
        this.publish(this.engine.drainEvents());
        this.hub.emit("world.tick", toWorldTickPayload(this.engine.peek(), this.engine.drainChangedBuildings()));
      }
      return applied;
    });
  }

  // ------------------------------------------------------------------ commands

  private async afterCommand(): Promise<void> {
    this.publish(this.engine.drainEvents());
    this.hub.emit("simulation.state", this.simulationState());
    await this.save();
  }

  async setSpeed(speed: SimSpeed): Promise<SimulationState> {
    this.engine.setSimulation(speed, this.engine.peek().sim.paused);
    this.schedule();
    await this.afterCommand();
    return this.simulationState();
  }

  async setPaused(paused: boolean): Promise<SimulationState> {
    this.engine.setSimulation(this.engine.peek().sim.speed, paused);
    this.schedule();
    await this.afterCommand();
    return this.simulationState();
  }

  /** Debug: advance synchronously (not available in production). */
  async step(ticks: number): Promise<SimulationState> {
    this.advance(ticks);
    await this.save();
    this.hub.emit("simulation.state", this.simulationState());
    return this.simulationState();
  }

  async placeBuilding(type: BuildingType, x: number, y: number): Promise<Building> {
    const building = this.engine.placeBuilding(type, x, y);
    await this.afterCommand();
    return building;
  }

  async setResearch(techId: TechId | null): Promise<void> {
    this.engine.setResearch(techId);
    await this.afterCommand();
  }

  requireNpc(id: string) {
    const npc = this.engine.peek().npcs.find((n) => n.id === id);
    if (!npc) throw new ApiError("NOT_FOUND", `Bewohner ${id} nicht gefunden.`);
    return npc;
  }
}
