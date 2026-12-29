// Bones for the picture: the skeleton of a fighter as three.js wants it.
import * as THREE from 'three';

export function skeletonFor(rig) {
  const bones = rig.names.map(() => new THREE.Bone());
  const sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  sk.update = function () {
    this.boneMatrices.set(rig.mats);
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  };
  return sk;
}

export function skinned(geo, mat, skeleton) {
  const m = new THREE.SkinnedMesh(geo, mat);
  m.bind(skeleton, new THREE.Matrix4());
  m.frustumCulled = false;
  return m;
}

// the shapes a mesh can take are read from a picture made of them; without this mark they would be sent a second time as lists nobody reads
export const shapes = g => { for (const k in g.morphAttributes) for (const a of g.morphAttributes[k]) a.isGLBufferAttribute = true; return g; };

// Shadows and reflections get by with a far coarser skin: points of one piece that lie close together count as one there. The short list of
// triangles sits behind the full one in the same buffer, and the picture being drawn decides which of the two is read.
export function coarse(mesh, cell) {
  const g = mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, n = P.length / 3, up = new Uint32Array(n); for (let i = 0; i < n; i++) up[i] = i;
  const root = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }; for (let t = 0; t < I.length; t += 3) { const a = root(I[t]); up[root(I[t + 1])] = a; up[root(I[t + 2])] = a; }
  const ids = new Map(), to = new Uint32Array(n), sum = [], best = []; let lo = [1e9, 1e9, 1e9]; for (let i = 0; i < n * 3; i++) if (P[i] < lo[i % 3]) lo[i % 3] = P[i];
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], A = Math.abs(a), B = Math.abs(b), C = Math.abs(c), w = A > B && A > C ? (a > 0 ? 0 : 1) : B > C ? (b > 0 ? 2 : 3) : c > 0 ? 4 : 5;
    const k = ((((root(i) * 8 + w) * 256 + Math.floor((x - lo[0]) / cell)) * 256 + Math.floor((y - lo[1]) / cell)) * 256) + Math.floor((z - lo[2]) / cell); let j = ids.get(k); if (j === undefined) { ids.set(k, j = sum.length); sum.push([0, 0, 0, 0]); best.push([i, 1e9]); } const s = sum[j]; s[0] += x; s[1] += y; s[2] += z; s[3]++; to[i] = j;
  }
  for (let i = 0; i < n; i++) { const s = sum[to[i]], b = best[to[i]], d = (P[i * 3] - s[0] / s[3]) ** 2 + (P[i * 3 + 1] - s[1] / s[3]) ** 2 + (P[i * 3 + 2] - s[2] / s[3]) ** 2; if (d < b[1]) { b[0] = i; b[1] = d; } }
  const few = []; for (let t = 0; t < I.length; t += 3) { const a = to[I[t]], b = to[I[t + 1]], c = to[I[t + 2]]; if (a !== b && b !== c && c !== a) few.push(best[a][0], best[b][0], best[c][0]); }
  const J = new I.constructor(I.length + few.length); J.set(I); J.set(few, I.length); g.setIndex(new THREE.BufferAttribute(J, 1)); const full = () => g.setDrawRange(0, I.length), less = () => g.setDrawRange(I.length, few.length); full();
  mesh.onBeforeShadow = less; mesh.onAfterShadow = full; mesh.onBeforeRender = (r, s, cam) => (cam.coarse ? less : full)(); return mesh;
}
