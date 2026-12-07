import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  IDEMPOTENCY_HEADER,
  CompleteQuestRequestSchema,
  CreateQuestRequestSchema,
  GenerateQuestsRequestSchema,
  IdParamsSchema,
  ListActivitiesQuerySchema,
  ListQuestsQuerySchema,
  LogActivityRequestSchema,
  PausePlayerRequestSchema,
  UpdatePlayerRequestSchema,
  UpdateQuestRequestSchema,
  UpdateRewardRuleRequestSchema,
  ActivityTypeSchema,
  type AchievementView,
} from "@universe/shared";
import { achievementDefinitions } from "@universe/simulation";
import type { AppContext } from "../context.js";
import { parse } from "../lib/util.js";

/** Idempotency key from body or `Idempotency-Key` header (body wins). */
function idempotencyKey(bodyKey: string | undefined, headers: Record<string, unknown>): string | undefined {
  if (bodyKey) return bodyKey;
  const header = headers[IDEMPOTENCY_HEADER];
  if (typeof header !== "string" || header === "") return undefined;
  return parse(z.string().min(8).max(128), header);
}

/** EVOLVE: player, quests, activities, reward rules, achievements. */
export function evolveRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { players, quests, rewards, nexus } = ctx;

  // ---------------------------------------------------------------- player
  app.get("/player", async () => players.view(await players.load()));
  app.patch("/player", async (req) => players.view(await players.update(parse(UpdatePlayerRequestSchema, req.body))));
  app.post("/player/pause", async (req) => players.view(await players.pause(parse(PausePlayerRequestSchema, req.body))));
  app.post("/player/resume", async () => players.view(await players.resume()));
  app.post("/player/inventory/:itemId/use", async (req) => {
    const { itemId } = parse(z.object({ itemId: z.string().min(1).max(64) }), req.params);
    return players.useItem(itemId);
  });

  // ---------------------------------------------------------------- quests
  app.get("/quests", async (req) => {
    const query = parse(ListQuestsQuerySchema, req.query);
    return { quests: await quests.views(query) };
  });
  app.post("/quests", async (req, reply) => {
    const body = parse(CreateQuestRequestSchema, req.body);
    reply.code(201);
    return quests.create(body);
  });
  app.post("/quests/generate", async (req, reply) => {
    const { count } = parse(GenerateQuestsRequestSchema, req.body);
    reply.code(201);
    return { quests: await nexus.generateQuests(count) };
  });
  app.get("/quests/completions", async () => ({ completions: await quests.completions() }));
  app.get("/quests/:id", async (req) => {
    const { id } = parse(IdParamsSchema, req.params);
    return quests.view(await quests.require(id));
  });
  app.patch("/quests/:id", async (req) => {
    const { id } = parse(IdParamsSchema, req.params);
    return quests.update(id, parse(UpdateQuestRequestSchema, req.body));
  });
  app.delete("/quests/:id", async (req) => {
    const { id } = parse(IdParamsSchema, req.params);
    return quests.archive(id);
  });
  app.post("/quests/:id/complete", async (req) => {
    const { id } = parse(IdParamsSchema, req.params);
    const body = parse(CompleteQuestRequestSchema, req.body);
    return rewards.completeQuest(id, idempotencyKey(body.idempotencyKey, req.headers));
  });

  // ---------------------------------------------------------------- activities & rules
  app.get("/activities", async (req) => {
    const query = parse(ListActivitiesQuerySchema, req.query);
    return {
      activities: await ctx.storage.listActivities(players.id, {
        limit: query.limit ?? 50,
        ...(query.day ? { dayKey: query.day } : {}),
      }),
    };
  });
  app.post("/activities", async (req, reply) => {
    const body = parse(LogActivityRequestSchema, req.body);
    const result = await rewards.logActivity({ ...body, idempotencyKey: idempotencyKey(body.idempotencyKey, req.headers) });
    reply.code(result.replayed ? 200 : 201);
    return result;
  });
  app.get("/rewards/rules", async () => ({ rules: await rewards.rules() }));
  app.put("/rewards/rules/:activityType", async (req) => {
    const { activityType } = parse(z.object({ activityType: ActivityTypeSchema }), req.params);
    return rewards.updateRule(activityType, parse(UpdateRewardRuleRequestSchema, req.body));
  });
  app.post("/rewards/rules/reset", async () => ({ rules: await rewards.resetRules() }));

  app.get("/achievements", async () => {
    const player = await players.load();
    const unlocked = new Map(player.achievements.map((a) => [a.id, a.unlockedAt]));
    const achievements: AchievementView[] = achievementDefinitions().map((def) => ({
      ...def,
      unlockedAt: unlocked.get(def.id) ?? null,
    }));
    return { achievements };
  });
}
