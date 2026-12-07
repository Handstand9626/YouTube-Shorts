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
pnpm typecheck && pnpm test
pnpm dev
```

Ohne `.env` startet die API sofort mit **Datei-Speicher** (`.data/universe.json`), regelbasiertem
Nexus und laufender Simulation:

- REST: <http://127.0.0.1:3001/api/v1/health>
- WebSocket: `ws://127.0.0.1:3001/ws`

### Mit PostgreSQL (empfohlen für den Dauerbetrieb)

```bash
cp .env.example .env      # STORAGE_DRIVER=postgres ist dort voreingestellt
pnpm db:up                # PostgreSQL 16 per Docker Compose
pnpm db:deploy            # Migrationen anwenden
pnpm dev
```

### Nützliche Befehle

| Befehl | Zweck |
|---|---|
| `pnpm dev` | API mit Auto-Reload (Port 3001) |
| `pnpm start` | API ohne Watch |
| `pnpm test` | alle Tests (PostgreSQL-Tests zusätzlich mit `TEST_DATABASE_URL=…`) |
| `pnpm typecheck` | TypeScript in allen Paketen |
| `pnpm mocks:generate` | Beispiel-Antworten nach `packages/shared/fixtures/` schreiben |
| `pnpm db:migrate` | neue Prisma-Migration (Entwicklung) |

Konfiguration: siehe `.env.example` (alle Variablen kommentiert). Kostenpflichtige KI wird nie
ohne `OPENAI_API_KEY` **und** die Berechtigung `ai.remote = allow` verwendet.

Weiterführend: [`docs/API.md`](docs/API.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
[`docs/GAME_DESIGN.md`](docs/GAME_DESIGN.md), [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Zusammenarbeit

Zwei KI-Agenten arbeiten parallel: Regeln in [`AGENTS.md`](AGENTS.md), Claude-spezifisch
[`CLAUDE.md`](CLAUDE.md), aktueller Stand in [`docs/HANDOFF.md`](docs/HANDOFF.md).
