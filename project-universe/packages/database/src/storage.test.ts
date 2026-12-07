import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { WorldEngine } from "@universe/simulation";
import { runStorageContract, samplePlayer } from "./contract.js";
import { CorruptDataError } from "./errors.js";
import { FileStorage } from "./file.js";
import { MemoryStorage } from "./memory.js";
import { createSnapshotInput, loadLatestValidWorld } from "./snapshot.js";

runStorageContract("memory", async () => new MemoryStorage());

let fileDir = "";
runStorageContract(
  "file",
  async () => {
    fileDir = await mkdtemp(path.join(tmpdir(), "universe-file-"));
    return new FileStorage(fileDir);
  },
  async () => {
    await rm(fileDir, { recursive: true, force: true });
  },
);

// Runs only when a PostgreSQL test database is configured (e.g. in CI or locally).
const pgUrl = process.env.TEST_DATABASE_URL;
if (pgUrl) {
  runStorageContract("postgres", async () => {
    const { PrismaStorage } = await import("./prisma.js");
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: pgUrl });
    await client.connect();
    await client.query(
      'TRUNCATE "Player","Quest","QuestCompletion","ActivityEntry","RewardRule","WorldSnapshot","WorldGrant","NexusMessage","NexusMemory","Setting" RESTART IDENTITY CASCADE',
    );
    await client.end();
    return new PrismaStorage(pgUrl);
  });
} else {
  describe.skip("storage contract: postgres (set TEST_DATABASE_URL to run)", () => {
    it("skipped", () => {});
  });
}

describe("file storage persistence", () => {
  it("survives a restart", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "universe-file-"));
    try {
      const a = new FileStorage(dir);
      await a.init();
      await a.savePlayer(samplePlayer(), null);
      await a.close();
      const b = new FileStorage(dir);
      await b.init();
      expect((await b.getPlayer("local"))?.version).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("refuses a corrupt save file instead of overwriting it", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "universe-file-"));
    try {
      await writeFile(path.join(dir, "universe.json"), "{not json", "utf8");
      await expect(new FileStorage(dir).init()).rejects.toBeInstanceOf(CorruptDataError);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("world snapshot recovery", () => {
  it("loads the newest valid snapshot and skips corrupted ones", async () => {
    const storage = new MemoryStorage();
    const engine = WorldEngine.create({ id: "main", name: "T", seed: "snap" });
    await storage.saveWorldSnapshot(createSnapshotInput(engine.snapshot()), 5);
    engine.step(10);
    const good = createSnapshotInput(engine.snapshot());
    await storage.saveWorldSnapshot(good, 5);
    // A newer, corrupted snapshot (e.g. partial write) must be skipped.
    await storage.saveWorldSnapshot({ ...good, tick: good.tick + 1, data: good.data.slice(0, 100) }, 5);
    const loaded = await loadLatestValidWorld(storage, "main");
    expect(loaded?.state.tick).toBe(engine.tick);
    expect(loaded?.skipped).toEqual([expect.objectContaining({ reason: "checksum mismatch" })]);
  });
});
