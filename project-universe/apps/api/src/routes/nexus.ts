import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  ChatRequestSchema,
  CreateMemoryRequestSchema,
  DailySummaryQuerySchema,
  IdParamsSchema,
  PermissionScopeSchema,
  UpdatePermissionRequestSchema,
  UpdatePersonalityRequestSchema,
} from "@universe/shared";
import type { AppContext } from "../context.js";
import { parse } from "../lib/util.js";

/** NEXUS assistant. */
export function nexusRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { nexus } = ctx;

  app.post("/nexus/chat", async (req) => nexus.chat(parse(ChatRequestSchema, req.body).message));
  app.get("/nexus/messages", async () => ({ messages: await nexus.messages() }));
  app.get("/nexus/summary/daily", async (req) => nexus.dailySummary(parse(DailySummaryQuerySchema, req.query).day));
  app.get("/nexus/suggestions", async () => ({ suggestions: await nexus.suggestions() }));
  app.get("/nexus/personality", async () => nexus.personality());
  app.put("/nexus/personality", async (req) => nexus.updatePersonality(parse(UpdatePersonalityRequestSchema, req.body)));
  app.get("/nexus/memories", async () => ({ memories: await nexus.memories() }));
  app.post("/nexus/memories", async (req, reply) => {
    const body = parse(CreateMemoryRequestSchema, req.body);
    reply.code(201);
    return nexus.createMemory({ content: body.content, kind: body.kind });
  });
  app.delete("/nexus/memories/:id", async (req, reply) => {
    const { id } = parse(IdParamsSchema, req.params);
    await nexus.deleteMemory(id);
    reply.code(204);
    return null;
  });
  app.get("/nexus/permissions", async () => ({ permissions: await nexus.permissionList() }));
  app.put("/nexus/permissions/:scope", async (req) => {
    const { scope } = parse(z.object({ scope: PermissionScopeSchema }), req.params);
    return nexus.setPermission(scope, parse(UpdatePermissionRequestSchema, req.body).level);
  });
  app.get("/nexus/providers", async () => nexus.providerStatus());
}
