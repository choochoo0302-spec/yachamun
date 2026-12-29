// The last blow again, slower and from the other side. What was drawn is kept for a few seconds: bones, face, limbs; nothing is worked out a second time.
import { clamp, mix, sat } from './math.js';
const FACE = 8, LIMB = 7;

export class Tape {
  constructor(n = 330) { this.n = n; this.t = new Float64Array(n); this.m = null; this.i = 0; this.len = 0; this.hit = null; }
  clear() { this.i = this.len = 0; this.hit = null; this.on = false; }
  // one drawn moment
  roll(t, men) {
    const S = men[0].rig.mats.length, F = S + FACE + men[0].rig.list.length * LIMB; if (!this.m || this.F !== F) { this.F = F; this.S = S; this.m = [0, 1].map(() => new Float32Array(this.n * F)); this.i = this.len = 0; } if (this.len && t <= this.t[(this.i + this.n - 1) % this.n] + .004) return;
    men.forEach((f, k) => { const M = this.m[k], o = this.i * F; M.set(f.rig.mats, o); for (let j = 0; j < FACE; j++) M[o + S + j] = f.act.ex[j] || 0; let p = o + S + FACE; for (const b of f.rig.list) { M[p++] = b.x; M[p++] = b.y; M[p++] = b.z; M[p++] = b.qx; M[p++] = b.qy; M[p++] = b.qz; M[p++] = b.qw; } }); this.t[this.i] = t; this.i = (this.i + 1) % this.n; this.len = Math.min(this.n, this.len + 1);
  }
  mark(h) { this.hit = h; }
  get from() { return this.len ? this.t[(this.i - this.len + this.n) % this.n] : 0; }
  get to() { return this.len ? this.t[(this.i + this.n - 1) % this.n] : 0; }
  // worth showing: the blow is still on the tape, with something before and after it
  ready(who) { const h = this.hit; return !!h && h.on === who && h.t > this.from + .18 && h.t < this.to - .5; }
  // everybody as he was at time t
  pose(t, men) {
    let a = 0, b = this.len - 1; const at = k => (this.i - this.len + k + this.n) % this.n; while (b - a > 1) { const m = (a + b) >> 1; if (this.t[at(m)] <= t) a = m; else b = m; } const A = at(a), B = at(b), u = clamp((t - this.t[A]) / (this.t[B] - this.t[A] || 1), 0, 1), S = this.S, F = this.F;
    men.forEach((f, k) => {
      const M = this.m[k], x = A * F, y = B * F, R = f.rig.mats; for (let j = 0; j < S; j++) R[j] = M[x + j] + (M[y + j] - M[x + j]) * u; for (let j = 0; j < FACE; j++) { const v = mix(M[x + S + j], M[y + S + j], u); for (const m of f.act.faces) m.morphTargetInfluences[j] = v; }
      let p = S + FACE; for (const o of f.rig.list) { const g = j => mix(M[x + p + j], M[y + p + j], u); o.x = g(0); o.y = g(1); o.z = g(2); const w = u < .5 ? x : y; o.qx = M[w + p + 3]; o.qy = M[w + p + 4]; o.qz = M[w + p + 5]; o.qw = M[w + p + 6]; o.stale = true; p += LIMB; }
      f.act.skel.update(); f.act.near(f.foe);
    });
  }
  // the bodies as they lie now, to be put back when it is over
  keep(men) { this.was = men.map(f => ({ m: f.rig.mats.slice(), b: f.rig.list.map(o => [o.x, o.y, o.z, o.qx, o.qy, o.qz, o.qw]) })); }
  back(men) { if (!this.was) return; men.forEach((f, k) => { const w = this.was[k]; f.rig.mats.set(w.m); f.rig.list.forEach((o, i) => { [o.x, o.y, o.z, o.qx, o.qy, o.qz, o.qw] = w.b[i]; o.stale = true; }); f.act.skel.update(); }); this.was = null; }
}

// how fast it goes by: up to the blow, the blow itself hardly moving, then the fall
export const pace = d => d < -.10 ? .62 : d < .035 ? mix(.62, .10, sat((d + .10) / .08)) : d < .10 ? .10 : mix(.10, .52, sat((d - .10) / .22));
