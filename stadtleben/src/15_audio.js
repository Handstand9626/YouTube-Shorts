// ===== Klänge (synthetisch per WebAudio) =====
const SND = {
  ctx: null, on: true, master: null, noiseBuf: null, eng: null, hose: null, rainN: null, sirenO: null, lastPlay: {},
  init() { this.on = loadSetting('sound', true); },
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { }); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.on ? 0.45 : 0; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.5, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (_) { this.ctx = null; }
  },
  setOn(v) { this.on = v; saveSetting('sound', v); if (this.master) this.master.gain.value = v ? 0.45 : 0; },
  tone(f, dur, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
    const c = this.ctx; if (!c || !this.on) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol = 0.2, freq = 1000, delay = 0, q = 0.8) {
    const c = this.ctx; if (!c || !this.on || !this.noiseBuf) return;
    const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  },
  play(name) {
    if (!this.ctx || !this.on) return;
    const n = performance.now();
    if (this.lastPlay[name] && n - this.lastPlay[name] < 60) return;
    this.lastPlay[name] = n;
    switch (name) {
      case 'click': this.tone(880, 0.04, 'square', 0.03); break;
      case 'build': this.noise(0.14, 0.25, 700); this.tone(160, 0.12, 'sine', 0.18, -40); break;
      case 'bulldoze': this.noise(0.4, 0.3, 400, 0, 0.5); this.tone(90, 0.3, 'sawtooth', 0.06, -30); break;
      case 'zone': this.tone(520, 0.06, 'triangle', 0.08); this.tone(780, 0.07, 'triangle', 0.08, 0, 0.05); break;
      case 'cash': this.tone(1320, 0.08, 'triangle', 0.12); this.tone(1760, 0.14, 'triangle', 0.12, 0, 0.07); break;
      case 'error': this.tone(200, 0.16, 'square', 0.06, -60); break;
      case 'alarm': for (let k = 0; k < 3; k++) { this.tone(740, 0.18, 'sawtooth', 0.05, 0, k * 0.36); this.tone(980, 0.18, 'sawtooth', 0.05, 0, k * 0.36 + 0.18); } break;
      case 'fanfare': [523, 659, 784, 1046].forEach((f, k) => this.tone(f, 0.22, 'triangle', 0.12, 0, k * 0.1)); break;
      case 'door': this.noise(0.08, 0.2, 1800); this.tone(260, 0.07, 'sine', 0.1, -60, 0.03); break;
      case 'eat': this.noise(0.05, 0.2, 2500); this.noise(0.05, 0.2, 2200, 0.12); break;
      case 'ding': this.tone(1180, 0.3, 'sine', 0.1); break;
      case 'plant': this.noise(0.15, 0.2, 500); this.tone(660, 0.1, 'sine', 0.08, 200, 0.1); break;
      case 'water': this.noise(0.35, 0.18, 3000, 0, 0.4); break;
      case 'bump': this.noise(0.12, 0.35, 250, 0, 0.6); break;
    }
  },
  engine(on) {
    const c = this.ctx; if (!c) return;
    if (on && !this.eng) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = 55; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = this.on ? 0.05 : 0;
      o.connect(f); f.connect(g); g.connect(this.master); o.start();
      this.eng = { o, g };
    } else if (!on && this.eng) { try { this.eng.o.stop(); } catch (_) { } this.eng = null; }
  },
  engineSpeed(f) { if (this.eng) this.eng.o.frequency.value = 50 + f * 120; },
  loopNoise(freq, vol) {
    const c = this.ctx; if (!c || !this.noiseBuf) return null;
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = freq; fl.Q.value = 0.5; g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start();
    return { s, g };
  },
  water(on) { if (on && !this.hose) this.hose = this.loopNoise(2600, 0.12); else if (!on && this.hose) { try { this.hose.s.stop(); } catch (_) { } this.hose = null; } },
  rain(level) {
    if (!this.ctx) return;
    if (level > 0.15 && !this.rainN) this.rainN = this.loopNoise(5000, 0.0);
    if (this.rainN) { this.rainN.g.gain.value = this.on ? level * 0.06 : 0; if (level <= 0.15) { try { this.rainN.s.stop(); } catch (_) { } this.rainN = null; } }
  },
  siren(on) {
    const c = this.ctx; if (!c) return;
    if (on && !this.sirenO) {
      const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
      o.type = 'triangle'; o.frequency.value = 800; l.frequency.value = 1.2; lg.gain.value = 180; l.connect(lg); lg.connect(o.frequency);
      g.gain.value = this.on ? 0.035 : 0; o.connect(g); g.connect(this.master); o.start(); l.start();
      this.sirenO = { o, l };
    } else if (!on && this.sirenO) { try { this.sirenO.o.stop(); this.sirenO.l.stop(); } catch (_) { } this.sirenO = null; }
  },
};
