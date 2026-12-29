// What he wears over himself. The cloth was laid over him once in several stances, worked out thread by thread (wear/cloth.c), and is mixed
// here from those by how he holds himself: a top by the turn of his chest and arms, trousers leg by leg. Hems, sleeves and trouser ends hang on springs and swing after him.
import * as THREE from 'three';
import { bytes, clamp, ease, sat, TAU } from './math.js';
import { skinned, coarse, shapes } from './flesh.js';

const SEG = 8, KEEN = 2 * .36 * .36, KEEN_L = 2 * .24 * .24;
export const HANG_IN = `uniform vec3 uSway[${SEG + 2}];attribute vec3 hang;`;
export const HANG = `{vec3 o;if(hang.z<.5){int i=int(hang.y);o=mix(uSway[i],uSway[i+1>${SEG - 1}?0:i+1],hang.y-float(i));}else o=uSway[hang.z<1.5?${SEG}:${SEG + 1}];transformed+=o*hang.x;}`;
// trousers: hang is how free, which leg (0 left, 1 right, between them the crotch), how far to the back
export const LEG_IN = n => `uniform vec3 uCuff[4];uniform float uLegR[${n}],uWaist;attribute vec3 hang;`;
// what lies underneath counts as further off than it is, so that it never shows through: his own skin everywhere under cloth, trousers near the waist
export const deep = (k, far) => `{float k_=${k};if(k_>0.){vec4 q_=projectionMatrix*vec4(mvPosition.xyz*(1.+${far}*k_/length(mvPosition.xyz)),1.);gl_Position.z=q_.z/q_.w*gl_Position.w;}}`;
export const LEG_DEEP = deep('smoothstep(uWaist-.17,uWaist-.06,position.y)', '.034');
export const LEG = '{int i=hang.y>.5?2:0;transformed+=mix(uCuff[i],uCuff[i+1],hang.z)*hang.x;}';
const MIX = (v, k) => `for(int i=0;i<MORPHTARGETS_COUNT;i++){float w_=mix(morphTargetInfluences[i],uLegR[i],hang.y);if(w_>.002)${v}+=getMorph(gl_VertexID,i,${k}).xyz*w_;}`;
export const LEG_POS = MIX('transformed', 0), LEG_NOR = MIX('objectNormal', 1);

const down = (M, b, v, o) => { const i = b * 16; o[0] = M[i] * v[0] + M[i + 4] * v[1] + M[i + 8] * v[2]; o[1] = M[i + 1] * v[0] + M[i + 5] * v[1] + M[i + 9] * v[2]; o[2] = M[i + 2] * v[0] + M[i + 6] * v[1] + M[i + 10] * v[2]; return o; };
const back = (M, b, v, o) => { const i = b * 16, x = M[i] * v[0] + M[i + 1] * v[1] + M[i + 2] * v[2], y = M[i + 4] * v[0] + M[i + 5] * v[1] + M[i + 6] * v[2], z = M[i + 8] * v[0] + M[i + 9] * v[1] + M[i + 10] * v[2]; o[0] = x; o[1] = y; o[2] = z; return o; };

// the cloth's points in every stance, with the light that lies on them there
function unfold(D, names) {
  if (D.ready) return D.ready;
  const n = D.n, own = D.own, vi = bytes(Uint16Array, D.vi), tri = bytes(Uint16Array, D.tri), at = []; for (const s of D.at) { const a = bytes(Int16Array, s), p = new Float32Array(a.length), o = at[0]; for (let i = 0; i < a.length; i++) p[i] = a[i] / D.q + (o ? o[i] : i % 3 === 1 ? 1 : 0); at.push(p); }
  const nor = at.map(P => { const N = new Float32Array(own * 3); for (let t = 0; t < tri.length; t += 3) { const a = vi[tri[t]] * 3, b = vi[tri[t + 1]] * 3, c = vi[tri[t + 2]] * 3, x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; });
  const spread = (A, w, T = Float32Array) => { const o = new T(n * w); for (let i = 0; i < n; i++) for (let k = 0; k < w; k++) o[i * w + k] = A[vi[i] * w + k]; return o; }, si = bytes(Uint8Array, D.si), sw = bytes(Uint8Array, D.sw), free = bytes(Uint8Array, D.free), ao = bytes(Uint8Array, D.ao), uv0 = bytes(Uint16Array, D.uv), uv = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) uv[i] = uv0[i] / 65535;
  // which part of the hem each point hangs from
  const base = at[0], legs = D.side ? bytes(Uint8Array, D.side) : null, part = names.map(b => /^(uarm|farm|clav)/.test(b) ? (b.endsWith('L') ? 1 : 2) : 0), limb = names.map(b => /^(uarm|clav)/.test(b) ? 1 : /^farm/.test(b) ? .55 : 0), trunk = names.map(b => /^(chest|spine2)/.test(b) ? 1 : /^(thigh|shin)/.test(b) ? .55 : 0), hang = new Float32Array(n * 3), aux = new Uint8Array(n * 4), hem = Array.from({ length: legs ? 4 : SEG + 2 }, () => [-1, 1e9]);
  let mid = [[0, 0], [0, 0]]; if (legs) for (const s of [0, 1]) { let a = 1e9, b = -1e9; for (let i = 0; i < own; i++) if ((base[i * 3] < 0) === (s === 1) && free[i] > 90) { a = Math.min(a, base[i * 3 + 2]); b = Math.max(b, base[i * 3 + 2]); } mid[s] = [a, b]; }
  for (let i = 0; i < n; i++) {
    const o = vi[i], x = base[o * 3], y = base[o * 3 + 1], z = base[o * 3 + 2]; let a = 0, c = 0; const s = [0, 0, 0]; for (let k = 0; k < 4; k++) { const b = si[o * 4 + k], w = sw[o * 4 + k] / 255; a += limb[b] * w; c += trunk[b] * w; s[part[b]] += w; } aux[i * 4] = ao[o]; aux[i * 4 + 2] = a * 255; aux[i * 4 + 3] = c * 255; hang[i * 3] = free[o] / 255;
    if (legs) { const r = x < 0 ? 1 : 0, b = sat((mid[r][1] - z) / (mid[r][1] - mid[r][0] || 1)); hang[i * 3 + 1] = legs[o] / 255; hang[i * 3 + 2] = b; if (free[o] > 215) for (const q of [0, 1]) { const e = Math.abs(b - q) + y; if (e < hem[r * 2 + q][1]) hem[r * 2 + q] = [o, e]; } continue; }
    const side = s[1] + s[2] > .5 ? (x > 0 ? 1 : 2) : 0, q = ((Math.atan2(x, z - .01) / TAU + 1) % 1) * SEG; hang[i * 3 + 1] = Math.min(q, SEG - .001); hang[i * 3 + 2] = side;
    if (free[o] > 150) { const g = side ? SEG + side - 1 : Math.round(q) % SEG, e = side ? -Math.abs(x) : y + .12 * Math.abs(q - Math.round(q)); if (e < hem[g][1]) hem[g] = [o, e]; }
  }
  return D.ready = { n, tri, at, nor, spread, si, sw, uv, hang, aux, hem: hem.map(h => h[0]), legs: !!legs };
}

export class Wear {
  constructor(D, f, mat, skel, U) {
    const R = this.R = unfold(D, f.rig.names), g = new THREE.BufferGeometry(), F = (a, k, norm) => new THREE.BufferAttribute(a, k, norm); this.D = D; this.f = f; this.U = U; this.K = R.at.length;
    g.setAttribute('position', F(R.spread(R.at[0], 3), 3)); g.setAttribute('normal', F(R.spread(R.nor[0], 3), 3)); g.setAttribute('uv', F(R.uv, 2)); g.setAttribute('skinIndex', F(R.spread(R.si, 4, Uint8Array), 4)); g.setAttribute('skinWeight', F(R.spread(R.sw, 4, Uint8Array), 4, true)); g.setAttribute('aux', F(R.aux, 4, true)); g.setAttribute('hang', F(R.hang, 3)); g.setIndex(F(R.tri, 1));
    const off = (A, B) => { const o = R.spread(A, 3), b = R.spread(B, 3); for (let i = 0; i < o.length; i++) o[i] -= b[i]; return o; }; g.morphAttributes.position = R.at.slice(1).map(a => F(off(a, R.at[0]), 3)); g.morphAttributes.normal = R.nor.slice(1).map(a => F(off(a, R.nor[0]), 3)); g.morphTargetsRelative = true; shapes(g);
    this.mesh = skinned(g, mat, skel); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.updateMorphTargets(); coarse(this.mesh, .030); this.mesh.customDepthMaterial = this.shade(R.legs ? U.legR.value.length : 0);
    const J = f.rig.J, ix = n => f.rig.names.indexOf(n), way = (p, q, S) => { const a = J[ix(q + S)], b = J[ix(p + S)], d = [0, 1, 2].map(k => a[k] - b[k]), l = Math.hypot(...d); return d.map(v => v / l); }; this.b = { p: ix('pelvis'), c: ix('chest') };
    this.m = ['L', 'R'].map(S => R.legs ? { t: ix('thigh' + S), s: ix('shin' + S), a: way('thigh', 'shin', S), b: way('shin', 'foot', S) } : { t: ix('uarm' + S), a: way('uarm', 'farm', S) });
    this.w = (R.legs ? [0, 1] : [0]).map(() => { const w = new Float64Array(this.K); w[0] = 1; return w; }); this.x = R.hem.map(() => null); this.v = R.hem.map(() => [0, 0, 0]); this.t = [0, 0, 0]; this.nr = [0, 0, 0];
    this.top = R.legs ? R.at[0].reduce((m, y, i) => i % 3 === 1 && y > m ? y : m, 0) : 0;
  }

  // the ends skin comes out of: neck, sleeves, the front of an open jacket, trouser ends. Not the hem and not the waistband, which only hang over something
  mouths() {
    const R = this.R; if (R.mouths) return R.mouths; const T = R.tri, V = this.own = bytes(Uint16Array, this.D.vi), P = R.at[0], n = P.length / 3, seen = new Map(), J = this.f.rig.J, hip = J[this.f.rig.names.indexOf('thighL')][1], o = [];
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = V[T[t + k]], b = V[T[t + (k + 1) % 3]], q = a < b ? a * n + b : b * n + a; seen.set(q, (seen.get(q) || 0) + 1); }
    const on = new Set(); for (const [q, c] of seen) if (c === 1) { on.add(Math.floor(q / n)); on.add(q % n); } for (const i of on) { const x = P[i * 3], y = P[i * 3 + 1]; if (R.legs ? y < hip - .25 : y > hip + .12 || Math.abs(x) > .24) o.push(x, y, P[i * 3 + 2]); } return R.mouths = o;
  }

  // which points of a skin lie under it as it was cut
  covers(P, n, out) {
    const R = this.R, A = R.at[0], N = R.nor[0], E = this.mouths(), own = A.length / 3, h = .035, Z = 8191, head = new Int32Array(Z + 1).fill(-1), next = new Int32Array(own), key = (a, b, c) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & Z, cell = v => Math.floor(v / h);
    for (let i = 0; i < own; i++) { const k = key(cell(A[i * 3]), cell(A[i * 3 + 1]), cell(A[i * 3 + 2])); next[i] = head[k]; head[k] = i; }
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = cell(x), b = cell(y), c = cell(z); let d0 = h * h, q = -1;
      for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (let w = -1; w < 2; w++) for (let j = head[key(a + u, b + v, c + w)]; j >= 0; j = next[j]) { const d = (A[j * 3] - x) ** 2 + (A[j * 3 + 1] - y) ** 2 + (A[j * 3 + 2] - z) ** 2; if (d < d0) { d0 = d; q = j; } }
      if (q < 0) continue; const s = (x - A[q * 3]) * N[q * 3] + (y - A[q * 3 + 1]) * N[q * 3 + 1] + (z - A[q * 3 + 2]) * N[q * 3 + 2]; if (s < -.003 && s < -.5 * Math.sqrt(d0) || s < .004 && d0 < 5.6e-5 || R.legs && y < this.top - .006 && y > this.top - .14 && d0 < 9e-4) { let m = 1; for (let j = 0; j < E.length; j += 3) { const d = (E[j] - x) ** 2 + (E[j + 1] - y) ** 2 + (E[j + 2] - z) ** 2; if (d < m) m = d; } out[i] = Math.max(out[i], 255 * clamp((Math.sqrt(m) - .006) / .032, 0, 1)); }      // and all of the waist below the band, however the belly stands out
    }
  }

  // its shadow swings with it, and each leg throws its own
  shade(n) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), U = this.U;
    m.onBeforeCompile = s => { if (n) { s.uniforms.uCuff = U.cuff; s.uniforms.uLegR = U.legR; s.uniforms.uWaist = U.waist; } else s.uniforms.uSway = U.sway; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (n ? LEG_IN(n) : HANG_IN)).replace('#include <morphtarget_vertex>', n ? LEG_POS : '#include <morphtarget_vertex>').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + (n ? LEG : HANG)); };
    m.customProgramCacheKey = () => 'worn' + n; return m;
  }

  // how he holds himself: the chest against the hips and the upper arms seen from the chest, or each thigh seen from the hips and the shin from it
  stance() {
    const M = this.f.rig.mats, { p, c } = this.b, a = [0, 0, 0], q = [0, 0, 0];
    if (this.R.legs) return this.m.map(l => { const o = []; down(M, l.t, l.a, a); back(M, p, a, q); o.push(...q); down(M, l.s, l.b, a); back(M, l.t, a, q); o.push(...q); return o; });
    const m = []; for (const e of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { down(M, c, e, a); back(M, p, a, q); m.push(q[0], q[1], q[2]); }      // columns of the turn from hips to chest
    const cs = clamp((m[0] + m[4] + m[8] - 1) / 2, -1, 1), an = Math.acos(cs), k = an < 1e-4 ? .5 : an / (2 * Math.sin(an) || 1e-6), o = [(m[5] - m[7]) * k, (m[6] - m[2]) * k, (m[1] - m[3]) * k]; for (const l of this.m) { down(M, l.t, l.a, a); back(M, c, a, q); o.push(...q); } return [o];
  }

  update(dt) {
    const D = this.D, K = this.K, legs = this.R.legs, k = ease(this.on ? legs ? 20 : 15 : 1e3, dt), soft = legs ? KEEN_L : KEEN; this.on = true;
    this.stance().forEach((o, s) => { const n = o.length, W = this.w[s], e = D.feat.map(F => { let q = 0; for (let i = 0; i < n; i++) { const d = (o[i] - F[s * n + i]) * D.w[i]; q += d * d; } return q; }), lo = Math.min(...e); let sum = 0; for (let i = 0; i < K; i++) sum += e[i] = Math.exp(-(e[i] - lo) / soft); for (let i = 0; i < K; i++) W[i] += (e[i] / sum - W[i]) * k; });
    const some = v => v < .012 ? 0 : v; for (let i = 1; i < K; i++) { this.mesh.morphTargetInfluences[i - 1] = some(this.w[0][i]); if (legs) this.U.legR.value[i - 1] = some(this.w[1][i]); }      // what hardly counts is not looked up at all
    this.swing(Math.min(dt, .034));
  }

  // how thick each thigh is in its trousers, from the hip down in eight steps
  thighs() {
    const L = this.f.act && this.f.act.legs; if (!L) return null; if (this.thick) return this.thick; const J = this.f.rig.J, ix = n => this.f.rig.names.indexOf(n), P = L.R.at[0];
    return this.thick = ['L', 'R'].map((S, s) => { const a = J[ix('thigh' + S)], b = J[ix('shin' + S)], ab = [0, 1, 2].map(k => b[k] - a[k]), l2 = ab.reduce((q, v) => q + v * v, 0), o = Array.from({ length: 8 }, () => []); for (let i = 0; i < P.length; i += 3) { if ((P[i] < 0) !== (s === 1)) continue; const d = [P[i] - a[0], P[i + 1] - a[1], P[i + 2] - a[2]], u = (d[0] * ab[0] + d[1] * ab[1] + d[2] * ab[2]) / l2; if (u < 0 || u >= .4) continue; o[Math.floor(u * 20)].push(Math.hypot(d[0] - ab[0] * u, d[1] - ab[1] * u, d[2] - ab[2] * u)); } return o.map(q => q.length ? q.sort((x, y) => x - y)[Math.floor(q.length * .8)] : .09); });
  }

  // a blow to the body runs out into the hem
  knock(part, d, a) { const k = part === 'belly' || part === 'pelvis' ? 80 : part === 'chest' ? 48 : 0; if (k) for (const v of this.v) { const s = Math.min(2.4, a * k) * (.5 + .7 * Math.random()); v[0] += d[0] * s; v[1] += (d[1] + .15) * s; v[2] += d[2] * s; } }

  // a weight on a spring at each of a few places along the edges, never into him, never into the floor
  swing(dt) {
    const R = this.R, M = this.f.rig.mats, S = (R.legs ? this.U.cuff : this.U.sway).value, t = this.t, nr = this.nr, a = [0, 0, 0], leg = R.legs ? null : this.thighs(); if (dt <= 0) return;
    const joints = leg && ['L', 'R'].map(S => { const J = this.f.rig.J, ix = n => this.f.rig.names.indexOf(n), i = ix('thigh' + S), p = [0, 0, 0], q = [0, 0, 0]; down(M, i, J[i], p); down(M, i, J[ix('shin' + S)], q); for (let k = 0; k < 3; k++) { p[k] += M[i * 16 + 12 + k]; q[k] += M[i * 16 + 12 + k] - p[k]; } return [p, q, q[0] * q[0] + q[1] * q[1] + q[2] * q[2]]; }); const lean = down(M, this.b.p, [0, -1, 0], [0, 0, 0]);
    for (let g = 0; g < R.hem.length; g++) {
      const h = R.hem[g]; if (h < 0) continue; const W = this.w[R.legs && g > 1 ? 1 : 0], p = [0, 0, 0], n = [0, 0, 0]; for (let i = 0; i < this.K; i++) { const w = W[i]; if (w < .004) continue; for (let k = 0; k < 3; k++) { p[k] += R.at[i][h * 3 + k] * w; n[k] += R.nor[i][h * 3 + k] * w; } }
      t[0] = t[1] = t[2] = nr[0] = nr[1] = nr[2] = 0; for (let k = 0; k < 4; k++) { const w = R.sw[h * 4 + k] / 255, b = R.si[h * 4 + k], i = b * 16; if (!w) continue; down(M, b, p, a); for (let q = 0; q < 3; q++) t[q] += (a[q] + M[i + 12 + q]) * w; down(M, b, n, a); for (let q = 0; q < 3; q++) nr[q] += a[q] * w; }
      let x = this.x[g]; const v = this.v[g]; if (!x || Math.hypot(x[0] - t[0], x[1] - t[1], x[2] - t[2]) > .5) { x = this.x[g] = [t[0], t[1], t[2]]; v[0] = v[1] = v[2] = 0; }
      const tight = R.legs || g >= SEG, w0 = R.legs ? 26 : tight ? 21 : 13.5, z = R.legs ? .5 : tight ? .42 : .30, sag = R.legs ? 0 : tight ? .008 : .030, N = 2, d = dt / N, kd = 1 / (1 + 2 * z * w0 * d + w0 * w0 * d * d);
      for (let s = 0; s < N; s++) for (let q = 0; q < 3; q++) { const goal = t[q] + sag * ((q === 1 ? -1 : 0) - (tight ? 0 : lean[q])); v[q] = (v[q] + w0 * w0 * d * (goal - x[q])) * kd; x[q] += v[q] * d; }
      let e0 = x[0] - t[0], e1 = x[1] - t[1], e2 = x[2] - t[2]; const u = e0 * nr[0] + e1 * nr[1] + e2 * nr[2], c = clamp(u, -.002, .055) - u; if (c) { e0 += nr[0] * c; e1 += nr[1] * c; e2 += nr[2] * c; const vn = v[0] * nr[0] + v[1] * nr[1] + v[2] * nr[2]; if (vn * c < 0) { v[0] -= vn * nr[0]; v[1] -= vn * nr[1]; v[2] -= vn * nr[2]; } }
      if (leg && g < SEG) for (let s = 0; s < 2; s++) {      // a thigh that comes up takes the hem with it
        const [A, [bx, by, bz], l2] = joints[s], dx = t[0] + e0 - A[0], dy = t[1] + e1 - A[1], dz = t[2] + e2 - A[2], u = clamp((dx * bx + dy * by + dz * bz) / l2, 0, .399), rx = dx - bx * u, ry = dy - by * u, rz = dz - bz * u, r = Math.hypot(rx, ry, rz), w = leg[s][Math.floor(u * 20)] + .012;
        if (u > .004 && r < w && r > .03) { const k = (w - r) / r; e0 += rx * k; e1 += ry * k; e2 += rz * k; }
      }
      const l = Math.hypot(e0, e1, e2), m = tight ? .035 : .085; if (l > m) { e0 *= m / l; e1 *= m / l; e2 *= m / l; } if (t[1] + e1 < .012) e1 = Math.min(.12, Math.max(e1, .012 - t[1]));
      x[0] = t[0] + e0; x[1] = t[1] + e1; x[2] = t[2] + e2; S[g].set(e0, e1, e2);
    }
  }
}
