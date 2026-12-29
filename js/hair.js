// Hair that is hair: thin locks that grow out of the skull, each one a ribbon of its own, lying over each other and swinging when the head is struck.
import * as THREE from 'three';
import { bytes, clamp } from './math.js';
import { skinned } from './flesh.js';

export const HAIRED = new Set(['chuli']);

// ribbons from the middle line of every lock, its sideways direction and the way out of the head
export function locks(d, bone, few) {
  const K = d.k, P = bytes(Int16Array, d.p), S = bytes(Int8Array, d.s), M = bytes(Int8Array, d.m), W = bytes(Uint8Array, d.w), A = bytes(Uint8Array, d.a), C = bytes(Uint8Array, d.c), H = bytes(Uint8Array, d.h), n = d.n, V = n * K * 2;
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), along = new Float32Array(V * 3), uv = new Float32Array(V * 2), hx = new Uint8Array(V * 4), si = new Uint8Array(V * 4), sw = new Uint8Array(V * 4), idx = []; let v = 0;
  for (let i = 0; i < n; i++) {
    const w = W[i] / 20000 * (few ? 1.12 : 1), col = C[i] & 7; if (few && (C[i] >> 3) % 4 === 0 && H[i] < 90) continue;
    for (let k = 0; k < K; k++) {
      const q = (i * K + k) * 3, a = (i * K + Math.max(0, k - 1)) * 3, b = (i * K + Math.min(K - 1, k + 1)) * 3, u = k / (K - 1), hw = w * .5 * (1 - .30 * u * u); let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      for (const s of [-1, 1]) {
        const o = v * 3; for (let j = 0; j < 3; j++) { pos[o + j] = P[q + j] / 25000 + (j === 1 ? 1 : 0) + S[q + j] / 127 * hw * s; nor[o + j] = M[q + j] / 127 + S[q + j] / 127 * .50 * s; } along[o] = tx; along[o + 1] = ty; along[o + 2] = tz;
        uv[v * 2] = (col + (s < 0 ? .03 : .97)) / 8; uv[v * 2 + 1] = 1 - u * .985 - .005; hx[v * 4] = A[i * K + k]; hx[v * 4 + 1] = Math.round(u * 255); hx[v * 4 + 2] = C[i]; hx[v * 4 + 3] = H[i]; si[v * 4] = bone; sw[v * 4] = 255; v++;
      }
      if (k) idx.push(v - 4, v - 3, v - 2, v - 2, v - 3, v - 1);
    }
  }
  const g = new THREE.BufferGeometry(), at = (k, a, s, nz) => g.setAttribute(k, new THREE.BufferAttribute(a.subarray(0, v * s), s, nz)); at('position', pos, 3); at('normal', nor, 3); at('along', along, 3); at('uv', uv, 2); at('hx', hx, 4, true); at('skinIndex', si, 4); at('skinWeight', sw, 4, true); g.setIndex(idx); return g;
}

// light runs along a hair, not across it: one hard white streak from its outside, one broad coloured one from within
const LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(/float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/,
  `vec3 hT=normalize(vAl),hL=directLight.direction,hH=normalize(hL+geometryViewDir);float hw=clamp(dot(geometryNormal,hL)*.62+.38,0.,1.);hw*=hw;
	vec3 h1=normalize(hT+geometryNormal*(gShift-.10)),h2=normalize(hT+geometryNormal*(gShift+.20));float d1=dot(h1,hH),d2=dot(h2,hH);
	vec3 irradiance = hw * directLight.color;
	reflectedLight.directSpecular += irradiance*gOcc*uSheen*(vec3(.052)*pow(max(0.,1.-d1*d1),64.)+gTint*pow(max(0.,1.-d2*d2),12.));`)
  .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', '');

export function hairMat(tex, U, col, sheen) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .5, metalness: 0, side: THREE.DoubleSide, alphaTest: .32, alphaToCoverage: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSway: U.sway, uWet: U.wet, uCol: { value: new THREE.Color(...col) }, uSheen: { value: sheen } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 along;attribute vec4 hx;uniform vec3 uSway;varying vec3 vAl;varying vec4 vHx;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvAl=(viewMatrix*modelMatrix*skinMatrix*vec4(along,0.)).xyz;vHx=hx;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=uSway*(hx.y*(.25+.75*hx.y))*(.30+.70*hx.w)*(.75+.5*hx.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAl;varying vec4 vHx;uniform vec3 uCol;uniform float uSheen,uWet;float gShift,gOcc;vec3 gTint;')
      .replace('#include <map_fragment>', `vec4 hs=texture2D(map,vMapUv);vec2 fw=fwidth(vMapUv)*vec2(1024.,512.);float cov=hs.g*(1.05+.60*max(0.,log2(max(1.,max(fw.x,fw.y)))));
gShift=(hs.r-.6)*.34+(vHx.z-.5)*.10;gOcc=vHx.x*mix(.62,1.,hs.b);vec3 hc=uCol*(.55+.75*hs.r)*(.90+.20*vHx.z)*mix(1.,.62,uWet*.7);gTint=(uCol*1.5+vec3(.002))*(.5+.8*hs.r);diffuseColor=vec4(hc*mix(.35,1.,gOcc),cov);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(!gl_FrontFacing)normal=-normal;normal=normalize(normal);{vec3 vv=normalize(vViewPosition);float k=dot(normal,vv);if(k<.08)normal=normalize(normal+vv*(.08-k));}')
      .replace('#include <lights_physical_pars_fragment>', LIGHT).replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=gOcc;reflectedLight.indirectSpecular*=gOcc*gOcc*(.16+.20*uWet);');
  };
  m.customProgramCacheKey = () => 'hair'; return m;
}

// one head of it
export class Hair {
  constructor(d, tex, rig, skel, wet, few) {
    this.U = { sway: { value: new THREE.Vector3() }, wet }; this.v = [0, 0, 0]; this.was = null; this.head = rig.b.head;
    this.mesh = skinned(locks(d, rig.B.head, few), hairMat(tex, this.U, d.col, d.sheen), skel); this.mesh.receiveShadow = true;
  }
  // it is dragged along behind the skull and swings back
  update(dt) {
    if (dt <= 0) return; const h = this.head, p = h.velAt(h.x, h.y + .08, h.z, [0, 0, 0]), w = this.was || p, a = h.undir([(p[0] - w[0]) / dt, (p[1] - w[1]) / dt, (p[2] - w[2]) / dt], [0, 0, 0]), S = this.U.sway.value, k = ['x', 'y', 'z']; this.was = p;
    for (let n = 0, e = dt / 3; n < 3; n++) for (let i = 0; i < 3; i++) { this.v[i] += (-430 * S[k[i]] - 13 * this.v[i] - clamp(a[i], -260, 260) * .30) * e; S[k[i]] += this.v[i] * e; }
    if (S.length() > .026) S.setLength(.026);
  }
}

// ------------------------------------------------------------------ cropped close: too short to lie, so it stands
// how long (metres), how far it lies over (0 stands, 1 lies flat), how many hairs to the width of the picture, how much each one curls
export const CROPPED = {
  suit: { l: .0056, lean: .30, n: 560, curl: 0, tint: [.55, .55, .58] }, denim: { l: .0085, lean: 0, n: 330, curl: 1, tint: [.75, .75, .8] },
  yacha: { l: .0120, lean: .74, n: 500, curl: 0, tint: [.66, .63, .62] }, cheolgeun: { l: .0105, lean: .74, n: 520, curl: 0, tint: [.80, .80, .82] },
  sinip: { l: .0290, lean: .74, fringe: 1, n: 430, curl: 0, tint: [.85, .85, .9] }, hopi: { l: .0230, lean: .90, back: 1, only: 1, n: 440, curl: 0, tint: [.9, .9, .95] }, utong: { l: .0175, lean: .80, only: 1, n: 470, curl: 0, tint: [.9, .9, .95] },
  rider: { l: .0170, lean: .84, n: 470, curl: 0, tint: [.9, .9, .95] }, paltosi: { l: .0145, lean: .82, n: 490, curl: 0, tint: [.9, .9, .95] }, marathon: { l: .0130, lean: .78, n: 490, curl: 0, tint: [.72, .72, .74] },
};
export class Stubble {
  constructor(o, head, T, rig, skel, wet, few) {
    // which part of the head it covers is written in the picture of its surface
    const c = document.createElement('canvas'), Z = c.width = c.height = 256, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(T.hn.image, 0, 0, Z, Z); const px = g.getImageData(0, 0, Z, Z).data, uv = head.attributes.uv, I = head.index.array, on = i => px[(Math.min(Z - 1, Math.floor((1 - uv.getY(i)) * Z)) * Z + Math.min(Z - 1, Math.floor(uv.getX(i) * Z))) * 4 + 2] < 124, tri = [];
    for (let t = 0; t < I.length; t += 3) if (on(I[t]) || on(I[t + 1]) || on(I[t + 2])) tri.push(I[t], I[t + 1], I[t + 2]); if (!tri.length) return;
    const map = new Map(), src = []; for (const i of tri) if (!map.has(i)) { map.set(i, src.length); src.push(i); } const n = src.length, lean = o.lean || 0, L = lean > .5 ? few ? 9 : 14 : few ? 7 : 11, G = new THREE.BufferGeometry(), idx = [];
    for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['skinIndex', 4], ['skinWeight', 4]]) { const A = head.attributes[k], a = new A.array.constructor(n * L * w); for (let l = 0; l < L; l++) for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) a[(l * n + i) * w + j] = A.array[src[i] * w + j]; G.setAttribute(k, new THREE.BufferAttribute(a, w, A.normalized)); }
    // hair grows out of a whorl at the back of the crown and lies away from it: forward on top, down at the sides and behind
    const P = head.attributes.position.array, N = head.attributes.normal.array, way = new Float32Array(n * L * 3); let top = src[0]; for (const i of src) if (P[i * 3 + 1] > P[top * 3 + 1]) top = i; const w = [.010, P[top * 3 + 1] - .012, P[top * 3 + 2] - .050], step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const flat = (d, a) => { const k = d[0] * a[0] + d[1] * a[1] + d[2] * a[2], q = [d[0] - a[0] * k, d[1] - a[1] * k, d[2] - a[2] * k], l = Math.hypot(...q) || 1; return q.map(v => v / l); };
    for (let i = 0; i < n; i++) {
      const q = src[i] * 3, a = [N[q], N[q + 1], N[q + 2]], d = [P[q] - w[0], P[q + 1] - w[1], P[q + 2] - w[2]], r = Math.hypot(...d), t = flat(d, a), c = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]], f = .25 + 1.0 * Math.exp(-r / .045), cs = Math.cos(f), sn = Math.sin(f), e = flat(o.back ? [0, -.45, -1] : o.fringe ? [.34, -.30, 1] : [.38, -.05, 1], a), k = o.back ? .92 : (o.fringe ? .85 : .62) * step(.05, .11, d[2]) * step(.25, .75, a[1]);
      const o_ = flat([0, 1, 2].map(j => (t[j] * cs + c[j] * sn) * (1 - k) + e[j] * k), a); for (let l = 0; l < L; l++) way.set(o_, (l * n + i) * 3);
    }
    G.setAttribute('way', new THREE.BufferAttribute(way, 3));
    const la = new Float32Array(n * L); for (let l = 0; l < L; l++) { la.fill((l + 1) / L, l * n, (l + 1) * n); for (const i of tri) idx.push(l * n + map.get(i)); } G.setAttribute('layer', new THREE.BufferAttribute(la, 1)); G.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ map: T.head, roughness: .7, metalness: 0, alphaTest: .4, alphaToCoverage: true });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tHn: { value: T.hn }, uWet: wet, uSheen: { value: lean ? .26 : .55 } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer;attribute vec3 way;varying vec3 vAl;varying float vL;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvL=layer;transformed+=${lean ? `(normal*${(1 - .74 * lean).toFixed(3)}*pow(layer,.92)+way*${lean.toFixed(3)}*pow(layer,1.22)+vec3(0.,-${(.22 - .10 * lean).toFixed(3)},0.)*layer*layer)*${o.l.toFixed(4)}` : `(normal+vec3(0.,-.22,0.)*layer)*${o.l.toFixed(4)}*layer`};`).replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\nvAl=${lean ? `mix(normalize(transformedNormal),normalize(normalMatrix*(skinMatrix*vec4(way,0.)).xyz),${(lean * .9).toFixed(3)})` : 'transformedNormal'};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAl;varying float vL;uniform sampler2D tHn;uniform float uSheen,uWet;float gShift,gOcc;vec3 gTint;float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}')
        .replace('#include <map_fragment>', `#include <map_fragment>
{float hb=texture2D(tHn,vMapUv).b,mk=smoothstep(.485,.425,hb),edge=mix(.28,1.,smoothstep(.40,.10,hb));vec2 g=vMapUv*${o.n.toFixed(1)};float cov=0.,id=.5;${o.curl ? 'g+=.55*vec2(sin(vL*7.+g.y*1.3),cos(vL*7.+g.x*1.3));' : ''}
for(int i=0;i<4;i++){vec2 c=floor(g-.5+vec2(float(i%2),float(i/2)));float r=hh(c),q=hh(c+7.7),tall=(.35+.65*q)*mk*edge;vec2 p=c+.5+.7*(vec2(r,hh(c+3.1))-.5);float w=${o.curl ? '.62' : lean ? '.53' : '.46'}*(1.-.75*vL/max(tall,.01)),k=smoothstep(w,w*.45,length(g-p))*step(vL,tall);if(k>cov){cov=k;id=r;}}
float far=clamp(fwidth(g.x)*1.1+fwidth(g.y)*1.1-.5,0.,1.);cov=mix(cov,mk*(1.-vL*.92),far);${lean > .5 ? 'if(vL<.16)cov=max(cov,mk);' : ''}diffuseColor.a=cov;gOcc=mix(${lean > .5 ? '.62' : '.45'},1.,vL);gShift=(id-.5)*${lean > .5 ? '1.10' : '.5'};{float gy=dot(diffuseColor.rgb,vec3(.3,.55,.15));diffuseColor.rgb=mix(vec3(gy),diffuseColor.rgb,.55)*vec3(${o.tint.map(v => v.toFixed(2)).join(',')});}diffuseColor.rgb*=(${lean > .5 ? '.62+.48*vL' : '.45+.65*vL'})*(.75+.5*id);gTint=diffuseColor.rgb*1.2;}`)
        .replace('#include <lights_physical_pars_fragment>', LIGHT).replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=gOcc;reflectedLight.indirectSpecular*=.12;');
    };
    m.customProgramCacheKey = () => 'stubble' + o.l + o.n + lean; this.mesh = skinned(G, m, skel); this.mesh.receiveShadow = true; this.mesh.onBeforeRender = (r, s, cam) => G.setDrawRange(0, cam.coarse ? tri.length * 3 : Infinity);
  }
  update() { }
}
