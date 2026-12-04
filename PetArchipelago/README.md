# Pet Archipelago – spielbarer Prototyp

Erste Spielrunde: In der **Korallenbucht** ein Pet angeln → zur eigenen **Heimatinsel** reisen →
das Pet verdient dort Münzen → im **Hafen-Shop** die bessere Angel kaufen → weiter angeln.

Alles ist Luau (`--!strict`), als Rojo-Projekt mit getrenntem Server-, Client- und Shared-Code.
Die Welt wird beim Start aus Platzhalter-Parts gebaut, es gibt also nichts in Studio vorzubereiten.

## Starten

Werkzeuge einmalig installieren ([Rokit](https://github.com/rojo-rbx/rokit)), im Ordner `PetArchipelago`:

```bash
rokit install
```

**Variante A – Place-Datei bauen (am schnellsten):**

```bash
rojo build default.project.json -o PetArchipelago.rbxlx
```

`PetArchipelago.rbxlx` in Roblox Studio öffnen und **Play** (F5) drücken.

**Variante B – Live-Sync beim Weiterentwickeln:**

```bash
rojo plugin install
```

```bash
rojo serve
```

In Studio eine leere Baseplate öffnen, im Rojo-Plugin auf **Connect** klicken, dann **Play**.
Baseplate und SpawnLocation der Vorlage entfernt der Server beim Start automatisch.

**Speichern (DataStore):** Place veröffentlichen (Datei → Bei Roblox veröffentlichen), dann
Spieleinstellungen → Sicherheit → **Studio-Zugriff auf API-Dienste aktivieren**. Ohne Zugriff bleibt
alles spielbar; das HUD zeigt dann „⚠ Sitzungsdaten – nicht gespeichert“ und es wird nichts
geschrieben. Mit Zugriff steht dort „💾 Wird gespeichert“.

## Spielrunde zum Testen

1. Du startest in der Korallenbucht (Sichel-Insel mit Lagune). Der „🎯 Ziel“-Kasten im HUD führt durch die Runde.
2. Geh zum **Holzsteg** oder zur **Felszunge** (leuchtender Ring mit Schild). Dort erscheint **🎣 Auswerfen**
   (oder Taste **F**, oder mit der Angel klicken).
3. Nach 2–4 s beißt etwas an. Jetzt die Schnurspannung im **grünen Bereich** halten:
   **HALTEN** gedrückt halten (Maus, Touch, Leertaste, Gamepad A/R2) lässt die Spannung steigen,
   Loslassen lässt sie fallen. Zu lange halten → Schnur reißt. Zu lange warten → Pet entwischt (12 s).
4. Erfolg: Banner mit Pet, Seltenheit, Fangchance und Platz → **🏠 Zur Heimatinsel**.
5. Auf der Heimatinsel laufen deine aktiven Pets herum und zahlen alle 10 s Münzen (HUD oben, „+N“ über dem Pet).
6. **🧭 Reisen → Hafen-Shop**: Korallen-Angel für 15 Münzen (seltene und epische Pets ×1,25).
   Nach dem Kauf ist sie sofort ausgerüstet.
7. **🐾 Pets**: alle gefangenen Pets, Plätze 1–3 belegen, tauschen oder ins Inventar legen.

**Testpanel (nur in Studio):** rechts „🛠 Test“ – +15/+50 Münzen, Pets direkt geben, Fortschritt
zurücksetzen (zweimal tippen). Damit lassen sich Kauf und Plätze ohne Grinden prüfen.
Für Live-Server eigene UserIds in `src/server/Systems/DevCommands.luau` eintragen.

## Prüfprotokoll

### Hier ausgeführt (ohne Studio, Linux)

| Prüfung | Ergebnis |
|---|---|
| `rojo build` – Instanzbaum (ReplicatedStorage/Shared, ServerScriptService/Server, StarterPlayerScripts/Client, ServerStorage/Assets) | ok |
| Luau-Typprüfung `--!strict`, alter und neuer Solver, gegen Roblox-API-Definitionen (Instanzbaum aus der Rojo-Sourcemap, optionale Instanz-Referenzen wie in Studio) | 0 Fehler, 0 Lint-Warnungen in 60 Modulen |
| Gegenprobe Typprüfung: 6 absichtlich eingebaute Fehler (Tippfehler, nil, falscher Typ) | alle 6 gefunden |
| Unit-Tests mit Lune: `lune run tests/run.luau` (57 Tests: Fangchancen aller 4 Kombinationen, Würfeln, Schnurspannung, Fangversuch inkl. „max. ein Pet“, Inventar/Plätze/Einkommen, Spielstand-Bereinigung, Shop-Regeln, Speichern mit Sitzungssperre und Ladefehlern, Eingabeprüfung, Ratenbegrenzung) | 57/57 bestanden |
| Gegenprobe Tests: 5 absichtlich eingebaute Logikfehler | alle 5 erkannt |
| Welt-Builder (Korallenbucht, Hafen, Heimatinsel), Pet- und Angelmodelle, Funktionspunkte in Lune mit echten Roblox-Instanzen ausgeführt; Draufsicht gerendert (Steg, Felszunge, Spawn, Theke, Pet-Plätze an der richtigen Stelle und begehbar) | ok |
| Selene (Lint) und StyLua (Format) | 0 Befunde |

### In Studio noch offen

Roblox Studio war hier nicht verfügbar. Diese Punkte bitte einmal in Studio durchspielen:

- [ ] Erfolgreicher Fang an Steg und Felszunge (Banner, Pet erscheint auf der Heimatinsel)
- [ ] Fehlgeschlagener Fang: Schnur reißt / Pet entwischt / Platz verlassen bricht ab
- [ ] Rückkehr zur Heimatinsel über Banner und Reisemenü, Rückweg zur Korallenbucht
- [ ] Erste Münzauszahlung nach 10 s (HUD und „+N“ über dem Pet), auch während man angelt
- [ ] Kauf der Korallen-Angel (zu wenig Münzen → Hinweis; mit 15 Münzen → Kauf, Angel ausgerüstet, Chancen im Shop steigen)
- [ ] Zwei Spieler: Test → Clients und Server → 2 Spieler. Jeder hat eine eigene Insel, sieht dort nur die eigenen Pets
- [ ] Speichern: mit API-Zugriff Münzen/Pets/Plätze/Angel nach Neustart wieder da
- [ ] Touch-Bedienung im Geräte-Emulator (HALTEN-Knopf, Menüs auf kleinem Bildschirm)

## Wo ändere ich was?

| Was | Datei |
|---|---|
| Fangchancen: Pet-Liste und Gewichte je Zone, Zonen-Multiplikator | `src/shared/Config/ZoneConfig.luau` |
| Angel-Multiplikator, neue Angeln | `src/shared/Config/ToolConfig.luau` |
| Welche Seltenheit vom Multiplikator profitiert (`boostedByMultipliers`) | `src/shared/Config/RarityConfig.luau` |
| Pets: Name, Seltenheit, Münzen pro 10 s, Bewegung | `src/shared/Config/PetConfig.luau` |
| Auszahlungsintervall, Startmünzen | `src/shared/Config/EconomyConfig.luau` |
| Preise und Shop-Artikel | `src/shared/Config/ShopConfig.luau` |
| Wartezeit bis zum Biss, Schnurspannung (grüner Bereich, Tempo, Zeitlimit) | `src/shared/Config/FishingConfig.luau` (pro Zone überschreibbar) |
| Orte, Spawn, Angelplätze, Ladentheke, Pet-Plätze | `src/shared/Config/WorldLayout.luau` |
| Reiseziele im Menü | `src/shared/Config/TravelConfig.luau` |

Chance eines Pets = neues Gewicht / Summe aller Gewichte. Nur seltene und epische Gewichte werden
mit Zonen- und Angel-Multiplikator malgenommen. Der Server würfelt; der Shop zeigt die Chancen vorher an.

## Blender-Modelle einbauen

Funktionspunkte (Spawn, Angelplätze, Theke, Pet-Plätze) stehen in `WorldLayout.luau`, nicht in den
Modellen. Ein Modell lässt sich deshalb tauschen, ohne Code zu ändern:

1. In Blender modellieren, als FBX exportieren, in Studio mit dem 3D-Importer importieren.
2. Das Modell benennen und unter `ServerStorage/Assets/<Ordner>/<Name>` ablegen
   (oder als `.rbxm` in `assets/<Ordner>/` speichern, Rojo synchronisiert es):
   - `Locations/CoralBay`, `Locations/Harbor`, `Locations/HomeIsland` – Pivot = Inselmitte auf Wasserhöhe
   - `Pets/BubbleCrab`, `Pets/CoralRay`, `Pets/CrownOctopus` – Pivot unten mittig, Blick nach −Z
   - `Rods/BasicRod`, `Rods/BetterRod` – Tool mit Part `Handle`, optional Attachment `RodTip`
3. In `WorldLayout.luau` `showDebugPoints = true` setzen, Play drücken und die Punkte an das neue Modell anpassen.

Fehlt ein Modell, baut der Server automatisch den Platzhalter. Details: `assets/README.md`.

## Später erweitern

- **Pilzwald mit Fangbogen:** Zone in `ZoneConfig` (eigene Pet-Liste, Gewichte, Multiplikator, `catchMethod`),
  Ort in `WorldLayout`, Ziel in `TravelConfig`, Pets in `PetConfig`. Neue Fangart als `CatchMethod` in
  `src/shared/Types.luau` plus Werkzeug in `ToolConfig`; der Server lehnt Werkzeuge mit falscher Fangart schon ab.
- **Kristallklippen mit Fangblasen-Blaster:** gleiches Muster.
- **Handel:** jedes gefangene Pet hat bereits eine eigene ID (`P1`, `P2`, …).

## Projektstruktur

```
src/shared/   → ReplicatedStorage.Shared       Config, Typen, Netzwerkliste (Net), reine Logik
src/server/   → ServerScriptService.Server     Systems (Spielstand, Angeln, Shop, Reisen, Inseln, Münzen),
                                               Logic (testbar), World (Platzhalter-Welt)
src/client/   → StarterPlayerScripts.Client    Controllers (HUD, Angeln, Menüs, Pet-Animation), UI-Bausteine
assets/       → ServerStorage.Assets           eigene Modelle
tests/                                         Lune-Unit-Tests (nicht im Spiel)
```

Der Server entscheidet alles, was zählt: Fangversuch (Zone, Abstand, ausgerüstete Angel, laufender
Versuch, Schnurspannung), gefangenes Pet, Münzen, Käufe (Preis, Kontostand, schon gekauft, Nähe zur Theke)
und Reiseziele. Der Client schickt nur Eingaben und zeigt an. Jeder Fangversuch vergibt höchstens ein Pet.
Lädt ein Spielstand nicht, spielt man mit Sitzungsdaten und es wird nie gespeichert – vorhandene Daten
werden so nicht überschrieben.

Weitere Befehle: `lune run tests/run.luau` (Tests), `stylua src tests` (Format),
`selene src` (Lint; braucht einmalig Internet für die Roblox-Standardbibliothek).
