// The strand behind the fish market, an hour before dark. The sun lies on the water, squid hang on their lines, two drums burn.
import * as THREE from 'three';
import { Place, V3, canvas, worn, FONT } from './place.js';
import { NOISE, KEEN } from './look.js';
import { rng, TAU } from './math.js';

const AZ = 25 * Math.PI / 180, EL = 9 * Math.PI / 180, SUN = [-Math.sin(AZ) * Math.cos(EL), -Math.sin(EL), Math.cos(AZ) * Math.cos(EL)], FAR = 30, FIRES = [[3.312, .84, 4.639], [-3.758, .84, -4.286]];
const FOG = { c: new THREE.Color(.50, .335, .26), d: .0062 }, TOP = new THREE.Color(.175, .215, .375);

export class Beach extends Place {
  get name() { return 'beach'; }
  get fog() { return FOG; }
  get back() { return TOP; }
  get far() { return { lat: [-4, 62], gain: 1.9, top: TOP }; }
  get shiny() { return false; }
  get gaps() { return [[.62, .24], [3.86, .24]]; }
  get grounded() { return .40; }
  get trail() { return [1.7, .55]; }
  get moteTint() { return [1.2, .75, .40]; }

  // sand: dry and loose up here, dark and smooth where the water reaches
  floor() {
    return { bleed: { hc: .65, soak: .85, bump: 1.0 }, size: [84, 26], damp: [2, 3], rim: [2, 3], tint: [1, 1, 1], env: .16, bump: .06, press: { deep: .017, dark: .24, lie: 'sin(vW.y*17.+n3(vec3(vW*1.1,8.))*9.)*.0011*smoothstep(3.6,5.4,length(vW))+n3(vec3(vW*3.2,3.))*.012+n3(vec3(vW*12.,5.))*.0035' },
      coat: `{float a=n3(vec3(vW*.8,81.)),b=n3(vec3(vW*4.3,83.)),g=n3(vec3(vW*190.,85.)),h=n3(vec3(vW*95.,87.));vec3 s=mix(vec3(.43,.345,.215),vec3(.56,.455,.295),a*.55+b*.45)*(.66+.42*g+.26*h);s=mix(s,vec3(.16,.13,.10),.75*smoothstep(.80,.86,g*.6+h*.4+.12*(b-.5)));float wet=smoothstep(8.3,10.6,vW.y+(a-.5)*1.6);s*=mix(1.,.36,wet);float weed=smoothstep(.30,.0,abs(vW.y-8.6-(a-.5)*2.2-.25*sin(vW.x*1.3)))*smoothstep(.52,.68,n3(vec3(vW*vec2(3.,9.),91.)));s=mix(s,vec3(.030,.036,.018),weed*.85);diffuseColor.rgb=s;coatK=1.;}`,
      rough: 'rgh=.92;{float w_=smoothstep(8.8,10.8,vW.y);rgh=mix(rgh,.22,w_);}' };
  }
  tread(x, z, k, fx) { if (fx) for (let i = 0, n = Math.round(2 + 9 * k); i < n; i++) fx.sand && fx.sand(x, z, .05 + .10 * k); return 0; }

  reflections(renderer) {
    const box = (...a) => new THREE.BoxGeometry(...a); return this.around(renderer, [.36, .33, .42], [[box(90, .1, 60), [.34, .25, .17], 0, -.2, 0], [box(60, 9, .1), [1.0, .55, .26], 6, 4, -26], [box(40, 12, .1), [.44, .32, .34], -30, 8, -20], [new THREE.SphereGeometry(1.6, 12, 8), [60, 30, 10], ...SUN.map(v => -v * 24)], [box(60, 2.4, .1), [.42, .33, .26], 0, 1.2, 11]]);
  }

  people(opt) {
    const s = SUN.map(v => -v); this.onlookers(opt, [[4.98, 0, 45, 1.], [5.72, 0, 48, .94], [6.72, .445, 40, .92], [7.7, 0, 22, .84]], { seed: 59, gap: (a, k) => { const d = Math.abs(a - Math.PI), g = this.gaps.some(([c, w]) => Math.abs(((a - c + Math.PI * 3) % TAU) - Math.PI) < w); return k > 0 ? g || d < .86 : d < .74 && Math.sin(a * 97.3) < .55; }, light: { foot: .62, sky: [.44, .42, .58], ground: [.40, .29, .20], lamps: [[[s[0], s[1] + .04, s[2]], [2.45, 1.22, .50]], [[.35, .35, -.9], [.30, .20, .16]], [[0, .5, 1], [.10, .10, .16]]] } });
  }

  lights() {
    this.hang([0x9a96c8, 0xc99463, 1.85], { c: 0xffa05a, i: 9.6, d: 0, a: .19, soft: .02, decay: 0, p: SUN.map(v => -v * FAR), at: [0, .7, 0], near: 18, far: 44, blur: 2.5 }, [
      { c: 0xffb98a, i: 1.5, d: 0, a: 1.0, soft: 1, decay: 0, p: [-7, 6, -9], at: [0, 1, 0] }, { c: 0xa8b4ff, i: .9, d: 0, a: 1.0, soft: 1, decay: 0, p: [3, 7, 10], at: [0, 1, 0] },
      ...FIRES.map(([x, y, z]) => ({ c: 0xff7626, i: 11, d: 9, a: 1.2, soft: 1, decay: 1.7, p: [x, y + .55, z], at: [0, .6, 0] }))]); this.fire = this.others.slice(2);
  }

  signs() {
    const r = rng(15), say = (t, bg, fg, w, h, px) => canvas(w, h, (x, W, H) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${px}px ${FONT}`; x.fillText(t, W / 2, H / 2 + px * .05); worn(x, W, H, 60, r); });
    this.sign(say('갓 잡은 회', '#a01f1a', '#f6e9d0', 1024, 200, 168), 5.0, .82, [-7.5, 5.22, 14.75], Math.PI, [.60, .46, .40]); this.sign(say('매점', '#164a78', '#eef2f3', 512, 200, 168), 2.1, .76, [1.2, 4.98, 14.75], Math.PI, [.56, .46, .42]); this.sign(say('물횟집', '#e8dfc8', '#164a78', 768, 200, 168), 3.6, .86, [11.2, 5.52, 14.75], Math.PI, [.60, .48, .42]);
    const wall = canvas(1024, 256, (x, w, h) => { x.font = `210px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1d5f8a'; x.fillText('수영 금지', w / 2, h / 2 + 8); worn(x, w, h, 460, r); }); this.sign(wall, 4.2, 1.05, [-3.4, .98, 10.88], Math.PI, [.52, .42, .36]);
  }

  // the sea: long low swell, the sky lying on it broken up, three lines of surf always on their way in
  more() {
    const g = new THREE.PlaneGeometry(260, 130, 1, 1).rotateX(-Math.PI / 2), tex = this.farAway && this.farAway.material.uniforms.map.value, m = new THREE.ShaderMaterial({ uniforms: { time: this.U.time, map: { value: tex }, sun: { value: new V3(...SUN).negate() } }, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float time;uniform sampler2D map;uniform vec3 sun;varying vec3 vW;${NOISE}${KEEN}
float edge(float x){return -11.55+.62*sin(time*.55+x*.09)+.36*sin(time*.33+x*.21+2.)+.7*(n3(vec3(x*.45,time*.10,1.))-.5);}
float swell(vec2 q){return .30*n3(vec3(q*vec2(.10,.33)+vec2(0.,time*.30),time*.10))+.105*n3(vec3(q*vec2(.55,1.25)+vec2(time*.12,time*.55),time*.25))+.034*n3(vec3(q*vec2(2.3,3.6)+vec2(-time*.2,time*.7),time*.5));}
vec3 sky(vec3 r){float u=atan(r.x,-r.z)/6.2831853+.5,e=asin(clamp(r.y,0.,1.))*57.29578;return texture2D(map,vec2(u,clamp((e+4.)/66.,.075,.97))).rgb*1.9;}
void main(){float e=edge(vW.x);if(vW.z>e)discard;vec3 ray=cameraPosition-vW;float d=length(ray);vec3 V=ray/d;float s=.05+.012*d;vec2 q=vW.xz;float h=swell(q),hx=swell(q+vec2(s,0.)),hz=swell(q+vec2(0.,s));float calm=mix(1.,.42,smoothstep(12.,70.,d))*smoothstep(0.,2.4,e-vW.z);vec3 N=normalize(vec3((h-hx)/s*calm,1.,(h-hz)/s*calm));vec3 R=reflect(-V,N);R.y=abs(R.y)+.004;float F=.025+.975*pow(1.-max(dot(N,V),0.),5.);
vec3 deep=mix(vec3(.030,.052,.060),vec3(.16,.125,.090),smoothstep(5.,.0,e-vW.z));vec3 c=mix(deep,sky(R),clamp(F*1.05,0.,1.));float g=max(dot(R,sun),0.);c+=vec3(9.,4.6,1.7)*(pow(g,420.)*1.5+pow(g,60.)*.055)*F*2.2;
float foam=0.;for(int i=0;i<3;i++){float p=fract(time*.055+float(i)/3.),z=mix(-25.,e+.25,p),w=mix(.10,.55,p*p);float o=vW.z-z+(n3(vec3(vW.x*.35,float(i)*7.,time*.15))-.5)*1.6;float crest=exp(-o*o/(w*w))+.45*smoothstep(-2.6*p,0.,o)*step(o,0.);foam+=crest*smoothstep(.45,.80,p)*smoothstep(1.02,.90,p);}
foam+=smoothstep(.55,.0,e-vW.z)*.9;float br=n3(vec3(q*2.6+vec2(0.,time*.3),time*.4))*.55+n3(vec3(q*8.,time*.8))*.45;foam=clamp(foam,0.,1.)*smoothstep(.28,.62,br+foam*.25);c=mix(c,vec3(.86,.66,.52),foam*.85);
float f=1.-exp(-d*d*.0000385);c=mix(c,sky(normalize(vec3(-V.x,.002,-V.z)))*.86,f);gl_FragColor=vec4(c,keen(d));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }); const o = this.water = new THREE.Mesh(g, m); o.position.set(0, .016, -75.4); o.frustumCulled = false; this.scene.add(o);
    // gulls, far out
    const n = 9, gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, -.18, 0, .06, 0, 0, 0, .18, 0, .06, .5, 0, 0, 0, -.015, .17], 3)); gg.setIndex([0, 1, 2, 1, 5, 2, 2, 5, 3, 2, 3, 4]); const e = new Float32Array(n * 4), r = rng(4); for (let i = 0; i < n * 4; i++) e[i] = r(); gg.setAttribute('e', new THREE.InstancedBufferAttribute(e, 4));
    const gm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: this.U.time }, vertexShader: 'attribute vec4 e;uniform float time;void main(){float a=time*(.07+.06*e.x)*(e.w>.5?1.:-1.)+e.y*6.28,R=9.+16.*e.z;vec3 c=vec3(cos(a)*R-8.+16.*e.x,6.5+7.*e.w+sin(time*.4+e.x*9.),-24.-10.*e.y+sin(a)*R*.55);float t=a+(e.w>.5?1.57:-1.57);float fl=sin(time*(5.+3.*e.x)+e.z*20.)*smoothstep(-.2,.6,sin(time*.5+e.y*20.));vec3 p=position;p.y+=abs(p.x)*abs(p.x)*1.1*fl+abs(p.x)*.12;p*=1.15;float s=sin(t),k=cos(t);p=vec3(p.x*k+p.z*s,p.y,-p.x*s+p.z*k);gl_Position=projectionMatrix*viewMatrix*vec4(c+p,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.10,.085,.095,.5);}' }), gulls = new THREE.InstancedMesh(gg, gm, n); for (let i = 0; i < n; i++) gulls.setMatrixAt(i, new THREE.Matrix4()); gulls.frustumCulled = false; this.scene.add(gulls);
  }

  glow_() { this.flames(FIRES.map(([x, y, z]) => [x, y - .12, z, .62, 1.05])); this.glows = FIRES.map(([x, y, z]) => this.spr(x, y + .35, z, 3.0, [1, .42, .12], .42)); for (const x of [-7.5, 11.2]) this.spr(x, 3.1, 14.5, 6, [1, .62, .30], .10); }
  things() { this.litter({ bottles: 18, cans: 14, cups: 12, stubs: 0, papers: 3 }); }
  flicker(t) { const k = i => .84 + .16 * Math.sin(t * 11 + i * 4) * Math.sin(t * 7.3 + i) + .10 * Math.sin(t * 23 + i * 2); if (this.fire) this.fire.forEach((l, i) => { l.intensity = 11 * k(i); this.glows[i].material.opacity = .42 * k(i); }); }
}
