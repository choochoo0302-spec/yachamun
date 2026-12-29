// The lot behind the market, at night, in the rain. Shutters are down, signs still burn, and everything the lamps touch lies on the wet ground a second time.
import * as THREE from 'three';
import { Place, V3, canvas, FONT } from './place.js';
import { rng, TAU } from './math.js';

const FOG = { c: new THREE.Color(.021, .021, .029), d: .030 }, LAMP = [-5.7, 5.42, -5.0], css = c => `rgb(${c.map(v => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2))).join(',')})`;

export class Alley extends Place {
  get name() { return 'alley'; }
  get fog() { return FOG; }
  get gaps() { return [[.9, .22]]; }
  get soaked() { return 1; }
  get moteTint() { return [.10, .10, .11]; }
  get grounded() { return .30; }

  // old tar, patched, under water
  floor() {
    return { bleed: { hc: .95, soak: 0, bump: 1.9, to: [1.7, -1.45], lean: 3, wash: 1 }, size: [22, 19.2], damp: [.36, .50], rim: [.24, .40], tint: [.235, .235, .245], shine: 1.15, env: .7, spec: .30, glare: .30, rain: true,
      coat: `{float a=n3(vec3(vW*.7,61.)),b=n3(vec3(vW*46.,63.)),c=n3(vec3(vW*95.,65.));diffuseColor.rgb*=.55+.9*b*c*2.;float pa=smoothstep(.0,.03,a-.60);diffuseColor.rgb*=1.-.45*pa;float ed=1.-smoothstep(.0,.02,abs(a-.60));diffuseColor.rgb*=1.-.6*ed;
// the lid of a drain
vec2 q=vW-vec2(1.7,-1.45);float r=length(q);if(r<.40){float rg=smoothstep(.37,.36,r);vec2 g=abs(fract(q*11.)-.5);float pt=smoothstep(.30,.36,max(g.x,g.y))*step(r,.31);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.098,.095)*(1.-.5*pt)*(1.-.8*smoothstep(.012,.0,abs(r-.335))),rg);coatK=rg*.6;}}`,
      rough: 'rgh=mix(rgh,.30,.70);rgh=mix(rgh,.24,coatK);',
      paint: (x, k, P) => { x.lineCap = 'butt'; x.strokeStyle = '#f00'; x.lineWidth = .10 * k; for (let i = -2; i <= 3; i++) { x.beginPath(); x.moveTo(P(i * 2.4 - .8), P(2.7)); x.lineTo(P(i * 2.4 - .8), P(6.5)); x.stroke(); } x.beginPath(); x.moveTo(P(-6.5), P(2.7)); x.lineTo(P(6.5), P(2.7)); x.stroke(); } };
  }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a); return this.around(renderer, [.022, .022, .030], [
      [box(22, 8, 19), [.034, .030, .030], 0, 4, 0], [box(5.4, 2.4, .1), [2.6, 1.9, 1.1], .1, 1.4, -9.4], [box(2.4, 2.3, .1), [1.9, 2.0, 2.2], 6.4, 1.3, 9.4], [box(.1, 2.2, 1.2), [2.6, .4, 1.3], -10.8, 1.1, -3.2], [box(.1, 1.1, .9), [2.6, 3.0, 3.3], 9.8, 1.25, -1.6], [box(.5, .1, .5), [60, 38, 17], ...LAMP],
      ...this.data.signs.map(([, c, , w, h, bg, , , hot]) => [box(w, h, w), bg.map(v => v * 1.8 * hot), ...c])]);
  }

  people(opt) { this.onlookers(opt, [[4.98, 0, 45, .84], [5.72, 0, 48, .62], [6.72, .445, 46, .52], [7.7, 0, 24, .32]], { seed: 57, umbrella: .40, light: { sky: [.13, .14, .19], ground: [.09, .085, .09], lamps: [[[-.62, .60, -.54], [1.12, .80, .46]], [[.02, .22, -1], [.55, .40, .26]], [[.55, .24, .80], [.28, .33, .44]]] } }); this.umbrellas(); }

  // domes of cloth on eight ribs, held over the heads of those who thought of it
  umbrellas() {
    const p = [], c = [], I = [], seg = 16, rings = [0, .30, .62, .86, 1], R = .55; for (const t of rings) for (let i = 0; i < seg; i++) { const mid = i & 1, a = i / seg * TAU, rr = R * t * (1 - (mid ? .07 * t * t : 0)); p.push(Math.sin(a) * rr, .19 * (1 - Math.pow(t, 1.9)) - (mid ? 0 : .018 * t), Math.cos(a) * rr); const k = mid ? 1 : .72; c.push(k, k, k); }
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + (i + 1) % seg; I.push(a, a + seg, b, b, a + seg, b + seg); }
    const tube = (y0, y1, r) => { const b = p.length / 3; for (const y of [y0, y1]) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; p.push(Math.sin(a) * r, y, Math.cos(a) * r); c.push(.35, .35, .36); } for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; I.push(b + i, b + j, b + 5 + i, b + j, b + 5 + j, b + 5 + i); } }; tube(-.80, .26, .0065); tube(-.98, -.80, .016);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(I); g.computeVertexNormals();
    const who = this.crowd.spots.filter(o => o.um), r = rng(15), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .34, envMap: this.env.texture, envMapIntensity: 1.3 }), who.length), O = new THREE.Object3D(), C = [[.018, .018, .021], [.018, .018, .021], [.020, .035, .085], [.17, .015, .022], [.40, .41, .40], [.022, .075, .055], [.36, .22, .03], [.09, .04, .11]];
    who.forEach((o, i) => { const s = Math.sin(o.a), k = Math.cos(o.a); O.position.set(o.x + s * .10 + k * .13, o.y + 1.90 * o.s + .06 * r(), o.z + k * .10 - s * .13); O.rotation.set((r() - .3) * .26, r() * TAU, (r() - .5) * .22); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i, new THREE.Color(...C[Math.floor(r() * C.length)])); }); m.frustumCulled = false; this.scene.add(m); if (this.low && this.mirror) this.mirror.hide.push(m);
    // whoever stands where the camera stands folds his umbrella up
    m.material.onBeforeCompile = S => { S.vertexShader = S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed*=smoothstep(.95,1.5,distance((modelMatrix*instanceMatrix)[3].xz,cameraPosition.xz));'); };
  }

  lights() {
    this.hang([0x7f88a8, 0x4a4038, .60], { c: 0xffcb92, i: 270, d: 16, a: .72, soft: .75, decay: 1.75, p: LAMP, at: [0, .4, 0], near: 3, far: 13 }, [
      { c: 0xffd4a0, i: 20, d: 17, a: .75, soft: .9, decay: 1.2, p: [.1, 1.9, -8.9], at: [0, 1.15, 0] }, { c: 0xdce8ff, i: 21, d: 17, a: .75, soft: .9, decay: 1.2, p: [6.4, 2.1, 8.8], at: [0, 1.15, 0] },
      { c: 0xff4a98, i: 17, d: 17, a: .70, soft: .9, decay: 1.2, p: [-10.2, 1.7, -2.4], at: [0, 1.15, 0] }, { c: 0xb9d8ff, i: 15, d: 16, a: .70, soft: .9, decay: 1.2, p: [9.4, 1.6, -1.6], at: [0, 1.15, 0] }]);
  }

  // every sign on one sheet
  signs() {
    const S = this.data.signs, W = 2048, H = 1024, K = 168, at = new Map(); let x0 = 4, y0 = 4, row = 0; for (const [t, , , w, h] of [...S].sort((a, b) => b[4] - a[4])) { if (at.has(t)) continue; const a = Math.round(w * K), b = Math.round(h * K); if (x0 + a > W - 4) { x0 = 4; y0 += row + 6; row = 0; } at.set(t, [x0, y0, a, b]); x0 += a + 6; row = Math.max(row, b); }
    const tex = canvas(W, H, x => { const seen = new Set(); for (const [t, , , , , bg, fg, up] of S) { if (seen.has(t)) continue; seen.add(t); const [a, b, w, h] = at.get(t); x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); x.fillStyle = css(bg); x.fillRect(a, b, w, h);
      // the tubes behind the sheet show through; the edges are darker and dirtier
      const g = x.createLinearGradient(a, b, up ? a + w : a, up ? b : b + h); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(.28, 'rgba(255,255,255,.12)'); g.addColorStop(.5, 'rgba(0,0,0,.05)'); g.addColorStop(.72, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); x.fillStyle = g; x.fillRect(a, b, w, h);
      x.fillStyle = css(fg); x.textAlign = 'center'; x.textBaseline = 'middle'; if (up) { const L = [...t], s = Math.min(w * .82, h / L.length * .92); x.font = `${s}px ${FONT}`; L.forEach((q, i) => x.fillText(q, a + w / 2, b + h * (i + .5) / L.length + s * .05)); } else { x.font = `${h * .80}px ${FONT}`; x.letterSpacing = `${h * .06}px`; x.fillText(t, a + w / 2, b + h * .55, w * .92); x.letterSpacing = '0px'; }
      x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 5; x.strokeRect(a, b, w, h); x.restore(); } }); tex.colorSpace = THREE.SRGBColorSpace;
    const p = [], u = [], c = [], I = []; for (const [t, q, yaw, w, h, , , , hot] of S) { const [a, b, A, B] = at.get(t), k = p.length / 3, s = Math.sin(yaw), n = Math.cos(yaw); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(q[0] + n * i * w / 2 + s * .012, q[1] + j * h / 2, q[2] - s * i * w / 2 + n * .012); u.push((a + A * (i + 1) / 2) / W, 1 - (b + B * (1 - j) / 2) / H); c.push(hot, hot, hot); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(I); this.board = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, color: new THREE.Color(2.3, 2.3, 2.3) })); this.board.frustumCulled = false; this.scene.add(this.board); this.weak = S.map((s, i) => s[0] === '당구장' ? i : -1).filter(i => i >= 0);
  }

  glow_() {
    const l = new THREE.Mesh(new THREE.BoxGeometry(.46, .03, .20), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 10.4, 5), fog: false })); l.position.set(LAMP[0], LAMP[1] + .06, LAMP[2]); l.rotation.y = -.7; this.scene.add(l); const list = [[...LAMP, 3.2, 1.6, .98, .42], [...LAMP, .9, 4, 2.7, 1.3]];
    for (const [, q, , w, h, bg, , , hot] of this.data.signs) list.push([...q, Math.max(w, h) * 1.7, ...bg.map(v => Math.min(.5, v * .30 * hot + .01))]); list.push([.1, 1.6, -9.0, 4.4, .30, .22, .12], [6.4, 1.5, 9.1, 2.8, .20, .22, .25], [-10.6, 1.2, -3.2, 2.2, .36, .06, .18], [9.6, 1.3, -1.6, 1.8, .24, .28, .32]); this.dots(list);
  }

  air() { super.air(); this.shafts([{ p: LAMP, to: [.62, -.62, .55], r0: .12, r1: 3.0, len: 8.2, n: 28, c: [1, .66, .30], k: .13 }]); }
  more() { this.rain(this.low ? 1400 : 2600, [[LAMP, [7.5, 4.8, 2.1]], [[.1, 1.8, -8.6], [2.6, 1.9, 1.1]], [[6.4, 2, 8.6], [1.9, 2.1, 2.5]]], [.045, .050, .062]); }
  things() { this.litter({ bottles: 14, cans: 12, cups: 6, stubs: 30 }); }

  flicker(t) {
    // a tube in the billiard hall's sign has had enough
    const n = Math.sin(t * 1.3) + Math.sin(t * 2.3 + 1) + Math.sin(t * .71 + 2), k = n > 1.5 ? (Math.sin(t * 53) > -.1 ? 1 : .15) : 1; if (k !== this.was) { this.was = k; const c = this.board.geometry.attributes.color; for (const i of this.weak) for (let j = 0; j < 4; j++) c.setXYZ(i * 4 + j, k, k, k); c.needsUpdate = true; }
  }
}
