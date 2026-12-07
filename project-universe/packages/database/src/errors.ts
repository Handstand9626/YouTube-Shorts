export type DuplicateKind = "completion" | "activity" | "idempotencyKey" | "player";

/** A unique constraint prevented a duplicate (e.g. second reward for the same quest period). */
export class DuplicateError extends Error {
  constructor(
    readonly kind: DuplicateKind,
    message = `Duplicate ${kind}`,
  ) {
    super(message);
    this.name = "DuplicateError";
  }
}

/** Optimistic locking failed: the record changed since it was read. */
export class VersionConflictError extends Error {
  constructor(message = "Version conflict") {
    super(message);
    this.name = "VersionConflictError";
  }
}

/** Stored data failed validation (corrupt or incompatible save). */
export class CorruptDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CorruptDataError";
  }
}
