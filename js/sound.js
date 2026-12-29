// All sound is synthesised on the spot: knuckles, breath, feet, the crowd, the weather and the music from somebody's car.
import { rng, clamp, sat, mix } from './math.js';
import { thwack } from './thwack.js';
import { clank } from './clank.js';

export class Sound {
  constructor() { this.place = 'garage'; this.on = true; this.ready = false; this.heat = 0; this.level = 0; }

  start() {
    if (this.ready) { this.c.resume && this.c.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.c = new AC(); } catch { return; }
    const c = this.c, r = rng(9);
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 5; this.out.attack.value = .006; this.out.release.value = .14; this.punch = c.createGain(); this.punch.gain.value = 1.15; this.punch.connect(this.out); this.bed = c.createGain(); this.bed.connect(this.out);
    this.vol = c.createGain(); this.vol.gain.value = this.lv ?? (this.on ? .9 : 0); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = .3; this.lp.frequency.value = this.air = Math.min(20000, c.sampleRate / 2 - 200); this.out.connect(this.lp).connect(this.vol).connect(c.destination);
    this.room = c.createConvolver(); this.back = c.createGain(); this.room.connect(this.back).connect(this.out); this.walls();
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
    this.brown = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); { const d = this.brown.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = (b + .02 * (r() * 2 - 1)) / 1.02; d[i] = b * 3.5; } for (let i = 0; i < 2000; i++) { const t = i / 2000; d[d.length - 2000 + i] = d[d.length - 2000 + i] * (1 - t) + d[i] * t; } }
    this.bank(); this.ready = true; this.carOn(); this.crowd(); this.weather(); this.next = c.currentTime + .1; this.step = 0;
    this.timer = setInterval(() => this.beat(), 60);
  }

  // how each place answers: seconds of echo, how bright, how fast it dies, first bounces [how many, how far apart, how strong], how much of it is heard
  walls() {
    const [len, hi, lo, pw, [n, gap, k0], wet] = { garage: [2.3, .72, .12, 3.1, [9, .013, .85], .55], factory: [2.7, .80, .20, 2.7, [7, .019, .70], .50], alley: [.95, .62, .20, 4.4, [5, .021, .62], .34], roof: [.40, .50, .20, 5, [2, .048, .30], .15], hanok: [.50, .34, .14, 5, [3, .034, .28], .16], beach: [.34, .34, .15, 6, [1, .060, .14], .07], pool: [3.1, .84, .22, 2.5, [10, .012, .92], .60], port: [.85, .70, .22, 4.2, [5, .034, .58], .28], scrap: [.55, .46, .18, 4.8, [4, .029, .36], .18] }[this.place] || [.6, .5, .2, 4, [3, .03, .4], .2];
    const c = this.c, r = rng(9), L = c.sampleRate * len | 0, ir = c.createBuffer(2, L, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L; lp += (r() * 2 - 1 - lp) * mix(hi, lo, t); d[i] = lp * Math.pow(1 - t, pw) * (i < 90 ? 0 : 1); } for (let j = 0; j < n; j++) d[Math.round(c.sampleRate * (.011 + gap * j + gap * .7 * r()))] += (r() < .5 ? -1 : 1) * k0 * Math.pow(.80, j); }
    this.room.buffer = ir; this.back.gain.setTargetAtTime(wet, c.currentTime, .05);
  }
  setPlace(p) { this.place = p; if (!this.ready) return; this.walls(); this.step = 0; this.carOn(); this.weather(); }
  // what is heard when nobody makes a noise: rain, wind over a roof, a draught through broken panes
  weather() {
    const c = this.c; if (this.sky) { const o = this.sky; o.g.gain.setTargetAtTime(0, c.currentTime, .15); setTimeout(() => { o.all.forEach(x => x.stop && x.stop()); o.g.disconnect(); }, 900); this.sky = null; } if (this.place === 'garage') return;
    const g = c.createGain(), all = [], bed = (buf, rate, chain, k, sway) => { const q = c.createBufferSource(); q.buffer = buf; q.loop = true; q.playbackRate.value = rate; let n = q; for (const [type, f, Q] of chain) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; n.connect(b); n = b; } const e = c.createGain(); e.gain.value = k; n.connect(e).connect(g); q.start(0, Math.random()); all.push(q); if (sway) { const l = c.createOscillator(), m = c.createGain(); l.frequency.value = sway; m.gain.value = k * .55; l.connect(m).connect(e.gain); l.start(); all.push(l); } };
    if (this.place === 'alley') { bed(this.noise, 1, [['highpass', 1100, .5], ['lowpass', 6800, .5]], .050, .13); bed(this.noise, .62, [['bandpass', 520, .5]], .060, .09); bed(this.brown, 1, [['lowpass', 260, .5]], .10); }
    else if (this.place === 'roof') { bed(this.brown, 1, [['lowpass', 170, .6]], .30, .05); bed(this.noise, .5, [['bandpass', 330, .9]], .050, .11); bed(this.noise, .8, [['bandpass', 900, 1.6]], .012, .17); }
    else if (this.place === 'hanok') { bed(this.brown, 1, [['lowpass', 210, .6]], .15, .05); bed(this.noise, .45, [['bandpass', 420, 1.1]], .022, .07); }
    else if (this.place === 'beach') { bed(this.noise, .55, [['lowpass', 820, .4]], .085, .085); bed(this.noise, .8, [['bandpass', 1900, .5]], .026, .118); bed(this.brown, 1, [['lowpass', 180, .6]], .16, .04); }
    else if (this.place === 'port') { bed(this.brown, 1, [['lowpass', 150, .7]], .26, .045); bed(this.noise, .5, [['lowpass', 620, .5]], .030, .10); bed(this.noise, .45, [['bandpass', 240, 2.2]], .030, .06); }
    else if (this.place === 'scrap') { bed(this.brown, 1, [['lowpass', 200, .6]], .14, .05); bed(this.noise, 1, [['bandpass', 1700, .7]], .010, .9); bed(this.noise, .5, [['bandpass', 380, .9]], .020, .08); }
    else if (this.place === 'pool') { bed(this.brown, 1, [['bandpass', 130, .8]], .12, .05); bed(this.noise, .4, [['bandpass', 900, 5]], .006, .05); }
    else { bed(this.brown, 1, [['bandpass', 240, .8]], .13, .08); bed(this.noise, .6, [['bandpass', 640, 3]], .012, .06); }
    g.gain.value = 0; g.connect(this.bed); g.gain.setTargetAtTime(1, c.currentTime, .4); this.sky = { g, all };
  }
  // music from the open boot of a car: everything goes through its poor speakers and the length of the hall
  carOn() {
    const c = this.c; if (!this.car) { this.car = c.createGain(); this.car.gain.value = .9; this.muf = c.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.frequency.value = 620; this.muf.Q.value = .8; const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = 110; b.Q.value = 1.1; b.gain.value = 5; const w = c.createGain(); w.gain.value = .35; this.car.connect(this.muf).connect(b); b.connect(this.bed); b.connect(w).connect(this.room);
      this.hum = c.createGain(); this.hum.gain.value = 0; for (const [f, g] of [[120, .5], [240, .3], [360, .16]]) { const o = c.createOscillator(), h = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; h.gain.value = g; o.connect(h).connect(this.hum); o.start(); } const l = c.createBiquadFilter(); l.type = 'bandpass'; l.frequency.value = 700; l.Q.value = .5; this.hum.connect(l).connect(this.out); }
    this.hum.gain.value = this.place === 'garage' ? .012 : this.place === 'pool' ? .008 : 0;
  }
  // a barrel drum: skin, and the stick on its wooden rim
  drum(t, k) { const c = this.c; for (const [f, d, g] of [[78, .42, .62], [121, .20, .26]]) { const o = c.createOscillator(), e = this.env(t, .003, d, g * k); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + .06); o.connect(e).connect(this.car); o.start(t); o.stop(t + d + .1); } this.tss(t, .03, 420, .8, .22 * k, 'bandpass'); }
  stick(t, k) { this.tss(t, .035, 1750, 2.4, .42 * k, 'bandpass'); this.tss(t, .012, 4200, 1, .16 * k, 'bandpass'); }
  hit808(t, f, d, g) { const c = this.c, o = c.createOscillator(), e = this.env(t, .004, d, g), w = c.createWaveShaper(); if (!this.sat8) { this.sat8 = new Float32Array(257); for (let i = 0; i < 257; i++) this.sat8[i] = Math.tanh((i / 128 - 1) * 2.4); } w.curve = this.sat8; o.type = 'sine'; o.frequency.setValueAtTime(f * 2.6, t); o.frequency.exponentialRampToValueAtTime(f, t + .055); o.connect(w).connect(e).connect(this.car); o.start(t); o.stop(t + d + .1); }
  tss(t, d, f, q, g, type = 'highpass') { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), e = this.env(t, .001, d, g); s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(e).connect(this.car); s.start(t, Math.random() * 1.5, d + .05); }
  horn(t, d, g = .16) { for (const f of [392, 494]) { const c = this.c, o = c.createOscillator(), b = c.createBiquadFilter(), e = c.createGain(), w = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; b.type = 'bandpass'; b.frequency.value = 900; b.Q.value = .8; e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(g, t + .012); e.gain.setValueAtTime(g, t + d); e.gain.linearRampToValueAtTime(.0001, t + d + .04); w.gain.value = .6; o.connect(b).connect(e); e.connect(this.out); e.connect(w).connect(this.room); o.start(t); o.stop(t + d + .1); } }
  count() { if (!this.ready) return; this.tick(); const t = this.c.currentTime; for (let i = 0; i < 5; i++) this.hiss(t + Math.random() * .03, .05, 'bandpass', 1100 + 700 * Math.random(), 900, 1.4, .16, .7); this.tone(t, .22, 92, 44, .5, 'sine', .4); }

  loud(v) { this.lv = v; this.on = v > 0; if (this.ready) this.vol.gain.setTargetAtTime(v, this.c.currentTime, .05); }
  // paper: a strip torn off, and a page turned
  rip() { if (!this.ready) return; const t = this.c.currentTime; for (let i = 0; i < 15; i++) this.hiss(t + i * .021 + Math.random() * .012, .028, 'bandpass', 2300 + 2400 * Math.random(), 3600, 1.1, .13 + .14 * Math.random(), .12); this.hiss(t, .34, 'highpass', 1800, 5200, .5, .05, .1, .02); }
  page() { if (!this.ready) return; const t = this.c.currentTime; for (let i = 0; i < 5; i++) this.hiss(t + i * .02 + Math.random() * .01, .03, 'bandpass', 1900 + 1500 * Math.random(), 2600, 1, .10, .1); this.hiss(t + .07, .26, 'bandpass', 700, 2300, .7, .12, .15, .07); }

  env(t, a, d, g) { const n = this.c.createGain(); n.gain.setValueAtTime(.0001, t); n.gain.linearRampToValueAtTime(g, t + a); n.gain.exponentialRampToValueAtTime(.0001, t + a + d); return n; }
  hiss(t, dur, type, f0, f1, q, g, wet = .3, a = .001, rate = 1) {
    const c = this.c, s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const e = this.env(t, a, dur, g); s.connect(f).connect(e); e.connect(this.out); if (wet) { const w = c.createGain(); w.gain.value = wet; e.connect(w).connect(this.room); }
    s.start(t, Math.random() * 1.5, dur + a + .05);
  }
  tone(t, dur, f0, f1, g, type = 'sine', wet = .2, a = .001) {
    const c = this.c, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur * .8); const e = this.env(t, a, dur, g); o.connect(e); e.connect(this.out);
    if (wet) { const w = c.createGain(); w.gain.value = wet; e.connect(w).connect(this.room); } o.start(t); o.stop(t + dur + a + .05);
  }

  // k: 0..1 weight; zone head/body/arm. The blows themselves are worked out beforehand (thwack.js)
  bank() { const sr = this.c.sampleRate, mk = (kind, k, n) => Array.from({ length: n }, (_, i) => { const d = thwack(sr, kind, k, i + 1 + k * 10), b = this.c.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; }); this.hits = { light: mk('head', .12, 4), mid: mk('head', .5, 4), heavy: mk('head', 1, 4), ko: mk('ko', 1, 2), body: mk('body', .6, 3), block: mk('block', .4, 3) }; }
  blow(k, zone, blocked, ko) {
    if (!this.ready) return; const c = this.c, t = c.currentTime, set = this.hits[ko ? 'ko' : blocked || zone === 'arm' ? 'block' : zone === 'body' ? 'body' : k < .26 ? 'light' : k < .62 ? 'mid' : 'heavy'];
    const s = c.createBufferSource(); s.buffer = set[this.hi = ((this.hi || 0) + 1) % set.length]; s.playbackRate.value = (.94 + .12 * Math.random()) * (zone === 'body' ? 1 : 1.04 - .10 * k);
    const g = c.createGain(), w = c.createGain(), v = blocked || zone === 'arm' ? .42 + .4 * k : .62 + .75 * k; g.gain.value = v; w.gain.value = .22 + .30 * k; s.connect(g); g.connect(this.punch); g.connect(w).connect(this.room); s.start(t);
    // the hall drops away under a heavy one
    if (k > .4 && !blocked) { const b = this.bed.gain; b.cancelScheduledValues(t); b.setTargetAtTime(1 - .75 * k, t, .008); b.setTargetAtTime(1, t + .10 + .16 * k, .16); }
  }
  swing(k) { if (this.ready) { const t = this.c.currentTime; this.hiss(t, .15 + .06 * k, 'bandpass', 380, 1250 + 500 * k, 1.5, .06 + .15 * k, .15, .05); } }
  breath(k, low, at = 0) { // a sharp "hup" through the teeth
    if (!this.ready) return; const t = this.c.currentTime + at, p = low ? .78 : 1;
    this.hiss(t, .13 + .08 * k, 'bandpass', 640 * p, 420 * p, 3.2, .10 + .20 * k, .3, .012); this.hiss(t, .09, 'bandpass', 1650 * p, 1200 * p, 4, .05 + .08 * k, .3, .01);
    if (k > .45) this.tone(t, .16, 172 * p, 112 * p, .05 + .13 * k, 'sawtooth', .3, .012);
  }
  // the spear's own noises, worked out when somebody first takes one up
  arm() { if (!this.ready || this.ash) return; const sr = this.c.sampleRate, mk = (kind, k, n) => Array.from({ length: n }, (_, i) => { const d = clank(sr, kind, k, i + 1 + Math.round(k * 10)), b = this.c.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; }); this.ash = { soft: mk('stab', .25, 2), deep: mk('stab', 1, 4), out: mk('out', .8, 3), clack: mk('clack', .7, 4), clang: mk('clang', .8, 3), slice: mk('slice', .8, 2) }; }
  shot(set, g, wet, rate = 1, at = 0) { if (!this.ready) return; this.arm(); const c = this.c, t = c.currentTime + at, L = this.ash[set], s = c.createBufferSource(), v = c.createGain(), w = c.createGain(); s.buffer = L[this.si = ((this.si || 0) + 1) % L.length]; s.playbackRate.value = rate * (.94 + .12 * Math.random()); v.gain.value = g; w.gain.value = wet; s.connect(v); v.connect(this.punch); v.connect(w).connect(this.room); s.start(t); return t; }
  hush(k) { const t = this.c.currentTime, b = this.bed.gain; b.cancelScheduledValues(t); b.setTargetAtTime(1 - .75 * k, t, .008); b.setTargetAtTime(1, t + .12 + .2 * k, .18); }
  // steel into flesh, out again, wood on wood
  stab(k, bone) { if (!this.ready) return; this.shot(k < .4 ? 'soft' : 'deep', .32 + .56 * k, .20 + .22 * k, 1.06 - .12 * k); if (bone) this.shot('clack', .30 + .2 * k, .3, .72); if (k > .5) this.hush(k); }
  slash(k) { this.shot('slice', .30 + .55 * k, .22); }
  pull(k) { this.shot('out', .26 + .40 * k, .22, 1.04 - .1 * k); }
  clack(k, steel) { this.shot(steel ? 'clang' : 'clack', .16 + 1.05 * k, .30 + .15 * k, 1.05 - .10 * k); }
  groan(k, low) { if (!this.ready) return; const t = this.c.currentTime + .03, c = this.c, p = low ? .72 : .95, o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(168 * p, t); o.frequency.linearRampToValueAtTime((196 + 40 * k) * p, t + .06); o.frequency.exponentialRampToValueAtTime(88 * p, t + .42);
    const e = this.env(t, .02, .36 + .25 * k, .12 + .16 * k); for (const [f, q, g] of [[560, 5, 1], [980, 7, .55], [2400, 9, .18]]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.setValueAtTime(f * (low ? .88 : 1), t); b.frequency.linearRampToValueAtTime(f * .72, t + .4); b.Q.value = q; const h = c.createGain(); h.gain.value = g * 3; o.connect(b).connect(h).connect(e); } e.connect(this.out); e.connect(this.room); o.start(t); o.stop(t + .8); }
  foot(k) { if (this.ready) { const t = this.c.currentTime; if (this.place === 'hanok') { for (let i = 0; i < 3; i++) this.hiss(t + i * .022 + .008 * Math.random(), .035, 'bandpass', 2100 + 1500 * Math.random(), 900, 1.4, (.035 + .06 * k) * (1 - i * .2), .05, .004); this.hiss(t, .10, 'lowpass', 520, 200, .7, .10 + .10 * k, .05, .01); return; } if (this.place === 'beach') { this.hiss(t, .13, 'bandpass', 700 + 300 * Math.random(), 320, .7, .06 + .09 * k, .03, .02); return; } if (this.place === 'alley') this.hiss(t, .10 + .06 * k, 'bandpass', 2900 + Math.random() * 900, 1300, 1.1, .05 + .10 * k, .25, .008); this.hiss(t, .05 + .05 * k, 'bandpass', 1500 + Math.random() * 700, 650, .9, .035 + .06 * k, .06, .006, .7); this.tone(t, .06, 92, 50, .06 + .10 * k, 'sine', 0); } }
  body(k) { if (this.ready) { const t = this.c.currentTime; this.tone(t, .28, 86, 34, .55 + .5 * k); this.hiss(t, .20, 'lowpass', 850, 160, .7, .40 * k + .15, .35); this.hiss(t + .02, .34, 'bandpass', 2400, 700, .7, .13 * k, .2, .02, .7); } }
  // a fistful of somebody's jacket: a dry snatch and the seams taking the load
  // a sleeve, a heel or a knee dragged over the floor
  scrape(k) { if (!this.ready) return; const t = this.c.currentTime, wet = this.place === 'alley'; this.hiss(t, .26, 'bandpass', wet ? 2300 : 1500 + Math.random() * 500, wet ? 1100 : 620, .8, .20 * k, .16, .07, .75); this.hiss(t + .10, .20, 'bandpass', 3300, 1700, 1.1, .08 * k, .12, .05, .85); this.tone(t, .12, 84, 52, .09 * k, 'sine', 0); }
  cloth(k, skin) { if (!this.ready) return; const t = this.c.currentTime; if (skin) { this.tone(t, .07, 170, 90, .16 * k); this.hiss(t, .06, 'bandpass', 1300, 700, 1, .10 * k, .1, .003); return; } this.hiss(t, .09, 'bandpass', 3100, 1500, .8, .26 * k, .12, .006); this.hiss(t + .05, .17, 'bandpass', 1900, 900, 1.2, .15 * k, .14, .03, .8); this.tone(t, .08, 130, 70, .12 * k); }
  rope(k) { if (this.ready) { const t = this.c.currentTime; this.hiss(t, .16, 'bandpass', 520, 300, 6, .16 * k, .3, .02); this.tone(t, .22, 74, 58, .12 * k, 'triangle', .3, .02); } }
  heart() { if (this.ready) { const t = this.c.currentTime; this.tone(t, .13, 62, 38, .50, 'sine', 0, .006); this.tone(t + .19, .16, 54, 34, .36, 'sine', 0, .006); } }
  tick() { if (this.ready) { const t = this.c.currentTime; this.hiss(t, .03, 'bandpass', 1900, 1500, 7, .30, .3); this.tone(t, .05, 640, 540, .10, 'triangle', .3); } }

  // ---- the crowd: a bed of voices whose colour and level follow the fight
  crowd() {
    const c = this.c; this.cg = c.createGain(); this.cg.gain.value = .0; this.cg.connect(this.bed); const w = c.createGain(); w.gain.value = .5; this.cg.connect(w).connect(this.room);
    this.bands = [[310, 2.2, .85], [560, 3, .75], [900, 3.4, .5], [1500, 3, .26], [2600, 2.2, .12]].map(([f, q, g], i) => {
      const s = c.createBufferSource(); s.buffer = this.brown; s.loop = true; s.playbackRate.value = .9 + i * .13; const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 120; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const e = c.createGain(); e.gain.value = g;
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .9 + i * .83; lg.gain.value = g * .45; l.connect(lg).connect(e.gain); l.start(); s.connect(h).connect(b).connect(e).connect(this.cg); s.start(0, i * .7); return { b, f };
    });
  }
  // everybody shouts at once
  roar(k) {
    if (!this.ready) return; const c = this.c, t = c.currentTime + .05 + Math.random() * .05;
    for (let i = 0, n = 4 + Math.round(6 * k); i < n; i++) {
      const o = c.createOscillator(), at = t + Math.random() * .16, f = 130 + Math.random() * 190, D = .5 + k * 1.1 + Math.random() * .4; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, at); o.frequency.linearRampToValueAtTime(f * (1.22 + Math.random() * .25), at + .16); o.frequency.linearRampToValueAtTime(f * .92, at + D);
      const b = c.createBiquadFilter(), b2 = c.createBiquadFilter(); b.type = b2.type = 'bandpass'; b.Q.value = 4; b2.Q.value = 6; b.frequency.setValueAtTime(420, at); b.frequency.linearRampToValueAtTime(760, at + .2); b2.frequency.setValueAtTime(850, at); b2.frequency.linearRampToValueAtTime(1250, at + .2);
      const e = this.env(at, .09, D, .030 + .040 * k), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = Math.random() * 1.6 - .8;
      o.connect(b).connect(e); o.connect(b2).connect(e); e.connect(p); p.connect(this.room); p.connect(this.out); o.start(at); o.stop(at + D + .2);
    }
    this.level = Math.max(this.level, k);
  }

  // out cold he hears it all from the bottom of a well
  under(on) { if (!this.ready || !!this.un === on) return; this.un = on; const f = this.lp.frequency, t = this.c.currentTime; f.cancelScheduledValues(t); f.setTargetAtTime(on ? 380 : this.air, t, on ? .06 : .25); }
  // nobody says a word for a while
  still(s) { if (!this.ready) return; const t = this.c.currentTime, b = this.bed.gain; this.level = 0; b.cancelScheduledValues(t); b.setTargetAtTime(.07, t, .06); b.setTargetAtTime(1, t + s, .8); }
  // air drawn in all at once by a man who had stopped looking; and air that goes out of one
  gasp(low) { if (!this.ready) return; const t = this.c.currentTime, p = low ? .82 : 1; this.hiss(t, .34, 'bandpass', 430 * p, 1500 * p, 2.0, .80, .35, .20); this.hiss(t + .06, .24, 'bandpass', 2000 * p, 3300 * p, 3, .28, .3, .16); this.tone(t + .50, .20, 158 * p, 112 * p, .20, 'sawtooth', .35, .03); this.hiss(t + .50, .26, 'bandpass', 820 * p, 420 * p, 2, .36, .3, .03); }
  last(low, k) { if (!this.ready) return; const t = this.c.currentTime + .10, p = low ? .80 : 1, D = .7 + .9 * k; this.hiss(t, D, 'bandpass', 780 * p, 250 * p, 1.5, .30 + .26 * k, .35, .09); for (let i = 0, n = Math.round(4 + 5 * k); i < n; i++) this.tone(t + .10 + i * D / n * .8 + .03 * Math.random(), .055, 96 * p, 66 * p, (.11 + .10 * k) * (1 - i / (n + 2)), 'triangle', .25, .004); }
  gong() { if (!this.ready) return; const t = this.c.currentTime; this.horn(t, .10); this.horn(t + .19, .42); }
  big() { if (!this.ready) return; const t = this.c.currentTime; this.hit808(t + .02, 38, 1.5, .9); this.tss(t, .5, 2500, .7, .10); }

  // twelve-beat drum figure, thicker as the fight heats up (original pattern)
  beat() {
    if (!this.ready || this.c.state !== 'running') return; const c = this.c, now = c.currentTime;
    this.level *= .985; const h = this.heat;
    this.cg.gain.setTargetAtTime(.10 + .10 * h + .42 * this.level, now, .10); for (const b of this.bands) b.b.frequency.setTargetAtTime(b.f * (1 + .55 * this.level), now, .12);
    if (this.next < now - .3) this.next = now + .05;
    // an original half-time figure, 140 to the minute; the hotter the bout, the wider the car door
    this.muf.frequency.setTargetAtTime(this.play ? mix(520, 3200, h * h) : 260, now, .5); this.car.gain.setTargetAtTime(this.play ? .55 + .30 * h : .22, now, .4);
    // in the old yard somebody has brought a drum instead of a car: four beats of three, a little different every fourth time round
    if (this.place === 'hanok') { while (this.next < now + .16) { const s = this.step++ % 48, t = this.next, i = s % 12, bar = Math.floor(s / 12), D = bar === 3 ? [1, 0, .5, .8, 0, 0, .9, .6, .6, .9, .5, 0] : [1, 0, 0, .75, 0, 0, .9, 0, .55, .8, 0, 0], K = bar % 2 ? [0, 0, .5, 0, .6, .5, 0, .7, 0, 0, .6, .5] : [0, 0, .6, 0, 0, .6, 0, .7, 0, 0, .7, 0]; if (D[i]) this.drum(t, D[i] * (.75 + .35 * h)); if (K[i]) this.stick(t, K[i] * (.6 + .5 * h)); this.next += 60 / (104 + 26 * h) / 3; } return; }
    while (this.next < now + .16) {
      const s = this.step++ % 32, t = this.next, u = 60 / 140 / 4, bar = Math.floor(this.step / 32) % 4, K = [1, 0, 0, 0, 0, 0, .8, 0, 0, 0, 0, .7, 0, 0, 0, 0, .9, 0, 0, .7, 0, 0, 0, 0, 0, 0, .8, 0, 0, bar === 3 ? .8 : 0, 0, 0], N = [36.7, 36.7, 43.7, 32.7][bar];
      if (K[s]) this.hit808(t, N * (s === 19 ? 1.189 : s === 26 ? 1.335 : 1), s === 0 || s === 16 ? .62 : .34, .62 * K[s]);
      if (s === 8 || s === 24) { this.tss(t, .16, 1500, .7, .34, 'bandpass'); this.tss(t + .012, .10, 2600, .6, .20); } if (s % 2 === 0 || (h > .35 && s % 8 === 7) || (h > .6 && bar % 2 === 1 && s > 27)) this.tss(t + (s % 4 === 2 ? .008 : 0), .035, 7600, .7, (s % 4 ? .10 : .17) * (.6 + .5 * h)); if (bar === 1 && s === 20) this.tss(t, .30, 6200, .6, .13);
      this.next += u;
    }
    // drops from the gutters
    if (this.place === 'pool' && Math.random() < .035) { const t = now + Math.random() * .05, f = 900 + 900 * Math.random(); this.tone(t, .09, f, f * 1.35, .020 + .02 * Math.random(), 'sine', 1.4); }
    if (this.place === 'beach' && now > (this.gull || 0)) { this.gull = now + 7 + 16 * Math.random(); const n = 1 + Math.floor(Math.random() * 3), p = .85 + .3 * Math.random(); for (let i = 0; i < n; i++) { const t = now + .05 + i * (.34 + .06 * Math.random()); this.tone(t, .24, 1500 * p, 980 * p, .012, 'triangle', .5); this.tone(t, .24, 3010 * p, 1950 * p, .005, 'sine', .5); } }
    // a fire cracks; far off a ship, and iron set down on iron
    if (this.place === 'scrap' && Math.random() < .16) { const t = now + Math.random() * .05; this.tss(t, .012 + .02 * Math.random(), 1400 + 2600 * Math.random(), 1.2, .05 + .09 * Math.random(), 'bandpass'); }
    if (this.place === 'port' && now > (this.horn || 0)) { this.horn = now + 26 + 40 * Math.random(); if (Math.random() < .45) { for (const [f, g] of [[92, .030], [138.6, .016], [184, .010]]) this.tone(now + .1, 2.6, f, f * .985, g, 'sawtooth', 1.6); } else { const n = 1 + (Math.random() * 2 | 0); for (let i = 0; i < n; i++) { const t = now + .1 + i * .42; for (const [f, d, g] of [[212, .9, .022], [347, .7, .016], [566, .5, .011], [903, .35, .007]]) this.tone(t, d, f, f * .995, g, 'sine', 1.8); this.tss(t, .05, 900, .8, .05, 'bandpass'); } } }
    if (this.place === 'alley' && Math.random() < .30) { const t = now + Math.random() * .05, f = 700 + 1500 * Math.random(); this.tone(t, .05, f, f * .72, .006 + .012 * Math.random(), 'sine', .6); }
  }
}
