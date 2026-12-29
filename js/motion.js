// How a fighter moves. The whole body plays recorded boxing: steps, weight, hands and head come from the same instant of the same man.
// A search picks the piece of recording that goes on best from here to where he wants to be; changes of piece melt away in a few hundredths
// of a second, planted feet stay planted, and only the last stretch of a blow is bent towards the real target.
import { add, sub, mul, mad, lerp3, norm, len, dot, cross, qmul, qinv, qrot, qy, qx, qaxis, slerp, euler, qbasis, mix, sat, smooth, ramp, ease, clamp, wrapA, wob, bytes, RAD, QI } from './math.js';
import { PARTS } from './rig.js';
import { DB, TURNS, blank, sample, travel, search, unlike } from './moves.js';

const LR = ['L', 'R'], SIDE = { L: 0, R: 1 }, N12 = TURNS.length, LN2 = 4 * Math.LN2;

export function unpackClips(raw) {
  const o = {}; for (const n in raw) { const c = raw[n], q = bytes(Int16Array, c.q), p = bytes(Int16Array, c.p); o[n] = { fps: c.fps, n: c.n, Q: Float32Array.from(q, x => x / 32767), p: Float32Array.from(p, x => x / 10000) }; } return o;
}
export const flingType = (x, y) => { const l = Math.hypot(x, y); return l < .35 ? 'Straight' : y > Math.abs(x) ? 'Upper' : -y > Math.abs(x) * .9 ? 'Body' : 'Hook'; };

const rot = q => { const s = q[3] < 0 ? -1 : 1, w = Math.min(1, q[3] * s), n = Math.sqrt(Math.max(1e-12, 1 - w * w)), a = 2 * Math.acos(w) / (n < 1e-5 ? 1 : n) * s; return n < 1e-5 ? [q[0] * 2 * s, q[1] * 2 * s, q[2] * 2 * s] : [q[0] * a, q[1] * a, q[2] * a]; };      // quaternion -> turn vector
const turned = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
const unrot = r => { const a = Math.hypot(r[0], r[1], r[2]); if (a < 1e-6) return [r[0] / 2, r[1] / 2, r[2] / 2, 1]; const s = Math.sin(a / 2) / a; return [r[0] * s, r[1] * s, r[2] * s, Math.cos(a / 2)]; };
// an offset that dies away smoothly, whatever speed it started with
const fade = (x, v, half, dt) => { const y = LN2 / half / 2, e = Math.exp(-y * dt); for (let i = 0; i < x.length; i++) { const j = v[i] + x[i] * y; x[i] = e * (x[i] + j * dt); v[i] = e * (v[i] - j * y * dt); } };

export class Motion {
  constructor(rig, lead = 'L', taste = null, form = null) {
    this.rig = rig; this.lead = lead; this.rear = lead === 'L' ? 'R' : 'L'; this.m = lead === 'L' ? 1 : -1; this.mir = lead === 'R';
    this.taste = taste && DB ? DB.clips.map(c => taste[c.who] ?? .25) : null;      // whose way of moving suits him
    this.form = form || [7, 4];               // how little he likes to duck about, and to let his hands hang, when nothing asks for it
    this.x = this.z = this.yaw = this.faceTo = this.w = 0; this.want = [0, 0]; this.look = [0, 1.6, 2];
    this.guard = this.g = 0; this.lean = [0, 0]; this.ln = [0, 0]; this.fatigue = this.daze = 0; this.lame = { L: 0, R: 0 }; this.dip = [0, 0, 0]; this.t = Math.random() * 50; this.tempo = 1;
    this.strike = this.kick = null; this.src = blank(); this.nxt = blank(); this.base = TURNS.map(() => [0, 0, 0, 1]); this.prev = null;
    this.oq = TURNS.map(() => [0, 0, 0]); this.ov = TURNS.map(() => [0, 0, 0]); this.os = new Array(13).fill(0); this.osv = new Array(13).fill(0); this.bs = new Array(13).fill(0);
    this.feet = {}; for (const S of LR) this.feet[S] = { p: [0, 0], y: 0, yaw: 0, on: false, o: [0, 0], ov: [0, 0], dy: 0, dyv: 0, step: null, h: 0, ho: 0, hv: 0, t: [0, 0, 0], tv: [0, 0, 0], q: [0, 0, 0, 1], down: true };
    this.rx = [0, 0, 0]; this.rv = [0, 0, 0]; this.hurts = []; this.coverT = 9; this.wipe = null; this.kn = this.kneeTo = 0; this.knS = 'R'; this.seen = new Map(); this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    this.x = this.cx = x; this.z = this.cz = z; this.yaw = this.faceTo = yaw; this.w = 0; this.ux = this.uz = this.kx = this.kz = 0; this.vx = this.vz = this.mvx = this.mvz = 0; this.strike = this.kick = null; this.hurts = []; this.coverT = 9; this.wipe = null; this.kn = this.kneeTo = this.knv = 0; this.lunge = 0; this.rx.fill(0); this.rv.fill(0); this.daze = this.g = 0; this.ln = [0, 0]; this.arm = null; this.sink = 0; this.lastDir = null; this.half = .10; this.cut = false;
    if (!DB) return; const L = DB.clips.filter(c => c.free.length && c.free[0][1] - c.free[0][0] > 70 && (!this.taste || this.taste[c.id] < .1)), c = L[Math.floor(Math.random() * L.length)] || DB.clips.find(c => c.free.length); this.clip = c; this.f = c.free[0][0] + 2 + Math.random() * 20; this.end = c.free[0][1]; this.since = 0; for (const v of [...this.oq, ...this.ov]) v.fill(0); this.os.fill(0); this.osv.fill(0); this.prev = null;
    sample(c, this.f, this.mir, this.src); for (const S of LR) { const F = this.feet[S], p = this.ballAt(S); F.p = p; F.on = this.src.on[SIDE[S]]; F.o = [0, 0]; F.ov = [0, 0]; F.y = F.dy = F.dyv = 0; F.step = null; F.h = F.yaw = this.yaw + this.footYaw(S); F.ho = F.hv = 0; F.sh = undefined; F.t = [0, 0, 0]; F.tv = [0, 0, 0]; } this.pose(1 / 60);
  }

  toWorld(l) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + l[0] * c + l[2] * s, l[1], this.z - l[0] * s + l[2] * c]; }
  toLocal(w) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = w[0] - this.x, z = w[2] - this.z; return [x * c - z * s, w[1], x * s + z * c]; }
  dirW(l) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [l[0] * c + l[2] * s, l[1], -l[0] * s + l[2] * c]; }
  dirL(w) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [w[0] * c - w[2] * s, w[1], w[0] * s + w[2] * c]; }
  // somebody or something moved him bodily
  push(dx, dz) { this.x += dx; this.z += dz; this.cx += dx; this.cz += dz; }
  shove(vx, vz) { this.kx += vx; this.kz += vz; }
  ballAt(S) { const b = this.src.ball[SIDE[S]], L = this.rig.legLen, w = this.toWorld([b[0] * L, 0, b[2] * L + (S === this.lead ? this.lunge || 0 : 0)]); return [w[0], w[2]]; }
  home(S) { return this.ballAt(S); }
  // where a step of his own comes down: under him; and when he was shoved, where his weight will be by then
  landing(S, P, st) {
    const B = this.bal; if (!B) return [P[0] + this.ux * .06, P[1] + this.uz * .06]; const g = this.rig.b.pelvis, p = this.rig.p.pelvis, ox = g.x - p[0], oz = g.z - p[2]; if (!st.save) return [P[0] + ox + this.ux * .06, P[1] + oz + this.uz * .06];
    return this.under(S, P[0] + ox, P[1] + oz);
  }
  // the place where that foot would stop him: as far out as his weight will run, a little further, and off to its own side
  under(S, x, z) {
    const B = this.bal, l = B.lead, n = Math.hypot(l[0], l[1]); if (n < .02) return [x, z]; const s = this.rig.s, ux = l[0] / n, uz = l[1] / n, rx = x - B.c[0], rz = z - B.c[2], a = rx * ux + rz * uz, b = Math.max(a * .6, Math.min(1.22 * n + .06, .80 * s)); return [x + ux * (b - a), z + uz * (b - a)];
  }
  // his weight has left his feet: the one that has furthest to go, and is not standing under all of it, goes
  catch_(S, f, other, dev) {
    const B = this.bal; if (!B || B.urge < .30 || this.kneeTo || this.kn > .05 || !f.on || f.step || this.saveT > 0 || this.kick) return false; if (other.step ? other.step.t < .72 : !other.on) return false;
    const l = B.lead, score = K => { const P = this.ballAt(K), T = this.under(K, P[0], P[1]), q = this.feet[K].p; return Math.hypot(T[0] - q[0], T[1] - q[1]) - .9 * Math.max(0, .16 - Math.hypot(B.cop[0] - q[0], B.cop[1] - q[1])); };
    if (!other.step && score(S) < score(S === 'L' ? 'R' : 'L')) return false;
    const n = Math.hypot(l[0], l[1]); f.step = { t: 0, T: clamp(.30 - .16 * sat(n * 1.4), .17, .28) * (1 + .3 * this.daze + 1.1 * (B.pulled || 0)), from: f.p.slice(), h: (.05 + .06 * sat(n * 2)) * this.rig.s, dev, y0: f.y, save: true }; f.on = false; this.saveT = .10; this.saves = (this.saves || 0) + 1; return true;
  }
  footYaw(S) { const d = qrot(this.src.q[10 + SIDE[S]], [0, 0, 1]); return Math.atan2(d[0], d[2]); }
  get busy() { return !!(this.kick || (this.strike && this.strike.state !== 'back')); }

  // ------------------------------------------------------------------ changing to another piece of recording
  jump(c, f, half = .10, end = 0) {
    this.clip = c; this.f = f; this.end = end || c.n; this.since = 0; this.half = half; this.cut = true; const k = c.id * 100000 + Math.floor(f / 30); this.seen.set(k, this.t); if (this.seen.size > 60) this.seen.delete(this.seen.keys().next().value);
  }
  blendFrom() { this.cut = true; this.half = .10; }
  // which way things will go if nobody changes his mind, in the frame of the recording
  ahead() {
    const L = this.rig.legLen, sg = this.mir ? -1 : 1, o = [], sp = this.speed(); for (const t of [.25, .5, .75]) { const d = this.dirL([this.cx + this.want[0] * sp * t - this.x, 0, this.cz + this.want[1] * sp * t - this.z]); o.push(clamp(d[0] / L, -1.2, 1.2) * sg, clamp(d[2] / L, -1.2, 1.2)); } return o;
  }
  speed() { return (1 - .30 * this.fatigue) * (1 - .35 * this.daze); }
  seek(force) {
    const now = this.t, used = (c, g) => { const s = this.seen.get(c * 100000 + Math.floor(g / 30)); return s === undefined ? 0 : .22 * Math.max(0, 1 - (now - s) / 7); }, r = search(this.clip, this.f, this.ahead(), this.taste, used, [this.form[0] * (1 - 1.6 * sat(this.lean[1])), this.form[1] * (1 - .7 * this.fatigue)]);
    this.sought = this.t; if (r.c === this.clip && Math.abs(r.f - this.f) < 14 && !force) return; if (force || r.best < r.stay * .72 - .05) this.jump(r.c, r.f, force ? .085 : .11, r.end);
  }

  // ------------------------------------------------------------------ orders
  // the best recorded blow of this kind from the way he stands now
  pick(k, late) {
    const S = this.mir ? (k.S === 'L' ? 'R' : 'L') : k.S, type = k.type, now = this.t; let best = 1e9, m = null, at = 0; this.used = this.used || new Map();
    for (const p of DB.punches) {
      if (p.S !== S || p.type !== type) continue; const c = DB.clips[p.c], from = late ? Math.max(p.l, p.w - 3) : p.l; let s = 1e9, g = p.w; for (let f = from; f <= p.w; f += 2) { const u = unlike(this.clip, this.f, c, f) + (p.w - f) * .012; if (u < s) { s = u; g = f; } }
      const last = this.used.get(p.i); s += (last === undefined ? 0 : .9 * Math.max(0, 1 - (now - last) / 9)) + (this.taste ? this.taste[p.c] * .5 : 0) - .10 * (p.q || 0) - .05 * (p.v || 0) * (k.pow || 0) + (type === 'Body' ? 0 : 7 * Math.max(0, .77 - p.deep)) + Math.random() * .12; if (s < best) { best = s; m = p; at = g; }
    }
    if (!m) return false; this.used.set(m.i, now); k.m = m; k.u = 0; this.jump(DB.clips[m.c], at, late ? .05 : .06, m.r); return true;
  }
  load(S) { if (this.kick || !DB.punches.length) return false; const k = { S, type: 'Straight', state: 'load', t: 0, charge: 0, pow: 0, fx: 0, fy: 0, coil: 0, hit: 0 }; if (!this.pick(k)) return false; this.strike = k; this.wipe = null; return true; }
  choose(k) { const t = flingType(k.fx, k.fy); if (t === k.type) return; k.type = t; if (k.state === 'load') this.pick(k, k.t > .10); }
  throw(fx, fy, pow, aim) {
    const k = this.strike; if (!k || k.state !== 'load') return; k.fx = fx; k.fy = fy; k.pow = pow; this.choose(k); const m = k.m, c = DB.clips[m.c], s = this.rig.s, L = this.rig.legLen;
    if (this.f < m.w - 7) this.jump(c, m.w - 7, .05, m.r);
    const want = { Straight: k.S === this.lead ? .150 : .175, Hook: .185, Upper: .195, Body: .190 }[k.type] * mix(1.02, 1.14, pow) / (this.quick || 1), n = m.e - this.f; k.rate = clamp(n / 60 / want, .85, 1.45); k.T = n / 60 / k.rate; k.state = 'go'; k.t = 0; k.f0 = this.f; k.aim = aim; k.u = 0;
    // where the recorded fist would land, and what the body does about the difference
    const E = this.probe(c, m.e, k.S), d0 = travel(c, this.f, m.e, this.mir), T = this.toLocal(aim(k)), d = [T[0] - d0[0] * L - E[0], T[1] - E[1], T[2] - d0[1] * L - E[2]]; k.E = E;
    k.lz = clamp(d[2], -.22, .60 * s); k.lx = clamp(d[0] * .45, -.14, .14); k.twist = clamp(Math.atan2(d[0] - k.lx, Math.max(.45, T[2])), -.45, .45); k.drop = clamp(d[1] * .55, -.24, .05); k.bend = clamp(-d[1] * .55, -.10, .42); k.stepIn = Math.abs(k.lz) > .12 * s;
  }
  land(k, hard) { if (k && k.state === 'go' && !k.hit) { k.hit = 1; k.th = k.t; k.stop = k.t + (hard ? .060 : .025); } }
  startKick(aim) {
    if (this.kick || (this.strike && this.strike.state !== 'back') || !DB.kicks.length) return false; const S = this.rear, m = DB.kicks[Math.floor(Math.random() * DB.kicks.length)]; this.strike = null; const c = DB.clips[m.c], o = sample(c, m.e, this.mir, blank()), L = this.rig.legLen, T = this.toLocal(aim()), d = travel(c, m.l, m.e, this.mir); this.kick = { S, t: 0, aim, hit: 0, m, w: 0, lz: clamp(T[2] - o.ball[SIDE[S]][2] * L - d[1] * L - .05, -.35, .55), lx: clamp((T[0] - o.ball[SIDE[S]][0] * L) * .6, -.12, .12), u: 0 }; this.jump(c, m.l, .08, m.r); return true;
  }
  flinch(yaw, pitch, roll) { this.rv[0] += yaw; this.rv[1] += pitch; this.rv[2] += roll; }
  // A blow leaves a shape on the body that comes up fast and drains slowly; shapes add up. sx, sz: which way it travelled in his own frame (left+, forward+)
  react(kind, a, sx = 0, sz = -1, S = null) { this.hurts = this.hurts.filter(h => h.t < 1.5); if (this.hurts.length > 5) this.hurts.shift(); this.hurts.push({ kind, a, sx, sz, S, t: 0 }); if (kind !== 'shake') this.wipe = null; }
  // a blow he had begun is given up
  drop() { if (this.strike || this.kick) { this.strike = this.kick = null; this.since = 9; this.quit = true; } }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    this.t += dt; this.saveT = Math.max(0, (this.saveT || 0) - dt); const turn = wrapA(this.faceTo - this.yaw), wy = clamp(turn * (this.busy ? 6 : 8), -5.5, 5.5) * (1 - .5 * this.daze); this.w += (wy - this.w) * ease(16, dt); this.yaw += this.w * dt;
    this.coverT -= dt; const gd = Math.max(this.guard, this.coverT < 0 && this.coverT > -.55 && !this.strike && !this.kneeTo ? .8 : 0); this.g += (gd - this.g) * ease(gd > this.g ? (this.guard ? 17 : 9) : 9, dt);
    for (const h of this.hurts) h.t += dt; if (this.shakeIn > 0 && (this.shakeIn -= dt) <= 0 && !this.strike) this.react('shake', 1);
    if (this.bal) { const w = this.kneeTo ? 7.5 : 5.0, k = this.kneeTo ? 1 : 0; this.knv = (this.knv || 0) + (w * w * (k - this.kn) - 2 * w * (this.knv || 0)) * dt; this.kn = clamp(this.kn + this.knv * dt, 0, 1); if (!k && this.kn < .012 && this.knv <= 0) this.kn = this.knv = 0; }      // down on a knee and up again takes its time, or his own weight throws him
    else { this.kn = clamp(this.kn + (this.kneeTo > this.kn ? dt / .40 : -dt / .70), 0, 1); if (Math.abs(this.kneeTo - this.kn) < .03) this.kn = this.kneeTo; }
    if (this.wipe && ((this.wipe.t += dt / 1.15) > 1 || this.guard || this.strike)) this.wipe = null; for (let i = 0; i < 2; i++) this.ln[i] += (this.lean[i] - this.ln[i]) * ease(12, dt);
    for (let i = 0; i < 3; i++) { this.rv[i] += (-120 * this.rx[i] - 13 * this.rv[i]) * dt; this.rx[i] = clamp(this.rx[i] + this.rv[i] * dt, -1.2, 1.2); }
    this.go(dt); this.pose(dt);
  }

  // time runs on in the recording, and he travels
  go(dt) {
    const k = this.strike, q = this.kick, L = this.rig.legLen, f0 = this.f; let rate = this.tempo * (1 - .12 * this.fatigue - .2 * this.daze), ex = 0, ez = 0; this.since += dt;
    // on the leg that hurts he hurries, and it is slow to come after him
    { const l = this.lame, S = l.L >= l.R ? 'L' : 'R', a = l[S], F = this.feet; if (a > .03 && F) { const bad = F[S].on, good = F[S === 'L' ? 'R' : 'L'].on; rate *= bad && !good ? 1 + .85 * a : !bad && good ? 1 - .34 * a : 1 - .08 * a; } }
    if (this.raw) { this.f = this.raw.f += dt * 60; if (this.clip !== this.raw.c) { this.jump(this.raw.c, this.raw.f, .02); } }
    else if (k) {
      const m = k.m; k.t += dt;
      if (k.state === 'load') { k.charge = k.charge || 0; k.coil += (smooth(k.charge * 1.1) - k.coil) * ease(9, dt); rate = this.f < m.w - 1 ? 1.25 : 0; if (rate) this.f = Math.min(m.w, this.f + dt * 60 * rate); }
      else if (k.state === 'go') {
        const slow = k.hit ? .22 : 1, was = k.u; this.f = Math.min(m.e + 3, m.r - 2, this.f + dt * 60 * k.rate * slow); k.u = sat((this.f - k.f0) / Math.max(1, m.e - k.f0)); const du = smooth(k.u) - smooth(was); ex = k.lx * du; ez = k.lz * du;
        if (k.hit ? k.t >= k.stop : this.f >= Math.min(m.e + 2.5, m.r - 2.1)) { k.state = 'back'; k.t = 0; k.ub = k.u; if (k.hit && this.f < m.e - 1) this.jump(DB.clips[m.c], this.fold(m, k.S), .06, m.r); k.f1 = this.f; k.Tb = (m.r - this.f) / 60; }
      } else { rate = 1.12 * (1 - .15 * this.fatigue); this.f += dt * 60 * rate; if (this.f >= m.r - 1) { this.strike = null; this.seek(true); } }
    } else if (q) {
      const m = q.m; q.t += dt; rate = q.hit && q.t < q.hit + .06 ? .25 : 1.25; this.f += dt * 60 * rate; { const was = q.u; q.u = sat((this.f - m.l) / (m.e - m.l)); const du = smooth(q.u) - smooth(was); ex = q.lx * du; ez = q.lz * du; } if (this.f >= m.r - 1) { this.kick = null; this.seek(true); }
    } else {
      rate *= 1; this.f += dt * 60 * rate; const w = this.want, d = this.wantWas = this.wantWas || [0, 0], change = Math.hypot(w[0] - d[0], w[1] - d[1]) > .35; if (this.quit || this.f >= this.end - 3) { this.quit = false; this.seek(true); } else if (this.t - (this.sought || 0) > (change ? .05 : .12) && this.since > (change ? .12 : .28)) this.seek(false); this.wantWas = [w[0], w[1]];
    }
    // the way the recorded man went, plus what is missing to where this one is wanted
    const same = this.f >= f0 && this.f - f0 < 6 && !this.cut; this.df = same ? this.f - f0 : 0; const d = same ? travel(this.clip, f0, this.f, this.mir) : [this.src.v[0] * dt, this.src.v[1] * dt], still = this.kneeTo || this.kn > .2 ? 0 : 1, v = this.dirW([(d[0] * L) * still + ex, 0, (d[1] * L) * still + ez]); this.x += v[0]; this.z += v[2];
    const sp = this.speed() * (k && k.state === 'go' ? .25 : q ? .1 : 1) * still, acc = (this.bal ? 4.5 : 9) * dt, ax = this.want[0] * sp - this.ux, az = this.want[1] * sp - this.uz, al = Math.hypot(ax, az), g = al > acc ? acc / al : 1; this.ux += ax * g; this.uz += az * g; this.cx += this.ux * dt; this.cz += this.uz * dt;
    if (this.hop > 0) { this.hop -= dt; const D = this.dodge; this.x += D[0] * dt; this.z += D[1] * dt; this.cx += D[0] * dt; this.cz += D[1] * dt; v[0] += D[0] * dt; v[2] += D[1] * dt; }
    if (this.dash) { const D = this.dash; this.x += D[0] * dt; this.z += D[1] * dt; this.cx += D[0] * dt; this.cz += D[1] * dt; v[0] += D[0] * dt; v[2] += D[1] * dt; }      // going in with a blow
    const ox = this.x, oz = this.z; { const kd = Math.exp(-5.5 * dt); this.push(this.kx * dt, this.kz * dt); this.kx *= kd; this.kz *= kd; }
    if (q || k && (k.state === 'go' || k.state === 'back')) { this.cx += v[0] * .9; this.cz += v[2] * .9; }      // a step taken with a blow counts
    const dx = this.cx - this.x, dz = this.cz - this.z, l = Math.hypot(dx, dz), move = Math.hypot(this.ux, this.uz), free = mix(.13, .02, sat(move * 1.5)); if (l > free) { const p = Math.min(l - free, (mix(1.6, 5.5, sat(move * 1.2)) * (l - free)) * dt, 1.5 * dt) / l; this.x += dx * p; this.z += dz * p; } if (l > .55) { this.cx = this.x + dx / l * .55; this.cz = this.z + dz / l * .55; }
    this.vx = this.ux; this.vz = this.uz; { const e = ease(14, dt), i = 1 / Math.max(dt, 1e-3); this.mvx += (v[0] * i + (this.x - ox) * i - this.mvx) * e; this.mvz += (v[2] * i + (this.z - oz) * i - this.mvz) * e; }      // the speed he means to have
  }

  // after contact the arm comes back from as far as it got: the frame of the way back where the fist is equally far out
  fold(m, S) { const c = DB.clips[m.c], o = blank(), reach = f => { sample(c, f, this.mir, o); const s = SIDE[S] * 3 + 4, u = qrot(o.q[s], [1, 0, 0]), a = qrot(o.q[s + 1], [1, 0, 0]); return len(add(u, a)); }, x = reach(this.f); let b = 9, g = m.e; for (let f = m.e; f < Math.min(m.r - 4, m.e + 16); f++) { const d = Math.abs(reach(f) - x); if (d < b) { b = d; g = f; } } return g; }

  // where the recorded fist is at frame f on this body, in the root frame
  probe(c, f, S) {
    const rig = this.rig, L = rig.legLen, o = sample(c, f, this.mir, blank()), kq = {}, kp = {}, kc = { L: rig.clav.L, R: rig.clav.R }; for (const n of PARTS) { kq[n] = rig.q[n]; kp[n] = rig.p[n]; }
    TURNS.forEach((n, i) => { rig.q[n] = this.limb(n, o.q[i]); }); for (const s of LR) rig.clav[s] = mul(o.clav[SIDE[s]], L); rig.place(this.pelvisAt([0, o.h * L + rig.at('footL')[1], 0], rig.q.pelvis)); const r = this.fist(S).fist;
    for (const n of PARTS) { rig.q[n] = kq[n]; rig.p[n] = kp[n]; } rig.clav.L = kc.L; rig.clav.R = kc.R; return r;
  }
  limb(n, q) { const r = this.rig.rest; return n === 'uarmL' ? qmul(q, r.L.uf) : n === 'uarmR' ? qmul(q, r.R.uf) : n === 'farmL' ? qmul(q, r.L.ff) : n === 'farmR' ? qmul(q, r.R.ff) : n === 'handL' ? qmul(q, r.L.hf) : n === 'handR' ? qmul(q, r.R.hf) : q; }
  pelvisAt(hip, q) { const rig = this.rig, m = lerp3(rig.at('thighL'), rig.at('thighR'), .5); return sub(hip, qrot(q, sub(m, rig.c.pelvis))); }
  fist(S) { const rig = this.rig, r = rig.rest[S], sh = rig.shoulderPos(S), u = qrot(rig.q['uarm' + S], r.u), f = qrot(rig.q['farm' + S], r.f), el = mad(sh, u, r.lu), wr = mad(el, f, r.lf), k = qrot(rig.q['hand' + S], r.k0); return { sh, el, wr, f, k, fist: mad(wr, k, r.grip) }; }

  // ------------------------------------------------------------------ pose
  pose(dt) {
    const { rig, m, t, src } = this, s = rig.s, L = rig.legLen, tired = this.fatigue, daze = this.daze, k = this.strike, Y = qy(this.yaw), P = this.prev;
    sample(this.clip, this.f, this.mir, src);
    const ex = [src.h, ...src.clav[0], ...src.clav[1], ...src.knee[0], ...src.knee[1]];
    const was = this.cut && !!P; if (this.cut) {      // what was on screen, minus what the new piece shows, fades away
      this.cut = false; if (P) { sample(this.clip, Math.min(this.clip.n - 2, this.f + 1), this.mir, this.nxt); for (let i = 0; i < N12; i++) { this.oq[i] = rot(qmul(P.q[i], qinv(src.q[i]))); const w = rot(qmul(this.nxt.q[i], qinv(src.q[i]))); for (let j = 0; j < 3; j++) this.ov[i][j] = clamp(P.w[i][j] - w[j] * 60, -14, 14); } const nx = [this.nxt.h, ...this.nxt.clav[0], ...this.nxt.clav[1], ...this.nxt.knee[0], ...this.nxt.knee[1]]; for (let j = 0; j < 13; j++) { this.os[j] = P.s[j] - ex[j]; this.osv[j] = clamp(P.sv[j] - (nx[j] - ex[j]) * 60, -4, 4); } }
    } else { const h = this.half || .1; for (let i = 0; i < N12; i++) fade(this.oq[i], this.ov[i], h, dt); fade(this.os, this.osv, h, dt); }
    const Q = src.q.map((q, i) => { const o = this.oq[i]; return o[0] * o[0] + o[1] * o[1] + o[2] * o[2] < 1e-9 ? q.slice() : qmul(unrot(o), q); }), X = ex.map((x, i) => x + this.os[i]);
    { const w = Q.map((q, i) => P ? mul(rot(qmul(q, qinv(P.q[i]))), 1 / Math.max(dt, 1e-3)) : [0, 0, 0]); const sv = X.map((x, i) => P ? (x - P.s[i]) / Math.max(dt, 1e-3) : 0); this.prev = { q: Q.map(q => q.slice()), w, s: X.slice(), sv }; }

    // ---- what comes on top: breath, leaning, blows taken. Turns in degrees about the frame of the fight
    const breath = Math.sin(t * (1.9 + 2.4 * tired)) * (.4 + 1.6 * tired); let py = 0, pp = 0, pr = 0, px = 0, pz = 0, ph = 0, cy = 0, cp = .8 * breath + 6 * tired, cr = 0, hy1 = 0, hp1 = 0, hr1 = 0, belly = 0, open = 0, knock = 0, off = 0; const tuck = { L: 0, R: 0 }, deg = 57.3;
    cp += 6 * this.g; ph -= .02 * this.g; { const lx = this.ln[0], dk = this.ln[1]; cr -= 22 * lx; pr -= 7 * lx; px += .10 * lx; cy -= 10 * lx; ph -= .05 * Math.abs(lx) + .21 * dk; cp += 22 * dk; pp += 9 * dk; pz -= .05 * dk; }
    if (daze > .01) { px += daze * .09 * wob(t * 1.6, 11); pz += daze * .08 * wob(t * 1.4, 12); ph -= daze * .07; cr += daze * 15 * wob(t * 1.3, 13); cp += daze * (9 + 10 * wob(t * 1.1, 14)); pr += daze * 7 * wob(t * 1.6, 15); }
    for (const h of this.hurts) {
      const a = h.a, sg = h.sx >= 0 ? 1 : -1, B = (d, up, hold, down) => { const u = h.t - d; return u <= 0 ? 0 : smooth(u / up) * (1 - smooth((u - up - hold) / down)); };
      if (h.kind === 'face') { const e = B(0, .05, .05, .36), f = B(.03, .09, .06, .42); hp1 -= .34 * a * e; hy1 += .34 * a * h.sx * e; cp -= 17 * a * f; pp -= 6 * a * f; pz -= .05 * a * f; ph -= .03 * a * f; cy += 9 * a * h.sx * f; open += .8 * a * f; off = Math.max(off, e); }
      else if (h.kind === 'side') { const e = B(0, .05, .06, .36), f = B(.025, .09, .07, .42); hy1 += .62 * a * sg * e; hr1 -= .24 * a * sg * e; cy += 23 * a * sg * f; cr -= 13 * a * sg * f; px += .065 * a * sg * f; ph -= .045 * a * f; open += .7 * a * f; off = Math.max(off, e); }
      else if (h.kind === 'up') { const e = B(0, .05, .05, .42), f = B(.02, .09, .07, .45); hp1 -= .50 * a * e; cp -= 19 * a * f; pz -= .045 * a * f; ph += .03 * a * B(0, .05, .02, .10) - .06 * a * B(.14, .12, .06, .40); open += .9 * a * f; off = Math.max(off, e); }
      else if (h.kind === 'gut') { const e = B(0, .08, .12 + .22 * a, .50); cp += 29 * a * e; pp += 10 * a * e; pz -= .085 * a * e; ph -= .075 * a * e; hp1 += .22 * a * e; cr -= 12 * a * h.sx * e; belly = Math.max(belly, Math.min(1, a * 1.15) * B(.05, .12, .16 + .3 * a, .42)); }
      else if (h.kind === 'leg') { const e = B(0, .07, .10, .42), l = h.S === 'L' ? 1 : -1; ph -= .09 * a * e; pr += 5 * l * a * e; cr -= 9 * l * a * e; cp += 10 * a * e; px += .03 * l * a * e; }
      else if (h.kind === 'buckle') { const e = B(.03, .11, .05, .36); ph -= .17 * a * e; px += .05 * sg * a * e; cp += 9 * a * e; pp += 5 * a * e; hp1 += .12 * a * e; knock = Math.max(knock, e * a); open += .8 * a * e; }
      else if (h.kind === 'rib') { const e = B(0, .07, .16 + .12 * a, .62), f = B(.02, .10, .10, .55); cr += 21 * a * sg * e; pr -= 5 * a * sg * e; px += .085 * a * sg * f; cp += (15 + 9 * Math.max(0, -h.sz)) * a * e; pp += 5 * a * e; ph -= .085 * a * e; hr1 += .20 * a * sg * e; hp1 += .16 * a * e; cy -= 11 * a * sg * f; tuck[sg > 0 ? 'R' : 'L'] = Math.max(tuck[sg > 0 ? 'R' : 'L'], Math.min(1, a) * e); }
      else if (h.kind === 'reel') { const e = B(0, .08, .18, .75), q = .5 + .5 * Math.sin(h.t * 7.5 + h.sx * 3); cp -= 13 * a * e * clamp(-h.sz * 1.4, -1, 1); cr -= 10 * a * h.sx * e; pp -= 5 * a * e * clamp(-h.sz * 1.4, -1, 1); ph -= (.05 + .05 * q) * a * e; pz += .05 * a * h.sz * e; px += .05 * a * h.sx * e; open += .85 * a * e; off = Math.max(off, .5 * e); }
      else if (h.kind === 'shake') hy1 += .17 * a * Math.sin(h.t * 19) * B(0, .10, .28, .22);
    }
    // a leg that hurts: it gives at the knee while he is on it and his trunk comes over it; when he can, he stands on the other
    { const l = this.lame, S = l.L >= l.R ? 'L' : 'R', a = l[S], F = this.feet, D = this.dip; if (a > .02 || D[0] + D[1] + D[2] > .004) { const bad = F[S].on, good = F[S === 'L' ? 'R' : 'L'].on, q = S === 'L' ? 1 : -1, to = [bad && !good ? a : 0, bad && good ? a : 0, bad ? 0 : a], w = [to[0] > D[0] ? 18 : 8, 6, 11]; for (let i = 0; i < 3; i++) D[i] += (to[i] - D[i]) * ease(w[i], dt); ph -= .078 * D[0] + .014 * D[1]; px += q * (.034 * D[0] - .050 * D[1] - .022 * D[2]); cr += q * (-11 * D[0] + 5 * D[1] + 7 * D[2]); pr += q * (3 * D[0] - 3 * D[2]); cp += 10 * D[0] + 4 * D[1] + 3 * D[2]; pp += 4 * D[0]; hp1 += .10 * D[0]; } }
    const Kn = this.bal ? this.kn : smooth(this.kn); if (Kn > 0) { ph -= .40 * Kn; cp += 25 * Kn; pp += 13 * Kn; hp1 += (.20 + .05 * Math.sin(t * 2.6)) * Kn; cp += 2.5 * Kn * Math.sin(t * 5); belly = Math.max(belly, Kn); }
    cy += this.rx[0] * deg; cp += this.rx[1] * deg * .8; cr += this.rx[2] * deg * .8; py += this.rx[0] * deg * .4; pp += this.rx[1] * deg * .25;
    // the blow under way: held back while it is loaded, turned and lowered onto its target when it goes
    let bend = 0; if (k) {
      const sg = k.S === 'L' ? 1 : -1; if (k.state === 'load') { const c = k.coil; cy += 11 * sg * c; py += 6 * sg * c; ph -= .035 * c; cp += 3 * c; } else { const c = k.coil * (k.state === 'go' ? 1 - smooth(k.u * 2.2) : 0); cy += 11 * sg * c; py += 6 * sg * c; ph -= .035 * c; }
      bend = k.state === 'go' ? smooth((k.u - .06) / .86) : k.state === 'back' ? k.b1 * (1 - smooth(k.t / .24)) : 0; if (k.state === 'go') k.b1 = bend; if (k.twist !== undefined) { cy += k.twist * deg * bend; py += k.twist * deg * .45 * bend; ph += k.drop / s * bend; cp += k.bend * deg * .75 * bend; pp += k.bend * deg * .25 * bend; }
    }
    // with a long weapon in his hands the trunk stands behind the weapon; steps and weight stay as recorded
    const H = this.pole && !this.pole.lost ? this.pole.shape(dt) : null; if (H) { px += H.px; pz += H.pz; ph += H.ph; cy += H.cy; py += H.py || 0; cp += H.cp; cr += H.cr; pp += H.pp; hp1 += H.hp; hr1 += H.hr; knock = Math.max(knock, H.knock); Q[0] = slerp(Q[0], H.pel, H.w); Q[2] = slerp(Q[2], H.chest, H.w); Q[1] = slerp(Q[1], slerp(H.pel, H.chest, .5), H.w); }
    const E = (y, p, r) => euler(y * RAD, p * RAD, r * RAD), Ap = E(py, pp, pr), Ac = E(cy, cp, cr), Ab = slerp(Ap, Ac, .55);
    rig.q.pelvis = qmul(Y, qmul(Ap, Q[0])); rig.q.belly = qmul(Y, qmul(Ab, Q[1])); rig.q.chest = qmul(Y, qmul(Ac, Q[2]));
    const cl = [mul(X.slice(1, 4), L), mul(X.slice(4, 7), L)]; for (const S of LR) rig.clav[S] = cl[SIDE[S]]; if (H) rig.clav[this.rear] = add(rig.clav[this.rear], [0, .004, .040 * H.clav]);
    const w = this.toWorld([px * s, 0, pz * s]), ankle = rig.at('footL')[1]; let hip = [w[0], X[0] * L * (1 - Kn * .06) + ankle + ph * s - this.sink, w[2]], pel = this.pelvisAt(hip, rig.q.pelvis); rig.q.head = qmul(Y, Q[3]); rig.place(pel);
    // ---- head: recorded, with the eyes brought onto the other man
    const lk = this.dirL(sub(this.look, rig.p.head)), dist = Math.hypot(lk[0], lk[2]), nearBy = sat((dist - .10) / .30), hyaw = clamp(Math.atan2(lk[0], Math.max(lk[2], .12)) * nearBy, -1, 1), hpit = clamp(-Math.atan2(lk[1], Math.max(.25, dist)), -.5, .7), lag = (1 - .75 * daze) * (1 - .65 * off) * (1 - .6 * Kn), hf = qrot(Q[3], [0, 0, 1]), sy = Math.atan2(hf[0], hf[2]), sp = -Math.asin(clamp(hf[1], -1, 1));
    const Ah = euler((hyaw - sy) * .8 * lag + hy1 + this.rx[0] * 1.1, 0, 0), tilt = clamp(hpit + .12 - sp, -.6, .6) * .7 * lag + hp1 + (.10 * tired + .26 * daze + .08 * this.g) + this.rx[1];
    { let q = qmul(Ah, Q[3]); q = qmul(q, qx(tilt)); const C = qmul(Ac, QI); q = qmul(slerp(QI, C, .30), q); q = qmul(q, euler(0, 0, hr1 + this.rx[2] + daze * .2 * wob(t * 1.2, 17))); rig.q.head = qmul(Y, q); const a = turned(rig.q.chest, rig.q.head); if (a > 1.12) rig.q.head = slerp(rig.q.chest, rig.q.head, 1.12 / a); }      // no owl
    rig.place(pel);
    // ---- arms
    const Aa = qmul(Y, Ac); for (const [n, i] of [['uarmL', 4], ['farmL', 5], ['handL', 6], ['uarmR', 7], ['farmR', 8], ['handR', 9]]) rig.q[n] = qmul(Aa, this.limb(n, Q[i])); rig.place(pel);
    if (H) { if (!this.pole.late) this.pole.arms(dt); } else for (const S of LR) this.armOf(S, { k, bend, belly, open, tuck: tuck[S], Kn, dt, tired, daze });
    // ---- legs
    this.legs(dt, pel, knock, X, was); this.shown = 1; if (H && this.pole.late) this.pole.arms(dt);
  }

  // One arm: as recorded, then moved by whatever else the hand has to do
  armOf(S, o) {
    const { rig } = this, s = rig.s, sg = S === 'L' ? 1 : -1, lead = S === this.lead, a = this.fist(S), k = o.k, mine = k && k.S === S, F0 = this.toLocal(a.fist), head = this.toLocal(rig.p.head); let fist = F0.slice(), pole = this.dirL(norm(sub(a.el, lerp3(a.sh, a.wr, .5)))), n = this.dirL(qrot(rig.q['hand' + S], rig.rest[S].n0)), moved = false; const to = (p, w) => { if (w > .002) { fist = lerp3(fist, p, w); moved = true; } };
    const D = this.arm || (this.arm = { L: [0, 0, 0], R: [0, 0, 0] });
    if (!mine) {
      const sag = .06 * o.tired + .20 * o.daze, out = .05 * o.daze + .07 * o.open; if (sag + out > .002) { fist = add(fist, [sg * out * s, -sag * s, .05 * o.open * s]); moved = true; }
      if (this.g > .002) { to(add(head, mul([sg * .080, -.045, .155 + (lead ? .02 : 0)], s)), this.g); pole = lerp3(pole, [sg * .16, -1, .22], this.g); n = lerp3(n, [sg * .45, .05, 1], this.g); }
      if (o.belly > .01) { const bl = this.toLocal(rig.p.belly), rest = lead && o.Kn > .3, at = rest ? [sg * .15 * s, mix(bl[1], .55 * s, .9), bl[2] + .30 * s] : this.toLocal(add(rig.p.belly, qrot(rig.q.belly, mul([-sg * .035, lead ? .055 : -.035, .165], s)))); to(at, o.belly); pole = lerp3(pole, rest ? [sg * .7, -.2, -.5] : [sg * .95, -.45, -.25], o.belly); n = lerp3(n, [sg * .2, .2, 1], o.belly); }
      if (o.tuck > .01) { to(this.toLocal(add(rig.p.chest, qrot(rig.q.chest, mul([sg * .10, .02, .20], s)))), o.tuck * .9); pole = lerp3(pole, [sg * .35, -1, -.55], o.tuck); }
      if (this.wipe && this.wipe.S === S) { const u = this.wipe.t, w = smooth(u / .22) * (1 - smooth((u - .68) / .32)), x = smooth((u - .24) / .40), nose = this.toLocal(add(rig.p.head, qrot(rig.q.head, sub(add(rig.eye, mul([sg * (.045 - .10 * x), -.045, .085], s)), rig.c.head)))); to(nose, w); pole = lerp3(pole, [sg * 1, -.35, .2], w); n = lerp3(n, [0, .5, -1], w); }
    } else if (k.state === 'go' && k.aim) {
      if (!k.hit && k.u < .92) k.to = k.aim(k) || k.to; const T = this.toLocal(k.to), c = DB.clips[k.m.c], L = rig.legLen, r = travel(c, this.f, k.m.e, this.mir), q = 1 - smooth(k.u), pr = [k.E[0] + r[0] * L + k.lx * q, k.E[1], k.E[2] + r[1] * L + k.lz * q], ref = lerp3(pr, F0, smooth(k.u)), w = o.bend, d = sub(T, ref), l = len(d), lim = .42 * s; k.miss = l; D[S] = mul(d, w * (l > lim ? lim / l : 1)); fist = add(fist, D[S]); moved = true;
      const want = { Straight: [sg * .14, 1, .05], Hook: [0, .80, .62], Upper: [sg * .1, .15, 1], Body: [sg * .3, .75, .6] }[k.type]; n = lerp3(n, want, w * .55);
    }
    if (!(mine && k.state === 'go') && len(D[S]) > .002) { const h = Math.exp(-o.dt * 13); D[S] = mul(D[S], h); fist = add(fist, D[S]); moved = true; }
    if (!moved) return;
    // no hand passes through his own face
    if (!mine) { const lo = (this.wipe && this.wipe.S === S ? .06 : .115) * s, eye = this.toLocal(add(rig.p.head, qrot(rig.q.head, sub(add(rig.eye, mul([0, -.03, -.02], s)), rig.c.head)))), d = sub(fist, eye), l = len(d); if (l < lo) fist = mad(eye, norm(add(mul(d, 1 / lo), mul([sg * .35, -.3, .9], 1.1 * (1 - l / lo)))), lo); }
    const blend = Math.min(1, len(sub(fist, F0)) / .03); if (blend < .02) return; const kf = this.dirW(this.dirL(a.k)), R = rig.rest[S]; (this.lastDir = this.lastDir || {})[S] = kf;
    let f = a.f; const W = this.toWorld(fist), P = this.dirW(pole), nk = norm(this.dirW(n)); { const sh = a.sh, v = sub(W, sh), l = len(v), lo = .24 * s; if (l < lo) { const g = norm(add(mul(v, 1 / lo), mul(this.dirW([sg * .25, -.60, .75]), 1.15 * (1 - l / lo)))); W[0] = sh[0] + g[0] * lo; W[1] = sh[1] + g[1] * lo; W[2] = sh[2] + g[2] * lo; } }
    const bent = qmul(qinv(qbasis(a.f, qrot(rig.q['farm' + S], R.h))), qbasis(a.k, qrot(rig.q['hand' + S], R.n0))); for (let i = 0; i < 4; i++) { const x = rig.arm(S, mad(W, norm(lerp3(f, a.k, .3)), -R.grip), P); f = norm(lerp3(f, x.f, .6)); }
    const x = rig.arm(S, mad(W, norm(lerp3(f, a.k, .3)), -R.grip), P); rig.hand(S, norm(lerp3(x.f, a.k, .3)), nk);
  }

  // Feet that are down stay where they are; feet in the air go where the recording takes them; a foot left too far behind takes a step of its own
  legs(dt, pel, knock, X, cut) {
    const { rig, src } = this, s = rig.s, L = rig.legLen, F = this.feet, kneel = this.kneeTo || this.kn > .05, lim = .17 * s;
    for (const S of LR) {
      const f = F[S], i = SIDE[S], P = this.home(S), y = Math.max(0, src.ball[i][1]) * L, on = src.on[i], other = F[S === 'L' ? 'R' : 'L'], was = f.p, sq = src.q[10 + i], sh = this.footYaw(S), tilt = rot(qmul(qy(-sh), sq)), H = this.yaw + sh;
      if (kneel) {
        const back = S === this.knS, sd = S === 'L' ? 1 : -1, w = this.toWorld(back ? [sd * .12 * s, 0, -.40 * s] : [sd * .15 * s, 0, .27 * s]), k = ease(11, dt); f.p = [f.p[0] + (w[0] - f.p[0]) * k, f.p[1] + (w[2] - f.p[1]) * k]; f.y *= .8; f.on = true; f.step = null; f.q = slerp(f.q, qmul(qy(this.yaw + (back ? -sd * .15 : sd * .12)), qx((back ? 64 : 2) * RAD)), k); f.o = [f.p[0] - P[0], f.p[1] - P[1]]; f.ov = [0, 0]; const d = qrot(f.q, [0, 0, 1]); f.h = f.yaw = Math.atan2(d[0], d[2]); f.t = rot(qmul(qmul(qy(-f.h), f.q), qinv(unrot(tilt)))); f.tv = [0, 0, 0]; f.sh = sh; f.down = true; continue;
      }
      if (cut) { const T = rot(qmul(f.tilt || QI, qinv(unrot(tilt)))); f.t = T; f.tv = [0, 0, 0]; } else fade(f.t, f.tv, this.half * .8, dt);
      f.tilt = qmul(unrot(f.t), unrot(tilt));
      const stretch = Math.hypot(f.p[0] - P[0], f.p[1] - P[1]), dev = wrapA(f.h - H), pivot = cut || f.sh === undefined ? 0 : wrapA(sh - f.sh) + src.turn * (this.df || 0) / 60; f.sh = sh;
      if (f.step) {      // a step the recording did not have
        const st = f.step; st.t += dt / st.T; const u = Math.min(1, st.t), e = smooth(u), to = this.landing(S, P, st); f.p = [mix(st.from[0], to[0], e), mix(st.from[1], to[1], e)]; f.y = Math.max(y, st.y0 * (1 - e) + st.h * Math.sin(Math.PI * u)); f.h = H + st.dev * (1 - e);
        if (u >= 1) { f.step = null; f.on = on; f.o = [f.p[0] - P[0], f.p[1] - P[1]]; f.ov = [0, 0]; f.ho = wrapA(f.h - H); f.hv = 0; f.y0 = f.y; if (this.onStep) this.onStep(S, st.T, Math.hypot(st.from[0] - f.p[0], st.from[1] - f.p[1]) / st.T); }
      } else if (f.on) {
        f.h += pivot; f.y += (0 - f.y) * ease(30, dt); const k = this.strike && this.strike.state === 'go' ? 1.5 : 1;
        const K0 = this.strike, go = K0 && K0.state === 'go' && K0.stepIn && S === (K0.lz > 0 ? this.lead : this.rear);
        if (this.catch_(S, f, other, dev)) { }
        else if (go && !other.step) { K0.stepIn = false; f.step = { t: 0, T: Math.max(.13, K0.T * .95), from: f.p.slice(), h: .045 * s, dev, y0: f.y }; f.on = false; }      // he steps in with the blow
        else if ((stretch > lim * k || Math.abs(dev) > .60) && (!other.step || stretch > lim * 1.9) && !this.kick) { f.step = { t: 0, T: clamp(.21 - .05 * sat((stretch - lim) * 5), .15, .21) * (1 + .25 * this.daze + .40 * this.lame[S] - .18 * this.lame[S === 'L' ? 'R' : 'L']), from: f.p.slice(), h: (.020 + .10 * Math.min(.35, stretch)) * s, dev, y0: f.y }; f.on = false; }
        else if (!on && !(this.bal && (this.bal.urge > .3 || other.step && other.step.save))) { f.on = false; f.o = [f.p[0] - P[0], f.p[1] - P[1]]; f.ov = [0, 0]; f.ho = dev; f.hv = 0; f.yo = f.y - y; f.yv = 0; }
      } else {
        const y1 = [f.yo || 0], y2 = [f.yv || 0], h1 = [f.ho], h2 = [f.hv]; if (cut) { f.o = [was[0] - P[0], was[1] - P[1]]; f.ov = [0, 0]; h1[0] = dev; h2[0] = 0; y1[0] = f.y - y; y2[0] = 0; }
        fade(f.o, f.ov, .055, dt); fade(h1, h2, .06, dt); fade(y1, y2, .05, dt); f.ho = h1[0]; f.hv = h2[0]; f.yo = y1[0]; f.yv = y2[0]; f.p = [P[0] + f.o[0], P[1] + f.o[1]]; f.h = H + f.ho; f.y = Math.max(0, y + f.yo);
        if (on && f.y < .028 * s) { f.on = true; if (this.onStep && this.t - (f.at || 0) > .15) this.onStep(S, .2, Math.hypot(f.p[0] - was[0], f.p[1] - was[1]) / Math.max(dt, .004)); f.at = this.t; }
      }
      const la = this.lame[S]; if (la > .02) { if (!f.on) f.y *= 1 - .72 * la; f.lp = (f.lp || 0) + ((f.on ? .16 : .42) * la - (f.lp || 0)) * ease(12, dt); } else if (f.lp) f.lp = Math.max(0, f.lp - dt);      // it hardly clears the floor, toes first, and is not put down flat
      f.q = qmul(qy(f.h), f.tilt); if (f.lp) f.q = qmul(f.q, qx(f.lp)); f.yaw = f.h; f.down = f.on;
    }
    // the leg that strikes
    const K = this.kick; let kf = null; if (K) { const m = K.m, u = this.f, w = K.w = smooth((u - m.l) / Math.max(1, (m.e - m.l) * .8)) * (1 - smooth((u - m.e - 3) / Math.max(1, m.r - m.e - 6))); if (!K.hit) K.at = K.aim(); kf = { S: K.S, w, go: smooth((u - m.w) / Math.max(1, m.e - m.w)) * (1 - smooth((u - m.e - 2) / 10)) }; }
    // no leg is longer than it is: the hips come down until the planted feet can be reached
    const ank = S => { const f = F[S], ball = rig.at('toes' + S); return add([f.p[0], ball[1] + f.y, f.p[1]], qrot(f.q, sub(rig.at('foot' + S), ball))); };
    const R = L * .992, cap = .10 * s, reach = S => { const a = ank(S), h = rig.hipPos(S), dx = a[0] - h[0], dz = a[2] - h[2], dh = Math.hypot(dx, dz); return { dx, dz, dh, v: h[1] - a[1], low: h[1] - a[1] - Math.sqrt(Math.max(.02, R * R - dh * dh)) }; };
    let low = 0; for (const S of LR) { if (kf && kf.S === S) continue; low = Math.max(low, reach(S).low * (F[S].on || F[S].step ? 1 : .35)); }
    const need = clamp(this.sink + low, 0, cap * clamp((this.src.h - .66) / .18, .2, 1)), now = Math.max(0, need - this.sink); this.sink += (need - this.sink) * ease(need > this.sink ? 40 : 8, dt); if (now > .0015) { const d = now * .85; pel = [pel[0], pel[1] - d, pel[2]]; for (const n in rig.p) rig.p[n] = [rig.p[n][0], rig.p[n][1] - d, rig.p[n][2]]; }
    // further than that he does not go down: the foot is dragged after him on its toes, and steps as soon as it can
    if (!kneel) for (const S of LR) { if (kf && kf.S === S) continue; const f = F[S], q = reach(S); if (q.low < .012) continue; const r = Math.sqrt(Math.max(.01, R * R - q.v * q.v)), g = Math.max(0, q.dh - r) / (q.dh || 1); f.p = [f.p[0] - q.dx * g, f.p[1] - q.dz * g]; if (f.on && !f.step && !F[S === 'L' ? 'R' : 'L'].step) { f.step = { t: 0, T: .16, from: f.p.slice(), h: .035 * s, dev: wrapA(f.h - this.yaw - f.sh), y0: f.y }; f.on = false; } else if (f.step) f.step.from = [f.step.from[0] - q.dx * g, f.step.from[1] - q.dz * g]; else if (!f.on) { const P = this.ballAt(S); f.o = [f.p[0] - P[0], f.p[1] - P[1]]; } }
    for (const S of LR) {
      const f = F[S], i = SIDE[S], sg = S === 'L' ? 1 : -1; let a = ank(S), q = f.q, pole = this.dirW([X[7 + i * 3], X[8 + i * 3], X[9 + i * 3]]); pole = norm(add(pole, mul(this.dirW([-sg, 0, .2]), .75 * knock))); if (kneel) { const u = smooth(this.kn); pole = norm(lerp3(pole, this.dirW([sg * .15, 0, 1]), u)); }
      if (kf && kf.S === S) {      // as recorded, and the last stretch onto its target
        const b = src.ball[i], fq = qmul(qy(this.yaw), src.q[10 + i]), rec = add(this.toWorld([b[0] * L, b[1] * L + rig.at('toes' + S)[1], b[2] * L]), qrot(fq, sub(rig.at('foot' + S), rig.at('toes' + S)))); const h = rig.hipPos(S), v = sub(K.at, h), l = Math.min(L * .985, len(v)), aim = mad(h, norm(v), l - .03); a = lerp3(a, rec, kf.w); a = lerp3(a, aim, kf.go); q = slerp(q, fq, kf.w); q = slerp(q, qmul(qy(this.yaw), qx(-68 * RAD)), kf.go * .8); const kd = src.knee[i]; pole = norm(lerp3(pole, this.dirW([kd[0], kd[1], kd[2]]), kf.w)); f.p = [rec[0], rec[2]]; f.o = [0, 0]; f.on = false; f.step = null; f.y = Math.max(0, b[1] * L);
      }
      rig.leg(S, a, pole); rig.q['foot' + S] = q; const fw = qrot(q, [0, 0, 1]), pit = Math.asin(clamp(-fw[1], -1, 1)); rig.toe[S] = clamp(-pit, -1.0, .35) * (f.on || f.step ? .92 : .45);
    }
    rig.place(rig.p.pelvis);
  }

  // ------------------------------------------------------------------ getting up
  // clip: recorded rise; heading and place are matched to where the body lies
  startRise(clip, yaw, px, pz) {
    this.rise = { clip, t: 0, len: (clip.n - 1) / clip.fps, yaw, x: px, z: pz }; const o = this.risePelvis(0); this.rise.x += px - o[0]; this.rise.z += pz - o[2]; this.strike = this.kick = null; this.w = this.kx = this.kz = this.ux = this.uz = 0; this.hurts = []; this.wipe = null; this.rx.fill(0); this.rv.fill(0); this.sink = 0;
  }
  risePelvis(f) { const r = this.rise, c = r.clip, i = Math.min(c.n - 1, Math.floor(f)), j = Math.min(c.n - 1, i + 1), u = f - i, k = this.rig.s, l = [0, 1, 2].map(n => mix(c.p[i * 3 + n], c.p[j * 3 + n], u) * k), cs = Math.cos(r.yaw), sn = Math.sin(r.yaw); return [r.x + l[0] * cs + l[2] * sn, l[1], r.z - l[0] * sn + l[2] * cs]; }
  riseHold() { this.t += 0; }
  // returns true when standing again
  updateRise(dt, speed) {
    const r = this.rise, c = r.clip, rig = this.rig; r.t += dt * speed; this.t += dt; const f = Math.min(c.n - 1, r.t * c.fps), i = Math.floor(f), j = Math.min(c.n - 1, i + 1), u = f - i, Y = qy(r.yaw), pel = this.risePelvis(f), w = ramp(r.t, r.len - .55, r.len), end = this.risePelvis(c.n - 1);
    if (!r.set) { r.set = 1; const t = this.t, d = this.daze; this.reset(end[0], end[2], r.yaw); this.t = t; this.daze = d; }
    let st = null, sp = null; if (w > 0) { this.go(dt); this.pose(dt); st = {}; for (const n of PARTS) st[n] = rig.q[n]; sp = rig.p.pelvis.slice(); }
    PARTS.forEach((n, k) => { const a = (i * 16 + k) * 4, b = (j * 16 + k) * 4, Q = c.Q; let q = qmul(Y, slerp([Q[a], Q[a + 1], Q[a + 2], Q[a + 3]], [Q[b], Q[b + 1], Q[b + 2], Q[b + 3]], u)); if (st) q = slerp(q, st[n], w); rig.q[n] = q; });
    const C = rig.c.pelvis, J0 = rig.at('thighL')[1]; let p = add(pel, qrot(rig.q.pelvis, [0, C[1] - J0 + .01, 0])); if (sp) p = lerp3(p, sp, w); if (!st) { rig.clav.L = [0, .01, .02]; rig.clav.R = [0, .01, .02]; } rig.toe.L = rig.toe.R = 0; rig.place(p);
    let low = 0; for (const S of LR) for (const n of ['foot', 'shin', 'hand', 'farm']) low = Math.max(low, .045 - rig.p[n + S][1]); if (low > 0) { p = [p[0], p[1] + low * .8, p[2]]; rig.place(p); }      // nobody sinks into the floor while climbing up
    if (r.t >= r.len) { this.rise = null; return true; } return false;
  }
}
