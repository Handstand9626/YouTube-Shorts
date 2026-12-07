import { MAX_PLAYER_LEVEL, type LevelProgress } from "@universe/shared";

/** XP needed to go from `level` to `level + 1`. */
export function xpToNextLevel(level: number): number {
  if (level >= MAX_PLAYER_LEVEL) return 0;
  return Math.floor(100 * Math.pow(level, 1.5));
}

/** Total XP required to reach `level` (level 1 = 0 XP). */
export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < Math.min(level, MAX_PLAYER_LEVEL); l++) total += xpToNextLevel(l);
  return total;
}

export function levelForXp(totalXp: number): number {
  let level = 1;
  let remaining = totalXp;
  while (level < MAX_PLAYER_LEVEL && remaining >= xpToNextLevel(level)) {
    remaining -= xpToNextLevel(level);
    level++;
  }
  return level;
}

export function levelProgress(totalXp: number): LevelProgress {
  const level = levelForXp(totalXp);
  const xpIntoLevel = totalXp - totalXpForLevel(level);
  const xpForNextLevel = xpToNextLevel(level);
  const progress = xpForNextLevel === 0 ? 1 : Math.round((xpIntoLevel / xpForNextLevel) * 1000) / 1000;
  return { level, totalXp, xpIntoLevel, xpForNextLevel, progress };
}

/** Attribute level from attribute XP: 1 + floor(sqrt(xp / 50)). */
export function attributeLevel(xp: number): number {
  return 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 50));
}
