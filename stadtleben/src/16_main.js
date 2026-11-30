// ===== Hauptschleife & Start =====
const CLOCK = { last: 0, t: 0, ui: 0, ctx: 0, mini: 0, icons: 0, tstat: 0, save: 0, spawn: 0, snd: 0 };
const RAIN = { mesh: null, n: 700, pos: null };
function initRain() {
  const n = RAIN.n, pos = new Float32Array(n * 6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  RAIN.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaac4dd, transparent: true, opacity: 0.5, depthWrite: false }));
  RAIN.mesh.frustumCulled = false; RAIN.mesh.visible = false; RAIN.pos = pos;
  for (let i = 0; i < n; i++) RAIN.pos[i * 6 + 1] = -1;
  R3.scene.add(RAIN.mesh);
}
function updateRain(dt) {
  const r = G ? G.weather.rain : 0;
  RAIN.mesh.visible = r > 0.05;
  if (!RAIN.mesh.visible) return;
  RAIN.mesh.material.opacity = 0.2 + r * 0.45;
  const cam = R3.camera.position, P = RAIN.pos, span = UIS.mode === 'life' ? 50 : Math.min(260, CAM.dist * 1.2);
  const fx = UIS.mode === 'life' ? PL.x : CAM.tx, fz = UIS.mode === 'life' ? PL.z : CAM.tz;
  const top = UIS.mode === 'life' ? 30 : Math.min(cam.y, 160);
  const active = Math.floor(RAIN.n * r);
  for (let i = 0; i < RAIN.n; i++) {
    const o = i * 6;
    if (i >= active) { P[o + 1] = P[o + 4] = -50; continue; }
    if (P[o + 1] <= 0) { const x = fx + (Math.random() - 0.5) * span * 2, z = fz + (Math.random() - 0.5) * span * 2, y = Math.random() * top; P[o] = x; P[o + 1] = y; P[o + 2] = z; }
    P[o + 1] -= dt * 34; P[o] += dt * 2;
    P[o + 3] = P[o] + 0.15; P[o + 4] = P[o + 1] + 1.1; P[o + 5] = P[o + 2];
  }
  RAIN.mesh.geometry.attributes.position.needsUpdate = true;
}
const _rm = new THREE.Matrix4(), _rr = new THREE.Matrix4(), _rt = new THREE.Matrix4();
function updateRotors(dt) {
  const hub = MODEL_META.wind.rotor;
  for (const b of bList()) {
    if (!b.rotor || b.rotor.slot < 0) continue;
    b.rotorAng = (b.rotorAng || 0) + dt * (b.aband || !b.pw && false ? 0 : (0.6 + G.weather.wind * 2.4));
    _rt.makeTranslation(hub[0], hub[1], hub[2]); _rr.makeRotationZ(b.rotorAng);
    _rm.copy(b.mat).multiply(_rt).multiply(_rr);
    b.rotor.pool.setMatrix(b.rotor.slot, _rm);
  }
}
const EXTRA_PEDS = [];
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (ts - CLOCK.last) / 1000 || 0.016);
  CLOCK.last = ts;
  if (G && T) gameStep(dt, true);
  R3.renderer.render(R3.scene, R3.camera);
}
// Ein Spielschritt (ohne Zeichnen); visual=false für schnelle Tests
function gameStep(dt, visual) {
  CLOCK.t += dt;
  const blocking = UI.blocking() && UIS.mode !== 'menu';
  let mult = UIS.mode === 'menu' ? 1 : SPEEDS[G.speed];
  if (RT.warp) mult = RT.warp.mult;
  else if (blocking) mult = 0;
  const dMin = dt * MIN_PER_SEC * mult;
  try {
    if (dMin > 0) simAdvance(dMin);
    const adt = dt * Math.min(mult, 3);
    if (RT.dirty.lines) syncLines();
    if (mult > 0) {
      CLOCK.spawn += adt;
      while (CLOCK.spawn > 0.12) { CLOCK.spawn -= 0.12; trafficSpawn(); }
      updateVehicles(adt);
      updateTrains(adt);
      const pedTarget = UIS.mode === 'life' ? Math.min(AG.maxPeds, 8 + G.stats.pop / 6) : (CAM.dist < 160 ? Math.min(AG.maxPeds * 0.6, G.stats.pop / 8) : 0);
      updatePeds(adt, pedTarget);
      decayTraffic(adt);
      updateIncidents(dMin, adt);
      fxUpdate(adt);
    }
    updatePlayer(blocking && !RT.warp ? 0 : dt, dMin);
    if (!visual) return;
    updateRotors(dt * (mult > 0 ? 1 : 0));
    PART.update(mult > 0 ? dt : 0);
    updateClouds(dt);
    updateEnvironment(G.min, G.weather.rain);
    updateRain(dt);
    updateFly(dt);
    updateCamera(dt);
    // Zusatzfahrzeuge (Züge, Rotoren)
    const extra = RT.extraVeh || (RT.extraVeh = []);
    extra.length = 0;
    trainCars(extra);
    for (const v of AG.list) if (v.type === 'heli') extra.push({ model: 'helirotor', x: v.x, y: v.y + 2.45, z: v.z, h: v.spin, col: 0xffffff });
    renderVehicles(CLOCK.t);
    EXTRA_PEDS.length = 0;
    stopCrowds(EXTRA_PEDS);
    for (const inc of G.inc) if (inc.thief && !inc.thief.caught && !inc.thief.gone && !inc.done) EXTRA_PEDS.push(inc.thief);
    renderPeds(EXTRA_PEDS);
    // Oberfläche
    CLOCK.ui += dt; CLOCK.ctx += dt; CLOCK.mini += dt; CLOCK.icons += dt; CLOCK.tstat += dt; CLOCK.save += dt; CLOCK.snd += dt;
    if (CLOCK.ui > 0.25) { CLOCK.ui = 0; UI.update(); UI.updateWarp(); }
    if (CLOCK.ctx > 0.16) { CLOCK.ctx = 0; UI.refreshContext(false); }
    if (CLOCK.mini > 1) { CLOCK.mini = 0; UI.drawMinimap(); }
    if (CLOCK.icons > 0.2) { CLOCK.icons = 0; UI.updateIcons(CLOCK.t); }
    if (CLOCK.tstat > 2) { CLOCK.tstat = 0; transitStats(); }
    if (CLOCK.snd > 1) { CLOCK.snd = 0; SND.rain(G.weather.rain); }
    if (CLOCK.save > 150) { CLOCK.save = 0; autoSave(); }
    UI.updateLabels();
  } catch (e) {
    if (!RT.errShown) { RT.errShown = true; console.error(e); }
  }
}
function boot(hot) {
  try {
    initRenderer($('stage'));
  } catch (e) {
    $('loading').hidden = true;
    $('nogl').hidden = false;
    return;
  }
  SND.init();
  UI.init();
  initInput();
  initRain();
  setQuality(R3.quality);
  const restore = hot && hot.save;
  if (restore) {
    try { loadGame(hot.save); UI.loading(false); UIS.mode = 'mayor'; setMode(hot.mode === 'life' ? 'life' : 'mayor'); }
    catch (e) { console.error(e); RT.silent = true; newWorld({ seed: 424242, mapType: 'fluss', name: 'Sonnenfeld' }, 'demo'); RT.silent = false; UI.loading(false); UI.showMenu(); }
  } else {
    RT.silent = true;
    newWorld({ seed: 424242, mapType: 'fluss', name: 'Sonnenfeld' }, 'demo');
    RT.silent = false;
    UI.loading(false);
    UI.showMenu();
  }
  cloudInit();
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autoSave(); });
  addEventListener('pagehide', () => autoSave());
  window.__stadt = { G: () => G, T: () => T, PL, CAM, UIS, TOOL, AG, TR, R3, SIM, RT, api: { toolSelect, toolTap, toolDragStart, toolDragMove, toolDragEnd, setMode, setSpeed, startNewGame, newWorld, saveGame, loadGame, serialize, placeBuilding, startFire, startCrime, startMed, simAdvance, fastForward, nearInteractions, UI, sleepAction, waitForVehicle, workShift, applyJob, startDuty, endWarp,
    step: (n, dt = 1 / 30) => { for (let k = 0; k < n; k++) gameStep(dt, false); } } };
  requestAnimationFrame(frame);
}
{
  const hotApi = window.claude && window.claude.hot;
  if (hotApi && typeof hotApi.snapshot === 'function') hotApi.snapshot(() => (G && UIS.mode !== 'menu') ? { save: serialize(), mode: UIS.mode } : {});
  if (hotApi && typeof hotApi.ready === 'function') hotApi.ready(boot);
  else boot((hotApi && hotApi.data) || {});
}
