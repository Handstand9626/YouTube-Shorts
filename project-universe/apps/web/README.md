# PROJECT UNIVERSE · Web

Das Frontend verbindet das Command Center, die Pixel-Art-Insel Genesis, die
Evolve-Quests und den Nexus-Chat mit derselben lokalen Spielinstanz.

## Start

Voraussetzungen sind Node.js ab 22.12 und das im Projekt deklarierte pnpm 10.
Alle Befehle laufen aus `project-universe/`.

```bash
pnpm install --no-frozen-lockfile
pnpm dev
```

Die API läuft auf Port 3001. Ohne `.env` speichert sie den Spielstand in
`.data/`. In einem zweiten Terminal:

```bash
pnpm --filter @universe/web dev
```

Öffne <http://localhost:5173/>. Vite leitet `/api/v1` und `/ws` an die lokale
API weiter. Für einen Produktionsbuild `pnpm --filter @universe/web build`
ausführen. `pnpm --filter @universe/web preview` nutzt denselben Proxy.
Auf einem eigenen Host müssen beide Pfade an die API weitergeleitet werden.

Der erste Installationslauf ergänzt den Workspace-Lockfile um den Web-Importer.
Die Änderung am gemeinsamen Lockfile ist in der Übergabe zur Abstimmung vermerkt.

## Aufbau

- React, React DOM, TypeScript und Vite für Oberfläche und Build. Lucide für die
  Icons. Die Insel, NPC-Sprites und das Attribut-Radar werden mit Canvas 2D gezeichnet.
- `src/api.ts` liest Pfade, Methoden und Zod-Schemas aus `@universe/shared`.
  Questabschlüsse und Aktivitäten senden den Schlüssel im Body und im Header.
- `src/live.ts` verbindet den REST-Startzustand mit validierten WebSocket-Events,
  erneuert die Verbindung und fordert bei Bedarf einen Welt-Snapshot an.
- `src/world-canvas.tsx` rendert die echten Kartenfelder und interpoliert die
  Positionen der Bewohner zwischen Server-Ticks. Bewohner und Gebäude lassen sich
  auch über die Selektoren der Weltansicht auswählen.
- Die Oberfläche verwendet Live-Daten. Vertragsbeispiele stehen in
  `packages/shared/fixtures/`, die API-Beschreibung in `docs/API.md`.

Projektprüfung: `pnpm typecheck && pnpm test`. Offene Punkte und Abstimmungen
stehen in `docs/HANDOFF.md`.
