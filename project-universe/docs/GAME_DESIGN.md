# Game Design – PROJECT UNIVERSE (Phase 1 / MVP)

Leitidee: **Echter Fortschritt baut eine virtuelle Zivilisation.** Wer programmiert, liest, Sport
macht oder Aufgaben erledigt, steigt im Level (EVOLVE) und schickt Ressourcen auf die Insel
(GENESIS), deren Bewohner selbstständig leben und die Siedlung weiterentwickeln (ORIGIN). Nexus
begleitet, fasst zusammen und schlägt passende Quests vor.

## EVOLVE – Real Life RPG

### XP und Level
- XP für Level L → L+1: `floor(100 × L^1.5)` (L1→2: 100, L2→3: 282, L3→4: 519, L5→6: 1118).
- Maximal Level 100. Jeder Level-Up: `+50 × neues Level` Aether (Æ) und 1 Versorgungskiste.
- `levelProgress` liefert Balkenwerte für die UI.

### Attribute
Intelligence, Strength, Creativity, Focus, Communication, Programming, Knowledge.
Jedes Attribut hat eigene XP; Attribut-Level = `1 + floor(sqrt(xp / 50))`
(Level 2 ab 50 XP, 3 ab 200, 4 ab 450, 5 ab 800).

### Quests
- Wiederholung: `daily`, `weekly` (ISO-Woche), `once`.
- Herkunft: `system` (Startquests), `custom` (vom Spieler), `generated` (Nexus, laufen ab).
- Schwierigkeit `easy`/`normal`/`hard` bestimmt die Standardbelohnung, wenn keine angegeben ist:
  Basis-XP 30/60/120 × Kategorie-Bonus, Attribut-XP und Welt-Ressourcen passend zur Kategorie.
- **Keine doppelten Belohnungen:** pro Quest und Periode genau eine Completion
  (DB-Unique-Constraint) + Idempotency-Keys für Retries.
- Startquests: „30 Minuten programmieren“ (täglich), „20 Minuten lesen“ (täglich),
  „Eine persönliche Aufgabe erledigen“ (täglich), „3× Sport diese Woche“ (wöchentlich),
  „Wochenrückblick schreiben“ (wöchentlich).

### Aktivitäten & konfigurierbare Belohnungen
Siehe Tabelle in `docs/API.md`. Belohnungen sind anteilig (`floor`), Regeln sind per API
änderbar und zurücksetzbar. Beispiele aus der Vision:
- 30 min Programmieren → +100 XP, +25 Forschungspunkte
- 20 min Lesen → +50 XP, +10 Wissen (Knowledge-Attribut-XP)
- Persönliche Aufgabe → +50 XP, +20 Baumaterialien (10 Holz + 10 Stein)

### Achievements & Titel
| ID | Bedingung | Belohnung |
|---|---|---|
| `first_quest` | 1 Quest | +25 XP, Titel „Abenteuerherz“ |
| `quests_10` | 10 Quests | +100 XP, Titel „Pflichtbewusst“ |
| `quests_50` | 50 Quests | +300 XP, Titel „Questlegende“ |
| `level_5` | Level 5 | +100 Æ, Titel „Aufstrebend“ |
| `level_10` | Level 10 | +250 Æ, Titel „Erfahren“ |
| `code_10h` | 600 min Programmieren | +150 XP, Titel „Code-Talent“ |
| `reader_10h` | 600 min Lesen | +150 XP, Titel „Bücherwurm“ |
| `athlete_10h` | 600 min Sport | +150 XP, Titel „Sportskanone“ |
| `streak_7` | 7 Tage Serie | +200 XP, Titel „Beständig“ |
| `founder` | 500 Ressourcen an die Insel | +200 XP, Titel „Herz der Insel“ |

### Inventar & Währung
- Währung **Aether (Æ)** aus Quests, Aktivitäten, Level-Ups. (Shop → Roadmap.)
- Items: `supply_crate` (Versorgungskiste, verbrauchbar: +30 Nahrung, +20 Holz, +20 Stein für
  die Insel). Weitere Items → Roadmap.

### Serien (Streak) & Pausen
- Ein Tag zählt, wenn mindestens eine Quest oder Aktivität erledigt wurde (Zeitzone des Spielers).
- **Pausenmodus**: Tage innerhalb einer Pause brechen die Serie nicht. Nichts verfällt,
  nichts wird abgezogen. Pause endet manuell oder automatisch zum `until`-Zeitpunkt.

## GENESIS – Lebendige Welt

### Welt
- 48×48 Felder, prozedural aus `WORLD_SEED` (fraktales Value-Noise + radialer Abfall = Insel).
- Biome: Tiefsee, Wasser, Strand, Grasland, Wald, Hügel, Berg. Garantiert ≥ 30 % Land.
- Zeit: 1 Tick = 10 min, Tag/Nacht (`daylight`), 4 Jahreszeiten à 7 Tage.
- Wetter wechselt alle 6 Stunden per Markov-Kette je Jahreszeit (sonnig, bewölkt, Regen, Sturm,
  Schnee) und beeinflusst Ernte, Laune und Aktionen.

### Ressourcen
Nahrung, Holz, Stein, Forschungspunkte. Start: 220 / 80 / 40 / 0.

### Gebäude (5 Typen)
| Gebäude | Kosten | Bauarbeit | Funktion | Platzierung |
|---|---|---|---|---|
| Wohnhaus | 30 Holz, 10 Stein | 40 | 4 Bewohner | Grasland, Strand, Wald |
| Farm | 20 Holz, 5 Stein | 30 | 4 Bauern → Nahrung | Grasland (Effizienz durch Grasland in der Nähe) |
| Holzfällerlager | 10 Holz, 10 Stein | 30 | 3 Holzfäller → Holz | Grasland/Wald, Wald in der Nähe |
| Steinbruch | 25 Holz | 35 | 3 Bergleute → Stein | Grasland/Hügel, Hügel/Berg in der Nähe |
| Bibliothek | 40 Holz, 30 Stein | 60 | 2 Gelehrte → Forschung | Grasland, Strand |

Start-Siedlung: 4 Wohnhäuser (16 Plätze für 20 Bewohner → Anreiz zu bauen), 1 Farm,
1 Holzfällerlager, 1 Steinbruch, 1 Bibliothek. Baumeister arbeiten auf Baustellen.

### NPCs (20)
Jeder NPC hat: Name, Alter, Persönlichkeit (Big Five), Beruf, Fähigkeiten, Bedürfnisse
(Hunger, Energie, Sozial, Komfort), Beziehungen (Zuneigung, Vertrautheit), Erinnerungen
(max. 30, nach Wichtigkeit), Tagesablauf (Aufstehen, Arbeit, Schlaf – aus Persönlichkeit
abgeleitet), Position, Ziele, Stimmung, Besitz (Münzen, Vorrat), Zuhause, Arbeitsplatz.

**Entscheidungen (Utility AI):** Jede Aktion (schlafen, essen, arbeiten, bauen, unterhalten,
umherstreifen, sammeln, heimgehen) erhält einen Score aus Bedürfnissen, Tageszeit/Tagesablauf,
Persönlichkeit, Wetter und kleinem deterministischem Rauschen. Regeln überschreiben bei Notfällen
(Hunger < 15 → essen; Energie < 10 → schlafen). Aktionen haben Mindestdauer.

### Dynamische Ereignisse
Reiche Ernte, Sturm, Händler (tauscht Überschuss gegen Mangelware zu Marktpreisen), Fest
(Stimmung +), Krankheit (Winter), Entdeckung (Forschung +), Spieler-Geschenk (Grant).

## ORIGIN – Zivilisation (MVP-Anteil)
- **Forschung:** Fruchtwechsel (+20 % Farm), Bessere Werkzeuge (+20 % Holz/Stein),
  Steinmetzkunst (+25 % Baugeschwindigkeit), Schrift (+25 % Forschung), Kornspeicher
  (benötigt Fruchtwechsel, Winterernte 40 % statt 25 %). Forschungspunkte fließen pro Tick in die
  aktive Technologie; ist keine gewählt, wählt die Siedlung selbst die günstigste.
- **Wirtschaft:** Tagespreise nach Angebot/Nachfrage (Vorrat vs. Verbrauch), Löhne in Münzen,
  Gemeinschaftskasse.
- **Siedlungsstatistik:** Bevölkerung, Wohnraum, Beschäftigung, Durchschnittsstimmung,
  Nahrungsreichweite, Produktion des Vortags.

## NEXUS – Assistent (MVP)
Regelbasiert: Begrüßung, Status, Quests, Questvorschläge, Tageszusammenfassung, Weltstatus,
Wetter, NPC-Auskunft, Forschung, Erinnerungen speichern/abrufen/löschen, Motivation, Pause,
Hilfe. Dynamische Quests orientieren sich am schwächsten Attribut, an Engpässen der Insel
(Nahrung, Wohnraum, Forschung) und an der Serie.
