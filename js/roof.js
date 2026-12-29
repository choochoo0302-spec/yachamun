// The roof of a five-storey house at night: green waterproof paint, a water tank, jars, strings of bulbs, and the whole city round it.
import * as THREE from 'three';
import { Place, V3, canvas, worn, FONT } from './place.js';
import { rng, TAU } from './math.js';

const FOG = { c: new THREE.Color().setRGB(.0132, .0172, .0348), d: .016 }, WORK = [.62, 3.86], NEON = -9.25;
// the wires between the four poles, sagging, and the bulbs on them (the same sum as in the model)
const POLES = [[-6.6, -6.0], [6.6, -6.2], [6.7, 6.2], [-6.7, 6.1]], BULBS = [[0, 2, .75], [1, 3, .70], [0, 1, .35], [1, 2, .40], [2, 3, .35], [3, 0, .40]].flatMap(([a, b, s]) => Array.from({ length: 12 }, (_, i) => { const t = (2 * i + 1) / 24, A = POLES[a], B = POLES[b]; return [A[0] + (B[0] - A[0]) * t, 3.925 - s * 4 * t * (1 - t), A[1] + (B[1] - A[1]) * t]; }));

export class Roof extends Place {
  get name() { return 'roof'; }
  get fog() { return FOG; }
  get far() { return { lat: [-14, 38], gain: 2.2 }; }
  get gaps() { return WORK.map(a => [a, .20]); }

  floor() {
    return { bleed: { hc: 1.2, soak: .001, bump: 1.8, tilt: [-1.0, 1.0] }, size: [21.2, 19.6], damp: [.565, .625], rim: [.49, .60], tint: [.62, .63, .60], shine: .8, env: .5, spec: .7, glare: 1.6,
      // the paint: two coats, rubbed through where people walk, blistered, darker where water stands
      coat: `{float a=n3(vec3(vW*.85,21.)),b=n3(vec3(vW*3.4,23.)),e=n3(vec3(vW*17.,25.));float gone=smoothstep(.655,.70,a*.45+b*.37+e*.18);coatK=1.-gone;vec3 g=mix(vec3(.026,.088,.058),vec3(.045,.128,.084),smoothstep(.25,.75,b*.6+e*.4));g*=.62+.55*a;float seam=1.-smoothstep(.012,.022,abs(mod(vW.x+.35,2.1)-1.05));g*=1.-.35*seam;g=mix(g,vec3(.085,.095,.075),.45*smoothstep(.55,.75,n3(vec3(vW*1.9,31.))));float lip=smoothstep(.0,.5,coatK)*(1.-smoothstep(.5,1.,coatK));diffuseColor.rgb=mix(diffuseColor.rgb*.8,g*(.8+.45*fine),coatK);diffuseColor.rgb*=1.-.4*lip;}`,
      rough: 'rgh=mix(rgh,.40+.22*(fine-.5)+.16*(1.-big),coatK);',
      // somebody once marked a court for kicking a ball about
      paint: (x, k, P) => { x.lineCap = 'butt'; x.strokeStyle = '#f00'; x.lineWidth = .075 * k; x.strokeRect(P(-5.2), P(-2.7), 10.4 * k, 5.4 * k); x.beginPath(); x.moveTo(P(0), P(-2.7)); x.lineTo(P(0), P(2.7)); x.stroke(); x.strokeStyle = '#0f0'; x.lineWidth = .06 * k; x.beginPath(); x.arc(P(0), P(0), 1.35 * k, 0, 7); x.stroke(); } };
  }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a), ball = new THREE.SphereGeometry(.16, 8, 6); return this.around(renderer, [.018, .020, .034], [
      [box(60, 4, 60), [.050, .040, .046], 0, 0, 0], ...BULBS.map(p => [ball, [10, 6.2, 2.8], ...p]), [box(3.6, 1.7, .1), [7, .9, 2.4], 2.35, 4.0, NEON], [box(5.8, .09, .09), [.4, 6, 9], 2.35, 3.05, NEON], [box(5.8, .09, .09), [.4, 6, 9], 2.35, 4.95, NEON], ...WORK.flatMap(a => [-.27, .27].map(s => [box(.29, .19, .06), [34, 36, 38], Math.sin(a) * 6.2 + Math.cos(a) * s, 2.35, Math.cos(a) * 6.2 - Math.sin(a) * s, a]))]);
  }

  people(opt) { this.onlookers(opt, [[4.98, 0, 45, .80], [5.72, 0, 48, .56], [6.72, .445, 48, .46], [7.7, 0, 26, .26]], { seed: 71, light: { sky: [.20, .21, .30], ground: [.10, .12, .10], lamps: [[[.05, 1, 0], [1.30, .94, .58]], [[.22, .38, -.92], [.46, .10, .20]], [[-.45, .30, .85], [.10, .20, .36]]] } }); }

  lights() {
    this.hang([0x6f7fae, 0x2f4a3a, .62], { c: 0xffd6a0, i: 78, d: 13, a: .98, soft: .7, decay: 1.9, p: [.3, 4.7, .5], at: [0, .4, 0], near: 1.5, far: 8 }, [
      ...WORK.map((a, i) => ({ c: 0xeaf3ff, i: 30, d: 17, a: .62, soft: .8, decay: 1.35, p: [Math.sin(a) * 6.2, 2.35, Math.cos(a) * 6.2], at: [0, .95, 0], shadow: i ? 0 : 1 })),
      { c: 0xff3a78, i: 44, d: 17, a: .60, soft: .9, decay: 1.15, p: [2.2, 3.9, NEON + .4], at: [0, 1.2, 0] }, { c: 0x86a4ff, i: 5.5, d: 22, a: .55, soft: 1, decay: 1.0, p: [-8.4, 5.6, 9.4], at: [0, 1.3, 0] }]);
  }

  glow_() {
    // bulbs: a hot heart and a soft ring each
    const g = new THREE.InstancedMesh(new THREE.SphereGeometry(.030, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(11, 7.2, 3.6), fog: false }), BULBS.length), M = new THREE.Matrix4(); BULBS.forEach((p, i) => g.setMatrixAt(i, M.makeTranslation(...p))); g.frustumCulled = false; this.scene.add(g);
    this.dots(BULBS.map(p => [...p, .85, 1.5, .86, .36]));
    // the name on the old billboard frame, and strips of light along the wall
    const T = [], B = [], z = NEON + .22, S = 1.62, PINK = [1, .055, .26], CYAN = [.03, .62, 1], AMB = [1, .42, .06]; Place.letters().forEach((L, q) => { for (const st of L) { const p = st.map(([u, v]) => [2.35 + (q * 1.16 - 1.09 + u) * S, 3.18 + v * S, z]); for (let i = 1; i < p.length; i++) T.push([p[i - 1], p[i], .030, PINK, 5.4]); } });
    for (const y of [3.05, 4.95]) T.push([[-.55, y, z - .02], [5.25, y, z - .02], .018, CYAN, 5]);
    for (const [q, c] of [[-3.2, CYAN], [4.6, PINK]]) B.push([-10.43, 1.10, q, .009, .011, 2.4, c, 5]); for (const [q, c] of [[-6.4, PINK], [5.6, CYAN]]) B.push([10.43, 1.10, q, .009, .011, 2.2, c, 5]); for (const [q, c] of [[-1.8, CYAN], [3.4, AMB]]) B.push([q, 1.10, 9.63, 2.4, .011, .009, c, 5]);
    this.tubes(B, T); this.spr(2.35, 4.0, z + .3, 7.5, PINK, .16);
    const l = new THREE.InstancedMesh(new THREE.BoxGeometry(.29, .19, .02), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9.4, 10), fog: false }), 4), O = new THREE.Object3D(); let i = 0;
    for (const a of WORK) for (const s of [-.27, .27]) { O.position.set(Math.sin(a) * 6.22 + Math.cos(a) * s, 2.35, Math.cos(a) * 6.22 - Math.sin(a) * s); O.rotation.set(0, a, 0); O.updateMatrix(); l.setMatrixAt(i++, O.matrix); this.spr(Math.sin(a) * 6.12 + Math.cos(a) * s, 2.35, Math.cos(a) * 6.12 - Math.sin(a) * s, 1.5, [.86, .93, 1], .62); } l.frustumCulled = false; this.scene.add(l);
  }

  air() { super.air(); this.shafts(WORK.flatMap(a => [-.27, .27].map(s => ({ p: [Math.sin(a) * 6.15 + Math.cos(a) * s, 2.33, Math.cos(a) * 6.15 - Math.sin(a) * s], to: [-Math.sin(a), -.22, -Math.cos(a)], r0: .13, r1: 1.3, len: 5.6, c: [.86, .93, 1], k: .09 })))); }
  things() { this.litter({ bottles: 20, cans: 16, cups: 14, stubs: 70, papers: 3 }); }
}
