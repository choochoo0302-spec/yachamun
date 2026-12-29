// What keeps a man on his feet: the ground, and nothing else.
// His muscles may pull his limbs about as they like, but whatever moves the whole of him has to come up through the soles of his feet.
// So the sum of all he does is held to what a foot can give: it cannot pull, it cannot push sideways harder than it grips, and it cannot
// press outside itself. Shove him further than that and his weight runs away from his feet; then he has to step under it, or he goes down.
import { sat, clamp, ease, mix } from './math.js';

const G = 9.81, LOOSE = /foot|shin/;

// the outline round a few points on the ground
export function outline(P) {
  if (P.length < 3) return P.slice();
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && x(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length > 1 && x(up[up.length - 2], up[up.length - 1], q) <= 1e-9) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}
// nearest place inside an outline with a border of width r; o = [x, z, how far outside (negative: inside)]
export function inside(H, r, x, z, o) {
  const n = H.length; if (!n) { o[0] = x; o[1] = z; o[2] = 9; return o; }
  let best = 1e9, bx = 0, bz = 0, in_ = n > 2;
  for (let i = 0; i < n; i++) {
    const a = H[i], b = H[(i + 1) % n], ux = b[0] - a[0], uz = b[1] - a[1], l = ux * ux + uz * uz, t = l > 1e-12 ? clamp(((x - a[0]) * ux + (z - a[1]) * uz) / l, 0, 1) : 0, px = a[0] + ux * t, pz = a[1] + uz * t, d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (in_ && ux * (z - a[1]) - uz * (x - a[0]) < 0) in_ = false; if (d < best) { best = d; bx = px; bz = pz; } if (n < 3 && i === n - 2) break;
  }
  const d = Math.sqrt(best); if (in_) { o[0] = x; o[1] = z; o[2] = -d - r; return o; } if (d <= r) { o[0] = x; o[1] = z; o[2] = d - r; return o; }
  const k = r / d; o[0] = bx + (x - bx) * k; o[1] = bz + (z - bz) * k; o[2] = d - r; return o;
}
const Q = [0, 0, 0];
// the turn that would bring a limb to where it should point right now
function aside(b, t, o) {
  const sg = b.sqx * b.tqx + b.sqy * b.tqy + b.sqz * b.tqz + b.sqw * b.tqw < 0 ? -1 : 1, u = 1 - t, v = t * sg; let ax = b.sqx * u + b.tqx * v, ay = b.sqy * u + b.tqy * v, az = b.sqz * u + b.tqz * v, aw = b.sqw * u + b.tqw * v; const n = 1 / Math.sqrt(ax * ax + ay * ay + az * az + aw * aw); ax *= n; ay *= n; az *= n; aw *= n;
  let x = -aw * b.qx + ax * b.qw - ay * b.qz + az * b.qy, y = -aw * b.qy + ay * b.qw - az * b.qx + ax * b.qz, z = -aw * b.qz + az * b.qw - ax * b.qy + ay * b.qx, w = aw * b.qw + ax * b.qx + ay * b.qy + az * b.qz; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = Math.sqrt(x * x + y * y + z * z), k = s < 1e-6 ? 2 : 2 * Math.atan2(s, w) / s; o[0] = x * k; o[1] = y * k; o[2] = z * k; return o;
}

export class Balance {
  constructor(f, world) {
    this.f = f; this.world = world; this.list = f.rig.list; for (const b of this.list) { b.man = this; b.sole = LOOSE.test(b.name); b.rho = 1; }
    this.mass = this.list.reduce((s, b) => s + b.m, 0); const B = f.rig.b; this.core = [[B.pelvis, .4], [B.belly, .2], [B.chest, .4]];
    this.k = { c: 30, d: 10, y: 160, z: 26, r: 80, l: 14 };      // weight over the feet: spring and damper; height; upright; swing
    this.reset(); world.men.push(this);
  }
  reset() {
    this.help = 0;            // when he is getting up, a little more than nature allows
    this.on = 1;              // how much of him his legs still carry
    this.calm = .28; this.sharp = .05; this.grace = .28;      // what toes, hips and a quick wit add to the outline of his feet: plenty while he does as he pleases, next to nothing once he is shoved
    this.tip = .05;           // how hard he may throw his trunk about to stay up (as a lever, in metres)
    this.hip = .38; this.grip = .95; this.press = 2.4; this.twist = 150;
    this.hull = []; this.c = [0, 1, 0]; this.v = [0, 0, 0]; this.H = 1; this.lack = 0; this.out = -1; this.xi = [0, 0]; this.err = [0, 0]; this.ext = [0, 0, 0]; this.away = 0; this.urge = 0; this.lead = [0, 0]; this.cop = [0, 0]; this.trunk = this.tilt = this.sag = 0; this.legs = 1;
  }

  // ------------------------------------------------------------------ once a frame, before physics: what is he standing on?
  stand() {
    const { f } = this, b = f.rig.b, s = f.rig.s, P = []; let n = 0, near = null;
    for (const S of ['L', 'R']) { const k = b['foot' + S].caps[0], F = f.mo.feet[S], low = Math.min(k.wa[1], k.wb[1]); if (!near || low < near[0]) near = [low, k]; if (low < (F.on ? .11 : .075) * s) { P.push([k.wa[0], k.wa[2]], [k.wb[0], k.wb[2]]); n++; } }
    if (!n && !this.low && near[0] < .17 * s) { const k = near[1]; P.push([k.wa[0], k.wa[2]], [k.wb[0], k.wb[2]]); n = 1; }      // a hop is too short to matter
    if (this.low) for (const c of f.rig.caps) { if (c.body.sole && /foot/.test(c.part)) continue; if (/farm|uarm/.test(c.part)) continue; if (c.wa[1] < c.r + .03) P.push([c.wa[0], c.wa[2]]); if (c.wb[1] < c.r + .03) P.push([c.wb[0], c.wb[2]]); }      // knees, hands and seat, for one who is getting up
    // kneeling over a man he has a hand on him, and leans on that
    if (f.reachDown > 0 && f.foe && f.foe.rig) { const c = f.foe.rig.b.chest, l = Math.hypot(c.x - this.c[0], c.z - this.c[2]) || 1, k = Math.min(1, .62 * s / l); P.push([this.c[0] + (c.x - this.c[0]) * k, this.c[2] + (c.z - this.c[2]) * k]); }
    this.feet = n; this.hull = outline(P);
  }

  // ------------------------------------------------------------------ every substep
  // All the limbs pull at each other as hard as they like; that adds up to nothing. What carries and turns the whole of him is worked out on its
  // own: where his weight should be and how upright he wants to stand, cut down to what the ground can give through those feet.
  budget(h, t) {
    const L = this.list; let M = 0, cx = 0, cy = 0, cz = 0, px = 0, py = 0, pz = 0, U = 0, ux = 0, uy = 0, uz = 0, vx = 0, vy = 0, vz = 0, tx = 0, ty = 0, tz = 0, sx = 0, sy = 0, sz = 0;
    for (const b of L) { const m = 1 / b.im; M += m; cx += m * b.x; cy += m * b.y; cz += m * b.z; vx += m * b.vx; vy += m * b.vy; vz += m * b.vz; { const w = m * b.rho; px += w * b.dx; py += w * b.dy; pz += w * b.dz; } tx += m * (b.sx + (b.tx - b.sx) * t); ty += m * (b.sy + (b.ty - b.sy) * t); tz += m * (b.sz + (b.tz - b.sz) * t); sx += m * b.tvx; sy += m * b.tvy; sz += m * b.tvz; if (!b.sole) { U += m; ux += m * b.x; uy += m * b.y; uz += m * b.z; } }
    const q = 1 / M; cx *= q; cy *= q; cz *= q; vx *= q; vy *= q; vz *= q; tx *= q; ty *= q; tz *= q; sx *= q; sy *= q; sz *= q; ux /= U; uy /= U; uz /= U;
    let lx = 0, ly = 0, lz = 0, Ix = 0, Iy = 0, Iz = 0, Ja = 0, Jb = 0, Jc = 0, ax = 0, ay = 0, az = 0;
    for (const b of L) {
      const m = 1 / b.im, I = 1 / b.ii, x = b.x - cx, y = b.y - cy, z = b.z - cz, w = b.rho, X = m * b.dx * w, Y = m * b.dy * w, Z = m * b.dz * w, J = I * w; lx += y * Z - z * Y + b.ex * J; ly += z * X - x * Z + b.ey * J; lz += x * Y - y * X + b.ez * J;
      if (!b.sole) { const p = b.x - ux, r = b.y - uy, w = b.z - uz; Ix += m * (r * r + w * w) + I; Iy += m * (p * p + w * w) + I; Iz += m * (p * p + r * r) + I; Ja -= m * p * r; Jb -= m * p * w; Jc -= m * r * w; }
    }
    // how far the trunk is from where it should point
    let rx = 0, ry = 0, rz = 0; for (const [b, w] of this.core) { aside(b, t, Q); rx += Q[0] * w; ry += Q[1] * w; rz += Q[2] * w; ax += (b.twx - b.wx) * w; ay += (b.twy - b.wy) * w; az += (b.twz - b.wz) * w; }
    if (this.f.state === 'fight') { const mo = this.f.mo; sx = mo.mvx; sz = mo.mvz; }      // the plan runs along with him wherever he is shoved; what he wants is to go only where he means to
    this.dbg = [rx, ry, rz, ax, ay, az]; const K = this.k, on = this.on, W = M * G * h; let Fx = M * h * (K.c * (tx - cx) + K.d * (sx - vx)), Fz = M * h * (K.c * (tz - cz) + K.d * (sz - vz)), Fy = W * on + M * h * on * (K.y * (ty - cy) + K.z * (sy - vy)), Lx = h * Ix * (K.l * ax + K.r * rx), Ly = h * Iy * (K.l * ay + K.r * ry), Lz = h * Iz * (K.l * az + K.r * rz);
    Fy = this.hull.length ? clamp(Fy, .36 * on * W, this.press * on * W) : 0;      // he never lets himself drop so fast that his feet have no say any more
    const H = Math.max(.25, cy); let lack = 0;
    if (Fy > .04 * W) {
      // first the trunk is kept upright, as far as his hips are strong enough; that moves his weight about, and the feet have to make up for it
      const top = ((this.help || 0) + mix(this.hip, .20, sat(this.away * 1.6)) + .20 * (this.brace || 0)) * Fy, l = Math.hypot(Lx, Lz); if (l > top) { Lx *= top / l; Lz *= top / l; }
      // what is left holds his weight where it should be; and if that is not enough he throws his hips and arms about, for a moment
      const dx = (Lz - H * Fx) / Fy, dz = -(Lx + H * Fz) / Fy; inside(this.hull, this.grace, cx + dx, cz + dz, Q); this.cop[0] = Q[0]; this.cop[1] = Q[1];
      if (Q[2] > 0) { lack = Q[2]; const kx = (Q[0] - cx - dx) * Fy, kz = (Q[1] - cz - dz) * Fy, m = this.tip * Fy * Math.max(0, 1 - this.trunk / .6), hx = clamp(kx * .3, -m, m), hz = clamp(kz * .3, -m, m); Lz += hx; Fx -= (kx - hx) / H; Lx -= hz; Fz -= (kz - hz) / H; }
      const f = Math.hypot(Fx, Fz), T = this.grip * Fy; if (f > T) { Fx *= T / f; Fz *= T / f; }
      const w = this.twist * h * Math.min(1.5, Fy / W); Ly = clamp(Ly, -w, w);
    } else { Fx = Fz = 0; Lx = Ly = Lz = 0; lack = 1; }
    this.lack += (lack - this.lack) * Math.min(1, 30 * h);
    // laid on the whole of him at once (but for his feet), so that his pose stays his own
    const qx_ = Fx - px, qy_ = Fy - py, qz_ = Fz - pz, ox = ux - cx, oy = uy - cy, oz = uz - cz, gx = qx_ / U, gy = qy_ / U, gz = qz_ / U, X = Lx - lx - (oy * qz_ - oz * qy_), Y = Ly - ly - (oz * qx_ - ox * qz_), Z = Lz - lz - (ox * qy_ - oy * qx_);
    const A = Iy * Iz - Jc * Jc, B = Jb * Jc - Ja * Iz, C = Ja * Jc - Jb * Iy, D = Ix * Iz - Jb * Jb, E = Ja * Jb - Ix * Jc, F = Ix * Iy - Ja * Ja, det = 1 / (Ix * A + Ja * B + Jb * C), wx = (A * X + B * Y + C * Z) * det, wy = (B * X + D * Y + E * Z) * det, wz = (C * X + E * Y + F * Z) * det;
    for (const b of L) { if (b.sole) continue; const x = b.x - ux, y = b.y - uy, z = b.z - uz; b.dx += gx + wy * z - wz * y; b.dy += gy + wz * x - wx * z; b.dz += gz + wx * y - wy * x; b.ex += wx; b.ey += wy; b.ez += wz; }
  }

  // ------------------------------------------------------------------ once a frame, after physics: where is his weight running to?
  feel(dt) {
    const L = this.list, c = [0, 0, 0], v = [0, 0, 0]; for (const b of L) { c[0] += b.m * b.x; c[1] += b.m * b.y; c[2] += b.m * b.z; v[0] += b.m * b.vx; v[1] += b.m * b.vy; v[2] += b.m * b.vz; } for (let i = 0; i < 3; i++) { c[i] /= this.mass; v[i] /= this.mass; }
    this.c = c; this.v = v; const { f } = this, mo = f.mo, w = Math.sqrt(G / Math.max(.45, c[1])); this.w0 = w; this.xi = [c[0] + v[0] / w, c[2] + v[2] / w]; inside(this.hull, .02, this.xi[0], this.xi[1], Q); this.out = Q[2];
    // the speed somebody else gave him: what hit, pushed or pulled him, as far as it is still there
    const X = this.ext, e = this.err, k = Math.exp(-dt / 1.6); for (let i = 0; i < 2; i++) { e[i] = e[i] * k + X[i * 2] / this.mass; } X[0] = X[1] = X[2] = 0; const n = Math.hypot(e[0], e[1]); let el = 0;
    if (n > .02) { const ux = e[0] / n, uz = e[1] / n, real = (v[0] - mo.mvx * .8) * ux + (v[2] - mo.mvz * .8) * uz; el = Math.min(n * 1.10, Math.max(0, real)); if (real < n) { const q = Math.exp(-dt * 9 * (1 - Math.max(0, real) / n)); e[0] *= q; e[1] *= q; } this.lead[0] = ux * el / w; this.lead[1] = uz * el / w; } else this.lead[0] = this.lead[1] = 0;
    this.away = el; { const H = f.hands, foe = f.foe, mine = H && H.moving, his = f.heldBy && foe && foe.hands && foe.hands.moving, b = mix(this.brace || 0, mine ? 1 : 0, ease(9, dt)), p = mix(this.pulled || 0, his && !mine ? 1 : 0, ease(9, dt)); this.brace = b; this.pulled = p; this.grace = mix(this.calm + .06 * b - .14 * p, this.sharp + .17 * b - .05 * p, sat((el - .22) / .40)) + (this.help || 0); } const u = sat((this.out + .02) / .12) * sat((el - .26) / .35); this.urge += (u - this.urge) * ease(u > this.urge ? 40 : 8, dt);
    // how far his trunk is from where he holds it, and how far from upright
    { const c = f.rig.b.chest, q = f.rig.q.chest, u = c.dir([0, 1, 0], [0, 0, 0]), px = 2 * (q[0] * q[1] - q[3] * q[2]), py = 1 - 2 * (q[0] * q[0] + q[2] * q[2]), pz = 2 * (q[1] * q[2] + q[3] * q[0]), g = f.rig.b.pelvis.dir([0, 1, 0], [0, 0, 0]); this.trunk = Math.acos(clamp(u[0] * px + u[1] * py + u[2] * pz, -1, 1)); this.tilt = Math.acos(clamp((u[1] + g[1]) / 2, -1, 1)); this.sag = f.rig.p.pelvis[1] - f.rig.b.pelvis.y; }
  }
}
