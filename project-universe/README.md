# PROJECT UNIVERSE

Modulare Plattform aus vier verbundenen Modulen:

- **NEXUS** – persönlicher KI-Assistent (regelbasiert, optional Ollama/OpenAI-kompatibel)
- **EVOLVE** – Real-Life-RPG (XP, Level, Attribute, Quests, Achievements, Streaks, Pausen)
- **GENESIS** – lebendige, persistente Inselwelt mit 20 autonomen NPCs
- **ORIGIN** – Zivilisationssimulation (Forschung, Wirtschaft, Siedlung)

Reale Aktivitäten (programmieren, lesen, Sport, Aufgaben) bringen XP **und** Ressourcen für die
virtuelle Welt.

## Struktur

```
apps/
  api/          Fastify REST + WebSocket (Claude)
  web/          Frontend (ChatGPT Codex)
packages/
  shared/       API-Vertrag: Zod-Schemas, Typen, WS-Events, Mocks
  simulation/   deterministische Spiellogik (EVOLVE, GENESIS, ORIGIN)
  ai/           Nexus, KI-Provider, Berechtigungen
  database/     Storage (Prisma/PostgreSQL, Datei, Memory)
  config/       Umgebungs-Konfiguration
docs/           ARCHITECTURE, API, GAME_DESIGN, ROADMAP, HANDOFF, adr/
```

## Schnellstart

Voraussetzungen: Node.js ≥ 22.12, pnpm 10, optional Docker (für PostgreSQL).

```bash
cd project-universe
pnpm install
cp .env.example .env
pnpm typecheck && pnpm test
```

Den Start des Backends beschreibt `docs/HANDOFF.md` → „Start“ (immer aktuell).

## Zusammenarbeit

Zwei KI-Agenten arbeiten parallel: Regeln in [`AGENTS.md`](AGENTS.md), Claude-spezifisch
[`CLAUDE.md`](CLAUDE.md), aktueller Stand in [`docs/HANDOFF.md`](docs/HANDOFF.md).
