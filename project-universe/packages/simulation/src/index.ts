/**
 * @universe/simulation – pure, deterministic game logic (no I/O, no wall clock, no Math.random).
 *
 * - evolve/  : Real-life RPG rules (XP, levels, quests, rewards, achievements, streaks, pauses)
 * - genesis/ : Living world (world generation, NPC utility AI, buildings, weather, events)
 * - origin/  : Civilization systems (research, economy, settlement statistics)
 */
export * from "./random.js";
export * from "./time.js";

export * from "./evolve/leveling.js";
export * from "./evolve/periods.js";
export * from "./evolve/catalog.js";
export * from "./evolve/player.js";
export * from "./evolve/quests.js";

export * from "./genesis/definitions.js";
export * from "./genesis/map.js";
export * from "./genesis/npcs.js";
export * from "./genesis/buildings.js";
export * from "./genesis/worldgen.js";
export * from "./genesis/assignment.js";
export * from "./genesis/engine.js";
export * from "./genesis/views.js";

export * from "./origin/research.js";
export * from "./origin/economy.js";
