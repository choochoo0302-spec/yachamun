// What every ground has in common: a floor that remembers what fell on it, walls whose light was worked out beforehand, onlookers, lamps that burn,
// haze, things lying about. Each place says for itself how its floor is made, where its lamps hang and who may stand where.
import * as THREE from 'three';
import { Arena, glowTexture, shadeTexture } from './arena.js';
import { Crowd } from './crowd.js';
import { bytes, rng, mix, sat, TAU } from './math.js';
import { NOISE, KEEN, glowing, kept } from './look.js';
import { Mirror, SHINE, STAND } from './mirror.js';
import { Props } from './props.js';

export const V3 = THREE.Vector3;
export const f3 = v => (+v).toFixed(4);
export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
// letters and paint that have seen weather
export const worn = (x, w, h, n, r) => { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.globalAlpha = .15 + .8 * r(); x.beginPath(); x.ellipse(r() * w, r() * h, 1 + 5 * r() * r(), 1 + 14 * r() * r(), r() * 3, 0, 7); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; };
export const FONT = '"Black Han Sans","Noto Sans KR",sans-serif';

// raindrops on standing water: every square of the floor has its own drop, again and again
const RAINED = `
{vec2 rg=vec2(0.);float near_=smoothstep(10.,2.5,length(vViewPosition));if(near_>.01)for(int k=0;k<LAYERS;k++){float s=k==0?2.9:4.3;vec2 q=vWo.xz*s+float(k)*7.3,c=floor(q),f=q-c;float h=fract(sin(dot(c,vec2(12.71,31.17))+float(k)*3.)*4375.85),T=uTime*(1.05+.6*h)+h*9.,t=fract(T),st=floor(T);vec2 o=vec2(fract(h*57.3+st*.37),fract(h*91.7+st*.71))*.5+.25,d=f-o;float L=length(d),r=t*.40,w=.045+.05*t,e=(L-r)/w;if(abs(e)<2.2)rg+=d/max(L,1e-3)*cos(e*3.)*exp(-e*e)*(1.-t)*(1.-t);}
normal=normalize(normal+(viewMatrix*vec4(rg.x,0.,rg.y,0.)).xyz*.55*near_*(.25+.75*damp));}`;

export class Place extends Arena {
  get name() { return 'place'; }
  get gaps() { return []; }
  get shiny() { return true; }
  get soft() { return !!this.floor().press; }      // snow and sand take a print
  get trail() { return [1, 1]; }            // how bright and how dense the trail of a fast arm looks here

  build(T, renderer, opt) {
    this.glow = glowTexture(); this.dim = shadeTexture(); this.data = opt.room; this.wetLine = this.floor().damp; this.mirror = this.shiny ? new Mirror(this.low) : null; this.ground(T, renderer); this.room(opt.room, opt.photo); if (opt.sky) this.sky(opt.sky); this.signs(opt); this.people(opt); this.lights(); this.glow_(); this.air(); this.rail(); this.things(); this.more(opt);
    if (this.mirror) this.mirror.hide.push(this.sand, this.motes, ...(this.low ? [this.crowd.group] : []));
  }
  signs() { } more() { } things() { this.litter(); }
  dispose() { super.dispose(); for (const t of this.mine) t.dispose(); }

  // ---------------------------------------------------------------- the floor. floor() gives: size, damp and rim (where the noise turns to water), tint, coat and rough (more code), paint, rain
  ground(T, renderer) {
    this.soak(renderer); const F = this.floor(), P_ = this.low ? 1024 : 2048, S = 2048, k = P_ / 13, mir = this.mirror, fN = this.film.n;
    const paint = canvas(F.paint ? P_ : 4, F.paint ? P_ : 4, (x, w) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, w); if (F.paint) F.paint(x, k, v => (v + 6.5) * k); });
    this.rip = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 9, 0)) }; this.ripI = 0;
    // where the concrete is bare, wet, sealed or oily
    const spots = kept(renderer, 1024, 24, 'vec4(n3(vec3(w*.55,3.))*.55+n3(vec3(w*1.7,5.))*.30+n3(vec3(w*5.1,8.))*.15,n3(vec3(w*.62+vec2(3.1,1.7),4.))*.8+n3(vec3(w*3.3,7.))*.2,n3(vec3(w*2.6,12.)),n3(vec3(w*.9+7.,9.)))');
    this.mine = [paint, spots.owner];
    const env = this.reflections(renderer), m = new THREE.MeshStandardMaterial({ map: T.conc_a, normalMap: T.conc_n, normalScale: new THREE.Vector2(F.bump ?? .9, F.bump ?? .9), roughness: .9, envMap: env, envMapIntensity: F.env ?? .55 }), rt = this.bloodRT.texture, span = this.span;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tBlood: { value: rt }, tFilm: this.film.tex, tSpots: { value: spots }, tPaint: { value: paint }, uFeet: this.feet, uRip: this.rip, uTime: this.U.time }, mir ? mir.U : {});
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;varying vec3 vWo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position.xy;vWo=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tBlood,tPaint,tSpots,tMir,tFilm;uniform mat4 uMx;uniform float uMir,uTime;uniform vec4 uFeet[16],uRip[6];varying vec2 vW;varying vec3 vWo;float wetB,damp,rgh,bH;${NOISE}${KEEN}
// the stain map read through a smooth curve, so that small drops stay round close up
float stain(vec2 u,float lod){const float S=${S.toFixed(1)};float far=textureLod(tBlood,u,max(lod,0.)).r;if(lod>1.)return far;vec2 p=u*S-.5,f=fract(p),i=floor(p);vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.+f*f*(3.*f-6.))/6.,w2=(1.+3.*f*(1.+f*(1.-f)))/6.,w3=f*f*f/6.,g0=w0+w1,g1=w2+w3,h0=w1/g0-1.+i+.5,h1=w3/g1+1.+i+.5;h0/=S;h1/=S;
float b=(textureLod(tBlood,vec2(h0.x,h0.y),0.).r*g0.x+textureLod(tBlood,vec2(h1.x,h0.y),0.).r*g1.x)*g0.y+(textureLod(tBlood,vec2(h0.x,h1.y),0.).r*g0.x+textureLod(tBlood,vec2(h1.x,h1.y),0.).r*g1.x)*g1.y;return mix(b,far,smoothstep(0.,1.,lod));}
// the liquid film, read the same way: depth in mm, what it has wetted, what the rain carries off
vec3 filmed(vec2 u){const float S=${fN.toFixed(1)};vec2 p=u*S-.5,f=fract(p),i=floor(p);vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.+f*f*(3.*f-6.))/6.,w2=(1.+3.*f*(1.+f*(1.-f)))/6.,w3=f*f*f/6.,g0=w0+w1,g1=w2+w3,h0=w1/g0-1.+i+.5,h1=w3/g1+1.+i+.5;h0/=S;h1/=S;
return (texture2D(tFilm,vec2(h0.x,h0.y)).rgb*g0.x+texture2D(tFilm,vec2(h1.x,h0.y)).rgb*g1.x)*g0.y+(texture2D(tFilm,vec2(h0.x,h1.y)).rgb*g0.x+texture2D(tFilm,vec2(h1.x,h1.y)).rgb*g1.x)*g1.y;}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
vec4 spots=texture2D(tSpots,vW/24.+.5);float big=spots.r,fine=n3(vec3(vW*38.,2.));diffuseColor.rgb*=mix(.46,1.02,big);
// second reading of the tile at another size, so it never repeats to the eye
diffuseColor.rgb*=.55+.9*texture2D(map,vMapUv*.37+.31).g*1.15;
vec4 pt=texture2D(tPaint,vW/13.+.5)*step(max(abs(vW.x),abs(vW.y)),6.45);float worn=pt.r+pt.g>.002?smoothstep(.30,.62,n3(vec3(vW*7.,1.))*.6+n3(vec3(vW*31.,6.))*.4+(big-.5)*.5):0.;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.555,.53)*(.75+.4*fine),pt.r*worn*.88);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.37,.045)*(.75+.4*fine),pt.g*worn*.86);diffuseColor.rgb*=1.-.55*pt.b*(.5+.6*fine);
float coatK=0.,bH_=0.;${F.coat || ''}
float seal=smoothstep(.36,.66,big*.62+.38*spots.b);float oil=smoothstep(.70,.80,spots.a)${F.press ? '*0.' : ''};diffuseColor.rgb*=1.-.55*oil;
damp=smoothstep(${f3(F.damp[0])},${f3(F.damp[1])},spots.g);float rim=smoothstep(${f3(F.rim[0])},${f3(F.rim[1])},spots.g);diffuseColor.rgb*=1.-.42*rim;diffuseColor.rgb*=mix(vec3(${F.tint.map(f3)})*mix(1.12,.86,seal),vec3(1.),coatK);
vec2 bu=vW/${span.toFixed(2)}+.5;float in_=step(max(abs(vW.x),abs(vW.y)),${(span / 2).toFixed(2)});vec2 bw=fwidth(bu)*${S.toFixed(1)};float b0=0.,eg=.5;
// the ragged edges of a stain are only worked out where there is one: a coarse look at the map says so
if(in_>.5&&textureLod(tBlood,bu,${(Math.log2(.082 * S / span)).toFixed(2)}).r>0.){vec2 wr=vec2(n3(vec3(vW*150.,1.)),n3(vec3(vW*150.,9.)))-.5,wr2=vec2(n3(vec3(vW*46.,2.)),n3(vec3(vW*46.,6.)))-.5;vec2 wr3=vec2(n3(vec3(vW*6.5,4.)),n3(vec3(vW*6.5,11.)))-.5;b0=stain(bu+(wr*.0052+wr2*.0075+wr3*.075)/${span.toFixed(2)},log2(max(max(bw.x,bw.y),1e-4)));eg=n3(vec3(vW*420.,3.));}
// thin at the edge and drying first there, deep and black in the middle; concrete drinks a little round it
float film=smoothstep(.085,.125,b0*(.90+.20*eg)),halo=smoothstep(.03,.10,b0);wetB=smoothstep(.20,.62,b0*(.88+.24*eg));bH=smoothstep(.07,.34,b0)*.0016+wetB*.0010+bH_;${F.press ? `
// pressed in: lower, darker at the bottom, a little heaped round the edge\n{float pl=log2(max(max(bw.x,bw.y),1e-4)),pr=in_>.5?min(1.1,textureLod(tBlood,bu,max(pl,0.)).g):0.,wide=in_>.5?min(1.1,textureLod(tBlood,bu,max(pl,0.)+3.2).g):0.;float loose=1.-smoothstep(.0,.7,pr);bH=bH*.4+(${F.press.lie})*loose-pr*${f3(F.press.deep)}+max(0.,wide-pr)*${f3(F.press.deep * .55)};diffuseColor.rgb*=1.-${f3(F.press.dark)}*smoothstep(.10,.75,pr);diffuseColor.rgb*=1.+.10*smoothstep(.05,.3,wide-pr);}` : ''}float ring=film*(1.-smoothstep(.125,.24,b0));
diffuseColor.rgb*=1.-.22*halo;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.40,.030,.022)+vec3(.0145,.0005,.0004),film*.97);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.0012,.0010),max(wetB*.95,ring*.45));rgh=mix(mix(.66,.25,seal)+.14*(fine-.5)-.10*pt.r*worn,.50,oil*.6);${F.rough || ''}rgh=mix(rgh,.22,rim*.75);rgh=mix(rgh,.045,damp);rgh=mix(rgh,.34,film);rgh=mix(rgh,.075,wetB);
// what is still liquid: its depth decides its colour (thin lets the ground through red, deep swallows the light), its edge stands up round and catches the lamps
if(in_>.5){vec3 q0=texture2D(tFilm,bu).rgb;if(q0.r+q0.g+q0.b>0.){vec2 wb=vec2(n3(vec3(vW*150.,1.)),n3(vec3(vW*150.,9.)))-.5,wc=vec2(n3(vec3(vW*34.,2.)),n3(vec3(vW*34.,6.)))-.5;vec3 fl=filmed(bu+(wb*.0018+wc*.0055)/${span.toFixed(2)});float e0=.30+.16*(fine-.5),liq=smoothstep(e0-.07,e0+.07,fl.r),th=max(fl.r-e0*.45,0.)*liq;
float was=smoothstep(.20,.62,fl.g*(.72+.34*fine+.22*n3(vec3(vW*70.,5.))))*(1.-liq);${F.bleed && F.bleed.soak > .1 ? `
// drunk by the ground: the more of it between the grains the deeper the red, running out to pink
{float q=max(fl.b*(.75+.5*n3(vec3(vW*60.,15.)))-.02,0.);was=0.;diffuseColor.rgb*=exp(-q*vec3(.95,3.6,3.7));}` : 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.40,.034,.026)+vec3(.0085,.0003,.0003),was*.93);rgh=mix(rgh,.30,was*.8);'}${F.bleed && F.bleed.wash ? `
{float run=smoothstep(.04,.75,fl.b)*(1.-liq);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.22,.20)+vec3(.010,.0010,.0009),run*.85);rgh=mix(rgh,.10,run*.7);}` : ''}
vec3 T=exp(-th*vec3(1.25,8.5,9.4));float dp=smoothstep(.2,1.9,th);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*T+mix(vec3(.034,.0012,.0010),vec3(.0125,.00040,.00036),dp)*(1.-T),liq);rgh=mix(rgh,.05,liq);film=max(film,liq);wetB=max(wetB,liq);bH=mix(bH,bH_*.25+${((F.bleed && F.bleed.hc || 1.7) * .00105).toFixed(5)}*smoothstep(e0-.05,e0+1.05,fl.r),liq);}}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(rgh,.06);')
        .replace('#include <aomap_fragment>', STAND + (mir ? 'reflectedLight.indirectSpecular*=1.-uMir;' : '' + `reflectedLight.directSpecular=min(reflectedLight.directSpecular*${f3(F.spec ?? 1)},vec3(${f3(F.glare ?? 60)}));`))
        .replace('#include <opaque_fragment>', `${mir ? SHINE.replace('SHINEK', f3(F.shine ?? .95)) : ''}\n#include <opaque_fragment>\ngl_FragColor.a=keen(length(vViewPosition));`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,max(damp*.96,max(film*.55,wetB*.96))));\n{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dFdx(bH)*r1+dFdy(bH)*r2);normal=normalize(abs(dt)*normal-gr*smoothstep(7.,2.,length(vViewPosition))+normal*1e-9);}\nif(damp>.05){vec2 rg2=vec2(0.);for(int i=0;i<6;i++){vec4 r=uRip[i];if(r.z>1.8)continue;vec2 q=vWo.xz-r.xy;float d=length(q),f=r.z*.62,w=.035+.10*r.z,e=(d-f)/w;if(abs(e)>2.5)continue;rg2+=q/max(d,1e-3)*cos((d-f)*(95.-30.*r.z))*exp(-e*e)*exp(-r.z*2.3)*r.w;}normal=normalize(normal+(viewMatrix*vec4(rg2.x,0.,rg2.y,0.)).xyz*.30*damp);}' + (F.rain ? RAINED.replace('LAYERS', this.low ? 1 : 2) : ''));
    };
    m.customProgramCacheKey = () => 'floor' + this.name + this.low; const g = new THREE.PlaneGeometry(F.size[0], F.size[1]), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2.7, p.getY(i) / 2.7);
    this.sand = new THREE.Mesh(g, m); this.sand.rotation.x = -Math.PI / 2; this.sand.receiveShadow = true; this.scene.add(this.sand);
  }

  // what lies beyond: one long picture, endlessly far away. d: { lat: [lowest, highest] in degrees, gain }
  sky(tex) {
    const [a, b] = this.far.lat.map(v => v * Math.PI / 180), nx = 72, ny = 14, p = [], u = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const e = a + (b - a) * j / ny, z = (i / nx - .5) * TAU; p.push(Math.sin(z) * Math.cos(e) * 30, Math.sin(e) * 30, -Math.cos(z) * Math.cos(e) * 30); u.push(i / nx, j / ny); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; I.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(I); tex.wrapS = THREE.RepeatWrapping;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, uniforms: { map: { value: tex }, top: { value: this.far.top || this.fog.c }, gain: { value: this.far.gain } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.99995,p.w);}',
      fragmentShader: `uniform sampler2D map;uniform vec3 top;uniform float gain;varying vec2 vU;${KEEN}void main(){vec3 c=texture2D(map,vU).rgb*gain;gl_FragColor=vec4(mix(c,top,smoothstep(.80,.99,vU.y)),keen(40.));}` });
    this.farAway = new THREE.Mesh(g, m); this.farAway.frustumCulled = false; this.farAway.renderOrder = -5; this.scene.add(this.farAway);
  }

  // who looks on. rows: [radius, height, how many, light]
  onlookers(opt, rows, o) {
    const q = this.low ? .74 : 1, G = this.gaps, gap = (a, k) => k > 0 && G.some(([c, w]) => Math.abs(((a - c + Math.PI * 3) % TAU) - Math.PI) < (k === 1 ? w * .65 : w));
    this.crowd = new Crowd(this.scene, opt.crowd.data, opt.crowd.atlas, rows.map(([R, y, n, l]) => [R, y, Math.round(n * q), l]), this.U, this.fog, { low: this.low, seed: 47, gain: .98, gap, ...o });
    // each of them takes the light from the floor he stands on
    const S = this.crowd.spots, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.dim, color: new THREE.Color(1, 1, 1).multiplyScalar(Math.min(.8, this.grounded * 1.9)), transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: false }), S.length), M = new THREE.Matrix4(), tq = new THREE.Quaternion(), v = new V3(), w = new V3(.62, 1, .50), up = new V3(0, 1, 0);
    S.forEach((a, i) => m.setMatrixAt(i, M.compose(v.set(a.x, a.y + .006, a.z), tq.setFromAxisAngle(up, a.a), w))); m.frustumCulled = false; m.renderOrder = 1; this.scene.add(m); if (this.mirror) this.mirror.hide.push(m);
  }
  get grounded() { return .34; }

  // ---------------------------------------------------------------- lamps: sky and ground, one that throws the shadows, and the others
  lamp(o) {
    const l = new THREE.SpotLight(o.c, o.i, o.d ?? 15, o.a ?? .7, o.soft ?? .7, o.decay ?? 1.3); l.position.set(...o.p); l.target.position.set(...o.at); this.scene.add(l, l.target);
    if (o.shadow && !(this.low && o.shadow < 2)) { l.castShadow = true; l.shadow.mapSize.setScalar(o.shadow > 1 ? this.low ? 1024 : 2048 : 1024); l.shadow.camera.near = o.near ?? .6; l.shadow.camera.far = o.far ?? 13; l.shadow.bias = -.0005; l.shadow.normalBias = .018; l.shadow.radius = o.blur ?? 4; if (o.map) l.map = o.map; } return l;
  }
  hang(h, key, rest) { this.hemi = new THREE.HemisphereLight(...h); this.scene.add(this.hemi); this.key = this.lamp({ shadow: 2, ...key }); this.keyI = key.i; this.others = rest.map(o => this.lamp(o)); }

  // a soft light hung in the air
  spr(x, y, z, s, c, o) { const p = new THREE.Sprite(glowing(new THREE.SpriteMaterial({ map: this.glow, color: new THREE.Color(...c), opacity: o, fog: false }))); p.scale.setScalar(s); p.position.set(x, y, z); p.userData.o = o; this.scene.add(p); return p; }
  // many small lights in one go: [x, y, z, size, r, g, b]
  dots(list) {
    const n = list.length, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n); list.forEach((q, i) => { p.set(q.slice(0, 3), i * 3); s[i] = q[3]; c.set(q.slice(4), i * 3); }); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('sz', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { px: this.PX, uFlick: this.U.flick }, vertexShader: 'attribute vec3 col;attribute float sz;uniform float px;varying vec3 vC;void main(){vC=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(px*sz/max(-m.z,.4),420.);gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform float uFlick;varying vec3 vC;void main(){float d=max(0.,1.-2.*length(gl_PointCoord-.5));gl_FragColor=vec4(d*d*d*(.35+.65*d)*vC*uFlick,1.);}' }); glowing(m);
    const o = new THREE.Points(g, m); o.frustumCulled = false; this.scene.add(o); if (this.mirror) this.mirror.hide.push(o); return o;
  }
  // tubes of light. B: boxes [x, y, z, half sizes, colour, how hot]; T: bent glass [from, to, radius, colour, how hot]
  tubes(B, T) {
    const n = B.length + T.length, m = this.neons = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 2, 8, 1), new THREE.MeshBasicMaterial({ fog: false }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), v = new V3();
    // a bright heart and a coloured edge: hot colour leans to white
    const hot = (c, k) => new THREE.Color(...c.map(x => (x * .80 + .20) * k * .55 + x * k * .45)); let i = 0;
    for (const [x, y, z, hx, hy, hz, c, k] of B) { const L = Math.max(hx, hy, hz), ax = L === hx ? [1, 0, 0] : L === hy ? [0, 1, 0] : [0, 0, 1], r = L === hx ? [hy, hz] : L === hy ? [hx, hz] : [hx, hy]; q.setFromUnitVectors(up, v.set(...ax)); M.compose(new V3(x, y, z), q, new V3(Math.max(...r), L, Math.max(...r))); m.setMatrixAt(i, M); m.setColorAt(i++, hot(c, k)); }
    for (const [a, b, r, c, k] of T) { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = v.length(); q.setFromUnitVectors(up, v.normalize()); M.compose(new V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new V3(r, L / 2 + r * .6, r)); m.setMatrixAt(i, M); m.setColorAt(i++, hot(c, k)); }
    m.frustumCulled = false; this.scene.add(m); if (!this.mirror) return;
    // the floor sees them at low resolution: there they are drawn thicker and dimmer, or they would break into dashes
    const fat = new THREE.InstancedMesh(m.geometry, new THREE.MeshBasicMaterial({ fog: false }), n), c0 = new THREE.Color(), P0 = new V3(), S0 = new V3(); for (let k = 0; k < n; k++) { m.getMatrixAt(k, M); M.decompose(P0, q, S0); const w = Math.max(.030, S0.x); M.compose(P0, q, new V3(w, S0.y, w)); fat.setMatrixAt(k, M); m.getColorAt(k, c0); fat.setColorAt(k, c0.multiplyScalar(Math.min(1, S0.x / w * 1.5))); } fat.frustumCulled = false; fat.visible = false; this.scene.add(fat); this.mirror.only.push(fat); this.mirror.hide.push(m);
  }
  // the name of the house, bent in glass: lines from (0,0) to (1,1) for each of its two letters
  static letters() { return [[[...Array(19)].map((_, i) => [.30 + .22 * Math.cos(i / 18 * TAU), .50 + .24 * Math.sin(i / 18 * TAU)]), [[.68, .02], [.68, .98]], [[.68, .66], [.93, .66]], [[.68, .36], [.93, .36]]], [[[.22, .96], [.46, .96]], [[.07, .74], [.61, .74]], [[.35, .74], [.30, .50], [.07, .20]], [[.31, .50], [.61, .20]], [[.76, .02], [.76, .98]], [[.76, .50], [1, .50]]]]; }

  // sun through holes in a roof. holes: three corners each; the beam is a leaning box, and how much lit dust a look passes through is worked out exactly
  sunbeams(holes, dir, col, k) {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { time: this.U.time, col: { value: new THREE.Color(...col) }, k: { value: k }, sun: { value: new V3(...dir) } },
      vertexShader: 'varying vec3 vL,vC,vW;void main(){mat4 I=modelMatrix*instanceMatrix;vec4 w=I*vec4(position,1.);vW=w.xyz;vL=position;vC=(inverse(I)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float time,k;uniform vec3 col,sun;varying vec3 vL,vC,vW;${NOISE}void main(){vec3 d=vL-vC,q=1./(sign(d)*max(abs(d),1e-4)),a=(vec3(-.5)-vC)*q,b=(vec3(.5)-vC)*q,lo=min(a,b);float t0=clamp(max(lo.x,max(lo.y,lo.z)),0.,1.);vec3 ray=vW-cameraPosition;float L=length(ray)*(1.-t0);vec3 mid=cameraPosition+ray*(t0+1.)*.5;
float n=n3(mid*1.1+vec3(time*.05,time*.02,0.))*.6+n3(mid*3.3-vec3(0.,time*.06,time*.03))*.4,ph=.45+1.1*pow(max(0.,dot(normalize(ray),-sun)),3.);gl_FragColor=vec4(col*k*min(L,2.6)*(.25+1.25*n)*ph,1.);}` });
    glowing(m); const n = holes.length, o = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, n), M = new THREE.Matrix4(); holes.forEach(([a, b, c], i) => { const h = Math.max(a[1], b[1], c[1]) / -dir[1], u = [0, 1, 2].map(j => b[j] - a[j]), v = [0, 1, 2].map(j => c[j] - a[j]), w = dir.map(x => x * h), p = [0, 1, 2].map(j => a[j] + (u[j] + v[j] + w[j]) / 2); M.set(u[0], v[0], w[0], p[0], u[1], v[1], w[1], p[1], u[2], v[2], w[2], p[2], 0, 0, 0, 1); if (M.determinant() < 0) M.set(v[0], u[0], w[0], p[0], v[1], u[1], w[1], p[1], v[2], u[2], w[2], p[2], 0, 0, 0, 1); o.setMatrixAt(i, M); });
    o.frustumCulled = false; this.scene.add(o); return o;
  }

  // haze a lamp cuts out of the air: { p, to (direction), r0, r1, len, c, k }
  shafts(list, still) {
    for (const o of list) {
      const g = new THREE.CylinderGeometry(o.r1, o.r0, o.len, o.n ?? 20, 1, true).translate(0, o.len / 2, 0), m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: this.U.time, col: { value: new THREE.Color(...o.c) }, k: { value: o.k } },
        vertexShader: `varying vec3 vN,vV,vW;varying float vT;void main(){vT=position.y/${f3(o.len)};vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalMatrix*normal;vec4 m=viewMatrix*w;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
        fragmentShader: `uniform float time,k;uniform vec3 col;varying vec3 vN,vV,vW;varying float vT;${NOISE}void main(){float f=pow(clamp(abs(dot(normalize(vN+1e-5),normalize(vV+1e-5))),1e-4,1.),1.8);float n=n3(vW*1.6+vec3(time*.12,time*.03,0.))*.6+n3(vW*4.1-vec3(0.,time*.10,0.))*.4;gl_FragColor=vec4(col*f*(.25+1.1*n)*${still ? 'smoothstep(1.,.62,vT)*smoothstep(0.,.10,vT)' : 'pow(clamp(1.-vT,0.,1.),1.7)*smoothstep(.0,.03,vT)'}*k*smoothstep(.3,1.2,length(vV)),1.);}` });
      glowing(m); const c = new THREE.Mesh(g, m); c.position.set(...o.p); c.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3(...o.to).normalize()); this.scene.add(c);
    }
  }
  // rain: thin streaks that the lamps pick out, and where each comes down a small crown of water. lamps: [[x, y, z], [r, g, b]] x3
  rain(n, lamps, sky) {
    const r = rng(8), W = 12, H = 6.4, q = new Float32Array(n * 6), e = new Float32Array(n * 4), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const a = [r() * W, r() * H, r() * W]; q.set(a, i * 6); q.set(a, i * 6 + 3); const h = r(), k = r(); e.set([0, h, 1, h], i * 4); } g.setAttribute('position', new THREE.BufferAttribute(q, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 2));
    const U = { time: this.U.time, lp: { value: lamps.map(l => new V3(...l[0])) }, lc: { value: lamps.map(l => new THREE.Color(...l[1])) }, sky: { value: new THREE.Color(...sky) }, px: this.PX }, light = 'vec3 lit(vec3 p){vec3 c=sky;for(int i=0;i<3;i++){vec3 q=lp[i]-p;c+=lc[i]/(1.+dot(q,q));}return c;}';
    const m = glowing(new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute vec2 e;uniform float time;uniform vec3 lp[3],lc[3],sky;varying vec3 vC;${light}void main(){vec3 p=position;float v=7.4+2.2*e.y;p.y=mod(p.y-time*v,${H.toFixed(1)});p.xz=mod(p.xz+vec2(.55,.28)*time-cameraPosition.xz,${W.toFixed(1)})-${(W / 2).toFixed(1)}+cameraPosition.xz;vec3 c=lit(p);p+=e.x*vec3(-.018,.030*v,-.009);vec4 m=viewMatrix*vec4(p,1.);float d=-m.z;vC=c*(1.-e.x)*smoothstep(.25,1.1,d)*smoothstep(9.,2.5,d);gl_Position=projectionMatrix*m;}`, fragmentShader: 'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}' })), o = this.drizzle = new THREE.LineSegments(g, m); o.frustumCulled = false; this.scene.add(o);
    const N = Math.round(n * .22), h = new Float32Array(N * 3); for (let i = 0; i < h.length; i++) h[i] = r(); const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(h, 3));
    const m2 = glowing(new THREE.ShaderMaterial({ uniforms: U, vertexShader: `uniform float time,px;uniform vec3 lp[3],lc[3],sky;varying vec3 vC;varying float vT;${light}float h1(float a){return fract(sin(a*12.9898)*4375.545);}void main(){float T=time*(3.6+2.*position.y)+position.x*61.,s=floor(T);vT=fract(T);vec3 p=vec3(h1(s+position.z*17.)*11.-5.5,.012,h1(s*1.7+position.x*29.)*11.-5.5);vC=lit(p+vec3(0.,.6,0.));vec4 m=viewMatrix*vec4(p,1.);gl_PointSize=min(px*(.045+.05*vT)/max(-m.z,.4),46.);m.xyz*=1.-min(.03/max(-m.z,.4),.1);gl_Position=projectionMatrix*m;}`,
      fragmentShader: 'varying vec3 vC;varying float vT;void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;float k=0.;for(int i=0;i<5;i++){float a=float(i)-2.,w=.5+.5*sin(a*7.3+vC.r*90.);vec2 o=vec2(a*.36*vT*(1.+.4*w),-.55+(1.25+.5*w)*vT-1.7*vT*vT);k+=smoothstep(.15,.02,length(q-o))*(.5+.5*w);}k+=smoothstep(.10,.0,abs(length((q+vec2(0.,.6))*vec2(1.,3.2))-.25-.6*vT))*.35*(1.-vT);gl_FragColor=vec4(vC*k*(1.-vT)*1.1,1.);}' })), o2 = new THREE.Points(g2, m2); o2.frustumCulled = false; this.scene.add(o2); if (this.mirror) this.mirror.hide.push(o, o2);
  }

  // snow: flakes of every size on their own crooked way down, bright where a lamp finds them. lamps as for the rain
  snow(n, lamps, sky, wind = [.22, .08]) {
    const r = rng(9), W = 13, H = 6.6, q = new Float32Array(n * 3), e = new Float32Array(n * 4), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { q.set([r() * W, r() * H, r() * W], i * 3); e.set([r(), r(), r(), r()], i * 4); } g.setAttribute('position', new THREE.BufferAttribute(q, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { time: this.U.time, lp: { value: lamps.map(l => new V3(...l[0])) }, lc: { value: lamps.map(l => new THREE.Color(...l[1])) }, sky: { value: new THREE.Color(...sky) }, px: this.PX, wind: { value: new THREE.Vector2(...wind) } },
      vertexShader: `attribute vec4 e;uniform float time,px;uniform vec2 wind;uniform vec3 lp[3],lc[3],sky;varying vec3 vC;varying float vA;void main(){vec3 p=position;float v=.62+.55*e.x;p.y=mod(p.y-time*v,${H.toFixed(1)});p.xz+=wind*time*(.6+.8*e.y)+vec2(sin(time*(.7+e.z)+e.w*40.),cos(time*(.6+e.w)+e.z*40.))*(.10+.12*e.y);p.xz=mod(p.xz-cameraPosition.xz,${W.toFixed(1)})-${(W / 2).toFixed(1)}+cameraPosition.xz;vec3 c=sky;for(int i=0;i<3;i++){vec3 q=lp[i]-p;c+=lc[i]/(1.+dot(q,q));}vec4 m=viewMatrix*vec4(p,1.);float d=-m.z;vC=c;vA=smoothstep(.22,.9,d)*smoothstep(9.5,4.,d)*(.55+.45*e.y);gl_PointSize=clamp(px*(.017+.026*e.x*e.x)/max(d,.3),1.2,30.);vA*=min(1.,px*(.017+.026*e.x*e.x)/max(d,.3)/1.2);gl_Position=projectionMatrix*m;}`,
      fragmentShader: 'varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC,vA*smoothstep(1.,.35,d));}' }), o = this.flakes = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; this.scene.add(o); return o;
  }
  // fire in a drum: [x, y, z, width, height] each; it turns to the eye and never burns the same way twice
  flames(list) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, .5, 0), m = glowing(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: this.U.time }, vertexShader: 'varying vec2 vU;varying float vS;void main(){vU=uv;vec4 o=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);vS=o.x*7.+o.z*3.;float w=length((instanceMatrix*vec4(1.,0.,0.,0.)).xyz),h=length((instanceMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 d=cameraPosition-o.xyz;vec2 r=normalize(vec2(d.z,-d.x)+1e-5);vec3 p=o.xyz+vec3(r.x,0.,r.y)*position.x*w+vec3(0.,position.y*h,0.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: `uniform float time;varying vec2 vU;varying float vS;${NOISE}void main(){float y=vU.y,x=(vU.x-.5)*2.,t=time*1.0+vS;float w1=n3(vec3(x*1.6,y*2.2-t*2.1,vS+t*.3))-.5,w2=n3(vec3(x*4.2,y*4.6-t*3.9,vS*2.+t*.5))-.5;float q=x+w1*.95*y*1.5+w2*.42*y;float body=(1.-smoothstep(.0,.62*(1.-y*.72)+.02,abs(q)))*smoothstep(1.,.35,y+.28*w1)*smoothstep(-.02,.10,y);float tongue=smoothstep(.12,.62,body+.65*w2+.35*w1);float hot=body*tongue;vec3 c=mix(vec3(1.,.20,.02),vec3(1.,.62,.18),smoothstep(.15,.6,hot));c=mix(c,vec3(1.,.90,.62),smoothstep(.55,1.,hot)*(1.-y));gl_FragColor=vec4(c*hot*(5.2-3.*y),1.);}` })), o = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4();
    list.forEach(([x, y, z, w, h], i) => o.setMatrixAt(i, M.makeScale(w, h, 1).setPosition(x, y, z))); o.frustumCulled = false; o.renderOrder = 5; this.scene.add(o); return o;
  }

  air() { super.air(); this.scene.remove(this.beam); this.beam.geometry.dispose(); this.beam.material.dispose(); this.beam = new THREE.Object3D(); }

  // what a puddle or a bottle sees when it looks up: boxes and balls of light, [shape, colour, x, y, z, turn]
  around(renderer, back, list) {
    const s = new THREE.Scene(); s.background = new THREE.Color(...back); for (const [g, c, x, y, z, t = 0] of list) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = t; s.add(m); }
    const P = new THREE.PMREMGenerator(renderer), rt = P.fromScene(s, .0, .1, 40); P.dispose(); s.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); this.env = rt; return rt.texture;
  }

  room(d, photo) {
    const g = new THREE.BufferGeometry(), p = bytes(Int16Array, d.p), f = new Float32Array(p.length); for (let i = 0; i < p.length; i++) f[i] = p[i] / (d.k || 2500);
    g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('uv', new THREE.BufferAttribute(bytes(Uint16Array, d.uv), 2, true)); g.setIndex(new THREE.BufferAttribute(bytes(d.wide ? Uint32Array : Uint16Array, d.i), 1));
    const m = new THREE.ShaderMaterial({ side: this.shiny ? THREE.FrontSide : THREE.DoubleSide, uniforms: { map: { value: photo }, uFlick: this.U.flick, fogc: { value: this.fog.c }, fogd: { value: this.fog.d }, gain: { value: d.gain } },
      vertexShader: 'varying vec2 vU;varying vec3 vV,vP;void main(){vU=uv;vP=position;vec4 m=modelViewMatrix*vec4(position,1.);vV=m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform sampler2D map;uniform float uFlick,fogd,gain;uniform vec3 fogc;varying vec2 vU;varying vec3 vV,vP;${NOISE}${KEEN}void main(){vec3 c=texture2D(map,vU).rgb*gain;c*=mix(1.,uFlick,.6)*(.90+.20*n3(vP*34.));float f=1.-exp(-fogd*fogd*dot(vV,vV));gl_FragColor=vec4(mix(c,fogc,f),keen(length(vV)));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    this.walls = new THREE.Mesh(g, m); this.scene.add(this.walls);
  }

  wetAt(x, z) {
    const fr = v => v - Math.floor(v), h = (a, b, c) => { a = fr(a * .1031); b = fr(b * .1031); c = fr(c * .1031); const d = a * (c + 31.32) + b * (b + 31.32) + c * (a + 31.32); a += d; b += d; c += d; return fr((a + b) * c); };
    const n3 = (a, b, c) => { const i = Math.floor(a), j = Math.floor(b), k = Math.floor(c), s = t => t * t * (3 - 2 * t), u = s(a - i), v = s(b - j), w = s(c - k), m = mix; return m(m(m(h(i, j, k), h(i + 1, j, k), u), m(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), m(m(h(i, j, k + 1), h(i + 1, j, k + 1), u), m(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w); };
    const X = x, Y = -z, q = n3(X * .62 + 3.1, Y * .62 + 1.7, 4) * .8 + n3(X * 3.3, Y * 3.3, 7) * .2; const [a, b] = this.wetLine; return sat((q - a) / (b - a));
  }
  tread(x, z, k, fx) {
    const w = this.wetAt(x, z); if (w < .3) return w; this.rip.value[this.ripI++ % 6].set(x, z, 0, .35 + .65 * k); if (fx) for (let i = 0, n = Math.round((3 + 12 * k) * w); i < n; i++) { const a = Math.random() * TAU, s = (.35 + 1.1 * Math.random()) * (.5 + k); fx.add(x + Math.cos(a) * .07, .012, z + Math.sin(a) * .11, Math.cos(a) * s, .5 + 1.5 * Math.random() * (.4 + k), Math.sin(a) * s, .0007 + .0014 * Math.random(), 1); } return w;
  }

  litter(want = { cones: 7, bottles: 16, cans: 14, cups: 12, stubs: 80, papers: 9 }) {
    const r = rng(77), D = new THREE.Object3D(), env = this.env.texture, lathe = (rows, n = 14) => new THREE.LatheGeometry(rows.map(([y, x]) => new THREE.Vector2(x, y)), n), free = [], C = c => new THREE.Color(c);
    const spot = (a, b, gap) => { for (let t = 0; t < 40; t++) { const q = r() * TAU, d = a + (b - a) * r(), x = Math.sin(q) * d, z = Math.cos(q) * d; if ((this.gaps || []).some(([c, w]) => Math.abs(((q - c + Math.PI * 3) % TAU) - Math.PI) < w * .5) || free.some(f => Math.hypot(f[0] - x, f[1] - z) < gap + f[2])) continue; free.push([x, z, gap]); return [x, z]; } return null; }, dark = [];
    const loose = []; const lay = (geo, mat, n, a, b, gap, put, tint, ph) => { if (!n) return; const m = new THREE.InstancedMesh(geo, mat, n); let k = 0; for (let i = 0; i < n; i++) { const p = spot(a, b, gap); if (!p) continue; D.position.set(p[0], 0, p[1]); D.rotation.set(0, 0, 0); D.scale.setScalar(1); const s = put(D, r); D.updateMatrix(); m.setMatrixAt(k, D.matrix); m.setColorAt(k++, C(tint[Math.floor(r() * tint.length)])); dark.push([p[0], p[1], s]); if (ph) loose.push([m, k - 1, ph, dark.length - 1, s]); } m.count = k; m.receiveShadow = true; m.castShadow = true; m.frustumCulled = false; this.scene.add(m); return m; };
    const std = (rough, metal, x = {}) => new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, envMap: env, envMapIntensity: .8, ...x });
    // traffic cones
    const cone = lathe([[0, .001], [0, .135], [.022, .135], [.024, .105], [.10, .090], [.36, .030], [.40, .024], [.402, .001]], 18), cm = std(.55, 0); cm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n{float w=smoothstep(.150,.153,vY)*smoothstep(.235,.232,vY);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62),w);diffuseColor.rgb*=.55+.6*n3(vec3(vY*60.,vMapless,3.));diffuseColor.rgb=mix(vec3(.018),diffuseColor.rgb,smoothstep(.020,.024,vY));}'.replace('vMapless', 'gl_FragCoord.x*.02')); };
    lay(cone, cm, want.cones || 0, 4.62, 4.78, .5, (o, q) => { if (q() < .25) { o.rotation.set(Math.PI / 2 - .12, 0, q() * TAU); o.position.y = .115; } else o.rotation.y = q() * TAU; return .22; }, [0xd2420c, 0xc43a08], { c: .11, h: .11, r: .10, m: 1.3, mu: .6, kick: .75, spin: 2.4, pts: [[.13, .012, 0, .012], [-.13, .012, 0, .012], [0, .012, .13, .012], [0, .012, -.13, .012], [.092, .012, .092, .012], [-.092, .012, -.092, .012], [-.092, .012, .092, .012], [.092, .012, -.092, .012], [0, .38, 0, .024], [0, .20, 0, .062]] });
    // bottles, cans, cups, stubs
    lay(lathe([[0, .001], [.002, .026], [.012, .032], [.055, .031], [.06, .029], [.075, .032], [.13, .032], [.155, .026], [.185, .013], [.19, .0135], [.205, .0135], [.206, .001]]), std(.12, 0, { transparent: false }), want.bottles || 0, 3.3, 4.86, .14, (o, q) => { o.rotation.set(Math.PI / 2, 0, q() * TAU); o.position.y = .032; return .10; }, [0x3c4a48, 0x2c5a3c, 0x54605e, 0x1c2a22], { c: .10, h: .10, r: .031, m: .05, drag: .5, spin: .5 });
    lay(lathe([[0, .001], [.001, .024], [.006, .031], [.03, .033], [.055, .026], [.075, .031], [.10, .033], [.108, .028], [.11, .026], [.107, .001]], 12), std(.30, .85), want.cans || 0, 3.0, 4.86, .14, (o, q) => { o.rotation.set(Math.PI / 2, 0, q() * TAU); o.scale.set(1.12, .92, .72 + .2 * q()); o.position.y = .027; return .08; }, [0x8a8d90, 0x9a2420, 0x204a90, 0x2a7a4a, 0xa08a40], { c: .055, h: .055, r: .027, m: .03, drag: .7, spin: .9 });
    lay(lathe([[0, .001], [.001, .027], [.088, .039], [.092, .041], [.090, .038], [.004, .025], [.003, .001]], 14), std(.8, 0), want.cups || 0, 4.30, 4.86, .09, (o, q) => { if (q() < .72) { o.rotation.set(Math.PI / 2 - .13, 0, q() * TAU); o.position.y = .034; } return .075; }, [0xb8b2a6, 0x8a6a4a, 0xa8a8a8], { c: .045, h: .046, r: .032, m: .02, drag: 1.6, spin: 1.6 });
    lay(new THREE.CylinderGeometry(.0040, .0040, .030, 6), std(.95, 0), Math.round((want.stubs || 0) * (this.low ? .5 : 1)), 3.3, 4.9, .02, (o, q) => { o.rotation.set(Math.PI / 2, 0, q() * TAU); o.position.y = .005; o.scale.y = .7 + .6 * q(); return .012; }, [0xb8b4aa, 0xb0742c, 0xa8a49a]);
    lay(new THREE.PlaneGeometry(.21, .297, 3, 4), std(.95, 0, { side: THREE.DoubleSide }), want.papers || 0, 4.2, 4.85, .16, (o, q) => { o.rotation.set(-Math.PI / 2 + .02, 0, q() * TAU); o.position.y = .006; o.scale.setScalar(.6 + .5 * q()); return 0; }, [0x8c8a84, 0x6c6a64, 0x9a2c44]);
    // the dark under each
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.dim, color: 0, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: false }), dark.length); m.material.color.setRGB(.62, .62, .62); dark.forEach(([x, z, s], i) => { D.position.set(x, .0035, z); D.rotation.set(0, 0, 0); D.scale.set(s * 1.5 || 1e-4, 1, s * 1.5 || 1e-4); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }); m.frustumCulled = false; m.renderOrder = 1; this.scene.add(m); if (this.mirror) this.mirror.hide.push(m);
    this.props = new Props(); for (const [q, i, ph, di, s] of loose) this.props.add(q, i, ph, m, di, s);
  }

  rail() { this.push = [new THREE.Vector4(), new THREE.Vector4()]; this.pushTo = [0, 0]; }
  lean(i, x, z, d) { this.pushTo[i] = Math.max(this.pushTo[i], d); this.cheerTo = Math.max(this.cheerTo, .5); }

  // flat picture or letters on a wall; lum above 1 burns
  sign(tex, w, h, pos, yaw, lum = [1, 1, 1], tilt = 0) { tex.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: new THREE.Color(...lum), fog: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); m.position.set(...pos); m.rotation.set(tilt, yaw, 0, 'YXZ'); this.scene.add(m); return m; }

  glimmer(t, dt) { for (const r of this.rip.value) if (r.z < 3) r.z += dt || 0; this.PX.value = this.dust.uniforms.px.value * 620; this.flicker(t); }
  flicker() { }
}
