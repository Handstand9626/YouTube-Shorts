import {
  LOCAL_PLAYER_ID,
  type PlayerState,
  type PlayerView,
  type UseItemResponse,
} from "@universe/shared";
import {
  autoResume,
  createPlayer,
  defaultQuests,
  defaultRewardRules,
  isEmptyResources,
  isValidTimeZone,
  pausePlayer,
  resumePlayer,
  toPlayerView,
  useItem,
} from "@universe/simulation";
import { VersionConflictError, type Storage } from "@universe/database";
import { ApiError } from "../lib/errors.js";
import { Mutex, newId, type Clock } from "../lib/util.js";
import type { RealtimeHub } from "../realtime/hub.js";
import type { WorldRunner } from "./world.js";

export interface PlayerSeed {
  PLAYER_NAME: string;
  PLAYER_TIMEZONE: string;
}

/**
 * The local player profile. All writes to the player document go through `lock`, so reward
 * transactions and profile edits never interleave (plus optimistic versioning in storage).
 */
export class PlayerService {
  readonly id = LOCAL_PLAYER_ID;
  readonly lock = new Mutex();
  /** Last known display name (used synchronously as sender name for world grants). */
  displayName = "Reisende Person";
  private world: WorldRunner | null = null;

  constructor(
    private readonly storage: Storage,
    private readonly clock: Clock,
    private readonly hub: RealtimeHub,
  ) {}

  attachWorld(world: WorldRunner): void {
    this.world = world;
  }

  /** Create the player, default quests and reward rules if missing (idempotent). */
  async ensureSeeded(seed: PlayerSeed): Promise<PlayerState> {
    const now = this.clock.now();
    let player = await this.storage.getPlayer(this.id);
    if (!player) {
      const timezone = isValidTimeZone(seed.PLAYER_TIMEZONE) ? seed.PLAYER_TIMEZONE : "UTC";
      player = await this.storage.savePlayer(createPlayer({ id: this.id, name: seed.PLAYER_NAME, timezone, now }), null);
    }
    this.displayName = player.name;
    for (const quest of defaultQuests(now)) {
      if (!(await this.storage.getQuest(quest.id))) await this.storage.saveQuest(this.id, quest);
    }
    if ((await this.storage.listRewardRules()).length === 0) {
      await this.storage.replaceRewardRules(defaultRewardRules());
    }
    return player;
  }

  /** Current player; ends an expired pause and persists that. */
  async load(): Promise<PlayerState> {
    const stored = await this.storage.getPlayer(this.id);
    if (!stored) throw new ApiError("NOT_FOUND", "Spielerprofil nicht gefunden.");
    this.displayName = stored.name;
    const resumed = autoResume(stored, this.clock.now());
    if (resumed === stored) return stored;
    try {
      return await this.storage.savePlayer(resumed, stored.version);
    } catch (error) {
      if (error instanceof VersionConflictError) return (await this.storage.getPlayer(this.id)) ?? stored;
      throw error;
    }
  }

  view(player: PlayerState): PlayerView {
    return toPlayerView(player, this.clock.now());
  }

  /** Read-modify-write under the player lock; publishes `player.updated`. */
  async mutate(change: (player: PlayerState, now: Date) => PlayerState): Promise<PlayerState> {
    return this.lock.run(async () => {
      const current = await this.load();
      const next = change(current, this.clock.now());
      const saved = await this.storage.savePlayer(next, current.version);
      this.hub.emit("player.updated", this.view(saved));
      return saved;
    });
  }

  async update(input: { name?: string | undefined; timezone?: string | undefined; activeTitle?: string | null | undefined }): Promise<PlayerState> {
    if (input.timezone !== undefined && !isValidTimeZone(input.timezone)) {
      throw new ApiError("VALIDATION_ERROR", `Unbekannte Zeitzone: ${input.timezone}`);
    }
    return this.mutate((current, now) => {
      const player = structuredClone(current);
      if (input.name !== undefined) player.name = input.name;
      if (input.timezone !== undefined) player.settings.timezone = input.timezone;
      if (input.activeTitle !== undefined) {
        if (input.activeTitle !== null && !player.unlockedTitles.includes(input.activeTitle)) {
          throw new ApiError("VALIDATION_ERROR", "Dieser Titel ist noch nicht freigeschaltet.");
        }
        player.activeTitle = input.activeTitle;
      }
      player.updatedAt = now.toISOString();
      return player;
    });
  }

  async pause(input: { reason?: string | undefined; until?: string | undefined }): Promise<PlayerState> {
    if (input.until && new Date(input.until).getTime() <= this.clock.now().getTime()) {
      throw new ApiError("VALIDATION_ERROR", "Das Pausenende muss in der Zukunft liegen.");
    }
    const opts: { reason?: string; until?: string } = {};
    if (input.reason !== undefined) opts.reason = input.reason;
    if (input.until !== undefined) opts.until = input.until;
    return this.mutate((current, now) => pausePlayer(current, now, opts));
  }

  async resume(): Promise<PlayerState> {
    return this.mutate((current, now) => resumePlayer(current, now));
  }

  /** Consume an item; world resources go through the grant outbox in the same transaction. */
  async useItem(itemId: string): Promise<UseItemResponse> {
    const result = await this.lock.run(async () => {
      const current = await this.load();
      const used = useItem(current, itemId, this.clock.now());
      const committed = await this.storage.commitReward({
        player: used.player,
        expectedVersion: current.version,
        ...(isEmptyResources(used.worldResources)
          ? {}
          : {
              worldGrant: {
                worldId: this.world?.engine.peek().id ?? "main",
                source: "item",
                sourceId: newId(`item_${itemId}`),
                resources: used.worldResources,
              },
            }),
      });
      return { committed, message: used.message };
    });
    await this.world?.syncGrants();
    const view = this.view(result.committed.player);
    this.hub.emit("player.updated", view);
    return {
      player: view,
      message: result.message,
      worldGrant: result.committed.worldGrant ? { seq: result.committed.worldGrant.seq } : null,
    };
  }
}
