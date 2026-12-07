# ADR-004: Regelbasierter Nexus zuerst, LLM optional mit Berechtigungen

- Status: akzeptiert (2026-12-07)

## Kontext
Keine kostenpflichtigen Dienste ohne Zustimmung. Lokale Modelle (Ollama) sollen möglich sein.

## Entscheidung
- Nexus erkennt Intents regelbasiert (deutsche/englische Schlüsselwörter) und antwortet mit
  Vorlagen + Live-Daten. Persönlichkeit steuert Ton, Länge, Humor, Emoji.
- `AiProvider`-Interface: `rules` (Default), `ollama` (lokal, kostenlos), `openai`
  (OpenAI-kompatibel, nur mit `OPENAI_API_KEY` **und** Berechtigung `ai.remote = allow`).
- LLM wird nur für nicht erkannte Fragen bzw. optionale NPC-Gedanken genutzt; Fallback ist
  immer die Regel-Antwort.
- Berechtigungen pro Scope (`allow`/`ask`/`deny`), gespeichert in den Settings.

## Konsequenzen
+ Läuft offline und kostenlos; LLM ist reine Erweiterung.
− Regelbasierte Antworten sind begrenzt flexibel.
