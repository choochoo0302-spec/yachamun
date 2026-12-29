// What lies on the floor and is still liquid: a film a couple of millimetres deep, worked out on the graphics chip.
// It runs from high to low as fast as its depth allows (depth cubed over stickiness), stops where it is too thin to push its own edge on, keeps to the lie of the ground and the joints between tiles, runs together with the next one,
// is pressed out from under whoever lies in it and drawn along by whatever is dragged through it. Lengths across in metres, depth in millimetres.
import * as THREE from 'three';
import { NOISE } from './look.js';

const VS = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', MOST = 14, SRC = 64;
const g3 = v => v.toFixed(4);
export class Film {
  // F: { hc: depth at which its edge stands still, soak: mm a second that the ground drinks, bump: mm, tilt: [mm a metre in x, in y], to: [x, y] it all leans towards, lean: how much, tile: size of the squares, joint: mm, wash: rain }
  constructor(R, span, low, F = {}) {
    this.R = R; this.span = span; this.low = low; const n = this.n = low ? 640 : 1024; this.F = F = { hc: 1.7, soak: .003, bump: 1.2, tilt: [0, 0], wash: 0, ...F };
    const rt = (n, o = {}) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
    this.a = rt(n); this.b = rt(n); this.ground = rt(n); this.load = rt(low ? 160 : 224); this.tex = { value: this.a.texture };
    this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const mat = (fs, u, o = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader: fs, uniforms: u, ...o });
    // the lie of the ground: depth in r, how well the liquid wets it in g
    const to = F.to ? `h+=${g3(F.lean || 4)}*length(w-vec2(${F.to.map(g3)}));` : '', tile = F.tile ? `{vec2 f=fract(w/${g3(F.tile)});float d=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*${g3(F.tile)};h-=${g3(F.joint || 1)}*(1.-smoothstep(.002,.0075,d));h+=.35*fract(sin(dot(floor(w/${g3(F.tile)}),vec2(12.99,78.23)))*43758.5);}` : '';
    const lie = mat(`varying vec2 u;${NOISE}void main(){vec2 w=(u-.5)*${g3(span)};float h=${g3(F.bump)}*(1.25*n3(vec3(w*1.25,3.))+.55*n3(vec3(w*3.9,7.))+.22*n3(vec3(w*12.,9.)));h+=dot(w,vec2(${F.tilt.map(g3)}));${to}${tile}float gr=n3(vec3(w*7.+n3(vec3(w*19.,4.))*.9,23.)),g2=n3(vec3(w*23.,29.));gl_FragColor=vec4(h,.72+.42*n3(vec3(w*6.,13.))+.14*n3(vec3(w*17.,17.)),.16+1.5*pow(clamp(gr*1.25-.12,0.,1.),1.6)+.75*g2*g2,1.);}`, {});
    this.pass(lie, this.ground); lie.dispose();
    this.br = Array.from({ length: MOST }, () => new THREE.Vector4()); this.bv = Array.from({ length: MOST }, () => new THREE.Vector4());
    this.mLoad = mat(`varying vec2 u;uniform vec4 br[${MOST}],bv[${MOST}];uniform int nb;void main(){vec2 w=(u-.5)*${g3(span)};vec4 o=vec4(0.);for(int i=0;i<nb;i++){vec4 b=br[i];float d=distance(w,b.xy)/b.z;if(d>1.)continue;float k=(1.-d*d);k*=k;o.r=max(o.r,b.w*k);float c=smoothstep(1.,.55,d);if(c>o.a){o.a=c;o.gb=bv[i].xy;}}gl_FragColor=o;}`, { br: { value: this.br }, bv: { value: this.bv }, nb: { value: 0 } });
    const px = 1 / n;
    this.mStep = mat(`precision highp float;varying vec2 u;uniform sampler2D s,g,l;uniform float dt,tick;
// half floats are short: rounded up or down by lot, so that nothing leaks away over a thousand steps
float keep(float v,float r){if(v<=6.2e-5)return 0.;float e=exp2(floor(log2(v))-10.);return floor(v/e+r)*e;}
const float P=${px.toFixed(7)};
void side(inout float f,vec2 o,float w,float h,float H,vec4 c,float wet){vec4 q=texture2D(s,u+o*P);if(q.r+h<=0.)return;vec2 G=texture2D(g,u+o*P).rg;float Hq=q.r+G.r+texture2D(l,u+o*P).r,d=Hq-H;bool in_=d>0.;float up=in_?q.r:h,dn=in_?h:q.r;
// over dry ground the edge only moves on when it is deep enough to; where it has been before, sooner
float hc=${g3(F.hc)}*(in_?wet:G.g)*mix(1.,.38,smoothstep(.1,.8,in_?c.g:q.g)),go=dn>.05?1.:smoothstep(hc*.90,hc*1.12,up);float m=min(${g3(low ? .020 : .030)}*up*up*up,.135)*w*go;f+=clamp(m*d,-.105*up,.105*up);}
void main(){vec4 c=texture2D(s,u),L=texture2D(l,u);vec2 G=texture2D(g,u).rg;float h=c.r;
if(L.a>.02&&dot(L.gb,L.gb)>.0009){vec2 v=L.gb*dt/${g3(span)};float k=min(1.,.018/max(length(L.gb)*dt,1e-5));vec4 o=texture2D(s,u-v*min(k,1.)*.92);h=mix(h,o.r*.94,L.a*.92);c.g=max(c.g,o.g*.90*L.a);}
float H=h+G.r+L.r,f=0.;side(f,vec2(1.,0.),1.,h,H,c,G.g);side(f,vec2(-1.,0.),1.,h,H,c,G.g);side(f,vec2(0.,1.),1.,h,H,c,G.g);side(f,vec2(0.,-1.),1.,h,H,c,G.g);side(f,vec2(1.,1.),.5,h,H,c,G.g);side(f,vec2(-1.,1.),.5,h,H,c,G.g);side(f,vec2(1.,-1.),.5,h,H,c,G.g);side(f,vec2(-1.,-1.),.5,h,H,c,G.g);
h=max(0.,h+f);float drunk=min(h,${g3(F.soak)}*dt*(1.+${F.soak > .1 ? '0.' : '2.*step(h,.25)'}));h-=drunk;c.g=max(c.g,smoothstep(.03,.34,h));${F.soak > .1 ? `
// sand and snow: it sinks in. The grains hold so much and pass on what is over, and round the edge it creeps a little way further\n{float a=drunk,m=c.b,z=max(m-texture2D(g,u).b,0.);for(int i=0;i<4;i++){vec2 o=i==0?vec2(P,0.):i==1?vec2(-P,0.):i==2?vec2(0.,P):vec2(0.,-P);float q=texture2D(s,u+o).b;a+=.21*(max(q-texture2D(g,u+o).b,0.)-z)+.010*smoothstep(.22,.55,max(q,m))*(q-m);}c.b+=a;}c.g=max(c.g,smoothstep(.02,.30,c.b));` : ''}${F.wash ? `
// rain: thins it, carries the colour off downhill\n{vec2 dn=vec2(texture2D(g,u+vec2(P*3.,0.)).r-texture2D(g,u-vec2(P*3.,0.)).r,texture2D(g,u+vec2(0.,P*3.)).r-texture2D(g,u-vec2(0.,P*3.)).r);vec2 o=normalize(dn+1e-6)*P*${low ? '.30' : '.42'};float up=texture2D(s,u+o).b;c.b=max(c.b*.9985,up*.9978);c.b=max(c.b,min(1.,h*.9)*.8);c.g*=.9994;h*=.9996;}` : ''}
float rn=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+tick*1.7)*43758.5453);gl_FragColor=vec4(h<.004?0.:keep(h,rn),min(c.g,1.),keep(c.b,fract(rn*7.3)),1.);}`, { s: { value: null }, g: { value: this.ground.texture }, l: { value: this.load.texture }, dt: { value: 1 / 60 }, tick: { value: 0 } });
    // what comes down on it
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); this.sa = new THREE.InstancedBufferAttribute(new Float32Array(SRC * 4), 4); q.setAttribute('a', this.sa); this.ns = 0; this.sg = q;
    this.sScene = new THREE.Scene(); const sm = new THREE.Mesh(q, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: `attribute vec4 a;varying vec2 q;varying float k;void main(){q=position.xy;k=a.w;gl_Position=vec4((a.xy+position.xy*a.z)*${g3(2 / span)},0.,1.);}`, fragmentShader: 'varying vec2 q;varying float k;void main(){float d=max(0.,1.-dot(q,q));gl_FragColor=vec4(k*d*d,0.,0.,0.);}' })); sm.frustumCulled = false; this.sScene.add(sm);
    this.clean();
  }
  pass(m, to) { this.quad.material = m; const R = this.R, o = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; R.setRenderTarget(to); R.render(this.scene, this.cam); R.setRenderTarget(o); R.autoClear = ac; }
  clean() { const R = this.R, o = R.getRenderTarget(), c = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(); R.setClearColor(0, 0); for (const t of [this.a, this.b, this.load]) { t.scissorTest = false; R.setRenderTarget(t); R.clear(); } R.setRenderTarget(o); R.setClearColor(c, al); this.core = this.box = null; this.reach = .04; this.vol = 0; this.live = 0; this.ns = 0; this.any = false; }

  // ml of it at x, z, over a spot of radius r
  pour(x, z, ml, r = .02) {
    const y = -z, e = this.span / 2 - .05; if (Math.abs(x) > e || Math.abs(y) > e || !(ml > 0) || this.ns >= SRC) return; r = Math.max(r, this.span / this.n * 1.6); this.sa.array.set([x, y, r, 3 * ml * 1000 / (Math.PI * r * r * 1e6)], this.ns++ * 4);
    this.take(x, y, r + .06); this.vol += ml; this.live = Math.max(this.live, 9); this.any = true;
  }
  take(x, y, g) { const B = this.core; if (!B) this.core = [x - g, y - g, x + g, y + g]; else { B[0] = Math.min(B[0], x - g); B[1] = Math.min(B[1], y - g); B[2] = Math.max(B[2], x + g); B[3] = Math.max(B[3], y + g); } }
  // men: whoever may be lying or treading in it
  update(dt, men) {
    if (!this.any) return; const C = this.core, q_ = this.reach, B = [C[0] - q_, C[1] - q_, C[2] + q_, C[3] + q_], br = this.br, bv = this.bv; let n = 0, stir = false;
    for (const f of men) for (const b of f.rig.list) { if (b.off || n >= MOST) continue; const c = b.caps[0]; if (!c) continue; const r = c.r * (/foot/.test(b.name) ? 1.35 : 1.1), y = Math.min(c.wa ? c.wa[1] : b.y, c.wb ? c.wb[1] : b.y); if (y > r + .015) continue; const rc = Math.sqrt(Math.max(.0004, (r + .012) ** 2 - y * y)), X = c.wa ? (c.wa[0] + c.wb[0]) / 2 : b.x, Y = -(c.wa ? (c.wa[2] + c.wb[2]) / 2 : b.z); if (X < B[0] - .2 || X > B[2] + .2 || Y < B[1] - .2 || Y > B[3] + .2) continue; br[n].set(X, Y, Math.max(rc, .035) * 1.25, 7); bv[n].set(b.vx, -b.vz, 0, 0); if (b.vx * b.vx + b.vz * b.vz > .02) { stir = true; if (n < 6 || /pelvis|chest|belly/.test(b.name)) this.take(X, Y, rc + .05); } n++; }
    if (stir) this.live = Math.max(this.live, 2.5); if ((this.live -= dt) <= 0 && !this.ns) return;
    // the edge can go one cell a step; what is dragged goes further
    const cell = this.span / this.n, F = this.F, far = (.10 + 2.3 * Math.sqrt(this.vol * 1000 / (Math.PI * F.hc)) / 1000) * (F.wash || F.to ? 1.9 : 1); this.reach = Math.min(far, this.reach + .9 * cell); const lim = this.span / 2, X0 = Math.max(0, Math.floor((Math.max(B[0], -lim) + lim) / cell)), Y0 = Math.max(0, Math.floor((Math.max(B[1], -lim) + lim) / cell)), X1 = Math.min(this.n, Math.ceil((Math.min(B[2], lim) + lim) / cell)), Y1 = Math.min(this.n, Math.ceil((Math.min(B[3], lim) + lim) / cell));
    const R = this.R, o = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false;
    if (this.ns) { this.sg.instanceCount = this.ns; this.sa.needsUpdate = true; this.ns = 0; this.a.scissorTest = false; R.setRenderTarget(this.a); R.render(this.sScene, this.cam); }
    this.mLoad.uniforms.nb.value = n; if (n || this.had) { this.quad.material = this.mLoad; R.setRenderTarget(this.load); if (!n) { const c = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(); R.setClearColor(0, 0); R.clear(); R.setClearColor(c, al); } else R.render(this.scene, this.cam); } this.had = n > 0;
    this.quad.material = this.mStep; const U = this.mStep.uniforms; U.dt.value = Math.min(dt, 1 / 30); for (let i = 0; i < 2; i++) { U.tick.value = (U.tick.value + 1) % 997; U.s.value = this.a.texture; this.b.scissorTest = true; this.b.scissor.set(X0, Y0, Math.max(1, X1 - X0), Math.max(1, Y1 - Y0)); R.setRenderTarget(this.b); R.render(this.scene, this.cam);[this.a, this.b] = [this.b, this.a]; }
    this.tex.value = this.a.texture; R.setRenderTarget(o); R.autoClear = ac;
  }
  dispose() { for (const t of [this.a, this.b, this.ground, this.load]) t.dispose(); this.mStep.dispose(); this.mLoad.dispose(); this.quad.geometry.dispose(); this.sg.dispose(); }
}
