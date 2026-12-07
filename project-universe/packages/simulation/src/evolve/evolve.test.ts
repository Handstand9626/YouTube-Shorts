import { describe, expect, it } from "vitest";
import { PlayerViewSchema, RewardRuleSchema } from "@universe/shared";
import { defaultRewardRules, defaultQuestReward, reward } from "./catalog.js";
import { attributeLevel, levelForXp, levelProgress, totalXpForLevel, xpToNextLevel } from "./leveling.js";
import { dayKeyOf, endOfDayIso, isoWeekKey, periodKeyFor } from "./periods.js";
import {
  applyReward,
  autoResume,
  createPlayer,
  effectiveStreak,
  pausePlayer,
  resumePlayer,
  toPlayerView,
  useItem,
} from "./player.js";
import { computeActivityReward, createQuest, defaultQuests, toQuestView } from "./quests.js";

const TZ = "Europe/Berlin";
const at = (iso: string) => new Date(iso);
const newPlayer = () => createPlayer({ id: "local", name: "Test", timezone: TZ, now: at("2026-12-01T08:00:00Z") });

describe("leveling", () => {
  it("uses floor(100 * L^1.5) per level", () => {
    expect(xpToNextLevel(1)).toBe(100);
    expect(xpToNextLevel(2)).toBe(282);
    expect(xpToNextLevel(3)).toBe(519);
    expect(totalXpForLevel(3)).toBe(382);
  });
  it("computes level and progress", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelProgress(450)).toEqual({ level: 3, totalXp: 450, xpIntoLevel: 68, xpForNextLevel: 519, progress: 0.131 });
  });
  it("attribute levels", () => {
    expect(attributeLevel(0)).toBe(1);
    expect(attributeLevel(50)).toBe(2);
    expect(attributeLevel(199)).toBe(2);
    expect(attributeLevel(200)).toBe(3);
  });
});

describe("periods", () => {
  it("uses the player's time zone for day keys", () => {
    // 23:30 UTC = 00:30 next day in Berlin
    expect(dayKeyOf(at("2026-12-07T23:30:00Z"), TZ)).toBe("2026-12-08");
    expect(dayKeyOf(at("2026-12-07T23:30:00Z"), "UTC")).toBe("2026-12-07");
  });
  it("computes ISO weeks", () => {
    expect(isoWeekKey("2026-12-07")).toBe("2026-W50");
    expect(isoWeekKey("2027-01-01")).toBe("2026-W53");
    expect(isoWeekKey("2025-12-29")).toBe("2026-W01");
  });
  it("period keys", () => {
    const now = at("2026-12-07T10:00:00Z");
    expect(periodKeyFor("daily", now, TZ)).toBe("D:2026-12-07");
    expect(periodKeyFor("weekly", now, TZ)).toBe("W:2026-W50");
    expect(periodKeyFor("once", now, TZ)).toBe("ONCE");
  });
  it("end of day in time zone", () => {
    expect(endOfDayIso(at("2026-12-07T10:00:00Z"), TZ)).toBe("2026-12-07T22:59:59.000Z");
    expect(endOfDayIso(at("2026-12-07T10:00:00Z"), TZ, 1)).toBe("2026-12-08T22:59:59.000Z");
  });
});

describe("rewards", () => {
  it("default rules match the vision examples and the contract", () => {
    const rules = defaultRewardRules();
    for (const rule of rules) RewardRuleSchema.parse(rule);
    const programming = rules.find((r) => r.activityType === "programming")!;
    const r30 = computeActivityReward(programming, 30, 0);
    expect(r30.xp).toBe(100);
    expect(r30.resources.research).toBe(25);
    const reading = rules.find((r) => r.activityType === "reading")!;
    expect(computeActivityReward(reading, 20, 0).attributes.knowledge).toBe(10);
    const task = rules.find((r) => r.activityType === "personalTask")!;
    const t = computeActivityReward(task, 1, 0);
    expect(t.xp).toBe(50);
    expect((t.resources.wood ?? 0) + (t.resources.stone ?? 0)).toBe(20);
  });
  it("is pro rata and respects daily caps", () => {
    const rule = { ...defaultRewardRules()[0]!, dailyUnitCap: 60 };
    expect(computeActivityReward(rule, 45, 0).xp).toBe(150);
    expect(computeActivityReward(rule, 45, 30).xp).toBe(100); // only 30 of 45 minutes count
    expect(computeActivityReward(rule, 45, 60).xp).toBe(0);
    expect(computeActivityReward({ ...rule, enabled: false }, 45, 0).xp).toBe(0);
  });
  it("default quest reward: personal task = 50 XP + 20 building materials", () => {
    const r = defaultQuestReward("personalTask", "normal");
    expect(r.xp).toBe(50);
    expect((r.resources.wood ?? 0) + (r.resources.stone ?? 0)).toBe(20);
  });
});

describe("applyReward", () => {
  it("adds XP, attributes, stats, unlocks first achievement + title", () => {
    const now = at("2026-12-01T10:00:00Z");
    const result = applyReward(newPlayer(), reward({ xp: 60, attributes: { focus: 50 }, resources: { wood: 10 } }), {
      now,
      kind: "quest",
    });
    // 60 + 25 (first_quest) = 85 < 100 → still level 1
    expect(result.player.totalXp).toBe(85);
    expect(result.levelAfter).toBe(1);
    expect(result.achievementsUnlocked.map((a) => a.id)).toEqual(["first_quest"]);
    expect(result.player.unlockedTitles).toEqual(["adventurer"]);
    expect(result.player.activeTitle).toBe("adventurer");
    expect(result.player.attributes.focus).toEqual({ xp: 50, level: 2 });
    expect(result.attributeLevelUps).toEqual([{ attribute: "focus", level: 2 }]);
    expect(result.worldResources).toEqual({ wood: 10 });
    expect(result.player.stats.resourcesContributed.wood).toBe(10);
    expect(result.player.stats.streak).toEqual({ current: 1, best: 1, lastActiveDay: "2026-12-01" });
  });
  it("levels up with bonus currency and supply crate; never mutates input", () => {
    const player = newPlayer();
    const result = applyReward(player, reward({ xp: 400 }), { now: at("2026-12-01T10:00:00Z"), kind: "none" });
    expect(result.levelBefore).toBe(1);
    expect(result.levelAfter).toBe(3);
    expect(result.player.currency).toBe(50 * 2 + 50 * 3);
    expect(result.player.inventory).toEqual([
      expect.objectContaining({ itemId: "supply_crate", quantity: 2, consumable: true }),
    ]);
    expect(player.totalXp).toBe(0);
  });
  it("tracks activity minutes and unlocks code_10h", () => {
    let p = newPlayer();
    for (let i = 0; i < 10; i++) {
      p = applyReward(p, reward({ xp: 10 }), {
        now: at("2026-12-01T10:00:00Z"),
        kind: "activity",
        activity: { type: "programming", minutes: 60 },
      }).player;
    }
    expect(p.stats.minutesByActivity.programming).toBe(600);
    expect(p.achievements.map((a) => a.id)).toContain("code_10h");
    expect(p.stats.activitiesLogged).toBe(10);
  });
});

describe("streak & pause", () => {
  const activity = (p: ReturnType<typeof newPlayer>, iso: string) =>
    applyReward(p, reward({ xp: 1 }), { now: at(iso), kind: "activity", activity: { type: "reading", minutes: 20 } })
      .player;

  it("counts consecutive days, resets after a gap", () => {
    let p = newPlayer();
    p = activity(p, "2026-12-01T10:00:00Z");
    p = activity(p, "2026-12-01T18:00:00Z");
    p = activity(p, "2026-12-02T10:00:00Z");
    expect(p.stats.streak.current).toBe(2);
    p = activity(p, "2026-12-05T10:00:00Z");
    expect(p.stats.streak).toEqual({ current: 1, best: 2, lastActiveDay: "2026-12-05" });
  });
  it("pause protects the streak (no progress loss)", () => {
    let p = newPlayer();
    p = activity(p, "2026-12-01T10:00:00Z");
    p = activity(p, "2026-12-02T10:00:00Z");
    p = pausePlayer(p, at("2026-12-02T20:00:00Z"), { reason: "Urlaub" });
    expect(effectiveStreak(p, at("2026-12-06T10:00:00Z"))).toBe(2);
    p = resumePlayer(p, at("2026-12-06T08:00:00Z"));
    p = activity(p, "2026-12-06T10:00:00Z");
    expect(p.stats.streak.current).toBe(3);
    expect(p.pause.history).toHaveLength(1);
  });
  it("effective streak drops to 0 when broken; auto-resume ends pauses", () => {
    let p = activity(newPlayer(), "2026-12-01T10:00:00Z");
    expect(effectiveStreak(p, at("2026-12-02T10:00:00Z"))).toBe(1);
    expect(effectiveStreak(p, at("2026-12-04T10:00:00Z"))).toBe(0);
    p = pausePlayer(p, at("2026-12-01T12:00:00Z"), { until: "2026-12-03T00:00:00.000Z" });
    const resumed = autoResume(p, at("2026-12-04T00:00:00Z"));
    expect(resumed.pause.active).toBe(false);
    expect(resumed.pause.history[0]?.end).toBe("2026-12-03T00:00:00.000Z");
    expect(autoResume(resumed, at("2026-12-05T00:00:00Z"))).toBe(resumed);
  });
});

describe("quests & items", () => {
  it("quest view marks completion per period", () => {
    const now = at("2026-12-07T10:00:00Z");
    const [daily] = defaultQuests(now);
    const completion = {
      id: "c1",
      questId: daily!.id,
      playerId: "local",
      periodKey: "D:2026-12-07",
      idempotencyKey: null,
      reward: daily!.reward,
      completedAt: now.toISOString(),
    };
    expect(toQuestView(daily!, [completion], now, TZ)).toMatchObject({ completedThisPeriod: true, available: false });
    expect(toQuestView(daily!, [completion], at("2026-12-08T10:00:00Z"), TZ)).toMatchObject({
      completedThisPeriod: false,
      available: true,
    });
  });
  it("expired quests are not available", () => {
    const now = at("2026-12-07T10:00:00Z");
    const quest = createQuest({
      id: "g1",
      title: "x",
      description: "",
      recurrence: "once",
      category: "general",
      difficulty: "easy",
      origin: "generated",
      expiresAt: "2026-12-07T09:00:00.000Z",
      now,
    });
    expect(toQuestView(quest, [], now, TZ)).toMatchObject({ status: "expired", available: false });
  });
  it("supply crate sends resources to the world", () => {
    const p = applyReward(newPlayer(), reward({ xp: 100 }), { now: at("2026-12-01T10:00:00Z"), kind: "none" }).player;
    const used = useItem(p, "supply_crate", at("2026-12-01T11:00:00Z"));
    expect(used.worldResources).toEqual({ food: 30, wood: 20, stone: 20 });
    expect(used.player.inventory).toEqual([]);
    expect(() => useItem(used.player, "supply_crate", at("2026-12-01T11:00:00Z"))).toThrow();
  });
  it("player view satisfies the contract", () => {
    const p = applyReward(newPlayer(), reward({ xp: 500 }), { now: at("2026-12-01T10:00:00Z"), kind: "quest" }).player;
    expect(() => PlayerViewSchema.parse(toPlayerView(p, at("2026-12-01T12:00:00Z")))).not.toThrow();
  });
});
