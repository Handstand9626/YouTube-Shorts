import {
  DAYS_PER_SEASON,
  MINUTES_PER_TICK,
  SEASONS,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type GameTime,
  type Season,
} from "@universe/shared";

export function dayOf(tick: number): number {
  return Math.floor(tick / TICKS_PER_DAY);
}

export function hourOf(tick: number): number {
  return Math.floor((tick % TICKS_PER_DAY) / TICKS_PER_HOUR);
}

export function seasonOf(tick: number): Season {
  const index = Math.floor(dayOf(tick) / DAYS_PER_SEASON) % SEASONS.length;
  return SEASONS[index]!;
}

/** True when `tick` is the first tick of an in-game day. */
export function isDayStart(tick: number): boolean {
  return tick % TICKS_PER_DAY === 0;
}

/** Smooth daylight 0..1: dark 21:00–05:00, ramps at dawn/dusk, 1 at noon. */
export function daylightAt(tick: number): number {
  const minuteOfDay = (tick % TICKS_PER_DAY) * MINUTES_PER_TICK;
  const hours = minuteOfDay / 60;
  if (hours < 5 || hours >= 21) return 0;
  // Sine from 05:00 (0) over 13:00 (1) to 21:00 (0).
  const value = Math.sin(((hours - 5) / 16) * Math.PI);
  return Math.round(Math.max(0, Math.min(1, value)) * 1000) / 1000;
}

export function gameTimeOf(tick: number): GameTime {
  const day = dayOf(tick);
  const minuteOfDay = (tick % TICKS_PER_DAY) * MINUTES_PER_TICK;
  const hour = Math.floor(minuteOfDay / 60);
  return {
    tick,
    day,
    year: Math.floor(day / (DAYS_PER_SEASON * SEASONS.length)) + 1,
    season: seasonOf(tick),
    dayOfSeason: (day % DAYS_PER_SEASON) + 1,
    hour,
    minute: minuteOfDay % 60,
    daylight: daylightAt(tick),
    isNight: hour < 6 || hour >= 21,
  };
}

/** True if `hour` lies in the half-open window [start, end), handling midnight wrap. */
export function hourInWindow(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}
