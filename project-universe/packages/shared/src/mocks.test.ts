import { describe, expect, it } from "vitest";
import {
  AchievementViewSchema,
  ActivityEntrySchema,
  ClientMessageSchema,
  DailySummarySchema,
  LogActivityRequestSchema,
  NexusMessageSchema,
  NexusPersonalitySchema,
  NpcSchema,
  PermissionGrantSchema,
  PlayerViewSchema,
  QuestDraftSchema,
  QuestViewSchema,
  RewardRuleSchema,
  RewardSchema,
  ServerEventSchema,
  SimSpeedSchema,
  WorldViewSchema,
  mocks,
} from "./index.js";

describe("mock data matches the shared contract", () => {
  it("player", () => {
    expect(() => PlayerViewSchema.parse(mocks.MOCK_PLAYER)).not.toThrow();
  });
  it("quests, rules, activities, achievements", () => {
    for (const q of mocks.MOCK_QUESTS) QuestViewSchema.parse(q);
    for (const r of mocks.MOCK_REWARD_RULES) RewardRuleSchema.parse(r);
    for (const a of mocks.MOCK_ACTIVITIES) ActivityEntrySchema.parse(a);
    for (const a of mocks.MOCK_ACHIEVEMENTS) AchievementViewSchema.parse(a);
  });
  it("world + npcs", () => {
    const world = WorldViewSchema.parse(mocks.MOCK_WORLD);
    expect(world.map.tiles.length).toBe(world.map.width * world.map.height);
    for (const n of mocks.MOCK_NPCS) NpcSchema.parse(n);
  });
  it("nexus", () => {
    NexusPersonalitySchema.parse(mocks.MOCK_PERSONALITY);
    for (const m of mocks.MOCK_MESSAGES) NexusMessageSchema.parse(m);
    for (const d of mocks.MOCK_QUEST_DRAFTS) QuestDraftSchema.parse(d);
    for (const p of mocks.MOCK_PERMISSIONS) PermissionGrantSchema.parse(p);
    DailySummarySchema.parse(mocks.MOCK_DAILY_SUMMARY);
  });
  it("websocket events", () => {
    for (const e of mocks.MOCK_WS_EVENTS) ServerEventSchema.parse(e);
  });
});

describe("contract rules", () => {
  it("reward defaults fill missing fields", () => {
    expect(RewardSchema.parse({ xp: 10 })).toEqual({ xp: 10, currency: 0, attributes: {}, resources: {}, items: [] });
  });
  it("activity needs minutes or count", () => {
    expect(LogActivityRequestSchema.safeParse({ type: "reading" }).success).toBe(false);
    expect(LogActivityRequestSchema.safeParse({ type: "reading", minutes: 20 }).success).toBe(true);
    expect(LogActivityRequestSchema.safeParse({ type: "reading", minutes: 601 }).success).toBe(false);
  });
  it("sim speed only allows defined steps", () => {
    expect(SimSpeedSchema.safeParse(5).success).toBe(true);
    expect(SimSpeedSchema.safeParse(3).success).toBe(false);
  });
  it("client messages are validated", () => {
    expect(ClientMessageSchema.safeParse({ type: "simulation.setSpeed", speed: 2 }).success).toBe(true);
    expect(ClientMessageSchema.safeParse({ type: "simulation.setSpeed", speed: 7 }).success).toBe(false);
    expect(ClientMessageSchema.safeParse({ type: "hack" }).success).toBe(false);
  });
});
