// ===== Leben: Aktionen, Läden, Jobs, Wohnen, Anbau, Bildung =====
const A = (label, icon, fn, o) => Object.assign({ label, icon, fn }, o || {});
const dist2 = (x, z) => Math.hypot(x - PL.x, z - PL.z);
function distToB(b) {
  const x0 = b.x * TS, x1 = (b.x + b.w) * TS, z0 = b.y * TS, z1 = (b.y + b.h) * TS;
  const dx = Math.max(x0 - PL.x, 0, PL.x - x1), dz = Math.max(z0 - PL.z, 0, PL.z - z1);
  return Math.hypot(dx, dz);
}

// ---- Interaktionen in der Nähe ----
function nearInteractions() {
  const p = G.player, acts = [];
  let title = '', sub = '', key = '';
  if (PL.ride) {
    const l = PL.ride.line;
    return { key: 'ride', title: (l.type === 'train' ? '🚆 ' : '🚌 ') + l.name, sub: 'Ziel: ' + (G.stops.get(PL.ride.dest) || {}).name, actions: [A('An nächster Haltestelle aussteigen', '🛑', () => { const v = PL.ride.veh, idxNext = v.stops ? v.nextStop : PL.ride.veh.next; const t = l.stops[clamp(idxNext, 0, l.stops.length - 1)]; PL.ride.dest = t; notify('Du steigst an „' + G.stops.get(t).name + '“ aus.', 'info'); })] };
  }
  if (PL.wait) {
    const st = G.stops.get(PL.wait.tile);
    return { key: 'wait', title: '⏳ Warten an ' + (st ? st.name : ''), sub: 'Ziel: ' + ((G.stops.get(PL.wait.dest) || {}).name || ''), actions: [A('Nicht mehr warten', '✖', () => { PL.wait = null; })] };
  }
  if (PL.drive) {
    const d = PL.drive;
    title = d.kind === 'own' ? '🚗 ' + CARS[p.car.type].n : { firetruck: '🚒 Löschfahrzeug', policecar: '🚓 Streifenwagen', ambulance: '🚑 Rettungswagen' }[d.model];
    acts.push(A('Aussteigen', '🚪', () => { if (d.kind !== 'own') { PL.svc = { model: d.model, col: d.col, x: d.x, z: d.z, h: d.h, home: d.home }; } stopDriving(); }));
    if (d.kind !== 'own') acts.push(A(d.siren ? 'Sirene aus' : 'Sirene an', '🚨', () => { d.siren = !d.siren; SND.siren(d.siren); }));
    if (d.model === 'firetruck') {
      const f = nearestFire(28);
      if (f) acts.push(A('Wasser marsch! (halten)', '💦', null, { hold: true, inc: f, rate: 2.2 }));
    }
    return { key: 'drive' + d.siren + acts.length, title, sub: Math.round(Math.abs(d.v) * 3.6) + ' km/h', actions: acts };
  }
  // geparkte Fahrzeuge
  if (p.car && p.carPos && dist2(p.carPos.x, p.carPos.z) < 3.4) acts.push(A('In dein Auto steigen', '🚗', () => { startDriving('own', CARS[p.car.type].model, p.car.col, p.carPos.x, p.carPos.z, p.carPos.h); p.carPos = null; }));
  if (PL.svc && dist2(PL.svc.x, PL.svc.z) < 4) acts.push(A('Einsatzfahrzeug fahren', '🚨', () => { const s = PL.svc; PL.svc = null; startDriving('svc', s.model, s.col, s.x, s.z, s.h, { home: s.home, siren: false }); }));
  // Dieb
  for (const inc of G.inc) if (inc.thief && !inc.thief.caught && !inc.done && dist2(inc.thief.x, inc.thief.z) < 2.8) { acts.push(A('Festnehmen!', '🚓', () => { inc.thief.caught = true; resolveIncident(inc, 'caught'); SND.play('cash'); })); title = '🏃 Dieb'; key = 'thief' + inc.id; }
  // Feuer
  const f = nearestFire(18);
  if (f) {
    if (playerOnDuty('fire') || (p.inv.feuerloescher || 0) > 0) acts.push(A('Löschen (halten)', '🧯', null, { hold: true, inc: f, rate: playerOnDuty('fire') ? 1.5 : 0.7 }));
    else sub = 'Brand! Ruf die Feuerwehr oder kaufe einen Feuerlöscher.';
    if (!title) { title = '🔥 Feuer: ' + bName(G.blds.get(f.bid)); key = 'fire' + f.id; }
  }
  // Notfall
  for (const inc of G.inc) if (inc.type === 'med' && !inc.done && Math.hypot(inc.x - PL.x, inc.z - PL.z) < 9) {
    acts.push(A('Erste Hilfe (halten)', '🩹', null, { hold: true, aid: inc }));
    if (!title) { title = '🚑 Notfall: ' + bName(G.blds.get(inc.bid)); key = 'med' + inc.id; }
    break;
  }
  // Haltestelle
  for (const [t, st] of G.stops) {
    if (dist2(cw(tX(t)), cw(tY(t))) < 6.5) {
      if (!title) { title = (st.type === 2 ? '🚆 ' : '🚏 ') + st.name; key = 'stop' + t; }
      if (st.lines && st.lines.length) acts.push(A(st.type === 2 ? 'Zug nehmen' : 'Bus nehmen', st.type === 2 ? '🚆' : '🚌', () => openRideChooser(t)));
      else sub = 'Hier hält noch keine Linie.';
      break;
    }
  }
  // Gebäude
  let best = null, bd = 2.6;
  const tx = Math.floor(PL.x / TS), tz = Math.floor(PL.z / TS);
  for (let y = tz - 3; y <= tz + 3; y++) for (let x = tx - 3; x <= tx + 3; x++) {
    if (!inb(x, y)) continue;
    const b = bAt(idx(x, y));
    if (!b) continue;
    const d = distToB(b);
    if (d < bd) { bd = d; best = b; }
  }
  if (best) {
    const ba = buildingActions(best);
    if (!title) { title = ba.title; sub = ba.sub; key = 'b' + best.id + ':' + ba.actions.length + ':' + (ba.sub || ''); }
    acts.push(...ba.actions);
  }
  // Passanten
  if (!acts.length) for (const pd of AG.peds) if (dist2(pd.x, pd.z) < 2.2) { acts.push(A('Hallo sagen', '👋', () => greet(pd))); title = '🙂 ' + pd.name; key = 'ped'; break; }
  if (!acts.length && !title) return null;
  return { key: key || title, title, sub, actions: acts.slice(0, 6) };
}
function nearestFire(r) {
  let best = null, bd = r;
  for (const inc of G.inc) if (inc.type === 'fire' && !inc.done) { const b = G.blds.get(inc.bid); if (!b) continue; const d = Math.max(0, distToB(b)); if (d < bd) { bd = d; best = inc; } }
  return best;
}
function greet(pd) {
  pd.talk = 3;
  pd.h = Math.atan2(PL.x - pd.x, PL.z - pd.z);
  const S = G.stats;
  const issues = [];
  if (S.pwCons > S.pwProd) issues.push('power');
  if (S.unemp > 0.15) issues.push('jobs');
  if (S.pop > 300 && !hasService('park')) issues.push('park');
  if (S.foodShort > 0.3) issues.push('food');
  const line = issues.length && Math.random() < 0.5 ? pick(CHATTER[pick(issues)]) : pick(['Hallo! Schönes Wetter heute, oder?', 'Hi! Wohnst du auch hier?', 'Guten Tag! Die Stadt wird immer schöner.', 'Hey! Kennst du schon den Markt?', 'Moin! Ich muss los zur Arbeit.', 'Hallo! Hast du die neue Buslinie gesehen?', 'Na, auch unterwegs?', 'Grüß dich! Pass auf dich auf.']);
  addNews(pd.name, line, true);
  UI.bubble(pd.name + ': „' + line + '“');
  needAdd('fun', 3);
}

// ---- Aktionen je Gebäude ----
function buildingActions(b) {
  const p = G.player, d = bdef(b), acts = [];
  let title = bName(b), sub = '';
  if (b.fire > 0) sub = '🔥 Es brennt!';
  if (p.job && p.job.bid === b.id) acts.push(...workActions(b));
  if (p.homeId === b.id) {
    sub = 'Dein Zuhause';
    acts.push(A('Schlafen', '😴', sleepAction), A('Duschen', '🚿', () => activity('Duschen', 20, { hygiene: 100 }, 0)), A('Essen', '🍽️', () => openInventory(true)), A('Fernsehen', '📺', () => activity('Fernsehen', 60, { fun: 16 }, 0)));
    if (p.homeType === 'own') acts.push(A('Haus verkaufen', '💶', () => UI.confirm('Haus verkaufen?', 'Du bekommst ' + fmtE(housePrice(b) * 0.9) + ' und ziehst in den Wohnwagen.', 'Verkaufen', () => { sellOldHome(); evictPlayer('Haus verkauft.'); })));
    return { title, sub, actions: acts };
  }
  if (b.aband) return { title, sub: 'Verlassen', actions: acts };
  if (isGrow(b)) {
    if (b.zone === ZR) {
      if (b.lvl === 1) acts.push(A('Haus kaufen (' + fmtE(housePrice(b)) + ')', '🏡', () => buyHouse(b)));
      acts.push(A('Einziehen (' + fmtE(rentPrice(b)) + '/Tag)', '🔑', () => rentHome(b)));
      sub = b.occ + ' Bewohner';
    } else if (b.zone === ZC) {
      const s = SHOPS[b.shop] || SHOPS.kiosk;
      sub = s.n;
      if (s.items) acts.push(A(s.eat ? 'Essen & Trinken' : 'Einkaufen', s.eat ? '🍽️' : '🛒', () => openShop(b)));
      if (s.service === 'hair') acts.push(A('Neue Frisur (25 €)', '💇', () => openStyler('hair', 25)));
      if (s.service === 'clothes') acts.push(A('Neue Kleidung (40 €)', '👕', () => openStyler('clothes', 40)));
      if (s.service === 'fitness') acts.push(A('Trainieren (8 €)', '🏋️', () => activity('Training', 90, { fun: 14, energy: -12, hygiene: -25 }, 8)));
      if (b.shop === 'supermarkt' || b.shop === 'kaufhaus') acts.push(A('Ernte verkaufen', '🥕', () => openSellCrops(0.8)));
    } else if (b.zone === ZA) {
      if (b.lvl === 1) acts.push(...plotActions(b, false));
      sub = b.lvl === 1 ? 'Feld' : 'Bauernhof';
    }
  } else {
    switch (b.key) {
      case 'garden': acts.push(...plotActions(b, true)); break;
      case 'park': case 'bigpark': case 'plaza': acts.push(A('Entspannen (1 Std.)', '🌳', () => activity('Entspannen', 60, { fun: 14, energy: 4 }, 0))); break;
      case 'playground': acts.push(A('Schaukeln', '🛝', () => activity('Schaukeln', 40, { fun: 16 }, 0))); break;
      case 'pool': acts.push(A('Schwimmen (5 €)', '🏊', () => activity('Schwimmen', 90, { fun: 25, hygiene: 40, energy: -8 }, 5))); break;
      case 'cinema': acts.push(A('Film ansehen (9 €)', '🎬', () => activity('Im Kino', 120, { fun: 35 }, 9))); break;
      case 'stadium': acts.push(A('Fußballspiel (15 €)', '⚽', () => activity('Im Stadion', 120, { fun: 45, energy: -5 }, 15))); break;
      case 'market': acts.push(A('Einkaufen', '🍎', () => openShop(b, ['apfel', 'banane', 'brot', 'kaese', 'blumen', ...SEED_ITEMS])), A('Ernte verkaufen', '🥕', () => openSellCrops(1))); break;
      case 'cardealer': acts.push(A('Auto kaufen', '🚗', openCarDealer)); break;
      case 'cityhall': acts.push(A('Ins Bürgermeisterbüro', '🏛️', () => setMode('mayor'))); break;
      case 'clinic': case 'hospital': acts.push(A('Untersuchung (40 €)', '🩺', () => activity('Untersuchung', 45, { energy: 20, hygiene: 10 }, 40))); break;
      case 'school': case 'highschool': case 'university': acts.push(...eduActions(b)); break;
      case 'camper': if (p.homeId !== b.id) acts.push(A('Wieder im Wohnwagen wohnen', '🚐', () => { sellOldHome(); p.homeId = b.id; p.homeType = 'camper'; p.rent = 0; notify('🚐 Du wohnst jetzt im Wohnwagen.', 'info'); })); break;
    }
  }
  for (const j of jobsAt(b)) if (!(p.job && p.job.type === j && p.job.bid === b.id)) acts.push(A('Job: ' + JOBS[j].titles[0], '💼', () => applyJob(b, j)));
  return { title, sub, actions: acts };
}
function jobsAt(b) {
  if (b.aband) return [];
  if (isGrow(b)) {
    if (b.zone === ZC) return b.shop === 'buero' ? ['office'] : ['shop'];
    if (b.zone === ZI) return ['factory'];
    if (b.zone === ZA && b.lvl === 2) return ['farm'];
    return [];
  }
  return ({ firestation: ['fire'], firehq: ['fire'], police: ['police'], policehq: ['police'], clinic: ['medic'], hospital: ['medic', 'doctor'], school: ['teacher'], highschool: ['teacher'], university: ['teacher'], busdepot: ['driver'], cityhall: ['admin'], market: ['shop'], cardealer: ['shop'] })[b.key] || [];
}
function applyJob(b, type) {
  const p = G.player, j = JOBS[type];
  if (p.edu < j.edu) { showModal('🎓 Ausbildung nötig', 'Für „' + j.titles[0] + '“ brauchst du: ' + EDU_NAMES[j.edu] + '. Besuche Kurse in Schule oder Universität.', [{ t: 'OK' }]); return; }
  const doIt = () => {
    if (p.duty) endDuty(true);
    p.job = { type, bid: b.id, lvl: 0, shifts: 0 };
    notify('💼 Neuer Job: ' + j.titles[0] + ' bei ' + bName(b) + (j.duty ? '. Starte hier deinen Dienst!' : '. Arbeitszeit ' + j.hours[0] + '–' + j.hours[1] + ' Uhr.'), 'good');
    SND.play('cash');
    UI.refreshContext(true);
  };
  if (p.job) UI.confirm('Job wechseln?', 'Du kündigst deinen Job als ' + JOBS[p.job.type].titles[p.job.lvl] + '.', 'Wechseln', doIt);
  else doIt();
}
function jobTitle() { const p = G.player; return p.job ? JOBS[p.job.type].titles[p.job.lvl] : 'Arbeitssuchend'; }
function workActions(b) {
  const p = G.player, j = JOBS[p.job.type], acts = [];
  if (j.duty) {
    if (!p.duty) acts.push(A('Dienst beginnen (8 Std.)', '🦺', startDuty));
    else {
      acts.push(A('Dienst beenden', '🏁', () => endDuty(true)));
      const vm = { fire: 'firetruck', police: 'policecar', medic: 'ambulance' }[p.job.type];
      const [dx, dz] = bDoor(b);
      acts.push(A({ fire: 'Löschfahrzeug fahren', police: 'Streifenwagen fahren', medic: 'Rettungswagen fahren' }[p.job.type], '🚨', () => startDriving('svc', vm, 0xffffff, dx, dz, PL.h, { siren: true, home: b.id })));
    }
  } else {
    const hr = G.min / 60;
    if (hr >= j.hours[0] - 1 && hr < j.hours[1] - 0.5) acts.push(A('Schicht arbeiten (bis ' + j.hours[1] + ':00)', '💼', workShift));
    else acts.push(A('Arbeitszeit ' + j.hours[0] + '–' + j.hours[1] + ' Uhr', '🕘', () => notify('Komm zwischen ' + (j.hours[0] - 1) + ' und ' + (j.hours[1] - 1) + ' Uhr wieder.', 'info'), { disabled: true }));
  }
  return acts;
}
function promote() {
  const p = G.player, j = JOBS[p.job.type];
  const next = p.job.shifts >= 15 ? 2 : p.job.shifts >= 5 ? 1 : 0;
  if (next > p.job.lvl) {
    if (next === 2 && (p.job.type === 'medic' || p.job.type === 'office') && p.edu < 2) return;
    p.job.lvl = next;
    unlockAch('promo');
    showModal('📈 Beförderung!', 'Du bist jetzt ' + j.titles[next] + '. Neuer Lohn: ' + fmtE(j.pay[next]) + ' pro Schicht.', [{ t: 'Super!' }]);
    SND.play('fanfare');
  }
}
function workShift() {
  const p = G.player, j = JOBS[p.job.type];
  const hr = G.min / 60, start = Math.max(hr, j.hours[0]), mins = Math.max(30, j.hours[1] * 60 - Math.max(G.min, j.hours[0] * 60));
  const fullPay = j.pay[p.job.lvl] * (j.hours[1] - start) / (j.hours[1] - j.hours[0]);
  const t0 = now();
  if (G.min < j.hours[0] * 60) {
    startWarp(j.hours[0] * 60 - G.min, 'Warten auf Arbeitsbeginn', () => workShift(), 'act');
    return;
  }
  startWarp(mins, 'Arbeiten: ' + jobTitle(), (cancel) => {
    const frac = clamp((now() - t0) / mins, 0, 1);
    const pay = Math.round(fullPay * frac);
    p.money += pay; p.stats.earned += pay;
    if (frac > 0.6) { p.stats.shifts++; p.job.shifts++; unlockAch('firstjob'); }
    notify('💶 Lohn erhalten: ' + fmtE(pay), 'good'); SND.play('cash');
    promote();
  }, 'work');
}
function startDuty() {
  const p = G.player;
  p.duty = { until: now() + 8 * 60, start: now() };
  applyLook();
  notify('🦺 Dienst beginnt! Achte auf Einsätze (Pfeil oben).', 'good');
  SND.play('door');
  ensurePlayerMission(true);
  UI.refreshContext(true);
}
function endDuty(early) {
  const p = G.player;
  if (!p.duty) return;
  const hours = clamp((Math.min(now(), p.duty.until) - p.duty.start) / 60, 0, 8);
  const pay = Math.round(JOBS[p.job.type].pay[p.job.lvl] * hours / 8);
  p.duty = null;
  PL.mission = null; PL.svc = null;
  if (PL.drive && PL.drive.kind !== 'own') stopDriving(true);
  applyLook();
  p.money += pay; p.stats.earned += pay;
  if (hours >= 4) { p.stats.shifts++; p.job.shifts++; unlockAch('firstjob'); }
  notify('🏁 Dienstende. Lohn: ' + fmtE(pay), 'good');
  SND.play('cash');
  promote();
  UI.refreshContext(true);
}

// ---- Aktivitäten & Bedürfnisse ----
function activity(label, minutes, eff, cost) {
  const p = G.player;
  if (cost && p.money < cost) { notify('💶 Nicht genug Geld (' + fmtE(cost) + ').', 'warn'); return; }
  p.money -= cost || 0;
  startWarp(minutes, label + '…', (cancel) => {
    for (const k in eff) { if (k === 'hygiene' && eff[k] === 100) G.player.needs.hygiene = 100; else needAdd(k, eff[k] * (cancel ? 0.5 : 1)); }
    SND.play('ding');
  }, 'act');
}
function sleepAction() {
  const p = G.player;
  if (p.needs.energy > 92) { notify('Du bist gar nicht müde.', 'info'); return; }
  const mins = clamp(Math.round((100 - p.needs.energy) / 13 * 60), 60, 10 * 60);
  startWarp(mins, 'Schlafen 💤', () => { notify('☀️ Ausgeschlafen!', 'good'); }, 'sleep');
}
function eatItem(k, atHome) {
  const p = G.player, it = ITEMS[k];
  if (!it || !(p.inv[k] > 0)) return;
  p.inv[k]--;
  if (!p.inv[k]) delete p.inv[k];
  needAdd('hunger', atHome && it.cook ? it.cook : (it.hunger || 0));
  if (it.energy) needAdd('energy', it.energy);
  if (it.fun) needAdd('fun', it.fun);
  if (it.hygiene) needAdd('hygiene', it.hygiene);
  SND.play('eat');
}

// ---- Läden ----
function openShop(b, itemsOverride) {
  const s = SHOPS[b.shop] || { n: 'Markt', items: [] };
  const items = itemsOverride || s.items;
  const eat = !itemsOverride && s.eat;
  UI.sheet(bName(b), body => {
    body.append(h('p', { class: 'muted' }, eat ? 'Wird sofort gegessen.' : 'Landet in deiner Tasche.', ' Dein Geld: ', h('b', {}, fmtE(G.player.money))));
    const list = h('div', { class: 'items' });
    for (const k of items) {
      const it = ITEMS[k];
      if (!it) continue;
      const eff = [it.hunger ? '🍽️+' + it.hunger : '', it.energy ? '⚡+' + it.energy : '', it.fun ? '😊+' + it.fun : '', it.hygiene ? '🧼+' + it.hygiene : '', it.seed ? CROPS[it.seed].hours + ' Std. Wachstum' : '', it.tool ? (it.desc || '') : ''].filter(Boolean).join(' ');
      list.append(h('div', { class: 'item' }, h('span', { class: 'ico' }, it.i), h('div', { class: 'grow' }, h('b', {}, it.n), h('small', {}, eff)),
        btn(fmtE(it.p), () => buyItem(k, eat), 'buy')));
    }
    body.append(list);
  });
}
function buyItem(k, eat) {
  const p = G.player, it = ITEMS[k];
  if (p.money < it.p) { notify('💶 Nicht genug Geld.', 'warn'); SND.play('error'); return; }
  p.money -= it.p;
  if (eat) { p.inv[k] = (p.inv[k] || 0) + 1; eatItem(k, false); UI.bubble(it.i + ' Lecker!'); }
  else { p.inv[k] = (p.inv[k] || 0) + 1; SND.play('cash'); UI.bubble(it.i + ' ' + it.n + ' gekauft'); }
  UI.refreshSheet();
}
function openInventory(atHome) {
  UI.sheet(atHome ? 'Essen zu Hause' : 'Deine Tasche', body => {
    const p = G.player, keys = Object.keys(p.inv).filter(k => p.inv[k] > 0);
    if (!keys.length) { body.append(h('p', {}, 'Deine Tasche ist leer. Kauf etwas im Laden!')); return; }
    const list = h('div', { class: 'items' });
    for (const k of keys) {
      const it = ITEMS[k];
      if (!it) continue;
      const edible = it.hunger || it.energy || it.fun || it.hygiene;
      list.append(h('div', { class: 'item' }, h('span', { class: 'ico' }, it.i), h('div', { class: 'grow' }, h('b', {}, it.n + ' ×' + p.inv[k]), h('small', {}, it.cook && atHome ? 'Gekocht: 🍽️+' + it.cook : (it.hunger ? '🍽️+' + it.hunger : (it.seed ? 'Saatgut' : (it.tool ? 'Werkzeug' : ''))))),
        edible ? btn(it.hygiene && !it.hunger ? 'Benutzen' : 'Essen', () => { eatItem(k, atHome); UI.refreshSheet(); }) : ''));
    }
    body.append(list);
  });
}
function openSellCrops(factor) {
  UI.sheet('Ernte verkaufen', body => {
    const p = G.player, keys = Object.keys(p.inv).filter(k => k.startsWith('crop_') && p.inv[k] > 0);
    if (!keys.length) { body.append(h('p', {}, 'Du hast keine Ernte dabei. Pflanze etwas im Gemeinschaftsgarten oder pachte ein Feld!')); return; }
    let total = 0;
    const list = h('div', { class: 'items' });
    for (const k of keys) {
      const it = ITEMS[k], price = Math.round(it.p * factor * 10) / 10, sum = Math.round(price * p.inv[k]);
      total += sum;
      list.append(h('div', { class: 'item' }, h('span', { class: 'ico' }, it.i), h('div', { class: 'grow' }, h('b', {}, it.n + ' ×' + p.inv[k]), h('small', {}, fmtE(price) + ' pro Stück')),
        btn(fmtE(sum), () => { p.money += sum; p.stats.earned += sum; delete p.inv[k]; SND.play('cash'); UI.refreshSheet(); }, 'buy')));
    }
    body.append(list, h('p', { class: 'muted' }, 'Zusammen: ' + fmtE(total)));
  });
}
function openStyler(kind, price) {
  const p = G.player;
  if (p.money < price) { notify('💶 Nicht genug Geld (' + fmtE(price) + ').', 'warn'); return; }
  UI.lookEditor(kind, () => { p.money -= price; SND.play('cash'); notify('✨ Neuer Look!', 'good'); });
}

// ---- Wohnen ----
function rentPrice(b) { return Math.round(12 + b.lvl * 7 + T.lv[idx(b.x, b.y)] * 25); }
function housePrice(b) { return Math.round((5000 + T.lv[idx(b.x, b.y)] * 14000) / 100) * 100; }
function sellOldHome() {
  const p = G.player;
  if (p.homeType === 'own') { const old = G.blds.get(p.homeId); if (old) { const v = Math.round(housePrice(old) * 0.9); p.money += v; notify('🏡 Altes Haus verkauft: +' + fmtE(v), 'info'); } }
}
function moveIn(b, type, rent) {
  const p = G.player;
  if (p.homeId !== b.id) sellOldHome();
  p.homeId = b.id; p.homeType = type; p.rent = rent; p.unpaid = 0;
  notify('🏠 Willkommen in deinem neuen Zuhause: ' + addressOf(b), 'good');
  SND.play('fanfare');
  UI.refreshContext(true);
}
function rentHome(b) { UI.confirm('Hier einziehen?', 'Miete: ' + fmtE(rentPrice(b)) + ' pro Tag (wird um Mitternacht abgebucht).', 'Einziehen', () => moveIn(b, 'rent', rentPrice(b))); }
function buyHouse(b) {
  const pr = housePrice(b);
  if (G.player.money < pr) { showModal('💶 Zu teuer', 'Das Haus kostet ' + fmtE(pr) + '. Du hast ' + fmtE(G.player.money) + '. Arbeite, um Geld zu verdienen!', [{ t: 'OK' }]); return; }
  UI.confirm('Haus kaufen?', 'Preis: ' + fmtE(pr) + '. Keine Miete mehr!', 'Kaufen', () => { G.player.money -= pr; moveIn(b, 'own', 0); unlockAch('house'); });
}

// ---- Anbau ----
function plotGrowth(b) {
  const pl = b.plot;
  if (!pl || !pl.crop) return 0;
  const c = CROPS[pl.crop];
  return clamp(((now() - pl.planted) / 60 * (1 + (pl.waters || 0) * 0.25)) / c.hours, 0, 1);
}
function plotActions(b, free) {
  const p = G.player, pl = b.plot;
  if (!free && !p.fields.includes(b.id)) return [A('Feld pachten (15 €/Tag)', '🌾', () => UI.confirm('Feld pachten?', '15 € pro Tag. Hier kannst du Gemüse anbauen und verkaufen.', 'Pachten', () => { p.fields.push(b.id); b.plot = { crop: null }; notify('🌾 Feld gepachtet! Kaufe Saatgut im Gartencenter, Baumarkt oder Supermarkt.', 'good'); UI.refreshContext(true); }))];
  if (free && pl && pl.crop && pl.owner && pl.owner !== 'p') return [];
  if (!pl || !pl.crop) return [A('Pflanzen', '🌱', () => openPlant(b))];
  if (pl.dead) return [A('Verdorrte Pflanzen entfernen', '🧹', () => { b.plot = { crop: null }; updateCropVisual(b); UI.refreshContext(true); })];
  const g = plotGrowth(b);
  if (g >= 1) return [A('Ernten (' + CROPS[pl.crop].n + ')', '🧺', () => harvest(b))];
  const acts = [];
  if (now() - (pl.lastWater || 0) > 6 * 60 && (pl.waters || 0) < 3) acts.push(A('Gießen', '💧', () => { pl.waters = (pl.waters || 0) + 1; pl.lastWater = now(); SND.play('water'); notify('💧 Gegossen – wächst jetzt schneller.', 'good'); UI.refreshContext(true); }));
  acts.push(A(CROPS[pl.crop].n + ': ' + Math.round(g * 100) + ' %', '⏳', () => { }, { disabled: true }));
  return acts;
}
function openPlant(b) {
  const p = G.player;
  const seeds = SEED_ITEMS.filter(k => p.inv[k] > 0);
  if (!seeds.length) { showModal('🌰 Kein Saatgut', 'Kaufe Saatgut im Gartencenter, Baumarkt, Supermarkt oder auf dem Wochenmarkt.', [{ t: 'OK' }]); return; }
  UI.sheet('Was möchtest du pflanzen?', body => {
    const list = h('div', { class: 'items' });
    for (const k of seeds) {
      const c = CROPS[ITEMS[k].seed];
      list.append(h('div', { class: 'item' }, h('span', { class: 'ico' }, c.i), h('div', { class: 'grow' }, h('b', {}, c.n + ' (×' + p.inv[k] + ')'), h('small', {}, c.hours + ' Std. · Ernte ' + c.yield[0] + '–' + c.yield[1] + ' Stück · ' + fmtE(c.price) + '/Stück')),
        btn('Pflanzen', () => { p.inv[k]--; if (!p.inv[k]) delete p.inv[k]; b.plot = { crop: ITEMS[k].seed, planted: now(), waters: 0, lastWater: 0, owner: 'p' }; updateCropVisual(b); UI.closeSheet(); SND.play('plant'); notify('🌱 ' + c.n + ' gepflanzt. Gießen beschleunigt das Wachstum!', 'good'); UI.refreshContext(true); })));
    }
    body.append(list);
  });
}
function harvest(b) {
  const p = G.player, pl = b.plot, c = CROPS[pl.crop];
  const n = Math.round(rint(c.yield[0], c.yield[1]) * (1 + (pl.waters || 0) * 0.12));
  const k = 'crop_' + pl.crop;
  p.inv[k] = (p.inv[k] || 0) + n;
  p.stats.harvests++;
  RT.playerFood = (RT.playerFood || 0) + n * 2;
  b.plot = { crop: null };
  updateCropVisual(b);
  unlockAch('harvest');
  SND.play('cash');
  showModal('🧺 Ernte!', 'Du hast ' + n + '× ' + c.n + ' geerntet. Verkaufe sie auf dem Wochenmarkt oder iss sie selbst.', [{ t: 'Super!' }]);
  UI.refreshContext(true);
}
function plotRipenCheck() {
  for (const b of G.blds.values()) {
    const pl = b.plot;
    if (!pl || !pl.crop || pl.dead) continue;
    const g = plotGrowth(b);
    if (g >= 1 && !pl.ripeAt) { pl.ripeAt = now(); if (G.player.created) notify('🌽 Deine ' + CROPS[pl.crop].n + ' sind reif!', 'good', bCenter(b)); }
    if (pl.ripeAt && now() - pl.ripeAt > 48 * 60) { pl.dead = true; notify('🥀 Deine ' + CROPS[pl.crop].n + ' sind verdorrt.', 'warn'); }
  }
}

// ---- Bildung ----
function eduActions(b) {
  const p = G.player, hr = G.min / 60;
  const open = hr >= 8 && hr < 20;
  if (b.key === 'university') {
    if (p.edu >= 2) return [A('Studium abgeschlossen ✓', '🎓', () => { }, { disabled: true })];
    if (p.edu < 1) return [A('Erst Ausbildung abschließen', '📘', () => { }, { disabled: true })];
    if (!open) return [A('Vorlesungen 8–20 Uhr', '🕘', () => { }, { disabled: true })];
    return [A('Vorlesung (60 €, 4 Std.) ' + p.eduProg + '/6', '🎓', () => course(60, 240, 6, 2))];
  }
  if (p.edu >= 1) return [A('Ausbildung abgeschlossen ✓', '📘', () => { }, { disabled: true })];
  if (!open) return [A('Kurse 8–20 Uhr', '🕘', () => { }, { disabled: true })];
  return [A('Kurs (30 €, 3 Std.) ' + p.eduProg + '/5', '📘', () => course(30, 180, 5, 1))];
}
function course(cost, mins, need, level) {
  const p = G.player;
  if (p.money < cost) { notify('💶 Nicht genug Geld.', 'warn'); return; }
  p.money -= cost;
  startWarp(mins, 'Lernen 📚', (cancel) => {
    if (cancel) return;
    p.eduProg++;
    if (p.eduProg >= need) {
      p.edu = level; p.eduProg = 0;
      if (level === 2) unlockAch('study');
      showModal('🎓 Geschafft!', 'Du hast ' + (level === 1 ? 'deine Ausbildung' : 'dein Studium') + ' abgeschlossen. Jetzt kannst du bessere Jobs bekommen!', [{ t: 'Juhu!' }]);
      SND.play('fanfare');
    } else notify('📚 Kurs geschafft: ' + p.eduProg + '/' + need, 'good');
    needAdd('fun', -4);
  }, 'work');
}

// ---- Autohaus ----
function openCarDealer() {
  const p = G.player;
  let col = CAR_COLORS[0];
  UI.sheet('Autohaus', body => {
    body.append(h('p', { class: 'muted' }, 'Dein Geld: ', h('b', {}, fmtE(p.money)), p.car ? ' · Dein altes Auto wird in Zahlung genommen (50 %).' : ''));
    const sw = h('div', { class: 'swatches' });
    for (const c of CAR_COLORS) { const s = h('button', { class: 'sw' + (c === col ? ' on' : ''), style: 'background:#' + c.toString(16).padStart(6, '0'), 'aria-label': 'Farbe' }); s.onclick = () => { col = c; sw.querySelectorAll('.sw').forEach(x => x.classList.remove('on')); s.classList.add('on'); }; sw.append(s); }
    body.append(h('b', {}, 'Farbe'), sw);
    const list = h('div', { class: 'items' });
    for (const k in CARS) {
      const c = CARS[k];
      const trade = p.car ? Math.round(CARS[p.car.type].p * 0.5) : 0;
      list.append(h('div', { class: 'item' }, h('span', { class: 'ico' }, k === 'sport' ? '🏎️' : k === 'pickup' ? '🛻' : '🚗'), h('div', { class: 'grow' }, h('b', {}, c.n), h('small', {}, 'bis ' + Math.round(c.vmax * 3.6) + ' km/h')),
        btn(fmtE(c.p - trade), () => {
          if (p.money < c.p - trade) { notify('💶 Nicht genug Geld.', 'warn'); SND.play('error'); return; }
          p.money -= c.p - trade;
          p.car = { type: k, col };
          const dealer = [...G.blds.values()].find(b => b.key === 'cardealer');
          const [dx, dz] = dealer ? bDoor(dealer) : [PL.x + 3, PL.z];
          p.carPos = { x: dx, z: dz, h: 0 };
          unlockAch('car');
          UI.closeSheet();
          showModal('🚗 Glückwunsch!', 'Dein neuer ' + c.n + ' steht vor der Tür. Geh hin und steig ein!', [{ t: 'Los geht\'s' }]);
          SND.play('fanfare');
        }, 'buy')));
    }
    body.append(list);
  });
}
function callCar() {
  const p = G.player;
  if (!p.car) return;
  if (PL.drive) return;
  const tx = Math.floor(PL.x / TS), tz = Math.floor(PL.z / TS);
  const i = findFreeTile(tx, tz, 12, (i) => T.road[i] > 0);
  if (i < 0) { notify('Keine Straße in der Nähe.', 'warn'); return; }
  p.carPos = { x: cw(tX(i)), z: cw(tY(i)), h: 0 };
  notify('🚗 Dein Auto steht auf der ' + streetOf(i) + '.', 'good');
  p.waypoint = [p.carPos.x, p.carPos.z]; p.wayLabel = 'Dein Auto';
}

// ---- Fahrtziel wählen ----
function openRideChooser(tile) {
  const st = G.stops.get(tile);
  UI.sheet((st.type === 2 ? '🚆 ' : '🚌 ') + st.name, body => {
    body.append(h('p', { class: 'muted' }, 'Wohin möchtest du fahren? Fahrkarte: ' + (st.type === 2 ? '4 €' : '2 €')));
    const list = h('div', { class: 'items' });
    for (const lid of st.lines) {
      const l = G.lines.find(x => x.id === lid);
      if (!l) continue;
      for (const t of l.stops) {
        if (t === tile) continue;
        const s2 = G.stops.get(t);
        list.append(h('div', { class: 'item' }, h('span', { class: 'ico line', style: 'background:#' + l.color.toString(16).padStart(6, '0') }, l.name.replace('Linie ', '')), h('div', { class: 'grow' }, h('b', {}, s2.name), h('small', {}, l.name + (l.broken ? ' · unterbrochen!' : ''))),
          btn('Warten', () => { waitForVehicle(tile, t); UI.closeSheet(); })));
      }
    }
    body.append(list);
  });
}
