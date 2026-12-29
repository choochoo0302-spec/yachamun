// The data files come squeezed (tools/squeeze.py): one deflated block, runs of numbers stored as differences with their bytes laid apart.
// The browser's own inflater does the work where there is one; the small one below stands in where there is not.
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], CO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
export function inflate(src) {
  let out = new Uint8Array(src.length * 4 + 1024), op = 0, ip = 0, hold = 0, have = 0; const need = n => { while (have < n) { hold |= (src[ip++] || 0) << have; have += 8; } }, bits = n => { if (!n) return 0; need(n); const v = hold & (1 << n) - 1; hold >>>= n; have -= n; return v; };
  const room = n => { if (op + n > out.length) { const b = new Uint8Array(Math.max(out.length * 2, op + n)); b.set(out); out = b; } };
  // canonical codes: how many of every length, and the symbols in order
  const tree = L => { const c = new Uint16Array(16), o = new Uint16Array(16), s = new Uint16Array(L.length); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) o[i] = o[i - 1] + c[i - 1]; for (let i = 0; i < L.length; i++) if (L[i]) s[o[L[i]]++] = i; return [c, s]; }, sym = ([c, s]) => { let code = 0, first = 0, at = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = c[l]; if (code - n < first) return s[at + (code - first)]; at += n; first = first + n << 1; code <<= 1; } throw Error('inflate'); };
  let fl, fd; for (let last = 0; !last;) {
    last = bits(1); const kind = bits(2); if (kind === 0) { hold = have = 0; const n = src[ip] | src[ip + 1] << 8; ip += 4; room(n); out.set(src.subarray(ip, ip + n), op); op += n; ip += n; continue; }
    let lt, dt; if (kind === 1) { if (!fl) { const L = new Uint8Array(288).fill(8); L.fill(9, 144, 256); L.fill(7, 256, 280); fl = tree(L); fd = tree(new Uint8Array(30).fill(5)); } lt = fl; dt = fd; }
    else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, C = new Uint8Array(19); for (let i = 0; i < nc; i++) C[CO[i]] = bits(3); const ct = tree(C), L = new Uint8Array(nl + nd); for (let i = 0; i < nl + nd;) { const s = sym(ct); if (s < 16) L[i++] = s; else { const v = s === 16 ? L[i - 1] : 0, r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); L.fill(v, i, i + r); i += r; } } lt = tree(L.subarray(0, nl)); dt = tree(L.subarray(nl)); }
    for (; ;) { const s = sym(lt); if (s < 256) { if (op >= out.length) room(1); out[op++] = s; } else if (s === 256) break; else { const n = LB[s - 257] + bits(LE[s - 257]), d = sym(dt), far = DB[d] + bits(DE[d]); room(n); for (let i = 0; i < n; i++, op++) out[op] = out[op - far]; } }
  }
  return out.subarray(0, op);
}
async function loose(b) {
  if (typeof DecompressionStream === 'function') try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } catch { }
  return inflate(new Uint8Array(b));
}
// a run of bytes put back in order
function unfold(a, way, s) {
  const N = a.length, o = new Uint8Array(N); if (way === 0) o.set(a); else if (way === 1) { const n = N / s; for (let k = 0, p = 0; k < s; k++) for (let i = 0, q = k; i < n; i++, q += s) o[q] = a[p++]; }
  else if (way === 2) { const n = N >> 1, v = new Uint16Array(o.buffer); for (let i = 0; i < n; i++) { const z = a[i] | a[n + i] << 8, d = z & 1 ? -(z + 1 >> 1) : z >> 1; v[i] = i < s ? d : v[i - s] + d; } }
  else for (let i = 0; i < N; i++) o[i] = i < s ? a[i] : o[i - s] + a[i]; return o;
}
export async function unpack(buf) {
  const a = await loose(buf), n = a[0] | a[1] << 8 | a[2] << 16 | a[3] << 24, base = 4 + n;
  return JSON.parse(new TextDecoder().decode(a.subarray(4, base)), (k, v) => v && typeof v === 'object' && v.$ && v.$.length === 4 ? unfold(a.subarray(base + v.$[0], base + v.$[0] + v.$[1]), v.$[2], v.$[3]) : v);
}
// where the files are: beside the page, or carried inside it (window.CARGO, the one-file version)
const cargo = n => { const C = typeof window !== 'undefined' && window.CARGO; return C && C[n]; };
// a public page marks every file with what is in it (window.MARKS), so that nobody is shown a mix of the old and the new
const way = n => { const M = typeof window !== 'undefined' && window.MARKS; return `assets/${n}${M && M[n] ? `?v=${M[n]}` : ''}`; };
const get = async n => { const r = await fetch(way(n)); if (!r.ok) throw Error(`${n} ${r.status}`); return r; };
export const file = async n => cargo(n) ? cargo(n)() : (await get(n)).arrayBuffer();
export const load = async n => { n += '.pack.json'; if (cargo(n)) return unpack(cargo(n)()); const t = atob(await (await get(n)).json()), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return unpack(b.buffer); };
const urls = {}, MIME = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
export const at = n => cargo(n) ? urls[n] || (urls[n] = URL.createObjectURL(new Blob([cargo(n)()], { type: MIME[n.split('.').pop()] || '' }))) : way(n);
