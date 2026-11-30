// ===== Spieldaten: Zonen, Gebäude, Meilensteine, Läden, Jobs, Pflanzen =====
const ZR = 1, ZC = 2, ZI = 3, ZA = 4;
const ZONES = {
  1: { k: 'R', name: 'Wohngebiet', short: 'Wohnen', col: [86, 200, 104] },
  2: { k: 'C', name: 'Gewerbegebiet', short: 'Gewerbe', col: [66, 150, 245] },
  3: { k: 'I', name: 'Industriegebiet', short: 'Industrie', col: [240, 185, 40] },
  4: { k: 'A', name: 'Landwirtschaft', short: 'Landwirtschaft', col: [176, 120, 60] },
};

// Wachsende Gebäude je Zone und Stufe
const LV = {
  1: [null,
    { cap: 5, pw: 2, wa: 2, gb: 1, models: ['r1a', 'r1b', 'r1c'] },
    { cap: 14, pw: 4, wa: 4, gb: 2, models: ['r2a', 'r2b'] },
    { cap: 34, pw: 9, wa: 8, gb: 4, models: ['r3a', 'r3b'] },
    { cap: 72, pw: 17, wa: 15, gb: 7, models: ['r4a', 'r4b'] },
    { cap: 150, pw: 30, wa: 28, gb: 12, models: ['r5a', 'r5b'] }],
  2: [null,
    { jobs: 6, pw: 4, wa: 2, gb: 2, models: ['c1a', 'c1b'] },
    { jobs: 16, pw: 9, wa: 4, gb: 4, models: ['c2a', 'c2b'] },
    { jobs: 44, pw: 20, wa: 9, gb: 7, models: ['c3a', 'c3b'] }],
  3: [null,
    { jobs: 10, pw: 8, wa: 4, gb: 3, pol: 0.3, models: ['i1a', 'i1b'] },
    { jobs: 26, pw: 16, wa: 8, gb: 5, pol: 0.5, models: ['i2a', 'i2b'] },
    { jobs: 52, pw: 30, wa: 14, gb: 8, pol: 0.75, models: ['i3a', 'i3b'] }],
  4: [null,
    { jobs: 2, pw: 0, wa: 3, gb: 0, food: 28, models: ['field'] },
    { jobs: 8, pw: 2, wa: 2, gb: 1, food: 10, models: ['barn'] }],
};
// maximale Stufe je Meilenstein-Index
const MAXLV = { 1: [2, 2, 3, 4, 5, 5, 5], 2: [1, 2, 2, 3, 3, 3, 3], 3: [1, 2, 2, 3, 3, 3, 3] };
// nötiger Bodenwert je Stufe
const LV_THR = { 1: [0, 0, 0.26, 0.4, 0.54, 0.68], 2: [0, 0, 0.3, 0.52], 3: [0, 0, 0.18, 0.36] };
const TINTS = {
  1: [0xfff3df, 0xffe6c4, 0xf4efe8, 0xe6efff, 0xffe0da, 0xe8f6e0, 0xfff6c2, 0xece4ff, 0xd8eef2, 0xffd9b8],
  2: [0xffffff, 0xe6f0ff, 0xfff0e4, 0xf2f2f2, 0xe4fff4, 0xfff9e0],
  3: [0xd9d4cc, 0xcfd6de, 0xe6ddcc, 0xc9d1c4, 0xe0e0e0],
  4: [0xffffff, 0xfff4e6, 0xf0f0f0],
};

// Platzierbare Gebäude
const BUILD = {
  cityhall: { name: 'Rathaus', cat: 'special', w: 2, h: 2, cost: 0, upkeep: 60, unlock: 0, unique: true, jobs: 20, radius: 12, model: 'cityhall', desc: 'Sitz der Stadtverwaltung. Erhöht den Bodenwert. Hier kannst du dich ins Bürgermeisterbüro setzen.' },
  wind: { name: 'Windrad', cat: 'power', w: 1, h: 1, cost: 2500, upkeep: 55, unlock: 0, power: 55, noRoad: true, model: 'wind', desc: 'Sauberer Strom. Die Leistung hängt vom Wind ab.' },
  coal: { name: 'Kohlekraftwerk', cat: 'power', w: 3, h: 3, cost: 12000, upkeep: 380, unlock: 0, power: 950, pollution: 1.2, prad: 10, jobs: 30, model: 'coal', desc: 'Viel Strom, aber dreckig und laut.' },
  solar: { name: 'Solarpark', cat: 'power', w: 2, h: 2, cost: 9000, upkeep: 140, unlock: 500, power: 280, noRoad: true, model: 'solar', desc: 'Sauberer Strom von der Sonne (Tagesdurchschnitt).' },
  nuclear: { name: 'Atomkraftwerk', cat: 'power', w: 4, h: 4, cost: 65000, upkeep: 1400, unlock: 6000, power: 4800, jobs: 80, model: 'nuclear', desc: 'Riesige Strommengen für eine Metropole.' },
  pump: { name: 'Wasserpumpe', cat: 'water', w: 1, h: 1, cost: 1800, upkeep: 50, unlock: 0, water: 170, needsWater: true, model: 'pump', desc: 'Pumpt Trinkwasser aus Fluss oder See. Muss am Ufer stehen.' },
  watertower: { name: 'Wasserturm', cat: 'water', w: 1, h: 1, cost: 3200, upkeep: 80, unlock: 0, water: 110, model: 'watertower', desc: 'Liefert Wasser aus Grundwasser – überall baubar.' },
  outlet: { name: 'Abwasserrohr', cat: 'water', w: 1, h: 1, cost: 1200, upkeep: 30, unlock: 0, sewage: 220, needsWater: true, pollution: 0.5, prad: 4, model: 'outlet', desc: 'Leitet Abwasser ins Wasser. Billig, aber es stinkt.' },
  sewage: { name: 'Kläranlage', cat: 'water', w: 2, h: 2, cost: 9000, upkeep: 220, unlock: 1200, sewage: 800, model: 'sewage', desc: 'Reinigt viel Abwasser sauber.' },
  landfill: { name: 'Mülldeponie', cat: 'garbage', w: 3, h: 3, cost: 5000, upkeep: 150, unlock: 150, garbage: 240, pollution: 0.5, prad: 6, jobs: 10, vehicles: 3, model: 'landfill', desc: 'Sammelt den Müll der Stadt.' },
  incinerator: { name: 'Müllverbrennung', cat: 'garbage', w: 2, h: 2, cost: 15000, upkeep: 380, unlock: 1200, garbage: 560, power: 120, pollution: 0.7, prad: 7, jobs: 20, vehicles: 4, model: 'incinerator', desc: 'Verbrennt Müll und erzeugt dabei etwas Strom.' },
  recycling: { name: 'Recyclinghof', cat: 'garbage', w: 2, h: 2, cost: 12000, upkeep: 300, unlock: 3000, garbage: 450, jobs: 25, vehicles: 4, model: 'recycling', desc: 'Sauberes Recycling ohne Abgase.' },
  firestation: { name: 'Feuerwache', cat: 'fire', w: 2, h: 2, cost: 5000, upkeep: 200, unlock: 150, radius: 14, vehicles: 3, jobs: 15, model: 'firestation', desc: 'Löscht Brände in der Umgebung. 3 Löschfahrzeuge.' },
  firehq: { name: 'Feuerwehr-Hauptwache', cat: 'fire', w: 3, h: 3, cost: 22000, upkeep: 700, unlock: 1200, radius: 24, vehicles: 7, heli: 1, jobs: 45, model: 'firehq', desc: 'Große Wache: 7 Löschfahrzeuge und ein Löschhubschrauber.' },
  police: { name: 'Polizeiwache', cat: 'police', w: 2, h: 2, cost: 5000, upkeep: 200, unlock: 150, radius: 14, vehicles: 3, jobs: 15, model: 'police', desc: 'Senkt die Kriminalität. 3 Streifenwagen.' },
  policehq: { name: 'Polizeipräsidium', cat: 'police', w: 3, h: 3, cost: 24000, upkeep: 750, unlock: 3000, radius: 26, vehicles: 7, jobs: 50, model: 'policehq', desc: 'Zentrale der Polizei mit 7 Streifenwagen.' },
  clinic: { name: 'Arztpraxis', cat: 'health', w: 2, h: 2, cost: 4000, upkeep: 150, unlock: 150, radius: 11, vehicles: 1, jobs: 10, model: 'clinic', desc: 'Hält die Leute gesund. 1 Rettungswagen.' },
  hospital: { name: 'Krankenhaus', cat: 'health', w: 3, h: 3, cost: 20000, upkeep: 650, unlock: 1200, radius: 26, vehicles: 4, jobs: 60, model: 'hospital', desc: 'Großes Krankenhaus mit Hubschrauberlandeplatz.' },
  school: { name: 'Grundschule', cat: 'edu', w: 2, h: 2, cost: 6000, upkeep: 250, unlock: 500, radius: 13, jobs: 15, model: 'school', desc: 'Bildung für Kinder. Macht die Stadt klüger.' },
  highschool: { name: 'Gymnasium', cat: 'edu', w: 3, h: 3, cost: 15000, upkeep: 450, unlock: 1200, radius: 20, jobs: 30, model: 'highschool', desc: 'Höhere Bildung für bessere Jobs.' },
  university: { name: 'Universität', cat: 'edu', w: 4, h: 4, cost: 45000, upkeep: 1000, unlock: 3000, radius: 32, jobs: 80, model: 'university', desc: 'Forschung und Studium. Hier kannst du studieren.' },
  park: { name: 'Kleiner Park', cat: 'park', w: 1, h: 1, cost: 300, upkeep: 10, unlock: 0, radius: 5, walk: true, noRoad: true, model: 'park', desc: 'Grün macht glücklich.' },
  garden: { name: 'Gemeinschaftsgarten', cat: 'park', w: 1, h: 1, cost: 400, upkeep: 10, unlock: 0, radius: 4, walk: true, food: 8, noRoad: true, model: 'garden', desc: 'Hier kann jede:r Gemüse anbauen – auch du!' },
  playground: { name: 'Spielplatz', cat: 'park', w: 1, h: 1, cost: 500, upkeep: 15, unlock: 150, radius: 5, walk: true, noRoad: true, model: 'playground', desc: 'Rutsche, Schaukel, Sandkasten.' },
  plaza: { name: 'Brunnenplatz', cat: 'park', w: 1, h: 1, cost: 900, upkeep: 20, unlock: 500, radius: 6, walk: true, noRoad: true, model: 'plaza', desc: 'Ein schöner Platz mit Brunnen.' },
  bigpark: { name: 'Stadtpark', cat: 'park', w: 2, h: 2, cost: 2800, upkeep: 60, unlock: 500, radius: 9, walk: true, noRoad: true, model: 'bigpark', desc: 'Großer Park mit Teich.' },
  pool: { name: 'Freibad', cat: 'park', w: 2, h: 2, cost: 9000, upkeep: 250, unlock: 1200, radius: 11, jobs: 8, model: 'pool', desc: 'Schwimmen macht Spaß und sauber.' },
  cinema: { name: 'Kino', cat: 'park', w: 2, h: 2, cost: 8000, upkeep: 150, unlock: 1200, radius: 10, jobs: 10, model: 'cinema', desc: 'Filme schauen am Abend.' },
  stadium: { name: 'Stadion', cat: 'park', w: 4, h: 4, cost: 38000, upkeep: 600, unlock: 3000, radius: 30, jobs: 40, model: 'stadium', desc: 'Fußball vor tausenden Fans.' },
  tvtower: { name: 'Fernsehturm', cat: 'park', w: 2, h: 2, cost: 80000, upkeep: 300, unlock: 12000, radius: 40, unique: true, model: 'tvtower', desc: 'Das Wahrzeichen deiner Weltstadt.' },
  market: { name: 'Wochenmarkt', cat: 'special', w: 2, h: 2, cost: 3000, upkeep: 50, unlock: 150, radius: 8, jobs: 8, walk: true, model: 'market', desc: 'Frisches Obst und Gemüse. Hier kannst du deine Ernte verkaufen.' },
  greenhouse: { name: 'Gewächshaus', cat: 'special', w: 2, h: 2, cost: 7000, upkeep: 120, unlock: 500, food: 70, jobs: 10, model: 'greenhouse', desc: 'Baut das ganze Jahr Essen an.' },
  cardealer: { name: 'Autohaus', cat: 'special', w: 2, h: 2, cost: 6000, upkeep: 0, unlock: 300, jobs: 8, model: 'cardealer', desc: 'Hier kann dein Charakter ein Auto kaufen.' },
  busdepot: { name: 'Busdepot', cat: 'transit', w: 2, h: 2, cost: 4000, upkeep: 100, unlock: 150, buses: 12, jobs: 12, model: 'busdepot', desc: 'Nötig für Buslinien. Platz für 12 Busse.' },
  busstop: { name: 'Bushaltestelle', cat: 'transit', w: 1, h: 1, cost: 120, upkeep: 4, unlock: 150, onRoad: true, model: 'busstop', desc: 'Auf eine Straße setzen.' },
  station: { name: 'Bahnhof', cat: 'transit', w: 1, h: 1, cost: 3500, upkeep: 80, unlock: 1200, onRail: true, model: 'station', desc: 'Auf ein gerades Gleis setzen.' },
  camper: { name: 'Wohnwagen', cat: 'home', w: 1, h: 1, cost: 0, upkeep: 0, unlock: 99999999, walk: false, noRoad: true, model: 'camper', desc: 'Dein erstes Zuhause.' },
};
const SERVICE_CAT = { power: 'Strom', water: 'Wasser', garbage: 'Müll', fire: 'Feuerwehr', police: 'Polizei', health: 'Gesundheit', edu: 'Bildung', park: 'Freizeit', transit: 'ÖPNV', special: 'Verwaltung' };

const TOOLDEF = {
  road: { name: 'Straße', kind: 'line', cost: 12, unlock: 0, desc: 'Ziehen zum Bauen. Über Wasser entsteht eine Brücke.' },
  bigroad: { name: 'Hauptstraße', kind: 'line', cost: 30, unlock: 500, desc: 'Vierspurig – schneller und mehr Platz.' },
  rail: { name: 'Gleis', kind: 'line', cost: 30, unlock: 1200, desc: 'Für Züge. Darf Straßen kreuzen.' },
  pline: { name: 'Stromleitung', kind: 'line', cost: 6, unlock: 0, desc: 'Verbindet Kraftwerke. Straßen leiten Strom automatisch.' },
  bulldoze: { name: 'Abreißen', kind: 'rect', cost: 0, unlock: 0, desc: 'Antippen oder Fläche ziehen.' },
  zoneR: { name: 'Wohngebiet', kind: 'rect', zone: 1, cost: 0, unlock: 0, desc: 'Hier ziehen Menschen ein.' },
  zoneC: { name: 'Gewerbe', kind: 'rect', zone: 2, cost: 0, unlock: 0, desc: 'Läden, Restaurants und Büros.' },
  zoneI: { name: 'Industrie', kind: 'rect', zone: 3, cost: 0, unlock: 0, desc: 'Fabriken und Werkstätten – viele Jobs, etwas Dreck.' },
  zoneA: { name: 'Landwirtschaft', kind: 'rect', zone: 4, cost: 0, unlock: 0, desc: 'Felder und Höfe bauen Essen an.' },
  dezone: { name: 'Zone entfernen', kind: 'rect', cost: 0, unlock: 0, desc: 'Entfernt Zonen und die Häuser darauf.' },
  tree: { name: 'Bäume pflanzen', kind: 'paint', cost: 15, unlock: 0, desc: 'Bäume senken Lärm und Dreck.' },
  busline: { name: 'Neue Buslinie', kind: 'stops', unlock: 150, desc: 'Haltestellen der Reihe nach antippen.' },
  trainline: { name: 'Neue Zuglinie', kind: 'stops', unlock: 1200, desc: 'Bahnhöfe der Reihe nach antippen.' },
};

const CATS = [
  { id: 'roads', name: 'Straßen', icon: 'road', items: ['t:road', 't:bigroad', 't:rail', 't:pline', 't:bulldoze'] },
  { id: 'zones', name: 'Zonen', icon: 'zone', items: ['t:zoneR', 't:zoneC', 't:zoneI', 't:zoneA', 't:dezone'] },
  { id: 'util', name: 'Versorgung', icon: 'power', items: ['wind', 'coal', 'solar', 'nuclear', 'pump', 'watertower', 'outlet', 'sewage', 'landfill', 'incinerator', 'recycling'] },
  { id: 'safety', name: 'Sicherheit', icon: 'fire', items: ['firestation', 'firehq', 'police', 'policehq', 'clinic', 'hospital'] },
  { id: 'edu', name: 'Bildung', icon: 'edu', items: ['school', 'highschool', 'university'] },
  { id: 'transit', name: 'Bus & Bahn', icon: 'bus', items: ['busdepot', 'busstop', 't:busline', 'station', 't:trainline', 'p:lines'] },
  { id: 'leisure', name: 'Freizeit', icon: 'tree', items: ['park', 'garden', 'playground', 'plaza', 'bigpark', 'pool', 'cinema', 'stadium', 'tvtower', 't:tree'] },
  { id: 'special', name: 'Besonderes', icon: 'star', items: ['cityhall', 'market', 'greenhouse', 'cardealer'] },
];

const OVERLAYS = [
  { k: 'none', name: 'Normal' }, { k: 'power', name: 'Strom' }, { k: 'water', name: 'Wasser' },
  { k: 'fire', name: 'Feuerwehr' }, { k: 'police', name: 'Polizei' }, { k: 'crime', name: 'Kriminalität' },
  { k: 'health', name: 'Gesundheit' }, { k: 'edu', name: 'Bildung' }, { k: 'park', name: 'Freizeit' },
  { k: 'lv', name: 'Bodenwert' }, { k: 'pol', name: 'Verschmutzung' }, { k: 'traffic', name: 'Verkehr' },
  { k: 'happy', name: 'Zufriedenheit' }, { k: 'transit', name: 'Bus & Bahn' },
];

const MILESTONES = [
  { pop: 0, name: 'Weiler', reward: 0 },
  { pop: 150, name: 'Dorf', reward: 8000 },
  { pop: 500, name: 'Kleinstadt', reward: 15000 },
  { pop: 1200, name: 'Stadt', reward: 25000 },
  { pop: 3000, name: 'Großstadt', reward: 40000 },
  { pop: 6000, name: 'Metropole', reward: 60000 },
  { pop: 12000, name: 'Weltstadt', reward: 100000 },
];

// ---- Leben: Gegenstände, Läden, Jobs ----
const ITEMS = {
  broetchen: { n: 'Brötchen', i: '🥐', p: 2, hunger: 12 },
  brezel: { n: 'Brezel', i: '🥨', p: 2, hunger: 12 },
  kuchen: { n: 'Kuchen', i: '🍰', p: 4, hunger: 15, fun: 6 },
  kaffee: { n: 'Kaffee', i: '☕', p: 3, energy: 18 },
  cappuccino: { n: 'Cappuccino', i: '☕', p: 4, energy: 20, fun: 3 },
  eis: { n: 'Eis', i: '🍦', p: 3, hunger: 5, fun: 12 },
  limo: { n: 'Limonade', i: '🥤', p: 2, energy: 6, fun: 4 },
  schokolade: { n: 'Schokolade', i: '🍫', p: 2, hunger: 6, fun: 6 },
  apfel: { n: 'Apfel', i: '🍎', p: 1, hunger: 7 },
  banane: { n: 'Banane', i: '🍌', p: 1, hunger: 8, energy: 3 },
  brot: { n: 'Brot', i: '🍞', p: 3, hunger: 20 },
  milch: { n: 'Milch', i: '🥛', p: 2, hunger: 8, energy: 4 },
  kaese: { n: 'Käse', i: '🧀', p: 4, hunger: 15 },
  nudeln: { n: 'Nudeln (kochen)', i: '🍝', p: 4, hunger: 25, cook: 45 },
  fertig: { n: 'Fertiggericht', i: '🍱', p: 6, hunger: 35 },
  currywurst: { n: 'Currywurst', i: '🌭', p: 6, hunger: 40, fun: 4 },
  doener: { n: 'Döner', i: '🥙', p: 7, hunger: 50 },
  pommes: { n: 'Pommes', i: '🍟', p: 4, hunger: 25, fun: 3 },
  pizza: { n: 'Pizza', i: '🍕', p: 10, hunger: 60, fun: 6 },
  pasta: { n: 'Pasta', i: '🍝', p: 11, hunger: 60, fun: 4 },
  schnitzel: { n: 'Schnitzel', i: '🍖', p: 14, hunger: 70, fun: 5 },
  salatteller: { n: 'Salatteller', i: '🥗', p: 9, hunger: 40, energy: 5 },
  zeitung: { n: 'Zeitung', i: '📰', p: 2, fun: 6 },
  blumen: { n: 'Blumenstrauß', i: '💐', p: 8, fun: 12 },
  feuerloescher: { n: 'Feuerlöscher', i: '🧯', p: 60, tool: true, desc: 'Damit kannst du kleine Brände selbst löschen.' },
  seife: { n: 'Duschgel', i: '🧴', p: 3, hygiene: 35 },
};
const CROPS = {
  radieschen: { n: 'Radieschen', i: '🌱', seed: 4, hours: 10, yield: [6, 9], price: 3, hunger: 6, col: 0xd64560 },
  salat: { n: 'Salat', i: '🥬', seed: 5, hours: 14, yield: [4, 6], price: 5, hunger: 8, col: 0x8fd16a },
  karotte: { n: 'Karotten', i: '🥕', seed: 5, hours: 20, yield: [6, 10], price: 3, hunger: 7, col: 0xf08a24 },
  kartoffel: { n: 'Kartoffeln', i: '🥔', seed: 6, hours: 26, yield: [10, 16], price: 3, hunger: 10, col: 0x9a7a40 },
  tomate: { n: 'Tomaten', i: '🍅', seed: 8, hours: 30, yield: [8, 12], price: 5, hunger: 6, col: 0xe53935 },
  erdbeere: { n: 'Erdbeeren', i: '🍓', seed: 10, hours: 36, yield: [8, 14], price: 7, hunger: 5, fun: 3, col: 0xff4d6d },
  kuerbis: { n: 'Kürbis', i: '🎃', seed: 12, hours: 44, yield: [3, 5], price: 18, hunger: 20, col: 0xff9800 },
};
for (const k in CROPS) ITEMS['seed_' + k] = { n: CROPS[k].n + '-Saat', i: '🌰', p: CROPS[k].seed, seed: k };
for (const k in CROPS) ITEMS['crop_' + k] = { n: CROPS[k].n, i: CROPS[k].i, p: CROPS[k].price, hunger: CROPS[k].hunger, fun: CROPS[k].fun || 0, crop: k };
const SEED_ITEMS = Object.keys(CROPS).map(k => 'seed_' + k);
const FIELD_CROPS = [
  { n: 'Weizen', col: 0xe3c35a }, { n: 'Mais', col: 0x86b84a }, { n: 'Raps', col: 0xf2df3c }, { n: 'Kartoffeln', col: 0x5f9440 },
  { n: 'Kohl', col: 0x74b56e }, { n: 'Sonnenblumen', col: 0xf2b705 }, { n: 'Erdbeeren', col: 0xd94b4b }, { n: 'Salat', col: 0x9bd46f },
];

const SHOPS = {
  baeckerei: { n: 'Bäckerei', lvl: 1, items: ['broetchen', 'brezel', 'brot', 'kuchen', 'kaffee'], names: ['Bäckerei {S}', 'Backstube {S}', 'Bäckerei Sonnenschein', 'Brotzeit'] },
  kiosk: { n: 'Kiosk', lvl: 1, items: ['eis', 'limo', 'schokolade', 'zeitung', 'apfel', 'banane', 'seife'], names: ['Kiosk am Eck', 'Kiosk {S}', 'Späti'] },
  imbiss: { n: 'Imbiss', lvl: 1, eat: true, items: ['currywurst', 'doener', 'pommes', 'limo'], names: ['Imbiss {S}', 'Döner-Palast', 'Curry-Eck', 'Grillstube'] },
  cafe: { n: 'Café', lvl: 1, eat: true, items: ['kaffee', 'cappuccino', 'kuchen', 'eis'], names: ['Café {S}', 'Café Glück', 'Kaffeehaus Mokka', 'Eiscafé Venezia'] },
  friseur: { n: 'Friseur', lvl: 1, service: 'hair', names: ['Salon {S}', 'Haarstudio Schnittig', 'Kamm & Schere'] },
  blumen: { n: 'Gartencenter', lvl: 1, items: ['blumen', ...SEED_ITEMS], names: ['Blumen {S}', 'Gärtnerei Grünfink', 'Samen & Mehr'] },
  supermarkt: { n: 'Supermarkt', lvl: 2, items: ['brot', 'apfel', 'banane', 'milch', 'kaese', 'nudeln', 'fertig', 'limo', 'schokolade', 'seife', 'seed_radieschen', 'seed_karotte', 'seed_kartoffel'], names: ['Supermarkt {S}', 'Frischmarkt', 'Kauf-Gut', 'Nahkauf'] },
  restaurant: { n: 'Restaurant', lvl: 2, eat: true, items: ['pizza', 'pasta', 'schnitzel', 'salatteller', 'limo'], names: ['Pizzeria Bella', 'Gasthaus {S}', 'Zur Linde', 'Trattoria Roma'] },
  mode: { n: 'Modegeschäft', lvl: 2, service: 'clothes', names: ['Mode {S}', 'Kleiderkiste', 'Style & Co'] },
  baumarkt: { n: 'Baumarkt', lvl: 2, items: ['feuerloescher', ...SEED_ITEMS], names: ['Baumarkt {S}', 'Heimwerker-Paradies'] },
  fitness: { n: 'Fitnessstudio', lvl: 2, service: 'fitness', names: ['FitFabrik', 'Studio {S}', 'Muskelkater'] },
  kaufhaus: { n: 'Kaufhaus', lvl: 3, items: ['brot', 'kaese', 'nudeln', 'fertig', 'kuchen', 'kaffee', 'blumen', 'feuerloescher', 'seife', ...SEED_ITEMS], names: ['Kaufhaus {S}', 'Galerie Stadtmitte'] },
  buero: { n: 'Büro', lvl: 3, office: true, names: ['{S} & Partner', 'Versicherung {S}', 'Pixelwerk GmbH', 'Stadtwerke Verwaltung', 'Bank {S}'] },
};
const SHOPS_BY_LVL = { 1: [], 2: [], 3: [] };
for (const k in SHOPS) SHOPS_BY_LVL[SHOPS[k].lvl].push(k);

const JOBS = {
  shop: { n: 'Verkauf', titles: ['Verkäufer/in', 'Schichtleiter/in', 'Filialleiter/in'], pay: [90, 130, 180], hours: [9, 17], edu: 0 },
  office: { n: 'Büro', titles: ['Bürokraft', 'Teamleiter/in', 'Abteilungsleiter/in'], pay: [140, 200, 290], hours: [9, 17], edu: 1 },
  factory: { n: 'Fabrik', titles: ['Arbeiter/in', 'Vorarbeiter/in', 'Werksleiter/in'], pay: [110, 150, 210], hours: [6, 14], edu: 0 },
  farm: { n: 'Landwirtschaft', titles: ['Erntehelfer/in', 'Landwirt/in', 'Hofleiter/in'], pay: [95, 135, 185], hours: [6, 14], edu: 0 },
  fire: { n: 'Feuerwehr', titles: ['Feuerwehrmann/-frau', 'Brandmeister/in', 'Wachleiter/in'], pay: [130, 180, 250], duty: true, edu: 0 },
  police: { n: 'Polizei', titles: ['Polizeimeister/in', 'Kommissar/in', 'Hauptkommissar/in'], pay: [130, 180, 250], duty: true, edu: 0 },
  medic: { n: 'Rettungsdienst', titles: ['Sanitäter/in', 'Notfallsanitäter/in', 'Notarzt/-ärztin'], pay: [120, 170, 260], duty: true, edu: 0 },
  teacher: { n: 'Schule', titles: ['Lehrer/in', 'Oberlehrer/in', 'Schulleiter/in'], pay: [150, 190, 240], hours: [8, 14], edu: 1 },
  doctor: { n: 'Klinik', titles: ['Assistenzarzt/-ärztin', 'Facharzt/-ärztin', 'Chefarzt/-ärztin'], pay: [260, 340, 430], hours: [8, 18], edu: 2 },
  driver: { n: 'Busbetrieb', titles: ['Busfahrer/in', 'Disponent/in', 'Betriebsleiter/in'], pay: [110, 140, 175], hours: [6, 14], edu: 0 },
  admin: { n: 'Rathaus', titles: ['Verwaltungsangestellte/r', 'Amtsleiter/in', 'Stadtdirektor/in'], pay: [140, 190, 260], hours: [8, 16], edu: 1 },
};
const EDU_NAMES = ['Keine', 'Ausbildung', 'Studium'];

const CARS = {
  klein: { n: 'Kleinwagen', p: 3500, vmax: 20, acc: 6, model: 'car' },
  kombi: { n: 'Kombi', p: 7500, vmax: 23, acc: 7, model: 'car' },
  pickup: { n: 'Pickup', p: 9500, vmax: 22, acc: 7, model: 'pickup' },
  sport: { n: 'Sportwagen', p: 19000, vmax: 33, acc: 12, model: 'sport' },
};
const CAR_COLORS = [0xd32f2f, 0x1976d2, 0xfbc02d, 0x388e3c, 0x263238, 0xf5f5f5, 0x8e24aa, 0xff7043, 0x00acc1, 0x795548];
const SKIN = [0xf9d7c0, 0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x5c3a21];
const HAIRC = [0x1c1c1c, 0x4a2f1b, 0x8b5a2b, 0xd6b370, 0xe8e0c8, 0xb5452b, 0x5a6e8c, 0xd14b8f];
const HAIRS = ['kurz', 'lang', 'zopf', 'locken', 'glatze', 'irokese', 'dutt'];
const CLOTH = [0xe53935, 0xfb8c00, 0xfdd835, 0x43a047, 0x00897b, 0x1e88e5, 0x3949ab, 0x8e24aa, 0xd81b60, 0x6d4c41, 0x546e7a, 0x212121, 0xfafafa];
const HATS = ['keine', 'cap', 'muetze', 'hut'];
const HAT_NAMES = { keine: 'Keine', cap: 'Cap', muetze: 'Mütze', hut: 'Hut' };
const HAIR_NAMES = { kurz: 'Kurz', lang: 'Lang', zopf: 'Zopf', locken: 'Locken', glatze: 'Glatze', irokese: 'Irokese', dutt: 'Dutt' };

const ACH = [
  { k: 'pop100', n: 'Erste Nachbarn', d: '100 Einwohner', i: '🏘️' },
  { k: 'pop1000', n: 'Richtige Stadt', d: '1.000 Einwohner', i: '🏙️' },
  { k: 'pop5000', n: 'Großstadtflair', d: '5.000 Einwohner', i: '🌆' },
  { k: 'pop10000', n: 'Metropole', d: '10.000 Einwohner', i: '🌃' },
  { k: 'firstjob', n: 'Erster Arbeitstag', d: 'Eine Schicht gearbeitet', i: '💼' },
  { k: 'fire', n: 'Held der Flammen', d: 'Ein Feuer selbst gelöscht', i: '🚒' },
  { k: 'thief', n: 'Auf frischer Tat', d: 'Einen Dieb gefasst', i: '🚓' },
  { k: 'medic', n: 'Lebensretter', d: 'Erste Hilfe geleistet', i: '🚑' },
  { k: 'harvest', n: 'Grüner Daumen', d: 'Erste eigene Ernte', i: '🥕' },
  { k: 'car', n: 'Eigene Räder', d: 'Ein Auto gekauft', i: '🚗' },
  { k: 'house', n: 'Eigenheim', d: 'Ein Haus gekauft', i: '🏡' },
  { k: 'bus', n: 'Öffi-Fan', d: 'Mit Bus oder Bahn gefahren', i: '🚌' },
  { k: 'study', n: 'Abschluss', d: 'Studium abgeschlossen', i: '🎓' },
  { k: 'rich', n: 'Gut betucht', d: '10.000 € auf dem Konto', i: '💰' },
  { k: 'promo', n: 'Karriere', d: 'Befördert worden', i: '📈' },
  { k: 'walk', n: 'Bürgernah', d: 'Als Bürgermeister:in durch die Stadt gelaufen', i: '🚶' },
];

// Zitate der Bürger:innen (Stadtfunk)
const CHATTER = {
  power: ['Schon wieder kein Strom! Mein Kühlschrank taut.', 'Ohne Strom kein WLAN – Bürgermeister:in, bitte!', 'Wir sitzen im Dunkeln. Mehr Kraftwerke!'],
  water: ['Aus dem Hahn kommt kein Wasser mehr.', 'Ich kann nicht mal duschen. Wo bleibt die Wasserpumpe?'],
  sewage: ['Hier stinkt es nach Abwasser.', 'Die Toiletten laufen über! Wir brauchen eine Kläranlage.'],
  garbage: ['Der Müll stapelt sich vor der Tür.', 'Wann kommt endlich die Müllabfuhr?'],
  fire: ['Ich habe Angst vor Bränden – keine Feuerwache in der Nähe.', 'Feuerwehr? Hier? Fehlanzeige.'],
  crime: ['Bei uns wurde eingebrochen. Mehr Polizei bitte!', 'Nachts traue ich mich nicht mehr raus.'],
  health: ['Der nächste Arzt ist so weit weg.', 'Mein Husten wird nicht besser. Gibt es hier eine Praxis?'],
  edu: ['Meine Kinder brauchen eine Schule!', 'Bildung ist wichtig – baut eine Schule.'],
  park: ['Ein Park in der Nähe wäre schön.', 'Mehr Bäume, mehr Grün!'],
  jobs: ['Ich suche seit Wochen Arbeit.', 'Hier gibt es kaum Jobs.'],
  food: ['Das Essen im Laden wird immer teurer.', 'Wir brauchen mehr Bauernhöfe!'],
  traffic: ['Stau, Stau, Stau. Gibt es keinen Bus?', 'Ich stehe jeden Morgen im Stau.'],
  pollution: ['Die Luft ist so dreckig hier.', 'Die Fabrik nebenan qualmt den ganzen Tag.'],
  tax: ['Die Steuern sind viel zu hoch!', 'Bei diesen Steuern ziehe ich bald weg.'],
  happy: ['Ich liebe diese Stadt! ❤️', 'Schöner Tag heute. Danke, Bürgermeister:in!', 'Die neuen Busse sind super.', 'Was für ein tolles Viertel!', 'Frische Brötchen am Morgen – herrlich.'],
};
