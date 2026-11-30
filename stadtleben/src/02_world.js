// ===== Welt: Spielzustand, Karte, Gebäude, Straßennetz =====
let G = null;   // Spielzustand (wird gespeichert)
let T = null;   // Kachel-Arrays

function newTiles() {
  NT = W * H;
  T = {
    terrain: new Uint8Array(NT), road: new Uint8Array(NT), rail: new Uint8Array(NT), pline: new Uint8Array(NT),
    zone: new Uint8Array(NT), bld: new Int32Array(NT).fill(-1), tree: new Uint8Array(NT), street: new Uint16Array(NT),
    stop: new Uint8Array(NT),
    conn: new Uint8Array(NT), rdist: new Uint8Array(NT), pwNet: new Uint8Array(NT), waNet: new Uint8Array(NT),
    fire: new Float32Array(NT), police: new Float32Array(NT), health: new Float32Array(NT), edu: new Float32Array(NT),
    park: new Float32Array(NT), transit: new Float32Array(NT), lv: new Float32Array(NT), pol: new Float32Array(NT),
    noise: new Float32Array(NT), crime: new Float32Array(NT), traffic: new Float32Array(NT), nearWater: new Uint8Array(NT),
  };
}

function newGameState(opts) {
  W = opts.W || 80; H = opts.H || 80; NT = W * H;
  newTiles();
  G = {
    v: GAME_VERSION, name: opts.name || 'Neustadt', seed: opts.seed || ((Math.random() * 1e9) | 0), mapType: opts.mapType || 'fluss',
    W, H, day: 0, min: 7 * 60, speed: 1,
    money: 60000, taxes: { 1: 9, 2: 9, 3: 9, 4: 9 },
    budget: { power: 100, water: 100, garbage: 100, fire: 100, police: 100, health: 100, edu: 100, park: 100, transit: 100 },
    mayorSalary: 0, loans: [], milestone: 0,
    blds: new Map(), nextId: 1, stops: new Map(), lines: [], nextLine: 1, streets: [], entry: -1,
    demand: { 1: 0.9, 2: 0.3, 3: 0.4, 4: 0.5 },
    stats: { pop: 0, workers: 0, jobs: 0, jobsC: 0, jobsI: 0, jobsA: 0, jobsS: 0, unemp: 0, happy: 60, pwProd: 0, pwCons: 0, waProd: 0, waCons: 0, sewCap: 0, sewProd: 0,
      gbCap: 0, gbProd: 0, foodProd: 0, foodCons: 0, income: 0, expense: 0, inc: {}, exp: {}, riders: 0, cars: 0, tourists: 0 },
    hist: [], tut: { step: 0, hidden: false, done: false }, ach: {}, flags: {}, news: [],
    weather: { rain: 0, target: 0, wind: 0.6, next: 600 }, inc: [], nextInc: 1,
    player: newPlayer(),
  };
  RT.dirty = { roads: true, net: true, cov: true, zones: true, trees: true, lv: true, zoneTex: true, lines: true, stops: true };
}
// Laufzeitdaten (nicht gespeichert)
const RT = {
  dirty: {}, acc: { growth: 0, econ: 0, util: 0, cov: 0, events: 0, hour: 0, day: 0 }, zoneFree: { 1: [], 2: [], 3: [], 4: [] },
  growCount: 0, lastDay: -1, mode: 'menu', paused: false, warp: null,
};

// ---- Kartengenerator ----
function genMap() {
  const s = G.seed, type = G.mapType;
  const r = makeRng(s);
  T.terrain.fill(0);
  const setW = (x, y) => { if (inb(x, y) && x >= 14) T.terrain[idx(x, y)] = 1; };
  const blob = (cx, cy, rad, seed) => {
    for (let y = Math.floor(cy - rad - 3); y <= cy + rad + 3; y++) for (let x = Math.floor(cx - rad - 3); x <= cx + rad + 3; x++) {
      const a = Math.atan2(y - cy, x - cx), d = Math.hypot(x - cx, y - cy);
      const rr = rad * (0.75 + 0.5 * vnoise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, seed));
      if (d < rr) setW(x, y);
    }
  };
  if (type === 'fluss') {
    const baseX = W * 0.64;
    for (let y = 0; y < H; y++) {
      const cx = baseX + Math.sin(y * 0.07 + (s % 10)) * 5 + (fbm(y * 0.05, 3.3, s) - 0.5) * 14;
      const half = 1.3 + fbm(y * 0.08, 7.7, s + 1) * 1.7;
      for (let x = 0; x < W; x++) if (Math.abs(x - cx) < half) setW(x, y);
    }
    blob(W * 0.84, H * 0.22, 4 + r() * 2, s + 3);
  } else if (type === 'seen') {
    const n = 4;
    for (let k = 0; k < n; k++) blob(W * (0.35 + r() * 0.55), H * (0.12 + r() * 0.76), 3.5 + r() * 3.5, s + k * 7);
  } else {
    for (let y = 0; y < H; y++) {
      const edge = W * 0.76 + (fbm(y * 0.06, 1.1, s) - 0.5) * 14;
      for (let x = 0; x < W; x++) if (x > edge) setW(x, y);
    }
    blob(W * 0.6, H * 0.15, 3, s + 9);
  }
  computeNearWater();
  // Autobahn von Westen
  const y0 = (H >> 1) + ((s % 9) - 4);
  const sid = newStreet('Autobahnzubringer');
  for (let x = 0; x < 10; x++) { const i = idx(x, y0); T.road[i] = 2; T.street[i] = sid; }
  G.entry = idx(0, y0);
  // Wälder
  for (let i = 0; i < NT; i++) {
    if (T.terrain[i] === 1 || T.road[i]) continue;
    const x = i % W, y = (i / W) | 0;
    if (x < 13 && Math.abs(y - y0) < 4) continue;
    const f = fbm(x * 0.09, y * 0.09, s + 50);
    if (f > 0.56) T.tree[i] = 1 + (f > 0.61 ? 1 : 0) + (f > 0.67 ? 1 : 0);
    else if (r() < 0.015) T.tree[i] = 1;
  }
  RT.dirty.trees = true;
}
function newStreet(name) {
  G.streets.push(name);
  return G.streets.length;
}
function randomStreetName() {
  const used = new Set(G.streets);
  const free = STREET_NAMES.filter(n => !used.has(n));
  if (free.length) return pick(free);
  return pick(STREET_NAMES) + ' ' + (['II', 'III', 'Nord', 'Süd', 'Ost', 'West'][G.streets.length % 6]);
}
function streetOf(i) { const s = T.street[i]; return s ? G.streets[s - 1] : 'Feldweg'; }
function addressOf(b) {
  if (!b) return '';
  const a = b.access >= 0 ? b.access : idx(b.x, b.y);
  return streetOf(a) + ' ' + (1 + (b.id * 7) % 89);
}

// ---- Straßennetz ----
function recomputeRoads() {
  T.conn.fill(0);
  const q = [];
  for (let i = 0; i < NT; i++) {
    if (!T.road[i]) continue;
    const x = i % W, y = (i / W) | 0;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { T.conn[i] = 1; q.push(i); }
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny)) continue;
      const n = ny * W + nx;
      if (T.road[n] && !T.conn[n]) { T.conn[n] = 1; q.push(n); }
    }
  }
  // Abstand zur angebundenen Straße (für Bauzonen)
  T.rdist.fill(9);
  const q2 = [];
  for (let i = 0; i < NT; i++) if (T.conn[i]) { T.rdist[i] = 0; q2.push(i); }
  for (let h = 0; h < q2.length; h++) {
    const i = q2[h], d = T.rdist[i];
    if (d >= 3) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny)) continue;
      const n = ny * W + nx;
      if (T.rdist[n] > d + 1 && !T.road[n] && T.terrain[n] !== 1) { T.rdist[n] = d + 1; q2.push(n); }
    }
  }
  for (const b of G.blds.values()) computeAccess(b);
  RT.dirty.net = true; RT.dirty.lines = true; RT.dirty.cov = true;
}
function frontDir(rot) { return [2, 1, 0, 3][rot & 3]; } // Gebäudedrehung -> DIRS-Index der Vorderseite
function rotForDir(d) { return [2, 1, 0, 3][d]; }
function computeAccess(b) {
  b.access = -1;
  const fd = frontDir(b.rot);
  const cands = [];
  for (let side = 0; side < 4; side++) {
    const d = (fd + side) % 4; // Vorderseite zuerst
    const [dx, dy] = DIRS[d];
    const tiles = [];
    if (dx === 0) { const y = dy < 0 ? b.y - 1 : b.y + b.h; for (let x = b.x; x < b.x + b.w; x++) tiles.push([x, y]); }
    else { const x = dx < 0 ? b.x - 1 : b.x + b.w; for (let y = b.y; y < b.y + b.h; y++) tiles.push([x, y]); }
    for (const [x, y] of tiles) if (inb(x, y) && T.road[idx(x, y)]) cands.push(idx(x, y));
    if (cands.length) break;
  }
  if (!cands.length) {
    // zweite Reihe: Straße in Abstand 2 als Zufahrt nutzen
    let best = -1, bd = 99;
    for (let y = b.y - 2; y < b.y + b.h + 2; y++) for (let x = b.x - 2; x < b.x + b.w + 2; x++) {
      if (!inb(x, y)) continue;
      const i = idx(x, y);
      if (!T.road[i]) continue;
      const d = Math.max(b.x - x, x - (b.x + b.w - 1), 0) + Math.max(b.y - y, y - (b.y + b.h - 1), 0) + (T.conn[i] ? 0 : 0.5);
      if (d < bd) { bd = d; best = i; }
    }
    b.access = best;
    return;
  }
  let best = cands[0];
  for (const c of cands) if (T.conn[c] && !T.conn[best]) best = c;
  b.access = best;
}

// ---- Gebäude ----
function isGrow(b) { return b.key === 'grow'; }
function bdef(b) { return isGrow(b) ? null : BUILD[b.key]; }
function modelKeyOf(b) {
  if (isGrow(b)) { const ms = LV[b.zone][b.lvl].models; return ms[b.mv % ms.length]; }
  return BUILD[b.key].model;
}
function bCenter(b) { return [(b.x + b.w / 2) * TS, (b.y + b.h / 2) * TS]; }
function bDoor(b) { // Weltposition vor der Tür
  const [cx, cz] = bCenter(b), fd = frontDir(b.rot), [dx, dy] = DIRS[fd];
  const ext = (dx !== 0 ? b.w : b.h) * TS / 2;
  return [cx + dx * (ext + 0.8), cz + dy * (ext + 0.8)];
}
function bName(b) {
  if (!b) return '';
  if (b.name) return b.name;
  if (isGrow(b)) {
    if (b.zone === ZR) return (b.lvl <= 1 ? 'Haus ' : 'Wohnhaus ') + addressOf(b);
    if (b.zone === ZC) return b.shop ? b.shopName : 'Geschäft';
    if (b.zone === ZI) return ['Werkstatt', 'Fabrik', 'Werk'][b.lvl - 1] + ' ' + (b.owner || '');
    return b.lvl === 2 ? 'Bauernhof ' + (b.owner || '') : 'Feld (' + FIELD_CROPS[b.crop || 0].n + ')';
  }
  return BUILD[b.key].name;
}
function buildingMatrix(b, out) {
  const [cx, cz] = bCenter(b);
  _p3.set(cx, 0, cz); _q.setFromAxisAngle(_up, b.rot * Math.PI / 2); _s3.set(1, 1, 1);
  return (out || _m4).compose(_p3, _q, _s3);
}
const _tint = new THREE.Color(), _wtint = new THREE.Color();
function addVisual(b) {
  removeVisual(b);
  const mk = modelKeyOf(b);
  const m = buildingMatrix(b, new THREE.Matrix4());
  _tint.setHex(b.tint || 0xffffff);
  _wtint.setRGB(1, 1, 1);
  if (b.aband) { _tint.multiplyScalar(0.55); _wtint.setRGB(0.12, 0.12, 0.12); }
  if (b.burn > 0) { const k = 1 - clamp(b.burn, 0, 1) * 0.75; _tint.multiplyScalar(k); _wtint.multiplyScalar(k); }
  b.parts = addModelInstance(mk, m, _tint, _wtint);
  b.mat = m;
  const meta = getModel(mk).meta;
  if (meta.rotor) {
    const rp = modelPool('rotor', 'b');
    const part = { pool: rp, slot: 0 };
    part.slot = rp.add(m, null, part);
    b.rotor = part; b.rotorAng = Math.random() * 6;
  }
  if (isGrow(b) && b.zone === ZA && b.lvl === 1) addCropVisual(b);
  if (b.key === 'garden') addCropVisual(b);
}
function addCropVisual(b) {
  const cp = modelPool('croprows', 'b');
  const part = { pool: cp, slot: 0 };
  part.slot = cp.add(cropMatrix(b), cropColor(b), part);
  b.cropPart = part;
}
const _cropC = new THREE.Color();
function cropColor(b) {
  if (b.plot && b.plot.crop) {
    const g = plotGrowth(b);
    _cropC.setHex(0x5fae4a).lerp(new THREE.Color(CROPS[b.plot.crop].col), clamp((g - 0.5) * 2, 0, 1));
    if (b.plot.dead) _cropC.setHex(0x7a6a4a);
    return _cropC;
  }
  if (b.key === 'garden') return _cropC.setHex(0x5fae4a);
  const c = FIELD_CROPS[b.crop || 0];
  const g = b.growth || 0;
  _cropC.setHex(0x6fb04a).lerp(new THREE.Color(c.col), clamp((g - 0.45) * 2, 0, 1));
  return _cropC;
}
function cropMatrix(b) {
  const m = new THREE.Matrix4();
  let g = b.plot && b.plot.crop ? plotGrowth(b) : (b.growth || 0);
  if (b.key === 'garden' && !(b.plot && b.plot.crop)) g = 0;
  const hy = 0.05 + g * 1.0;
  const [cx, cz] = bCenter(b);
  if (b.key === 'garden') {
    _p3.set(cx - 2.4 * (b.rot === 0 || b.rot === 3 ? 1 : -1), 0.42, cz + 1.6 * (b.rot === 0 || b.rot === 1 ? 1 : -1));
    _q.setFromAxisAngle(_up, b.rot * Math.PI / 2); _s3.set(0.3, hy * 0.6, 0.28);
  } else {
    _p3.set(cx, 0, cz); _q.setFromAxisAngle(_up, b.rot * Math.PI / 2); _s3.set(1, hy, 1);
  }
  m.compose(_p3, _q, _s3); _s3.set(1, 1, 1);
  return m;
}
function updateCropVisual(b) {
  if (!b.cropPart || b.cropPart.slot < 0) return;
  b.cropPart.pool.setMatrix(b.cropPart.slot, cropMatrix(b));
  b.cropPart.pool.setColor(b.cropPart.slot, cropColor(b));
}
function removeVisual(b) {
  if (b.parts) removeParts(b.parts);
  if (b.rotor) removeParts([b.rotor]);
  if (b.cropPart) removeParts([b.cropPart]);
  b.parts = null; b.rotor = null; b.cropPart = null;
}
function footprint(key, rot) {
  const d = BUILD[key] || { w: 1, h: 1 };
  return (rot & 1) ? [d.h, d.w] : [d.w, d.h];
}
function addBuilding(key, x, y, rot, extra) {
  const id = G.nextId++;
  let w = 1, h = 1;
  if (key !== 'grow') [w, h] = footprint(key, rot);
  const b = Object.assign({
    id, key, x, y, w, h, rot: rot & 3, lvl: 1, mv: 0, tint: 0xffffff, occ: 0, happy: 60,
    pw: 1, wa: 1, sew: 1, garb: 1, noPw: 0, noWa: 0, badT: 0, aband: 0, fire: 0, burn: 0, access: -1, age: 0,
  }, extra || {});
  const def = BUILD[key];
  if (def && def.vehicles) b.vehFree = def.vehicles;
  if (def && def.heli) b.heliFree = def.heli;
  if (def && def.buses) b.busCap = def.buses;
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    const i = idx(xx, yy);
    T.bld[i] = id;
    if (T.tree[i]) { T.tree[i] = 0; RT.dirty.trees = true; }
    if (key !== 'grow') T.zone[i] = 0;
    T.pline[i] = 0;
  }
  G.blds.set(id, b);
  computeAccess(b);
  addVisual(b);
  RT.dirty.net = true; RT.dirty.zones = true; RT.dirty.zoneTex = true;
  if (key !== 'grow') { RT.dirty.cov = true; RT.dirty.lv = true; }
  return b;
}
function removeBuilding(b, why) {
  if (!b || !G.blds.has(b.id)) return;
  removeVisual(b);
  for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
    const i = idx(xx, yy);
    if (T.bld[i] === b.id) T.bld[i] = -1;
  }
  G.blds.delete(b.id);
  onBuildingRemoved(b, why);
  RT.dirty.net = true; RT.dirty.zones = true; RT.dirty.zoneTex = true;
  if (b.key !== 'grow') { RT.dirty.cov = true; RT.dirty.lv = true; }
}
function bAt(i) { const id = T.bld[i]; return id >= 0 ? G.blds.get(id) : null; }

// Freie Kachel in der Nähe finden
function findFreeTile(x0, y0, maxR, ok) {
  for (let r = 0; r <= maxR; r++) {
    for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) {
      if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) !== r || !inb(x, y)) continue;
      const i = idx(x, y);
      if (ok(i, x, y)) return i;
    }
  }
  return -1;
}
const freeLand = i => T.terrain[i] !== 1 && !T.road[i] && !T.rail[i] && T.bld[i] < 0 && !T.zone[i] && !T.pline[i];
function placeCamper(nearX, nearY) {
  const i = findFreeTile(nearX, nearY, 20, (i, x, y) => freeLand(i) && T.rdist[i] <= 2 && T.nearWater[i] === 0);
  const j = i >= 0 ? i : findFreeTile(nearX, nearY, 40, freeLand);
  if (j < 0) return null;
  const x = tX(j), y = tY(j);
  let rot = 0;
  for (let d = 0; d < 4; d++) { const [dx, dy] = DIRS[d]; if (inb(x + dx, y + dy) && T.road[idx(x + dx, y + dy)]) { rot = rotForDir(d); break; } }
  return addBuilding('camper', x, y, rot);
}
