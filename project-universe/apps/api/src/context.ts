import type { AppConfig } from "@universe/config";
import type { Storage } from "@universe/database";
import type { Clock } from "./lib/util.js";
import type { RealtimeHub } from "./realtime/hub.js";
import type { NexusService } from "./services/nexus.js";
import type { PlayerService } from "./services/player.js";
import type { QuestService } from "./services/quests.js";
import type { RewardService } from "./services/rewards.js";
import type { WorldRunner } from "./services/world.js";

export const SERVER_VERSION = "0.1.0";

/** Everything routes need – created once in `buildApp`. */
export interface AppContext {
  config: AppConfig;
  storage: Storage;
  clock: Clock;
  hub: RealtimeHub;
  players: PlayerService;
  quests: QuestService;
  rewards: RewardService;
  world: WorldRunner;
  nexus: NexusService;
  startedAt: number;
}
