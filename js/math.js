// Tiny vector / quaternion helpers on plain arrays.
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = x => { x = sat(x); return x * x * (3 - 2 * x); };
export const ramp = (x, a, b) => smooth((x - a) / (b - a));
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const QI = [0, 0, 0, 1];
export const qmul = (a, q) => [
  a[3] * q[0] + a[0] * q[3] + a[1] * q[2] - a[2] * q[1],
  a[3] * q[1] - a[0] * q[2] + a[1] * q[3] + a[2] * q[0],
  a[3] * q[2] + a[0] * q[1] - a[1] * q[0] + a[2] * q[3],
  a[3] * q[3] - a[0] * q[0] - a[1] * q[1] - a[2] * q[2]];
export const qinv = q => [-q[0], -q[1], -q[2], q[3]];
export const qnorm = q => { const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); return [q[0] * l, q[1] * l, q[2] * l, q[3] * l]; };
export const qaxis = (ax, a) => { const s = Math.sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; };
export const qx = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
export const qy = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
export const qz = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
// yaw, then pitch, then roll, each about the turned axes
export const euler = (yaw, pitch, roll) => qmul(qmul(qy(yaw), qx(pitch)), qz(roll));
export const qrot = (q, v) => {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
export const slerp = (a, b, t) => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  let u = 1 - t, v = t;
  if (d < .9995) { const o = Math.acos(d), k = 1 / Math.sin(o); u = Math.sin(u * o) * k; v = Math.sin(t * o) * k; }
  v *= s;
  return qnorm([a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v, a[3] * u + b[3] * v]);
};
// quaternion from an orthonormal frame given as columns
export const qframe = (x, y, z) => {
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], t = m00 + m11 + m22;
  let s;
  if (t > 0) { s = .5 / Math.sqrt(t + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, .25 / s]; }
  if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, .25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, .25 * s, (m10 - m01) / s];
};
// frame whose first axis is d and whose second axis leans towards h
export const qbasis = (d, h) => {
  d = norm(d);
  let y = mad(h, d, -dot(h, d));
  if (len(y) < 1e-5) y = Math.abs(d[1]) < .9 ? mad([0, 1, 0], d, -d[1]) : mad([1, 0, 0], d, -d[0]);
  y = norm(y);
  return qframe(d, y, cross(d, y));
};
// shortest turn from direction a to direction b
export const qfromto = (a, b) => {
  a = norm(a); b = norm(b);
  const d = dot(a, b);
  if (d < -.9999) return qaxis(norm(cross(a, Math.abs(a[0]) < .8 ? [1, 0, 0] : [0, 1, 0])), Math.PI);
  const c = cross(a, b);
  return qnorm([c[0], c[1], c[2], 1 + d]);
};
// signed turn of q about unit axis n (swing-twist)
export const qtwist = (q, n) => {
  const p = q[0] * n[0] + q[1] * n[1] + q[2] * n[2];
  return wrapA(2 * Math.atan2(p, q[3]));
};

export const rng = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
// smooth 1-D noise in -1..1
export const wob = (t, s = 0) => {
  const h = n => { const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10);
  return h(i) * (1 - u) + h(i + 1) * u;
};
export const bez = (a, b, c, d, t) => {
  const u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
  return [a[0] * w0 + b[0] * w1 + c[0] * w2 + d[0] * w3, a[1] * w0 + b[1] * w1 + c[1] * w2 + d[1] * w3, a[2] * w0 + b[2] * w1 + c[2] * w2 + d[2] * w3];
};
export const bytes = (T, s) => {
  if (typeof s !== 'string') return new T(s.slice().buffer);
  const b = typeof atob === 'function' ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : Uint8Array.from(Buffer.from(s, 'base64'));
  return new T(b.buffer);
};
