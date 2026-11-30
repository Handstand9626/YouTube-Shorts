// ===== Bürgermeister-Werkzeuge: Bauen, Zonen, Abriss, Linien =====
const TOOL = { id: 'select', kind: 'tap', key: null, rot: 0, drag: null, tiles: [], cost: 0, valid: true, msg: '', hover: -1, line: null, ghost: null };

function toolDef(id) {
  if (id.startsWith('place:')) { const k = id.slice(6); return { kind: 'place', key: k, name: BUILD[k].name }; }
  return TOOLDEF[id] ? Object.assign({ key: id }, TOOLDEF[id]) : { kind: 'tap', name: 'Auswählen' };
}
function toolSelect(id) {
  toolCancelDrag();
  if (TOOL.line && TOOL.line.editing && !(id === 'busline' || id === 'trainline')) finishLine(false);
  const d = toolDef(id);
  if (d.unlock !== undefined && !isUnlocked(id.startsWith('place:') ? id.slice(6) : id)) { notify('🔒 Noch nicht freigeschaltet.', 'warn'); return; }
  TOOL.id = id; TOOL.kind = d.kind; TOOL.key = d.key; TOOL.msg = ''; TOOL.cost = 0;
  if (id === 'busline' || id === 'trainline') startLine(id === 'busline' ? 'bus' : 'train');
  if (GROUND.grid) GROUND.grid.visible = id !== 'select';
  UIS.showZonesUnder = id.startsWith('zone') || id === 'dezone';
  RT.dirty.zoneTex = true; refreshZoneTex();
  updateGhost();
  UI.toolChanged();
}
function toolCancel() { toolSelect('select'); }
function toolRotate() { TOOL.rot = (TOOL.rot + 1) & 3; updateGhost(); UI.toolChanged(); }

// L-förmige Linie von a nach b
function lineTiles(a, b) {
  const ax = tX(a), ay = tY(a), bx = tX(b), by = tY(b), out = [];
  const sx = Math.sign(bx - ax), sy = Math.sign(by - ay);
  if (Math.abs(bx - ax) >= Math.abs(by - ay)) {
    for (let x = ax; ; x += sx) { out.push(idx(x, ay)); if (x === bx) break; }
    if (sy) for (let y = ay + sy; ; y += sy) { out.push(idx(bx, y)); if (y === by) break; }
  } else {
    for (let y = ay; ; y += sy) { out.push(idx(ax, y)); if (y === by) break; }
    if (sx) for (let x = ax + sx; ; x += sx) { out.push(idx(x, by)); if (x === bx) break; }
  }
  return out;
}
function rectTiles(a, b) {
  const x0 = Math.min(tX(a), tX(b)), x1 = Math.max(tX(a), tX(b)), y0 = Math.min(tY(a), tY(b)), y1 = Math.max(tY(a), tY(b)), out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(idx(x, y));
  return out;
}

// ---- Prüfen & Kosten ----
function checkLine(tiles, id) {
  let cost = 0, valid = true, msg = '';
  const per = [];
  for (const i of tiles) {
    let ok = true, c = 0;
    if (id === 'road' || id === 'bigroad') {
      const t = id === 'road' ? 1 : 2;
      if (T.bld[i] >= 0) { ok = false; msg = 'Gebäude im Weg – erst abreißen.'; }
      else if (T.road[i] === t) c = 0;
      else c = (TOOLDEF[id].cost - (T.road[i] === 1 ? TOOLDEF.road.cost : 0)) * (T.terrain[i] === 1 ? 4 : 1);
    } else if (id === 'rail') {
      if (T.bld[i] >= 0) { ok = false; msg = 'Gebäude im Weg – erst abreißen.'; }
      else if (T.stop[i] === 1) { ok = false; msg = 'Bushaltestelle im Weg.'; }
      else c = T.rail[i] ? 0 : TOOLDEF.rail.cost * (T.terrain[i] === 1 ? 4 : 1);
    } else if (id === 'pline') {
      if (T.bld[i] >= 0) { ok = false; msg = 'Gebäude im Weg.'; }
      else c = (T.pline[i] || T.road[i]) ? 0 : TOOLDEF.pline.cost;
    }
    per.push(ok);
    if (!ok) valid = false;
    cost += c;
  }
  if (cost > G.money && cost > 0) { valid = false; msg = 'Nicht genug Geld.'; }
  return { cost, valid, msg, per };
}
function applyLine(tiles, id) {
  if (id === 'road' || id === 'bigroad') {
    const t = id === 'road' ? 1 : 2;
    let sid = 0;
    for (const i of tiles) if (T.street[i]) { sid = T.street[i]; break; }
    if (!sid) {
      // Name eines angrenzenden Straßenstücks fortführen
      const a = tiles[0], ax = tX(a), ay = tY(a);
      for (const [dx, dy] of DIRS) { const n = idx(clamp(ax + dx, 0, W - 1), clamp(ay + dy, 0, H - 1)); if (T.road[n] && T.street[n] && tiles.length < 3) { sid = T.street[n]; break; } }
    }
    if (!sid) sid = newStreet(randomStreetName());
    for (const i of tiles) {
      if (T.bld[i] >= 0) continue;
      T.road[i] = t; if (!T.street[i]) T.street[i] = sid;
      T.zone[i] = 0; if (T.tree[i]) { T.tree[i] = 0; RT.dirty.trees = true; }
      T.pline[i] = 0;
    }
  } else if (id === 'rail') {
    for (const i of tiles) { if (T.bld[i] >= 0) continue; T.rail[i] = 1; T.zone[i] = 0; if (T.tree[i]) { T.tree[i] = 0; RT.dirty.trees = true; } T.pline[i] = 0; }
  } else if (id === 'pline') {
    for (const i of tiles) { if (T.bld[i] >= 0 || T.road[i]) continue; T.pline[i] = 1; if (T.tree[i]) { T.tree[i] = 0; RT.dirty.trees = true; } }
  }
  infraChanged();
}
function infraChanged() {
  recomputeRoads(); rebuildRoads(); countInfra(); rebuildStops();
  RT.dirty.zones = true; RT.dirty.zoneTex = true; RT.dirty.lines = true; RT.dirty.stn = true; RT.dirty.blist2 = true;
  if (RT.dirty.trees) { rebuildTrees(); RT.dirty.trees = false; }
  refreshZoneTex();
}
function checkRect(tiles, id) {
  const per = [];
  let n = 0;
  for (const i of tiles) {
    let ok = true;
    if (id.startsWith('zone')) ok = T.terrain[i] !== 1 && !T.road[i] && !T.rail[i] && !(T.bld[i] >= 0 && !isGrow(bAt(i)));
    else if (id === 'dezone') ok = T.zone[i] > 0;
    else if (id === 'bulldoze') ok = !!(T.road[i] || T.rail[i] || T.pline[i] || T.tree[i] || (T.bld[i] >= 0 && (isGrow(bAt(i)) || rectBulldozable(bAt(i)))));
    per.push(ok);
    if (ok) n++;
  }
  return { cost: 0, valid: n > 0, msg: n ? '' : (id === 'bulldoze' ? 'Hier gibt es nichts abzureißen.' : 'Hier kann man nicht zonieren.'), per, n };
}
function rectBulldozable(b) { return b && (BUILD[b.key] && BUILD[b.key].cost <= 1000 && b.key !== 'camper'); }
function applyRect(tiles, id) {
  if (id.startsWith('zone')) {
    const z = TOOLDEF[id].zone;
    for (const i of tiles) {
      if (T.terrain[i] === 1 || T.road[i] || T.rail[i]) continue;
      const b = bAt(i);
      if (b && !isGrow(b)) continue;
      if (b && b.zone !== z) removeBuilding(b, 'rezone');
      T.zone[i] = z;
    }
    SND.play('zone');
  } else if (id === 'dezone') {
    for (const i of tiles) { const b = bAt(i); if (b && isGrow(b)) removeBuilding(b, 'dezone'); T.zone[i] = 0; }
    SND.play('zone');
  } else if (id === 'bulldoze') {
    let infra = false;
    for (const i of tiles) {
      const b = bAt(i);
      if (b && (isGrow(b) || rectBulldozable(b))) demolish(b, true);
      if (T.stop[i]) { removeStop(i); infra = true; }
      if (T.road[i] || T.rail[i] || T.pline[i]) { T.road[i] = 0; T.rail[i] = 0; T.pline[i] = 0; T.street[i] = 0; infra = true; }
      if (T.tree[i]) { T.tree[i] = 0; RT.dirty.trees = true; }
    }
    if (infra) infraChanged();
    SND.play('bulldoze');
  }
  RT.dirty.zones = true; RT.dirty.zoneTex = true; refreshZoneTex();
  if (RT.dirty.trees) { rebuildTrees(); RT.dirty.trees = false; }
}
function demolish(b, quiet) {
  if (b.key === 'camper') { relocateCamper(b); return; }
  const d = bdef(b);
  if (d && d.cost) G.money += Math.round(d.cost * 0.5);
  const [cx, cz] = bCenter(b);
  for (let k = 0; k < 14; k++) PART.emit(PART.smoke, cx + (Math.random() - 0.5) * b.w * 6, 1 + Math.random() * 3, cz + (Math.random() - 0.5) * b.h * 6, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 2.5, 3, 7, [0.75, 0.7, 0.62, 0.6], [0.8, 0.78, 0.74, 0]);
  removeBuilding(b, 'bulldoze');
  if (!quiet) SND.play('bulldoze');
}
function relocateCamper(b) {
  removeBuilding(b, 'move');
  const nb = placeCamper(b.x + 3, b.y + 3);
  if (nb && G.player.homeId === b.id) G.player.homeId = nb.id;
  notify('🚐 Dein Wohnwagen ist umgezogen.', 'info', nb ? bCenter(nb) : null);
}

// Gebäude platzieren
function placeCheck(key, x, y, rot) {
  const d = BUILD[key];
  if (!d) return { valid: false, msg: '?' };
  if (d.onRoad || d.onRail) {
    const i = idx(x, y);
    if (!inb(x, y)) return { valid: false, msg: '' };
    const arr = d.onRoad ? T.road : T.rail;
    if (!arr[i]) return { valid: false, msg: d.onRoad ? 'Muss auf eine Straße.' : 'Muss auf ein Gleis.' };
    if (SHAPE_OF[maskOf(arr, i)][0] !== 2) return { valid: false, msg: d.onRoad ? 'Nur auf geraden Straßenstücken.' : 'Nur auf geraden Gleisen.' };
    if (T.stop[i]) return { valid: false, msg: 'Hier ist schon eine Haltestelle.' };
    if (d.onRail && T.road[i]) return { valid: false, msg: 'Nicht auf einem Bahnübergang.' };
    if (G.money < d.cost) return { valid: false, msg: 'Nicht genug Geld.' };
    return { valid: true, msg: '', cost: d.cost };
  }
  const [w, h] = footprint(key, rot);
  let nearW = false, nearR = false;
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    if (!inb(xx, yy)) return { valid: false, msg: 'Außerhalb der Karte.' };
    const i = idx(xx, yy);
    if (T.terrain[i] === 1) return { valid: false, msg: 'Nicht auf Wasser.' };
    if (T.road[i] || T.rail[i]) return { valid: false, msg: 'Straße oder Gleis im Weg.' };
    if (T.bld[i] >= 0) return { valid: false, msg: 'Gebäude im Weg.' };
    if (T.nearWater[i]) nearW = true;
  }
  for (let xx = x - 1; xx <= x + w; xx++) for (let yy = y - 1; yy <= y + h; yy++) {
    if ((xx >= x && xx < x + w && yy >= y && yy < y + h) || !inb(xx, yy)) continue;
    if ((xx < x || xx >= x + w) && (yy < y || yy >= y + h)) continue;
    if (T.road[idx(xx, yy)]) nearR = true;
  }
  if (d.needsWater && !nearW) return { valid: false, msg: 'Muss direkt am Wasser stehen.' };
  if (!d.noRoad && !nearR) return { valid: false, msg: 'Braucht eine Straße daneben.' };
  if (d.unique && [...G.blds.values()].some(b => b.key === key)) return { valid: false, msg: 'Gibt es schon einmal.' };
  if (G.money < d.cost) return { valid: false, msg: 'Nicht genug Geld.' };
  return { valid: true, msg: '', cost: d.cost };
}
function autoRot(key, x, y, rot) {
  const d = BUILD[key];
  const [w, h] = footprint(key, rot);
  if (d.needsWater) {
    for (const reach of [1, 2]) for (let dd = 0; dd < 4; dd++) {
      const [dx, dy] = DIRS[dd];
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
        const nx = xx + dx * reach, ny = yy + dy * reach;
        if (inb(nx, ny) && T.terrain[idx(nx, ny)] === 1 && (nx < x || nx >= x + w || ny < y || ny >= y + h)) return rotForDir(dd);
      }
    }
  }
  if (!d.noRoad && w === h) {
    // Vorderseite zur Straße drehen, falls aktuelle Seite keine hat
    const front = frontDir(rot);
    const sideHasRoad = (dd) => {
      const [dx, dy] = DIRS[dd];
      if (dx === 0) { const yy = dy < 0 ? y - 1 : y + h; for (let xx = x; xx < x + w; xx++) if (inb(xx, yy) && T.road[idx(xx, yy)]) return true; }
      else { const xx = dx < 0 ? x - 1 : x + w; for (let yy = y; yy < y + h; yy++) if (inb(xx, yy) && T.road[idx(xx, yy)]) return true; }
      return false;
    };
    if (!sideHasRoad(front)) for (let dd = 0; dd < 4; dd++) if (sideHasRoad(dd)) return rotForDir(dd);
  }
  return rot;
}
function anchorFor(key, tile, rot) {
  const [w, h] = footprint(key, rot);
  return [clamp(tX(tile) - Math.floor((w - 1) / 2), 0, W - w), clamp(tY(tile) - Math.floor((h - 1) / 2), 0, H - h)];
}
function placeBuilding(key, tile) {
  const d = BUILD[key];
  if (d.onRoad || d.onRail) {
    const c = placeCheck(key, tX(tile), tY(tile), 0);
    if (!c.valid) { UI.hint(c.msg, true); SND.play('error'); return false; }
    G.money -= d.cost;
    addStop(tile, d.onRoad ? 1 : 2);
    SND.play('build');
    tutorialCheck();
    return true;
  }
  let [x, y] = anchorFor(key, tile, TOOL.rot);
  const rot = autoRot(key, x, y, TOOL.rot);
  if (rot !== TOOL.rot && (rot & 1) !== (TOOL.rot & 1)) [x, y] = anchorFor(key, tile, rot);
  const c = placeCheck(key, x, y, rot);
  if (!c.valid) { UI.hint(c.msg, true); SND.play('error'); return false; }
  G.money -= d.cost;
  const b = addBuilding(key, x, y, rot);
  if (key === 'busdepot') RT.dirty.lines = true;
  RT.dirty.stn = true;
  if (RT.dirty.trees) { rebuildTrees(); RT.dirty.trees = false; }
  const [cx, cz] = bCenter(b);
  for (let k = 0; k < 16; k++) PART.emit(PART.smoke, cx + (Math.random() - 0.5) * b.w * 7, 0.5, cz + (Math.random() - 0.5) * b.h * 7, (Math.random() - 0.5) * 3, 1 + Math.random(), (Math.random() - 0.5) * 3, 1.6, 2, 5, [0.85, 0.8, 0.7, 0.55], [0.9, 0.88, 0.85, 0]);
  SND.play('build');
  utilityTick(0);
  tutorialCheck();
  return true;
}

// ---- Eingabe-Schnittstelle ----
function toolHover(tile) {
  if (tile === TOOL.hover) return;
  TOOL.hover = tile;
  if (!TOOL.drag) updateGhost();
}
function toolDragStart(tile) {
  if (TOOL.kind === 'line' || TOOL.kind === 'rect' || TOOL.kind === 'paint') {
    TOOL.drag = { a: tile, b: tile };
    if (TOOL.kind === 'paint') paintTree(tile);
    updatePreview();
    return true;
  }
  return false;
}
function toolDragMove(tile) {
  if (!TOOL.drag || tile < 0) return;
  if (tile === TOOL.drag.b) return;
  TOOL.drag.b = tile;
  if (TOOL.kind === 'paint') paintTree(tile);
  updatePreview();
}
function toolDragEnd() {
  const d = TOOL.drag;
  if (!d) return;
  TOOL.drag = null;
  if (TOOL.kind === 'line') {
    const tiles = lineTiles(d.a, d.b), c = checkLine(tiles, TOOL.id);
    if (c.valid && tiles.length) {
      if (c.cost > 0) { G.money -= c.cost; floatCost(-c.cost, tiles[tiles.length - 1]); }
      applyLine(tiles, TOOL.id);
      SND.play('build');
      tutorialCheck();
    } else if (c.msg) { UI.hint(c.msg, true); SND.play('error'); }
  } else if (TOOL.kind === 'rect') {
    const tiles = rectTiles(d.a, d.b), c = checkRect(tiles, TOOL.id);
    if (c.valid) { applyRect(tiles, TOOL.id); tutorialCheck(); }
  }
  clearPreview();
  updateGhost();
}
function toolCancelDrag() { TOOL.drag = null; clearPreview(); }
function toolTap(tile) {
  if (tile < 0) return;
  const id = TOOL.id;
  if (id === 'select') { selectAt(tile); return; }
  if (TOOL.kind === 'place') { placeBuilding(TOOL.key, tile); updateGhost(); return; }
  if (id === 'bulldoze') {
    const b = bAt(tile);
    if (b && !isGrow(b) && b.key !== 'camper' && BUILD[b.key].cost > 1000) {
      UI.confirm(BUILD[b.key].name + ' abreißen?', 'Du bekommst ' + fmtE(BUILD[b.key].cost * 0.5) + ' zurück.', 'Abreißen', () => { demolish(b); updateGhost(); });
      return;
    }
    if (b) { demolish(b); updateGhost(); return; }
    applyRect([tile], 'bulldoze');
    return;
  }
  if (TOOL.kind === 'stops') { lineTap(tile); return; }
  if (TOOL.kind === 'line' || TOOL.kind === 'rect') { TOOL.drag = { a: tile, b: tile }; toolDragEnd(); return; }
  if (TOOL.kind === 'paint') paintTree(tile);
}
function paintTree(tile) {
  if (tile < 0 || T.terrain[tile] === 1 || T.road[tile] || T.rail[tile] || T.bld[tile] >= 0 || T.tree[tile] >= 3) return;
  if (G.money < TOOLDEF.tree.cost) return;
  G.money -= TOOLDEF.tree.cost;
  T.tree[tile]++;
  rebuildTrees();
  RT.dirty.lv = true;
}
function selectAt(tile) {
  const b = bAt(tile);
  if (b) { UI.showBuilding(b); SND.play('click'); return; }
  if (T.stop[tile]) { UI.showStop(tile); return; }
  if (T.road[tile]) { UI.showRoad(tile); return; }
  UI.closeSheet();
}

// ---- Vorschau (Geisterkacheln & Geistergebäude) ----
const GHOST = { pool: null, mesh: null, mk: null };
const _gc = new THREE.Color();
function ghostPool() {
  if (!GHOST.pool) {
    const g = new THREE.PlaneGeometry(TS * 0.94, TS * 0.94); g.rotateX(-Math.PI / 2);
    GHOST.pool = new IPool(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), { cap: 256, order: 25 });
  }
  return GHOST.pool;
}
function clearPreview() { ghostPool().clear(); }
function updatePreview() {
  const p = ghostPool(); p.clear();
  const d = TOOL.drag;
  if (!d) return;
  let tiles, c;
  if (TOOL.kind === 'line') { tiles = lineTiles(d.a, d.b); c = checkLine(tiles, TOOL.id); }
  else if (TOOL.kind === 'rect') { tiles = rectTiles(d.a, d.b); c = checkRect(tiles, TOOL.id); }
  else return;
  const zc = TOOL.id.startsWith('zone') ? ZONES[TOOLDEF[TOOL.id].zone].col : null;
  tiles.forEach((i, k) => {
    _p3.set(cw(tX(i)), 0.3, cw(tY(i))); _q.identity(); _m4.compose(_p3, _q, _s3);
    if (!c.per[k]) _gc.setRGB(1, 0.3, 0.3);
    else if (zc) _gc.setRGB(zc[0] / 255, zc[1] / 255, zc[2] / 255);
    else if (TOOL.id === 'bulldoze' || TOOL.id === 'dezone') _gc.setRGB(1, 0.55, 0.2);
    else _gc.setRGB(0.35, 0.9, 0.55);
    p.add(_m4, _gc, null);
  });
  TOOL.cost = c.cost; TOOL.valid = c.valid; TOOL.msg = c.msg;
  UI.toolCost(c.cost, c.valid, c.msg, tiles.length, d.b);
}
function updateGhost() {
  if (GHOST.mesh) { R3.scene.remove(GHOST.mesh); GHOST.mesh = null; }
  if (TOOL.kind !== 'place' || TOOL.hover < 0 || TOOL.drag) {
    if (TOOL.kind !== 'place' && !TOOL.drag) { const p = ghostPool(); p.clear(); if (TOOL.hover >= 0 && TOOL.id !== 'select' && !IS_TOUCH) { _p3.set(cw(tX(TOOL.hover)), 0.3, cw(tY(TOOL.hover))); _q.identity(); _m4.compose(_p3, _q, _s3); _gc.setRGB(1, 1, 1); p.add(_m4, _gc, null); } }
    return;
  }
  const key = TOOL.key, d = BUILD[key];
  let c, x, y, rot = TOOL.rot;
  if (d.onRoad || d.onRail) { x = tX(TOOL.hover); y = tY(TOOL.hover); c = placeCheck(key, x, y, 0); rot = 0; }
  else {
    [x, y] = anchorFor(key, TOOL.hover, rot);
    rot = autoRot(key, x, y, rot);
    if ((rot & 1) !== (TOOL.rot & 1)) [x, y] = anchorFor(key, TOOL.hover, rot);
    c = placeCheck(key, x, y, rot);
  }
  const m = getModel(d.model);
  GHOST.mesh = new THREE.Mesh(m.body, c.valid ? R3.mats.ghostOk : R3.mats.ghostBad);
  const [w, h] = (d.onRoad || d.onRail) ? [1, 1] : footprint(key, rot);
  if (d.onRoad || d.onRail) {
    const arr = d.onRoad ? T.road : T.rail, i = idx(x, y);
    const r2 = arr[i] ? SHAPE_OF[maskOf(arr, i)][1] : 0;
    GHOST.mesh.position.set(cw(x), 0.15, cw(y)); GHOST.mesh.rotation.y = -r2 * Math.PI / 2;
  } else {
    GHOST.mesh.position.set((x + w / 2) * TS, 0.05, (y + h / 2) * TS); GHOST.mesh.rotation.y = rot * Math.PI / 2;
  }
  GHOST.mesh.renderOrder = 26;
  R3.scene.add(GHOST.mesh);
  // Wirkungsradius
  const p = ghostPool(); p.clear();
  if (d.radius && c.valid) {
    const cx = x + w / 2, cy = y + h / 2, R = d.radius;
    for (let yy = Math.floor(cy - R); yy <= cy + R; yy++) for (let xx = Math.floor(cx - R); xx <= cx + R; xx++) {
      if (!inb(xx, yy) || Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy) >= R) continue;
      _p3.set(cw(xx), 0.25, cw(yy)); _q.identity(); _m4.compose(_p3, _q, _s3); _gc.setRGB(0.4, 0.75, 1); p.add(_m4, _gc, null);
    }
  }
  TOOL.valid = c.valid; TOOL.msg = c.msg; TOOL.cost = d.cost;
  UI.toolCost(d.cost, c.valid, c.msg, 1, TOOL.hover);
}

// ---- Linien bearbeiten ----
function startLine(type) {
  if (type === 'bus' && busCapacity() <= 0) notify('🚌 Baue zuerst ein Busdepot – sonst fahren keine Busse.', 'warn');
  TOOL.line = newLine(type);
  UI.lineEditor(TOOL.line);
}
function lineTap(tile) {
  const l = TOOL.line;
  if (!l) return;
  const st = G.stops.get(tile);
  const want = l.type === 'bus' ? 1 : 2;
  if (!st || st.type !== want) { UI.hint(l.type === 'bus' ? 'Tippe auf eine Bushaltestelle.' : 'Tippe auf einen Bahnhof.', true); SND.play('error'); return; }
  if (l.stops[l.stops.length - 1] === tile) return;
  if (l.stops.length >= 2 && l.stops[0] === tile && l.type === 'bus') { finishLine(true); return; }
  l.stops.push(tile);
  SND.play('click');
  previewLine(l);
  UI.lineEditor(l);
}
function previewLine(l) {
  const p = ghostPool(); p.clear();
  const kind = l.type === 'train' ? 'rail' : 'road';
  _gc.setHex(l.color);
  for (let k = 0; k + 1 < l.stops.length + (l.type === 'bus' && l.stops.length > 2 ? 1 : 0); k++) {
    const path = findPath(l.stops[k], l.stops[(k + 1) % l.stops.length], kind);
    if (!path) { UI.hint('Zwischen zwei Halten gibt es keine Verbindung!', true); continue; }
    for (const i of path) { _p3.set(cw(tX(i)), 0.35, cw(tY(i))); _q.identity(); _m4.compose(_p3, _q, _s3); p.add(_m4, _gc, null); }
  }
}
function finishLine(ok) {
  const l = TOOL.line;
  TOOL.line = null;
  clearPreview();
  if (!l) return;
  if (!ok || l.stops.length < 2) { G.lines = G.lines.filter(x => x !== l); UI.closeSheet(); if (TOOL.id === 'busline' || TOOL.id === 'trainline') toolSelect('select'); return; }
  l.editing = false;
  if (!buildLineRoute(l)) notify('⚠️ ' + l.name + ': Die Haltestellen sind nicht verbunden.', 'warn');
  else notify((l.type === 'bus' ? '🚌 ' : '🚆 ') + l.name + ' fährt jetzt!', 'good');
  RT.dirty.lines = true;
  tutorialCheck();
  if (TOOL.id === 'busline' || TOOL.id === 'trainline') toolSelect('select');
  UI.openLines();
}
function floatCost(v, tile) { UI.floatText((v < 0 ? '−' : '+') + fmtE(Math.abs(v)).replace('−', ''), cw(tX(tile)), cw(tY(tile)), v < 0 ? '#ffb4a8' : '#b8ffc8'); }

// ---- Startstadt (Vorlage „Kleinstadt“ und Menü-Hintergrund) ----
function buildStarterTown(level) {
  const y0 = tY(G.entry);
  const X0 = 10, X1 = 38;
  const road = (tiles, t) => { for (const i of tiles) { if (T.bld[i] >= 0) continue; T.road[i] = t; T.tree[i] = 0; T.zone[i] = 0; } };
  const sMain = newStreet('Hauptstraße');
  for (let x = X0; x <= X1; x++) { const i = idx(x, y0); T.road[i] = 2; T.street[i] = sMain; T.tree[i] = 0; }
  const vx = [14, 22, 30, 38], hy = [y0 - 10, y0 - 5, y0 + 5, y0 + 10];
  for (const x of vx) { const sid = newStreet(randomStreetName()); for (let y = y0 - 10; y <= y0 + 10; y++) { if (!inb(x, y)) continue; const i = idx(x, y); if (!T.road[i]) { T.road[i] = 1; T.street[i] = sid; } T.tree[i] = 0; } }
  for (const y of hy) { const sid = newStreet(randomStreetName()); for (let x = 14; x <= X1; x++) { if (!inb(x, y)) continue; const i = idx(x, y); if (!T.road[i]) { T.road[i] = 1; T.street[i] = sid; } T.tree[i] = 0; } }
  // Feldweg Richtung Fluss
  const sF = newStreet('Feldweg');
  for (let x = X1 + 1; x <= X1 + 10; x++) { const i = idx(x, y0 + 5); if (inb(x, y0 + 5) && T.terrain[i] !== 1) { T.road[i] = 1; T.street[i] = sF; T.tree[i] = 0; } }
  recomputeRoads();
  // Zonen
  const zoneRect = (x0, y0_, x1, y1, z) => { for (let y = y0_; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!inb(x, y)) continue; const i = idx(x, y); if (!T.road[i] && T.terrain[i] !== 1 && T.bld[i] < 0) { T.zone[i] = z; T.tree[i] = 0; } } };
  zoneRect(15, y0 - 9, 37, y0 - 6, ZR);
  zoneRect(15, y0 - 4, 37, y0 - 2, ZR);
  zoneRect(15, y0 - 1, 37, y0 - 1, ZC);
  zoneRect(15, y0 + 1, 37, y0 + 1, ZC);
  zoneRect(23, y0 + 2, 37, y0 + 4, ZR);
  zoneRect(15, y0 + 2, 21, y0 + 4, ZC);
  zoneRect(15, y0 + 6, 21, y0 + 9, ZI);
  zoneRect(23, y0 + 6, 37, y0 + 9, ZR);
  zoneRect(39, y0 + 1, 48, y0 + 9, ZA);
  // Versorgung & Dienste
  const put = (key, x, y, rot = 0) => { const c = placeCheck(key, x, y, rot); if (c.valid || level === 'force') { for (let yy = y; yy < y + footprint(key, rot)[1]; yy++) for (let xx = x; xx < x + footprint(key, rot)[0]; xx++) { if (inb(xx, yy)) { const b = bAt(idx(xx, yy)); if (b) removeBuilding(b); T.zone[idx(xx, yy)] = 0; } } return addBuilding(key, x, y, rot); } return null; };
  for (const [x, y] of [[11, y0 + 1], [12, y0 + 1], [11, y0 + 2], [12, y0 + 2], [11, y0 - 1], [12, y0 - 1]]) put('wind', x, y);
  put('coal', 11, y0 + 6, 1);
  put('watertower', 13, y0 - 2); put('watertower', 13, y0 - 4); put('watertower', 13, y0 - 6); put('watertower', 13, y0 - 8);
  put('cityhall', 25, y0 - 4, 2);
  put('firestation', 15, y0 + 1, 2);
  put('police', 17, y0 + 1, 2);
  put('clinic', 31, y0 - 4, 2);
  put('park', 28, y0 - 4); put('park', 29, y0 - 4); put('playground', 28, y0 - 3);
  put('busdepot', 19, y0 + 6, 2);
  put('landfill', 15, y0 + 6, 3);
  put('incinerator', 18, y0 + 8, 0);
  put('market', 31, y0 + 2, 3);
  put('garden', 36, y0 - 4);
  for (const y of [y0 - 3, y0 - 5, y0 - 7]) put('watertower', 13, y);
  // Hauptstraße als Brücke über den Fluss, Pumpen flussaufwärts, Abwasser flussabwärts
  let rs = -1, re = -1;
  for (let x = X1 + 1; x < W; x++) { if (T.terrain[idx(x, y0)] === 1) { if (rs < 0) rs = x; re = x; } else if (rs >= 0) break; }
  if (rs > 0) {
    for (let x = X1 + 1; x <= Math.min(W - 2, re + 6); x++) { const i = idx(x, y0); T.road[i] = 2; T.street[i] = sMain; T.tree[i] = 0; T.zone[i] = 0; }
    recomputeRoads();
    let pumps = 0, outs = 0;
    for (let r = 1; r <= 4; r++) for (let x = rs - 4; x <= re + 4; x++) {
      if (pumps < 3 && inb(x, y0 - r) && put('pump', x, y0 - r)) pumps++;
      if (outs < 5 && inb(x, y0 + r) && put('outlet', x, y0 + r)) outs++;
    }
  } else { put('watertower', 12, y0 + 3); put('watertower', 13, y0 + 3); }
  if (level !== 'demo') { /* Haltestellen und Linie */ }
  for (const [x, y] of [[18, y0], [26, y0], [34, y0], [22, y0 - 7], [30, y0 + 7]]) { const i = idx(x, y); if (T.road[i] && SHAPE_OF[maskOf(T.road, i)][0] === 2) addStop(i, 1); }
  rebuildRoads(); countInfra(); rebuildStops(); rebuildTrees();
  RT.dirty.zones = true; RT.dirty.trees = false;
  const stops = [...G.stops.keys()];
  if (stops.length >= 3) {
    const l = newLine('bus'); l.stops = stops.slice(0, 5); l.editing = false; l.vehicles = 3;
  }
  // Wachstum vorspulen
  fastForward(level === 'demo' ? 3600 : 3000);
  G.money = level === 'demo' ? 50000 : 40000;
  G.min = 8 * 60; G.day = 0; G.hist = [];
  RT.dirty.lines = true;
}
function fastForward(minutes) {
  const step = 10;
  for (let t = 0; t < minutes; t += step) {
    G.min += step;
    while (G.min >= 1440) { G.min -= 1440; G.day++; }
    RT.acc.growth += step;
    while (RT.acc.growth >= 2) { RT.acc.growth -= 2; growthTick(); }
    utilityTick(10);
    if (t % 60 === 0) { coverageTick(); landValueTick(); transitStats(); }
    econTick(step);
  }
  G.inc = [];
}
