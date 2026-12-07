import { createHash } from "node:crypto";
import { WorldStateSchema, type WorldState } from "@universe/shared";
import type { Storage, StoredWorldSnapshot, WorldSnapshotInput } from "./types.js";

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function createSnapshotInput(state: WorldState): WorldSnapshotInput {
  const data = JSON.stringify(state);
  return { worldId: state.id, tick: state.tick, schemaVersion: state.schemaVersion, checksum: sha256(data), data };
}

export type SnapshotProblem = { snapshotId: number; tick: number; reason: string };

export interface LoadedWorld {
  state: WorldState;
  snapshot: StoredWorldSnapshot;
  /** Newer snapshots that were skipped because they were invalid. */
  skipped: SnapshotProblem[];
}

/** Verify checksum + schema. Returns the parsed state or a reason. */
export function verifySnapshot(snapshot: StoredWorldSnapshot): { state: WorldState } | { reason: string } {
  if (sha256(snapshot.data) !== snapshot.checksum) return { reason: "checksum mismatch" };
  let json: unknown;
  try {
    json = JSON.parse(snapshot.data);
  } catch {
    return { reason: "invalid JSON" };
  }
  const parsed = WorldStateSchema.safeParse(json);
  if (!parsed.success) return { reason: `schema: ${parsed.error.issues[0]?.message ?? "invalid"}` };
  return { state: parsed.data };
}

/** Load the newest valid world snapshot, falling back to older ones if newer ones are corrupt. */
export async function loadLatestValidWorld(storage: Storage, worldId: string, scan = 20): Promise<LoadedWorld | null> {
  const snapshots = await storage.listWorldSnapshots(worldId, scan);
  const skipped: SnapshotProblem[] = [];
  for (const snapshot of snapshots) {
    const result = verifySnapshot(snapshot);
    if ("state" in result) return { state: result.state, snapshot, skipped };
    skipped.push({ snapshotId: snapshot.id, tick: snapshot.tick, reason: result.reason });
  }
  return null;
}
