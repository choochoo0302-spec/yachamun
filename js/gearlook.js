// What is in the hand, or on it. A plain two-edged dagger with a cord-wrapped grip; four rings and a bar for the knuckles.
// Both are made in the rest pose of the man who has them and move with the bone of that hand, so whatever moves the bones (the bout, the replay) moves them too.
import * as THREE from 'three';
import { BLADE } from './knife.js';
import { add, sub, mul, mad, norm, cross, dot, len, lerp3, qmul, qrot, slerp, QI } from './math.js';
import { NOISE } from './look.js';

// m: 0 blade, 1 dark steel, 2 cord, 3 brass
class Shape {
  constructor() { this.p = []; this.i = []; this.m = []; this.s = []; }
  ring(pts, m, s) { const o = this.p.length / 3; pts.forEach((q, k) => { this.p.push(...q); this.m.push(m); this.s.push(...s(k)); }); return o; }
  join(a, b, n) { for (let k = 0; k < n; k++) { const l = (k + 1) % n; this.i.push(a + k, b + l, b + k, a + k, a + l, b + l); } }
  lid(pts, m, flip) { const o = this.ring(pts, m, () => [0, 0]), n = pts.length; for (let k = 1; k < n - 1; k++) flip ? this.i.push(o, o + k + 1, o + k) : this.i.push(o, o + k, o + k + 1); }
  // a round or oval thing along y. rows: [y, rx, rz, m]
  turn(rows, n) { let last = -1; const P = (y, a, b) => Array.from({ length: n }, (_, k) => { const t = k / n * Math.PI * 2; return [Math.sin(t) * a, y, Math.cos(t) * b]; }); for (const [y, a, b, m] of rows) { const o = this.ring(P(y, a, b), m, k => [y, k / n]); if (last >= 0) this.join(last, o, n); last = o; } const f = rows[0], l = rows.at(-1); this.lid(P(f[0], f[1], f[2]), f[3], true); this.lid(P(l[0], l[1], l[2]), l[3]); return this; }
  // the blade: rows [y, half width, half thickness]; eight-sided, so that the ground edges show
  leaf(rows) { let last = -1; const n = 8, P = ([y, w, t]) => [[0, w], [t * .60, w * .50], [t, 0], [t * .60, -w * .50], [0, -w], [-t * .60, -w * .50], [-t, 0], [-t * .60, w * .50]].map(([x, z]) => [x, y, z]), S = [1, .5, 0, .5, 1, .5, 0, .5]; for (const r of rows) { const o = this.ring(P(r), 0, k => [r[0], S[k]]); if (last >= 0) this.join(last, o, n); last = o; } this.lid(P(rows[0]), 0, true); return this; }
  // a tube whose cross-section is given at every station: [centre, x axis, y axis, half x, half y]
  tube(st, m, n = 8, shut = false) { let first = -1, last = -1; for (const [c, x, y, a, b] of st) { const pts = Array.from({ length: n }, (_, k) => { const t = k / n * Math.PI * 2, u = Math.sign(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), .7) * a, v = Math.sign(Math.sin(t)) * Math.pow(Math.abs(Math.sin(t)), .7) * b; return add(c, add(mul(x, u), mul(y, v))); }), o = this.ring(pts, m, k => [0, k / n]); if (last >= 0) this.join(last, o, n); else first = o; last = o; } if (shut) this.join(last, first, n); else { const L = q => Array.from({ length: n }, (_, k) => this.p.slice((q + k) * 3, (q + k) * 3 + 3)); this.lid(L(first), m, true); this.lid(L(last), m); } return this; }
  geo(place) {      // hard edges stay hard
    if (place) for (let i = 0; i < this.p.length; i += 3) { const q = place([this.p[i], this.p[i + 1], this.p[i + 2]]); this.p[i] = q[0]; this.p[i + 1] = q[1]; this.p[i + 2] = q[2]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('m', new THREE.Float32BufferAttribute(this.m, 1)); g.setAttribute('s', new THREE.Float32BufferAttribute(this.s, 2)); g.setIndex(this.i); const o = g.toNonIndexed(), P = o.attributes.position.array, N = new Float32Array(P.length), key = i => Math.round(P[i] * 2e4) + ',' + Math.round(P[i + 1] * 2e4) + ',' + Math.round(P[i + 2] * 2e4), at = new Map(), F = [];
    for (let t = 0; t < P.length; t += 9) { const c = cross([P[t + 3] - P[t], P[t + 4] - P[t + 1], P[t + 5] - P[t + 2]], [P[t + 6] - P[t], P[t + 7] - P[t + 1], P[t + 8] - P[t + 2]]), l = Math.hypot(...c) || 1e-12; F.push([c[0] / l, c[1] / l, c[2] / l, l]); for (let k = 0; k < 9; k += 3) { const q = key(t + k); (at.get(q) || at.set(q, []).get(q)).push(t / 9); } }
    for (let t = 0; t < P.length; t += 9) for (let k = 0; k < 9; k += 3) { const f = F[t / 9]; let x = f[0] * 1e-9, y = f[1] * 1e-9, z = f[2] * 1e-9; for (const q of at.get(key(t + k))) { const h = F[q]; if (h[0] * f[0] + h[1] * f[1] + h[2] * f[2] > .74) { x += h[0] * h[3]; y += h[1] * h[3]; z += h[2] * h[3]; } } const l = Math.hypot(x, y, z) || 1; N[t + k] = x / l; N[t + k + 1] = y / l; N[t + k + 2] = z / l; }
    o.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.dispose(); return o;
  }
}

// along: y 0 where the blade leaves the guard, up to its point; across the edge: z; the flat: x
function dagger(K, body) {
  const s = new Shape(), row = []; for (let y = -.1030; y <= -.0085; y += .0063) row.push([y, .0092 + .0012 * Math.sin((y + .10) * 34), .0122 + .0014 * Math.sin((y + .10) * 34), 2]);
  s.turn(row, 14); s.turn([[-.1165, .0062, .0088, 1], [-.1155, .0088, .0118, 1], [-.1070, .0100, .0132, 1], [-.1035, .0096, .0124, 1]], 14); s.turn([[-.0088, .0100, .0128, 1], [-.0070, .0104, .0134, 1], [-.0050, .0100, .0130, 1]], 14);
  { const st = []; for (const [z, a, b] of [[-.0340, .0030, .0022], [-.0325, .0048, .0030], [-.022, .0058, .0034], [-.010, .0088, .0036], [.010, .0088, .0036], [.022, .0058, .0034], [.0325, .0048, .0030], [.0340, .0030, .0022]]) st.push([[0, -.0022, z], [1, 0, 0], [0, 1, 0], a, b]); s.tube(st, 1, 10); }
  s.leaf([[.0005, .0126, .0030], [.030, .0130, .0030], [.075, .0132, .0028], [.115, .0126, .0025], [.145, .0106, .0021], [.165, .0076, .0016], [.180, .0040, .0010], [BLADE - .001, .0008, .0004], [BLADE, .0001, .0001]]);
  const c = body.c, o = add(c, K.o0), u = K.u0, e = K.e0, n = norm(cross(u, e)); return s.geo(p => mad(mad(mad(o, u, p[1]), e, p[2]), n, p[0]));
}

// the rings sit on the first joints of the closed fingers, the bar in front of them
function knuckles(rig, S) {
  const s = new Shape(), J = rig.at, r = rig.rest[S], k = rig.s, ac = norm(sub(J('f21' + S), J('f51' + S))), L = []; for (let f = 1; f < 5; f++) { let pq = QI, pp = J('hand' + S), pj = pp; const P = []; for (let i = 0; i < 3; i++) { const g = r.fingers[f * 3 + i], j = rig.J[g.bone]; pp = add(pp, qrot(pq, sub(j, pj))); pq = qmul(pq, slerp(QI, g.q, 1)); pj = j; P.push(pp); } const d = norm(sub(P[1], P[0])); let out = norm(cross(d, ac)); if (dot(out, r.k0) + dot(out, r.n0) < 0) out = mul(out, -1); const x = norm(cross(out, d)); L.push({ c: lerp3(P[0], P[1], .52), d, out, x: dot(x, ac) < 0 ? mul(x, -1) : x }); }
  const R = .0112 * k, D = norm(L.reduce((a, q) => add(a, q.d), [0, 0, 0]));
  for (const q of L) { const st = []; for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2, n = add(mul(q.x, Math.cos(t)), mul(q.out, Math.sin(t))); st.push([mad(q.c, n, R + .0024), n, q.d, .0026, .0056]); } s.tube(st, 3, 8, true); }
  // the bar: over each finger it stands out a little
  const st = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * 3, a = Math.min(2, Math.floor(t)), u = t - a, p = L[a], q = L[a + 1], w = u * u * (3 - 2 * u), c = lerp3(p.c, q.c, w), o = norm(lerp3(p.out, q.out, w)), hump = .5 + .5 * Math.cos(u * Math.PI * 2); st.push([mad(c, o, R + .0052 + .0022 * hump), o, D, .0030 + .0014 * hump, .0058 + .0006 * hump]); }
  s.tube([[mad(st[0][0], ac, .010), st[0][1], D, .0022, .0044], ...st, [mad(st[24][0], ac, -.010), st[24][1], D, .0022, .0044]], 3, 10); return s.geo();
}

function material(env, dark) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, envMap: env || null, envMapIntensity: 1.2 }); m.u = { uWet: { value: 0 }, uAge: { value: 0 }, uSeed: { value: Math.random() * 40 }, uO: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3(0, 1, 0) }, uGore: { value: 0 }, uDark: { value: dark ? 1 : 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float m;attribute vec2 s;varying float vM;varying vec2 vS;varying vec3 vP,vWn;').replace('#include <begin_vertex>', 'vec3 transformed=position;vM=m;vS=s;vP=position;vWn=mat3(modelMatrix)*normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uWet,uAge,uSeed,uGore,uDark;uniform vec3 uO,uU;varying float vM;varying vec2 vS;varying vec3 vP,vWn;float gR,gM,gH;${NOISE}`)
      .replace('#include <map_fragment>', `vec3 q=(vP-uO)+uSeed;vec3 base;float y=dot(vP-uO,uU),fine=n3(q*900.),mid=n3(q*90.),big=n3(q*22.);gM=.9;gH=0.;
if(vM<.5){float ed=vS.y,gr=smoothstep(.47,.54,ed),fw=clamp(1.4-fwidth(y)*700.,0.,1.),ln=mix(.5,n3(vec3(y*1500.,ed*3.,uSeed)),fw),st=n3(vec3(y*36.,ed*5.,uSeed+4.));base=mix(vec3(.235,.245,.26),vec3(.70,.71,.73),gr)*(.86+.20*ln)*(.90+.18*st);gR=mix(.34,.17,gr)+.10*(st-.5)+.06*(ln-.5);float fu=smoothstep(.20,.12,ed)*smoothstep(.006,.014,y)*smoothstep(.122,.100,y);base*=1.-.50*fu;gR+=.10*fu;}
else if(vM<1.5){base=mix(vec3(.045,.047,.052),vec3(.26,.26,.27),smoothstep(.62,.84,mid+.2*fine));gR=.46+.2*(mid-.5);}
else if(vM<2.5){float a=vS.y*6.2832,tp=fract(y*150.+vS.y),t2=fract(y*150.-vS.y);float c=max(smoothstep(0.,.3,tp)*smoothstep(1.,.7,tp),smoothstep(0.,.3,t2)*smoothstep(1.,.7,t2));base=vec3(.020,.019,.018)*(.6+.9*c)*(1.+.9*fine);gR=.82;gM=0.;gH=2.2*c;}
else{float w=smoothstep(.55,.80,mid+.25*fine);base=mix(mix(vec3(.46,.29,.095),vec3(.78,.56,.24),w),mix(vec3(.060,.062,.068),vec3(.33,.33,.34),w),uDark);gR=mix(.40,.22,w)+.14*(big-.5);base*=.80+.35*big;gH=.5*fine;}
// blood: as far as it went in, broken up, thicker underneath; on the grip and the rings what the hand was in
float low=clamp(.5-.5*vWn.y,0.,1.),bn=n3(q*vec3(70.))*.55+n3(q*190.)*.3+n3(q*430.)*.15,d=${BLADE.toFixed(3)}-y,on=step(.004,uWet),fr=uWet+.026*(bn-.5);float film=vM<.5?smoothstep(fr+.010,fr-.018,d)*smoothstep(.18,.42,bn+.26*low+.10)*on:0.;
film=max(film,smoothstep(1.02-uGore*.62,1.10-uGore*.62,bn+.22*low+.2*big));
float dry=smoothstep(8.,40.,uAge);base=mix(base,mix(vec3(.098,.0034,.0028),vec3(.030,.0013,.0011),smoothstep(.25,.85,bn+.35*low)+.3*dry),film*.95);gR=mix(gR,mix(.16,.46,dry),film);gM*=1.-film;gH=mix(gH,.8*smoothstep(.2,.8,bn),film);diffuseColor.rgb=base;`)
      .replace('#include <aomap_fragment>', '{vec3 e=reflectedLight.indirectSpecular,l=reflectedLight.directSpecular;reflectedLight.indirectSpecular=e/(1.+.95*max(e.r,max(e.g,e.b)));reflectedLight.directSpecular=l/(1.+.40*max(l.r,max(l.g,l.b)));}').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.08,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', `{float h=gH*.0007;vec2 dh=vec2(dFdx(h),dFdy(h));vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2);normal=normalize(abs(dt)*normal-gr*smoothstep(3.2,.9,length(vViewPosition))+normal*1e-7);}`);
  }; m.customProgramCacheKey = () => 'gear'; return m;
}

export class GearLook {
  // kind: 'dagger' (in hand S) or 'knuckle' (on both)
  constructor(f, kind, env, scene, dark) {
    this.f = f; this.kind = kind; this.scene = scene; this.mat = material(env, dark); this.meshes = []; const rig = f.rig;
    for (const S of kind === 'dagger' ? [f.knife.S] : ['L', 'R']) { const g = kind === 'dagger' ? dagger(f.knife, rig.b['hand' + S]) : knuckles(rig, S), m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData.i = rig.B['hand' + S] * 16; scene.add(m); this.meshes.push(m); }
    if (kind === 'dagger') { const K = f.knife, o = add(rig.b['hand' + K.S].c, K.o0); this.mat.u.uO.value.set(...o); this.mat.u.uU.value.set(...K.u0); }
  }
  draw(dt, env) {
    if (env && this.mat.envMap !== env) { this.mat.envMap = env; this.mat.needsUpdate = true; } const u = this.mat.u, f = this.f, K = f.knife;
    if (this.loose) { this.tumble(dt); this.lie(); } else if (this.j && (this.j.t += dt) < this.j.T) { const j = this.j, q = j.t / j.T, k = q * q * (3 - 2 * q), u = norm(lerp3(j.u, K.dir(), k)), e = lerp3(j.e, K.edge(), k); this.lie({ g: lerp3(j.g, K.along(0), k), u, e: norm(mad(e, u, -dot(e, u))) }); } else for (const m of this.meshes) { m.matrix.fromArray(f.rig.mats, m.userData.i); m.matrixWorldNeedsUpdate = true; }
    if (K && this.kind === 'dagger') { u.uWet.value += (K.wet - u.uWet.value) * Math.min(1, dt * 18); u.uAge.value = K.wetT; u.uGore.value = Math.min(.55, K.wet * 2.2); } else u.uGore.value += ((f.ironWet || 0) - u.uGore.value) * Math.min(1, dt * 10);
  }
  // it leaves the hand: a rod with two ends that falls, knocks on the floor and lies there on its flat
  fall(onto) {
    const K = this.f.knife, b = K.body, end = d => { const p = K.along(d), v = b.velAt(p[0], p[1], p[2], [0, 0, 0]), l = Math.hypot(...v), k = l > 4 ? 4 / l : 1; return { p, v: [v[0] * k + (Math.random() - .5) * .8, v[1] * k + .5, v[2] * k + (Math.random() - .5) * .8] }; }; this.loose = { a: end(-.11), b: end(K.len), e: K.edge(), t: 0, hit: 0, onto, u: K.dir(), g: K.along(0) };
  }
  tumble(dt) {
    const L = this.loose, K = this.f.knife, n = Math.max(1, Math.ceil(dt / .009)), h = dt / n, D = .11 + K.len; if (dt <= 0) return; L.t += dt; if (!L.still) for (let i = 0; i < n; i++) {
      for (const q of [L.a, L.b]) { q.v[1] -= 9.8 * h; for (let c = 0; c < 3; c++) q.p[c] += q.v[c] * h; if (q.p[1] < .006) { q.p[1] = .006; if (q.v[1] < -.5) { L.onto && L.onto(Math.min(1, -q.v[1] / 4)); } q.v[1] *= q.v[1] < -.4 ? -.32 : 0; q.v[0] *= 1 - 5 * h - .10; q.v[2] *= 1 - 5 * h - .10; } }
      const d = sub(L.b.p, L.a.p), l = len(d) || 1e-6, u = mul(d, 1 / l), x = (l - D) / 2; for (let c = 0; c < 3; c++) { L.a.p[c] += u[c] * x; L.b.p[c] -= u[c] * x; } const w = dot(sub(L.b.v, L.a.v), u) / 2; for (let c = 0; c < 3; c++) { L.a.v[c] += u[c] * w; L.b.v[c] -= u[c] * w; }
    }
    L.u = norm(sub(L.b.p, L.a.p)); const low = L.a.p[1] < .02 && L.b.p[1] < .02, k = low ? Math.min(1, dt * 14) : 0; L.e = [L.e[0], L.e[1] * (1 - k), L.e[2]]; L.e = norm(mad(L.e, L.u, -dot(L.e, L.u))); if (low && Math.hypot(...L.a.v) + Math.hypot(...L.b.v) < .05) L.still = true; L.g = mad(L.a.p, L.u, .11);
  }
  // from the floor into the hand
  join(T) { const L = this.loose; this.loose = null; if (L) this.j = { t: 0, T, g: L.g, u: L.u, e: L.e }; }
  lie(L = this.loose) {      // the resting frame of the hand, turned so that the blade is where it lies
    const K = this.f.knife, m = this.meshes[0], o = add(this.f.rig.b['hand' + K.S].c, K.o0), n = cross(L.u, L.e), n0 = cross(K.u0, K.e0), R = [0, 1, 2].map(i => [0, 1, 2].map(j => L.u[i] * K.u0[j] + L.e[i] * K.e0[j] + n[i] * n0[j])), g = L.g, t = [0, 1, 2].map(i => g[i] - R[i][0] * o[0] - R[i][1] * o[1] - R[i][2] * o[2]); m.matrix.set(R[0][0], R[0][1], R[0][2], t[0], R[1][0], R[1][1], R[1][2], t[1], R[2][0], R[2][1], R[2][2], t[2], 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true;
  }
  dispose() { for (const m of this.meshes) { this.scene.remove(m); m.geometry.dispose(); } this.mat.dispose(); }
}
