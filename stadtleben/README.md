# Stadtleben

Ein 3D-Stadtbauspiel für Computer und Handy, das komplett im Browser läuft.
Als Bürgermeister:in baust du deine Stadt. Im Lebensmodus lebst du mit deinem eigenen Charakter darin.

## Spielen

`Stadtleben.html` im Browser öffnen (Chrome, Edge, Firefox oder Safari). Eine Internetverbindung ist nötig, weil three.js und die Schrift aus dem Netz geladen werden.

## Was es gibt

**Bürgermeister:in**
- Straßen, Hauptstraßen, Brücken, Stromleitungen, Gleise
- Zonen für Wohnen, Gewerbe, Industrie und Landwirtschaft. Häuser wachsen und steigen in bis zu 5 Stufen bis zum Hochhaus auf.
- Versorgung: Windrad, Kohle-, Solar- und Atomkraftwerk, Wasserpumpe, Wasserturm, Abwasser, Kläranlage, Mülldeponie, Müllverbrennung, Recycling
- Feuerwehr (Wache und Hauptwache mit Löschhubschrauber): Brände breiten sich aus, Löschzüge fahren mit Blaulicht hin
- Polizei (Wache und Präsidium), Arztpraxis, Krankenhaus mit Rettungswagen
- Grundschule, Gymnasium, Universität, Parks, Spielplatz, Freibad, Kino, Stadion, Fernsehturm
- Bus und Bahn: Haltestellen, Busdepot, Bahnhöfe, eigene Linien mit Fahrgästen
- Landwirtschaft: Felder und Bauernhöfe versorgen die Stadt mit Essen, Gewächshaus, Wochenmarkt
- Finanzen: Steuern, Budgets, Kredite, Bürgermeistergehalt. Dazu Statistik, Ansichten (Strom, Kriminalität, Bodenwert …), 7 Ränge vom Weiler bis zur Weltstadt sowie Tag/Nacht und Wetter

**Leben**
- Eigener Charakter mit Editor (Haut, Frisur, Kleidung, Hut, Statur)
- Laufen, Rennen, Hüpfen, Autofahren, Bus und Zug fahren
- Bedürfnisse: Hunger, Energie, Spaß, Hygiene
- Wohnen: im Wohnwagen, zur Miete oder im eigenen Haus. Dort kannst du schlafen, duschen, essen und fernsehen.
- Jobs mit Beförderung, zum Beispiel Verkauf, Fabrik, Landwirtschaft, Büro, Schule, Klinik, Busbetrieb und Rathaus
- Dienst bei Feuerwehr, Polizei oder Rettungsdienst mit echten Einsätzen: Feuer löschen, Diebe fangen, Erste Hilfe leisten. Dafür gibt es auch Einsatzfahrzeuge.
- Gemüse anbauen im Gemeinschaftsgarten oder auf einem gepachteten Feld, dann ernten und verkaufen
- Einkaufen (Bäckerei, Imbiss, Supermarkt, Restaurant, Friseur, Mode …), Autohaus, Kurse und Studium
- Handy mit Apps: Karte, Jobs, Wohnen, Bus & Bahn, Tasche, Bank, Auto, Profil, Stadtfunk und Erfolge

Gespeichert wird automatisch auf dem Gerät. Als Claude-Artifact zusätzlich im eigenen Konto, so geht es am Handy und am PC mit demselben Spielstand weiter. Exportieren und Importieren als Datei ist ebenfalls möglich.

## Steuerung

| | Computer | Handy |
|---|---|---|
| Bauen | Linke Maus ziehen | 1 Finger ziehen |
| Karte bewegen | Linke Maus ziehen (ohne Werkzeug), WASD | 1 Finger (ohne Werkzeug) oder 2 Finger |
| Drehen / Zoomen | Rechte Maus, Q/E, Mausrad | 2 Finger drehen / auseinanderziehen |
| Laufen | WASD, Shift = rennen, Leertaste = hüpfen | Joystick links |
| Aktion | E (halten zum Löschen), 1–6 | Großer gelber Knopf |
| Auto, Handy, Modus | F, P, Tab | Knöpfe rechts |

## Entwickeln

Der Quellcode liegt in `src/` (JavaScript-Module, `style.css`, `body.html`).
`python3 build.py` baut daraus die eine Datei `Stadtleben.html`.
`python3 build.py --artifact PFAD` schreibt zusätzlich eine Variante ohne HTML-Gerüst für Claude-Artifacts.
