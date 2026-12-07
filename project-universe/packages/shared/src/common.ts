import { z } from "zod";
import { AttributeSchema, ResourceTypeSchema } from "./enums.js";

export const IdSchema = z.string().min(1).max(64);
export type Id = z.infer<typeof IdSchema>;

/** ISO-8601 UTC timestamp, e.g. `2026-12-07T18:00:00.000Z`. */
export const IsoDateTimeSchema = z.iso.datetime();
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

/** Calendar day in the player's time zone, `YYYY-MM-DD`. */
export const DayKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");
export type DayKey = z.infer<typeof DayKeySchema>;

export const Vec2Schema = z.object({ x: z.number().int(), y: z.number().int() });
export type Vec2 = z.infer<typeof Vec2Schema>;

/** Partial map resource -> amount (e.g. a cost or a reward). */
export const ResourceBagSchema = z.partialRecord(ResourceTypeSchema, z.number().nonnegative());
export type ResourceBag = z.infer<typeof ResourceBagSchema>;

/** Complete map resource -> amount (all four resources present). */
export const ResourceAmountsSchema = z.object({
  food: z.number(),
  wood: z.number(),
  stone: z.number(),
  research: z.number(),
});
export type ResourceAmounts = z.infer<typeof ResourceAmountsSchema>;

/** Partial map attribute -> attribute XP. */
export const AttributeBagSchema = z.partialRecord(AttributeSchema, z.number().int().nonnegative());
export type AttributeBag = z.infer<typeof AttributeBagSchema>;

export const ItemGrantSchema = z.object({
  itemId: IdSchema,
  quantity: z.number().int().positive(),
});
export type ItemGrant = z.infer<typeof ItemGrantSchema>;

/**
 * A reward. `resources` flow into the GENESIS world stockpile – this is the bridge
 * between real-life progress and the virtual world.
 */
export const RewardSchema = z.object({
  xp: z.number().int().nonnegative().default(0),
  currency: z.number().int().nonnegative().default(0),
  attributes: AttributeBagSchema.default({}),
  resources: ResourceBagSchema.default({}),
  items: z.array(ItemGrantSchema).default([]),
});
export type Reward = z.infer<typeof RewardSchema>;
export type RewardInput = z.input<typeof RewardSchema>;

export const API_ERROR_CODES = [
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "CONFLICT",
  "ALREADY_COMPLETED",
  "QUEST_NOT_AVAILABLE",
  "INSUFFICIENT_RESOURCES",
  "INVALID_PLACEMENT",
  "PERMISSION_DENIED",
  "PROVIDER_UNAVAILABLE",
  "NOT_ALLOWED_IN_PRODUCTION",
  "INTERNAL_ERROR",
] as const;
export const ApiErrorCodeSchema = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

/** Every non-2xx JSON response has this shape. */
export const ApiErrorSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
