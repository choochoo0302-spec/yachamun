// Recorded fights (CMU motion capture, free to use): whole bodies, sixty frames a second, in the frame of a man who looks at his opponent.
// Lengths are shares of the leg, so they fit anybody. All are left foot forward; a man who leads with his right gets the mirror image.
import { bytes, sat } from './math.js';
export const TURNS = ['pelvis', 'belly', 'chest', 'head', 'uarmL', 'farmL', 'handL', 'uarmR', 'farmR', 'handR', 'footL', 'footR'];
const NQ = TURNS.length, K = NQ * 3 + 22, OH = NQ * 3, OV = OH + 1, OB = OH + 3, OK = OH + 9, OC = OH + 15, OT = OH + 21;
const SWAP = TURNS.map(n => TURNS.indexOf(n.replace(/[LR]$/, x => x === 'L' ? 'R' : 'L'))), KIND = TURNS.map(n => /arm/.test(n) ? 1 : /hand/.test(n) ? 2 : 0);
export let DB = null;

export function setMoves(raw) {
  const clips = raw.clips.map((c, id) => {
    const a = bytes(Int16Array, c.d), D = new Float32Array(c.n * K); for (let i = 0; i < D.length; i++) D[i] = a[i] / (i % K < OH ? 32767 : 10000);
    const S = new Float32Array((c.n + 1) * 2); for (let i = 0; i < c.n; i++) { S[i * 2 + 2] = S[i * 2] + D[i * K + OV] / 60; S[i * 2 + 3] = S[i * 2 + 1] + D[i * K + OV + 1] / 60; }      // the way he has come
    return { id, name: c.f, n: c.n, D, S, on: bytes(Uint8Array, c.on), free: c.free, who: c.f.split('_')[0] };
  });
  DB = { clips, punches: (raw.punches || []).map((p, i) => ({ ...p, i })), kicks: raw.kicks || [] }; study(); return DB;
}

const qOf = (D, o, q) => { const x = D[o], y = D[o + 1], z = D[o + 2]; q[0] = x; q[1] = y; q[2] = z; q[3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)); return q; }, A = [0, 0, 0, 1], B = [0, 0, 0, 1];
export const blank = () => ({ q: TURNS.map(() => [0, 0, 0, 1]), h: 1, v: [0, 0], ball: [[0, 0, 0], [0, 0, 0]], knee: [[0, 0, 1], [0, 0, 1]], clav: [[0, 0, 0], [0, 0, 0]], on: [true, true], turn: 0 });
// the pose at frame f; mir: seen in a mirror
export function sample(c, f, mir, o) {
  f = Math.max(0, Math.min(c.n - 1.001, f)); const i = Math.floor(f), u = f - i, D = c.D, a = i * K, b = a + K, sg = mir ? -1 : 1, mix = k => D[a + k] + (D[b + k] - D[a + k]) * u;
  for (let n = 0; n < NQ; n++) {
    qOf(D, a + n * 3, A); qOf(D, b + n * 3, B); const s = A[0] * B[0] + A[1] * B[1] + A[2] * B[2] + A[3] * B[3] < 0 ? -u : u, x = A[0] * (1 - u) + B[0] * s, y = A[1] * (1 - u) + B[1] * s, z = A[2] * (1 - u) + B[2] * s, w = A[3] * (1 - u) + B[3] * s, l = 1 / Math.hypot(x, y, z, w), q = o.q[mir ? SWAP[n] : n];
    if (!mir) { q[0] = x * l; q[1] = y * l; q[2] = z * l; q[3] = w * l; } else if (KIND[n] === 0) { q[0] = x * l; q[1] = -y * l; q[2] = -z * l; q[3] = w * l; } else if (KIND[n] === 1) { q[0] = -y * l; q[1] = -x * l; q[2] = w * l; q[3] = z * l; } else { q[0] = z * l; q[1] = w * l; q[2] = x * l; q[3] = y * l; }
  }
  o.h = mix(OH); if (o.h < .82) o.h = .82 - (.82 - o.h) * .5; o.v[0] = mix(OV) * sg; o.v[1] = mix(OV + 1); o.turn = mix(OT) * 4 * sg;
  for (let s = 0; s < 2; s++) { const t = mir ? 1 - s : s; for (const [box, at] of [[o.ball, OB], [o.knee, OK], [o.clav, OC]]) { const p = box[t]; p[0] = mix(at + s * 3) * sg; p[1] = mix(at + s * 3 + 1); p[2] = mix(at + s * 3 + 2); } o.on[t] = !!(c.on[i] & (s ? 2 : 1)); }
  return o;
}
// how far he travels between two frames (sideways, forward), in legs
export function travel(c, f0, f1, mir) { const at = (f, k) => { f = Math.max(0, Math.min(c.n - .001, f)); const i = Math.floor(f), u = f - i; return c.S[i * 2 + k] * (1 - u) + c.S[i * 2 + 2 + k] * u; }; return [(at(f1, 0) - at(f0, 0)) * (mir ? -1 : 1), at(f1, 1) - at(f0, 1)]; }

// ------------------------------------------------------------------ finding the frame that goes on best from here
export const NF = 35; const WHEN = [15, 30, 45], WG = [6, 6, 6, 6, .16, .16, .16, .16, .45, .45, 5, 5, 4, 4, 3, 3, ...new Array(12).fill(.38), 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 5].map(Math.sqrt);
const axis = (q, k) => k === 0 ? [1 - 2 * (q[1] * q[1] + q[2] * q[2]), 2 * (q[0] * q[1] + q[3] * q[2]), 2 * (q[0] * q[2] - q[3] * q[1])] : k === 1 ? [2 * (q[0] * q[1] - q[3] * q[2]), 1 - 2 * (q[0] * q[0] + q[2] * q[2]), 2 * (q[1] * q[2] + q[3] * q[0])] : [2 * (q[0] * q[2] + q[3] * q[1]), 2 * (q[1] * q[2] - q[3] * q[0]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])];
// what a pose looks like to the search. future: three points ahead (sideways, forward), in legs
export function features(p, bv, future, out, at) {
  let i = at; const put = v => { out[i] = v * WG[i - at]; i++; }; for (const b of p.ball) { put(b[0]); put(b[2]); } for (const v of bv) put(v); put(p.v[0]); put(p.v[1]); for (const v of future) put(v);
  for (const n of [4, 5, 7, 8]) for (const x of axis(p.q[n], 0)) put(x); for (const [n, k] of [[0, 2], [2, 2], [2, 1]]) { const v = axis(p.q[n], k); put(v[0]); put(v[2]); } put(p.h);
}
function study() {
  const p = blank(), a = blank(), b = blank(); let n = 0; for (const c of DB.clips) for (const [s, e] of c.free) n += Math.max(0, e - s);
  DB.F = new Float32Array(n * NF); DB.at = new Int32Array(n * 2); DB.last = new Int32Array(n); DB.low = new Float32Array(n); DB.open = new Float32Array(n); let j = 0; const bob = c => { const o = new Float32Array(c.n * 2); for (let f = 0; f < c.n; f++) { sample(c, f, false, p); const up = axis(p.q[2], 1), l = Math.max(0, .84 - p.h) + .5 * Math.max(0, .80 - up[1]); o[f * 2] = l; let w = 0; for (const k of [4, 7]) { const u = axis(p.q[k], 0), a = axis(p.q[k + 1], 0); w += Math.max(0, -.03 - .33 * u[1] - .30 * a[1]); } o[f * 2 + 1] = w; } return o; }; const bv = [0, 0, 0, 0], fu = [0, 0, 0, 0, 0, 0];
  for (const c of DB.clips) {
    c.X = new Float32Array(c.n * NF);
    for (let f = 0; f < c.n; f++) { sample(c, f, false, p); sample(c, f - 1, false, a); sample(c, f + 1, false, b); for (let s = 0; s < 2; s++) { bv[s * 2] = (b.ball[s][0] - a.ball[s][0]) * 30; bv[s * 2 + 1] = (b.ball[s][2] - a.ball[s][2]) * 30; } WHEN.forEach((w, k) => { const t = travel(c, f, f + w); fu[k * 2] = t[0]; fu[k * 2 + 1] = t[1]; }); features(p, bv, fu, c.X, f * NF); }
    const B2 = bob(c); for (const [s, e] of c.free) for (let f = s; f < e; f++) { DB.low[j] = B2[f * 2]; DB.open[j] = B2[f * 2 + 1]; DB.F.set(c.X.subarray(f * NF, f * NF + NF), j * NF); DB.at[j * 2] = c.id; DB.at[j * 2 + 1] = f; DB.last[j] = e; j++; }
  }
  DB.n = n; for (const q of DB.punches) { const c = DB.clips[q.c]; q.deep = 1; for (let f = q.l; f <= q.e; f++) q.deep = Math.min(q.deep, c.D[f * K + OH]); }
}
const Q = new Float32Array(NF);
// cur: clip and frame playing now; future: where he should be (as above). taste: extra cost per clip; tired: extra cost of what was just used
export function search(cur, f, future, taste, used, form = [0, 0]) {
  const X = cur.X, o = Math.max(0, Math.min(cur.n - 1, Math.round(f))) * NF; Q.set(X.subarray(o, o + NF)); for (let k = 0; k < 6; k++) Q[10 + k] = future[k] * WG[10 + k];
  let stay = 0; for (let k = 10; k < 16; k++) { const d = Q[k] - X[o + k]; stay += d * d; }
  const { F, at, last, n, low, open } = DB; let best = 1e9, bi = -1;
  for (let j = 0; j < n; j++) { const c = at[j * 2], g = at[j * 2 + 1]; if (last[j] - g < 26) continue; let s = taste ? taste[c] : 0; if (used) s += used(c, g); s += low[j] * form[0] + open[j] * form[1]; const r = j * NF; for (let k = 0; k < NF && s < best; k++) { const d = Q[k] - F[r + k]; s += d * d; } if (s < best) { best = s; bi = j; } }
  return { stay, best, c: bi < 0 ? cur : DB.clips[at[bi * 2]], f: bi < 0 ? f : at[bi * 2 + 1], end: bi < 0 ? 0 : last[bi] };
}
// how unlike two frames are, without looking ahead
export function unlike(c0, f0, c1, f1) { const a = Math.max(0, Math.min(c0.n - 1, Math.round(f0))) * NF, b = Math.max(0, Math.min(c1.n - 1, Math.round(f1))) * NF; let s = 0; for (let k = 0; k < NF; k++) { if (k >= 10 && k < 16) continue; const d = c0.X[a + k] - c1.X[b + k]; s += d * d; } return s; }
