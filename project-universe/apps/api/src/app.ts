import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { API_PREFIX, LOCAL_PLAYER_ID, MAIN_WORLD_ID, WS_PATH, WS_PROTOCOL_VERSION } from "@universe/shared";
import type { FetchFn } from "@universe/ai";
import type { AppConfig } from "@universe/config";
import type { Storage } from "@universe/database";
import { SERVER_VERSION, type AppContext } from "./context.js";
import { ApiError, toApiError } from "./lib/errors.js";
import { systemClock, type Clock } from "./lib/util.js";
import { RealtimeHub, makeEvent, type HubSocket } from "./realtime/hub.js";
import { evolveRoutes } from "./routes/player.js";
import { nexusRoutes } from "./routes/nexus.js";
import { systemRoutes } from "./routes/system.js";
import { worldRoutes } from "./routes/world.js";
import { NexusService } from "./services/nexus.js";
import { PlayerService } from "./services/player.js";
import { QuestService } from "./services/quests.js";
import { RewardService } from "./services/rewards.js";
import { WorldRunner } from "./services/world.js";

export interface BuildAppOptions {
  config: AppConfig;
  storage: Storage;
  clock?: Clock;
  /** Injected for tests (AI providers). */
  fetch?: FetchFn;
}

export interface BuiltApp {
  app: FastifyInstance;
  ctx: AppContext;
}

/**
 * Wires storage, services, realtime hub and routes. Does not listen and does not start the
 * tick loop – `main.ts` does both (tests drive the world via `/simulation/step`).
 */
export async function buildApp(options: BuildAppOptions): Promise<BuiltApp> {
  const { config, storage } = options;
  const clock = options.clock ?? systemClock;
  const app = Fastify({
    logger: config.LOG_LEVEL === "silent" ? false : { level: config.LOG_LEVEL },
    bodyLimit: 256 * 1024,
  });

  await storage.init();

  let world: WorldRunner | null = null;
  const hub = new RealtimeHub(async (message, reply) => {
    if (!world) return;
    if (message.type === "simulation.setSpeed") await world.setSpeed(message.speed);
    if (message.type === "world.requestSnapshot") reply(makeEvent("world.snapshot", world.view()));
  });

  const players = new PlayerService(storage, clock, hub);
  await players.ensureSeeded(config);
  world = await WorldRunner.load({
    storage,
    config: { ...config, worldId: MAIN_WORLD_ID },
    clock,
    hub,
    logger: app.log,
    senderName: () => players.displayName,
  });
  players.attachWorld(world);
  const quests = new QuestService(storage, players, clock, hub);
  const rewards = new RewardService(storage, players, quests, world, clock, hub);
  const nexus = new NexusService(storage, players, quests, world, clock, hub, config, app.log, options.fetch);
  await nexus.init();

  const ctx: AppContext = { config, storage, clock, hub, players, quests, rewards, world, nexus, startedAt: Date.now() };

  // Accept empty JSON bodies (e.g. `POST /player/resume` with a JSON content type).
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
    const text = typeof body === "string" ? body : body.toString("utf8");
    if (text.trim() === "") return done(null, undefined);
    try {
      done(null, JSON.parse(text));
    } catch {
      done(new ApiError("VALIDATION_ERROR", "Body ist kein gültiges JSON."), undefined);
    }
  });

  app.setErrorHandler((error, request, reply) => {
    const apiError = toApiError(error);
    if (apiError.code === "INTERNAL_ERROR") request.log.error({ err: error }, "Unhandled error");
    void reply.status(apiError.statusCode).send({
      error: { code: apiError.code, message: apiError.message, ...(apiError.details !== undefined ? { details: apiError.details } : {}) },
    });
  });
  app.setNotFoundHandler((request, reply) => {
    void reply.status(404).send({ error: { code: "NOT_FOUND", message: `Route ${request.method} ${request.url} existiert nicht.` } });
  });

  await app.register(cors, {
    origin: config.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  await app.register(websocket, { options: { maxPayload: 64 * 1024 } });

  app.get(WS_PATH, { websocket: true }, (socket) => {
    const runner = ctx.world;
    hub.attach(socket as unknown as HubSocket, [
      makeEvent("hello", {
        protocolVersion: WS_PROTOCOL_VERSION,
        serverVersion: SERVER_VERSION,
        playerId: LOCAL_PLAYER_ID,
        worldId: MAIN_WORLD_ID,
      }),
      makeEvent("world.snapshot", runner.view()),
      makeEvent("simulation.state", runner.simulationState()),
    ]);
  });

  await app.register(
    async (api) => {
      systemRoutes(api, ctx);
      evolveRoutes(api, ctx);
      worldRoutes(api, ctx);
      nexusRoutes(api, ctx);
    },
    { prefix: API_PREFIX },
  );

  app.addHook("onClose", async () => {
    hub.closeAll();
    await ctx.world.stop();
    await storage.close();
  });

  return { app, ctx };
}
