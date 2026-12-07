/**
 * @universe/shared – the contract between backend (Claude) and frontend (Codex).
 * Contains enums, Zod schemas, inferred TypeScript types, REST route catalogue,
 * WebSocket events and typed mock data.
 */
export * from "./enums.js";
export * from "./constants.js";
export * from "./common.js";
export * from "./evolve.js";
export * from "./world.js";
export * from "./nexus.js";
export * from "./api.js";
export * from "./ws.js";
export * as mocks from "./mocks/index.js";
