// ===== Bus & Bahn: Haltestellen, Linien, Fahrzeuge, Fahrgäste =====
const LINE_COLS = [0xe53935, 0x1e88e5, 0x43a047, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xfdd835, 0x6d4c41, 0xd81b60, 0x3949ab];
const TR = { rt: new Map(), trains: [], acc: 0 };

function stopName(i, type) {
  const base = streetOf(i);
  let name = type === 2 ? (G.stops.size === 0 || ![...G.stops.values()].some(s => s.type === 2) ? G.name + ' Hbf' : 'Bahnhof ' + base) : base;
  const names = new Set([...G.stops.values()].map(s => s.name));
  if (names.has(name)) { for (const suf of [' Nord', ' Süd', ' Ost', ' West', ' Mitte', ' 2', ' 3', ' 4']) if (!names.has(name + suf)) { name += suf; break; } }
  return name;
}
function addStop(i, type) {
  G.stops.set(i, { type, name: stopName(i, type), waiting: 0, lines: [] });
  T.stop[i] = type;
  rebuildStops(); RT.dirty.cov = true;
}
function removeStop(i) {
  if (!G.stops.has(i)) return;
  G.stops.delete(i); T.stop[i] = 0;
  for (const l of G.lines) if (l.stops.includes(i)) { l.stops = l.stops.filter(s => s !== i); }
  G.lines = G.lines.filter(l => l.stops.length >= 2 || l.editing);
  RT.dirty.lines = true;
  rebuildStops(); RT.dirty.cov = true;
}
function rebuildStops() {
  const bp = modelPool('busstop', 'b'), sp = modelPool('station', 'b');
  bp.clear(); sp.clear();
  for (const [i, s] of G.stops) {
    const arr = s.type === 2 ? T.rail : T.road;
    const [, rot] = SHAPE_OF[maskOf(arr, i)];
    _p3.set(cw(tX(i)), 0.1, cw(tY(i))); _q.setFromAxisAngle(_up, -rot * Math.PI / 2); _m4.compose(_p3, _q, _s3);
    (s.type === 2 ? sp : bp).add(_m4, null, null);
  }
  for (const s of G.stops.values()) s.lines = [];
  for (const l of G.lines) for (const t of l.stops) { const s = G.stops.get(t); if (s && !s.lines.includes(l.id)) s.lines.push(l.id); }
}
function busCapacity() {
  let c = 0;
  for (const b of G.blds.values()) if (b.key === 'busdepot' && !b.aband) c += b.busCap || 12;
  return c;
}
function newLine(type) {
  const n = G.lines.filter(l => l.type === type).length + 1;
  const l = { id: G.nextLine++, type, name: (type === 'bus' ? 'Linie ' : 'S') + n, color: LINE_COLS[(G.nextLine - 2) % LINE_COLS.length], stops: [], vehicles: type === 'bus' ? 2 : 1, broken: false, riders: 0, editing: true };
  G.lines.push(l);
  return l;
}
function deleteLine(l) {
  G.lines = G.lines.filter(x => x !== l);
  RT.dirty.lines = true; rebuildStops(); RT.dirty.cov = true;
}
// Route aus Teilstrecken zusammensetzen
function concatRoutes(rs) {
  const pts = [], cum = [], marks = [];
  for (const r of rs) {
    for (let k = 0; k < r.pts.length; k += 2) {
      const x = r.pts[k], z = r.pts[k + 1], n = pts.length;
      if (n >= 2 && Math.abs(pts[n - 2] - x) < 0.01 && Math.abs(pts[n - 1] - z) < 0.01) { if (k === 0) marks.push(cum[cum.length - 1]); continue; }
      const d = n >= 2 ? Math.hypot(x - pts[n - 2], z - pts[n - 1]) : 0;
      pts.push(x, z); cum.push((cum.length ? cum[cum.length - 1] : 0) + d);
      if (k === 0) marks.push(cum[cum.length - 1]);
    }
  }
  return { pts, cum, len: cum[cum.length - 1], marks };
}
function buildLineRoute(l) {
  const kind = l.type === 'train' ? 'rail' : 'road';
  const segs = [], stopS = [], segTiles = [];
  const n = l.stops.length;
  if (n < 2) return null;
  const pairs = l.type === 'train' ? n - 1 : n;
  let acc = 0;
  for (let k = 0; k < pairs; k++) {
    const a = l.stops[k], b = l.stops[(k + 1) % n];
    const p = findPath(a, b, kind);
    if (!p || p.length < 2) return null;
    const r = makeRoute(p, l.type === 'train' ? 0 : 1.35);
    stopS.push(acc);
    acc += r.len;
    segs.push(r); segTiles.push(p);
  }
  const route = concatRoutes(segs);
  route.stopS = route.marks.slice();
  if (l.type === 'train') route.stopS.push(route.len);
  void acc; void stopS;
  route.tiles = [].concat(...segTiles);
  return route;
}
function syncLines() {
  RT.dirty.lines = false;
  // alte Fahrzeuge entfernen
  for (const v of AG.list) if (v.line) v.done = true;
  if (PL.ride) leaveRide(true);
  TR.trains = [];
  let busBudget = busCapacity();
  for (const l of G.lines) {
    if (l.editing) continue;
    const route = buildLineRoute(l);
    l.broken = !route;
    TR.rt.set(l.id, route);
    if (!route) continue;
    if (l.type === 'bus') {
      const nV = Math.min(l.vehicles, Math.max(0, busBudget));
      busBudget -= nV;
      l.active = nV;
      for (let k = 0; k < nV; k++) {
        const v = spawnVehicle('bus', null, { route, col: l.color, ambient: false, lane: 1.35 });
        if (!v) continue;
        v.line = l; v.loop = true; v.stops = route.stopS; v.s = route.len * k / nV;
        v.nextStop = nextStopIdx(route.stopS, v.s); v.pax = 0; v.cap = 60;
        v.onStop = onBusStop;
        routePos(route, v.s, v);
      }
    } else {
      l.active = route.len > 60 ? l.vehicles : 0;
      for (let k = 0; k < l.active; k++) {
        const tr = { line: l, route, n: 4, cl: 13.5, dir: 1, p: 0, v: 0, dwell: 2 + k * 6, next: 1, pax: 0, cap: 300, id: Math.random() };
        tr.p = Math.min(route.len, (tr.n - 1) * tr.cl + 0.5);
        if (k % 2 === 1) { tr.dir = -1; tr.p = Math.max(0, route.len - (tr.n - 1) * tr.cl - 0.5); tr.next = route.stopS.length - 2; }
        TR.trains.push(tr);
      }
    }
  }
  rebuildStops();
  RT.dirty.cov = true;
}
function nextStopIdx(stopS, s) {
  for (let k = 0; k < stopS.length; k++) if (stopS[k] > s + 0.1) return k;
  return 0;
}
function onBusStop(v, k) {
  const l = v.line, tile = l.stops[k], st = G.stops.get(tile);
  v.wait = 2.2;
  if (st) {
    const off = Math.min(v.pax, Math.ceil(v.pax * (0.3 + Math.random() * 0.4)));
    v.pax -= off;
    const on = Math.min(st.waiting, v.cap - v.pax);
    v.pax += on; st.waiting -= on;
  }
  playerAtVehicleStop(v, l, k);
}
// Züge: Pendelbetrieb
const _tp = { x: 0, z: 0, h: 0, seg: 0 };
function updateTrains(dt) {
  for (const tr of TR.trains) {
    const r = tr.route, stopS = r.stopS;
    if (tr.dwell > 0) { tr.dwell -= dt; continue; }
    const target = stopS[tr.next];
    const dist = Math.abs(target - tr.p);
    const vmax = 24;
    const want = Math.min(vmax, 1.5 + dist * 0.6);
    tr.v += clamp(want - tr.v, -6 * dt, 3 * dt);
    const ds = tr.v * dt * tr.dir;
    if ((tr.dir > 0 && tr.p + ds >= target) || (tr.dir < 0 && tr.p + ds <= target)) {
      tr.p = target; tr.v = 0; tr.dwell = 4;
      const l = tr.line, si = tr.next, tile = l.stops[si], st = G.stops.get(tile);
      if (st) { const off = Math.ceil(tr.pax * 0.4); tr.pax -= off; const on = Math.min(st.waiting, tr.cap - tr.pax); tr.pax += on; st.waiting -= on; }
      playerAtVehicleStop(tr, l, si);
      if (tr.dir > 0 && si >= stopS.length - 1) { tr.dir = -1; tr.p = Math.max(0, r.len - (tr.n - 1) * tr.cl); tr.next = stopS.length - 2; }
      else if (tr.dir < 0 && si <= 0) { tr.dir = 1; tr.p = Math.min(r.len, (tr.n - 1) * tr.cl); tr.next = 1; }
      else tr.next += tr.dir;
      // Endbahnhof: nächsten Halt sicherstellen
      if (tr.dir > 0) { while (tr.next < stopS.length && stopS[tr.next] <= tr.p + 0.1) tr.next++; if (tr.next >= stopS.length) tr.next = stopS.length - 1; }
      else { while (tr.next > 0 && stopS[tr.next] >= tr.p - 0.1) tr.next--; }
    } else tr.p += ds;
    routePos(r, tr.p, _tp);
    tr.x = _tp.x; tr.z = _tp.z;
  }
}
// Zugwagen als Zusatzfahrzeuge für das Rendering
function trainCars(out) {
  for (const tr of TR.trains) {
    const r = tr.route;
    for (let k = 0; k < tr.n; k++) {
      const s = clamp(tr.p - tr.dir * k * tr.cl, 0, r.len);
      routePos(r, s, _tp);
      let h = _tp.h + (tr.dir < 0 ? Math.PI : 0);
      if (k === tr.n - 1) h += Math.PI;
      out.push({ model: k === 0 || k === tr.n - 1 ? 'loco' : 'wagon', x: _tp.x, z: _tp.z, y: 0.15, h, col: k === 0 || k === tr.n - 1 ? 0xffffff : 0xffffff, train: tr });
    }
  }
}
// Fahrgastzahlen
function transitStats() {
  let riders = 0, buses = 0, trains = 0;
  const S = G.stats;
  for (const l of G.lines) {
    if (l.editing || l.broken || !l.active) { l.riders = 0; continue; }
    const seen = new Set();
    let res = 0, jobs = 0;
    for (const t of l.stops) {
      const sx = tX(t), sy = tY(t), R = l.type === 'train' ? 6 : 4;
      for (let y = Math.max(0, sy - R); y <= Math.min(H - 1, sy + R); y++) for (let x = Math.max(0, sx - R); x <= Math.min(W - 1, sx + R); x++) {
        const id = T.bld[idx(x, y)];
        if (id < 0 || seen.has(id)) continue;
        seen.add(id);
        const b = G.blds.get(id);
        if (!b || b.aband) continue;
        if (isGrow(b)) { if (b.zone === ZR) res += b.occ; else jobs += (LV[b.zone][b.lvl].jobs || 0); }
        else jobs += (bdef(b).jobs || 0) + 10;
      }
    }
    const cap = l.active * (l.type === 'bus' ? 240 : 1100);
    const dem = Math.min(res, jobs * 1.6 + res * 0.2) * (l.type === 'bus' ? 0.32 : 0.45) * Math.min(1, l.stops.length / 3);
    l.riders = Math.round(Math.min(cap, dem));
    riders += l.riders;
    if (l.type === 'bus') buses += l.active; else trains += l.active;
    // Wartende an Haltestellen
    for (const t of l.stops) { const st = G.stops.get(t); if (st) st.waiting = Math.min(40, st.waiting + l.riders / l.stops.length / 30); }
  }
  S.riders = riders; S.busCount = buses; S.trainCount = trains;
  // Touristen über Sehenswürdigkeiten und Bahn
  let tour = 0;
  for (const b of G.blds.values()) { if (b.key === 'stadium') tour += 60; if (b.key === 'tvtower') tour += 200; if (b.key === 'university') tour += 30; if (b.key === 'pool' || b.key === 'cinema') tour += 10; }
  tour *= trains > 0 ? 1.5 : 1;
  S.tourists = Math.min(tour, S.pop * 0.3);
}
// Wartende Fahrgäste als kleine Figuren
function stopCrowds(out) {
  for (const [i, s] of G.stops) {
    const n = Math.min(6, Math.floor(s.waiting / 4));
    if (!n) continue;
    const x = cw(tX(i)), z = cw(tY(i));
    if (Math.abs(x - AG.focus.x) > 200 || Math.abs(z - AG.focus.z) > 200) continue;
    const arr = s.type === 2 ? T.rail : T.road;
    const [, rot] = SHAPE_OF[maskOf(arr, i)];
    const a = -rot * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let k = 0; k < n; k++) {
      const lx = (s.type === 2 ? 3.2 : 3.3) + (k % 2) * 0.4, lz = -2.2 + k * 0.8;
      const wx = x + lx * ca + lz * sa, wz = z - lx * sa + lz * ca;
      out.push({ x: wx, z: wz, h: a - Math.PI / 2, ph: 0, moving: false, skin: SKIN[(i + k) % SKIN.length], hair: HAIRC[(i * 3 + k) % HAIRC.length], shirt: PED_SHIRTS[(i + k * 5) % PED_SHIRTS.length], pants: PED_PANTS[(i + k) % PED_PANTS.length], scale: 1, y: s.type === 2 ? 0.9 : 0 });
    }
  }
}
