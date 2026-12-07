# ADR-002: Storage-Interface, Dokumente + Tabellen, Grant-Outbox

- Status: akzeptiert (2026-12-07)

## Kontext
Spielstände müssen zuverlässig sein, Belohnungen dürfen nie doppelt ausgezahlt werden, und die
Welt (im Speicher simuliert) muss Belohnungen aus dem echten Leben auch nach Abstürzen genau
einmal erhalten. Tests sollen ohne Datenbank laufen.

## Entscheidung
- `Storage`-Interface in `packages/database` mit drei Implementierungen: Prisma/PostgreSQL,
  JSON-Datei, In-Memory. Gemeinsame Contract-Tests.
- Spieler und Welt als validierte JSON-Dokumente (Zod beim Laden), Quests/Completions/
  Aktivitäten relational mit Unique-Constraints (`questId+periodKey`, `idempotencyKey`).
- Belohnungen werden atomar per `commitReward` gespeichert: Completion/Aktivität + Spieler
  (Versionscheck) + `WorldGrant`-Outbox in einer Transaktion.
- Die Welt speichert `lastGrantSeq`; beim Start/Tick werden Grants mit höherer `seq` angewendet.
- Welt-Snapshots rollierend mit SHA-256-Checksumme; Fallback auf den letzten gültigen.

## Konsequenzen
+ Doppelte Belohnungen sind auf DB-Ebene ausgeschlossen.
+ Absturzsicher ohne verteilte Transaktionen.
− Annahme: genau ein API-Prozess schreibt (Belohnungen werden per Mutex serialisiert, damit
  `seq` in Commit-Reihenfolge vergeben wird). Mehrere Instanzen → Roadmap (Advisory Locks).
