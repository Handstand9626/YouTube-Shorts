// ===== Oberfläche: HUD, Bauleiste, Tafeln, Meldungen =====
const UIS = { mode: 'menu', overlay: 'none', showZonesUnder: false, cat: null, runLock: false, minimap: true, actions: [], ctxKey: '', sheetFn: null, phoneApp: null, holding: null };
const UI = {};
const $ = id => document.getElementById(id);

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) {
    if (c === null || c === undefined || c === false || c === '') continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}
function btn(label, fn, cls, attrs) {
  const b = h('button', Object.assign({ class: 'btn ' + (cls || ''), type: 'button' }, attrs || {}), label);
  b.addEventListener('click', e => { e.stopPropagation(); SND.play('click'); fn(e); });
  return b;
}
const ICO = {
  road: '<path d="M8 3 4 21M16 3l4 18"/><path d="M12 5v3M12 11v3M12 17v3"/>',
  zone: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
  power: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  water: '<path d="M12 3C8 9 6 12 6 15a6 6 0 0 0 12 0c0-3-2-6-6-12z"/>',
  fire: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 3-3 4-4 4 0-3-1-5-3-7 0 4-4 7-4 12 0 4 4 7 8 7z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  edu: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 18v3M16 18v3"/>',
  tree: '<path d="M12 2l6 9h-3l4 6H5l4-6H6z"/><path d="M12 17v5"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  euro: '<path d="M17 6a7 7 0 1 0 0 12M4 10h9M4 14h9"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  person: '<circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M7 11h10M12 15l-3 6M12 15l3 6"/>',
  mayor: '<path d="M3 21h18M5 18h14M6 18v-8M10 18v-8M14 18v-8M18 18v-8M3 10l9-6 9 6z"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4l12 8-12 8z"/>',
  ff: '<path d="M3 5l8 7-8 7zM12 5l8 7-8 7z"/>',
  fff: '<path d="M2 6l6 6-6 6zM9 6l6 6-6 6zM16 6l6 6-6 6z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  car: '<path d="M3 13l2-5h14l2 5v5h-3v-2H6v2H3z"/>',
  run: '<circle cx="14" cy="4" r="2"/><path d="M10 9l4-2 2 4 3 1M13 11l-3 4-4-1M12 13l2 4-1 4"/>',
  map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  bell: '<path d="M18 16v-5a6 6 0 0 0-12 0v5l-2 2h16z"/><path d="M10 21h4"/>',
  hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5a1.5 1.5 0 0 1 3 0v8c0 5-3 8-7 8s-6-3-7-6l-1-3a1.5 1.5 0 0 1 3-1l1 2"/>',
  jump: '<path d="M12 20V5M6 11l6-6 6 6"/>',
  demolish: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10h14M8 21l2-4M16 21l-2-4"/>',
};
const icon = (k, s = 22) => '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICO[k] || '') + '</svg>';
const ITEM_ICON = {
  road: '🛣️', bigroad: '🚦', rail: '🛤️', pline: '🔌', bulldoze: '🚜', zoneR: '🏠', zoneC: '🏪', zoneI: '🏭', zoneA: '🌾', dezone: '❌', tree: '🌲',
  busline: '🔵', trainline: '🟢', lines: '📋', wind: '🌬️', coal: '🪨', solar: '☀️', nuclear: '☢️', pump: '🚰', watertower: '🗼', outlet: '🕳️', sewage: '♻️',
  landfill: '🗑️', incinerator: '🔥', recycling: '♻️', firestation: '🚒', firehq: '🧯', police: '🚓', policehq: '🚔', clinic: '🩺', hospital: '🏥',
  school: '🏫', highschool: '🎒', university: '🎓', park: '🌳', garden: '🥕', playground: '🛝', plaza: '⛲', bigpark: '🏞️', pool: '🏊', cinema: '🎬',
  stadium: '🏟️', tvtower: '📡', cityhall: '🏛️', market: '🍎', greenhouse: '🌱', cardealer: '🚗', busdepot: '🚌', busstop: '🚏', station: '🚉',
};

// ---- Initialisierung ----
UI.init = function () {
  const cats = $('cats');
  const extra = [{ id: 'views', name: 'Ansicht', icon: 'eye' }, { id: 'budget', name: 'Finanzen', icon: 'euro' }, { id: 'stats', name: 'Statistik', icon: 'chart' }];
  for (const c of [...CATS, ...extra]) {
    const b = h('button', { class: 'cat', type: 'button', 'data-cat': c.id, html: icon(c.icon, 24) + '<span>' + c.name + '</span>' });
    b.addEventListener('click', () => { SND.play('click'); UI.openCat(c.id); });
    cats.append(b);
  }
  document.querySelectorAll('#speed button').forEach(b => b.addEventListener('click', () => { SND.play('click'); setSpeed(+b.dataset.s); }));
  $('menuBtn').addEventListener('click', () => { SND.play('click'); UI.openGameMenu(); });
  $('cityBtn').addEventListener('click', () => { SND.play('click'); UI.openStats(); });
  $('happyPill').addEventListener('click', () => { SND.play('click'); UI.openStats(); });
  $('moneyPill').addEventListener('click', () => { SND.play('click'); if (UIS.mode === 'mayor') UI.openBudget(); else UI.openPhoneApp('bank'); });
  $('modeBtn').addEventListener('click', () => { SND.play('click'); setMode(UIS.mode === 'life' ? 'mayor' : 'life'); });
  $('sheetClose').addEventListener('click', () => { SND.play('click'); UI.closeSheet(); });
  $('hintRot').addEventListener('click', () => toolRotate());
  $('hintX').addEventListener('click', () => toolCancel());
  $('tutClose').addEventListener('click', () => { G.tut.hidden = !G.tut.hidden; UI.tutorial(); });
  $('miniToggle').addEventListener('click', () => { UIS.minimap = !UIS.minimap; saveSetting('minimap', UIS.minimap); UI.minimapVis(); });
  $('mini').addEventListener('click', e => UI.minimapClick(e));
  UIS.minimap = loadSetting('minimap', !IS_SMALL);
  UI.initLife();
  UI.minimapVis();
  UI.updateSpeedBtns();
};
UI.modeChanged = function () {
  const m = UIS.mode;
  document.body.dataset.mode = m;
  $('modeBtn').innerHTML = m === 'life' ? icon('mayor', 26) + '<span>Bürgermeister</span>' : icon('person', 26) + '<span>Leben</span>';
  UI.closeDrawer();
  UI.tutorial();
  UI.refreshContext(true);
};

// ---- Kopfleiste ----
const _last = {};
function setText(id, v) { if (_last[id] !== v) { _last[id] = v; const e = $(id); if (e) e.textContent = v; } }
UI.update = function () {
  if (!G) return;
  const S = G.stats;
  setText('cityName', G.name);
  setText('popTxt', fmtN(S.pop) + ' Einw. · ' + MILESTONES[G.milestone].name);
  const life = UIS.mode === 'life';
  const money = life ? G.player.money : G.money;
  setText('moneyTxt', fmtE(money));
  const net = (S.income || 0) - (S.expense || 0);
  setText('netTxt', life ? 'Dein Geld' : (net >= 0 ? '+' : '−') + fmtN(Math.abs(net)) + '/Tag');
  $('moneyPill').classList.toggle('neg', money < 0);
  $('netTxt').classList.toggle('neg', !life && net < 0);
  setText('happyTxt', Math.round(S.happy) + ' %');
  const wd = WEEKDAYS[G.day % 7].slice(0, 2);
  setText('timeTxt', wd + ' ' + timeStr(G.min));
  setText('dayTxt', 'Tag ' + (G.day + 1));
  const hr = G.min / 60;
  setText('weatherIco', G.weather.rain > 0.3 ? '🌧️' : (hr < 6 || hr > 20 ? '🌙' : (G.weather.wind > 0.8 ? '🌬️' : '☀️')));
  // Nachfrage
  for (const z of [1, 2, 3, 4]) {
    const el = document.querySelector('#demand i[data-z="' + z + '"]');
    if (!el) continue;
    const d = G.demand[z];
    el.style.setProperty('--d', Math.round(Math.max(0, d) * 100) + '%');
    el.classList.toggle('low', d <= 0.05);
  }
  if (UIS.mode === 'life') UI.updateLife();
  if (UIS.sheetLive && !$('sheet').hidden) UI.refreshSheet();
  UI.tutorialProgress();
};
UI.updateSpeedBtns = function () {
  document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === (G ? G.speed : 1)));
};
function setSpeed(s) {
  if (!G) return;
  G.speed = clamp(s, 0, 3);
  UI.updateSpeedBtns();
}

// ---- Bauleiste ----
UI.openCat = function (id) {
  if (UIS.cat === id) { UI.closeDrawer(); return; }
  if (id === 'views') { UI.closeDrawer(); UI.openViews(); return; }
  if (id === 'budget') { UI.closeDrawer(); UI.openBudget(); return; }
  if (id === 'stats') { UI.closeDrawer(); UI.openStats(); return; }
  UIS.cat = id;
  document.querySelectorAll('.cat').forEach(b => b.classList.toggle('on', b.dataset.cat === id));
  const cat = CATS.find(c => c.id === id), d = $('drawer');
  d.innerHTML = '';
  for (const it of cat.items) d.append(UI.drawerCard(it));
  d.hidden = false;
  d.scrollLeft = 0;
};
UI.drawerCard = function (it) {
  let name, cost, unlock, key, onPick, desc;
  if (it.startsWith('t:')) {
    key = it.slice(2); const t = TOOLDEF[key];
    name = t.name; unlock = t.unlock || 0; desc = t.desc;
    cost = t.cost ? fmtE(t.cost) + (t.kind === 'line' ? '/Feld' : '') : (t.kind === 'rect' && key.startsWith('zone') ? 'kostenlos' : '');
    onPick = () => toolSelect(key);
  } else if (it.startsWith('p:')) {
    key = it.slice(2); name = 'Linien'; unlock = 150; cost = ''; desc = 'Alle Bus- und Zuglinien'; onPick = () => UI.openLines();
  } else {
    key = it; const b = BUILD[key];
    name = b.name; unlock = b.unlock; cost = b.cost ? fmtE(b.cost) : 'kostenlos'; desc = b.desc;
    onPick = () => toolSelect('place:' + key);
  }
  const locked = unlock > MILESTONES[G.milestone].pop;
  const active = TOOL.id === key || TOOL.id === 'place:' + key;
  const c = h('button', { class: 'card' + (locked ? ' locked' : '') + (active ? ' on' : ''), type: 'button', title: desc || '' },
    h('span', { class: 'emo' }, ITEM_ICON[key] || '🏗️'), h('b', {}, name), h('small', {}, locked ? '🔒 ab ' + fmtN(unlock) + ' Einw.' : cost));
  c.addEventListener('click', () => {
    SND.play('click');
    if (locked) { UI.hint('🔒 ' + name + ' gibt es ab ' + fmtN(unlock) + ' Einwohnern.', true); return; }
    onPick();
    document.querySelectorAll('#drawer .card').forEach(x => x.classList.remove('on'));
    if (!it.startsWith('p:')) c.classList.add('on');
  });
  return c;
};
UI.closeDrawer = function () {
  UIS.cat = null;
  $('drawer').hidden = true;
  document.querySelectorAll('.cat').forEach(b => b.classList.remove('on'));
};
UI.toolChanged = function () {
  const hint = $('toolHint');
  if (TOOL.id === 'select' || UIS.mode !== 'mayor') { hint.hidden = true; return; }
  const d = toolDef(TOOL.id);
  hint.hidden = false;
  setText('hintName', (ITEM_ICON[TOOL.key] || '') + ' ' + d.name);
  const msg = TOOL.kind === 'line' ? 'Ziehen zum Bauen' : TOOL.kind === 'rect' ? (TOOL.id === 'bulldoze' ? 'Antippen oder Fläche ziehen' : 'Fläche ziehen') : TOOL.kind === 'place' ? 'Antippen zum Bauen' : TOOL.kind === 'paint' ? 'Wischen zum Pflanzen' : 'Haltestellen antippen';
  setText('hintMsg', msg + (IS_TOUCH ? ' · 2 Finger: Karte bewegen' : ''));
  $('hintRot').hidden = TOOL.kind !== 'place' || (BUILD[TOOL.key] && (BUILD[TOOL.key].onRoad || BUILD[TOOL.key].onRail));
};
UI.toolCost = function (cost, valid, msg, n) {
  const t = $('costTip');
  t.textContent = (cost ? fmtE(cost) : '') + (msg ? (cost ? ' · ' : '') + msg : '');
  t.classList.toggle('bad', !valid);
  t.hidden = !(cost || msg);
};
UI.costTipAt = function (x, y) {
  const t = $('costTip');
  if (x < 0) { t.hidden = true; return; }
  t.style.left = Math.min(innerWidth - 160, x + 18) + 'px'; t.style.top = Math.max(60, y - 48) + 'px';
};
UI.hint = function (msg, bad) {
  if (!msg) return;
  const e = $('hintToast');
  e.textContent = msg; e.classList.toggle('bad', !!bad); e.hidden = false;
  clearTimeout(UI._ht); UI._ht = setTimeout(() => { e.hidden = true; }, 2600);
};

// ---- Meldungen ----
const LOG = [];
function notify(text, type = 'info', at = null, opts = {}) {
  if (RT.silent || !G) return;
  LOG.unshift({ text, type, day: G.day, min: G.min, at });
  if (LOG.length > 80) LOG.pop();
  const box = $('toasts');
  const t = h('div', { class: 'toast ' + type }, h('span', { class: 'tt' }, text));
  if (at) {
    const b = h('button', { class: 'tgo', type: 'button' }, UIS.mode === 'life' ? 'Hinführen' : 'Zeigen');
    b.addEventListener('click', e => { e.stopPropagation(); if (UIS.mode === 'life') { G.player.waypoint = [at[0], at[1]]; G.player.wayLabel = text.replace(/^\S+\s/, '').slice(0, 40); } else flyTo(at[0], at[1], 120); t.remove(); });
    t.append(b);
  }
  t.addEventListener('click', () => t.remove());
  box.prepend(t);
  while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, type === 'danger' ? 7000 : 5000);
  const bell = $('bellDot'); if (bell) bell.hidden = false;
}
const THR = {};
function notifyThrottled(key, text, type, at, cooldown, opts) {
  const t = now();
  if (THR[key] !== undefined && t - THR[key] < (cooldown || 30)) return;
  THR[key] = t;
  notify(text, type, at, opts);
}
function addNews(name, text, good) {
  if (!G) return;
  G.news.unshift({ n: name, t: text, g: !!good, d: G.day, m: Math.floor(G.min) });
  if (G.news.length > 40) G.news.pop();
  const tk = $('ticker');
  if (tk && UIS.mode === 'mayor') { tk.textContent = '💬 ' + name + ': ' + text; tk.classList.remove('run'); void tk.offsetWidth; tk.classList.add('run'); }
}
UI.floatText = function (text, x, z, color) {
  const p = worldToScreen(x, 4, z, {});
  if (!p.vis) return;
  const e = h('div', { class: 'float', style: 'left:' + p.x + 'px;top:' + p.y + 'px;color:' + color }, text);
  document.body.append(e);
  setTimeout(() => e.remove(), 1300);
};
UI.bubble = function (text) {
  const e = $('bubble');
  e.textContent = text; e.hidden = false;
  clearTimeout(UI._bt); UI._bt = setTimeout(() => { e.hidden = true; }, 3500);
};

// ---- Modale Dialoge ----
function showModal(title, text, buttons, extra) {
  if (RT.silent) return;
  const m = $('modal'), body = $('modalBody');
  body.innerHTML = '';
  body.append(h('h2', {}, title));
  if (text) body.append(h('p', {}, text));
  if (extra) body.append(extra);
  const row = h('div', { class: 'row end' });
  for (const b of buttons || [{ t: 'OK' }]) row.append(btn(b.t, () => { m.hidden = true; if (b.f) b.f(); }, b.cls || (b === buttons[buttons.length - 1] ? 'primary' : '')));
  body.append(row);
  m.hidden = false;
}
UI.confirm = function (title, text, ok, fn) { showModal(title, text, [{ t: 'Abbrechen' }, { t: ok, f: fn, cls: 'primary' }]); };
function showMilestone(m, unl) {
  if (RT.silent) return;
  const list = h('div', { class: 'unlocks' }, unl.map(u => h('span', { class: 'chip' }, u)));
  showModal('🎉 Neuer Rang: ' + m.name + '!', 'Deine Stadt hat ' + fmtN(m.pop) + ' Einwohner erreicht. Zuschuss vom Land: ' + fmtE(m.reward) + (unl.length ? '. Neu freigeschaltet:' : '.'), [{ t: 'Weiter bauen!' }], unl.length ? list : null);
}
function unlockAch(k) {
  if (!G || G.ach[k]) return;
  G.ach[k] = G.day + 1;
  const a = ACH.find(x => x.k === k);
  if (a && !RT.silent) { notify('🏆 Erfolg: ' + a.n + ' – ' + a.d, 'good'); SND.play('fanfare'); }
}

// ---- Seitenleiste / Blatt ----
UI.sheet = function (title, fn, live) {
  const s = $('sheet');
  $('sheetTitle').textContent = title;
  UIS.sheetFn = fn; UIS.sheetLive = !!live; UIS.sheetTitle = title;
  const body = $('sheetBody');
  body.innerHTML = '';
  fn(body);
  s.hidden = false;
  s.scrollTop = 0; body.scrollTop = 0;
};
UI.refreshSheet = function () {
  if (!UIS.sheetFn || $('sheet').hidden) return;
  const body = $('sheetBody'), st = body.scrollTop;
  const active = document.activeElement && body.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
  if (active) return;
  body.innerHTML = '';
  UIS.sheetFn(body);
  body.scrollTop = st;
};
UI.closeSheet = function () {
  $('sheet').hidden = true; UIS.sheetFn = null; UIS.sheetLive = false;
  if (TOOL.line && TOOL.line.editing) finishLine(false);
};
UI.escape = function () {
  if (!$('modal').hidden) { $('modal').hidden = true; return true; }
  if (!$('phone').hidden) { UI.togglePhone(false); return true; }
  if (!$('creator').hidden) return true;
  if (!$('sheet').hidden) { UI.closeSheet(); return true; }
  if (!$('drawer').hidden) { UI.closeDrawer(); return true; }
  return false;
};
UI.blocking = function () { return !$('modal').hidden || !$('phone').hidden || !$('creator').hidden || UIS.mode === 'menu'; };

// Kennzahl-Zeile
const kv = (k, v, cls) => h('div', { class: 'kv' + (cls ? ' ' + cls : '') }, h('span', {}, k), h('b', {}, v));
const meter = (label, v, good = true) => {
  const c = good ? (v > 0.66 ? 'good' : v > 0.33 ? 'mid' : 'bad') : (v < 0.33 ? 'good' : v < 0.66 ? 'mid' : 'bad');
  return h('div', { class: 'meter' }, h('span', {}, label), h('i', { class: c, style: '--v:' + Math.round(clamp(v, 0, 1) * 100) + '%' }), h('b', {}, Math.round(clamp(v, 0, 1) * 100) + ' %'));
};

// ---- Gebäudeinfo ----
UI.showBuilding = function (b) {
  UI.sheet(bName(b), body => {
    if (!G.blds.has(b.id)) { body.append(h('p', {}, 'Dieses Gebäude gibt es nicht mehr.')); return; }
    const d = bdef(b), ci = idx(b.x, b.y);
    const sub = isGrow(b) ? ZONES[b.zone].name + ' · Stufe ' + b.lvl : SERVICE_CAT[d.cat] || '';
    body.append(h('p', { class: 'muted' }, sub + (isGrow(b) && b.zone !== ZA ? ' ' + '★'.repeat(b.lvl) : '') + ' · ' + addressOf(b)));
    const probs = [];
    if (b.fire > 0) probs.push('🔥 Brennt!');
    if (b.aband) probs.push('🏚️ Verlassen');
    if (!b.pw && demandOf(b, 'pw') > 0) probs.push('⚡ Kein Strom');
    if (!b.wa && demandOf(b, 'wa') > 0) probs.push('💧 Kein Wasser');
    if (!b.sew) probs.push('🚽 Abwasser');
    if (!b.garb) probs.push('🗑️ Müll');
    if (b.access < 0 && !(d && d.noRoad)) probs.push('🚧 Keine Straße');
    if (probs.length) body.append(h('div', { class: 'chips' }, probs.map(p => h('span', { class: 'chip bad' }, p))));
    const g = h('div', { class: 'grid2' });
    if (isGrow(b)) {
      const L = LV[b.zone][b.lvl];
      if (b.zone === ZR) g.append(kv('Bewohner', b.occ + ' / ' + L.cap));
      else g.append(kv('Arbeitsplätze', b.occ + ' / ' + L.jobs));
      if (b.zone === ZC && b.shop) g.append(kv('Laden', SHOPS[b.shop].n));
      if (b.zone === ZA) g.append(kv(b.lvl === 1 ? 'Anbau' : 'Hof', b.lvl === 1 ? FIELD_CROPS[b.crop || 0].n + ' ' + Math.round((b.growth || 0) * 100) + ' %' : 'Bauernhof'));
      g.append(kv('Zufriedenheit', b.happy + ' %'));
    } else {
      if (d.power) g.append(kv('Strom', '+' + Math.round(supplyOf(b, 'pw')) + ' MW'));
      if (d.water) g.append(kv('Wasser', '+' + Math.round(supplyOf(b, 'wa')) + ' m³'));
      if (d.sewage) g.append(kv('Abwasser', d.sewage + ' m³'));
      if (d.garbage) g.append(kv('Müll', d.garbage + ' t/Tag'));
      if (d.food) g.append(kv('Essen', '+' + d.food + '/Tag'));
      if (d.vehicles) g.append(kv('Fahrzeuge frei', (b.vehFree || 0) + ' / ' + d.vehicles));
      if (d.heli) g.append(kv('Hubschrauber', (b.heliFree || 0) ? 'bereit' : 'im Einsatz'));
      if (d.radius) g.append(kv('Reichweite', d.radius + ' Felder'));
      if (d.jobs) g.append(kv('Arbeitsplätze', d.jobs));
      if (d.upkeep) g.append(kv('Unterhalt', fmtE(d.upkeep * (G.budget[budgetKeyOf(d.cat)] || 100) / 100) + '/Tag'));
      if (b.key === 'busdepot') g.append(kv('Busse', (G.stats.busCount || 0) + ' / ' + busCapacity()));
    }
    body.append(g);
    body.append(meter('Bodenwert', T.lv[ci]), meter('Verschmutzung', T.pol[ci], false), meter('Feuerschutz', T.fire[ci]), meter('Polizei', T.police[ci]), meter('Gesundheit', T.health[ci]), meter('Bildung', T.edu[ci]));
    if (d && d.desc) body.append(h('p', { class: 'muted' }, d.desc));
    const row = h('div', { class: 'row' });
    if (b.key !== 'camper') row.append(btn('Abreißen', () => { if (!isGrow(b) && BUILD[b.key].cost > 1000) UI.confirm(bName(b) + ' abreißen?', 'Du bekommst ' + fmtE(BUILD[b.key].cost * 0.5) + ' zurück.', 'Abreißen', () => { demolish(b); UI.closeSheet(); }); else { demolish(b); UI.closeSheet(); } }, 'danger'));
    row.append(btn('Hingehen', () => { UI.closeSheet(); const [x, z] = bDoor(b); G.player.waypoint = [x, z]; G.player.wayLabel = bName(b); setMode('life'); }));
    body.append(row);
  }, true);
};
UI.showStop = function (tile) {
  const st = G.stops.get(tile);
  UI.sheet((st.type === 2 ? '🚉 ' : '🚏 ') + st.name, body => {
    body.append(kv('Wartende', Math.round(st.waiting)));
    const lines = G.lines.filter(l => l.stops.includes(tile));
    body.append(h('p', { class: 'muted' }, lines.length ? 'Linien: ' + lines.map(l => l.name).join(', ') : 'Noch keine Linie. Erstelle eine unter „Bus & Bahn“.'));
    body.append(h('div', { class: 'row' }, btn('Abreißen', () => { removeStop(tile); syncLines(); UI.closeSheet(); }, 'danger')));
  }, true);
};
UI.showRoad = function (tile) {
  UI.sheet(streetOf(tile), body => {
    body.append(kv('Typ', T.road[tile] === 2 ? 'Hauptstraße (4 Spuren)' : 'Straße'));
    body.append(meter('Verkehr', clamp(T.traffic[tile], 0, 1), false));
    body.append(kv('Angebunden', T.conn[tile] ? 'ja' : 'nein – verbinde mit der Autobahn!'));
  });
};

// ---- Ansichten ----
UI.openViews = function () {
  UI.sheet('Ansichten', body => {
    body.append(h('p', { class: 'muted' }, 'Färbt die Karte nach Daten ein. Grün ist gut, Rot ist schlecht.'));
    const g = h('div', { class: 'chips big' });
    for (const o of OVERLAYS) {
      const c = h('button', { class: 'chip' + (UIS.overlay === o.k ? ' on' : ''), type: 'button' }, o.name);
      c.addEventListener('click', () => { SND.play('click'); UIS.overlay = o.k; refreshZoneTex(); UI.refreshSheet(); });
      g.append(c);
    }
    body.append(g);
    if (UIS.overlay !== 'none') body.append(h('div', { class: 'legend' }, h('i', { class: 'bad' }), 'schlecht', h('i', { class: 'mid' }), 'mittel', h('i', { class: 'good' }), 'gut'));
  });
};

// ---- Finanzen ----
UI.openBudget = function () {
  UI.sheet('Finanzen', body => {
    const S = G.stats;
    body.append(h('div', { class: 'grid2' }, kv('Stadtkasse', fmtE(G.money), G.money < 0 ? 'neg' : ''), kv('Bilanz pro Tag', ((S.income - S.expense) >= 0 ? '+' : '') + fmtE(S.income - S.expense), S.income - S.expense < 0 ? 'neg' : 'pos')));
    const tbl = (title, obj, sign) => {
      const t = h('div', { class: 'tbl' }, h('h3', {}, title));
      for (const k in obj) if (k !== 'total' && Math.round(obj[k]) !== 0) t.append(kv(k, (sign < 0 ? '−' : '+') + fmtE(obj[k])));
      t.append(kv('Summe', (sign < 0 ? '−' : '+') + fmtE(obj.total || 0), 'sum'));
      return t;
    };
    body.append(h('div', { class: 'grid2 top' }, tbl('Einnahmen / Tag', S.inc || {}, 1), tbl('Ausgaben / Tag', S.exp || {}, -1)));
    body.append(h('h3', {}, 'Steuern'));
    for (const z of [1, 2, 3, 4]) body.append(slider(ZONES[z].short, G.taxes[z], 0, 25, 1, v => { G.taxes[z] = v; }, v => v + ' %'));
    body.append(h('p', { class: 'muted' }, 'Hohe Steuern bringen Geld, machen aber unzufrieden und bremsen das Wachstum.'));
    body.append(h('h3', {}, 'Budget der Dienste'));
    const names = { power: 'Strom', water: 'Wasser', garbage: 'Müll', fire: 'Feuerwehr', police: 'Polizei', health: 'Gesundheit', edu: 'Bildung', park: 'Parks & Freizeit', transit: 'Bus & Bahn' };
    for (const k in names) body.append(slider(names[k], G.budget[k], 50, 150, 10, v => { G.budget[k] = v; RT.dirty.net = true; RT.dirty.cov = true; }, v => v + ' %'));
    body.append(h('h3', {}, 'Kredite'));
    const loans = h('div', { class: 'row wrap' });
    for (const [amt, days] of [[20000, 40], [50000, 60], [120000, 90]]) {
      const rate = Math.round(amt * 1.12 / days);
      loans.append(btn(fmtE(amt) + ' (' + fmtE(rate) + '/Tag, ' + days + ' Tage)', () => {
        if (G.loans.length >= 3) { UI.hint('Höchstens 3 Kredite gleichzeitig.', true); return; }
        G.loans.push({ amt, rate, days }); G.money += amt; SND.play('cash'); UI.refreshSheet();
      }));
    }
    body.append(loans);
    if (G.loans.length) body.append(h('p', { class: 'muted' }, 'Laufende Kredite: ' + G.loans.map(l => fmtE(l.rate) + '/Tag noch ' + l.days + ' Tage').join(', ')));
    body.append(h('h3', {}, 'Bürgermeistergehalt'));
    body.append(slider('Gehalt', G.mayorSalary, 0, 300, 10, v => { G.mayorSalary = v; }, v => fmtE(v) + '/Tag'));
    body.append(h('p', { class: 'muted' }, 'Geht an deinen Charakter. Über 120 €/Tag ärgern sich die Bürger.'));
  }, false);
};
function slider(label, val, min, max, step, onChange, fmt) {
  const out = h('b', {}, fmt(val));
  const inp = h('input', { type: 'range', min, max, step, value: val, 'aria-label': label });
  inp.addEventListener('input', () => { const v = +inp.value; out.textContent = fmt(v); onChange(v); });
  return h('label', { class: 'slider' }, h('span', {}, label), inp, out);
}

// ---- Statistik ----
UI.openStats = function () {
  UI.sheet(G.name + ' in Zahlen', body => {
    const S = G.stats;
    const next = MILESTONES[G.milestone + 1];
    body.append(h('div', { class: 'grid3' }, kv('Einwohner', fmtN(S.pop)), kv('Zufriedenheit', Math.round(S.happy) + ' %'), kv('Rang', MILESTONES[G.milestone].name)));
    if (next) body.append(meter('Bis ' + next.name + ' (' + fmtN(next.pop) + ')', S.pop / next.pop));
    body.append(h('div', { class: 'grid2' },
      kv('Arbeitsplätze', fmtN(S.jobs)), kv('Arbeitslosigkeit', Math.round(S.unemp * 100) + ' %', S.unemp > 0.15 ? 'neg' : ''),
      kv('Strom', fmtN(S.pwCons) + ' / ' + fmtN(S.pwProd) + ' MW', S.pwCons > S.pwProd ? 'neg' : ''), kv('Wasser', fmtN(S.waCons) + ' / ' + fmtN(S.waProd) + ' m³', S.waCons > S.waProd ? 'neg' : ''),
      kv('Abwasser', fmtN(S.sewProd) + ' / ' + fmtN(S.sewCap) + ' m³', S.sewProd > S.sewCap ? 'neg' : ''), kv('Müll', fmtN(S.gbProd) + ' / ' + fmtN(S.gbCap) + ' t', S.gbProd > S.gbCap ? 'neg' : ''),
      kv('Essen', fmtN(S.foodCons) + ' / ' + fmtN(S.foodProd), S.foodCons > S.foodProd ? 'neg' : ''), kv('Fahrgäste/Tag', fmtN(S.riders || 0)),
      kv('Autos unterwegs', fmtN(AG.list.length)), kv('Touristen/Tag', fmtN(S.tourists || 0))));
    body.append(h('div', { class: 'charts' }, lineChart('Einwohner', G.hist.map(x => x.pop), '#1d5fb8', fmtN), lineChart('Stadtkasse', G.hist.map(x => x.money), '#2e9e4f', fmtE)));
    body.append(h('h3', {}, 'Nachfrage'));
    for (const z of [1, 2, 3, 4]) body.append(meter(ZONES[z].name, (G.demand[z] + 1) / 2));
  }, true);
};
// Einfaches Liniendiagramm (eine Reihe, eigene Achse) mit Hover-Tooltip
function lineChart(title, vals, color, fmt) {
  const wrap = h('div', { class: 'chart' });
  const last = vals.length ? vals[vals.length - 1] : 0, first = vals.length > 7 ? vals[vals.length - 8] : (vals[0] || 0);
  const delta = last - first;
  wrap.append(h('b', {}, title + ': ' + fmt(last)), h('small', {}, vals.length > 1 ? (delta >= 0 ? '+' : '−') + fmt(Math.abs(delta)).replace('−', '') + ' in ' + Math.min(7, vals.length - 1) + ' Tagen' : 'Noch keine Daten – nach Tag 1 geht es los'));
  if (vals.length < 2) return wrap;
  const Wd = 300, Hd = 110, pad = 6;
  const mn = Math.min(0, ...vals), mx = Math.max(...vals, 1);
  const X = i => pad + i / (vals.length - 1) * (Wd - pad * 2), Y = v => Hd - 18 - (v - mn) / (mx - mn || 1) * (Hd - 30);
  const pts = vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + Wd + ' ' + Hd); svg.setAttribute('class', 'lc');
  svg.innerHTML = '<line x1="' + pad + '" y1="' + (Hd - 18) + '" x2="' + (Wd - pad) + '" y2="' + (Hd - 18) + '" class="ax"/>' +
    '<polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<circle cx="' + X(vals.length - 1) + '" cy="' + Y(last) + '" r="4" fill="' + color + '"/>' +
    '<text x="' + pad + '" y="' + (Hd - 4) + '" class="tk">Tag ' + (G.hist[0].d + 1) + '</text><text x="' + (Wd - pad) + '" y="' + (Hd - 4) + '" class="tk" text-anchor="end">Tag ' + (G.hist[G.hist.length - 1].d + 1) + '</text>' +
    '<line class="cross" x1="0" x2="0" y1="6" y2="' + (Hd - 18) + '" visibility="hidden"/>';
  const tip = h('div', { class: 'ctip', hidden: true });
  const move = e => {
    const r = svg.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width * Wd;
    const i = clamp(Math.round((fx - pad) / (Wd - pad * 2) * (vals.length - 1)), 0, vals.length - 1);
    const cr = svg.querySelector('.cross'); cr.setAttribute('x1', X(i)); cr.setAttribute('x2', X(i)); cr.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = 'Tag ' + (G.hist[i].d + 1) + ': ' + fmt(vals[i]);
    tip.style.left = clamp((X(i) / Wd) * 100, 10, 80) + '%';
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; svg.querySelector('.cross').setAttribute('visibility', 'hidden'); });
  wrap.append(svg, tip);
  return wrap;
}

// ---- Linien ----
UI.lineEditor = function (l) {
  UI.sheet((l.type === 'bus' ? '🚌 ' : '🚆 ') + 'Neue ' + (l.type === 'bus' ? 'Buslinie' : 'Zuglinie'), body => {
    body.append(h('p', {}, l.type === 'bus' ? 'Tippe nacheinander auf die Bushaltestellen. Der Bus fährt im Kreis und kommt zur ersten zurück.' : 'Tippe nacheinander auf die Bahnhöfe. Der Zug pendelt hin und her.'));
    const ol = h('ol', { class: 'stops' });
    for (const t of l.stops) ol.append(h('li', {}, G.stops.get(t).name));
    body.append(ol);
    if (!l.stops.length) body.append(h('p', { class: 'muted' }, 'Noch keine Haltestellen gewählt.'));
    body.append(h('div', { class: 'row' }, btn('Abbrechen', () => finishLine(false)), l.stops.length ? btn('Letzte entfernen', () => { l.stops.pop(); previewLine(l); UI.lineEditor(l); }) : '', btn('Fertig', () => finishLine(true), 'primary', { disabled: l.stops.length < 2 ? true : null })));
  });
};
UI.openLines = function () {
  UI.sheet('Bus & Bahn', body => {
    const cap = busCapacity();
    body.append(h('p', { class: 'muted' }, 'Busse: ' + (G.stats.busCount || 0) + ' von ' + cap + ' Plätzen in Busdepots · Fahrgäste: ' + fmtN(G.stats.riders || 0) + '/Tag'));
    if (!G.lines.filter(l => !l.editing).length) body.append(h('p', {}, 'Noch keine Linien. Baue Haltestellen auf geraden Straßen und tippe dann auf „Neue Buslinie“.'));
    for (const l of G.lines) {
      if (l.editing) continue;
      const col = '#' + l.color.toString(16).padStart(6, '0');
      const name = h('input', { value: l.name, maxlength: 18, 'aria-label': 'Name der Linie' });
      name.addEventListener('change', () => { l.name = name.value.trim() || l.name; });
      body.append(h('div', { class: 'linecard', style: '--lc:' + col },
        h('div', { class: 'row' }, h('span', { class: 'ico line', style: 'background:' + col }, l.type === 'bus' ? 'B' : 'S'), name,
          btn('−', () => { l.vehicles = Math.max(1, l.vehicles - 1); RT.dirty.lines = true; UI.refreshSheet(); }, 'small'), h('b', {}, l.vehicles + (l.type === 'bus' ? ' Busse' : ' Züge')), btn('+', () => { l.vehicles = Math.min(l.type === 'bus' ? 8 : 4, l.vehicles + 1); RT.dirty.lines = true; UI.refreshSheet(); }, 'small')),
        h('small', {}, l.stops.map(t => (G.stops.get(t) || {}).name).join(' → ') + (l.broken ? ' · ⚠️ Strecke unterbrochen!' : '') + ' · ' + fmtN(l.riders || 0) + ' Fahrgäste/Tag'),
        h('div', { class: 'row' }, btn('Farbe', () => { l.color = LINE_COLS[(LINE_COLS.indexOf(l.color) + 1) % LINE_COLS.length]; RT.dirty.lines = true; UI.refreshSheet(); }, 'small'), btn('Löschen', () => UI.confirm(l.name + ' löschen?', '', 'Löschen', () => { deleteLine(l); UI.openLines(); }), 'small danger'))));
    }
    body.append(h('div', { class: 'row' }, isUnlocked('busline') ? btn('🔵 Neue Buslinie', () => { UI.closeSheet(); toolSelect('busline'); }, 'primary') : '', isUnlocked('trainline') ? btn('🟢 Neue Zuglinie', () => { UI.closeSheet(); toolSelect('trainline'); }) : ''));
  });
};

// ---- Minikarte ----
UI.minimapVis = function () { $('mini').hidden = !UIS.minimap; $('miniToggle').classList.toggle('on', UIS.minimap); };
UI.drawMinimap = function () {
  if (!UIS.minimap || !G || !T) return;
  const c = $('mini'), ctx = c.getContext('2d'), S = c.width;
  if (!UI._mimg || UI._mimg.width !== W) UI._mimg = ctx.createImageData(W, H);
  const d = UI._mimg.data;
  for (let i = 0; i < NT; i++) {
    let r = 104, g = 160, b = 76;
    if (T.terrain[i] === 1) { r = 58; g = 140; b = 205; }
    if (T.tree[i]) { r = 70; g = 128; b = 58; }
    const z = T.zone[i];
    if (z) { const zc = ZONES[z].col; r = (r + zc[0]) / 2; g = (g + zc[1]) / 2; b = (b + zc[2]) / 2; }
    const bi = T.bld[i];
    if (bi >= 0) { const bb = G.blds.get(bi); if (bb) { if (isGrow(bb)) { const zc = ZONES[bb.zone].col; r = zc[0] * 0.75; g = zc[1] * 0.75; b = zc[2] * 0.75; } else { r = 236; g = 236; b = 236; } if (bb.fire > 0) { r = 255; g = 60; b = 30; } } }
    if (T.rail[i]) { r = 120; g = 90; b = 70; }
    if (T.road[i]) { r = 60; g = 62; b = 68; if (T.road[i] === 2) { r = 40; g = 40; b = 44; } }
    d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
  }
  if (!UI._mcv) { UI._mcv = document.createElement('canvas'); UI._mcv.width = W; UI._mcv.height = H; }
  if (UI._mcv.width !== W) { UI._mcv.width = W; UI._mcv.height = H; }
  UI._mcv.getContext('2d').putImageData(UI._mimg, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, S, S);
  ctx.drawImage(UI._mcv, 0, 0, S, S);
  const k = S / (W * TS);
  // Kamera bzw. Spieler
  ctx.lineWidth = 2;
  if (UIS.mode === 'life' && G.player.created) {
    ctx.fillStyle = '#ffd21f'; ctx.strokeStyle = '#111';
    ctx.beginPath(); ctx.arc(PL.x * k, PL.z * k, 4, 0, 7); ctx.fill(); ctx.stroke();
  } else {
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(CAM.tx * k, CAM.tz * k, Math.max(4, CAM.dist * k * 0.6), 0, 7); ctx.stroke();
    if (G.player.created) { ctx.fillStyle = '#ffd21f'; ctx.beginPath(); ctx.arc(PL.x * k || G.player.x * k, PL.z * k || G.player.z * k, 3, 0, 7); ctx.fill(); }
  }
  const wp = G.player.waypoint;
  if (wp) { ctx.fillStyle = '#ff3d7f'; ctx.beginPath(); ctx.arc(wp[0] * k, wp[1] * k, 4, 0, 7); ctx.fill(); }
  for (const inc of G.inc) if (!inc.done && inc.type !== 'garbage') { ctx.fillStyle = inc.type === 'fire' ? '#ff5722' : inc.type === 'crime' ? '#3d7bff' : '#ffffff'; ctx.fillRect(inc.x * k - 3, inc.z * k - 3, 6, 6); }
};
UI.minimapClick = function (e) {
  const r = $('mini').getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W * TS, z = (e.clientY - r.top) / r.height * H * TS;
  if (UIS.mode === 'life') { G.player.waypoint = [x, z]; G.player.wayLabel = 'Markierung'; notify('📍 Ziel gesetzt.', 'info'); }
  else flyTo(x, z);
};

// ---- Symbole über Gebäuden ----
UI.updateIcons = function (t) {
  ICONS.begin();
  ICONS.mat.uniforms.bob.value = t * 3;
  const mayor = UIS.mode === 'mayor';
  for (const inc of G.inc) {
    if (inc.done || inc.type === 'garbage') continue;
    const b = G.blds.get(inc.bid);
    if (!b) continue;
    const hgt = Math.min(45, getModel(modelKeyOf(b)).h) + 5;
    ICONS.add(inc.x, hgt, inc.z, inc.type === 'fire' ? ICON['🔥'] : inc.type === 'crime' ? ICON['🚨'] : ICON['🚑'], PL.mission === inc ? 2.4 : 1.7);
    if (inc.thief && !inc.thief.caught && !inc.thief.gone) ICONS.add(inc.thief.x, 2.6, inc.thief.z, ICON['❗'], 1.4);
  }
  if (mayor && CAM.dist < 380) {
    for (const b of bList()) {
      if (b.fire > 0) continue;
      let ic = -1;
      if (b.aband) ic = ICON['🏚️'];
      else if (!b.pw && demandOf(b, 'pw') > 0) ic = ICON['⚡'];
      else if (!b.wa && demandOf(b, 'wa') > 0) ic = ICON['💧'];
      else if (!b.sew) ic = ICON['🚽'];
      else if (!b.garb) ic = ICON['🗑️'];
      if (ic < 0) continue;
      const [cx, cz] = bCenter(b);
      ICONS.add(cx, Math.min(40, getModel(modelKeyOf(b)).h) + 4, cz, ic, ic === ICON['🗑️'] || ic === ICON['🚽'] ? 0.9 : 1.15);
    }
  }
  const wp = G.player.waypoint;
  if (wp && UIS.mode === 'life') ICONS.add(wp[0], 4, wp[1], ICON['📍'], 1.6);
  if (UIS.mode === 'life' && G.player.homeId >= 0) { const hb = G.blds.get(G.player.homeId); if (hb) { const [cx, cz] = bCenter(hb); if (Math.hypot(cx - PL.x, cz - PL.z) > 30) ICONS.add(cx, getModel(modelKeyOf(hb)).h + 5, cz, ICON['🏠'], 1.2); } }
  ICONS.end();
};
