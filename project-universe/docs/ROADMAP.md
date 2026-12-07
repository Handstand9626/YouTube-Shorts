# Roadmap – PROJECT UNIVERSE

Status-Legende: ✅ umgesetzt · 🚧 in Arbeit · ⏳ geplant

## Phase 1 – Spielbarer MVP (Backend: Claude, Frontend: Codex)

| # | Ziel | Status |
|---|---|---|
| 1 | Projektstruktur, Vertrag (`packages/shared`), Doku, Übergabe | ✅ |
| 2 | Lokales Spielerprofil | 🚧 |
| 3 | XP- und Levelsystem | 🚧 |
| 4 | Questverwaltung (daily/weekly/once, custom, generated, idempotent) | 🚧 |
| 5 | Ressourcenverwaltung | 🚧 |
| 6 | Kleine Insel mit 20 NPCs | 🚧 |
| 7 | Nahrung, Holz, Stein, Forschungspunkte | 🚧 |
| 8 | Fünf Gebäudetypen | 🚧 |
| 9 | Autonome NPC-Tagesabläufe | 🚧 |
| 10 | Persistente Spielstände | 🚧 |
| 11 | REST-API + WebSocket | 🚧 |
| 12 | Regelbasierter Nexus | 🚧 |
| 13 | Reale Quests → Weltentwicklung | 🚧 |
| – | Frontend (Weltansicht, Dashboard, Quests, Nexus-Chat) | ⏳ Codex |

(Der tatsächliche Stand steht immer in `docs/HANDOFF.md`.)

## Phase 2 – Tiefe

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

## Technische Roadmap

- Auth + Mehrspieler-Profile, Multi-Instanz-Betrieb (Advisory Locks, Redis-Pub/Sub).
- Inkrementelle Welt-Deltas statt Snapshots (Event Log), Kompression großer Snapshots.
- OpenAPI-Generierung aus Zod (`z.toJSONSchema`), typed client in `packages/shared`.
- Build/Bundle der API für Produktion, Container-Image, CI (typecheck + test).
- Observability: strukturierte Logs, Metriken (Tick-Dauer).
