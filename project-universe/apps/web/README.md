# apps/web – Frontend (owned by ChatGPT Codex)

This directory belongs to **ChatGPT Codex** (visual world, animations, interface).
Claude does not modify files here without prior agreement (see `../../AGENTS.md`).

Start here:

- Contracts: `packages/shared` (`@universe/shared`) – Zod schemas + TypeScript types for every
  REST payload and WebSocket event.
- API reference: `docs/API.md`
- Handoff / status: `docs/HANDOFF.md`
- Mock data: `packages/shared/src/mocks/` (typed, marked `MOCK`)

Suggested stack (Codex decides): Vite + TypeScript, dev server on `http://localhost:5173`
(already allowed by the API's default `CORS_ORIGIN`).
