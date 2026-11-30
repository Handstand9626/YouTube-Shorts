// ===== Welt anlegen, Speichern & Laden (lokal, Cloud, Datei) =====
const SAVE_KEY = 'stadtleben.save.v1', META_KEY = 'stadtleben.meta.v1', SET_KEY = 'stadtleben.settings';
const TILE_KEYS = ['terrain', 'road', 'rail', 'pline', 'zone', 'tree', 'stop'];
const SAVE_B_KEYS = ['id', 'key', 'x', 'y', 'w', 'h', 'rot', 'lvl', 'mv', 'tint', 'occ', 'happy', 'zone', 'shop', 'shopName', 'owner', 'crop', 'growth', 'plot',
  'aband', 'abandT', 'burn', 'vehFree', 'heliFree', 'busCap', 'noPw', 'noWa', 'badT', 'age', 'name'];

function loadSetting(k, def) { try { const s = JSON.parse(localStorage.getItem(SET_KEY) || '{}'); return s[k] === undefined ? def : s[k]; } catch (_) { return def; } }
function saveSetting(k, v) { try { const s = JSON.parse(localStorage.getItem(SET_KEY) || '{}'); s[k] = v; localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch (_) { } }
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

// ---- Welt ----
function clearWorld() {
  for (const p of R3.pools.values()) p.clear();
  if (GHOST.mesh) { R3.scene.remove(GHOST.mesh); GHOST.mesh = null; }
  PART.clear();
  AG.list.length = 0; AG.peds.length = 0; TR.trains = []; TR.rt.clear();
  if (PL.group) PL.group.visible = false;
  for (const k in PL.vehMeshes) PL.vehMeshes[k].visible = false;
  Object.assign(PL, { drive: null, ride: null, wait: null, spray: null, aid: null, mission: null, svc: null, active: false, inside: false, mode: 'walk', x: 0, z: 0 });
  RT.warp = null; $('warp').hidden = true;
  SIM.blistSize = -1; AG.listSize = -1; STN.size = -1; SIM.compPw = null;
  RT.zoneFree = { 1: [], 2: [], 3: [], 4: [] };
  RT.acc = { growth: 0, econ: 0, util: 0, cov: 0, events: 0, hour: 0, day: 0 };
  LOG.length = 0;
  for (const k in THR) delete THR[k];
  TOOL.id = 'select'; TOOL.kind = 'tap'; TOOL.line = null; TOOL.drag = null;
  UIS.overlay = 'none';
}
function computeNearWater() {
  T.nearWater.fill(0);
  for (let i = 0; i < NT; i++) {
    if (T.terrain[i] === 1) continue;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1 && !T.nearWater[i]; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && inb(nx, ny) && T.terrain[idx(nx, ny)] === 1) { T.nearWater[i] = 1; break; }
    }
  }
}
function finishWorldSetup() {
  recomputeRoads(); countInfra();
  buildGround(); rebuildRoads(); rebuildTrees(); buildClouds(); rebuildStops();
  utilityTick(0); coverageTick(); landValueTick(); transitStats();
  RT.dirty.lines = true; RT.dirty.trees = false;
  const y0 = G.entry >= 0 ? tY(G.entry) : H / 2;
  CAM.tx = cw(G.stats.pop > 0 ? 24 : 14); CAM.tz = cw(y0); CAM.yaw = 0.7; CAM.tilt = 0;
  CAM.dist = CAM.dDist = G.stats.pop > 0 ? 230 : 170;
  applyCamera();
}
function newWorld(opts, start) {
  clearWorld();
  newGameState(opts);
  genMap();
  recomputeRoads();
  if (start === 'town' || start === 'demo') {
    const was = RT.silent; RT.silent = true;
    buildStarterTown(start);
    RT.silent = was;
  }
  const y0 = tY(G.entry);
  const camper = placeCamper(11, y0 - 2);
  if (camper) G.player.homeId = camper.id;
  finishWorldSetup();
  if (start === 'town') { tutorialCheck(true); }
  RT.lastSave = 0;
}

// ---- Serialisieren ----
function serialize() {
  const tiles = {};
  for (const k of TILE_KEYS) tiles[k] = b64(T[k]);
  tiles.street = b64(new Uint8Array(T.street.buffer.slice(0)));
  const blds = [];
  for (const b of G.blds.values()) { const o = {}; for (const k of SAVE_B_KEYS) if (b[k] !== undefined && b[k] !== null) o[k] = b[k]; blds.push(o); }
  const lines = G.lines.filter(l => !l.editing).map(l => ({ id: l.id, type: l.type, name: l.name, color: l.color, stops: l.stops.slice(), vehicles: l.vehicles }));
  const g = {};
  for (const k of ['v', 'name', 'seed', 'mapType', 'W', 'H', 'day', 'min', 'speed', 'money', 'taxes', 'budget', 'mayorSalary', 'loans', 'milestone', 'nextId', 'nextLine', 'nextInc', 'streets', 'entry', 'demand', 'stats', 'hist', 'tut', 'ach', 'flags', 'news', 'weather', 'player']) g[k] = G[k];
  g.tiles = tiles; g.blds = blds; g.lines = lines; g.stops = [...G.stops.entries()].map(([t, s]) => [t, { type: s.type, name: s.name, waiting: Math.round(s.waiting) }]);
  g.savedAt = Date.now();
  return JSON.parse(JSON.stringify(g));
}
function loadGame(o) {
  if (!o || !o.tiles || !o.blds) throw new Error('Kein gültiger Spielstand');
  clearWorld();
  newGameState({ W: o.W, H: o.H, name: o.name, seed: o.seed, mapType: o.mapType });
  for (const k of TILE_KEYS) T[k].set(unb64(o.tiles[k]));
  T.street.set(new Uint16Array(unb64(o.tiles.street).buffer));
  const skip = new Set(['tiles', 'blds', 'lines', 'stops', 'player']);
  for (const k in o) if (!skip.has(k)) G[k] = o[k];
  G.player = Object.assign(newPlayer(), o.player || {});
  G.player.needs = Object.assign(newPlayer().needs, (o.player || {}).needs || {});
  G.inc = [];
  computeNearWater();
  for (const s of o.blds) {
    const b = Object.assign({ pw: 1, wa: 1, sew: 1, garb: 1, noPw: 0, noWa: 0, badT: 0, aband: 0, fire: 0, burn: 0, access: -1, age: 0, occ: 0, happy: 60, lvl: 1, mv: 0, tint: 0xffffff }, s);
    b.fire = 0;
    for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) if (inb(xx, yy)) T.bld[idx(xx, yy)] = b.id;
    G.blds.set(b.id, b);
  }
  G.stops = new Map((o.stops || []).map(([t, s]) => [t, Object.assign({ waiting: 0, lines: [] }, s)]));
  G.lines = (o.lines || []).map(l => Object.assign({ broken: false, riders: 0, editing: false }, l));
  recomputeRoads();
  for (const b of G.blds.values()) addVisual(b);
  finishWorldSetup();
  if (G.player.created) { CAM.tx = G.player.x || CAM.tx; CAM.tz = G.player.z || CAM.tz; }
  UI.updateSpeedBtns();
  RT.lastSave = o.savedAt || 0;
}

// ---- Lokal ----
function localSaveInfo() { try { const m = JSON.parse(localStorage.getItem(META_KEY) || 'null'); return m && m.name ? m : null; } catch (_) { return null; } }
function localLoad() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (_) { return null; } }
async function saveGame(silent) {
  if (!G || UIS.mode === 'menu') return false;
  let o, str;
  try { o = serialize(); str = JSON.stringify(o); } catch (e) { console.error(e); return false; }
  const meta = { name: G.name, pop: G.stats.pop, day: G.day, savedAt: o.savedAt };
  let ok = false;
  try { localStorage.setItem(SAVE_KEY, str); localStorage.setItem(META_KEY, JSON.stringify(meta)); ok = true; } catch (_) { }
  RT.lastSave = Date.now();
  const cl = cloudSave(str, meta, !silent);
  if (!silent) {
    notify(ok ? '💾 Gespeichert.' : '⚠️ Auf diesem Gerät konnte nicht gespeichert werden.', ok ? 'good' : 'warn');
    if (await cl) notify('☁️ Auch in deinem Konto gespeichert.', 'good');
  }
  return ok;
}
function autoSave() { if (UIS.mode !== 'menu') saveGame(true); }

// ---- Cloud (privater Speicher je Person) ----
const CLOUD = { db: null, uid: null, ready: false, info: null, busy: false, lastAt: 0 };
async function cloudInit() {
  try {
    const cl = window.claude;
    if (!cl || typeof cl.use !== 'function') return;
    const [db, user] = await Promise.all([cl.use('db'), cl.use('user')]);
    if (!db || !user) return;
    const uid = await user.id();
    if (!uid) return;
    CLOUD.db = db; CLOUD.uid = uid; CLOUD.ready = true;
    const m = await db.doc('data/users/' + uid + '/meta').get();
    if (m.exists) CLOUD.info = Object.assign({}, m.data());
    if (UIS.mode === 'menu' && !$('menu').hidden && $('menuBox').querySelector('h1')) UI.showMenu();
  } catch (e) { CLOUD.ready = false; }
}
async function gzip64(str) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('gzip'), w = cs.writable.getWriter();
  w.write(new TextEncoder().encode(str)); w.close();
  return b64(new Uint8Array(await new Response(cs.readable).arrayBuffer()));
}
async function gunzip64(s) {
  const ds = new DecompressionStream('gzip'), w = ds.writable.getWriter();
  w.write(unb64(s)); w.close();
  return await new Response(ds.readable).text();
}
async function cloudSave(str, meta, force) {
  if (!CLOUD.ready || CLOUD.busy) return false;
  if (!force && Date.now() - CLOUD.lastAt < 90000) return false;
  CLOUD.busy = true;
  try {
    let data = await gzip64(str), gz = true;
    if (!data) { data = str; gz = false; }
    const CH = 180000, n = Math.ceil(data.length / CH);
    const base = 'data/users/' + CLOUD.uid + '/';
    for (let k = 0; k < n; k++) await CLOUD.db.doc(base + 'save_' + k).set({ d: data.slice(k * CH, (k + 1) * CH) });
    const m = Object.assign({ n, gz }, meta);
    await CLOUD.db.doc(base + 'meta').set(m);
    CLOUD.info = m; CLOUD.lastAt = Date.now();
    return true;
  } catch (e) { console.warn('Cloud-Speichern fehlgeschlagen', e && e.code); return false; }
  finally { CLOUD.busy = false; }
}
async function cloudLoad() {
  if (!CLOUD.ready) return null;
  const base = 'data/users/' + CLOUD.uid + '/';
  const m = await CLOUD.db.doc(base + 'meta').get();
  if (!m.exists) return null;
  const meta = m.data();
  let data = '';
  for (let k = 0; k < meta.n; k++) { const d = await CLOUD.db.doc(base + 'save_' + k).get(); if (!d.exists) throw new Error('Teil fehlt'); data += d.data().d; }
  return JSON.parse(meta.gz ? await gunzip64(data) : data);
}

// ---- Datei ----
async function exportFile() {
  if (!G) return;
  const str = JSON.stringify(serialize());
  const fname = 'Stadtleben-' + G.name.replace(/[^\wäöüÄÖÜß-]+/g, '_') + '-Tag' + (G.day + 1) + '.json';
  try {
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (dl) { await dl.save({ filename: fname, data: str }); notify('📤 Datei gespeichert.', 'good'); return; }
  } catch (e) { if (e && e.code === 'declined') return; }
  try {
    const a = h('a', { href: URL.createObjectURL(new Blob([str], { type: 'application/json' })), download: fname });
    document.body.append(a); a.click(); a.remove();
    notify('📤 Datei wird heruntergeladen.', 'good');
  } catch (_) { notify('⚠️ Export ist hier nicht möglich.', 'warn'); }
}
function importFile() {
  const inp = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
  document.body.append(inp);
  inp.addEventListener('change', () => {
    const f = inp.files && inp.files[0];
    inp.remove();
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const o = JSON.parse(String(rd.result));
        UI.hideMenu(); UI.closeSheet();
        loadGame(o);
        setMode('mayor');
        notify('📂 Spielstand geladen: ' + G.name, 'good');
        saveGame(true);
      } catch (e) { showModal('Datei ungültig', 'Das ist kein Stadtleben-Spielstand.', [{ t: 'OK' }]); }
    };
    rd.readAsText(f);
  });
  inp.click();
}
