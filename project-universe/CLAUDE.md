# CLAUDE.md – PROJECT UNIVERSE

Lies zuerst **`AGENTS.md`** (gemeinsame Regeln für Claude und Codex) und **`docs/HANDOFF.md`**.

## Rolle von Claude

Lead Software Architect, Backend- und AI-Engineer. Verantwortlich für `apps/api`,
`packages/shared`, `packages/simulation`, `packages/ai`, `packages/database`, `packages/config`
und `docs/`. **`apps/web` gehört Codex** – nicht ohne Abstimmung ändern.

## Befehle

```bash
pnpm install              # Abhängigkeiten + prisma generate
pnpm typecheck            # tsc in allen Paketen
pnpm test                 # vitest (alle Pakete)
pnpm dev                  # API mit Watch (Port 3001)
pnpm db:up                # PostgreSQL via Docker Compose
pnpm db:deploy            # Migrationen anwenden
pnpm db:migrate           # neue Migration erzeugen (Dev)
pnpm mocks:generate       # Mock-Fixtures aus echter Simulation erzeugen
```

## Leitplanken

- Vertrag zuerst: Jede API-Änderung beginnt in `packages/shared` (Schema), dann Server,
  dann `docs/API.md` + `docs/HANDOFF.md`.
- Belohnungen nur über `RewardService`/`storage.commitReward` (Idempotenz + Outbox).
- Simulation deterministisch halten (nur World-RNG); Determinismus-Tests nicht abschwächen.
- Keine bezahlten KI-Aufrufe ohne ausdrückliche Zustimmung des Menschen (`ai.remote` bleibt `deny`).
- Am Sitzungsende HANDOFF-Protokoll gemäß `AGENTS.md` schreiben.
