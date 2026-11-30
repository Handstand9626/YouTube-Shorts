// ===== Stadtleben – Kern: Konstanten, Hilfsfunktionen, Namenslisten =====
'use strict';
const GAME_VERSION = 1;
const TS = 8;                       // Kachelgröße in Metern
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N, O, S, W
let W = 80, H = 80, NT = W * H;     // Kartengröße (wird pro Spiel gesetzt)
const MIN_PER_SEC = 3;              // Spielminuten pro Echtzeitsekunde bei Tempo 1 (1 Std. = 20 s)
const SPEEDS = [0, 1, 3, 8];
const IS_TOUCH = (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);
const IS_SMALL = Math.min(innerWidth, innerHeight) < 600;

const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = t => t * t * (3 - 2 * t);
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const tX = i => i % W;
const tY = i => (i / W) | 0;
const cw = v => v * TS + TS / 2;    // Kachelkoordinate -> Weltmitte

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = () => Math.random();
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (a, r = rnd) => a[Math.floor(r() * a.length)];
const chance = p => Math.random() < p;

function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), u = sstep(x - xi), v = sstep(y - yi);
  return lerp(lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), u), lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), u), v);
}
function fbm(x, y, s) {
  return vnoise(x, y, s) * 0.55 + vnoise(x * 2.03, y * 2.03, s + 17) * 0.3 + vnoise(x * 4.1, y * 4.1, s + 31) * 0.15;
}

const fmtN = n => Math.round(n).toLocaleString('de-DE');
const fmtE = n => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('de-DE') + ' €';
const fmtP = n => Math.round(n * 100) + ' %';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function angLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}
function timeStr(min) {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.v.length; }
  clear() { this.k.length = 0; this.v.length = 0; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = v.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v;
    const top = v[0];
    const lk = k.pop(), lv = v.pop();
    const n = v.length;
    if (n > 0) {
      let i = 0;
      while (true) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, mk = lk;
        if (l < n && k[l] < mk) { m = l; mk = k[l]; }
        if (r < n && k[r] < mk) { m = r; mk = k[r]; }
        if (m === i) break;
        k[i] = k[m]; v[i] = v[m]; i = m;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

// ---- Namen ----
const STREET_NAMES = ['Hauptstraße', 'Bahnhofstraße', 'Lindenstraße', 'Schulstraße', 'Gartenstraße', 'Dorfstraße', 'Bergstraße',
  'Kirchstraße', 'Waldstraße', 'Ringstraße', 'Rosenweg', 'Mühlenweg', 'Am Markt', 'Feldweg', 'Birkenallee', 'Eichenweg',
  'Goethestraße', 'Schillerstraße', 'Mozartstraße', 'Beethovenweg', 'Sonnenallee', 'Wiesenweg', 'Am Bach', 'Uferstraße',
  'Parkstraße', 'Blumenstraße', 'Ahornweg', 'Kastanienallee', 'Tulpenweg', 'Lerchenweg', 'Amselweg', 'Finkenweg',
  'Industriestraße', 'Hafenstraße', 'Brunnenstraße', 'Schlossallee', 'Apfelweg', 'Kirschweg', 'Weinbergstraße',
  'Sternstraße', 'Turmstraße', 'Brückenstraße', 'Am Anger', 'Talstraße', 'Hohe Straße', 'Neue Straße', 'Alte Landstraße',
  'Fichtenweg', 'Tannenweg', 'Marktplatz', 'Mondweg', 'Regenbogenstraße', 'Kometenweg', 'Drosselgasse', 'Fliederweg',
  'Holunderweg', 'Wiesengrund', 'Am Hang', 'Kanalstraße', 'Ostring', 'Westring', 'Nordallee', 'Südstraße'];
const SURNAMES = ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann',
  'Koch', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann',
  'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Krause', 'Meier', 'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler',
  'Herrmann', 'König', 'Walter', 'Mayer', 'Huber', 'Kaiser', 'Fuchs', 'Peters', 'Lang', 'Scholz', 'Möller', 'Weiß',
  'Jung', 'Hahn', 'Vogel', 'Friedrich', 'Keller', 'Günther', 'Frank', 'Berger', 'Winkler', 'Roth', 'Beck', 'Lorenz',
  'Baumann', 'Franke', 'Albrecht', 'Yılmaz', 'Kaya', 'Nowak', 'Kowalski', 'Rossi', 'Popescu', 'Nguyen', 'Demir',
  'Öztürk', 'Petrov', 'Ivanova', 'Haddad', 'Okafor', 'Santos', 'Jansen'];
const FIRSTNAMES = ['Lena', 'Mia', 'Emma', 'Hannah', 'Sofia', 'Lina', 'Ella', 'Clara', 'Leonie', 'Marie', 'Noah', 'Leon',
  'Paul', 'Ben', 'Finn', 'Elias', 'Felix', 'Jonas', 'Luis', 'Emil', 'Ali', 'Elif', 'Mehmet', 'Zeynep', 'Anna', 'Lukas',
  'Tim', 'Jana', 'Sarah', 'Max', 'Moritz', 'Ida', 'Theo', 'Greta', 'Karl', 'Frieda', 'Oskar', 'Mila', 'Jakob', 'Lotta',
  'Amira', 'Yusuf', 'Nele', 'Malte', 'Ronja', 'Samuel', 'Fatma', 'Henry', 'Matilda', 'Kemal'];
const personName = () => pick(FIRSTNAMES) + ' ' + pick(SURNAMES);
