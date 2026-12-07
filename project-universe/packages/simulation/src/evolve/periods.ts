import type { DayKey, QuestRecurrence } from "@universe/shared";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Calendar day (`YYYY-MM-DD`) of an instant in the given IANA time zone. */
export function dayKeyOf(instant: Date, timeZone: string): DayKey {
  const parts = formatter(timeZone).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dayKeyToUtc(dayKey: DayKey): Date {
  const [y, m, d] = dayKey.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(dayKey: DayKey, days: number): DayKey {
  const date = dayKeyToUtc(dayKey);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (b - a). */
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((dayKeyToUtc(b).getTime() - dayKeyToUtc(a).getTime()) / 86_400_000);
}

/** ISO-8601 week key of a calendar day, e.g. `2026-W50`. */
export function isoWeekKey(dayKey: DayKey): string {
  const date = dayKeyToUtc(dayKey);
  const weekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
  date.setUTCDate(date.getUTCDate() + 4 - weekday); // Thursday of this week
  const year = date.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Period key used for once-per-period quest completions. */
export function periodKeyFor(recurrence: QuestRecurrence, instant: Date, timeZone: string): string {
  switch (recurrence) {
    case "daily":
      return `D:${dayKeyOf(instant, timeZone)}`;
    case "weekly":
      return `W:${isoWeekKey(dayKeyOf(instant, timeZone))}`;
    case "once":
      return "ONCE";
  }
}

/** End of the calendar day (23:59:59.999) `days` days after `instant`, as UTC ISO string (approx. in tz). */
export function endOfDayIso(instant: Date, timeZone: string, days = 0): string {
  const key = addDays(dayKeyOf(instant, timeZone), days);
  // Find the UTC instant whose local day is `key` at 23:59 – search ±14h around UTC midnight.
  const base = dayKeyToUtc(key).getTime() + 23 * 3_600_000 + 59 * 60_000 + 59_000;
  for (let offsetH = -14; offsetH <= 14; offsetH++) {
    const candidate = new Date(base - offsetH * 3_600_000);
    const next = new Date(candidate.getTime() + 1000);
    if (dayKeyOf(candidate, timeZone) === key && dayKeyOf(next, timeZone) !== key) {
      return candidate.toISOString();
    }
  }
  return new Date(base).toISOString();
}
