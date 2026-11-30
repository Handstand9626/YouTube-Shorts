// ===== Kamera & Eingabe (Maus, Touch, Tastatur) =====
const CAM = { tx: 300, tz: 300, dist: 220, dDist: 220, yaw: 0.7, dYaw: 0.7, tilt: 0, lifeDist: 9, lifePitch: 0.38, lastOrbit: 0, trans: null, menuSpin: true };
const INPUT = { keys: {}, move: { x: 0, y: 0 }, run: false, runToggle: false, jump: false, joy: null, ptrs: new Map(), g: null, lastTap: 0 };
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();

function screenToGround(sx, sy) {
  const r = R3.renderer.domElement.getBoundingClientRect();
  _ndc.set(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
  _ray.setFromCamera(_ndc, R3.camera);
  const o = _ray.ray.origin, d = _ray.ray.direction;
  if (Math.abs(d.y) < 1e-5) return null;
  const t = -o.y / d.y;
  if (t < 0) return null;
  return { x: o.x + d.x * t, z: o.z + d.z * t };
}
function tileAtScreen(sx, sy) {
  const p = screenToGround(sx, sy);
  if (!p) return -1;
  const x = Math.floor(p.x / TS), z = Math.floor(p.z / TS);
  return inb(x, z) ? idx(x, z) : -1;
}
function worldToScreen(x, y, z, out) {
  _p3.set(x, y, z).project(R3.camera);
  out.x = (_p3.x + 1) / 2 * innerWidth; out.y = (1 - _p3.y) / 2 * innerHeight; out.vis = _p3.z < 1 && _p3.z > -1;
  return out;
}

function initInput() {
  const c = R3.renderer.domElement;
  c.style.touchAction = 'none';
  c.addEventListener('pointerdown', onPD);
  c.addEventListener('pointermove', onPM);
  c.addEventListener('pointerup', onPU);
  c.addEventListener('pointercancel', onPU);
  c.addEventListener('wheel', onWheel, { passive: false });
  c.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', onKD);
  addEventListener('keyup', e => { INPUT.keys[e.code] = false; if (e.code === 'KeyE') UI.actionRelease(); });
  addEventListener('blur', () => { INPUT.keys = {}; INPUT.joy = null; UI.joystick(null); });
  document.addEventListener('gesturestart', e => e.preventDefault());
}
function onPD(e) {
  try { R3.renderer.domElement.setPointerCapture(e.pointerId); } catch (_) { }
  INPUT.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), btn: e.button, type: e.pointerType });
  SND.unlock();
  if (UIS.mode === 'life') lifeDown(e); else mayorDown(e);
}
function onPM(e) {
  const p = INPUT.ptrs.get(e.pointerId);
  if (p) { p.px = p.x; p.py = p.y; p.x = e.clientX; p.y = e.clientY; }
  if (UIS.mode === 'life') lifeMove(e, p); else mayorMove(e, p);
}
function onPU(e) {
  const p = INPUT.ptrs.get(e.pointerId);
  if (UIS.mode === 'life') lifeUp(e, p); else mayorUp(e, p);
  INPUT.ptrs.delete(e.pointerId);
  if (!INPUT.ptrs.size) INPUT.g = null;
}
function onWheel(e) {
  e.preventDefault();
  const f = Math.exp(clamp(e.deltaY, -200, 200) * 0.0012);
  if (UIS.mode === 'life') { CAM.lifeDist = clamp(CAM.lifeDist * f, 3, 40); return; }
  const before = screenToGround(e.clientX, e.clientY);
  CAM.dDist = clamp(CAM.dDist * f, 18, 620);
  if (before && f < 1) { CAM.tx += (before.x - CAM.tx) * (1 - f) * 0.6; CAM.tz += (before.z - CAM.tz) * (1 - f) * 0.6; }
}
const pinchInfo = () => {
  const a = [...INPUT.ptrs.values()];
  if (a.length < 2) return null;
  const [p, q] = a;
  return { d: Math.hypot(p.x - q.x, p.y - q.y), a: Math.atan2(q.y - p.y, q.x - p.x), mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 };
};

// ---- Bürgermeister-Gesten ----
function mayorDown(e) {
  const n = INPUT.ptrs.size;
  if (UIS.mode === 'menu') { INPUT.g = { kind: 'pan', ground: screenToGround(e.clientX, e.clientY) }; return; }
  if (n === 1) {
    if (e.pointerType === 'mouse' && (e.button === 2 || e.button === 1)) { INPUT.g = { kind: 'rotate' }; return; }
    const tile = tileAtScreen(e.clientX, e.clientY);
    INPUT.g = { kind: 'pending', tile, ground: screenToGround(e.clientX, e.clientY), sx: e.clientX, sy: e.clientY, t: performance.now() };
    if (e.pointerType === 'mouse' && e.button === 0 && ['line', 'rect', 'paint'].includes(TOOL.kind) && tile >= 0) { INPUT.g.kind = 'tool'; toolDragStart(tile); }
  } else if (n === 2) {
    if (INPUT.g && INPUT.g.kind === 'tool') toolCancelDrag();
    const pi = pinchInfo();
    INPUT.g = { kind: 'pinch', d0: pi.d, a0: pi.a, dist0: CAM.dDist, yaw0: CAM.yaw, ground: screenToGround(pi.mx, pi.my) };
  }
}
function mayorMove(e, p) {
  const g = INPUT.g;
  if (!g) { if (e.pointerType === 'mouse' && UIS.mode === 'mayor') toolHover(tileAtScreen(e.clientX, e.clientY)); return; }
  if (!p) return;
  if (g.kind === 'pending') {
    if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 9) {
      if (['line', 'rect', 'paint'].includes(TOOL.kind) && g.tile >= 0 && e.pointerType !== 'mouse') {
        g.kind = 'tool'; toolDragStart(g.tile); toolDragMove(tileAtScreen(e.clientX, e.clientY));
      } else g.kind = 'pan';
    }
    if (TOOL.kind === 'place') toolHover(tileAtScreen(e.clientX, e.clientY));
  }
  if (g.kind === 'tool') { toolDragMove(tileAtScreen(e.clientX, e.clientY)); UI.costTipAt(e.clientX, e.clientY); }
  else if (g.kind === 'pan' && g.ground) {
    const cur = screenToGround(e.clientX, e.clientY);
    if (cur) { CAM.tx += g.ground.x - cur.x; CAM.tz += g.ground.z - cur.z; clampCam(); applyCamera(); }
  } else if (g.kind === 'rotate' && p.px !== undefined) {
    CAM.yaw -= (p.x - p.px) * 0.006; CAM.tilt = clamp(CAM.tilt + (p.y - p.py) * 0.004, -0.6, 0.5); applyCamera();
  } else if (g.kind === 'pinch') {
    const pi = pinchInfo();
    if (!pi) return;
    CAM.dDist = CAM.dist = clamp(g.dist0 * g.d0 / Math.max(10, pi.d), 18, 620);
    CAM.yaw = g.yaw0 - (pi.a - g.a0);
    applyCamera();
    const cur = screenToGround(pi.mx, pi.my);
    if (cur && g.ground) { CAM.tx += g.ground.x - cur.x; CAM.tz += g.ground.z - cur.z; clampCam(); applyCamera(); }
  }
}
function mayorUp(e, p) {
  const g = INPUT.g;
  if (!g) return;
  if (g.kind === 'pending' && INPUT.ptrs.size === 1 && performance.now() - g.t < 600) {
    if (UIS.mode === 'mayor') toolTap(tileAtScreen(e.clientX, e.clientY));
  } else if (g.kind === 'tool') toolDragEnd();
  if (g.kind === 'pinch') INPUT.g = { kind: 'none' };
  if (INPUT.ptrs.size <= 1 && g.kind !== 'pinch') INPUT.g = null;
  UI.costTipAt(-1);
}
function clampCam() { CAM.tx = clamp(CAM.tx, -40, W * TS + 40); CAM.tz = clamp(CAM.tz, -40, H * TS + 40); }

// ---- Lebensmodus-Gesten ----
function lifeDown(e) {
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && !INPUT.joy) {
    INPUT.joy = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0 };
    UI.joystick(INPUT.joy);
    document.body.classList.add('joyused');
    return;
  }
  const orbiters = [...INPUT.ptrs.keys()].filter(id => !INPUT.joy || id !== INPUT.joy.id);
  if (orbiters.length >= 2) {
    const a = orbiters.map(id => INPUT.ptrs.get(id));
    INPUT.g = { kind: 'lpinch', d0: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), dist0: CAM.lifeDist };
  } else INPUT.g = { kind: 'orbit' };
}
function lifeMove(e, p) {
  if (!p) return;
  if (INPUT.joy && e.pointerId === INPUT.joy.id) {
    const R = 56;
    let dx = (e.clientX - INPUT.joy.cx) / R, dy = (e.clientY - INPUT.joy.cy) / R;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    INPUT.joy.x = dx; INPUT.joy.y = -dy;
    INPUT.runToggle = m > 1.25;
    UI.joystick(INPUT.joy);
    return;
  }
  const g = INPUT.g;
  if (!g || p.px === undefined) return;
  if (g.kind === 'orbit') {
    CAM.yaw -= (p.x - p.px) * 0.0065;
    CAM.lifePitch = clamp(CAM.lifePitch + (p.y - p.py) * 0.004, 0.05, 1.25);
    CAM.lastOrbit = performance.now();
  } else if (g.kind === 'lpinch') {
    const a = [...INPUT.ptrs.entries()].filter(([id]) => !INPUT.joy || id !== INPUT.joy.id).map(x => x[1]);
    if (a.length >= 2) CAM.lifeDist = clamp(g.dist0 * g.d0 / Math.max(10, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)), 3, 40);
  }
}
function lifeUp(e, p) {
  if (INPUT.joy && e.pointerId === INPUT.joy.id) { INPUT.joy = null; INPUT.runToggle = false; UI.joystick(null); }
  if (INPUT.g && INPUT.g.kind === 'lpinch') INPUT.g = { kind: 'none' };
}

// ---- Tastatur ----
function onKD(e) {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  INPUT.keys[e.code] = true;
  if (e.code === 'Escape') { if (UI.escape()) return; if (UIS.mode === 'mayor') toolCancel(); return; }
  if (UIS.mode === 'menu') return;
  if (e.code === 'Tab') { e.preventDefault(); setMode(UIS.mode === 'life' ? 'mayor' : 'life'); return; }
  if (UIS.mode === 'mayor') {
    if (e.code === 'KeyR') toolRotate();
    if (e.code === 'Space') { e.preventDefault(); setSpeed(G.speed ? 0 : 1); }
    if (e.code === 'Digit1') setSpeed(1); if (e.code === 'Digit2') setSpeed(2); if (e.code === 'Digit3') setSpeed(3);
    if (e.code === 'KeyB') toolSelect('bulldoze');
    if (e.code === 'Delete') toolSelect('bulldoze');
  } else {
    if (e.code === 'Space') { e.preventDefault(); INPUT.jump = true; }
    if (e.code === 'KeyE' && !e.repeat) UI.actionPress(0);
    if (e.code === 'KeyF' && !e.repeat) UI.vehicleKey();
    if (e.code === 'KeyP' || e.code === 'KeyH') UI.togglePhone();
    if (e.code === 'KeyM') UI.openPhoneApp('map');
    if (/^Digit[1-6]$/.test(e.code)) UI.actionPress(+e.code.slice(5) - 1);
  }
}
function readMoveInput() {
  const k = INPUT.keys;
  let x = 0, y = 0;
  if (k.KeyW || k.ArrowUp) y += 1;
  if (k.KeyS || k.ArrowDown) y -= 1;
  if (k.KeyA || k.ArrowLeft) x -= 1;
  if (k.KeyD || k.ArrowRight) x += 1;
  if (INPUT.joy) { x = INPUT.joy.x; y = INPUT.joy.y; }
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  INPUT.move.x = x; INPUT.move.y = y;
  INPUT.run = !!(k.ShiftLeft || k.ShiftRight) || INPUT.runToggle || UIS.runLock;
}

// ---- Kameraführung ----
function autoPitch(d) { return lerp(0.62, 1.12, clamp((d - 30) / 450, 0, 1)); }
function applyCamera() {
  const cam = R3.camera;
  const pitch = clamp(autoPitch(CAM.dist) + CAM.tilt, 0.3, 1.45);
  const d = CAM.dist;
  cam.position.set(CAM.tx + Math.sin(CAM.yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, CAM.tz + Math.cos(CAM.yaw) * Math.cos(pitch) * d);
  cam.lookAt(CAM.tx, 0, CAM.tz);
  cam.updateMatrixWorld();
}
function camBlocked(x, y, z) {
  const tx = Math.floor(x / TS), tz = Math.floor(z / TS);
  if (!inb(tx, tz)) return false;
  const b = bAt(idx(tx, tz));
  if (!b || walkableB(b)) return false;
  const m = 0.5;
  if (x < b.x * TS + m || x > (b.x + b.w) * TS - m || z < b.y * TS + m || z > (b.y + b.h) * TS - m) return false;
  return y < getModel(modelKeyOf(b)).h + 0.5;
}
const _camT = new THREE.Vector3(), _camP = new THREE.Vector3();
// Blickrichtung mit freier Sicht auf die Figur wählen
function bestLifeYaw(pref) {
  let best = pref, bestFree = -1;
  for (let k = 0; k < 8; k++) {
    // abwechselnd links/rechts von der Wunschrichtung probieren: 0, +45°, −45°, +90°, …
    const a = pref + (k === 0 ? 0 : Math.ceil(k / 2) * (k % 2 ? 1 : -1) * Math.PI / 4);
    let free = 0;
    for (let s = 1; s <= 10; s++) {
      const x = PL.x + Math.sin(a) * Math.cos(0.38) * s, z = PL.z + Math.cos(a) * Math.cos(0.38) * s, y = 1.45 + Math.sin(0.38) * s;
      if (camBlocked(x, y, z)) break;
      free = s;
    }
    if (free > bestFree) { bestFree = free; best = a; }
    if (free >= 10) break;
  }
  return best;
}
function updateCamera(dt) {
  const cam = R3.camera;
  readMoveInput();
  if (UIS.mode !== 'life') {
    if (UIS.mode === 'menu') CAM.yaw += dt * 0.04;
    const k = INPUT.keys;
    if (UIS.mode === 'mayor') {
      const sp = CAM.dist * 1.1 * dt;
      const fx = -Math.sin(CAM.yaw), fz = -Math.cos(CAM.yaw), rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
      if (k.KeyW || k.ArrowUp) { CAM.tx += fx * sp; CAM.tz += fz * sp; }
      if (k.KeyS || k.ArrowDown) { CAM.tx -= fx * sp; CAM.tz -= fz * sp; }
      if (k.KeyA || k.ArrowLeft) { CAM.tx -= rx * sp; CAM.tz -= rz * sp; }
      if (k.KeyD || k.ArrowRight) { CAM.tx += rx * sp; CAM.tz += rz * sp; }
      if (k.KeyQ) CAM.yaw += dt * 1.4;
      if (k.KeyE) CAM.yaw -= dt * 1.4;
      if (k.Equal || k.NumpadAdd) CAM.dDist = clamp(CAM.dDist * (1 - dt * 1.5), 18, 620);
      if (k.Minus || k.NumpadSubtract) CAM.dDist = clamp(CAM.dDist * (1 + dt * 1.5), 18, 620);
      clampCam();
    }
    CAM.dist = lerp(CAM.dist, CAM.dDist, 1 - Math.exp(-dt * 10));
    applyCamera();
    AG.focus.x = CAM.tx; AG.focus.z = CAM.tz;
  } else {
    // Verfolgerkamera
    const driving = !!PL.drive, riding = !!PL.ride;
    const tx = PL.x, tz = PL.z;
    let ty = driving || riding ? 1.6 : 1.45 + PL.y;
    if (document.body.dataset.mode === 'creator') ty = innerWidth < 700 ? 0.35 : 1.0;
    if ((driving || riding) && performance.now() - CAM.lastOrbit > 1500) {
      const h = driving ? PL.drive.h : (PL.ride.veh.h !== undefined ? PL.ride.veh.h : CAM.yaw - Math.PI);
      CAM.yaw = angLerp(CAM.yaw, h + Math.PI, Math.min(1, dt * 2.5));
    }
    const dist = driving ? Math.max(CAM.lifeDist, 10) : riding ? Math.max(CAM.lifeDist, 14) : CAM.lifeDist;
    let d = dist;
    const pitch = CAM.lifePitch;
    for (let s = 1; s <= 8; s++) {
      const dd = dist * s / 8;
      const x = tx + Math.sin(CAM.yaw) * Math.cos(pitch) * dd, z = tz + Math.cos(CAM.yaw) * Math.cos(pitch) * dd, y = ty + Math.sin(pitch) * dd;
      if (camBlocked(x, y, z)) { d = Math.max(2.2, dd - dist / 8); break; }
    }
    CAM.curLife = CAM.curLife === undefined ? d : lerp(CAM.curLife, d, 1 - Math.exp(-dt * (d < CAM.curLife ? 18 : 4)));
    const cd = CAM.curLife;
    _camT.set(tx, ty, tz);
    _camP.set(tx + Math.sin(CAM.yaw) * Math.cos(pitch) * cd, Math.max(0.6, ty + Math.sin(pitch) * cd), tz + Math.cos(CAM.yaw) * Math.cos(pitch) * cd);
    if (CAM.trans) {
      CAM.trans.t += dt / 1.2;
      const t = sstep(clamp(CAM.trans.t, 0, 1));
      cam.position.lerpVectors(CAM.trans.from, _camP, t);
      const look = CAM.trans.look.clone().lerp(_camT, t);
      cam.lookAt(look);
      if (CAM.trans.t >= 1) CAM.trans = null;
    } else { cam.position.copy(_camP); cam.lookAt(_camT); }
    cam.updateMatrixWorld();
    AG.focus.x = tx; AG.focus.z = tz;
  }
  // Nebel, Schatten, Clipping
  const life = UIS.mode === 'life';
  const viewD = life ? 120 : CAM.dist;
  R3.fog.near = life ? 160 : viewD * 1.6 + 150;
  R3.fog.far = life ? 700 : viewD * 4 + 900;
  cam.near = life ? 0.3 : Math.max(1, CAM.dist * 0.02);
  cam.far = 6000;
  cam.updateProjectionMatrix();
  R3.sky.position.copy(cam.position); R3.stars.position.copy(cam.position);
  const sz = life ? 70 : clamp(CAM.dist * 0.9, 60, 420);
  placeSunShadow(AG.focus.x, AG.focus.z, sz);
  R3.renderer.shadowMap.enabled = R3.quality === 'hoch' && (life || CAM.dist < 500);
}
function flyTo(x, z, dist) {
  if (UIS.mode === 'life') return;
  CAM.flyFrom = { x: CAM.tx, z: CAM.tz, t: 0, tx: x, tz: z };
  if (dist) CAM.dDist = dist;
}
function updateFly(dt) {
  const f = CAM.flyFrom;
  if (!f) return;
  f.t += dt / 0.8;
  const t = sstep(clamp(f.t, 0, 1));
  CAM.tx = lerp(f.x, f.tx, t); CAM.tz = lerp(f.z, f.tz, t);
  if (f.t >= 1) CAM.flyFrom = null;
}
