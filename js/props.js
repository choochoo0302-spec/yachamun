// Loose things on the floor. Light bodies of their own: they are kicked, they roll, tumble and come to rest.
import * as THREE from 'three';
import { apart } from './physics.js';

const D = new THREE.Object3D(), T = [0, 0, 0], _q = new THREE.Quaternion(), _v = new THREE.Vector3(), LIMBS = ['footL', 'footR', 'shinL', 'shinR', 'handL', 'handR', 'farmL', 'farmR', 'pelvis', 'chest', 'head', 'thighL', 'thighR'];
export class Props {
  constructor() { this.all = []; this.edge = 4.92; }

  // mesh: instanced; i: which one; o: { c: centre above the foot of the shape, h: half length, r: radius, m: mass, pts: extra points that touch the floor }
  add(mesh, i, o, dark, di, s) {
    mesh.getMatrixAt(i, D.matrix); D.matrix.decompose(D.position, D.quaternion, D.scale); const q = D.quaternion.clone(), sc = D.scale.clone(), at = _v.set(0, o.c * sc.y, 0).applyQuaternion(q).add(D.position).clone(), h = o.h * sc.y;
    const pts = o.pts ? o.pts.map(p => [p[0], p[1] - o.c, p[2], p[3]]) : [[0, h - o.r, 0, o.r], [0, -h + o.r, 0, o.r]];
    this.all.push({ mesh, i, o, sc, dark, di, s, at0: at.clone(), q0: q.clone(), p: at.clone(), q, v: [0, 0, 0], w: [0, 0, 0], pts, h: Math.max(.001, h - o.r), I: o.m * (o.r * o.r * .5 + h * h / 3 + 2e-5), still: 9, awake: false, cap: { wa: [0, 0, 0], wb: [0, 0, 0], r: o.r } });
  }
  reset() { for (const b of this.all) { b.p.copy(b.at0); b.q.copy(b.q0); b.v.fill(0); b.w.fill(0); b.awake = false; this.show(b); } }
  axis(b) { const y = _v.set(0, 1, 0).applyQuaternion(b.q), c = b.cap; c.wa[0] = b.p.x - y.x * b.h; c.wa[1] = b.p.y - y.y * b.h; c.wa[2] = b.p.z - y.z * b.h; c.wb[0] = b.p.x + y.x * b.h; c.wb[1] = b.p.y + y.y * b.h; c.wb[2] = b.p.z + y.z * b.h; return c; }

  // an impulse j at r from the centre
  push(b, r, j) { const m = 1 / b.o.m, v = b.v, w = b.w, I = 1 / b.I; v[0] += j[0] * m; v[1] += j[1] * m; v[2] += j[2] * m; w[0] += (r[1] * j[2] - r[2] * j[1]) * I; w[1] += (r[2] * j[0] - r[0] * j[2]) * I; w[2] += (r[0] * j[1] - r[1] * j[0]) * I; }

  step(dt, men) {
    // who touches it
    for (const f of men) for (const n of LIMBS) {
      const B = f.rig.b[n]; if (!B || B.y > 1.1 || (!f.floored && B.y > .62)) continue;
      for (const c of [...B.caps]) for (const b of this.all) {
        const dx = b.p.x - B.x, dz = b.p.z - B.z; if (dx * dx + dz * dz > .81) continue; if (B.stale) B.fresh(); const k = this.axis(b), d = apart(c, k, T); if (d > -.002) continue;
        // from the limb outwards, never down into the floor
        let nx = T[0], ny = Math.max(T[1], .08), nz = T[2]; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; b.p.x -= nx * d * .9; b.p.y -= ny * d * .5; b.p.z -= nz * d * .9;
        const vn = (B.vx - b.v[0]) * nx + (B.vy - b.v[1]) * ny + (B.vz - b.v[2]) * nz; b.awake = true; b.still = 0; if (vn <= 0) continue; const j = Math.min(9, vn) * b.o.m * (b.o.kick || 1.15), r = [-nx * b.o.r + (Math.random() - .5) * b.h, -ny * b.o.r + b.o.r * .3, -nz * b.o.r + (Math.random() - .5) * b.h]; this.push(b, r, [nx * j, ny * j + j * .12, nz * j]);
      }
    }
    for (const b of this.all) if (b.awake) { this.move(b, dt / 2); this.move(b, dt / 2); this.show(b); }
  }
  move(b, dt) {
    const v = b.v, w = b.w, o = b.o; v[1] -= 9.81 * dt; b.p.x += v[0] * dt; b.p.y += v[1] * dt; b.p.z += v[2] * dt;
    const a = Math.hypot(w[0], w[1], w[2]); if (a > 1e-4) { const s = Math.sin(a * dt / 2) / a; b.q.premultiply(_q.set(w[0] * s, w[1] * s, w[2] * s, Math.cos(a * dt / 2))).normalize(); }
    let up = 0; const e = v[1] < -.7 ? .34 : 0, im = 1 / o.m, iI = 1 / b.I;
    for (const [x, y, z, rad] of b.pts) {
      const P = _v.set(x * b.sc.x, y * b.sc.y, z * b.sc.z).applyQuaternion(b.q), r = [P.x, P.y - rad, P.z], dep = -(b.p.y + r[1]); if (dep <= -.0004) continue; up = Math.max(up, dep);
      const ux = v[0] + w[1] * r[2] - w[2] * r[1], uy = v[1] + w[2] * r[0] - w[0] * r[2], uz = v[2] + w[0] * r[1] - w[1] * r[0]; if (uy >= 0) continue;
      const kn = im + (r[2] * r[2] + r[0] * r[0]) * iI, jn = -(1 + e) * uy / kn, ut = Math.hypot(ux, uz), kt = im + (r[1] * r[1] + .3 * (r[0] * r[0] + r[2] * r[2])) * iI, jt = ut > 1e-5 ? Math.min((o.mu || .38) * jn, ut / kt) / ut : 0; this.push(b, r, [-ux * jt, jn, -uz * jt]);
    }
    if (up > 0) { b.p.y += up * .7; const f = Math.exp(-(o.drag || 1.1) * dt); v[0] *= f; v[2] *= f; const g = Math.exp(-(o.spin || 1.6) * dt); w[0] *= g; w[1] *= Math.exp(-3 * dt); w[2] *= g; }
    const R = Math.hypot(b.p.x, b.p.z); if (R > this.edge) { const nx = b.p.x / R, nz = b.p.z / R, vn = v[0] * nx + v[2] * nz; b.p.x = nx * this.edge; b.p.z = nz * this.edge; if (vn > 0) { v[0] -= nx * vn * 1.3; v[2] -= nz * vn * 1.3; } }
    if (Math.hypot(v[0], v[1], v[2]) < .07 && Math.hypot(w[0], w[1], w[2]) < .9 && up > 0) { if ((b.still += dt) > .35) { b.awake = false; v.fill(0); w.fill(0); } } else b.still = 0;
  }
  show(b) {
    D.quaternion.copy(b.q); D.scale.copy(b.sc); D.position.copy(b.p).sub(_v.set(0, b.o.c * b.sc.y, 0).applyQuaternion(b.q)); D.updateMatrix(); b.mesh.setMatrixAt(b.i, D.matrix); b.mesh.instanceMatrix.needsUpdate = true;
    if (b.dark) { const k = b.s * 1.5 * Math.max(.05, 1 - Math.max(0, b.p.y - b.o.r) * 3); D.position.set(b.p.x, .0035, b.p.z); D.rotation.set(0, 0, 0); D.scale.set(k, 1, k); D.updateMatrix(); b.dark.setMatrixAt(b.di, D.matrix); b.dark.instanceMatrix.needsUpdate = true; }
  }
}
