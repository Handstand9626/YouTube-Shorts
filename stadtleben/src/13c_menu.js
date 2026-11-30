// ===== Menüs, Tutorial, Moduswechsel =====
const countZone = z => { let n = 0; for (let i = 0; i < NT; i++) if (T.zone[i] === z) n++; return n; };
const hasB = (...keys) => { for (const b of G.blds.values()) if (keys.includes(b.key)) return true; return false; };
const TUT = [
  { t: 'Straße bauen', d: 'Öffne „Straßen“ und ziehe eine Straße von der Autobahn (links) in dein Land.', c: () => SIM.roadCount >= 30, r: 1000 },
  { t: 'Wohngebiet', d: 'Unter „Zonen“: Ziehe eine grüne Wohnzone direkt neben deine Straße.', c: () => countZone(1) >= 10, r: 1000 },
  { t: 'Strom', d: 'Unter „Versorgung“: Baue Windräder oder ein Kohlekraftwerk an die Straße.', c: () => G.stats.pwProd > 0, r: 1500 },
  { t: 'Wasser', d: 'Baue eine Wasserpumpe am Fluss (oder einen Wasserturm) und ein Abwasserrohr am Ufer.', c: () => G.stats.waProd > 0 && G.stats.sewCap > 0, r: 1500 },
  { t: 'Arbeit & Läden', d: 'Ziehe blaue Gewerbezonen und gelbe Industriezonen – dort entstehen Jobs.', c: () => countZone(2) >= 4 && countZone(3) >= 4, r: 1500 },
  { t: 'Essen anbauen', d: 'Ziehe braune Landwirtschaftszonen. Bauernhöfe und Felder versorgen die Stadt mit Essen.', c: () => countZone(4) >= 6, r: 1500 },
  { t: '150 Einwohner', d: 'Lass die Stadt wachsen. Die Balken oben links zeigen, was gebraucht wird.', c: () => G.stats.pop >= 150, r: 2000 },
  { t: 'Sicherheit', d: 'Baue eine Feuerwache und eine Polizeiwache (unter „Sicherheit“).', c: () => hasB('firestation', 'firehq') && hasB('police', 'policehq'), r: 3000 },
  { t: 'Buslinie', d: 'Baue ein Busdepot, setze Haltestellen auf gerade Straßen und erstelle eine Buslinie.', c: () => G.lines.some(l => !l.editing && l.type === 'bus'), r: 3000 },
  { t: 'Dein eigenes Leben', d: 'Tippe unten rechts auf „Leben“, erstelle deinen Charakter und erkunde deine Stadt!', c: () => G.player.created, r: 1000 },
];
function tutorialCheck(silent) {
  if (!G || G.tut.done) return;
  let changed = false;
  while (G.tut.step < TUT.length && TUT[G.tut.step].c()) {
    const s = TUT[G.tut.step];
    if (!silent) { G.money += s.r; notify('✅ Aufgabe geschafft: ' + s.t + ' (+' + fmtE(s.r) + ')', 'good'); SND.play('cash'); }
    G.tut.step++; changed = true;
  }
  if (G.tut.step >= TUT.length) { G.tut.done = true; if (!silent && changed) showModal('🏆 Tutorial geschafft!', 'Du kennst jetzt alles Wichtige. Baue deine Stadt groß – bis zur Weltstadt!', [{ t: 'Juhu!' }]); }
  UI.tutorial();
}
UI.tutorial = function () {
  const box = $('tut');
  if (!G || G.tut.done || UIS.mode !== 'mayor') { box.hidden = true; return; }
  box.hidden = false;
  box.classList.toggle('min', !!G.tut.hidden);
  const s = TUT[G.tut.step];
  setText('tutStep', 'Aufgabe ' + (G.tut.step + 1) + '/' + TUT.length + (G.tut.hidden ? ': ' + s.t : ''));
  setText('tutTitle', s.t);
  setText('tutText', s.d);
  setText('tutReward', 'Belohnung: ' + fmtE(s.r));
};
UI.tutorialProgress = function () {
  if (!G || G.tut.done) return;
  UI._tc = (UI._tc || 0) + 1;
  if (UI._tc % 4 === 0) tutorialCheck();
};

// ---- Moduswechsel ----
function setMode(m) {
  if (!G) return;
  if (m === 'life') {
    if (!G.player.created) { toolSelect('select'); UI.closeSheet(); UI.closeDrawer(); UI.openCreator(); return; }
    if (!PL.group) buildCharacter();
    applyLook();
    if (!PL.active) playerSpawnIfNeeded();
    PL.active = true;
    CAM.trans = { from: R3.camera.position.clone(), look: new THREE.Vector3(CAM.tx, 0, CAM.tz), t: 0 };
    CAM.yaw = bestLifeYaw(Math.atan2(R3.camera.position.x - PL.x, R3.camera.position.z - PL.z));
    CAM.curLife = undefined;
    toolSelect('select'); UI.closeSheet();
    if (GROUND.grid) GROUND.grid.visible = false;
    UIS.mode = 'life';
    unlockAch('walk');
    if (G.speed > 1) setSpeed(1);
    tutorialCheck();
  } else if (m === 'mayor') {
    if (UIS.mode === 'life' || document.body.dataset.mode === 'creator') { CAM.tx = PL.x || CAM.tx; CAM.tz = PL.z || CAM.tz; CAM.dist = CAM.dDist = 120; }
    UIS.mode = 'mayor';
    UI.togglePhone(false);
    UI.actionRelease();
    $('creator').hidden = true;
  }
  RT.dirty.zoneTex = true; refreshZoneTex();
  UI.modeChanged();
}

// ---- Hauptmenü ----
UI.showMenu = function () {
  UIS.mode = 'menu';
  document.body.dataset.mode = 'menu';
  const m = $('menu'), box = $('menuBox');
  box.innerHTML = '';
  box.append(h('h1', {}, 'Stadtleben'), h('p', { class: 'tag' }, 'Baue deine Stadt als Bürgermeister:in – und lebe darin als ganz normaler Mensch.'));
  const col = h('div', { class: 'mcol' });
  const info = localSaveInfo();
  const cont = (src, inf) => {
    const b = btn(h('span', {}, '▶ Weiterspielen'), () => continueGame(src), 'primary big');
    b.append(h('small', {}, inf.name + ' · ' + fmtN(inf.pop) + ' Einw. · Tag ' + (inf.day + 1) + (src === 'cloud' ? ' · ☁️ Cloud' : ' · Dieses Gerät')));
    return b;
  };
  if (info) col.append(cont('local', info));
  if (CLOUD.info && (!info || CLOUD.info.savedAt > info.savedAt + 1000)) col.append(cont('cloud', CLOUD.info));
  col.append(btn('🏗️ Neue Stadt gründen', () => UI.newGameDialog(), info ? 'big' : 'primary big'));
  col.append(btn('📂 Spielstand aus Datei laden', importFile, 'big'));
  col.append(btn('❓ So wird gespielt', () => UI.help(), 'big'));
  box.append(col);
  box.append(h('p', { class: 'fine' }, CLOUD.ready ? '☁️ Spielstände werden auch in deinem Konto gespeichert – so kannst du am Handy und am Computer weiterspielen.' : 'Spielstände werden auf diesem Gerät gespeichert.'));
  m.hidden = false;
};
UI.hideMenu = function () { $('menu').hidden = true; };
UI.newGameDialog = function () {
  const box = $('menuBox');
  box.innerHTML = '';
  box.append(h('h2', {}, 'Neue Stadt'));
  const name = h('input', { id: 'cityNameIn', value: pick(['Sonnenfeld', 'Neustadt', 'Birkenau', 'Lindenhain', 'Seeburg', 'Wiesental', 'Kleeberg', 'Rosental']), maxlength: 22, 'aria-label': 'Name der Stadt', autocomplete: 'off' });
  box.append(h('label', { class: 'opt' }, h('b', {}, 'Name deiner Stadt'), name));
  let mapType = 'fluss', start = 'empty';
  const mt = h('div', { class: 'chips big' });
  for (const [k, n] of [['fluss', '🏞️ Flusstal'], ['seen', '💧 Seenland'], ['kueste', '🌊 Küste']]) {
    const c = h('button', { class: 'chip' + (k === mapType ? ' on' : ''), type: 'button' }, n);
    c.addEventListener('click', () => { mapType = k; mt.querySelectorAll('.chip').forEach(x => x.classList.remove('on')); c.classList.add('on'); SND.play('click'); });
    mt.append(c);
  }
  box.append(h('div', { class: 'opt' }, h('b', {}, 'Landschaft'), mt));
  const st = h('div', { class: 'choice' });
  for (const [k, n, d] of [['empty', 'Leeres Land', 'Du startest mit 60.000 € und baust alles selbst. Mit Anleitung.'], ['town', 'Kleinstadt', 'Eine fertige kleine Stadt mit Bus, Feuerwehr und Polizei – direkt losleben!']]) {
    const c = h('button', { class: 'pick' + (k === start ? ' on' : ''), type: 'button' }, h('b', {}, n), h('small', {}, d));
    c.addEventListener('click', () => { start = k; st.querySelectorAll('.pick').forEach(x => x.classList.remove('on')); c.classList.add('on'); SND.play('click'); });
    st.append(c);
  }
  box.append(h('div', { class: 'opt' }, h('b', {}, 'Start'), st));
  box.append(h('div', { class: 'row end' }, btn('Zurück', () => UI.showMenu()), btn('Stadt gründen', () => {
    const doIt = () => { startNewGame({ name: (name.value || '').trim().slice(0, 22) || 'Neustadt', mapType }, start); };
    if (localSaveInfo()) UI.confirm('Neue Stadt gründen?', 'Dein bisheriger Spielstand auf diesem Gerät wird beim nächsten Speichern überschrieben. Tipp: Vorher im Spielmenü als Datei exportieren.', 'Neue Stadt', doIt);
    else doIt();
  }, 'primary')));
};
function startNewGame(opts, start) {
  UI.hideMenu();
  UI.loading(true, 'Land wird vermessen…');
  setTimeout(() => {
    newWorld(Object.assign({ seed: (Math.random() * 1e9) | 0 }, opts), start);
    UI.loading(false);
    UIS.mode = 'mayor';
    setMode('mayor');
    G.speed = 1; UI.updateSpeedBtns();
    if (start === 'town') showModal('Willkommen in ' + G.name + '!', 'Deine Kleinstadt ist bereit. Als Bürgermeister:in baust du weiter – oder du tippst unten rechts auf „Leben“ und erkundest die Stadt mit deinem eigenen Charakter.', [{ t: 'Los geht\'s' }]);
    else showModal('Willkommen, Bürgermeister:in!', 'Das ist dein Land. Die Autobahn links verbindet dich mit der Welt. Folge den Aufgaben links unten – dort lernst du alles Wichtige.', [{ t: 'Los geht\'s' }]);
    saveGame(true);
  }, 30);
}
function continueGame(src) {
  UI.hideMenu();
  UI.loading(true, 'Lade ' + (src === 'cloud' ? 'aus der Cloud' : 'Spielstand') + '…');
  setTimeout(async () => {
    try {
      const o = src === 'cloud' ? await cloudLoad() : localLoad();
      if (!o) throw new Error('leer');
      loadGame(o);
      UI.loading(false);
      setMode('mayor');
      notify('💾 Spielstand geladen: ' + G.name, 'good');
    } catch (e) {
      console.error(e);
      UI.loading(false);
      UI.showMenu();
      showModal('Laden fehlgeschlagen', 'Der Spielstand konnte nicht geladen werden.', [{ t: 'OK' }]);
    }
  }, 30);
}
UI.loading = function (on, txt) { $('loading').hidden = !on; if (txt) setText('loadTxt', txt); };
UI.help = function () {
  const box = $('menuBox');
  box.innerHTML = '';
  box.append(h('h2', {}, 'So wird gespielt'));
  const sec = (t, ...ps) => h('div', { class: 'help' }, h('h3', {}, t), ...ps.map(p => h('p', {}, p)));
  box.append(h('div', { class: 'helpgrid' },
    sec('🏛️ Bürgermeister:in', 'Baue Straßen von der Autobahn aus. Weise Zonen zu: grün = Wohnen, blau = Gewerbe, gelb = Industrie, braun = Landwirtschaft. Häuser wachsen von selbst.', 'Sorge für Strom, Wasser, Abwasser und Müllabfuhr. Feuerwehr, Polizei, Ärzte, Schulen und Parks machen die Leute glücklich – und die Stadt wächst.'),
    sec('🚌 Bus & Bahn', 'Baue ein Busdepot, setze Haltestellen auf gerade Straßen und erstelle Linien. Ab 1.200 Einwohnern gibt es Gleise und Bahnhöfe.'),
    sec('🙂 Leben', 'Tippe auf „Leben“: Erstelle deinen Charakter und lauf durch deine Stadt. Arbeite (z. B. bei Feuerwehr oder Polizei), kauf ein, miete eine Wohnung, pflanze Gemüse, fahr Bus oder kauf ein Auto.', 'Achte auf Hunger, Energie, Spaß und Hygiene!'),
    sec('🎮 Steuerung', IS_TOUCH ? 'Bürgermeister: 1 Finger = bauen bzw. schieben, 2 Finger = zoomen und drehen. Leben: Joystick links, rechts wischen = umsehen, großer Knopf = Aktion.' : 'Bürgermeister: Linke Maus = bauen/schieben, rechte Maus = drehen, Mausrad = zoomen, WASD = bewegen, R = Gebäude drehen, Leertaste = Pause. Leben: WASD laufen, Shift rennen, Maus ziehen = umsehen, E = Aktion, F = Auto, P = Handy, Tab = Modus wechseln.')));
  box.append(h('div', { class: 'row end' }, btn('Zurück', () => { if (UIS.mode === 'menu') UI.showMenu(); else UI.hideMenu(); }, 'primary')));
  $('menu').hidden = false;
};

// ---- Spielmenü ----
UI.openGameMenu = function () {
  UI.sheet('Spiel', body => {
    const st = h('p', { class: 'muted', id: 'saveState' }, RT.lastSave ? 'Zuletzt gespeichert: ' + new Date(RT.lastSave).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + (CLOUD.ready ? ' (auch in der Cloud)' : '') : 'Automatisch gespeichert wird jeden Spieltag.');
    body.append(st);
    body.append(h('div', { class: 'row wrap' },
      btn('💾 Speichern', async () => { await saveGame(false); UI.refreshSheet(); }, 'primary'),
      btn('📤 Als Datei exportieren', exportFile),
      btn('📂 Datei laden', importFile)));
    body.append(h('h3', {}, 'Einstellungen'));
    const q = h('div', { class: 'chips' });
    for (const k of ['hoch', 'mittel', 'niedrig']) {
      const c = h('button', { class: 'chip' + (R3.quality === k ? ' on' : ''), type: 'button' }, 'Grafik ' + k);
      c.addEventListener('click', () => { setQuality(k); UI.refreshSheet(); });
      q.append(c);
    }
    body.append(q);
    body.append(h('div', { class: 'chips' },
      chipToggle('Ton', SND.on, v => SND.setOn(v)),
      chipToggle('Minikarte', UIS.minimap, v => { UIS.minimap = v; saveSetting('minimap', v); UI.minimapVis(); }),
      chipToggle('Tutorial', !G.tut.done, v => { if (v) { G.tut.done = false; G.tut.step = 0; G.tut.hidden = false; tutorialCheck(true); } else G.tut.done = true; UI.tutorial(); })));
    body.append(h('h3', {}, 'Mehr'));
    body.append(h('div', { class: 'row wrap' }, btn('❓ Anleitung', () => { UI.closeSheet(); UI.help(); }), btn('🏠 Hauptmenü', () => UI.confirm('Zum Hauptmenü?', 'Dein Spiel wird vorher gespeichert.', 'Ja', async () => { await saveGame(true); UI.closeSheet(); toMenu(); }))));
    body.append(h('p', { class: 'fine' }, 'Stadtleben · Version ' + GAME_VERSION + ' · ' + (CLOUD.ready ? 'Cloud-Speicher aktiv' : 'Lokaler Speicher')));
  });
};
function chipToggle(label, val, fn) {
  const c = h('button', { class: 'chip' + (val ? ' on' : ''), type: 'button' }, label + (val ? ': an' : ': aus'));
  c.addEventListener('click', () => { val = !val; fn(val); c.classList.toggle('on', val); c.textContent = label + (val ? ': an' : ': aus'); SND.play('click'); });
  return c;
}
function setQuality(k) {
  R3.quality = k; saveSetting('quality', k);
  R3.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, k === 'hoch' ? 2 : k === 'mittel' ? 1.5 : 1));
  R3.renderer.setSize(innerWidth, innerHeight);
  PART.updateScale();
  AG.maxCars = k === 'hoch' ? 160 : k === 'mittel' ? 110 : 60; AG.maxPeds = k === 'hoch' ? 110 : k === 'mittel' ? 70 : 40;
  for (const p of R3.pools.values()) p.mesh.castShadow = p.cast && k !== 'niedrig';
}
function toMenu() {
  UI.togglePhone(false);
  $('creator').hidden = true;
  RT.silent = true;
  newWorld({ seed: 424242, mapType: 'fluss', name: 'Sonnenfeld' }, 'demo');
  RT.silent = false;
  UI.showMenu();
}
