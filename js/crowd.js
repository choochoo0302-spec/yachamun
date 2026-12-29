// The onlookers: real people who really cheered, clapped and filmed once. Their recorded motions lie in a small picture that the graphics
// card reads; every person has a calm piece and a loud one, and the noise in the hall decides which is seen.
// People and motions: Microsoft Rocketbox avatar library (MIT licence, see licence.txt).
import * as THREE from 'three';
import { bytes, rng, TAU } from './math.js';
import { KEEN, glowing } from './look.js';

const VS = `precision highp sampler2D;attribute vec4 bw,aSd,aTn,aAn;attribute float part;uniform sampler2D tAn;uniform float time,cheer;varying vec2 vT;varying vec4 vC;varying vec3 vV,vWc,vN;varying float vFa,vP;
#ifdef GLOW
varying float vA;
#endif
void rows(float f,int b,out vec4 a,out vec4 c,out vec4 d){int y=int(f),x=b*3;a=texelFetch(tAn,ivec2(x,y),0);c=texelFetch(tAn,ivec2(x+1,y),0);d=texelFetch(tAn,ivec2(x+2,y),0);}
void piece(vec2 k,float T,int b,inout vec4 A,inout vec4 B,inout vec4 C,float w){float f=mod(T,k.y),i=floor(f),u=f-i;vec4 a,c,d;rows(k.x+i,b,a,c,d);A+=a*w*(1.-u);B+=c*w*(1.-u);C+=d*w*(1.-u);rows(k.x+mod(i+1.,k.y),b,a,c,d);A+=a*w*u;B+=c*w*u;C+=d*w*u;}
void main(){
 float ph=aSd.x*6.283,own=smoothstep(.70,.97,sin(time*.21+ph*3.)*.5+.5)*.8,e=smoothstep(.10,.62,clamp(cheer*1.35-aSd.z*.55+own*.5,0.,1.)),T=time*12.*(.88+.26*aSd.y)+aSd.x*400.;
 vec4 A=vec4(0.),B=vec4(0.),C=vec4(0.);for(int k=0;k<2;k++){int b=int(k==0?bw.x:bw.y);float w=k==0?bw.z:bw.w;if(w<.004)continue;if(e<.99)piece(aAn.xy,T,b,A,B,C,w*(1.-e));if(e>.01)piece(aAn.zw,T,b,A,B,C,w*e);}
 vec4 p=vec4(position,1.);vec3 q=vec3(dot(A,p),dot(B,p),dot(C,p)),n=vec3(dot(A.xyz,normal),dot(B.xyz,normal),dot(C.xyz,normal));
 mat4 I=modelMatrix*instanceMatrix;vec4 wq=I*vec4(q,1.);vN=mat3(I)*n;vN/=max(length(vN),1e-3);vWc=vec3(wq.x,q.y,wq.z);vFa=smoothstep(.75,1.25,distance(I[3].xz,cameraPosition.xz));vec4 m=viewMatrix*wq;vV=m.xyz;vT=uv;vP=part;vC=aTn;
#ifdef GLOW
 // the lamp on the back of a telephone: a soft disc that always faces us, and now and then a flash
 float fl=step(.985-.05*cheer,fract(sin(floor(time*13.)*12.9+aSd.x*78.2)*4375.5))*step(.55,cheer);vA=(step(.30,aSd.y)*(.45+.55*aSd.w)+fl*3.)*vFa;m.xyz*=1.-min(.05/max(-m.z,.3),.2);m.xy+=(uv*2.-1.)*(.20+.22*fl);
#endif
 gl_Position=projectionMatrix*m;}`;
const LAMP = `varying vec2 vT;varying float vA;void main(){float d=max(0.,1.-length(vT*2.-1.));gl_FragColor=vec4(vec3(1.,1.08,1.14)*vA*(d*d*d*.34+smoothstep(.90,.96,d)*3.2),1.);}`;
const FS = `uniform sampler2D map;uniform float uFlick,fogd,gain,foot;uniform vec3 fogc,uSky,uGround,uDir[3],uCol[3];
#ifdef SUN
uniform sampler2D tSun;uniform mat4 uSunM;uniform vec3 uSunD,uSunC;
#endif
varying vec2 vT;varying vec4 vC;varying vec3 vV,vWc,vN;varying float vFa,vP;${KEEN}void main(){
// whoever stands in front of the lens steps aside
if(vFa<1.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=vFa)discard;
vec3 al=vP>.5?vec3(.012):texture2D(map,vT).rgb*vC.rgb;vec3 n=vN/max(length(vN),1e-3);if(!gl_FrontFacing)n=-n;vec3 V=normalize(cameraPosition-vWc);
vec3 l=mix(uGround,uSky,.5+.5*n.y);for(int i=0;i<3;i++){float d=dot(n,uDir[i]);l+=uCol[i]*(smoothstep(-.25,1.,d)*.9);vec3 h=uDir[i]+V;h/=max(length(h),1e-3);l+=uCol[i]*pow(max(0.,dot(n,h)),18.)*.10/max(.12,dot(al,vec3(.33)))*.25;}
l*=mix(foot,1.05,smoothstep(.05,1.35,vWc.y));
#ifdef SUN
{vec4 q=uSunM*vec4(vWc,1.);l+=uSunC*texture2D(tSun,q.xy/q.w).r*max(0.,dot(n,uSunD));}
#endif
vec3 c=al*l*(vC.a*uFlick*gain);float f=1.-exp(-fogd*fogd*dot(vV,vV));gl_FragColor=vec4(max(mix(c,fogc,f),0.),keen(length(vV)));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

let shared = null;
function unpackAll(data) {
  if (shared) return shared; const a = bytes(Int16Array, data.anim), W = data.bones * 3, H = data.frames, t = new Float32Array(W * H * 4); for (let i = 0; i < t.length; i++) t[i] = a[i] / (i % 4 === 3 ? 8000 : 32767);
  const tex = new THREE.DataTexture(t, W, H, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const geo = l => { const p = bytes(Int16Array, l.p), b = bytes(Uint8Array, l.b), n = p.length / 3, pos = new Float32Array(p.length), bw = new Float32Array(n * 4); for (let i = 0; i < p.length; i++) pos[i] = p[i] / 16000; for (let i = 0; i < n; i++) { bw[i * 4] = b[i * 4]; bw[i * 4 + 1] = b[i * 4 + 1]; const s = b[i * 4 + 2] + b[i * 4 + 3] || 1; bw[i * 4 + 2] = b[i * 4 + 2] / s; bw[i * 4 + 3] = b[i * 4 + 3] / s; } return { pos, bw, nor: bytes(Int8Array, l.nr), uv: bytes(Uint16Array, l.uv), idx: bytes(Uint16Array, l.i), n }; };
  // the same man in other clothes: his picture lies somewhere else on the sheet
  const own = data.chars.map(c => c.lod && c.lod.map(geo)), moved = (G, du, dv) => { const uv = G.uv.slice(); for (let i = 0; i < uv.length; i += 2) { uv[i] += du; uv[i + 1] += dv; } return { ...G, uv }; };
  return shared = { tex, chars: data.chars.map((c, i) => ({ n: c.n, s: c.s, lod: own[i] || own[c.ref].map(G => moved(G, c.du, c.dv)) })), clips: data.clips };
}

export class Crowd {
  // rows: [radius, height, how many, light]. light: { sky, ground, lamps: [[direction], [colour]] x3 }
  constructor(scene, data, atlas, rows, U, fog, opt = {}) {
    const D = unpackAll(data), r = rng(opt.seed || 31), n = D.chars.length, bins = D.chars.map(() => [[], []]), L = opt.light || {}, kinds = {}; for (const s of ['m', 'f']) { kinds[s] = {}; for (const c of D.clips[s]) (kinds[s][c.k] = kinds[s][c.k] || []).push(c); }
    // nobody stands in the snow in short sleeves
    const BARE = /Male_Adult_11|Male_Adult_16|Female_Adult_08|Female_Adult_12/, free = D.chars.map((_, i) => i).filter(i => !(opt.warm && BARE.test(D.chars[i].n)));
    this.group = new THREE.Group(); this.spots = [];
    // nobody has his double standing beside him: of a few picked at random, the one whose like is farthest away
    const any = a => a[Math.floor(r() * a.length)], deal = (x, z) => { let best = -1, bc = 0; for (let t = 0; t < 7; t++) { const c = free[Math.floor(r() * free.length)]; let d = 99; for (const o of this.spots) if (o.c === c) d = Math.min(d, (o.x - x) ** 2 + (o.z - z) ** 2); d += r() * .5; if (d > best) { best = d; bc = c; } } return bc; };
    rows.forEach(([R, y, cnt, li], k) => { for (let j = 0; j < cnt; j++) { const a = (j + .5 * (k & 1) + (r() - .5) * .45) / cnt * TAU; if (opt.gap && opt.gap(a, k)) continue; const rr = (typeof R === 'function' ? R(a) : R) + (r() - .5) * .24, c = deal(Math.sin(a) * rr, Math.cos(a) * rr), s = D.chars[c].s, film = r() < (opt.film ?? .2), calm = film ? kinds[s].film[0] : any(kinds[s].calm), um = opt.umbrella && !film && r() < opt.umbrella, loud = um || film && r() < .7 ? calm : any(kinds[s].loud); const it = { x: Math.sin(a) * rr, y, z: Math.cos(a) * rr, a: a + Math.PI + (r() - .5) * .5, s: .95 + r() * .09, li: li * (.85 + .3 * r()), c, calm, loud, film, um }; bins[c][k === 0 && !opt.low ? 0 : 1].push(it); this.spots.push(it); } });
    const v3 = a => new THREE.Vector3(...a).normalize(), col = a => new THREE.Color(...a), lamps = L.lamps || [[[.2, 1, .1], [1.1, 1.2, 1.3]], [[1, .5, 0], [.4, .2, .5]], [[-1, .5, 0], [.2, .4, .6]]];
    const mat = this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: { map: { value: atlas }, tAn: { value: D.tex }, time: U.time, cheer: U.cheer, uFlick: U.flick, fogc: { value: fog.c }, fogd: { value: fog.d }, gain: { value: opt.gain || 1 }, foot: { value: L.foot ?? .34 }, uSky: { value: col(L.sky || [.30, .34, .38]) }, uGround: { value: col(L.ground || [.10, .09, .08]) }, uDir: { value: lamps.map(l => v3(l[0])) }, uCol: { value: lamps.map(l => col(l[1])) }, ...(L.sun ? { tSun: { value: L.sun.map }, uSunM: { value: L.sun.m }, uSunD: { value: v3(L.sun.dir) }, uSunC: { value: col(L.sun.col) } } : {}) }, defines: L.sun ? { SUN: 1 } : {} });
    const q = new THREE.Quaternion(), M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
    const lit = this.lit = glowing(new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { GLOW: 1 }, vertexShader: VS, fragmentShader: LAMP, uniforms: { tAn: { value: D.tex }, time: U.time, cheer: U.cheer } })) || this.lit;
    const add = (list, G, part) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(G.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(G.nor, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(G.uv, 2, true)); g.setAttribute('bw', new THREE.BufferAttribute(G.bw, 4)); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(G.n).fill(part), 1)); g.setIndex(new THREE.BufferAttribute(G.idx, 1));
      const im = new THREE.InstancedMesh(g, part > 1 ? lit : mat, list.length), sd = new Float32Array(list.length * 4), tn = new Float32Array(list.length * 4), an = new Float32Array(list.length * 4);
      list.forEach((o, i) => { o.sd = o.sd || [r(), r(), r(), r()]; const lum = .78 + .44 * o.sd[3], h = (o.sd[1] - .5) * .14; q.setFromEuler(E.set(0, o.a, 0)); im.setMatrixAt(i, M.compose(P.set(o.x, o.y, o.z), q, S.setScalar(o.s))); sd.set(o.sd, i * 4); tn.set([lum * (1 + h), lum, lum * (1 - h), o.li], i * 4); an.set([o.calm.at, o.calm.n, o.loud.at, o.loud.n], i * 4); });
      g.setAttribute('aSd', new THREE.InstancedBufferAttribute(sd, 4)); g.setAttribute('aTn', new THREE.InstancedBufferAttribute(tn, 4)); g.setAttribute('aAn', new THREE.InstancedBufferAttribute(an, 4)); im.frustumCulled = false; this.group.add(im);
    };
    D.chars.forEach((c, ci) => c.lod.forEach((G, li) => { if (bins[ci][li].length) add(bins[ci][li], G, 0); }));
    // the telephones, held by the hands that filmed; and where their lights sit
    for (const s of ['m', 'f']) { const c = kinds[s].film[0], list = this.spots.filter(o => o.film && D.chars[o.c].s === s); if (!list.length || !c.box) continue; const pos = new Float32Array(c.box), idx = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3], bw = new Float32Array(32), nor = new Int8Array(24); for (let i = 0; i < 8; i++) { bw.set([13, 13, 1, 0], i * 4); nor.set([0, 60, 110], i * 3); } add(list, { pos, nor, uv: new Uint16Array(16), bw, idx: new Uint16Array(idx), n: 8 }, 1); const zs = [2, 5, 8, 11, 14, 17, 20, 23].map(i => pos[i]), hi = Math.max(...zs), F = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => pos[i * 3 + 2] > hi - .004), at = [0, 1, 2].map(k => F.reduce((q, i) => q + pos[i * 3 + k], 0) / F.length); add(list, { pos: new Float32Array([0, 1, 2, 3].flatMap(() => [at[0], at[1] + .012, at[2] + .004])), nor: nor.slice(0, 12), uv: new Uint16Array([0, 0, 65535, 0, 65535, 65535, 0, 65535]), bw: bw.slice(0, 16), idx: new Uint16Array([0, 1, 2, 0, 2, 3]), n: 4 }, 2); }
    scene.add(this.group); this.tris = this.group.children.reduce((a, m) => a + m.count * m.geometry.index.count / 3, 0);
  }
  dispose(scene) { scene.remove(this.group); for (const m of this.group.children) { m.geometry.dispose(); m.dispose(); } this.mat.dispose(); this.lit.dispose(); }
}
