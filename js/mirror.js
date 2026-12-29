// The floor's other half: the same room drawn from under the ground, for wet and polished concrete to show.
import * as THREE from 'three';

const N = new THREE.Vector3(0, 1, 0), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
export class Mirror {
  constructor(low) {
    this.on = true; this.k = low ? .34 : .5; this.cam = new THREE.PerspectiveCamera(); this.cam.coarse = true; this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.U = { tMir: { value: this.rt.texture }, uMx: { value: new THREE.Matrix4() }, uMir: { value: 1 } }; this.hide = []; this.only = [];
  }
  size(w, h) { this.rt.setSize(Math.max(8, Math.round(w * this.k)), Math.max(8, Math.round(h * this.k))); }
  render(r, scene, cam) {
    this.U.uMir.value = this.on ? 1 : 0; if (!this.on) return; const c = this.cam, p = cam.position, up = _u.set(0, 1, 0).applyQuaternion(cam.quaternion), f = _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    c.position.set(p.x, -p.y, p.z); c.up.copy(up).reflect(N).negate().negate(); f.reflect(N); c.lookAt(c.position.x + f.x, c.position.y + f.y, c.position.z + f.z); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.updateMatrixWorld();
    this.U.uMx.value.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const was = this.hide.map(o => o.visible), sh = r.shadowMap.autoUpdate; for (const o of this.hide) o.visible = false; for (const o of this.only) o.visible = true; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.render(scene, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh; this.hide.forEach((o, i) => { o.visible = was[i]; }); for (const o of this.only) o.visible = false;
  }
  dispose() { this.rt.dispose(); }
}
const _u = new THREE.Vector3(), _f = new THREE.Vector3();
// what the floor adds to itself. needs: vWo (world position), rgh (roughness), normal
export const SHINE = `if(uMir>.5){vec4 q=uMx*vec4(vWo,1.);vec2 uv=q.xy/q.w;vec3 V=normalize(cameraPosition-vWo);float c=clamp(V.y,0.,1.),F=.060+.940*pow(1.-c,3.9),rg=clamp(rgh,0.,1.);vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);uv+=wn.xz*vec2(.085,.13)*mix(1.,.55,rg);
float lod=mix(.4,4.6,smoothstep(.03,.75,rg)),sp=mix(.0015,.050,smoothstep(.05,.75,rg));vec3 rf=vec3(0.);for(int i=0;i<5;i++){float a=float(i)-2.;rf+=min(textureLod(tMir,uv+vec2(a*sp*.10,a*sp),lod).rgb,vec3(7.))*(i==2?.30:(i==1||i==3)?.22:.13);}
outgoingLight+=rf*F*mix(1.25,SHINEK,smoothstep(.08,.75,rg));}`;
// the men stand on it: light cannot get under them. needs uFeet (centre, radius) and vWo
export const STAND = `{float oc=1.;for(int k=0;k<2;k++){if(distance(vWo.xz,uFeet[k*8+4].xz)<1.35)for(int i=0;i<8;i++){vec4 b=uFeet[k*8+i];if(b.w<=0.)continue;vec3 d=b.xyz-vWo;float l=dot(d,d);oc*=1.-clamp(b.w*b.w*max(d.y,.01)/(l*sqrt(l))*1.35,0.,.85);}}reflectedLight.indirectDiffuse*=oc;reflectedLight.directDiffuse*=mix(1.,oc,.72);reflectedLight.indirectSpecular*=oc;}`;
