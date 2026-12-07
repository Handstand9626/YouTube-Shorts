import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { CorruptDataError } from "./errors.js";
import { MemoryStorage, emptyMemoryData, type MemoryData } from "./memory.js";
import type { StorageDriver } from "./types.js";

/**
 * Zero-setup persistent storage: the whole dataset lives in one JSON file, written atomically
 * (write to temp file, then rename) after every mutation. Suitable for a single local player.
 */
export class FileStorage extends MemoryStorage {
  override readonly driver: StorageDriver = "file";
  private readonly file: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    super();
    this.file = path.resolve(dataDir, "universe.json");
  }

  get filePath(): string {
    return this.file;
  }

  override async init(): Promise<void> {
    await mkdir(path.dirname(this.file), { recursive: true });
    let text: string;
    try {
      text = await readFile(this.file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        this.data = emptyMemoryData();
        return;
      }
      throw error;
    }
    let parsed: MemoryData;
    try {
      parsed = JSON.parse(text) as MemoryData;
    } catch {
      throw new CorruptDataError(`Save file ${this.file} is not valid JSON. Restore a backup or delete it.`);
    }
    if (parsed?.formatVersion !== 1) throw new CorruptDataError(`Unsupported save file format in ${this.file}`);
    this.data = { ...emptyMemoryData(), ...parsed };
  }

  override async close(): Promise<void> {
    await this.writeChain;
  }

  protected override async afterMutation(): Promise<void> {
    const text = JSON.stringify(this.data);
    const tmp = `${this.file}.tmp`;
    // Never let one failed write block all later writes.
    this.writeChain = this.writeChain.catch(() => undefined).then(async () => {
      await writeFile(tmp, text, "utf8");
      await rename(tmp, this.file);
    });
    await this.writeChain;
  }
}
