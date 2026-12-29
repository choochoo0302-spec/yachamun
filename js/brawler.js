// The other man's head for a bare-handed fight. He has the same two hands on the same two sticks as the player and nothing else:
// he decides where to stand, moves his thumbs, and physics does the rest.
import { mix, sat, clamp, wob } from './math.js';

// thumb paths, x outwards from the middle of the body, y up; [seconds, x, y]
const PATH = {
  S: q => [[0, 0, 0], [.055 * q, .05, 1], [.15 * q, .05, 1], [.22 * q, 0, 0]],
  H: q => [[0, 0, 0], [.08 * q, .92, .25], [.17 * q, .95, .25], [.25 * q, .5, .85], [.31 * q, -.35, .93], [.38 * q, -.6, .7], [.45 * q, 0, 0]],
  W: q => [[0, 0, 0], [.12 * q, 1, .05], [.40 * q, 1, .05], [.50 * q, .5, .85], [.56 * q, -.4, .92], [.66 * q, -.8, .5], [.76 * q, 0, 0]],
  U: q => [[0, 0, 0], [.09 * q, .05, -.85], [.18 * q, .05, -.85], [.26 * q, .08, 1], [.36 * q, .08, 1], [.43 * q, 0, 0]],
  B: q => [[0, 0, 0], [.06 * q, .05, -1], [.18 * q, .05, -1], [.26 * q, 0, 0]],
  R: q => [[0, 0, 0], [.09 * q, .9, -.35], [.18 * q, .9, -.35], [.27 * q, .3, -.92], [.36 * q, -.2, -.9], [.44 * q, 0, 0]],
};
// l front hand, r rear hand; kind; pause before the next
const BOOK = {
  jab: ['lS'], double: ['lS', 'lS'], one2: ['lS', 'rS'], one23: ['lS', 'rS', 'lH'], crossHook: ['rS', 'lH'], body: ['lS', 'rB'], gut: ['lR', 'lH'], upper: ['rU', 'lH'], haymaker: ['rW'], flurry: ['rH', 'lH', 'rH', 'lH'], lead: ['lH', 'rS'],
};

// nobody stands on a dying man: a step off whatever lies under his feet, and there he stays
const LIES = ['head', 'chest', 'belly', 'pelvis', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
export function apart(me, foe, far = 9) { const p = me.pos(), B = foe.rig.b; let l = 9, n = B.pelvis; for (const k of LIES) { const b = B[k], d = Math.hypot(b.x - p[0], b.z - p[2]); if (d < l) { l = d; n = b; } } const q = l || 1, e = l < .62 ? -.95 * clamp((.62 - l) / .14, 0, 1) : l > far ? Math.min(.8, (l - far) * 2) : 0; me.walk((n.x - p[0]) / q * e, (n.z - p[2]) / q * e); }
export class Brawler {
  constructor(me, cfg, ease = 1) { this.me = me; this.c = cfg; this.ease = ease; this.m = { near: .86, hit: 1.12, start: 1.36, lose: 1.40, wide: .06, flee: 0, pause: 1 }; this.reset(); }
  reset() { this.wait = .7 + .5 * Math.random(); this.q = []; this.cur = null; this.t = 0; this.side = 0; this.sideT = 0; this.io = 0; this.gT = 0; this.back = 0; this.seen = 0; this.todo = null; this.grabT = 5 + 7 * Math.random(); this.haul = null; this.lt = 0; this.kickT = 1.5; this.pound = 0; this.mood = Math.random() * 9; if (this.me.hands) for (const S of ['L', 'R']) this.me.hands.drive(S, 0, 0, false); }

  pick() {
    const p = { ...this.c.plan }, me = this.me, foe = me.foe; if (foe.hands && foe.hands.cover > .5) { p.body = (p.body || 0) + 4; p.gut = (p.gut || 0) + 3; p.upper = (p.upper || 0) + 2; delete p.jab; } if (me.wind < 38) { delete p.flurry; delete p.one23; } if (foe.wake < .5) { p.haymaker = (p.haymaker || 0) + 2; p.flurry = (p.flurry || 0) + 1; }
    let s = 0; for (const k in p) if (BOOK[k]) s += p[k]; let r = Math.random() * s; for (const k in p) if (BOOK[k] && (r -= p[k]) <= 0) return BOOK[k]; return BOOK.jab;
  }
  thumb(role, kind, q) { const mo = this.me.mo, S = role === 'l' ? mo.lead : mo.rear; this.cur = { S, path: PATH[kind](q), t: 0, kind }; }

  update(dt) {
    const me = this.me, foe = me.foe, c = this.c, mo = me.mo, H = me.hands; this.t += dt; if (!H) return; me.spent = false;
    if (!me.up) { H.want(false); for (const S of ['L', 'R']) H.drive(S, 0, 0, false); me.cover_ = false; me.walk(0, 0); this.q = []; this.cur = null; return; }
    const p = me.pos(), g = foe.pos(), dx = g[0] - p[0], dz = g[2] - p[2], d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, gap = d / ((me.rig.s + foe.rig.s) / 2); this.wait -= dt; this.gT -= dt; this.back -= dt; this.sideT -= dt; this.grabT -= dt; this.kickT -= dt; this.lt -= dt;
    const dazed = mo.daze > .4, standing = foe.state === 'fight' || foe.state === 'rise' && foe.riseT > 1.4;
    if (this.sideT < 0) { this.side = Math.random() < .4 ? 0 : (Math.random() < .5 ? 1 : -1) * (.6 + .5 * Math.random()); this.sideT = .4 + .9 * Math.random(); this.io = (Math.random() - .5) * .22; }

    // --- he is down, or out, or dead
    if (!standing) { this.over(dt, foe, p, g); return; } this.pound = 0;

    // --- what is coming at me?
    let coming = 0; if (foe.hands && gap < 1.45 + this.m.flee * .25) for (const S of ['L', 'R']) { const h = foe.hands.h[S]; if (h.live > 0 && !h.spent || h.on && h.az[0] > .7 && h.e[0] > .5) coming = Math.max(coming, h.id || 1) } if (foe.mo.kick) coming = 1e6 + (foe.mo.kick.id || (foe.mo.kick.id = Math.random()));
    if (coming && coming !== this.seen) {
      this.seen = coming; const r = Math.random(), wit = c.guard * (1 - .6 * mo.daze) * this.ease * (this.cur ? .25 : 1.25), t = c.react * (.55 + .5 * Math.random()); if (r < wit) this.todo = { t, act: 'cover' }; else if (r < wit + c.slip * (1 - mo.daze)) this.todo = { t: t * .7, act: Math.random() < .6 ? 'slip' : 'duck' }; else if (r < wit + c.slip + .12) this.todo = { t, act: 'back' };
    }
    if (this.todo && (this.todo.t -= dt) <= 0) { const a = Math.random() < this.m.flee ? 'back' : this.todo.act; this.todo = null; if (a === 'back' && this.m.flee) this.leap(fx, fz, p); if (a === 'cover') { this.gT = .30 + .35 * Math.random(); } else if (a === 'back') this.back = .40; else { this.lt = .30; this.leaning = a === 'duck' ? [0, .9] : [Math.random() < .5 ? 1 : -1, .15]; } if (Math.random() < c.nerve * .8) this.wait = Math.min(this.wait, .30); }
    const cover = (this.gT > 0 || dazed && !this.cur) && !H.grips; me.cover_ = cover && !this.cur; me.lean(...(this.lt > 0 ? this.leaning : [0, 0]));

    // --- held, or holding
    if (H.grips) { this.wrestle(dt, foe, fx, fz, gap); return; }
    if (me.heldBy) { if (!this.cur && this.wait < .2) { this.wait = .35 + .3 * Math.random(); const o = Math.random(); if (o < .30 && this.grabT < 1) { H.want(true); this.grabT = 4; } else this.thumb(Math.random() < .5 ? 'l' : 'r', o < .6 ? 'U' : o < .85 ? 'H' : 'B', 1); } this.play(dt); me.walk(-fx * .9 + fz * this.side * .5, -fz * .9 - fx * this.side * .5); return; }

    // --- feet
    let want = c.gap + this.m.wide; if (this.q.length || this.cur) want = this.m.near; if (dazed) want = 1.75; if (this.back > 0) want = 1.6; if (me.wind < 20) want = Math.max(want, 1.5); if (H.wish) want = .70; want += this.io; const err = gap - want; let f = clamp(err * 3.4, -1, 1); if (Math.abs(err) < .05) f = 0; let sd = this.side * (this.q.length ? .2 : .55);
    if (Math.hypot(p[0], p[2]) > me.world.radius - 1.0 && f < 0) { f *= .3; sd = this.side || 1; }
    const v = f > 0 ? 1.30 : 1.15; me.walk(fx * f * v + fz * sd * .9, fz * f * v - fx * sd * .9); this.act(dt, gap, cover, foe, false);
  }

  // out of reach in one go, or to the side when there is no room behind him
  leap(fx, fz, p) { const me = this.me, r = Math.hypot(p[0], p[2]), out = r > .1 ? -(p[0] * fx + p[2] * fz) / r : 0; let x = -fx, z = -fz; if (r > 2.7 && out > .2) { const s = p[0] * z - p[2] * x > 0 ? 1 : -1; [x, z] = [mix(x, z * s, .8), mix(z, -x * s, .8)]; } if (me.wind > 8 && !me.holding) { me.wind -= 4; me.mo.hop = .22; me.mo.dodge = [x * 2.0, z * 2.0]; } }

  // --- hands
  act(dt, gap, cover, foe, edge) {
    const me = this.me, c = this.c, mo = me.mo, H = me.hands; if (this.cur) { this.play(dt); return; } for (const S of ['L', 'R']) H.drive(S, 0, 0, false); if (cover || mo.kick) { this.q = []; return; } if (H.wish) return;
    if (this.q.length) { if (gap > this.m.lose) { this.q = []; return; } if (this.wait <= 0 && gap < this.m.hit) { const m = this.q.shift(); this.thumb(m[0], m[1], c.load * (.85 + .3 * Math.random()) / Math.min(1.2, this.ease + .1) * (1 + .3 * mo.fatigue)); this.wait = .02; if (!this.q.length) this.rested = false; } return; }
    if (this.wait > 0) return;
    if (!this.rested) { this.rested = true; const [a, b] = c.rest; this.wait = mix(b, a, sat(c.nerve * .7 + (foe.mo.daze > .4 ? .6 : 0) + Math.random() * .3)) * .8 / this.ease * this.m.pause; if (Math.random() < .3) this.back = .3; return; }
    if (gap < this.m.start && me.wind > 12) {
      if (this.kickT < 0 && gap > .85 && Math.random() < c.kick * 1.6) { if (me.kickOut()) { this.kickT = 2.4; this.wait = .7; return; } }
      if (this.grabT < 0 && gap < 1.15 && Math.random() < (c.grab ?? .22)) { H.want(true); this.grabT = 9 + 9 * Math.random(); this.haul = null; return; }
      this.q = this.pick().slice(); this.rested = true; this.wait = 0;
    } else this.wait = .06;
  }
  play(dt) { const k = this.cur, H = this.me.hands; if (!k) return; k.t += dt; const P = k.path, L = P[P.length - 1]; if (k.t >= L[0]) { H.drive(k.S, 0, 0, false); this.cur = null; return; } let i = 1; while (P[i][0] < k.t) i++; const a = P[i - 1], b = P[i], u = (k.t - a[0]) / (b[0] - a[0]), sg = k.S === 'L' ? 1 : -1; H.drive(k.S, (a[1] + (b[1] - a[1]) * u) * sg, a[2] + (b[2] - a[2]) * u, true); }

  // he has hold of him: drag him about, throw him, or hit him with the free hand
  wrestle(dt, foe, fx, fz, gap) {
    const me = this.me, H = me.hands; if (!this.haul) { const r = Math.random(); this.haul = { t: 0, end: 1.0 + 1.2 * Math.random(), kind: r < .45 && H.grips === 2 ? 'throw' : r < .8 ? 'hit' : 'drive', x: Math.random() < .5 ? 1 : -1, y: Math.random() < .5 ? -.8 : -.2 }; } const h = this.haul; h.t += dt;
    if (h.kind === 'hit' && H.grips === 2) H.let_(Math.random() < .5 ? me.mo.rear : me.mo.rear); if (h.kind === 'hit') { if (!this.cur && this.wait < 0) { this.wait = .28 + .25 * Math.random(); const S = H.held('L') ? 'R' : 'L'; this.cur = { S, path: PATH[Math.random() < .5 ? 'U' : 'H'](1), t: 0, kind: 'U' }; } if (this.cur) this.play(dt); H.pullBy(0, 0); me.walk(fz * h.x * .3, -fx * h.x * .3); }
    else { const on = h.t > .22; H.pullBy(on ? (h.kind === 'throw' ? h.x : 0) : 0, on ? (h.kind === 'throw' ? h.y : .9) : 0); if (h.kind === 'throw') me.walk(fz * h.x * -.7 - fx * .3, -fx * h.x * -.7 - fz * .3); else me.walk(fx * 1.2, fz * 1.2); }
    if (h.t > h.end || foe.state !== 'fight') { H.want(false); H.let_(); this.haul = null; this.wait = .4; this.cur = null; }
  }

  // he is on the ground: go down after him, tread on him, or stand off and let him get up. Nobody keeps at it for ever, and nobody lets another man hang on his leg
  over(dt, foe, p, g) {
    const me = this.me, H = me.hands, c = this.c, mean = c.mean ?? .5; H.want(false); if (this.pound === 0) { this.pound = Math.random() < mean ? 1 : -1; this.boots = Math.random() < .30 + .25 * mean; this.late = Math.random() < mean * .45; this.poundT = 1.2 + 3.0 * mean * (.6 + .8 * Math.random()); this.wait = .35; this.kickT = Math.min(this.kickT, .5); }
    if (foe.dead || foe.dying > 0) { for (const S of ['L', 'R']) H.drive(S, 0, 0, false); this.cur = null; me.cover_ = false; me.spent = true; me.lean(0, 0); apart(me, foe, 1.1); return; }      // he hears it too: that one is going by himself
    if (this.wasOut && foe.state === 'down') this.pound = 0; this.wasOut = foe.state === 'ko';
    // out cold. He gets his breath and looks at him for a moment; then he goes down to end it, as long as he has the stomach for it
    if (foe.state === 'ko' && this.coldN !== foe.kos) { this.coldN = foe.kos; this.pound = 1; this.late = false; this.boots = Math.random() < .28 + .25 * mean; this.stare = .7 + 1.5 * (1 - mean) * (.5 + Math.random()); this.poundT = this.stare + 2.2 + 4.2 * mean * (.7 + .6 * Math.random()); this.wait = this.stare; this.kickT = Math.max(this.kickT, this.stare); } this.stare = Math.max(0, (this.stare || 0) - dt);
    const h = foe.headPos(), dx = h[0] - p[0], dz = h[2] - p[2], d = Math.hypot(dx, dz) || 1, held = !!me.heldBy; me.cover_ = false; me.lean(0, 0); this.poundT -= dt; if (held && foe.state === 'down') { if (!this.clung) { this.clung = Math.random() < .55 ? 2 : 1; } if (this.clung === 2) { for (const S of ['L', 'R']) H.drive(S, 0, 0, false); this.cur = null; me.walk(-dx / d * 1.1, -dz / d * 1.1); if (this.kickT < 0 && me.stable && me.kickOut()) this.kickT = 1.1 + .8 * Math.random(); return; } this.pound = 1; this.boots = false; this.poundT = Math.max(this.poundT, .8); } else { this.clung = 0; if (this.poundT < 0) this.pound = -1; }      // on his leg: he tears himself loose and treads on him, or goes down after him
    const rest = () => { for (const S of ['L', 'R']) H.drive(S, 0, 0, false); this.cur = null; }, go = (w, v) => { const e = clamp((d - w) * 2, -1, 1) * v; me.walk(dx / d * e, dz / d * e); };
    if (foe.state === 'rise') { if (this.pound > 0 && this.late && foe.riseT > .45 && me.stable) { if (this.cur) this.play(dt); else if (d < 1.02) { this.late = false; this.thumb('r', Math.random() < .5 ? 'H' : 'U', 1.1); } go(.86, 1.1); return; } if (this.cur) this.play(dt); else rest(); go(1.55, 1.1); return; }
    if (this.pound < 0) { rest(); go(1.75, 1); return; } if (this.stare > 0) { rest(); go(1.15, .8); return; }
    if (this.boots) { rest(); const B = foe.rig.b, n = [B.chest, B.belly, B.pelvis, B.thighL, B.thighR].reduce((q, b) => { const l = Math.hypot(b.x - p[0], b.z - p[2]); return l < q.l ? { l, b } : q; }, { l: 9 }), ux = (n.b.x - p[0]) / (n.l || 1), uz = (n.b.z - p[2]) / (n.l || 1), e = clamp((n.l - .62) * 2.6, -1, 1); me.walk(ux * e * 1.2, uz * e * 1.2); if (this.kickT < 0 && n.l < .92 && me.stable && me.kickOut()) this.kickT = 1.0 + 1.1 * Math.random(); return; }
    if (d > .74) { me.walk(dx / d * 1.2, dz / d * 1.2); if (!this.cur) return; } else me.walk(0, 0);
    if (this.cur) this.play(dt); else if (this.wait < 0 && me.mo.kn > .7) { this.thumb(Math.random() < .5 ? 'l' : 'r', Math.random() < .7 ? 'S' : 'H', 1.15); this.wait = .30 + .35 * Math.random(); } else if (me.mo.kn <= .7) H.drive('R', 0, .3, true);
  }
}

// ------------------------------------------------------------------ with a knife
// The same man, with one thing to think about: twenty centimetres of steel. He keeps farther off, comes in on one step and goes out on the next,
// draws the other's arm out with half a thrust, and when he has hold of somebody he does not let go before he has used it
const CUTS = {
  T: q => [[0, 0, 0], [.05 * q, .04, .85], [.17 * q, .04, .85], [.25 * q, 0, 0]],
  N: q => [[0, 0, 0], [.05 * q, .02, 1], [.17 * q, .02, 1], [.25 * q, 0, 0]],
  G: q => [[0, 0, 0], [.05 * q, .06, -.95], [.18 * q, .06, -.95], [.26 * q, 0, 0]],
  M: q => [[0, 0, 0], [.05 * q, .08, -.35], [.17 * q, .08, -.35], [.25 * q, 0, 0]],
  X: q => [[0, 0, 0], [.10 * q, .95, .12], [.17 * q, .95, .12], [.24 * q, .25, .60], [.30 * q, -.80, .35], [.38 * q, -.90, .05], [.46 * q, 0, 0]],
  Z: q => [[0, 0, 0], [.09 * q, -.95, .10], [.15 * q, -.95, .10], [.23 * q, .10, .55], [.30 * q, .90, .25], [.36 * q, .95, .05], [.44 * q, 0, 0]],
  F: q => [[0, 0, 0], [.05 * q, .02, .46], [.10 * q, .02, .46], [.16 * q, 0, 0]],
};
const LESSONS = { poke: ['T'], high: ['N'], low: ['G'], mid: ['M'], two: ['T', 'G'], three: ['M', 'M', 'G'], cut: ['X'], cross: ['X', 'Z'], back: ['Z', 'M'], lie: ['F', 'G'], lure: ['F', 'X'] };
export class Blader extends Brawler {
  constructor(me, cfg, ease) { super(me, { ...cfg, kick: cfg.kick * .7 }, ease); this.m = { near: .98, hit: 1.26, start: 1.62, lose: 1.72, wide: .30, flee: .45, pause: 1.55 }; const n = cfg.nerve, w = cfg.slip; this.book = { poke: 3, high: 1.2, low: 2.4, mid: 2.4, two: 1 + 2 * n, three: .4 + 2 * n, cut: 1.8, cross: .6 + n, back: .8, lie: .5 + 3 * w, lure: .3 + 2.4 * w }; }
  get steel() { const K = this.me.knife; return K && !K.lost ? K : null; }
  pick() { if (!this.steel) return super.pick(); let s = 0; for (const k in this.book) s += this.book[k]; let r = Math.random() * s; for (const k in this.book) if ((r -= this.book[k]) <= 0) return LESSONS[k].map(x => '.' + x); return ['.T']; }
  thumb(role, kind, q) { const K = this.steel; if (!K) return super.thumb(role, CUTS[kind] ? 'S' : kind, q); this.cur = { S: K.S, path: (CUTS[kind] || CUTS[{ B: 'G', U: 'G', H: 'X', W: 'X', R: 'G' }[kind] || 'T'])(q * 1.06), t: 0, kind }; }
  update(dt) {
    const K = this.steel, me = this.me, foe = me.foe; if (!K) this.m.wide = .06, this.m.near = .86, this.m.hit = 1.12;
    // the blade is in: he works it, or has it out again; his own body with a blade in it goes the other way
    const mine = K && K.stuck, his = foe.knife && foe.knife.stuck; if (his && me.up && !this.cur) { this.back = Math.max(this.back, .25); this.q = []; } if (mine && mine.t > .5) { this.cur = null; this.q = []; for (const S of ['L', 'R']) me.hands.drive(S, 0, 0, false); if (mine.t > 1.3 && this.kickT < .6 && me.kickOut()) this.kickT = 2; }
    // it lies on the floor: when there is room he goes and gets it
    if (!K && me.knife && me.up) { const L = me.held && me.held.loose; if (me.hands.fetch) { const p = me.pos(), g = me.hands.fetch.p, d = Math.hypot(g[0] - p[0], g[2] - p[2]) || 1, v = clamp((d - .26) * 4, 0, 1.3); me.walk((g[0] - p[0]) / d * v, (g[2] - p[2]) / d * v); return; } if (L && L.t > .6 && !me.heldBy && !me.hands.grips) { const p = me.pos(), q = foe.pos(), g = L.g, d = Math.hypot(g[0] - p[0], g[2] - p[2]) || 1, far = Math.hypot(q[0] - g[0], q[2] - g[2]), gap = Math.hypot(q[0] - p[0], q[2] - p[2]); if (far > .9 && gap > 1.0 || !foe.up) { this.cur = null; this.q = []; for (const S of ['L', 'R']) me.hands.drive(S, 0, 0, false); me.cover_ = false; if (d < .62) { me.walk(0, 0); me.hands.fetch = { t: 0, p: g }; } else me.walk((g[0] - p[0]) / d * 1.5, (g[2] - p[2]) / d * 1.5); return; } } }
    super.update(dt); if (K && !this.cur && !this.q.length && this.rested && this.wait > .5 && this.hadGo) { this.back = .30; this.hadGo = false; } if (this.cur) this.hadGo = true;
  }
  wrestle(dt, foe, fx, fz, gap) {
    const K = this.steel, H = this.me.hands; if (!K) { super.wrestle(dt, foe, fx, fz, gap); return; }
    const h = this.haul || (this.haul = { t: 0, end: 1.1 + 1.5 * Math.random(), n: 0, x: Math.random() < .5 ? 1 : -1 }); h.t += dt; if (!this.cur && this.wait < 0) { this.wait = .16 + .22 * Math.random(); this.thumb('r', Math.random() < .6 ? 'G' : 'M', .95); h.n++; } if (this.cur) this.play(dt); this.me.walk(fx * .35 + fz * h.x * .35, fz * .35 - fx * h.x * .35); if (h.t > h.end || foe.state !== 'fight') { H.want(false); H.let_(); this.haul = null; this.wait = .35; this.cur = null; this.back = .4; }
  }
}
