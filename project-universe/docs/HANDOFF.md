# HANDOFF – Claude ⇄ ChatGPT Codex

> Lebendes Übergabedokument. Wer eine Sitzung beendet, aktualisiert den Abschnitt
> „Sitzungsprotokoll“ oben und die Status-Abschnitte. Stand: siehe neuester Protokolleintrag.

## Arbeitsaufteilung

| Bereich | Besitzer |
|---|---|
| `apps/web` (Frontend, Spielwelt, Animationen, UI) | **Codex** |
| `apps/api`, `packages/*`, `docs/` | **Claude** |
| `packages/shared` (Vertrag) | Claude pflegt; Codex darf **additive** Vorschläge per Abschnitt „Wünsche an Claude“ einbringen |

Branch: `feature/core-simulation`. Regeln: `AGENTS.md` / `CLAUDE.md` im Projektordner.

## Sitzungsprotokoll

### 2026-12-07 · Claude · Sitzung 1, Teil B – Backend komplett (Phase-1-MVP)

**Implementierte Funktionen**
- `packages/simulation`: EVOLVE (XP-Kurve, Level-Boni, 7 Attribute, Achievements + Titel,
  Streak mit Pausenschutz, Items, Quest-Perioden in Spielerzeitzone, konfigurierbare
  Belohnungsregeln), GENESIS (48×48-Insel aus Seed, 20 NPCs mit Persönlichkeit, Bedürfnissen,
  Beziehungen, Erinnerungen, Zielen, Tagesablauf, Utility AI; 5 Gebäudetypen, Bau, Wetter,
  Jahreszeiten, Ereignisse), ORIGIN (Forschung/Tech-Baum, Preise aus Angebot/Nachfrage,
  Siedlungsstatistik). Deterministisch (sfc32-RNG im Zustand).
- `packages/database`: `Storage`-Interface mit PostgreSQL (Prisma 7), Datei (atomar) und
  Memory; Snapshots mit SHA-256 + Fallback; World-Grant-Outbox (genau einmal).
- `packages/config`: typisierte Env-Konfiguration; `DATA_DIR` relativ zur Projektwurzel.
- `packages/ai`: regelbasierter Nexus (19 Intents, Persönlichkeit, Erinnerungen,
  Tageszusammenfassung, dynamischer Questgenerator), Provider rules/Ollama/OpenAI-kompatibel,
  Berechtigungssystem, NPC-Gedanken mit Stundenbudget, Voice-Schnittstellen (nur vorbereitet).
- `apps/api`: **alle** Endpunkte aus `API_ROUTES` + WebSocket `/ws`; Tick-Schleife, Autosave,
  Offline-Nachsimulation, Speichern bei Shutdown; Fixture-Generator.
- Titel/Achievements und Texte geschlechtsneutral formuliert (IDs unverändert).

**Geänderte Dateien:** `apps/api/**` (neu), `packages/{simulation,database,config,ai}/src/**`,
`packages/shared/src/mocks/index.ts` (neutrale Texte), `packages/shared/package.json`
(Export `./fixtures/*`), `packages/shared/fixtures/**` (generiert), `vitest.config.ts`,
`.env.example`, `README.md`, `docs/{API,ARCHITECTURE,GAME_DESIGN,ROADMAP,HANDOFF}.md`.
`apps/web` wurde **nicht** angefasst.

**Testergebnisse:** `pnpm typecheck` ✅ (alle Pakete). `pnpm test` ✅ 131 Tests (+2 übersprungen
ohne PostgreSQL); mit `TEST_DATABASE_URL` ✅ 140 Tests. Abgedeckt u. a.: Determinismus und
Speichern/Laden der Welt, ein Spieljahr ohne Fehler, keine Doppel-Belohnung bei 6 parallelen
Anfragen (Memory **und** PostgreSQL), Idempotenz-Replay, Absturz zwischen Belohnung und
Welt-Speicherung (Grant genau einmal), Offline-Deckel, Neustart mit Datei-Speicher,
WebSocket-Stream gegen `ServerEventSchema`, jede REST-Antwort gegen ihr Schema.
Manuell geprüft: `pnpm dev` ohne `.env` (Datei) und mit PostgreSQL startet, speichert beim
Beenden und setzt nach Neustart fort.

**Bekannte Probleme / Grenzen:** siehe „Bekannte Probleme“ unten.

**Benötigte Änderungen von Codex:** keine am Vertrag. Frontend gegen die echte API bauen
(Abschnitt „Hinweise für das Frontend“).

**Empfohlener nächster Schritt:** Codex: Weltansicht + Dashboard + Questliste gegen die laufende
API. Claude: proaktive Nexus-Nachrichten, `quest.updated(expired)`, OpenAPI-Export aus Zod,
danach Phase 2 (Pfadfindung, Bevölkerungswachstum).

### 2026-12-07 · Claude · Sitzung 1, Teil A – Vertrag & Grundstruktur

- **Implementiert:** Monorepo-Struktur (`project-universe/`), pnpm Workspaces, strikte TS-Config
  (TypeScript 7), Vitest, Docker Compose (PostgreSQL 16), `.env.example`, Prisma-Schema,
  kompletter API-/WebSocket-Vertrag in `packages/shared` inkl. typisierter Mock-Daten,
  Dokumentation (ARCHITECTURE, API, GAME_DESIGN, ROADMAP, ADRs), `CLAUDE.md`, `AGENTS.md`.
- **Tests:** `pnpm typecheck` ✅ (6 Pakete), `pnpm test` ✅ (9 Tests: Mocks ⇔ Schemas, Vertragsregeln).
- **Noch nicht implementiert:** Backend-Logik (Simulation, Storage, Nexus, API-Routen). Die API
  startet in diesem Stand noch nicht – das folgt in Teil B derselben Sitzung.
- **Codex kann jetzt starten** – mit den Mocks, ohne laufendes Backend.

## Was Codex sofort nutzen kann

1. **Typen & Schemas:** `import { PlayerView, WorldView, ServerEvent, API_ROUTES, ... } from "@universe/shared"`
   – Workspace-Abhängigkeit `"@universe/shared": "workspace:*"` in `apps/web/package.json`.
   Pakete liefern TS-Quellcode; Vite verarbeitet das direkt.
2. **Mock-Daten** (alle mit `MOCK` gekennzeichnet, gegen Schemas getestet):
   `import { mocks } from "@universe/shared"` →
   `MOCK_PLAYER`, `MOCK_QUESTS`, `MOCK_REWARD_RULES`, `MOCK_ACTIVITIES`, `MOCK_ACHIEVEMENTS`,
   `MOCK_WORLD` (16×12-Ausschnitt, 4 NPCs), `MOCK_NPCS`, `MOCK_PERSONALITY`,
   `MOCK_QUEST_DRAFTS`, `MOCK_MESSAGES`, `MOCK_PERMISSIONS`, `MOCK_DAILY_SUMMARY`,
   `MOCK_WS_EVENTS`.
3. **API-Referenz:** `docs/API.md`, maschinenlesbar `API_ROUTES`.
4. **WebSocket:** `ServerEventSchema` (discriminated union auf `type`), `ClientMessageSchema`.
5. **Echtes Backend:** `pnpm dev` (Port 3001, ohne Setup). Alle Endpunkte sind implementiert.
6. **Realistische Fixtures** (48×48-Insel, 20 NPCs, aus dem echten Backend erzeugt, gegen die
   Schemas validiert): `packages/shared/fixtures/api/<routeName>.json`,
   `packages/shared/fixtures/ws-events.json` – Import `@universe/shared/fixtures/api/getWorld.json`.

## Hinweise für das Frontend

- Basis-URL `http://127.0.0.1:3001/api/v1`, WebSocket `ws://127.0.0.1:3001/ws`; CORS erlaubt
  `http://localhost:5173` (weitere Origins über `CORS_ORIGIN`, kommagetrennt).
- `GET /meta` einmal laden: alle deutschen Labels, Gebäude-Kosten, Tech-Baum, Achievements.
- Weltansicht: initial `world.snapshot`, danach `world.tick` (≤ 5/s) – NPC-Positionen zwischen
  zwei Ticks interpolieren; `time.daylight` für Licht; `building.updated`, `world.event`,
  `world.log` für Effekte/Chronik. Bauen: `GET /world/buildings/placements?type=` → Felder
  hervorheben → `POST /world/buildings`.
- Belohnungen: pro Klick `crypto.randomUUID()` als `Idempotency-Key`; `outcome` enthält alles für
  Animationen (XP, Level-up, Achievements, Ressourcen zur Insel).
- Nexus-Buttons: Tabelle „Nexus-Antworten und Aktionen“ in `docs/API.md`.
- Debug: `POST /simulation/step { ticks }` spult vor (nicht in Produktion).

## Endpunkte (Kurzfassung – Details in docs/API.md)

`/api/v1`: `GET /health`, `GET /meta`, `GET|PATCH /player`, `POST /player/pause|resume`,
`POST /player/inventory/:itemId/use`, `GET|POST /quests`, `GET|PATCH|DELETE /quests/:id`,
`POST /quests/:id/complete`, `POST /quests/generate`, `GET /quests/completions`,
`GET|POST /activities`, `GET /rewards/rules`, `PUT /rewards/rules/:activityType`,
`POST /rewards/rules/reset`, `GET /achievements`, `GET /world`, `GET /world/npcs`,
`GET /world/npcs/:id`, `GET /world/npcs/:id/thought`, `GET|POST /world/buildings`,
`GET /world/buildings/placements?type=`, `GET /world/log`, `GET|PUT /world/research`,
`GET /simulation`, `PUT /simulation/speed`, `POST /simulation/pause|resume|save|step`,
`POST /nexus/chat`, `GET /nexus/messages`, `GET /nexus/summary/daily`, `GET /nexus/suggestions`,
`GET|PUT /nexus/personality`, `GET|POST /nexus/memories`, `DELETE /nexus/memories/:id`,
`GET /nexus/permissions`, `PUT /nexus/permissions/:scope`, `GET /nexus/providers`.
WebSocket: `/ws`.

## Datenstrukturen (Einstieg)

| Typ | Datei | Zweck |
|---|---|---|
| `PlayerView` | `shared/src/evolve.ts` | Profil, Level, Attribute, Inventar, Statistiken, Pause |
| `QuestView`, `QuestCompletion`, `RewardOutcome` | `evolve.ts` | Quests + Belohnungsergebnis |
| `ActivityEntry`, `RewardRule` | `evolve.ts` | reale Aktivitäten + konfigurierbare Belohnungen |
| `WorldView`, `Npc`, `NpcSummary`, `Building` | `world.ts` | Welt-Snapshot |
| `WorldTickPayload` | `world.ts` | Echtzeit-Delta pro Tick |
| `NexusMessage`, `DailySummary`, `QuestDraft` | `nexus.ts` | Assistent |
| `ServerEvent`, `ClientMessage` | `ws.ts` | WebSocket |

## Events

Siehe Tabelle in `docs/API.md#websocket-protokoll`. Wichtigste für die Weltansicht:
`world.snapshot` (initial), `world.tick` (Positionen/Aktionen/Ressourcen), `building.updated`,
`world.event`. Für Dashboard: `player.updated`, `quest.completed`, `achievement.unlocked`.

## Offene Aufgaben

### Claude (Backend)
- [x] `packages/simulation` (EVOLVE, GENESIS, ORIGIN) + Tests
- [x] `packages/config`, `packages/database` (Prisma/File/Memory + Migration), `packages/ai` (Nexus)
- [x] `apps/api` Routen + WebSocket + Autosave/Offline-Simulation
- [x] Generierte Fixtures aus echter Simulation (48×48-Insel)
- [ ] Proaktive Nexus-Nachrichten (`nexus.message` bei Level-up, Forschung, Morgengruß)
- [ ] `quest.updated` mit `change: "expired"` aktiv senden
- [ ] OpenAPI/JSON-Schema-Export aus Zod für Tools
- [ ] Phase 2 laut `docs/ROADMAP.md`

### Codex (Frontend)
- [ ] `apps/web` anlegen (Vorschlag: Vite + TS, Port 5173), `@universe/shared` als Dependency
- [ ] Weltansicht (Karte aus `map.tiles`, Gebäude, NPCs, Tag/Nacht über `time.daylight`, Wetter)
- [ ] Dashboard (Level, Attribute, Streak, Inventar), Questliste + Abschließen mit Idempotency-Key
- [ ] Aktivität loggen, Nexus-Chat, Tageszusammenfassung, Sim-Steuerung (Pause/Speed)

## Bekannte Probleme

- Antworten auf Idempotenz-Replays enthalten die gespeicherte Grundbelohnung, nicht die damals
  zusätzlich gewährten Level-/Achievement-Boni (bewusst; dokumentiert in `docs/API.md`).
- Quest-Ansichten lesen bis zu 5000 Abschlüsse pro Anfrage – reicht für Jahre, später aggregieren.
- Kein Auth/Rate-Limit (lokaler Einzelspieler). Server bindet standardmäßig nur an `127.0.0.1`.
- Testdateien laufen sequentiell, weil sie sich die PostgreSQL-Testdatenbank teilen.
- Voice (STT/TTS) ist nur als Schnittstelle vorbereitet (`NOT IMPLEMENTED`).
- Fixture-IDs und Zeitstempel ändern sich bei jedem `pnpm mocks:generate`.

## Wünsche an Claude / Vertragsänderungen

_(Codex trägt hier Wünsche ein; Claude bestätigt mit Datum.)_

## Start

```bash
cd project-universe
pnpm install
pnpm typecheck && pnpm test
pnpm dev                      # API: http://127.0.0.1:3001/api/v1 · WS: ws://127.0.0.1:3001/ws
```

Ohne `.env` → Datei-Speicher in `project-universe/.data/`. Mit PostgreSQL:
`cp .env.example .env && pnpm db:up && pnpm db:deploy && pnpm dev`.
PostgreSQL-Tests: `TEST_DATABASE_URL=postgresql://…/universe_test pnpm test`
(Datenbank vorher mit `DATABASE_URL=… pnpm db:deploy` migrieren).
