// ===== Einsätze: Feuer, Kriminalität, Notfälle, Dienstfahrzeuge =====
const STN = { fire: new Map(), police: new Map(), health: new Map(), garbage: new Map(), size: -1 };
const STN_KEYS = { fire: ['firestation', 'firehq'], police: ['police', 'policehq'], health: ['clinic', 'hospital'], garbage: ['landfill', 'incinerator', 'recycling'] };
const now = () => G.day * 1440 + G.min;

function stations() {
  if (STN.size === G.blds.size && !RT.dirty.stn) return STN;
  for (const k of ['fire', 'police', 'health', 'garbage']) STN[k].clear();
  for (const b of G.blds.values()) {
    if (isGrow(b) || b.access < 0) continue;
    for (const k in STN_KEYS) if (STN_KEYS[k].includes(b.key)) {
      const m = STN[k];
      if (!m.has(b.access)) m.set(b.access, []);
      m.get(b.access).push(b);
    }
  }
  STN.size = G.blds.size; RT.dirty.stn = false;
  return STN;
}
function freeStationAt(cat, t) {
  const arr = stations()[cat].get(t);
  if (!arr) return null;
  for (const s of arr) if (s.vehFree > 0 && !s.aband && s.fire < 0.5 && G.blds.has(s.id)) return s;
  return null;
}
const SERVICE_V = { fire: 'fire', police: 'police', health: 'amb', garbage: 'garbage' };
function dispatch(inc, cat, count) {
  const b = G.blds.get(inc.bid);
  if (!b || b.access < 0) return 0;
  let sent = 0;
  for (let k = 0; k < count; k++) {
    const path = findNearest(b.access, t => !!freeStationAt(cat, t), 'road');
    if (!path) break;
    const st = freeStationAt(cat, path[0]);
    if (!st) break;
    st.vehFree--;
    const v = spawnVehicle(SERVICE_V[cat], path, { siren: true, col: 0xffffff, mission: inc, v0: 2 });
    if (!v) { st.vehFree++; break; }
    v.home = st.id; v.state = 'go'; v.cat = cat;
    v.onArrive = vv => arriveAt(vv, inc);
    v.onBroken = vv => freeVehicle(vv);
    inc.resp.push(v);
    sent++;
  }
  return sent;
}
function freeVehicle(v) {
  const st = G.blds.get(v.home);
  if (st && !v.freed) { v.freed = true; const d = bdef(st); st.vehFree = Math.min(d ? d.vehicles || 1 : 1, (st.vehFree || 0) + 1); }
}
function sendHome(v) {
  v.parked = false; v.state = 'home'; v.siren = false;
  const st = G.blds.get(v.home);
  const from = v.tiles[v.tiles.length - 1];
  if (!st || st.access < 0) { v.done = true; freeVehicle(v); return; }
  const path = findPath(from, st.access, 'road');
  if (!path || path.length < 2) { v.done = true; freeVehicle(v); return; }
  v.tiles = path; v.route = makeRoute(path, 1.25); v.s = 0; v.seg = 0; v.v = 0;
  v.onArrive = vv => { vv.done = true; freeVehicle(vv); };
}
function arriveAt(v, inc) {
  v.onArrive = null;
  if (inc.done) { sendHome(v); return; }
  v.parked = true; v.v = 0; v.state = 'work'; v.workT = 0;
  // an den Bordstein fahren, damit der Verkehr vorbeikommt
  v.x += -Math.cos(v.h) * 1.4; v.z += Math.sin(v.h) * 1.4;
  const b = G.blds.get(inc.bid);
  if (b) { const [cx, cz] = bCenter(b); v.target = [cx, cz]; }
}
function newIncident(type, b, extra) {
  const [cx, cz] = bCenter(b);
  const inc = Object.assign({ id: G.nextInc++, type, bid: b.id, t0: now(), x: cx, z: cz, resp: [], done: false, aiAt: now() }, extra || {});
  G.inc.push(inc);
  return inc;
}

// ---- Feuer ----
function canBurn(b) {
  if (b.aband || b.fire > 0 || b.key === 'camper') return false;
  const d = bdef(b);
  if (d && (d.walk || d.cat === 'park' && b.key !== 'cinema' && b.key !== 'pool' && b.key !== 'stadium')) return false;
  if (isGrow(b) && b.zone === ZA && b.lvl === 1) return false;
  return true;
}
function startFire(b, quiet) {
  if (!canBurn(b)) return null;
  b.fire = 0.12;
  const inc = newIncident('fire', b);
  dispatch(inc, 'fire', 2);
  if (!quiet) {
    notify('🔥 Feuer: ' + bName(b) + ' (' + addressOf(b) + ')', 'danger', [inc.x, inc.z], { incId: inc.id });
    SND.play('alarm');
  }
  assignPlayerMission(inc);
  return inc;
}
function updateIncidents(dMin, dtReal) {
  if (!G.inc.length) return;
  const dh = dMin / 60;
  for (const inc of G.inc) {
    if (inc.done) continue;
    const b = G.blds.get(inc.bid);
    if (!b) { resolveIncident(inc, 'gone'); continue; }
    if (inc.type === 'fire') {
      let ext = 0;
      for (const v of inc.resp) if (v.state === 'work' && !v.done) ext += v.type === 'heli' ? 2.6 : 1.5;
      if (PL.spray && PL.spray.inc === inc) ext += PL.spray.rate;
      const rainHelp = G.weather.rain > 0.4 ? 0.1 : 0;
      b.fire = clamp(b.fire + (0.32 - ext - rainHelp) * dh, 0, 1);
      if (b.fire <= 0) { b.fire = 0; resolveIncident(inc, 'out'); continue; }
      const prevB = b.burn;
      b.burn += b.fire * dh / 5;
      if (Math.floor(b.burn * 8) !== Math.floor(prevB * 8)) addVisual(b);
      if (b.burn >= 1) { destroyByFire(b, inc); continue; }
      if (b.fire > 0.6) {
        for (const nb of neighborsOf(b)) if (canBurn(nb) && Math.random() < dh * 0.07) startFire(nb);
      }
      // Nachalarmierung
      if (now() - (inc.lastDisp || 0) > 20) {
        inc.lastDisp = now();
        const active = inc.resp.filter(v => !v.done && v.state !== 'home').length;
        const need = b.fire > 0.6 ? 4 : 2;
        if (active < need) dispatch(inc, 'fire', need - active);
        if (b.fire > 0.45 && !inc.heli) sendHeli(inc);
      }
    } else if (inc.type === 'crime') {
      const t = now() - inc.t0;
      if (inc.thief && !inc.thief.caught) {
        if (t > 150) { notify('🏃 Der Dieb ist entkommen.', 'warn', [inc.x, inc.z]); resolveIncident(inc, 'escaped'); continue; }
      }
      if (!inc.dispatched && now() >= inc.aiAt) { inc.dispatched = true; dispatch(inc, 'police', 1); if (!inc.resp.length) inc.unresolved = true; }
      for (const v of inc.resp) if (v.state === 'work') { v.workT += dMin; if (v.workT > 35) { resolveIncident(inc, 'police'); break; } }
      if (inc.unresolved && t > 240) resolveIncident(inc, 'unsolved');
    } else if (inc.type === 'med') {
      const t = now() - inc.t0;
      if (!inc.dispatched && now() >= inc.aiAt) { inc.dispatched = true; dispatch(inc, 'health', 1); if (!inc.resp.length) inc.unresolved = true; }
      for (const v of inc.resp) if (v.state === 'work') { v.workT += dMin; if (v.workT > 20) { resolveIncident(inc, 'amb'); break; } }
      if (inc.unresolved && t > 300) resolveIncident(inc, 'unsolved');
    } else if (inc.type === 'garbage') {
      for (const v of inc.resp) if (v.state === 'work') { v.workT += dMin; if (v.workT > 8) { resolveIncident(inc, 'ok'); break; } }
      if (now() - inc.t0 > 600) resolveIncident(inc, 'timeout');
    }
  }
  if (G.inc.some(i => i.done)) G.inc = G.inc.filter(i => !i.done);
  updateThieves(dtReal);
}
function neighborsOf(b) {
  const out = new Set();
  for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) {
    if (!inb(x, y)) continue;
    const id = T.bld[idx(x, y)];
    if (id >= 0 && id !== b.id) out.add(G.blds.get(id));
  }
  return [...out].filter(Boolean);
}
function resolveIncident(inc, how) {
  if (inc.done) return;
  inc.done = true;
  const b = G.blds.get(inc.bid);
  for (const v of inc.resp) if (!v.done) { if (v.type === 'heli') heliHome(v); else sendHome(v); }
  if (inc.type === 'fire' && b) {
    b.fire = 0;
    addVisual(b);
    if (how === 'out') notify('🚒 Feuer gelöscht: ' + bName(b), 'good', [inc.x, inc.z]);
  }
  if (inc.type === 'crime' && how === 'unsolved' && b) b.badT += 120;
  if (inc.thief) inc.thief.gone = true;
  playerIncidentResolved(inc, how);
}
function destroyByFire(b, inc) {
  inc.done = true;
  for (const v of inc.resp) if (!v.done) { if (v.type === 'heli') heliHome(v); else sendHome(v); }
  const [cx, cz] = bCenter(b);
  for (let k = 0; k < 40; k++) PART.emit(PART.smoke, cx + (Math.random() - 0.5) * 8, 1 + Math.random() * 4, cz + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 2, 3 + Math.random() * 3, (Math.random() - 0.5) * 2, 4, 3, 9, SMOKE_C0, SMOKE_C1);
  notify('💥 Abgebrannt: ' + bName(b) + '. Mehr Feuerwachen helfen!', 'danger', [cx, cz]);
  removeBuilding(b, 'fire');
  playerIncidentResolved(inc, 'burned');
}
function onBuildingRemoved(b, why) {
  for (const inc of G.inc) if (inc.bid === b.id && !inc.done) resolveIncident(inc, 'gone');
  RT.dirty.stn = true; RT.dirty.blist = true; RT.dirty.blist2 = true;
  playerOnBuildingRemoved(b, why);
  for (const v of AG.list) if (v.home === b.id) v.home = -1;
}

// ---- Löschhubschrauber ----
function sendHeli(inc) {
  const hq = [...G.blds.values()].find(s => s.key === 'firehq' && s.heliFree > 0 && !s.aband && s.fire < 0.5);
  if (!hq) return;
  hq.heliFree--;
  inc.heli = true;
  const [hx, hz] = bCenter(hq);
  const v = { type: 'heli', model: 'heli', air: true, offroad: true, x: hx + 4, z: hz - 1, y: 0.4, h: 0, col: 0xffffff, v: 0, home: hq.id, state: 'go', id: Math.random(),
    route: { len: 1, pts: [0, 0], cum: [0] }, s: 0, tiles: [], spin: 0, inc, base: [hx + 4, hz - 1] };
  v.custom = heliStep;
  inc.resp.push(v);
  AG.list.push(v);
}
function heliStep(v, dt) {
  v.spin += dt * 25;
  const inc = v.inc;
  let tx, tz, ty;
  if (v.state === 'home') { tx = v.base[0]; tz = v.base[1]; ty = 0.4; }
  else { tx = inc.x - 6; tz = inc.z; ty = 32; }
  const dx = tx - v.x, dz = tz - v.z, dist = Math.hypot(dx, dz);
  const cruise = v.state === 'home' && dist < 3 ? ty : Math.max(ty, dist > 20 ? 45 : ty);
  v.y += clamp(cruise - v.y, -6 * dt, 6 * dt);
  if (v.y > 8 && dist > 1) {
    const sp = Math.min(30, dist * 1.2);
    v.x += dx / dist * sp * dt; v.z += dz / dist * sp * dt;
    v.h = angLerp(v.h, Math.atan2(dx, dz), Math.min(1, dt * 3));
  }
  if (v.state === 'go' && dist < 3 && Math.abs(v.y - ty) < 3) { v.state = 'work'; }
  if (v.state === 'work' && inc.done) heliHome(v);
  if (v.state === 'home' && dist < 1.5 && v.y < 0.6) { v.done = true; const hq = G.blds.get(v.home); if (hq) hq.heliFree = Math.min(1, (hq.heliFree || 0) + 1); }
}
function heliHome(v) { v.state = 'home'; }

// ---- Kriminalität, Notfälle, Müll ----
function startCrime(b, forPlayer) {
  const inc = newIncident('crime', b, { aiAt: now() + (playerOnDuty('police') ? 90 : 8) });
  if (playerOnDuty('police')) spawnThief(inc);
  notifyThrottled('crime', '🚨 Einbruch: ' + bName(b) + ' (' + addressOf(b) + ')', 'warn', [inc.x, inc.z], forPlayer ? 0 : 30, { incId: inc.id });
  assignPlayerMission(inc);
  return inc;
}
function startMed(b) {
  const inc = newIncident('med', b, { aiAt: now() + (playerOnDuty('medic') ? 60 : 5) });
  notifyThrottled('med', '🚑 Notfall: ' + bName(b) + ' (' + addressOf(b) + ')', 'info', [inc.x, inc.z], 40, { incId: inc.id });
  assignPlayerMission(inc);
  return inc;
}
function eventsTick() {
  const bl = bList();
  if (!bl.length) return;
  const S = G.stats, early = S.pop < 80 ? 0.15 : 1, rainF = G.weather.rain > 0.3 ? 0.5 : 1;
  for (const b of bl) {
    if (!isGrow(b) && !bdef(b)) continue;
    const ci = idx(b.x, b.y);
    if (canBurn(b)) {
      let p = 0.00005 * (1 - 0.85 * T.fire[ci]) * rainF * early;
      if (isGrow(b) && b.zone === ZI) p *= 2.2;
      if (!isGrow(b)) p *= 0.4;
      if (Math.random() < p) startFire(b);
    }
    if (isGrow(b) && !b.aband && b.occ > 0 && (b.zone === ZR || b.zone === ZC)) {
      if (Math.random() < 0.00009 * (0.3 + T.crime[ci] * 3) * early) startCrime(b);
      if (b.zone === ZR && Math.random() < 0.00005 * (1 - 0.7 * T.health[ci]) * early) startMed(b);
    }
  }
  // Müllabfuhr (Optik)
  const st = stations();
  if (st.garbage.size && G.stats.pop > 50) {
    const L = typeLists();
    for (let k = 0; k < 2; k++) {
      const b = pick(L.R.length ? L.R : bl);
      if (b && b.access >= 0 && Math.random() < 0.5) { const inc = newIncident('garbage', b); dispatch(inc, 'garbage', 1); if (!inc.resp.length) inc.done = true; }
    }
  }
  ensurePlayerMission();
}

// ---- Diebe (für Polizeidienst) ----
function spawnThief(inc) {
  const b = G.blds.get(inc.bid);
  if (!b || b.access < 0) return;
  const th = { inc, x: 0, z: 0, h: 0, route: null, s: 0, seg: 0, spd: 5.6, caught: false, gone: false, skin: pick(SKIN), hair: 0x1c1c1c, shirt: 0x202020, pants: 0x333333, ph: 0, scale: 1, legs: 0 };
  const [dx, dz] = bDoor(b); th.x = dx; th.z = dz;
  thiefNewRoute(th, b.access);
  inc.thief = th;
}
function thiefNewRoute(th, from) {
  let to = -1;
  for (let t = 0; t < 20; t++) {
    const x = clamp(tX(from) + rint(-14, 14), 0, W - 1), y = clamp(tY(from) + rint(-14, 14), 0, H - 1), i = idx(x, y);
    if (T.road[i] && i !== from) { to = i; break; }
  }
  const path = to >= 0 ? findPath(from, to, 'road') : null;
  if (!path || path.length < 2) { th.route = null; return; }
  th.tiles = path; th.route = makeRoute(path, 3.25); th.s = 0; th.seg = 0;
}
function updateThieves(dt) {
  for (const inc of G.inc) {
    const th = inc.thief;
    if (!th || th.caught || th.gone || inc.done) continue;
    if (!th.route) { thiefNewRoute(th, inc.resp.length ? G.blds.get(inc.bid).access : (G.blds.get(inc.bid) || { access: -1 }).access); continue; }
    const near = PL.active && Math.hypot(PL.x - th.x, PL.z - th.z) < 25;
    const sp = th.spd * (near ? 1 : 0.6);
    th.s += sp * dt; th.ph += dt * sp * 2.2;
    if (th.s >= th.route.len) { thiefNewRoute(th, th.tiles[th.tiles.length - 1]); continue; }
    routePos(th.route, th.s, _vp, th.seg);
    th.seg = _vp.seg; th.x = _vp.x; th.z = _vp.z; th.h = _vp.h;
  }
}

// ---- Effekte: Feuer, Rauch, Wasser ----
const FX = { acc: 0, smokeAcc: 0 };
function fxUpdate(dt) {
  if (dt <= 0) return;
  const fx = AG.focus.x, fz = AG.focus.z;
  for (const inc of G.inc) {
    if (inc.type !== 'fire' || inc.done) continue;
    const b = G.blds.get(inc.bid);
    if (!b) continue;
    const [cx, cz] = bCenter(b), hgt = Math.min(40, getModel(modelKeyOf(b)).h);
    const n = Math.min(6, Math.ceil(b.fire * 7 * dt * 60 / 6));
    const ew = b.w * TS * 0.35, ed = b.h * TS * 0.35;
    for (let k = 0; k < n; k++) {
      const y = Math.random() * hgt * 0.9 + 0.5;
      PART.emit(PART.fire, cx + (Math.random() - 0.5) * ew * 2, y, cz + (Math.random() - 0.5) * ed * 2, (Math.random() - 0.5), 2 + Math.random() * 3, (Math.random() - 0.5), 0.6 + Math.random() * 0.6, 2.5 + b.fire * 3, 0.6, FIRE_C0, FIRE_C1);
      if (Math.random() < 0.5) PART.emit(PART.smoke, cx + (Math.random() - 0.5) * ew, hgt + Math.random() * 2, cz + (Math.random() - 0.5) * ed, (Math.random() - 0.5) * 1.5 + G.weather.wind * 2, 3 + Math.random() * 2, (Math.random() - 0.5) * 1.5, 3 + Math.random() * 2, 3, 10 + b.fire * 6, SMOKE_C0, SMOKE_C1);
    }
    for (const v of inc.resp) if (v.state === 'work' && !v.done) sprayFrom(v.type === 'heli' ? v.x : v.x, v.type === 'heli' ? v.y - 1 : 3.2, v.z, cx, hgt * 0.6, cz, v.type === 'heli');
  }
  // Schornsteine (nur in Kameranähe)
  FX.smokeAcc += dt;
  if (FX.smokeAcc > 0.12) {
    FX.smokeAcc = 0;
    for (const b of bList()) {
      if (b.aband || b.fire > 0) continue;
      const mk = modelKeyOf(b), meta = getModel(mk).meta;
      if (!meta.smoke && !meta.steam) continue;
      const [cx, cz] = bCenter(b);
      if (Math.abs(cx - fx) > 450 || Math.abs(cz - fz) > 450) continue;
      const a = b.rot * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      for (const [list, c0, c1, sz] of [[meta.smoke, SMOKE_C0, SMOKE_C1, 7], [meta.steam, STEAM_C0, STEAM_C1, 12]]) {
        if (!list) continue;
        for (const p of list) {
          const wx = cx + p[0] * ca + p[2] * sa, wz = cz - p[0] * sa + p[2] * ca;
          PART.emit(PART.smoke, wx, p[1], wz, G.weather.wind * 2.5 + (Math.random() - 0.5), 2.2 + Math.random(), (Math.random() - 0.5), 4.5, sz * 0.4, sz, c0, c1);
        }
      }
    }
  }
}
function sprayFrom(x, y, z, tx, ty, tz, down) {
  for (let k = 0; k < 3; k++) {
    if (down) { PART.emit(PART.smoke, x + (Math.random() - 0.5) * 2, y, z + (Math.random() - 0.5) * 2, (tx - x) * 0.15, -8, (tz - z) * 0.15, 1.6, 1.2, 2.5, WATER_C0, WATER_C1, 6); continue; }
    const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1, t = d / 14;
    const vx = dx / t + (Math.random() - 0.5) * 1.5, vz = dz / t + (Math.random() - 0.5) * 1.5, vy = (ty - y) / t + 9.81 * t / 2 + (Math.random() - 0.5);
    PART.emit(PART.smoke, x, y, z, vx, vy, vz, t * 1.05, 0.5, 1.6, WATER_C0, WATER_C1, 9.81);
  }
}
