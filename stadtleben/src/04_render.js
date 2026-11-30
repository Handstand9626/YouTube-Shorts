// ===== Renderer: Szene, Licht, Materialien, Instanz-Pools, Partikel, Symbole =====
const R3 = {
  renderer: null, scene: null, camera: null, sun: null, hemi: null, amb: null, sky: null, stars: null,
  pools: new Map(), mats: {}, fog: null, quality: 'hoch', shadowSize: 120, night: 0, day: 1,
};
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p3 = new THREE.Vector3(), _s3 = new THREE.Vector3(1, 1, 1), _e3 = new THREE.Euler();
const _c3 = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);

function makeGlowMat(mode, dayHex) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { night: { value: 0 }, dayCol: { value: new THREE.Color(dayHex) } }]),
    vertexColors: true,
    fog: true,
    vertexShader: [
      '#include <fog_pars_vertex>',
      'varying vec3 vC;',
      'void main(){',
      '  vec4 p = vec4(position, 1.0);',
      '  #ifdef USE_INSTANCING',
      '    p = instanceMatrix * p;',
      '  #endif',
      '  vC = color;',
      '  #ifdef USE_INSTANCING_COLOR',
      '    vC *= instanceColor;',
      '  #endif',
      '  vec4 mvPosition = modelViewMatrix * p;',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  #include <fog_vertex>',
      '}'].join('\n'),
    fragmentShader: [
      'uniform float night; uniform vec3 dayCol;',
      'varying vec3 vC;',
      '#include <fog_pars_fragment>',
      'void main(){',
      mode === 0 ? '  vec3 c = mix(dayCol * (0.78 + 0.32 * vC.b), vC, night);' : '  vec3 c = vC * (0.5 + 0.5 * night);',
      '  gl_FragColor = vec4(c, 1.0);',
      '  #include <fog_fragment>',
      '}'].join('\n'),
  });
}

// Instanz-Pool mit dynamischer Kapazität
class IPool {
  constructor(geo, mat, opts = {}) {
    this.geo = geo; this.mat = mat; this.cap = opts.cap || 16; this.count = 0; this.owner = [];
    this.cast = !!opts.cast; this.recv = !!opts.recv; this.order = opts.order || 0;
    this.mesh = this._make(this.cap);
  }
  _make(cap) {
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Achtung r128: setColorAt legt den Farbpuffer mit m.count an – daher vor count = 0 aufrufen
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.castShadow = this.cast; m.receiveShadow = this.recv; m.renderOrder = this.order;
    R3.scene.add(m);
    return m;
  }
  grow() {
    const old = this.mesh, cap = this.cap * 2, m = this._make(cap);
    m.instanceMatrix.array.set(old.instanceMatrix.array);
    m.instanceColor.array.set(old.instanceColor.array);
    m.count = this.count; m.visible = old.visible;
    R3.scene.remove(old); old.dispose();
    this.mesh = m; this.cap = cap;
  }
  add(matrix, color, owner) {
    if (this.count >= this.cap) this.grow();
    const i = this.count++;
    this.mesh.setMatrixAt(i, matrix);
    if (color) this.mesh.setColorAt(i, color); else { _c3.setRGB(1, 1, 1); this.mesh.setColorAt(i, _c3); }
    this.owner[i] = owner;
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    return i;
  }
  remove(i) {
    const last = --this.count;
    let moved = null;
    if (i !== last) {
      const a = this.mesh.instanceMatrix.array, c = this.mesh.instanceColor.array;
      for (let k = 0; k < 16; k++) a[i * 16 + k] = a[last * 16 + k];
      for (let k = 0; k < 3; k++) c[i * 3 + k] = c[last * 3 + k];
      moved = this.owner[last];
      this.owner[i] = moved;
    }
    this.owner.length = this.count;
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    return moved;
  }
  setMatrix(i, m) { this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true; }
  setColor(i, c) { this.mesh.setColorAt(i, c); this.mesh.instanceColor.needsUpdate = true; }
  clear() { this.count = 0; this.owner.length = 0; this.mesh.count = 0; }
  // Für jedes Bild neu befüllte Pools (Fahrzeuge, Passanten)
  begin() { this.count = 0; }
  put(matrix, color) {
    if (this.count >= this.cap) this.grow();
    const i = this.count++;
    this.mesh.setMatrixAt(i, matrix);
    if (color) this.mesh.setColorAt(i, color);
    return i;
  }
  end() { this.mesh.count = this.count; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

function pool(key, make) {
  let p = R3.pools.get(key);
  if (!p) { p = make(); R3.pools.set(key, p); }
  return p;
}
// Pool für Modellteil: 'b' Körper (Lambert), 'w' Fenster/Lichter (Glühmaterial)
function modelPool(mk, part, opts = {}) {
  return pool('m:' + mk + ':' + part, () => {
    const m = getModel(mk);
    if (!(part === 'b' ? m.body : m.win)) throw new Error('Modell ' + mk + ' hat keinen Teil ' + part);
    if (part === 'b') return new IPool(m.body, R3.mats.lam, { cast: opts.cast !== false && R3.quality !== 'niedrig', recv: true });
    return new IPool(m.win, opts.light ? R3.mats.light : R3.mats.win, {});
  });
}
// Instanz eines Modells hinzufügen; gibt Teile zurück, die beim Entfernen nötig sind
function addModelInstance(mk, matrix, tint, winTint, opts) {
  const m = getModel(mk), parts = [];
  if (m.body) { const pb = modelPool(mk, 'b', opts); const part = { pool: pb, slot: 0 }; part.slot = pb.add(matrix, tint, part); parts.push(part); }
  if (m.win) { const pw = modelPool(mk, 'w', opts); const part = { pool: pw, slot: 0 }; part.slot = pw.add(matrix, winTint, part); parts.push(part); }
  return parts;
}
function removeParts(parts) {
  if (!parts) return;
  for (const part of parts) {
    if (part.slot < 0) continue;
    const moved = part.pool.remove(part.slot);
    if (moved) moved.slot = part.slot;
    part.slot = -1;
  }
}
function setPartsMatrix(parts, m) { for (const p of parts) if (p.slot >= 0) p.pool.setMatrix(p.slot, m); }
function setPartColor(part, c) { if (part && part.slot >= 0) part.pool.setColor(part.slot, c); }

function initRenderer(container) {
  const lowEnd = IS_TOUCH && IS_SMALL;
  R3.quality = loadSetting('quality', lowEnd ? 'mittel' : 'hoch');
  const renderer = new THREE.WebGLRenderer({ antialias: R3.quality === 'hoch', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, R3.quality === 'hoch' ? 2 : (R3.quality === 'mittel' ? 1.5 : 1)));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = R3.quality === 'hoch';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = 'world';
  container.appendChild(renderer.domElement);
  R3.renderer = renderer;
  const scene = new THREE.Scene();
  R3.scene = scene;
  R3.fog = new THREE.Fog(0xcfe6f7, 300, 1600);
  scene.fog = R3.fog;
  R3.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 6000);

  R3.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6f7f4a, 0.62);
  scene.add(R3.hemi);
  R3.amb = new THREE.AmbientLight(0xffffff, 0.12);
  scene.add(R3.amb);
  const sun = new THREE.DirectionalLight(0xfff2dc, 0.85);
  sun.castShadow = true;
  const ss = R3.quality === 'hoch' ? 2048 : 1024;
  sun.shadow.mapSize.set(ss, ss);
  sun.shadow.bias = -0.0006;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 900;
  scene.add(sun); scene.add(sun.target);
  R3.sun = sun;

  R3.mats.lam = new THREE.MeshLambertMaterial({ vertexColors: true });
  R3.mats.win = makeGlowMat(0, 0x8fa6bb);
  R3.mats.light = makeGlowMat(1, 0xffffff);
  R3.mats.ghostOk = new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.45, depthWrite: false });
  R3.mats.ghostBad = new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.45, depthWrite: false });
  R3.mats.ghostTile = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, vertexColors: false });

  // Himmel
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(0x3d8be0) }, mid: { value: new THREE.Color(0xcfe6f7) }, bot: { value: new THREE.Color(0x9fb88f) },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(0xfff2c8) }, sunAmt: { value: 1 } },
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunCol; uniform vec3 sunDir; uniform float sunAmt; varying vec3 vD;',
      'void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(mid, bot, clamp(-y * 4.0, 0.0, 1.0));',
      ' float s = max(dot(normalize(vD), normalize(sunDir)), 0.0);',
      ' c += sunCol * (pow(s, 900.0) * 2.0 + pow(s, 14.0) * 0.22) * sunAmt;',
      ' gl_FragColor = vec4(c, 1.0); }'].join('\n'),
  });
  R3.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat);
  R3.sky.scale.setScalar(4000); R3.sky.frustumCulled = false; R3.sky.renderOrder = -10;
  scene.add(R3.sky);
  // Sterne
  const sp = [], sr = makeRng(7);
  for (let i = 0; i < 700; i++) {
    const a = sr() * Math.PI * 2, y = 0.08 + sr() * 0.92, rr = Math.sqrt(1 - y * y);
    sp.push(Math.cos(a) * rr * 3800, y * 3800, Math.sin(a) * rr * 3800);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  R3.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  R3.stars.frustumCulled = false; R3.stars.renderOrder = -9;
  scene.add(R3.stars);

  PART.init();
  ICONS.init();
  addEventListener('resize', onResize);
}
function onResize() {
  if (!R3.renderer) return;
  R3.camera.aspect = innerWidth / innerHeight;
  R3.camera.updateProjectionMatrix();
  R3.renderer.setSize(innerWidth, innerHeight);
  PART.updateScale();
}

// ---- Boden, Wasser, Zonen-Overlay, Raster ----
const GROUND = { mesh: null, water: null, zone: null, zoneData: null, zoneTex: null, grid: null, outer: null, outerTrees: [] };
function buildGround() {
  const S = R3.scene;
  for (const k of ['mesh', 'water', 'zone', 'grid', 'outer', 'entry']) if (GROUND[k]) { S.remove(GROUND[k]); if (GROUND[k].geometry) GROUND[k].geometry.dispose(); GROUND[k] = null; }
  const PX = 8, cw0 = W * PX, ch0 = H * PX;
  const cv = document.createElement('canvas'); cv.width = cw0; cv.height = ch0;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(cw0, ch0), d = img.data;
  const wcv = document.createElement('canvas'); wcv.width = cw0; wcv.height = ch0;
  const wctx = wcv.getContext('2d'); const wimg = wctx.createImageData(cw0, ch0), wd = wimg.data;
  const water = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : (T.terrain[y * W + x] === 1 ? 1 : 0);
  for (let py = 0; py < ch0; py++) {
    for (let px = 0; px < cw0; px++) {
      const fx = px / PX - 0.5, fy = py / PX - 0.5;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
      const m = lerp(lerp(water(x0, y0), water(x0 + 1, y0), u), lerp(water(x0, y0 + 1), water(x0 + 1, y0 + 1), u), v);
      const n = fbm(px * 0.05, py * 0.05, G.seed);
      const mm = m + (n - 0.5) * 0.3;
      let r, g, b;
      if (mm > 0.5) { r = 46; g = 96; b = 120; }
      else if (mm > 0.2) { r = 222 - n * 20; g = 204 - n * 20; b = 150 - n * 20; }
      else {
        const k = fbm(px * 0.018, py * 0.018, G.seed + 5);
        r = 96 + k * 38 + n * 10; g = 160 + k * 30 + n * 12; b = 70 + k * 16;
      }
      const o = (py * cw0 + px) * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      const a = smoothstep(0.42, 0.56, mm) * 255;
      wd[o] = a; wd[o + 1] = a; wd[o + 2] = a; wd[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0); wctx.putImageData(wimg, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(W * TS, H * TS); geo.rotateX(-Math.PI / 2);
  GROUND.mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
  GROUND.mesh.position.set(W * TS / 2, 0, H * TS / 2); GROUND.mesh.receiveShadow = true;
  S.add(GROUND.mesh);
  const wtex = new THREE.CanvasTexture(wcv);
  GROUND.water = new THREE.Mesh(geo.clone(), new THREE.MeshPhongMaterial({ color: 0x2f8fd0, specular: 0xbfe0ff, shininess: 70, transparent: true, opacity: 0.88, alphaMap: wtex, depthWrite: false }));
  GROUND.water.position.set(W * TS / 2, 0.06, H * TS / 2); GROUND.water.renderOrder = 1; GROUND.water.receiveShadow = true;
  S.add(GROUND.water);
  // Zonen/Overlay
  GROUND.zoneData = new Uint8Array(W * H * 4);
  GROUND.zoneTex = new THREE.DataTexture(GROUND.zoneData, W, H, THREE.RGBAFormat);
  GROUND.zoneTex.magFilter = THREE.NearestFilter; GROUND.zoneTex.minFilter = THREE.NearestFilter; GROUND.zoneTex.generateMipmaps = false;
  GROUND.zone = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ map: GROUND.zoneTex, transparent: true, depthWrite: false }));
  GROUND.zone.position.set(W * TS / 2, 0.035, H * TS / 2); GROUND.zone.renderOrder = 2;
  S.add(GROUND.zone);
  // Raster
  const gp = [];
  for (let x = 0; x <= W; x++) gp.push(x * TS, 0, 0, x * TS, 0, H * TS);
  for (let y = 0; y <= H; y++) gp.push(0, 0, y * TS, W * TS, 0, y * TS);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  GROUND.grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }));
  GROUND.grid.position.y = 0.2; GROUND.grid.visible = false; GROUND.grid.renderOrder = 3;
  S.add(GROUND.grid);
  // Umland
  const og = new THREE.PlaneGeometry(9000, 9000); og.rotateX(-Math.PI / 2);
  GROUND.outer = new THREE.Mesh(og, new THREE.MeshLambertMaterial({ color: 0x6f9a52 }));
  GROUND.outer.position.set(W * TS / 2, -0.25, H * TS / 2); GROUND.outer.receiveShadow = false;
  S.add(GROUND.outer);
  // Autobahn ins Umland
  if (G.entry >= 0) {
    const eg = new THREE.PlaneGeometry(1200, TS); eg.rotateX(-Math.PI / 2);
    GROUND.entry = new THREE.Mesh(eg, new THREE.MeshLambertMaterial({ map: roadTex(2, 2, true) }));
    const ex = tX(G.entry), ey = tY(G.entry);
    GROUND.entry.position.set(ex * TS - 600, 0.09, cw(ey));
    GROUND.entry.material.map.wrapS = THREE.RepeatWrapping; GROUND.entry.material.map.repeat.set(150, 1);
    S.add(GROUND.entry);
  }
  refreshZoneTex();
}

// Farbskalen für Ansichten
function heat(v, good) { // v 0..1 ; good: hoch = grün
  v = clamp(v, 0, 1);
  if (!good) v = 1 - v;
  const r = v < 0.5 ? 230 : Math.round(230 - (v - 0.5) * 2 * 170);
  const g = v < 0.5 ? Math.round(70 + v * 2 * 150) : 220;
  return [r, g, 70];
}
function refreshZoneTex() {
  if (!GROUND.zoneData) return;
  const d = GROUND.zoneData, ov = UIS.overlay;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = ((H - 1 - y) * W + x) * 4;
    let r = 0, g = 0, b = 0, a = 0;
    if (ov === 'none') {
      const z = T.zone[i];
      if (z && T.bld[i] < 0 && !T.road[i]) { const c = ZONES[z].col; r = c[0]; g = c[1]; b = c[2]; a = 105; }
      else if (z && UIS.mode === 'mayor' && UIS.showZonesUnder) { const c = ZONES[z].col; r = c[0]; g = c[1]; b = c[2]; a = 40; }
    } else if (T.terrain[i] !== 1 || T.road[i]) {
      let v = 0, good = true, show = true;
      const bi = T.bld[i];
      switch (ov) {
        case 'power': show = bi >= 0 || T.road[i] || T.pline[i]; v = bi >= 0 ? (G.blds.get(bi).pw ? 1 : 0) : (T.pwNet[i] ? 1 : 0.15); break;
        case 'water': show = bi >= 0 || T.road[i]; v = bi >= 0 ? (G.blds.get(bi).wa ? 1 : 0) : (T.waNet[i] ? 1 : 0.15); break;
        case 'fire': v = T.fire[i]; break;
        case 'police': v = T.police[i]; break;
        case 'crime': v = T.crime[i]; good = false; break;
        case 'health': v = T.health[i]; break;
        case 'edu': v = T.edu[i]; break;
        case 'park': v = T.park[i]; break;
        case 'lv': v = T.lv[i]; break;
        case 'pol': v = T.pol[i]; good = false; break;
        case 'traffic': show = T.road[i] > 0; v = clamp(T.traffic[i], 0, 1); good = false; break;
        case 'transit': v = T.transit[i]; break;
        case 'happy': show = bi >= 0; v = bi >= 0 ? (G.blds.get(bi).happy || 0) / 100 : 0; break;
      }
      if (show) { const c = heat(v, good); r = c[0]; g = c[1]; b = c[2]; a = 150; }
    }
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
  }
  GROUND.zoneTex.needsUpdate = true;
}

// ---- Straßen & Gleise ----
const ROADTEX = new Map();
function roadTex(type, shape, plain) {
  const key = type + ':' + shape + (plain ? 'p' : '');
  let t = ROADTEX.get(key);
  if (t) return t;
  const S = 128, cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const c = cv.getContext('2d');
  // Verbindungen der Grundform (Norden oben)
  const con = [[], ['N'], ['N', 'S'], ['N', 'E'], ['N', 'E', 'S'], ['N', 'E', 'S', 'W']][shape];
  const has = k => con.includes(k);
  if (type === 3 || type === 4) { // Gleis (3) / Gleis auf Straße (4)
    c.clearRect(0, 0, S, S);
    const gauge = 11.5, bed = 27;
    const drawStraight = (horiz, from, to) => {
      c.save();
      if (horiz) { c.translate(S, 0); c.rotate(Math.PI / 2); }
      if (type === 3) { c.fillStyle = '#8c8478'; c.fillRect(S / 2 - bed, from, bed * 2, to - from); }
      else { c.fillStyle = '#4b4e53'; c.fillRect(S / 2 - 16, from, 32, to - from); }
      c.fillStyle = type === 3 ? '#6b4a33' : '#3a3c40';
      for (let y = from + 3; y < to; y += 10) c.fillRect(S / 2 - 21, y, 42, 5);
      c.fillStyle = '#c9ced4';
      c.fillRect(S / 2 - gauge - 1.5, from, 3, to - from); c.fillRect(S / 2 + gauge - 1.5, from, 3, to - from);
      c.restore();
    };
    const drawCorner = (rot) => { // Bogen N-E, rotiert
      c.save(); c.translate(S / 2, S / 2); c.rotate(rot * Math.PI / 2); c.translate(-S / 2, -S / 2);
      const R = S / 2;
      if (type === 3) { c.strokeStyle = '#8c8478'; c.lineWidth = bed * 2; c.beginPath(); c.arc(S, 0, R, Math.PI / 2, Math.PI); c.stroke(); }
      c.strokeStyle = type === 3 ? '#6b4a33' : '#3a3c40'; c.lineWidth = 5;
      for (let k = 0; k <= 8; k++) { const a = Math.PI / 2 + k / 8 * Math.PI / 2; c.beginPath(); c.moveTo(S + Math.cos(a) * (R - 21), Math.sin(a) * (R - 21)); c.lineTo(S + Math.cos(a) * (R + 21), Math.sin(a) * (R + 21)); c.stroke(); }
      c.strokeStyle = '#c9ced4'; c.lineWidth = 3;
      for (const rr of [R - gauge, R + gauge]) { c.beginPath(); c.arc(S, 0, rr, Math.PI / 2, Math.PI); c.stroke(); }
      c.restore();
    };
    if (shape === 0) drawStraight(false, 30, 98);
    else if (shape === 1) { drawStraight(false, 0, 80); c.fillStyle = '#d83a2c'; c.fillRect(S / 2 - 20, 76, 40, 10); c.fillStyle = '#fff'; c.fillRect(S / 2 - 6, 76, 12, 10); }
    else if (shape === 2) drawStraight(false, 0, S);
    else if (shape === 3) drawCorner(0);
    else if (shape === 4) { drawStraight(false, 0, S); drawCorner(0); drawCorner(1); }
    else { drawStraight(false, 0, S); drawStraight(true, 0, S); }
  } else {
    const sw = type === 1 ? 26 : 13;
    c.fillStyle = '#c9c5bb'; c.fillRect(0, 0, S, S);
    c.fillStyle = 'rgba(0,0,0,0.05)';
    for (let k = 0; k < S; k += 16) { c.fillRect(k, 0, 1, S); c.fillRect(0, k, S, 1); }
    const asph = type === 1 ? '#4e5156' : '#45484d';
    c.fillStyle = asph;
    const lo = plain ? 0 : sw, hi = plain ? S : S - sw;
    if (plain) c.fillRect(0, sw, S, S - 2 * sw);
    else {
      c.fillRect(sw, sw, S - 2 * sw, S - 2 * sw);
      if (has('N')) c.fillRect(sw, 0, S - 2 * sw, sw);
      if (has('S')) c.fillRect(sw, S - sw, S - 2 * sw, sw);
      if (has('E')) c.fillRect(S - sw, sw, sw, S - 2 * sw);
      if (has('W')) c.fillRect(0, sw, sw, S - 2 * sw);
    }
    // Asphaltrauschen
    for (let k = 0; k < 220; k++) { c.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.05) + ')'; c.fillRect(sw + Math.random() * (S - 2 * sw), Math.random() * S, 2, 2); }
    if (!plain) for (let k = 0; k < 200; k++) { c.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.05) + ')'; c.fillRect(Math.random() * S, sw + Math.random() * (S - 2 * sw), 2, 2); }
    // Bordsteine
    c.fillStyle = '#9c988f';
    if (!plain) {
      if (!has('N')) c.fillRect(sw, sw - 2, S - 2 * sw, 2);
      if (!has('S')) c.fillRect(sw, S - sw, S - 2 * sw, 2);
      if (!has('E')) c.fillRect(S - sw, sw, 2, S - 2 * sw);
      if (!has('W')) c.fillRect(sw - 2, sw, 2, S - 2 * sw);
      if (has('N')) { c.fillRect(sw - 2, 0, 2, sw); c.fillRect(S - sw, 0, 2, sw); }
      if (has('S')) { c.fillRect(sw - 2, S - sw, 2, sw); c.fillRect(S - sw, S - sw, 2, sw); }
      if (has('E')) { c.fillRect(S - sw, sw - 2, sw, 2); c.fillRect(S - sw, S - sw, sw, 2); }
      if (has('W')) { c.fillRect(0, sw - 2, sw, 2); c.fillRect(0, S - sw, sw, 2); }
    } else { c.fillRect(0, sw - 2, S, 2); c.fillRect(0, S - sw, S, 2); }
    // Markierungen
    c.fillStyle = '#f2f2f2';
    const dashV = (x, from, to) => { for (let y = from; y < to; y += 16) c.fillRect(x - 1, y + 3, 2, 8); };
    if (plain) { // horizontale Autobahn
      c.fillRect(0, S / 2 - 3, S, 2); c.fillRect(0, S / 2 + 1, S, 2);
      for (let x = 0; x < S; x += 16) { c.fillRect(x + 3, S / 2 - 26, 8, 2); c.fillRect(x + 3, S / 2 + 24, 8, 2); }
    } else if (shape === 2 || shape === 1 || shape === 0) {
      const to = shape === 1 ? S / 2 : S, from = shape === 0 ? S : 0;
      if (type === 1) dashV(S / 2, from, to);
      else { c.fillRect(S / 2 - 3, from, 2, to - from); c.fillRect(S / 2 + 1, from, 2, to - from); dashV(S / 2 - 25, from, to); dashV(S / 2 + 25, from, to); }
      if (shape === 1) { c.fillStyle = asph; c.beginPath(); c.arc(S / 2, S - sw, S / 2 - sw, 0, Math.PI); c.fill(); }
    } else if (shape === 3) {
      c.strokeStyle = '#f2f2f2'; c.lineWidth = 2; c.setLineDash([8, 8]);
      c.beginPath(); c.arc(S, 0, S / 2, Math.PI / 2, Math.PI); c.stroke(); c.setLineDash([]);
    } else {
      // Zebrastreifen an Kreuzungen
      for (const k of con) {
        if (k === 'N') for (let x = sw + 4; x < S - sw - 4; x += 9) c.fillRect(x, 3, 5, 14);
        if (k === 'S') for (let x = sw + 4; x < S - sw - 4; x += 9) c.fillRect(x, S - 17, 5, 14);
        if (k === 'E') for (let y = sw + 4; y < S - sw - 4; y += 9) c.fillRect(S - 17, y, 14, 5);
        if (k === 'W') for (let y = sw + 4; y < S - sw - 4; y += 9) c.fillRect(3, y, 14, 5);
      }
    }
    void lo; void hi;
  }
  t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  ROADTEX.set(key, t);
  return t;
}
// Form & Drehung aus Nachbarmaske (Bits: N1 O2 S4 W8)
const SHAPE_OF = [];
(function () {
  for (let m = 0; m < 16; m++) {
    const n = !!(m & 1), e = !!(m & 2), s = !!(m & 4), w = !!(m & 8), c = n + e + s + w;
    let shape = 0, rot = 0;
    if (c === 0) { shape = 0; rot = 0; }
    else if (c === 1) { shape = 1; rot = n ? 0 : e ? 1 : s ? 2 : 3; }
    else if (c === 2) {
      if (n && s) { shape = 2; rot = 0; } else if (e && w) { shape = 2; rot = 1; }
      else { shape = 3; rot = (n && e) ? 0 : (e && s) ? 1 : (s && w) ? 2 : 3; }
    } else if (c === 3) { shape = 4; rot = !w ? 0 : !n ? 1 : !e ? 2 : 3; }
    else { shape = 5; rot = 0; }
    SHAPE_OF[m] = [shape, rot];
  }
})();
function maskOf(arr, i) {
  const x = i % W, y = (i / W) | 0;
  let m = 0;
  if (y > 0 && arr[i - W]) m |= 1;
  if (x < W - 1 && arr[i + 1]) m |= 2;
  if (y < H - 1 && arr[i + W]) m |= 4;
  if (x > 0 && arr[i - 1]) m |= 8;
  // Rand mit Außenanschluss (Autobahn)
  if (arr === T.road && i === G.entry) m |= 8;
  return m;
}
const _flatGeo = (() => { let g = null; return () => { if (!g) { g = new THREE.PlaneGeometry(TS, TS); g.rotateX(-Math.PI / 2); } return g; }; })();
function roadPool(type, shape) {
  return pool('road:' + type + ':' + shape, () => {
    const tex = roadTex(type, shape);
    const mat = type >= 3 ? new THREE.MeshLambertMaterial({ map: tex, transparent: false, alphaTest: 0.5 }) : new THREE.MeshLambertMaterial({ map: tex });
    if (type >= 3) { mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2; }
    else { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1; }
    return new IPool(_flatGeo(), mat, { recv: true, cap: 64, order: 3 });
  });
}
function rebuildRoads() {
  for (const [k, p] of R3.pools) if (k.startsWith('road:')) p.clear();
  for (const k of ['m:bridge:b', 'm:lamp:b', 'm:lamphead:w']) { const p = R3.pools.get(k); if (p) p.clear(); }
  const bridge = modelPool('bridge', 'b'), lamp = modelPool('lamp', 'b'), lh = modelPool('lamphead', 'w', { light: true });
  for (let i = 0; i < NT; i++) {
    const rd = T.road[i], rl = T.rail[i];
    if (!rd && !rl) continue;
    const x = i % W, y = (i / W) | 0, wx = cw(x), wz = cw(y);
    if (rd) {
      const [shape, rot] = SHAPE_OF[maskOf(T.road, i)];
      _p3.set(wx, 0.1, wz); _q.setFromAxisAngle(_up, -rot * Math.PI / 2); _m4.compose(_p3, _q, _s3);
      roadPool(rd, shape).add(_m4, null, null);
      if (((x * 7 + y * 13) % 3 === 0) && !rl && T.terrain[i] !== 1) {
        _p3.set(wx + 3.5, 0.1, wz + 3.5); _q.setFromAxisAngle(_up, -Math.PI / 4); _m4.compose(_p3, _q, _s3);
        lamp.add(_m4, null, null); lh.add(_m4, null, null);
      }
    }
    if (rl) {
      const [shape, rot] = SHAPE_OF[maskOf(T.rail, i)];
      _p3.set(wx, rd ? 0.14 : 0.12, wz); _q.setFromAxisAngle(_up, -rot * Math.PI / 2); _m4.compose(_p3, _q, _s3);
      roadPool(rd ? 4 : 3, shape).add(_m4, null, null);
    }
    if (T.terrain[i] === 1) { _p3.set(wx, 0.08, wz); _q.identity(); _m4.compose(_p3, _q, _s3); bridge.add(_m4, null, null); }
  }
  rebuildPowerLines();
}
function rebuildPowerLines() {
  const p = modelPool('pole', 'b');
  p.clear();
  for (let i = 0; i < NT; i++) {
    if (!T.pline[i]) continue;
    const x = i % W, y = (i / W) | 0;
    const m = maskOf(T.pline, i);
    const ang = (m & 2 || m & 8) && !(m & 1 || m & 4) ? 0 : Math.PI / 2;
    _p3.set(cw(x), 0, cw(y)); _q.setFromAxisAngle(_up, ang); _m4.compose(_p3, _q, _s3);
    p.add(_m4, null, null);
  }
  // Leitungen
  if (GROUND.wires) { R3.scene.remove(GROUND.wires); GROUND.wires.geometry.dispose(); GROUND.wires = null; }
  const pts = [];
  for (let i = 0; i < NT; i++) {
    if (!T.pline[i]) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny) || !T.pline[ny * W + nx]) continue;
      for (const off of [-0.9, 0.9]) {
        const ox = dy ? off : 0, oz = dx ? off : 0;
        pts.push(cw(x) + ox, 8.4, cw(y) + oz, cw(nx) + ox, 8.4, cw(ny) + oz);
      }
    }
  }
  if (pts.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    GROUND.wires = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x333333 }));
    R3.scene.add(GROUND.wires);
  }
}

// ---- Bäume ----
function rebuildTrees() {
  const ps = [modelPool('tree0', 'b'), modelPool('tree1', 'b'), modelPool('tree2', 'b')];
  for (const p of ps) p.clear();
  const tint = new THREE.Color();
  const put = (x, z, h, k) => {
    const s = 0.75 + hash2(k, 3, 9) * 0.6;
    _p3.set(x, 0, z); _q.setFromAxisAngle(_up, hash2(k, 5, 2) * 6.28); _s3.set(s, s * (0.9 + hash2(k, 1, 1) * 0.3), s); _m4.compose(_p3, _q, _s3);
    const v = 0.85 + hash2(k, 7, 3) * 0.25; tint.setRGB(v, v * (0.95 + hash2(k, 2, 8) * 0.1), v);
    ps[Math.floor(h * 3) % 3].add(_m4, tint, null);
  };
  for (let i = 0; i < NT; i++) {
    const n = T.tree[i];
    if (!n) continue;
    const x = i % W, y = (i / W) | 0;
    for (let k = 0; k < n; k++) {
      const h1 = hash2(i, k, 11), h2 = hash2(i, k, 23), h3 = hash2(i, k, 37);
      put(x * TS + 1.4 + h1 * 5.2, y * TS + 1.4 + h2 * 5.2, h3, i * 4 + k);
    }
  }
  // Waldgürtel außerhalb der Karte
  const r = makeRng(G.seed + 99);
  for (let k = 0; k < 1400; k++) {
    const side = Math.floor(r() * 4), t = r() * (side % 2 ? H + 24 : W + 24) - 12, d = 1 + r() * 22;
    let x, y;
    if (side === 0) { x = t; y = -d; } else if (side === 1) { x = W + d; y = t; } else if (side === 2) { x = t; y = H + d; } else { x = -d; y = t; }
    if (G.entry >= 0 && side === 3 && Math.abs(y - tY(G.entry) - 0.5) < 2.2) continue;
    if (fbm(x * 0.1, y * 0.1, G.seed + 3) < 0.38) continue;
    put(x * TS, y * TS, r(), 50000 + k);
  }
  _s3.set(1, 1, 1);
}

// ---- Wolken ----
const CLOUDS = { pool: null, list: [] };
function buildClouds() {
  if (!MODEL_FN.cloud) MODEL_FN.cloud = (g) => { g.ico(0, 0, 0, 14, 0xffffff, 1, 0.55); g.ico(13, -2, 3, 10, 0xffffff, 1, 0.6); g.ico(-12, -3, -2, 11, 0xffffff, 1, 0.55); g.ico(3, 4, -6, 9, 0xffffff, 1, 0.7); };
  CLOUDS.pool = CLOUDS.pool || pool('clouds', () => new IPool(getModel('cloud').body, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.92, fog: false }), { cap: 32 }));
  CLOUDS.list = [];
  const r = makeRng(G.seed + 5);
  for (let k = 0; k < 18; k++) CLOUDS.list.push({ x: r() * (W * TS + 1200) - 600, z: r() * (H * TS + 1200) - 600, y: 160 + r() * 80, s: 0.7 + r() * 0.9 });
}
function updateClouds(dt) {
  const p = CLOUDS.pool;
  if (!p) return;
  p.begin();
  const wind = (G.weather ? G.weather.wind : 0.5) * 6 + 2;
  const span = W * TS + 1200;
  for (const c of CLOUDS.list) {
    c.x += dt * wind;
    if (c.x > W * TS + 600) c.x -= span;
    _p3.set(c.x, c.y, c.z); _q.identity(); _s3.set(c.s, c.s, c.s); _m4.compose(_p3, _q, _s3);
    p.put(_m4, null);
  }
  _s3.set(1, 1, 1);
  p.end();
}

// ---- Partikel ----
const PART = {
  sys: [],
  init() {
    this.fire = this.make(1400, THREE.AdditiveBlending);
    this.smoke = this.make(1400, THREE.NormalBlending);
    this.updateScale();
  },
  make(max, blending) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('col', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 500 } }, transparent: true, depthWrite: false, blending,
      vertexShader: 'attribute float size; attribute vec4 col; varying vec4 vCol; uniform float scale; void main(){ vCol = col; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec4 vCol; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vCol.rgb, vCol.a * (1.0 - r)); }',
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; pts.renderOrder = 20;
    R3.scene.add(pts);
    const s = { max, geo, pos, col, size, pts, mat, n: 0, vel: new Float32Array(max * 3), life: new Float32Array(max), ml: new Float32Array(max),
      s0: new Float32Array(max), s1: new Float32Array(max), c0: new Float32Array(max * 4), c1: new Float32Array(max * 4), grav: new Float32Array(max), alive: 0 };
    this.sys.push(s);
    return s;
  },
  updateScale() {
    const h = R3.renderer ? R3.renderer.domElement.height : innerHeight;
    for (const s of this.sys) s.mat.uniforms.scale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(R3.camera.fov) / 2));
  },
  emit(s, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, grav = 0) {
    const i = s.n; s.n = (s.n + 1) % s.max;
    s.pos[i * 3] = x; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z;
    s.vel[i * 3] = vx; s.vel[i * 3 + 1] = vy; s.vel[i * 3 + 2] = vz;
    s.life[i] = life; s.ml[i] = life; s.s0[i] = s0; s.s1[i] = s1; s.grav[i] = grav;
    for (let k = 0; k < 4; k++) { s.c0[i * 4 + k] = c0[k]; s.c1[i * 4 + k] = c1[k]; }
  },
  update(dt) {
    for (const s of this.sys) {
      let any = false;
      for (let i = 0; i < s.max; i++) {
        if (s.life[i] <= 0) { if (s.size[i] !== 0) { s.size[i] = 0; any = true; } continue; }
        any = true;
        s.life[i] -= dt;
        const t = 1 - Math.max(0, s.life[i]) / s.ml[i];
        s.vel[i * 3 + 1] -= s.grav[i] * dt;
        s.pos[i * 3] += s.vel[i * 3] * dt; s.pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt; s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
        if (s.grav[i] > 0 && s.pos[i * 3 + 1] < 0.1) { s.life[i] = 0; s.size[i] = 0; continue; }
        s.size[i] = s.life[i] <= 0 ? 0 : lerp(s.s0[i], s.s1[i], t);
        for (let k = 0; k < 4; k++) s.col[i * 4 + k] = lerp(s.c0[i * 4 + k], s.c1[i * 4 + k], t);
      }
      if (any) {
        s.geo.attributes.position.needsUpdate = true; s.geo.attributes.col.needsUpdate = true; s.geo.attributes.size.needsUpdate = true;
      }
    }
  },
  clear() { for (const s of this.sys) { s.life.fill(0); s.size.fill(0); s.geo.attributes.size.needsUpdate = true; } },
};
const FIRE_C0 = [1.0, 0.75, 0.25, 0.95], FIRE_C1 = [0.9, 0.2, 0.05, 0.0];
const SMOKE_C0 = [0.25, 0.24, 0.23, 0.55], SMOKE_C1 = [0.35, 0.35, 0.35, 0.0];
const STEAM_C0 = [0.95, 0.95, 0.95, 0.5], STEAM_C1 = [1, 1, 1, 0.0];
const WATER_C0 = [0.75, 0.9, 1.0, 0.85], WATER_C1 = [0.85, 0.95, 1.0, 0.0];

// ---- Symbole (Billboards) ----
const ICON_LIST = ['⚡', '💧', '🔥', '🚨', '🗑️', '🤒', '🏚️', '🚽', '😡', '⭐', '📍', '🛒', '❗', '🍞', '🚑', '🏠'];
const ICON = {}; ICON_LIST.forEach((e, i) => ICON[e] = i);
const ICONS = {
  max: 2048, n: 0,
  init() {
    const cols = 4, cell = 64, cv = document.createElement('canvas'); cv.width = cv.height = cols * cell;
    const c = cv.getContext('2d');
    c.textAlign = 'center'; c.textBaseline = 'middle';
    ICON_LIST.forEach((e, i) => {
      const x = (i % cols) * cell + cell / 2, y = Math.floor(i / cols) * cell + cell / 2;
      c.fillStyle = (e === '📍' || e === '⭐') ? 'rgba(255,255,255,0.95)' : (e === '🔥' || e === '🚨' || e === '❗' ? 'rgba(220,40,40,0.95)' : 'rgba(255,255,255,0.95)');
      c.beginPath(); c.arc(x, y, 28, 0, Math.PI * 2); c.fill();
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.stroke();
      c.font = '34px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      c.fillStyle = '#000'; c.fillText(e, x, y + 2);
    });
    const tex = new THREE.CanvasTexture(cv);
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    this.off = new Float32Array(this.max * 3); this.ic = new Float32Array(this.max); this.sc = new Float32Array(this.max);
    geo.setAttribute('ioff', new THREE.InstancedBufferAttribute(this.off, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('iicon', new THREE.InstancedBufferAttribute(this.ic, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('iscale', new THREE.InstancedBufferAttribute(this.sc, 1).setUsage(THREE.DynamicDrawUsage));
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, cols: { value: cols }, bob: { value: 0 } }, transparent: true, depthWrite: false, depthTest: true,
      vertexShader: 'attribute vec3 ioff; attribute float iicon; attribute float iscale; varying vec2 vUv; uniform float cols; uniform float bob; void main(){ vec4 mv = modelViewMatrix * vec4(ioff + vec3(0.0, sin(bob + ioff.x * 0.1) * 0.4, 0.0), 1.0); float k = clamp(-mv.z * 0.024, 0.8, 11.0); mv.xy += position.xy * iscale * k; gl_Position = projectionMatrix * mv; float c = mod(iicon, cols); float r = floor(iicon / cols); vUv = vec2((uv.x + c) / cols, (uv.y + (cols - 1.0 - r)) / cols); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.1) discard; gl_FragColor = t; }',
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 30;
    this.geo = geo; this.mat = mat;
    R3.scene.add(this.mesh);
  },
  begin() { this.n = 0; },
  add(x, y, z, icon, scale = 1.6) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.off[i * 3] = x; this.off[i * 3 + 1] = y; this.off[i * 3 + 2] = z; this.ic[i] = icon; this.sc[i] = scale;
  },
  end() {
    this.geo.instanceCount = this.n;
    for (const k of ['ioff', 'iicon', 'iscale']) this.geo.attributes[k].needsUpdate = true;
  },
};

// ---- Tag/Nacht & Wetter ----
const _skyTop = new THREE.Color(), _skyMid = new THREE.Color(), _sunC = new THREE.Color();
const SKY = {
  day: [new THREE.Color(0x3d8be0), new THREE.Color(0xcfe6f7)],
  dusk: [new THREE.Color(0x3b4f8a), new THREE.Color(0xf5a66b)],
  night: [new THREE.Color(0x070d22), new THREE.Color(0x1c2846)],
  rain: [new THREE.Color(0x6f7d8c), new THREE.Color(0xaab4bd)],
};
function updateEnvironment(minute, rain) {
  const t = minute / 1440;
  const ang = (t - 0.25) * Math.PI * 2;
  const elev = Math.sin(ang);
  const day = clamp((elev + 0.1) / 0.35, 0, 1);
  const dusk = clamp(1 - Math.abs(elev) / 0.3, 0, 1) * (elev > -0.25 ? 1 : 0);
  R3.day = day; R3.night = 1 - smoothstep(0.15, 0.55, day);
  // Himmelsfarben
  _skyTop.copy(SKY.night[0]).lerp(SKY.day[0], day); _skyMid.copy(SKY.night[1]).lerp(SKY.day[1], day);
  _skyTop.lerp(SKY.dusk[0], dusk * 0.5); _skyMid.lerp(SKY.dusk[1], dusk * 0.65);
  if (rain > 0) { _skyTop.lerp(SKY.rain[0], rain * 0.7 * Math.max(0.3, day)); _skyMid.lerp(SKY.rain[1], rain * 0.7 * Math.max(0.3, day)); }
  const u = R3.sky.material.uniforms;
  u.top.value.copy(_skyTop); u.mid.value.copy(_skyMid); u.bot.value.copy(_skyMid).multiplyScalar(0.8);
  R3.fog.color.copy(_skyMid);
  // Sonne / Mond
  const sx = Math.cos(ang), sy = Math.sin(ang);
  const sunUp = sy > -0.05;
  const dir = sunUp ? _p3.set(sx * 0.75, Math.max(0.12, sy), 0.45).normalize() : _p3.set(-sx * 0.6, Math.max(0.25, -sy), -0.4).normalize();
  u.sunDir.value.copy(dir);
  u.sunAmt.value = sunUp ? (1 - rain * 0.9) : 0.15 * (1 - rain);
  _sunC.setHex(0xfff2dc).lerp(new THREE.Color(0xffa65a), dusk * 0.8);
  u.sunCol.value.copy(sunUp ? _sunC : new THREE.Color(0xc8d4ff));
  R3.sun.color.copy(sunUp ? _sunC : new THREE.Color(0x8fa8ff));
  R3.sun.intensity = sunUp ? (0.25 + 0.65 * day) * (1 - rain * 0.55) : 0.22;
  R3.hemi.intensity = 0.3 + 0.36 * day;
  R3.hemi.color.copy(_skyMid).lerp(new THREE.Color(0xffffff), 0.3);
  R3.amb.intensity = 0.1 + 0.05 * (1 - day);
  R3.sun.userData.dir = dir.clone();
  R3.stars.material.opacity = clamp(1 - day * 2.5, 0, 1) * (1 - rain);
  const nm = R3.night;
  R3.mats.win.uniforms.night.value = nm; R3.mats.light.uniforms.night.value = nm;
}
function placeSunShadow(cx, cz, size) {
  const sun = R3.sun, d = sun.userData.dir || _up;
  sun.position.set(cx + d.x * 400, d.y * 400, cz + d.z * 400);
  sun.target.position.set(cx, 0, cz);
  sun.target.updateMatrixWorld();
  const cam = sun.shadow.camera;
  if (Math.abs(R3.shadowSize - size) > 1) {
    R3.shadowSize = size;
    cam.left = -size; cam.right = size; cam.top = size; cam.bottom = -size;
    cam.updateProjectionMatrix();
  }
}
