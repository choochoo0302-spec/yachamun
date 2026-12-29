// Only for whoever knows the word: fists that burn, or a pistol. In bouts against the machine, never against another person.
import * as THREE from 'three';
import { add, sub, mul, mad, norm, dot, cross, sat, mix, clamp } from './math.js';

export const word = s => { let h = 0x811c9dc5; for (const c of String(s).trim().toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return h === 0x26a44d2f; };
const R = (a = 1) => (Math.random() * 2 - 1) * a, V = () => [R(), R(), R()];

// ---- fire: tongues that are born hot and small, are carried upward, tear and go out
class Fire {
  constructor(scene, n) {
    this.scene = scene; this.n = n; this.i = 0; this.a = new Float32Array(n * 12).fill(0); for (let i = 0; i < n; i++) this.a[i * 12 + 7] = -1;
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('d', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { H: { value: 800 }, k: { value: 1 } },
      vertexShader: 'attribute vec4 d;varying vec4 v;uniform float H;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=d.y<0.?0.:min(d.x*projectionMatrix[1][1]*H*.5/max(.12,-m.z),900.);if(d.y<0.)gl_Position=vec4(2.,2.,2.,1.);v=d;}',
      fragmentShader: `precision highp float;varying vec4 v;uniform float k;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;float a=v.y,s=v.z*37.;float t=n(q*2.3+vec2(s,s*.7-a*3.2))*.65+n(q*5.1+vec2(s*1.7,-a*6.))*.35;float w=1.-.6*max(q.y,0.),r=length(vec2(q.x/w,q.y*.82+.12));float f=smoothstep(1.,.05,r+(t-.45)*1.25)*smoothstep(0.,.10,a)*(1.-a*a);float c=f*v.w*(1.15-.55*a);
vec3 o=mix(vec3(.75,.07,.008),vec3(1.,.36,.05),smoothstep(.08,.5,c));o=mix(o,vec3(1.,.80,.42),smoothstep(.5,1.05,c));gl_FragColor=vec4(o*f*(.5+1.9*c)*k,0.);}` });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 6; scene.add(this.o);
  }
  put(p, v, s, T, hot = 1) { const a = this.a, i = (this.i++ % this.n) * 12; a[i] = p[0]; a[i + 1] = p[1]; a[i + 2] = p[2]; a[i + 3] = v[0]; a[i + 4] = v[1]; a[i + 5] = v[2]; a[i + 6] = s; a[i + 7] = 0; a[i + 8] = T; a[i + 9] = Math.random(); a[i + 10] = hot; }
  update(dt, H) {
    const a = this.a, P = this.g.attributes.position, D = this.g.attributes.d; this.m.uniforms.H.value = H;
    for (let i = 0; i < this.n; i++) { const o = i * 12; if (a[o + 7] < 0) { D.array[i * 4 + 1] = -1; continue; } a[o + 7] += dt; const u = a[o + 7] / a[o + 8]; if (u >= 1) { a[o + 7] = -1; D.array[i * 4 + 1] = -1; continue; } const d = Math.exp(-3.2 * dt); a[o + 3] *= d; a[o + 5] *= d; a[o + 4] = a[o + 4] * d + 4.6 * dt; for (let k = 0; k < 3; k++) P.array[i * 3 + k] = a[o + k] += a[o + 3 + k] * dt; D.array[i * 4] = a[o + 6] * (.55 + .75 * u); D.array[i * 4 + 1] = u; D.array[i * 4 + 2] = a[o + 9]; D.array[i * 4 + 3] = a[o + 10]; }
    P.needsUpdate = D.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.o); this.g.dispose(); this.m.dispose(); }
}

// ---- a plain pistol out of blocks: forward is z, up is y, the hand is at the origin
function pistol(env) {
  const steel = new THREE.MeshStandardMaterial({ color: 0x23262a, metalness: .85, roughness: .36, envMap: env, envMapIntensity: .9 }), dull = new THREE.MeshStandardMaterial({ color: 0x141517, metalness: .1, roughness: .78, envMap: env, envMapIntensity: .5 }), hole = new THREE.MeshBasicMaterial({ color: 0x030303 }), g = new THREE.Group(), slide = new THREE.Group();
  const box = (to, m, w, h, l, x, y, z, t = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.set(x, y, z); b.rotation.x = t; b.castShadow = true; to.add(b); return b; };
  box(slide, steel, .027, .026, .186, 0, .056, .062); box(slide, steel, .021, .006, .180, 0, .0715, .062); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) box(slide, dull, .0016, .020, .003, s * .0138, .056, -.020 + i * .0065); box(slide, dull, .004, .006, .006, 0, .077, .148); box(slide, dull, .016, .006, .007, 0, .077, -.024); { const c = new THREE.Mesh(new THREE.CylinderGeometry(.0062, .0062, .004, 14), hole); c.rotation.x = Math.PI / 2; c.position.set(0, .058, .1545); slide.add(c); }
  box(g, dull, .025, .022, .150, 0, .033, .060); box(g, dull, .029, .100, .046, 0, -.022, -.006, .20); box(g, dull, .031, .010, .052, 0, -.072, -.016, .20); box(g, dull, .008, .004, .050, 0, .000, .048); box(g, dull, .008, .026, .004, 0, .011, .073, -.25); box(g, steel, .006, .018, .004, 0, .013, .040, .25); g.add(slide); g.slide = slide; return g;
}

export class Cheat {
  // o: scene, view, snd, brawl, me, foe(), env, low, tip, touch(), steel hits go through the same door as every blow (brawl.land)
  constructor(k, o) {
    Object.assign(this, o); this.k = k; this.gun = k === 'gun'; this.fire = new Fire(o.scene, o.low ? 150 : 240); this.born = 0; this.t = 0; this.wait = .4; this.left = 12; this.load = 0; this.was = false; this.kick = 0; this.burning = new Map();
    if (this.gun) { const f = o.me, rig = f.rig, r = rig.rest.R, J = rig.at; let a = sub(J('f21R'), J('f51R')); a = norm(mad(mad(a, r.k0, -dot(a, r.k0)), r.n0, -dot(a, r.n0))); this.b = rig.b.handR; this.f0 = r.k0; this.a0 = a; this.g0 = mul(r.n0, -.026 * rig.s); this.cap = rig.caps.find(c => c.body === this.b); this.mesh = pistol(o.env); this.mesh.matrixAutoUpdate = false; o.scene.add(this.mesh); this.pose(); }
  }
  dispose() { this.fire.dispose(); if (this.mesh) { this.scene.remove(this.mesh); this.mesh.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); } }

  // the pistol lies along the fist; how far the hand is turned over is taken back half way, so that the sights stay on top
  pose() {
    const F = this.b.dir(this.f0, [0, 0, 0]), T = this.b.dir(this.a0, [0, 0, 0]), W = mad([0, 1, 0], F, -F[1]), w = Math.hypot(...W); let U = w > .25 ? norm(add(mul(T, .25), mul(W, 1 / w))) : T; U = norm(mad(U, F, -dot(U, F))); const X = cross(U, F), o = this.b.point(this.g0, [0, 0, 0]);
    this.F = F; this.U = U; this.O = o; const k = this.kick; this.mesh.matrix.set(X[0], U[0], F[0], o[0] + U[0] * .01 * k, X[1], U[1], F[1], o[1] + U[1] * .01 * k, X[2], U[2], F[2], o[2] + U[2] * .01 * k, 0, 0, 0, 1); this.mesh.slide.position.z = -.030 * sat(k * 1.4); this.mesh.matrixWorldNeedsUpdate = true;
  }
  muzzle() { return add(add(this.O, mul(this.U, .058)), mul(this.F, .160)); }

  // the thumb: up for the body, to the side for the head, down for the legs. One flick or one press is one shot
  hold(H, h, dt) {
    H.drive('R', .02, .93, true); H.drive('L', 0, 0, false); const r = Math.hypot(h[0], h[1]), on = r > .6; if (on && !this.was) this.shoot(Math.abs(h[0]) > .55 ? 'head' : h[1] < 0 ? 'leg' : 'body'); this.was = r > .35 && (on || this.was);
  }
  shoot(at) {
    if (this.wait > 0 || this.load > 0) return; this.wait = .19; this.kick = 1; const foe = this.foe(), o = this.muzzle(), rig = foe.rig, S = Math.random() < .5 ? 'L' : 'R', B = rig.b[at === 'head' ? 'head' : at === 'leg' ? 'thigh' + S : Math.random() < .6 ? 'chest' : 'belly'], d0 = sub([B.x, B.y, B.z], o), far = Math.hypot(...d0), wild = .012 + .010 * this.me.mo.fatigue, u = norm(add(mul(d0, 1 / (far || 1)), mul(V(), wild)));
    // what is in the way first
    let best = null, bt = 30, bp = null; for (const c of rig.caps) { const P = c.wa, D = sub(c.wb, P), w = sub(o, P), b = dot(u, D), e = dot(D, D) + 1e-9, d = dot(u, w), f = dot(D, w), q = e - b * b; let s = clamp(q > 1e-6 ? (f - b * d) / q : 0, 0, 1), t = s * b - d; if (t < 0) continue; const p = mad(o, u, t), k = mad(P, D, s), l = Math.hypot(p[0] - k[0], p[1] - k[1], p[2] - k[2]); if (l > c.r + .006) continue; const T = t - Math.sqrt(Math.max(0, c.r * c.r - l * l)); if (T < bt) { bt = T; best = c; bp = mad(o, u, T); } }
    if (far < .55) { best = rig.caps.find(c => c.body === B) || best; const w = [this.O[0] - B.x, 0, this.O[2] - B.z], l = Math.hypot(w[0], w[2]) || 1; bp = [B.x + w[0] / l * .10, B.y, B.z + w[2] / l * .10]; for (let k = 0; k < 3; k++) u[k] = k === 1 ? 0 : -w[k] / l; }      // held against him
    for (let i = 0; i < 7; i++) this.fire.put(mad(o, this.F, .02 + .03 * i), add(mul(this.F, 3.5 + 3 * Math.random()), mul(V(), .9)), .07 + .11 * Math.random(), .05 + .05 * Math.random(), 1.6); this.bang(); this.view.jolt = Math.max(this.view.jolt || 0, .38); this.b.blow(this.b.x, this.b.y + .05, this.b.z, -u[0] * 2.2, 2.0, -u[2] * 2.2);
    if (best && !foe.dead) { const z = best.part === 'head' ? 'head' : /chest|belly|pelvis/.test(best.part) ? 'body' : 'limb', t = foe.stat.tough; if (z === 'head') foe.brain += (.62 + .30 * Math.random()) / t; else foe.inner += (z === 'body' ? .22 + .10 * Math.random() : .06) / t; this.brawl.land(this.me, foe, { S: 'R', own: 'hand' }, this.cap, best, bp, mul(u, -1), mul(u, 12), 12); }
    if (--this.left <= 0) { this.load = 1.25; this.left = 12; this.tip('장전하는 중', 1.2); }
  }
  bang() {
    const s = this.snd, c = s.c; if (!c || !s.ready) return; const t = c.currentTime, N = (dur, type, f, g, rate = 1) => { const n = c.createBufferSource(), q = c.createBiquadFilter(), a = c.createGain(); n.buffer = s.noise; n.playbackRate.value = rate; q.type = type; q.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0008, t + dur); n.connect(q).connect(a).connect(s.out); n.start(t, Math.random()); n.stop(t + dur + .02); };
    N(.05, 'highpass', 1800, .9); N(.16, 'lowpass', 2600, 1.1); N(.75, 'lowpass', 620, .34, .7); const o = c.createOscillator(), a = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); a.gain.setValueAtTime(1.0, t); a.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(a).connect(s.out); o.start(t); o.stop(t + .18);
  }
  whoosh(k) { const s = this.snd, c = s.c; if (!c || !s.ready) return; const t = c.currentTime, n = c.createBufferSource(), q = c.createBiquadFilter(), a = c.createGain(); n.buffer = s.noise; q.type = 'bandpass'; q.Q.value = .7; q.frequency.setValueAtTime(320, t); q.frequency.exponentialRampToValueAtTime(1300, t + .12); q.frequency.exponentialRampToValueAtTime(260, t + .5); a.gain.setValueAtTime(.001, t); a.gain.exponentialRampToValueAtTime(.55 * k, t + .05); a.gain.exponentialRampToValueAtTime(.001, t + .55); n.connect(q).connect(a).connect(s.out); n.start(t, Math.random()); n.stop(t + .6); }

  // a burning fist has landed: it throws him further, and sets light to him where it struck
  struck(e) {
    if (this.gun || e.by !== this.me || e.kick || e.blocked || e.on.dead) return; const on = e.on, c = on.rig.b.chest, q = Math.min(46, e.J * .9), t = on.stat.tough; c.blow(c.x, c.y + .08, c.z, e.dir[0] * q, q * .22, e.dir[2] * q); if (e.zone === 'head') on.brain += .030 / t; else on.inner += .035 / t;
    const b = this.burning.get(on) || { t: 0, at: e.part }; b.t = Math.min(4.5, b.t + 1.7); b.at = e.part; this.burning.set(on, b); for (let i = 0; i < 16; i++) this.fire.put(add(e.p, mul(V(), .04)), add(mul(e.dir, 1.5 + 2 * Math.random()), mul(V(), 1.6)), .12 + .16 * Math.random(), .22 + .30 * Math.random(), 1.35); this.whoosh(.5 + .5 * sat(e.dmg / 8));
  }
  update(dt) {
    this.t += dt; this.wait -= dt; this.load -= dt; this.kick = Math.max(0, this.kick - dt * 9); if (this.gun) this.pose();
    else {
      this.born += dt * (this.low ? 84 : 130); while (this.born > 1) { this.born--; const b = this.me.rig.b['hand' + (Math.random() < .5 ? 'L' : 'R')], v = Math.hypot(b.vx, b.vy, b.vz); this.fire.put([b.x + R(.045), b.y + R(.035), b.z + R(.045)], [b.vx * .30 + R(.25), b.vy * .30 + .25, b.vz * .30 + R(.25)], .10 + .09 * Math.random() + .012 * Math.min(8, v), .22 + .26 * Math.random(), 1.0 + .3 * sat(v / 8)); }
    }
    for (const [f, b] of this.burning) {
      if (b.t <= 0) { this.burning.delete(f); continue; } b.t -= dt; b.n = (b.n || 0) + dt * (this.low ? 34 : 56) * sat(b.t / 1.2); const C = f.rig.caps; while (b.n > 1) { b.n--; const c = Math.random() < .55 ? C.find(q => q.part === b.at) || C[0] : C.filter(q => /chest|belly|uarm/.test(q.part))[Math.floor(Math.random() * 4)] || C[0], u = Math.random(); this.fire.put([mix(c.wa[0], c.wb[0], u) + R(c.r), mix(c.wa[1], c.wb[1], u) + R(c.r), mix(c.wa[2], c.wb[2], u) + R(c.r)], [R(.2), .5, R(.2)], .13 + .15 * Math.random(), .3 + .35 * Math.random(), .95); }
      if (!f.dead && this.real()) { f.inner += dt * .016 / f.stat.tough; f.pain = Math.min(1, f.pain + dt * .25); if (f.inner >= 1) { this.brawl.end(f); this.brawl.h.over(f); } }
    }
    this.fire.update(dt, this.view.main ? this.view.main.height : 800);
  }
}
