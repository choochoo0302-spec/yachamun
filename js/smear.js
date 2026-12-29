// The smear a fast fist leaves on the eye: skin colour drawn out along its last few hundredths of a second.
import * as THREE from 'three';
import { sat } from './math.js';
const N = 9, HIST = 6;
export class Smear {
  constructor(scene, tint, veil = 1) {
    const g = this.g = new THREE.BufferGeometry(), n = N * 2 * 2; this.pos = new Float32Array(n * 3); this.tan = new Float32Array(n * 3); this.dat = new Float32Array(n * 3);
    for (const [k, a] of [['position', this.pos], ['tan', this.tan], ['dat', this.dat]]) g.setAttribute(k, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
    const ix = []; for (let f = 0; f < 2; f++) for (let i = 0; i < N - 1; i++) { const a = (f * N + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tint: { value: tint }, veil: { value: veil } },
      vertexShader: 'attribute vec3 tan;attribute vec3 dat;varying vec3 vD;void main(){vec4 p=viewMatrix*vec4(position,1.);vec2 t=(mat3(viewMatrix)*tan).xy;float l=length(t);t=l>1e-5?t/l:vec2(1.,0.);p.xy+=vec2(-t.y,t.x)*dat.x*.043;p.z-=.02;vD=dat;gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform vec3 tint;uniform float veil;varying vec3 vD;void main(){float e=1.-vD.x*vD.x;float a=vD.z*e*(1.-vD.y)*(1.-vD.y)*smoothstep(0.,.12,vD.y+.06);gl_FragColor=vec4(tint*(.55+.45*e),a*veil);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.m.frustumCulled = false; this.m.renderOrder = 4; scene.add(this.m); this.h = [[], []]; this.a = [0, 0];
  }
  // once per physics step
  push(f, dt) { ['L', 'R'].forEach((S, i) => { const b = f.rig.b['hand' + S], h = this.h[i], k = f.mo.strike; h.unshift([b.x, b.y, b.z]); if (h.length > HIST) h.pop(); const v = Math.hypot(b.vx, b.vy, b.vz), go = k && k.S === S && k.state !== 'load' ? 1 : 0; this.a[i] += (sat((v - 3.6) / 6) * .52 * go - this.a[i]) * .6; }); }
  draw() {
    let any = false;
    for (let f = 0; f < 2; f++) { const h = this.h[f], a = h.length < 5 ? 0 : this.a[f]; if (a > .02) any = true;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1) * 2.6, j = Math.min(3, Math.floor(u)), t = u - j, P = k => h[Math.max(0, Math.min(h.length - 1, k))] || [0, -9, 0], p0 = P(j - 1), p1 = P(j), p2 = P(j + 1), p3 = P(j + 2), o = (f * N + i) * 6;
        for (let k = 0; k < 3; k++) { const A = 2 * p1[k], B = p2[k] - p0[k], C = 2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k], D = -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k], x = .5 * (A + B * t + C * t * t + D * t * t * t), d = .5 * (B + 2 * C * t + 3 * D * t * t); this.pos[o + k] = this.pos[o + 3 + k] = x; this.tan[o + k] = this.tan[o + 3 + k] = d; }
        this.dat[o] = -1; this.dat[o + 3] = 1; this.dat[o + 1] = this.dat[o + 4] = i / (N - 1); this.dat[o + 2] = this.dat[o + 5] = a;
      } }
    this.m.visible = any; if (any) for (const k of ['position', 'tan', 'dat']) this.g.attributes[k].needsUpdate = true;
  }
  dispose(scene) { scene.remove(this.m); this.g.dispose(); this.m.material.dispose(); }
}
