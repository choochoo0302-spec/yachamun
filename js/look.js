// Small things every surface shares: noise, drawing something once and keeping it, sharpness for the lens, loading tiles.
import * as THREE from 'three';
import { at } from './unpack.js';

export const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
// a pattern that never changes is worked out once and kept: rgba at the place w (metres) on a square of the given width
export function kept(renderer, size, width, rgba) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: `varying vec2 w;void main(){w=position.xy*${(width / 2).toFixed(3)};gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `varying vec2 w;${NOISE}void main(){gl_FragColor=${rgba};}` })), s = new THREE.Scene(), o = renderer.getRenderTarget(); m.frustumCulled = false; s.add(m);
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(o); m.geometry.dispose(); m.material.dispose(); rt.texture.owner = rt; return rt.texture;
}
// how sharp the lens draws something at distance d: a small lens, so nearly all of it, and the far wall a little less. Kept in the picture's alpha.
export const KEEN = `
float keen(float d){return 1.-max(smoothstep(5.5,15.,d)*.80,smoothstep(1.15,.45,d)*.85);}
`;
// light that is only added, leaving the alpha to whoever wrote it
export const glowing = m => { m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m; };
// solid scenery writes its own sharpness; floor: never softer than this
export const inFocus = (m, floor = 0) => { if (m.transparent || m.isShaderMaterial || m.focus) return m; m.focus = true; const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was && was.call(m, s, r); if (s.fragmentShader.includes('keen(')) return; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + KEEN).replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.a=max(keen(1./gl_FragCoord.w),${floor.toFixed(2)});`); }; m.customProgramCacheKey = () => 'focus' + floor + (was ? was.toString() : ''); return m; };
// want: names of tiles, a leading ! for plain data, a trailing * for tiling
export function loadTextures(base, want, onStep) {
  const L = new THREE.TextureLoader(), out = {}, jobs = [];
  const get = (n, srgb, rep) => jobs.push(new Promise((ok, no) => {
   const done = t => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    out[n] = t; onStep && onStep(); ok();
   }, url = at(n + '.jpg');
   // plain image first; if the host refuses that, go through fetch
   L.load(url, done, undefined, () => fetch(url).then(r => r.blob()).then(b => L.load(URL.createObjectURL(b), done, undefined, no), no));
  }));
  for (const w of want) get(w.replace(/[!*]/g, ''), !w.includes('!'), w.includes('*'));
  return Promise.all(jobs).then(() => out);
}
