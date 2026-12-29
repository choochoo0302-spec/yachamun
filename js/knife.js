// A dagger in the fist. The hand goes where the thumb goes (hands.js); the blade is a line fixed to that hand, and here is what happens where the
// line meets a man: skin gives at some forty newtons, flesh lets the point pass and then grips it, so that it has to be made to let go again,
// and an edge that is drawn along him opens him without staying. Numbers from what is known of stabbing: 5 to 10 m/s of hand, 20 to 60 joules.
import { add, sub, mul, mad, norm, len, dot, cross, mix, sat, clamp, ramp, RAD } from './math.js';

export const BLADE = .190;
const TILT = 41 * RAD, TRUNK = { chest: 1, belly: 1, pelvis: 1 }, LR = ['L', 'R'];
const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], E = [0, 0, 0], U = [0, 0, 0], O = [0, 0, 0];

// what a hole costs. max: depth that still counts (cm); now: blood gone at once with a hole that deep, run: each second while it is open (a man has 1, and is out at about .45 lost); fold: how it doubles him up
export const HARM = {
  head: { max: 4, now: .0052, run: .0015, fold: .3 }, neck: { max: 8, now: .0167, run: .0068, fold: .6 },
  chest: { max: 17, now: .0156, run: .0021, fold: .85 }, belly: { max: 17, now: .0135, run: .0022, fold: 1.15 }, pelvis: { max: 15, now: .0115, run: .0018, fold: 1.0 },
  thigh: { max: 13, now: .0063, run: .0020, fold: .5 }, shin: { max: 6, now: .0026, run: .0008, fold: .3 }, foot: { max: 4, now: .0015, run: .0005, fold: .2 },
  uarm: { max: 8, now: .0042, run: .0013, fold: .25 }, farm: { max: 6, now: .0031, run: .0011, fold: .2 }, hand: { max: 3, now: .0015, run: .0007, fold: .15 },
};
const near = (c, p) => { const P = c.wa, Q = c.wb, x = Q[0] - P[0], y = Q[1] - P[1], z = Q[2] - P[2], t = clamp(((p[0] - P[0]) * x + (p[1] - P[1]) * y + (p[2] - P[2]) * z) / (x * x + y * y + z * z + 1e-9), 0, 1); return [P[0] + x * t, P[1] + y * t, P[2] + z * t]; };

export class Knife {
  constructor(f, S, world) {
    this.f = f; this.S = S; this.world = world; const rig = f.rig, s = rig.s, r = rig.rest[S], J = rig.at, b = this.body = rig.b['hand' + S];
    // how it lies in the closed hand: out between thumb and forefinger, leaning towards the knuckles
    let a = sub(J('f21' + S), J('f51' + S)); a = norm(mad(mad(a, r.k0, -dot(a, r.k0)), r.n0, -dot(a, r.n0))); this.side = dot(cross(r.k0, r.n0), a) > 0 ? 1 : -1;
    this.u0 = norm(add(mul(a, Math.cos(TILT)), mul(r.k0, Math.sin(TILT)))); this.e0 = norm(sub(mul(r.k0, Math.cos(TILT)), mul(a, Math.sin(TILT)))); this.n0 = r.n0;
    this.grip = add(mul(r.n0, -.028 * s), mul(r.k0, .002 * s)); this.o0 = mad(this.grip, this.u0, .050 * s); this.len = BLADE;
    const w = rig.j['wrist' + S]; this.wrist = [w.swing, w.max]; w.swing = .85; w.max = 2.4; world.extras.push(this); this.reset();
  }
  reset() { this.pins = []; this.cuts = []; this.events = []; this.wet = 0; this.wetT = 99; this.lost = false; this.nearT = -1; this.list = []; this.tug = false; this.v = 0; }
  dir(o = [0, 0, 0]) { return this.body.dir(this.u0, o); }
  edge(o = [0, 0, 0]) { return this.body.dir(this.e0, o); }
  along(d, o = [0, 0, 0]) { const g = this.o0, u = this.u0; return this.body.point([g[0] + u[0] * d, g[1] + u[1] * d, g[2] + u[2] * d], o); }
  get tip() { return this.along(this.len); }
  get stuck() { return this.pins.find(p => p.in); }

  // ------------------------------------------------------------------ in every substep
  solve(h) {
    if (!this.pins.length) return; const S = this.body;
    for (const p of this.pins) {
      const V = p.body; if (p.gone) continue; V.point(p.e, E); S.point(this.o0, O); S.dir(this.u0, U); const rx = E[0] - O[0], ry = E[1] - O[1], rz = E[2] - O[2], t = rx * U[0] + ry * U[1] + rz * U[2]; p.d = this.len - t;
      let nx = rx - U[0] * t, ny = ry - U[1] * t, nz = rz - U[2] * t; const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (l > 1e-5) {      // the blade goes through the hole
        nx /= l; ny /= l; nz /= l; const ax = E[0] - nx * l - S.x, ay = E[1] - ny * l - S.y, az = E[2] - nz * l - S.z, bx = E[0] - V.x, by = E[1] - V.y, bz = E[2] - V.z, a1 = ay * nz - az * ny, a2 = az * nx - ax * nz, a3 = ax * ny - ay * nx, b1 = by * nz - bz * ny, b2 = bz * nx - bx * nz, b3 = bx * ny - by * nx, soft = p.d < .012 ? .25 : .7;
        const k = Math.min(l * soft, 7 * h) / (S.im + (a1 * a1 + a2 * a2 + a3 * a3) * S.ii + V.im + (b1 * b1 + b2 * b2 + b3 * b3) * V.ii); S.push(ax, ay, az, nx, ny, nz, k); V.push(bx, by, bz, nx, ny, nz, -k); S.stale = V.stale = true; if (S.man !== V.man) { const i = k / h; if (S.man) { const x = S.man.ext; x[0] += nx * i; x[1] += ny * i; x[2] += nz * i; } if (V.man) { const x = V.man.ext; x[0] -= nx * i; x[1] -= ny * i; x[2] -= nz * i; } }
      }
      if (p.d > .03) {      // and lies in its channel, which gives a little and tears wider when it is worked about
        S.dir(this.u0, U); V.dir(p.c, C); const a = U[1] * C[2] - U[2] * C[1], b = U[2] * C[0] - U[0] * C[2], c = U[0] * C[1] - U[1] * C[0], q = Math.sqrt(a * a + b * b + c * c), ang = Math.asin(Math.min(1, q)), give = .22 * Math.exp(-p.d * 8) + .07;
        if (ang > give && q > 1e-6) { E[0] = a / q; E[1] = b / q; E[2] = c / q; this.world.twist(S, V, E, (ang - give) * Math.min(1, p.d * 7) * .28); p.tear += (ang - give) * h; }
        const y = Math.min(1, 1.3 * h); V.undir(U, B); p.c[0] += (B[0] - p.c[0]) * y; p.c[1] += (B[1] - p.c[1]) * y; p.c[2] += (B[2] - p.c[2]) * y;
      }
    }
  }

  slide(h) {
    const S = this.body;
    for (const p of this.pins) {
      const V = p.body; if (p.gone) continue; V.point(p.e, E); S.dir(this.u0, U); S.velAt(E[0], E[1], E[2], A); V.velAt(E[0], E[1], E[2], B); const v = (A[0] - B[0]) * U[0] + (A[1] - B[1]) * U[1] + (A[2] - B[2]) * U[2];
      const ang = X => { const x = E[0] - X.x, y = E[1] - X.y, z = E[2] - X.z, a = y * U[2] - z * U[1], b = z * U[0] - x * U[2], c = x * U[1] - y * U[0]; return X.im + (a * a + b * b + c * c) * X.ii; }, w = ang(S) + ang(V), d = Math.max(0, p.d);
      // cloth and skin first, then flesh, then bone or the fist against his ribs. On the way out it holds on: hard at first, until it is loose in the hole
      if (v < -.02) p.tug += h; const held = 1 + 1.9 * Math.exp(-p.tug / .10) * (p.d > p.deep - .014 ? 1 : 0);
      const R = v > 0 ? (d < .006 ? p.skin : (55 + 560 * d) * p.hard + (d > p.bone ? 9000 * (d - p.bone) : 0)) : (p.trunk ? 46 + 860 * d : 30 + 420 * d) * held * (p.loose > 0 ? .15 : 1), j = clamp(-v / w, -R * h, R * h);
      S.blow(E[0], E[1], E[2], U[0] * j, U[1] * j, U[2] * j); V.blow(E[0], E[1], E[2], -U[0] * j, -U[1] * j, -U[2] * j); p.J -= j; p.v = v; if (p.d > p.deep) p.deep = p.d; if (p.d < -.004) p.gone = true;
    }
    if (this.lost || !this.f.foe || this.f.foe.gone) return;
    // who is near enough to be touched at all
    if (this.world.time - this.nearT > .012) { this.nearT = this.world.time; const m = this.along(.09), L = this.list; L.length = 0; for (const c of this.f.foe.rig.caps) { const b = c.body; if (Math.hypot(m[0] - b.x, m[1] - b.y, m[2] - b.z) < c.reach + .20) L.push(c); } }
    if (!this.list.length) return; if (this.pins.length < 2) this.probe(); this.draw(h);
  }

  // has the point gone into somebody?
  probe() {
    const S = this.body, foe = this.f.foe; this.along(this.len, E); S.dir(this.u0, U); let best = null, bg = 0;
    for (const c of this.list) {
      const q = c.body; if (this.pins.some(p => p.body === q || (TRUNK[q.name] && TRUNK[p.body.name]) || p.trunk && !TRUNK[q.name])) continue; const dx = E[0] - q.x, dy = E[1] - q.y, dz = E[2] - q.z; if (dx * dx + dy * dy + dz * dz > c.reach * c.reach) continue;
      const P = near(c, E), nx = E[0] - P[0], ny = E[1] - P[1], nz = E[2] - P[2], l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-6, gap = c.r * (/hand/.test(c.part) ? .55 : 1) - l;
      if (gap > bg) { const co = -(nx * U[0] + ny * U[1] + nz * U[2]) / l; if (co < (c.part === 'head' ? .55 : .30)) continue; bg = gap; best = { c, n: [nx / l, ny / l, nz / l], co, gap }; }
    }
    if (!best) return; const { c, n, co, gap } = best, V = c.body, back = Math.min(.03, gap / Math.max(.4, co)), e = mad(E, U, -back); S.velAt(E[0], E[1], E[2], A); V.velAt(E[0], E[1], E[2], B); const v = (A[0] - B[0]) * U[0] + (A[1] - B[1]) * U[1] + (A[2] - B[2]) * U[2], H = this.f.hands, k = H && H.h[this.S];
    if (v < (k && k.live > 0 && !k.spent ? .7 : 1.7) || v < .55 * Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2])) return;      // only leant on, cloth and skin keep it out; drawn across, it cuts
    const zone = c.zone === 'head' ? 'neck' : V.name.replace(/[LR]$/, ''), l = V.undir(sub(e, [V.x, V.y, V.z]), [0, 0, 0]), nl = V.undir(n, [0, 0, 0]), s = foe.rig.s, mid = Math.abs(l[0]) < .024 * s, front = nl[2] > .3;
    // breastbone, ribs taken badly, skull, hip: hard places
    const rib = zone === 'chest' && Math.random() < .22, bone = zone === 'head' ? .018 : zone === 'chest' ? (mid && front ? .035 : rib ? .02 + .05 * Math.random() : 9) : zone === 'pelvis' ? .11 : zone === 'shin' ? .05 : zone === 'hand' ? .03 : 9;
    const pin = { steel: this, f: foe, body: V, part: V.name, zone, trunk: !!TRUNK[V.name] || zone === 'neck' || zone === 'head', e: l, n: nl, c: V.undir(U, [0, 0, 0]), d: back, deep: 0, told: 0, J: 0, v0: v, v, hard: zone === 'chest' ? 1.2 : /arm|hand|shin/.test(zone) ? 1.3 : 1, skin: 40, bone, tear: 0, tug: 0, gone: false, in: false, t: 0, thick: 0, co, front };
    pin.thick = this.through(foe, V, e, U); this.pins.push(pin);
  }
  // how much of him there is along the way of the point
  through(foe, V, e, u) { const trunk = TRUNK[V.name], caps = foe.rig.caps.filter(c => trunk ? TRUNK[c.body.name] : c.body === V); let last = 0; for (let d = .01; d < .40; d += .01) { const x = mad(e, u, d); for (const c of caps) if (len(sub(x, near(c, x))) < c.r) { last = d; break; } if (d > last + .08) break; } return last; }

  // does the edge pass along somebody?
  draw(h) {
    const S = this.body; this.along(.012, O); this.along(this.len - .004, E); const D = sub(E, O), L2 = dot(D, D), H = this.f.hands, k = H && H.h[this.S], live = k && k.live > 0; S.dir(this.u0, U); S.dir(this.e0, C);
    for (const c of this.list) {
      const b = c.body; if (this.pins.some(p => p.body === b && p.d > .008 || p.trunk && TRUNK[b.name])) continue;
      // nearest points of blade and limb (two or three rounds are plenty)
      let t = .7, p = null, q = null; for (let i = 0; i < 3; i++) { p = mad(O, D, t); q = near(c, p); t = clamp(dot(sub(q, O), D) / L2, 0, 1); } p = mad(O, D, t); const n = sub(p, q), l = len(n) || 1e-6; if (l > c.r + .002) continue;
      S.velAt(p[0], p[1], p[2], A); b.velAt(p[0], p[1], p[2], B); const v = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], a = dot(v, U), w = mad(v, U, -a), vt = len(w); if (vt < (live ? 1.5 : 2.6)) continue;
      const ed = Math.abs(dot(w, C)) / vt, N = mul(n, 1 / l); let cut = this.cuts.find(x => x.body === b); const now = this.world.time;
      if (!cut) { if (now - ((this.cutT = this.cutT || {})[b.name] || -9) < .16) continue; this.cuts.push(cut = { body: b, cap: c, t0: now, len: 0, v: 0, ed: 0, last: null, at: null, zone: c.zone === 'head' ? 'neck' : b.name.replace(/[LR]$/, ''), part: b.name, tipped: t > .5 }); }
      cut.t = now; const P = mad(q, N, c.r); cut.at = b.undir([P[0] - b.x, P[1] - b.y, P[2] - b.z], cut.at || [0, 0, 0]); cut.n = b.undir(N, cut.n || [0, 0, 0]); cut.len += vt * h; cut.v = Math.max(cut.v, vt); cut.ed = Math.max(cut.ed, ed); cut.w = b.undir(mul(w, 1 / vt), cut.w || [0, 0, 0]);
      const f = Math.min(vt * .10, (18 + 34 * ed) * h) / vt; S.kick(p[0], p[1], p[2], -w[0] * f, -w[1] * f, -w[2] * f); b.blow(p[0], p[1], p[2], w[0] * f, w[1] * f, w[2] * f);
    }
  }

  // ------------------------------------------------------------------ once a frame, when physics is done
  after(dt) {
    const f = this.f, foe = f.foe, ev = this.events, H = f.hands, k = H && H.h[this.S]; this.wetT += dt; { const b = this.body, c = f.rig.b.chest, p = this.tip, a = b.velAt(p[0], p[1], p[2], [0, 0, 0]); this.v = Math.hypot(a[0] - c.vx, a[1] - c.vy, a[2] - c.vz); this.tv = a; }
    for (const p of this.pins) {
      p.t += dt; if (p.loose > 0) p.loose -= dt; const u = this.dir(); p.J = 0;
      if (!p.in && p.d > .010) { p.in = true; ev.push({ kind: 'in', p, v: p.v0, by: f, on: foe }); }
      if (p.in && p.deep > p.told + .004) { const was = p.told; p.told = p.deep = Math.min(p.deep, this.len); const M = HARM[p.zone].max, dd = Math.max(0, Math.min(p.deep * 100, M) - was * 100); ev.push({ kind: 'deep', p, dd, by: f, on: foe }); this.wet = Math.max(this.wet, Math.min(this.len, p.deep)); this.wetT = 0; if (!p.out && p.thick > .02 && p.deep > p.thick + .010) { p.out = true; ev.push({ kind: 'through', p, by: f, on: foe }); } }
      if (p.in && k && p.v < .25 && (p.t > .10 || p.deep > .15)) { if (!p.sat) { p.sat = true; H.landed(this.S); k.spent = Math.max(k.spent, .10); } }      // it is in as far as it will go: he stops leaning on it
      if (p.gone) { if (p.in) ev.push({ kind: 'free', p, by: f, on: foe, v: -p.v, u }); }
      // while it is in him that part of the body follows the knife more than his will
      else if (p.in) { const n = p.body; n.hurt = Math.max(n.hurt || 0, p.trunk ? .45 : .70); if (/arm|hand/.test(p.zone)) for (const q of ['uarm', 'farm', 'hand']) foe.rig.b[q + p.part.slice(-1)].hurt = .8; if (p.trunk) for (const q of ['chest', 'belly']) foe.rig.b[q].hurt = Math.max(foe.rig.b[q].hurt || 0, .35); }
    }
    if (this.pins.some(p => p.gone)) this.pins = this.pins.filter(p => !p.gone);
    // cuts: drawn as they are made, counted when the edge has left him
    for (const c of this.cuts) { if (c.at && c.t > (c.seen || -1)) { ev.push({ kind: 'line', c, from: c.last, to: c.at.slice(), by: f, on: foe }); c.last = c.at.slice(); c.seen = c.t; } }
    const now = this.world.time; for (let i = this.cuts.length - 1; i >= 0; i--) { const c = this.cuts[i]; if (now - c.t < .035) continue; this.cuts.splice(i, 1); this.cutT[c.part] = now; if (c.len > .012) ev.push({ kind: 'cut', c, by: f, on: foe }); }
  }
  // the hand opens
  take() { this.lost = false; const w = this.f.rig.j['wrist' + this.S]; w.swing = .85; w.max = 2.4; this.pins = []; this.cuts = []; }
  drop() { if (this.lost) return; this.lost = true; const w = this.f.rig.j['wrist' + this.S]; [w.swing, w.max] = this.wrist; for (const p of this.pins) p.gone = true; }
  dispose() { const i = this.world.extras.indexOf(this); if (i >= 0) this.world.extras.splice(i, 1); }
}

// ------------------------------------------------------------------ holes and what runs out of them
export class Wounds {
  constructor(f) { this.f = f; this.list = []; this.jets = []; this.lost = 0; }
  add(o) {
    if (this.list.length > 11) { let k = 0; this.list.forEach((w, i) => { if (w.sev < this.list[k].sev && !w.pin) k = i; }); this.list.splice(k, 1); }
    const w = { part: o.part, zone: o.zone, e: o.e.slice(), n: o.n.slice(), sev: o.sev ?? .2, kind: o.kind, pin: o.pin || null, open: 1, gush: 0, drip: 0, soak: 0, run: 0, r: .008, back: o.n[2] < -.2, t: 0, ml: 0 }; this.list.push(w); return w;
  }
  // the worst one he could lay a hand on
  worst(S) { const f = this.f; let best = null, k = .06; for (const w of this.list) { if (w.pin || w.back || w.t > 30 || /head|foot|shin|hand/.test(w.zone) || w.part === 'uarm' + S || w.part === 'farm' + S) continue; const q = HARM[w.zone].run * w.sev * w.open * 40; if (q > k) { k = q; best = w; } } return best; }

  // h: { fx, arena, gore }: threads down the skin, cloth that drinks it, drops from the hem, a puddle where he lies; and what is gone is gone
  update(dt, h) {
    const f = this.f, { fx, arena } = h, up = f.state === 'fight', skin = f.act.skin, much = h.gore; let flow = 0;
    for (const w of this.list) {
      w.t += dt; w.open = Math.max(.12, w.open * Math.exp(-dt / 26)); if (w.gush) w.gush = Math.max(0, w.gush - dt * .5);
      const inn = w.pin && !w.pin.gone, H = HARM[w.zone], held = f.hands && f.hands.press && f.hands.press.w === w && f.hands.press.k > .7, rate = w.sev * w.open * (inn ? .35 : 1) * (held ? .45 : 1) * (f.dead ? .55 : 1), b = f.rig.b[w.part], c = b.c, q = add(w.e, c), v = rate * (1 + 2.4 * w.gush) * (H.run / .004); flow += H.run * rate * (f.state === 'fight' ? 1 : 1.25);
      if (!much) continue;
      // soaking: the stain creeps outwards, mostly downwards, softly, as cotton takes it up
      w.soak -= dt * (.6 + v * .55); if (w.soak <= 0 && w.r < .05 + .11 * w.sev) {
        w.soak = .05; w.r += (.0015 + .0011 * Math.random()) * (.5 + .25 * v) * (w.r < .035 ? 2.2 : 1); const g = b.undir([0, -1, 0], [0, 0, 0]); for (const x of w.exit ? [q, add(w.exit.e, c)] : [q]) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, R = w.r, s = skin.near(w.part, x), u = R * Math.sqrt(Math.random()), d = [g[0] * .7 + Math.cos(a), g[1] * .7 + Math.sin(a), g[2] * .7 + Math.cos(a * 2.3) * .4]; if (skin.walk(s, d, u, true)) { const z = .009 + .010 * Math.random() + R * .22 * (1.15 - u / R); skin.mark(s, s.v || g, z * 1.15, z, .15, 3); } }
      }
      w.run -= dt * v; if (w.run <= 0) { w.run = .9 + 1.1 * Math.random(); skin.cut(w.part, q, .35 + .28 * Math.min(4, v)); if (w.exit) skin.cut(w.part, add(w.exit.e, c), .4); }
      // drops while he stands, a trickle where he lies
      const P = b.point(w.e, [0, 0, 0]); if (!up && P[1] < .42) { w.ml += v * 11 * dt; if (w.ml > .7) { arena.pour(P[0] + (Math.random() - .5) * .04, P[2] + (Math.random() - .5) * .04, w.ml * much, .015); w.ml = 0; } }
      else { w.drip -= dt * (.3 + v); if (w.drip <= 0) { w.drip = .26 + .4 * Math.random(); const n = b.dir(w.n, [0, 0, 0]), o = mad(P, n, .014); fx.bead(o[0], o[1], o[2], n[0] * .22 + b.vx * .6, -.05, n[2] * .22 + b.vz * .6, .0012 + .0014 * Math.random() * Math.min(1.4, .5 + v), f.act); } }
    }
    if (f.dead) this.jets.length = 0;      // no heart, no spurts: from now on it only runs
    for (let i = this.jets.length - 1; i >= 0; i--) { const j = this.jets[i]; j.t += dt; if (j.t < j.at) continue; const b = f.rig.b[j.w.part], p = b.point(j.w.e, [0, 0, 0]); fx.spray(p, b.dir(j.w.n, [0, 0, 0]), j.k, f.act, [b.vx, b.vy, b.vz], null, { beads: 3 + 14 * j.k }); this.jets.splice(i, 1); }
    this.flow = flow; return flow * dt;
  }
  gone(p) { for (const w of this.list) if (w.pin === p) w.pin = null; }
}
export { near as nearOn, LR };
