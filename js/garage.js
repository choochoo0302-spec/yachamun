// The third basement of a building nobody finished. Strip lamps, two cars with their headlights on, and a ring made of people holding up their phones.
import * as THREE from 'three';
import { Place, V3, canvas, worn, FONT } from './place.js';
import { rng, TAU } from './math.js';

const FOG = { c: new THREE.Color(0x090b0c), d: .043 }, CARS = [.62, 3.86];

export class Garage extends Place {
  get name() { return 'garage'; }
  get fog() { return FOG; }
  get gaps() { return CARS.map(a => [a, .26]); }

  // concrete: lines, tyre marks, damp, blood that will not soak in
  floor() {
    return { bleed: { hc: 1.25, soak: .003, bump: 1.3, tilt: [1.2, .6] }, size: [23, 21], damp: [.535, .610], rim: [.445, .575], tint: [.47, .485, .50], paint: (x, k, P) => {
      x.lineCap = 'butt';
      x.strokeStyle = '#f00'; x.lineWidth = .11 * k; for (const s of [-1, 1]) { for (let i = -3; i <= 2; i++) { x.beginPath(); x.moveTo(P(i * 2.5 + 1.1), P(s * 2.95)); x.lineTo(P(i * 2.5 + 1.1), P(s * 8)); x.stroke(); } x.beginPath(); x.moveTo(P(-6.5), P(s * 2.95)); x.lineTo(P(6.5), P(s * 2.95)); x.stroke(); }
      // the arrow and the word every car park has
      x.save(); x.translate(P(-.1), P(.0)); x.fillStyle = '#0f0'; x.beginPath(); for (const [a, b] of [[-3.1, -.13], [1.2, -.13], [1.2, -.46], [2.5, 0], [1.2, .46], [1.2, .13], [-3.1, .13]]) x.lineTo(a * k, b * k); x.fill(); x.restore();
      x.save(); x.translate(P(.2), P(1.75)); x.scale(1, 1.0); x.fillStyle = '#f00'; x.font = `900 ${1.05 * k}px "Black Han Sans","Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('천천히', 0, 0); x.restore();
      // rubber
      x.strokeStyle = 'rgba(0,0,255,.5)'; const r = rng(4); for (let i = 0; i < 7; i++) { x.lineWidth = .15 * k; x.beginPath(); const a = r() * 12 - 6, b = r() * 6 - 3; x.moveTo(P(-6.5), P(b)); x.bezierCurveTo(P(-2), P(b + a * .1), P(1), P(b - a * .4), P(6.5), P(b + a * .3)); x.globalAlpha = .25 + .5 * r(); x.stroke(); }
    } };
  }

  reflections(renderer) {
    const s = new THREE.Scene(), add = (g, c, x, y, z, t = 0) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = t; s.add(m); };
    s.background = new THREE.Color(.010, .012, .013); add(new THREE.BoxGeometry(23, 3.2, 21), [.020, .024, .026], 0, 1.6, 0);
    for (const [x, z] of [[-1.35, -1.6], [1.55, -1.6], [-1.35, 1.6], [1.55, 1.6]]) add(new THREE.BoxGeometry(1.25, .05, .16), [9, 10.6, 11], x, 2.6, z); for (const [x, z] of [[-1.35, -8], [1.7, 8.2], [5, -8.2]]) add(new THREE.BoxGeometry(1.25, .05, .16), [5, 6, 6.2], x, 2.6, z);
    add(new THREE.BoxGeometry(21, .10, .06), [.25, 5, 8], 0, 2.62, -5.17); add(new THREE.BoxGeometry(21, .10, .06), [8, .5, 2.1], 0, 2.62, 5.17); for (const x of [-5.85, 5.85]) add(new THREE.BoxGeometry(.06, .10, 9), [5.2, 2.2, .35], x, 2.62, 0);
    for (const a of CARS) for (const q of [-.65, .65]) add(new THREE.SphereGeometry(.14, 8, 6), [34, 32, 29], Math.sin(a) * 5.9 + Math.cos(a) * q, .70, Math.cos(a) * 5.9 - Math.sin(a) * q);
    const P = new THREE.PMREMGenerator(renderer), rt = P.fromScene(s, .0, .1, 40); P.dispose(); s.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); this.env = rt; return rt.texture;
  }

  signs() {
    const add = (t, w, h, p, yaw, lum) => this.sign(t, w, h, p, yaw, lum);
    const F = FONT, r = rng(12);
    [['B3', 11], ['B3', 12], ['B3', 23], ['B3', 24]].forEach(([a, b], i) => {
      const sx = i & 2 ? 1 : -1, sz = i & 1 ? 1 : -1, t = canvas(256, 256, (x, w, h) => { x.fillStyle = '#e9e7df'; x.textAlign = 'center'; x.font = `120px ${F}`; x.fillText(a, w / 2, 122); x.font = `78px ${F}`; x.fillText(String(b), w / 2, 214); worn(x, w, h, 420, r); }); t.colorSpace = THREE.SRGBColorSpace;
      add(t, .52, .52, [sx * 6.1 - sx * .364, 1.86, sz * 5.4], sx > 0 ? -Math.PI / 2 : Math.PI / 2, [.42, .43, .42]); add(t, .52, .52, [sx * 6.1, 1.86, sz * 5.4 - sz * .364], sz > 0 ? Math.PI : 0, [.42, .43, .42]);
    });
    const ex = canvas(512, 256, (x, w, h) => { x.fillStyle = '#0fbf62'; x.fillRect(0, 0, w, h); x.fillStyle = '#f4fff8'; x.textAlign = 'center'; x.font = `132px ${F}`; x.fillText('비상구', w / 2, 172); }); ex.colorSpace = THREE.SRGBColorSpace; add(ex, .66, .31, [-11.36, 2.35, -1.2], Math.PI / 2, [2.1, 2.3, 2.1]);
    // spray paint: a grinning, horned mask of the house, and its name
    const tag = canvas(1024, 512, (x, w, h) => {
      const spray = (pts, wd, col) => { x.lineCap = x.lineJoin = 'round'; for (const [q, a] of [[2.0, .10], [1.35, .25], [1, .95]]) { x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = wd * q; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke(); } x.globalAlpha = 1; };
      x.save(); x.translate(330, 288); x.rotate(-.07); x.font = `250px ${F}`; x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = '#10151a'; x.lineWidth = 34; x.strokeText('야차', 160, 60); x.strokeStyle = '#e9f7f5'; x.lineWidth = 14; x.strokeText('야차', 160, 60); const g = x.createLinearGradient(0, -170, 0, 80); g.addColorStop(0, '#21d6c4'); g.addColorStop(1, '#e23b6d'); x.fillStyle = g; x.fillText('야차', 160, 60); x.restore();
      spray([[60, 400], [330, 440], [720, 400], [960, 430]], 12, '#e23b6d'); for (let i = 0; i < 9; i++) { const a = 90 + r() * 780, b = 380 + r() * 40; spray([[a, b], [a + 2, b + 30 + r() * 70]], 5, i % 2 ? '#21d6c4' : '#e23b6d'); } worn(x, w, h, 260, r);
    }); tag.colorSpace = THREE.SRGBColorSpace; add(tag, 4.2, 2.1, [2.2, 1.72, -10.44], 0, [.52, .54, .55]); add(tag, 3.2, 1.6, [-4.6, 1.75, 10.44], Math.PI, [.34, .35, .36]);
  }

  people(opt) { this.onlookers(opt, [[4.98, 0, 47, .74], [5.72, 0, 50, .50], [6.72, .445, 50, .40], [7.7, 0, 32, .22]], { light: { sky: [.26, .33, .38], ground: [.12, .11, .11], lamps: [[[.10, 1, .05], [.95, 1.05, 1.12]], [[-.72, .45, -.66], [.10, .55, .98]], [[.72, .45, .66], [1.05, .14, .42]]] } }); }

  lights() {
    // headlights: hard, low, from two sides; and the coloured cans hanging off the beams
    this.hang([0xa9bfc6, 0x55504a, .66], { c: 0xe4f5ff, i: 74, d: 13, a: .95, soft: .65, decay: 1.9, p: [.5, 4.6, -.4], at: [0, .4, 0], near: 1.5, far: 8 }, [
      ...CARS.map((a, i) => ({ c: 0xfff1de, i: 30, d: 16, a: .46, soft: .75, decay: 1.35, p: [Math.sin(a) * 5.9, .86, Math.cos(a) * 5.9], at: [0, 1.15, 0], shadow: i ? 0 : 1 })),
      ...[[-4.7, -4.3, 0x2aa8ff, 26], [4.7, 4.3, 0xff7ab8, 13]].map(([x, z, c, i]) => ({ c, i, a: .70, soft: .8, decay: 1.25, p: [x * .96, 2.42, z * .96], at: [-x * .12, 1.12, -z * .12] }))]); this.cans = this.others.slice(2);
  }

  // everything that burns brighter than a picture can hold
  glow_() {
    const t = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, .03, .115), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 9), M = new THREE.Matrix4(), q = new THREE.Quaternion(), on = [[-1.35, -1.6, 0, 1], [1.55, -1.6, 0, 1], [-1.35, 1.6, 0, 1], [1.55, 1.6, 0, .85], [-1.35, -8, 0, .55], [1.7, 8.2, 0, .5], [-8.9, -2.6, 1, .6], [8.9, 2.4, 1, .55], [5, -8.2, 0, .5]]; this.rods = t; this.lampB = on.map(o => o[3]);
    on.forEach(([x, z, r, b], i) => { q.setFromAxisAngle(new V3(0, 1, 0), r * Math.PI / 2); M.compose(new V3(x, 2.592, z), q, new V3(1, 1, 1)); t.setMatrixAt(i, M); t.setColorAt(i, new THREE.Color(3.2 * b, 3.75 * b, 3.9 * b)); }); t.frustumCulled = false; this.scene.add(t);
    this.neon(); this.halos = on.map(([x, z, , b]) => this.spr(x, 2.56, z, 1.9, [.72, .92, 1.], .20 * b));
    for (const a of CARS) for (const s of [-.64, .64]) { const x = Math.sin(a) * 5.86 + Math.cos(a) * s, z = Math.cos(a) * 5.86 - Math.sin(a) * s; this.spr(x, .67, z, 1.5, [1, .95, .86], .85); this.spr(x, .67, z, .30, [6, 5.7, 5.2], 1); }
  }

  // tubes of light: strips taped to the beams and columns, the wash along the walls, and the name of the house bent in glass
  neon() {
    const spr = (...a) => this.spr(...a);
    const H = 3.15, P = [1, .055, .26], C = [.03, .62, 1], A = [1, .42, .06], B = [], add = (x, y, z, hx, hy, hz, c, k) => B.push([x, y, z, hx, hy, hz, c, k]);
    for (const [z, c] of [[-5.4, C], [5.4, P]]) for (const x of [-9, -3.05, 3.05, 9]) add(x, H - .515, z - Math.sign(z) * .236, 2.35, .011, .009, c, 7);
    for (const x of [-6.1, 6.1]) for (const z of [-2.6, 2.6]) add(x - Math.sign(x) * .256, H - .515, z, .009, .011, 1.9, A, 4.6);
    for (const x of [-6.1, 6.1]) for (const z of [-5.4, 5.4]) add(x - Math.sign(x) * .376, 2.02, z - Math.sign(z) * .376, .012, .52, .012, z < 0 ? C : P, 7);
    [[-7.2, [.10, .22, 1]], [0, C], [7.2, [.30, .10, 1]]].forEach(([x, c]) => add(x, H - .13, -10.2, 3.1, .012, .022, c, 5)); [[-7.2, [1, .10, .42]], [0, [1, .055, .20]], [7.2, [1, .26, .05]]].forEach(([x, c]) => add(x, H - .13, 10.2, 3.1, .012, .022, c, 4.6));
    for (const [z, c] of [[-5.2, [.04, .40, 1]], [5.2, [1, .08, .36]]]) for (const s of [-1, 1]) add(s * 11.2, H - .13, z, .022, .012, 3.6, c, 4.4);
    const YA = [[...Array(19)].map((_, i) => [.30 + .22 * Math.cos(i / 18 * TAU), .50 + .24 * Math.sin(i / 18 * TAU)]), [[.68, .02], [.68, .98]], [[.68, .66], [.93, .66]], [[.68, .36], [.93, .36]]], CHA = [[[.22, .96], [.46, .96]], [[.07, .74], [.61, .74]], [[.35, .74], [.30, .50], [.07, .20]], [[.31, .50], [.61, .20]], [[.76, .02], [.76, .98]], [[.76, .50], [1, .50]]], T = [], sz = .43, y0 = H - .515;
    for (const [z, c1, c2] of [[-5.17, P, C], [5.17, C, P]]) { const f = -Math.sign(z); [YA, CHA].forEach((G, q) => { for (const st of G) { const pt = st.map(([u, v]) => [(q * 1.10 - 1.05 + u) * sz * f, y0 + v * sz, z + f * .045]); for (let i = 1; i < pt.length; i++) T.push([pt[i - 1], pt[i], .0115, q ? [1, .62, .20] : c1, 5.2]); } }); const fr = [[-.62, .54], [.62, .54], [.62, 0], [-.62, 0], [-.62, .54]].map(([a, b]) => [a * f, y0 - .035 + b * .94, z + f * .03]); for (let i = 1; i < 5; i++) T.push([fr[i - 1], fr[i], .0075, c2, 3.6]); spr(0, y0 + .2, z + f * .10, 2.1, c1, .08); }
    this.tubes(B, T); for (const l of this.cans) { const p = l.position, c = l.color; spr(p.x, p.y, p.z, .95, [c.r, c.g, c.b], .75); spr(p.x, p.y, p.z, .22, [c.r * 3 + 1, c.g * 3 + 1, c.b * 3 + 1], 1); }
  }

  // haze in the headlights
  air() { super.air(); this.shafts(CARS.flatMap(a => [-.64, .64].map(s => ({ p: [Math.sin(a) * 5.86 + Math.cos(a) * s, .67, Math.cos(a) * 5.86 - Math.sin(a) * s], to: [-Math.sin(a), .035, -Math.cos(a)], r0: .10, r1: 1.15, len: 6.2, c: [1, .96, .88], k: .105 })))); }

  flicker(t) {
    // one tube is on its way out
    const n = Math.sin(t * 1.7) + Math.sin(t * 2.9 + 1) + Math.sin(t * .83 + 2), bad = n > 1.75 ? (Math.sin(t * 61) > -.2 ? 1 : .12) : 1;
    if (bad !== this.badWas) { this.badWas = bad; const b = this.lampB[3] * bad; this.rods.setColorAt(3, new THREE.Color(3.2 * b, 3.75 * b, 3.9 * b)); this.rods.instanceColor.needsUpdate = true; this.halos[3].material.opacity = .20 * b; }
    this.U.flick.value = 1 - .06 * (1 - bad); this.key.intensity = this.keyI * (1 - .13 * (1 - bad));
  }
}
