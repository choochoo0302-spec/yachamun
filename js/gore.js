// Blood as a liquid: threads that stretch and snap into drops, drops that slow by their
// size, mist that hangs, runs that crawl down the skin and stains shaped by how they land.
import * as THREE from 'three';
import { clamp, sat, mix } from './math.js';
import { unpack } from './people.js';
import { NOISE } from './look.js';

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
const inst = (g, name, n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * .82;

// ------------------------------------------------------------------ skin that can be painted and run over
// triangles, neighbours and sheet positions of one man's skin and clothes: his body fills the left half of the sheet, his head the right
function topology(data, partOf) {
  if (data.topo) return data.topo;
  const R = unpack(data), n = R.nt[0] + R.nt[1], tri = R.tri.subarray(0, n * 3), orig = R.weld, si = R.si, uv = new Float32Array((R.nv[0] + R.nv[1]) * 2), nb = new Int32Array(tri.length).fill(-1), seen = new Map(), part = new Uint8Array(n), c = new Float32Array(n * 4), P = R.P, lists = [];
  for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = R.uv[i * 2] / 131070 + (i < R.nv[0] ? 0 : .5); uv[i * 2 + 1] = R.uv[i * 2 + 1] / 65535; }
  for (let t = 0; t < n; t++) {
    for (let e = 0; e < 3; e++) { const a = orig[tri[t * 3 + e]], b = orig[tri[t * 3 + (e + 1) % 3]], k = a < b ? a * 65536 + b : b * 65536 + a, o = seen.get(k); if (o === undefined) seen.set(k, t * 3 + e); else { nb[t * 3 + e] = o; nb[o] = t * 3 + e; } }
    part[t] = partOf[si[tri[t * 3] * 4]]; let inner = false; for (let e = 0; e < 3; e++) { inner = inner || R.tag[tri[t * 3 + e]] > 0; for (let k = 0; k < 3; k++) c[t * 4 + k] += P[tri[t * 3 + e] * 3 + k] / 3; } for (let e = 0; e < 3; e++) { const v = tri[t * 3 + e] * 3; c[t * 4 + 3] = Math.max(c[t * 4 + 3], Math.hypot(P[v] - c[t * 4], P[v + 1] - c[t * 4 + 1], P[v + 2] - c[t * 4 + 2])); }
    if (!inner) (lists[part[t]] = lists[part[t]] || []).push(t);      // not the eyeballs, not the teeth
  }
  return data.topo = { tri, orig, uv, nb, part, lists, n, c, P };
}
// nearest point of a triangle: its three shares
function onTri(P, a, b, c, q, u) {
  const ab = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], ac = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], ap = [q[0] - P[a], q[1] - P[a + 1], q[2] - P[a + 2]], d00 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2], d01 = ab[0] * ac[0] + ab[1] * ac[1] + ab[2] * ac[2], d11 = ac[0] * ac[0] + ac[1] * ac[1] + ac[2] * ac[2], d20 = ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2], d21 = ap[0] * ac[0] + ap[1] * ac[1] + ap[2] * ac[2], D = d00 * d11 - d01 * d01 || 1e-12;
  let v = Math.max(0, (d11 * d20 - d01 * d21) / D), w = Math.max(0, (d00 * d21 - d01 * d20) / D); if (v + w > 1) { const s = v + w; v /= s; w /= s; } u[0] = 1 - v - w; u[1] = v; u[2] = w;
  const x = ap[0] - ab[0] * v - ac[0] * w, y = ap[1] - ab[1] * v - ac[1] * w, z = ap[2] - ab[2] * v - ac[2] * w; return x * x + y * y + z * z;
}

let made = 0;
export class Surface {
  constructor(renderer, data, rig, size) {
    this.r = renderer; this.rig = rig;
    const names = rig.list.map(b => b.name), map = { neck: 'head', jaw: 'head', spine1: 'belly', spine2: 'belly' };
    const partOf = rig.names.map(n => {
      const S = n.slice(-1), b = /^f\d/.test(n) ? 'hand' + S : n.replace(/^clav.$/, 'chest').replace(/^(uarm|farm|thigh)t/, '$1').replace(/^toes/, 'foot');
      return Math.max(0, names.indexOf(map[b] || b));
    });
    this.t = topology(data, partOf); this.p = this.t.P;
    this.rt = new THREE.WebGLRenderTarget(size * 2, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });      // red: blood, green: bruises, blue: what the floor leaves on him
    const g = this.g = quad(), N = this.N = 320; this.turnOf = made++ % 2; this.beat = 0;
    this.a = inst(g, 'a', N, 4); this.b = inst(g, 'b', N, 4); this.d = inst(g, 'd', N, 4); this.n = 0;
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 a;attribute vec4 b;attribute vec4 d;varying vec2 q;varying vec4 vD;void main(){q=position.xy;vD=d;vec2 u=a.xy+vec2(a.z,b.x)*position.x*d.x+vec2(a.w,b.y)*position.y*d.y;gl_Position=vec4(u*2.-1.,0.,1.);}',
      fragmentShader: `varying vec2 q;varying vec4 vD;${NOISE}void main(){float k;if(dot(q,q)>2.8)discard;if(vD.w<-.5){float r=length(q)*(1.+.55*(n3(vec3(q*2.6,vD.w*31.))-.5));k=smoothstep(1.,0.,r);gl_FragColor=vec4(k*k*vD.z,0.,0.,1.);return;}if(vD.w>3.5){float r=length(q)*(1.+.8*(n3(vec3(q*2.4,vD.w*31.))-.5));k=smoothstep(1.,.0,r)*(.15+1.5*n3(vec3(q*4.5+vD.w*9.,vD.w*17.))*n3(vec3(q.x*3.,q.y*13.,vD.w*23.))*1.6);gl_FragColor=vec4(0.,0.,k*vD.z,1.);return;}if(vD.w>1.5){float r=length(q)*(1.+.35*(n3(vec3(q*2.2,vD.w*31.))-.5));k=smoothstep(1.,.15,r);gl_FragColor=vec4(0.,k*k*vD.z,0.,1.);return;}
if(vD.w<.5){float a=atan(q.y,q.x);float w=.70+.26*n3(vec3(cos(a)*1.7,sin(a)*1.7,vD.w*90.))+.10*n3(vec3(cos(a)*5.,sin(a)*5.,vD.w*170.));k=smoothstep(w,w-.34,length(q));}
else{float e=length(vec2(max(abs(q.x)-.55,0.)/.45,q.y*(1.+.35*(n3(vec3(q.x*2.,vD.w*40.,3.))-.5))));k=smoothstep(1.,.45,e);}gl_FragColor=vec4(k*vD.z,0.,0.,1.);}`,
    });
    const q = new THREE.Mesh(g, this.m); q.frustumCulled = false; this.scene.add(q);
    // large spots go on triangle by triangle, so that they cross from one piece of the sheet to the next
    const M = this.M = 9000, w = this.wide = new THREE.BufferGeometry(), own = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(M * k), k); a.setUsage(THREE.DynamicDrawUsage); w.setAttribute(n, a); return a; }; this.e = own('position', 3); this.at = own('at', 2); this.k = own('kd', 2); w.setDrawRange(0, 0); this.wn = 0; this.size = size;
    this.m2 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'attribute vec2 at;attribute vec2 kd;varying vec2 q;varying vec4 vD;void main(){q=position.xy;vD=vec4(1.,1.,kd);gl_Position=vec4(at*2.-1.,0.,1.);}', fragmentShader: this.m.fragmentShader });
    const wm = new THREE.Mesh(w, this.m2); wm.frustumCulled = false; this.scene.add(wm); this.stamp = new Int32Array(this.t.n).fill(-1); this.turn = 0;
    this.runs = []; this.cuts = []; this.clear();
  }

  clear() { const r = this.r, o = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(o); r.setClearColor(c, a); this.runs.length = this.cuts.length = 0; this.n = 0; }
  dispose() { this.rt.dispose(); this.g.dispose(); this.m.dispose(); this.wide.dispose(); this.m2.dispose(); }

  // the spot on limb `part` closest to a rest-pose point
  near(part, q) {
    const i = this.rig.list.findIndex(b => b.name === part), { lists, c, tri } = this.t, L = lists[i] || lists[3], P = this.p, u = [0, 0, 0]; let b = L[0], bd = 1e9, bu = [1 / 3, 1 / 3, 1 / 3];
    for (let k = 0; k < L.length; k++) { const t = L[k], o = t * 4, x = c[o] - q[0], y = c[o + 1] - q[1], z = c[o + 2] - q[2], m = Math.sqrt(x * x + y * y + z * z) - c[o + 3]; if (m > 0 && m * m >= bd) continue; const d = onTri(P, tri[t * 3] * 3, tri[t * 3 + 1] * 3, tri[t * 3 + 2] * 3, q, u); if (d < bd) { bd = d; b = t; bu = u.slice(); } }
    return { t: b, u: bu.map(x => x * .994 + .002) };
  }
  toRest(part, p) { const b = this.rig.b[part], l = b.undir([p[0] - b.x, p[1] - b.y, p[2] - b.z], [0, 0, 0]), c = b.c; return [l[0] + c[0], l[1] + c[1], l[2] + c[2]]; }
  world(s) { const { tri, part } = this.t, P = this.p, q = [0, 0, 0]; for (let i = 0; i < 3; i++) { const v = tri[s.t * 3 + i] * 3; for (let k = 0; k < 3; k++) q[k] += P[v + k] * s.u[i]; } const b = this.rig.list[part[s.t]], c = b.c; return b.point([q[0] - c[0], q[1] - c[1], q[2] - c[2]], [0, 0, 0]); }

  // the frame of a triangle: unit normal, and direction d laid flat (its length = how steep)
  flat(t, d) {
    const { tri } = this.t, P = this.p, a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
    const e = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], f = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1e-9; n[0] /= l; n[1] /= l; n[2] /= l;
    const k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], v = [d[0] - n[0] * k, d[1] - n[1] * k, d[2] - n[2] * k], s = Math.hypot(...v) || 1e-9;
    return { e, f, n, v: [v[0] / s, v[1] / s, v[2] / s], s };
  }
  // v = a*e + b*f inside the triangle's plane
  solve(F, v) { const { e, f } = F, ee = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], ff = f[0] * f[0] + f[1] * f[1] + f[2] * f[2], ef = e[0] * f[0] + e[1] * f[1] + e[2] * f[2], ve = v[0] * e[0] + v[1] * e[1] + v[2] * e[2], vf = v[0] * f[0] + v[1] * f[1] + v[2] * f[2], D = ee * ff - ef * ef || 1e-12; return [(ve * ff - vf * ef) / D, (vf * ee - ve * ef) / D]; }

  // move along the skin; `keep` carries a heading over the edges, otherwise d is a fixed pull
  walk(s, d, dist, keep) {
    const { tri, orig, nb } = this.t; let left = dist;
    for (let n = 0; n < 24 && left > 1e-6; n++) {
      const F = this.flat(s.t, d); if (F.s < .06) return false;
      const [a, b] = this.solve(F, F.v), du = [-a - b, a, b]; let m = left, h = -1;
      for (let i = 0; i < 3; i++) if (du[i] < -1e-9) { const k = -s.u[i] / du[i]; if (k < m) { m = k; h = i; } }
      for (let i = 0; i < 3; i++) s.u[i] = Math.max(0, s.u[i] + du[i] * m);
      left -= m; s.v = F.v; if (keep) d = F.v;
      if (h < 0) break;
      // over the edge opposite corner h
      const ed = (h + 1) % 3, o = nb[s.t * 3 + ed]; if (o < 0) return false;
      const t2 = (o / 3) | 0, A = orig[tri[s.t * 3 + ed]], wA = s.u[ed], wB = s.u[(ed + 1) % 3], e2 = o % 3, u = [0, 0, 0], same = orig[tri[t2 * 3 + e2]] === A;
      u[e2] = same ? wA : wB; u[(e2 + 1) % 3] = same ? wB : wA; const T = u[0] + u[1] + u[2] || 1; s.t = t2; s.u = [u[0] / T, u[1] / T, u[2] / T].map(x => x * .9994 + .0002);
    }
    return true;
  }

  // paint an oval: half length L along v, half width W across, both in metres
  mark(s, v, L, W, k, kind) {
    if (kind !== 4 && this.much < 1 && Math.random() >= this.much) return; if (kind !== 1 && Math.max(L, W) > .010) return this.stain(s, v, L, W, k, kind); if (this.n >= this.N) return; const { tri, uv } = this.t, F = this.flat(s.t, v), n = F.n, w = [n[1] * F.v[2] - n[2] * F.v[1], n[2] * F.v[0] - n[0] * F.v[2], n[0] * F.v[1] - n[1] * F.v[0]];
    const [a, b] = this.solve(F, F.v), [c, d] = this.solve(F, w), i0 = tri[s.t * 3] * 2, i1 = tri[s.t * 3 + 1] * 2, i2 = tri[s.t * 3 + 2] * 2, S = 1;
    const u1 = (uv[i1] - uv[i0]) / S, v1 = (uv[i1 + 1] - uv[i0 + 1]) / S, u2 = (uv[i2] - uv[i0]) / S, v2 = (uv[i2 + 1] - uv[i0 + 1]) / S, i = this.n++ * 4;
    this.a.array.set([uv[i0] / S + s.u[1] * u1 + s.u[2] * u2, uv[i0 + 1] / S + s.u[1] * v1 + s.u[2] * v2, a * u1 + b * u2, c * u1 + d * u2], i);
    this.b.array.set([a * v1 + b * v2, c * v1 + d * v2, 0, 0], i); this.d.array.set([L, W, k, kind === 4 ? 4 + Math.random() : kind === 3 ? -1 - Math.random() : kind === 2 ? 2 + Math.random() : kind ? .5 + Math.random() * .5 : Math.random() * .49], i);
  }

  stain(s, v, L, W, k, kind) {
    const { tri, uv, nb, c } = this.t, P = this.p, F = this.flat(s.t, v), n = F.n, w = [n[1] * F.v[2] - n[2] * F.v[1], n[2] * F.v[0] - n[0] * F.v[2], n[0] * F.v[1] - n[1] * F.v[0]], C = [0, 0, 0], R = Math.max(L, W) * 1.05, X = this.size * 2, Y = this.size, id = ++this.turn, E = this.e.array, A = this.at.array, K = this.k.array;
    for (let i = 0; i < 3; i++) { const o = tri[s.t * 3 + i] * 3; for (let j = 0; j < 3; j++) C[j] += P[o + j] * s.u[i]; }
    const code = kind === 4 ? 4 + Math.random() : kind === 3 ? -1 - Math.random() : kind === 2 ? 2 + Math.random() : kind ? .5 + Math.random() * .5 : Math.random() * .49, put = (x, y, a, b) => { const i = this.wn++; A[i * 2] = x; A[i * 2 + 1] = y; E[i * 3] = a; E[i * 3 + 1] = b; E[i * 3 + 2] = 0; K[i * 2] = k; K[i * 2 + 1] = code; };
    const next = [s.t], q = [0, 0, 0, 0, 0, 0]; this.stamp[s.t] = id;
    for (let g = 0; g < next.length && g < 110; g++) {
      const t = next[g], o = t * 3; if (this.wn + 21 > this.M) return; let h = 0; const i0 = tri[o] * 3, i1 = tri[o + 1] * 3, i2 = tri[o + 2] * 3, ex = P[i1] - P[i0], ey = P[i1 + 1] - P[i0 + 1], ez = P[i1 + 2] - P[i0 + 2], fx = P[i2] - P[i0], fy = P[i2 + 1] - P[i0 + 1], fz = P[i2 + 2] - P[i0 + 2]; h = (ey * fz - ez * fy) * n[0] + (ez * fx - ex * fz) * n[1] + (ex * fy - ey * fx) * n[2]; if (h <= 0 && t !== s.t) continue;
      const dx = c[t * 4] - C[0], dy = c[t * 4 + 1] - C[1], dz = c[t * 4 + 2] - C[2]; if (Math.hypot(dx, dy, dz) - c[t * 4 + 3] > R) continue;
      for (let i = 0; i < 3; i++) { const p = tri[o + i] * 3, x = P[p] - C[0], y = P[p + 1] - C[1], z = P[p + 2] - C[2], a = (x * F.v[0] + y * F.v[1] + z * F.v[2]), b = (x * w[0] + y * w[1] + z * w[2]), far = Math.hypot(x, y, z), flat = Math.hypot(a, b) || 1e-9, m = Math.min(1.6, far / flat); q[i * 2] = a * m / L; q[i * 2 + 1] = b * m / W; }      // round a bend the way over the skin counts, not the way through
      let near = 1e9, side = 0; for (let e = 0; e < 3; e++) { const f = (e + 1) % 3, x = q[e * 2], y = q[e * 2 + 1], gx = q[f * 2] - x, gy = q[f * 2 + 1] - y, m = clamp(-(x * gx + y * gy) / (gx * gx + gy * gy || 1e-9), 0, 1); near = Math.min(near, (x + gx * m) ** 2 + (y + gy * m) ** 2); side += Math.sign(x * gy - y * gx); } if (near > 2.8 && Math.abs(side) < 3) continue;      // the spot does not reach it
      for (let i = 0; i < 3; i++) { const p = tri[o + i] * 2; put(uv[p], uv[p + 1], q[i * 2], q[i * 2 + 1]); }
      for (let e = 0; e < 3; e++) {
        const f = (e + 1) % 3, z = (e + 2) % 3, a = tri[o + e], b = tri[o + f], d = tri[o + z], m = nb[o + e]; let other = m < 0;
        if (m >= 0) { const t2 = (m / 3) | 0, m2 = m % 3, a2 = tri[t2 * 3 + m2], b2 = tri[t2 * 3 + (m2 + 1) % 3], same = (p, r) => Math.abs(uv[p * 2] - uv[r * 2]) + Math.abs(uv[p * 2 + 1] - uv[r * 2 + 1]) < 1e-3; other = !(same(a, a2) && same(b, b2) || same(a, b2) && same(b, a2)); if (this.stamp[t2] !== id) { this.stamp[t2] = id; next.push(t2); } }
        if (!other) continue;      // at the edge of a piece a little goes over it, or the seam would stay clean
        let px = -(uv[b * 2 + 1] - uv[a * 2 + 1]) * Y, py = (uv[b * 2] - uv[a * 2]) * X; const l = Math.hypot(px, py) || 1, sg = (uv[d * 2] - uv[a * 2]) * X * px + (uv[d * 2 + 1] - uv[a * 2 + 1]) * Y * py > 0 ? -2.6 : 2.6; px *= sg / l / X; py *= sg / l / Y;
        const ax = uv[a * 2], ay = uv[a * 2 + 1], bx = uv[b * 2], by = uv[b * 2 + 1], qa = q[e * 2], qb = q[e * 2 + 1], qc = q[f * 2], qd = q[f * 2 + 1]; put(ax, ay, qa, qb); put(bx, by, qc, qd); put(bx + px, by + py, qc, qd); put(ax, ay, qa, qb); put(bx + px, by + py, qc, qd); put(ax + px, ay + py, qa, qb);
      }
    }
  }

  bruise(part, restP, r, k) { const s = this.near(part, restP); this.mark(s, [0, 1, 0], r * 1.15, r, k, 2); }
  // a wound bursts: a smear at the spot and flecks thrown outwards over the skin
  burst(part, restP, dirRest, k) {
    const s = this.near(part, restP); this.mark(s, dirRest, .006 + .009 * k, .005 + .006 * k, .35 + .45 * k);
    for (let i = 0, n = 5 + Math.round(26 * k); i < n; i++) {
      const q = { t: s.t, u: s.u.slice() }, a = Math.random(), d = [dirRest[0] + gauss() * .95, dirRest[1] + gauss() * .95 - .1, dirRest[2] + gauss() * .95], L = .008 + .085 * a * a * (.4 + k);
      if (!this.walk(q, d, L, true)) continue; const r = .0007 + .0022 * Math.pow(Math.random(), 2.4) * (.7 + k);
      this.mark(q, q.v || d, r * (1.3 + 2.4 * Math.random()), r, .55 + .4 * Math.random());
    }
    return s;
  }
  drop(part, restP, r) { const s = this.near(part, restP); this.mark(s, [0, -1, 0], r * 1.3, r, .8); if (r > .0032 && this.runs.length < 26 && Math.random() < .5) this.runs.push({ s, w: r * .55, v: .05, m: .03 + 9 * r, t: 0 }); }
  cut(part, restP, flow) { const s = this.near(part, restP); for (const c of this.cuts) if (c.s.t === s.t) { c.f = Math.min(1.4, c.f + flow); return; } if (this.cuts.length > 5) this.cuts.shift(); this.cuts.push({ s, f: flow, t: 0 }); }

  // blood leaves the cuts and crawls downhill, thinning as it goes; returns drops that let go
  update(dt) {
    const fall = [], P = this.t.part, bodies = this.rig.list;
    for (const c of this.cuts) { c.t -= dt * (.35 + 2.6 * c.f); c.f *= Math.exp(-.075 * dt); if (c.t <= 0 && c.f > .05 && this.runs.length < 26) { c.t = .55 + Math.random() * .9; this.runs.push({ s: { t: c.s.t, u: c.s.u.slice() }, w: .0011 + .0017 * Math.random() * (.6 + c.f), v: .02 + .05 * Math.random(), m: .05 + .16 * Math.random() * (.5 + c.f), t: 0 }); } }
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const r = this.runs[i], b = bodies[P[r.s.t]]; r.t += dt;
      // pull of gravity and of the limb's own swing, felt in the skin's rest frame
      const g = b.undir([-b.vx * .35 + Math.sin(r.t * 7 + i) * .10, -1 - b.vy * .12, -b.vz * .35], [0, 0, 0]), F = this.flat(r.s.t, g);
      r.v += ((.018 + .16 * F.s * Math.min(1, r.m * 9)) * (.55 + .9 * Math.abs(Math.sin(r.t * 2.3 + i * 1.7))) - r.v) * Math.min(1, dt * 5);
      const step = r.v * dt, ok = this.walk(r.s, g, step, false); r.m -= step;
      this.mark(r.s, F.v, Math.max(step * .9, r.w * .8) + r.w * .5, r.w * (.55 + .45 * sat(r.m * 14)), .17 + .16 * sat(r.m * 9), 1);
      const n = b.dir(F.n, [0, 0, 0]);
      if (!ok || r.m <= 0 || (n[1] < -.62 && r.t > .3)) { if (n[1] < -.35 && r.m > -.02) fall.push(this.world(r.s)); this.mark(r.s, F.v, r.w * 1.25, r.w * 1.1, .4); this.runs.splice(i, 1); }
    }
    if ((this.n || this.wn) && (++this.beat % 2 === this.turnOf || this.n > 260 || this.wn > 6000)) {      // the two of them take turns: laying the sheet out anew is the dear part of it
      this.g.instanceCount = this.n; for (const [a, n] of [[this.a, this.n], [this.b, this.n], [this.d, this.n], [this.e, this.wn], [this.at, this.wn], [this.k, this.wn]]) if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } this.wide.setDrawRange(0, this.wn); this.wn = 0;      // only what is new is sent
      const r = this.r, o = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(o); r.autoClear = ac; this.n = 0;
    }
    return fall;
  }
}

// ------------------------------------------------------------------ blood in the air
// thick blood swallows light: nearly black in the body of a drop, red only where it is thin, with small hard glints
const COLOR = `vec3 bloodLit(float h,float hl){return mix(vec3(.210,.0062,.0046),vec3(.088,.0021,.0018),smoothstep(.25,.95,h))+hl*vec3(.66,.52,.46);}`;
// It leaves as threads: what comes out of a nose or off a blade hangs together, is drawn thin by its own speed, necks between the beads and lets go, thick threads later than thin ones
// (a thread of width D lasts about 2.9 (rho D^3 / sigma)^.5). From then on every bead is a drop with a drag of its own. Metres and seconds; volumes in cubic millimetres.
const SIGMA = .056 / 1060, PI = Math.PI;
class Strands {
  constructor(scene, low, U) {
    const N = this.N = low ? 460 : 900; this.low = low; this.x = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.V = new Float32Array(N); this.t = new Float32Array(N); this.tb = new Float32Array(N); this.lt = new Float32Array(N); this.seed = new Float32Array(N); this.nx = new Int16Array(N).fill(-1); this.pv = new Int16Array(N).fill(-1); this.on = new Uint8Array(N); this.own = new Array(N).fill(null); this.k = new Uint8Array(N); this.head = 0; this.jets = []; this.count = 0;
    const g = this.g = quad(); this.a = inst(g, 'a', N, 4); this.b = inst(g, 'b', N, 4); this.c = inst(g, 'c', N, 4);
    this.U = { pxm: U.pxm, uKey: { value: new THREE.Vector3(.35, .8, .48).normalize() }, uKC: { value: new THREE.Vector3(1, 1, 1) }, uAm: { value: new THREE.Vector3(.5, .5, .5) } };
    const m = this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.U,
      vertexShader: `attribute vec4 a;attribute vec4 b;attribute vec4 c;uniform float pxm;uniform vec3 uKey;varying vec4 q;varying vec4 vK;varying vec3 vL;varying vec2 vU;void main(){vec4 A=viewMatrix*vec4(a.xyz,1.),B=viewMatrix*vec4(b.xyz,1.);float la=pxm*-A.z*.46,lb=pxm*-B.z*.46,ra=max(a.w,la),rb=max(b.w,lb);vec2 d=B.xy-A.xy;float L=length(d);vec2 u=L>1e-6?d/L:vec2(0.,1.),n=vec2(-u.y,u.x);float t=position.y*.5+.5,R=max(ra,rb);vec4 P=mix(A,B,t);P.xy+=u*position.y*R+n*position.x*R;
q=vec4(position.x*R,mix(-R,L+R,t),L,R/(pxm*-P.z));vK=vec4(ra,rb,min(1.,(a.w+b.w)/(ra+rb))*c.x,c.z);vL=(viewMatrix*vec4(uKey,0.)).xyz;vU=u;gl_Position=projectionMatrix*P;}`,
      fragmentShader: `varying vec4 q;varying vec4 vK;varying vec3 vL;varying vec2 vU;uniform vec3 uKC,uAm;void main(){float L=max(q.z,1e-6),t=clamp(q.y/L,0.,1.),r=mix(vK.x,vK.y,t)*(1.-vK.w*4.*t*(1.-t)*.86);vec2 o=vec2(q.x,q.y-t*L)/r;float e=dot(o,o);if(e>1.)discard;float h=sqrt(1.-e);vec2 n=vec2(-vU.y,vU.x);vec3 N=normalize(vec3(n*o.x+vU*o.y,h));
// thick it swallows nearly everything; where it is thin, or has the lamp behind it, it glows
float dl=max(dot(N,vL),0.),bk=pow(max(-vL.z*.6+.4-dot(N,vL)*.5,0.),2.);vec3 alb=mix(vec3(.21,.0068,.0052),vec3(.080,.0024,.0020),smoothstep(.2,.8,h));vec3 H=normalize(vL+vec3(0.,0.,1.));float sp=pow(max(dot(N,H),0.),90.)*2.6,fr=.04+.55*pow(1.-h,4.);
float big=smoothstep(1.1,3.6,q.w)*vK.z;gl_FragColor=vec4(alb*(uAm*(.65+.35*N.y)+uKC*(dl+.45*bk))+min(uKC*sp,vec3(2.2))*.30*big+uAm*fr*.22*big,smoothstep(0.,.5,h)*min(1.,vK.z*1.25));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  }
  // how the place lights it
  lit(A) {
    const E = (l, at = [0, 1.2, 0]) => { const d = Math.hypot(l.position.x - at[0], l.position.y - at[1], l.position.z - at[2]); return l.intensity / (l.decay ? Math.pow(Math.max(.5, d), l.decay) : 1) / PI; }, K = A.key, h = A.hemi; if (!K || !h) return; const e = E(K); this.U.uKC.value.set(K.color.r, K.color.g, K.color.b).multiplyScalar(e); this.U.uKey.value.copy(K.position).sub(K.target.position).normalize(); const am = this.U.uAm.value.set(h.color.r + h.groundColor.r, h.color.g + h.groundColor.g, h.color.b + h.groundColor.b).multiplyScalar(.5 * h.intensity / PI); for (const l of A.others || []) { const q = E(l) * .30; am.x += l.color.r * q; am.y += l.color.g * q; am.z += l.color.b * q; } am.x = Math.min(am.x, 1.4); am.y = Math.min(am.y, 1.4); am.z = Math.min(am.z, 1.4);
  }
  // a bead of radius r (m) on a thread `prev`, or by itself. gap: how far to the one before it, for the volume of a stretch of thread
  put(x, y, z, vx, vy, vz, V, own, prev = -1, tb = 0, k = 0) {
    const i = this.head++ % this.N; if (this.on[i]) this.cut(i); const o = i * 3; this.x[o] = x; this.x[o + 1] = y; this.x[o + 2] = z; this.v[o] = vx; this.v[o + 1] = vy; this.v[o + 2] = vz; this.V[i] = V; this.t[i] = 0; this.own[i] = own; this.on[i] = 1; this.nx[i] = -1; this.pv[i] = -1; this.seed[i] = Math.random(); this.k[i] = k;
    if (prev >= 0 && this.on[prev] && prev !== i) { this.nx[i] = prev; this.pv[prev] = i; this.lt[i] = 0; this.tb[i] = tb * (.55 + .9 * Math.random()); } return i;
  }
  cut(i) { const n = this.nx[i], p = this.pv[i]; if (n >= 0) { this.pv[n] = -1; this.nx[i] = -1; } if (p >= 0) { this.nx[p] = -1; this.pv[i] = -1; } }
  drop(i) { this.cut(i); this.on[i] = 0; this.own[i] = null; }

  // an opening that lets go of blood for a moment. at(): where it is now; dir: which way it is driven; n threads of radius r (m), speeds v, for T seconds
  jet(o) { const s = []; for (let i = 0; i < o.n; i++) { const w = o.wide, d = [o.dir[0] + gauss() * w, o.dir[1] + gauss() * w * .8, o.dir[2] + gauss() * w], l = Math.hypot(...d) || 1; s.push({ d: d.map(q => q / l), v: o.v * (.62 + .62 * Math.random()), T: o.T * (.45 + .75 * Math.random()), r: o.r * Math.exp(gauss() * .42), last: -1, e: [gauss() * .22, gauss() * .22, gauss() * .22], q: [gauss() * 40, gauss() * 40, gauss() * 40], w: 110 + 150 * Math.random(), lump: 0, from: Math.random() * (o.late ?? .012) }); } this.jets.push({ at: o.at, own: o.own, t: 0, s, was: o.at(), T: o.T * 1.25 + .02, sticky: o.sticky || 1, curl: o.curl ?? 2.6 }); if (this.jets.length > 14) this.jets.shift(); }

  update(dt, land) {
    const X = this.x, W = this.v, N = this.N, HZ = this.low ? 200 : 300;
    // ---- openings
    for (let q = this.jets.length - 1; q >= 0; q--) {
      const J = this.jets[q], p = J.at(), h = 1 / HZ, n = Math.max(1, Math.round(dt * HZ)), sv = [(p[0] - J.was[0]) / dt, (p[1] - J.was[1]) / dt, (p[2] - J.was[2]) / dt], sl = Math.hypot(...sv), sk = sl > 9 ? 9 / sl : 1;
      for (let k = 0; k < n; k++) { J.t += h; const u = (k + 1) / n; for (const s of J.s) { const t = J.t - s.from; if (t < 0 || t > s.T) continue; const f = t / s.T, E = s.e, z = Math.sqrt(h); for (let c = 0; c < 3; c++) { s.q[c] += (-s.w * s.w * E[c] - .5 * s.w * s.q[c]) * h + gauss() * J.curl * s.w * 1.5 * z; E[c] += s.q[c] * h; } s.lump += -s.lump * h * 90 + gauss() * 12 * z;
          const sp = s.v * Math.exp(-1.5 * f) * Math.max(.25, 1 + E[0] * .9), r = s.r * (1 - .55 * f) * Math.exp(s.lump), D = 2 * r, dv = [(s.d[0] + E[1]) * sp, (s.d[1] + E[2] * .8) * sp, (s.d[2] + E[0] * .6 - E[1] * .5) * sp], L = Math.max(.003, sp * h);
          s.last = this.put(J.was[0] + (p[0] - J.was[0]) * u + gauss() * .0005, J.was[1] + (p[1] - J.was[1]) * u + gauss() * .0005, J.was[2] + (p[2] - J.was[2]) * u + gauss() * .0005, sv[0] * sk * .8 + dv[0], sv[1] * sk * .8 + dv[1], sv[2] * sk * .8 + dv[2], PI * r * r * L * 1e9, J.own, s.last, 2.91 * Math.sqrt(D * D * D / SIGMA) * 1.5 * J.sticky); } }
      J.was = p; if (J.t > J.T) this.jets.splice(q, 1);
    }
    // ---- beads and the threads between them
    const A = this.a.array, B = this.b.array, C = this.c.array; let m = 0;
    for (let i = 0; i < N; i++) {
      if (!this.on[i]) continue; const o = i * 3; this.t[i] += dt; const j = this.nx[i], V = this.V[i]; let rs = Math.cbrt(.2387 * V) * .001, neck = 0;
      if (j >= 0) {
        const p = j * 3, dx = X[p] - X[o], dy = X[p + 1] - X[o + 1], dz = X[p + 2] - X[o + 2], L = Math.hypot(dx, dy, dz) || 1e-6, r = Math.sqrt(V * 1e-9 / (PI * L)); this.lt[i] += dt; neck = this.lt[i] / this.tb[i];
        if (neck >= 1 || L > .13 || r < .00006) { this.pv[j] = -1; this.nx[i] = -1; neck = 0; const e = .25 + .35 * Math.random(); W[p] += dx / L * e; W[p + 1] += dy / L * e; W[p + 2] += dz / L * e; W[o] -= dx / L * e; W[o + 1] -= dy / L * e; W[o + 2] -= dz / L * e; }
        else { const f = Math.min(60, SIGMA / (r * L)) * dt; W[o] += dx / L * f; W[o + 1] += dy / L * f; W[o + 2] += dz / L * f; W[p] -= dx / L * f; W[p + 1] -= dy / L * f; W[p + 2] -= dz / L * f; const c = Math.min(.6, dt * 14); for (let q = 0; q < 3; q++) { const d = (W[p + q] - W[o + q]) * c * .5; W[o + q] += d; W[p + q] -= d; } }
      }
      const s = Math.hypot(W[o], W[o + 1], W[o + 2]), linked = this.nx[i] >= 0 || this.pv[i] >= 0, kd = .00030 / Math.max(rs, .00012) * (linked ? .55 : 1), fd = 1 / (1 + (kd * s + 3e-6 / (rs * rs + 1e-9) * .02) * dt); W[o] *= fd; W[o + 1] = W[o + 1] * fd - 9.8 * dt; W[o + 2] *= fd; X[o] += W[o] * dt; X[o + 1] += W[o + 1] * dt; X[o + 2] += W[o + 2] * dt;
      if (this.t[i] > 4 || land(i, X[o], X[o + 1], X[o + 2], W[o], W[o + 1], W[o + 2], rs)) { this.drop(i); continue; }
      // the picture: a stretch of thread, or a drop drawn along its way while the shutter is open
      const g = m++ * 4; if (this.nx[i] >= 0) { const p = this.nx[i] * 3, L = Math.hypot(X[p] - X[o], X[p + 1] - X[o + 1], X[p + 2] - X[o + 2]) || 1e-6, rl = Math.sqrt(V * 1e-9 / (PI * L)), nk = Math.min(1, Math.max(0, (neck - .30) / .70)), r0 = rl + (Math.min(rs, rl * 2.4) - rl) * nk; A[g] = X[o]; A[g + 1] = X[o + 1]; A[g + 2] = X[o + 2]; A[g + 3] = r0; B[g] = X[p]; B[g + 1] = X[p + 1]; B[g + 2] = X[p + 2]; B[g + 3] = r0; C[g] = 1; C[g + 1] = this.k[i]; C[g + 2] = nk * nk; }
      else { const u = this.shut; A[g] = X[o]; A[g + 1] = X[o + 1]; A[g + 2] = X[o + 2]; A[g + 3] = rs; B[g] = X[o] - W[o] * u; B[g + 1] = X[o + 1] - W[o + 1] * u; B[g + 2] = X[o + 2] - W[o + 2] * u; B[g + 3] = rs * .30; C[g] = Math.max(.42, Math.min(1, 3.2 * rs / (rs + s * u))); C[g + 1] = this.k[i]; C[g + 2] = 0; }
      C[g + 3] = this.seed[i];
    }
    this.count = m; this.g.instanceCount = m; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
  clear() { this.on.fill(0); this.nx.fill(-1); this.pv.fill(-1); this.own.fill(null); this.jets.length = 0; this.g.instanceCount = 0; }
}
// The finest part of a burst, some hundred specks too small to follow one by one. They all leave one point at once and each keeps the share of the
// way it started with, so the whole cloud is one picture in log-polar coordinates about that point: growing it moves every speck straight out,
// the far ones fast, and the trail each leaves while the shutter is open is the same length everywhere in it.
class Mist {
  constructor(scene, low, S) {
    this.M = low ? 14 : 26; this.list = []; this.low = low; const g = this.g = quad(); this.a = inst(g, 'a', this.M, 4); this.b = inst(g, 'b', this.M, 4); this.c = inst(g, 'c', this.M, 4);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { pxm: S.pxm, uKey: S.uKey, uKC: S.uKC, uAm: S.uAm },
      vertexShader: `attribute vec4 a;attribute vec4 b;attribute vec4 c;uniform float pxm;uniform vec3 uKey;varying vec2 q;varying vec4 vB;varying vec3 vP;void main(){vec4 A=viewMatrix*vec4(a.xyz,1.);vec3 D=mat3(viewMatrix)*c.xyz;float l=length(D.xy);vec2 u=l>1e-4?D.xy/l:vec2(0.,1.),n=vec2(-u.y,u.x);float f=max(.34,l);q=vec2(position.x*1.05,position.y*.75+.55);A.xy+=(u*q.y*f+n*q.x)*a.w;A.z+=D.z*.4*a.w*q.y;vB=b;vP=vec3(pxm*-A.z/a.w,c.w,.35+.65*pow(max(-(viewMatrix*vec4(uKey,0.)).z*.5+.5,0.),2.));gl_Position=projectionMatrix*A;}`,
      fragmentShader: `varying vec2 q;varying vec4 vB;varying vec3 vP;uniform vec3 uKC,uAm;vec4 h4(vec2 p){vec4 k=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));k+=dot(k,k.wzxy+33.33);return fract((k.xxyz+k.yzzw)*k.zywx);}
float lay(float K,float M,float sd,float dens){float r=length(q),a=atan(q.x,q.y),lr=log(max(r,1e-4));vec2 g=vec2(a*K,lr*M),id=floor(g);vec4 h=h4(id+sd*97.);float wide=exp(-a*a*(2.2+3.5*fract(sd*7.31))),far=smoothstep(1.25,.45,r)*smoothstep(.05,.16,r);if(h.w>dens*wide*far)return 0.;
vec2 f=g-id;float st=min(vP.y*M,.72),y0=.10+(.86-st)*h.y;float dy=(f.y-clamp(f.y,y0,y0+st))/M*r,dx=(f.x-(.22+.56*h.x))/K*r;float R=vB.w*(.45+2.1*h.z*h.z*h.z),w=max(R,vP.x*.52);return smoothstep(1.,.35,length(vec2(dx,dy))/w)*min(1.,R/w*1.15);}
void main(){float a=max(lay(9.,3.6,vB.z,.85),max(lay(15.,5.,vB.z+.37,.62),lay(24.,7.5,vB.z+.71,.45)));a*=vB.y;if(a<.012)discard;gl_FragColor=vec4(vec3(.30,.0085,.0062)*(uAm+uKC*vP.z),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  }
  // p: where from, d: which way, s: how far the farthest get (m), v: how fast they start, R: the size of a speck
  put(p, d, s, v, a, R) { this.list.push({ p: [...p], d: [...d], s, k: v / s, a, R, t: 0, z: Math.random(), T: .20 + .22 * Math.random() }); if (this.list.length > this.M) this.list.shift(); }
  update(dt, shut) {
    let n = 0; const A = this.a.array, B = this.b.array, C = this.c.array;
    for (let i = this.list.length - 1; i >= 0; i--) { const m = this.list[i]; m.t += dt; if (m.t > m.T) { this.list.splice(i, 1); continue; }
      const e = Math.exp(-m.k * m.t), s = Math.max(.012, m.s * (1 - e)), u = m.t / m.T, g = n++ * 4; A[g] = m.p[0]; A[g + 1] = m.p[1] - 1.9 * m.t * m.t; A[g + 2] = m.p[2]; A[g + 3] = s; B[g] = u; B[g + 1] = m.a * (1 - u * u * u); B[g + 2] = m.z; B[g + 3] = m.R / s; C[g] = m.d[0]; C[g + 1] = m.d[1]; C[g + 2] = m.d[2]; C[g + 3] = m.s * m.k * e / s * shut; }
    this.g.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
  clear() { this.list.length = 0; this.g.instanceCount = 0; }
}
export class Blood {
  constructor(scene, arena, low) {
    this.arena = arena; this.people = []; this.low = low; this.much = 1;
    this.N = low ? 260 : 480; this.d = Array.from({ length: this.N }, () => ({ on: false })); this.head = 0;
    // --- drops, drawn as blurred ovals along their screen motion
    const g = this.g = quad(); this.A = inst(g, 'a', this.N, 4); this.V = inst(g, 'v', this.N, 4);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { shut: { value: .011 }, pxm: { value: .0016 } },
      vertexShader: `attribute vec4 a;attribute vec4 v;uniform float shut,pxm;varying vec2 q;varying vec3 vK;void main(){vec4 c=viewMatrix*vec4(a.xyz,1.);vec2 w=(mat3(viewMatrix)*v.xyz).xy*shut;float L=length(w),r=max(a.w,pxm*-c.z*.55);vec2 u=L>1e-5?w/L:vec2(0.,1.);float l=r+L*.5;c.xy+=u*position.y*l+vec2(-u.y,u.x)*position.x*r;q=position.xy;vK=vec3(v.w,l/r,clamp(a.w/r,0.,1.)*pow(r/l,.55));gl_Position=projectionMatrix*c;}`,
      fragmentShader: `varying vec2 q;varying vec3 vK;${COLOR}void main(){float tl=clamp((1.-q.y)*.5*vK.y-.5,0.,vK.y),tp=vK.x<.5?mix(1.,.30,smoothstep(0.,1.,tl/max(vK.y-.5,.5)))*1.:1.;float e=max(abs(q.y)*vK.y-(vK.y-1.),0.);float r=length(vec2(q.x/tp,e));if(r>1.)discard;float h=sqrt(1.-r*r);if(vK.x<.5)h*=mix(1.,smoothstep(1.04,.45,tl/vK.y),smoothstep(1.5,4.,vK.y));
if(vK.x<.5){vec3 nn=vec3(q.x,e*sign(q.y),h);float hl=(smoothstep(.93,.985,dot(nn,normalize(vec3(.32,.70,.62))))+.4*smoothstep(.95,.99,dot(nn,normalize(vec3(-.60,.25,.72)))))*smoothstep(7.,1.5,vK.y);gl_FragColor=vec4(bloodLit(h,hl),smoothstep(0.,.42,h)*vK.z);}
else if(vK.x<1.5){float hl=smoothstep(.75,.98,h);gl_FragColor=vec4(vec3(.42,.38,.33)*(.35+.6*h)+hl*.4,smoothstep(0.,.5,h)*vK.z*.55);}
else if(vK.x<2.5){gl_FragColor=vec4(vec3(.26,.010,.008),exp(-r*r*2.6)*.34*vK.z);}
else gl_FragColor=vec4(vec3(.62,.56,.44)*(.35+.7*h),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
    this.strands = new Strands(scene, low, this.mat.uniforms); this.strands.shut = .0075; this.mist = new Mist(scene, low, this.strands.U);
    // --- dust, breath and the faint red cloud of a heavy blow
    this.M = low ? 40 : 80; this.p = Array.from({ length: this.M }, () => ({ t: 1, T: 1 })); this.ph = 0;
    const pg = this.pg = quad(); this.pa = inst(pg, 'a', this.M, 4); this.pb = inst(pg, 'b', this.M, 4);
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { dust: this.dustC = { value: new THREE.Color(.24, .175, .115) } },
      vertexShader: 'attribute vec4 a;attribute vec4 b;varying vec2 q;varying vec4 vB;void main(){q=position.xy;vB=b;vec4 c=viewMatrix*vec4(a.xyz,1.);float s=sin(b.z*6.3),k=cos(b.z*6.3);c.xy+=vec2(position.x*k-position.y*s,position.x*s+position.y*k)*a.w*.5;gl_Position=projectionMatrix*c;}',
      fragmentShader: `varying vec2 q;varying vec4 vB;uniform vec3 dust;${NOISE}void main(){float r=length(q);float n=n3(vec3(q*2.2+vB.z*9.,vB.z*20.))*.6+n3(vec3(q*5.+vB.z*5.,vB.x*2.))*.4;float a=smoothstep(1.,.05,r+(n-.5)*.9)*vB.y;gl_FragColor=vec4(vB.w<.5?vec3(.20,.007,.006):dust,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const pq = new THREE.Mesh(pg, pm); pq.frustumCulled = false; pq.renderOrder = 5; scene.add(pq);
  }

  // something liquid at d {x,y,z,vx..,own,t}, radius r: did it meet a body or the floor? leaves its mark there
  land(d, r) {
    if (r > .0007 && this.hits < 12) for (const a of this.people) {
      if (a.f === (d.own && d.own.f) && d.t < .20) continue;
      for (const c of a.targets) { const B = c.body, x = d.x - B.x, y = d.y - B.y, z = d.z - B.z, R = c.reach; if (x * x + y * y + z * z > R * R) continue; const u = segDist(c, d.x, d.y, d.z); if (u < c.r * 1.04) { if (/thigh/.test(c.part) || (a.cover && a.cover.test(c.part))) { const w = .0014 + r * (.8 + 1.3 * Math.random()); a.skin.mark(a.skin.near(c.part, a.skin.toRest(c.part, [d.x, d.y, d.z])), [gauss() * .35, -1, gauss() * .35], w * (1 + 1.9 * Math.random() * Math.random()), w, .55 + .4 * Math.random()); } else a.skin.drop(c.part, a.skin.toRest(c.part, [d.x, d.y, d.z]), r * 1.9); this.hits++; return true; } }
    }
    if (d.y > .006) return false;
    // how wide it goes: with its weight and speed against what holds it together (We^.166 over the stickiness), round from above, long and tailed at a slant
    const h = Math.hypot(d.vx, d.vz), v = Math.hypot(h, d.vy), ang = Math.atan2(-d.vy, h), We = v * v * 2 * r / SIGMA, wide = clamp(.95 * Math.pow(We, .19), 1.3, 4.4), V = 4189 * r * r * r * 1e6;
    this.arena.splash(d.x, d.z, r * wide * (.9 + .25 * Math.random()) + .0008, .55 + 130 * r, Math.atan2(d.vz, d.vx), clamp(1 / Math.max(.2, Math.sin(ang)), 1, 4.6)); if (r > .0011) this.arena.film.pour(d.x, d.z, V * .001, r * wide * 1.4);
    // a heavy drop throws a ring of small ones
    if (r > .0016 && We > 260 && !d.own2) for (let i = 0, n = 1 + Math.floor(3 * Math.random()); i < n; i++) { const a = Math.random() * 6.28, q = .35 + .7 * Math.random(); this.strands.put(d.x, .006, d.z, Math.cos(a) * q + d.vx * .15, .4 + .6 * Math.random(), Math.sin(a) * q + d.vz * .15, .05 + .25 * Math.random(), null, -1, 0, 1); } return true;
  }

  add(x, y, z, vx, vy, vz, r, k = 0, own = null) {
    if (this.much < 1 && k !== 1 && k !== 3 && Math.random() >= this.much) return;
    const d = this.d[this.head++ % this.N]; d.on = true; d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.r = r; d.k = k; d.t = 0; d.own = own; d.b = 0; d.wait = d.kd = 0;
    d.vt = k === 2 ? .35 + r * 200 : 6.4 * Math.sqrt(clamp(r, .0004, .0045) / .001); d.life = k === 2 ? .35 + Math.random() * .55 : 5; return d;
  }
  puff(x, y, z, s0, s1, a, T, kind, vx = 0, vy = 0, vz = 0) { Object.assign(this.p[this.ph++ % this.M], { x, y, z, s0, s1, a, T, t: 0, kind, vx, vy, vz, r: Math.random() }); }

  // a blow opens skin at p. d: where the fist was going, hv: how the struck part moves off. at(): follows the opening while it moves
  spray(p, d, k, own, hv = [0, 0, 0], at = null, o = {}) {
    if (this.much === 0) return; const low = this.low ? .65 : 1, S = this.strands, up = .02 + .22 * Math.random(), dir = [d[0], d[1] * .6 + up, d[2]], l = Math.hypot(...dir) || 1; for (let i = 0; i < 3; i++) dir[i] /= l; const q = [...p], t0 = { t: 0 }, hold = at || (() => q);
    S.jet({ at: hold, own, dir, n: Math.max(1, Math.round((o.n ?? 1 + 2.4 * k) * low * Math.min(1, .5 + .5 * this.much))), wide: o.wide ?? .42, v: o.v ?? .9 + 3.0 * k, T: o.T ?? .016 + .034 * k, r: (o.r ?? .00080 + .00110 * k), sticky: o.sticky });
    if (k > .3 && !o.dry && Math.random() < .75) S.jet({ at: hold, own, dir, n: 1, wide: .5, v: .8 + 2.2 * k, T: .05 + .04 * Math.random(), r: .00055 + .0004 * k, sticky: 5, curl: 1.3 });      // spit and blood: a string that will not break
    // the rest is knocked loose at once. It goes in a few lobes, not as a cone: many fine beads, a few heavy ones that do not get far
    const lobes = Array.from({ length: 2 + Math.round(4 * k) }, () => { const w = .55, q = [dir[0] + gauss() * w, dir[1] + gauss() * w * .8, dir[2] + gauss() * w], m = Math.hypot(...q) || 1; return { d: q.map(z => z / m), v: .45 + .8 * Math.random(), w: .08 + .24 * Math.random(), n: .3 + Math.random() }; }), sum = lobes.reduce((a, l) => a + l.n, 0);
    for (const l of lobes) for (let i = 0, n = Math.round((o.beads ?? 8 + 44 * k) * low * l.n / sum); i < n; i++) { const r = .00030 * Math.exp(Math.pow(Math.random(), 1.7) * 2.45), v = ((1.0 + 5.4 * k) * l.v * Math.pow(Math.random(), .55) + .25) * clamp(1.25 - 210 * r, .42, 1.2), w = l.w; this.bead(p[0] + gauss() * .014, p[1] + gauss() * .014, p[2] + gauss() * .014, (l.d[0] + gauss() * w) * v + hv[0] * .5, (l.d[1] + gauss() * w) * v + hv[1] * .5, (l.d[2] + gauss() * w) * v + hv[2] * .5, r, own); }
    for (let i = 0, n = Math.round((o.clots ?? 1 + 9 * k) * low * Math.random()); i < n; i++) { const l = lobes[i % lobes.length], v = (.5 + 2.0 * k * Math.random()) * l.v; this.bead(p[0] + gauss() * .012, p[1] + gauss() * .012, p[2] + gauss() * .012, (l.d[0] + gauss() * .3) * v + hv[0] * .5, (l.d[1] + gauss() * .3) * v + .3 * Math.random() + hv[1] * .5, (l.d[2] + gauss() * .3) * v + hv[2] * .5, .0017 + .0019 * Math.random(), own); }
    // a few come back at whoever did it
    for (let i = 0, n = Math.round(6 * k * low); i < n; i++) { const v = .6 + 1.8 * Math.random(); this.bead(p[0], p[1], p[2], (-dir[0] + gauss() * .9) * v, (.2 + gauss() * .7) * v, (-dir[2] + gauss() * .9) * v, .00022 + .0004 * Math.random(), own); }
    // and the finest, that air stops within a hand or two
    if (Math.random() < this.much) for (const l of lobes) { if (Math.random() > .35 + k) continue; const v = (3 + 9 * k) * (.6 + .6 * l.v); this.mist.put(p, l.d, (.10 + .34 * k) * (.6 + .7 * l.v), v, .9, .00022 + .00022 * k); }
    if (k > .45) this.puff(p[0] + d[0] * .05, p[1], p[2] + d[2] * .05, .05, .16 + .24 * k, .03 + .05 * k, .26, 0, dir[0] * 1.1, .12, dir[2] * 1.1);
  }
  // one drop of radius r
  bead(x, y, z, vx, vy, vz, r, own = null) { if (this.much < 1 && Math.random() >= this.much) return; this.strands.put(x, y, z, vx, vy, vz, 4.189 * r * r * r * 1e9, own); }
  // what clings to something fast and is flung from it: a, b two ends of the wet edge, va, vb how they move
  fling(p, v, amount, own) { const s = Math.hypot(...v); if (this.much === 0 || s < 3.2 || Math.random() > amount * (s - 2.6) * .30) return; const r = .0004 + .0010 * Math.random() * Math.random(); this.bead(p[0], p[1], p[2], v[0] * (.72 + .2 * Math.random()) + gauss() * .35, v[1] * (.72 + .2 * Math.random()) + gauss() * .35, v[2] * (.72 + .2 * Math.random()) + gauss() * .35, r, own); }

  sweat(p, d, k) { for (let i = 0, n = Math.round((8 + 34 * k) * (this.low ? .6 : 1)); i < n; i++) { const v = 1.2 + 5.2 * Math.random() * (.4 + k), w = .75; this.add(p[0] + gauss() * .05, p[1] + gauss() * .05, p[2] + gauss() * .05, (d[0] + gauss() * w) * v, (.30 + gauss() * w) * v, (d[2] + gauss() * w) * v, .0005 + .0011 * Math.random(), 1); } }
  tooth(p, d) { this.add(p[0], p[1] - .05, p[2], d[0] * 3 + gauss(), 1.6 + Math.random(), d[2] * 3 + gauss(), .0045, 3); }
  sand(x, z, k) { for (let i = 0; i < 1 + Math.round(5 * k); i++) this.puff(x + (Math.random() - .5) * .3 * k, .05 + .08 * k, z + (Math.random() - .5) * .3 * k, .10 + .1 * k, .32 + .75 * k, .10 + .20 * k, .55 + .7 * k, 1, (Math.random() - .5) * .9 * k, .12 + .25 * k, (Math.random() - .5) * .9 * k); }

  update(dt) {
    let n = 0; const A = this.A.array, V = this.V.array; this.hits = 0; this.mat.uniforms.shut.value = clamp(dt * .42, .0008, .0075); this.strands.shut = clamp(dt * .24, .0004, .0042); this.mist.update(dt, clamp(dt * .30, .0004, .005)); if (dt > 0) { const D = this.dd || (this.dd = {}); this.strands.update(dt, (i, x, y, z, vx, vy, vz, r) => { D.x = x; D.y = y; D.z = z; D.vx = vx; D.vy = vy; D.vz = vz; D.own = this.strands.own[i]; D.t = this.strands.t[i]; D.own2 = this.strands.k[i] === 1; return this.land(D, r); }); }
    for (const d of this.d) {
      if (!d.on) continue;
      if (d.wait > 0) { d.wait -= dt; continue; }
      d.t += dt; if ((d.life -= dt) <= 0) { d.on = false; continue; }
      if (!(d.k === 3 && d.b > 2)) {
        // air drag grows with speed and with smallness
        const sp = Math.hypot(d.vx, d.vy, d.vz), q = d.kd ? Math.exp(-d.kd * dt) : d.k === 2 ? 1 / (1 + sp / d.vt * dt * 26) : 1 / (1 + 9.8 * sp / (d.vt * d.vt) * dt);
        d.vx *= q; d.vy = d.vy * q - (d.k === 2 ? 1.2 : 9.8) * dt; d.vz *= q; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if ((d.k === 0 || d.k === 4) && this.land(d, d.r)) { d.on = false; continue; }
        if (d.y < .006) {
          if (d.k < 3) { d.on = false; continue; }
          d.y = .006; d.vy *= -.35; d.vx *= .5; d.vz *= .5; d.b++;
        }
      }
      if (d.k < 4) { const i = n++ * 4, mv = d.k === 3 ? 0 : 1, fade = d.k === 2 ? sat(d.life * 3) : 1; A[i] = d.x; A[i + 1] = d.y; A[i + 2] = d.z; A[i + 3] = d.r * (d.k === 0 ? 1.1 : 1) * (d.k === 2 ? 1 + d.t * 3 : 1) * (fade || .01); V[i] = d.vx * mv; V[i + 1] = d.vy * mv; V[i + 2] = d.vz * mv; V[i + 3] = d.k; }
    }
    this.g.instanceCount = n; this.A.needsUpdate = this.V.needsUpdate = true;
    let m = 0; const P = this.pa.array, Q = this.pb.array;
    for (const p of this.p) {
      if (p.t >= p.T) continue; p.t += dt; const u = Math.min(1, p.t / p.T), f = Math.exp(-2.6 * dt); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const i = m++ * 4; P[i] = p.x; P[i + 1] = p.y; P[i + 2] = p.z; P[i + 3] = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u)); Q[i] = u; Q[i + 1] = p.a * (1 - u) * (1 - u); Q[i + 2] = p.r; Q[i + 3] = p.kind;
    }
    this.pg.instanceCount = m; this.pa.needsUpdate = this.pb.needsUpdate = true;
  }
  clear() { this.strands.clear(); this.mist.clear(); for (const d of this.d) d.on = false; for (const p of this.p) p.t = p.T; }
}
function segDist(c, x, y, z) { const A = c.wa, B = c.wb, bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], t = sat(((x - A[0]) * bx + (y - A[1]) * by + (z - A[2]) * bz) / (bx * bx + by * by + bz * bz + 1e-7)); return Math.hypot(x - A[0] - bx * t, y - A[1] - by * t, z - A[2] - bz * t); }
