import { FileStorage } from "./file.js";
import { MemoryStorage } from "./memory.js";
import type { Storage, StorageDriver } from "./types.js";

export * from "./types.js";
export * from "./errors.js";
export * from "./snapshot.js";
export { MemoryStorage, emptyMemoryData, type MemoryData } from "./memory.js";
export { FileStorage } from "./file.js";

export interface StorageOptions {
  driver: StorageDriver;
  databaseUrl?: string | undefined;
  dataDir?: string | undefined;
}

/**
 * Create a storage backend. The Prisma client is imported lazily so that `file`/`memory`
 * setups never load the database driver.
 */
export async function createStorage(options: StorageOptions): Promise<Storage> {
  switch (options.driver) {
    case "memory":
      return new MemoryStorage();
    case "file":
      return new FileStorage(options.dataDir ?? ".data");
    case "postgres": {
      if (!options.databaseUrl) throw new Error("DATABASE_URL is required for STORAGE_DRIVER=postgres");
      const { PrismaStorage } = await import("./prisma.js");
      return new PrismaStorage(options.databaseUrl);
    }
  }
}
