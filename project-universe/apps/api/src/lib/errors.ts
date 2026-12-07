import type { ApiErrorCode } from "@universe/shared";
import { CommandError, ItemError } from "@universe/simulation";
import { DuplicateError, VersionConflictError } from "@universe/database";
import { ZodError } from "zod";

const STATUS: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  ALREADY_COMPLETED: 409,
  QUEST_NOT_AVAILABLE: 409,
  INSUFFICIENT_RESOURCES: 422,
  INVALID_PLACEMENT: 422,
  PERMISSION_DENIED: 403,
  PROVIDER_UNAVAILABLE: 503,
  NOT_ALLOWED_IN_PRODUCTION: 403,
  INTERNAL_ERROR: 500,
};

/** Error with a contract error code (see `API_ERROR_CODES` / docs/API.md). */
export class ApiError extends Error {
  readonly statusCode: number;

  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = STATUS[code];
  }
}

export const notFound = (what: string) => new ApiError("NOT_FOUND", `${what} nicht gefunden.`);

/** Maps domain errors from the packages to API errors. Unknown errors become INTERNAL_ERROR. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) return new ApiError("VALIDATION_ERROR", "Ungültige Eingabe.", error.issues);
  if (error instanceof CommandError) return new ApiError(error.code, error.message, error.details);
  if (error instanceof ItemError) return new ApiError(error.code, error.message);
  if (error instanceof DuplicateError) {
    return error.kind === "completion"
      ? new ApiError("ALREADY_COMPLETED", "Diese Quest wurde in diesem Zeitraum bereits abgeschlossen.")
      : new ApiError("CONFLICT", error.message);
  }
  if (error instanceof VersionConflictError) {
    return new ApiError("CONFLICT", "Gleichzeitige Änderung erkannt – bitte erneut versuchen.");
  }
  const fastifyError = error as { statusCode?: number; code?: string; message?: string; validation?: unknown };
  if (typeof fastifyError?.statusCode === "number" && fastifyError.statusCode >= 400 && fastifyError.statusCode < 500) {
    // Malformed JSON, payload too large, unsupported media type …
    if (fastifyError.statusCode === 404) return new ApiError("NOT_FOUND", fastifyError.message ?? "Nicht gefunden.");
    return new ApiError("VALIDATION_ERROR", fastifyError.message ?? "Ungültige Anfrage.");
  }
  return new ApiError("INTERNAL_ERROR", "Interner Serverfehler.");
}
