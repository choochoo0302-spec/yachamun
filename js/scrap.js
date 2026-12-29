// A breaker's yard an hour before the sun is up: wrecks stacked all round, fires in drums, a magnet hanging over it, and behind it hills in the mist.
import * as THREE from 'three';
import { Place, V3, canvas, worn, FONT } from './place.js';
import { NOISE, glowing } from './look.js';
import { rng, TAU } from './math.js';

const FOG = { c: new THREE.Color(.200, .225, .280), d: .0125 }, TOP = new THREE.Color(.150, .195, .290), FIRES = [[5.05, .92, 2.45], [-4.20, .92, -3.75], [-3.60, .92, 4.30]], POLE = [-7.80, 6.90, 8.90], WARM = [1, .74, .42];
const BULBS = [[-7.49, 5.79, 10.17], [-5.23, 5.13, 10.57], [-2.97, 4.62, 10.97], [-0.71, 4.28, 11.37], [1.55, 4.1, 11.77], [6.53, 3.68, 10.58], [7.7, 3.25, 8.6], [8.87, 3.02, 6.62], [10.04, 2.98, 4.64], [11.21, 3.13, 2.66], [-9.19, 5.76, 8.18], [-9.47, 5.1, 5.6], [-9.75, 4.66, 3.02], [-10.03, 4.45, 0.44], [-10.31, 4.47, -2.14]];

export class Scrap extends Place {
  get name() { return 'scrap'; }
  get fog() { return FOG; }
  get back() { return TOP; }
  get far() { return { lat: [-14, 38], gain: 1.75, top: TOP }; }
  get gaps() { return FIRES.map(([x, , z]) => [(Math.atan2(x, z) + TAU) % TAU, .20]); }
  get grounded() { return .42; }
  get moteTint() { return [.75, .62, .52]; }

  // earth trodden hard, black with oil, last night's rain in the ruts
  floor() {
    return { bleed: { hc: .95, soak: .16, bump: 1.7, tilt: [.8, -1.0] }, size: [21.6, 22.0], damp: [.650, .705], rim: [.55, .675], tint: [1, 1, 1], env: .26, spec: .42, glare: 1.2, bump: .22,
      coat: `{float a=n3(vec3(vW*.6,141.)),b=n3(vec3(vW*2.4,143.)),e=n3(vec3(vW*9.,145.)),g=n3(vec3(vW*41.,147.)),h=n3(vec3(vW*88.,149.));vec3 s=mix(vec3(.096,.084,.070),vec3(.196,.174,.146),a*.45+b*.35+e*.20)*(.58+.52*g+.30*h);float st=smoothstep(.70,.80,g*.50+h*.50+.16*(e-.5)+.10*(b-.5));s=mix(s,vec3(.200,.194,.184)*(.50+.9*h),st*.55);float o=smoothstep(.58,.74,n3(vec3(vW*.95+4.,151.))*.62+b*.38);s*=1.-.72*o;float r1=abs(vW.x+1.1*sin(vW.y*.31)-1.5),r2=abs(vW.x+1.1*sin(vW.y*.31)+.05);float r3=abs(vW.y-.8*sin(vW.x*.27+1.)+2.1),r4=abs(vW.y-.8*sin(vW.x*.27+1.)+3.6);float rut=max(smoothstep(.19,.07,r1),smoothstep(.19,.07,r2))*smoothstep(.2,.6,a+.25*e),ru2=max(smoothstep(.17,.06,r3),smoothstep(.17,.06,r4))*smoothstep(.62,.30,a+.2*e);s*=1.-.46*rut*(.62+.38*sin(vW.y*46.+3.*sin(vW.x*30.)));s*=1.-.36*ru2*(.62+.38*sin(vW.x*42.+3.*sin(vW.y*30.)));float ru=smoothstep(.70,.84,n3(vec3(vW*1.7+9.,153.)));s=mix(s,s*vec3(1.30,.86,.62),ru*(.25+.55*g));diffuseColor.rgb=s;coatK=1.;}`,
      rough: 'rgh=mix(.94,.62,smoothstep(.58,.74,n3(vec3(vW*.95+4.,151.))*.62+n3(vec3(vW*2.4,143.))*.38));' };
  }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a), ball = new THREE.SphereGeometry(.34, 8, 6);
    return this.around(renderer, [.215, .255, .345], [[box(24, .1, 24), [.10, .088, .072], 0, -.2, 0], [box(.1, 7, 60), [1.05, .60, .38], 26, 3.2, 0], [box(60, 5, .1), [.36, .33, .37], 0, 2.5, -26], ...[-9.4, -7.2, -5, 1.4, 6.2].map(x => [box(2.1, 3.4, .1), [.085, .080, .080], x, 1.7, -9.4]), [box(.1, 3.6, 12), [.080, .076, .076], 10, 1.8, -2], [box(.1, 3.4, 14), [.090, .080, .076], -9.6, 1.7, -1], ...FIRES.map(p => [ball, [34, 11, 2.4], p[0], p[1] + .45, p[2]]), [box(.3, .12, .5), [42, 25, 11], ...POLE]]);
  }

  people(opt) {
    const G = this.gaps; this.onlookers(opt, [[4.98, 0, 45, .96], [5.72, 0, 48, .84], [6.72, .445, 46, .80], [7.7, 0, 26, .66]], { seed: 167, film: .16, gap: (a, k) => G.some(([c, w]) => Math.abs(((a - c + Math.PI * 3) % TAU) - Math.PI) < w * (k < 2 ? .92 : .7)), light: { foot: .60, sky: [.40, .47, .62], ground: [.22, .18, .15], lamps: [[[.95, .25, .16], [.92, .55, .36]], [[-.62, .54, .58], [.62, .38, .18]], [[0, .4, -1], [.10, .13, .20]]] } });
  }

  lights() {
    this.hang([0x93aedb, 0x6a5f54, 1.45], { c: 0xffc48e, i: 330, d: 28, a: .66, soft: .7, decay: 1.7, p: POLE, at: [0, .5, 0], near: 3, far: 20, blur: 5 }, [
      { c: 0xffa27a, i: 1.45, d: 0, a: .42, soft: 1, decay: 0, p: [17, 5.4, 3.2], at: [0, .8, 0], shadow: 1 }, { c: 0xa9bfe8, i: 1.5, d: 0, a: .9, soft: 1, decay: 0, p: [-3, 8, -10], at: [0, 1, 0] },
      ...FIRES.map(([x, y, z]) => ({ c: 0xff7626, i: 15, d: 10, a: 1.15, soft: 1, decay: 1.6, p: [x, y + .6, z], at: [0, .7, 0] }))]); this.fire = this.others.slice(2);
  }

  signs() {
    const r = rng(33), say = (t, col, w, h, px, n, bg) => canvas(w, h, (x, W, H) => { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); } x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${px}px ${FONT}`; x.fillText(t, W / 2, H / 2 + px * .05); worn(x, W, H, n, r); });
    this.sign(say('야차 폐차장', '#a3231a', 1024, 220, 176, 420), 4.3, .92, [4.02, 4.0, 11.80], Math.PI, [.46, .44, .44]); this.sign(say('고철 삽니다', '#e9e4d6', 768, 180, 140, 260), 1.9, .45, [11.06, 2.46, 1.1], -Math.PI / 2, [.42, .39, .38]);
    const tag = canvas(1024, 420, (x, w, h) => { x.save(); x.translate(w / 2, h / 2 + 24); x.rotate(-.05); x.font = `270px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = '#111316'; x.lineWidth = 32; x.strokeText('야차문', 0, 0); const g = x.createLinearGradient(0, -130, 0, 130); g.addColorStop(0, '#ffd23e'); g.addColorStop(1, '#e2431e'); x.fillStyle = g; x.fillText('야차문', 0, 0); x.restore(); worn(x, w, h, 420, r); }); this.sign(tag, 4.4, 1.8, [-5.0, 1.28, 11.86], Math.PI, [.40, .39, .40]);
  }

  glow_() {
    this.flames(FIRES.map(([x, y, z]) => [x, y - .12, z, .72, 1.35])); this.glows = FIRES.map(([x, y, z]) => this.spr(x, y + .45, z, 3.8, [1, .42, .12], .50)); this.dots([...BULBS.map(p => [...p, .55, 1.4, .82, .36]), [...POLE, 2.6, 1.1, .72, .34]]); this.spr(...POLE, 4.2, WARM, .26); this.spr(10.9, 1.62, .62, 2.6, [1, .66, .34], .30);
    const g = new THREE.InstancedMesh(new THREE.SphereGeometry(.030, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.8, 2.7), fog: false }), BULBS.length), M = new THREE.Matrix4(); BULBS.forEach((p, i) => g.setMatrixAt(i, M.makeTranslation(...p))); g.frustumCulled = false; this.scene.add(g); this.smoke(); this.sparks();
  }

  // smoke off each drum: lit from below, thinning as it goes up, leaning with the air
  smoke() {
    const g = new THREE.PlaneGeometry(1, 1, 1, 8).translate(0, .5, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { time: this.U.time }, vertexShader: 'varying vec2 vU;varying float vS;void main(){vU=uv;vec3 o=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;vS=o.x*5.+o.z*3.;vec3 d=cameraPosition-o;vec2 r=normalize(vec2(d.z,-d.x)+1e-5);float y=position.y;vec3 p=o+vec3(r.x,0.,r.y)*position.x*(.7+2.6*y)+vec3(.9*y*y,y*4.6,-.5*y*y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: `uniform float time;varying vec2 vU;varying float vS;${NOISE}void main(){float y=vU.y,x=(vU.x-.5)*2.,t=time*.55+vS;float w=n3(vec3(x*1.3,y*2.6-t,vS))-.5;float a=n3(vec3((x+w)*2.2,y*4.2-t*1.5,vS+t*.2))*.62+n3(vec3((x+w)*5.4,y*9.-t*2.6,vS))*.38;float body=smoothstep(1.,.15,abs(x+w*.7))*smoothstep(.0,.16,y)*smoothstep(1.,.35,y);float k=body*smoothstep(.34,.78,a)*.50;vec3 c=mix(vec3(.34,.19,.10),vec3(.165,.175,.205),smoothstep(.05,.42,y));gl_FragColor=vec4(c,k);}` }), o = new THREE.InstancedMesh(g, m, FIRES.length), M = new THREE.Matrix4();
    FIRES.forEach(([x, y, z], i) => o.setMatrixAt(i, M.makeTranslation(x, y + .1, z))); o.frustumCulled = false; o.renderOrder = 4; this.scene.add(o);
  }
  sparks() {
    const n = this.low ? 40 : 84, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), e = new Float32Array(n * 4), r = rng(8); for (let i = 0; i < n; i++) { const f = FIRES[i % 3]; p.set([f[0], f[1], f[2]], i * 3); for (let k = 0; k < 4; k++) e[i * 4 + k] = r(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 4));
    const m = glowing(new THREE.ShaderMaterial({ uniforms: { time: this.U.time, px: this.PX }, vertexShader: 'attribute vec4 e;uniform float time,px;varying float vK;void main(){float t=fract(time*(.22+.30*e.x)+e.y),a=e.z*6.283;vec3 p=position+vec3(cos(a),0.,sin(a))*(.10+.75*t*e.w)+vec3(.8*t*t+.16*sin(time*3.+e.y*40.)*t,.15+2.9*t*(.5+.6*e.w),-.45*t*t);vK=smoothstep(0.,.06,t)*pow(1.-t,1.6)*step(.30,fract(e.x*17.+floor(time*(.22+.30*e.x)+e.y)*.37));vec4 m=viewMatrix*vec4(p,1.);gl_PointSize=max(px*.026/max(-m.z,.4),1.2);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float vK;void main(){float d=max(0.,1.-2.*length(gl_PointCoord-.5));gl_FragColor=vec4(vec3(5.2,1.7,.34)*d*vK,1.);}' })), o = new THREE.Points(g, m); o.frustumCulled = false; this.scene.add(o); if (this.mirror) this.mirror.hide.push(o);
  }

  air() { super.air(); this.shafts([{ p: [POLE[0], POLE[1] - .05, POLE[2]], to: [-POLE[0], -POLE[1] + .4, -POLE[2]], r0: .16, r1: 2.3, len: 11, c: [1, .72, .42], k: .034 }]); }
  things() { this.litter({ cones: 2, bottles: 18, cans: 20, cups: 10, stubs: 60, papers: 3 }); }
  flicker(t) { const k = i => .82 + .18 * Math.sin(t * 11 + i * 4) * Math.sin(t * 7.3 + i) + .12 * Math.sin(t * 23 + i * 2); if (this.fire) this.fire.forEach((l, i) => { l.intensity = 15 * k(i); this.glows[i].material.opacity = .50 * k(i); }); }
}
