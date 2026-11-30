// ===== Lebensmodus-Oberfläche: Bedürfnisse, Aktionen, Handy, Editor =====
UI.initLife = function () {
  const act = $('actBtn');
  const down = e => { e.preventDefault(); UI.actionPress(0); };
  const up = e => { e.preventDefault(); UI.actionRelease(); };
  act.addEventListener('pointerdown', down); act.addEventListener('pointerup', up); act.addEventListener('pointercancel', up); act.addEventListener('pointerleave', up);
  $('phoneBtn').addEventListener('click', () => { SND.play('click'); UI.togglePhone(); });
  $('runBtn').addEventListener('click', () => { UIS.runLock = !UIS.runLock; $('runBtn').classList.toggle('on', UIS.runLock); SND.play('click'); });
  $('jumpBtn').addEventListener('pointerdown', e => { e.preventDefault(); INPUT.jump = true; });
  $('vehBtn').addEventListener('click', () => UI.vehicleKey());
  $('phoneClose').addEventListener('click', () => UI.togglePhone(false));
  $('phoneHome').addEventListener('click', () => UI.openPhoneApp(null));
  $('warpStop').addEventListener('click', () => endWarp(true));
};
const NEED_ICONS = { hunger: '🍽️', energy: '⚡', fun: '😊', hygiene: '🧼' };
UI.updateLife = function () {
  const p = G.player, n = p.needs;
  for (const k of ['hunger', 'energy', 'fun', 'hygiene']) {
    const el = document.querySelector('#needs [data-n="' + k + '"]');
    if (!el) continue;
    el.style.setProperty('--v', Math.round(n[k]) + '%');
    el.classList.toggle('low', n[k] < 20);
  }
  const job = p.job ? (p.duty ? '🦺 Im Dienst bis ' + timeStr(p.duty.until % 1440) : '💼 ' + jobTitle()) : '💼 Kein Job – schau dich um!';
  setText('jobChip', job);
  const home = G.blds.get(p.homeId);
  setText('homeChip', home ? (p.homeType === 'camper' ? '🚐 Wohnwagen' : (p.homeType === 'own' ? '🏡 ' : '🔑 ') + addressOf(home)) : '🏠 Kein Zuhause');
  // Ziel- bzw. Einsatzpfeil
  let target = null, label = '';
  if (PL.mission && !PL.mission.done) { const t = PL.mission.thief && !PL.mission.thief.caught ? PL.mission.thief : PL.mission; target = [t.x, t.z]; label = { fire: '🔥 Brand', crime: '🚨 Einbruch', med: '🚑 Notfall' }[PL.mission.type]; }
  else if (p.waypoint) { target = p.waypoint; label = '📍 ' + (p.wayLabel || 'Ziel'); }
  const wa = $('wayArrow');
  if (target) {
    wa.hidden = false;
    const ang = Math.atan2(target[0] - PL.x, target[1] - PL.z);
    const rel = ang - (CAM.yaw + Math.PI);
    $('wayIco').style.transform = 'rotate(' + (-rel * 180 / Math.PI + 180) + 'deg)';
    setText('wayTxt', label + ' · ' + Math.round(Math.hypot(target[0] - PL.x, target[1] - PL.z)) + ' m');
  } else wa.hidden = true;
  $('vehBtn').hidden = !(PL.drive || (p.car && p.carPos && Math.hypot(p.carPos.x - PL.x, p.carPos.z - PL.z) < 3.4) || (PL.svc && Math.hypot(PL.svc.x - PL.x, PL.svc.z - PL.z) < 4));
  $('vehBtn').innerHTML = icon('car', 24) + '<span>' + (PL.drive ? 'Aus' : 'Ein') + '</span>';
};
UI.vehicleKey = function () {
  const p = G.player;
  if (PL.drive) { if (PL.drive.kind !== 'own') PL.svc = { model: PL.drive.model, col: PL.drive.col, x: PL.drive.x, z: PL.drive.z, h: PL.drive.h, home: PL.drive.home }; stopDriving(); return; }
  if (p.car && p.carPos && Math.hypot(p.carPos.x - PL.x, p.carPos.z - PL.z) < 3.4) { startDriving('own', CARS[p.car.type].model, p.car.col, p.carPos.x, p.carPos.z, p.carPos.h); p.carPos = null; return; }
  if (PL.svc && Math.hypot(PL.svc.x - PL.x, PL.svc.z - PL.z) < 4) { const s = PL.svc; PL.svc = null; startDriving('svc', s.model, s.col, s.x, s.z, s.h, { home: s.home }); }
};

// ---- Kontextkarte ----
UI.refreshContext = function (force) {
  const card = $('ctxCard');
  if (UIS.mode !== 'life' || !G || !G.player.created || RT.warp) { card.hidden = true; UIS.actions = []; UI.actBtn(null); return; }
  const it = nearInteractions();
  const key = it ? it.key + '|' + it.actions.map(a => a.label).join('/') + '|' + (it.sub || '') : '';
  if (!force && key === UIS.ctxKey) return;
  UIS.ctxKey = key;
  UIS.actions = it ? it.actions : [];
  card.innerHTML = '';
  if (!it) { card.hidden = true; UI.actBtn(null); return; }
  card.append(h('b', { class: 'ct' }, it.title));
  if (it.sub) card.append(h('small', {}, it.sub));
  const row = h('div', { class: 'acts' });
  it.actions.forEach((a, i) => {
    const b = h('button', { class: 'act' + (a.disabled ? ' dis' : ''), type: 'button' }, h('span', {}, a.icon || ''), ' ' + a.label, !IS_TOUCH && i < 6 ? h('kbd', {}, i === 0 ? 'E' : String(i + 1)) : '');
    if (a.hold) {
      b.addEventListener('pointerdown', e => { e.preventDefault(); UI.startHold(a); });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => UI.actionRelease());
    } else b.addEventListener('click', () => { if (a.disabled) return; SND.play('click'); a.fn(); UI.refreshContext(true); });
    row.append(b);
  });
  card.append(row);
  card.hidden = false;
  UI.actBtn(it.actions.find(a => !a.disabled) || null);
};
UI.actBtn = function (a) {
  const b = $('actBtn');
  b.classList.toggle('idle', !a);
  b.innerHTML = a ? '<span class="ai">' + (a.icon || '✋') + '</span><small>' + esc(a.label.replace(/\s*\(.*\)$/, '').slice(0, 16)) + '</small>' : icon('hand', 30);
};
UI.actionPress = function (i) {
  if (UIS.mode !== 'life') return;
  const acts = UIS.actions.filter(a => !a.disabled);
  const a = i === 0 ? acts[0] : UIS.actions[i];
  if (!a || a.disabled) { if (i === 0) INPUT.jump = !PL.drive; return; }
  if (a.hold) { UI.startHold(a); return; }
  SND.play('click');
  a.fn();
  UI.refreshContext(true);
};
UI.startHold = function (a) {
  if (a.inc) { PL.spray = { inc: a.inc, rate: a.rate }; SND.water(true); }
  if (a.aid) PL.aid = { inc: a.aid, t: 0 };
  UIS.holding = a;
};
UI.actionRelease = function () {
  if (PL.spray) { PL.spray = null; SND.water(false); }
  PL.aid = null;
  UIS.holding = null;
};
UI.joystick = function (j) {
  const base = $('joy');
  if (!j) { base.hidden = true; return; }
  base.hidden = false;
  base.style.left = (j.cx - 56) + 'px'; base.style.top = (j.cy - 56) + 'px';
  $('joyKnob').style.transform = 'translate(' + (j.x * 46) + 'px,' + (-j.y * 46) + 'px)';
};
UI.warpOverlay = function (on) {
  $('warp').hidden = !on;
  if (on) { setText('warpLbl', RT.warp.label); }
  UI.refreshContext(true);
};
UI.updateWarp = function () { if (RT.warp) setText('warpTime', timeStr(G.min) + ' · ' + WEEKDAYS[G.day % 7]); };

// Ladenschilder in der Nähe
const LABELS = [];
UI.updateLabels = function () {
  const box = $('labels');
  if (UIS.mode !== 'life' || !G.player.created) { box.hidden = true; return; }
  box.hidden = false;
  const tx = Math.floor(PL.x / TS), tz = Math.floor(PL.z / TS), found = [];
  const seen = new Set();
  for (let y = tz - 5; y <= tz + 5; y++) for (let x = tx - 5; x <= tx + 5; x++) {
    if (!inb(x, y)) continue;
    const b = bAt(idx(x, y));
    if (!b || seen.has(b.id)) continue;
    seen.add(b.id);
    if (isGrow(b) && b.zone !== ZC && !(b.zone === ZA && b.lvl === 2) && b.id !== G.player.homeId) continue;
    const [cx, cz] = bCenter(b);
    const d = Math.hypot(cx - PL.x, cz - PL.z);
    if (d < 42) found.push([d, b, cx, cz]);
  }
  found.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < 6; k++) {
    let el = LABELS[k];
    if (!el) { el = h('div', { class: 'lbl' }); box.append(el); LABELS[k] = el; }
    const f = found[k];
    if (!f) { el.hidden = true; continue; }
    const b = f[1], hgt = Math.min(14, getModel(modelKeyOf(b)).h) + 1.2;
    const p = worldToScreen(f[2], hgt, f[3], {});
    if (!p.vis) { el.hidden = true; continue; }
    el.hidden = false;
    const txt = (b.id === G.player.homeId ? '🏠 ' : '') + bName(b);
    if (el.textContent !== txt) el.textContent = txt;
    el.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px) translate(-50%,-100%)';
    el.style.opacity = String(clamp(1.3 - f[0] / 40, 0.3, 1));
  }
};

// ---- Handy ----
UI.togglePhone = function (on) {
  const ph = $('phone');
  const show = on === undefined ? ph.hidden : on;
  if (show && (!G.player.created || UIS.mode !== 'life')) return;
  ph.hidden = !show;
  if (show) UI.openPhoneApp(null);
};
const APPS = [
  { k: 'map', n: 'Karte', i: '🗺️' }, { k: 'jobs', n: 'Jobs', i: '💼' }, { k: 'homes', n: 'Wohnen', i: '🏠' }, { k: 'transit', n: 'Bus & Bahn', i: '🚌' },
  { k: 'bag', n: 'Tasche', i: '🎒' }, { k: 'bank', n: 'Bank', i: '💶' }, { k: 'car', n: 'Auto', i: '🚗' }, { k: 'profile', n: 'Profil', i: '🙂' },
  { k: 'news', n: 'Stadtfunk', i: '💬' }, { k: 'ach', n: 'Erfolge', i: '🏆' }, { k: 'mayor', n: 'Rathaus', i: '🏛️' }, { k: 'menu', n: 'Spiel', i: '⚙️' },
];
UI.openPhoneApp = function (app) {
  if ($('phone').hidden) { if (!G.player.created || UIS.mode !== 'life') return; $('phone').hidden = false; }
  UIS.phoneApp = app;
  const body = $('phoneBody');
  body.innerHTML = '';
  setText('phTime', timeStr(G.min));
  const p = G.player;
  if (!app) {
    body.append(h('div', { class: 'phead' }, h('b', {}, p.name), h('small', {}, jobTitle() + ' · ' + fmtE(p.money))));
    const grid = h('div', { class: 'apps' });
    for (const a of APPS) { const b = h('button', { class: 'app', type: 'button' }, h('span', {}, a.i), a.n); b.addEventListener('click', () => { SND.play('click'); UI.openPhoneApp(a.k); }); grid.append(b); }
    body.append(grid);
    return;
  }
  const title = APPS.find(a => a.k === app);
  body.append(h('div', { class: 'ptitle' }, btn('‹', () => UI.openPhoneApp(null), 'back'), h('b', {}, title ? title.i + ' ' + title.n : '')));
  const sec = h('div', { class: 'pbody' });
  body.append(sec);
  const goBtn = (x, z, label) => btn('Hinführen', () => { p.waypoint = [x, z]; p.wayLabel = label; UI.togglePhone(false); notify('📍 Ziel: ' + label, 'info'); }, 'small');
  const near = (filter, max = 8) => {
    const out = [];
    for (const b of G.blds.values()) if (filter(b)) { const [cx, cz] = bCenter(b); out.push([Math.hypot(cx - PL.x, cz - PL.z), b, cx, cz]); }
    return out.sort((a, b) => a[0] - b[0]).slice(0, max);
  };
  if (app === 'map') {
    const cv = h('canvas', { width: 320, height: 320, class: 'pmap' });
    sec.append(cv, h('p', { class: 'muted' }, 'Tippe auf die Karte, um ein Ziel zu setzen. Gelb = du, Rosa = Ziel.'));
    const draw = () => {
      UI.drawMinimap();
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(UI._mcv, 0, 0, 320, 320);
      const k = 320 / (W * TS);
      if (p.waypoint) { c.fillStyle = '#ff3d7f'; c.beginPath(); c.arc(p.waypoint[0] * k, p.waypoint[1] * k, 6, 0, 7); c.fill(); }
      c.fillStyle = '#ffd21f'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(PL.x * k, PL.z * k, 6, 0, 7); c.fill(); c.stroke();
      const hb = G.blds.get(p.homeId);
      if (hb) { const [hx, hz] = bCenter(hb); c.font = '16px sans-serif'; c.fillText('🏠', hx * k - 8, hz * k + 6); }
      for (const inc of G.inc) if (!inc.done && inc.type !== 'garbage') { c.font = '14px sans-serif'; c.fillText(inc.type === 'fire' ? '🔥' : inc.type === 'crime' ? '🚨' : '🚑', inc.x * k - 7, inc.z * k + 5); }
    };
    draw();
    cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); p.waypoint = [(e.clientX - r.left) / r.width * W * TS, (e.clientY - r.top) / r.height * H * TS]; p.wayLabel = 'Markierung'; draw(); SND.play('click'); });
  } else if (app === 'jobs') {
    if (p.job) {
      const j = JOBS[p.job.type], wb = G.blds.get(p.job.bid);
      sec.append(h('div', { class: 'pcard' }, h('b', {}, jobTitle()), h('small', {}, (wb ? bName(wb) : '') + ' · ' + fmtE(j.pay[p.job.lvl]) + (j.duty ? ' pro Dienst + Prämien' : ' pro Schicht (' + j.hours[0] + '–' + j.hours[1] + ' Uhr)') + ' · ' + p.job.shifts + ' Schichten'),
        h('div', { class: 'row' }, wb ? goBtn(...bDoor(wb), 'Arbeit') : '', btn('Kündigen', () => UI.confirm('Job kündigen?', '', 'Kündigen', () => { if (p.duty) endDuty(true); p.job = null; applyLook(); UI.openPhoneApp('jobs'); }), 'small danger'))));
    }
    sec.append(h('p', { class: 'muted' }, 'Bildung: ' + EDU_NAMES[p.edu] + '. Offene Stellen in der Nähe:'));
    const seenT = new Set();
    for (const [d, b, cx, cz] of near(b => jobsAt(b).length > 0, 40)) {
      for (const t of jobsAt(b)) {
        if (seenT.has(t)) continue;
        seenT.add(t);
        const j = JOBS[t], ok = p.edu >= j.edu;
        sec.append(h('div', { class: 'pcard' + (ok ? '' : ' dim') }, h('b', {}, j.titles[0]), h('small', {}, bName(b) + ' · ' + Math.round(d) + ' m · ' + fmtE(j.pay[0]) + (j.duty ? ' + Einsätze' : '') + (ok ? '' : ' · braucht ' + EDU_NAMES[j.edu])), goBtn(...bDoor(b), j.titles[0])));
      }
    }
    if (!seenT.size) sec.append(h('p', {}, 'Noch keine Arbeitsplätze. Als Bürgermeister:in kannst du Gewerbe und Industrie bauen!'));
  } else if (app === 'homes') {
    const hb = G.blds.get(p.homeId);
    sec.append(h('div', { class: 'pcard' }, h('b', {}, 'Dein Zuhause'), h('small', {}, hb ? (p.homeType === 'camper' ? 'Wohnwagen (kostenlos)' : addressOf(hb) + (p.homeType === 'rent' ? ' · Miete ' + fmtE(p.rent) + '/Tag' : ' · Eigentum')) : 'keins'), hb ? goBtn(...bDoor(hb), 'Zuhause') : ''));
    for (const [d, b] of near(b => isGrow(b) && b.zone === ZR && !b.aband && b.id !== p.homeId, 8)) {
      sec.append(h('div', { class: 'pcard' }, h('b', {}, bName(b)), h('small', {}, Math.round(d) + ' m · ' + (b.lvl === 1 ? 'Kaufen ' + fmtE(housePrice(b)) + ' oder ' : '') + 'Miete ' + fmtE(rentPrice(b)) + '/Tag'), goBtn(...bDoor(b), bName(b))));
    }
  } else if (app === 'transit') {
    const lines = G.lines.filter(l => !l.editing);
    if (!lines.length) sec.append(h('p', {}, 'Es gibt noch keine Linien. Im Rathaus (Bürgermeistermodus) kannst du welche bauen.'));
    for (const l of lines) sec.append(h('div', { class: 'pcard' }, h('b', {}, (l.type === 'bus' ? '🚌 ' : '🚆 ') + l.name), h('small', {}, l.stops.map(t => (G.stops.get(t) || {}).name).join(' → '))));
    const ns = [...G.stops.entries()].map(([t, s]) => [Math.hypot(cw(tX(t)) - PL.x, cw(tY(t)) - PL.z), t, s]).sort((a, b) => a[0] - b[0])[0];
    if (ns) sec.append(h('div', { class: 'pcard' }, h('b', {}, 'Nächste Haltestelle: ' + ns[2].name), h('small', {}, Math.round(ns[0]) + ' m'), goBtn(cw(tX(ns[1])), cw(tY(ns[1])), ns[2].name)));
  } else if (app === 'bag') {
    const keys = Object.keys(p.inv).filter(k => p.inv[k] > 0);
    if (!keys.length) sec.append(h('p', {}, 'Leer.'));
    for (const k of keys) {
      const it = ITEMS[k];
      if (!it) continue;
      const edible = it.hunger || it.energy || it.fun || it.hygiene;
      sec.append(h('div', { class: 'pcard row' }, h('span', { class: 'ico' }, it.i), h('div', { class: 'grow' }, h('b', {}, it.n + ' ×' + p.inv[k])), edible ? btn(it.hunger ? 'Essen' : 'Benutzen', () => { eatItem(k, false); UI.openPhoneApp('bag'); }, 'small') : ''));
    }
  } else if (app === 'bank') {
    sec.append(h('div', { class: 'pcard' }, h('b', { class: 'big' }, fmtE(p.money)), h('small', {}, 'Insgesamt verdient: ' + fmtE(p.stats.earned))));
    sec.append(kv('Miete/Tag', fmtE(p.homeType === 'rent' ? p.rent : 0)), kv('Pacht/Tag', fmtE(p.fields.length * 15)), kv('Lohn', p.job ? fmtE(JOBS[p.job.type].pay[p.job.lvl]) : '–'), kv('Bürgermeistergehalt', fmtE(G.mayorSalary) + '/Tag'));
  } else if (app === 'car') {
    if (!p.car) { sec.append(h('p', {}, 'Du hast noch kein Auto. Im Autohaus kannst du eins kaufen.')); const cd = near(b => b.key === 'cardealer', 1)[0]; if (cd) sec.append(goBtn(...bDoor(cd[1]), 'Autohaus')); else sec.append(h('p', { class: 'muted' }, 'Es gibt noch kein Autohaus (ab 300 Einwohnern baubar).')); }
    else {
      sec.append(h('div', { class: 'pcard' }, h('b', {}, CARS[p.car.type].n), h('small', {}, p.carPos ? 'Geparkt' : 'Du fährst gerade')));
      sec.append(h('div', { class: 'row' }, btn('Auto herbeirufen', () => { callCar(); UI.togglePhone(false); }), p.carPos ? goBtn(p.carPos.x, p.carPos.z, 'Dein Auto') : ''));
    }
  } else if (app === 'profile') {
    sec.append(h('div', { class: 'pcard' }, h('b', { class: 'big' }, p.name), h('small', {}, jobTitle() + ' · Bildung: ' + EDU_NAMES[p.edu] + (p.eduProg ? ' (' + p.eduProg + ' Kurse)' : ''))));
    for (const k of ['hunger', 'energy', 'fun', 'hygiene']) sec.append(meter(NEED_ICONS[k] + ' ' + { hunger: 'Sattheit', energy: 'Energie', fun: 'Spaß', hygiene: 'Hygiene' }[k], p.needs[k] / 100));
    sec.append(h('div', { class: 'grid2' }, kv('Schichten', p.stats.shifts), kv('Feuer gelöscht', p.stats.fires), kv('Diebe gefasst', p.stats.thieves), kv('Erste Hilfe', p.stats.meds), kv('Ernten', p.stats.harvests), kv('Fahrten', p.stats.rides)));
    sec.append(btn('Aussehen ändern', () => { UI.togglePhone(false); UI.lookEditor('all', null); }));
  } else if (app === 'news') {
    if (!G.news.length) sec.append(h('p', {}, 'Noch ist es ruhig in der Stadt.'));
    for (const n of G.news.slice(0, 25)) sec.append(h('div', { class: 'pcard' + (n.g ? '' : ' warnc') }, h('b', {}, n.n), h('small', {}, 'Tag ' + (n.d + 1) + ', ' + timeStr(n.m)), h('p', {}, n.t)));
    if (LOG.length) { sec.append(h('h4', {}, 'Meldungen')); for (const l of LOG.slice(0, 15)) sec.append(h('small', { class: 'logl' }, l.text)); }
  } else if (app === 'ach') {
    for (const a of ACH) sec.append(h('div', { class: 'pcard row' + (G.ach[a.k] ? '' : ' dim') }, h('span', { class: 'ico' }, G.ach[a.k] ? a.i : '🔒'), h('div', { class: 'grow' }, h('b', {}, a.n), h('small', {}, a.d + (G.ach[a.k] ? ' · Tag ' + G.ach[a.k] : '')))));
  } else if (app === 'mayor') {
    sec.append(h('p', {}, 'Wechsle in den Bürgermeistermodus, um die Stadt zu bauen und zu verwalten.'), btn('🏛️ Zum Bürgermeistermodus', () => { UI.togglePhone(false); setMode('mayor'); }, 'primary'));
  } else if (app === 'menu') {
    UI.togglePhone(false); UI.openGameMenu();
  }
};

// ---- Charakter-Editor ----
UI.openCreator = function (onDone) {
  const p = G.player;
  PL.active = true;
  playerSpawnIfNeeded();
  if (!PL.group) buildCharacter();
  applyLook();
  UIS.prevMode = UIS.mode;
  UIS.mode = 'life'; document.body.dataset.mode = 'creator';
  CAM.yaw = bestLifeYaw(PL.h); PL.h = CAM.yaw; CAM.curLife = undefined;
  CAM.lifeDist = 3.6; CAM.lifePitch = 0.12; CAM.trans = { from: R3.camera.position.clone(), look: new THREE.Vector3(CAM.tx, 0, CAM.tz), t: 0 };
  UI.lookEditor('all', null, true, onDone);
};
UI.lookEditor = function (kind, onPay, first, onDone) {
  const p = G.player, L = p.look, backup = JSON.parse(JSON.stringify(L));
  const box = $('creator'), body = $('creatorBody');
  body.innerHTML = '';
  body.append(h('h2', {}, first ? 'Wer bist du?' : kind === 'hair' ? 'Friseur' : kind === 'clothes' ? 'Modegeschäft' : 'Dein Aussehen'));
  if (first) body.append(h('p', { class: 'muted' }, 'Erstelle deinen Charakter. Du kannst als Bürger:in in deiner Stadt leben, arbeiten, einkaufen, gärtnern und Bus fahren.'));
  const sw = (title, arr, key) => {
    const row = h('div', { class: 'swatches' });
    for (const c of arr) {
      const s = h('button', { class: 'sw' + (L[key] === c ? ' on' : ''), type: 'button', style: 'background:#' + c.toString(16).padStart(6, '0'), 'aria-label': title });
      s.addEventListener('click', () => { L[key] = c; row.querySelectorAll('.sw').forEach(x => x.classList.remove('on')); s.classList.add('on'); applyLook(); SND.play('click'); });
      row.append(s);
    }
    return h('div', { class: 'opt' }, h('b', {}, title), row);
  };
  const chips = (title, arr, key, names) => {
    const row = h('div', { class: 'chips' });
    for (const c of arr) {
      const s = h('button', { class: 'chip' + (L[key] === c ? ' on' : ''), type: 'button' }, names ? names[c] : c);
      s.addEventListener('click', () => { L[key] = c; row.querySelectorAll('.chip').forEach(x => x.classList.remove('on')); s.classList.add('on'); applyLook(); SND.play('click'); });
      row.append(s);
    }
    return h('div', { class: 'opt' }, h('b', {}, title), row);
  };
  let nameIn = null;
  if (first) {
    nameIn = h('input', { id: 'pname', value: p.name || pick(FIRSTNAMES), maxlength: 20, 'aria-label': 'Name', autocomplete: 'off' });
    body.append(h('div', { class: 'opt' }, h('b', {}, 'Name'), nameIn));
  }
  if (kind === 'all') body.append(sw('Hautfarbe', SKIN, 'skin'));
  if (kind === 'all' || kind === 'hair') body.append(chips('Frisur', HAIRS, 'hairStyle', HAIR_NAMES), sw('Haarfarbe', HAIRC, 'hair'));
  if (kind === 'all' || kind === 'clothes') body.append(sw('Oberteil', CLOTH, 'shirt'), sw('Hose', CLOTH, 'pants'), chips('Kopfbedeckung', HATS, 'hat', HAT_NAMES), sw('Farbe der Kopfbedeckung', CLOTH, 'hatColor'));
  if (kind === 'all') body.append(chips('Statur', [0, 1, 2], 'body', { 0: 'Schmal', 1: 'Normal', 2: 'Kräftig' }));
  const done = () => {
    if (first) { p.name = (nameIn.value || '').trim().slice(0, 20) || 'Alex'; p.created = true; }
    box.hidden = true;
    if (onPay) onPay();
    if (first) { document.body.dataset.mode = 'life'; UIS.mode = 'mayor'; setMode('life'); CAM.lifeDist = 9; CAM.lifePitch = 0.38; showModal('Willkommen, ' + p.name + '!', 'Du wohnst erstmal im Wohnwagen. Steuere mit ' + (IS_TOUCH ? 'dem Joystick (linke Bildschirmseite)' : 'W A S D, Maus zum Umsehen, E für Aktionen') + '. Im Handy findest du Jobs, Wohnungen und die Karte. Tipp: Kauf dir etwas zu essen!', [{ t: 'Los geht\'s!' }]); if (onDone) onDone(); }
    else { document.body.dataset.mode = UIS.mode; CAM.lifeDist = 9; CAM.lifePitch = 0.38; }
    SND.play('fanfare');
  };
  const row = h('div', { class: 'row end' });
  if (!first) row.append(btn('Abbrechen', () => { Object.assign(L, backup); applyLook(); box.hidden = true; document.body.dataset.mode = UIS.mode; CAM.lifeDist = 9; CAM.lifePitch = 0.38; }));
  else row.append(btn('Zurück', () => { box.hidden = true; UIS.mode = 'mayor'; PL.active = false; document.body.dataset.mode = 'mayor'; setMode('mayor'); }));
  row.append(btn(first ? 'Los geht\'s!' : onPay ? 'Kaufen' : 'Fertig', done, 'primary'));
  body.append(row);
  box.hidden = false;
  if (!first) { document.body.dataset.mode = 'creator'; CAM.yaw = PL.h; CAM.lifeDist = 3.6; CAM.lifePitch = 0.12; }
};
