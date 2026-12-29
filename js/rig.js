// Turns a fighter's joints into sixteen physical limbs, and the limbs back into skin bones.
import { Body } from './physics.js';
import { add, sub, mul, mad, lerp3, cross, norm, len, dot, qmul, qinv, qrot, qx, qz, qaxis, qbasis, qfromto, qtwist, slerp, euler, mix, QI, RAD } from './math.js';

export const PARTS = ['pelvis', 'belly', 'chest', 'head', 'uarmL', 'farmL', 'handL', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
// how hard each limb can be driven: linear and angular acceleration, stiffness, damping
const DRIVE = {
  pelvis: [120, 700, 20, 80], belly: [120, 700, 20, 80], chest: [150, 900, 21, 85], head: [170, 1500, 22, 90],
  uarm: [340, 4400, 30, 150], farm: [440, 7000, 33, 180], hand: [540, 13000, 38, 230],
  thigh: [170, 1300, 24, 100], shin: [220, 2000, 28, 130], foot: [320, 3500, 36, 200],
};
// the same for a man who stands on his own feet: strong enough to box, soft enough to be moved
export const SOFT = {
  pelvis: [95, 800, 16, 60], belly: [45, 800, 16, 55], chest: [55, 800, 16, 55], head: [0, 420, 20, 60],
  uarm: [70, 2600, 26, 110], farm: [170, 5200, 32, 150], hand: [430, 11000, 38, 210],
  thigh: [80, 1200, 22, 90], shin: [170, 2000, 28, 120], foot: [330, 3500, 36, 200],
};
const MASS = { pelvis: 11, belly: 9, chest: 19, head: 5.6, uarm: 2.5, farm: 1.6, hand: .75, thigh: 8.6, shin: 3.8, foot: 1.3 };
let uid = 0;

const SHAKE = { head: 1, chest: .62, belly: .34, pelvis: .12, uarmL: .6, uarmR: .6, farmL: .55, farmR: .55 };
const SHOULDER = 2.20;                 // how far a shoulder turns from its middle, any way round (radians)

export const BONES = ['pelvis', 'spine1', 'spine2', 'chest', 'neck', 'head', 'jaw', ...['L', 'R'].flatMap(S => [...['clav', 'uarm', 'uarmt', 'farm', 'farmt', 'hand'], ...[1, 2, 3, 4, 5].flatMap(f => [1, 2, 3].map(i => `f${f}${i}`))].map(n => n + S)), ...['L', 'R'].flatMap(S => ['thigh', 'thight', 'shin', 'foot', 'toes'].map(n => n + S))];
export class Rig {
  constructor(data, world) {
    this.data = data; this.world = world;
    this.names = BONES;
    this.B = {}; this.names.forEach((n, i) => this.B[n] = i);
    this.J = data.J;
    const J = n => data.J[this.B[n]], R = data.R, k = data.mass / 78, s = this.s = data.height / 1.77;
    this.at = J; this.gripQ = data.grip; this.eye = lerp3(data.eyeC[0], data.eyeC[1], .5);
    this.up = 0;

    // ---- limbs
    const c = this.c = {
      pelvis: lerp3(J('thighL'), J('thighR'), .5), belly: lerp3(J('spine1'), J('chest'), .5), chest: lerp3(J('chest'), J('neck'), .52), head: R.headC,
    };
    c.pelvis = [0, mix(c.pelvis[1], J('spine1')[1], .55) + .015 * s, .006];
    c.belly = [0, c.belly[1], .018 * s]; c.chest = [0, c.chest[1], .008 * s];
    for (const S of ['L', 'R']) {
      c['uarm' + S] = lerp3(J('uarm' + S), J('farm' + S), .46);
      c['farm' + S] = lerp3(J('farm' + S), J('hand' + S), .44);
      c['hand' + S] = lerp3(J('hand' + S), J('f31' + S), .78);
      c['thigh' + S] = lerp3(J('thigh' + S), J('shin' + S), .42);
      c['shin' + S] = lerp3(J('shin' + S), J('foot' + S), .42);
      c['foot' + S] = [J('foot' + S)[0], .036 * s, mix(J('foot' + S)[2], J('toes' + S)[2], .5)];
    }
    this.b = {};
    this.list = PARTS.map(n => {
      const m = MASS[n.replace(/[LR]$/, '')] * k;
      const kk = { pelvis: .11, belly: .11, chest: .15, head: .09, uarm: .1, farm: .085, hand: .055, thigh: .14, shin: .13, foot: .08 }[n.replace(/[LR]$/, '')] * s;
      const b = new Body(n, m, kk);
      b.c = c[n]; b.owner = this;
      this.b[n] = b;
      world && world.bodies.push(b);
      return b;
    });

    // ---- shapes: capsules fitted to the drawn body (tools/build_shape.py)
    this.caps = [];
    const F = data.fit, cap = (n, a, b, r) => {
      const body = this.b[n], C = c[n], o = { body, part: n, a: sub(a, C), b: sub(b, C), r, wa: [0, 0, 0], wb: [0, 0, 0], id: uid++ % 200 };
      o.reach = Math.max(len(o.a), len(o.b)) + r;
      body.caps.push(o); this.caps.push(o);
      return o;
    };
    for (const [n, y, x, z, r] of F.trunk) cap(n, [-x, y, z], [x, y, z], r);
    cap('chest', add(J('neck'), [0, .0, -.005]), add(J('neck'), [0, .07 * s, .02]), .054 * s).zone = 'head';
    for (const h of F.head) cap('head', h.slice(0, 3), h.slice(3, 6), h[6]);
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1, bone = (limb, A, B, k) => { for (const [t0, t1, r, x, y, z] of F[limb]) { const o = [x * sg, y, z]; cap(limb + S, add(lerp3(J(A + S), J(B + S), t0), o), add(lerp3(J(A + S), J(B + S), t1), o), r * k); } };
      bone('uarm', 'uarm', 'farm', .93); bone('farm', 'farm', 'hand', .95);
      // the closed fist: knuckles, the heel of the hand behind them, the thumb across the fingers
      const w = J('hand' + S), k0 = norm(sub(J('f31' + S), w)), h = len(sub(J('f31' + S), w)) / .1216, ac = sub(J('f21' + S), J('f51' + S));
      let n0 = norm(cross(k0, ac)); if (dot(n0, sub(data.tip['f34' + S], J('f31' + S))) > 0) n0 = mul(n0, -1);
      const a0 = norm(cross(k0, n0)), at = (k, q, a) => mad(mad(mad(c['hand' + S], k0, k * h), n0, q * h), a0, a * h * sg * -1);
      cap('hand' + S, at(.007, -.0190, -.022), at(-.010, -.0180, .032), .0315 * h); cap('hand' + S, at(-.036, -.0190, -.014), at(-.042, -.0180, .020), .0315 * h); cap('hand' + S, at(.012, -.0455, -.035), at(.018, -.0440, -.018), .0155 * h);
      bone('thigh', 'thigh', 'shin', .95); bone('shin', 'shin', 'foot', .95);
      const f = J('foot' + S), t = J('toes' + S);
      cap('foot' + S, [f[0], .036 * s, f[2] - .035 * s], [t[0], .034 * s, t[2] + .03 * s], .035 * s);
    }
    // a limp body must not fold through itself
    const of = n => this.b[n].caps;
    this.selfs = [];
    for (const S of ['L', 'R']) {
      const trunk = [...of('chest'), ...of('belly'), ...of('pelvis'), ...of('head')];
      this.selfs.push([of('hand' + S)[0], [...trunk, ...of('thigh' + S)]], [of('farm' + S)[1], [...of('belly'), ...of('chest').slice(0, 2), ...of('pelvis')]]);
    }
    for (const i of [0, 1]) this.selfs.push([of('thighL')[i], of('thighR')], [of('shinL')[i], of('shinR')]);
    this.selfs.push([of('footL')[0], [...of('footR'), ...of('shinR')]]);
    world && world.addGroup(this.caps);

    // ---- joints
    this.j = {};
    const joint = (name, a, b, at, o) => {
      const A = this.b[a], Bb = this.b[b];
      const jt = { name, a: A, b: Bb, la: sub(at, c[a]), lb: sub(at, c[b]), tq: QI.slice(), center: QI, max: 1, ...o };
      this.j[name] = jt; jt.off = [0, 0, 0]; jt.tone = 0; jt.kp = 14; jt.kd = 45;
      world && world.joints.push(jt);
      return jt;
    };
    joint('waist', 'pelvis', 'belly', J('spine1'), { kind: 'ball', center: qx(.27), max: .56 });      // a back bends forward far more than backward
    joint('ribs', 'belly', 'chest', lerp3(J('spine2'), J('chest'), .7), { kind: 'ball', center: qx(.17), max: .48 });
    joint('neck', 'chest', 'head', lerp3(J('neck'), J('head'), .3), { kind: 'ball', max: 1.22 });
    this.b.head.hinge = this.j.neck.lb.map(v => -v);
    this.rest = {};
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1;
      const u = norm(sub(J('farm' + S), J('uarm' + S))), f = norm(sub(J('hand' + S), J('farm' + S))), h = norm(cross(u, f));
      const k0 = norm(sub(J('f31' + S), J('hand' + S)));
      const across = sub(J('f21' + S), J('f51' + S));
      let n0 = norm(cross(k0, across));                  // back of the hand
      const curl = sub(data.tip['f34' + S], J('f31' + S));
      if (dot(n0, curl) > 0) n0 = mul(n0, -1);
      const t = norm(sub(J('shin' + S), J('thigh' + S))), sh = norm(sub(J('foot' + S), J('shin' + S)));
      const kx = norm(mad([1, 0, 0], t, -t[0]));
      const r = this.rest[S] = {
        u, f, h, k0, n0, t, sh, kx,
        uf: qinv(qbasis(u, h)), ff: qinv(qbasis(f, h)), hf: qinv(qbasis(k0, n0)), tf: qinv(qbasis(t, kx)), sf: qinv(qbasis(sh, kx)),
        lu: len(sub(J('farm' + S), J('uarm' + S))), lf: len(sub(J('hand' + S), J('farm' + S))),
        lt: len(sub(J('shin' + S), J('thigh' + S))), ls: len(sub(J('foot' + S), J('shin' + S))),
        grip: len(sub(c['hand' + S], J('hand' + S))),
      };
      const fwd = norm([sg * .45, -.25, 1]);
      joint('shoulder' + S, 'chest', 'uarm' + S, J('uarm' + S), { kind: 'ball', center: qfromto(u, fwd), max: 2.72 });
      joint('elbow' + S, 'uarm' + S, 'farm' + S, J('farm' + S), { kind: 'hinge', ha: h, hb: h, da: u, db: f, lo: .02, hi: 2.70 });
      joint('wrist' + S, 'farm' + S, 'hand' + S, J('hand' + S), { kind: 'wrist', ax: f, swing: .3, max: 1.9 });
      joint('hip' + S, 'pelvis', 'thigh' + S, J('thigh' + S), { kind: 'ball', center: euler(sg * .1, -45 * RAD, sg * .12), max: 1.35, side: [sg, -.42, .60] });
      joint('knee' + S, 'thigh' + S, 'shin' + S, J('shin' + S), { kind: 'hinge', ha: kx, hb: kx, da: t, db: sh, lo: -.02, hi: 2.5 });
      joint('ankle' + S, 'shin' + S, 'foot' + S, J('foot' + S), { kind: 'ball', max: 1.02 });
      r.fingers = this.fingers(S);
    }
    this.hipY = J('thighL')[1];
    this.legLen = this.rest.L.lt + this.rest.L.ls;
    this.clav = { L: [0, 0, 0], R: [0, 0, 0] };
    this.curl = { L: 1, R: 1 };
    this.jaw = 0;
    this.toe = { L: 0, R: 0 };
    this.q = {}; this.p = {};              // target pose, filled by the motion system
    for (const n of PARTS) { this.q[n] = QI.slice(); this.p[n] = c[n].slice(); }
    this.mats = new Float32Array(this.names.length * 16);
    this.gb = this.names.map(() => ({ p: [0, 0, 0], q: QI }));
  }

  // joint turns that close the hand (found once, offline)
  fingers(S) {
    const out = [], G = this.gripQ;
    for (let f = 1; f <= 5; f++) for (let i = 1; i <= 3; i++) out.push({ bone: this.B[`f${f}${i}${S}`], q: G[`f${f}${i}${S}`] });
    return out;
  }

  // ---- forward kinematics of the target pose: rotations + pelvis position -> limb targets
  place(pelvisPos) {
    const { q, p, c } = this, J = this.at;
    p.pelvis = pelvisPos;
    const put = (n, par, at, off) => {
      const a = off ? add(at, off) : at;
      const w = add(p[par], qrot(q[par], sub(a, c[par])));
      p[n] = add(w, qrot(q[n], sub(c[n], at)));
      return w;
    };
    put('belly', 'pelvis', J('spine1'));
    put('chest', 'belly', lerp3(J('spine2'), J('chest'), .7));
    put('head', 'chest', lerp3(J('neck'), J('head'), .3));
    for (const S of ['L', 'R']) {
      put('uarm' + S, 'chest', J('uarm' + S), this.clav[S]);
      put('farm' + S, 'uarm' + S, J('farm' + S));
      put('hand' + S, 'farm' + S, J('hand' + S));
      put('thigh' + S, 'pelvis', J('thigh' + S));
      put('shin' + S, 'thigh' + S, J('shin' + S));
      put('foot' + S, 'shin' + S, J('foot' + S));
    }
  }

  shoulderPos(S) {
    return add(this.p.chest, qrot(this.q.chest, sub(add(this.at('uarm' + S), this.clav[S]), this.c.chest)));
  }

  hipPos(S) { return add(this.p.pelvis, qrot(this.q.pelvis, sub(this.at('thigh' + S), this.c.pelvis))); }

  // two-bone reach: wrist to w, elbow towards pole. If the shoulder cannot turn that far, the elbow swings round
  // to where it can: nobody is asked for an arm he could not make
  arm(S, w, pole) {
    const r = this.rest[S], s = this.shoulderPos(S);
    let d = sub(w, s), l = len(d);
    const max = (r.lu + r.lf) * .985, min = Math.abs(r.lu - r.lf) + .06;
    d = mul(d, 1 / (l || 1)); l = Math.min(max, Math.max(min, l));
    let pl = mad(pole, d, -dot(pole, d));
    // asked to point the elbow along the arm itself it could turn either way: then it stays where it was
    { const m = len(pl), was = this.bent && this.bent[S]; if (m < .5 && was) { const a = mad(was, d, -dot(was, d)), al = len(a); if (al > 1e-3) pl = add(pl, mul(a, (.5 - m) / al)); } }
    pl = norm(pl); (this.bend = this.bend || {})[S] = pl;
    const ca = Math.min(1, Math.max(-1, (r.lu * r.lu + l * l - r.lf * r.lf) / (2 * r.lu * l))), sa = Math.sqrt(1 - ca * ca), C = qmul(this.q.chest, this.j['shoulder' + S].center);
    const make = p => { const u = add(mul(d, ca), mul(p, sa)), h = norm(cross(p, d)), q = qmul(qbasis(u, h), r.uf); return { p, u, h, q, a: 2 * Math.acos(Math.min(1, Math.abs(C[0] * q[0] + C[1] * q[1] + C[2] * q[2] + C[3] * q[3]))) }; };
    let b = make(pl); const was = this.rolled ? this.rolled[S] : 0, roll = this.roll || (this.roll = { L: 0, R: 0 }); roll[S] = 0;
    if (b.a > SHOULDER - .15 || Math.abs(was) > .02) {
      // the elbow goes where the shoulder lets it, and stays on the side where it was a moment ago
      const x = norm(cross(d, pl)); let best = 1e9, bt = 0; const at = t => make(add(mul(pl, Math.cos(t)), mul(x, Math.sin(t)))), cost = t => { const over = Math.max(0, at(t).a - SHOULDER + .15); return t * t * .10 + over * over * 6 + (t - was) * (t - was) * .16; };
      for (let i = -14; i <= 14; i++) { const t = i * .16, v = cost(t); if (v < best) { best = v; bt = t; } }
      for (let h = .08; h > .008; h *= .5) { const a = cost(bt - h), c = cost(bt + h); if (a < best) { best = a; bt -= h; } else if (c < best) { best = c; bt += h; } }
      roll[S] = bt; b = at(bt);
    }
    const e = mad(s, b.u, r.lu), f = norm(sub(mad(s, d, l), e));
    let F = qmul(qbasis(f, b.h), r.ff), over = b.a / (SHOULDER - .10);
    if (over > 1) {      // out of reach whatever the elbow does: he stops where his shoulder stops
      const rel = qmul(qinv(b.q), F), q = slerp(C, b.q, 1 / over); F = qmul(q, rel); this.q['uarm' + S] = q; this.q['farm' + S] = F; return { u: qrot(q, r.u), f: qrot(F, r.f), h: qrot(q, r.h) };
    }
    this.q['uarm' + S] = b.q; this.q['farm' + S] = F;
    return { u: b.u, f, h: b.h };
  }

  // hand: knuckle direction and back-of-hand direction
  hand(S, k, n) { this.q['hand' + S] = qmul(qbasis(k, n), this.rest[S].hf); }

  leg(S, a, pole) {
    const r = this.rest[S], s = this.hipPos(S);
    let d = sub(a, s), l = len(d);
    const max = (r.lt + r.ls) * .998;
    d = mul(d, 1 / (l || 1)); l = Math.min(max, Math.max(.25, l));
    const pl = norm(mad(pole, d, -dot(pole, d)));
    const ca = Math.min(1, Math.max(-1, (r.lt * r.lt + l * l - r.ls * r.ls) / (2 * r.lt * l))), sa = Math.sqrt(1 - ca * ca);
    const t = add(mul(d, ca), mul(pl, sa)), k = mad(s, t, r.lt), sh = norm(sub(mad(s, d, l), k)), h = norm(cross(pl, d));
    this.q['thigh' + S] = qmul(qbasis(t, h), r.tf);
    this.q['shin' + S] = qmul(qbasis(sh, h), r.sf);
  }

  // hand the finished pose to the muscles
  aim() {
    for (const b of this.list) {
      const p = this.p[b.name], q = this.q[b.name];
      b.tx = p[0]; b.ty = p[1]; b.tz = p[2];
      const s = q[0] * b.sqx + q[1] * b.sqy + q[2] * b.sqz + q[3] * b.sqw < 0 ? -1 : 1;
      b.tqx = q[0] * s; b.tqy = q[1] * s; b.tqz = q[2] * s; b.tqw = q[3] * s;
    }
    for (const n in this.j) { const j = this.j[n]; j.tq = qmul(qinv(this.q[j.a.name]), this.q[j.b.name]); }
    // an arm that lags far behind the plan is not wrung by its own hand: forearm and hand first follow what they hang on
    for (const S of ['L', 'R']) for (const [up, lo] of [['uarm' + S, 'farm' + S], ['farm' + S, 'hand' + S]]) {
      const a = this.b[up], b = this.b[lo], A = this.q[up], B = this.q[lo]; if (b.dead) continue; const P = [a.qx, a.qy, a.qz, a.qw], gap = 2 * Math.acos(Math.min(1, Math.abs(P[0] * A[0] + P[1] * A[1] + P[2] * A[2] + P[3] * A[3]))), w = Math.min(1, Math.max(0, (gap - .7) / .7)); if (w <= 0) continue;
      const q = slerp(B, qmul(P, qmul(qinv(A), B)), w); b.tqx = q[0]; b.tqy = q[1]; b.tqz = q[2]; b.tqw = q[3];
    }
    // a shoulder that is on the wrong side of its range would push against the stop for ever: it goes back through the middle
    for (const S of ['L', 'R']) {
      const j = this.j['shoulder' + S], a = j.a, b = j.b, now = qmul(qinv([a.qx, a.qy, a.qz, a.qw]), [b.qx, b.qy, b.qz, b.qw]), t = j.tq, c = j.center, out = q => 2 * Math.acos(Math.min(1, Math.abs(c[0] * q[0] + c[1] * q[1] + c[2] * q[2] + c[3] * q[3])));
      if (b.dead || Math.max(out(slerp(now, t, .3)), out(slerp(now, t, .55)), out(slerp(now, t, .8))) < 2.64) continue;
      const m = slerp(c, t, .2), q = qmul(this.q[a.name], m); j.tq = m; b.tqx = q[0]; b.tqy = q[1]; b.tqz = q[2]; b.tqw = q[3];
    }
    for (const S of ['L', 'R']) {
      const o = this.j['shoulder' + S].off, c = this.clav[S];
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
    }
  }

  // pin: how firmly the stance is held (0 = falling), tone: tension left in a loose body
  tense(pin, tone, power = 1) {
    for (const b of this.list) {
      const d = (this.drive || DRIVE)[b.name.replace(/[LR]$/, '')], k = b.dead ? 0 : pin * (1 - (b.hurt || 0)) * power;
      b.aLin = d[0] * k; b.aAng = d[1] * k; b.kp = d[2]; b.kd = d[3];
    }
    for (const n in this.j) { const j = this.j[n]; j.tone = j.b.dead && tone < 900 ? j.slack || 3 : tone; }
  }

  // straight into the pose, whatever he looked like before
  snap() { for (const b of this.list) { const p = this.p[b.name], q = this.q[b.name]; b.tx = p[0]; b.ty = p[1]; b.tz = p[2]; b.tqx = q[0]; b.tqy = q[1]; b.tqz = q[2]; b.tqw = q[3]; b.snapToTarget(); b.fresh(); } this.aim(); for (const b of this.list) { b.sx = b.tx; b.sy = b.ty; b.sz = b.tz; b.sqx = b.tqx; b.sqy = b.tqy; b.sqz = b.tqz; b.sqw = b.tqw; } }

  clean() { }

  // what this man can push into another's flesh
  pressers() { const o = [this.b.handL.caps[0], this.b.handR.caps[0]]; for (const c of o) if (c.body.stale) c.body.fresh(); return o; }

  // ---- limbs -> bones of the skin
  skin(gazeOut) {
    const { b, B, gb } = this, J = this.at;
    const Q = n => { const x = b[n]; return [x.qx, x.qy, x.qz, x.qw]; };
    // the shudder of a blow: seen, not simulated
    const s = this.shake, P = (n, l) => { const p = b[n].point(sub(l, b[n].c), [0, 0, 0]), w = s ? SHAKE[n] || 0 : 0; if (w) { p[0] += s[0] * w; p[1] += s[1] * w; p[2] += s[2] * w; } return p; };
    const set = (bone, q, p) => { const g = gb[B[bone]]; g.q = q; g.p = p; };
    const qp = Q('pelvis'), qb = Q('belly'), qc = Q('chest'), qh = Q('head');
    set('pelvis', qp, P('pelvis', J('pelvis')));
    set('spine1', slerp(qp, qb, .6), P('pelvis', J('spine1')));
    set('spine2', slerp(qb, qc, .5), P('belly', J('spine2')));
    set('chest', qc, P('chest', J('chest')));
    set('neck', slerp(qc, qh, .42), P('chest', J('neck')));
    set('head', qh, P('head', J('head')));
    set('jaw', qmul(qh, qx(this.jaw)), P('head', J('jaw')));
    for (const S of ['L', 'R']) {
      const r = this.rest[S], cl = J('clav' + S), sh = J('uarm' + S);
      const d = sub(sh, cl), qcl = qmul(qc, qfromto(d, add(d, this.j['shoulder' + S].off)));
      set('clav' + S, qcl, P('chest', cl));
      const qu = Q('uarm' + S), tu = qtwist(qmul(qinv(qc), qu), r.u);
      set('uarm' + S, qmul(qu, qaxis(r.u, -tu * .62)), P('uarm' + S, sh));
      set('uarmt' + S, qu, P('uarm' + S, J('uarmt' + S)));
      const qf = Q('farm' + S), qh2 = Q('hand' + S), tf = qtwist(qmul(qinv(qf), qh2), r.f);
      set('farm' + S, qmul(qf, qaxis(r.f, tf * .22)), P('farm' + S, J('farm' + S)));
      set('farmt' + S, qmul(qf, qaxis(r.f, tf * .72)), P('farm' + S, J('farmt' + S)));
      const hp = P('farm' + S, J('hand' + S));
      set('hand' + S, qh2, hp);
      for (let f = 0; f < 5; f++) {
        let pq = qh2, pp = hp, pj = J('hand' + S);
        for (let i = 0; i < 3; i++) {
          const g = r.fingers[f * 3 + i], j = this.J[g.bone];
          const p = add(pp, qrot(pq, sub(j, pj)));
          pq = qmul(pq, slerp(QI, g.q, .18 + .82 * this.curl[S])); pp = p; pj = j;
          gb[g.bone].q = pq; gb[g.bone].p = p;
        }
      }
      const qt = Q('thigh' + S), tt = qtwist(qmul(qinv(qp), qt), r.t);
      set('thigh' + S, qmul(qt, qaxis(r.t, -tt * .5)), P('thigh' + S, J('thigh' + S)));
      set('thight' + S, qt, P('thigh' + S, J('thight' + S)));
      set('shin' + S, Q('shin' + S), P('shin' + S, J('shin' + S)));
      const qft = Q('foot' + S);
      set('foot' + S, qft, P('foot' + S, J('foot' + S)));
      set('toes' + S, qmul(qft, qx(this.toe[S])), P('foot' + S, J('toes' + S)));
    }
    const m = this.mats;
    for (let i = 0; i < gb.length; i++) {
      const { q, p } = gb[i], j = this.J[i], o = i * 16;
      const x = q[0], y = q[1], z = q[2], w = q[3];
      const xx = x * x * 2, yy = y * y * 2, zz = z * z * 2, xy = x * y * 2, xz = x * z * 2, yz = y * z * 2, wx = w * x * 2, wy = w * y * 2, wz = w * z * 2;
      const a = 1 - yy - zz, bb = xy + wz, c = xz - wy, d = xy - wz, e = 1 - xx - zz, f = yz + wx, g = xz + wy, h = yz - wx, k = 1 - xx - yy;
      m[o] = a; m[o + 1] = bb; m[o + 2] = c; m[o + 3] = 0;
      m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 7] = 0;
      m[o + 8] = g; m[o + 9] = h; m[o + 10] = k; m[o + 11] = 0;
      m[o + 12] = p[0] - a * j[0] - d * j[1] - g * j[2];
      m[o + 13] = p[1] - bb * j[0] - e * j[1] - h * j[2];
      m[o + 14] = p[2] - c * j[0] - f * j[1] - k * j[2];
      m[o + 15] = 1;
    }
  }
}
