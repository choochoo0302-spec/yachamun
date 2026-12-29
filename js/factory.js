// A works hall nobody has worked in for years, by day. Half the roof has gone, and the sun walks across the floor.
import * as THREE from 'three';
import { Place, V3, canvas, worn, FONT } from './place.js';
import { rng, TAU } from './math.js';

const FOG = { c: new THREE.Color(.36, .355, .33), d: .0085 }, SKY = new THREE.Color(1.15, 1.42, 1.80), SUN = [0.3732, -0.8886, 0.2666], FAR = 34, HALF = .272;
// the sheets that have gone: three corners of each
const HOLES = [[[-8.86,6.27,-7.3],[-7.09,6.27,-7.3],[-8.86,5.54,-10.95]],[[-3.54,7.74,-0.0],[-1.77,7.74,-0.0],[-3.54,7.01,-3.65]],[[-1.77,7.74,-0.0],[0.0,7.74,-0.0],[-1.77,7.01,-3.65]],[[0.0,7.74,-0.0],[1.77,7.74,-0.0],[0.0,7.01,-3.65]],[[5.31,7.01,-3.65],[7.09,7.01,-3.65],[5.31,6.27,-7.3]],[[-7.09,7.74,0.0],[-5.31,7.74,0.0],[-7.09,7.01,3.65]],[[-7.09,7.01,3.65],[-5.31,7.01,3.65],[-7.09,6.27,7.3]],[[-5.31,7.74,0.0],[-3.54,7.74,0.0],[-5.31,7.01,3.65]],[[-1.77,6.27,7.3],[0.0,6.27,7.3],[-1.77,5.54,10.95]],[[0.0,7.01,3.65],[1.77,7.01,3.65],[0.0,6.27,7.3]],[[1.77,7.01,3.65],[3.54,7.01,3.65],[1.77,6.27,7.3]],[[1.77,6.27,7.3],[3.54,6.27,7.3],[1.77,5.54,10.95]],[[7.09,7.74,0.0],[8.86,7.74,0.0],[7.09,7.01,3.65]]];

export class Factory extends Place {
  get name() { return 'factory'; }
  get fog() { return FOG; }
  get back() { return SKY; }
  get shiny() { return false; }
  get grounded() { return .30; }
  get trail() { return [1.9, .55]; }
  get moteTint() { return [1.5, 1.32, 1.0]; }

  // dust over oil over paint
  floor() {
    return { bleed: { hc: 1.4, soak: .010, bump: 1.6 }, size: [24.8, 21.2], damp: [2, 3], rim: [2, 3], tint: [.80, .75, .67], env: .12,
      coat: `{float a=n3(vec3(vW*.55,41.)),b=n3(vec3(vW*2.3,43.)),e=n3(vec3(vW*9.,45.)),d=smoothstep(.30,.72,a*.5+b*.3+e*.2);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.375,.31)*(.72+.42*fine),d*.62);float o=smoothstep(.66,.80,n3(vec3(vW*.8+3.,51.))*.6+b*.4);diffuseColor.rgb*=1.-.62*o;}`,
      rough: 'rgh=clamp(rgh+.22,.62,1.);',
      paint: (x, k, P) => {
        x.lineCap = 'butt'; x.strokeStyle = '#0f0'; x.lineWidth = .10 * k; for (const v of [-3.7, 3.7]) { x.beginPath(); x.moveTo(P(-6.5), P(v)); x.lineTo(P(6.5), P(v)); x.stroke(); }
        for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(P(-6.5 + i * 1.5), P(-5.4)); x.lineTo(P(-5.6 + i * 1.5), P(-3.9)); x.stroke(); }
        x.fillStyle = '#f00'; x.save(); x.translate(P(-1.2), P(1.2)); x.rotate(Math.PI); x.font = `900 ${1.5 * k}px "Black Han Sans","Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('안전', 0, 0); x.restore();
      } };
  }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a), out = []; for (const z of [-10.4, 10.4]) for (let i = 0; i < 6; i++) out.push([box(3.4, 3.2, .1), [1.5, 1.62, 1.7], -10.3 + i * 4.13, 2.9, z]); for (const [a, b, c] of HOLES) out.push([box(1.7, .1, 3.4), [2.2, 2.7, 3.4], (a[0] + b[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
    return this.around(renderer, [.12, .115, .105], [[box(24.8, 5.4, 21.2), [.16, .13, .11], 0, 2.7, 0], ...out]);
  }

  people(opt) {
    // the same mask the sun lamp wears lies over the onlookers too
    const mask = opt.extra; mask.colorSpace = THREE.NoColorSpace; mask.needsUpdate = true; this.mask = mask; const cam = new THREE.PerspectiveCamera(HALF * 2 * 180 / Math.PI, 1, .5, 60); cam.position.set(...SUN.map(v => -v * FAR)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); const m = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    this.onlookers(opt, [[4.98, 0, 45, 1.], [5.72, 0, 48, .92], [6.72, .445, 48, .92], [7.8, 0, 28, .80]], { seed: 23, light: { foot: .60, sky: [.60, .64, .68], ground: [.27, .24, .20], lamps: [[[0, .35, -1], [.34, .37, .40]], [[0, .35, 1], [.34, .37, .40]], [[.1, 1, 0], [.26, .28, .30]]], sun: { map: mask, m, dir: SUN.map(v => -v), col: [3.1, 2.75, 2.2] } } });
  }

  lights() {
    this.hang([0xdfe9f2, 0x8a7a64, 2.1], { c: 0xffe4bd, i: 11.5, d: 0, a: HALF, soft: .02, decay: 0, p: SUN.map(v => -v * FAR), at: [0, 0, 0], near: 25, far: 40, blur: 3, map: this.mask }, [
      { c: 0xdcebfa, i: 2.6, d: 0, a: .9, soft: 1, decay: 0, p: [0, 5.2, -10.2], at: [0, .9, 0] }, { c: 0xe6eef4, i: 2.2, d: 0, a: .9, soft: 1, decay: 0, p: [0, 5.2, 10.2], at: [0, .9, 0] }]);
  }

  signs() {
    const r = rng(5), say = (t, col, w, h, px, n) => canvas(w, h, (x, W, H) => { x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${px}px ${FONT}`; x.fillText(t, W / 2, H / 2 + px * .06); worn(x, W, H, n, r); });
    this.sign(say('안전제일', '#1c5c38', 1024, 256, 210, 520), 4.4, 1.1, [12.27, 4.72, 0], -Math.PI / 2, [.62, .62, .60]); this.sign(say('정리 정돈', '#a8321f', 768, 192, 150, 420), 2.7, .68, [-12.27, 3.25, 1.2], Math.PI / 2, [.55, .54, .52]);
    const tag = canvas(1024, 512, (x, w, h) => { x.save(); x.translate(512, 270); x.rotate(-.05); x.font = `250px ${FONT}`; x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = '#17191b'; x.lineWidth = 30; x.strokeText('야차문', 0, 60); const g = x.createLinearGradient(0, -170, 0, 80); g.addColorStop(0, '#e8d23c'); g.addColorStop(1, '#d8432c'); x.fillStyle = g; x.fillText('야차문', 0, 60); x.restore(); worn(x, w, h, 300, r); }); this.sign(tag, 4.0, 2.0, [-12.27, 3.25, 5.3], Math.PI / 2, [.56, .55, .52]);
  }

  glow_() { }
  air() { super.air(); this.sunbeams(HOLES, SUN, [1, .90, .72], .046); }
  things() {
    this.litter({ bottles: 9, cans: 12, cups: 10, stubs: 60, papers: 7 });
    // bits of brick and glass that came down with the roof
    const r = rng(3), D = new THREE.Object3D(), n = 34, m = new THREE.InstancedMesh(new THREE.BoxGeometry(.19, .057, .09), new THREE.MeshStandardMaterial({ roughness: .95 }), n); for (let i = 0; i < n; i++) { const a = r() * TAU, d = 4.35 + r() * .55, s = .25 + .75 * r() * r(); D.position.set(Math.sin(a) * d, .028 * s, Math.cos(a) * d); D.rotation.set(0, r() * 6, (r() - .5) * .3); D.scale.set(s, s, s * (.7 + .5 * r())); D.updateMatrix(); m.setMatrixAt(i, D.matrix); m.setColorAt(i, new THREE.Color(.30, .125, .075).multiplyScalar(.7 + .6 * r())); } m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
  }
}
