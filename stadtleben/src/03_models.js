// ===== Prozedurale Low-Poly-Modelle (Gebäude, Fahrzeuge, Bäume, Figuren) =====
const _gm4 = new THREE.Matrix4();
const _gv1 = new THREE.Vector3(), _gv2 = new THREE.Vector3(), _gv3 = new THREE.Vector3();
const _ge1 = new THREE.Vector3(), _ge2 = new THREE.Vector3(), _gn = new THREE.Vector3();
const _colCache = new Map();
function rgbOf(hex) {
  let c = _colCache.get(hex);
  if (!c) { const t = new THREE.Color(hex); c = [t.r, t.g, t.b]; _colCache.set(hex, c); }
  return c;
}

const K = {
  wall: 0xffffff, roof1: 0xb4513a, roof2: 0x6a5048, roof3: 0x707780, roof4: 0x4f8a7a, roof5: 0x8b5a3c, roof6: 0x3f5f7a,
  door: 0x6b4a2f, brick: 0xa4513a, conc: 0xcdc9c0, conc2: 0x9d9a93, glass: 0x8fb8da, metal: 0xaab0b6, dmetal: 0x5b6066,
  grass: 0x7cc15c, grass2: 0x5aa344, path: 0xdcd3bc, sand: 0xead7a0, water: 0x3e9bd8, soil: 0x7a5634, wood: 0x9a6b3f,
  leaf: 0x4f9e3a, leaf2: 0x6bb84a, leaf3: 0x3d8a35, pine: 0x2f6e3a, white: 0xffffff, black: 0x262626, red: 0xd83a2c,
  yellow: 0xf2c230, blue: 0x2c6fd8, orange: 0xf08a24, green: 0x3aa04a, hedge: 0x3f8f3a, asphalt: 0x55585d, navy: 0x1f3c78,
  dglass: 0x26323e, trunk: 0x6e4a2e,
};
const ROOFS = [K.roof1, K.roof2, K.roof3, K.roof5, K.roof1, K.roof6];
const LITC = [0xffd27a, 0xffe2a0, 0xfff0c8, 0xffc060, 0xffe9b0];
const DARKC = [0x2a3442, 0x222b36, 0x313c4a];
const AWN = [0xd83a2c, 0x2c8f5a, 0x2c6fd8, 0xf08a24, 0x8e44ad, 0x16a085];

class GB {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.m = new THREE.Matrix4(); this.st = []; }
  push() { this.st.push(this.m.clone()); return this; }
  pop() { this.m = this.st.pop(); return this; }
  tr(x, y, z) { this.m.multiply(_gm4.makeTranslation(x, y, z)); return this; }
  ry(a) { this.m.multiply(_gm4.makeRotationY(a)); return this; }
  rx(a) { this.m.multiply(_gm4.makeRotationX(a)); return this; }
  rz(a) { this.m.multiply(_gm4.makeRotationZ(a)); return this; }
  sc(x, y, z) { this.m.multiply(_gm4.makeScale(x, y, z)); return this; }
  tri(a, b, c, col) {
    _gv1.set(a[0], a[1], a[2]).applyMatrix4(this.m);
    _gv2.set(b[0], b[1], b[2]).applyMatrix4(this.m);
    _gv3.set(c[0], c[1], c[2]).applyMatrix4(this.m);
    _ge1.subVectors(_gv2, _gv1); _ge2.subVectors(_gv3, _gv1);
    _gn.crossVectors(_ge1, _ge2);
    const l = _gn.length();
    if (l < 1e-9) return;
    _gn.multiplyScalar(1 / l);
    this.pos.push(_gv1.x, _gv1.y, _gv1.z, _gv2.x, _gv2.y, _gv2.z, _gv3.x, _gv3.y, _gv3.z);
    for (let i = 0; i < 3; i++) this.nor.push(_gn.x, _gn.y, _gn.z);
    const cc = rgbOf(col);
    for (let i = 0; i < 3; i++) this.col.push(cc[0], cc[1], cc[2]);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // Quader: Mitte x/z, Unterkante y
  box(cx, y, cz, w, h, d, col, top) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = y, y1 = y + h, z0 = cz - d / 2, z1 = cz + d / 2;
    const tc = top === undefined ? col : top;
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], tc);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
    return this;
  }
  // Satteldach; First entlang x (oder z)
  gable(cx, y0, cz, w, d, h, col, alongZ, endCol) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, yr = y0 + h, ec = endCol === undefined ? col : endCol;
    if (!alongZ) {
      const zm = cz;
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, yr, zm], [x0, yr, zm], col);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, yr, zm], [x1, yr, zm], col);
      this.tri([x0, y0, z0], [x0, y0, z1], [x0, yr, zm], ec);
      this.tri([x1, y0, z1], [x1, y0, z0], [x1, yr, zm], ec);
    } else {
      const xm = cx;
      this.quad([x1, y0, z1], [x1, y0, z0], [xm, yr, z0], [xm, yr, z1], col);
      this.quad([x0, y0, z0], [x0, y0, z1], [xm, yr, z1], [xm, yr, z0], col);
      this.tri([x0, y0, z1], [x1, y0, z1], [xm, yr, z1], ec);
      this.tri([x1, y0, z0], [x0, y0, z0], [xm, yr, z0], ec);
    }
    return this;
  }
  // Pyramidendach
  hip(cx, y0, cz, w, d, h, col) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, ap = [cx, y0 + h, cz];
    this.tri([x0, y0, z1], [x1, y0, z1], ap, col);
    this.tri([x1, y0, z1], [x1, y0, z0], ap, col);
    this.tri([x1, y0, z0], [x0, y0, z0], ap, col);
    this.tri([x0, y0, z0], [x0, y0, z1], ap, col);
    return this;
  }
  // Zylinder/Kegelstumpf
  cyl(cx, y0, cz, r0, r1, h, col, n = 8, cap = true, capCol) {
    const y1 = y0 + h;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = [cx + r0 * c0, y0, cz + r0 * s0], b1 = [cx + r0 * c1, y0, cz + r0 * s1];
      const t0 = [cx + r1 * c0, y1, cz + r1 * s0], t1 = [cx + r1 * c1, y1, cz + r1 * s1];
      if (r1 > 0.0001) this.quad(b1, b0, t0, t1, col); else this.tri(b1, b0, t0, col);
      if (cap && r1 > 0.0001) this.tri([cx, y1, cz], t1, t0, capCol === undefined ? col : capCol);
    }
    return this;
  }
  ico(cx, cy, cz, r, col, detail = 0, sy = 1) {
    let geo = new THREE.IcosahedronGeometry(r, detail);
    if (geo.index) geo = geo.toNonIndexed();
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 9) {
      this.tri([cx + p[i], cy + p[i + 1] * sy, cz + p[i + 2]], [cx + p[i + 3], cy + p[i + 4] * sy, cz + p[i + 5]], [cx + p[i + 6], cy + p[i + 7] * sy, cz + p[i + 8]], col);
    }
    geo.dispose();
    return this;
  }
  build() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

// Fensterquad auf einer Fassade. side: 0 +Z, 1 +X, 2 -Z, 3 -X. u = horizontale Mitte, plane = Wandkoordinate
function winQ(g, side, u, y, plane, ww, wh, col) {
  const a = ww / 2, b = wh / 2;
  if (side === 0) g.quad([u - a, y - b, plane], [u + a, y - b, plane], [u + a, y + b, plane], [u - a, y + b, plane], col);
  else if (side === 2) g.quad([u + a, y - b, plane], [u - a, y - b, plane], [u - a, y + b, plane], [u + a, y + b, plane], col);
  else if (side === 1) g.quad([plane, y - b, u + a], [plane, y - b, u - a], [plane, y + b, u - a], [plane, y + b, u + a], col);
  else g.quad([plane, y - b, u - a], [plane, y - b, u + a], [plane, y + b, u + a], [plane, y + b, u - a], col);
}
function facade(gw, r, cx, cz, w, d, y0, floors, fh, o = {}) {
  const ww = o.ww || 1.0, wh = o.wh || fh * 0.5, sp = o.sp || 2.0, lit = o.lit === undefined ? 0.55 : o.lit;
  const sides = o.sides || [0, 1, 2, 3], off = 0.05, yo = o.yo === undefined ? fh * 0.3 : o.yo;
  for (const side of sides) {
    const len = (side % 2 === 0) ? w : d;
    const n = Math.max(1, Math.floor((len - 0.6) / sp));
    const start = -(n - 1) * sp / 2;
    for (let f = 0; f < floors; f++) {
      const y = y0 + f * fh + yo + wh / 2;
      for (let k = 0; k < n; k++) {
        if (o.skip && o.skip(side, f, k, n)) continue;
        const u = start + k * sp;
        const col = r() < lit ? pick(LITC, r) : pick(DARKC, r);
        if (side === 0) winQ(gw, 0, cx + u, y, cz + d / 2 + off, ww, wh, col);
        else if (side === 2) winQ(gw, 2, cx + u, y, cz - d / 2 - off, ww, wh, col);
        else if (side === 1) winQ(gw, 1, cz + u, y, cx + w / 2 + off, ww, wh, col);
        else winQ(gw, 3, cz + u, y, cx - w / 2 - off, ww, wh, col);
      }
    }
  }
}
// Fensterbänder (Bürotürme)
function ribbons(gw, r, cx, cz, w, d, y0, floors, fh, lit = 0.6) {
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * fh + fh * 0.55;
    for (let s = 0; s < 4; s++) {
      const col = r() < lit ? pick(LITC, r) : pick(DARKC, r);
      const len = (s % 2 === 0 ? w : d) - 0.4;
      if (s === 0) winQ(gw, 0, cx, y, cz + d / 2 + 0.05, len, fh * 0.62, col);
      if (s === 2) winQ(gw, 2, cx, y, cz - d / 2 - 0.05, len, fh * 0.62, col);
      if (s === 1) winQ(gw, 1, cz, y, cx + w / 2 + 0.05, len, fh * 0.62, col);
      if (s === 3) winQ(gw, 3, cz, y, cx - w / 2 - 0.05, len, fh * 0.62, col);
    }
  }
}
function hedge3(g) {
  g.box(-3.72, 0, -0.2, 0.4, 0.75, 7.2, K.hedge);
  g.box(3.72, 0, -0.2, 0.4, 0.75, 7.2, K.hedge);
  g.box(0, 0, -3.75, 7.84, 0.75, 0.4, K.hedge);
}
function treeAt(g, x, z, s = 1, col = K.leaf) {
  g.cyl(x, 0, z, 0.16 * s, 0.12 * s, 1.8 * s, K.trunk, 5);
  g.ico(x, 2.6 * s, z, 1.25 * s, col, 0);
}
function bench(g, x, z, rot = 0) {
  g.push().tr(x, 0, z).ry(rot);
  g.box(0, 0.42, 0, 1.6, 0.08, 0.45, K.wood); g.box(0, 0.5, -0.2, 1.6, 0.45, 0.06, K.wood);
  g.box(-0.7, 0, 0, 0.08, 0.42, 0.4, K.dmetal); g.box(0.7, 0, 0, 0.08, 0.42, 0.4, K.dmetal);
  g.pop();
}
function lampPost(g, gl, x, z, h = 4.2) {
  g.cyl(x, 0, z, 0.08, 0.06, h, K.dmetal, 5);
  if (gl) gl.box(x, h, z, 0.35, 0.25, 0.35, 0xffe6a8);
}
function carShape(g, gl, col, x = 0, z = 0, rot = 0) {
  g.push().tr(x, 0, z).ry(rot);
  g.box(0, 0.28, 0, 1.7, 0.6, 3.9, col);
  g.box(0, 0.88, -0.25, 1.5, 0.55, 2.0, K.dglass);
  g.box(0, 1.43, -0.25, 1.42, 0.06, 1.85, col);
  for (const sx of [-0.78, 0.78]) for (const sz of [-1.25, 1.25]) g.box(sx, 0, sz, 0.25, 0.6, 0.62, 0x1a1a1a);
  if (gl) {
    winQ(gl, 0, -0.55, 0.62, 1.96, 0.35, 0.18, 0xfff4d6); winQ(gl, 0, 0.55, 0.62, 1.96, 0.35, 0.18, 0xfff4d6);
    winQ(gl, 2, -0.6, 0.66, -1.96, 0.32, 0.15, 0xff2a1a); winQ(gl, 2, 0.6, 0.66, -1.96, 0.32, 0.15, 0xff2a1a);
  }
  g.pop();
}

// ---- Modelldefinitionen: fn(g = Körper, gw = Fenster/Lichter, r = Zufall) ----
const MODEL_FN = {
  // Wohnen Stufe 1
  r1a(g, gw, r) {
    const roof = pick(ROOFS, r);
    g.box(0, 0, -0.4, 5.2, 3.0, 4.4, K.wall);
    g.gable(0, 3.0, -0.4, 5.9, 5.1, 2.3, roof, false, K.wall);
    g.box(1.5, 3.2, -1.2, 0.55, 2.2, 0.55, K.brick);
    g.box(0, 0, 1.84, 1.0, 2.1, 0.1, K.door);
    g.box(0, 0, 2.9, 1.2, 0.04, 2.2, K.path);
    hedge3(g);
    facade(gw, r, 0, -0.4, 5.2, 4.4, 0, 1, 3.0, { sp: 1.9, ww: 0.9, wh: 1.0, yo: 0.9 });
  },
  r1b(g, gw, r) {
    const roof = pick(ROOFS, r);
    g.box(-0.6, 0, -0.6, 5.6, 2.8, 4.4, K.wall);
    g.hip(-0.6, 2.8, -0.6, 6.3, 5.1, 1.7, roof);
    g.box(2.6, 0, 1.2, 2.2, 2.4, 2.8, K.conc);
    g.box(2.6, 2.4, 1.2, 2.5, 0.2, 3.1, roof);
    g.box(2.6, 0, 2.64, 1.9, 2.0, 0.06, 0xe9e5dc);
    g.box(-1.2, 0, 1.64, 0.95, 2.05, 0.1, K.door);
    g.box(-1.2, 0, 2.8, 1.1, 0.04, 2.3, K.path);
    hedge3(g);
    facade(gw, r, -0.6, -0.6, 5.6, 4.4, 0, 1, 2.8, { sp: 1.8, ww: 0.9, wh: 0.9, yo: 0.9, sides: [1, 2, 3] });
    winQ(gw, 0, 0.6, 1.4, 1.66, 1.4, 0.9, pick(LITC, r));
  },
  r1c(g, gw, r) {
    const roof = pick(ROOFS, r);
    g.box(0, 0, -0.6, 4.6, 5.2, 4.6, K.wall);
    g.gable(0, 5.2, -0.6, 5.2, 5.2, 2.8, roof, true, K.wall);
    g.box(0, 2.4, 2.1, 2.0, 0.15, 1.0, roof);
    g.box(0, 0, 1.74, 0.95, 2.1, 0.1, K.door);
    g.box(0, 0, 2.9, 1.1, 0.04, 2.2, K.path);
    g.box(-1.3, 6.0, -1.6, 0.5, 2.0, 0.5, K.brick);
    hedge3(g);
    facade(gw, r, 0, -0.6, 4.6, 4.6, 0, 2, 2.6, { sp: 1.7, ww: 0.8, wh: 0.9, yo: 0.85, skip: (s, f, k, n) => s === 0 && f === 0 && n === 2 && false });
  },
  // Wohnen Stufe 2
  r2a(g, gw, r) {
    const roof = pick(ROOFS, r);
    g.box(0, 0, -0.5, 6.8, 5.4, 5.0, K.wall);
    g.gable(0, 5.4, -0.5, 7.4, 5.7, 2.4, roof, false, K.wall);
    g.box(-1.7, 0, 2.04, 0.95, 2.1, 0.1, K.door); g.box(1.7, 0, 2.04, 0.95, 2.1, 0.1, K.door);
    g.box(0, 0, 2.15, 0.1, 1.0, 1.6, K.hedge);
    g.box(-2.4, 6.0, -1.2, 0.5, 1.9, 0.5, K.brick);
    g.box(-1.7, 0, 3.1, 1.0, 0.04, 2.0, K.path); g.box(1.7, 0, 3.1, 1.0, 0.04, 2.0, K.path);
    hedge3(g);
    facade(gw, r, 0, -0.5, 6.8, 5.0, 0, 2, 2.7, { sp: 1.6, ww: 0.85, wh: 1.0, yo: 0.85, skip: (s, f, k, n) => s === 0 && f === 0 && (k === 0 || k === n - 1) });
  },
  r2b(g, gw, r) {
    const acc = pick([0xd9a441, 0x7aa6c2, 0xc27a7a, 0x8fb07a], r);
    g.box(0, 0, -0.3, 6.0, 8.6, 5.6, K.wall);
    g.box(0, 8.6, -0.3, 6.3, 0.5, 5.9, K.conc2, K.roof3);
    g.box(0, 0, 2.5, 6.02, 0.9, 0.1, acc);
    for (let f = 1; f < 3; f++) {
      g.box(0, 2.8 * f + 0.05, 3.0, 2.8, 0.15, 1.0, K.conc);
      g.box(0, 2.8 * f + 0.2, 3.48, 2.8, 0.9, 0.06, K.dmetal);
    }
    g.box(-2.0, 0, 2.54, 0.95, 2.1, 0.1, K.door);
    g.box(-2.0, 0, 3.4, 1.0, 0.04, 1.8, K.path);
    facade(gw, r, 0, -0.3, 6.0, 5.6, 0, 3, 2.8, { sp: 1.7, ww: 0.9, wh: 1.1, yo: 0.8, skip: (s, f, k) => s === 0 && f === 0 && k === 0 });
  },
  // Wohnen Stufe 3
  r3a(g, gw, r) {
    const acc = pick([0xe0a458, 0x6f9fc0, 0xc98a8a, 0x8aba86, 0xb9a0d0], r);
    g.box(0, 0, -0.2, 6.8, 12, 6.0, K.wall);
    g.box(0, 12, -0.2, 7.0, 0.5, 6.2, K.conc2, K.roof3);
    g.box(1.6, 12.5, -1.2, 2.0, 2.0, 2.0, K.conc);
    for (let f = 1; f < 4; f++) for (const x of [-1.8, 1.8]) {
      g.box(x, 3 * f + 0.05, 3.25, 2.0, 0.15, 1.0, K.conc);
      g.box(x, 3 * f + 0.2, 3.72, 2.0, 0.9, 0.06, acc);
    }
    g.box(0, 2.6, 3.3, 1.8, 0.15, 1.0, K.conc2);
    g.box(0, 0, 2.84, 1.0, 2.2, 0.1, K.door);
    g.box(0, 0, 3.6, 1.4, 0.04, 1.6, K.path);
    facade(gw, r, 0, -0.2, 6.8, 6.0, 0, 4, 3.0, { sp: 1.8, ww: 0.95, wh: 1.2, yo: 0.85, skip: (s, f, k, n) => s === 0 && f === 0 && k === Math.floor(n / 2) });
  },
  r3b(g, gw, r) {
    const roof = pick(ROOFS, r);
    g.box(0, 0, -0.3, 6.8, 9, 5.8, K.wall);
    g.gable(0, 9, -0.3, 7.3, 6.3, 3.0, roof, false, K.wall);
    g.box(0, 9.6, 2.0, 1.6, 1.4, 1.2, K.wall); g.gable(0, 11.0, 2.0, 1.9, 1.5, 0.8, roof, true);
    g.box(0, 0, 2.64, 1.0, 2.2, 0.1, K.door);
    g.box(0, 0, 3.4, 1.4, 0.04, 1.6, K.path);
    facade(gw, r, 0, -0.3, 6.8, 5.8, 0, 3, 3.0, { sp: 1.7, ww: 0.9, wh: 1.2, yo: 0.85, skip: (s, f, k, n) => s === 0 && f === 0 && k === Math.floor(n / 2) });
  },
  // Wohnen Stufe 4
  r4a(g, gw, r) {
    const acc = pick([0xd98c4a, 0x4f86b8, 0xb85c5c, 0x5ca36b, 0x8a6bb8], r);
    g.box(0, 0, 0, 7.0, 21, 6.6, K.wall);
    g.box(0, 21, 0, 7.2, 0.5, 6.8, K.conc2, K.roof3);
    g.box(-1.6, 21.5, -1, 2.4, 2.2, 2.4, K.conc);
    g.box(2.0, 21.5, 1.2, 1.2, 1.0, 1.6, K.dmetal);
    g.box(0, 0, 3.32, 1.3, 21, 0.06, acc);
    g.box(0, 2.7, 3.7, 2.6, 0.18, 1.1, K.conc2);
    g.box(0, 0, 3.36, 1.1, 2.3, 0.1, K.door);
    facade(gw, r, 0, 0, 7.0, 6.6, 0, 7, 3.0, { sp: 1.75, ww: 1.0, wh: 1.3, yo: 0.8, skip: (s, f, k, n) => s === 0 && (k === Math.floor(n / 2) && n % 2 === 1) });
  },
  r4b(g, gw, r) {
    g.box(0, 0, 0, 7.4, 4, 7.4, K.conc);
    g.box(0, 4, -0.2, 6.4, 18, 6.4, K.wall);
    g.box(0, 22, -0.2, 6.6, 0.5, 6.6, K.conc2, K.roof3);
    g.box(1.2, 22.5, -1.4, 1.8, 1.8, 1.8, K.conc);
    g.box(0, 3.6, 3.95, 7.0, 0.3, 0.6, pick(AWN, r));
    winQ(gw, 0, 0, 1.8, 3.76, 6.0, 2.2, pick(LITC, r));
    facade(gw, r, 0, -0.2, 6.4, 6.4, 4, 6, 3.0, { sp: 1.6, ww: 0.95, wh: 1.3, yo: 0.8 });
  },
  // Wohnen Stufe 5 (Hochhäuser)
  r5a(g, gw, r) {
    g.box(0, 0, 0, 6.8, 3.5, 6.8, K.conc2);
    g.box(0, 3.5, 0, 6.4, 45, 6.4, K.wall);
    g.box(0, 48.5, 0, 5.2, 2.4, 5.2, K.conc2, K.roof3);
    g.cyl(1.5, 50.9, 1.5, 0.12, 0.05, 6, K.metal, 5);
    winQ(gw, 0, 0, 1.6, 3.46, 4.4, 2.2, pick(LITC, r));
    facade(gw, r, 0, 0, 6.4, 6.4, 3.5, 15, 3.0, { sp: 1.6, ww: 1.0, wh: 1.4, yo: 0.75 });
  },
  r5b(g, gw, r) {
    const R = 3.5, n = 8, ap = R * Math.cos(Math.PI / n);
    g.cyl(0, 0, 0, R + 0.3, R + 0.3, 4, K.conc2, n);
    g.cyl(0, 4, 0, R, R, 56, K.wall, n, true, K.roof3);
    g.cyl(0, 60, 0, R * 0.7, R * 0.4, 4, K.conc2, n);
    g.cyl(0, 64, 0, 0.15, 0.05, 8, K.metal, 5);
    for (let j = 0; j < n; j++) {
      const ac = (j + 0.5) / n * Math.PI * 2;
      gw.push().ry(Math.atan2(Math.cos(ac), Math.sin(ac)));
      for (let f = 0; f < 18; f++) winQ(gw, 0, 0, 4 + f * 3.0 + 1.5, ap + 0.06, 1.6, 1.4, r() < 0.55 ? pick(LITC, r) : pick(DARKC, r));
      gw.pop();
    }
  },
  // Gewerbe
  c1a(g, gw, r) {
    const awn = pick(AWN, r), sign = pick([0xf2c230, 0xffffff, 0x2c6fd8, 0xd83a2c], r);
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(0, 0, -0.6, 6.6, 4.2, 5.6, K.wall);
    g.box(0, 4.2, -0.6, 6.8, 0.4, 5.8, K.conc2, K.roof3);
    g.push().tr(0, 3.1, 2.5).rx(0.35); g.box(0, 0, 0.6, 6.0, 0.12, 1.4, awn); g.pop();
    g.box(0, 3.55, 2.24, 4.2, 0.6, 0.12, sign);
    g.box(2.55, 0, 2.22, 0.9, 2.2, 0.08, K.door);
    winQ(gw, 0, -0.6, 1.4, 2.25, 4.4, 1.9, pick(LITC, r));
    facade(gw, r, 0, -0.6, 6.6, 5.6, 0, 1, 4.2, { sp: 2.2, ww: 1.2, wh: 1.4, yo: 1.0, sides: [1, 3] });
  },
  c1b(g, gw, r) {
    const awn = pick(AWN, r), roof = pick(ROOFS, r);
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(0, 0, -0.4, 6.4, 6.6, 6.0, K.wall);
    g.hip(0, 6.6, -0.4, 6.9, 6.5, 1.7, roof);
    g.push().tr(0, 2.9, 2.6).rx(0.35); g.box(0, 0, 0.55, 5.8, 0.12, 1.3, awn); g.pop();
    g.box(0, 0, 2.62, 1.0, 2.2, 0.08, K.door);
    winQ(gw, 0, -1.8, 1.4, 2.66, 2.2, 1.8, pick(LITC, r)); winQ(gw, 0, 1.8, 1.4, 2.66, 2.2, 1.8, pick(LITC, r));
    facade(gw, r, 0, -0.4, 6.4, 6.0, 3.3, 1, 3.3, { sp: 1.6, ww: 0.9, wh: 1.2, yo: 0.9 });
  },
  c2a(g, gw, r) {
    const sign = pick(AWN, r);
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(0, 0, -0.2, 7.2, 10.5, 6.8, K.wall);
    g.box(0, 10.5, -0.2, 7.4, 0.5, 7.0, K.conc2, K.roof3);
    g.box(-1.8, 11, -1.4, 1.6, 1.0, 1.4, K.metal); g.box(1.6, 11, -0.8, 1.4, 1.0, 1.4, K.metal);
    g.box(0, 8.2, 3.25, 5.6, 1.4, 0.15, sign);
    g.box(0, 0, 3.22, 1.4, 2.4, 0.08, K.dglass);
    winQ(gw, 0, -2.3, 1.6, 3.25, 2.4, 2.4, pick(LITC, r)); winQ(gw, 0, 2.3, 1.6, 3.25, 2.4, 2.4, pick(LITC, r));
    winQ(gw, 1, -0.2, 1.6, 3.65, 5.6, 2.4, pick(LITC, r)); winQ(gw, 3, -0.2, 1.6, -3.65, 5.6, 2.4, pick(LITC, r));
    facade(gw, r, 0, -0.2, 7.2, 6.8, 3.4, 2, 3.0, { sp: 1.5, ww: 1.0, wh: 1.5, yo: 0.6, lit: 0.6 });
  },
  c2b(g, gw, r) {
    const roof = pick(ROOFS, r), umb = pick(AWN, r);
    g.box(0, 0, -1.3, 6.4, 6.0, 5.0, K.wall);
    g.gable(0, 6.0, -1.3, 7.0, 5.6, 2.2, roof, false, K.wall);
    g.box(0, 0, 2.5, 7.4, 0.15, 2.8, K.wood);
    for (const x of [-2.2, 1.6]) {
      g.cyl(x, 0.15, 2.5, 0.05, 0.05, 2.3, K.dmetal, 4);
      g.cyl(x, 2.0, 2.5, 1.3, 0.05, 0.6, umb, 8);
      g.cyl(x, 0.15, 2.5, 0.45, 0.45, 0.75, K.white, 8);
    }
    g.box(0, 4.3, 1.24, 3.6, 0.7, 0.1, pick([0xf2c230, 0x2c6fd8, 0xd83a2c], r));
    g.box(2.2, 0, 1.24, 0.9, 2.1, 0.08, K.door);
    winQ(gw, 0, -0.7, 1.5, 1.26, 3.4, 1.6, pick(LITC, r));
    facade(gw, r, 0, -1.3, 6.4, 5.0, 3.0, 1, 3.0, { sp: 1.6, ww: 0.9, wh: 1.1, yo: 0.7 });
  },
  c3a(g, gw, r) {
    const body = pick([0xd7dee6, 0xdbe6e0, 0xe6e0d7, 0xd0d6e8], r);
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(0, 0, 0, 6.8, 4.0, 6.8, K.conc2);
    g.box(0, 4, 0, 6.4, 36, 6.4, body);
    g.box(0, 40, 0, 6.6, 0.6, 6.6, K.dmetal, K.roof3);
    g.box(0, 40.6, 0, 3.2, 2.4, 3.2, K.conc);
    g.cyl(-2, 40.6, -2, 0.1, 0.05, 7, K.metal, 4);
    winQ(gw, 0, 0, 1.8, 3.46, 5.4, 2.6, pick(LITC, r));
    ribbons(gw, r, 0, 0, 6.4, 6.4, 4, 12, 3.0, 0.65);
  },
  c3b(g, gw, r) {
    const body = pick([0xd7dee6, 0xe2dcd2, 0xd4e0e4], r);
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(0, 0, 0, 7.2, 16, 7.2, body);
    g.box(0, 16, 0, 5.6, 18, 5.6, body);
    g.box(0, 34, 0, 4.0, 12, 4.0, body);
    g.box(0, 46, 0, 4.2, 0.5, 4.2, K.dmetal);
    g.cyl(0, 46.5, 0, 0.12, 0.05, 9, K.metal, 4);
    ribbons(gw, r, 0, 0, 7.2, 7.2, 0, 5, 3.2, 0.6);
    ribbons(gw, r, 0, 0, 5.6, 5.6, 16, 6, 3.0, 0.6);
    ribbons(gw, r, 0, 0, 4.0, 4.0, 34, 4, 3.0, 0.6);
  },
  // Industrie
  i1a(g, gw, r) {
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(0, 0, -0.6, 7.0, 4.6, 5.8, K.wall);
    for (const zc of [-2.6, -0.6, 1.4]) g.gable(0, 4.6, zc, 7.0, 2.0, 1.1, K.roof3, false, K.metal);
    g.box(-1.2, 0, 2.32, 2.8, 3.2, 0.1, K.dmetal);
    g.box(2.1, 0, 2.32, 0.9, 2.1, 0.1, K.door);
    g.cyl(2.6, 0, 3.2, 0.35, 0.35, 0.9, 0x2c6fd8, 8); g.cyl(3.2, 0, 3.0, 0.35, 0.35, 0.9, K.red, 8);
    facade(gw, r, 0, -0.6, 7.0, 5.8, 0, 1, 4.6, { sp: 2.0, ww: 1.4, wh: 0.9, yo: 2.6, sides: [1, 3, 2], lit: 0.4 });
  },
  i1b(g, gw, r) {
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(0, 0, -0.5, 7.2, 6.0, 6.4, K.wall);
    g.gable(0, 6.0, -0.5, 7.6, 6.8, 1.3, K.roof3, false, K.wall);
    g.box(1.6, 0, 3.1, 3.0, 1.2, 0.8, K.conc2);
    g.box(1.6, 1.2, 2.72, 2.6, 3.0, 0.08, K.dmetal);
    for (let k = 0; k < 3; k++) g.box(-2.4 + k * 0.05, 0, 3.0 - k * 0.0, 1.1, 0.3 + k * 0.45, 1.1, k === 1 ? K.wood : 0xb98a52);
    g.box(-1.0, 0, 3.4, 0.9, 0.9, 0.9, pick(AWN, r));
    facade(gw, r, 0, -0.5, 7.2, 6.4, 0, 1, 6.0, { sp: 2.2, ww: 1.4, wh: 0.8, yo: 4.2, sides: [1, 3], lit: 0.4 });
  },
  i2a(g, gw, r) {
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(-0.6, 0, -0.2, 5.8, 6.5, 6.0, K.wall);
    g.gable(-0.6, 6.5, -0.2, 6.2, 6.4, 1.5, K.roof3, false, K.wall);
    g.cyl(2.7, 0, -2.4, 0.65, 0.45, 14, K.brick, 8);
    g.cyl(2.7, 11.8, -2.4, 0.5, 0.47, 1.0, K.white, 8, false);
    g.box(1.6, 3.5, -1.0, 2.2, 0.4, 0.4, K.metal);
    g.box(-0.6, 0, 2.84, 2.4, 3.4, 0.08, K.dmetal);
    g.box(2.8, 0, 2.2, 1.4, 1.6, 1.4, 0x6b8e5a);
    facade(gw, r, -0.6, -0.2, 5.8, 6.0, 0, 2, 3.0, { sp: 1.8, ww: 1.1, wh: 1.0, yo: 1.2, sides: [1, 2, 3], lit: 0.5 });
  },
  i2b(g, gw, r) {
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.cyl(-1.8, 0, -1.6, 1.7, 1.7, 6.5, 0xe8e8e8, 12, true, K.metal);
    g.cyl(1.9, 0, -1.6, 1.7, 1.7, 6.5, 0xe8e8e8, 12, true, K.metal);
    g.box(0, 5.0, -1.6, 2.4, 0.4, 0.4, K.dmetal);
    g.box(0, 0, 2.4, 6.0, 3.2, 2.6, K.wall);
    g.box(0, 3.2, 2.4, 6.2, 0.3, 2.8, K.conc2, K.roof3);
    g.box(-1.8, 6.5, -1.6, 0.3, 0.8, 0.3, K.dmetal);
    facade(gw, r, 0, 2.4, 6.0, 2.6, 0, 1, 3.2, { sp: 1.6, ww: 1.0, wh: 1.0, yo: 1.2, sides: [0], lit: 0.5 });
  },
  i3a(g, gw, r) {
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(-0.4, 0, 0.2, 6.8, 9, 6.6, K.wall);
    g.box(-0.4, 9, 0.2, 7.0, 0.4, 6.8, K.conc2, K.roof3);
    g.cyl(2.2, 9.4, -2.0, 0.7, 0.5, 10, K.conc2, 8);
    g.cyl(-2.6, 9.4, -2.0, 0.7, 0.5, 8, K.brick, 8);
    g.cyl(-0.2, 9.4, 1.6, 1.4, 1.4, 2.2, K.metal, 10);
    g.box(-0.4, 0, 3.54, 3.0, 4.0, 0.08, K.dmetal);
    facade(gw, r, -0.4, 0.2, 6.8, 6.6, 0, 3, 3.0, { sp: 1.6, ww: 1.1, wh: 1.0, yo: 1.2, sides: [1, 2, 3], lit: 0.55 });
  },
  i3b(g, gw, r) {
    g.box(0, 0, 0, 7.8, 0.05, 7.8, K.conc);
    g.box(1.2, 0, 1.0, 5.2, 7.0, 5.4, K.wall);
    g.box(1.2, 7.0, 1.0, 5.4, 0.3, 5.6, K.conc2, K.roof3);
    g.cyl(-2.6, 0, -2.2, 0.9, 0.9, 16, 0xd8d8d8, 10);
    g.cyl(-2.6, 0, 1.6, 0.9, 0.9, 12, 0xd8d8d8, 10);
    g.box(-1.0, 8, -2.2, 3.4, 0.3, 0.3, K.metal); g.box(-1.0, 6, 1.6, 3.4, 0.3, 0.3, K.metal);
    g.cyl(3.0, 7.3, -1.0, 0.5, 0.4, 7, K.conc2, 8);
    facade(gw, r, 1.2, 1.0, 5.2, 5.4, 0, 2, 3.4, { sp: 1.5, ww: 1.0, wh: 1.1, yo: 1.2, lit: 0.55 });
  },
  // Landwirtschaft
  field(g) {
    g.box(0, 0, 0, 7.9, 0.08, 7.9, K.soil);
  },
  croprows(g) {
    for (let k = 0; k < 8; k++) g.box(-3.15 + k * 0.9, 0.06, 0, 0.55, 0.9, 7.2, 0xffffff);
  },
  barn(g, gw, r) {
    g.box(0, 0, 0, 7.9, 0.05, 7.9, 0xb9a77f);
    g.box(-0.8, 0, -0.6, 4.6, 4.2, 6.0, 0xb23a2a);
    g.gable(-0.8, 4.2, -0.6, 5.1, 6.5, 2.7, K.roof2, true, 0xb23a2a);
    g.box(-0.8, 0, 2.42, 2.2, 3.0, 0.08, 0xf2efe6);
    g.box(-0.8, 3.3, 2.42, 0.9, 0.7, 0.08, 0xf2efe6);
    g.cyl(2.5, 0, -1.6, 1.3, 1.3, 8.5, 0xd9d9d9, 10);
    g.cyl(2.5, 8.5, -1.6, 1.35, 0, 1.4, 0x9aa0a6, 10);
    g.cyl(2.6, 0, 2.4, 0.55, 0.55, 0.9, 0xe8c55a, 8); g.cyl(3.1, 0, 3.2, 0.55, 0.55, 0.9, 0xe8c55a, 8);
    for (let k = -3; k <= 3; k++) g.box(k * 1.25, 0, 3.8, 0.12, 1.0, 0.12, K.wood);
    g.box(0, 0.7, 3.8, 7.8, 0.1, 0.08, K.wood);
  },
  // Dienste & Sonderbauten
  cityhall(g, gw, r) {
    const wall = 0xf3e9d2;
    g.box(0, 0, -1, 14, 0.6, 11, K.conc);
    g.box(0, 0.6, -1.8, 12, 8, 8.5, wall);
    g.gable(0, 8.6, -1.8, 12.8, 9.2, 3.2, K.roof1, false, wall);
    g.box(0, 0.6, 2.6, 3.2, 15, 3.2, wall);
    g.hip(0, 15.6, 2.6, 3.8, 3.8, 3.6, K.roof4);
    for (const s of [0, 1, 2, 3]) {
      const off = 1.62;
      if (s === 0) g.box(0, 12.3, 2.6 + off, 1.6, 1.6, 0.08, 0xffffff);
      if (s === 2) g.box(0, 12.3, 2.6 - off, 1.6, 1.6, 0.08, 0xffffff);
      if (s === 1) g.box(off, 12.3, 2.6, 0.08, 1.6, 1.6, 0xffffff);
      if (s === 3) g.box(-off, 12.3, 2.6, 0.08, 1.6, 1.6, 0xffffff);
    }
    g.box(0, 13.05, 4.27, 0.08, 0.6, 0.04, 0x222222); g.box(0.2, 13.05, 4.27, 0.5, 0.08, 0.04, 0x222222);
    g.box(0, 0, 5.4, 5, 0.3, 2, K.conc2);
    g.box(0, 0.6, 4.25, 1.4, 2.6, 0.1, K.door);
    g.cyl(-5.5, 0.6, 5, 0.08, 0.06, 9, K.metal, 5);
    g.box(-4.85, 8.6, 5, 1.2, 0.27, 0.05, 0x111111); g.box(-4.85, 8.33, 5, 1.2, 0.27, 0.05, 0xdd0000); g.box(-4.85, 8.06, 5, 1.2, 0.27, 0.05, 0xffcc00);
    g.box(-4.5, 0, 6.2, 5.5, 0.05, 3.2, K.grass); g.box(4.5, 0, 6.2, 5.5, 0.05, 3.2, K.grass);
    facade(gw, r, 0, -1.8, 12, 8.5, 0.6, 2, 3.7, { sp: 2.0, ww: 1.0, wh: 2.0, yo: 0.8, lit: 0.7, skip: (s, f, k, n) => s === 0 && (k === Math.floor(n / 2) || k === Math.floor(n / 2) - 1) });
  },
  wind(g) {
    g.cyl(0, 0, 0, 1.1, 1.1, 0.5, K.conc, 8);
    g.cyl(0, 0.5, 0, 0.45, 0.25, 23.5, 0xf2f2f2, 8);
    g.box(0, 23.5, 0.3, 1.0, 1.0, 2.6, 0xf2f2f2);
  },
  rotor(g) {
    g.cyl(0, -0.45, 0, 0.45, 0.05, 0.9, 0xf2f2f2, 6);
    for (let k = 0; k < 3; k++) {
      g.push().rz(k * Math.PI * 2 / 3);
      g.box(0, 0.3, 0, 0.55, 10.5, 0.12, 0xf7f7f7);
      g.pop();
    }
  },
  coal(g, gw, r) {
    g.box(0, 0, 0, 23.6, 0.3, 23.6, K.conc);
    g.box(-4, 0.3, 3, 12, 10, 9, 0xc8c2b8);
    g.gable(-4, 10.3, 3, 12.4, 9.4, 2.0, K.roof3, false, 0xc8c2b8);
    g.cyl(6.5, 0.3, -5.5, 4.3, 3.0, 9, K.conc, 12, false);
    g.cyl(6.5, 9.3, -5.5, 3.0, 3.4, 6, K.conc, 12, true, 0x6f6f6f);
    g.cyl(6.5, 0.3, 5, 4.3, 3.0, 9, K.conc, 12, false);
    g.cyl(6.5, 9.3, 5, 3.0, 3.4, 6, K.conc, 12, true, 0x6f6f6f);
    g.cyl(-8.5, 0.3, -7.5, 1.1, 0.75, 28, K.brick, 8);
    g.cyl(-8.5, 24, -7.5, 0.85, 0.8, 1.2, K.white, 8, false);
    g.hip(-3, 0.3, -6.5, 7, 5.5, 2.4, 0x262626);
    g.box(-3.5, 2.5, -2.0, 1.2, 0.5, 5.0, K.dmetal);
    facade(gw, r, -4, 3, 12, 9, 0.3, 2, 4.0, { sp: 2.2, ww: 1.4, wh: 1.6, yo: 1.2, lit: 0.6 });
  },
  solar(g) {
    g.box(0, 0, 0, 15.6, 0.06, 15.6, 0xb9b49f);
    for (const z of [-5.4, -1.8, 1.8, 5.4]) for (const x of [-5.1, 0, 5.1]) {
      g.box(x, 0, z, 0.2, 1.0, 0.2, K.metal);
      g.push().tr(x, 1.05, z).rx(0.5); g.box(0, -0.06, 0, 4.6, 0.12, 2.6, 0x1d3a6b, 0x2a5298); g.pop();
    }
  },
  nuclear(g, gw, r) {
    g.box(0, 0, 0, 31.6, 0.3, 31.6, K.conc);
    for (const x of [-8, 8]) {
      g.cyl(x, 0.3, -7, 6.4, 4.4, 15, K.conc, 16, false);
      g.cyl(x, 15.3, -7, 4.4, 5.0, 8, K.conc, 16, true, 0x6f6f6f);
    }
    g.cyl(-6, 0.3, 8, 4.6, 4.6, 8, 0xe6e6e6, 14, false);
    g.cyl(-6, 8.3, 8, 4.6, 2.6, 2.6, 0xe6e6e6, 14, false);
    g.cyl(-6, 10.9, 8, 2.6, 0, 1.6, 0xe6e6e6, 14);
    g.box(8, 0.3, 8, 11, 9, 9, K.wall);
    g.box(8, 9.3, 8, 11.4, 0.4, 9.4, K.conc2, K.roof3);
    for (let k = -7; k <= 7; k++) { g.box(k * 2.1, 0.3, 15.4, 0.12, 2.0, 0.12, K.metal); g.box(15.4, 0.3, k * 2.1, 0.12, 2.0, 0.12, K.metal); }
    facade(gw, r, 8, 8, 11, 9, 0.3, 2, 4.0, { sp: 2.0, ww: 1.2, wh: 1.4, yo: 1.2, lit: 0.6 });
  },
  pump(g, gw, r) {
    g.box(0, 0, -1.2, 4.0, 3.2, 3.6, K.brick);
    g.hip(0, 3.2, -1.2, 4.6, 4.2, 1.4, K.roof2);
    g.box(0, 0.4, 2.2, 0.9, 0.9, 4.4, K.metal);
    g.box(0, 0, 4.0, 1.4, 1.6, 0.6, K.conc2);
    g.box(-1.0, 0, 0.62, 0.9, 2.0, 0.08, K.door);
    facade(gw, r, 0, -1.2, 4.0, 3.6, 0, 1, 3.2, { sp: 1.6, ww: 0.8, wh: 0.8, yo: 1.4, sides: [1, 3] });
  },
  watertower(g) {
    for (const sx of [-1.6, 1.6]) for (const sz of [-1.6, 1.6]) g.cyl(sx, 0, sz, 0.22, 0.18, 11, K.conc2, 6);
    g.box(0, 5, 0, 3.4, 0.25, 0.25, K.conc2); g.box(0, 5, 0, 0.25, 0.25, 3.4, K.conc2);
    g.cyl(0, 11, 0, 2.6, 2.6, 3.8, 0xdfe8ef, 12);
    g.cyl(0, 12.6, 0, 2.62, 2.62, 0.6, 0x3e78b2, 12, false);
    g.cyl(0, 14.8, 0, 2.8, 0, 1.6, 0x8a9aa8, 12);
  },
  outlet(g) {
    g.box(0, 0, -1.4, 3.6, 2.4, 3.2, K.conc2);
    g.box(0, 2.4, -1.4, 3.8, 0.2, 3.4, K.conc);
    g.box(0, 0.3, 2.0, 1.1, 1.1, 4.6, K.dmetal);
    g.box(0, 0, 4.1, 1.8, 1.8, 0.5, K.conc2);
  },
  sewage(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, 0xa9a596);
    for (const x of [-3.8, 3.8]) {
      g.cyl(x, 0, -3.2, 3.3, 3.3, 1.2, K.conc2, 16, false);
      g.cyl(x, 0.05, -3.2, 3.0, 3.0, 1.05, 0x6b7f4a, 16);
      g.box(x, 1.2, -3.2, 6.0, 0.2, 0.3, K.metal);
    }
    g.box(0, 0, 4.2, 9, 4, 4.6, K.wall);
    g.box(0, 4, 4.2, 9.4, 0.3, 5, K.conc2, K.roof3);
    g.box(-2.5, 0.5, 0.8, 0.5, 0.5, 2.0, K.metal);
    facade(gw, r, 0, 4.2, 9, 4.6, 0, 1, 4, { sp: 2.0, ww: 1.2, wh: 1.2, yo: 1.4 });
  },
  landfill(g, gw, r) {
    g.box(0, 0, 0, 23.6, 0.15, 23.6, 0x8a7a5a);
    g.hip(-5, 0.15, -4, 10, 9, 3.8, 0x6e6250);
    g.hip(5, 0.15, -6, 9, 7, 3.0, 0x7a6b55);
    g.hip(-2, 0.15, 6, 8, 6, 2.2, 0x6a5f4f);
    const bits = [0xd83a2c, 0x2c6fd8, 0xf2c230, 0xffffff, 0x3aa04a];
    for (let k = 0; k < 24; k++) g.box((r() - 0.5) * 18, 0.15 + r() * 1.5, (r() - 0.5) * 18, 0.6, 0.4, 0.6, pick(bits, r));
    g.box(7.5, 0.15, 8, 4.4, 2.6, 2.4, K.white);
    g.box(7.5, 2.75, 8, 4.6, 0.15, 2.6, K.dmetal);
    for (let k = -5; k <= 5; k++) { g.box(k * 2.2, 0, -11.6, 0.12, 2.0, 0.12, K.metal); g.box(-11.6, 0, k * 2.2, 0.12, 2.0, 0.12, K.metal); g.box(11.6, 0, k * 2.2, 0.12, 2.0, 0.12, K.metal); }
    facade(gw, r, 7.5, 8, 4.4, 2.4, 0.15, 1, 2.6, { sp: 1.6, ww: 0.8, wh: 0.8, yo: 1.0, sides: [0] });
  },
  incinerator(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, K.conc);
    g.box(-1.5, 0, 0.5, 10, 9, 12, 0xb9b2a5);
    g.box(-1.5, 9, 0.5, 10.4, 0.4, 12.4, K.conc2, K.roof3);
    g.cyl(5.2, 0, -4.5, 1.1, 0.8, 24, K.conc2, 10);
    g.cyl(5.2, 21.5, -4.5, 0.85, 0.82, 1.4, K.red, 10, false);
    g.box(5, 0, 4, 3.4, 4, 4, K.dmetal);
    facade(gw, r, -1.5, 0.5, 10, 12, 0, 2, 4, { sp: 2.2, ww: 1.4, wh: 1.4, yo: 1.4, lit: 0.6 });
  },
  recycling(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, K.conc);
    g.box(0, 0, -3.5, 14, 7, 7, 0x8fae7a);
    g.gable(0, 7, -3.5, 14.4, 7.4, 1.4, K.roof3, false, 0x8fae7a);
    const cols = [0x3aa04a, 0x2c6fd8, 0xf2c230, 0x9d9a93, 0xd83a2c];
    for (let k = 0; k < 5; k++) g.box(-5.6 + k * 2.8, 0, 4.0, 2.2, 1.8, 3.4, cols[k]);
    facade(gw, r, 0, -3.5, 14, 7, 0, 1, 7, { sp: 2.6, ww: 1.4, wh: 1.2, yo: 4.8, lit: 0.5 });
  },
  firestation(g, gw, r) {
    const brick = 0xb5452e;
    g.box(0, 0, 3.6, 15.6, 0.06, 8.4, K.conc);
    g.box(-1.4, 0, -3.2, 12.6, 6.8, 9.2, brick);
    g.box(-1.4, 6.8, -3.2, 13.0, 0.5, 9.6, K.conc2, K.roof3);
    for (let k = 0; k < 3; k++) {
      const x = -5.6 + k * 4.0;
      g.box(x, 0, 1.42, 3.3, 4.5, 0.12, 0xeeeeee);
      g.box(x, 4.5, 1.42, 3.5, 0.3, 0.16, 0xffffff);
      for (let j = 1; j < 4; j++) g.box(x, j * 1.12, 1.5, 3.2, 0.05, 0.04, 0xcccccc);
    }
    g.box(6.0, 0, -4.2, 3.2, 15, 3.2, brick);
    g.hip(6.0, 15, -4.2, 3.8, 3.8, 2.4, K.roof1);
    g.box(-1.4, 5.3, 1.5, 7.5, 1.0, 0.16, 0xffffff);
    g.box(-1.4, 5.55, 1.6, 6.8, 0.5, 0.06, 0xd32f2f);
    g.cyl(6.6, 0, 4.6, 0.08, 0.06, 9, K.metal, 5);
    g.box(7.2, 8, 4.6, 1.2, 0.8, 0.05, 0xd32f2f);
    facade(gw, r, -1.4, -3.2, 12.6, 9.2, 4.6, 1, 2.2, { sp: 2.0, ww: 1.0, wh: 0.9, yo: 0.0, sides: [1, 2, 3] });
    facade(gw, r, 6.0, -4.2, 3.2, 3.2, 3, 3, 3.6, { sp: 2.0, ww: 0.7, wh: 1.0, yo: 1.2, sides: [0, 1] });
  },
  firehq(g, gw, r) {
    const brick = 0xb5452e;
    g.box(0, 0, 6.0, 23.6, 0.06, 11.4, K.conc);
    g.box(-3, 0, -4.5, 17.4, 9, 13, brick);
    g.box(-3, 9, -4.5, 17.8, 0.5, 13.4, K.conc2, K.roof3);
    for (let k = 0; k < 5; k++) {
      const x = -10.2 + k * 3.6;
      g.box(x, 0, 2.06, 3.0, 4.6, 0.12, 0xeeeeee);
      g.box(x, 4.6, 2.06, 3.2, 0.3, 0.16, 0xffffff);
      for (let j = 1; j < 4; j++) g.box(x, j * 1.15, 2.14, 2.9, 0.05, 0.04, 0xcccccc);
    }
    g.box(-3, 6.6, 2.12, 10, 1.2, 0.16, 0xffffff);
    g.box(-3, 6.9, 2.22, 9.2, 0.6, 0.06, 0xd32f2f);
    g.box(8.6, 0, -8.5, 4, 20, 4, brick);
    g.hip(8.6, 20, -8.5, 4.6, 4.6, 3.0, K.roof1);
    g.box(8.4, 0, 2.5, 6.4, 0.35, 6.4, K.dmetal);
    g.box(8.4, 0.36, 2.5, 0.5, 0.02, 3.0, 0xffffff); g.box(7.4, 0.36, 2.5, 0.5, 0.02, 3.0, 0xffffff);
    g.box(9.4, 0.36, 2.5, 0.5, 0.02, 3.0, 0xffffff); g.box(8.4, 0.36, 2.5, 2.0, 0.02, 0.5, 0xffffff);
    facade(gw, r, -3, -4.5, 17.4, 13, 5.2, 1, 3.0, { sp: 2.0, ww: 1.0, wh: 1.1, yo: 0.3, sides: [1, 2, 3] });
    facade(gw, r, 8.6, -8.5, 4, 4, 3, 4, 4.0, { sp: 2.0, ww: 0.8, wh: 1.2, yo: 1.2 });
  },
  police(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, K.conc);
    g.box(0, 0, -2.2, 12, 7.5, 9, 0xf4f4f4);
    g.box(0, 3.0, -2.2, 12.1, 0.6, 9.1, 0x1f4fa3);
    g.box(0, 7.5, -2.2, 12.3, 0.4, 9.3, K.conc2, K.roof3);
    g.box(0, 5.6, 2.36, 5.2, 0.95, 0.15, 0x1f4fa3);
    g.box(0, 5.8, 2.46, 4.4, 0.5, 0.05, 0xffffff);
    g.box(0, 2.6, 3.4, 3.4, 0.2, 2.2, K.conc2);
    g.box(0, 0, 2.32, 1.4, 2.4, 0.1, K.dglass);
    g.cyl(4.5, 7.9, -4.5, 0.12, 0.06, 6, K.metal, 4);
    carShape(g, null, 0xe8ecf0, -4.5, 5.2, 0); carShape(g, null, 0xe8ecf0, -1.6, 5.2, 0);
    g.box(-4.5, 1.5, 5.2, 0.9, 0.12, 0.5, 0x1f4fa3); g.box(-1.6, 1.5, 5.2, 0.9, 0.12, 0.5, 0x1f4fa3);
    facade(gw, r, 0, -2.2, 12, 9, 0, 2, 3.6, { sp: 1.9, ww: 1.1, wh: 1.2, yo: 1.0, lit: 0.7, skip: (s, f, k, n) => s === 0 && f === 0 && (k === Math.floor(n / 2) || k === Math.floor(n / 2) - 1) });
  },
  policehq(g, gw, r) {
    g.box(0, 0, 0, 23.6, 0.05, 23.6, K.conc);
    g.box(0, 0, -6, 20, 11, 8, 0xf4f4f4);
    g.box(-7, 0, 2, 6, 11, 10, 0xf4f4f4);
    g.box(7, 0, 2, 6, 11, 10, 0xf4f4f4);
    for (const [x, z, w, d] of [[0, -6, 20, 8], [-7, 2, 6, 10], [7, 2, 6, 10]]) {
      g.box(x, 3.6, z, w + 0.1, 0.6, d + 0.1, 0x1f4fa3);
      g.box(x, 11, z, w + 0.3, 0.4, d + 0.3, K.conc2, K.roof3);
    }
    g.box(0, 8.4, -1.9, 7, 1.2, 0.16, 0x1f4fa3); g.box(0, 8.7, -1.8, 6, 0.6, 0.05, 0xffffff);
    g.box(-6, 11.4, -6, 1.2, 9, 1.2, K.metal);
    g.box(0, 0, -1.94, 2.0, 2.6, 0.1, K.dglass);
    facade(gw, r, 0, -6, 20, 8, 0, 3, 3.6, { sp: 2.0, ww: 1.1, wh: 1.2, yo: 1.0, lit: 0.7 });
    facade(gw, r, -7, 2, 6, 10, 0, 3, 3.6, { sp: 2.0, ww: 1.1, wh: 1.2, yo: 1.0, lit: 0.7, sides: [0, 1, 3] });
    facade(gw, r, 7, 2, 6, 10, 0, 3, 3.6, { sp: 2.0, ww: 1.1, wh: 1.2, yo: 1.0, lit: 0.7, sides: [0, 1, 3] });
  },
  clinic(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, K.conc);
    g.box(0, 0, -2, 12, 7, 9, 0xf7f7f7);
    g.box(0, 7, -2, 12.3, 0.4, 9.3, K.conc2, K.roof3);
    g.box(0, 4.9, 2.6, 1.9, 0.55, 0.15, K.red); g.box(0, 4.35, 2.6, 0.55, 1.65, 0.15, K.red);
    g.box(-3.5, 2.6, 3.6, 3.4, 0.2, 2.4, K.conc2);
    g.box(-3.5, 0, 2.55, 1.6, 2.4, 0.1, K.dglass);
    facade(gw, r, 0, -2, 12, 9, 0, 2, 3.4, { sp: 1.9, ww: 1.1, wh: 1.2, yo: 1.0, lit: 0.7, skip: (s, f, k, n) => s === 0 && f === 0 && k < 2 });
  },
  hospital(g, gw, r) {
    g.box(0, 0, 0, 23.6, 0.05, 23.6, K.conc);
    g.box(-2, 0, -3, 16, 16, 11, 0xf7f7f7);
    g.box(-2, 16, -3, 16.4, 0.4, 11.4, K.conc2, K.roof3);
    g.box(-2, 16.4, -3, 7, 0.3, 7, 0x3a9a5a);
    g.box(-2, 16.72, -3, 0.6, 0.02, 3.2, 0xffffff); g.box(-3.2, 16.72, -3, 0.6, 0.02, 3.2, 0xffffff); g.box(-0.8, 16.72, -3, 0.6, 0.02, 3.2, 0xffffff); g.box(-2, 16.72, -3, 2.2, 0.02, 0.6, 0xffffff);
    g.box(8, 0, 2, 7, 7, 14, 0xf0f0f0);
    g.box(8, 7, 2, 7.3, 0.4, 14.3, K.conc2, K.roof3);
    g.box(-2, 12.6, 2.6, 2.6, 0.7, 0.2, K.red); g.box(-2, 11.65, 2.6, 0.7, 2.6, 0.2, K.red);
    g.box(-2, 3.0, 5.0, 8, 0.3, 4, K.conc2);
    for (const x of [-5.6, 1.6]) g.box(x, 0, 6.8, 0.3, 3.0, 0.3, K.conc2);
    g.box(-2, 0, 2.56, 3, 2.6, 0.1, K.dglass);
    facade(gw, r, -2, -3, 16, 11, 0, 5, 3.2, { sp: 1.8, ww: 1.1, wh: 1.2, yo: 0.9, lit: 0.75, skip: (s, f, k, n) => s === 0 && f === 0 });
    facade(gw, r, 8, 2, 7, 14, 0, 2, 3.4, { sp: 1.8, ww: 1.1, wh: 1.2, yo: 1.0, lit: 0.7, sides: [0, 1, 2] });
  },
  school(g, gw, r) {
    const wall = 0xf3d98b;
    g.box(0, 0, 0, 15.6, 0.05, 15.6, 0x8f939a);
    g.box(-1.5, 0, -4, 12, 7, 6, wall);
    g.hip(-1.5, 7, -4, 12.6, 6.6, 2.0, K.roof1);
    g.box(4.5, 0, 0.5, 5, 7, 7, wall);
    g.hip(4.5, 7, 0.5, 5.6, 7.6, 2.0, K.roof1);
    g.box(-4, 0.06, 4, 7, 0.02, 0.15, 0xffffff); g.box(-4, 0.06, 4, 0.15, 0.02, 5, 0xffffff);
    g.box(-7, 0, 4, 0.15, 1.4, 2.0, 0xffffff);
    treeAt(g, 5.5, 6.2, 0.9);
    g.box(-1.5, 0, -0.94, 1.6, 2.4, 0.1, K.door);
    facade(gw, r, -1.5, -4, 12, 6, 0, 2, 3.4, { sp: 1.8, ww: 1.2, wh: 1.4, yo: 0.9, lit: 0.5 });
    facade(gw, r, 4.5, 0.5, 5, 7, 0, 2, 3.4, { sp: 1.8, ww: 1.2, wh: 1.4, yo: 0.9, lit: 0.5, sides: [0, 1, 3] });
  },
  highschool(g, gw, r) {
    const wall = 0xe9d6b0;
    g.box(0, 0, 0, 23.6, 0.05, 23.6, 0x8f939a);
    g.box(-4, 0, -6, 15, 10, 8, wall);
    g.box(-4, 10, -6, 15.4, 0.4, 8.4, K.conc2, K.roof3);
    g.box(-9.5, 0, 3, 4, 10, 10, wall);
    g.box(-9.5, 10, 3, 4.4, 0.4, 10.4, K.conc2, K.roof3);
    g.box(5, 0.06, 4.5, 12, 0.08, 13, 0xb8553a);
    g.box(5, 0.1, 4.5, 9.6, 0.08, 10.6, 0x4caf50);
    g.box(5, 0.2, 4.5, 0.12, 0.02, 10.6, 0xffffff);
    g.box(0.2, 0.1, 4.5, 0.15, 1.6, 2.4, 0xffffff); g.box(9.8, 0.1, 4.5, 0.15, 1.6, 2.4, 0xffffff);
    g.box(-4, 0, -1.94, 2.0, 2.6, 0.1, K.door);
    facade(gw, r, -4, -6, 15, 8, 0, 3, 3.3, { sp: 1.8, ww: 1.2, wh: 1.3, yo: 0.9, lit: 0.5 });
    facade(gw, r, -9.5, 3, 4, 10, 0, 3, 3.3, { sp: 1.8, ww: 1.2, wh: 1.3, yo: 0.9, lit: 0.5, sides: [0, 1, 3] });
  },
  university(g, gw, r) {
    const wall = 0xefe6d6;
    g.box(0, 0, 0, 31.6, 0.05, 31.6, K.grass);
    g.box(0, 0.05, 6, 3, 0.05, 20, K.path); g.box(0, 0.05, 9, 26, 0.05, 2.4, K.path);
    g.box(0, 0, -8, 20, 12, 10, wall);
    g.box(0, 12, -8, 20.4, 0.5, 10.4, K.conc2, K.roof2);
    g.box(0, 0, -2.4, 10, 0.5, 2, K.conc);
    for (let k = 0; k < 6; k++) g.cyl(-4.5 + k * 1.8, 0.5, -2.2, 0.32, 0.28, 9.5, 0xf7f2e8, 8);
    g.box(0, 10, -2.2, 10.4, 0.9, 1.6, wall);
    g.gable(0, 10.9, -2.6, 10.6, 2.4, 2.0, K.roof2, false, wall);
    g.cyl(0, 12.5, -8, 3.4, 3.4, 3, wall, 14, false);
    g.cyl(0, 15.5, -8, 3.6, 2.2, 2.2, 0x6fa39a, 14, false);
    g.cyl(0, 17.7, -8, 2.2, 0, 1.6, 0x6fa39a, 14);
    for (const x of [-12, 12]) {
      g.box(x, 0, 3, 7, 10, 14, wall);
      g.gable(x, 10, 3, 7.4, 14.4, 2.4, K.roof2, true, wall);
      facade(gw, r, x, 3, 7, 14, 0, 3, 3.2, { sp: 2.0, ww: 1.0, wh: 1.4, yo: 0.8, lit: 0.6 });
    }
    for (const [x, z] of [[-5, 12], [5, 12], [-5, 4], [5, 4]]) treeAt(g, x, z, 1.2);
    facade(gw, r, 0, -8, 20, 10, 0, 3, 3.8, { sp: 2.2, ww: 1.1, wh: 1.8, yo: 0.8, lit: 0.6, skip: (s, f, k, n) => s === 0 && f < 2 && Math.abs(k - (n - 1) / 2) < 3 });
  },
  park(g) {
    g.box(0, 0, 0, 7.9, 0.1, 7.9, K.grass);
    g.box(0, 0.1, 0, 7.9, 0.03, 1.2, K.path); g.box(0, 0.1, 0, 1.2, 0.03, 7.9, K.path);
    treeAt(g, -2.3, -2.3, 1.0); treeAt(g, 2.4, 2.3, 0.9, K.leaf2); treeAt(g, 2.5, -2.6, 0.75, K.leaf3);
    bench(g, -2.3, 1.4, 0); bench(g, 1.4, -1.7, Math.PI / 2);
    const fl = [0xe84a5f, 0xffd166, 0xf8f8f8, 0xa06cd5];
    for (let k = 0; k < 8; k++) g.box(-3.0 + (k % 4) * 0.35, 0.1, 2.6 + Math.floor(k / 4) * 0.4, 0.22, 0.25, 0.22, fl[k % 4]);
  },
  garden(g) {
    g.box(0, 0, 0, 7.9, 0.08, 7.9, K.grass2);
    g.box(0, 0.08, 2.8, 1.2, 0.03, 2.6, K.path);
    for (const [x, z] of [[-2.4, -2.2], [2.4, -2.2], [2.4, 1.4]]) {
      g.box(x, 0, z, 2.6, 0.45, 2.4, K.wood);
      g.box(x, 0.45, z, 2.3, 0.02, 2.1, K.soil);
      for (let k = 0; k < 6; k++) g.ico(x - 0.8 + (k % 3) * 0.8, 0.65, z - 0.5 + Math.floor(k / 3) * 1.0, 0.28, k % 2 ? K.leaf2 : K.leaf, 0);
    }
    g.box(-2.4, 0, 1.6, 2.6, 0.45, 2.4, K.wood); g.box(-2.4, 0.45, 1.6, 2.3, 0.02, 2.1, 0x5e4127);
    g.box(-3.0, 0, 3.4, 1.4, 1.8, 1.0, 0x8a6a4a); g.gable(-3.0, 1.8, 3.4, 1.6, 1.2, 0.5, K.roof1);
    for (let k = -3; k <= 3; k++) { g.box(k * 1.2, 0, -3.85, 0.08, 0.8, 0.08, K.wood); g.box(-3.85, 0, k * 1.2, 0.08, 0.8, 0.08, K.wood); g.box(3.85, 0, k * 1.2, 0.08, 0.8, 0.08, K.wood); }
  },
  playground(g) {
    g.box(0, 0, 0, 7.9, 0.08, 7.9, K.grass);
    g.box(-1.8, 0.08, -1.6, 3.4, 0.1, 3.4, K.sand);
    g.box(-1.8, 0.18, -1.6, 3.6, 0.25, 0.15, K.wood);
    g.box(2.2, 0, -2.0, 1.0, 2.0, 1.0, 0xd83a2c);
    g.push().tr(2.2, 2.0, -0.6).rx(0.75); g.box(0, -0.05, 1.0, 0.8, 0.1, 2.6, 0x2c6fd8); g.pop();
    for (const x of [-3.0, -0.6]) { g.push().tr(x, 0, 2.2).rz(0.0); g.box(0, 0, 0, 0.12, 2.6, 0.12, 0xf2c230); g.pop(); }
    g.box(-1.8, 2.5, 2.2, 2.6, 0.12, 0.12, 0xf2c230);
    g.box(-2.4, 0.5, 2.2, 0.5, 0.06, 0.3, K.dmetal); g.box(-1.2, 0.5, 2.2, 0.5, 0.06, 0.3, K.dmetal);
    g.box(2.2, 0.3, 2.4, 2.4, 0.12, 0.3, 0x3aa04a); g.box(2.2, 0, 2.4, 0.2, 0.3, 0.2, K.dmetal);
    bench(g, 0, -3.4, 0);
  },
  plaza(g) {
    g.box(0, 0, 0, 7.9, 0.12, 7.9, 0xd8d0c0);
    g.cyl(0, 0.12, 0, 2.3, 2.3, 0.6, 0xb8b0a0, 12);
    g.cyl(0, 0.13, 0, 2.0, 2.0, 0.55, 0x4aa3df, 12);
    g.cyl(0, 0.6, 0, 0.35, 0.3, 1.6, 0xb8b0a0, 8);
    g.cyl(0, 2.2, 0, 0.9, 0.2, 0.3, 0xb8b0a0, 8);
    bench(g, -3.0, 0, Math.PI / 2); bench(g, 3.0, 0, -Math.PI / 2);
    treeAt(g, -3, -3, 0.8); treeAt(g, 3, 3, 0.8);
  },
  bigpark(g) {
    g.box(0, 0, 0, 15.9, 0.1, 15.9, K.grass);
    g.cyl(-2.5, 0.1, -2.5, 3.6, 3.6, 0.05, 0x4aa3df, 14);
    g.box(3.5, 0.1, 0, 1.4, 0.03, 15.9, K.path); g.box(0, 0.1, 4.5, 15.9, 0.03, 1.4, K.path);
    for (const [x, z, s] of [[-6, -6.5, 1.2], [-6.5, 2, 1.0], [-1, 6.5, 1.1], [6.5, -6, 1.3], [6.5, 1.8, 0.9], [0.5, -6.8, 0.8], [-3.5, 6.8, 0.9]]) treeAt(g, x, z, s, pick([K.leaf, K.leaf2, K.leaf3]));
    g.cyl(6, 0.1, 6, 1.8, 1.8, 0.3, K.conc, 8);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.cyl(6 + Math.cos(a) * 1.5, 0.4, 6 + Math.sin(a) * 1.5, 0.08, 0.08, 2.2, 0xffffff, 4); }
    g.cyl(6, 2.6, 6, 2.2, 0, 1.4, K.roof4, 8);
    bench(g, 3.5, -3, Math.PI / 2); bench(g, -1, 4.5, 0);
  },
  pool(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.3, 15.6, 0xd9d4c5);
    g.box(-1.5, 0.3, -2, 9, 0.04, 6.5, 0x3fb0e8);
    g.box(5, 0.3, -3, 3, 0.04, 3, 0x6fd0f0);
    g.box(5.2, 0.3, 2.2, 1.2, 4.2, 1.2, 0xf2c230);
    g.push().tr(5.2, 4.3, 1.6).rx(-0.5); g.box(0, 0, -2.4, 0.9, 0.12, 4.8, 0xd83a2c); g.pop();
    g.box(0, 0.3, 6.2, 14, 3.4, 3, K.wall);
    g.box(0, 3.7, 6.2, 14.3, 0.3, 3.3, K.conc2, K.roof4);
    for (const x of [-5, -2, 1]) { g.cyl(x, 0.3, 3.0, 0.05, 0.05, 2.0, K.dmetal, 4); g.cyl(x, 1.9, 3.0, 1.0, 0.05, 0.5, pick(AWN, r), 8); }
    facade(gw, r, 0, 6.2, 14, 3, 0.3, 1, 3.4, { sp: 2.2, ww: 1.2, wh: 1.0, yo: 1.4, sides: [0, 2] });
  },
  cinema(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, K.conc);
    g.box(0, 0, -1.8, 14, 9, 11, 0x6a4a8a);
    g.box(0, 9, -1.8, 14.3, 0.4, 11.3, K.conc2, K.roof3);
    g.box(0, 5.2, 3.95, 10, 1.7, 0.7, 0xffd54f);
    g.box(0, 5.45, 4.32, 8.5, 1.2, 0.05, 0x1a1a1a);
    for (const x of [-5.2, 5.2]) g.box(x, 1.0, 3.75, 2.0, 3.0, 0.1, pick(AWN, r));
    g.box(0, 0, 3.75, 4.2, 2.8, 0.1, K.dglass);
    if (gw) { for (let k = 0; k < 9; k++) gw.box(-4.4 + k * 1.1, 6.95, 4.35, 0.28, 0.28, 0.1, 0xffe08a); for (let k = 0; k < 9; k++) gw.box(-4.4 + k * 1.1, 5.05, 4.35, 0.28, 0.28, 0.1, 0xffe08a); }
  },
  stadium(g, gw) {
    g.box(0, 0, 0, 31.6, 0.05, 31.6, K.conc);
    g.box(0, 0.05, 0, 21, 0.1, 14, 0x4caf50);
    g.box(0, 0.16, 0, 0.12, 0.02, 13, 0xffffff);
    g.box(0, 0.16, 6.6, 20.6, 0.02, 0.12, 0xffffff); g.box(0, 0.16, -6.6, 20.6, 0.02, 0.12, 0xffffff);
    g.box(10.2, 0.16, 0, 0.12, 0.02, 13, 0xffffff); g.box(-10.2, 0.16, 0, 0.12, 0.02, 13, 0xffffff);
    g.cyl(0, 0.15, 0, 2.0, 2.0, 0.02, 0xffffff, 16, false);
    g.cyl(0, 0.16, 0, 1.85, 1.85, 0.02, 0x4caf50, 16);
    const seat = [0xd83a2c, 0xc23128, 0xa8291f];
    for (let t = 0; t < 3; t++) {
      g.box(0, 0, -8.6 - t * 2, 25 + t * 2, 3 + t * 3, 2, seat[t]);
      g.box(0, 0, 8.6 + t * 2, 25 + t * 2, 3 + t * 3, 2, seat[t]);
      g.box(-12.4 - t * 2, 0, 0, 2, 3 + t * 3, 17 + t * 4, seat[t]);
      g.box(12.4 + t * 2, 0, 0, 2, 3 + t * 3, 17 + t * 4, seat[t]);
    }
    g.box(0, 13, -11.5, 29, 0.4, 5, K.metal); g.box(0, 13, 11.5, 29, 0.4, 5, K.metal);
    for (const [x, z] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
      g.cyl(x, 0, z, 0.35, 0.25, 22, K.metal, 6);
      if (gw) gw.box(x, 22, z, 2.4, 1.2, 0.6, 0xffffff);
    }
  },
  tvtower(g, gw) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, K.conc);
    g.cyl(0, 0, 0, 6.5, 6.5, 4, 0xd8d8d8, 12);
    g.cyl(0, 4, 0, 2.0, 1.3, 78, 0xe4e4e4, 12);
    g.ico(0, 86, 0, 7, 0xb8c0c8, 1);
    g.cyl(0, 86, 0, 7.2, 7.2, 1.2, 0x8899aa, 16);
    g.cyl(0, 92, 0, 1.0, 0.8, 18, 0xe4e4e4, 8);
    g.cyl(0, 110, 0, 0.35, 0.12, 22, 0xd83a2c, 6);
    if (gw) { gw.box(0, 131.5, 0, 0.6, 0.6, 0.6, 0xff2a1a); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; gw.box(Math.cos(a) * 7.25, 86.6, Math.sin(a) * 7.25, 1.5, 0.5, 1.5, 0xffe2a0); } }
  },
  market(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.08, 15.6, 0xcfc6b0);
    const prod = [0xe53935, 0xfb8c00, 0xfdd835, 0x7cb342, 0x8e24aa];
    for (let k = 0; k < 6; k++) {
      const x = -4.8 + (k % 3) * 4.8, z = k < 3 ? -3.4 : 3.4;
      for (const [sx, sz] of [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]]) g.box(x + sx, 0, z + sz, 0.1, 2.4, 0.1, K.wood);
      g.gable(x, 2.4, z, 3.6, 2.8, 0.8, pick(AWN, r), false, 0xffffff);
      g.box(x, 0, z + 0.8, 3.0, 0.9, 0.8, K.wood);
      for (let j = 0; j < 4; j++) g.box(x - 1.1 + j * 0.75, 0.9, z + 0.8, 0.55, 0.25, 0.55, pick(prod, r));
    }
  },
  greenhouse(g) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, 0x9d9a93);
    for (const x of [-3.8, 3.8]) {
      g.box(x, 0, 0, 6.5, 3.4, 14, 0xdff0f5);
      g.gable(x, 3.4, 0, 6.7, 14.2, 1.6, 0xcfe6ee, true, 0xdff0f5);
      for (let k = -3; k <= 3; k++) g.box(x, 0, k * 2, 6.6, 3.45, 0.1, 0x9aa5aa);
    }
  },
  cardealer(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, 0x8f939a);
    g.box(0, 0, -3.5, 13, 5, 8, K.wall);
    g.box(0, 5, -3.5, 13.4, 0.4, 8.4, K.conc2, K.roof3);
    g.box(0, 5.4, 0.3, 6, 1.4, 0.3, 0x2c6fd8);
    winQ(gw, 0, 0, 2.4, 0.56, 12, 4.0, pick(LITC, r));
    carShape(g, null, 0xd32f2f, -4, 4.5, 0.4); carShape(g, null, 0x1976d2, 0, 4.8, 0); carShape(g, null, 0xfbc02d, 4, 4.5, -0.4);
    for (const x of [-6.8, 6.8]) { g.cyl(x, 0, 7, 0.06, 0.06, 4.5, K.metal, 4); g.box(x + 0.4, 3.5, 7, 0.7, 1.0, 0.04, pick(AWN, r)); }
  },
  busdepot(g, gw, r) {
    g.box(0, 0, 0, 15.6, 0.05, 15.6, K.asphalt);
    g.box(0, 0, -3.4, 15, 6.5, 8.6, 0xe0dcd2);
    g.box(0, 6.5, -3.4, 15.4, 0.4, 9, K.conc2, K.roof3);
    for (let k = 0; k < 4; k++) g.box(-5.4 + k * 3.6, 0, 0.92, 3.0, 4.8, 0.1, K.dmetal);
    g.box(0, 5.2, 0.95, 6, 0.8, 0.12, 0xf2c230);
    for (const x of [-3.5, 3.5]) {
      g.box(x, 0.35, 4.8, 2.4, 2.6, 10, 0xf2c230);
      g.box(x + 1.21, 1.5, 4.8, 0.02, 1.0, 8.6, K.dglass); g.box(x - 1.21, 1.5, 4.8, 0.02, 1.0, 8.6, K.dglass);
    }
  },
  busstop(g) {
    g.box(3.75, 0, 0, 0.06, 2.3, 2.6, 0xbfe2f2);
    g.box(3.35, 2.3, 0, 1.2, 0.1, 2.9, K.dmetal);
    for (const z of [-1.3, 1.3]) g.box(3.0, 0, z, 0.08, 2.3, 0.08, K.dmetal);
    g.box(3.5, 0.45, 0, 0.45, 0.08, 2.2, K.wood);
    g.cyl(3.0, 0, 1.9, 0.05, 0.05, 2.6, K.metal, 4);
    g.push().tr(3.0, 2.85, 1.9).rz(Math.PI / 2); g.cyl(0, -0.03, 0, 0.32, 0.32, 0.06, 0xf2c230, 12); g.pop();
    g.box(2.96, 2.75, 1.9, 0.08, 0.32, 0.08, 0x2e8b3a);
  },
  station(g) {
    for (const x of [-3.0, 3.0]) {
      g.box(x, 0, 0, 2.2, 0.9, 7.98, K.conc);
      g.box(x - Math.sign(x) * 1.0, 0.9, 0, 0.2, 0.01, 7.98, 0xf2f2f2);
      g.box(x, 3.6, 0, 2.6, 0.2, 7, K.dmetal);
      g.box(x + Math.sign(x) * 0.7, 0.9, -2.5, 0.15, 2.7, 0.15, K.metal); g.box(x + Math.sign(x) * 0.7, 0.9, 2.5, 0.15, 2.7, 0.15, K.metal);
      g.box(x + Math.sign(x) * 0.6, 3.0, 0, 0.1, 0.5, 1.6, 0x1f4fa3);
      bench(g, x + Math.sign(x) * 0.5, 1.0, Math.sign(x) > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  },
  camper(g, gw) {
    g.box(0, 0, 0, 7.6, 0.05, 7.6, 0x9cc77a);
    g.box(-0.6, 0.45, -0.6, 2.5, 2.2, 5.4, 0xf4f1ea);
    g.box(-0.6, 2.65, -0.6, 2.3, 0.25, 5.0, 0xf4f1ea);
    g.box(-0.6, 1.4, -0.6, 2.52, 0.3, 5.42, 0x4a90d9);
    g.box(-0.6, 0, -0.6, 2.0, 0.45, 4.0, 0x333333);
    g.box(-0.6, 0.1, 2.6, 0.2, 0.35, 1.2, K.dmetal);
    g.box(0.66, 0.5, -1.4, 0.06, 1.9, 0.8, K.door);
    g.box(1.6, 2.3, -1.0, 1.9, 0.08, 3.0, 0xf08a24);
    g.box(2.3, 0, 0.1, 0.06, 2.3, 0.06, K.metal);
    g.box(2.0, 0, 1.3, 0.6, 0.5, 0.6, 0x2c6fd8); g.box(2.6, 0, 0.0, 0.9, 0.7, 0.9, K.wood);
    g.cyl(2.2, 0, 2.6, 0.5, 0.5, 0.2, 0x555555, 8); g.ico(2.2, 0.3, 2.6, 0.25, 0xff7a1a, 0);
    if (gw) { winQ(gw, 1, 0.2, 1.9, 0.72, 1.0, 0.6, 0xffe2a0); winQ(gw, 3, -0.6, 1.9, -1.92, 2.0, 0.6, 0xffe2a0); }
  },
  // Bäume
  tree0(g) { g.cyl(0, 0, 0, 0.2, 0.14, 2.3, K.trunk, 5); g.ico(0, 3.3, 0, 1.75, K.leaf, 0); },
  tree1(g) { g.cyl(0, 0, 0, 0.18, 0.12, 1.4, K.trunk, 5); g.cyl(0, 1.0, 0, 1.6, 0, 3.0, K.pine, 7); g.cyl(0, 2.7, 0, 1.2, 0, 2.6, 0x377a41, 7); },
  tree2(g) { g.cyl(0, 0, 0, 0.16, 0.12, 1.6, K.trunk, 5); g.ico(0, 2.4, 0, 1.3, K.leaf2, 0); g.ico(0.6, 3.2, 0.2, 0.9, K.leaf2, 0); },
  // Fahrzeuge (Front = +Z)
  car(g, gw) { carShape(g, gw, 0xffffff); },
  sport(g, gw) {
    g.box(0, 0.25, 0, 1.85, 0.5, 4.2, 0xffffff);
    g.box(0, 0.75, -0.4, 1.55, 0.42, 1.7, K.dglass);
    g.box(0, 1.17, -0.4, 1.45, 0.05, 1.5, 0xffffff);
    g.box(0, 0.85, -2.0, 1.7, 0.08, 0.35, 0x1a1a1a);
    for (const sx of [-0.85, 0.85]) for (const sz of [-1.35, 1.35]) g.box(sx, 0, sz, 0.28, 0.6, 0.66, 0x1a1a1a);
    winQ(gw, 0, -0.6, 0.55, 2.11, 0.4, 0.14, 0xfff4d6); winQ(gw, 0, 0.6, 0.55, 2.11, 0.4, 0.14, 0xfff4d6);
    winQ(gw, 2, 0, 0.6, -2.11, 1.4, 0.12, 0xff2a1a);
  },
  pickup(g, gw) {
    g.box(0, 0.35, 0, 1.9, 0.7, 4.8, 0xffffff);
    g.box(0, 1.05, 0.8, 1.75, 0.65, 1.9, K.dglass);
    g.box(0, 1.7, 0.8, 1.7, 0.06, 1.8, 0xffffff);
    g.box(0, 1.05, -1.4, 1.9, 0.4, 2.0, 0xffffff); g.box(0, 1.05, -1.4, 1.6, 0.42, 1.8, 0x333333);
    for (const sx of [-0.88, 0.88]) for (const sz of [-1.5, 1.5]) g.box(sx, 0, sz, 0.3, 0.75, 0.75, 0x1a1a1a);
    winQ(gw, 0, -0.6, 0.75, 2.41, 0.35, 0.2, 0xfff4d6); winQ(gw, 0, 0.6, 0.75, 2.41, 0.35, 0.2, 0xfff4d6);
    winQ(gw, 2, -0.7, 0.8, -2.41, 0.3, 0.18, 0xff2a1a); winQ(gw, 2, 0.7, 0.8, -2.41, 0.3, 0.18, 0xff2a1a);
  },
  truck(g, gw) {
    g.box(0, 0.4, 2.1, 2.1, 1.8, 1.7, 0xffffff);
    g.box(0, 1.4, 2.96, 1.9, 0.7, 0.03, K.dglass);
    g.box(0, 0.55, -0.9, 2.2, 2.5, 4.4, 0xe8e8e8);
    g.box(0, 0.2, 0, 1.4, 0.35, 6.4, 0x333333);
    for (const sx of [-0.95, 0.95]) for (const sz of [-2.2, -1.2, 2.2]) g.box(sx, 0, sz, 0.3, 0.8, 0.8, 0x1a1a1a);
    winQ(gw, 0, -0.75, 0.7, 2.97, 0.35, 0.2, 0xfff4d6); winQ(gw, 0, 0.75, 0.7, 2.97, 0.35, 0.2, 0xfff4d6);
    winQ(gw, 2, -0.85, 0.8, -3.12, 0.3, 0.2, 0xff2a1a); winQ(gw, 2, 0.85, 0.8, -3.12, 0.3, 0.2, 0xff2a1a);
  },
  bus(g, gw) {
    g.box(0, 0.35, 0, 2.4, 2.7, 10.6, 0xffffff);
    g.box(1.21, 1.45, 0.3, 0.02, 1.05, 8.6, K.dglass); g.box(-1.21, 1.45, 0.3, 0.02, 1.05, 8.6, K.dglass);
    g.box(0, 1.2, 5.31, 2.2, 1.6, 0.02, K.dglass);
    g.box(0, 3.05, -1, 1.6, 0.3, 3.0, 0xdddddd);
    for (const sx of [-1.05, 1.05]) for (const sz of [-3.6, 3.6]) g.box(sx, 0, sz, 0.32, 0.85, 0.9, 0x1a1a1a);
    winQ(gw, 0, 0, 2.82, 5.33, 1.8, 0.3, 0xffa020);
    winQ(gw, 0, -0.8, 0.75, 5.33, 0.4, 0.22, 0xfff4d6); winQ(gw, 0, 0.8, 0.75, 5.33, 0.4, 0.22, 0xfff4d6);
    winQ(gw, 2, -0.9, 0.9, -5.33, 0.35, 0.25, 0xff2a1a); winQ(gw, 2, 0.9, 0.9, -5.33, 0.35, 0.25, 0xff2a1a);
  },
  loco(g, gw) {
    g.box(0, 0.5, -0.6, 2.8, 3.3, 11.6, 0xffffff);
    g.box(0, 0.5, 5.8, 2.8, 2.1, 1.4, 0xffffff);
    g.push().tr(0, 2.6, 5.2).rx(-0.75); g.box(0, 0, 0, 2.7, 0.08, 1.8, K.dglass); g.pop();
    g.box(0, 1.3, -0.6, 2.84, 0.35, 11.64, 0xd32f2f);
    g.box(1.41, 2.2, -1.2, 0.02, 0.9, 8.0, K.dglass); g.box(-1.41, 2.2, -1.2, 0.02, 0.9, 8.0, K.dglass);
    g.box(0, 3.8, -2, 0.8, 0.5, 1.6, K.dmetal);
    g.box(0, 0, -4.0, 2.2, 0.55, 2.4, 0x2a2a2a); g.box(0, 0, 3.6, 2.2, 0.55, 2.4, 0x2a2a2a);
    winQ(gw, 0, -0.9, 1.1, 6.51, 0.4, 0.25, 0xfff4d6); winQ(gw, 0, 0.9, 1.1, 6.51, 0.4, 0.25, 0xfff4d6);
    winQ(gw, 2, -0.9, 1.0, -6.41, 0.35, 0.25, 0xff2a1a); winQ(gw, 2, 0.9, 1.0, -6.41, 0.35, 0.25, 0xff2a1a);
  },
  wagon(g, gw) {
    g.box(0, 0.5, 0, 2.8, 3.2, 12.6, 0xffffff);
    g.box(0, 1.3, 0, 2.84, 0.3, 12.64, 0xd32f2f);
    g.box(0, 0, -4.4, 2.2, 0.55, 2.4, 0x2a2a2a); g.box(0, 0, 4.4, 2.2, 0.55, 2.4, 0x2a2a2a);
    for (const s of [1, 3]) for (let k = 0; k < 6; k++) winQ(gw, s, -5 + k * 2.0, 2.4, (s === 1 ? 1.43 : -1.43), 1.4, 0.9, k % 2 ? 0xffe2a0 : 0xfff0c8);
    g.box(1.41, 0.6, 5.2, 0.02, 2.4, 1.0, 0x666666); g.box(-1.41, 0.6, 5.2, 0.02, 2.4, 1.0, 0x666666);
  },
  firetruck(g, gw) {
    g.box(0, 0.45, -0.6, 2.4, 2.3, 6.4, 0xd32f2f);
    g.box(0, 0.45, 3.0, 2.4, 2.6, 1.6, 0xd32f2f);
    g.box(0, 1.85, 3.81, 2.2, 0.9, 0.03, K.dglass);
    g.box(1.21, 1.9, 3.0, 0.02, 0.8, 1.2, K.dglass); g.box(-1.21, 1.9, 3.0, 0.02, 0.8, 1.2, K.dglass);
    g.box(0, 1.25, -0.6, 2.42, 0.18, 6.42, 0xffffff);
    g.box(0, 2.75, -0.8, 0.9, 0.25, 6.0, 0xb0b6bc);
    for (let k = 0; k < 8; k++) g.box(0, 3.0, -3.4 + k * 0.75, 0.9, 0.06, 0.08, 0xb0b6bc);
    for (const sx of [-1.05, 1.05]) for (const sz of [-2.6, -1.4, 2.8]) g.box(sx, 0, sz, 0.32, 0.9, 0.9, 0x1a1a1a);
    winQ(gw, 0, -0.8, 0.9, 3.81, 0.4, 0.25, 0xfff4d6); winQ(gw, 0, 0.8, 0.9, 3.81, 0.4, 0.25, 0xfff4d6);
  },
  policecar(g, gw) {
    carShape(g, gw, 0xe8ecf0);
    g.box(0.86, 0.45, 0, 0.02, 0.3, 3.6, 0x1f4fa3); g.box(-0.86, 0.45, 0, 0.02, 0.3, 3.6, 0x1f4fa3);
    g.box(0, 0.6, 1.4, 1.71, 0.25, 1.1, 0x1f4fa3);
  },
  ambulance(g, gw) {
    g.box(0, 0.35, -0.4, 2.1, 2.5, 4.4, 0xffffff);
    g.box(0, 0.35, 2.3, 2.0, 1.7, 1.2, 0xffffff);
    g.box(0, 1.3, 2.91, 1.8, 0.6, 0.03, K.dglass);
    g.box(0, 1.0, -0.4, 2.12, 0.3, 4.42, 0xf05a28);
    g.box(1.06, 1.9, -0.4, 0.02, 0.5, 0.15, K.red); g.box(1.06, 1.9, -0.4, 0.02, 0.15, 0.5, K.red);
    for (const sx of [-0.9, 0.9]) for (const sz of [-1.8, 2.2]) g.box(sx, 0, sz, 0.3, 0.75, 0.75, 0x1a1a1a);
    winQ(gw, 0, -0.7, 0.7, 2.92, 0.35, 0.2, 0xfff4d6); winQ(gw, 0, 0.7, 0.7, 2.92, 0.35, 0.2, 0xfff4d6);
  },
  garbage(g, gw) {
    g.box(0, 0.4, 2.3, 2.2, 2.0, 1.5, 0xf08a24);
    g.box(0, 1.6, 3.06, 2.0, 0.7, 0.03, K.dglass);
    g.box(0, 0.6, -0.9, 2.3, 2.6, 4.8, 0x8a8f96);
    g.box(0, 0.6, -0.9, 2.32, 0.4, 4.82, 0xf08a24);
    for (const sx of [-1.0, 1.0]) for (const sz of [-2.4, -1.3, 2.3]) g.box(sx, 0, sz, 0.32, 0.85, 0.85, 0x1a1a1a);
    winQ(gw, 0, -0.8, 0.8, 3.06, 0.35, 0.2, 0xfff4d6); winQ(gw, 0, 0.8, 0.8, 3.06, 0.35, 0.2, 0xfff4d6);
  },
  tractor(g) {
    g.box(0, 0.6, 0.6, 1.2, 1.0, 2.4, 0x3a9a3a);
    g.box(0, 0.8, -0.8, 1.4, 1.8, 1.4, K.dglass);
    g.box(0, 2.6, -0.8, 1.5, 0.1, 1.5, 0x3a9a3a);
    g.box(0.85, 0, -0.9, 0.4, 1.6, 1.6, 0x1a1a1a); g.box(-0.85, 0, -0.9, 0.4, 1.6, 1.6, 0x1a1a1a);
    g.box(0.7, 0, 1.3, 0.3, 0.9, 0.9, 0x1a1a1a); g.box(-0.7, 0, 1.3, 0.3, 0.9, 0.9, 0x1a1a1a);
    g.cyl(0.4, 1.6, 1.4, 0.07, 0.07, 1.0, 0x333333, 4);
  },
  siren2(g) { g.box(-0.42, 0, 0, 0.38, 0.22, 0.32, 0xffffff); g.box(0.42, 0, 0, 0.38, 0.22, 0.32, 0xffffff); },
  heli(g) {
    g.box(0, 0.6, 0, 1.8, 1.8, 3.6, 0xd32f2f);
    g.box(0, 1.2, 1.6, 1.6, 1.0, 1.0, K.dglass);
    g.box(0, 1.3, -3.4, 0.4, 0.5, 4.0, 0xd32f2f);
    g.box(0, 1.5, -5.2, 0.1, 1.4, 0.8, 0xd32f2f);
    g.box(0.8, 0, 0, 0.1, 0.1, 3.6, K.dmetal); g.box(-0.8, 0, 0, 0.1, 0.1, 3.6, K.dmetal);
    g.box(0.8, 0, 1.0, 0.1, 0.6, 0.1, K.dmetal); g.box(-0.8, 0, 1.0, 0.1, 0.6, 0.1, K.dmetal);
    g.box(0, 2.4, 0, 0.3, 0.3, 0.3, K.dmetal);
  },
  helirotor(g) { g.box(0, 0, 0, 10, 0.06, 0.4, 0x333333); g.box(0, 0, 0, 0.4, 0.06, 10, 0x333333); },
  // Passanten (Teile, eingefärbt per Instanz)
  p_head(g) { g.ico(0, 1.56, 0, 0.14, 0xffffff, 1); },
  p_hair(g) { g.box(0, 1.62, -0.02, 0.29, 0.13, 0.29, 0xffffff); g.box(0, 1.5, -0.12, 0.28, 0.16, 0.08, 0xffffff); },
  p_torso(g) {
    g.box(0, 0.8, 0, 0.38, 0.6, 0.22, 0xffffff);
    g.box(-0.25, 0.86, 0, 0.1, 0.5, 0.12, 0xffffff); g.box(0.25, 0.86, 0, 0.1, 0.5, 0.12, 0xffffff);
  },
  p_leg(g) { g.box(0, -0.8, 0, 0.14, 0.8, 0.16, 0xffffff); },
  // Straßenlaterne
  lamp(g) { g.cyl(0, 0, 0, 0.08, 0.06, 4.6, K.dmetal, 5); g.box(-0.4, 4.5, 0, 0.9, 0.1, 0.12, K.dmetal); },
  lamphead(g, gw) { gw.box(-0.75, 4.35, 0, 0.45, 0.16, 0.3, 0xffe6a8); },
  bridge(g) { g.box(0, -0.9, 0, 8.02, 0.9, 8.02, 0x9d9a93); g.cyl(0, -6, 0, 0.7, 0.7, 5.2, 0x8f8c86, 8); },
  pole(g) { g.cyl(0, 0, 0, 0.12, 0.1, 9, 0x6e5a44, 6); g.box(0, 8.4, 0, 2.2, 0.12, 0.12, 0x6e5a44); },
};

// Gebaute Modelle (lazy)
const MODEL_CACHE = new Map();
const MODEL_META = {
  i2a: { smoke: [[2.7, 14.2, -2.4]] }, i3a: { smoke: [[2.2, 19.6, -2.0], [-2.6, 17.6, -2.0]] }, i3b: { smoke: [[3.0, 14.4, -1.0]] },
  coal: { smoke: [[-8.5, 28.4, -7.5]], steam: [[6.5, 15.4, -5.5], [6.5, 15.4, 5]] },
  nuclear: { steam: [[-8, 23.4, -7], [8, 23.4, -7]] }, incinerator: { smoke: [[5.2, 24.2, -4.5]] },
  wind: { rotor: [0, 24.0, 1.75] },
};
function getModel(key) {
  let m = MODEL_CACHE.get(key);
  if (m) return m;
  const fn = MODEL_FN[key];
  if (!fn) throw new Error('Unbekanntes Modell: ' + key);
  const g = new GB(), gw = new GB();
  let seed = 0;
  for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) | 0;
  fn(g, gw, makeRng(seed));
  const body = g.build(), win = gw.build();
  m = { body, win, h: body ? body.boundingBox.max.y : 1, meta: MODEL_META[key] || {} };
  MODEL_CACHE.set(key, m);
  return m;
}
