// Two ways to watch: over the shoulder, or out of the fighter's own eyes.
// Also the lens: bloom, tone, grain, the jolt of a punch and blood on the glass.
import * as THREE from 'three';
import { mix, sat, clamp, ease, wrapA, wob, smooth, TAU } from './math.js';
import { NOISE } from './look.js';

const V3 = THREE.Vector3, RIM = 4.35;      // as far out as a camera can stand without stepping on somebody
const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const QV = 'varying vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';

export class View {
  constructor(renderer, scene, tier) {
    this.r = renderer; this.scene = scene; this.tier = tier;
    this.cam = new THREE.PerspectiveCamera(55, 1, .045, 40);
    this.first = 0; this.wantFirst = false;
    this.yaw = 0; this.yawOff = 0; this.pitchOff = 0; this.pos = new V3(0, 1.7, -3); this.look = new V3(0, 1.2, 0);
    this.trauma = 0; this.kick = new V3(); this.kickV = new V3(); this.roll = 0; this.rollV = 0; this.zoom = 0;
    this.t = 0; this.jolt = 0; this.hurt = 0; this.low = 0; this.fade = 1; this.dark = 0; this.mode = 'fight'; this.orbit = 0;
    this.drops = Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0)); this.dropI = 0;
    this.scale = 1; this.shadeOn = true; this.shadeK = .85;
    // a little light from where we stand, so faces read in the dark
    this.fill = new THREE.PointLight(0xffe2c4, 0, 6, 1.3); scene.add(this.fill);
    this.passes();
  }

  passes() {
    const mat = (frag, u) => new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.quad = new THREE.Mesh(TRI, null); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.mBright = mat(`uniform sampler2D t;uniform vec2 px;varying vec2 vU;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.);c+=min(texture2D(t,vU+o*px).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.75,2.2,l),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mBlur = mat(`uniform sampler2D t;uniform vec2 d;varying vec2 vU;void main(){vec3 c=texture2D(t,vU).rgb*.227;c+=(texture2D(t,vU+d*1.385).rgb+texture2D(t,vU-d*1.385).rgb)*.316;c+=(texture2D(t,vU+d*3.231).rgb+texture2D(t,vU-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    // out of focus: every blurred point spreads into a small disc, sharp things in front do not smear into it
    const taps = this.tier > 1 ? 18 : 10; this.mBok = mat(`uniform sampler2D t;uniform vec2 rad;varying vec2 vU;void main(){vec3 s=vec3(0.);float w=1e-4,n=0.;for(int i=0;i<${taps};i++){float f=float(i)+.5,r=sqrt(f/${taps}.),a=f*2.39996;vec4 c=texture2D(t,vU+vec2(cos(a),sin(a))*r*rad);float b=1.-c.a;vec3 q=min(c.rgb,vec3(9.));float k=b*b*(1.+1.6*max(q.r,max(q.g,q.b)));s+=q*k;w+=k;n+=b;}gl_FragColor=vec4(s/w,n/${taps}.);}`, { t: { value: null }, rad: { value: new THREE.Vector2() } });
    this.mSoft = mat(`uniform sampler2D t;uniform vec2 px;varying vec2 vU;void main(){vec4 c=texture2D(t,vU)*.36;for(int i=0;i<4;i++){float a=float(i)*1.5708+.6;c+=texture2D(t,vU+vec2(cos(a),sin(a))*px*1.35)*.16;}gl_FragColor=c;}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    // where things nearly touch, light does not get in: how much of the open half-space each point sees, worked out from the depth of the picture
    this.mShade = mat(`uniform sampler2D d;uniform vec2 px;uniform vec4 pj;uniform vec2 nf;varying vec2 vU;
float Z(vec2 u){float z=texture2D(d,u).r*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}
vec3 P(vec2 u){float z=Z(u);return vec3((u*2.-1.)*pj.xy*z,z);}
void main(){vec3 p=P(vU);if(p.z>14.){gl_FragColor=vec4(1.,p.z,0.,1.);return;}
vec3 r=P(vU+vec2(px.x,0.))-p,l=p-P(vU-vec2(px.x,0.)),t=P(vU+vec2(0.,px.y))-p,b=p-P(vU-vec2(0.,px.y));vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t.z)<abs(b.z)?t:b;vec3 n=normalize(cross(dx,dy));if(dot(n,p)>0.)n=-n;
vec3 v=normalize(-p);float R=pj.z,rs=min(R/(p.z*pj.y*2.),.22),ig=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),of=fract(ig*7.13+.37);float sum=0.;
if(rs>px.y*1.5)for(int s=0;s<${this.tier > 1 ? 3 : 1};s++){float a=(float(s)+ig)*${(Math.PI / (this.tier > 1 ? 3 : 1)).toFixed(5)};vec2 w=vec2(cos(a),sin(a));vec2 o=w*rs*vec2(pj.y/pj.x,1.);
vec3 dv=vec3(w,0.),od=dv-v*dot(dv,v),ax=normalize(cross(od,v)),pn=n-ax*dot(n,ax);float pl=length(pn),cn=clamp(dot(pn,v)/max(pl,1e-4),0.,1.),gn=sign(dot(od,pn))*acos(cn);vec2 h=vec2(cos(gn+1.5708),cos(gn-1.5708));
for(int k=0;k<${this.tier > 1 ? 5 : 4};k++){float f=(float(k)+of)/${this.tier > 1 ? 5 : 4}.;f=f*f+.012;vec3 e=P(vU+o*f)-p,g=P(vU-o*f)-p;float le=length(e),lg=length(g);
h.x=max(h.x,mix(-1.,dot(e,v)/le,clamp(1.6-1.6*le/R,0.,1.)));h.y=max(h.y,mix(-1.,dot(g,v)/lg,clamp(1.6-1.6*lg/R,0.,1.)));}
float h1=acos(clamp(h.x,-1.,1.)),h0=-acos(clamp(h.y,-1.,1.));h1=gn+min(h1-gn,1.5708);h0=gn+max(h0-gn,-1.5708);sum+=pl*.25*((cn+2.*h0*sin(gn)-cos(2.*h0-gn))+(cn+2.*h1*sin(gn)-cos(2.*h1-gn)));}
else sum=${this.tier > 1 ? 3 : 1}.;gl_FragColor=vec4(clamp(sum/${this.tier > 1 ? 3 : 1}.,0.,1.),p.z,0.,1.);}`, { d: { value: null }, px: { value: new THREE.Vector2() }, pj: { value: new THREE.Vector4() }, nf: { value: new THREE.Vector2(.045, 40) } });
    this.mShadeB = mat(`uniform sampler2D t;uniform vec2 px;varying vec2 vU;void main(){vec2 c=texture2D(t,vU).rg;float s=0.,w=0.;for(int i=0;i<16;i++){vec2 q=texture2D(t,vU+(vec2(float(i%4),float(i/4))-1.5)*px).rg;float k=max(0.,1.-abs(q.g-c.g)/(.03+.02*c.g))+1e-3;s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mOut = mat(`uniform sampler2D sh;uniform float shK;uniform sampler2D t,b0,b1,b2,bk;uniform float time,jolt,hurt,low,fade,asp,firstP;uniform vec4 drops[10],gr;uniform vec3 cold,warm;varying vec2 vU;${NOISE}
// how film takes light: long soft shoulders, and a colour that gets very bright goes pale instead of loud (the AgX curve, as fitted for real time by B. Wrensch, MIT)
vec3 film_(vec3 c){const mat3 R=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956),Q=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187);
const mat3 I=mat3(.856627153,.137318973,.111898212,.0951212405,.761241991,.0767994186,.0482516061,.101439036,.811302368),O=mat3(1.12710058,-.141329763,-.141329763,-.110606643,1.15782370,-.110606643,-.0164939387,-.0164939387,1.25193641);
c=max(I*(R*c),1e-10);c=clamp((log2(c)+12.47393)/16.5,0.,1.);vec3 a=c*c,b=a*a;c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
c=pow(max(c,0.),vec3(1.20));float l=dot(c,vec3(.2126,.7152,.0722));c=O*(l+(c-l)*1.16);return clamp(Q*pow(max(c,0.),vec3(2.2)),0.,1.);}
void main(){vec2 c=vU-.5;vec2 cc=c*vec2(asp,1.);float r2=dot(c,c);vec2 u=vU;vec3 col;
// blood on the eye: too near to be sharp, so it is a soft dark stain with a ragged edge that slowly runs
float film=0.;vec2 bend=vec2(0.);if(firstP>.5)for(int i=0;i<10;i++){vec4 d=drops[i];if(d.w<=0.)continue;vec2 q=(vU-d.xy)*vec2(asp,1.);float R=d.z*2.0,run=1.-d.w,s=d.x*31.+d.y*17.;if(abs(q.x)>R*2.4||q.y>R*2.4||q.y<-R*(2.4+5.*run))continue;
float an=s*6.3,ca2=cos(an),sa2=sin(an);vec2 w=vec2(ca2*q.x-sa2*q.y,sa2*q.x+ca2*q.y);w.x*=.55+.6*fract(s*3.7);float n=n3(vec3(w*(1.5/R),s))*.62+n3(vec3(w*(4.6/R),s+5.))*.38;float k=smoothstep(1.10,.10,length(w)/R+(n-.5)*1.05);
float sx=q.x+R*.5*(n3(vec3(q.y*3./R,s,1.))-.5),tl=R*(.9+4.2*run);k=max(k,smoothstep(R*.30,R*.02,abs(sx))*smoothstep(R*.4,-R*.2,q.y)*smoothstep(-tl,-tl*.45,q.y)*.62);k*=smoothstep(0.,.45,d.w);film=max(film,k);bend+=q*k*.10;}
u-=bend;
float ca=.0011+.007*jolt+.0025*hurt;vec2 dir=c*r2*4.;
vec4 mid=texture2D(t,u);col=vec3(texture2D(t,u+dir*ca*2.).r,mid.g,texture2D(t,u-dir*ca*2.).b);col=mix(col,texture2D(bk,u).rgb,smoothstep(.04,.80,1.-mid.a));
if(shK>0.){float a=texture2D(sh,u).r,lu=max(col.r,max(col.g,col.b));a=mix(1.,a,shK*(1.-smoothstep(1.2,4.,lu)));vec3 al=clamp(col/(lu+.05),0.,1.)*.45;col*=max(vec3(a),((a*(2.0404*al-.3324)+(-4.7951*al+.6417))*a+(2.7552*al+.6903))*a);}
if(jolt>.02){vec3 s=vec3(0.);for(int i=1;i<=5;i++)s+=texture2D(t,.5+(u-.5)*(1.-float(i)*.012*jolt)).rgb;col=mix(col,s*.2,sat1(jolt*1.4)*smoothstep(.02,.22,r2));}
vec3 bl=texture2D(b0,u).rgb*.42+texture2D(b1,u).rgb*.33+texture2D(b2,u).rgb*.30;col+=bl*.62;
if(film>.003){col=mix(col,texture2D(b0,u).rgb*.55+col*.45,film*.6);col=mix(col,col*vec3(.58,.060,.045)+vec3(.010,.0004,.0003),smoothstep(.0,.72,film)*.93);}
col*=gr.x;col=film_(col);
float l=dot(col,vec3(.3,.59,.11));col=mix(vec3(l),col,1.07-.62*low*(.7+.3*sin(time*5.)));col=mix(col,col*vec3(.90,.98,1.10),(1.-smoothstep(0.,.42,l))*.35);
// a phone's sensor: colder shadows, harder middle, clean whites
{vec3 g=max(col-.006,0.);g=mix(g,g*g*(3.-2.*g),gr.y);float q=dot(g,vec3(.3,.59,.11));g=mix(g*cold,g*warm,smoothstep(.06,.55,q));
// colour that is already there deepens, grey stays grey
float mx=max(g.r,max(g.g,g.b)),sa=(mx-min(g.r,min(g.g,g.b)))/max(mx,1e-3);float sk=smoothstep(.02,.14,g.r-g.g)*smoothstep(.015,.09,g.g-g.b)*smoothstep(.985,.90,sa);col=mix(vec3(q),g,gr.z+.24*sa*(1.-sa*.55)-.40*sk);col=max(col,0.);}
col*=1.-smoothstep(.10,.62,r2*(1.+.55*low))*gr.w;
float edge=smoothstep(.10,.50,r2)*(hurt*.75+low*.30);col=mix(col,vec3(.22,.004,.002)*(.4+l),edge);
col=pow(col,vec3(1./2.2));col+=(h31(vec3(gl_FragCoord.xy,fract(time)*61.))-.5)*.032;
gl_FragColor=vec4(col*fade,1.);}`.replace('void main(){vec2 c', 'float sat1(float x){return clamp(x,0.,1.);}\nvoid main(){vec2 c'), {
      sh: { value: null }, shK: { value: 0 }, t: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, bk: { value: null }, time: { value: 0 }, jolt: { value: 0 }, hurt: { value: 0 }, low: { value: 0 }, fade: { value: 1 }, asp: { value: 1 }, firstP: { value: 0 }, gr: { value: new THREE.Vector4(1.3, .4, 1.03, .46) }, cold: { value: new V3(.90, 1.01, 1.10) }, warm: { value: new V3(1.035, 1, .95) }, drops: { value: this.drops },
    });
  }

  size(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr; this.r.setPixelRatio(1); this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    this.targets();
  }

  targets() {
    const W = Math.max(2, Math.round(this.w * this.dpr * this.scale)), H = Math.max(2, Math.round(this.h * this.dpr * this.scale));
    if (this.mirror) this.mirror.size(W, H);
    for (const k of ['main', 's0', 's1', 'k0', 'k1', 'a0', 'c0', 'a1', 'c1', 'a2', 'c2']) this[k] && this[k].dispose();
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    const dt = this.deep === false ? null : new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.main && this.main.depthTexture && this.main.depthTexture.dispose();
    this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.tier > 1 ? 4 : 2, ...(dt ? { depthTexture: dt } : {}) });
    this.k0 = new THREE.WebGLRenderTarget(Math.max(2, W >> 1), Math.max(2, H >> 1), o); this.k1 = new THREE.WebGLRenderTarget(Math.max(2, W >> 1), Math.max(2, H >> 1), o);
    { const q = { type: THREE.HalfFloatType, depthBuffer: false, format: THREE.RGBAFormat }, a = Math.max(2, W >> 1), b = Math.max(2, H >> 1); this.s0 = new THREE.WebGLRenderTarget(a, b, q); this.s1 = new THREE.WebGLRenderTarget(a, b, q); }
    let w = W >> 2, h = H >> 2;
    for (let i = 0; i < 3; i++) { w = Math.max(2, w); h = Math.max(2, h); this['a' + i] = new THREE.WebGLRenderTarget(w, h, o); this['c' + i] = new THREE.WebGLRenderTarget(w, h, o); w >>= 1; h >>= 1; }
    this.cam.aspect = W / H;
  }

  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.qs, this.qc); }

  render() {
    const r = this.r;
    if (this.mirror) this.mirror.render(r, this.scene, this.cam);
    r.setRenderTarget(this.main); r.render(this.scene, this.cam);
    const info = { tris: r.info.render.triangles, calls: r.info.render.calls };
    // a graphics chip that cannot hand over the depth of a smoothed picture simply goes without the contact shading
    if (!this.asked) { this.asked = true; const e = r.getContext().getError(); if (e) { console.warn('depth', e); this.shadeOn = this.deep = this.shadeCan = false; this.targets(); } }
    if (this.shadeOn) {
      const S = this.mShade.uniforms, T = this.mShadeB.uniforms, c = this.cam, y = Math.tan(c.fov * Math.PI / 360) / c.zoom; S.d.value = this.main.depthTexture; S.px.value.set(1 / this.s0.width, 1 / this.s0.height); S.pj.value.set(y * c.aspect, y, .42, 0); S.nf.value.set(c.near, c.far); this.pass(this.mShade, this.s0);
      T.t.value = this.s0.texture; T.px.value.copy(S.px.value); this.pass(this.mShadeB, this.s1);
    }
    const B = this.mBright.uniforms, L = this.mBlur.uniforms;
    B.t.value = this.main.texture; B.px.value.set(1 / this.main.width, 1 / this.main.height); this.pass(this.mBright, this.a0);
    let src = this.a0;
    for (let i = 0; i < 3; i++) {
      const a = this['a' + i], c = this['c' + i];
      if (i) { L.t.value = src.texture; L.d.value.set(0, 0); this.pass(this.mBlur, a); }
      L.t.value = a.texture; L.d.value.set(1 / a.width, 0); this.pass(this.mBlur, c);
      L.t.value = c.texture; L.d.value.set(0, 1 / a.height); this.pass(this.mBlur, a); src = a;
    }
    { const K = this.mBok.uniforms, a = this.cam.aspect, R = .0040 * (this.soft || 1) * Math.min(1, .6 + .4 * a); K.t.value = this.main.texture; K.rad.value.set(R / a, R); this.pass(this.mBok, this.k0); const S = this.mSoft.uniforms; S.t.value = this.k0.texture; S.px.value.set(1 / this.k0.width, 1 / this.k0.height); this.pass(this.mSoft, this.k1); }
    const O = this.mOut.uniforms; O.bk.value = this.k1.texture; O.sh.value = this.s1.texture; O.shK.value = this.shadeOn ? this.shadeK : 0;
    O.t.value = this.main.texture; O.b0.value = this.a0.texture; O.b1.value = this.a1.texture; O.b2.value = this.a2.texture;
    O.time.value = this.t % 100; O.jolt.value = this.jolt; O.hurt.value = this.hurt; O.low.value = this.low; O.fade.value = this.fade; O.asp.value = this.cam.aspect; O.firstP.value = this.first > .6 ? 1 : 0;
    this.pass(this.mOut, null);
    return info;
  }

  // every place has its own way of taking the light
  grade(g, cold, warm, soft = 1) { this.soft = soft; const O = this.mOut.uniforms; O.gr.value.set(...g); O.cold.value.set(...cold); O.warm.value.set(...warm); }

  // the picture is knocked about: d is the world direction of the blow
  hit(d, k, mine) {
    // struck: thrown the way the fist went. landing one: the view lunges in after it
    k *= this.calm ?? 1; const side = -d[0] * Math.cos(this.yaw) + d[2] * Math.sin(this.yaw), q = mine ? 4.6 : 2.7;
    this.trauma = Math.min(1, this.trauma + k * (mine ? .80 : .50));
    this.kickV.x += d[0] * k * q; this.kickV.y += (d[1] * .7 + .10) * k * q * .7; this.kickV.z += d[2] * k * q;
    this.rollV += (side || .3) * k * (mine ? 4.4 : 2.3);
    this.zoom = Math.max(this.zoom, k); this.jolt = Math.max(this.jolt, k * (mine ? 1 : .62));
    if (mine) this.hurt = Math.min(1, this.hurt + k * .9);
  }

  splat(n, big) { for (let i = 0; i < n; i++) { const d = this.drops[this.dropI++ % 10], a = Math.random() * TAU, R = .20 + Math.random() * .34; d.set(.5 + Math.cos(a) * R, .5 + Math.sin(a) * R, (.010 + .034 * Math.random() * Math.random()) * (big ? 1.45 : 1), 1); } }

  toggle() { this.wantFirst = !this.wantFirst; return this.wantFirst; }

  snap(me, foe) { const p = me.pos(), q = foe.pos(); this.yaw = Math.atan2(q[0] - p[0], q[2] - p[2]); this.yawOff = 0; this.snapNow = true; }

  update(dt, me, foe) {
    this.t += dt;
    const c = this.cam, asp = c.aspect, tall = sat((1.05 - asp) / .55);
    this.first += ((this.wantFirst && this.mode === 'fight' ? 1 : 0) - this.first) * ease(7, dt);
    if (this.snapNow) this.first = this.wantFirst ? 1 : 0;
    this.trauma = Math.max(0, this.trauma - dt * 1.9); this.jolt *= Math.exp(-9 * dt); this.hurt *= Math.exp(-2.2 * dt); this.zoom *= Math.exp(-7 * dt);
    for (const d of this.drops) if (d.w > 0) { d.w -= dt * .20; d.y -= dt * .018 * d.z / .05; }
    for (const k of ['x', 'y', 'z']) { this.kickV[k] += (-160 * this.kick[k] - 15 * this.kickV[k]) * dt; this.kick[k] = clamp(this.kick[k] + this.kickV[k] * dt, -.35, .35); }
    this.rollV += (-130 * this.roll - 12 * this.rollV) * dt; this.roll = clamp(this.roll + this.rollV * dt, -.3, .3);
    this.yawOff *= Math.exp(-1.1 * dt); this.pitchOff *= Math.exp(-1.6 * dt);

    const p = me.chestPos(), hip = me.pos(), q = foe.pos(), fc = foe.chestPos(), s = me.rig.s;
    const pv = [mix(p[0], hip[0], .5), 0, mix(p[2], hip[2], .5)];
    const gap = Math.hypot(q[0] - pv[0], q[2] - pv[2]);
    let face = Math.atan2(q[0] - pv[0], q[2] - pv[2]);
    if (gap < .35) face = this.yaw;
    this.yaw += wrapA(face - this.yaw) * (this.snapNow ? 1 : ease((gap < .8 ? 3.6 : 5.5) + 7 * Math.min(1, this.aside || 0), dt));
    const yaw = this.yaw + this.yawOff, sn = Math.sin(yaw), cs = Math.cos(yaw);      // forward (sn,cs), right (-cs,sn)
    const tr = this.trauma * this.trauma, sh = k => wob(this.t * 23, k) * tr;

    // --- over the shoulder
    const down = me.state === 'down' || me.state === 'ko' ? 1 : 0;
    this.sink = mix(this.sink || 0, down, ease(2.6, dt));
    const arms = this.arms, D = (arms ? mix(1.58, 1.92, tall) * s + .10 * Math.max(0, gap - 2.2) : mix(1.72, 2.55, tall) * s + .16 * Math.max(0, gap - 1.2)) + .7 * this.sink - .22 * (this.over || 0), near = sat((1.35 - gap) / .6), side = (arms ? mix(.60, .80, tall) + .22 * near : mix(.62, 1.10, tall) + mix(.26, .18, tall) * near) * s + (this.aside || 0) * (arms ? .55 : 1), H = (arms ? mix(1.72, 1.92, tall) + .12 * near : mix(1.72, 2.20, tall) + .08 * near) * s + .10 * this.pitchOff - .35 * this.sink;
    // when his own back comes between us and the other man's face, a pace to the side
    { const H = me.headPos(), Q = foe.headPos(), ux = Q[0] - this.pos.x, uz = Q[2] - this.pos.z, ul = Math.hypot(ux, uz) || 1, lat = d => (-(d[0] - this.pos.x) * uz + (d[2] - this.pos.z) * ux) / ul, w = down || !foe.up ? 0 : clamp((Math.max(lat(H), lat(p) + .06) + .40 * s) * 1.7, 0, 1.05); this.aside = mix(this.aside || 0, w, ease(w > (this.aside || 0) ? 6.5 : 1.0, dt)); }
    // over a man on the floor his own back would hide everything: the view comes round to the side, whichever has more room, and looks down on the two
    const lay = !arms && this.mode === 'fight' && !foe.up && !down && gap < 1.9; this.over = mix(this.over || 0, lay ? 1 : 0, ease(lay ? 2.2 : 1.8, dt)); if (this.over < .04 || !this.sw) { const r = s_ => Math.hypot(pv[0] - sn * D * .8 - cs * D * .9 * s_, pv[2] - cs * D * .8 + sn * D * .9 * s_); this.sw = r(1) < r(-1) + 1.0 ? 1 : -1; }
    const O_ = smooth(this.over), ph = .74 * O_, D_ = D * Math.cos(ph), sd = mix(side, D * Math.sin(ph) * this.sw + side * .35 * this.sw, O_);
    let x = pv[0] - sn * D_ - cs * sd, z = pv[2] - cs * D_ + sn * sd, y = H + .30 * O_;
    const R = Math.hypot(x, z), lim = 5.15;
    if (R > lim) { const k = lim / R; x *= k; z *= k; y += (R - lim) * .42; } y = Math.min(y, this.lid || 9);      // under a low ceiling things hang
    const sh_ = side * mix(.18, .04, tall) * (1 - O_), far_ = arms ? .84 : .60, tx = mix(pv[0], mix(q[0], fc[0], .7 * O_), far_) - cs * sh_, tz = mix(pv[2], mix(q[2], fc[2], .7 * O_), far_) + sn * sh_, ty = arms ? mix(mix(1.16, 1.02, tall) * s, fc[1] - .16, .5) : mix(mix(1.24, 1.12, tall) * s, mix(p[1], fc[1], .5) - .08, .35) - .44 * O_;
    const k = this.snapNow ? 1 : ease(9, dt), kt = this.snapNow ? 1 : ease(11, dt);
    this.pos.x += (x - this.pos.x) * k; this.pos.y += (y - this.pos.y) * (this.snapNow ? 1 : ease(6, dt)); this.pos.z += (z - this.pos.z) * k;
    this.look.x += (tx - this.look.x) * kt; this.look.y += (ty - this.look.y) * (this.snapNow ? 1 : ease(6, dt)); this.look.z += (tz - this.look.z) * kt;
    const P3 = _a.copy(this.pos), L3 = _b.copy(this.look);

    if (c.view && c.view.enabled && this.mode !== 'turn') c.clearViewOffset(); let lens = 0;
    if (this.mode === 'turn') {
      // his own body, turned slowly or by the finger; he stands where the paper leaves room
      const wide = asp > 1.1, b = me.rig.b.pelvis; this.spin = mix(this.spin ?? .3, .3, ease(.8, dt)); this.turn = (this.turn || 0) + this.spin * dt; const a = me.mo.yaw + this.turn, r = wide ? 3.3 : 4.0; let x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; const o = Math.hypot(x, z); if (o > 4.75) { x *= 4.75 / o; z *= 4.75 / o; }
      P3.set(x, 1.32, z); L3.set(b.x, .96 * s, b.z); lens = wide ? 44 : 56; this.oP = this.oP ? this.oP.copy(P3) : P3.clone(); this.oL = this.oL ? this.oL.copy(L3) : L3.clone(); c.setViewOffset(this.w, this.h, Math.round(this.w * (wide ? .19 : 0)), Math.round(this.h * (wide ? .02 : .225)), this.w, this.h);
    } else if (this.mode === 'replay') {
      const q = this.replay, u = Math.min(1, q.t / 3.2), a = q.a + q.side * mix(-.30, .34, smooth(u)), v = (me.state === 'ko' ? me : foe).chestPos(), f = smooth((q.t - 1.5) / 1.5), r = mix(2.15, 1.80, smooth(u)) * (1 + .30 * tall); let x = q.p[0] + Math.sin(a) * r, z = q.p[2] + Math.cos(a) * r; const o = Math.hypot(x, z); if (o > RIM) { x *= RIM / o; z *= RIM / o; }
      const lo = 1 - sat((q.p[1] - .55) / .45);      // struck on the floor, it is looked at from closer to the floor
      P3.set(x, mix(mix(1.52, 1.18, smooth(u)), mix(1.30, .82, smooth(u)), lo), z); L3.set(mix(q.p[0], v[0], f * .8), mix(mix(Math.max(1.0, q.p[1] - mix(.16, .30, tall)), q.p[1] + .22, lo), v[1] + .15, f * .8), mix(q.p[2], v[2], f * .8)); lens = mix(44, 52, tall); this.oP = this.oP ? this.oP.copy(P3) : P3.clone(); this.oL = this.oL ? this.oL.copy(L3) : L3.clone(); this.orbit = a;
    } else if (this.mode !== 'fight') {
      // title and knockout: a slow walk round the pit
      this.orbit += dt * (this.mode === 'title' ? .10 : .32);
      const mid = [(p[0] + fc[0]) / 2, 0, (p[2] + fc[2]) / 2]; let low = 0;
      // when they lie far apart it stays with the one who does not get up
      { const L = this.mode === 'ko' && (me.state === 'ko' ? me : foe.state === 'ko' ? foe : null); if (L) { const q = L.chestPos(), b = L.pos(), sp = Math.hypot(p[0] - fc[0], p[2] - fc[2]); low = sat((sp - .8) / 1.2) * mix(.5, .92, tall); mid[0] = mix(mid[0], (q[0] + b[0]) / 2, low); mid[2] = mix(mid[2], (q[2] + b[2]) / 2, low); } }
      const rr = this.mode === 'title' ? 2.75 + tall * .75 : 2.45 + tall * 1.1;
      // near the edge of the ring it swings to and fro on the inner side instead of walking through the onlookers
      let oa = this.orbit; { const mr = Math.hypot(mid[0], mid[2]), w = smooth((mr - .8) / .9); if (w > 0) { const inw = Math.atan2(-mid[0], -mid[2]), d = wrapA(oa - inw); oa = inw + mix(d, 1.1 * Math.asin(Math.sin(d)) * .6366, w); } }
      let ox = mid[0] + Math.sin(oa) * rr, oz = mid[2] + Math.cos(oa) * rr; const o = Math.hypot(ox, oz); if (o > RIM) { ox *= RIM / o; oz *= RIM / o; }
      _c.set(ox, this.mode === 'title' ? 1.42 : 1.15, oz); _d.set(mid[0], this.mode === 'title' ? mix(1.22, .16, tall) : mix(mix(.75, 1.1, .4) + tall * .05, .42, low), mid[2]);
      const e = this.snapNow ? 1 : ease(3, dt);
      this.oP = this.oP ? this.oP.lerp(_c, e) : _c.clone(); this.oL = this.oL ? this.oL.lerp(_d, e) : _d.clone();
      // round the men, never through them
      for (const f of [me, foe]) for (const n of ['chest', 'pelvis', 'head']) { const b = f.rig.b[n], dx = this.oP.x - b.x, dy = (this.oP.y - b.y) * .7, dz = this.oP.z - b.z, d = Math.hypot(dx, dy, dz), m = 1.15; if (d < m) { const h = Math.hypot(dx, dz) || 1e-3, k = (m - d) * .9; this.oP.x += dx / h * k; this.oP.z += dz / h * k; } }
      { const r = Math.hypot(this.oP.x, this.oP.z); if (r > RIM) { this.oP.x *= RIM / r; this.oP.z *= RIM / r; this.oP.y += (r - RIM) * .5; } }
      P3.copy(this.oP); L3.copy(this.oL);
    } else { this.oP = this.oP ? this.oP.copy(this.pos) : this.pos.clone(); this.oL = this.oL ? this.oL.copy(this.look) : this.look.clone(); this.orbit = Math.atan2(this.pos.x - (p[0] + fc[0]) / 2, this.pos.z - (p[2] + fc[2]) / 2); }

    let fov = lens ? lens : (arms && this.mode === 'fight' ? mix(41, 55, tall) : mix(53, 61, tall)) - 6.5 * this.zoom, roll = this.roll * .5 + sh(3) * .05;
    c.up.set(0, 1, 0);
    // held in somebody's hands, not on a stand
    const hh = k => wob(this.t * .75 + k * 7, k) * (this.mode === 'fight' ? 1 : .6);
    c.position.copy(P3).add(_c.set(sh(0) * .06 + this.kick.x * .35 + hh(6) * .014, sh(1) * .06 + this.kick.y * .35 + hh(7) * .011, sh(2) * .06 + this.kick.z * .35 + hh(8) * .014));
    c.lookAt(L3.x + sh(4) * .05 + this.kick.x * .5 + hh(9) * .016, L3.y + sh(5) * .05 + this.kick.y * .5 + hh(10) * .014, L3.z); roll += hh(11) * .0035;

    // --- the fighter's own eyes
    if (this.first > .001) {
      const h = me.rig.b.head, C = h.c, ey = me.rig.data.eyeC, E = h.point([0 - C[0], ey[0][1] + .030 - C[1], ey[0][2] + .030 - C[2]], [0, 0, 0]);
      const hd = foe.headPos(), far = Math.hypot(mix(hd[0], fc[0], .4) - E[0], mix(hd[2], fc[2], .4) - E[2]), aimY = Math.max(mix(foe.up ? hd[1] - .13 * s : fc[1], fc[1], .25), E[1] - (foe.up ? mix(.50, .62, tall) : 9) * Math.max(.25, far));
      _q1.copy(c.quaternion);
      // run through, he looks down at what is sticking in him
      const ag = me.arm && me.arm.grab && me.arm.grab.kind === 'shaft' ? 1 : me.arm && me.arm.agony > .3 ? .35 : 0; this.down = mix(this.down || 0, ag, ease(ag > (this.down || 0) ? 5 : 2.2, dt));
      const m = _m.lookAt(_c.set(E[0], E[1], E[2]), _d.set(mix(hd[0], fc[0], .4), aimY - this.down * mix(.34, .20, tall) * far, mix(hd[2], fc[2], .4)), _up);
      _q2.setFromRotationMatrix(m);
      _q2.multiply(_q3.setFromEuler(_e.set(-this.pitchOff * .5, this.yawOff, 0)));
      // the skull itself carries the view when it is struck or falling
      _q3.set(h.qx, h.qy, h.qz, h.qw).multiply(_flip);
      const low = down || me.state === 'rise'; this.lie = low ? (this.lie || 0) + dt : 0; const own = low ? mix(.92, .22, smooth((this.lie - .45) / .9)) : clamp(.22 + .55 * me.mo.daze + 1.1 * (h.hurt || 0), 0, .8);
      this.own = mix(this.own === undefined ? own : this.own, own, ease(own > (this.own || 0) ? 26 : 4.5, dt));
      _q2.slerp(_q3, this.own);
      const f = smooth(this.first);
      c.quaternion.copy(_q1).slerp(_q2, f);
      { const vx = E[0] - hd[0], vy = E[1] - hd[1], vz = E[2] - hd[2], q = Math.hypot(vx, vy, vz), w = Math.max(0, .42 - q); this.back = mix(this.back || 0, w, ease(w > (this.back || 0) ? 14 : 5, dt)); if (this.back > .002 && q > .05) { E[0] += vx / q * this.back * .30; E[1] += this.back * .55; E[2] += vz / q * this.back * .30; } }
      // a fist held right before his eyes: he draws his head back a little rather than look into it
      { const P = this.duckV || (this.duckV = new V3()), w = _d.set(0, 0, 0); for (const n of ['handL', 'handR']) { const b = foe.rig.b[n]; const x = E[0] - b.x, y = E[1] - b.y, z = E[2] - b.z, q = Math.hypot(x, y, z) || 1, k = Math.max(0, .21 - q) / q; w.x += x * k; w.y += (y + .3 * q) * k; w.z += z * k; } if (w.length() > .15) w.setLength(.15);
        // his own arm going past his eyes: the same, but less, or he would look down his own collar
        const o = _own.set(0, 0, 0); for (const n of ['farmL', 'farmR', 'handL', 'handR']) { const b = me.rig.b[n]; const x = E[0] - b.x, y = E[1] - b.y, z = E[2] - b.z, q = Math.hypot(x, y, z) || 1, k = Math.max(0, .22 - q) / q; o.x += x * k; o.y += Math.max(0, y) * k; o.z += z * k; } if (o.length() > (low ? .2 : .08)) o.setLength(low ? .2 : .08); w.add(o); P.lerp(w, ease(w.lengthSq() > P.lengthSq() ? 26 : 6, dt)); E[0] += P.x; E[1] += P.y; E[2] += P.z; }
      if (low) E[1] = Math.max(E[1], .17);
      const a = ease(40, dt); this.eP = this.eP && !this.snapNow ? this.eP.lerp(_c.set(E[0], E[1], E[2]), a) : new V3(E[0], E[1], E[2]);
      _c.copy(P3).add(_d.set(this.kick.x, this.kick.y, this.kick.z).multiplyScalar(.3 * (1 - f)));
      // breast to breast there is no room for the eyes: they stay outside the other man, by a hand's breadth
      { const W = this.room || (this.room = new V3()), n = _d.set(0, 0, 0); for (const [k, r] of ROOM) { const b = foe.rig.b[k], x = this.eP.x + n.x - b.x, y = this.eP.y + n.y - b.y, z = this.eP.z + n.z - b.z, q = Math.hypot(x, y, z) || 1, o = r * foe.rig.s - q; if (o > 0) { n.x += x / q * o; n.y += Math.max(-.2, y / q) * o; n.z += z / q * o; } } W.lerp(n, n.lengthSq() > W.lengthSq() ? 1 : ease(6, dt)); _c.lerp(_own.copy(this.eP).add(W), f); }
      c.position.copy(_c);
      fov = mix(fov, mix(73, 90, tall) - 5 * this.zoom, f); roll = roll * .8;
    }
    this.fill.position.copy(c.position); this.fill.position.y += .5; this.fill.intensity = this.mode === 'turn' ? 4.2 : mix(1.5, .45, this.first) * (this.arms ? 1.8 : 1);
    c.rotateZ(roll); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.snapNow = false;
  }
}
const ROOM = [['head', .26], ['chest', .275], ['uarmL', .16], ['uarmR', .16], ['farmL', .13], ['farmR', .13]];
const _own = new V3(), _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _up = new V3(0, 1, 0), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _flip = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI);
