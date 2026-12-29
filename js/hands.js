// Two bare hands that go where the thumb goes. Out from the middle is out from the shoulder: up at his face, down at his belly, to the side for
// a wide one; sweep it round and the arm comes round with it. How fast the fist arrives is all the power there is.
// The trunk turns behind the arm, the other hand stays home, and whatever the arm does pushes back on the man it belongs to.
import { add, sub, mul, mad, lerp3, norm, len, dot, cross, qmul, qinv, qrot, qbasis, qaxis, qy, mix, sat, smooth, ramp, ease, clamp, wob, RAD } from './math.js';

const LR = ['L', 'R'], OUT = 78 * RAD, IN = 44 * RAD, REACH = .985, KOUT = 66 * RAD, KIN = 62 * RAD, OFF = { L: 'R', R: 'L' }, jit = r => (Math.random() + Math.random() - 1) * r;
// a spring that does not overshoot: v[0] value, v[1] speed
const spring = (v, to, w, dt) => { const d = v[0] - to, a = v[1] + w * d, e = Math.exp(-w * dt); v[0] = to + (d + a * dt) * e; v[1] = (v[1] - w * a * dt) * e; return v[0]; };

export class Hands {
  constructor(f) { this.f = f; this.steel = null; this.late = true; this.h = { L: this.blank('L'), R: this.blank('R') }; this.events = []; this.reset(); }
  blank(S) { return { S, sg: S === 'L' ? 1 : -1, on: false, x: 0, y: 0, m: 0, act: [0, 0], e: [0, 0], az: [0, 0], up: [1, 0], hook: 0, low: 0, lift: 0, was: 0, v: 0, cold: 0, w: 0, live: 0, hit: 0, age: 9, spent: 0, to: null }; }
  reset() { for (const S of LR) this.h[S] = this.blank(S); this.cover = 0; this.flail = 0; this.weak = { L: 0, R: 0 }; this.last = 'R'; this.cur = null; this.off = 0; this.t = Math.random() * 9; this.seen = 0; this.dig = 0; this.out = {}; this.reach = this.rush = 0; this.wish = false; this.wishT = 0; this.steer = [0, 0]; this.moving = false; this.lowWish = false; this.catch_ = this.press = this.fetch = null; this.idle = 0; }
  armed(S) { return !!this.steel && this.steel.S === S; }

  // ------------------------------------------------------------------ what the player wants
  // one hand by name (mouse buttons, triggers); x to his own left, y up
  drive(S, x, y, on) { const h = this.h[S]; h.on = on; h.x = on ? x : 0; h.y = on ? y : 0; }
  // one thumb for both: the side it leaves the middle on is the hand that goes; straight up they take turns
  single(x, y, dt) {
    const r = Math.hypot(x, y); this.seen += dt; if (this.steel) { const K = this.steel.S; this.cur = r > .26 || this.cur && r > .20 ? K : null; for (const S of LR) this.drive(S, x, y, this.cur === S); this.pullBy(0, 0); return; } if (r < .20) { this.off += dt; if (this.off > .05 && this.cur) { this.last = this.cur; this.cur = null; this.seen = 0; } } else this.off = 0;
    if (!this.cur && r > .26) { const lead = this.f.mo.lead, up = Math.abs(x) < .36 * r + .10; this.cur = !up ? (x > 0 ? 'L' : 'R') : this.seen < 1.1 ? (this.last === 'L' ? 'R' : 'L') : lead; if (this.held(this.cur) && !this.held(this.cur === 'L' ? 'R' : 'L')) this.cur = this.cur === 'L' ? 'R' : 'L'; }
    for (const S of LR) this.drive(S, x, y, this.cur === S && !this.held(S)); this.pullBy(x, y);
  }
  pullBy(x, y) { const both = this.grips === 2, k = both ? 1 : 0; this.steer = [x * k, y * k]; this.moving = both && Math.hypot(x, y) > .2; }
  held(S) { return !!this.h[S].grip; }
  get grips() { return (this.h.L.grip ? 1 : 0) + (this.h.R.grip ? 1 : 0); }

  // ------------------------------------------------------------------ taking hold
  // both hands open and go for him: the front one for the neck, the other for an arm or the shoulder. Whatever they touch first, they hold
  want(v) { if (v === this.wish) return; this.wish = v; this.wishT = 0; if (!v) this.let_(); }
  spot(S) {
    const foe = this.f.foe, mo = this.f.mo, B = foe.rig.b, s = foe.rig.s, h = this.h[S], lead = S === mo.lead, low = this.lowWish; if (foe.hands && foe.hands.steel && !low) return { b: B['farm' + foe.hands.steel.S], l: [0, 0, 0] }; if (low) return { b: B.pelvis, l: [h.sg * -.12 * s, .06 * s, .06 * s] };
    if (lead || foe.state === 'ko') return { b: B.chest, l: sub(add(foe.rig.at('neck'), [h.sg * -.045 * s, .035 * s, .045 * s]), foe.rig.c.chest), neck: true };
    const o = S === 'L' ? 'R' : 'L', a = foe.hands && foe.hands.h[o].live > 0 ? B['farm' + o] : null; return a ? { b: a, l: [0, 0, 0] } : { b: B.chest, l: [h.sg * -.17 * s, .10 * s, .07 * s] };
  }
  take(S, cap, p) {
    const f = this.f, foe = f.foe, hb = f.rig.b['hand' + S], tb = cap.body, h = this.h[S], palm = this.palm(S), P = hb.point(palm, [0, 0, 0]), W = f.world, near = [tb.x, tb.y, tb.z];
    // the nearest place on that limb
    { const A = cap.wa, Bb = cap.wb, d = sub(Bb, A), t = clamp(dot(sub(P, A), d) / (dot(d, d) + 1e-9), 0, 1), c = mad(A, d, t), v = norm(sub(P, c)); near[0] = c[0] + v[0] * cap.r * .85; near[1] = c[1] + v[1] * cap.r * .85; near[2] = c[2] + v[2] * cap.r * .85; }
    const lb = tb.undir(sub(near, [tb.x, tb.y, tb.z]), [0, 0, 0]), j = { name: 'grip', kind: 'grip', a: hb, b: tb, la: palm, lb, off: [0, 0, 0], tone: 0, F: 620, pull: 0, by: f, on: foe }; W.joints.push(j);
    h.grip = { j, cap, body: tb, part: cap.zone === 'head' ? 'neck' : cap.part, neck: cap.zone === 'head' && cap.part !== 'head', t: 0, S }; h.live = 0; h.spent = 0; foe.heldBy = (foe.heldBy || 0) + 1; this.events.push({ kind: 'grab', S, part: h.grip.part });
  }
  palm(S) { const rig = this.f.rig, r = rig.rest[S], s = rig.s; return add(mul(r.k0, .012 * s), mul(r.n0, -.045 * s)); }
  let_(S) { for (const k of S ? [S] : LR) { const h = this.h[k], g = h.grip; if (!g) continue; const J = this.f.world.joints, i = J.indexOf(g.j); if (i >= 0) J.splice(i, 1); h.grip = null; const foe = g.j.on; foe.heldBy = Math.max(0, (foe.heldBy || 0) - 1); this.events.push({ kind: 'let', S: k }); } if (!S) { this.wish = false; } this.f.holding = this.grips; }
  // once a frame, after physics
  after(dt) {
    const f = this.f, foe = f.foe; this.f.holding = this.grips; if (!foe || !foe.rig || !foe.rig.caps) return; const live = f.state === 'fight' || f.state === 'down' && f.downT > .3 && this.grips;
    for (const S of LR) {
      const h = this.h[S], g = h.grip; if (!g) continue; g.t += dt; const a = g.j.a.point(g.j.la, [0, 0, 0]), b = g.j.b.point(g.j.lb, [0, 0, 0]), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); g.gap = d; g.load = mix(g.load || 0, g.j.pull, ease(20, dt)); g.j.F = 620 * (1 - .4 * f.mo.fatigue) * (1 - .5 * this.weak[S]) * (1 - .6 * f.mo.daze) * (g.neck ? .9 : 1);
      for (const o of f.rig.caps) if (o.part === 'hand' + S || o.part === 'farm' + S) for (const w of foe.rig.caps) if (w.body === g.body || g.neck && w.part === 'head' || /^(farm|hand)/.test(g.part) && w.part.slice(-1) === g.part.slice(-1) && /arm|hand/.test(w.part)) f.world.slip(o, w, .06);
      if (foe.state !== 'fight' && f.state === 'fight' && !(g.neck && f.mo.kn > .5 && foe.state === 'ko')) g.fell = (g.fell || 0) + dt;      // thrown: he lets go rather than go down with him
      if (g.reflex) { const K = foe.knife; g.j.F *= .42; g.left = K && !K.lost && K.pins.some(p => p.f === f) ? 0 : (g.left || 0) + dt; if (g.left > .22) { this.let_(S); continue; } }
      g.j.busy = this.moving ? 1 : .3; if (d > .13 || !live || g.fell > .10 || f.stun > 0 && Math.random() < .2) { this.let_(S); if (!this.grips) this.wish = false; }
    }
    if (this.wish && live) {
      this.wishT += dt; f.wind = Math.max(0, f.wind - dt * (this.grips ? 7 : 3)); if (!this.grips && this.wishT > 1.1) { this.wish = false; return; }
      for (const S of LR) { const h = this.h[S]; if (h.grip || h.live > 0 || this.cur === S && h.on || this.wishT < .06 || this.armed(S)) continue; const P = f.rig.b['hand' + S].point(this.palm(S), [0, 0, 0]); let best = foe.state === 'ko' ? .085 : .055, bc = null; for (const c of foe.rig.caps) { if (/foot|hand/.test(c.part) || foe.state === 'ko' && !(c.zone === 'head' && c.part !== 'head')) continue; const A = c.wa, B = c.wb, d = sub(B, A), t = clamp(dot(sub(P, A), d) / (dot(d, d) + 1e-9), 0, 1), q = mad(A, d, t), l = len(sub(P, q)) - c.r - (c.zone === 'head' && c.part !== 'head' ? .03 : 0); if (l < best) { best = l; bc = c; } } if (bc) this.take(S, bc); }
    }
    f.holding = this.grips; if (f.wounds) this.nurse(dt);
  }

  // ------------------------------------------------------------------ the free hand of a man who has been cut
  // goes for the wrist behind the blade while that is in him
  reflex(him) { const K = him.knife, S = this.steel ? OFF[this.steel.S] : this.h.L.live > 0 ? 'R' : 'L', h = this.h[S]; if (h.grip || !K || K.lost) return; const c = him.rig.b['farm' + K.S].caps; this.catch_ = { S, cap: c[c.length - 1], t: 0 }; this.press = null; }
  // and to the hole when it is out
  hold(w, T) { const S = this.steel ? OFF[this.steel.S] : this.f.mo.lead; if (w.back || w.part === 'uarm' + S || w.part === 'farm' + S || w.part === 'hand' + S || /head|foot|shin/.test(w.zone)) return; this.press = { w, S, t: 0, T, k: this.press ? this.press.k * .5 : 0 }; }
  nurse(dt) {
    const f = this.f, c = this.catch_; if (c) { c.t += dt; const h = this.h[c.S], K = f.foe && f.foe.knife; if (c.t > .85 || h.grip || f.state !== 'fight' || !K || !K.pins.length && c.t > .15) this.catch_ = null; else { const P = f.rig.b['hand' + c.S].point(this.palm(c.S), [0, 0, 0]), A = c.cap.wa, B = c.cap.wb, d = sub(B, A), t = clamp(dot(sub(P, A), d) / (dot(d, d) + 1e-9), 0, 1); if (len(sub(P, mad(A, d, t))) < c.cap.r + .06) { this.take(c.S, c.cap); h.grip.reflex = true; h.grip.left = 0; this.catch_ = null; } } }
    const S = this.steel ? OFF[this.steel.S] : f.mo.lead, h = this.h[S], busy = f.state !== 'fight' || h.grip || h.live > 0 || h.on || this.wish || f.cover_ || !!this.catch_ || this.flail > .5; this.idle = busy ? 0 : this.idle + dt; const p = this.press; if (p) { p.t += dt; p.k = clamp(p.k + (!busy && p.t < p.T ? dt / .20 : -dt / .26), 0, 1); if (p.k <= 0 && (busy || p.t > p.T)) this.press = null; } else if (this.idle > .9 - .5 * (f.faint || 0)) { const w = f.wounds.worst(S); if (w) this.hold(w, 1.2 + 2 * Math.random() + 3 * (f.faint || 0)); this.idle = 0; }
  }

  // ------------------------------------------------------------------ thumb -> shoulder: how far out, which way round, how high
  feel(dt) {
    const f = this.f; this.t += dt; let tired = f.mo.fatigue; this.idle = mix(this.idle || 0, f.spent && f.state === 'fight' ? 1 : 0, ease(f.spent ? 1.9 : 9, dt));      // it is over: the arms go down by themselves
    for (const S of LR) {
      const h = this.h[S]; let r0 = h.on ? Math.min(1, Math.hypot(h.x, h.y)) : 0, on = h.on, X = h.x, Y = h.y;
      // a flick is a whole blow, however soon the thumb lets go: the arm goes all the way out before it comes back
      h.age += dt; if (r0 > .62) { h.fx = X; h.fy = Y; h.kept = 0; } else if (h.fx !== undefined) { if (h.live > 0 && !h.spent && h.age < .25) { X = h.fx; Y = h.fy; r0 = Math.max(r0, .97); on = true; } else h.fx = undefined; }
      const u = X * h.sg, r = r0; h.m = Math.max(r, h.m * Math.exp(-dt / (on ? .16 : .035)));
      const e = sat((h.m - .14) / .74) * (h.spent ? .80 : 1), side = Math.sign(u) * Math.pow(sat((Math.abs(u) - .24) / .74), 1.15), kn = this.armed(S), az = kn ? (side > 0 ? side * KOUT : side * KIN) : side > 0 ? side * OUT : side * IN, up = !on ? h.up[0] : kn ? sat(.5 + (Y > 0 ? .34 : .62) * Y) : Y > -.22 ? 1 : 1 - smooth((-.22 - Y) / .48);
      const w = 46 * (1 - .28 * tired) * (1 - .4 * this.weak[S]) * (f.stat.speed || 1); spring(h.act, on || h.m > .1 ? 1 : 0, on ? 46 : 17, dt); spring(h.az, h.act[0] > .05 ? az : 0, w * .92, dt); spring(h.up, up, w * .9, dt);
      // a fist that comes from below goes up close to the body before it reaches out
      h.low = h.up[0] < .35 && !kn ? 1 : h.low * Math.exp(-dt / .20); const rise = h.low * sat((h.up[0] - .15) / .3) * (on ? 1 : 0); h.lift += (rise - h.lift) * ease(30, dt); spring(h.e, e * (1 - .36 * h.lift), w, dt);
      h.hook = Math.max(Math.min(1, Math.abs(h.az[0]) / (52 * RAD)) * h.act[0], h.hook * Math.exp(-dt / .17));
      // a new blow: counted when the arm shoots out, paid for in breath
      h.cold -= dt; const go = h.e[1] > 3.2 || Math.abs(h.az[1]) > 9 && h.e[0] > .5; if (go && h.cold <= 0) { h.cold = .22; h.live = .34; h.spent = 0; h.age = 0; h.id = (h.id || 0) + 1; h.jit = [jit(.075), jit(.075), jit(.075)]; this.brush(S); const big = sat(h.hook * .7 + sat((h.e[1] - 6) / 8) * .3); h.big = big; f.wind = Math.max(0, f.wind - (3.2 + 4.6 * big) / f.stat.wind); this.events.push({ kind: 'swing', S, big }); } if (go) h.live = Math.max(h.live, .16); h.live = Math.max(0, h.live - dt); if (h.spent) h.spent = Math.max(0, h.spent - dt); if (!h.on && h.m < .1) h.spent = 0;
    }
    this.cover += ((f.cover_ ? 1 : 0) - this.cover) * ease(f.cover_ ? 16 : 9, dt);
  }

  // arms that just hang there are brushed aside; a guard that is really up is not
  brush(S) {
    const f = this.f, foe = f.foe; if (!foe || !foe.rig || !foe.rig.caps || !foe.hands || this.armed(S)) return; const T = .30, W = f.world, low = this.h[S].y < -.3; for (const o of f.rig.caps) { if (o.part !== 'hand' + S && o.part !== 'farm' + S) continue; for (const w of foe.rig.caps) { const m = /^(uarm|farm|hand)([LR])$/.exec(w.part); if (m) { if (foe.hands.cover < .5 && !(foe.hands.h[m[2]].live > 0) || low && m[1] !== 'farm') W.slip(o, w, T, true); } else if (!low && /pelvis|belly|thigh/.test(w.part)) W.slip(w, o, T, true); } }
  }
  // it has landed: the arm gives instead of leaning on him
  landed(S) { const h = this.h[S]; h.spent = .26; h.hit = this.t; }

  // ------------------------------------------------------------------ the body behind the arm (degrees, metres; laid over the recorded stance)
  shape(dt) {
    this.feel(dt); const o = this.out, f = this.f, mo = f.mo; { const y = q => { const v = qrot(q, [0, 0, 1]); return Math.atan2(v[0], v[2]) * 57.3; }; this.recC = y(mo.src.q[2]); this.recP = y(mo.src.q[0]); } let cy = 0, py = 0, cp = 0, pp = 0, cr = 0, ph = 0, pz = 0, px = 0; this.clav = { L: 0, R: 0 }; const foe = f.foe, B = f.bal;
    for (const S of LR) {
      const h = this.h[S], a = h.act[0], e = clamp(h.e[0], 0, 1.05) * a, z = h.az[0], fw = e * Math.max(0, Math.cos(z)), wd = e * Math.sin(Math.max(0, z)), ax = e * Math.sin(Math.max(0, -z)), lo = 1 - h.up[0], sg = h.sg, q = this.held(S) ? .35 : 1;
      // the striking shoulder comes round to the front, whatever way he stood; drawn back for a wide one it goes behind him
      { const W = Math.min(1, fw + ax + wd), to = W > .01 ? (-sg * (30 * fw + 38 * ax) + sg * 46 * wd) / Math.max(.01, fw + ax + wd) : 0, tp = W > .01 ? (-sg * (9 * fw + 14 * ax) + sg * 24 * wd) / Math.max(.01, fw + ax + wd) : 0, k = q * smooth(W * 1.1); cy += (to - this.recC) * k; py += (tp - this.recP) * k * .8; }
      cp += (7 * fw + 30 * lo * e) * q; pp += 12 * lo * e * q; cr += sg * (6 * wd - 7 * ax - 4 * h.hook * fw) * q; ph -= (.018 * e + .19 * lo * e + .05 * h.lift) * q; pz += ((.085 + .06 * lo) * fw - .02 * wd) * q; px -= sg * .02 * wd * q; this.clav[S] = fw * .9 + ax * .6;
    }
    // too far for the arm alone: he leans into it, and the front foot goes along
    { let g = 0; for (const S of LR) { const h = this.h[S]; if (h.live > 0 && (h.on || h.fx !== undefined) && !this.held(S)) g = Math.max(g, clamp(h.gap ?? 0, 0, .55) * sat(h.act[0] * 1.5)); } const go = g > .02 && g < .54 && !(B && B.urge > .2) && mo.kn < .08 ? g : 0; this.reach += (go - this.reach) * ease(go > this.reach ? 26 : 7, dt); const k = sat(this.reach / .22); cp += 13 * k; pp += 5 * k; pz += .085 * k; ph -= .02 * k; const v = go ? Math.min(3.0, .6 + go * 9) : 0; this.rush += (v - this.rush) * ease(go ? 30 : 9, dt); const d = mo.dirW([0, 0, 1]); mo.dash = this.rush > .05 ? [d[0] * this.rush, d[2] * this.rush] : null; mo.lunge = .30 * sat(this.reach / .30); }
    if (this.grips) { const [x, y] = this.steer, m = this.moving ? 1 : 0; this.sx = mix(this.sx || 0, x * m, ease(12, dt)); this.sy = mix(this.sy || 0, y * m, ease(12, dt)); cy += 46 * this.sx - this.recC * .7; py += 26 * this.sx - this.recP * .5; cp += 9 * Math.max(0, this.sy) + 13 * Math.max(0, -this.sy); ph -= .05 + .05 * Math.abs(this.sx) + .07 * Math.max(0, -this.sy); pz += .10 * Math.max(0, this.sy) - .12 * Math.max(0, -this.sy); } else this.sx = this.sy = 0;
    // the blade is in and does not want to come: he leans away from it and turns that shoulder back
    { const K = this.steel, p = K && K.stuck, h = K && this.h[K.S], go = p && p.t > .10 && !h.on && h.m < .3 ? 1 : 0; this.haul = (this.haul || 0) + (go - (this.haul || 0)) * ease(go ? 16 : 8, dt); if (this.haul > .01) { const k = this.haul, sg = h ? h.sg : 1; cp -= 9 * k; pp -= 4 * k; cy += sg * 30 * k; py += sg * 14 * k; pz -= .075 * k; ph -= .03 * k; } }
    // down to a man who lies there
    const want = foe && f.reachDown ? f.reachDown : 0; this.dig += (want - this.dig) * ease(7, dt); if (this.dig > .01) { cp += 25 * this.dig; pp += 10 * this.dig; ph -= .16 * this.dig; pz -= .07 * this.dig; }
    // hurt in the body, or running dry: he is bent over it and does not come quite upright any more
    { const w = sat(((f.hurtBody || 0) - .35) / .9) * .75 + .55 * (f.faint || 0); this.ache = (this.ache || 0) + (w - (this.ache || 0)) * ease(2.5, dt); const k = this.ache; if (k > .01) { cp += k * (13 + 2.5 * Math.sin(this.t * 5.2)); pp += 5 * k; ph -= .045 * k; cr += (this.press ? (this.press.S === 'L' ? -1 : 1) * 5 : 3) * k; } }
    // down for something on the floor
    { const k = this.stoopK = (this.stoopK || 0) + ((this.fetch ? 1 : 0) - (this.stoopK || 0)) * ease(this.fetch ? 11 : 8, dt); if (k > .01) { cp += 46 * k; pp += 26 * k; ph -= .38 * k; pz -= .03 * k; } }
    // hunched behind his arms
    cp += 7 * this.cover; ph -= .03 * this.cover;
    // thrown off balance: the arms go out, the trunk works against it
    const u = B ? B.urge : 0; this.flail += (u - this.flail) * ease(u > this.flail ? 14 : 5, dt); if (B && this.flail > .02) { const l = mo.dirL([B.lead[0], 0, B.lead[1]]), n = Math.hypot(l[0], l[2]) || 1, k = this.flail; cp += -l[2] / n * -16 * k * (l[2] < 0 ? 1.2 : -.6); cr += 9 * k * wob(this.t * 2.2, 5); ph -= .05 * k; }
    o.cy = clamp(cy, -80, 80); o.py = clamp(py, -48, 48); o.cp = cp; o.pp = pp; o.cr = cr; o.ph = ph; o.pz = pz; o.px = px; o.hp = 0; o.hr = 0; o.knock = 0; o.w = 0; o.pel = o.chest = [0, 0, 0, 1]; o.clav = 0; return o;
  }

  // ------------------------------------------------------------------ the arms, from where his shoulders really are
  arms(dt) {
    const f = this.f, mo = f.mo, rig = f.rig, C = rig.b.chest, pc = rig.p.chest, qc = rig.q.chest, Q = [C.qx, C.qy, C.qz, C.qw], T = qmul(Q, qinv(qc)); rig.p.chest = [C.x + C.vx * dt * .5, C.y + C.vy * dt * .5, C.z + C.vz * dt * .5]; rig.q.chest = Q;
    for (const S of LR) { for (const n of ['uarm', 'farm', 'hand']) rig.q[n + S] = qmul(T, rig.q[n + S]); const h = this.h[S]; if (this.clav[S]) rig.clav[S] = add(rig.clav[S], [-h.sg * .012 * this.clav[S], .006 * this.clav[S], .050 * this.clav[S] * rig.s]); }
    this.place(); for (const S of LR) this.arm(S, dt); this.place(); rig.p.chest = pc; rig.q.chest = qc;
  }
  place() { const { rig } = this.f, { q, p, c } = rig, J = rig.at; for (const S of LR) { let par = 'chest', a = add(J('uarm' + S), rig.clav[S]), at = J('uarm' + S); for (const [n, j] of [['uarm', 'uarm'], ['farm', 'farm'], ['hand', 'hand']]) { at = J(j + S); if (n !== 'uarm') a = at; const w = add(p[par], qrot(q[par], sub(a, c[par]))); par = n + S; p[par] = add(w, qrot(q[par], sub(c[par], at))); } } }

  // where a fist is wanted
  goal(S, h, sh) {
    if (this.armed(S)) return this.point(S, h, sh);
    const f = this.f, foe = f.foe, mo = f.mo, rig = f.rig, s = rig.s, R = rig.rest[S], full = (R.lu + R.lf) * REACH + R.grip, up = sat(h.up[0]);
    let hd, ch, be; if (foe && foe.rig && foe.rig.b) { hd = foe.facePos([0, -.052, -.055]); ch = foe.chestPos(); be = foe.rig.b.belly; be = [be.x, be.y - .02, be.z]; } else { hd = mo.toWorld([0, 1.60 * s, 1.0]); ch = mo.toWorld([0, 1.35 * s, 1.0]); be = mo.toWorld([0, 1.12 * s, 1.0]); }
    const at = up > .5 ? lerp3(ch, hd, (up - .5) * 2) : lerp3(be, ch, up * 2), A = sub(at, sh); let flat = Math.hypot(A[0], A[2]), d = len(A); let a0 = Math.atan2(A[0], A[2]); { const y = Math.atan2(Math.sin(a0 - mo.yaw), Math.cos(a0 - mo.yaw)), m = clamp(y, -.75, .75); a0 = mo.yaw + m; }
    const z = h.az[0], out = sat(z / OUT), inn = sat(-z / IN), drive = h.live > 0 && !h.spent ? .30 : .05, r0 = Math.min(d + drive, full * (h.live > 0 ? 1.03 : 1)), r = mix(mix(r0, .74 * full, out), Math.min(r0, .70 * full), inn), yaw = a0 + h.sg * z, slope = A[1] / Math.max(.15, d);
    const dy = mix(clamp(slope, -.95, .75) * r, mix(-.34 * s, clamp(A[1] - .02 * s, -.02 * s, .24 * s), up), out), fl = Math.sqrt(Math.max(.01, r * r - dy * dy)); h.gap = d - full; return [sh[0] + Math.sin(yaw) * fl, sh[1] + dy, sh[2] + Math.cos(yaw) * fl];
  }

  // the same for a hand with a knife in it: where the fist has to be so that the point goes through the place the thumb means, or the edge along it
  point(S, h, sh) {
    const f = this.f, foe = f.foe, mo = f.mo, rig = f.rig, s = rig.s, R = rig.rest[S], K = this.steel, full = (R.lu + R.lf) * REACH + R.grip, up = sat(h.up[0]), j = h.jit || [0, 0, 0]; let nk, ch, be;
    if (foe && foe.rig && foe.rig.b) { const B = foe.rig.b, q = foe.rig.s; nk = B.chest.point([0, .19 * q, .04 * q], [0, 0, 0]); ch = [B.chest.x, B.chest.y - .02 * q, B.chest.z]; be = [mix(B.belly.x, B.pelvis.x, .5), mix(B.belly.y, B.pelvis.y, .6), mix(B.belly.z, B.pelvis.z, .5)]; } else { nk = mo.toWorld([0, 1.48 * s, 1.0]); ch = mo.toWorld([0, 1.30 * s, 1.0]); be = mo.toWorld([0, 1.05 * s, 1.0]); }
    const at = add(up > .5 ? lerp3(ch, nk, (up - .5) * 2) : lerp3(be, ch, up * 2), j), A = sub(at, sh), d = len(A); let a0 = Math.atan2(A[0], A[2]); { const y = Math.atan2(Math.sin(a0 - mo.yaw), Math.cos(a0 - mo.yaw)); a0 = mo.yaw + clamp(y, -.85, .85); }
    const z = h.az[0], side = smooth(Math.max(sat(z / KOUT), sat(-z / KIN)) * 1.7), r0 = Math.min(d + (h.live > 0 && !h.spent ? .26 : .02), full * (h.live > 0 ? 1.03 : 1)), rs = clamp(d - .25, .30 * s, .93 * full), r = mix(r0, rs, side), yaw = a0 + h.sg * z, dy = clamp(A[1] / Math.max(.15, d), -.95, .75) * r, fl = Math.sqrt(Math.max(.01, r * r - dy * dy)); h.gap = mix(d - full - .13, d - .93 * full - .34, side);
    const drop = clamp(.23 * Math.sin(Math.atan2(dy, fl) + .26), 0, .15) * s * (1 - side); return [sh[0] + Math.sin(yaw) * fl, sh[1] + dy - drop, sh[2] + Math.cos(yaw) * fl];
  }

  // the arm with the knife: low and drawn in while it waits, thumb upwards for a thrust, palm up on the way in and down on the way out for a cut
  steelArm(S, dt) {
    const f = this.f, mo = f.mo, rig = f.rig, s = rig.s, h = this.h[S], sg = h.sg, a = mo.fist(S), sh = a.sh, W = v => mo.dirW(v), t = this.t, e = h.act[0] * clamp(h.e[0], 0, 1.04), K = this.steel, tired = mo.fatigue, faint = f.faint || 0, head = [rig.b.head.x, rig.b.head.y, rig.b.head.z];
    let P = add(sh, W([(sg * .015 + .018 * wob(t * 1.7, 3 + sg)) * s, (-.34 + .016 * wob(t * 2.1, 7) - .05 * tired - .08 * faint) * s, (.235 + .020 * wob(t * 1.4, 11)) * s])), pole = norm(W([sg * .34, -.62, -.85])), n = W([sg, .30, .10]);
    if (this.idle > .01) { const k = smooth(this.idle) * (1 - e); P = lerp3(P, add(sh, W([sg * .09 * s, (-.52 + .01 * wob(t * 2, 31)) * s, .12 * s])), .9 * k); pole = lerp3(pole, W([sg * .3, -.3, -1]), .8 * k); }
    if (this.cover > .002) { const c = this.cover; P = lerp3(P, add(head, W([sg * .05 * s, -.19 * s, .235 * s])), c); pole = lerp3(pole, W([sg * .30, -1, .20]), c); n = lerp3(n, W([sg * .7, .1, .75]), c); }
    if (this.flail > .02) { const k = .7 * this.flail * (1 - h.act[0]); P = lerp3(P, add(sh, W([sg * .34 * s, -.10 * s, .28 * s])), k); }
    if (this.dig > .25) P = lerp3(P, add(sh, W([sg * .05 * s, -.10 * s, .12 * s])), sat((this.dig - .25) * 2) * (1 - e));
    h.roll = mix(h.roll || 0, clamp(h.az[1] * .16, -1, 1) * sat(e * 1.5), ease(17, dt)); h.to = null;
    if (e > .003) { const G = this.goal(S, h, sh), k = sat(h.hook * 1.2), r = h.roll; h.to = G; P = lerp3(P, G, Math.min(1, e)); pole = lerp3(pole, W([sg * mix(.30, .80, k), mix(-1, -.35, k), mix(-.25, -.55, k)]), sat(e * 1.4)); n = lerp3(n, r < 0 ? W([sg * (1 + r * .85), .30 * (1 + r) + r, .1]) : W([sg * (1 - r * .85), .30 * (1 - r) + r, .1]), sat(e * 1.4)); }
    // not through himself
    { const v = sub(P, sh), l = len(v), lo = .23 * s; if (l < lo) { const g = norm(add(mul(v, 1 / lo), mul(W([sg * .25, -.60, .75]), 1.15 * (1 - l / lo)))); P = mad(sh, g, lo); } }
    const R = rig.rest[S], bend = mix(12, 36, sat(e * 1.3 + .8 * this.cover)) * RAD, pl = norm(pole), knuckles = fd => { const N = norm(sub(n, mul(fd, dot(n, fd)))), af = mul(cross(fd, N), K.side); return { k: norm(sub(mul(fd, Math.cos(bend)), mul(af, Math.sin(bend)))), N }; }; let fd = a.f, x = null;
    for (let i = 0; i < 5; i++) { x = rig.arm(S, mad(P, knuckles(fd).k, -R.grip), pl); fd = norm(lerp3(fd, x.f, i < 4 ? .65 : 1)); } const q = knuckles(x.f); rig.hand(S, q.k, q.N); (this.k_ = this.k_ || {})[S] = P;
  }

  // the free hand on a hole in his own body
  pressing(S, a, dt) {
    const f = this.f, mo = f.mo, rig = f.rig, s = rig.s, p = this.press, w = p.w, r = rig.rest[S], sg = S === 'L' ? 1 : -1, b = rig.b[w.part], e = b.point(w.e, [0, 0, 0]), N = b.dir(w.n, [0, 0, 0]), z = dot(N, mo.dirW([0, 0, 1])); if (z < -.1) { p.T = 0; }
    // the hand is not quite where he wants it: he leans it over until it is
    { const hb = rig.b['hand' + S], g = sub(mad(e, N, .040 * s), [hb.x, hb.y, hb.z]), o = p.o || (p.o = [0, 0, 0]); for (let i = 0; i < 3; i++) o[i] += g[i] * dt * 5 * p.k; const l = len(o); if (l > .11) for (let i = 0; i < 3; i++) o[i] *= .11 / l; }
    const v = [b.vx * dt + p.o[0], b.vy * dt + p.o[1], b.vz * dt + p.o[2]], P = add(mad(e, N, .040 * s), v), k = smooth(p.k), low = add(a.sh, mo.dirW([sg * .12 * s, -.27 * s, .02 * s])), fa = sub(P, low), kd = norm(mad(fa, N, -dot(fa, N))), Q = lerp3(a.fist, P, k), fd0 = norm(lerp3(a.k, kd, k)), nn = norm(lerp3(qrot(rig.q['hand' + S], r.n0), N, k)); rig.arm(S, mad(Q, fd0, -r.grip), norm(lerp3(norm(sub(a.el, lerp3(a.sh, a.wr, .5))), mo.dirW([sg * .6, -1, -.25]), k))); rig.hand(S, fd0, nn);
  }

  arm(S, dt) {
    if (this.armed(S)) { this.steelArm(S, dt); return; }
    const f = this.f, mo = f.mo, rig = f.rig, s = rig.s, h = this.h[S], sg = h.sg, R = rig.rest[S], a = mo.fist(S), F0 = a.fist, sh = a.sh; let P = F0.slice(), pole = norm(sub(a.el, lerp3(a.sh, a.wr, .5))), n = qrot(rig.q['hand' + S], R.n0), moved = false;
    const to = (p, w) => { if (w > .002) { P = lerp3(P, p, w); moved = true; } }, W = v => mo.dirW(v), head = [rig.b.head.x, rig.b.head.y, rig.b.head.z];
    const tired = mo.fatigue, daze = mo.daze; { const sag = .07 * tired + .16 * daze; if (sag > .002) to(add(P, W([sg * .04 * daze * s, -sag * s, 0])), 1); }
    { const k = Math.max(sat((this.weak[S] - .42) / .45), smooth(this.idle || 0)) * (1 - sat(h.act[0] * 1.5)); if (k > .01) { to(add(sh, W([sg * .09 * s, (-.50 + .01 * wob(this.t * 2, 31)) * s, .10 * s])), .85 * k); pole = lerp3(pole, W([sg * .3, -.3, -1]), .8 * k); } }
    if (this.cover > .002) { const c = this.cover * (1 - .5 * sat((this.weak[S] - .5) * 2)); to(add(head, W([sg * .075 * s, -.035 * s, .150 * s])), c); pole = lerp3(pole, W([sg * .22, -1, .30]), c); n = lerp3(n, W([sg * .55, .05, 1]), c); }
    if (this.flail > .02) { const k = this.flail * (1 - h.act[0]); to(add(sh, W([sg * (.40 + .06 * wob(this.t * 3, sg + 9)) * s, (-.12 + .16 * wob(this.t * 2.6, sg)) * s, (.28 + .10 * wob(this.t * 2.2, sg + 4)) * s])), .75 * k); pole = lerp3(pole, W([sg * .5, -.8, -.4]), .7 * k); }
    const e = h.act[0] * clamp(h.e[0], 0, 1.04); h.to = null;
    // hands that hold on: he pulls in, pushes off and swings him round with the thumb
    if (h.grip) { const st = this.steer, x = st[0], y = st[1], c = mo.toWorld([0, 0, 0]), base = add(sh, W([(-sg * .06 + x * .46) * s, (-.05 + .10 * Math.max(0, y) - .20 * Math.max(0, -y)) * s, (.40 + .20 * Math.max(0, y) - .20 * Math.max(0, -y) - .10 * Math.abs(x)) * s])); const on = this.moving; const cur = add(sh, sub(a.fist, sh)), hb = rig.b['hand' + S], now = [hb.x, hb.y, hb.z]; to(lerp3(now, base, on ? 1 : .55), 1); pole = lerp3(pole, W([sg * .55, -.9, -.2]), .9); n = lerp3(n, W([sg * .5, .8, .2]), .7); this.fit(S, P, pole, n, a, true, dt); return; }
    if (this.fetch && f.knife && f.knife.S === S) { const q = this.fetch.p, d = sub([q[0], q[1] + .035, q[2]], sh), l = len(d), full = (R.lu + R.lf) * .985 + R.grip; to(mad(sh, d, Math.min(1, full / l)), smooth(this.fetch.t / .16)); pole = lerp3(pole, W([sg * .5, .2, -1]), .8); n = lerp3(n, W([sg * .1, .9, .4]), .8); this.fit(S, P, pole, n, a, true, dt); return; }
    // the wrist behind the blade that is in him
    if (this.catch_ && this.catch_.S === S && f.foe) { const c = this.catch_.cap, q = lerp3(c.wa, c.wb, .55), d = sub(q, sh), l = len(d), full = (R.lu + R.lf) * .985 + R.grip; to(mad(sh, d, Math.min(1, full / l)), smooth(this.catch_.t / .11)); pole = lerp3(pole, W([sg * .5, -1, -.1]), .8); n = lerp3(n, W([sg * .4, .9, .2]), .8); this.fit(S, P, pole, n, a, true, dt); return; }
    if (this.press && this.press.S === S && this.press.k > .01 && e < .02) { this.pressing(S, a, dt); return; }
    // a knife in the other one: this one is held out in front, open, between him and the blade; and it pushes when that will not come out
    if (this.steel && e < .3 && !(this.wish && !(h.live > 0))) {
      const pin = this.steel.stuck, F = f.foe, off = (1 - this.cover) * (1 - e / .3); to(add(sh, W([(-sg * .010 + .02 * wob(this.t * 1.6, 21)) * s, (-.13 + .02 * wob(this.t * 1.9, 23) - .07 * tired) * s, (.335 + .025 * wob(this.t * 1.3, 27)) * s])), .85 * off); pole = lerp3(pole, W([sg * .55, -1, .05]), .8 * off); n = lerp3(n, W([sg * .75, .25, .75]), .8 * off);
      if (pin && this.haul > .2 && F && F.rig) { const c = F.rig.b.chest, q = c.point([(S === 'L' ? -1 : 1) * .09 * F.rig.s, .05 * F.rig.s, 0], [0, 0, 0]), d = norm(sub(q, sh)); to(mad(q, d, .02), .9 * smooth(this.haul)); n = lerp3(n, W([sg * .2, .95, -.3]), .8 * this.haul); }
      if (!(this.dig > .25)) { this.fit(S, P, pole, n, a, true, dt); return; }
    }
    if (this.wish && this.f.foe && this.f.foe.rig && !(h.live > 0) && !(this.cur === S && h.on)) { const q = this.spot(S), T = q.b.point(q.l, [0, 0, 0]), d = sub(T, sh), l = len(d), full = (R.lu + R.lf) * .985 + R.grip, k = Math.min(1, full / l); this.open = Math.min(1, (this.open || 0) + dt * 9); this.tryR = l - full; to(mad(sh, d, k), smooth(sat(this.wishT / .16))); pole = lerp3(pole, W([sg * .45, -1, -.1]), .8); n = lerp3(n, W([sg * .3, 1, .1]), .8); this.fit(S, P, pole, n, a, true, dt); return; }
    // the hand that is not striking keeps him down
    if (this.dig > .25 && !h.grip && this.f.foe && this.f.foe.rig) { const c = this.f.foe.rig.b.chest, q = c.point([-sg * .04 * s, 0, 0], [0, 0, 0]), k = sat((this.dig - .25) * 2.5) * (1 - sat(h.act[0] * 2)); to([q[0], q[1] + .13 * s, q[2]], k); pole = lerp3(pole, W([sg * .8, -.2, -.5]), .8 * k); n = lerp3(n, W([0, .6, .6]), .7 * k); }
    if (e > .003) {
      const G = this.goal(S, h, sh), k = h.hook, u = h.lift; h.to = G; to(G, Math.min(1, e)); const st = sat(e * 1.4) * (1 - k); pole = lerp3(pole, W([sg * .22, -1, -.05]), .8 * st); pole = lerp3(pole, W([sg * .95, .10, -.42]), k * sat(e * 1.6)); if (u > .01) pole = lerp3(pole, W([sg * .25, -.8, -.75]), u);
      const N = lerp3(W([sg * .14, 1, .05]), W([sg * .05, .86, .40]), k), N2 = lerp3(N, W([sg * .3, .75, .6]), 1 - h.up[0]); n = lerp3(n, u > .01 ? lerp3(N2, W([sg * .1, .15, 1]), u) : N2, sat(e * 1.25));
    }
    this.fit(S, P, pole, n, a, moved, dt);
  }

  // bend the arm so that the fist is there
  fit(S, P, pole, n, a, moved, dt) {
    const f = this.f, mo = f.mo, rig = f.rig, s = rig.s, sg = S === 'L' ? 1 : -1, R = rig.rest[S]; if (!moved) return; const sh = a.sh;
    // not through his own face, and not into his own shoulder
    { const eye = rig.b.head.point([0, .02 * s, -.02 * s], [0, 0, 0]), d = sub(P, eye), l = len(d), lo = .125 * s; if (l < lo) P = mad(eye, norm(add(mul(d, 1 / lo), mul(mo.dirW([sg * .35, -.3, .9]), 1.1 * (1 - l / lo)))), lo); }
    { const v = sub(P, sh), l = len(v), lo = .24 * s; if (l < lo) { const g = norm(add(mul(v, 1 / lo), mul(mo.dirW([sg * .25, -.60, .75]), 1.15 * (1 - l / lo)))); P = mad(sh, g, lo); } }
    let fd = a.f; const pl = norm(pole), was = this.k_ && this.k_[S]; for (let i = 0; i < 4; i++) { const x = rig.arm(S, mad(P, fd, -R.grip), pl); fd = norm(lerp3(fd, x.f, .65)); } const x = rig.arm(S, mad(P, fd, -R.grip), pl); rig.hand(S, norm(lerp3(x.f, a.k, .12)), norm(n)); (this.k_ = this.k_ || {})[S] = P;
  }

  // ------------------------------------------------------------------ once a frame, before physics: how strong is each arm just now
  power() {
    const f = this.f, B = f.rig.b, wk = (1 - .34 * f.mo.fatigue) * (1 - .45 * f.mo.daze) * (f.stat.power ? Math.sqrt(f.stat.power) : 1);
    const push = this.moving || LR.some(S => this.h[S].live > 0 && !this.h[S].spent) ? 1.6 : 1; for (const n of ['chest', 'belly', 'pelvis']) { B[n].aAng *= push; B[n].aLin *= push; }
    const haul = this.moving ? 1.4 : .62; for (const S of LR) { const h = this.h[S], k = wk * (1 - .6 * this.weak[S]) * (h.grip ? haul : 1), kn = this.armed(S), go = h.live > 0 && !h.spent, lax = h.spent ? (kn ? .75 : .40) : kn && this.steel.stuck ? 1.35 : 1; for (const n of ['uarm', 'farm', 'hand']) { const b = B[n + S]; b.aLin *= k * lax * (go ? 1.7 : 1); b.aAng *= k; b.im = 1 / (b.m * (go ? (n === 'hand' ? 1.9 : n === 'farm' ? 1.35 : 1) : 1)); } const b = B['hand' + S], c = B.chest; h.v = Math.hypot(b.vx - c.vx, b.vy - c.vy, b.vz - c.vz); }
  }
  curl(S) { const h = this.h[S]; if (this.armed(S)) return .94; if (h.grip) return .82; if (this.press && this.press.S === S) return mix(1, .28, this.press.k); return this.fetch && this.f.knife && this.f.knife.S === S ? .2 : this.wish || this.catch_ && this.catch_.S === S ? .25 : this.steel && !(h.live > 0) && this.cover < .5 ? .42 : 1; }
}
