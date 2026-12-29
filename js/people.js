// The people who fight: real faces and clothes on a mesh that is rounded off here, skin that takes light, sweat, bruises and blood.
// Bodies, faces and pictures: Microsoft Rocketbox avatar library (MIT licence, see licence.txt).
import * as THREE from 'three';
import { at, load } from './unpack.js';
import { bytes, sat, clamp, ease } from './math.js';
import { skeletonFor, skinned, coarse, shapes } from './flesh.js';
import { apart } from './physics.js';
import { Hair, Stubble, HAIRED, CROPPED } from './hair.js';
import { Wear, HANG, HANG_IN, LEG, LEG_IN, LEG_POS, LEG_NOR, LEG_DEEP, deep } from './wear.js';

const V3 = THREE.Vector3, V4 = THREE.Vector4, N3 = [0, 0, 0];
export const LOOKS = ['blinkL', 'blinkR', 'pain', 'snarl', 'gasp', 'slack', 'smirk', 'jawside'];

// ------------------------------------------------------------------ shape
export function unpack(d) {
  if (d.ready) return d.ready;
  const p = bytes(Int16Array, d.pos), P = new Float32Array(p.length); for (let i = 0; i < p.length; i++) P[i] = p[i] / 25000 + (i % 3 === 1 ? 1 : 0);
  const n = bytes(Int8Array, d.nor), N = new Float32Array(n.length); for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) N[i + k] = n[i + k] / l; }
  return d.ready = { P, N, uv: bytes(Uint16Array, d.uv), weld: bytes(Uint16Array, d.weld), tri: bytes(Uint16Array, d.tri), si: bytes(Uint8Array, d.si), sw: bytes(Uint8Array, d.sw), ao: bytes(Uint8Array, d.ao), tag: bytes(Uint8Array, d.tag), sink: d.sink ? bytes(Int8Array, d.sink) : null, nv: d.nv, nt: d.nt, faces: LOOKS.map(k => [d.faces[k][0] / 127, bytes(Int8Array, d.faces[k][1])]) };
}

// Every triangle becomes four, and the new corners are lifted onto the round form its neighbours' normals ask for. kind: 0 body, 1 head, 2 hair and lashes
export function rounded(d, kind) {
  const R = unpack(d), v0 = kind > 1 ? R.nv[0] + R.nv[1] : kind ? R.nv[0] : 0, n = R.nv[kind], t0 = (kind > 1 ? R.nt[0] + R.nt[1] : kind ? R.nt[0] : 0) * 3, nt = (kind || d.seen === undefined ? R.nt[kind] : d.seen) * 3, { P, N, weld } = R;
  if (!R.wn) { let m = 0; for (const w of weld) m = Math.max(m, w); const W = R.wn = new Float32Array((m + 1) * 3); for (let i = 0; i < weld.length; i++) for (let k = 0; k < 3; k++) W[weld[i] * 3 + k] += N[i * 3 + k]; for (let i = 0; i < W.length; i += 3) { const l = Math.hypot(W[i], W[i + 1], W[i + 2]) || 1; W[i] /= l; W[i + 1] /= l; W[i + 2] /= l; } }
  const W = R.wn, seen = new Map(), ea = [], eb = [], idx = [], mid = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = seen.get(k); if (i === undefined) { i = n + ea.length; seen.set(k, i); ea.push(Math.min(a, b)); eb.push(Math.max(a, b)); } return i; };
  for (let t = t0; t < t0 + nt; t += 3) { const a = R.tri[t] - v0, b = R.tri[t + 1] - v0, c = R.tri[t + 2] - v0, x = mid(a, b), y = mid(b, c), z = mid(c, a); idx.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  const m = n + ea.length, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), uv = new Float32Array(m * 2), si = new Uint8Array(m * 4), sw = new Uint8Array(m * 4), aux = new Uint8Array(m * 4);
  pos.set(P.subarray(v0 * 3, (v0 + n) * 3)); if (!kind && R.sink) for (let i = 0; i < R.sink.length; i++) pos[i] += R.sink[i] / 3333; nor.set(N.subarray(v0 * 3, (v0 + n) * 3)); for (let i = 0; i < n * 2; i++) uv[i] = R.uv[v0 * 2 + i] / 65535; si.set(R.si.subarray(v0 * 4, (v0 + n) * 4)); sw.set(R.sw.subarray(v0 * 4, (v0 + n) * 4)); for (let i = 0; i < n; i++) { aux[i * 4] = R.ao[v0 + i]; aux[i * 4 + 1] = R.tag[v0 + i] * 80; }
  const acc = new Map();
  for (let e = 0; e < ea.length; e++) {
    const a = ea[e], b = eb[e], i = n + e, A = a * 3, B = b * 3, I = i * 3, wa = weld[v0 + a] * 3, wb = weld[v0 + b] * 3, d0 = pos[B] - pos[A], d1 = pos[B + 1] - pos[A + 1], d2 = pos[B + 2] - pos[A + 2], L = Math.hypot(d0, d1, d2), ka = d0 * W[wa] + d1 * W[wa + 1] + d2 * W[wa + 2], kb = -(d0 * W[wb] + d1 * W[wb + 1] + d2 * W[wb + 2]), nn = W[wa] * W[wb] + W[wa + 1] * W[wb + 1] + W[wa + 2] * W[wb + 2];
    let o0 = -(ka * W[wa] + kb * W[wb]) / 8, o1 = -(ka * W[wa + 1] + kb * W[wb + 1]) / 8, o2 = -(ka * W[wa + 2] + kb * W[wb + 2]) / 8, l = Math.hypot(o0, o1, o2), g = sat((nn - .05) / .5) * Math.min(1, .11 * L / (l || 1));      // a crease stays a crease
    pos[I] = (pos[A] + pos[B]) / 2 + o0 * g; pos[I + 1] = (pos[A + 1] + pos[B + 1]) / 2 + o1 * g; pos[I + 2] = (pos[A + 2] + pos[B + 2]) / 2 + o2 * g;
    const x = nor[A] + nor[B], y = nor[A + 1] + nor[B + 1], z = nor[A + 2] + nor[B + 2], q = Math.hypot(x, y, z) || 1; nor[I] = x / q; nor[I + 1] = y / q; nor[I + 2] = z / q;
    uv[i * 2] = (uv[a * 2] + uv[b * 2]) / 2; uv[i * 2 + 1] = (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2; aux[i * 4] = (aux[a * 4] + aux[b * 4]) / 2; aux[i * 4 + 1] = Math.max(aux[a * 4 + 1], aux[b * 4 + 1]);
    acc.clear(); for (const s of [a, b]) for (let k = 0; k < 4; k++) { const w = sw[s * 4 + k]; if (w) acc.set(si[s * 4 + k], (acc.get(si[s * 4 + k]) || 0) + w); }
    const top = [...acc].sort((p, r) => r[1] - p[1]).slice(0, 4), sum = top.reduce((s, p) => s + p[1], 0); let left = 255; for (let k = top.length - 1; k >= 0; k--) { const w = k ? Math.round(top[k][1] / sum * 255) : left; left -= w; si[i * 4 + k] = top[k][0]; sw[i * 4 + k] = w; }
  }
  if (!kind && d.names_) { const own = d.names_.map(b => /^(uarm|clav)/.test(b) ? 1 : /^farm/.test(b) ? .55 : /^(chest|spine2)/.test(b) ? 2 : /^(thigh|shin)/.test(b) ? 3 : 0); for (let i = 0; i < m; i++) { let a = 0, c = 0; for (let k = 0; k < 4; k++) { const o = own[si[i * 4 + k]], w = sw[i * 4 + k] / 255; if (o === 2) c += w; else if (o === 3) c += w * .55; else a += w * o; } aux[i * 4 + 2] = a * 255; aux[i * 4 + 3] = c * 255; } }      // how much of each point is arm, how much trunk and leg
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 4, true)); if (!kind && d.names_) g.setAttribute('fo', new THREE.BufferAttribute(lie(d, m, pos, si, sw), 3)); g.setIndex(new THREE.BufferAttribute(m > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1));
  if (kind) {      // faces he can pull, with the light following the new folds
    const f0 = v0 - R.nv[0], mp = [], mn = [], wl = new Int32Array(m), W0 = weld, key = new Map(); for (let i = 0; i < m; i++) { const k = i < n ? 'v' + W0[v0 + i] : (() => { const p = W0[v0 + ea[i - n]], r = W0[v0 + eb[i - n]]; return p < r ? p + '_' + r : r + '_' + p; })(); let j = key.get(k); if (j === undefined) key.set(k, j = key.size); wl[i] = j; }
    const face = Q => { const o = new Float32Array(key.size * 3); for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, x1 = Q[b] - Q[a], y1 = Q[b + 1] - Q[a + 1], z1 = Q[b + 2] - Q[a + 2], x2 = Q[c] - Q[a], y2 = Q[c + 1] - Q[a + 1], z2 = Q[c + 2] - Q[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (let k = 0; k < 3; k++) { const j = wl[idx[t + k]] * 3; o[j] += x; o[j + 1] += y; o[j + 2] += z; } } for (let i = 0; i < o.length; i += 3) { const l = Math.hypot(o[i], o[i + 1], o[i + 2]) || 1; o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; } return o; }, base = face(pos);
    const ey = d.eyeC[0][1], ez = d.eyeC[0][2], hs = d.height / 1.78, ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, quiet = (yy, z) => (1 - ramp(ey + .032 * hs, ey + .068 * hs, yy)) * ramp(ez - .115 * hs, ez - .060 * hs, z);      // a face moves, the scalp and the back of the head do not
    for (const [s, D] of R.faces) {
      const q = new Float32Array(m * 3), at = f0 * 3; for (let i = 0; i < n * 3; i++) q[i] = D[at + i] * s; for (let e = 0; e < ea.length; e++) for (let k = 0; k < 3; k++) q[(n + e) * 3 + k] = (q[ea[e] * 3 + k] + q[eb[e] * 3 + k]) / 2;
      for (let i = 0; i < m; i++) { const w = quiet(pos[i * 3 + 1], pos[i * 3 + 2]); if (w < 1) for (let k = 0; k < 3; k++) q[i * 3 + k] *= w; }
      const Q = new Float32Array(m * 3); for (let i = 0; i < Q.length; i++) Q[i] = pos[i] + q[i]; const f = face(Q), h = new Float32Array(m * 3); for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) h[i * 3 + k] = f[wl[i] * 3 + k] - base[wl[i] * 3 + k];
      mp.push(new THREE.BufferAttribute(q, 3)); mn.push(new THREE.BufferAttribute(h, 3));
    }
    g.morphAttributes.position = mp; g.morphAttributes.normal = mn; g.morphTargetsRelative = true; shapes(g);
  }
  return g;
}

// Cloth folds across the way it is pushed together. For every point of the body: how far along its limb it lies (from the elbow, the knee, the waist),
// how far across, and which limb it is: 0 trunk, 1 2 arms, 3 4 legs
function lie(d, m, pos, si, sw) {
  const J = n => d.J[d.names_.indexOf(n)], kind = d.names_.map(b => /^(uarm|farm|hand|f\d)/.test(b) ? (b.endsWith('L') ? 1 : 2) : /^(thigh|shin|foot|toes)/.test(b) ? (b.endsWith('L') ? 3 : 4) : 0), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const limb = [['uarmL', 'farmL', 'handL'], ['uarmR', 'farmR', 'handR'], ['thighL', 'shinL', 'footL'], ['thighR', 'shinR', 'footR']].map(([a, b, c]) => { const M = J(b), u = unit(sub(M, J(a))), w = unit(sub(J(c), M)), e = unit(cross(u, [0, 0, 1])); return { M, u, w, e, f: cross(e, u) }; }), o = new Float32Array(m * 3), W = new Float32Array(5), waist = J('spine1')[1];
  for (let i = 0; i < m; i++) {
    W.fill(0); for (let k = 0; k < 4; k++) W[kind[si[i * 4 + k]]] += sw[i * 4 + k]; let b = 0; for (let k = 1; k < 5; k++) if (W[k] > W[b]) b = k; const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    if (!b) { o[i * 3] = p[0] + .7 * p[2]; o[i * 3 + 1] = p[1] - waist; } else { const L = limb[b - 1], q = sub(p, L.M), a = dot(q, L.u); o[i * 3] = dot(q, L.e) + .7 * dot(q, L.f); o[i * 3 + 1] = a < 0 ? a : dot(q, L.w); } o[i * 3 + 2] = b;
  } return o;
}

// ------------------------------------------------------------------ pictures
const L = new THREE.TextureLoader();
const pic = (url, srgb) => new Promise((ok, no) => { const done = t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; ok(t); }; L.load(url, done, undefined, () => fetch(url).then(r => r.blob()).then(b => L.load(URL.createObjectURL(b), done, undefined, no), no)); });
let strandsPic = null;      // one picture of thin locks serves every head
export async function loadPerson(key, few, onStep) {
  const tick = v => { onStep && onStep(); return v; }, get = (n, s) => pic(at(`p_${key}_${n}`), s).then(tick);
  const [data, head, body, hn, bn, card] = await Promise.all([load(`p_${key}`).then(tick), get(few ? 'h1.webp' : 'h.webp', true), get(few ? 'b1.webp' : 'b.webp', true), get('hn.jpg'), get('bn.jpg'), get('o.webp', true)]);
  const grown = HAIRED.has(key) ? await Promise.all([load(`h_${key}`), strandsPic || (strandsPic = pic(at('strands.webp'), false))]) : null;
  return { key, data, T: { head, body, hn, bn, card }, grown };
}
export const PERSON_FILES = 6;

// ------------------------------------------------------------------ light on skin and cloth
const softLight = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/,
  `float ndl = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( ndl );
	vec3 irradiance = mix( vec3( dotNL ), smoothstep( mix(vec3(-.30),vec3(-.17,-.085,-.06),gSkin), vec3(1.05), vec3(ndl) ), mix(.40,.75,gSkin) ) * directLight.color;`)
  .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX', 'reflectedLight.directSpecular += dotNL * directLight.color * BRDF_GGX');
// what stands close by takes light away: worked out at the corners, the picture between them is smooth enough
const NEAR = `#include <aomap_fragment>
 {float vo=vAo*vOc;reflectedLight.indirectDiffuse*=vo;reflectedLight.indirectSpecular*=vo*vo;reflectedLight.directDiffuse*=mix(1.,vAo,.45)*mix(1.,vOc,.62);reflectedLight.directSpecular*=mix(1.,vAo,.6)*mix(1.,vOc,.75);}`;
const NEAR_V = `vWq=transformed;vOc=1.;{vec3 wn=normalize(objectNormal);for(int i=0;i<9;i++){float R=uOa[i].w;if(R<=0.)continue;vec3 a=uOa[i].xyz,ab=uOb[i].xyz-a,d=a+ab*clamp(dot(vWq-a,ab)/max(dot(ab,ab),1e-6),0.,1.)-vWq;float l=max(length(d),1e-4);if(l>R*5.)continue;vOc*=1.-clamp(dot(wn,d)/l*.85+.15,0.,1.)*min(1.,R*R/(l*l))*smoothstep(R*1.06,R*1.55,l)*.80;}}`;
// flesh gives way where a fist sinks in
const PRESS = `#include <skinning_vertex>
for(int i=0;i<2;i++){float R=uPd[i].w+.003;if(uPd[i].w>0.){vec3 n=uPd[i].xyz,ab=uPb[i]-uPa[i],d=transformed-uPa[i];d-=ab*clamp(dot(d,ab)/max(dot(ab,ab),1e-6),0.,1.);float a=dot(d,n);vec3 l=d-n*a;float q=length(l);
if(q<R*2.4&&a>-R*2.6){float tp=q<R*.92?sqrt(R*R-q*q):R*.392-(q-R*.92)*2.3,x=tp-a;transformed+=n*(.5*(x+sqrt(x*x+.00004))*(1.-smoothstep(R*1.2,R*2.4,q)));
float g=-min(q/max(sqrt(max(R*R-q*q,1e-6)),R*.3),2.)*smoothstep(-.004,.006,x);vNormal=normalize(vNormal+(viewMatrix*vec4(l/max(q,1e-4)*g,0.)).xyz);}}}`;
const MOVE_IN = `uniform vec4 uOa[9],uOb[9];varying float vOc;uniform vec3 uPa[2],uPb[2];uniform vec4 uPd[2];uniform vec3 uHp[2];uniform vec4 uHd[2];uniform float uFP,uNeck,uNeckZ;uniform vec3 uEye[2];uniform vec2 uGaze,uBulk;uniform vec4 uSw[5];attribute vec4 aux;varying float vAo,vTag,vSw;varying vec3 vRest,vWq;
vec3 turned(vec3 v){float c=cos(uGaze.y),s=sin(uGaze.y);v=vec3(v.x,v.y*c+v.z*s,v.z*c-v.y*s);c=cos(uGaze.x);s=sin(uGaze.x);return vec3(v.x*c+v.z*s,v.y,v.z*c-v.x*s);}`;
// the eye turns in its socket; blows run through the flesh as a wave; from his own eyes the neck is folded shut at its base
const MOVE = `vAo=aux.x;vSw=0.;for(int i=0;i<5;i++){if(uSw[i].w<=0.)continue;vec3 q=position-uSw[i].xyz;float g=exp(-dot(q,q)/.00052);transformed+=normal*uSw[i].w*g;vSw+=g*uSw[i].w*110.;}
vTag=floor(aux.y*3.1875+.5);vRest=position;if(vTag>.5&&vTag<2.5){vec3 e=uEye[int(vTag)-1];transformed=e+turned(transformed-e);}
for(int i=0;i<2;i++){float t=uHd[i].w;if(t<.5){float r=distance(position,uHp[i]),r2=r*r;transformed+=uHd[i].xyz*(exp(-r2/.0024)*exp(-t*20.)+.60*sin(6.283*(t*10.5-r*12.))*exp(-t*8.5-r2/.0085)*smoothstep(0.,.03,t));}}`;
const FOLD = `vFo=vec4(fo.xy,0.,0.);{int k=int(fo.z+.5);float n=exp(-fo.y*fo.y/.0072),y=fo.y;if(k==0){float w=smoothstep(-.10,.0,y)*smoothstep(.40,.16,y);vFo.z=uFa.x*w+uFa.z*(.45+.55*smoothstep(.12,.34,y));vFo.w=uFa.y*smoothstep(-.06,.06,y)*smoothstep(.46,.26,y);vFo.xy/=.40;}else{float b=k==1?uFb.x:k==2?uFb.y:k==3?uFb.z:uFb.w;vFo.z=b*n+uFa.z*(k<3?.55:.40);vFo.xy=vFo.xy/(k<3?.21:.27)+float(k)*vec2(.37,.21);}}
`;
const vertex = (s, U, fold, worn) => {
  Object.assign(s.uniforms, { uPa: U.pa, uPb: U.pb, uPd: U.pd, uHp: U.hp, uHd: U.hd, uFP: U.fp, uNeck: U.neck, uNeckZ: U.neckz, uEye: U.eye, uGaze: U.gaze, uSw: U.sw, uBulk: U.bulk, uOa: U.oa, uOb: U.ob });
  if (worn === 'legs') { s.uniforms.uCuff = U.cuff; s.uniforms.uLegR = U.legR; s.uniforms.uWaist = U.waist; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + LEG_IN(U.legR.value.length)).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + LEG).replace('#include <morphnormal_vertex>', LEG_NOR); }
  else if (worn) { s.uniforms.uSway = U.sway; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HANG_IN).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + HANG); }
  else if (!fold) { Object.assign(s.uniforms, { uFa: U.fa, uFb: U.fb }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fo;attribute float under;uniform vec4 uFa,uFb;varying vec4 vFo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FOLD); }
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MOVE_IN).replace('#include <skinning_vertex>', PRESS).replace('#include <project_vertex>', '#include <project_vertex>\n' + (worn === 'legs' ? LEG_DEEP : worn || fold ? '' : deep('under', '.055')) + NEAR_V)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n{float k=floor(aux.y*3.1875+.5);if(k>.5&&k<2.5)objectNormal=turned(objectNormal);}${fold ? 'float fpk=uFP>.5&&abs(position.x)<.14?smoothstep(uNeck-.040,uNeck+.030,position.y):0.;objectNormal=normalize(mix(objectNormal,vec3(0.,.9,.35),fpk));' : ''}`)
    .replace('#include <morphtarget_vertex>', (worn === 'legs' ? LEG_POS : '#include <morphtarget_vertex>') + '\n' + MOVE + (fold ? 'transformed=mix(transformed,vec3(0.,uNeck-.012,uNeckZ),fpk);' : 'transformed+=normal*(aux.z*uBulk.x*.0120+aux.w*uBulk.y*.0110);'));
};
const FRAG_IN = `varying vec3 vWq,vRest;varying float vAo,vTag,vSw,vOc;uniform sampler2D tBlood,tDet,tCloth,tNz;uniform float uWet,uSoak,uPale;uniform vec3 uTone,uDirt,uDye;uniform vec2 uSheet;float gSkin,gRough,gHair,gB;vec3 gN;`;
// blotches, drops and grain in one small picture that repeats: three sizes of soft noise
let specks = null;
const speckle = () => { if (specks) return specks; const Z = 256, d = new Uint8Array(Z * Z * 4), S = t => t * t * (3 - 2 * t); [4, 16, 64, 128].forEach((n, c) => { const g = Array.from({ length: n * n }, Math.random), w = Z / n; for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) { const i = Math.floor(x / w), j = Math.floor(y / w), u = S(x / w - i), v = S(y / w - j), A = g[j * n + i], B = g[j * n + (i + 1) % n], C = g[((j + 1) % n) * n + i], D = g[((j + 1) % n) * n + (i + 1) % n]; d[(y * Z + x) * 4 + c] = 255 * (A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v); } }); const t = specks = new THREE.DataTexture(d, Z, Z); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };

function flesh(T, tiles, U, look, head, grown, worn) {
  const m = new THREE.MeshStandardMaterial({ map: head ? T.head : T.body, normalMap: head ? T.hn : T.bn, roughness: 1, metalness: 0, side: head ? THREE.FrontSide : THREE.DoubleSide, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    vertex(s, U, head, worn); Object.assign(s.uniforms, { tBlood: U.blood, tDet: { value: tiles.skin_d }, tCloth: { value: tiles.cloth }, tNz: { value: speckle() }, uWet: U.wet, uSoak: U.soak, uPale: U.pale, uDirt: U.dirt, uTone: { value: new THREE.Color(look.tone || 0xc8ccce) }, uDye: { value: new THREE.Vector3(...(look.dye && !head ? look.dye : [1, 1, 1])) }, uSheet: { value: new THREE.Vector2(.5, head ? .5 : 0) } });
    if (!head && !worn) s.uniforms.tFold = { value: tiles.fold };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (head || worn ? '' : 'varying vec4 vFo;uniform sampler2D tFold;vec2 gFd;') + FRAG_IN)
      .replace('#include <map_fragment>', `#include <map_fragment>
gN=texture2D(normalMap,vNormalMapUv).rgb;gSkin=smoothstep(.44,.53,gN.b);float shine=gSkin>.5?(gN.b-.5)*2.:${grown ? '0.' : 'gN.b*2.13'};shine=clamp(shine,0.,1.);gHair=${head ? '1.-gSkin' : '0.'};
vec3 det=texture2D(tDet,vMapUv*${head ? '13.' : '19.'}).rgb*2.-1.,wv=texture2D(tCloth,vMapUv*15.).rgb,nz=texture2D(tNz,vMapUv*6.5).rgb;vec3 base=diffuseColor.rgb;
{float l=dot(base,vec3(.30,.55,.15));vec3 sk=mix(vec3(l),base,.82)*uTone;sk*=1.+.10*det.b;{float g_=dot(sk,vec3(.30,.55,.15));sk=mix(sk,vec3(g_*1.03,g_*.99,g_*.90)*1.02,uPale*.72);}vec3 cl=mix(vec3(l),base,.88)*(.86+.26*wv.r)*uDye;base=mix(${head ? 'base' : 'cl'},sk,gSkin);}
${head || worn ? '' : `{vec3 px_=dFdx(vViewPosition),py_=dFdy(vViewPosition);float rt=max(dot(dFdx(vFo.xy),dFdx(vFo.xy))/max(dot(px_,px_),1e-12),dot(dFdy(vFo.xy),dFdy(vFo.xy))/max(dot(py_,py_),1e-12)),cw=(1.-gSkin)*smoothstep(110.,45.,rt);      // where one limb runs into the next the pattern would be crushed: none there
vec3 f1=texture2D(tFold,vFo.xy).rgb;float a=vFo.z*cw,b=abs(vFo.w)*cw,sg=vFo.w<0.?-1.:1.;vec2 rc=vec2(.766,.643*sg);vec3 f2=texture2D(tFold,vec2(rc.x*vFo.x-rc.y*vFo.y,rc.y*vFo.x+rc.x*vFo.y)+.31).rgb;
vec2 g1=(f1.rg*2.-1.)*1.5*a,g2=(f2.rg*2.-1.)*1.5*b;g2=vec2(rc.x*g2.x+rc.y*g2.y,-rc.y*g2.x+rc.x*g2.y);vec2 g=g1+g2;g/=1.+.55*length(g);gFd=vec2(dot(g,dFdx(vFo.xy)),dot(g,dFdy(vFo.xy)));base*=1.-clamp((1.-f1.b)*a*.62+(1.-f2.b)*b*.5,0.,.42);}
`}gRough=mix(${head ? look.hat ? look.hat.toFixed(2) : '.62-.25*shine' : '.93-.45*shine'},.60-.30*shine-.08*det.b,gSkin);
float sw=max(uWet,uSoak*.75)*gSkin*(.45+.55*smoothstep(.35,.7,nz.r));gRough-=.26*sw;float bead=smoothstep(.80,.90,nz.b)*sw;gRough-=.18*bead;
{float so=uSoak*(1.-gSkin);if(so>.01){float dr=.55+.45*mix(nz.r,nz.g,.35);base*=1.-.42*so*dr;gRough=mix(gRough,.50,.70*so*dr);}}
${head ? 'if(vTag>.5&&vTag<2.5){gRough=.10;base*=.92;}else if(vTag>2.5)gRough=.25;' : ''}${head && grown ? `\nif(vTag<.5){gRough=mix(gRough,1.,gHair);base*=1.-${grown === 'locks' ? '.72' : '.12'}*gHair;}      // what shows between the hairs is shaded skin` : ''}
// bruises bloom under the skin, blood sits on top of it and soaks into cloth
vec4 bs=texture2D(tBlood,vec2(vMapUv.x*uSheet.x+uSheet.y,vMapUv.y));float br=bs.g*gSkin*(.55+.6*mix(nz.r,nz.g,.5));
${head ? '{float w=clamp(vSw,0.,1.)*gSkin;base=mix(base,base*vec3(1.02,.74,.73)+vec3(.006,0.,.001),w*.8);gRough-=.10*w;}      // swollen skin is tight, hot and shiny\n' : ''}base*=mix(vec3(1.),vec3(.62,.41,.47),clamp(br,0.,1.));base=mix(base,vec3(.20,.035,.05),.30*clamp(br*br,0.,1.));
{float du=clamp(bs.b*1.25-.55*(1.-mix(nz.r,nz.g,.45)),0.,1.)*(1.-.55*uSoak);du*=mix(.72,.50,gSkin);base=mix(base,uDirt*(.72+.55*nz.g),du);gRough=mix(gRough,.95,du);}
gB=bs.r;float bl=smoothstep(.10,.24,gB),deep=smoothstep(.26,.95,gB+.10*nz.g);
vec3 thin=mix(base*vec3(.40,.020,.016)+vec3(.012,.0003,.0002),base*vec3(.56,.062,.046)+vec3(.014,.0004,.0003),gSkin),wetc=mix(vec3(.056,.0030,.0027),vec3(.058,.0019,.0017),gSkin);
base=mix(base,mix(thin,wetc,deep),bl*.95);gRough=mix(gRough,mix(.56,mix(.30,.14,deep),gSkin),bl);
diffuseColor.rgb=base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.08,1.);')
      .replace('#include <normal_fragment_maps>', `vec3 mapN;mapN.xy=(gN.xy*2.-1.)*${worn ? '.35' : '1.05'};mapN.xy+=det.xy*gSkin*.34+(wv.xy-.5)*(1.-gSkin)*${head ? '0.' : '.10'};mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));normal=normalize(tbn*mapN);
{float hb=min(gB,.9)*.00085*gSkin;vec2 dh=vec2(dFdx(hb),dFdy(hb));vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2)*smoothstep(3.2,.9,length(vViewPosition)));}`)
      .replace('#include <clearcoat_normal_fragment_begin>', head || worn ? '#include <clearcoat_normal_fragment_begin>' : `{vec2 dh=gFd*.30;vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}
#include <clearcoat_normal_fragment_begin>`)
      .replace('#include <lights_physical_pars_fragment>', softLight)
      .replace('#include <aomap_fragment>', NEAR + `{float d=mix(${head ? look.hat ? '.22' : '.55' : '.45'},1.,gSkin);d*=mix(1.,.08+.92*smoothstep(.02,.26,saturate(dot(geometryNormal,geometryViewDir))),gSkin);reflectedLight.directSpecular*=d;reflectedLight.indirectSpecular*=d;{vec3 sp=reflectedLight.directSpecular;float m_=max(sp.r,max(sp.g,sp.b));reflectedLight.directSpecular=sp/(1.+max(0.,m_-.22)*1.25*gSkin);}if(gSkin<.5){float fz=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),3.);reflectedLight.directDiffuse*=1.+.25*fz;}}`);
  };
  m.customProgramCacheKey = () => 'people' + (head ? 'h' + (grown || '') + (look.hat || '') : worn ? 'w' + (worn === 'legs' ? U.legR.value.length : '') : 'b'); return m;
}

// strands at the edge of the hair, brows, lashes, beard
function strands(T, U) {
  const m = new THREE.MeshStandardMaterial({ map: T.card, roughness: .62, metalness: 0, side: THREE.DoubleSide, alphaTest: .30, alphaToCoverage: true });
  m.onBeforeCompile = s => {
    vertex(s, U, true); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWq,vRest;varying float vAo,vTag,vSw,vOc;')
      .replace('#include <map_fragment>', `vec4 hs=texture2D(map,vMapUv);vec2 fw=fwidth(vMapUv)*vec2(1024.,512.);hs.a*=1.05+.55*max(0.,log2(max(1.,max(fw.x,fw.y))));diffuseColor=vec4(hs.rgb,hs.a);`).replace('#include <aomap_fragment>', NEAR + 'reflectedLight.directSpecular*=.5;reflectedLight.indirectSpecular*=.4;');
  };
  m.customProgramCacheKey = () => 'strands'; return m;
}

// ------------------------------------------------------------------ one man
export class Person {
  constructor(f, who, tiles, look = {}) {
    this.f = f; this.look = look; const rig = f.rig, d = who.data; d.names_ = rig.names; const two = C => ({ value: [new C(), new C()] }), many = (n, w = 0) => ({ value: Array.from({ length: n }, () => new V4(0, 0, 0, w)) });
    this.group = new THREE.Group(); this.dress = look;
    this.U = { wet: { value: .2 }, soak: { value: 0 }, pale: { value: 0 }, dirt: { value: new THREE.Vector3(.15, .15, .15) }, blood: { value: null }, oa: many(9), ob: many(9), hp: two(V3), hd: many(2, 9), fp: { value: 0 }, neck: { value: rig.at('neck')[1] + .02 }, neckz: { value: rig.at('neck')[2] + .012 }, eye: { value: d.eyeC.map(e => new V3(...e)) }, gaze: { value: new THREE.Vector2() }, pa: two(V3), pb: two(V3), pd: many(2), sw: many(5), bulk: { value: new THREE.Vector2() }, sway: { value: Array.from({ length: 10 }, () => new V3()) }, cuff: { value: Array.from({ length: 4 }, () => new V3()) }, waist: { value: 99 }, legR: { value: new Array(d.legs ? d.legs.at.length - 1 : 1).fill(0) }, fa: { value: new V4() }, fb: { value: new V4() } }; this.lumps = [];
    this.skel = skeletonFor(rig); const add = (k, mat, cast = true) => { const m = skinned(rounded(d, k), mat, this.skel); m.castShadow = cast; m.receiveShadow = true; this.group.add(m); return m; };
    this.body = add(0, flesh(who.T, tiles, this.U, look, false)); this.wear = d.wear ? new Wear(d.wear, f, flesh(who.T, tiles, this.U, look, false, '', true), this.skel, this.U) : null; if (this.wear) this.group.add(this.wear.mesh); this.legs = d.legs ? new Wear(d.legs, f, flesh(who.T, tiles, this.U, look, false, '', 'legs'), this.skel, this.U) : null; if (this.legs) { this.group.add(this.legs.mesh); if (this.wear && !look.tucked) this.U.waist.value = this.legs.top; }
    this.head = add(1, flesh(who.T, tiles, this.U, look, true, who.grown ? 'locks' : CROPPED[who.key] ? 'cropped' : '')); this.hair = d.nt[2] && !(CROPPED[who.key] || {}).only ? add(2, strands(who.T, this.U), false) : null;
    this.locks = who.grown ? new Hair(who.grown[0], who.grown[1], rig, this.skel, this.U.wet, look.few) : null; if (!this.locks && CROPPED[who.key]) this.locks = new Stubble(CROPPED[who.key], this.head.geometry, who.T, rig, this.skel, this.U.wet, look.few); if (this.locks && this.locks.mesh) this.group.add(this.locks.mesh);
    { const g = this.body.geometry, P = g.attributes.position, u = new Uint8Array(P.count); for (const w of [this.wear, this.legs]) if (w) w.covers(P.array, P.count, u); g.setAttribute('under', new THREE.BufferAttribute(u, 1, true)); }
    this.throat = this.plug(rig); coarse(this.body, .018); coarse(this.head, .016); this.faces = [this.head, this.hair].filter(Boolean); for (const m of this.faces) m.updateMorphTargets(); this.ex = LOOKS.map(() => 0); this.blinkT = 1 + Math.random() * 2; this.gz = [0, 0]; this.first = false;
  }

  // flesh gives way under a fist and runs off in a wave
  jolt(part, p, d, a) { const i = this.ji = 1 - (this.ji || 0), q = this.skin.toRest(part, p), e = this.f.rig.b[part].undir(d, [0, 0, 0]); this.U.hp.value[i].set(q[0], q[1], q[2]); this.U.hd.value[i].set(e[0] * a, e[1] * a, e[2] * a, 0); if (this.wear) this.wear.knock(part, d, a); }
  ripple(dt) { for (const h of this.U.hd.value) if (h.w < 1) h.w += dt; }

  // the other man's fists, where they sink in, and which way
  press(foe) {
    const U = this.U, own = this.f.rig.caps; let i = 0;
    for (const c of foe.rig.pressers()) {
      if (i > 1) break; let best = .012, n = null; for (const q of own) { const d = apart(c, q, N3); if (d < best) { best = d; n = N3.slice(); } } if (!n) continue;
      U.pa.value[i].set(...c.wa); U.pb.value[i].set(...c.wb); U.pd.value[i].set(n[0], n[1], n[2], c.r); i++;
    }
    for (; i < 2; i++) U.pd.value[i].w = 0;
  }

  // what stands between him and the light
  near(foe) {
    const A = this.U.oa.value, B = this.U.ob.value, b = this.f.rig.b, o = foe ? foe.rig.b : null, L = [b.uarmL, b.uarmR, b.farmL, b.farmR, b.head, ...(o ? [o.farmL, o.farmR, o.uarmL, o.head] : [])];
    for (let i = 0; i < 9; i++) { const q = L[i], c = q && q.caps[0]; if (!c) { A[i].w = 0; continue; } if (q.stale) q.fresh(); A[i].set(...c.wa, c.r); B[i].set(...c.wb, c.r); }
  }

  hideHead(v) { if (v === this.first) return; this.first = v; this.U.fp.value = v ? 1 : 0; if (this.hair) this.hair.visible = !v; if (this.locks && this.locks.mesh) this.locks.mesh.visible = !v; this.throat.visible = !v; }
  // a struck face swells: it comes up over the next seconds and stays
  swell(p, k) {
    const q = this.skin.toRest('head', p), L = this.lumps; let o = null, b = 9; for (const l of L) { const d = Math.hypot(l.p[0] - q[0], l.p[1] - q[1], l.p[2] - q[2]); if (d < .028 && d < b) { b = d; o = l; } }
    if (o) { o.to = Math.min(.0095, o.to + .0042 * k); return; } if (L.length >= 5) { o = L.reduce((a, l) => l.to < a.to ? l : a); if (o.to > .006 * k + .002) return; o.p = q; o.to = .0040 * k; o.now = 0; return; } L.push({ p: q, to: .0045 * k + .0008, now: 0 });
  }
  reset() { this.lumps.length = 0; for (const v of this.U.sw.value) v.w = 0; this.U.wet.value = .2; if (this.skin) this.skin.clear(); }
  // blood or a bruise round a world point on limb `part`
  stain(part, p, blood, bruise, r = .055) { const q = this.skin.toRest(part, p); if (bruise) this.skin.bruise(part, q, r, bruise); if (blood) this.skin.mark(this.skin.near(part, q), [0, -1, 0], r, r, blood); }

  // the inside of the neck: when the head goes far back and the collar gapes there is something there, and not the sky behind him
  plug(rig) {
    const n = rig.at('neck'), s = rig.s || 1, P = [], N = [], I = [], W = [], S = [], ix = b => rig.names.indexOf(b), add = (c, r, w) => { const o = P.length / 3; for (let i = 0; i <= 7; i++) for (let j = 0; j < 12; j++) { const a = Math.PI * i / 7, b = 2 * Math.PI * j / 12, d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; P.push(...d.map((v, k) => c[k] + v * r[k] * s)); N.push(...d.map((v, k) => v / r[k] * .05)); S.push(ix('neck'), ix('chest'), 0, 0); W.push(w, 1 - w, 0, 0); if (i < 7) { const p = o + i * 12 + j, q = o + i * 12 + (j + 1) % 12; I.push(p, q, p + 12, q, q + 12, p + 12); } } };
    add([n[0], n[1] + .004 * s, n[2] - .010 * s], [.040, .072, .038], .65);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); g.setIndex(I);
    const m = skinned(g, new THREE.MeshLambertMaterial({ color: 0x2c1610 }), this.skel); m.receiveShadow = true; this.group.add(m); return m;
  }

  update(dt, eyeTarget) {
    const f = this.f, h = f.rig.b.head, mo = f.mo; this.skel.update(); if (this.locks) this.locks.update(dt); if (this.wear) this.wear.update(dt); if (this.legs) this.legs.update(dt); if (f.foe) this.press(f.foe); this.near(f.foe);
    const out = f.state === 'ko', low = f.state === 'down' || f.state === 'rise', lost = mo.daze || 0;
    if (eyeTarget && !f.dead) {
      const l = h.undir([eyeTarget[0] - h.x, eyeTarget[1] - h.y, eyeTarget[2] - h.z], [0, 0, 0]), k = ease(16, dt), g = this.gz, a = clamp(Math.atan2(l[0], Math.max(.05, l[2])), -.55, .55) * (1 - lost) + lost * .3 * Math.sin(mo.t * 1.7), b = f.state === 'ko' ? .35 : clamp(Math.atan2(l[1], Math.hypot(l[0], l[2])), -.34, .27);
      g[0] += (a - g[0]) * k; g[1] += (b - g[1]) * k; this.U.gaze.value.set(g[0], g[1]);
    }
    { const b = f.rig.b, D = (n, v) => b[n].dir(v, [0, 0, 0]), up = [0, 1, 0], c = D('chest', up), p = D('pelvis', up), cf = D('chest', [0, 0, 1]), pf = D('pelvis', [0, 0, 1]), lean = Math.acos(clamp(c[0] * p[0] + c[1] * p[1] + c[2] * p[2], -1, 1)), tw = Math.atan2(cf[0] * pf[2] - cf[2] * pf[0], cf[0] * pf[0] + cf[2] * pf[2]), k = ease(12, dt), A = this.U.fa.value, B = this.U.fb.value, F = this.look.fold ?? .46, bend = (u, l) => { const x = f.rig.rest[u.slice(-1)], a = D(u, x[/arm/.test(u) ? 'u' : 't'] || [0, -1, 0]), q = D(l, x[/arm/.test(u) ? 'f' : 's'] || [0, -1, 0]); return sat((Math.acos(clamp(a[0] * q[0] + a[1] * q[1] + a[2] * q[2], -1, 1)) - .25) / 1.5); };
      A.x += (F * (.35 + .95 * sat(lean / .55)) - A.x) * k; A.y += (F * clamp(tw / .55, -1, 1) - A.y) * k; A.z = F * .42; B.x += (F * 1.25 * bend('uarmL', 'farmL') - B.x) * k; B.y += (F * 1.25 * bend('uarmR', 'farmR') - B.y) * k; B.z += (F * 1.1 * bend('thighL', 'shinL') - B.z) * k; B.w += (F * 1.1 * bend('thighR', 'shinR') - B.w) * k; }
    this.lumps.forEach((l, i) => { l.now += (l.to - l.now) * ease(.45, dt); this.U.sw.value[i].set(l.p[0], l.p[1], l.p[2], l.now); });
    // the face: teeth set when he hits, eyes shut a moment before he is hit, screwed up as long as it hurts, open-mouthed when the air runs out
    const foe = f.foe, busy = H => H ? Math.max(H.h.L.live, H.h.R.live) : 0, near = foe && Math.hypot(foe.rig.b.head.x - h.x, foe.rig.b.head.z - h.z) < 1.15, inc = near && busy(foe.hands) > .10 && busy(foe.hands) < .32; this.blinkT -= dt; if (this.blinkT < -.11) this.blinkT = 1.2 + Math.random() * 3.4;
    const ache = f.hands && f.hands.ache || 0, pain = Math.max(sat(f.pain * 1.5), .60 * ache, low ? .40 : 0), go = sat(busy(f.hands) * 5), puff = .5 + .5 * Math.sin(mo.t * (4.4 + 2 * mo.fatigue)), bl = Math.max(this.blinkT < 0 ? 1 : 0, inc ? .55 : 0, .35 * (f.faint || 0)) * (out ? 0 : 1) + (out ? f.dead ? .08 : .90 : 0), sw = f.shut || [0, 0], jaw = clamp((f.rig.jaw || 0) * 2.2, 0, 1);
    const to = [Math.max(bl, sw[0]), Math.max(bl, sw[1]), pain * (out ? .15 : 1), (out ? 0 : .26 + .74 * go) * (1 - .7 * pain) * (1 - lost), (out ? f.dead ? .10 : .10 + .16 * puff : (.06 + .60 * mo.fatigue) * puff + .30 * pain + jaw * .5) * (1 - .8 * go), out ? 1 : Math.max(lost * .8, .35 * (f.faint || 0)), f.cocky || 0, 0], rate = [38, 38, pain > this.ex[2] ? 40 : 5, 18, 9, 5, 4, 20];
    for (let i = 0; i < to.length; i++) { this.ex[i] += (to[i] - this.ex[i]) * ease(rate[i], dt); for (const m of this.faces) m.morphTargetInfluences[i] = this.ex[i]; }
    { const p = f.dead ? .62 * sat((f.deadT || 0) / 5) + .14 : .42 * (f.faint || 0); this.U.pale.value += (p - this.U.pale.value) * ease(.8, dt); }
    this.U.wet.value += (sat(.12 + .75 * (1 - f.wind / 100) + .25 * (f.raw || 0)) - this.U.wet.value) * ease(.5, dt);
  }
}
