/**
 * Storage contract test suite. Every Storage implementation must pass it.
 * Exported (not a *.test.ts file) so each implementation's test can run it.
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import type { ActivityEntry, PlayerState, Quest, QuestCompletion } from "@universe/shared";
import { DuplicateError, VersionConflictError } from "./errors.js";
import { createSnapshotInput, loadLatestValidWorld } from "./snapshot.js";
import type { Storage } from "./types.js";

const NOW = "2026-12-07T10:00:00.000Z";
const reward = { xp: 10, currency: 1, attributes: { focus: 2 }, resources: { wood: 5 }, items: [] };

export function samplePlayer(id = "local"): PlayerState {
  const attr = { xp: 0, level: 1 };
  return {
    schemaVersion: 1,
    id,
    name: "Test",
    totalXp: 0,
    level: 1,
    currency: 0,
    attributes: {
      intelligence: attr,
      strength: attr,
      creativity: attr,
      focus: attr,
      communication: attr,
      programming: attr,
      knowledge: attr,
    },
    unlockedTitles: [],
    activeTitle: null,
    inventory: [],
    achievements: [],
    stats: {
      questsCompleted: 0,
      activitiesLogged: 0,
      minutesByActivity: {},
      totalXpEarned: 0,
      currencyEarned: 0,
      resourcesContributed: { food: 0, wood: 0, stone: 0, research: 0 },
      streak: { current: 0, best: 0, lastActiveDay: null },
    },
    pause: { active: false, since: null, until: null, reason: null, history: [] },
    settings: { timezone: "Europe/Berlin", language: "de" },
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
  };
}

const sampleQuest = (id: string): Quest => ({
  id,
  title: `Quest ${id}`,
  description: "",
  recurrence: "daily",
  origin: "custom",
  category: "general",
  difficulty: "normal",
  reward,
  status: "active",
  createdAt: NOW,
  updatedAt: NOW,
  expiresAt: null,
});

const completion = (id: string, questId: string, periodKey: string, key: string | null = null): QuestCompletion => ({
  id,
  questId,
  playerId: "local",
  periodKey,
  idempotencyKey: key,
  reward,
  completedAt: NOW,
});

const activity = (id: string, key: string | null): ActivityEntry => ({
  id,
  playerId: "local",
  type: "reading",
  minutes: 20,
  count: null,
  note: null,
  reward,
  idempotencyKey: key,
  dayKey: "2026-12-07",
  createdAt: NOW,
});

export function runStorageContract(name: string, factory: () => Promise<Storage>, cleanup?: () => Promise<void>): void {
  describe(`storage contract: ${name}`, () => {
    let storage: Storage;

    beforeEach(async () => {
      storage = await factory();
      await storage.init();
    });
    afterEach(async () => {
      await storage.close();
      await cleanup?.();
    });

    it("player insert + optimistic update", async () => {
      const saved = await storage.savePlayer(samplePlayer(), null);
      expect(saved.version).toBe(1);
      await expect(storage.savePlayer(samplePlayer(), null)).rejects.toBeInstanceOf(DuplicateError);
      const updated = await storage.savePlayer({ ...saved, name: "Neu" }, 1);
      expect(updated.version).toBe(2);
      await expect(storage.savePlayer({ ...saved, name: "Alt" }, 1)).rejects.toBeInstanceOf(VersionConflictError);
      expect((await storage.getPlayer("local"))?.name).toBe("Neu");
      expect(await storage.getPlayer("nobody")).toBeNull();
    });

    it("quests upsert and list", async () => {
      await storage.saveQuest("local", sampleQuest("q1"));
      await storage.saveQuest("local", { ...sampleQuest("q1"), title: "Geändert" });
      await storage.saveQuest("local", sampleQuest("q2"));
      const quests = await storage.listQuests("local");
      expect(quests.map((q) => q.id)).toEqual(["q1", "q2"]);
      expect((await storage.getQuest("q1"))?.title).toBe("Geändert");
    });

    it("commitReward is atomic and prevents duplicate rewards", async () => {
      await storage.savePlayer(samplePlayer(), null);
      await storage.saveQuest("local", sampleQuest("q1"));
      const first = await storage.commitReward({
        player: { ...samplePlayer(), totalXp: 10 },
        expectedVersion: 1,
        completion: completion("c1", "q1", "D:2026-12-07", "key-aaaaaaaa"),
        worldGrant: { worldId: "main", source: "quest", sourceId: "q1", resources: { wood: 5 } },
      });
      expect(first.player.version).toBe(2);
      expect(first.worldGrant?.seq).toBeGreaterThan(0);

      // Same quest + period → duplicate, and nothing else is written (player version unchanged).
      await expect(
        storage.commitReward({
          player: { ...samplePlayer(), totalXp: 20 },
          expectedVersion: 2,
          completion: completion("c2", "q1", "D:2026-12-07"),
          worldGrant: { worldId: "main", source: "quest", sourceId: "q1", resources: { wood: 5 } },
        }),
      ).rejects.toBeInstanceOf(DuplicateError);
      expect((await storage.getPlayer("local"))?.version).toBe(2);
      expect((await storage.getPlayer("local"))?.totalXp).toBe(10);
      expect(await storage.listWorldGrants("main", 0)).toHaveLength(1);

      // Same idempotency key → duplicate.
      await expect(
        storage.commitReward({
          player: samplePlayer(),
          expectedVersion: 2,
          completion: completion("c3", "q1", "D:2026-12-08", "key-aaaaaaaa"),
        }),
      ).rejects.toBeInstanceOf(DuplicateError);

      // Next period works.
      await storage.commitReward({
        player: samplePlayer(),
        expectedVersion: 2,
        completion: completion("c4", "q1", "D:2026-12-08"),
      });
      expect(await storage.listCompletions("local", { questId: "q1" })).toHaveLength(2);
      expect((await storage.findCompletionByIdempotencyKey("key-aaaaaaaa"))?.id).toBe("c1");
    });

    it("commitReward rejects stale player versions", async () => {
      await storage.savePlayer(samplePlayer(), null);
      await expect(
        storage.commitReward({ player: samplePlayer(), expectedVersion: 7, activity: activity("a1", null) }),
      ).rejects.toBeInstanceOf(VersionConflictError);
      expect(await storage.listActivities("local")).toHaveLength(0);
    });

    it("activities with idempotency keys", async () => {
      await storage.savePlayer(samplePlayer(), null);
      await storage.commitReward({ player: samplePlayer(), expectedVersion: 1, activity: activity("a1", "act-key-0001") });
      await expect(
        storage.commitReward({ player: samplePlayer(), expectedVersion: 2, activity: activity("a2", "act-key-0001") }),
      ).rejects.toBeInstanceOf(DuplicateError);
      expect((await storage.findActivityByIdempotencyKey("act-key-0001"))?.id).toBe("a1");
      expect(await storage.listActivities("local", { dayKey: "2026-12-07" })).toHaveLength(1);
    });

    it("world grants are sequenced", async () => {
      await storage.savePlayer(samplePlayer(), null);
      for (let i = 0; i < 3; i++) {
        await storage.commitReward({
          player: samplePlayer(),
          expectedVersion: i + 1,
          worldGrant: { worldId: "main", source: "item", sourceId: `i${i}`, resources: { food: i + 1 } },
        });
      }
      const all = await storage.listWorldGrants("main", 0);
      expect(all.map((g) => g.resources.food)).toEqual([1, 2, 3]);
      expect(await storage.listWorldGrants("main", all[1]!.seq)).toHaveLength(1);
    });

    it("world snapshots: retention + fallback to the last valid one", async () => {
      const state = { schemaVersion: 1, id: "main", tick: 1 } as never;
      // Not a full WorldState: verify fallback logic with a corrupted checksum.
      const a = createSnapshotInput(state);
      await storage.saveWorldSnapshot(a, 2);
      await storage.saveWorldSnapshot({ ...a, tick: 2 }, 2);
      await storage.saveWorldSnapshot({ ...a, tick: 3, checksum: "broken" }, 2);
      const list = await storage.listWorldSnapshots("main", 10);
      expect(list.map((s) => s.tick)).toEqual([3, 2]);
      // Both invalid (bad checksum / incomplete schema) → null, with reasons.
      expect(await loadLatestValidWorld(storage, "main")).toBeNull();
    });

    it("reward rules, nexus messages, memories, settings", async () => {
      const rule = {
        activityType: "reading" as const,
        label: "Lesen",
        unit: "minutes" as const,
        unitSize: 20,
        reward,
        dailyUnitCap: null,
        enabled: true,
      };
      await storage.replaceRewardRules([rule]);
      await storage.saveRewardRule({ ...rule, unitSize: 30 });
      expect(await storage.listRewardRules()).toEqual([{ ...rule, unitSize: 30 }]);

      const msg = (id: string, createdAt: string) => ({
        id,
        role: "user" as const,
        content: id,
        createdAt,
        intent: null,
        provider: null,
        actions: [],
      });
      await storage.appendNexusMessages("local", [msg("m1", "2026-12-07T10:00:00.000Z"), msg("m2", "2026-12-07T10:00:01.000Z")]);
      await storage.appendNexusMessages("local", [msg("m3", "2026-12-07T10:00:02.000Z")]);
      expect((await storage.listNexusMessages("local", 2)).map((m) => m.id)).toEqual(["m2", "m3"]);

      await storage.saveMemory("local", {
        id: "mem1",
        kind: "fact",
        content: "Lernt morgens am besten",
        source: "user",
        importance: 0.6,
        createdAt: NOW,
      });
      expect(await storage.listMemories("local")).toHaveLength(1);
      expect(await storage.deleteMemory("local", "mem1")).toBe(true);
      expect(await storage.deleteMemory("local", "mem1")).toBe(false);

      expect(await storage.getSetting("x")).toBeNull();
      await storage.setSetting("x", { a: 1 });
      expect(await storage.getSetting("x")).toEqual({ a: 1 });
    });
  });
}
