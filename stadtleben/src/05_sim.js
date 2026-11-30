// ===== Stadtsimulation: Wachstum, Versorgung, Abdeckung, Bodenwert, Finanzen =====
const SIM = { compPw: null, compWa: null, vis: null, blist: [], blistSize: -1, roadCount: 0, railCount: 0 };

function bList() {
  if (SIM.blistSize !== G.blds.size || RT.dirty.blist) {
    SIM.blist = Array.from(G.blds.values()); SIM.blistSize = G.blds.size; RT.dirty.blist = false;
  }
  return SIM.blist;
}

function simAdvance(dMin) {
  G.min += dMin;
  while (G.min >= 1440) { G.min -= 1440; G.day++; dayTick(); }
  const A = RT.acc;
  A.growth += dMin; A.econ += dMin; A.util += dMin; A.cov += dMin; A.events += dMin; A.hour += dMin;
  let guard = 0;
  while (A.growth >= 2 && guard++ < 40) { A.growth -= 2; growthTick(); }
  if (A.growth > 60) A.growth = 0;
  guard = 0;
  while (A.econ >= 10 && guard++ < 200) { A.econ -= 10; econTick(10); }
  if (A.util >= 20 || RT.dirty.net) { A.util = Math.min(A.util, 20); if (A.util >= 20) A.util -= 20; utilityTick(20); }
  if (A.cov >= 60 || RT.dirty.cov) { if (A.cov >= 60) A.cov -= 60; A.cov = Math.min(A.cov, 60); coverageTick(); landValueTick(); }
  guard = 0;
  while (A.events >= 30 && guard++ < 50) { A.events -= 30; eventsTick(); }
  if (A.hour >= 60) { A.hour -= 60; hourTick(); }
  weatherTick(dMin);
}

// ---- Wachstum ----
function rebuildZoneFree() {
  for (const z of [1, 2, 3, 4]) RT.zoneFree[z] = [];
  for (let i = 0; i < NT; i++) {
    const z = T.zone[i];
    if (z && T.bld[i] < 0 && !T.road[i] && !T.rail[i] && !T.pline[i] && T.terrain[i] !== 1) RT.zoneFree[z].push(i);
  }
  RT.dirty.zones = false;
}
function growthTick() {
  if (RT.dirty.zones) rebuildZoneFree();
  computeDemand();
  const S = G.stats;
  const pwShort = S.pwProd > 0 ? S.pwCons > S.pwProd * 1.02 + 8 : S.pop > 40;
  const waShort = S.waProd > 0 ? S.waCons > S.waProd * 1.02 + 8 : S.pop > 40;
  for (const z of [1, 2, 3, 4]) {
    const d = G.demand[z];
    if (d <= 0.05) continue;
    if ((pwShort || waShort) && z !== ZA) {
      if (S.pop > 20) notifyThrottled('growgate', (pwShort ? '⚡ Zu wenig Strom' : '💧 Zu wenig Wasser') + ' – die Stadt wächst erst weiter, wenn du mehr baust!', 'warn', null, 360);
      continue;
    }
    const n = Math.floor(d * 2.4 + Math.random());
    const list = RT.zoneFree[z];
    for (let k = 0; k < n && list.length; k++) {
      for (let tries = 0; tries < 8 && list.length; tries++) {
        const j = Math.floor(Math.random() * list.length), i = list[j];
        if (T.zone[i] !== z || T.bld[i] >= 0 || T.road[i] || T.rail[i] || T.pline[i]) { list[j] = list[list.length - 1]; list.pop(); continue; }
        if (T.rdist[i] > 2) continue;
        spawnGrowable(z, i);
        list[j] = list[list.length - 1]; list.pop();
        break;
      }
    }
  }
  // Stichprobe: Aufwertung
  const bl = bList(), n = Math.min(bl.length, Math.max(6, (bl.length / 25) | 0));
  for (let k = 0; k < n; k++) {
    const b = bl[(Math.random() * bl.length) | 0];
    if (b && G.blds.has(b.id)) evolve(b);
  }
}
function assignShop(o, lvl) {
  let type;
  if (lvl >= 3) type = Math.random() < 0.7 ? 'buero' : 'kaufhaus';
  else type = pick(SHOPS_BY_LVL[lvl]);
  o.shop = type;
  o.shopName = pick(SHOPS[type].names).replace('{S}', pick(SURNAMES));
}
function spawnGrowable(z, i) {
  const x = tX(i), y = tY(i);
  let rot = -1;
  const ds = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  for (const d of ds) { const [dx, dy] = DIRS[d]; if (inb(x + dx, y + dy) && T.road[idx(x + dx, y + dy)]) { rot = rotForDir(d); break; } }
  if (rot < 0) for (const d of ds) { const [dx, dy] = DIRS[d]; if (inb(x + dx, y + dy) && T.rdist[idx(x + dx, y + dy)] < T.rdist[i]) { rot = rotForDir(d); break; } }
  if (rot < 0) rot = 0;
  const extra = { zone: z, lvl: 1, mv: (Math.random() * 8) | 0, tint: pick(TINTS[z]), occ: 0, owner: pick(SURNAMES) };
  if (z === ZA) {
    let barn = false;
    for (let yy = y - 3; yy <= y + 3 && !barn; yy++) for (let xx = x - 3; xx <= x + 3; xx++) {
      if (!inb(xx, yy)) continue;
      const b = bAt(idx(xx, yy));
      if (b && isGrow(b) && b.zone === ZA && b.lvl === 2) { barn = true; break; }
    }
    extra.lvl = barn ? 1 : 2;
    extra.crop = (hash2(x >> 2, y >> 2, G.seed) * FIELD_CROPS.length) | 0;
    extra.growth = Math.random() * 0.5;
    extra.tint = 0xffffff;
  }
  if (z === ZC) assignShop(extra, 1);
  return addBuilding('grow', x, y, rot, extra);
}
function evolve(b) {
  if (!isGrow(b) || b.aband || b.fire > 0 || b.zone === ZA) return;
  const z = b.zone, maxL = MAXLV[z][G.milestone];
  if (b.lvl >= maxL) return;
  if (b.happy < 55 || !b.pw || !b.wa) return;
  const S = G.stats;
  if (S.pwCons > S.pwProd * 0.97 || S.waCons > S.waProd * 0.97) return;
  const ci = idx(b.x, b.y);
  const need = LV_THR[z][b.lvl + 1];
  if (T.lv[ci] < need) return;
  if (z === ZR && b.lvl >= 3 && (T.edu[ci] < 0.2 || T.health[ci] < 0.2)) return;
  if (z === ZI && b.lvl >= 2 && T.edu[ci] < 0.15 && G.stats.pop < 1500) return;
  if (b.occ < (LV[z][b.lvl].cap || LV[z][b.lvl].jobs) * 0.8 && z === ZR) return;
  if (Math.random() > 0.35) return;
  b.lvl++;
  b.mv = (Math.random() * 8) | 0;
  if (z === ZC) assignShop(b, b.lvl);
  addVisual(b);
  if (UIS.mode === 'mayor' && Math.random() < 0.08) PART && sparkleAt(b);
}
function sparkleAt(b) {
  const [cx, cz] = bCenter(b);
  for (let k = 0; k < 10; k++) PART.emit(PART.fire, cx + (Math.random() - 0.5) * 6, 2 + Math.random() * 8, cz + (Math.random() - 0.5) * 6, 0, 2, 0, 0.8, 2.2, 0.5, [1, 0.95, 0.5, 0.9], [1, 1, 1, 0]);
}

// ---- Versorgungsnetze ----
function supplyOf(b, kind) {
  const d = bdef(b);
  if (!d || b.aband) return 0;
  const bud = (G.budget[kind === 'pw' ? 'power' : 'water'] || 100) / 100;
  const dmg = b.fire > 0 ? 0.3 : 1;
  if (kind === 'pw') {
    if (!d.power) return 0;
    let p = d.power * bud * dmg;
    if (b.key === 'wind') p *= 0.6 + 0.5 * G.weather.wind;
    return p;
  }
  return d.water ? d.water * bud * dmg : 0;
}
function demandOf(b, kind) {
  if (b.aband) return 0;
  if (isGrow(b)) { const L = LV[b.zone][b.lvl]; return kind === 'pw' ? L.pw : L.wa; }
  const d = bdef(b);
  if (!d || d.power || d.water || d.cat === 'park' || b.key === 'camper') return 0;
  return (kind === 'pw' ? 2 : 1) * b.w * b.h;
}
function allocate(kind) {
  const isNode = kind === 'pw' ? (i => T.road[i] || T.bld[i] >= 0 || T.pline[i]) : (i => T.road[i] || T.bld[i] >= 0);
  if (!SIM.compPw || SIM.compPw.length !== NT) { SIM.compPw = new Int32Array(NT); SIM.compWa = new Int32Array(NT); SIM.vis = new Int32Array(NT); SIM.stamp = 1; }
  const comp = kind === 'pw' ? SIM.compPw : SIM.compWa;
  comp.fill(-1);
  const comps = [], q = [];
  for (let i = 0; i < NT; i++) {
    if (comp[i] >= 0 || !isNode(i)) continue;
    const c = comps.length;
    comps.push({ sup: 0, dem: 0, src: [], cons: [] });
    comp[i] = c; q.length = 0; q.push(i);
    for (let h = 0; h < q.length; h++) {
      const u = q[h], x = u % W, y = (u / W) | 0;
      if (y > 0) { const n = u - W; if (comp[n] < 0 && isNode(n)) { comp[n] = c; q.push(n); } }
      if (y < H - 1) { const n = u + W; if (comp[n] < 0 && isNode(n)) { comp[n] = c; q.push(n); } }
      if (x > 0) { const n = u - 1; if (comp[n] < 0 && isNode(n)) { comp[n] = c; q.push(n); } }
      if (x < W - 1) { const n = u + 1; if (comp[n] < 0 && isNode(n)) { comp[n] = c; q.push(n); } }
    }
  }
  let tSup = 0, tDem = 0;
  for (const b of G.blds.values()) {
    const c = comps[comp[idx(b.x, b.y)]];
    if (!c) { b[kind] = 0; continue; }
    const s = supplyOf(b, kind);
    if (s > 0) { c.sup += s; c.src.push(idx(b.x, b.y)); tSup += s; b[kind] = 1; continue; }
    const d = demandOf(b, kind);
    if (d > 0) { c.dem += d; c.cons.push(b); tDem += d; } else b[kind] = 1;
  }
  let served = 0;
  for (const c of comps) {
    if (c.dem <= c.sup) { for (const b of c.cons) b[kind] = 1; served += c.dem; continue; }
    for (const b of c.cons) b[kind] = 0;
    if (c.sup <= 0) continue;
    let rem = c.sup;
    const st = ++SIM.stamp, vis = SIM.vis;
    q.length = 0;
    for (const s of c.src) { vis[s] = st; q.push(s); }
    for (let h = 0; h < q.length && rem > 0; h++) {
      const u = q[h], bid = T.bld[u];
      if (bid >= 0) {
        const b = G.blds.get(bid);
        if (b && b[kind] === 0 && b._st !== st) {
          b._st = st;
          const d = demandOf(b, kind);
          if (d > 0 && rem >= d) { b[kind] = 1; rem -= d; served += d; }
        }
      }
      const x = u % W, y = (u / W) | 0;
      const nb = [y > 0 ? u - W : -1, y < H - 1 ? u + W : -1, x > 0 ? u - 1 : -1, x < W - 1 ? u + 1 : -1];
      for (const n of nb) if (n >= 0 && vis[n] !== st && comp[n] === comp[u]) { vis[n] = st; q.push(n); }
    }
  }
  const net = kind === 'pw' ? T.pwNet : T.waNet;
  for (let i = 0; i < NT; i++) net[i] = comp[i] >= 0 && comps[comp[i]].sup > 0 ? 1 : 0;
  return { sup: tSup, dem: tDem, served };
}

function utilityTick(dm) {
  RT.dirty.net = false;
  const S = G.stats;
  const pw = allocate('pw'), wa = allocate('wa');
  S.pwProd = pw.sup; S.pwCons = pw.dem; S.waProd = wa.sup; S.waCons = wa.dem;
  // Abwasser, Müll, Essen
  let sewCap = 0, gbCap = 0, food = 0, gbProd = 0, sewProd = 0;
  const bl = bList();
  for (const b of bl) {
    if (b.aband) continue;
    const d = bdef(b);
    if (d) {
      const conn = b.access >= 0 || d.noRoad;
      if (d.sewage && conn) sewCap += d.sewage * G.budget.water / 100 * (b.fire > 0 ? 0.3 : 1);
      if (d.garbage && conn) gbCap += d.garbage * G.budget.garbage / 100 * (b.fire > 0 ? 0.3 : 1);
      if (d.food) food += d.food;
    } else {
      const L = LV[b.zone][b.lvl];
      if (b.wa) sewProd += L.wa * 0.75;
      gbProd += L.gb;
      if (b.zone === ZA) food += L.food * (b.wa ? 1 : 0.5) * (G.budget.park ? 1 : 1);
    }
  }
  food += RT.playerFood || 0;
  S.sewCap = sewCap; S.sewProd = sewProd; S.gbCap = gbCap; S.gbProd = gbProd;
  S.foodProd = food; S.foodCons = S.pop * 1.0;
  const sewR = sewProd > 0 ? clamp(sewCap / sewProd, 0, 1) : 1, gbR = gbProd > 0 ? clamp(gbCap / gbProd, 0, 1) : 1;
  // Kennzahlen
  let pop = 0, hs = 0, jC = 0, jI = 0, jA = 0, jS = 0;
  for (const b of bl) {
    if (isGrow(b)) {
      if (b.aband) continue;
      const L = LV[b.zone][b.lvl];
      if (b.zone === ZR) { pop += b.occ; hs += b.happy * b.occ; }
      else if (b.zone === ZC) jC += L.jobs; else if (b.zone === ZI) jI += L.jobs; else jA += L.jobs;
    } else { const d = bdef(b); if (d && d.jobs && !b.aband) jS += d.jobs; }
  }
  const workers = pop * 0.55, jobs = jC + jI + jA + jS;
  S.pop = pop; S.workers = workers; S.jobs = jobs; S.jobsC = jC; S.jobsI = jI; S.jobsA = jA; S.jobsS = jS;
  S.unemp = workers > 0 ? clamp((workers - jobs) / workers, 0, 1) : 0;
  S.fill = jobs > 0 ? clamp(workers / jobs, 0, 1) : 0;
  S.happy = pop > 0 ? hs / pop : 60;
  S.foodShort = S.foodCons > 0 ? clamp((S.foodCons - S.foodProd) / S.foodCons, 0, 1) : 0;
  // Gebäude: Zufriedenheit, Belegung, Verfall
  for (const b of bl) {
    if (!G.blds.has(b.id)) continue;
    b.sew = hash2(b.id, 1, 5) < sewR ? 1 : 0;
    b.garb = hash2(b.id, 2, 7) < gbR ? 1 : 0;
    if (!isGrow(b)) { if (b.key !== 'camper') b.happy = 70; continue; }
    if (b.aband) {
      b.abandT = (b.abandT || 0) + dm;
      if (b.abandT > 1440) removeBuilding(b, 'collapse');
      continue;
    }
    b.happy = happinessOf(b);
    if (b.zone !== ZA) { b.noPw = b.pw ? Math.max(0, b.noPw - dm * 2) : b.noPw + dm; }
    b.noWa = b.wa ? Math.max(0, b.noWa - dm * 2) : b.noWa + dm;
    b.badT = b.happy < 12 ? b.badT + dm : Math.max(0, b.badT - dm);
    const L = LV[b.zone][b.lvl];
    if (b.zone === ZR) {
      if (b.happy >= 15) b.occ = Math.min(L.cap, b.occ + Math.max(1, Math.ceil(L.cap * 0.2)));
      else if (b.happy < 8) b.occ = Math.max(0, b.occ - Math.ceil(L.cap * 0.1));
    } else b.occ = Math.round(L.jobs * S.fill);
    if (b.noPw > 2880) abandon(b, 'Kein Strom');
    else if (b.noWa > 2880) abandon(b, 'Kein Wasser');
    else if (b.badT > 4320) abandon(b, 'Unzufrieden');
    if (b.zone === ZA && b.lvl === 1) {
      b.growth = (b.growth || 0) + dm / (1440 * 2.5) * (b.wa ? 1 : 0.5) * (G.weather.rain > 0.3 ? 1.3 : 1);
      if (b.growth >= 1) { b.growth = 0; if (Math.random() < 0.3) b.crop = (Math.random() * FIELD_CROPS.length) | 0; }
      if (!(b.plot && b.plot.crop)) updateCropVisual(b);
    }
  }
  checkMilestones();
  if (RT.dirty.zoneTex || UIS.overlay !== 'none') { refreshZoneTex(); RT.dirty.zoneTex = false; }
}
function abandon(b, why) {
  b.aband = 1; b.abandT = 0; b.occ = 0;
  addVisual(b);
  const [cx, cz] = bCenter(b);
  notifyThrottled('aband:' + why, '🏚️ Gebäude verlassen: ' + why, 'warn', [cx, cz], 60);
  if (G.player.homeId === b.id) evictPlayer('Dein Haus wurde verlassen (' + why + ').');
}

function happinessOf(b) {
  const i = idx(Math.min(W - 1, b.x), Math.min(H - 1, b.y)), z = b.zone, S = G.stats;
  let h;
  const sal = G.mayorSalary > 120 ? (G.mayorSalary - 120) / 18 : 0;
  if (z === ZR) {
    h = 50 + 12 * T.park[i] + 7 * T.fire[i] + 7 * T.police[i] + 8 * T.health[i] + 8 * T.edu[i] + 6 * T.transit[i] + 14 * T.lv[i]
      - 32 * T.pol[i] - 10 * T.noise[i] - 18 * T.crime[i] - (G.taxes[1] - 9) * 2.2 - S.unemp * 30 - (S.foodShort || 0) * 12 - sal;
  } else if (z === ZC) {
    h = 52 + 16 * T.lv[i] + 6 * T.police[i] + 6 * T.fire[i] + 6 * T.transit[i] - (G.taxes[2] - 9) * 2.2 - 15 * T.crime[i] - 12 * T.pol[i] - (1 - (S.fill || 1)) * 15;
  } else if (z === ZI) {
    h = 58 + 8 * T.edu[i] + 5 * T.fire[i] + 4 * T.police[i] - (G.taxes[3] - 9) * 2.2 - (1 - (S.fill || 1)) * 20;
  } else {
    h = 62 + 5 * T.fire[i] - (G.taxes[4] - 9) * 2.2 - 10 * T.pol[i];
  }
  if (!b.pw && z !== ZA) h -= 28;
  if (!b.wa) h -= (z === ZA ? 12 : 26);
  if (!b.sew) h -= 8;
  if (!b.garb && G.milestone >= 1) h -= 8 * clamp((S.pop - 150) / 250, 0, 1);
  return clamp(Math.round(h), 0, 100);
}

function computeDemand() {
  const S = G.stats, pop = S.pop;
  const workers = pop * 0.55, jobs = S.jobsC + S.jobsI + S.jobsA + S.jobsS;
  let dR = 0.3 + (jobs - workers) / Math.max(30, workers * 0.35) * 0.6 + (S.happy - 55) / 80 - (G.taxes[1] - 9) * 0.05;
  if (pop < 60) dR = Math.max(dR, 0.85);
  let dC = 0.12 + (pop * 0.2 + S.tourists * 0.3 - S.jobsC) / Math.max(12, pop * 0.08) - (G.taxes[2] - 9) * 0.05;
  if (pop < 40) dC = Math.min(dC, 0.25);
  let dI = 0.22 + (pop * 0.24 - S.jobsI) / Math.max(15, pop * 0.08) - (G.taxes[3] - 9) * 0.05;
  let dA = 0.12 + (S.foodCons - S.foodProd) / Math.max(25, S.foodCons * 0.3) - (G.taxes[4] - 9) * 0.05;
  if (pop < 30) { if (S.foodProd < S.foodCons + 30) dA = Math.max(dA, 0.3); if (S.jobsI < 40) dI = Math.max(dI, 0.35); if (S.jobsC < 18) dC = Math.max(dC, 0.25); }
  const short = (jobs - workers) / Math.max(30, workers * 0.5);
  if (short > 0 && pop > 50) { dC -= short * 0.25; dI -= short * 0.5; dA -= short * 0.3; }
  G.demand[1] = clamp(dR, -1, 1); G.demand[2] = clamp(dC, -1, 1); G.demand[3] = clamp(dI, -1, 1); G.demand[4] = clamp(dA, -1, 1);
}

// ---- Abdeckung ----
const COV_FIELD = { fire: 'fire', police: 'police', health: 'health', edu: 'edu', park: 'park', special: 'park' };
function budgetKeyOf(cat) { return { power: 'power', water: 'water', garbage: 'garbage', fire: 'fire', police: 'police', health: 'health', edu: 'edu', park: 'park', special: 'park', transit: 'transit' }[cat] || 'park'; }
function coverageTick() {
  RT.dirty.cov = false;
  for (const k of ['fire', 'police', 'health', 'edu', 'park', 'transit']) T[k].fill(0);
  for (const b of G.blds.values()) {
    const def = bdef(b);
    if (!def || !def.radius) continue;
    const field = COV_FIELD[def.cat];
    if (!field || b.fire > 0.6) continue;
    const eff = (G.budget[budgetKeyOf(def.cat)] || 100) / 100 * ((b.pw || def.cat === 'park') ? 1 : 0.4) * (def.cat === 'park' || b.access >= 0 || def.noRoad ? 1 : 0.3);
    const R = def.radius * clamp(0.6 + eff * 0.4, 0.5, 1.4);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const additive = field === 'park';
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(H - 1, Math.ceil(cy + R)); y++) {
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(W - 1, Math.ceil(cx + R)); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d >= R) continue;
        const v = Math.pow(1 - d / R, 0.55) * Math.min(1, eff);
        const i = y * W + x;
        if (additive) T.park[i] = Math.min(1, T.park[i] + v * (b.key === 'cityhall' ? 0.35 : 0.6));
        else if (v > T[field][i]) T[field][i] = v;
      }
    }
  }
  // ÖPNV-Abdeckung: Haltestellen mit Linie
  for (const [i, s] of G.stops) {
    if (!s.lines || !s.lines.length) continue;
    const sx = tX(i), sy = tY(i), R = s.type === 2 ? 6 : 4;
    for (let y = Math.max(0, sy - R); y <= Math.min(H - 1, sy + R); y++) for (let x = Math.max(0, sx - R); x <= Math.min(W - 1, sx + R); x++) {
      const d = Math.hypot(x - sx, y - sy);
      if (d >= R) continue;
      const v = 1 - d / R, j = y * W + x;
      if (v > T.transit[j]) T.transit[j] = v;
    }
  }
  if (UIS.overlay !== 'none') refreshZoneTex();
}

function landValueTick() {
  RT.dirty.lv = false;
  T.pol.fill(0);
  for (const b of G.blds.values()) {
    let p = 0, r = 0;
    if (isGrow(b)) { if (b.zone === ZI && !b.aband) { p = LV[3][b.lvl].pol; r = 2 + b.lvl; } }
    else { const d = bdef(b); if (d && d.pollution) { p = d.pollution; r = d.prad || 5; } }
    if (!p) continue;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < r) T.pol[y * W + x] += p * (1 - d / r) * 0.8;
    }
  }
  T.noise.fill(0);
  for (let i = 0; i < NT; i++) {
    if (T.tree[i]) T.pol[i] *= 0.7;
    T.pol[i] = Math.min(1, T.pol[i]);
    const tr = T.traffic[i];
    if (T.road[i] && tr > 0.05) {
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (inb(nx, ny)) { const n = ny * W + nx; T.noise[n] = Math.max(T.noise[n], Math.min(1, tr) * 0.7); } }
    }
  }
  const S = G.stats;
  for (let i = 0; i < NT; i++) {
    if (T.terrain[i] === 1) { T.lv[i] = 0; continue; }
    const v = 0.22 + 0.22 * T.park[i] + 0.06 * T.fire[i] + 0.06 * T.police[i] + 0.08 * T.health[i] + 0.1 * T.edu[i] + 0.08 * T.transit[i]
      + (T.nearWater[i] ? 0.07 : 0) - 0.55 * T.pol[i] - 0.15 * T.crime[i] - 0.12 * T.noise[i];
    T.lv[i] = clamp(v, 0, 1);
    const bi = T.bld[i];
    let dens = 0;
    if (bi >= 0) { const b = G.blds.get(bi); if (b && isGrow(b) && b.zone !== ZA) dens = b.zone === ZR ? Math.min(1, b.occ / 80) : 0.4; }
    T.crime[i] = bi >= 0 ? clamp(0.08 + dens * 0.35 + S.unemp * 0.5 - T.police[i] * 0.9 + (S.happy < 40 ? 0.15 : 0), 0, 1) : 0;
  }
}

// ---- Finanzen ----
function computeIncome() {
  const S = G.stats, t = G.taxes;
  const inc = {
    'Steuern Wohnen': S.pop * 0.22 * t[1],
    'Steuern Gewerbe': S.jobsC * (S.fill || 0) * 0.2 * t[2],
    'Steuern Industrie': S.jobsI * (S.fill || 0) * 0.16 * t[3],
    'Steuern Landwirtschaft': S.jobsA * (S.fill || 0) * 0.13 * t[4],
    'Fahrkarten': (S.riders || 0) * 1.6,
    'Tourismus': (S.tourists || 0) * 4,
    'Lebensmittelexport': Math.max(0, (S.foodProd || 0) - (S.foodCons || 0)) * 0.25,
  };
  let total = 0;
  for (const k in inc) total += inc[k];
  inc.total = total;
  return inc;
}
function computeExpenses() {
  const exp = { 'Strom': 0, 'Wasser': 0, 'Müll': 0, 'Feuerwehr': 0, 'Polizei': 0, 'Gesundheit': 0, 'Bildung': 0, 'Freizeit': 0, 'Verwaltung': 0, 'ÖPNV': 0 };
  const map = { power: 'Strom', water: 'Wasser', garbage: 'Müll', fire: 'Feuerwehr', police: 'Polizei', health: 'Gesundheit', edu: 'Bildung', park: 'Freizeit', special: 'Verwaltung', transit: 'ÖPNV' };
  for (const b of G.blds.values()) {
    const d = bdef(b);
    if (!d || !d.upkeep) continue;
    exp[map[d.cat]] = (exp[map[d.cat]] || 0) + d.upkeep * (G.budget[budgetKeyOf(d.cat)] || 100) / 100;
  }
  exp['Straßen'] = SIM.roadCount * 0.3 + SIM.railCount * 0.6;
  exp['ÖPNV'] += (G.stats.busCount || 0) * 50 * G.budget.transit / 100 + (G.stats.trainCount || 0) * 220 * G.budget.transit / 100;
  exp['Lebensmittelimport'] = Math.max(0, (G.stats.foodCons || 0) - (G.stats.foodProd || 0)) * 0.4;
  exp['Kredite'] = G.loans.reduce((a, l) => a + l.rate, 0);
  exp['Bürgermeistergehalt'] = G.mayorSalary || 0;
  let total = 0;
  for (const k in exp) total += exp[k];
  exp.total = total;
  return exp;
}
function econTick(dm) {
  const f = dm / 1440;
  const inc = computeIncome(), exp = computeExpenses();
  G.money += (inc.total - exp.total) * f;
  const S = G.stats;
  S.income = inc.total; S.expense = exp.total; S.inc = inc; S.exp = exp;
  if (G.mayorSalary > 0 && G.player.created) G.player.money += G.mayorSalary * f;
  if (G.money < -5000 && !RT.warnedDebt) { RT.warnedDebt = true; notify('💸 Die Stadtkasse ist im Minus! Nimm einen Kredit auf oder erhöhe die Steuern.', 'danger'); }
  if (G.money > 0) RT.warnedDebt = false;
}
function countInfra() {
  let r = 0, rl = 0;
  for (let i = 0; i < NT; i++) { if (T.road[i]) r += T.road[i]; if (T.rail[i]) rl++; }
  SIM.roadCount = r; SIM.railCount = rl;
}

// ---- Meilensteine & Zeit ----
function checkMilestones() {
  const pop = G.stats.pop;
  while (G.milestone < MILESTONES.length - 1 && pop >= MILESTONES[G.milestone + 1].pop) {
    G.milestone++;
    const m = MILESTONES[G.milestone];
    G.money += m.reward;
    const unl = [];
    for (const k in BUILD) if (BUILD[k].unlock === m.pop) unl.push(BUILD[k].name);
    for (const k in TOOLDEF) if (TOOLDEF[k].unlock === m.pop) unl.push(TOOLDEF[k].name);
    showMilestone(m, unl);
    SND.play('fanfare');
  }
  if (pop >= 100) unlockAch('pop100');
  if (pop >= 1000) unlockAch('pop1000');
  if (pop >= 5000) unlockAch('pop5000');
  if (pop >= 10000) unlockAch('pop10000');
}
function isUnlocked(key) {
  const d = BUILD[key] || TOOLDEF[key];
  if (!d) return true;
  return (d.unlock || 0) <= MILESTONES[G.milestone].pop;
}
function hourTick() {
  const S = G.stats;
  G.hist.length && (G.hist[G.hist.length - 1].pop = S.pop);
  playerHourTick();
  if (Math.random() < 0.35) cityChatter();
}
function dayTick() {
  const S = G.stats;
  G.hist.push({ d: G.day, pop: S.pop, money: Math.round(G.money), happy: Math.round(S.happy) });
  if (G.hist.length > 400) G.hist.shift();
  for (const l of G.loans) l.days--;
  const done = G.loans.filter(l => l.days <= 0);
  if (done.length) { G.loans = G.loans.filter(l => l.days > 0); notify('🏦 Ein Kredit wurde vollständig zurückgezahlt.', 'good'); }
  RT.playerFood = 0;
  playerDayTick();
  autoSave();
}
function weatherTick(dm) {
  const w = G.weather;
  w.next -= dm;
  if (w.next <= 0) {
    w.next = 240 + Math.random() * 600;
    w.target = Math.random() < 0.22 ? 0.6 + Math.random() * 0.4 : 0;
    w.wind = clamp(w.wind + (Math.random() - 0.5) * 0.5, 0.2, 1);
  }
  w.rain += clamp(w.target - w.rain, -dm * 0.01, dm * 0.01);
}
function cityChatter() {
  const S = G.stats;
  if (S.pop < 20) return;
  const issues = [];
  if (S.pwCons > S.pwProd) issues.push('power');
  if (S.waCons > S.waProd) issues.push('water');
  if (S.sewProd > S.sewCap) issues.push('sewage');
  if (S.gbProd > S.gbCap && S.pop > 150) issues.push('garbage');
  if (S.unemp > 0.15) issues.push('jobs');
  if (S.foodShort > 0.3) issues.push('food');
  if (G.taxes[1] > 13) issues.push('tax');
  if (S.pop > 300 && !hasService('fire')) issues.push('fire');
  if (S.pop > 300 && !hasService('police')) issues.push('crime');
  if (S.pop > 400 && !hasService('health')) issues.push('health');
  if (S.pop > 700 && !hasService('edu')) issues.push('edu');
  if (S.pop > 200 && !hasService('park')) issues.push('park');
  const key = issues.length && Math.random() < 0.8 ? pick(issues) : (S.happy > 60 ? 'happy' : null);
  if (!key) return;
  addNews(personName(), pick(CHATTER[key]), key === 'happy');
}
function hasService(cat) {
  for (const b of G.blds.values()) { const d = bdef(b); if (d && d.cat === cat) return true; }
  return false;
}
