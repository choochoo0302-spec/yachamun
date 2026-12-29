// What two devices tell each other thirty times a second: where every limb of both men is, and what state they are in. One such picture is under half a kilobyte.
// The device that opened the room works out the bout; the other one draws what it is told, a tenth of a second behind, and sends back what its thumbs do.
import { clamp } from './math.js';
const POS = 2000, QK = 16383 / Math.SQRT1_2, ST = ['fight', 'knee', 'down', 'rise', 'ko'], LR = ['L', 'R'], N = 16, TAU = Math.PI * 2;
export const WIRE = 3;      // both must speak the same

// everything about him that shows, one byte each: [read, write, lowest, highest]
const FIELD = [
  [f => f.wind, (f, v) => { f.wind = v; }, 0, 100], [f => f.wake, (f, v) => { f.wake = v; }, 0, 1], [f => f.brain, (f, v) => { f.brain = v; }, 0, 1.2], [f => f.inner, (f, v) => { f.inner = v; }, 0, 1.2], [f => f.air, (f, v) => { f.air = v; }, 0, 1],
  [f => f.rattled, (f, v) => { f.rattled = v; }, 0, 1.4], [f => f.hurtBody, (f, v) => { f.hurtBody = v; }, 0, 1.5], [f => f.pain, (f, v) => { f.pain = v; }, 0, 1], [f => f.shock, (f, v) => { f.shock = v; }, 0, 1], [f => f.raw, (f, v) => { f.raw = v; }, 0, 1.6], [f => f.lost_, (f, v) => { f.lost_ = v; }, 0, .7], [f => f.faint, (f, v) => { f.faint = v; }, 0, 1],
  [f => f.out > 90 ? 25 : f.out, (f, v) => { f.out = v; }, 0, 25], [f => f.dying, (f, v) => { f.dying = v; }, 0, 12], [f => f.hp, (f, v) => { f.hp = v; }, 0, 100], [f => f.bleed, (f, v) => { f.bleed = v; }, 0, 1.6],
  [f => f.mo.daze, (f, v) => { f.mo.daze = v; }, 0, 1.2], [f => f.mo.fatigue, (f, v) => { f.mo.fatigue = v; }, 0, 1], [f => f.mo.kn, (f, v) => { f.mo.kn = v; }, 0, 1], [f => f.rig.jaw, (f, v) => { f.rig.jaw = v; }, -.1, .5], [f => f.hands.ache, (f, v) => { f.hands.ache = v; }, 0, 1],
  ...LR.flatMap(S => [[f => f.arms[S], (f, v) => { f.arms[S] = v; }, 0, 1], [f => f.legHurt[S], (f, v) => { f.legHurt[S] = v; }, 0, 1], [f => f.rig.curl[S], (f, v) => { f.rig.curl[S] = v; }, 0, 1], [f => f.hands.h[S].live, (f, v) => { f.hands.h[S].live = v; }, 0, .5], [f => f.mo.lame && f.mo.lame[S], (f, v) => { if (f.mo.lame) f.mo.lame[S] = v; }, 0, 1]]),
];
const MAN = N * 12 + 4 + FIELD.length, SIZE = 7 + MAN * 2;

export function pack(men, t, n) {
  const b = new ArrayBuffer(SIZE), d = new DataView(b); d.setUint8(0, 1); d.setUint16(1, n & 65535); d.setUint32(3, t >>> 0); let o = 7;
  for (const f of men) {
    for (const x of f.rig.list) {
      d.setInt16(o, clamp(Math.round(x.x * POS), -32767, 32767)); d.setInt16(o + 2, clamp(Math.round(x.y * POS), -32767, 32767)); d.setInt16(o + 4, clamp(Math.round(x.z * POS), -32767, 32767)); o += 6;
      // a turn: the largest of its four numbers follows from the other three
      const q = [x.qx, x.qy, x.qz, x.qw]; let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[m])) m = i; const s = q[m] < 0 ? -1 : 1; let j = 0; for (let i = 0; i < 4; i++) { if (i === m) continue; const a = clamp(Math.round(q[i] * s * QK), -16383, 16383) & 0x7fff, bit = j === 0 ? m & 1 : j === 1 ? m >> 1 : 0; d.setUint16(o, a | bit << 15); o += 2; j++; }
    }
    d.setInt16(o, Math.round(((f.mo.yaw + Math.PI) % TAU + TAU) % TAU * 5000 - 15708)); o += 2; d.setUint8(o++, Math.max(0, ST.indexOf(f.state)));
    d.setUint8(o++, (f.dead ? 1 : 0) | (f.cover_ ? 2 : 0) | (f.near_ ? 4 : 0) | (f.hands.grips ? 8 : 0) | (f.hands.grips > 1 ? 16 : 0) | (f.hands.wish ? 32 : 0) | (f.spent ? 64 : 0) | (f.heldBy ? 128 : 0));
    for (const [g, , a, z] of FIELD) d.setUint8(o++, clamp(Math.round(((g(f) || 0) - a) / (z - a) * 255), 0, 255));
  }
  return b;
}
export function unpack(b) {
  const d = new DataView(b); if (b.byteLength !== SIZE || d.getUint8(0) !== 1) return null; const s = { n: d.getUint16(1), t: d.getUint32(3), men: [] }; let o = 7;
  for (let k = 0; k < 2; k++) {
    const p = new Float32Array(N * 3), q = new Float32Array(N * 4), v = new Float32Array(FIELD.length);
    for (let i = 0; i < N; i++) { for (let j = 0; j < 3; j++) { p[i * 3 + j] = d.getInt16(o) / POS; o += 2; } let m = 0, r = 0; const a = [0, 0, 0]; for (let j = 0; j < 3; j++) { const u = d.getUint16(o); o += 2; if (j < 2) m |= (u >> 15) << j; let x = u & 0x7fff; if (x & 0x4000) x -= 0x8000; a[j] = x / QK; r += a[j] * a[j]; } let j = 0; for (let c = 0; c < 4; c++) q[i * 4 + c] = c === m ? Math.sqrt(Math.max(0, 1 - r)) : a[j++]; }
    const yaw = d.getInt16(o) / 5000; o += 2; const st = ST[d.getUint8(o++)] || 'fight', fl = d.getUint8(o++); for (let i = 0; i < FIELD.length; i++) v[i] = FIELD[i][2] + d.getUint8(o++) / 255 * (FIELD[i][3] - FIELD[i][2]); s.men.push({ p, q, v, yaw, st, fl });
  }
  return s;
}

// the far end of it: pictures come in when they come, and are shown when they are due
export class Play {
  constructor() { this.q = []; this.ev = []; this.base = null; this.lag = 95; this.jit = 12; this.last = -1; this.at = 0; }
  take(b, now) {
    const s = unpack(b); if (!s) return; if (this.last >= 0 && s.t <= this.last) return; const gap = this.last < 0 ? 33 : s.t - this.last; this.last = s.t; this.q.push(s); if (this.q.length > 60) this.q.splice(0, this.q.length - 60);
    // the quickest one so far tells how far the two clocks are apart; how much the others trail it, how long to wait
    const d = s.t - now; this.base = this.base === null ? d : Math.max(d, this.base - gap * .00004); const j = this.base - d; this.jit += (Math.max(0, j) - this.jit) * (j > this.jit ? .10 : .012); this.want = clamp(gap * 1.15 + 14 + this.jit * 1.9, 52, 280);
  }
  // events carry the time they belong to
  tell(t, list) { for (const e of list) this.ev.push([t, e]); }
  due() { const L = []; while (this.ev.length && this.ev[0][0] <= this.at + 4) L.push(this.ev.shift()[1]); return L; }
  // who: [his man on this device for the first of the two, for the second]
  show(now, dt, who) {
    if (this.base === null || !this.q.length) return false; if (this.want) this.lag += (this.want - this.lag) * Math.min(1, dt * (this.want > this.lag ? 2.2 : .35)); const t = this.at = Math.max(this.at, now + this.base - this.lag), Q = this.q; while (Q.length > 2 && Q[1].t <= t) Q.shift();
    const A = Q[0], B = Q[1] || A, w = B.t - A.t, u = w > 0 ? clamp((t - A.t) / w, 0, 1) : 0, iv = w > 0 && w < 300 ? 1000 / w : 0; this.dry = t > B.t + 400;
    who.forEach((f, k) => {
      const a = A.men[k], b = B.men[k]; f.rig.list.forEach((x, i) => {
        const P = i * 3, R = i * 4; x.x = a.p[P] + (b.p[P] - a.p[P]) * u; x.y = a.p[P + 1] + (b.p[P + 1] - a.p[P + 1]) * u; x.z = a.p[P + 2] + (b.p[P + 2] - a.p[P + 2]) * u; x.vx = (b.p[P] - a.p[P]) * iv; x.vy = (b.p[P + 1] - a.p[P + 1]) * iv; x.vz = (b.p[P + 2] - a.p[P + 2]) * iv;
        const g = a.q[R] * b.q[R] + a.q[R + 1] * b.q[R + 1] + a.q[R + 2] * b.q[R + 2] + a.q[R + 3] * b.q[R + 3] < 0 ? -1 : 1, X = a.q[R] * (1 - u) + b.q[R] * u * g, Y = a.q[R + 1] * (1 - u) + b.q[R + 1] * u * g, Z = a.q[R + 2] * (1 - u) + b.q[R + 2] * u * g, W = a.q[R + 3] * (1 - u) + b.q[R + 3] * u * g, l = Math.hypot(X, Y, Z, W) || 1; x.qx = X / l; x.qy = Y / l; x.qz = Z / l; x.qw = W / l; x.stale = true;
      });
      const c = u < .5 ? a : b; if (f.state !== c.st) { if (c.st === 'down' && f.state !== 'ko' || c.st === 'ko' && f.state !== 'down') f.downT = 0; if (c.st === 'rise') f.riseT = 0; f.state = c.st; } if (c.st === 'down' || c.st === 'ko') f.downT = (f.downT || 0) + dt; if (c.st === 'rise') f.riseT = (f.riseT || 0) + dt;
      { let y = b.yaw - a.yaw; if (y > Math.PI) y -= TAU; if (y < -Math.PI) y += TAU; f.mo.yaw = a.yaw + y * u; } f.dead = !!(c.fl & 1); f.deadT = f.dead ? (f.deadT || 0) + dt : 0; f.cover_ = !!(c.fl & 2); f.near_ = !!(c.fl & 4); f.hold_ = c.fl & 16 ? 2 : c.fl & 8 ? 1 : 0; f.wish_ = !!(c.fl & 32); f.spent = !!(c.fl & 64); f.heldBy = c.fl & 128 ? 1 : 0; FIELD.forEach((F, i) => F[1](f, a.v[i] + (b.v[i] - a.v[i]) * u)); f.mo.t += dt;
    });
    return true;
  }
}

// what the thumbs do, sixty times a second, each message with the three before it, so that a lost one is not missed
const IN = 13, MANY = 4;
export function packIn(L, n) { const k = Math.min(MANY, L.length), b = new ArrayBuffer(4 + IN * k), d = new DataView(b); d.setUint8(0, 2); d.setUint16(1, n & 65535); d.setUint8(3, k); L.slice(-k).forEach((s, i) => { let o = 4 + i * IN; for (const v of [s.x, s.y, s.wx, s.wy, s.lx, s.ly]) d.setInt8(o++, clamp(Math.round(v * 127), -127, 127)); d.setUint8(o++, s.fl); d.setInt16(o, Math.round(s.cam * 5000)); o += 2; d.setUint8(o++, s.grab & 255); d.setUint8(o++, s.kick & 255); d.setUint8(o++, s.tap & 255); d.setUint8(o++, 0); }); return b; }
// the other man's thumbs, as if they were on this glass: the same questions a Pad answers
export class FarPad {
  constructor(hold = 0) { this.q = []; this.seen = -1; this.hold = hold; this.s = { x: 0, y: 0, wx: 0, wy: 0, lx: 0, ly: 0, fl: 0, cam: 0, grab: 0, kick: 0, tap: 0 }; this.was = { grab: 0, kick: 0, tap: 0 }; this.btn = { L: false, R: false }; this.touch = true; this.ws = null; this.guard_ = false; this.age = 0; this.more = 0; }
  take(b) { const d = new DataView(b); if (d.getUint8(0) !== 2) return; const n = d.getUint16(1), k = d.getUint8(3); for (let i = 0; i < k; i++) { const m = (n - (k - 1 - i)) & 65535, ahead = (m - this.seen) & 65535; if (this.seen >= 0 && (ahead === 0 || ahead > 32768)) continue; this.seen = m; let o = 4 + i * IN; const v = () => d.getInt8(o++) / 127, s = { x: v(), y: v(), wx: v(), wy: v(), lx: v(), ly: v() }; s.fl = d.getUint8(o++); s.cam = d.getInt16(o) / 5000; o += 2; s.grab = d.getUint8(o++); s.kick = d.getUint8(o++); s.tap = d.getUint8(o++); this.q.push(s); } }
  add(s) { this.q.push(s); }
  // nothing heard for a while: he stands where he is
  rest() { this.q.length = 0; this.s = { ...this.s, x: 0, y: 0, wx: 0, wy: 0, lx: 0, ly: 0, fl: 0 }; }
  // once a step of the world. What piled up on the way is caught up with, not thrown away; of several at once the hardest push counts
  next() { const Q = this.q; if (Q.length > 40) Q.splice(0, Q.length - 12); this.low = Math.min(this.low ?? 99, Q.length); if (++this.age >= 24) { this.more = Math.max(0, this.low - 1 - this.hold); this.age = 0; this.low = 99; }      // what has been lying there all the time is not needed as a reserve
    let k = Q.length > this.hold + 9 ? 3 : Q.length > this.hold + 5 ? 2 : Q.length > this.hold ? 1 : 0; if (k === 1 && this.more > 0) { this.more--; k = 2; } { let m = -1, w = null; while (k-- > 0) { const c = Q.shift(), r = Math.hypot(c.wx, c.wy); if (r > m) { m = r; w = c; } this.s = c; } if (w && w !== this.s) this.s = { ...this.s, wx: w.wx, wy: w.wy }; } const s = this.s; this.btn.L = !!(s.fl & 1); this.btn.R = !!(s.fl & 2); this.touch = !!(s.fl & 4); this.ws = s.fl & 8 ? this : null; this.guard_ = !!(s.fl & 16); const o = {}; for (const c of ['grab', 'kick', 'tap']) { o[c] = (s[c] - this.was[c]) & 255; this.was[c] = s[c]; if (o[c] > 40) o[c] = 0; } return o; }
  read() { const s = this.s; return { x: s.x, y: s.y, lean: [s.lx, s.ly], guard: this.guard_ }; }
  weapon() { return [this.s.wx, this.s.wy]; }
  pads() { return null; }
}
export const thumbs = (pad, dt, cam, c) => { const i = pad.read(), h = pad.weapon(dt); return { x: i.x, y: i.y, wx: h[0], wy: h[1], lx: i.lean[0] || 0, ly: i.lean[1] || 0, fl: (pad.btn.L ? 1 : 0) | (pad.btn.R ? 2 : 0) | (pad.touch ? 4 : 0) | (pad.ws ? 8 : 0) | (i.guard ? 16 : 0), cam, grab: c.grab, kick: c.kick, tap: c.tap }; };
