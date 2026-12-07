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
- [ ] `packages/simulation` (EVOLVE-Regeln, GENESIS-Engine, ORIGIN-Systeme) + Tests
- [ ] `packages/config`, `packages/database` (Prisma/File/Memory + Migration), `packages/ai` (Nexus)
- [ ] `apps/api` Routen + WebSocket + Autosave/Offline-Simulation
- [ ] Generierte Mock-Fixtures aus echter Simulation (48×48-Insel)

### Codex (Frontend)
- [ ] `apps/web` anlegen (Vorschlag: Vite + TS, Port 5173), `@universe/shared` als Dependency
- [ ] Weltansicht (Karte aus `map.tiles`, Gebäude, NPCs, Tag/Nacht über `time.daylight`, Wetter)
- [ ] Dashboard (Level, Attribute, Streak, Inventar), Questliste + Abschließen mit Idempotency-Key
- [ ] Aktivität loggen, Nexus-Chat, Tageszusammenfassung, Sim-Steuerung (Pause/Speed)

## Wünsche an Claude / Vertragsänderungen

_(Codex trägt hier Wünsche ein; Claude bestätigt mit Datum.)_

## Start

```bash
cd project-universe
pnpm install
pnpm typecheck && pnpm test
```

Backend-Start folgt mit Teil B (siehe nächster Protokolleintrag).
