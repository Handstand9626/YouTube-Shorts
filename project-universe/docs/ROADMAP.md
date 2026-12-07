# Roadmap – PROJECT UNIVERSE

Status-Legende: ✅ umgesetzt · 🚧 in Arbeit · ⏳ geplant

## Phase 1 – Spielbarer MVP (Backend: Claude, Frontend: Codex)

| # | Ziel | Status |
|---|---|---|
| 1 | Projektstruktur, Vertrag (`packages/shared`), Doku, Übergabe | ✅ |
| 2 | Lokales Spielerprofil (Name, Zeitzone, Titel, Pause) | ✅ Backend |
| 3 | XP- und Levelsystem (Kurve, Attribute, Level-Boni, Achievements, Titel, Streak) | ✅ Backend |
| 4 | Questverwaltung (daily/weekly/once, custom, generated, idempotent) | ✅ Backend |
| 5 | Ressourcenverwaltung (Vorräte, Produktion, Verbrauch, Preise) | ✅ Backend |
| 6 | Kleine Insel mit 20 NPCs (48×48, Seed) | ✅ Backend |
| 7 | Nahrung, Holz, Stein, Forschungspunkte | ✅ Backend |
| 8 | Fünf Gebäudetypen (Haus, Farm, Holzfällerlager, Steinbruch, Bibliothek) | ✅ Backend |
| 9 | Autonome NPC-Tagesabläufe (Utility AI + Regeln) | ✅ Backend |
| 10 | Persistente Spielstände (PostgreSQL/Datei, Snapshots mit Prüfsumme, Outbox) | ✅ Backend |
| 11 | REST-API + WebSocket | ✅ Backend |
| 12 | Regelbasierter Nexus (Chat, Erinnerungen, Tageszusammenfassung, Questgenerator) | ✅ Backend |
| 13 | Reale Quests → Weltentwicklung (Grants genau einmal) | ✅ Backend |
| – | Frontend (Weltansicht, Dashboard, Quests, Nexus-Chat) | ⏳ Codex |

(Der tatsächliche Stand steht immer in `docs/HANDOFF.md`.)

## Phase 2 – Tiefe

**Priorisierte Reihenfolge (P0 → P3) siehe [REVIEW-2026-12-07.md](REVIEW-2026-12-07.md#priorisierte-roadmap-phase-2).**
P0 (vor neuen Features): dauerhaft annehmbare Quest-Vorschläge, vollständige Replays,
Aggregat-Abfragen statt Scans, Tageslimit für eigene Quests, optionales Zugriffstoken.

Themenübersicht:

- EVOLVE: Skilltrees pro Attribut (Perks), Shop für Aether, mehr Items, Ziele mit Meilensteinen,
  Auto-Abschluss von Quests über Aktivitäts-Tracking, Wochen-/Monatsstatistiken, Export.
- GENESIS: Pfadfindung (A*), Bevölkerungswachstum (Geburt/Tod/Altern), Familien,
  Gebäude-Level, Lagerhaus/Markt/Tempel, Ressourcen-Vorkommen pro Feld, Landwirtschaft mit
  Feldern und Wachstumsphasen, Saisonereignisse, Gefahren.
- NEXUS: LLM-gestützte freie Antworten über Ollama (lokal) mit Kontext-Retrieval aus
  Erinnerungen, Embeddings für Langzeitgedächtnis, Spracheingabe/-ausgabe (Web Speech API bzw.
  lokales Whisper/Piper), Freigabe-Workflow für `ask`-Berechtigungen, proaktive Nachrichten.

## Phase 3 – ORIGIN Zivilisation

- Mehrere Siedlungen, Siedlungsgründung durch Auswanderung, Regionen, Straßen.
- Vollständiger Technologiebaum (Epochen), Regierungsformen (Rat, Monarchie, Republik) mit
  Gesetzen und Effekten, Kultur (Traditionen, Feste, Glaube), Diplomatie und Handelsrouten
  zwischen Siedlungen, historische Chronik mit Epochen-Zusammenfassungen.
- Echte Angebot/Nachfrage-Märkte mit NPC-Kauf/Verkauf.
- Emergente Ereignisketten (Hungersnot → Migration → neue Siedlung).

### Bekannte Lücken aus Phase 1 (Backend)

- Proaktive Nexus-Nachrichten (z. B. bei Forschung/Level-up) – Event `nexus.message` ist bereit.
- `quest.updated` mit `change: "expired"` wird noch nicht aktiv gesendet (Status wird beim Lesen
  berechnet).
- Quest-Ansichten lesen bis zu 5000 Abschlüsse pro Anfrage – für Jahre an Daten Aggregation
  einführen.
- Voice (STT/TTS): Schnittstellen vorbereitet (`packages/ai/src/voice`), nicht implementiert.
- Keine Anmeldung und kein HTTP-Rate-Limit (lokaler Einzelspieler-Betrieb). WebSocket hat seit
  dem Review Origin-Prüfung und Nachrichtenlimit.

## Technische Roadmap

- Auth + Mehrspieler-Profile, Multi-Instanz-Betrieb (Advisory Locks, Redis-Pub/Sub).
- Inkrementelle Welt-Deltas statt Snapshots (Event Log), Kompression großer Snapshots.
- OpenAPI-Generierung aus Zod (`z.toJSONSchema`), typed client in `packages/shared`.
- Build/Bundle der API für Produktion, Container-Image, CI (typecheck + test).
- Observability: strukturierte Logs, Metriken (Tick-Dauer).
