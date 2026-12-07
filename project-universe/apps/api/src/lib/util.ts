import type { z } from "zod";
import { ApiError } from "./errors.js";

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** Validates input with a contract schema; throws VALIDATION_ERROR with Zod issues. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input ?? {});
  if (!result.success) throw new ApiError("VALIDATION_ERROR", "Ungültige Eingabe.", result.error.issues);
  return result.data;
}

/**
 * Serializes async critical sections (e.g. all reward transactions of the local player), so
 * concurrent requests cannot interleave read-modify-write cycles.
 */
export class Mutex {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task, task);
    this.tail = result.catch(() => undefined);
    return result;
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}
