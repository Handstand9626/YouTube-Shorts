import { z } from "zod";
import { ApiErrorCodeSchema, IdSchema, IsoDateTimeSchema } from "./common.js";
import { SimSpeedSchema, TechIdSchema } from "./enums.js";
import {
  AchievementDefinitionSchema,
  PlayerViewSchema,
  QuestCompletionSchema,
  QuestViewSchema,
  RewardOutcomeSchema,
} from "./evolve.js";
import { NexusMessageSchema } from "./nexus.js";
import {
  BuildingSchema,
  SimulationStateSchema,
  WorldEventSchema,
  WorldLogEntrySchema,
  WorldTickPayloadSchema,
  WorldViewSchema,
} from "./world.js";

/*
 * WebSocket protocol (`ws://<host>:<port>/ws`), JSON text frames.
 * Every frame is `{ type, ts, payload }`. Unknown `type`s must be ignored by clients.
 */

const envelope = <T extends string, P extends z.ZodType>(type: T, payload: P) =>
  z.object({ type: z.literal(type), ts: IsoDateTimeSchema, payload });

// ---------- Server -> Client ----------
export const ServerHelloSchema = envelope(
  "hello",
  z.object({
    protocolVersion: z.number().int().positive(),
    serverVersion: z.string(),
    playerId: IdSchema,
    worldId: IdSchema,
  }),
);
export const WorldSnapshotEventSchema = envelope("world.snapshot", WorldViewSchema);
export const WorldTickEventSchema = envelope("world.tick", WorldTickPayloadSchema);
export const WorldEventEventSchema = envelope(
  "world.event",
  z.object({ phase: z.enum(["started", "ended"]), event: WorldEventSchema }),
);
export const WorldLogEventSchema = envelope("world.log", WorldLogEntrySchema);
export const BuildingUpdatedEventSchema = envelope(
  "building.updated",
  z.object({ change: z.enum(["placed", "completed"]), building: BuildingSchema }),
);
export const ResearchCompletedEventSchema = envelope("research.completed", z.object({ techId: TechIdSchema }));
export const SimulationStateEventSchema = envelope("simulation.state", SimulationStateSchema);
export const PlayerUpdatedEventSchema = envelope("player.updated", PlayerViewSchema);
export const QuestUpdatedEventSchema = envelope(
  "quest.updated",
  z.object({ change: z.enum(["created", "updated", "archived", "expired"]), quest: QuestViewSchema }),
);
export const QuestCompletedEventSchema = envelope(
  "quest.completed",
  z.object({ quest: QuestViewSchema, completion: QuestCompletionSchema, outcome: RewardOutcomeSchema }),
);
export const AchievementUnlockedEventSchema = envelope(
  "achievement.unlocked",
  z.object({ achievement: AchievementDefinitionSchema }),
);
export const NexusMessageEventSchema = envelope("nexus.message", NexusMessageSchema);
export const NotificationEventSchema = envelope(
  "notification",
  z.object({
    level: z.enum(["info", "success", "warning"]),
    title: z.string(),
    message: z.string(),
  }),
);
export const ErrorEventSchema = envelope("error", z.object({ code: ApiErrorCodeSchema, message: z.string() }));
export const PongEventSchema = envelope("pong", z.object({ nonce: z.string().nullable() }));

export const ServerEventSchema = z.discriminatedUnion("type", [
  ServerHelloSchema,
  WorldSnapshotEventSchema,
  WorldTickEventSchema,
  WorldEventEventSchema,
  WorldLogEventSchema,
  BuildingUpdatedEventSchema,
  ResearchCompletedEventSchema,
  SimulationStateEventSchema,
  PlayerUpdatedEventSchema,
  QuestUpdatedEventSchema,
  QuestCompletedEventSchema,
  AchievementUnlockedEventSchema,
  NexusMessageEventSchema,
  NotificationEventSchema,
  ErrorEventSchema,
  PongEventSchema,
]);
export type ServerEvent = z.infer<typeof ServerEventSchema>;
export type ServerEventType = ServerEvent["type"];
/** Payload type for a given server event type, e.g. `ServerEventPayload<"world.tick">`. */
export type ServerEventPayload<T extends ServerEventType> = Extract<ServerEvent, { type: T }>["payload"];

// ---------- Client -> Server ----------
export const SUBSCRIPTION_CHANNELS = ["world", "world.tick", "player", "nexus"] as const;
export const SubscriptionChannelSchema = z.enum(SUBSCRIPTION_CHANNELS);
export type SubscriptionChannel = z.infer<typeof SubscriptionChannelSchema>;

export const ClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ping"), nonce: z.string().max(64).optional() }),
  z.object({ type: z.literal("simulation.setSpeed"), speed: SimSpeedSchema }),
  z.object({ type: z.literal("world.requestSnapshot") }),
  /** Replace the subscription set. Default after connect: all channels. */
  z.object({ type: z.literal("subscribe"), channels: z.array(SubscriptionChannelSchema) }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

/** Which channel a server event belongs to (events without channel are always delivered). */
export const SERVER_EVENT_CHANNELS: Partial<Record<ServerEventType, SubscriptionChannel>> = {
  "world.snapshot": "world",
  "world.tick": "world.tick",
  "world.event": "world",
  "world.log": "world",
  "building.updated": "world",
  "research.completed": "world",
  "simulation.state": "world",
  "player.updated": "player",
  "quest.updated": "player",
  "quest.completed": "player",
  "achievement.unlocked": "player",
  "nexus.message": "nexus",
};
