// Small rigid-body solver made for two brawling ragdolls.
// Position-based (XPBD) joints and contacts with many substeps, plus force-limited
// "muscles" that pull every limb towards the pose the motion system asks for.
// Bodies use an isotropic inertia and a local frame that equals the rest pose.

export class Body {
  constructor(name, mass, k) {
    this.name = name;
    this.m = mass; this.im = 1 / mass;
    this.I = mass * k * k; this.ii = 1 / this.I;
    this.x = this.y = this.z = 0;
    this.qx = this.qy = this.qz = 0; this.qw = 1;
    this.vx = this.vy = this.vz = 0;
    this.wx = this.wy = this.wz = 0;
    // previous substep pose
    this.ox = this.oy = this.oz = 0;
    this.oqx = this.oqy = this.oqz = 0; this.oqw = 1;
    // target pose now (t*) and one frame ago (s*), target velocities
    this.tx = this.ty = this.tz = 0; this.tqx = this.tqy = this.tqz = 0; this.tqw = 1;
    this.sx = this.sy = this.sz = 0; this.sqx = this.sqy = this.sqz = 0; this.sqw = 1;
    this.tvx = this.tvy = this.tvz = 0; this.twx = this.twy = this.twz = 0;
    // drive: how hard the muscles hold the pose (accelerations), and how stiffly
    this.aLin = 0; this.aAng = 0; this.kp = 20; this.kd = 80;
    this.caps = [];
    this.owner = null; this.man = null; this.rho = 1;
    this.dx = this.dy = this.dz = this.ex = this.ey = this.ez = 0;      // what his muscles are about to do to it
    this.grounded = 0; this.stale = false; this.hinge = null; this.over = this.low = false;
  }

  // world position of a point given in body-local (rest frame, relative to centre)
  point(l, o) {
    const { qx, qy, qz, qw } = this, x = l[0], y = l[1], z = l[2];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    o[0] = this.x + x + qw * tx + qy * tz - qz * ty;
    o[1] = this.y + y + qw * ty + qz * tx - qx * tz;
    o[2] = this.z + z + qw * tz + qx * ty - qy * tx;
    return o;
  }

  dir(l, o) {
    const { qx, qy, qz, qw } = this, x = l[0], y = l[1], z = l[2];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    o[0] = x + qw * tx + qy * tz - qz * ty;
    o[1] = y + qw * ty + qz * tx - qx * tz;
    o[2] = z + qw * tz + qx * ty - qy * tx;
    return o;
  }

  // inverse of dir()
  undir(l, o) {
    const qx = -this.qx, qy = -this.qy, qz = -this.qz, qw = this.qw, x = l[0], y = l[1], z = l[2];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    o[0] = x + qw * tx + qy * tz - qz * ty;
    o[1] = y + qw * ty + qz * tx - qx * tz;
    o[2] = z + qw * tz + qx * ty - qy * tx;
    return o;
  }

  velAt(px, py, pz, o) {
    const rx = px - this.x, ry = py - this.y, rz = pz - this.z;
    o[0] = this.vx + this.wy * rz - this.wz * ry;
    o[1] = this.vy + this.wz * rx - this.wx * rz;
    o[2] = this.vz + this.wx * ry - this.wy * rx;
    return o;
  }

  // impulse J (N s) at a world point
  kick(px, py, pz, jx, jy, jz) {
    const rx = px - this.x, ry = py - this.y, rz = pz - this.z;
    this.vx += jx * this.im; this.vy += jy * this.im; this.vz += jz * this.im;
    this.wx += (ry * jz - rz * jy) * this.ii;
    this.wy += (rz * jx - rx * jz) * this.ii;
    this.wz += (rx * jy - ry * jx) * this.ii;
  }

  // the same, coming from outside the man it belongs to
  blow(px, py, pz, jx, jy, jz) { this.kick(px, py, pz, jx, jy, jz); if (this.man) { const e = this.man.ext; e[0] += jx; e[1] += jy; e[2] += jz; } }

  // small rotation (rotation vector) applied to the orientation
  turn(ax, ay, az) {
    const { qx, qy, qz, qw } = this;
    ax *= .5; ay *= .5; az *= .5;
    let x = qx + ax * qw + ay * qz - az * qy;
    let y = qy + ay * qw + az * qx - ax * qz;
    let z = qz + az * qw + ax * qy - ay * qx;
    let w = qw - ax * qx - ay * qy - az * qz;
    const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
    this.qx = x * n; this.qy = y * n; this.qz = z * n; this.qw = w * n;
  }

  // positional correction p at world offset r
  push(rx, ry, rz, px, py, pz, s) {
    this.x += s * px * this.im; this.y += s * py * this.im; this.z += s * pz * this.im;
    const k = s * this.ii;
    this.turn((ry * pz - rz * py) * k, (rz * px - rx * pz) * k, (rx * py - ry * px) * k);
  }

  fresh() { for (const c of this.caps) { this.point(c.a, c.wa); this.point(c.b, c.wb); } this.stale = false; }

  snapToTarget() {
    this.x = this.sx = this.tx; this.y = this.sy = this.ty; this.z = this.sz = this.tz;
    this.qx = this.sqx = this.tqx; this.qy = this.sqy = this.tqy; this.qz = this.sqz = this.tqz; this.qw = this.sqw = this.tqw;
    this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0;
  }
}

const R = [0, 0, 0], Z = [0, 0, 1], A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], D = [0, 0, 0], E = [0, 0, 0];
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// rotation vector that takes quaternion b to quaternion a (world frame): log(a * conj(b))
function rotErr(ax, ay, az, aw, bx, by, bz, bw, o) {
  let x = -aw * bx + ax * bw - ay * bz + az * by;
  let y = -aw * by + ay * bw - az * bx + ax * bz;
  let z = -aw * bz + az * bw - ax * by + ay * bx;
  let w = aw * bw + ax * bx + ay * by + az * bz;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.sqrt(x * x + y * y + z * z);
  const k = s < 1e-6 ? 2 : 2 * Math.atan2(s, w) / s;
  o[0] = x * k; o[1] = y * k; o[2] = z * k;
  return o;
}

// gap between two capsules (negative when they overlap); o: unit direction from p to q
export function apart(p, q, o) {
  const P = p.wa, Q = q.wa, d1x = p.wb[0] - P[0], d1y = p.wb[1] - P[1], d1z = p.wb[2] - P[2], d2x = q.wb[0] - Q[0], d2y = q.wb[1] - Q[1], d2z = q.wb[2] - Q[2], rx = P[0] - Q[0], ry = P[1] - Q[1], rz = P[2] - Q[2];
  const a = d1x * d1x + d1y * d1y + d1z * d1z + 1e-9, e = d2x * d2x + d2y * d2y + d2z * d2z + 1e-9, f = d2x * rx + d2y * ry + d2z * rz, c = d1x * rx + d1y * ry + d1z * rz, bb = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - bb * bb;
  let s = den > 1e-10 ? clamp((bb * f - c * e) / den, 0, 1) : .5, t = (bb * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((bb - c) / a, 0, 1); }
  const x = d2x * t - rx - d1x * s, y = d2y * t - ry - d1y * s, z = d2z * t - rz - d1z * s, d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
  o[0] = x / d; o[1] = y / d; o[2] = z / d;
  return d - p.r - q.r;
}

export class World {
  constructor() {
    this.bodies = []; this.joints = []; this.groups = [];
    this.sub = 10; this.g = -9.81;
    this.radius = 4.2;            // edge of the pit
    this.contacts = []; this.pool = [];
    this.pairs = [];
    this.told = new Map(); this.recent = new Map();      // capsule pair -> time of last touch
    this.time = 0;
    this.pass = new Map();        // capsule pairs that slip past each other for a moment
    this.onHit = null; this.onGround = null; this.onRope = null;
    this.extras = [];             // things that need a word in every substep: a spear and what it is stuck in
    this.men = [];                // those who stand on their own feet (balance.js)
  }

  // p slides past q for t seconds; with plough set, q is brushed aside and p does not slow down
  slip(p, q, t, plough) {
    const v = { t: this.time + t, heavy: plough ? p : null };
    this.pass.set(p.id * 256 + q.id, v); this.pass.set(q.id * 256 + p.id, v);
    if (this.pass.size > 200) for (const [k, o] of this.pass) if (o.t < this.time) this.pass.delete(k);
  }

  // joint: {a, b, la, lb, tone, kind:'ball'|'hinge', center, max, ha, hb, da, db, lo, hi}
  addJoint(j) {
    j.tone = 0; j.kp = 16; j.kd = 50;
    j.off = [0, 0, 0];           // moving anchor (shoulder blade) in the parent's frame
    this.joints.push(j);
    return j;
  }

  // every capsule of group a may touch every capsule of group b
  addGroup(caps) { this.groups.push(caps); }

  broad() {
    this.pairs.length = 0;
    const test = (p, q) => {
      if (p.blade === 3 && q.body.owner !== p.body.owner || q.blade === 3 && p.body.owner !== q.body.owner) return;      // the butt end only minds its own man
      if (p.wood && !q.wood && p.blade === 2 || q.wood && !p.wood && q.blade === 2) return;      // a point does not push flesh, it goes in
      if (p.body.over && q.body.low || q.body.over && p.body.low) return;      // who stands minds his feet round one who lies there
      const dx = p.body.x - q.body.x, dy = p.body.y - q.body.y, dz = p.body.z - q.body.z;
      const r = p.reach + q.reach + .35;
      if (dx * dx + dy * dy + dz * dz < r * r) this.pairs.push(p, q);
    };
    for (let i = 0; i < this.groups.length; i++) {
      for (let k = i + 1; k < this.groups.length && !this.groups[i].ghost; k++)
        if (!this.groups[k].ghost && this.groups[k].mate !== this.groups[i]) for (const p of this.groups[i]) for (const q of this.groups[k]) test(p, q);
      for (const p of this.groups[i]) if (p.self) for (const q of p.self) test(p, q);
    }
  }

  step(dt) {
    const n = this.sub, h = dt / n; this.h_ = h; this.h2 = h * h;
    this.broad();
    for (const b of this.bodies) {
      const i = 1 / dt;
      b.tvx = (b.tx - b.sx) * i; b.tvy = (b.ty - b.sy) * i; b.tvz = (b.tz - b.sz) * i;
      rotErr(b.tqx, b.tqy, b.tqz, b.tqw, b.sqx, b.sqy, b.sqz, b.sqw, E);
      b.twx = E[0] * i; b.twy = E[1] * i; b.twz = E[2] * i;
      b.grounded *= .8;
    }
    for (let s = 0; s < n; s++) {
      this.time += h;
      this.drive(h, (s + 1) / n);
      this.integrate(h);
      this.contacts.length = 0;
      for (const e of this.extras) e.solve(h);
      for (const j of this.joints) this.solveJoint(j);
      this.collide(h);
      for (const e of this.extras) e.solve(h);
      for (const j of this.joints) this.solveJoint(j);
      this.velocities(h);
      this.contactVelocities(h);
      for (const e of this.extras) e.slide(h);
      this.damp(h);
    }
    for (const b of this.bodies) {
      b.sx = b.tx; b.sy = b.ty; b.sz = b.tz;
      b.sqx = b.tqx; b.sqy = b.tqy; b.sqz = b.tqz; b.sqw = b.tqw;
    }
  }

  drive(h, t) {
    for (const b of this.bodies) b.dx = b.dy = b.dz = b.ex = b.ey = b.ez = 0;
    for (const b of this.bodies) {
      if (b.aLin > 0) {
        const k = 1 - Math.exp(-b.kd * h), lim = b.aLin * h;
        let ax = (b.tvx + (b.sx + (b.tx - b.sx) * t - b.x) * b.kp - b.vx) * k;
        let ay = (b.tvy + (b.sy + (b.ty - b.sy) * t - b.y) * b.kp - b.vy) * k - (b.man ? 0 : this.g * h * Math.min(1, b.aLin / 60));
        let az = (b.tvz + (b.sz + (b.tz - b.sz) * t - b.z) * b.kp - b.vz) * k;
        const l = Math.sqrt(ax * ax + ay * ay + az * az), f = l > lim ? lim / l : 1;
        b.dx += ax * f; b.dy += ay * f; b.dz += az * f;
        if (b.by) for (const [o, w] of b.by) { const q = -w * f * o.im / b.im; o.dx += ax * q; o.dy += ay * q; o.dz += az * q; }
      }
      if (b.aAng > 0) {
        const k = 1 - Math.exp(-b.kd * h), lim = b.aAng * h;
        const sg = b.sqx * b.tqx + b.sqy * b.tqy + b.sqz * b.tqz + b.sqw * b.tqw < 0 ? -1 : 1, u = 1 - t, v = t * sg;
        let qx = b.sqx * u + b.tqx * v, qy = b.sqy * u + b.tqy * v, qz = b.sqz * u + b.tqz * v, qw = b.sqw * u + b.tqw * v;
        const nn = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
        rotErr(qx * nn, qy * nn, qz * nn, qw * nn, b.qx, b.qy, b.qz, b.qw, E);
        let ax = (b.twx + E[0] * b.kp - b.wx) * k, ay = (b.twy + E[1] * b.kp - b.wy) * k, az = (b.twz + E[2] * b.kp - b.wz) * k;
        const l = Math.sqrt(ax * ax + ay * ay + az * az), f = l > lim ? lim / l : 1;
        b.ex += ax * f; b.ey += ay * f; b.ez += az * f;
        if (b.hinge) { const r = b.dir(b.hinge, R); b.dx += (ay * r[2] - az * r[1]) * f; b.dy += (az * r[0] - ax * r[2]) * f; b.dz += (ax * r[1] - ay * r[0]) * f; }      // it nods on its neck, not about its own middle
      }
    }
    for (const m of this.men) m.budget(h, t);
    for (const b of this.bodies) { b.vx += b.dx; b.vy += b.dy; b.vz += b.dz; b.wx += b.ex; b.wy += b.ey; b.wz += b.ez; }
    // muscles between neighbouring limbs: keep the asked relative pose, momentum-free
    for (const j of this.joints) {
      if (j.tone <= 0) continue;
      const a = j.a, b = j.b, q = j.tq;
      const x = a.qw * q[0] + a.qx * q[3] + a.qy * q[2] - a.qz * q[1];
      const y = a.qw * q[1] - a.qx * q[2] + a.qy * q[3] + a.qz * q[0];
      const z = a.qw * q[2] + a.qx * q[1] - a.qy * q[0] + a.qz * q[3];
      const w = a.qw * q[3] - a.qx * q[0] - a.qy * q[1] - a.qz * q[2];
      rotErr(x, y, z, w, b.qx, b.qy, b.qz, b.qw, E);
      const k = 1 - Math.exp(-j.kd * h), lim = j.tone * h;
      const ax = (E[0] * j.kp - (b.wx - a.wx)) * k, ay = (E[1] * j.kp - (b.wy - a.wy)) * k, az = (E[2] * j.kp - (b.wz - a.wz)) * k;
      const l = Math.sqrt(ax * ax + ay * ay + az * az), f = l > lim ? lim / l : 1;
      const s = 1 / (a.ii + b.ii), fa = a.ii * s * f, fb = b.ii * s * f;
      b.wx += ax * fb; b.wy += ay * fb; b.wz += az * fb;
      a.wx -= ax * fa; a.wy -= ay * fa; a.wz -= az * fa;
    }
  }

  integrate(h) {
    for (const b of this.bodies) {
      b.ox = b.x; b.oy = b.y; b.oz = b.z;
      b.oqx = b.qx; b.oqy = b.qy; b.oqz = b.qz; b.oqw = b.qw;
      b.vy += this.g * h;
      let s = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz;
      if (s > 900) { s = 30 / Math.sqrt(s); b.vx *= s; b.vy *= s; b.vz *= s; }
      s = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz;
      if (s > 3600) { s = 60 / Math.sqrt(s); b.wx *= s; b.wy *= s; b.wz *= s; }
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      b.turn(b.wx * h, b.wy * h, b.wz * h);
    }
  }

  solveJoint(j) {
    if (j.off_) return;
    const a = j.a, b = j.b;
    // 1. anchors meet
    const o = j.off, la = j.la;
    D[0] = la[0] + o[0]; D[1] = la[1] + o[1]; D[2] = la[2] + o[2];
    a.dir(D, A); b.dir(j.lb, B);
    let cx = b.x + B[0] - a.x - A[0], cy = b.y + B[1] - a.y - A[1], cz = b.z + B[2] - a.z - A[2];
    const c = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (c > 1e-7) {
      cx /= c; cy /= c; cz /= c;
      const ax = A[1] * cz - A[2] * cy, ay = A[2] * cx - A[0] * cz, az = A[0] * cy - A[1] * cx;
      const bx = B[1] * cz - B[2] * cy, by = B[2] * cx - B[0] * cz, bz = B[0] * cy - B[1] * cx;
      const w = a.im + b.im + (ax * ax + ay * ay + az * az) * a.ii + (bx * bx + by * by + bz * bz) * b.ii;
      let l = c / w;
      if (j.F) {      // a hand holds only so hard
        const top = j.F * this.h2; j.pull += ((l > top ? top : l) / this.h2 - j.pull) * .05; if (l > top) l = top; if (a.man && b.man) { const i = l / this.h_, e = a.man.ext, g = b.man.ext, q = j.busy ?? 1, br = (j.by === a.owner.fighter ? .12 : 1) * q; e[0] += cx * i * br; e[1] += cy * i * br; e[2] += cz * i * br; g[0] -= cx * i * q; g[1] -= cy * i * q; g[2] -= cz * i * q; }
      }
      a.push(A[0], A[1], A[2], cx, cy, cz, l);
      b.push(B[0], B[1], B[2], cx, cy, cz, -l);
    }
    // 2. range of motion
    if (j.kind === 'grip') return;
    if (j.kind === 'ball') {
      const q = j.center;
      const x = a.qw * q[0] + a.qx * q[3] + a.qy * q[2] - a.qz * q[1];
      const y = a.qw * q[1] - a.qx * q[2] + a.qy * q[3] + a.qz * q[0];
      const z = a.qw * q[2] + a.qx * q[1] - a.qy * q[0] + a.qz * q[3];
      const w = a.qw * q[3] - a.qx * q[0] - a.qy * q[1] - a.qz * q[2];
      rotErr(b.qx, b.qy, b.qz, b.qw, x, y, z, w, E);
      const l = Math.sqrt(E[0] * E[0] + E[1] * E[1] + E[2] * E[2]);
      if (l > j.max) this.twist(a, b, E, (l - j.max) / l * .5);
      if (j.side) {      // a leg does not go out to the side as far as it goes forward
        const S = j.side; a.dir(Z, A); const c = (E[0] * A[0] + E[1] * A[1] + E[2] * A[2]) * S[0], over = c < S[1] ? c - S[1] : c > S[2] ? c - S[2] : 0; if (over) this.twist(a, b, A, over * S[0] * .4);
      }
    } else if (j.kind === 'wrist') {
      // the hand may roll with the forearm but hardly bends away from it
      a.dir(j.ax, A); b.dir(j.ax, B);
      const c = clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1), ang = Math.acos(c);
      if (ang > j.swing) {
        E[0] = A[1] * B[2] - A[2] * B[1]; E[1] = A[2] * B[0] - A[0] * B[2]; E[2] = A[0] * B[1] - A[1] * B[0];
        const l = Math.sqrt(E[0] * E[0] + E[1] * E[1] + E[2] * E[2]) || 1;
        this.twist(a, b, E, (ang - j.swing) / l * .7);
      }
      const x = a.qw * b.qx - a.qx * b.qw - a.qy * b.qz + a.qz * b.qy, y = a.qw * b.qy + a.qx * b.qz - a.qy * b.qw - a.qz * b.qx;
      const z = a.qw * b.qz - a.qx * b.qy + a.qy * b.qx - a.qz * b.qw, w = a.qw * b.qw + a.qx * b.qx + a.qy * b.qy + a.qz * b.qz;
      let tw = 2 * Math.atan2(x * j.ax[0] + y * j.ax[1] + z * j.ax[2], w);
      if (tw > Math.PI) tw -= Math.PI * 2; else if (tw < -Math.PI) tw += Math.PI * 2;
      if (Math.abs(tw) > j.max) this.twist(a, b, A, (tw - Math.sign(tw) * j.max) * .5);
    } else {
      // hinge (elbow, knee): axes stay together, bend stays within range
      a.dir(j.ha, A); b.dir(j.hb, B);
      E[0] = B[1] * A[2] - B[2] * A[1]; E[1] = B[2] * A[0] - B[0] * A[2]; E[2] = B[0] * A[1] - B[1] * A[0];
      this.twist(a, b, E, -.6);
      a.dir(j.ha, A); a.dir(j.da, C); b.dir(j.db, D);
      const ang = Math.atan2(
        A[0] * (C[1] * D[2] - C[2] * D[1]) + A[1] * (C[2] * D[0] - C[0] * D[2]) + A[2] * (C[0] * D[1] - C[1] * D[0]),
        C[0] * D[0] + C[1] * D[1] + C[2] * D[2]);
      const over = ang < j.lo ? ang - j.lo : ang > j.hi ? ang - j.hi : 0;
      if (over) this.twist(a, b, A, over * .5);
    }
  }

  // rotate b by -s*e and a by the matching share, about world vector e
  twist(a, b, e, s) {
    const w = s / (a.ii + b.ii), ka = w * a.ii, kb = -w * b.ii;
    a.turn(e[0] * ka, e[1] * ka, e[2] * ka);
    b.turn(e[0] * kb, e[1] * kb, e[2] * kb);
  }

  contact() {
    return this.pool.length > this.contacts.length ? this.pool[this.contacts.length] : (this.pool.push({}), this.pool[this.pool.length - 1]);
  }

  collide(h) {
    for (const g of this.groups) for (const c of g) { c.body.point(c.a, c.wa); c.body.point(c.b, c.wb); c.body.stale = false; }
    const deep = 5 * h;           // fastest push-out per substep
    // limb against limb
    for (let i = 0; i < this.pairs.length; i += 2) {
      const p = this.pairs[i], q = this.pairs[i + 1], P = p.wa, Q = q.wa;
      if (p.body.stale) p.body.fresh(); if (q.body.stale) q.body.fresh();
      const d1x = p.wb[0] - P[0], d1y = p.wb[1] - P[1], d1z = p.wb[2] - P[2];
      const d2x = q.wb[0] - Q[0], d2y = q.wb[1] - Q[1], d2z = q.wb[2] - Q[2];
      const rx = P[0] - Q[0], ry = P[1] - Q[1], rz = P[2] - Q[2];
      const a = d1x * d1x + d1y * d1y + d1z * d1z + 1e-9, e = d2x * d2x + d2y * d2y + d2z * d2z + 1e-9;
      const f = d2x * rx + d2y * ry + d2z * rz, c = d1x * rx + d1y * ry + d1z * rz, bb = d1x * d2x + d1y * d2y + d1z * d2z;
      const den = a * e - bb * bb;
      let s = den > 1e-10 ? clamp((bb * f - c * e) / den, 0, 1) : .5;
      let t = (bb * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((bb - c) / a, 0, 1); }
      let nx = rx + d1x * s - d2x * t, ny = ry + d1y * s - d2y * t, nz = rz + d1z * s - d2z * t;
      const rr = p.r + q.r, dd = nx * nx + ny * ny + nz * nz;
      if (dd >= rr * rr) continue;
      let heavy = null;
      if (this.pass.size) { const v = this.pass.get(p.id * 256 + q.id); if (v && v.t > this.time) { if (!v.heavy) continue; heavy = v.heavy; } }
      const d = Math.sqrt(dd) || 1e-6;
      nx /= d; ny /= d; nz /= d;
      // contact point on the skin of q
      const px = Q[0] + d2x * t + nx * q.r, py = Q[1] + d2y * t + ny * q.r, pz = Q[2] + d2z * t + nz * q.r;
      if (heavy) {
        // brushed aside: only the light arm moves
        const o = heavy === p ? q : p, b = o.body, sg = heavy === p ? -1 : 1, c = Math.min(rr - d, 11 * h), bx = px - b.x, by = py - b.y, bz = pz - b.z;
        const ux = by * nz - bz * ny, uy = bz * nx - bx * nz, uz = bx * ny - by * nx;
        b.push(bx, by, bz, nx, ny, nz, sg * c / (b.im + (ux * ux + uy * uy + uz * uz) * b.ii)); b.stale = true;
        continue;
      }
      this.touch(p, q, px, py, pz, nx, ny, nz, rr - d, h, deep);
    }
    // limbs against the sand, and the edge of the pit
    for (const g of this.groups) for (const c of g) {
      if (c.body.stale) c.body.fresh();
      for (let k = 0; k < 2; k++) {
        const w = k ? c.wb : c.wa, pen = c.r - w[1];
        if (pen > 0) {
          this.touch(c, null, w[0], w[1] - c.r, w[2], 0, 1, 0, pen, h, deep * 1.5);
          c.body.grounded = 1; c.body.fresh();
        }
      }
    }
  }

  touch(p, q, px, py, pz, nx, ny, nz, pen, h, deep) {
    const a = p.body, b = q ? q.body : null;
    const ax = px - a.x, ay = py - a.y, az = pz - a.z;
    const cax = ay * nz - az * ny, cay = az * nx - ax * nz, caz = ax * ny - ay * nx;
    let w = a.im + (cax * cax + cay * cay + caz * caz) * a.ii;
    let bx = 0, by = 0, bz = 0;
    a.velAt(px, py, pz, A);
    let rvx = A[0], rvy = A[1], rvz = A[2];
    if (b) {
      bx = px - b.x; by = py - b.y; bz = pz - b.z;
      const cbx = by * nz - bz * ny, cby = bz * nx - bx * nz, cbz = bx * ny - by * nx;
      w += b.im + (cbx * cbx + cby * cby + cbz * cbz) * b.ii;
      b.velAt(px, py, pz, B);
      rvx -= B[0]; rvy -= B[1]; rvz -= B[2];
    }
    // what this substep's own speed drove in is taken back whole; older overlap eases out
    const vn = rvx * nx + rvy * ny + rvz * nz, corr = Math.min(pen * (q ? .9 : 1), Math.max(deep, -vn * h)), l = corr / w;
    a.push(ax, ay, az, nx, ny, nz, l);
    a.stale = true;
    if (b) { b.push(bx, by, bz, nx, ny, nz, -l); b.stale = true; if (a.man !== b.man) { const i = l / h; if (a.man) { const e = a.man.ext, k = i * (1 - .7 * (a.man.brace || 0)); e[0] += nx * k; e[1] += ny * k; e[2] += nz * k; } if (b.man) { const e = b.man.ext, k = i * (1 - .7 * (b.man.brace || 0)); e[0] -= nx * k; e[1] -= ny * k; e[2] -= nz * k; } } }
    const k = this.contact();
    k.p = p; k.q = q; k.a = a; k.b = b;
    k.px = px; k.py = py; k.pz = pz; k.nx = nx; k.ny = ny; k.nz = nz;
    k.w = w; k.sep = corr / h;
    k.vn = vn;
    k.rvx = rvx; k.rvy = rvy; k.rvz = rvz;
    this.contacts.push(k);
  }

  velocities(h) {
    const i = 1 / h;
    for (const b of this.bodies) {
      b.vx = (b.x - b.ox) * i; b.vy = (b.y - b.oy) * i; b.vz = (b.z - b.oz) * i;
      rotErr(b.qx, b.qy, b.qz, b.qw, b.oqx, b.oqy, b.oqz, b.oqw, E);
      b.wx = E[0] * i; b.wy = E[1] * i; b.wz = E[2] * i;
    }
  }

  contactVelocities() {
    for (const k of this.contacts) {
      const { a, b, nx, ny, nz } = k;
      a.velAt(k.px, k.py, k.pz, A);
      let x = A[0], y = A[1], z = A[2];
      if (b) { b.velAt(k.px, k.py, k.pz, B); x -= B[0]; y -= B[1]; z -= B[2]; }
      const vn = x * nx + y * ny + z * nz;
      const want = k.vn < -1 ? -k.vn * (b ? .12 : .05) : 0;
      let d = want - vn;
      if (d < 0) d = Math.max(d, -k.sep);        // take back only what the push-out added
      const tx = x - nx * vn, ty = y - ny * vn, tz = z - nz * vn, vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
      const load = Math.abs(d) + k.sep, mu = b ? (k.p.wood ? (k.q.wood ? .20 : .28) : k.q.wood ? .28 : .45) : k.p.wood ? .55 : .95;
      const f = vt > 1e-6 ? -Math.min(1, mu * load / vt) : 0;
      const s = 1 / k.w, jx = (nx * d + tx * f) * s, jy = (ny * d + ty * f) * s, jz = (nz * d + tz * f) * s;
      a.kick(k.px, k.py, k.pz, jx, jy, jz);
      if (b) b.kick(k.px, k.py, k.pz, -jx, -jy, -jz);
      if (b && a.man !== b.man) { if (a.man) { const e = a.man.ext; e[0] += jx; e[1] += jy; e[2] += jz; } if (b.man) { const e = b.man.ext; e[0] -= jx; e[1] -= jy; e[2] -= jz; } }
      if (b) {
        const key = k.p.id * 256 + k.q.id, last = this.recent.get(key);
        this.recent.set(key, this.time);
        // a first touch, or a graze that turns into a real blow
        if (this.onHit && k.vn < -1.2 && (last === undefined || this.time - last > .12 || (k.vn < -2.6 && !(this.time - this.told.get(key) < .10)))) { this.told.set(key, this.time); this.onHit(k); }
      } else if (this.onGround && k.vn < -1.3) this.onGround(k);
    }
  }

  damp(h) {
    const l = Math.exp(-.15 * h), w = Math.exp(-1.6 * h);
    for (const b of this.bodies) {
      b.vx *= l; b.vy *= l; b.vz *= l; b.wx *= w; b.wy *= w; b.wz *= w;
      // straw ropes around the pit give, then throw you back
      if (b.pole) continue;
      const r2 = b.x * b.x + b.z * b.z, R = this.radius;
      if (r2 > R * R && b.y < 2.2) {
        const r = Math.sqrt(r2), nx = b.x / r, nz = b.z / r, d = r - R, vr = b.vx * nx + b.vz * nz;
        const a = Math.min(90 * d + (vr > 0 ? 9 * vr : 1.5 * vr), 60) * h;
        b.vx -= nx * a; b.vz -= nz * a;
        if (d > .45) { b.vx -= nx * Math.max(0, vr); b.vz -= nz * Math.max(0, vr); }
        if (this.onRope && vr > .8) this.onRope(b, d, vr);
      }
    }
  }
}
