// The sound of a fist on a body, worked out sample by sample: the click of first contact,
// the slap of skin, the thud behind it, gristle, and the wet part.
import { rng } from './math.js';
const TAU = Math.PI * 2;
export function band(x, sr, f, q, g, out) { // two-pole band-pass added into out; f may be a function of time
  let y1 = 0, y2 = 0, x1 = 0, x2 = 0, b0 = 0, a1 = 0, a2 = 0;
  for (let i = 0; i < x.length; i++) {
    if ((i & 31) === 0) { const w = TAU * Math.min(sr * .45, typeof f === 'function' ? f(i / sr) : f) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al; b0 = al / a0; a1 = -2 * Math.cos(w) / a0; a2 = (1 - al) / a0; }
    const y = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] += y * g;
  }
  return out;
}
export const low = (x, sr, f) => { const k = 1 - Math.exp(-TAU * f / sr); let y = 0, z = 0; for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; z += (y - z) * k; x[i] = z; } return x; };
export const top = (x, g) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); m = g / (m || 1); for (let i = 0; i < x.length; i++) x[i] *= m; return x; };

export function thwack(sr, kind, k, seed) {
  const r = rng(seed * 97 + 13), n = Math.round(sr * (kind === 'ko' ? .75 : .46)), z = () => new Float32Array(n), N = z(), out = z(), sway = .93 + .14 * r();
  for (let i = 0; i < n; i++) N[i] = r() * 2 - 1;
  const soft = kind === 'body' ? 1 : kind === 'block' ? .55 : 0;
  // thud: a dropping tone, driven until small speakers can carry it too
  { const f0 = (kind === 'body' ? 128 : kind === 'block' ? 170 : 178) * sway, f1 = kind === 'body' ? 46 : 56, tau = (kind === 'block' ? .020 : .030 + .024 * k) * (kind === 'ko' ? 1.7 : 1), g = (kind === 'block' ? .30 : kind === 'body' ? .46 : .38 + .12 * k); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / .028)) / sr; const e = Math.min(1, t / .0012) * Math.exp(-t / tau); out[i] += Math.tanh(Math.sin(ph) * e * (2.2 + 1.6 * k)) * g; } }
  // the chest or skull rings for a moment
  { const x = z(); for (let i = 0; i < n; i++) x[i] = N[i] * Math.exp(-i / sr / .006); const [a, b, c] = kind === 'body' ? [172, 296, 470] : kind === 'block' ? [236, 520, 880] : [246, 402, 690]; const y = z(), G = 1 + .5 * k; band(x, sr, a * sway, 3.5, 30 * G, y); band(x, sr, b * sway, 4, 34 * G, y); band(x, sr, c * sway, 4, 20 * (1 - .4 * soft), y); for (let i = 0; i < n; i++) out[i] += Math.tanh(y[i]) * .72; }
  // slap of skin on skin, with the second flap a few milliseconds behind
  { const x = z(), y = z(), t2 = .0055 + .006 * r(); for (let i = 0; i < n; i++) { const t = i / sr, u = t - t2; x[i] = N[i] * (Math.exp(-t / .0050) + .30 * Math.exp(-t / .021) + (u > 0 ? .55 * Math.exp(-u / .0065) : 0)); }
    const br = 1 - .55 * soft; band(x, sr, 1180 * sway * (1 - .45 * soft), .9, 2.5 * br, y); band(x, sr, 2450 * sway, 1.1, 1.7 * br * (.55 + .6 * k), y); band(x, sr, 4300, 1.0, .45 * br * k, y); for (let i = 0; i < n; i++) y[i] = Math.tanh(y[i] * 5.5) * (.78 + .30 * k) * (kind === 'body' ? .62 : 1); if (soft) low(y, sr, 2100); for (let i = 0; i < n; i++) out[i] += y[i]; }
  // gristle: a scatter of tiny snaps
  if (kind === 'head' || kind === 'ko') if (k > .38) { const x = z(), y = z(), m = Math.round(5 + 13 * k); for (let j = 0; j < m; j++) { const at = Math.round(sr * (.003 + .052 * Math.pow(r(), 1.5) * (.6 + .7 * k))), a = (.35 + r() * .9) * k, L = Math.round(sr * .0007); for (let i = 0; i < L; i++) x[at + i] += a * (r() * 2 - 1); }
    band(x, sr, 1720 * sway, 7, 6, y); band(x, sr, 2950 * sway, 8, 6.5, y); band(x, sr, 4150, 6, 3.6, y); for (let i = 0; i < n; i++) out[i] += Math.tanh(y[i] * 3) * .62 * k; }
  // wet: grains of noise that slide upward
  if (kind !== 'block') { const x = z(), y = z(); let e = 0, on = 0; const D = .05 + .07 * k; for (let i = 0; i < n; i++) { const t = i / sr; if (r() < 210 / sr) on = r(); e += (on - e) * .012; on *= .9985; x[i] = N[i] * e * Math.min(1, t / .012) * Math.exp(-t / D); } band(x, sr, t => 820 + 9500 * t, 2.2, 7, y); const g = (kind === 'body' ? .10 : .16 + .42 * k); for (let i = 0; i < n; i++) out[i] += Math.tanh(y[i] * 2) * g; }
  // click of first contact
  for (let i = 0, L = Math.round(sr * .0011); i < L; i++) out[i] += Math.sin(Math.PI * i / L) * (.5 + .4 * k) * (1 - .8 * soft);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * 1.15) * Math.min(1, (n - i) / (sr * .03));
  return top(out, .92);
}
