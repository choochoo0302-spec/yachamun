// The ground under every fight: what blood does on it, footprints, dust in the light, and how loud the people are. The places themselves build on this (place.js).
import * as THREE from 'three';
import { rng, TAU } from './math.js';
import { NOISE, glowing, inFocus } from './look.js';
import { Film } from './film.js';

export const PIT = 4.2;               // fighters are held inside this radius

export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.45)'); g.addColorStop(.45, 'rgba(255,255,255,.11)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// a soft round dark for under a foot or a bottle: grey on black, taken as a colour, so nothing depends on alpha
export function shadeTexture() {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + .5) / n * 2 - 1, v = (y + .5) / n * 2 - 1, r = Math.min(1, u * u + v * v), a = (1 - r) * (1 - r) * 255, i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = a; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Arena {
  constructor(scene, T, renderer, opt = {}) {
    this.real = scene; this.scene = new THREE.Group(); scene.add(this.scene); this.t = 0; this.cheer = .15; this.cheerTo = .15; this.mood = .12; this.low = !!opt.low; this.renderer = renderer;
    this.U = { flick: { value: 1 }, time: { value: 0 }, cheer: { value: .15 } };
    const F = this.fog; scene.fog = new THREE.FogExp2(F.c, F.d); scene.background = (this.back || F.c).clone();
    this.PX = { value: 700 }; this.feet = { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, -9, 0, 0)) }; this.build(T, renderer, opt);
    this.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial) inFocus(m, o === this.neons ? .74 : 0); });
  }

  get back() { return null; }        // what shows where nothing stands: the haze, unless a place says otherwise

  soak(renderer) {
    const S = 2048, span = this.span = 10.4; this.film = new Film(renderer, span, this.low, this.floor().bleed);
    this.bloodRT = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    renderer.setRenderTarget(this.bloodRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.setRenderTarget(null);
    // stamps for splashes
    this.stampScene = new THREE.Scene(); this.stampCam = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, -1, 1);
    this.stampMat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 a;attribute vec4 b;varying vec2 vP;varying vec4 vS;void main(){float c=cos(b.x),s=sin(b.x);vec2 q=(position.xy*vec2(b.y,1.)+vec2(.55*(b.y-1.),0.))*a.z*1.7;vP=position.xy;vS=vec4(a.w,b.z,b.y,b.w);gl_Position=projectionMatrix*vec4(a.x+q.x*c-q.y*s,-(a.y+q.x*s+q.y*c),0.,1.);}',
      // a stain tells how the drop came in: round from above, drawn out with a tail and flecks at a slant
      fragmentShader: `varying vec2 vP;varying vec4 vS;${NOISE}void main(){
// a sole, heel to the left: treads for a trainer, five toes for a bare foot
if(vS.w>5.5){float a=atan(vP.y,vP.x),d=length(vP*vec2(1.,1.))*(1.+.22*(n3(vec3(cos(a)*1.7,sin(a)*1.7,vS.y*57.))-.5));gl_FragColor=vec4(0.,smoothstep(1.,.35,d)*vS.x,0.,1.);return;}
if(vS.w>1.5){float pr=step(3.5,vS.w);vec2 p=vP*vec2(1.,1.);float bare=step(2.5,vS.w-2.*pr),n=n3(vec3(vP*5.,vS.y*57.))*.6+n3(vec3(vP*16.,vS.y*91.))*.4;float ball=length((p-vec2(.30,.01))/vec2(.40,.30)),heel=length((p-vec2(-.56,-.01))/vec2(.26,.21)),mid=smoothstep(.17,.13,abs(p.y-.05+.05*bare)-.03*(1.-bare))*step(-.6,p.x)*step(p.x,.3);float k=max(max(smoothstep(1.,.86,ball),smoothstep(1.,.84,heel)),mid*mix(.9,.55,bare));
if(bare>.5)for(int i=0;i<5;i++){float f=float(i);k=max(k,smoothstep(1.,.7,length((p-vec2(.80-.045*f*f*.55-.01*f,.20-.105*f))/(i==0?vec2(.095,.075):vec2(.060,.050)))));}else k*=smoothstep(.12,.30,abs(fract(p.x*8.5+.35*abs(p.y)*4.)-.5)*2.)*.55+.45;
if(pr>.5){gl_FragColor=vec4(0.,k*vS.x*(.8+.4*n),0.,1.);return;}gl_FragColor=vec4(k*vS.x*smoothstep(.22,.62,n+.25*vS.x),0.,0.,1.);return;}
if(vS.w>.5){float a=atan(vP.y,vP.x),d=length(vP)*(1.+.30*(n3(vec3(cos(a)*1.3,sin(a)*1.3,vS.y*57.))-.5));gl_FragColor=vec4(exp(-d*d*3.4)*smoothstep(1.,.75,d)*vS.x,0.,0.,1.);return;}float sl=smoothstep(1.15,2.6,vS.z),a=atan(vP.y,vP.x),sd=vS.y*57.;
vec2 c=vec2((vP.x+.30*sl)/mix(.60,.52,sl),vP.y/.60);float w=.86+.20*n3(vec3(cos(a)*1.6,sin(a)*1.6,sd))+.14*n3(vec3(cos(a)*6.,sin(a)*6.,sd+9.))*(1.-.5*sl);float k=smoothstep(w,w*.62,length(c));
float t=(vP.x-.10)/.86;float wo=(n3(vec3(t*4.,sd,2.))-.5)*.10;k=max(k,sl*step(0.,t)*step(t,1.)*smoothstep(.20*(1.-t)+.015,.02*(1.-t),abs(vP.y+wo)));
for(int i=0;i<4;i++){float f=float(i);vec2 o=mix(vec2(cos(f*1.9+sd)*.86,sin(f*1.9+sd)*.86),vec2(.42+.5*fract(sd*.37+f*.41),(fract(sd*.71+f*.63)-.5)*.75),sl);float r=.035+.055*fract(sd*.13+f*.29);k=max(k,smoothstep(r,r*.4,length((vP-o)*vec2(mix(1.,.75,sl),1.)))*step(.35,fract(sd*.53+f*.77)));}
gl_FragColor=vec4(k*vS.x,0.,0.,1.);}`,
    });
    const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]);
    this.sa = new THREE.InstancedBufferAttribute(new Float32Array(96 * 4), 4); this.sb = new THREE.InstancedBufferAttribute(new Float32Array(96 * 4), 4);
    pg.setAttribute('a', this.sa); pg.setAttribute('b', this.sb); this.stampGeo = pg; this.stamps = 0;
    const sm = new THREE.Mesh(pg, this.stampMat); sm.frustumCulled = false; this.stampScene.add(sm);
  }

  shade(men) { this.men = men; let i = 0; const F = this.feet.value; for (const f of men) { const b = f.rig.b; for (const [n, r] of [['footL', .085], ['footR', .085], ['shinL', .075], ['shinR', .075], ['pelvis', .17], ['chest', .19], ['head', .115], ['belly', .16]]) { const o = b[n]; if (i < 16) F[i++].set(o.x, Math.max(.02, o.y), o.z, o.off ? 0 : r); } } }

  splash(x, z, r, k, ang = 0, stretch = 1) {
    if (this.stamps >= 96) return;
    const i = this.stamps++ * 4; this.damp(x, z, r * r * 260);
    this.sa.array.set([x, z, r, k], i); this.sb.array.set([ang, stretch, Math.random(), 0], i);
  }

  // ml of it let out at one spot
  pour(x, z, ml, r = .02) { this.film.pour(x, z, ml, r); const R = Math.sqrt(ml * 1000 / 5) / 1000; this.damp(x, z, ml * .05); if (R > .04) for (let q = 0; q < 6; q++) this.damp(x + Math.cos(q * 1.047) * R, z + Math.sin(q * 1.047) * R, ml * .02); }

  print(x, z, ang, k, bare, s = 1) { if (this.stamps >= 96) return; const i = this.stamps++ * 4; this.sa.array.set([x, z, .150 * s / 1.7, k], i); this.sb.array.set([ang, 1, Math.random(), bare ? 3 : 2], i); }

  // soft ground keeps the shape of what stood or lay on it. bare: 0 a trainer, 1 a bare foot, 2 anything round (r: how wide)
  press(x, z, ang, k, bare = 0, r = .15) { if (!this.soft || this.stamps >= 90) return; const i = this.stamps++ * 4; this.sa.array.set([x, z, bare === 2 ? r / 1.7 : .150 / 1.7 * r / .15, k], i); this.sb.array.set([ang, 1, Math.random(), bare === 2 ? 6 : 4 + bare], i); }
  // people have been standing about here all evening
  scuff(seed = 7) { if (!this.soft) return; const r = rng(seed), P = []; for (let i = 0; i < 84; i++) { const d = 4.3 * Math.sqrt(r()), a = r() * TAU, y = r() * TAU, x = Math.sin(a) * d, z = Math.cos(a) * d; for (let k = 0; k < 2 + r() * 2; k++) { const s = k % 2 ? 1 : -1; P.push([x + Math.sin(y) * .62 * k + Math.cos(y) * .09 * s, z + Math.cos(y) * .62 * k - Math.sin(y) * .09 * s, Math.atan2(Math.cos(y), Math.sin(y)), .35 + .55 * r()]); } } for (const q of P) { this.press(...q); if (this.stamps >= 88) this.flush(); } this.flush(); }

  damp(x, z, add = 0) { const n = 42, g = this.wetG || (this.wetG = new Float32Array(n * n)), i = Math.floor((x + 5.25) * 4), j = Math.floor((z + 5.25) * 4); if (i < 0 || j < 0 || i >= n || j >= n) return 0; if (add) g[j * n + i] = Math.min(1.5, g[j * n + i] + add); return g[j * n + i]; }

  flush() {
    if (!this.stamps) return; this.bloodRT.texture.generateMipmaps = this.late = (this.mipT = (this.mipT || 0) + 1) % 5 === 0 || this.stamps > 60;      // the small copies for the distance are only made now and then
    this.stampGeo.instanceCount = this.stamps; this.sa.needsUpdate = this.sb.needsUpdate = true; this.stamps = 0;
    const R = this.renderer, a = R.autoClear, rt = R.getRenderTarget(); R.autoClear = false; R.setRenderTarget(this.bloodRT); R.render(this.stampScene, this.stampCam); R.setRenderTarget(rt); R.autoClear = a;
  }

  clean() { const R = this.renderer, rt = R.getRenderTarget(); this.bloodRT.texture.generateMipmaps = true; R.setRenderTarget(this.bloodRT); R.setClearColor(0, 0); R.clear(); R.setRenderTarget(rt); this.film.clean(); this.stamps = 0; if (this.wetG) this.wetG.fill(0); if (this.props) this.props.reset(); this.scuff(1 + Math.floor(Math.random() * 1e6)); }

  air() {
    const cone = new THREE.ConeGeometry(3.4, 4.2, 40, 1, true).translate(0, 1.4, 0);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { time: this.U.time, uFlick: this.U.flick },
      vertexShader: 'varying vec3 vP,vN,vV;void main(){vP=position;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform float time,uFlick;varying vec3 vP,vN,vV;${NOISE}void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),2.2);float n=n3(vP*1.3+vec3(time*.07,-time*.05,0.))*.6+n3(vP*3.1+vec3(0.,time*.11,0.))*.4;float h=smoothstep(-.7,1.2,vP.y)*smoothstep(3.5,2.2,vP.y)+.25*smoothstep(-.7,.4,vP.y);gl_FragColor=vec4(vec3(1.,.70,.40)*f*h*(.35+.9*n)*.085*uFlick,1.);}` });
    this.beam = new THREE.Mesh(cone, glowing(m)); this.scene.add(this.beam);
    const N = this.low ? 160 : 320, r = rng(3), p = new Float32Array(N * 3), s = new Float32Array(N);
    for (let i = 0; i < N; i++) { p.set([(r() - .5) * 9, r() * 3.6, (r() - .5) * 9], i * 3); s[i] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    const dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: this.U.time, px: { value: 1 }, tint: { value: new THREE.Color(...(this.moteTint || [1, .74, .44])) } },
      vertexShader: 'attribute float s;uniform float time,px;varying float vA;void main(){vec3 p=position;p.x+=sin(time*.13+s*40.)*.5;p.z+=cos(time*.11+s*63.)*.5;p.y=mod(p.y+time*(.02+s*.05),3.6);vec4 m=modelViewMatrix*vec4(p,1.);float d=-m.z;vA=smoothstep(4.6,1.5,length(p.xz))*(.25+.75*fract(s*91.))*smoothstep(.25,.9,d)*smoothstep(9.,3.,d);gl_PointSize=px*(1.2+2.4*s)*3.2/max(d,.5);gl_Position=projectionMatrix*m;}',
      fragmentShader: 'uniform vec3 tint;varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(tint*smoothstep(.5,.0,d)*vA*.40,1.);}' });
    this.dust = glowing(dm); const pm = this.motes = new THREE.Points(g, dm); pm.frustumCulled = false; this.scene.add(pm);
  }

  dispose() {
    this.real.remove(this.scene); const own = new Set();
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { for (const k of ['map', 'alphaMap']) if (m[k] && m[k].isCanvasTexture) own.add(m[k]); if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value && u.value.isCanvasTexture) own.add(u.value); m.dispose(); } if (o.shadow && o.shadow.map) o.shadow.map.dispose(); if (o.isInstancedMesh) o.dispose(); });
    own.forEach(t => t.dispose()); this.bloodRT.dispose(); this.film.dispose(); if (this.mirror) this.mirror.dispose(); this.stampGeo.dispose(); this.stampMat.dispose(); if (this.env) this.env.dispose();
  }

  roar(k) { this.cheerTo = Math.max(this.cheerTo, k); }

  update(dt) {
    this.t += dt; const t = this.t;
    this.U.time.value = t;
    this.glimmer(t, dt);
    this.cheerTo += (this.mood - this.cheerTo) * (1 - Math.exp(-.7 * dt));
    this.cheer += (this.cheerTo - this.cheer) * (1 - Math.exp(-6 * dt)); this.U.cheer.value = this.cheer;
    for (let i = 0; i < 2; i++) { this.push[i].z += (this.pushTo[i] - this.push[i].z) * (1 - Math.exp(-16 * dt)); this.pushTo[i] *= Math.exp(-7 * dt); }
    this.flush(); if (this.men) this.film.update(dt, this.men);
  }
}
