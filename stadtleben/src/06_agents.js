// ===== Verkehr: Wegfindung, Fahrzeuge, Passanten =====
const PF = { g: null, came: null, stamp: null, closed: null, cur: 0, heap: new Heap() };
function pfInit() {
  if (!PF.g || PF.g.length !== NT) { PF.g = new Float32Array(NT); PF.came = new Int32Array(NT); PF.stamp = new Int32Array(NT); PF.closed = new Int32Array(NT); PF.cur = 0; }
}
// A* auf Straßen- oder Gleisnetz
function findPath(start, goal, kind) {
  pfInit();
  if (start < 0 || goal < 0) return null;
  const arr = kind === 'rail' ? T.rail : T.road;
  if (!arr[start] || !arr[goal]) return null;
  if (start === goal) return [start];
  const st = ++PF.cur, heap = PF.heap; heap.clear();
  const gx = goal % W, gy = (goal / W) | 0, minC = kind === 'rail' ? 1 : 0.7;
  PF.g[start] = 0; PF.stamp[start] = st; PF.came[start] = -1;
  heap.push(0, start);
  let iter = 0;
  while (heap.size) {
    const u = heap.pop();
    if (u === goal) break;
    if (PF.closed[u] === st) continue;
    PF.closed[u] = st;
    if (++iter > NT * 2) return null;
    const ux = u % W, uy = (u / W) | 0, gu = PF.g[u];
    for (let d = 0; d < 4; d++) {
      const nx = ux + DIRS[d][0], ny = uy + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const v = ny * W + nx;
      if (!arr[v] || PF.closed[v] === st) continue;
      const c = kind === 'rail' ? 1 : (arr[v] === 2 ? 0.7 : 1) + Math.min(1, T.traffic[v]) * 0.6;
      const ng = gu + c;
      if (PF.stamp[v] !== st || ng < PF.g[v]) { PF.stamp[v] = st; PF.g[v] = ng; PF.came[v] = u; heap.push(ng + (Math.abs(nx - gx) + Math.abs(ny - gy)) * minC, v); }
    }
  }
  if (PF.stamp[goal] !== st) return null;
  const path = [];
  let c = goal, guard = 0;
  while (c !== -1 && guard++ < NT) { path.push(c); if (c === start) break; c = PF.came[c]; }
  path.reverse();
  return path[0] === start ? path : null;
}
// Nächstes Ziel per Dijkstra (z. B. Feuerwache mit freiem Fahrzeug)
function findNearest(start, isGoal, kind = 'road', maxCost = 1e9) {
  pfInit();
  const arr = kind === 'rail' ? T.rail : T.road;
  if (start < 0 || !arr[start]) return null;
  const st = ++PF.cur, heap = PF.heap; heap.clear();
  PF.g[start] = 0; PF.stamp[start] = st; PF.came[start] = -1; heap.push(0, start);
  let found = -1;
  while (heap.size) {
    const u = heap.pop();
    if (PF.closed[u] === st) continue;
    PF.closed[u] = st;
    if (isGoal(u)) { found = u; break; }
    if (PF.g[u] > maxCost) break;
    const ux = u % W, uy = (u / W) | 0, gu = PF.g[u];
    for (let d = 0; d < 4; d++) {
      const nx = ux + DIRS[d][0], ny = uy + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const v = ny * W + nx;
      if (!arr[v] || PF.closed[v] === st) continue;
      const ng = gu + 1;
      if (PF.stamp[v] !== st || ng < PF.g[v]) { PF.stamp[v] = st; PF.g[v] = ng; PF.came[v] = u; heap.push(ng, v); }
    }
  }
  if (found < 0) return null;
  const path = [];
  let c = found, guard = 0;
  while (c !== -1 && guard++ < NT) { path.push(c); if (c === start) break; c = PF.came[c]; }
  return path; // vom Ziel zum Start
}

// Polyline mit Spurversatz (Rechtsverkehr) aus Kachelpfad
function makeRoute(tiles, lane) {
  const pts = [];
  const P = (x, z) => { const k = pts.length; if (k >= 2 && Math.abs(pts[k - 2] - x) < 0.01 && Math.abs(pts[k - 1] - z) < 0.01) return; pts.push(x, z); };
  const n = tiles.length;
  if (n === 1) { const c = tiles[0], x = cw(tX(c)), z = cw(tY(c)); pts.push(x, z, x + 0.5, z); }
  else for (let k = 0; k < n; k++) {
    const t = tiles[k], tx = tX(t), ty = tY(t), cx = cw(tx), cz = cw(ty);
    const a = k > 0 ? tiles[k - 1] : -1, b = k < n - 1 ? tiles[k + 1] : -1;
    const dix = a >= 0 ? tx - tX(a) : tX(b) - tx, diz = a >= 0 ? ty - tY(a) : tY(b) - ty;
    const dox = b >= 0 ? tX(b) - tx : dix, doz = b >= 0 ? tY(b) - ty : diz;
    const oix = -diz * lane, oiz = dix * lane, oox = -doz * lane, ooz = dox * lane;
    if (k === 0) { P(cx + oox, cz + ooz); continue; }
    if (k === n - 1) { P(cx + oix, cz + oiz); continue; }
    if (dix === dox && diz === doz) continue;
    const h = TS / 2;
    if (dix === -dox && diz === -doz) {
      P(cx - dix * h * 0.4 + oix, cz - diz * h * 0.4 + oiz);
      P(cx + dix * h * 0.5 + oix * 0.4, cz + diz * h * 0.5 + oiz * 0.4);
      P(cx + dix * h * 0.5 + oox * 0.4, cz + diz * h * 0.5 + ooz * 0.4);
      P(cx - dix * h * 0.4 + oox, cz - diz * h * 0.4 + ooz);
      continue;
    }
    const ex = cx - dix * h + oix, ez = cz - diz * h + oiz, xx = cx + dox * h + oox, xz = cz + doz * h + ooz;
    const qx = cx + oix + oox, qz = cz + oiz + ooz;
    for (let s = 0; s <= 4; s++) { const u = s / 4, a1 = (1 - u) * (1 - u), b1 = 2 * (1 - u) * u, c1 = u * u; P(a1 * ex + b1 * qx + c1 * xx, a1 * ez + b1 * qz + c1 * xz); }
  }
  const cum = [0];
  for (let k = 2; k < pts.length; k += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]));
  return { pts, cum, len: cum[cum.length - 1] };
}
// Position auf einer Route an Strecke s
function routePos(r, s, out, hint) {
  const cum = r.cum, n = cum.length;
  s = clamp(s, 0, r.len);
  let i = hint !== undefined ? clamp(hint, 0, n - 2) : 0;
  if (hint === undefined || cum[i] > s) {
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    i = lo;
  } else while (i < n - 2 && cum[i + 1] < s) i++;
  const s0 = cum[i], s1 = cum[i + 1] === undefined ? s0 : cum[i + 1];
  const t = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
  const p = r.pts;
  const x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[i * 2 + 2] === undefined ? x0 : p[i * 2 + 2], z1 = p[i * 2 + 3] === undefined ? z0 : p[i * 2 + 3];
  out.x = x0 + (x1 - x0) * t; out.z = z0 + (z1 - z0) * t;
  if (Math.abs(x1 - x0) + Math.abs(z1 - z0) > 0.001) out.h = Math.atan2(x1 - x0, z1 - z0);
  out.seg = i;
  return out;
}

const VTYPES = {
  car: { model: 'car', vmax: 12.5, len: 4.2 },
  sport: { model: 'sport', vmax: 14, len: 4.4 },
  pickup: { model: 'pickup', vmax: 12, len: 5 },
  truck: { model: 'truck', vmax: 10.5, len: 6.6 },
  bus: { model: 'bus', vmax: 11, len: 10.8 },
  fire: { model: 'firetruck', vmax: 16, len: 8, siren: [0, 3.15, 3.0] },
  police: { model: 'policecar', vmax: 17, len: 4.2, siren: [0, 1.5, -0.25] },
  amb: { model: 'ambulance', vmax: 16, len: 6, siren: [0, 2.9, 1.9] },
  garbage: { model: 'garbage', vmax: 9.5, len: 6.4 },
  tractor: { model: 'tractor', vmax: 5, len: 3.4 },
};
const CARCOLS = [0xd32f2f, 0x1976d2, 0xfbc02d, 0x388e3c, 0x37474f, 0xf5f5f5, 0xe0e0e0, 0x9e9e9e, 0x5d4037, 0x00838f, 0x6a1b9a, 0xef6c00, 0x263238, 0xfafafa];
const AG = { list: [], peds: [], maxCars: 150, maxPeds: 100, spawnAcc: 0, pedAcc: 0, lists: null, listSize: -1, buckets: null, bnext: null, focus: { x: 0, z: 0 }, tick: 0 };

function typeLists() {
  if (AG.listSize === G.blds.size && AG.lists && !RT.dirty.blist2) return AG.lists;
  const L = { R: [], C: [], I: [], A: [], S: [] };
  for (const b of G.blds.values()) {
    if (b.access < 0 || b.aband) continue;
    if (isGrow(b)) L['_RCIA'[b.zone]].push(b); else L.S.push(b);
  }
  AG.lists = L; AG.listSize = G.blds.size; RT.dirty.blist2 = false;
  return L;
}
function nearFocusPick(list, tries = 4) {
  if (!list.length) return null;
  let best = null, bd = 1e18;
  for (let k = 0; k < tries; k++) {
    const b = list[(Math.random() * list.length) | 0];
    const d = (cw(b.x) - AG.focus.x) ** 2 + (cw(b.y) - AG.focus.z) ** 2;
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function spawnVehicle(type, tiles, opts = {}) {
  const vt = VTYPES[type];
  const lane = opts.lane !== undefined ? opts.lane : (type === 'bus' ? 1.35 : 1.25);
  const route = opts.route || makeRoute(tiles, lane);
  if (route.len < 0.5) return null;
  const v = {
    type, model: opts.model || vt.model, route, tiles, s: 0, seg: 0, v: opts.v0 || 0, vmax: (opts.vmax || vt.vmax) * (0.9 + Math.random() * 0.2),
    len: vt.len, x: route.pts[0], z: route.pts[1], h: 0, col: opts.col !== undefined ? opts.col : pick(CARCOLS), siren: !!opts.siren,
    onArrive: opts.onArrive || null, wait: 0, done: false, id: Math.random(), mission: opts.mission || null, ambient: !!opts.ambient, stuck: 0,
  };
  routePos(route, 0, v);
  AG.list.push(v);
  return v;
}
function trafficSpawn() {
  const S = G.stats;
  if (S.pop < 5) return;
  const L = typeLists();
  if (!L.R.length) return;
  const hr = G.min / 60;
  const rush = (hr > 6.5 && hr < 9.5) || (hr > 15.5 && hr < 19) ? 1.4 : ((hr > 22.5 || hr < 5) ? 0.3 : 1);
  const tShare = clamp((S.riders || 0) / Math.max(1, S.pop * 0.9), 0, 0.6);
  const target = Math.min(AG.maxCars, (S.pop / 7 + S.jobs / 14) * rush * (1 - tShare));
  let amb = 0;
  for (const v of AG.list) if (v.ambient) amb++;
  S.cars = amb;
  if (amb >= target) return;
  const r = Math.random();
  let from, to, type = Math.random() < 0.06 ? pick(['sport', 'pickup']) : 'car', fromTile, toTile;
  if (r < 0.12 && G.entry >= 0 && T.conn[G.entry]) {
    const dst = nearFocusPick(Math.random() < 0.5 ? L.C : L.R) || nearFocusPick(L.R);
    if (!dst) return;
    if (Math.random() < 0.5) { fromTile = G.entry; toTile = dst.access; } else { fromTile = dst.access; toTile = G.entry; }
  } else if (r < 0.24 && L.I.length) {
    type = 'truck';
    from = nearFocusPick(L.I); to = Math.random() < 0.6 && L.C.length ? pick(L.C) : null;
    fromTile = from.access; toTile = to ? to.access : G.entry;
    if (Math.random() < 0.5) [fromTile, toTile] = [toTile, fromTile];
  } else if (r < 0.27 && L.A.length && L.C.length) {
    type = Math.random() < 0.5 ? 'tractor' : 'truck';
    from = nearFocusPick(L.A); to = pick(L.C); fromTile = from.access; toTile = to.access;
  } else {
    from = nearFocusPick(L.R, 5);
    const jobs = L.C.length + L.I.length + L.S.length;
    if (!jobs) return;
    const kk = Math.random() * jobs;
    to = kk < L.C.length ? pick(L.C) : kk < L.C.length + L.I.length ? pick(L.I) : pick(L.S);
    fromTile = from.access; toTile = to.access;
    if ((hr > 14 && hr < 22) && Math.random() < 0.7) [fromTile, toTile] = [toTile, fromTile];
  }
  if (fromTile < 0 || toTile < 0 || fromTile === toTile || !T.conn[fromTile] || !T.conn[toTile]) return;
  const path = findPath(fromTile, toTile, 'road');
  if (!path || path.length < 2) return;
  spawnVehicle(type, path, { ambient: true, col: type === 'truck' ? pick([0xffffff, 0xf2c230, 0x1976d2, 0xd32f2f]) : (type === 'tractor' ? 0xffffff : undefined) });
}

const _vp = { x: 0, z: 0, h: 0, seg: 0 };
function updateVehicles(dt) {
  if (dt <= 0) return;
  const list = AG.list;
  // Eimer je Kachel für Abstandsprüfung
  if (!AG.buckets || AG.buckets.length !== NT) { AG.buckets = new Int32Array(NT).fill(-1); AG.touched = []; }
  const B = AG.buckets;
  for (const t of AG.touched) B[t] = -1;
  AG.touched.length = 0;
  if (!AG.bnext || AG.bnext.length < list.length) AG.bnext = new Int32Array(list.length * 2 + 64);
  for (let k = 0; k < list.length; k++) {
    const v = list[k];
    const tx = clamp(Math.floor(v.x / TS), 0, W - 1), ty = clamp(Math.floor(v.z / TS), 0, H - 1), t = ty * W + tx;
    v.tile = t;
    if (B[t] < 0) AG.touched.push(t);
    AG.bnext[k] = B[t]; B[t] = k;
  }
  const P = PL.active ? PL : null;
  for (let k = 0; k < list.length; k++) {
    const v = list[k];
    if (v.done) continue;
    if (v.custom) { v.custom(v, dt); continue; }
    if (v.parked) continue;
    let target = v.vmax;
    if (v.wait > 0) { v.wait -= dt; target = 0; }
    else if (v.stops) {
      let dist = v.stops[v.nextStop] - v.s;
      if (dist < 0) dist += v.route.len;
      target = Math.min(target, 2 + dist * 0.8);
    }
    const hx = Math.sin(v.h), hz = Math.cos(v.h);
    if (v.ghost > 0) v.ghost -= dt;
    if (!v.siren && target > 0 && !(v.ghost > 0)) {
      // Vorausfahrende
      const tx = v.tile % W, ty = (v.tile / W) | 0;
      const ax = clamp(tx + Math.round(hx), 0, W - 1), az = clamp(ty + Math.round(hz), 0, H - 1);
      for (const t of [v.tile, az * W + ax]) {
        for (let j = B[t]; j >= 0; j = AG.bnext[j]) {
          if (j === k) continue;
          const u = list[j];
          if (u.parked || u.air) continue;
          const dx = u.x - v.x, dz = u.z - v.z, along = dx * hx + dz * hz;
          if (along <= 0 || along > 12) continue;
          const lat = Math.abs(dx * hz - dz * hx);
          if (lat > 1.3) continue;
          if (Math.cos(u.h - v.h) < 0.3) continue;
          const gap = along - (v.len + u.len) / 2;
          target = Math.min(target, Math.max(0, gap - 1.5) * 1.3);
        }
      }
      if (P && !P.inside) {
        const dx = P.x - v.x, dz = P.z - v.z, along = dx * hx + dz * hz;
        if (along > 0 && along < 10 && Math.abs(dx * hz - dz * hx) < 1.6) target = Math.min(target, Math.max(0, along - v.len / 2 - 2) * 1.2);
      }
    }
    v.v += clamp(target - v.v, -12 * dt, 4 * dt);
    if (v.v < 0) v.v = 0;
    const s0 = v.s;
    v.s += v.v * dt;
    if (v.stops && v.wait <= 0) {
      const ns = v.stops[v.nextStop];
      let crossed = false;
      if (v.s >= v.route.len) { if (ns >= s0 || ns <= v.s - v.route.len) crossed = true; }
      else if (ns >= s0 && ns <= v.s) crossed = true;
      if (crossed) {
        v.s = ns; v.v = 0;
        const k = v.nextStop;
        v.nextStop = (v.nextStop + 1) % v.stops.length;
        if (v.onStop) v.onStop(v, k);
      }
    }
    if (v.v < 0.05 && !v.siren && v.wait <= 0) {
      v.stuck += dt;
      if (v.stuck > 6 && !(v.ghost > 0)) { v.ghost = 2.5; v.stuck = 0; }
      if (v.stuck > 25 && v.ambient) v.done = true;
    } else if (v.v > 0.5) v.stuck = 0;
    if (v.s >= v.route.len) {
      if (v.loop) { v.s -= v.route.len; v.seg = 0; }
      else { v.s = v.route.len; routePos(v.route, v.s, _vp, v.seg); v.x = _vp.x; v.z = _vp.z; if (v.onArrive) v.onArrive(v); else v.done = true; continue; }
    }
    routePos(v.route, v.s, _vp, v.seg);
    v.seg = _vp.seg; v.x = _vp.x; v.z = _vp.z;
    v.h = angLerp(v.h, _vp.h, Math.min(1, dt * 10));
    if (T.road[v.tile] && v.v > 0.5) T.traffic[v.tile] = Math.min(2, T.traffic[v.tile] + dt * 0.08);
  }
  // Fertige entfernen, kaputte Strecken prüfen
  AG.tick += dt;
  const check = AG.tick > 1;
  if (check) AG.tick = 0;
  for (let k = list.length - 1; k >= 0; k--) {
    const v = list[k];
    if (!v.done && check && !v.air && v.type !== 'train' && !T.road[v.tile] && !v.offroad) { v.done = true; if (v.onBroken) v.onBroken(v); }
    if (v.done) { list[k] = list[list.length - 1]; list.pop(); }
  }
}
function decayTraffic(dt) {
  const f = Math.exp(-dt * 0.04);
  for (let i = 0; i < NT; i++) if (T.traffic[i] > 0.001) T.traffic[i] *= f;
}

// ---- Fahrzeug-Rendering ----
const _vm = new THREE.Matrix4(), _vq = new THREE.Quaternion(), _vpos = new THREE.Vector3(), _vs = new THREE.Vector3(1, 1, 1), _vcol = new THREE.Color();
const SIREN_ON = new THREE.Color(0.15, 0.4, 1.0), SIREN_ON2 = new THREE.Color(1.0, 0.2, 0.2), SIREN_OFF = new THREE.Color(0.12, 0.12, 0.16);
function sirenPool() {
  return pool('siren', () => new IPool(getModel('siren2').body, new THREE.MeshBasicMaterial({ color: 0xffffff }), { cap: 32 }));
}
function renderVehicles(time) {
  const used = new Set();
  const sp = sirenPool(); sp.begin();
  const all = AG.list;
  const extra = RT.extraVeh || [];
  for (const arr of [all, extra]) for (const v of arr) {
    if (v.hidden) continue;
    const bp = modelPool(v.model, 'b'), wp = getModel(v.model).win ? modelPool(v.model, 'w', { light: true }) : null;
    if (!used.has(bp)) { used.add(bp); bp.begin(); if (wp) { used.add(wp); wp.begin(); } }
    _vpos.set(v.x, v.y || 0, v.z); _vq.setFromAxisAngle(_up, v.h); _vm.compose(_vpos, _vq, _vs);
    if (v.pitch) { _vq.setFromEuler(_e3.set(v.pitch, v.h, 0, 'YXZ')); _vm.compose(_vpos, _vq, _vs); }
    _vcol.setHex(v.col);
    bp.put(_vm, _vcol);
    if (wp) wp.put(_vm, null);
    const sd = VTYPES[v.type] && VTYPES[v.type].siren;
    if (sd && v.siren) {
      const on = Math.floor(time * 6 + v.id * 10) % 2 === 0;
      _vpos.set(sd[0], sd[1], sd[2]).applyQuaternion(_vq).add(_p3.set(v.x, v.y || 0, v.z));
      _vm.compose(_vpos, _vq, _vs);
      sp.put(_vm, on ? SIREN_ON : (v.type === 'amb' ? SIREN_ON2 : SIREN_OFF));
    }
  }
  for (const [k, p] of R3.pools) if (k.startsWith('m:') && VEH_MODELS.has(k.split(':')[1]) && !used.has(p)) { p.begin(); p.end(); }
  for (const p of used) p.end();
  sp.end();
}
const VEH_MODELS = new Set(['car', 'sport', 'pickup', 'truck', 'bus', 'firetruck', 'policecar', 'ambulance', 'garbage', 'tractor', 'loco', 'wagon', 'heli']);

// ---- Passanten ----
const PED_SHIRTS = [0xe53935, 0x1e88e5, 0x43a047, 0xfdd835, 0x8e24aa, 0xfb8c00, 0xeeeeee, 0x263238, 0x00897b, 0xd81b60, 0x6d4c41];
const PED_PANTS = [0x263238, 0x37474f, 0x1a237e, 0x4e342e, 0x546e7a, 0x212121, 0x3e2723];
function spawnPed(near) {
  const fx = Math.floor(AG.focus.x / TS), fz = Math.floor(AG.focus.z / TS);
  let a = -1;
  for (let t = 0; t < 12; t++) {
    const x = clamp(fx + rint(-18, 18), 0, W - 1), y = clamp(fz + rint(-18, 18), 0, H - 1), i = idx(x, y);
    if (T.road[i] && T.conn[i] && T.terrain[i] !== 1) { a = i; break; }
  }
  if (a < 0) return;
  let b = -1;
  for (let t = 0; t < 10; t++) {
    const x = clamp(tX(a) + rint(-9, 9), 0, W - 1), y = clamp(tY(a) + rint(-9, 9), 0, H - 1), i = idx(x, y);
    if (T.road[i] && i !== a) { b = i; break; }
  }
  if (b < 0) return;
  const path = findPath(a, b, 'road');
  if (!path || path.length < 2) return;
  const lane = (Math.random() < 0.5 ? 1 : -1) * (T.road[a] === 2 ? 3.55 : 3.25);
  const route = makeRoute(path, lane);
  AG.peds.push({ route, s: near ? Math.random() * route.len * 0.8 : 0, seg: 0, x: route.pts[0], z: route.pts[1], h: 0,
    spd: 1.2 + Math.random() * 0.6, shirt: pick(PED_SHIRTS), pants: pick(PED_PANTS), skin: pick(SKIN), hair: pick(HAIRC),
    ph: Math.random() * 6, idle: 0, name: personName(), scale: 0.9 + Math.random() * 0.15 });
}
function updatePeds(dt, targetN) {
  const peds = AG.peds;
  AG.pedAcc += dt;
  if (peds.length < targetN && AG.pedAcc > 0.15) { AG.pedAcc = 0; spawnPed(peds.length < targetN * 0.5); }
  for (let k = peds.length - 1; k >= 0; k--) {
    const p = peds[k];
    if (p.talk > 0) { p.talk -= dt; continue; }
    p.s += p.spd * dt;
    p.ph += dt * p.spd * 5.5;
    const far = Math.abs(p.x - AG.focus.x) > 220 || Math.abs(p.z - AG.focus.z) > 220;
    if (p.s >= p.route.len || far || peds.length > targetN + 10) { peds[k] = peds[peds.length - 1]; peds.pop(); continue; }
    routePos(p.route, p.s, _vp, p.seg);
    p.seg = _vp.seg; p.x = _vp.x; p.z = _vp.z; p.h = angLerp(p.h, _vp.h, Math.min(1, dt * 8));
  }
}
const _pc = new THREE.Color();
function renderPeds(extra) {
  const ph = modelPool('p_head', 'b'), pr = modelPool('p_hair', 'b'), pt = modelPool('p_torso', 'b'), pl = modelPool('p_leg', 'b');
  ph.begin(); pr.begin(); pt.begin(); pl.begin();
  const draw = (p) => {
    const sw = Math.sin(p.ph) * 0.5 * (p.moving === false ? 0 : 1);
    const sc = p.scale || 1;
    _vs.set(sc, sc, sc);
    _vpos.set(p.x, Math.abs(Math.cos(p.ph)) * 0.04, p.z); _vq.setFromAxisAngle(_up, p.h); _vm.compose(_vpos, _vq, _vs);
    _pc.setHex(p.skin); ph.put(_vm, _pc);
    _pc.setHex(p.hair); pr.put(_vm, _pc);
    _pc.setHex(p.shirt); pt.put(_vm, _pc);
    _pc.setHex(p.pants);
    for (const side of [-1, 1]) {
      _vpos.set(p.x + Math.cos(p.h) * 0.1 * side * sc, 0.8 * sc, p.z - Math.sin(p.h) * 0.1 * side * sc);
      _vq.setFromEuler(_e3.set(sw * side, p.h, 0, 'YXZ')); _vm.compose(_vpos, _vq, _vs);
      pl.put(_vm, _pc);
    }
  };
  for (const p of AG.peds) draw(p);
  if (extra) for (const p of extra) draw(p);
  _vs.set(1, 1, 1);
  ph.end(); pr.end(); pt.end(); pl.end();
}
