# Fixtures (MOCK-Daten, generiert)

Diese JSON-Dateien sind **Mock-Daten**, erzeugt aus dem echten Backend
(`pnpm mocks:generate` → `apps/api/src/scripts/generate-mocks.ts`): In-Memory-Storage, feste Uhr,
Seed `universe-001`, ein kurzes Szenario (Quests, Aktivitäten, Chat, Bau, 204 Ticks Simulation).
Jede Datei wurde vor dem Schreiben gegen ihr Zod-Schema aus `API_ROUTES` validiert.

- `api/<routeName>.json` – Antwort der Route `<routeName>` aus `API_ROUTES`
- `ws-events.json` – je ein Beispiel pro WebSocket-Event-Typ

Import im Frontend (Vite):

```ts
import world from "@universe/shared/fixtures/api/getWorld.json";
```

Nicht von Hand bearbeiten – neu generieren. IDs und Zeitstempel ändern sich bei jedem Lauf.
