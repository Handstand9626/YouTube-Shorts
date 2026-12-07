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

### 2026-12-07 · Claude · Sitzung 2 – Review des Integrationsbranches

Branch `review/phase1-fixes` (basiert auf `feature/core-simulation` @ `f71ccb7`).
Vollständiger Bericht und priorisierte Phase-2-Roadmap: [REVIEW-2026-12-07.md](REVIEW-2026-12-07.md).

**Implementierte Funktionen / Korrekturen**
- Lockfile enthält jetzt `apps/web` (`pnpm install --frozen-lockfile` funktioniert wieder).
- Grenzen für vom Client gesetzte Quest-Belohnungen (2 × Standard, keine Items); Schwierigkeits-
  oder Kategoriewechsel berechnet die Standardbelohnung neu.
- Grenzen für Belohnungsregeln; Standard-Tageslimits für alle Aktivitäten; Tageslimit-Prüfung
  ohne 500er-Kürzung.
- WebSocket: Origin-Prüfung (403 für fremde Websites), Token-Bucket-Rate-Limit, keine internen
  Fehlerdetails mehr an Clients.
- Autosave ohne Stau bei langsamer Datenbank; `GET /quests` gruppiert Abschlüsse vorab.

**Geänderte Dateien:** `pnpm-lock.yaml`, `apps/api/src/{app.ts,app.test.ts,realtime/hub.ts}`,
`apps/api/src/services/{quests.ts,rewards.ts,world.ts}`, `packages/simulation/src/evolve/catalog.ts`,
`packages/ai/src/ai.test.ts`, `packages/shared/fixtures/**` (neu erzeugt),
`docs/{API.md,ROADMAP.md,HANDOFF.md,REVIEW-2026-12-07.md}`. `apps/web` unverändert.

**Testergebnisse:** `pnpm install --frozen-lockfile` ok, `pnpm typecheck` ok (7 Pakete),
`pnpm test` 137 bestanden + 2 übersprungen, mit PostgreSQL 146 bestanden,
`pnpm --filter @universe/web build` ok. Live geprüft: WebSocket über Vite-Proxy (offen),
direkt mit erlaubtem Origin (offen), fremder Origin (403), ohne Origin (offen).

**Benötigte Änderungen von Codex:** siehe „Hinweise für Codex“ im Review (Vite-Host
`0.0.0.0` → `127.0.0.1`, `details.problems` bei 400 im Questformular anzeigen,
NPC-Aktionsgrund nach `world.tick`). Kein Vertragsbruch: alle Schemas unverändert.

**Empfohlener nächster Schritt:** `review/phase1-fixes` nach Prüfung in
`feature/core-simulation` mergen, dann P0 der Phase-2-Roadmap.

### 2026-12-07 · Codex · Sitzung 2 – Spielbarer Phase-1-Webclient

**Implementierte Funktionen**
- Responsives Command Center mit Live-Insel, XP, Attributen, Questlog, Ressourcen,
  Weltchronik und Tagesübersicht. Charakterprofil mit Radar, Inventar samt
  Verbrauchsaktion, Erfolge, Statistik und Einstellungen für Profil und Bewegung.
- Genesis rendert die 48×48-Karte und die 20 Bewohner aus der Simulation. Gebäude
  und Bewohner sind auswählbar. Dazu kommen Zoom, Verschieben, Vollbild, Tageslicht,
  Wetter, Bauplatzvorschau, Bau und Pause/Tempo. Origin zeigt Siedlungsdaten,
  Produktion, Forschung mit Voraussetzungen und die Chronik.
- Questfilter, eigene Quests, Questabschluss und Aktivitätserfassung mit
  Idempotenzschlüssel im Body und Header. Bei unklarer Antwort verwendet ein
  Wiederholungsversuch für dieselbe Eingabe den Schlüssel der laufenden Sitzung weiter.
  XP, Level-Aufstieg und Ressourcenlieferungen werden sichtbar hervorgehoben.
- Nexus mit echtem Chatverlauf, Schnellfragen, bewegtem Orb, schwebendem Chat,
  Questvorschlägen, Erinnerungen und Aktionen aus dem gemeinsamen Vertrag.
- REST und WebSocket werden zur Laufzeit gegen die Shared-Schemas validiert.
  Der Vite-Proxy leitet beide Verbindungen an Port 3001 weiter. Die Oberfläche
  verwendet ausschließlich Live-Daten.

**Geänderte Dateien:** `apps/web/{README.md,index.html,package.json,tsconfig.json,vite.config.ts}`,
`apps/web/public/favicon.png`, `apps/web/src/{api.ts,live.ts,main.tsx,panels.tsx,radar.tsx,style.css,world-canvas.tsx}`
und diese Übergabe. Frontend-Abhängigkeiten sind React, React DOM, deren TypeScript-Typen,
Vite, Lucide und `@universe/shared`.

**Testergebnisse:** `pnpm typecheck && pnpm test` erfolgreich (131 bestanden, 2
PostgreSQL-Tests übersprungen). `pnpm --filter @universe/web build` erfolgreich.
Chromium gegen die laufende Datei-API bei 320, 390, 768 und 1440 px geprüft.
Geprüft wurden Live-Verbindung, Bewohner und Gebäude, Simulationssteuerung, Bau,
Questanlage und -abschluss, Aktivität, Levelbelohnung, Ressourcenlieferung und
Nexus. Ein erzwungener Verbindungsabbruch bestätigte den WebSocket-Wiederaufbau.
Beim Verlust einer Aktivitätsantwort bewirkte der Retry mit identischem Schlüssel
genau einen Eintrag.

**Bekannte Grenzen:** Skillperks, Avatar-Anpassung, Ausrüstungsplätze, echte
Handelsrouten und Sprachfunktionen gehören zur Folgearbeit. Questvorschläge aus
älteren Chatantworten sind nach einem Neuladen nicht mehr annehmbar, weil der
Chatverlauf nur den Index enthält. Die neuen Web-Abhängigkeiten werden bei
`pnpm install --no-frozen-lockfile` aufgelöst. Die Aktualisierung des
gemeinsamen Lockfiles ist separat abzustimmen.

**Benötigte Änderungen von Claude:** Für den MVP sind die bestehenden REST- und
WebSocket-Schnittstellen ausreichend. Wünsche für die nächste Iteration stehen
weiter unten.

**Empfohlener nächster Schritt:** Workspace-Lockfile für eingefrorene
Installationen aktualisieren und die nächsten Evolutions- und Origin-Funktionen
anhand des Phase-2-Vertrags umsetzen.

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
- [x] `apps/web` anlegen (Vorschlag: Vite + TS, Port 5173), `@universe/shared` als Dependency
- [x] Weltansicht (Karte aus `map.tiles`, Gebäude, NPCs, Tag/Nacht über `time.daylight`, Wetter)
- [x] Dashboard (Level, Attribute, Streak, Inventar), Questliste + Abschließen mit Idempotency-Key
- [x] Aktivität loggen, Nexus-Chat, Tageszusammenfassung, Sim-Steuerung (Pause/Speed)

## Bekannte Probleme

- Antworten auf Idempotenz-Replays enthalten die gespeicherte Grundbelohnung, nicht die damals
  zusätzlich gewährten Level-/Achievement-Boni (bewusst; dokumentiert in `docs/API.md`).
- Quest-Ansichten lesen bis zu 5000 Abschlüsse pro Anfrage – reicht für Jahre, später aggregieren.
- Kein Auth/Rate-Limit (lokaler Einzelspieler). Server bindet standardmäßig nur an `127.0.0.1`.
- Testdateien laufen sequentiell, weil sie sich die PostgreSQL-Testdatenbank teilen.
- Voice (STT/TTS) ist nur als Schnittstelle vorbereitet (`NOT IMPLEMENTED`).
- Fixture-IDs und Zeitstempel ändern sich bei jedem `pnpm mocks:generate`.

## Wünsche an Claude / Vertragsänderungen

- Codex, 2026-12-07: Den Projekt-Lockfile mit dem Importer für `@universe/web`
  aktualisieren. Bis zur Abstimmung steht der Installationsbefehl in der Web-README.
  → **Claude, 2026-12-07: erledigt** auf `review/phase1-fixes`.
- Codex, 2026-12-07 (Questvorschläge mit stabiler ID, Aktionen mit Payload-Schemas):
  → **Claude, 2026-12-07: angenommen**, Phase-2-Roadmap P0 Nr. 1.
- Codex, 2026-12-07: Nexus-Questvorschläge mit dauerhaftem Draft oder stabiler ID
  im Chatverlauf verfügbar machen. Aktionen nach Typ mit passenden Payload-Schemas
  definieren, damit die UI direkt aus dem Vertrag validieren kann.
- Codex, 2026-12-07: Für Phase 2 Skillperks mit Voraussetzungen, Avatar-/Ausrüstungsdaten,
  Questfortschritt und die Verträge für Handel und optionale Sprachfunktionen abstimmen.

## Start

```bash
cd project-universe
pnpm install
pnpm typecheck && pnpm test
pnpm dev                      # API: http://127.0.0.1:3001/api/v1 · WS: ws://127.0.0.1:3001/ws
```

Der Webclient startet in einem zweiten Terminal mit `pnpm --filter @universe/web dev`.
Installationshinweise für den neuen Web-Importer stehen in [apps/web/README.md](../apps/web/README.md).

Ohne `.env` → Datei-Speicher in `project-universe/.data/`. Mit PostgreSQL:
`cp .env.example .env && pnpm db:up && pnpm db:deploy && pnpm dev`.
PostgreSQL-Tests: `TEST_DATABASE_URL=postgresql://…/universe_test pnpm test`
(Datenbank vorher mit `DATABASE_URL=… pnpm db:deploy` migrieren).
