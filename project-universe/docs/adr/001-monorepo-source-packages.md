# ADR-001: pnpm-Monorepo mit Source-Paketen

- Status: akzeptiert (2026-12-07)

## Kontext
Zwei Agenten (Claude: Backend, Codex: Frontend) arbeiten parallel. Typen müssen ohne
Build-Schritt synchron bleiben. Das Projekt liegt im Unterordner `project-universe/` des
bestehenden Repositorys, um das vorhandene YouTube-Shorts-Projekt nicht zu berühren.

## Entscheidung
- pnpm Workspaces (`apps/*`, `packages/*`), Paketnamen `@universe/*`.
- Interne Pakete exportieren TypeScript-Quellcode direkt (`"exports": { ".": "./src/index.ts" }`).
  Die API läuft mit `tsx`, Vite (Frontend) und Vitest verarbeiten TS nativ.
- Typprüfung mit `tsc --noEmit` pro Paket (TypeScript 7), strikte Optionen in `tsconfig.base.json`.
- `moduleResolution: Bundler`, relative Imports mit `.js`-Endung.

## Konsequenzen
+ Keine Build-Reihenfolge, sofort konsistente Typen in allen Paketen.
+ Frontend kann `@universe/shared` direkt importieren.
− Produktion nutzt `tsx` statt kompiliertem JS (für lokalen MVP ausreichend; Bundling → Roadmap).
