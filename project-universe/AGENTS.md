# AGENTS.md – Regeln für alle KI-Agenten in PROJECT UNIVERSE

Gilt für **ChatGPT Codex** und **Claude** (Claude liest zusätzlich `CLAUDE.md`, das auf diese
Datei verweist). Projektordner: `project-universe/` im Repository `YouTube-Shorts`.
Alles außerhalb von `project-universe/` gehört zu einem anderen Projekt und wird nicht verändert.

## Verantwortungsbereiche

| Pfad | Besitzer | Andere dürfen … |
|---|---|---|
| `apps/web/**` | **Codex** (Frontend, Spielwelt, Animationen, Interface) | nur nach Abstimmung ändern |
| `apps/api/**` | **Claude** (Backend) | nur nach Abstimmung ändern |
| `packages/shared/**` | Claude pflegt den Vertrag | Codex: Wünsche in `docs/HANDOFF.md` eintragen; keine breaking changes ohne Abstimmung |
| `packages/simulation|ai|database|config/**` | **Claude** | nur nach Abstimmung ändern |
| `docs/**` | Claude pflegt | Codex ergänzt eigenen Stand in `docs/HANDOFF.md` (Protokoll + Aufgaben) |
| `AGENTS.md`, `CLAUDE.md`, `README.md` | gemeinsam | Änderungen im Protokoll vermerken |

„Abstimmung“ = Eintrag in `docs/HANDOFF.md` → „Wünsche an Claude / Vertragsänderungen“ bzw.
eigener Abschnitt für Codex, und Bestätigung durch den anderen Agenten oder den Menschen.

## Pflichtablauf jeder Sitzung

1. Lies `docs/HANDOFF.md` (neuester Protokolleintrag zuerst), dann bei Bedarf `docs/ARCHITECTURE.md`,
   `docs/API.md`, `docs/GAME_DESIGN.md`, `docs/ROADMAP.md`.
2. Prüfe `git status` und `git log --oneline -15`; hole den aktuellen Branch
   (`git fetch origin feature/core-simulation && git merge --ff-only FETCH_HEAD`, falls nötig).
3. Prüfe vor jeder Aufgabe, ob sie schon umgesetzt ist (HANDOFF, ROADMAP, Code) – keine Doppelarbeit.
4. Arbeite nur in deinem Bereich. Überschreibe niemals fremde Änderungen; bei Konflikten mergen,
   nicht verwerfen. Kein Force-Push.
5. Verwende die gemeinsamen Typen aus `@universe/shared` – keine Kopien von Typen/Enums.
6. Neue Schnittstellen und Abhängigkeiten dokumentieren (`docs/API.md`, `docs/HANDOFF.md`).
7. Nach Änderungen relevante Tests ausführen: `pnpm typecheck && pnpm test`.
8. Nachvollziehbare Commits: `<bereich>: <was> ` (z. B. `api: add quest completion endpoint`),
   kleine thematische Commits.
9. Fehler, offene Aufgaben und bekannte Probleme in `docs/HANDOFF.md` dokumentieren.
10. Mock-Daten und unfertige Funktionen deutlich kennzeichnen (`MOCK`, `TODO(owner):`,
    `NOT IMPLEMENTED`).
11. README und Startanleitung aktuell halten.
12. Keine bestehenden Funktionen löschen ohne Abstimmung.
13. Projekt in startfähigem Zustand hinterlassen (`pnpm install && pnpm typecheck && pnpm test`,
    API startet).
14. Keine kostenpflichtigen Dienste eigenständig einrichten oder aufrufen. Keine API-Schlüssel im
    Code – nur in `.env` (git-ignoriert); neue Variablen in `.env.example` dokumentieren.

## Übergabe am Ende jeder Sitzung

Neuer Eintrag oben im „Sitzungsprotokoll“ von `docs/HANDOFF.md` mit:

- Implementierte Funktionen
- Geänderte Dateien
- Ergebnisse der Tests
- Bekannte Probleme
- Benötigte Änderungen des anderen Agenten
- Empfohlener nächster Entwicklungsschritt

## Technische Konventionen

- TypeScript strikt (`tsconfig.base.json`), ESM, relative Imports mit `.js`-Endung.
- Validierung mit Zod; API-Payloads nur über Schemas aus `packages/shared`.
- Tests mit Vitest neben dem Code (`*.test.ts`). Simulationstests mit festem Seed (reproduzierbar).
- `packages/simulation` bleibt frei von I/O, `Date.now()` und `Math.random()`.
- Code und Kommentare englisch, Spieltexte und Doku deutsch.
- Paketmanager: pnpm (nicht npm/yarn).
