# API-Referenz – PROJECT UNIVERSE

> Quelle der Wahrheit sind die Zod-Schemas in `packages/shared/src/` (`api.ts`, `ws.ts`,
> `evolve.ts`, `world.ts`, `nexus.ts`). Dieses Dokument beschreibt sie für Menschen.
> Der maschinenlesbare Routen-Katalog ist `API_ROUTES` in `packages/shared/src/api.ts`.

- Basis-URL (Dev): `http://127.0.0.1:3001/api/v1`
- WebSocket: `ws://127.0.0.1:3001/ws`
- Format: JSON, UTF-8. Zeitstempel: ISO-8601 UTC (`2026-12-07T18:00:00.000Z`).
- Auth: keine (lokales Einzelspieler-Profil `local`). Mehrbenutzer → Roadmap.
- CORS: erlaubt Origins aus `CORS_ORIGIN` (Default `http://localhost:5173`, kommagetrennt mehrere).
- Statuscodes: `200` OK, `201` angelegt (`POST /quests`, `POST /quests/generate`,
  `POST /activities`, `POST /world/buildings`, `POST /nexus/memories`), `204` ohne Inhalt
  (`DELETE /nexus/memories/:id`). Aktions-Endpunkte ohne Body (z. B. `POST /player/resume`)
  akzeptieren auch einen leeren JSON-Body.

## Fehlerformat

Jede Nicht-2xx-Antwort:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [] } }
```

| HTTP | `code` | Bedeutung |
|------|--------|-----------|
| 400 | `VALIDATION_ERROR` | Body/Query/Params verletzen das Schema (`details` = Zod-Issues) |
| 404 | `NOT_FOUND` | Ressource existiert nicht |
| 409 | `ALREADY_COMPLETED` | Quest in dieser Periode bereits abgeschlossen |
| 409 | `QUEST_NOT_AVAILABLE` | Quest archiviert/abgelaufen |
| 409 | `CONFLICT` | Gleichzeitige Änderung / Idempotency-Key gehört zu anderer Anfrage |
| 422 | `INSUFFICIENT_RESOURCES` | Nicht genug Ressourcen für ein Gebäude |
| 422 | `INVALID_PLACEMENT` | Gebäude darf dort nicht stehen |
| 403 | `PERMISSION_DENIED` | Nexus-Berechtigung verweigert |
| 403 | `NOT_ALLOWED_IN_PRODUCTION` | Debug-Endpunkt in Produktion |
| 503 | `PROVIDER_UNAVAILABLE` | KI-Anbieter (Ollama/OpenAI) nicht erreichbar |
| 500 | `INTERNAL_ERROR` | Unerwarteter Fehler |

## Idempotenz (keine doppelten Belohnungen)

Belohnende Endpunkte (`POST /quests/:id/complete`, `POST /activities`) akzeptieren einen
Idempotency-Key – entweder als Header `Idempotency-Key: <uuid>` oder als Body-Feld
`idempotencyKey` (8–128 Zeichen). Ein Retry mit demselben Key liefert dieselbe Antwort mit
`"replayed": true` und zahlt **nicht** erneut aus. Unabhängig davon garantiert die Datenbank
(Unique-Constraint `questId + periodKey`), dass eine Quest pro Periode nur einmal belohnt wird.
**Empfehlung für das Frontend:** pro Klick einen UUID-Key erzeugen (`crypto.randomUUID()`).

Bei einem Replay (`replayed: true`) enthält `outcome` die damals gespeicherte Grundbelohnung
(`granted`), den **aktuellen** Spieler, `levelBefore = levelAfter`, keine Achievements und
`worldGrant: null` – es wurde ja nichts erneut ausgezahlt. Wird derselbe Key für eine andere
Quest/Aktivität benutzt, antwortet der Server mit `409 CONFLICT`. Gleichzeitige Anfragen werden
serialisiert; von sechs parallelen Abschlüssen derselben Quest gelingt genau einer (getestet,
auch mit PostgreSQL).

## System

| Methode | Pfad | Antwort |
|---|---|---|
| GET | `/health` | `HealthResponse` – Status, Version, Storage-Treiber, Sim-Tick |
| GET | `/meta` | `MetaResponse` – Labels (deutsch) für Attribute, Ressourcen, Berufe, Biome; Gebäude-Definitionen (Kosten, Jobs, Platzierungsregeln); Tech-Baum; Achievements; Zeitkonstanten; Sim-Geschwindigkeiten; Berechtigungs-Scopes |

`/meta` einmal beim Start laden und cachen – damit braucht das Frontend keine hartkodierten Texte.

## EVOLVE – Spieler, Quests, Aktivitäten

| Methode | Pfad | Body / Query | Antwort |
|---|---|---|---|
| GET | `/player` | – | `PlayerView` (inkl. `levelProgress`, `titles`, `stats`, `inventory`, `pause`) |
| PATCH | `/player` | `{ name?, timezone?, activeTitle? }` | `PlayerView` |
| POST | `/player/pause` | `{ reason?, until? }` | `PlayerView` – Pausenmodus, Streak bleibt geschützt |
| POST | `/player/resume` | – | `PlayerView` |
| POST | `/player/inventory/:itemId/use` | – | `{ player, message, worldGrant }` – z. B. `supply_crate` schickt Ressourcen auf die Insel |
| GET | `/quests` | `?status=active\|completed\|archived\|expired\|all&recurrence=daily\|weekly\|once` | `{ quests: QuestView[] }` |
| POST | `/quests` | `CreateQuestRequest` (Titel, Beschreibung, `recurrence`, `category`, `difficulty`, optional `reward`) | `QuestView` (201). Ohne `reward` wird die Standardbelohnung aus Kategorie + Schwierigkeit berechnet |
| GET | `/quests/:id` | – | `QuestView` |
| PATCH | `/quests/:id` | `UpdateQuestRequest` | `QuestView` |
| DELETE | `/quests/:id` | – | `QuestView` (archiviert, nicht gelöscht) |
| POST | `/quests/:id/complete` | `{ idempotencyKey? }` | `{ quest, completion, outcome: RewardOutcome, replayed }` |
| POST | `/quests/generate` | `{ count?: 1..5 }` | `{ quests: QuestView[] }` – Nexus erzeugt dynamische Quests (Herkunft `generated`, laufen ab) |
| GET | `/quests/completions` | – | `{ completions: QuestCompletion[] }` (neueste zuerst) |
| GET | `/activities` | `?limit=&day=YYYY-MM-DD` | `{ activities: ActivityEntry[] }` |
| POST | `/activities` | `{ type, minutes? \| count?, note?, idempotencyKey? }` | `{ activity, outcome, replayed }` (201, Replay 200) – Belohnung über konfigurierbare Regel. Die Regel bestimmt die Einheit: `minutes` für alle Aktivitäten außer `personalTask` (`count`); fehlt der passende Wert → 400 |
| GET | `/rewards/rules` | – | `{ rules: RewardRule[] }` |
| PUT | `/rewards/rules/:activityType` | Teilmenge von `RewardRule` | `RewardRule` |
| POST | `/rewards/rules/reset` | – | `{ rules }` – Standardregeln wiederherstellen |
| GET | `/achievements` | – | `{ achievements: AchievementView[] }` (`unlockedAt = null` = gesperrt; `hidden: true` + gesperrt → im UI verbergen/„???“ anzeigen) |

### `QuestView`-Felder für die UI

- `periodKey`: `D:2026-12-07` (täglich), `W:2026-W50` (wöchentlich, ISO-Woche), `ONCE`.
- `completedThisPeriod`: Häkchen anzeigen.
- `available`: Button aktiv/inaktiv.
- Perioden werden in der Zeitzone des Spielers berechnet (`player.settings.timezone`).
- `status: "expired"` wird beim Lesen berechnet (generierte Quests nach `expiresAt`).
  Einmal-Quests wechseln nach dem Abschluss auf `status: "completed"`.

### `RewardOutcome`

Nach jeder Belohnung: `granted` (Summe inkl. Achievement-/Level-Boni), `levelBefore`,
`levelAfter`, `attributeLevelUps[]`, `achievementsUnlocked[]`, `worldGrant` (Ressourcen, die auf
die Insel gehen) und der aktualisierte `player`. Ideal für Belohnungs-Animationen.

### Standard-Belohnungsregeln (konfigurierbar)

| Aktivität | Einheit | Belohnung | Tageslimit (Default) |
|---|---|---|---|
| Programmieren | 30 min | +100 XP, +10 Æ, Programming +20, Focus +5, **+25 Forschung** | 600 min |
| Lesen | 20 min | +50 XP, +5 Æ, Knowledge +10, **+5 Forschung** | 300 min |
| Persönliche Aufgabe | 1 Stück | +50 XP, +5 Æ, Focus +5, **+10 Holz, +10 Stein** (= 20 Baumaterialien) | 20 Stück |
| Sport | 30 min | +80 XP, +8 Æ, Strength +20, **+20 Nahrung** | 240 min |
| Lernen | 30 min | +80 XP, +8 Æ, Intelligence +15, Knowledge +5, **+15 Forschung** | 480 min |
| Kreativ | 30 min | +70 XP, +7 Æ, Creativity +20, **+5 Holz, +5 Stein** | 360 min |
| Sozial | 30 min | +50 XP, +5 Æ, Communication +15, **+10 Nahrung** | 360 min |
| Meditation | 15 min | +30 XP, +3 Æ, Focus +10 | 120 min |

Belohnung = `floor(menge / unitSize × reward)` (anteilig). `dailyUnitCap` begrenzt die belohnten
Einheiten pro Tag und Aktivität (`null` = unbegrenzt; z. B.
`PUT /rewards/rules/reading { "dailyUnitCap": 120 }`). Über der Grenze wird die Aktivität
gespeichert, aber mit 0 belohnt. Spielstände von vor dem 2026-12-07 behalten ihre gespeicherten
Regeln (ohne Limit) bis `POST /rewards/rules/reset`.

**Grenzen für Regeländerungen:** Die Belohnung pro Einheit darf eine „hard“-Quest nicht
übersteigen (siehe unten), Minuten-Einheiten sind mindestens 10 Minuten lang. Sonst
`400 VALIDATION_ERROR` mit `details.problems`.

### Grenzen für vom Client gesetzte Quest-Belohnungen

`POST /quests` und `PATCH /quests/:id` mit `reward` prüfen gegen die Schwierigkeit
(`questRewardLimits`, Faktor 2 × Standard):

| Schwierigkeit | XP | Währung | Attributpunkte gesamt | Ressourcen gesamt | Items |
|---|---|---|---|---|---|
| easy | 50 | 10 | 25 | 50 | keine |
| normal | 100 | 20 | 50 | 100 | keine |
| hard | 200 | 40 | 100 | 200 | keine |

Überschreitung → `400 VALIDATION_ERROR`, `details: { difficulty, problems: string[] }`.
Ändert `PATCH` nur Schwierigkeit oder Kategorie (ohne `reward`), wird die Standardbelohnung neu
berechnet. Nexus-Vorschläge liegen immer innerhalb dieser Grenzen (getestet).

## GENESIS / ORIGIN – Welt

| Methode | Pfad | Body / Query | Antwort |
|---|---|---|---|
| GET | `/world` | – | `WorldView` – Zeit, Wetter, Karte, Ressourcen, Gebäude, NPC-Übersicht, Ereignisse, Forschung, Wirtschaft, Siedlungsstatistik, Sim-Status |
| GET | `/world/npcs` | – | `{ npcs: NpcSummary[] }` |
| GET | `/world/npcs/:id` | – | `{ npc: Npc, relationshipNames }` – vollständig inkl. Erinnerungen, Beziehungen, Zielen, Tagesablauf |
| GET | `/world/npcs/:id/thought` | – | `NpcThought` – aktueller Gedanke (regelbasiert; LLM nur wenn erlaubt + Budget) |
| GET | `/world/buildings` | – | `{ buildings }` |
| GET | `/world/buildings/placements` | `?type=farm` | `{ type, candidates: {x,y,efficiency}[] }` – gültige Felder zum Hervorheben |
| POST | `/world/buildings` | `{ type, x, y }` | `{ building }` (201) – startet Baustelle, zieht Kosten ab |
| GET | `/world/log` | `?limit=` | `{ entries: WorldLogEntry[] }` – Chronik |
| GET | `/world/research` | – | `{ research, techs: TechView[] }` |
| PUT | `/world/research` | `{ techId \| null }` | `{ research, techs }` – aktive Forschung setzen |

### Karte

`map.tiles` ist ein String der Länge `width × height`, zeilenweise; Index `y * width + x`.
Zeichen: `~` Tiefsee, `w` Wasser, `b` Strand, `g` Grasland, `f` Wald, `h` Hügel, `m` Berg
(`BIOME_CODES` in shared). Gebäude belegen genau ein Feld (`x`, `y`). NPC-Positionen sind ganze
Felder; für flüssige Animation zwischen zwei `world.tick`-Positionen interpolieren.

### Zeit

1 Tick = 10 Spielminuten, 144 Ticks = 1 Tag, 7 Tage = 1 Jahreszeit, 4 Jahreszeiten = 1 Jahr.
Bei Geschwindigkeit 1 dauert ein Tick `TICK_INTERVAL_MS` (Default 1000 ms) → ein Spieltag ≈ 2,4
Minuten. `time.daylight` (0..1) eignet sich direkt für die Beleuchtung.

## Simulation

| Methode | Pfad | Body | Antwort |
|---|---|---|---|
| GET | `/simulation` | – | `SimulationState` (`speed`, `paused`, `lastSavedAt`, `lastOfflineReport`) |
| PUT | `/simulation/speed` | `{ speed: 0\|1\|2\|5\|10 }` | `SimulationState` |
| POST | `/simulation/pause` | – | `SimulationState` |
| POST | `/simulation/resume` | – | `SimulationState` |
| POST | `/simulation/save` | – | `{ savedAt, tick }` – sofort speichern |
| POST | `/simulation/step` | `{ ticks: 1..2000 }` | `SimulationState` – nur außerhalb von Produktion (Debug) |

## NEXUS – Assistent

| Methode | Pfad | Body / Query | Antwort |
|---|---|---|---|
| POST | `/nexus/chat` | `{ message }` | `{ userMessage, reply, suggestions }` – `reply.actions[]` kann Buttons beschreiben (`navigate`, `questSuggested`, `permissionRequired`, …) |
| GET | `/nexus/messages` | – | `{ messages }` (älteste zuerst, max. 100) |
| GET | `/nexus/summary/daily` | `?day=YYYY-MM-DD` | `DailySummary` (strukturierte Daten + fertiger `text`) |
| GET | `/nexus/suggestions` | – | `{ suggestions: QuestDraft[] }` – Vorschau, nichts gespeichert |
| GET/PUT | `/nexus/personality` | Teilmenge von `NexusPersonality` | `NexusPersonality` |
| GET | `/nexus/memories` | – | `{ memories }` |
| POST | `/nexus/memories` | `{ content, kind? }` | `NexusMemory` (201) |
| DELETE | `/nexus/memories/:id` | – | 204 |
| GET | `/nexus/permissions` | – | `{ permissions: PermissionGrant[] }` |
| PUT | `/nexus/permissions/:scope` | `{ level: allow\|ask\|deny }` | `PermissionGrant` |
| GET | `/nexus/providers` | – | `{ active, providers: AiProviderStatus[] }` |

### Nexus-Antworten und Aktionen

`reply.intent` ist einer von: `greeting`, `thanks`, `help`, `status`, `quests`, `suggest_quest`,
`daily_summary`, `world_status`, `weather`, `npc_info`, `npcs_list`, `research`, `buildings`,
`pause`, `motivation`, `remember`, `recall`, `forget`, `unknown`. `reply.provider` ist `rules`,
außer ein LLM hat geantwortet (`ollama`/`openai`).

`reply.actions[]` – Buttons, die das Frontend anzeigen kann:

| `type` | `payload` | Bedeutung / Frontend-Aktion |
|---|---|---|
| `navigate` | `{ route }` | Zu einer Ansicht wechseln. Verwendete Routen: `/profile`, `/quests`, `/world`, `/world/research`, `/world/npcs/<id>`, `/nexus/memories` (Codex ordnet sie eigenen Routen zu) |
| `questSuggested` | `{ index }` | Verweist auf `suggestions[index]` derselben Antwort. Annehmen: `POST /quests` mit den Draft-Feldern (`title`, `description`, `category`, `recurrence`, `difficulty`, `reward`, `expiresAt`) |
| `permissionRequired` | `{ scope }` | Nexus braucht eine Erlaubnis. Erteilen: `PUT /nexus/permissions/<scope> { "level": "allow" }` |
| `memoryStored` | `{ memoryId, content, kind }` | Nexus hat sich etwas gemerkt |
| `memoryDeleted` | `{ memoryId, content }` | Nexus hat eine Erinnerung gelöscht |

Berechtigungen: Nexus liest Profil/Welt nur mit `player.read`/`world.read`, speichert
Erinnerungen nur mit `memory.write`, `POST /quests/generate` braucht `quests.write`. Bei `deny`
bzw. `ask` antworten REST-Endpunkte mit `403 PERMISSION_DENIED` und `details: { scope, level }`;
im Chat erklärt Nexus es und liefert bei `ask` einen `permissionRequired`-Button.
Ein LLM wird nur für offene Gespräche (`unknown`, `greeting`, `motivation`) genutzt – und nur,
wenn `AI_PROVIDER` ≠ `rules` und `ai.local` (Ollama) bzw. `ai.remote` (Cloud, Default `deny`)
erlaubt ist. Fakten (Status, Quests, Welt) kommen immer aus den Regeln. `GET /nexus/providers`
prüft einen Anbieter nur, wenn seine Berechtigung `allow` ist (sonst `available: null`).

Chat-Beispiele, die der regelbasierte Nexus versteht: „Hallo“, „Wie ist mein Status?“,
„Welche Quests habe ich?“, „Schlag mir eine Quest vor“, „Wie war mein Tag?“, „Wie geht es der
Insel?“, „Wie ist das Wetter?“, „Wie geht es Mara?“, „Merke dir, dass ich morgens am besten
lerne“, „Was weißt du über mich?“, „Forschung“, „Hilfe“.

## WebSocket-Protokoll

Verbindung: `ws://127.0.0.1:3001/ws`. Jede Nachricht ist JSON `{ type, ts, payload }`
(`ServerEventSchema`). Unbekannte `type`s ignorieren.

Nach dem Verbinden sendet der Server: `hello` → `world.snapshot` → `simulation.state`.

**Origin-Prüfung:** Browser-Verbindungen müssen einen `Origin` aus `CORS_ORIGIN` haben oder
Same-Origin sein (z. B. über den Vite-Proxy); sonst antwortet der Upgrade mit `403`.
Verbindungen ohne `Origin` (CLI, Tests) sind erlaubt.
**Rate-Limit:** pro Verbindung 30 Nachrichten Burst, danach 10 pro Sekunde; Überschuss wird
ohne Antwort verworfen. Interne Fehler werden als `error` mit generischer Meldung gemeldet.

| `type` | Kanal | Payload | Wann |
|---|---|---|---|
| `hello` | – | `{ protocolVersion, serverVersion, playerId, worldId }` | Verbindungsaufbau |
| `world.snapshot` | world | `WorldView` | Verbindungsaufbau, auf Anfrage |
| `world.tick` | world.tick | `WorldTickPayload` (Zeit, Ressourcen, Wetter, NPC-Positionen/-Aktionen, geänderte Gebäude) | jeder Tick, gedrosselt auf ≤ 5/s |
| `world.event` | world | `{ phase: started\|ended, event }` | dynamische Ereignisse |
| `world.log` | world | `WorldLogEntry` | neuer Chronik-Eintrag |
| `building.updated` | world | `{ change: placed\|completed, building }` | Bau gestartet/fertig |
| `research.completed` | world | `{ techId }` | Technologie erforscht |
| `simulation.state` | world | `SimulationState` | Speed/Pause/Save geändert |
| `player.updated` | player | `PlayerView` | jede Spieleränderung |
| `quest.updated` | player | `{ change, quest }` | Quest erstellt/geändert/archiviert (`expired` ist reserviert und wird derzeit nicht gesendet) |
| `quest.completed` | player | `{ quest, completion, outcome }` | Quest abgeschlossen |
| `achievement.unlocked` | player | `{ achievement }` | Erfolg freigeschaltet |
| `nexus.message` | nexus | `NexusMessage` | jede neue Chat-Nachricht (Frage + Antwort, auch für andere offene Tabs) |
| `notification` | – | `{ level, title, message }` | Toasts |
| `error` | – | `{ code, message }` | ungültige Client-Nachricht |
| `pong` | – | `{ nonce }` | Antwort auf `ping` |

Client → Server (`ClientMessageSchema`):

```json
{ "type": "ping", "nonce": "abc" }
{ "type": "simulation.setSpeed", "speed": 2 }
{ "type": "world.requestSnapshot" }
{ "type": "subscribe", "channels": ["world", "player", "nexus"] }
```

Standard nach Verbindung: alle Kanäle abonniert. `subscribe` ersetzt die Menge (z. B. ohne
`world.tick`, wenn die Weltansicht nicht sichtbar ist).

## Fixtures (generierte Beispieldaten)

`pnpm mocks:generate` startet das echte Backend im Speicher (feste Uhr, Seed `universe-001`),
spielt ein kurzes Szenario durch und schreibt **gegen die Schemas validierte** Antworten nach
`packages/shared/fixtures/api/<routeName>.json` sowie je ein Beispiel pro WebSocket-Event nach
`packages/shared/fixtures/ws-events.json`. Import: `@universe/shared/fixtures/api/getWorld.json`.
Für schnelle UI-Arbeit ohne laufendes Backend; kein Ersatz für die echte API.
