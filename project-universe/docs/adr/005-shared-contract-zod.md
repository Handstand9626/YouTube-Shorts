# ADR-005: Zod-Schemas in `packages/shared` als API-Vertrag

- Status: akzeptiert (2026-12-07)

## Kontext
Backend und Frontend werden von verschiedenen Agenten parallel entwickelt.

## Entscheidung
- Jede REST-Payload und jedes WebSocket-Event ist ein Zod-Schema in `packages/shared`;
  TypeScript-Typen werden per `z.infer` abgeleitet. `API_ROUTES` listet Methode, Pfad, Schemas.
- Der Server validiert eingehende Daten mit denselben Schemas; Tests validieren ausgehende
  Antworten und alle Mock-Daten.
- Vertragsänderungen: nur additiv ohne Abstimmung; breaking changes nur nach Eintrag in
  `docs/HANDOFF.md` (Abschnitt „Vertragsänderungen“) und Abstimmung mit Codex.

## Konsequenzen
+ Eine Quelle der Wahrheit; Frontend kann Antworten zur Laufzeit validieren.
− Zod ist Laufzeitabhängigkeit auch im Frontend (klein, akzeptiert).
