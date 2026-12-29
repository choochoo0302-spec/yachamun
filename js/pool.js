// The diving pool of a hall that was shut years ago. The water has gone, the lamps in its walls still burn, and people stand along the edge looking down.
import * as THREE from 'three';
import { Place, V3, canvas, worn, FONT } from './place.js';
import { rng, TAU } from './math.js';

const S0 = 5.85, FOG = { c: new THREE.Color(.018, .030, .036), d: .020 }, CY = [.10, .72, 1], WARM = [1, .80, .52];
const EYES = [-3.7, 0, 3.7].flatMap(u => [[u, .82, -S0 + .02], [u, .82, S0 - .02], [-S0 + .02, .82, u], [S0 - .02, .82, u]]);
const WORK = [[-6.9, 6.6], [6.9, -6.6], [7.0, 6.7]].map(([x, z]) => [x, 4.0, z, Math.atan2(-x, -z)]), TUBES = [[-5.8, -4], [0, 5.5], [5.8, 4]];
// the edge of a square basin, as far out as it is in that direction
const rim = d => a => Math.min(8.6, (S0 + d) / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))));

export class Pool extends Place {
  get name() { return 'pool'; }
  get fog() { return FOG; }
  get gaps() { return []; }
  get grounded() { return .36; }
  get moteTint() { return [.35, .62, .72]; }

  // small square tiles, a dark lane down the middle, puddles where the drain is stopped
  floor() {
    return { bleed: { hc: 1.3, soak: 0, bump: .5, to: [1.35, -1.9], lean: 5, tile: .098, joint: 1.0 }, size: [2 * S0, 2 * S0], damp: [.545, .60], rim: [.47, .575], tint: [.80, .90, .92], shine: 1.05, env: .75, spec: .55, glare: 1.2, bump: .12,
      coat: `{vec2 g=vW/.098,c=floor(g),f=fract(g);float id=fract(sin(dot(c,vec2(12.9898,78.233)))*43758.5),mo=max(smoothstep(.055,.025,min(f.x,1.-f.x)),smoothstep(.055,.025,min(f.y,1.-f.y)));float a=n3(vec3(vW*.8,91.)),b=n3(vec3(vW*3.7,93.));vec3 t=mix(vec3(.40,.50,.50),vec3(.54,.62,.61),id);float lane=step(abs(vW.x),.245)*step(abs(vW.y),4.6)+step(abs(abs(vW.y)-4.6),.12)*step(abs(vW.x),.74);t=mix(t,vec3(.022,.075,.19)*(.7+.6*id),clamp(lane,0.,1.));float gone=step(.984,id+.16*(b-.5)+.10*(a-.5));t=mix(t,vec3(.20,.19,.17)*(.7+.6*fine),gone);t=mix(t,vec3(.20,.205,.19),mo*(1.-gone));float dirt=smoothstep(.35,.80,a*.6+b*.4);t*=mix(vec3(1.),vec3(.52,.50,.38),dirt*.75);vec2 q=vW-vec2(1.35,-1.9);float r=length(q);if(r<.24){float rg=smoothstep(.23,.215,r);vec2 h=abs(fract(q*15.)-.5);t=mix(t,vec3(.10,.10,.10)*(1.-.75*step(.27,max(h.x,h.y))*step(r,.19)),rg);}diffuseColor.rgb=t*(.90+.16*fine);coatK=1.;bH_=-(max(mo,gone)*.0005);}`,
      rough: 'rgh=mix(.16,.58,smoothstep(.35,.8,n3(vec3(vW*.8,91.))*.6+n3(vec3(vW*3.7,93.))*.4));' };
  }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a), W = [-1, 1]; return this.around(renderer, [.020, .034, .042], [...W.map(s => [box(2 * S0, 1.9, .1), [.035, .15, .17], 0, .95, s * S0]), ...W.map(s => [box(.1, 1.9, 2 * S0), [.035, .15, .17], s * S0, .95, 0]), ...EYES.map(p => [new THREE.SphereGeometry(.14, 8, 6), [3, 22, 30], ...p]), ...WORK.flatMap(([x, y, z, a]) => W.map(s => [box(.29, .19, .06), [40, 32, 21], x + Math.cos(a) * s * .27, y, z - Math.sin(a) * s * .27, a])), ...TUBES.map(([x, z]) => [box(.10, .05, 1.7), [16, 19, 20], x, 7.1, z]), ...W.map(s => [box(25, 3.2, .1), [.055, .095, .19], 0, 5.6, s * 11.8])]);
  }

  people(opt) {
    this.onlookers(opt, [[rim(.58), 1.95, 62, .86], [rim(1.25), 1.95, 56, .62], [rim(2.0), 1.95, 40, .44], [rim(-.42), 0, 22, .80]], { seed: 97, light: { foot: .70, sky: [.22, .30, .34], ground: [.12, .34, .40], lamps: [[[.35, .75, .5], [.78, .62, .40]], [[0, -.75, 0], [.05, .42, .55]], [[-.4, .5, -.8], [.20, .26, .36]]] } });
  }

  lights() {
    this.hang([0x86a8b8, 0x2a7a86, .95], { c: 0xffd2a0, i: 118, d: 20, a: .74, soft: .6, decay: 1.7, p: [...WORK[0].slice(0, 3)].map((v, i) => i === 1 ? v + .35 : v * .82), at: [0, .5, 0], near: 2, far: 14, blur: 4 }, [
      { c: 0xffd8ac, i: 40, d: 20, a: .62, soft: .7, decay: 1.6, p: [WORK[1][0] * .9, 4.1, WORK[1][2] * .9], at: [0, .7, 0], shadow: 1 }, { c: 0xffd8ac, i: 24, d: 20, a: .60, soft: .7, decay: 1.6, p: [WORK[2][0] * .9, 4.1, WORK[2][2] * .9], at: [0, .7, 0] },
      { c: 0x2cd0ff, i: 15, d: 12, a: 1.15, soft: 1, decay: 1.3, p: [0, .7, -5.7], at: [0, 1.0, 0] }, { c: 0x2cd0ff, i: 15, d: 12, a: 1.15, soft: 1, decay: 1.3, p: [0, .7, 5.7], at: [0, 1.0, 0] }, { c: 0x1fb4ff, i: 11, d: 12, a: 1.15, soft: 1, decay: 1.3, p: [5.7, .7, 0], at: [0, 1.0, 0] }]);
  }

  signs() {
    const r = rng(21), say = (t, col, w, h, px, n) => canvas(w, h, (x, W, H) => { x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${px}px ${FONT}`; x.fillText(t, W / 2, H / 2 + px * .05); worn(x, W, H, n, r); });
    this.sign(say('준비운동 먼저', '#123f63', 1024, 200, 160, 260), 5.4, 1.05, [-13.42, 5.3, -2.6], Math.PI / 2, [.18, .20, .21]); this.sign(say('뛰지 마시오', '#7a1e18', 896, 200, 160, 240), 4.7, 1.05, [13.42, 5.3, 2.0], -Math.PI / 2, [.18, .19, .20]);
    for (const [t, x, z, yaw] of [['1.95m', -2.0, -S0 + .012, 0], ['1.95m', 2.1, S0 - .012, Math.PI]]) this.sign(say(t, '#0c2742', 384, 128, 108, 40), .62, .21, [x, 1.74, z], yaw, [.42, .55, .56]);
    // somebody has been here with a spray can
    const tag = canvas(1024, 420, (x, w, h) => { x.translate(w / 2, h / 2 + 24); x.rotate(-.045); x.font = `270px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = '#0a0d10'; x.lineWidth = 34; x.strokeText('야차문', 0, 0); const g = x.createLinearGradient(0, -130, 0, 130); g.addColorStop(0, '#ffe14a'); g.addColorStop(.55, '#ff7a2e'); g.addColorStop(1, '#ff2f7d'); x.fillStyle = g; x.fillText('야차문', 0, 0); x.fillStyle = 'rgba(255,190,70,.85)'; for (let i = 0; i < 9; i++) x.fillRect(-330 + i * 82 + 20 * r(), 86, 5, 40 + 90 * r()); }); this.sign(tag, 3.1, 1.27, [S0 - .012, .92, -1.85], -Math.PI / 2, [.50, .58, .60]);
  }

  glow_() {
    this.dots([...EYES.map(p => [...p, 1.9, .10, .62, .85]), ...EYES.map(p => [...p, .5, .9, 2.4, 2.8]), ...WORK.flatMap(([x, y, z, a]) => [-.27, .27].map(s => [x + Math.cos(a) * s + Math.sin(a) * .12, y, z - Math.sin(a) * s + Math.cos(a) * .12, 1.5, .95, .74, .48]))]);
    const l = new THREE.InstancedMesh(new THREE.BoxGeometry(.28, .18, .02), new THREE.MeshBasicMaterial({ color: new THREE.Color(10, 8, 5.2), fog: false }), 6), O = new THREE.Object3D(); let i = 0; for (const [x, y, z, a] of WORK) for (const s of [-.27, .27]) { O.position.set(x + Math.cos(a) * s + Math.sin(a) * .09, y, z - Math.sin(a) * s + Math.cos(a) * .09); O.rotation.set(0, a, 0); O.updateMatrix(); l.setMatrixAt(i++, O.matrix); } l.frustumCulled = false; this.scene.add(l);
    this.tubes(TUBES.map(([x, z]) => [x, 7.12, z, .02, .02, .8, [.80, .95, 1], 4]), []);
    // the lamps themselves: thick glass, lit from inside
    const e = new THREE.InstancedMesh(new THREE.CircleGeometry(.122, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 7.5, 9.5), fog: false }), 12); EYES.forEach(([x, y, z], k) => { O.position.set(x, y, z); O.rotation.set(0, Math.abs(x) > S0 - .1 ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0, 0); O.updateMatrix(); e.setMatrixAt(k, O.matrix); }); e.frustumCulled = false; this.scene.add(e);
  }

  air() { super.air(); this.shafts([...WORK.flatMap(([x, y, z, a]) => [-.27, .27].map(s => ({ p: [x + Math.cos(a) * s, y - .02, z - Math.sin(a) * s], to: [-x, -3.4, -z], r0: .13, r1: 1.5, len: 7.4, c: WARM, k: .085 }))), ...EYES.filter((_, i) => i > 3 && i < 8).map(([x, y, z]) => ({ p: [x, y, z], to: [-x, .25, -z], r0: .10, r1: .9, len: 2.6, c: CY, k: .11 }))]); }
  things() { this.litter({ bottles: 14, cans: 14, cups: 8, stubs: 50, papers: 5 }); }
  flicker(t) { const n = Math.sin(t * 1.1) + Math.sin(t * 2.9 + 1) + Math.sin(t * .63 + 2), k = n > 1.7 ? (Math.sin(t * 61) > 0 ? 1 : .25) : 1; if (this.neons && k !== this.was) { this.was = k; this.neons.setColorAt(1, new THREE.Color(3.4 * k, 3.9 * k, 4 * k)); this.neons.instanceColor.needsUpdate = true; } }
}
