// The yard of an old tiled house, at night, while it snows. Paper doors with light behind them, silk lanterns, and every step stays to be seen.
import * as THREE from 'three';
import { Place, V3, canvas, worn } from './place.js';
import { rng, TAU } from './math.js';

const FOG = { c: new THREE.Color(.034, .045, .078), d: .030 }, OLD = '"East Sea Dokdo","Nanum Brush Script",cursive';
// the lanterns as they hang in the model: sixteen on the two ropes, the rest under the eaves
const rope = (a, b, sg, n) => Array.from({ length: n }, (_, i) => { const t = (i + .5) / n; return [a[0] + (b[0] - a[0]) * t, a[1] - sg * 4 * t * (1 - t) - .30, a[2] + (b[2] - a[2]) * t]; });
const HUNG = [...rope([-8.4, 3.35, -5], [8.4, 3.35, 5.6], .30, 8), ...rope([8.4, 3.35, -5], [-8.4, 3.35, 5.6], .22, 8)], EAVE = [...[-5.44, -2.72, 2.72, 5.44].map(x => [x, 2.42, -8.53]), ...[-4.3, -1.42, 1.42, 4.3].flatMap(z => [[9.13, 2.42, z + .3], [-9.13, 2.42, z + .3]]), [-1.2, 2.45, 8.95], [1.2, 2.45, 8.95]];

export class Hanok extends Place {
  get name() { return 'hanok'; }
  get fog() { return FOG; }
  get shiny() { return false; }
  get gaps() { return [[0, .16]]; }
  get grounded() { return .26; }
  get trail() { return [1.1, .8]; }
  get moteTint() { return [.16, .15, .15]; }

  // snow: clean at the edges, trodden to slush where they have been standing
  floor() {
    return { bleed: { hc: .55, soak: .50, bump: 1.0 }, size: [18.8, 18.4], damp: [2, 3], rim: [2, 3], tint: [1, 1, 1], env: .10, bump: .10, press: { deep: .020, dark: .30, lie: 'n3(vec3(vW*2.1,3.))*.010+n3(vec3(vW*8.,5.))*.0035+fine*.0010' },
      coat: `{float a=n3(vec3(vW*.9,71.)),b=n3(vec3(vW*3.1,73.)),c=n3(vec3(vW*13.,75.)),r=length(vW),tr=smoothstep(5.6,2.2,r+(a-.5)*3.4)*smoothstep(.30,.62,a*.45+b*.35+c*.20);vec3 s=mix(vec3(.62,.66,.73),vec3(.74,.77,.82),b*.6+c*.4);vec3 d=mix(vec3(.30,.30,.32),vec3(.40,.405,.425),c);diffuseColor.rgb=mix(s,d,tr*.85)*(.93+.10*fine);coatK=1.;}`,
      rough: 'rgh=.86;' };
  }
  tread(x, z, k, fx) { if (k > .25 && fx && Math.random() < .5) fx.puff && fx.puff(x, .04, z, .05, .16, .05 * k, .5, 1, 0, .25, 0); return 0; }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a), ball = new THREE.SphereGeometry(.17, 8, 6), W = [1, .55, .22].map(v => v * 2.6);
    return this.around(renderer, [.040, .052, .090], [[box(20, .1, 20), [.16, .17, .22], 0, -.1, 0], ...[-5.4, 0, 5.4].map(x => [box(2.2, 1.3, .1), W, x, 1.8, -10.1]), [box(.1, 1.3, 4), W, 10.6, 1.8, 0], [box(.1, 1.3, 4), W, -10.6, 1.8, 0], ...HUNG.map(p => [ball, [6, 1.4, .7], ...p])]);
  }

  people(opt) { this.onlookers(opt, [[4.98, 0, 45, .86], [5.72, 0, 48, .66], [6.72, .445, 48, .60], [7.75, 0, 26, .42]], { seed: 83, warm: true, film: .16, light: { foot: .55, sky: [.20, .24, .40], ground: [.26, .26, .32], lamps: [[[0, .9, .1], [1.15, .62, .32]], [[0, .25, -1], [.85, .46, .20]], [[.5, .7, -.3], [.12, .16, .30]]] } }); }

  lights() {
    this.hang([0x6a80c0, 0x9aa4c4, 1.15], { c: 0xffc48c, i: 60, d: 13, a: 1.0, soft: .8, decay: 1.9, p: [.3, 4.5, .4], at: [0, .4, 0], near: 1.5, far: 8, blur: 6 }, [
      { c: 0xffa04c, i: 24, d: 18, a: .85, soft: 1, decay: 1.2, p: [0, 1.9, -8.6], at: [0, 1.1, 0], shadow: 1 }, { c: 0xffa04c, i: 13, d: 18, a: .8, soft: 1, decay: 1.2, p: [9.3, 1.9, .3], at: [0, 1.1, 0] }, { c: 0xffa04c, i: 13, d: 18, a: .8, soft: 1, decay: 1.2, p: [-9.3, 1.9, .3], at: [0, 1.1, 0] },
      { c: 0x9ab4ff, i: 2.0, d: 0, a: .7, soft: 1, decay: 0, p: [5, 9, 8.5], at: [0, 1, 0] }]);
  }

  signs() {
    const r = rng(6), board = canvas(768, 256, (x, w, h) => { x.fillStyle = '#14100c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6a4a22'; x.lineWidth = 16; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#e9d9b0'; x.font = `230px ${OLD}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('야차문', w / 2, h / 2 + 14); });
    this.sign(board, 1.75, .58, [0, 3.36, 9.18], Math.PI, [.34, .29, .24], 0);
    const slip = t => canvas(128, 620, (x, w, h) => { x.fillStyle = '#e6e0d0'; x.fillRect(0, 0, w, h); x.fillStyle = '#15120f'; x.font = `132px ${OLD}`; x.textAlign = 'center'; x.textBaseline = 'middle'; [...t].forEach((c, i) => x.fillText(c, w / 2, 92 + i * 146)); worn(x, w, h, 24, r); });
    this.sign(slip('입춘대길'), .20, .97, [1.6, 1.72, 9.20], Math.PI, [.30, .27, .27]); this.sign(slip('만사형통'), .20, .97, [-1.6, 1.72, 9.20], Math.PI, [.30, .27, .27]);
  }

  glow_() {
    const L = [...HUNG.map(p => [...p, 1.12]), ...EAVE.map(p => [...p, 1])], n = L.length, O = new THREE.Object3D(), half = (top) => { const pts = top ? [[0, .137], [.05, .150], [.10, .153], [.15, .148], [.20, .135]] : [[-.20, .135], [-.15, .148], [-.10, .153], [-.05, .150], [0, .137]]; return new THREE.LatheGeometry(pts.map(([y, r]) => new THREE.Vector2(r * 1.02, y)), 14); };
    // silk with a flame behind it: brightest in the middle, ribs showing through
    const silk = c => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(...c) }, fl: this.U.flick }, vertexShader: 'varying vec3 vN,vV,vP;void main(){vP=position;vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);vV=-m.xyz;vN=normalMatrix*mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 c;uniform float fl;varying vec3 vN,vV,vP;void main(){float f=abs(dot(normalize(vN),normalize(vV))),a=atan(vP.x,vP.z),rib=.80+.20*smoothstep(.0,.16,abs(fract(a*1.9099)-.5));gl_FragColor=vec4(c*(.28+1.05*f*f)*rib*fl,1.);}' });
    for (const [t, c] of [[1, [1.25, .10, .040]], [0, [.05, .17, .92]]]) { const m = new THREE.InstancedMesh(half(t), silk(c), n); L.forEach(([x, y, z, k], i) => { O.position.set(x, y, z); O.scale.setScalar(k); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.frustumCulled = false; this.scene.add(m); }
    this.dots(L.map(([x, y, z, k], i) => [x, y, z, i < HUNG.length ? 1.3 : 1.0, .24, .075, .045])); this.spr(5.75, .25, 7.8, 1.3, [1, .34, .07], .5);
    for (const x of [-5.44, 0, 2.72, 5.44]) this.spr(x, 1.8, -9.9, 3.6, [1, .50, .18], .10); for (const s of [-1, 1]) for (const z of [-2.5, 1.7]) this.spr(s * 10.5, 1.8, z, 3.4, [1, .50, .18], .08);
  }

  air() { super.air(); this.snow(this.low ? 1500 : 3200, [[[0, 3.1, 0], [1.25, .70, .42]], [[0, 1.9, -8], [1.6, .85, .36]], [[7.6, 1.9, 0], [.9, .5, .24]]], [.15, .18, .27]); }
  things() { this.litter({ bottles: 10, cans: 6, cups: 12, stubs: 0, papers: 0 }); }
}
