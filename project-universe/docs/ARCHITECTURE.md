# Architektur – PROJECT UNIVERSE

## Überblick

```
 ┌──────────────┐   REST /api/v1 + WebSocket /ws   ┌───────────────────────────────────────┐
 │  apps/web    │ ───────────────────────────────▶ │  apps/api  (Fastify, Node 22)         │
 │  (Codex)     │ ◀─────────────────────────────── │  routes → services → realtime hub     │
 └──────┬───────┘                                  └──────┬───────────┬───────────┬────────┘
        │ importiert Typen/Schemas/Mocks                   │           │           │
        ▼                                                  ▼           ▼           ▼
 ┌──────────────────────────────────────┐   ┌──────────────────┐ ┌──────────┐ ┌──────────────┐
 │ packages/shared  (Vertrag)           │◀──│ packages/        │ │packages/ │ │ packages/    │
 │ Zod-Schemas, Typen, API_ROUTES,      │   │ simulation       │ │ai        │ │ database     │
 │ WS-Events, Konstanten, Mocks         │   │ EVOLVE-Regeln,   │ │Nexus,    │ │ Storage-     │
 └──────────────────────────────────────┘   │ GENESIS-Engine,  │ │Provider, │ │ Interface:   │
                                            │ ORIGIN-Systeme   │ │Rechte    │ │ Prisma/PG,   │
 ┌──────────────────────────────────────┐   │ (rein, determin.)│ │          │ │ File, Memory │
 │ packages/config  (env → Zod-Config)  │   └──────────────────┘ └──────────┘ └──────────────┘
 └──────────────────────────────────────┘
```

| Paket | Verantwortung | Besitzer |
|---|---|---|
| `packages/shared` | Einziger Vertrag zwischen Backend und Frontend: Enums, Zod-Schemas, Typen, `API_ROUTES`, WebSocket-Events, Konstanten, Mock-Daten | Claude (Änderungen mit Codex abstimmen) |
| `packages/config` | Liest `.env`/Umgebung, validiert mit Zod, liefert typisierte `AppConfig` | Claude |
| `packages/simulation` | Reine, deterministische Spiellogik ohne I/O: `evolve/` (XP, Level, Quests, Belohnungen, Achievements, Streak/Pause), `genesis/` (Weltgenerierung, NPC-KI, Gebäude, Wetter, Ereignisse, Engine), `origin/` (Forschung, Wirtschaft, Siedlung) | Claude |
| `packages/ai` | Nexus (regelbasierter Assistent, Intents, Persönlichkeit, Gedächtnis, Tageszusammenfassung, Questgenerator), KI-Provider (Rules, Ollama, OpenAI-kompatibel), Berechtigungssystem, Voice-Schnittstellen, NPC-Gedanken | Claude |
| `packages/database` | `Storage`-Interface + Implementierungen (Prisma/PostgreSQL, JSON-Datei, In-Memory), Prisma-Schema + Migrationen | Claude |
| `apps/api` | Fastify-Server: REST-Routen, WebSocket-Hub, Services (Belohnungen, Quests, Welt-Runner, Nexus) | Claude |
| `apps/web` | Frontend, Spielwelt, Animationen, UI | **Codex** |

## Laufzeitfluss

1. `apps/api/src/main.ts` lädt Config → erstellt Storage → lädt Spieler + neuesten gültigen
   Welt-Snapshot (oder generiert Welt aus `WORLD_SEED`) → simuliert begrenzt die Offline-Zeit →
   wendet offene World-Grants an → startet Tick-Schleife + Fastify.
2. Die **Tick-Schleife** (`WorldRunner`) ruft `engine.tick()` im Takt
   `TICK_INTERVAL_MS / speed` auf, sendet `world.tick` (gedrosselt) und Domain-Events per
   WebSocket und speichert alle `AUTOSAVE_EVERY_TICKS` Ticks.
3. **Reale Aktivität → Welt:** `POST /activities` oder `POST /quests/:id/complete` →
   `RewardService` berechnet Belohnung (rein, in `simulation/evolve`) → schreibt in **einer
   Transaktion**: Completion/Activity-Zeile (Unique-Constraints), Spieler-Dokument (Versionscheck)
   und `WorldGrant` (Outbox) → `WorldRunner` übernimmt den Grant beim nächsten Tick in den
   Ressourcenvorrat, NPCs erinnern sich daran.

## API-Schicht (`apps/api/src`)

| Datei | Aufgabe |
|---|---|
| `main.ts` | Config laden, Storage erzeugen, `buildApp`, `listen`, Tick-Schleife starten, SIGINT/SIGTERM → speichern |
| `app.ts` | `buildApp({ config, storage, clock?, fetch? })`: Services verdrahten, Fastify + CORS + WebSocket, Fehlerformat, Routen unter `/api/v1` |
| `services/world.ts` | `WorldRunner`: Engine, Tick-Schleife (`TICK_INTERVAL_MS / speed`), `world.tick` gedrosselt (≤ 5/s), Autosave, Offline-Nachsimulation, Grant-Sync, Befehle |
| `services/player.ts` | `PlayerService`: Seed (Spieler, Standard-Quests, Belohnungsregeln), Profil, Pause, Items; hält den **Spieler-Mutex** |
| `services/rewards.ts` | `RewardService`: einziger Auszahlungsweg (Quests, Aktivitäten), Idempotenz + Replay, atomarer Commit |
| `services/quests.ts` | `QuestService`: Views pro Periode, CRUD, Anlage generierter Quests |
| `services/nexus.ts` | `NexusService`: Kontext laden, Nexus ausführen, **Effekte** (Erinnerung speichern/löschen) ausführen, Persönlichkeit, Berechtigungen, Provider-Status, NPC-Gedanken |
| `realtime/hub.ts` | `RealtimeHub`: Kanäle pro Client, Begrüßung, Ping/Pong, Client-Befehle, Schutz vor langsamen Clients |
| `routes/*.ts` | dünne Routen: Eingaben mit Zod (`packages/shared`) prüfen, Service aufrufen |
| `scripts/generate-mocks.ts` | Fixtures aus echtem Backend für das Frontend |

Nexus selbst schreibt nie: `respondWithRules` liefert Text, Aktionen und **Effekte**; der
`NexusService` führt die Effekte aus. Dadurch bleibt Nexus deterministisch testbar und das
Berechtigungssystem an genau einer Stelle durchgesetzt.

Konfliktschutz bei Belohnungen, von innen nach außen: Unique-Constraints in der Datenbank →
optimistische Spieler-Version → Spieler-Mutex im Prozess → Idempotency-Key des Clients.

## Persistenz („zuverlässiges Speichersystem“)

- **Spieler** = ein JSON-Dokument (`PlayerState`) mit `version` (optimistic locking).
  Beim Laden wird es mit Zod validiert.
- **Quests, Completions, Activities, Reward-Regeln, Nexus-Nachrichten/-Erinnerungen** = Tabellen.
- **Welt** = rollierende Snapshots (`WorldSnapshot`: JSON + SHA-256-Checksumme +
  `schemaVersion`). Beim Laden wird der neueste Snapshot mit gültiger Checksumme **und**
  gültigem Schema genommen; ist er beschädigt, der vorherige. `SNAPSHOT_RETENTION` (Default 10)
  Snapshots bleiben erhalten.
- **World-Grants (Outbox)**: Ressourcen aus dem echten Leben werden als `WorldGrant` mit
  fortlaufender `seq` gespeichert. Der Welt-Snapshot merkt sich `lastGrantSeq`. Nach einem Absturz
  werden alle Grants mit `seq > lastGrantSeq` erneut angewendet → genau-einmal-Semantik, auch wenn
  der Server zwischen Belohnung und Welt-Speicherung abstürzt.
- Speichern bei: Autosave-Intervall, `POST /simulation/save`, Speed-/Pause-Änderung, Bau,
  Forschung, Shutdown (SIGINT/SIGTERM).

Storage-Treiber (`STORAGE_DRIVER`): `postgres` (Prisma 7 + `@prisma/adapter-pg`),
`file` (atomare JSON-Datei in `DATA_DIR`, Zero-Setup), `memory` (Tests). Alle erfüllen dieselbe
Contract-Test-Suite.

## Determinismus

Die Simulation nutzt ausschließlich den seeded PRNG (`sfc32`) im Weltzustand – kein
`Math.random`, kein `Date.now` in `packages/simulation`. Gleicher Seed + gleiche Befehlsfolge ⇒
identischer Zustand. Der PRNG-Zustand wird mitgespeichert, daher läuft eine geladene Welt exakt
so weiter wie eine ununterbrochene. Tests prüfen das.

## KI-Strategie

- Grundsimulation und Nexus funktionieren **komplett ohne externe KI** (Utility AI + Regeln).
- Optionale LLM-Aufrufe laufen über das `AiProvider`-Interface (`rules`, `ollama`, `openai`).
- Jeder externe Aufruf wird durch das Berechtigungssystem (`ai.local`, `ai.remote`, …) geprüft.
  `ai.remote` (kostenpflichtig) ist standardmäßig `deny`.
- NPC-LLM-Gedanken sind zusätzlich durch `AI_NPC_MAX_CALLS_PER_HOUR` (Default 0) begrenzt.

## Architekturentscheidungen

Siehe `docs/adr/`:

- [ADR-001](adr/001-monorepo-source-packages.md) – pnpm-Monorepo mit Source-Paketen (kein Build-Schritt)
- [ADR-002](adr/002-storage-abstraction-and-outbox.md) – Storage-Interface, Dokument + Tabellen, Grant-Outbox
- [ADR-003](adr/003-deterministic-simulation.md) – Deterministische Tick-Simulation mit Utility AI
- [ADR-004](adr/004-rule-based-ai-first.md) – Regelbasierter Nexus zuerst, LLM optional mit Rechten
- [ADR-005](adr/005-shared-contract-zod.md) – Zod-Schemas in `packages/shared` als API-Vertrag
