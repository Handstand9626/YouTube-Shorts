import type { FastifyInstance } from "fastify";
import {
  IdParamsSchema,
  PlaceBuildingRequestSchema,
  PlacementQuerySchema,
  SetResearchRequestSchema,
  SetSpeedRequestSchema,
  StepSimulationRequestSchema,
  WorldLogQuerySchema,
  type ResearchResponse,
} from "@universe/shared";
import { techViews, toNpcSummary } from "@universe/simulation";
import type { AppContext } from "../context.js";
import { ApiError } from "../lib/errors.js";
import { parse } from "../lib/util.js";

/** GENESIS / ORIGIN world and simulation control. */
export function worldRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { world } = ctx;
  const state = () => world.engine.peek();
  const research = (): ResearchResponse => ({
    research: structuredClone(state().research),
    techs: techViews(state()),
  });

  app.get("/world", async () => world.view());
  app.get("/world/npcs", async () => ({ npcs: state().npcs.map(toNpcSummary) }));
  app.get("/world/npcs/:id", async (req) => {
    const { id } = parse(IdParamsSchema, req.params);
    const npc = structuredClone(world.requireNpc(id));
    const names = new Map(state().npcs.map((n) => [n.id, n.name]));
    const relationshipNames: Record<string, string> = {};
    for (const rel of npc.relationships) relationshipNames[rel.npcId] = names.get(rel.npcId) ?? rel.npcId;
    return { npc, relationshipNames };
  });
  app.get("/world/npcs/:id/thought", async (req) => {
    const { id } = parse(IdParamsSchema, req.params);
    return ctx.nexus.npcThought(id);
  });
  app.get("/world/buildings", async () => ({ buildings: structuredClone(state().buildings) }));
  app.post("/world/buildings", async (req, reply) => {
    const body = parse(PlaceBuildingRequestSchema, req.body);
    const building = await world.placeBuilding(body.type, body.x, body.y);
    reply.code(201);
    return { building };
  });
  app.get("/world/buildings/placements", async (req) => {
    const { type } = parse(PlacementQuerySchema, req.query);
    return { type, candidates: world.engine.placementCandidates(type) };
  });
  app.get("/world/log", async (req) => {
    const { limit } = parse(WorldLogQuerySchema, req.query);
    const log = state().log;
    return { entries: structuredClone(log.slice(-(limit ?? 50)).reverse()) };
  });
  app.get("/world/research", async () => research());
  app.put("/world/research", async (req) => {
    const { techId } = parse(SetResearchRequestSchema, req.body);
    await world.setResearch(techId);
    return research();
  });

  // ---------------------------------------------------------------- simulation
  app.get("/simulation", async () => world.simulationState());
  app.put("/simulation/speed", async (req) => world.setSpeed(parse(SetSpeedRequestSchema, req.body).speed));
  app.post("/simulation/pause", async () => world.setPaused(true));
  app.post("/simulation/resume", async () => world.setPaused(false));
  app.post("/simulation/save", async () => world.save());
  app.post("/simulation/step", async (req) => {
    if (ctx.config.NODE_ENV === "production") {
      throw new ApiError("NOT_ALLOWED_IN_PRODUCTION", "Debug-Endpunkt ist in Produktion deaktiviert.");
    }
    return world.step(parse(StepSimulationRequestSchema, req.body).ticks);
  });
}
