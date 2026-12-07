import {
  ATTRIBUTES,
  RESOURCE_TYPES,
  type AchievementDefinition,
  type ActivityType,
  type Attribute,
  type Attributes,
  type DayKey,
  type PlayerState,
  type PlayerView,
  type ResourceBag,
  type Reward,
} from "@universe/shared";
import { ACHIEVEMENTS, ITEMS, TITLES, achievementDefinitions, reward as makeReward } from "./catalog.js";
import { attributeLevel, levelForXp, levelProgress } from "./leveling.js";
import { addDays, dayKeyOf, daysBetween } from "./periods.js";

export const PLAYER_SCHEMA_VERSION = 1 as const;

export function createPlayer(options: { id: string; name: string; timezone: string; now: Date }): PlayerState {
  const iso = options.now.toISOString();
  const attributes = Object.fromEntries(ATTRIBUTES.map((a) => [a, { xp: 0, level: 1 }])) as Attributes;
  return {
    schemaVersion: PLAYER_SCHEMA_VERSION,
    id: options.id,
    name: options.name,
    totalXp: 0,
    level: 1,
    currency: 0,
    attributes,
    unlockedTitles: [],
    activeTitle: null,
    inventory: [],
    achievements: [],
    stats: {
      questsCompleted: 0,
      activitiesLogged: 0,
      minutesByActivity: {},
      totalXpEarned: 0,
      currencyEarned: 0,
      resourcesContributed: { food: 0, wood: 0, stone: 0, research: 0 },
      streak: { current: 0, best: 0, lastActiveDay: null },
    },
    pause: { active: false, since: null, until: null, reason: null, history: [] },
    settings: { timezone: options.timezone, language: "de" },
    createdAt: iso,
    updatedAt: iso,
    version: 0,
  };
}

// ---------------------------------------------------------------------------
// Rewards
// ---------------------------------------------------------------------------

export function addRewards(a: Reward, b: Reward): Reward {
  const result = makeReward(a);
  result.xp += b.xp;
  result.currency += b.currency;
  for (const [attr, value] of Object.entries(b.attributes) as [Attribute, number][]) {
    result.attributes[attr] = (result.attributes[attr] ?? 0) + value;
  }
  for (const [res, value] of Object.entries(b.resources) as [keyof ResourceBag, number][]) {
    result.resources[res] = (result.resources[res] ?? 0) + value;
  }
  for (const item of b.items) {
    const existing = result.items.find((i) => i.itemId === item.itemId);
    if (existing) existing.quantity += item.quantity;
    else result.items.push({ ...item });
  }
  return result;
}

/** Multiply a reward by `factor` and floor every value (pro-rata activity rewards). */
export function scaleReward(base: Reward, factor: number): Reward {
  const f = Math.max(0, factor);
  const scaled = makeReward({ xp: Math.floor(base.xp * f), currency: Math.floor(base.currency * f) });
  for (const [attr, value] of Object.entries(base.attributes) as [Attribute, number][]) {
    const v = Math.floor(value * f);
    if (v > 0) scaled.attributes[attr] = v;
  }
  for (const [res, value] of Object.entries(base.resources) as [keyof ResourceBag, number][]) {
    const v = Math.floor(value * f);
    if (v > 0) scaled.resources[res] = v;
  }
  for (const item of base.items) {
    const q = Math.floor(item.quantity * f);
    if (q > 0) scaled.items.push({ itemId: item.itemId, quantity: q });
  }
  return scaled;
}

export function isEmptyResources(bag: ResourceBag): boolean {
  return RESOURCE_TYPES.every((r) => !bag[r]);
}

export interface RewardContext {
  now: Date;
  kind: "quest" | "activity" | "item" | "none";
  activity?: { type: ActivityType; minutes: number | null };
}

export interface AppliedReward {
  player: PlayerState;
  /** Total granted incl. achievement + level-up bonuses. */
  granted: Reward;
  levelBefore: number;
  levelAfter: number;
  attributeLevelUps: { attribute: Attribute; level: number }[];
  achievementsUnlocked: AchievementDefinition[];
  /** Resources that must be delivered to the world (outbox). */
  worldResources: ResourceBag;
}

function grantItem(player: PlayerState, itemId: string, quantity: number): void {
  const def = ITEMS[itemId];
  const existing = player.inventory.find((i) => i.itemId === itemId);
  if (existing) existing.quantity += quantity;
  else
    player.inventory.push({
      itemId,
      name: def?.name ?? itemId,
      description: def?.description ?? "",
      quantity,
      consumable: def?.consumable ?? false,
    });
}

/** Pure: apply one reward bundle (no level-ups/achievements) to a mutable player copy. */
function addToPlayer(player: PlayerState, r: Reward, levelUps: AppliedReward["attributeLevelUps"]): void {
  player.totalXp += r.xp;
  player.stats.totalXpEarned += r.xp;
  player.currency += r.currency;
  player.stats.currencyEarned += r.currency;
  for (const [attr, value] of Object.entries(r.attributes) as [Attribute, number][]) {
    const progress = player.attributes[attr];
    const before = progress.level;
    progress.xp += value;
    progress.level = attributeLevel(progress.xp);
    if (progress.level > before) {
      const existing = levelUps.find((l) => l.attribute === attr);
      if (existing) existing.level = progress.level;
      else levelUps.push({ attribute: attr, level: progress.level });
    }
  }
  for (const res of RESOURCE_TYPES) {
    player.stats.resourcesContributed[res] += r.resources[res] ?? 0;
  }
  for (const item of r.items) grantItem(player, item.itemId, item.quantity);
}

/**
 * Apply a reward to the player: XP, currency, attributes, items, statistics, streak, level-ups
 * (bonus Aether + supply crate each), achievements (+ titles, + their rewards).
 * Pure function – returns a new player object.
 */
export function applyReward(current: PlayerState, base: Reward, ctx: RewardContext): AppliedReward {
  const player = structuredClone(current);
  const levelBefore = player.level;
  const attributeLevelUps: AppliedReward["attributeLevelUps"] = [];
  let granted = makeReward();

  // Statistics first so achievements see the new state.
  if (ctx.kind === "quest") player.stats.questsCompleted += 1;
  if (ctx.kind === "activity" && ctx.activity) {
    player.stats.activitiesLogged += 1;
    if (ctx.activity.minutes) {
      const t = ctx.activity.type;
      player.stats.minutesByActivity[t] = (player.stats.minutesByActivity[t] ?? 0) + ctx.activity.minutes;
    }
  }
  if (ctx.kind === "quest" || ctx.kind === "activity") {
    registerActiveDay(player, dayKeyOf(ctx.now, player.settings.timezone));
  }

  addToPlayer(player, base, attributeLevelUps);
  granted = addRewards(granted, base);

  const unlocked: AchievementDefinition[] = [];
  // Iterate: level-ups can unlock achievements whose rewards cause further level-ups.
  for (let guard = 0; guard < 20; guard++) {
    let changed = false;

    const newLevel = levelForXp(player.totalXp);
    while (player.level < newLevel) {
      player.level += 1;
      const bonus = makeReward({ currency: 50 * player.level, items: [{ itemId: "supply_crate", quantity: 1 }] });
      addToPlayer(player, bonus, attributeLevelUps);
      granted = addRewards(granted, bonus);
      changed = true;
    }

    for (const rule of ACHIEVEMENTS) {
      if (player.achievements.some((a) => a.id === rule.id)) continue;
      if (!rule.condition(player)) continue;
      player.achievements.push({ id: rule.id, unlockedAt: ctx.now.toISOString() });
      if (rule.titleId && !player.unlockedTitles.includes(rule.titleId)) {
        player.unlockedTitles.push(rule.titleId);
        player.activeTitle ??= rule.titleId;
      }
      addToPlayer(player, rule.reward, attributeLevelUps);
      granted = addRewards(granted, rule.reward);
      const { condition: _c, ...definition } = rule;
      unlocked.push(definition);
      changed = true;
    }
    if (!changed) break;
  }

  player.updatedAt = ctx.now.toISOString();
  return {
    player,
    granted,
    levelBefore,
    levelAfter: player.level,
    attributeLevelUps,
    achievementsUnlocked: unlocked,
    worldResources: { ...granted.resources },
  };
}

// ---------------------------------------------------------------------------
// Streak & pause
// ---------------------------------------------------------------------------

/** All calendar days covered by pauses (closed history + active pause up to `until`/today). */
function pausedDays(player: PlayerState, timezone: string, today: DayKey): Set<DayKey> {
  const days = new Set<DayKey>();
  const addRange = (startIso: string, endIso: string | null) => {
    const start = dayKeyOf(new Date(startIso), timezone);
    const end = endIso ? dayKeyOf(new Date(endIso), timezone) : today;
    const span = daysBetween(start, end);
    for (let i = 0; i <= Math.min(span, 3660); i++) days.add(addDays(start, i));
  };
  for (const interval of player.pause.history) addRange(interval.start, interval.end);
  if (player.pause.active && player.pause.since) addRange(player.pause.since, null);
  return days;
}

/** Gap days between last active day and `day` – true when every one of them was paused. */
function gapCoveredByPause(player: PlayerState, last: DayKey, day: DayKey): boolean {
  const gap = daysBetween(last, day) - 1;
  if (gap <= 0) return true;
  const paused = pausedDays(player, player.settings.timezone, day);
  for (let i = 1; i <= gap; i++) {
    if (!paused.has(addDays(last, i))) return false;
  }
  return true;
}

export function registerActiveDay(player: PlayerState, day: DayKey): void {
  const streak = player.stats.streak;
  const last = streak.lastActiveDay;
  if (last === null) {
    streak.current = 1;
  } else if (day <= last) {
    return;
  } else if (gapCoveredByPause(player, last, day)) {
    streak.current += 1;
  } else {
    streak.current = 1;
  }
  streak.best = Math.max(streak.best, streak.current);
  streak.lastActiveDay = day;
}

/** Streak as it stands *now*: 0 if the last active day is too long ago (and not paused). */
export function effectiveStreak(player: PlayerState, now: Date): number {
  const { lastActiveDay, current } = player.stats.streak;
  if (!lastActiveDay) return 0;
  const today = dayKeyOf(now, player.settings.timezone);
  const yesterday = addDays(today, -1);
  if (lastActiveDay >= yesterday) return current;
  return gapCoveredByPause(player, lastActiveDay, today) ? current : 0;
}

export function pausePlayer(current: PlayerState, now: Date, opts: { reason?: string; until?: string }): PlayerState {
  const player = structuredClone(current);
  if (!player.pause.active) {
    player.pause.active = true;
    player.pause.since = now.toISOString();
  }
  player.pause.reason = opts.reason ?? player.pause.reason;
  player.pause.until = opts.until ?? null;
  player.updatedAt = now.toISOString();
  return player;
}

export function resumePlayer(current: PlayerState, now: Date): PlayerState {
  const player = structuredClone(current);
  if (player.pause.active && player.pause.since) {
    player.pause.history.push({ start: player.pause.since, end: now.toISOString() });
  }
  player.pause = { active: false, since: null, until: null, reason: null, history: player.pause.history.slice(-50) };
  player.updatedAt = now.toISOString();
  return player;
}

/** Ends an expired pause (`until` in the past). Returns the same object when nothing changed. */
export function autoResume(player: PlayerState, now: Date): PlayerState {
  if (!player.pause.active || !player.pause.until) return player;
  const until = new Date(player.pause.until);
  if (until.getTime() > now.getTime()) return player;
  return resumePlayer(player, until);
}

// ---------------------------------------------------------------------------
// Items & view
// ---------------------------------------------------------------------------

export class ItemError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_FOUND" | "VALIDATION_ERROR",
  ) {
    super(message);
  }
}

/** Consume one item. Returns the updated player and the resources to send to the world. */
export function useItem(
  current: PlayerState,
  itemId: string,
  now: Date,
): { player: PlayerState; worldResources: ResourceBag; message: string } {
  const player = structuredClone(current);
  const slot = player.inventory.find((i) => i.itemId === itemId && i.quantity > 0);
  if (!slot) throw new ItemError(`Item ${itemId} ist nicht im Inventar.`, "NOT_FOUND");
  const def = ITEMS[itemId];
  if (!def?.consumable) throw new ItemError(`Item ${itemId} kann nicht benutzt werden.`, "VALIDATION_ERROR");
  slot.quantity -= 1;
  player.inventory = player.inventory.filter((i) => i.quantity > 0);
  for (const res of RESOURCE_TYPES) player.stats.resourcesContributed[res] += def.worldResources[res] ?? 0;
  player.updatedAt = now.toISOString();
  return { player, worldResources: { ...def.worldResources }, message: `${def.name} wurde zur Insel geschickt.` };
}

export function toPlayerView(player: PlayerState, now: Date): PlayerView {
  const { schemaVersion: _v, ...rest } = player;
  const view: PlayerView = {
    ...structuredClone(rest),
    levelProgress: levelProgress(player.totalXp),
    titles: TITLES.filter((t) => player.unlockedTitles.includes(t.id)),
  };
  view.stats.streak.current = effectiveStreak(player, now);
  return view;
}

export { achievementDefinitions };
