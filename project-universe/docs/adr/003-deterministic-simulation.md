# ADR-003: Deterministische Tick-Simulation mit Utility AI

- Status: akzeptiert (2026-12-07)

## Kontext
Die Welt soll persistent, testbar und ohne bezahlte KI lebendig sein. Tests brauchen
reproduzierbare Abläufe.

## Entscheidung
- Diskrete Ticks (1 Tick = 10 Spielminuten). Ein Tick verarbeitet in fester Reihenfolge:
  Grants → Zeit/Wetter/Ereignisse → NPC-Entscheidungen + Aktionen → Produktion/Bau →
  Forschung → Tagesabschluss (Wirtschaft, Ziele).
- Zufall nur über seeded `sfc32`-PRNG, dessen Zustand im Weltzustand liegt.
- NPC-Entscheidungen: Utility AI (bewertete Aktionen aus Bedürfnissen, Tagesablauf,
  Persönlichkeit, Wetter) + Regel-Overrides (Notfälle) + kleines deterministisches Rauschen.
- Engine ist reines TypeScript ohne Node-APIs (auch im Browser lauffähig).

## Konsequenzen
+ Golden-/Replay-Tests möglich; Save/Load setzt exakt fort.
+ Offline-Simulation = einfach N Ticks schnell rechnen (begrenzt durch `OFFLINE_MAX_TICKS`).
− Weltzustand muss vollständig serialisierbar sein (keine Closures/Maps im Zustand).
