// A man on the ground who has not had enough. Down there nothing moves him but his own limbs against the floor and against the other man:
// he rocks and clutches himself, kicks up from his back, swings at whatever stands over him, takes hold of a leg, drags himself away on his
// elbows, gets halfway up and sinks down again. How much of that he has in him, and for how long, comes from how clear his head still is.
import { add, sub, mul, mad, lerp3, norm, len, dot, cross, mix, sat, clamp, ease, smooth, qmul, qinv, qx, qy, euler, wob } from './math.js';

const LR = ['L', 'R'], UP = [0, 1, 0], other = S => S === 'L' ? 'R' : 'L';
const flat = v => { const l = Math.hypot(v[0], v[2]) || 1; return [v[0] / l, 0, v[2] / l]; };

export class Ground {
  constructor(f) { this.f = f; this.ask = { move: null, hit: 0, grab: 0, kick: 0 }; this.reset(); }
  reset() { this.t = 0; this.act = null; this.cool = .2; this.need = 0; this.slips = 0; this.long = 0; this.agains = 0; this.kick = null; this.moan = 1; this.back = 1; this.asked = 0; this.ask.move = null; this.ask.hit = this.ask.grab = this.ask.kick = 0; }
  // how clear his head is, and how much strength is left in him
  get wits() { return this.f.wake ?? 1; }
  get vigour() { return clamp(.38 + .72 * this.wits, .38, 1) * (1 - .30 * this.f.mo.fatigue); }

  // he has just gone down: how long until his legs answer again
  begin(slipped) {
    const f = this.f, w = this.wits; this.act = null; this.kick = null; this.t = 0; this.cool = .10 + .35 * (1 - w); if (!slipped) { this.slips = 0; this.long = 0; this.agains = 0; }
    this.need = (slipped ? .7 + 1.1 * Math.random() : .30 + 3.1 * sat((.68 - w) / .5) + 1.0 * sat((f.hurtBody || 0) - .5) + .7 * f.mo.fatigue) * (f.byHand ? .70 : 1);
  }

  // every blow he takes down here costs him time, and a good one breaks off whatever he was trying
  struck(k) { this.t = Math.max(0, this.t - (this.f.byHand ? .28 : .55) * k * (1 - sat((this.long - 4) / 6)));      // but nobody can be kept down like that for ever
    const a = this.act; if (a && a.k !== 'cover' && a.k !== 'hold' && Math.random() < .45 * k) { this.act = null; this.kick = null; this.start('cover', .35 + .3 * Math.random()); } this.moan = Math.min(this.moan, .15); }

  // ------------------------------------------------------------------ once a frame, before physics: shape and strength of the whole body
  update(dt) {
    const f = this.f, rig = f.rig, B = rig.b, s = rig.s, P = B.pelvis, C = B.chest, k = this.vigour; this.t += dt; this.long = (this.long || 0) + dt; this.cool -= dt; this.moan -= dt; this.asked = Math.max(0, this.asked - dt);
    this.axis = norm(sub([C.x, C.y, C.z], [P.x, P.y, P.z])); this.back = (C.dir([0, 0, 1], [0, 0, 0])[1] + P.dir([0, 0, 1], [0, 0, 0])[1]) / 2; this.mid = [(C.x + P.x) / 2, (C.y + P.y) / 2, (C.z + P.z) / 2]; this.low = C.y < .52 * s && P.y < .46 * s;
    f.curlUp(.8); this.free(200 * k); this.look();
    const see = this.see(); if (f.byHand) { this.obey(see, dt); if (f.state !== 'down') return; } if (!this.act && this.cool <= 0) this.choose(see);
    const a = this.act; if (a) { a.t += dt; if (a.t >= a.T || this[a.k](a, dt, k, see) === false) { this.act = null; this.kick = null; this.cool = a.next ?? .08 + .5 * Math.random() * (1.25 - this.wits); } } else this.lull(dt, k);
    if (this.moan <= 0) { this.moan = 1.1 + 1.9 * Math.random(); f.hands && f.hands.events.push({ kind: 'groan', big: .25 + .4 * (1 - this.wits) }); }
  }
  // what is near him: the other man's legs and head, and how far off they are
  see() {
    const f = this.f, foe = f.foe, B = f.rig.b, o = { near: 9, up: false }; if (!foe || !foe.rig || !foe.rig.b) return o; const F = foe.rig.b, d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); o.up = foe.state === 'fight' || foe.state === 'rise'; o.knee = o.up && foe.mo.kn > .45;
    let bl = 9; for (const S of LR) for (const n of ['shin', 'thigh']) { const l = Math.min(d(F[n + S], B.chest), d(F[n + S], B.pelvis)); o.near = Math.min(o.near, l); if (n === 'shin') { const h = d(F[n + S], B.chest); if (h < bl) { bl = h; o.leg = S; } } } o.reach = bl; o.head = d(F.head, B.chest); o.to = flat([foe.rig.b.pelvis.x - this.mid[0], 0, foe.rig.b.pelvis.z - this.mid[2]]); return o;
  }

  // ------------------------------------------------------------------ what next?
  start(k, T, more) { this.act = { k, T, t: 0, ph: Math.random() * 6.28, S: Math.random() < .5 ? 'L' : 'R', ...more }; return true; }
  choose(o) {
    const f = this.f, w = this.wits, W = {}; if (this.t > this.need && f.canRise !== false && (!o.knee || Math.random() < (this.long > 8 ? .9 : .5)) && this.rise()) return;
    const mine = f.byHand; if (f.held_ || f.hands && f.hands.grips) return this.start('hold', 3.4);
    if (o.up && o.near < 1.25 && !mine) {
      if (this.back > -.15) W.stamp = 3.0; if (o.head < 1.0) W.swing = 3.6; else if (o.reach < 1.0) W.swing = 1.0; if (o.reach < .95 && !o.knee) W.grab = 2.6; if (o.knee && o.head < 1.15) { W.shove = 3.4; W.stamp = (W.stamp || 0) * .4; } W.crawl = .3 + 1.2 * this.clear(o); W.cover = f.sinceHit < .7 ? 2.4 : .3; W.rock = .5 + 1.2 * (1 - w);
    } else { W.rock = 2.4; W.cover = f.sinceHit < .6 ? 1.5 : .1; if (!mine) W.crawl = (o.up && o.near < 2.6 ? 2.2 : .7) * (.25 + .75 * this.clear(o)); }
    if (w < .16) { W.rock = 3; W.stamp = (W.stamp || 0) * .4; W.swing = (W.swing || 0) * .5; } let sum = 0; for (const n in W) sum += W[n]; let r = Math.random() * sum; for (const n in W) if ((r -= W[n]) <= 0) return this.go(n, o);
  }
  // is the way out where his head is?
  clear(o) { const a = flat(this.axis); return o.up ? sat((-(a[0] * o.to[0] + a[2] * o.to[2]) + .55) / .8) : 1; }
  go(n, o) {
    const q = 1.35 - .35 * this.vigour; if (n === 'rock') return this.start('rock', (.9 + .9 * Math.random()) * (this.back < -.2 ? 1.35 : 1)); if (n === 'cover') return this.start('cover', .4 + .4 * Math.random());
    if (n === 'stamp') return this.start('stamp', .62 * q, { q, next: .05 + .25 * Math.random() }); if (n === 'swing') return this.start('swing', .50 * q, { q, next: .04 + .2 * Math.random() }); if (n === 'grab') return this.start('grab', .95, { next: .1 }); if (n === 'shove') return this.start('shove', .74 * q, { q, next: .10 + .2 * Math.random() });
    if (n === 'crawl') { const a = o.up ? mul(o.to, -1) : flat(this.axis), t = (Math.random() - .5) * 1.1, c = Math.cos(t), s = Math.sin(t), dir = [a[0] * c + a[2] * s, 0, a[2] * c - a[0] * s]; if (this.back > .20 && o.up && this.clear(o) > .6 && Math.random() < .75) return this.start('scoot', 1.2 + 1.2 * Math.random(), { dir: mul(o.to, -1) }); return this.back > .05 ? this.start('roll', 1.1, { dir, sg: this.side(dir), next: 0, then: true }) : this.start('crawl', 1.3 + 1.3 * Math.random(), { dir }); }
  }
  side(dir) { const x = cross(this.axis, UP); return dot(x, dir) > 0 ? 1 : -1; }
  // the player's own thumbs: what they ask for comes before anything else
  obey(o, dt) {
    const A = this.ask, busy = this.act && !/rock|cover|crawl|scoot/.test(this.act.k); if (A.move) { this.t += dt * .6; this.asked = .5; } if (A.hit || A.kick || A.grab) this.t += .10;
    if (!busy && this.t > this.need && this.f.canRise !== false && !this.f.hands.grips && !(o.knee && o.near < .62)) { A.hit = A.grab = A.kick = 0; A.move = null; this.asked = 1; this.rise(); return; }      // as soon as his legs answer, he is up
    if (!busy) {
      const close = o.up && o.head < 1.15, feet = o.up && o.near < 1.3 && !(o.knee && close);
      if (A.kick) { this.asked = 1; this.go(feet || !close ? 'stamp' : 'shove', o); } else if (A.hit) { this.asked = 1; this.go(close || o.reach < .80 && this.back < .1 ? 'swing' : 'stamp', o); } else if (A.grab) { this.asked = 1; if (this.f.hands.grips) this.f.hands.let_(); else this.go('grab', o); }
      else if (A.move && this.t < this.need && (!this.act || !/crawl|roll|scoot/.test(this.act.k))) { const dir = flat(A.move); if (this.back > .20 && dot(dir, flat(this.axis)) > .2) this.start('scoot', .9, { dir }); else if (this.back > .05) this.start('roll', 1.1, { dir, sg: this.side(dir), next: 0 }); else this.start('crawl', .9, { dir }); } else if (A.move && this.act && this.act.k === 'crawl' && this.t < this.need) { this.act.dir = flat(A.move); this.act.T = Math.max(this.act.T, this.act.t + .2); }
    } A.hit = A.grab = A.kick = 0; A.move = null;
  }
  // up again, or so he thinks
  rise() { const f = this.f, w = this.wits, bad = (.85 * sat((.42 - w) / .28) + .15 * sat(f.mo.fatigue * 1.4 - .6)) * (this.slips > 1 ? .3 : 1) * (f.byHand && this.asked > 0 ? .6 : 1); if (f.hands && f.hands.grips) f.hands.let_(); f.getUp(); f.failAt = Math.random() < bad ? .45 + .75 * Math.random() : 0; f.slow = mix(.58, 1, sat(w * 1.5)) * (f.byHand ? 1.18 : 1); return true; }

  // ------------------------------------------------------------------ strength: each joint by name, everything else hangs
  free(tone) { const { rig } = this.f; rig.tense(0, tone); for (const n in rig.j) { const j = rig.j[n]; j.kp = 14; j.kd = 45; } }
  firm(names, tone, kp = 14) { const { j } = this.f.rig; for (const n of names) { const a = j[n]; if (a) { a.tone = tone; a.kp = kp; } } }
  // what touches the floor pushes him along, never faster than he can drag himself
  heave(dir, speed, most, dt) { if (!this.low) return; const L = this.f.rig.list; let v = 0, m = 0; for (const b of L) { v += b.m * (b.vx * dir[0] + b.vz * dir[2]); m += b.m; } const a = clamp((speed - v / m) * 9, -most * .3, most) * dt; for (const b of L) { b.vx += dir[0] * a; b.vz += dir[2] * a; } }
  // the same for turning over or round: a push with a hand or a heel, about the line `ax`
  turn(ax, speed, most, dt) { if (!this.low) return; const f = this.f, B = f.rig.b, w = (B.chest.wx + B.pelvis.wx) / 2 * ax[0] + (B.chest.wy + B.pelvis.wy) / 2 * ax[1] + (B.chest.wz + B.pelvis.wz) / 2 * ax[2], d = clamp((speed - w) * .22, -most * dt, most * dt), c = this.mid; for (const b of f.rig.list) { const x = b.x - c[0], y = b.y - c[1], z = b.z - c[2]; b.vx += (ax[1] * z - ax[2] * y) * d; b.vy += (ax[2] * x - ax[0] * z) * d; b.vz += (ax[0] * y - ax[1] * x) * d; b.wx += ax[0] * d; b.wy += ax[1] * d; b.wz += ax[2] * d; } }
  // arms and knees under him lift what they can: chest and head up to a height, as far as his strength goes
  raise(y, most, dt, hips = .45) { if (!this.low) return; const B = this.f.rig.b, c = B.chest, a = clamp((y - c.y) * 80 - c.vy * 14, 0, most) * dt; for (const n of ['chest', 'head', 'uarmL', 'uarmR', 'belly', 'pelvis']) B[n].vy += a * (n === 'belly' ? .7 : n === 'pelvis' ? hips : 1); }
  // bring his length into line with a direction, lying flat; feet: the feet point there instead of the head
  face(dir, dt, most, feet) { const a = flat(this.axis), g = feet ? [-a[0], 0, -a[2]] : a, e = Math.atan2(g[2] * dir[0] - g[0] * dir[2], g[0] * dir[0] + g[2] * dir[2]); this.turn(UP, clamp(e * 3, -2.6, 2.6), most, dt); return Math.abs(e); }

  // rolls about his own length until his chest looks at a point
  toward(P, dt, most, sg = 1) { const B = this.f.rig.b, ax = this.axis, f = norm(add(B.chest.dir([0, 0, 1], [0, 0, 0]), B.pelvis.dir([0, 0, 1], [0, 0, 0]))), d = sub(P, this.mid), p = sub(d, mul(ax, dot(d, ax))), l = len(p); if (l < .05) return 0; const t = mul(p, 1 / l); let e = Math.atan2(dot(cross(f, t), ax), dot(f, t)); if (Math.abs(e) > 2.3) e = sg * Math.abs(e); this.turn(ax, clamp(e * 4, -4.6, 4.6), most, dt); return Math.abs(e); }      // lying the wrong way up either way round will do, but only one of them at a time

  // ------------------------------------------------------------------ shape
  trunk(bend, twist, side) { const { rig } = this.f, q = rig.q, E = k => euler(twist * k, bend * k, side * k); q.belly = qmul(q.pelvis, E(.45)); q.chest = qmul(q.belly, E(.55)); this.look(); }
  // his eyes stay on the other man as far as the neck goes
  look() { const f = this.f, { rig, foe } = f, C = rig.b.chest, h = rig.b.head; if (!foe || !foe.headPos) return; const t = foe.headPos(), d = C.undir([t[0] - h.x, t[1] - h.y, t[2] - h.z], [0, 0, 0]), y = clamp(Math.atan2(d[0], Math.max(d[2], .1)), -.95, .95), p = clamp(-Math.atan2(d[1], Math.hypot(d[0], d[2])), -.75, .55); rig.q.head = qmul(rig.q.chest, qmul(qy(y * .8), qx(p * .75 + .12))); }
  // roll: about the thigh's own length, so that a knee can be drawn up along the floor instead of into it
  leg(S, flex, out, knee, roll = 0) { const { rig } = this.f, q = rig.q, sg = S === 'L' ? 1 : -1; q['thigh' + S] = qmul(q.pelvis, euler(0, -flex, sg * out)); if (roll) q['thigh' + S] = qmul(q['thigh' + S], qy(sg * roll)); q['shin' + S] = qmul(q['thigh' + S], qx(knee)); q['foot' + S] = qmul(q['shin' + S], qx(-.15)); }
  // hand and foot to a place in the world, from where shoulder and hip really are now
  hand(S, W, pole, n) {
    const { rig } = this.f, C = rig.b.chest, Q = [C.qx, C.qy, C.qz, C.qw], want = rig.q.chest, was = rig.p.chest, R = rig.rest[S]; rig.p.chest = [C.x, C.y, C.z]; rig.q.chest = Q; let fd = norm(sub(W, rig.shoulderPos(S))), x; for (let i = 0; i < 3; i++) { x = rig.arm(S, mad(W, fd, -R.grip), norm(pole)); fd = norm(lerp3(fd, x.f, .65)); } rig.hand(S, x.f, n || UP);
    rig.q.chest = want; rig.p.chest = was; const T = qmul(want, qinv(Q)); for (const k of ['uarm', 'farm', 'hand']) rig.q[k + S] = qmul(T, rig.q[k + S]);
  }
  foot(S, W, pole) { const { rig } = this.f, P = rig.b.pelvis; rig.p.pelvis = [P.x, P.y, P.z]; rig.leg(S, W, norm(pole)); rig.q['foot' + S] = qmul(rig.q['shin' + S], qx(-.55)); }
  // the place that hurts most
  sore(S) { const f = this.f, B = f.rig.b, s = f.rig.s, sg = S === 'L' ? 1 : -1; return (f.hurtBody || 0) > .75 && (f.hurtBody || 0) > (1 - this.wits) ? B.belly.point([sg * .05 * s, .02 * s, .15 * s], [0, 0, 0]) : B.head.point([sg * .075 * s, .02 * s, .10 * s], [0, 0, 0]); }

  // ------------------------------------------------------------------ the things he does
  // between two efforts he only breathes
  lull(dt, k) { const t = this.f.mo.t * 4.6; this.trunk(.28 + .06 * Math.sin(t), 0, 0); for (const S of LR) this.leg(S, this.back > 0 ? .85 : .35, .14, this.back > 0 ? 1.35 : .7); this.firm(['waist', 'ribs'], 260 * k); this.firm(['neck'], 700 * k, 16); }
  // rolls from side to side with a hand on what hurts, heels scraping
  rock(a, dt, k) {
    const f = this.f, t = a.t * 2.3 + a.ph, w = smooth(a.t / .2) * (1 - smooth((a.t - a.T + .25) / .25)), s = f.rig.s;
    if (this.back < -.2) {      // face down: hands flat beside his chest, the arms push him up a little way and give out; a knee comes up under him and slides back
      const C = f.rig.b.chest, ax = flat(this.axis), side = cross(UP, ax), u = sat(a.t / a.T), h = smooth((u - .22) / .30) * (1 - smooth((u - .70) / .16)) * (1 + .12 * Math.sin(a.t * 17)); this.trunk(-.34 * h, .16 * Math.sin(t), .12 * Math.sin(t * 1.3)); for (const S of LR) { const sg = S === 'L' ? 1 : -1; const hx = C.x + side[0] * sg * .25 * s + ax[0] * .16 * s, hz = C.z + side[2] * sg * .25 * s + ax[2] * .16 * s; if (u < .20 || !a[S]) a[S] = [hx, 0, hz]; this.hand(S, [a[S][0], u < .14 ? .10 : .03 - .10 * h * s, a[S][2]], add(mul(side, sg * .45), [-ax[0] * .7, .8, -ax[2] * .7])); if (S === a.S) { const w = smooth((u - .05) / .3) * (1 - smooth((u - .72) / .2)); this.leg(S, .06, .12 + 1.05 * w, .15 + 1.75 * w, 1.5 * Math.sqrt(w)); } else this.leg(S, .04, .12, .15 + .12 * Math.sin(t * 2)); }
      f.rig.curl.L = f.rig.curl.R = .15; this.raise((.19 + .27 * h) * s, 15.5 * k * h, dt); this.firm(['waist', 'ribs'], 1300 * k); this.firm(['neck'], 1000 * k, 16); this.firm(['shoulderL', 'shoulderR'], 3000 * k, 24); this.firm(['elbowL', 'elbowR'], 4600 * k * mix(.5, 1, h), 26); this.firm(['hipL', 'hipR'], 1300 * k); this.firm(['kneeL', 'kneeR'], 1300 * k); return;
    }
    this.trunk(.35 + .30 * Math.sin(t * 1.7), .65 * Math.sin(t) * w, .34 * Math.sin(t * 1.3 + 1) * w);
    for (const S of LR) { const p = t * 1.5 + (S === 'L' ? 0 : 2.6); this.leg(S, .75 + .75 * w * Math.sin(p), .16, 1.15 + .80 * w * Math.sin(p + .9)); } const o = other(a.S), sg = o === 'L' ? 1 : -1, C = f.rig.b.chest;
    this.hand(a.S, this.sore(a.S), C.dir([a.S === 'L' ? .5 : -.5, -.8, .2], [0, 0, 0])); { const q = C.point([sg * .42 * s, (-.05 + .10 * Math.sin(t * 1.9)) * s, .10 * s], [0, 0, 0]); q[1] = Math.max(.04, q[1] * .5 + .05 + .05 * Math.sin(t * 2.6)); this.hand(o, q, [0, 1, 0]); }
    this.firm(['waist', 'ribs'], 1000 * k); this.firm(['neck'], 900 * k, 16); this.firm(['hipL', 'hipR'], 1100 * k); this.firm(['kneeL', 'kneeR'], 1400 * k); this.firm(['shoulder' + a.S], 1000 * k); this.firm(['elbow' + a.S], 1500 * k); this.firm(['shoulder' + o, 'elbow' + o], 700 * k); this.turn(this.axis, 2.5 * Math.cos(t) * w, 20 * k, dt);
  }
  // arms round the head, knees up
  cover(a, dt, k) { this.f.curlUp(1.15); this.look(); this.firm(['waist', 'ribs'], 700 * k); this.firm(['neck'], 900 * k, 16); this.firm(['shoulderL', 'shoulderR'], 1300 * k, 18); this.firm(['elbowL', 'elbowR'], 2000 * k, 18); this.firm(['hipL', 'hipR'], 800 * k); this.firm(['kneeL', 'kneeR'], 1000 * k); }
  // from his back on to his belly
  roll(a, dt, k) {
    if (this.back < -.42) { if (a.then || this.f.byHand) { this.start('crawl', 1.0 + 1.2 * Math.random(), { dir: a.dir }); return true; } return false; } const far = a.sg > 0 ? 'R' : 'L', nr = other(far), s = this.f.rig.s, C = this.f.rig.b.chest, sg = far === 'L' ? 1 : -1;
    this.trunk(.22, -sg * .55, 0); this.leg(far, 1.15, -.45, 1.1); this.leg(nr, .10, .05, .25); this.hand(far, C.point([-sg * .34 * s, .05 * s, .34 * s], [0, 0, 0]), C.dir([sg * .5, -.6, .3], [0, 0, 0])); { const ax = flat(this.axis), q = add([C.x, 0, C.z], mul(ax, .60 * s)); q[1] = .07; this.hand(nr, q, [0, 1, 0]); }      // the arm he rolls over goes up past his ear, or he would lie on it
    this.firm(['waist', 'ribs'], 1100 * k); this.firm(['hip' + far, 'knee' + far], 1700 * k); this.firm(['shoulder' + far, 'elbow' + far], 1700 * k); this.firm(['shoulder' + nr, 'elbow' + nr], 1500 * k); this.firm(['neck'], 900 * k, 16); this.turn(this.axis, a.sg * -3.8, 58 * k, dt);
  }
  // away on his elbows: one arm reaches, the other pulls, the knee on that side comes up and shoves
  crawl(a, dt, k) {
    if (this.back > .25) return false; const f = this.f, s = f.rig.s, side = cross(UP, a.dir), e = this.face(a.dir, dt, 12 * k), go = sat(1.3 - e * .8), hold = a.hold || (a.hold = {}); this.trunk(-.22, .22 * Math.sin(a.t * 6.4 + a.ph), .20 * Math.sin(a.t * 6.4 + a.ph)); let pull = 0;
    for (const S of LR) {
      const u = (a.t * 1.02 + a.ph / 6.28 + (S === 'L' ? 0 : .5)) % 1, sg = S === 'L' ? 1 : -1, sh = f.rig.b['uarm' + S], O = [sh.x, 0, sh.z], ahead = add(O, add(mul(a.dir, .46 * s), mul(side, sg * .13 * s))); if (u < .40) { const q = smooth(u / .4), from = add(O, add(mul(a.dir, .05), mul(side, sg * .20 * s))), P = lerp3(from, ahead, q); P[1] = .05 + .10 * Math.sin(q * 3.14); this.hand(S, P, add(mul(side, sg), [0, .7, 0])); hold[S] = null; } else { hold[S] = hold[S] || [ahead[0], .035, ahead[2]]; this.hand(S, hold[S], add(mul(side, sg), [0, .8, 0])); pull = Math.max(pull, Math.sin((u - .4) / .6 * 3.14)); }
      const v = (u + .5) % 1, up = v < .4 ? smooth(v / .4) : 1 - smooth((v - .4) / .5); this.leg(S, .06, .12 + 1.20 * up, .15 + 1.70 * up, 1.5 * Math.sqrt(up));
    }
    this.firm(['waist', 'ribs'], 700 * k); this.firm(['neck'], 900 * k, 16); this.firm(['shoulderL', 'shoulderR'], 1500 * k, 18); this.firm(['elbowL', 'elbowR'], 2100 * k, 18); this.firm(['hipL', 'hipR'], 1500 * k, 18); this.firm(['kneeL', 'kneeR'], 1700 * k, 18); this.raise((.22 + .07 * pull) * s, 9.5 * k, dt, .15); this.heave(a.dir, 1.25 * k * pull * go, 13, dt); if (!a.said && pull > .9) { a.said = 1; f.hands && f.hands.events.push({ kind: 'scrape', big: .4 }); }
  }
  // backwards on his seat and elbows, eyes on the other man, one heel after the other shoving
  scoot(a, dt, k, o) {
    if (this.back < -.05) return false; const f = this.f, s = f.rig.s, C = f.rig.b.chest, P = f.rig.b.pelvis, dir = o.up ? mul(o.to, -1) : a.dir, e = this.face(dir, dt, 12 * k), go = sat(1.4 - e), c = a.t * 6.0 + a.ph; this.trunk(.62, .16 * Math.sin(c), .10 * Math.sin(c)); let push = 0;
    for (const S of LR) { const v = Math.sin(c + (S === 'L' ? 0 : 3.14)), sg = S === 'L' ? 1 : -1; push = Math.max(push, v); this.leg(S, .95 - .55 * v, .16, 1.45 - 1.0 * v); const q = add([C.x, 0, C.z], add(mul(dir, (.16 - .10 * v) * s), mul(cross(UP, dir), -sg * .30 * s))); q[1] = .05; this.hand(S, q, add(mul(dir, 1), [0, .5, 0])); }
    this.firm(['waist', 'ribs'], 1100 * k, 18); this.firm(['neck'], 900 * k, 16); this.firm(['shoulderL', 'shoulderR'], 1900 * k, 18); this.firm(['elbowL', 'elbowR'], 2600 * k, 18); this.firm(['hipL', 'hipR'], 1100 * k); this.firm(['kneeL', 'kneeR'], 1500 * k); this.heave(dir, 1.05 * k * push * go, 11, dt); if (!a.said && push > .9) { a.said = 1; f.hands && f.hands.events.push({ kind: 'scrape', big: .4 }); }
  }
  // from his back: the knee comes to the chest and the heel goes out at the shin, the knee or the belly of whoever stands there
  stamp(a, dt, k, o) {
    const f = this.f, s = f.rig.s, foe = f.foe, u = a.t / a.q; if (!o.up) return false; const e = this.face(o.to, dt, 18 * k, true), belly = this.back < 0; if (this.back < .25 && !a.out) this.toward([this.mid[0] + o.to[0] * .3, this.mid[1] + 1, this.mid[2] + o.to[2] * .3], dt, 58 * k, a.ph > 3.14 ? 1 : -1); if (u < .12 && (e > .8 || belly) && (a.w = (a.w || 0) + dt) < .95) { a.T += dt; a.t = Math.min(a.t, .11 * a.q); } else if (belly && this.back < -.35) return false;
    if (!a.at) { let b = 9; for (const S of LR) { const h = f.rig.b['thigh' + S]; for (const n of ['shinL', 'shinR', 'thighL', 'thighR', 'pelvis', 'belly']) { const t = foe.rig.b[n], l = Math.hypot(t.x - h.x, t.y - h.y, t.z - h.z) + (/shin/.test(n) ? 0 : .06); if (l < b) { b = l; a.S = S; a.at = t; } } } }
    const S = a.S, O = other(S), r = f.rig.rest[S], P = f.rig.b.pelvis; f.rig.p.pelvis = [P.x, P.y, P.z]; const hip = f.rig.hipPos(S), to = sub([a.at.x, Math.max(.16, a.at.y - .04), a.at.z], hip), l = len(to), full = (r.lt + r.ls) * .985, pole = [o.to[0] * -.3, 1, o.to[2] * -.3]; this.trunk(.42, 0, 0); this.leg(O, .95, .16, 1.55);
    if (u < .20) { this.leg(S, 1.75, .06, 2.0); this.kick = null; } else if (u < .52) { if (!a.out) { a.out = 1; this.kick = { S, t: 0, hit: 0 }; f.wind = Math.max(0, f.wind - 5); f.hands && f.hands.events.push({ kind: 'swing', S, big: .5 }); } if (this.kick) this.kick.t += dt; this.foot(S, mad(hip, mul(to, 1 / (l || 1)), Math.min(full, l + .16)), pole); } else { this.kick = null; this.leg(S, 1.1, .12, 1.5); }
    for (const Z of LR) this.hand(Z, f.rig.b.chest.point([(Z === 'L' ? .34 : -.34) * s, -.12 * s, .02 * s], [0, 0, 0]), [0, 1, 0]); this.firm(['waist', 'ribs'], 900 * k); this.firm(['neck'], 900 * k, 16); this.firm(['hip' + S], 2600 * k, 26); this.firm(['knee' + S], 3600 * k, 28); this.firm(['ankle' + S], 1400 * k); this.firm(['hip' + O, 'knee' + O], 1000 * k); this.firm(['shoulderL', 'shoulderR', 'elbowL', 'elbowR'], 900 * k);
  }
  // a wild one from below at whatever is closest
  swing(a, dt, k, o) {
    const f = this.f, H = f.hands, s = f.rig.s, foe = f.foe, u = a.t / a.q; if (!o.up || !H) return false; const F = foe.rig.b, C = f.rig.b.chest;
    if (!a.at) { let b = 9; for (const S of LR) { if (H.h[S].grip) continue; const h = f.rig.b['uarm' + S]; for (const [n, x] of [['head', -.16], ['shinL', 0], ['shinR', 0], ['thighL', .05], ['thighR', .05], ['belly', .05]]) { const t = F[n], l = Math.hypot(t.x - h.x, t.y - h.y, t.z - h.z) + x; if (l < b) { b = l; a.S = S; a.at = t; } } } if (b > 1.05) return false; }
    const S = a.S, sg = S === 'L' ? 1 : -1, sh = f.rig.b['uarm' + S], to = [a.at.x, a.at.y, a.at.z], d = norm(sub(to, [sh.x, sh.y, sh.z])), side = norm(add(cross(UP, d), mul(d, -.2))), h = H.h[S], tw = u < .22 ? sg * .45 : -sg * .55; this.trunk(.30, tw, 0);
    if (u < .22) this.hand(S, add([sh.x, sh.y, sh.z], add(mul(d, .12), add(mul(side, .28 * sg), [0, .10, 0]))), add(mul(side, sg), [0, .3, 0])); else if (u < .62) { if (!a.out) { a.out = 1; h.live = .30; h.spent = 0; h.age = 0; f.wind = Math.max(0, f.wind - 4); H.events.push({ kind: 'swing', S, big: .45 }); } h.live = Math.max(h.live, .05); this.hand(S, mad(to, d, .14), add(mul(side, sg), [0, .2, 0])); } else h.live = 0;
    this.firm(['waist', 'ribs'], 1100 * k, 18); this.firm(['neck'], 900 * k, 16); this.firm(['shoulder' + S], 3000 * k, 28); this.firm(['elbow' + S], 4200 * k, 30); this.firm(['shoulder' + other(S), 'elbow' + other(S)], 1200 * k); this.firm(['hipL', 'hipR', 'kneeL', 'kneeR'], 600 * k); this.face(o.to, dt, 8 * k);
  }
  // somebody kneels on him: he turns to face him, gets both hands on his chest and heaves him off
  shove(a, dt, k, o) {
    const f = this.f, s = f.rig.s, foe = f.foe; if (!o.up || o.head > 1.35) return false; const F = foe.rig.b.chest, C = f.rig.b.chest, P = [F.x, F.y, F.z], e = this.toward(P, dt, 50 * k, a.ph > 3.14 ? 1 : -1), d = norm(sub(P, [C.x, C.y, C.z])), side = norm(cross(this.axis, d)); if (a.t < .28 * a.q && e > .9 && (a.w = (a.w || 0) + dt) < .7) { a.T += dt; a.t = Math.min(a.t, .27 * a.q); }
    const u = a.t / a.q, out = smooth((u - .36) / .20) * (1 - smooth((u - .78) / .2)), w = dot(side, C.dir([1, 0, 0], [0, 0, 0])) > 0 ? 1 : -1; this.trunk(.18 + .25 * out, 0, 0); let near = 9;
    for (const S of LR) { const sg = (S === 'L' ? 1 : -1) * w; this.hand(S, add(mad(P, d, mix(-.19, .22, out) * s), mul(side, sg * .10 * s)), add(mul(side, sg * .8), mul(this.axis, -.6)), d); const h = f.rig.b['hand' + S]; near = Math.min(near, Math.hypot(h.x - F.x, h.y - F.y, h.z - F.z)); }
    f.rig.curl.L = f.rig.curl.R = .1; for (const S of LR) this.leg(S, .85 + .5 * out * (S === a.S ? 1 : 0), .2, 1.4); this.firm(['waist', 'ribs'], 1300 * k, 18); this.firm(['neck'], 900 * k, 16); this.firm(['shoulderL', 'shoulderR'], 2900 * k, 24); this.firm(['elbowL', 'elbowR'], 4200 * k, 26); this.firm(['hipL', 'hipR'], 1300 * k); this.firm(['kneeL', 'kneeR'], 1300 * k);
    if (!a.out && out > .55) { a.out = 1; f.wind = Math.max(0, f.wind - 5); f.hands && f.hands.events.push({ kind: 'swing', S: a.S, big: .3 }); if (near < .34 * s) { const J = 46 * k * s, g = foe.rig.b.pelvis, up = Math.max(.12, d[1] * .4); F.blow(F.x, F.y, F.z, d[0] * J * .6, up * J * .4, d[2] * J * .6); g.blow(g.x, g.y, g.z, d[0] * J * .4, 0, d[2] * J * .4); if (foe.hands && foe.hands.grips && Math.random() < .6) foe.hands.let_(); f.hands && f.hands.events.push({ kind: 'push', big: .6 }); } }
  }
  // both arms go for the nearest leg
  grab(a, dt, k, o) {
    const f = this.f, H = f.hands, foe = f.foe; if (!H || !o.up || o.reach > 1.15) return false; const leg = a.leg || (a.leg = o.leg), cap = foe.rig.caps.find(c => c.part === 'shin' + leg); if (!cap) return false; this.face(o.to, dt, 14 * k); this.heave(o.to, .7 * k, 10, dt); this.trunk(-.05, 0, 0); for (const S of LR) this.leg(S, .30, .18, .55); let near = 9;
    for (const S of LR) { if (H.h[S].grip) continue; const sg = S === 'L' ? 1 : -1, lo = cap.wa[1] < cap.wb[1] ? cap.wa : cap.wb, hi = lo === cap.wa ? cap.wb : cap.wa, P = lerp3(lo, hi, S === 'L' ? .30 : .50); this.hand(S, P, [sg * .3, -.5, 0]); const hb = f.rig.b['hand' + S].point(H.palm(S), [0, 0, 0]), dd = sub(hi, lo), t = clamp(dot(sub(hb, lo), dd) / (dot(dd, dd) + 1e-9), 0, 1), ft = foe.rig.b['foot' + leg]; let l = len(sub(hb, mad(lo, dd, t))) - cap.r; if (Math.hypot(hb[0] - ft.x, hb[1] - ft.y, hb[2] - ft.z) < .15 * foe.rig.s) l = Math.min(l, .10); near = Math.min(near, l); if (l < (H.grips ? .16 : .115) && a.t > .10) H.take(S, cap); }
    f.rig.curl.L = f.rig.curl.R = .3; this.firm(['waist', 'ribs'], 800 * k); this.firm(['neck'], 900 * k, 16); this.firm(['shoulderL', 'shoulderR'], 1900 * k, 20); this.firm(['elbowL', 'elbowR'], 2600 * k, 20); this.firm(['hipL', 'hipR', 'kneeL', 'kneeR'], 600 * k);
    if (H.grips === 2 || H.grips && a.t > a.T - .1) { this.start('hold', 1.8 + 2.4 * k); return true; }
  }
  // and hangs on: hugs it, twists, pulls it out from under him
  hold(a, dt, k, o) {
    const f = this.f, foe = f.foe, H = f.hands, s = f.rig.s, C = f.rig.b.chest; if (!H || !H.grips) return false; if (a.t > a.T - .05 || this.wits < .06 || !o.up) { H.let_(); return false; } if (o.knee && o.head < 1.15 && a.t > .45) { H.let_(); const q = 1.35 - .35 * k; this.start('shove', .74 * q, { q, next: .15 }); return true; }      // he has come down to him: off the leg and at his chest
    const y = Math.sin(a.t * 5.2 + a.ph), yank = smooth((y + .2) / .8); H.moving = true;
    // his whole weight goes into it: the foot is dragged towards him while his shoulder leans into the knee
    if (y > .55 && !a.up_) { a.up_ = 1; const S = (H.h.L.grip || H.h.R.grip).part.slice(-1), F = foe.rig.b, sh = F['shin' + S], th = F['thigh' + S], J = 40 * k * (H.grips === 2 ? 1 : .65); if (sh && foe.state === 'fight') { foe.legT = Math.max(foe.legT || 0, (H.grips === 2 ? .20 : .10) * k); sh.blow(sh.x, sh.y, sh.z, -o.to[0] * J, J * .35, -o.to[2] * J); th.blow(th.x, th.y, th.z, o.to[0] * J * .5, 0, o.to[2] * J * .5); F.pelvis.blow(F.pelvis.x, F.pelvis.y, F.pelvis.z, o.to[0] * J * .8, 0, o.to[2] * J * .8); H.events.push({ kind: 'push', big: .4 }); } } else if (y < 0) a.up_ = 0; H.steer = [0, 0]; this.trunk(.55 * yank, .40 * Math.sin(a.t * 2.7), 0);
    for (const S of LR) { const sg = S === 'L' ? 1 : -1; if (!H.h[S].grip) { this.hand(S, C.point([sg * .10 * s, 0, .30 * s], [0, 0, 0]), C.dir([sg * .6, -.8, 0], [0, 0, 0])); continue; } this.hand(S, C.point([sg * .07 * s + .18 * s * Math.sin(a.t * 3.1) * yank, (-.05 - .10 * yank) * s, mix(.36, .20, yank) * s], [0, 0, 0]), C.dir([sg * .7, -.8, -.1], [0, 0, 0])); f.rig.curl[S] = .85; }
    this.leg('L', 1.0 + .3 * y, .2, 1.4); this.leg('R', 1.0 - .3 * y, .2, 1.4); this.firm(['waist', 'ribs'], 1000 * k); this.firm(['neck'], 900 * k, 16); this.firm(['shoulderL', 'shoulderR'], 2400 * k, 18); this.firm(['elbowL', 'elbowR'], 3400 * k, 18); this.firm(['hipL', 'hipR'], 800 * k); this.firm(['kneeL', 'kneeR'], 1100 * k); f.wind = Math.max(0, f.wind - 5 * dt);
  }
}

// out cold: now and then something in him still jerks, and the chest goes on working
export function twitch(f, dt) {
  const T = f.tw || (f.tw = { t: .5, on: 0, n: null }), j = f.rig.j; T.t -= dt; T.on -= dt; { const q = f.rig.q, b = f.dead ? 0 : Math.sin(f.mo.t * (f.dying > 0 ? 2.1 : 4.2)) * (f.dying > 0 ? .03 : .05); q.chest = qmul(q.belly, qx(.02 + b)); j.ribs.tone = Math.max(j.ribs.tone, 90); }
  if (T.t <= 0) { T.t = .5 + 1.5 * Math.random(); T.on = .10 + .12 * Math.random(); T.n = ['hip', 'knee', 'shoulder', 'elbow'][Math.floor(Math.random() * 4)] + (Math.random() < .5 ? 'L' : 'R'); } if (T.on > 0 && j[T.n]) j[T.n].tone = Math.max(j[T.n].tone, 420);
}
