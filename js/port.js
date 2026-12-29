// A yard at the container harbour past midnight: walls of boxes, two light towers, a bulb in an open one, and over the quay the cranes and the bay.
import * as THREE from 'three';
import { Place, V3, canvas, worn, FONT } from './place.js';
import { rng, TAU } from './math.js';

const FOG = { c: new THREE.Color(.0150, .0180, .0290), d: .0095 };
// the heads of the towers: four warm ones by the way out, two cold ones in the corner across [x, y, z, facing]
const A = [[8.308, 5.385, 7.584, -2.3934], [7.853, 5.385, 8.006, -2.3934], [7.399, 5.385, 8.427, -2.3934], [6.945, 5.385, 8.849, -2.3934]], B = [[-7.638, 4.685, -7.102, .7921], [-7.203, 4.685, -7.543, .7921]];
const CRANES = [-19, 17], HIGH = CRANES.flatMap(x => [[x - 7.5, 25.6, 20.9], [x + 7.5, 25.6, 20.9], [x - 2.2, 27.2, 10], [x + 2.2, 27.2, 14], [x, 28, 34], [x, 28, 44], [x, 28, 54], [x - 7.5, 9.6, 20.7], [x + 7.5, 9.6, 20.7]]), OPEN = [10.6, 1.35, -2.35];

export class Port extends Place {
  get name() { return 'port'; }
  get fog() { return FOG; }
  get far() { return { lat: [-14, 38], gain: 2.5 }; }
  get gaps() { return [[.748, .24], [3.93, .24], [5.498, .22]]; }
  get grounded() { return .30; }

  // old concrete, black with rubber, rain standing where the lorries have worn it down
  floor() {
    return { bleed: { hc: 1.25, soak: .003, bump: 1.3, tilt: [.9, 1.1] }, size: [26.4, 24.4], damp: [.565, .625], rim: [.475, .600], tint: [.50, .50, .495], shine: 1, env: .5, spec: .75, glare: 1.7,
      coat: `{float a=n3(vec3(vW*.42,121.)),b=n3(vec3(vW*1.7,123.)),e=n3(vec3(vW*7.,125.));diffuseColor.rgb*=.72+.42*a+.18*(b-.5);float lane=smoothstep(.62,.95,1.-abs(fract(vW.x*.215+.17+.03*b)-.5)*2.);diffuseColor.rgb*=1.-.34*lane*smoothstep(.25,.6,a+.3*e);float jx=1.-smoothstep(.010,.020,abs(mod(vW.x+2.2,4.4)-2.2)),jz=1.-smoothstep(.010,.020,abs(mod(vW.y+1.9,4.1)-2.05));diffuseColor.rgb*=1.-.55*max(jx,jz);}`,
      paint: (x, k, P) => {
        x.lineCap = 'butt'; x.strokeStyle = '#0f0'; x.lineWidth = .12 * k; for (const s of [-1, 1]) x.strokeRect(P(-6.1), P(s > 0 ? 1.05 : -3.5), 12.2 * k, 2.45 * k);
        for (let i = 0; i < 11; i++) { x.beginPath(); x.moveTo(P(-6.0 + i * 1.2), P(-.62)); x.lineTo(P(-5.35 + i * 1.2), P(.62)); x.lineWidth = .20 * k; x.stroke(); }
        const say = (t, a, b, px, q) => { x.save(); x.translate(P(a), P(b)); x.rotate(q); x.fillStyle = '#f00'; x.font = `900 ${px * k}px "Black Han Sans","Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore(); };
        say('가-07', 3.7, 2.28, 1.45, 0); say('가-06', -3.7, -2.28, 1.45, Math.PI); say('서행', -8.6, 1.6, 1.3, Math.PI / 2);
      } };
  }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a), wall = (w, h, c, x, y, z, yaw = 0) => [box(w, h, .1), c, x, y, z, yaw];
    return this.around(renderer, [.016, .020, .033], [
      wall(12.2, 2.5, [.012, .040, .105], -6.3, 1.3, -9.3), wall(12.2, 2.5, [.20, .060, .012], -6.3, 3.9, -9.3), wall(12.2, 2.5, [.12, .125, .12], -6.3, 6.5, -9.3), wall(12.2, 2.5, [.014, .066, .038], 6.0, 1.3, -9.3), wall(12.2, 2.5, [.060, .010, .014], 6.0, 3.9, -9.3), wall(12.2, 2.5, [.012, .040, .105], 6.0, 6.5, -9.3),
      wall(12.2, 2.5, [.20, .058, .010], -9.9, 1.3, -.4, Math.PI / 2), wall(13, 5, [.10, .05, .045], 10.6, 2.6, -1, Math.PI / 2), wall(2.2, 2.1, [2.6, 1.5, .70], 10.5, 1.3, -2.35, Math.PI / 2),
      ...A.map(([x, y, z, a]) => [box(.42, .32, .06), [46, 38, 27], x, y, z, a]), ...B.map(([x, y, z, a]) => [box(.42, .32, .06), [28, 33, 40], x, y, z, a]), ...CRANES.map(x => [box(16, 1.1, .5), [.05, .04, .05], x, 13.2, 21.5]), ...HIGH.map(p => [new THREE.SphereGeometry(.7, 6, 5), [9, 6, 3], ...p])]);
  }

  people(opt) {
    const G = this.gaps, near = (a, c, w) => Math.abs(((a - c + Math.PI * 3) % TAU) - Math.PI) < w;
    this.onlookers(opt, [[4.98, 0, 45, .88], [5.72, 0, 48, .66], [6.72, .445, 48, .54], [7.8, 0, 28, .40], [a => 10.75 / Math.max(.6, Math.abs(Math.sin(a))), 2.59, 104, .50]], { seed: 131, gap: (a, k) => k === 4 ? !near(a, 4.75, .50) : k > 0 && G.some(([c, w]) => near(a, c, k === 1 ? w * .65 : w)), light: { foot: .60, sky: [.13, .16, .25], ground: [.16, .155, .15], lamps: [[[.62, .55, .58], [1.05, .82, .56]], [[-.6, .48, -.62], [.42, .54, .70]], [[-.35, .5, .8], [.34, .19, .09]]] } });
  }

  lights() {
    this.hang([0x7c90b8, 0x56514a, 1.0], { c: 0xffdcae, i: 400, d: 30, a: .60, soft: .6, decay: 1.7, p: [7.63, 5.5, 8.22], at: [0, .5, 0], near: 3, far: 20, blur: 4 }, [
      { c: 0xc8dcff, i: 215, d: 26, a: .62, soft: .7, decay: 1.7, p: [-7.42, 4.8, -7.32], at: [0, .7, 0], shadow: 1 },
      { c: 0xff9a4c, i: 19, d: 34, a: .62, soft: 1, decay: 1.0, p: [-10, 9.5, 13], at: [0, 1, 0] }, { c: 0xffa25a, i: 23, d: 16, a: .60, soft: 1, decay: 1.25, p: [10.1, 1.7, -2.35], at: [0, 1.0, 0] }]);
  }

  signs() {
    const r = rng(71), say = (t, col, w, h, px, n, font = FONT) => canvas(w, h, (x, W, H) => { x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${px}px ${font}`; x.fillText(t, W / 2, H / 2 + px * .05); worn(x, W, H, n, r); });
    const line = say('야차해운', '#e6e2d6', 1024, 280, 232, 520), code = t => canvas(512, 160, (x, W) => { x.fillStyle = '#e4e2da'; x.textAlign = 'right'; x.font = '700 62px "Gothic A1",sans-serif'; x.fillText(t, W - 8, 62); x.font = '700 44px "Gothic A1",sans-serif'; x.fillText('45G1', W - 8, 118); });
    this.sign(line, 6.4, 1.75, [-6.3, 3.90, -9.335], 0, [.60, .55, .47]); this.sign(line, 5.6, 1.53, [6.2, 6.48, -9.335], 0, [.34, .34, .36]); this.sign(line, 5.0, 1.37, [-13.16, 3.9, 6.2], Math.PI / 2, [.22, .20, .18]);
    for (const [t, x, y, z, yaw] of [['YCMU 204417 3', -1.55, 2.12, -9.335, 0], ['YCMU 118052 6', 10.9, 2.12, -9.335, 0], ['YCMU 730914 0', -1.55, 4.72, -9.335, 0]]) this.sign(code(t), 1.5, .47, [x, y, z], yaw, [.5, .48, .45]);
    // somebody with a spray can and an hour to himself
    const tag = canvas(1024, 420, (x, w, h) => { x.save(); x.translate(w / 2, h / 2 + 26); x.rotate(-.04); x.font = `285px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = '#0b0d10'; x.lineWidth = 38; x.strokeText('야차문', 0, 0); const g = x.createLinearGradient(0, -140, 0, 140); g.addColorStop(0, '#f4f6f2'); g.addColorStop(.5, '#7fd8ff'); g.addColorStop(1, '#2a56ff'); x.fillStyle = g; x.fillText('야차문', 0, 0); x.fillStyle = 'rgba(120,190,255,.8)'; for (let i = 0; i < 9; i++) x.fillRect(-350 + i * 86 + 24 * r(), 96, 5, 30 + 80 * r()); x.restore(); worn(x, w, h, 200, r); });
    this.sign(tag, 5.2, 2.13, [-9.915, 1.36, .2], Math.PI / 2, [.66, .58, .48]);
  }

  glow_() {
    const O = new THREE.Object3D(), head = (L, c) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(.43, .33, .02), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), fog: false }), L.length); L.forEach(([x, y, z, a], i) => { O.position.set(x + Math.sin(a) * .015, y - .005, z + Math.cos(a) * .015); O.rotation.set(.42, a, 0, 'YXZ'); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.frustumCulled = false; this.scene.add(m); };
    head(A, [11, 9.2, 6.6]); head(B, [8.2, 9.4, 11]); this.dots([...A.map(([x, y, z, a]) => [x + Math.sin(a) * .1, y, z + Math.cos(a) * .1, 2.0, 1.1, .90, .62]), ...B.map(([x, y, z, a]) => [x + Math.sin(a) * .1, y, z + Math.cos(a) * .1, 1.8, .70, .86, 1.1])]);
    for (const [L, c, o] of [[A, [1, .86, .62], .30], [B, [.72, .87, 1], .30]]) { const x = L.reduce((s, p) => s + p[0], 0) / L.length, z = L.reduce((s, p) => s + p[2], 0) / L.length; this.spr(x * .985, L[0][1], z * .985, 5.2, c, o); }
    // lamps on the cranes, red ones on their tops, and along the ship
    this.dots([...HIGH.map(p => [...p, 5.5, 1.6, 1.0, .46]), ...CRANES.map(x => [x, 41.4, 28.6, 5.5, 2.2, .10, .05]), ...Array.from({ length: 5 }, (_, i) => [48 + i * 8, 11.2, 42.5, 3.4, 1.0, .74, .42])]);
    this.spr(OPEN[0] + .3, OPEN[1] + .25, OPEN[2], 3.6, [1, .62, .30], .26); this.spr(OPEN[0] + 2.3, 2.12, OPEN[2], .9, [1, .74, .42], .9);
  }

  air() { super.air(); this.shafts([...A.map(([x, y, z, a]) => ({ p: [x + Math.sin(a) * .06, y - .02, z + Math.cos(a) * .06], to: [-x, -y + .2, -z], r0: .20, r1: 1.9, len: 9.5, c: [1, .84, .60], k: .050 })), ...B.map(([x, y, z, a]) => ({ p: [x + Math.sin(a) * .06, y - .02, z + Math.cos(a) * .06], to: [-x, -y + .4, -z], r0: .20, r1: 1.8, len: 8.6, c: [.70, .85, 1], k: .062 }))]); }
  things() { this.litter({ cones: 4, bottles: 16, cans: 18, cups: 12, stubs: 70, papers: 6 }); }
}
