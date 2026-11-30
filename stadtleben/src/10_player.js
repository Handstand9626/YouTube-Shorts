// ===== Eigener Charakter: Figur, Bewegung, Fahrzeuge, Bedürfnisse =====
function newPlayer() {
  return {
    created: false, name: '', look: { skin: SKIN[1], hair: HAIRC[1], hairStyle: 'kurz', shirt: CLOTH[5], pants: CLOTH[10], shoes: 0x3a3a3a, hat: 'keine', body: 1 },
    x: 0, z: 0, rot: 0,
    needs: { hunger: 80, energy: 85, fun: 70, hygiene: 85 },
    money: 500, homeId: -1, homeType: 'camper', rent: 0, unpaid: 0,
    job: null, duty: null, edu: 0, eduProg: 0,
    inv: { broetchen: 2, apfel: 2, seed_radieschen: 1 }, car: null, carPos: null,
    fields: [], stats: { shifts: 0, fires: 0, thieves: 0, meds: 0, harvests: 0, earned: 0, rides: 0 },
    waypoint: null, wayLabel: '',
  };
}
const PL = {
  active: false, x: 0, z: 0, h: 0, y: 0, inside: false, mode: 'walk', drive: null, ride: null, wait: null, spray: null, aid: null, mission: null,
  group: null, parts: null, ph: 0, run: false, speed: 0, near: null, nearT: 0, carMesh: null, vehMeshes: {}, jumpV: 0, uniform: null,
};

// ---- Figur ----
const _lm = (c) => new THREE.MeshLambertMaterial({ color: c });
function buildCharacter() {
  const g = new THREE.Group();
  const P = {};
  const mats = { skin: _lm(0xffffff), hair: _lm(0xffffff), shirt: _lm(0xffffff), pants: _lm(0xffffff), shoes: _lm(0x333333), eye: _lm(0x1a1a1a), hat: _lm(0xffffff), white: _lm(0xffffff), stripe: _lm(0xf2e14c) };
  const box = (w, h, d, mat, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; (parent || g).add(m); return m; };
  const pivot = (x, y, z, parent) => { const p = new THREE.Group(); p.position.set(x, y, z); (parent || g).add(p); return p; };
  P.body = pivot(0, 0, 0);
  P.hipL = pivot(-0.11, 0.86, 0, P.body); P.hipR = pivot(0.11, 0.86, 0, P.body);
  box(0.15, 0.78, 0.17, mats.pants, 0, -0.39, 0, P.hipL); box(0.15, 0.78, 0.17, mats.pants, 0, -0.39, 0, P.hipR);
  box(0.17, 0.1, 0.27, mats.shoes, 0, -0.82, 0.04, P.hipL); box(0.17, 0.1, 0.27, mats.shoes, 0, -0.82, 0.04, P.hipR);
  P.torso = box(0.42, 0.6, 0.25, mats.shirt, 0, 1.16, 0, P.body);
  P.stripe = box(0.43, 0.07, 0.26, mats.stripe, 0, 1.08, 0, P.body); P.stripe.visible = false;
  P.shL = pivot(-0.28, 1.4, 0, P.body); P.shR = pivot(0.28, 1.4, 0, P.body);
  box(0.13, 0.52, 0.14, mats.shirt, 0, -0.26, 0, P.shL); box(0.13, 0.52, 0.14, mats.shirt, 0, -0.26, 0, P.shR);
  box(0.11, 0.11, 0.11, mats.skin, 0, -0.57, 0, P.shL); box(0.11, 0.11, 0.11, mats.skin, 0, -0.57, 0, P.shR);
  box(0.12, 0.08, 0.12, mats.skin, 0, 1.5, 0, P.body);
  P.head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), mats.skin); P.head.position.set(0, 1.68, 0); P.head.castShadow = true; P.body.add(P.head);
  box(0.04, 0.05, 0.02, mats.eye, -0.06, 1.7, 0.16, P.body); box(0.04, 0.05, 0.02, mats.eye, 0.06, 1.7, 0.16, P.body);
  box(0.06, 0.02, 0.02, _lm(0xb5524a), 0, 1.61, 0.165, P.body);
  // Frisuren
  P.hairs = {};
  const H = (k, parts, balls) => { const grp = new THREE.Group(); for (const [w, h, d, x, y, z] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.hair); m.position.set(x, y, z); m.castShadow = true; grp.add(m); } for (const [r, x, y, z, sy] of (balls || [])) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mats.hair); m.position.set(x, y, z); m.scale.set(1, sy, 1); m.castShadow = true; grp.add(m); } P.body.add(grp); P.hairs[k] = grp; };
  H('kurz', [], [[0.185, 0, 1.73, -0.025, 0.72]]);
  H('lang', [[0.34, 0.5, 0.12, 0, 1.52, -0.12], [0.07, 0.36, 0.26, -0.16, 1.6, -0.02], [0.07, 0.36, 0.26, 0.16, 1.6, -0.02]], [[0.19, 0, 1.73, -0.02, 0.75]]);
  H('zopf', [[0.11, 0.42, 0.11, 0, 1.48, -0.22]], [[0.185, 0, 1.73, -0.025, 0.72], [0.07, 0, 1.68, -0.2, 1]]);
  H('locken', [], [[0.21, 0, 1.75, -0.03, 0.8], [0.09, -0.14, 1.8, 0.04, 1], [0.09, 0.14, 1.8, 0.04, 1], [0.09, 0, 1.87, 0.06, 1]]);
  H('glatze', []);
  H('irokese', [[0.07, 0.2, 0.34, 0, 1.86, -0.03]]);
  H('dutt', [], [[0.185, 0, 1.73, -0.025, 0.72], [0.09, 0, 1.92, -0.09, 1]]);
  // Hüte
  P.hats = {};
  const Ht = (k, parts, mat) => { const grp = new THREE.Group(); for (const [w, h, d, x, y, z] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || mats.hat); m.position.set(x, y, z); m.castShadow = true; grp.add(m); } P.body.add(grp); grp.visible = false; P.hats[k] = grp; };
  Ht('cap', [[0.38, 0.12, 0.38, 0, 1.86, 0], [0.3, 0.03, 0.18, 0, 1.81, 0.24]]);
  Ht('muetze', [[0.38, 0.2, 0.38, 0, 1.88, 0], [0.12, 0.08, 0.12, 0, 2.02, 0]]);
  Ht('hut', [[0.56, 0.03, 0.56, 0, 1.83, 0], [0.36, 0.2, 0.36, 0, 1.94, 0]]);
  Ht('helm', [[0.42, 0.22, 0.44, 0, 1.88, 0], [0.46, 0.04, 0.5, 0, 1.79, -0.02], [0.08, 0.1, 0.3, 0, 2.01, 0]], _lm(0xe8e3d0));
  Ht('polizei', [[0.38, 0.12, 0.38, 0, 1.87, 0], [0.42, 0.04, 0.42, 0, 1.94, 0], [0.3, 0.03, 0.16, 0, 1.82, 0.24]], _lm(0x1f3c78));
  P.mats = mats;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  R3.scene.add(g);
  PL.group = g; PL.parts = P;
  applyLook();
}
const UNIFORMS = {
  fire: { shirt: 0x1c2a4a, pants: 0x1c2a4a, stripe: true, hat: 'helm' },
  police: { shirt: 0x2f5fa8, pants: 0x1f3c78, stripe: false, hat: 'polizei' },
  medic: { shirt: 0xe8572a, pants: 0x283044, stripe: true, hat: null },
};
function applyLook() {
  if (!PL.parts) return;
  const L = G.player.look, P = PL.parts, M = P.mats;
  const uni = G.player.duty && G.player.job ? UNIFORMS[G.player.job.type] : null;
  M.skin.color.setHex(L.skin); M.hair.color.setHex(L.hair);
  M.shirt.color.setHex(uni ? uni.shirt : L.shirt); M.pants.color.setHex(uni ? uni.pants : L.pants); M.shoes.color.setHex(L.shoes || 0x3a3a3a);
  M.hat.color.setHex(L.hatColor || L.shirt);
  for (const k in P.hairs) P.hairs[k].visible = k === L.hairStyle;
  const hat = uni && uni.hat ? uni.hat : L.hat;
  for (const k in P.hats) P.hats[k].visible = k === hat;
  if (hat !== 'keine' && P.hairs[L.hairStyle] && (L.hairStyle === 'kurz' || L.hairStyle === 'irokese' || L.hairStyle === 'dutt' || L.hairStyle === 'locken')) P.hairs[L.hairStyle].visible = false;
  P.stripe.visible = !!(uni && uni.stripe);
  const s = [0.92, 1, 1.08][L.body === undefined ? 1 : L.body];
  P.body.scale.set(s, 1, s);
}

// ---- Fahrzeuge des Charakters ----
function vehMesh(model, col) {
  const key = model + ':' + col;
  let m = PL.vehMeshes[key];
  if (!m) {
    const md = getModel(model);
    m = new THREE.Group();
    const body = new THREE.Mesh(md.body, new THREE.MeshLambertMaterial({ vertexColors: true, color: col }));
    body.castShadow = true; m.add(body);
    if (md.win) m.add(new THREE.Mesh(md.win, R3.mats.light));
    const sd = { firetruck: VTYPES.fire.siren, policecar: VTYPES.police.siren, ambulance: VTYPES.amb.siren }[model];
    if (sd) { const s = new THREE.Mesh(getModel('siren2').body, new THREE.MeshBasicMaterial({ color: 0x3366ff })); s.position.set(sd[0], sd[1], sd[2]); m.add(s); m.userData.siren = s; }
    R3.scene.add(m);
    PL.vehMeshes[key] = m;
  }
  return m;
}
function hideVehMeshes(except) { for (const k in PL.vehMeshes) PL.vehMeshes[k].visible = PL.vehMeshes[k] === except; }

// ---- Kollision ----
function walkableB(b) {
  const d = bdef(b);
  if (d && d.walk) return true;
  return isGrow(b) && b.zone === ZA && b.lvl === 1;
}
function blockedAt(x, z, forCar) {
  const tx = Math.floor(x / TS), tz = Math.floor(z / TS);
  if (!inb(tx, tz)) return true;
  const i = tz * W + tx;
  if (T.terrain[i] === 1 && !T.road[i] && !T.rail[i]) return true;
  const id = T.bld[i];
  if (id >= 0) {
    const b = G.blds.get(id);
    if (!b) return false;
    if (walkableB(b) && !forCar) return false;
    const m = isGrow(b) ? 0.9 : 0.6;
    const x0 = b.x * TS + m, x1 = (b.x + b.w) * TS - m, z0 = b.y * TS + m, z1 = (b.y + b.h) * TS - m;
    return x > x0 && x < x1 && z > z0 && z < z1;
  }
  return false;
}
function freeSpot(x, z, r) {
  return !blockedAt(x - r, z - r) && !blockedAt(x + r, z - r) && !blockedAt(x - r, z + r) && !blockedAt(x + r, z + r);
}
function moveWithCollision(o, dx, dz, r, forCar) {
  const nx = o.x + dx;
  if (!blockedAt(nx + Math.sign(dx) * r, o.z - r * 0.7, forCar) && !blockedAt(nx + Math.sign(dx) * r, o.z + r * 0.7, forCar)) o.x = nx; else if (dx) o.hitX = true;
  const nz = o.z + dz;
  if (!blockedAt(o.x - r * 0.7, nz + Math.sign(dz) * r, forCar) && !blockedAt(o.x + r * 0.7, nz + Math.sign(dz) * r, forCar)) o.z = nz; else if (dz) o.hitZ = true;
}

// ---- Aktivieren / Lebensmodus ----
function playerSpawnIfNeeded() {
  const p = G.player;
  if (!p.x && !p.z) {
    const home = G.blds.get(p.homeId);
    if (home) { const [dx, dz] = bDoor(home); p.x = dx; p.z = dz; }
    else { p.x = cw(12); p.z = cw(tY(G.entry) - 1); }
  }
  PL.x = p.x; PL.z = p.z; PL.h = p.rot || 0;
  if (!freeSpot(PL.x, PL.z, 0.3)) unstick();
}
function unstick() {
  for (let r = 1; r < 40; r++) for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, x = PL.x + Math.cos(a) * r, z = PL.z + Math.sin(a) * r;
    if (freeSpot(x, z, 0.35)) { PL.x = x; PL.z = z; return; }
  }
}

// ---- Bedürfnisse ----
function needAdd(k, v) { const n = G.player.needs; n[k] = clamp(n[k] + v, 0, 100); }
function decayNeeds(dMin, mode) {
  const h = dMin / 60, n = G.player.needs;
  if (mode === 'sleep') { needAdd('energy', 13 * h); needAdd('hunger', -1.5 * h); needAdd('hygiene', -1 * h); return; }
  if (mode === 'work') { needAdd('energy', -5 * h); needAdd('hunger', -4.5 * h); needAdd('fun', -2.5 * h); needAdd('hygiene', -3 * h); return; }
  if (mode === 'rest') { needAdd('fun', 10 * h); needAdd('hunger', -3 * h); needAdd('energy', 2 * h); return; }
  if (mode === 'act') { needAdd('hunger', -2.5 * h); needAdd('energy', -1 * h); return; }
  const runF = PL.run && PL.speed > 5 ? 1.6 : 1;
  needAdd('hunger', -4.2 * h); needAdd('energy', -3.2 * h * runF); needAdd('fun', -2.6 * h); needAdd('hygiene', -2.2 * h * runF);
  if ((n.hunger <= 0 || n.energy <= 0) && !RT.warp && G.player.created) faint();
  if (n.hunger < 15 && !PL.warnH) { PL.warnH = true; notify('🍽️ Du hast großen Hunger! Kauf dir etwas zu essen.', 'warn'); }
  if (n.hunger > 30) PL.warnH = false;
  if (n.energy < 12 && !PL.warnE) { PL.warnE = true; notify('😴 Du bist sehr müde. Geh nach Hause schlafen!', 'warn'); }
  if (n.energy > 25) PL.warnE = false;
}
function faint() {
  const p = G.player;
  let best = null, bd = 1e18;
  for (const b of G.blds.values()) if (b.key === 'hospital' || b.key === 'clinic') { const [x, z] = bCenter(b); const d = (x - PL.x) ** 2 + (z - PL.z) ** 2; if (d < bd) { bd = d; best = b; } }
  const target = best || G.blds.get(p.homeId);
  stopDriving(true); leaveRide(true);
  startWarp(6 * 60, 'Ohnmächtig…', () => {
    if (target) { const [dx, dz] = bDoor(target); PL.x = dx; PL.z = dz; unstick(); }
    const bill = best ? Math.min(p.money, 120) : 0;
    p.money -= bill;
    p.needs.hunger = Math.max(p.needs.hunger, 45); p.needs.energy = Math.max(p.needs.energy, 60);
    showModal('🚑 Zusammengebrochen', (best ? 'Du bist im ' + BUILD[best.key].name + ' aufgewacht. Rechnung: ' + fmtE(bill) + '.' : 'Du bist zu Hause aufgewacht.') + ' Achte auf Essen und Schlaf!', [{ t: 'OK' }]);
  }, 'sleep');
}

// ---- Zeitraffer (Schlafen, Arbeiten, Aktivitäten) ----
function startWarp(minutes, label, onEnd, needMode, extra) {
  RT.warp = { until: now() + minutes, label, onEnd, needMode: needMode || 'rest', mult: Math.max(30, minutes / 8), extra };
  PL.inside = true;
  UI.warpOverlay(true);
}
function endWarp(cancel) {
  const w = RT.warp;
  if (!w) return;
  RT.warp = null;
  PL.inside = false;
  UI.warpOverlay(false);
  if (w.onEnd) w.onEnd(cancel);
}

// ---- Fahren ----
function startDriving(kind, model, col, x, z, h, opts = {}) {
  const spec = kind === 'own' ? CARS[G.player.car.type] : { vmax: model === 'firetruck' ? 22 : 26, acc: 8 };
  PL.drive = { kind, model, col, x, z, h, v: 0, vmax: spec.vmax, acc: spec.acc, siren: !!opts.siren, inc: opts.inc || null, home: opts.home || null };
  PL.mode = 'drive';
  CAM.yaw = h + Math.PI;
  SND.engine(true);
}
function stopDriving(silent) {
  const d = PL.drive;
  if (!d) return;
  const rx = -Math.cos(d.h), rz = Math.sin(d.h);
  let px = d.x + rx * 2.2, pz = d.z + rz * 2.2;
  if (!freeSpot(px, pz, 0.3)) { px = d.x - rx * 2.2; pz = d.z - rz * 2.2; }
  PL.x = px; PL.z = pz;
  if (!freeSpot(PL.x, PL.z, 0.3)) unstick();
  if (d.kind === 'own') G.player.carPos = { x: d.x, z: d.z, h: d.h };
  PL.drive = null; PL.mode = 'walk';
  SND.engine(false);
  if (!silent) SND.play('door');
}
function updateDriving(dt) {
  const d = PL.drive, inp = INPUT.move;
  const fwd = inp.y, steer = inp.x;
  if (fwd > 0.05) d.v += (d.v < 0 ? 16 : d.acc) * fwd * dt;
  else if (fwd < -0.05) d.v += (d.v > 0 ? -16 : -d.acc * 0.6) * -fwd * dt;
  else d.v *= Math.max(0, 1 - 0.9 * dt);
  const ti = clamp(Math.floor(d.z / TS), 0, H - 1) * W + clamp(Math.floor(d.x / TS), 0, W - 1);
  const vmax = d.vmax * (T.road[ti] ? 1 : 0.5) * (INPUT.run ? 1.15 : 1);
  d.v = clamp(d.v, -6, vmax);
  d.h -= steer * clamp(Math.abs(d.v) / 5, 0, 1) * 1.9 * dt * Math.sign(d.v || 1);
  const o = { x: d.x, z: d.z };
  moveWithCollision(o, Math.sin(d.h) * d.v * dt, Math.cos(d.h) * d.v * dt, 1.3, true);
  if (o.hitX || o.hitZ) { if (Math.abs(d.v) > 6) SND.play('bump'); d.v *= -0.25; }
  d.x = o.x; d.z = o.z;
  PL.x = d.x; PL.z = d.z; PL.h = d.h;
  SND.engineSpeed(Math.abs(d.v) / d.vmax);
}

// ---- Bus & Bahn als Fahrgast ----
function waitForVehicle(tile, destTile) {
  const st = G.stops.get(tile);
  if (!st) return;
  PL.wait = { tile, dest: destTile };
  notify((st.type === 2 ? '🚆' : '🚌') + ' Du wartest an „' + st.name + '“.', 'info');
}
function playerAtVehicleStop(veh, line, k) {
  const tile = line.stops[k];
  if (PL.ride && PL.ride.veh === veh) {
    if (tile === PL.ride.dest) leaveRide(false);
    return;
  }
  if (PL.wait && PL.wait.tile === tile && line.stops.includes(PL.wait.dest) && !PL.drive) {
    const fare = line.type === 'train' ? 4 : 2;
    if (G.player.money < fare) { notify('💶 Du hast nicht genug Geld für eine Fahrkarte (' + fare + ' €).', 'warn'); PL.wait = null; return; }
    G.player.money -= fare;
    PL.ride = { veh, line, dest: PL.wait.dest };
    PL.wait = null; PL.mode = 'ride'; PL.inside = true;
    G.player.stats.rides++;
    unlockAch('bus');
    SND.play('door');
    notify((line.type === 'train' ? '🚆 ' : '🚌 ') + 'Eingestiegen in ' + line.name + '. Ziel: ' + G.stops.get(PL.ride.dest).name, 'good');
  }
}
function leaveRide(force) {
  const r = PL.ride;
  if (!r) return;
  PL.ride = null; PL.mode = 'walk'; PL.inside = false;
  const tile = force ? -1 : r.dest;
  if (tile >= 0) { PL.x = cw(tX(tile)) + 3.4; PL.z = cw(tY(tile)); }
  if (!freeSpot(PL.x, PL.z, 0.3)) unstick();
  if (!force) { SND.play('door'); notify('📍 Ausgestiegen: ' + (G.stops.get(r.dest) || { name: '' }).name, 'info'); }
}

// ---- Einsätze ----
const DUTY_INC = { fire: 'fire', police: 'crime', medic: 'med' };
function playerOnDuty(type) { const p = G.player; return !!(p.job && p.job.type === type && p.duty && now() < p.duty.until); }
function assignPlayerMission(inc) {
  const p = G.player;
  if (!p.duty || !p.job || DUTY_INC[p.job.type] !== inc.type) return;
  if (PL.mission && !PL.mission.done) return;
  PL.mission = inc;
  notify({ fire: '🚒 Einsatz! Brand bei ', crime: '🚓 Einsatz! Einbruch bei ', med: '🚑 Einsatz! Notfall bei ' }[inc.type] + addressOf(G.blds.get(inc.bid)), 'danger', [inc.x, inc.z]);
  SND.play('alarm');
}
function ensurePlayerMission(force) {
  const p = G.player;
  if (!p.duty || !p.job || !DUTY_INC[p.job.type]) return;
  if (now() >= p.duty.until) return;
  if (PL.mission && !PL.mission.done) return;
  const type = DUTY_INC[p.job.type];
  const open = G.inc.find(i => !i.done && i.type === type);
  if (open) { assignPlayerMission(open); return; }
  if (force || Math.random() < 0.55) {
    const L = typeLists();
    const pool = type === 'fire' ? [...L.R, ...L.C, ...L.I] : (type === 'med' ? L.R : [...L.R, ...L.C]);
    const cands = pool.filter(b => !b.aband && b.fire === 0 && Math.hypot(cw(b.x) - PL.x, cw(b.y) - PL.z) < 300 && (type !== 'fire' || canBurn(b)));
    const b = pick(cands.length ? cands : pool);
    if (!b) return;
    if (type === 'fire') startFire(b); else if (type === 'crime') startCrime(b, true); else startMed(b);
  }
}
function playerIncidentResolved(inc, how) {
  if (PL.spray && PL.spray.inc === inc) PL.spray = null;
  const p = G.player;
  let reward = 0, msg = '';
  if (inc.type === 'fire' && how === 'out' && inc.playerHelped) {
    reward = playerOnDuty('fire') ? 80 : 40; p.stats.fires++; unlockAch('fire');
    msg = '🚒 Super gelöscht! Belohnung: ' + fmtE(reward);
  } else if (inc.type === 'crime' && how === 'caught') {
    reward = playerOnDuty('police') ? 60 : 30; p.stats.thieves++; unlockAch('thief');
    msg = '🚓 Dieb gefasst! Belohnung: ' + fmtE(reward);
  } else if (inc.type === 'med' && how === 'aid') {
    reward = playerOnDuty('medic') ? 60 : 25; p.stats.meds++; unlockAch('medic');
    msg = '🚑 Erste Hilfe geleistet! Belohnung: ' + fmtE(reward);
  }
  if (reward) { p.money += reward; p.stats.earned += reward; notify(msg, 'good'); SND.play('cash'); }
  if (PL.mission === inc) PL.mission = null;
}
function playerOnBuildingRemoved(b, why) {
  const p = G.player;
  if (p.homeId === b.id) evictPlayer(why === 'fire' ? 'Dein Zuhause ist abgebrannt!' : 'Dein Zuhause wurde abgerissen.');
  if (p.job && p.job.bid === b.id) { p.job = null; p.duty = null; applyLook(); notify('💼 Dein Arbeitsplatz existiert nicht mehr.', 'warn'); }
  p.fields = p.fields.filter(id => id !== b.id);
}
function evictPlayer(msg) {
  const p = G.player;
  if (p.homeType === 'own') { const old = G.blds.get(p.homeId); }
  p.homeId = -1; p.homeType = 'camper'; p.rent = 0;
  const camper = [...G.blds.values()].find(b => b.key === 'camper');
  if (camper) p.homeId = camper.id;
  notify('🏠 ' + msg + ' Du wohnst wieder im Wohnwagen.', 'warn');
}

// ---- Stündlich / täglich ----
function playerHourTick() {
  const p = G.player;
  plotRipenCheck();
  if (!p.created) return;
  for (const id of [...p.fields, ...gardenPlots()]) {
    const b = G.blds.get(id);
    if (b && b.plot && b.plot.crop && G.weather.rain > 0.4) b.plot.lastWater = now();
    if (b && b.plot) updateCropVisual(b);
  }
  if (p.duty && now() >= p.duty.until) endDuty(false);
}
function gardenPlots() { const out = []; for (const b of G.blds.values()) if (b.key === 'garden' && b.plot && b.plot.crop) out.push(b.id); return out; }
function playerDayTick() {
  const p = G.player;
  if (!p.created) return;
  let pay = 0;
  if (p.homeType === 'rent' && p.rent) pay += p.rent;
  for (const id of p.fields) { const b = G.blds.get(id); if (b) pay += 15; }
  if (pay) {
    if (p.money >= pay) { p.money -= pay; p.unpaid = 0; notify('🏠 Miete & Pacht bezahlt: ' + fmtE(pay), 'info'); }
    else {
      p.unpaid++;
      notify('⚠️ Du konntest die Miete nicht bezahlen (' + p.unpaid + '/3)!', 'danger');
      if (p.unpaid >= 3) { p.unpaid = 0; for (const id of p.fields) { const b = G.blds.get(id); if (b) { b.plot = null; updateCropVisual(b); } } p.fields = []; evictPlayer('Du wurdest wegen Mietschulden rausgeworfen.'); }
    }
  }
  if (p.money >= 10000) unlockAch('rich');
}

// ---- Hauptupdate des Charakters ----
const _pv = new THREE.Vector3();
function updatePlayer(dt, dMin) {
  const p = G.player;
  if (!PL.group) return;
  if (!p.created) { renderPlayer(dt); return; }
  if (dMin > 0 && !RT.warp) decayNeeds(dMin, PL.drive ? 'drive' : 'walk');
  if (RT.warp) { decayNeeds(dMin, RT.warp.needMode); if (RT.warp.extra) RT.warp.extra(dMin); if (now() >= RT.warp.until) endWarp(false); }
  if (PL.ride) {
    const v = PL.ride.veh;
    if (v.done && !v.train) { leaveRide(true); }
    else { PL.x = v.x; PL.z = v.z; }
  }
  const lifeCtl = UIS.mode === 'life' && !RT.warp && !UI.blocking();
  if (PL.drive) { if (lifeCtl) updateDriving(dt); else { PL.drive.v *= 0.9; } }
  else if (!PL.ride && !PL.inside && lifeCtl) {
    const inp = INPUT.move;
    const yaw = CAM.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let wx = fx * inp.y + rx * inp.x, wz = fz * inp.y + rz * inp.x;
    const mag = Math.min(1, Math.hypot(wx, wz));
    const tired = p.needs.energy < 10 ? 0.6 : 1;
    const run = INPUT.run || mag > 0.92 && IS_TOUCH && INPUT.runToggle;
    PL.run = run;
    const sp = (run ? 7.8 : 4.3) * mag * tired;
    PL.speed = lerp(PL.speed, sp, Math.min(1, dt * 8));
    if (mag > 0.05) {
      PL.h = angLerp(PL.h, Math.atan2(wx, wz), Math.min(1, dt * 12));
      const o = { x: PL.x, z: PL.z };
      moveWithCollision(o, wx / (mag || 1) * PL.speed * dt, wz / (mag || 1) * PL.speed * dt, 0.3, false);
      PL.x = o.x; PL.z = o.z;
    }
    if (INPUT.jump && PL.y <= 0.001) { PL.jumpV = 4.2; INPUT.jump = false; }
  } else PL.speed = lerp(PL.speed, 0, Math.min(1, dt * 8));
  if (PL.jumpV || PL.y > 0) { PL.y += PL.jumpV * dt; PL.jumpV -= 12 * dt; if (PL.y <= 0) { PL.y = 0; PL.jumpV = 0; } }
  p.x = PL.x; p.z = PL.z; p.rot = PL.h;
  // Löschen / Erste Hilfe
  if (PL.spray) {
    const inc = PL.spray.inc, b = G.blds.get(inc.bid);
    if (!b || inc.done || Math.hypot(inc.x - PL.x, inc.z - PL.z) > 22) PL.spray = null;
    else { inc.playerHelped = true; const hx = PL.x + Math.sin(PL.h) * 0.6, hz = PL.z + Math.cos(PL.h) * 0.6; sprayFrom(PL.drive ? PL.drive.x : hx, PL.drive ? 3 : 1.2, PL.drive ? PL.drive.z : hz, inc.x, Math.min(12, getModel(modelKeyOf(b)).h * 0.5), inc.z, false); PL.h = Math.atan2(inc.x - PL.x, inc.z - PL.z); }
  }
  if (PL.aid) {
    PL.aid.t += dt;
    if (PL.aid.inc.done || Math.hypot(PL.aid.inc.x - PL.x, PL.aid.inc.z - PL.z) > 14) PL.aid = null;
    else if (PL.aid.t >= 3) { const inc = PL.aid.inc; PL.aid = null; resolveIncident(inc, 'aid'); }
  }
  // Wegpunkt erreicht?
  if (p.waypoint && Math.hypot(p.waypoint[0] - PL.x, p.waypoint[1] - PL.z) < 7) { p.waypoint = null; notify('📍 Ziel erreicht!', 'good'); }
  renderPlayer(dt);
}
function renderPlayer(dt) {
  const g = PL.group, P = PL.parts;
  const showChar = !PL.inside && !PL.drive && !PL.ride && (G.player.created || document.body.dataset.mode === 'creator');
  g.visible = showChar;
  if (showChar) {
    g.position.set(PL.x, PL.y, PL.z); g.rotation.y = PL.h;
    const moving = PL.speed > 0.3;
    PL.ph += dt * (PL.speed * 2.2 + 0.0001);
    const amp = moving ? Math.min(0.9, 0.25 + PL.speed * 0.09) : 0;
    const sw = Math.sin(PL.ph) * amp;
    P.hipL.rotation.x = sw; P.hipR.rotation.x = -sw;
    P.shL.rotation.x = -sw * 0.9; P.shR.rotation.x = sw * 0.9;
    if (PL.spray) { P.shR.rotation.x = -1.3; P.shL.rotation.x = -1.1; }
    if (PL.aid) { P.shR.rotation.x = -0.9; P.shL.rotation.x = -0.9; P.body.position.y = -0.35; } else P.body.position.y = moving ? Math.abs(Math.cos(PL.ph)) * 0.05 : Math.sin(performance.now() / 600) * 0.008;
  }
  // eigenes Auto (fahrend oder geparkt)
  let shown = null;
  const p = G.player;
  if (PL.drive) {
    const d = PL.drive, m = vehMesh(d.model, d.col);
    m.position.set(d.x, 0, d.z); m.rotation.y = d.h; shown = m;
    if (m.userData.siren) m.userData.siren.material.color.setHex(d.siren && Math.floor(performance.now() / 160) % 2 ? 0x3366ff : (d.siren ? 0xff3333 : 0x333344));
  } else if (p.car && p.carPos) {
    const m = vehMesh(CARS[p.car.type].model, p.car.col);
    m.position.set(p.carPos.x, 0, p.carPos.z); m.rotation.y = p.carPos.h; shown = m;
  }
  hideVehMeshes(shown);
}
