// Printed matter: the flyers on the wall, the tabs along their lower edge, the day calendar, the sheet that goes up after a bout.
// One black ink on fluorescent paper. Everything is drawn, nothing is a picture of a flyer.
import { rng, clamp, mix } from './math.js';

export const HEAD = '"Black Han Sans"', TEXT = '"Gothic A1"', INK = '#121113';
// two inks let into the same trough: how the paper of every place is rolled, top to bottom
export const ROLL = {
  garage: ['#dcff3c', '#46e08a'], roof: ['#ff74b4', '#ffb74a'], alley: ['#fff338', '#ffe21f'], factory: ['#ff9a33', '#ffe04a'], hanok: ['#f7f9f8', '#b9dfff'], beach: ['#ff7f63', '#ffcf45'], pool: ['#58e6cf', '#d5fb63'],
  trial: ['#ff5ea6', '#ff9d3f', '#fff04a'], plain: ['#f7f8f6', '#eef0ee'],
};
export const roll = k => ROLL[k] || ROLL.alley;
export const gradient = (k, a = '180deg') => { const c = roll(k); return `linear-gradient(${a},${c.join(',')})`; };

export const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };

// a word drawn into a box and filling it, the way a printer in a hurry fills a line
export function fit(g, t, x, y, w, h, font = HEAD, weight = 400) {
  g.save(); g.font = `${weight} 200px ${font}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = g.measureText(t), l = m.actualBoundingBoxLeft, a = m.actualBoundingBoxAscent, tw = Math.max(1, l + m.actualBoundingBoxRight), th = Math.max(1, a + m.actualBoundingBoxDescent); g.translate(x, y); g.scale(w / tw, h / th); g.fillText(t, l, a); g.restore();
}
// how wide a word would be at a given height if it kept its shape
export function wide(g, t, h, font = HEAD, weight = 400) { g.save(); g.font = `${weight} 200px ${font}`; const m = g.measureText(t), r = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent); g.restore(); return r * h; }
const line = (g, t, x, y, px, weight = 800, align = 'left') => { g.font = `${weight} ${px}px ${TEXT}`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };

// a photograph turned into dots of one ink
export function halftone(img, w, h, o = {}) {
  const c = sheet(w, h), g = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height, cell = o.cell || 5, r = o.crop || [0, 0, img.width, img.height]; if (o.flip) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, W, H); g.setTransform(1, 0, 0, 1, 0, 0);
  // the broad light and shade are pressed together and what is small on top of them (eyes, mouth, folds) brought out, or a face would print as an empty patch
  const n = 26, lw = Math.ceil(W / n) + 1, lh = Math.ceil(H / n) + 1, lo = new Float32Array(lw * lh), wt = new Float32Array(lw * lh), d = g.getImageData(0, 0, W, H), p = d.data; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const al = p[i + 3]; if (al < 128) continue; const q = ((y / n + .5) | 0) * lw + ((x / n + .5) | 0); lo[q] += p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28 >> 8; wt[q]++; }
  let sum = 0, cnt = 0; for (let q = 0; q < lo.length; q++) { sum += lo[q]; cnt += wt[q]; } const mean = cnt ? sum / cnt : 90; for (let q = 0; q < lo.length; q++) lo[q] = (lo[q] + mean * 40) / (wt[q] + 40); const bl = new Float32Array(lo.length); for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) { let a = 0, b = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= lw || Y >= lh) continue; const w_ = (2 - Math.abs(i)) * (2 - Math.abs(j)); a += lo[Y * lw + X] * w_; b += w_; } bl[y * lw + x] = a / b; }
  const k = Math.PI / cell, a = o.angle ?? .785, ca = Math.cos(a) * k, sa = Math.sin(a) * k, [R, G, B] = o.ink || [18, 17, 19], soft = 2.1 / cell, gain = o.gain ?? 1.9, base = o.base ?? .60, spread = o.spread ?? .62;
  for (let y = 0, i = 0; y < H; y++) { const fy = y / n, y0 = fy | 0, ty = fy - y0; for (let x = 0; x < W; x++, i += 4) { const al = p[i + 3]; if (al < 6) { p[i + 3] = 0; continue; } const fx = x / n, x0 = fx | 0, tx = fx - x0, q = y0 * lw + x0, L = (bl[q] * (1 - tx) + bl[q + 1] * tx) * (1 - ty) + (bl[q + lw] * (1 - tx) + bl[q + lw + 1] * tx) * ty, l = p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28 >> 8, t = base + spread * (Math.sqrt(L / 255) - .60) + gain * (l - L) / (L + 46) * .62; const u = x * ca + y * sa, v = y * ca - x * sa, s = .5 + .25 * (Math.cos(2 * u) + Math.cos(2 * v)), e = clamp((s - t) / soft + .5, 0, 1); p[i] = R; p[i + 1] = G; p[i + 2] = B; p[i + 3] = e * al; } }
  g.putImageData(d, 0, 0); return c;
}

// the paper itself: colour, a little unevenness of the roller, creases from the pocket it came out of
let grain; const grained = () => { if (grain) return grain; grain = sheet(256, 256); const g = grain.getContext('2d'), d = g.createImageData(256, 256), r = rng(11); for (let i = 0; i < d.data.length; i += 4) { const v = r(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v < .5 ? 0 : 255; d.data[i + 3] = Math.abs(v - .5) * 22; } g.putImageData(d, 0, 0); return grain; };
export function stock(g, w, h, k, r, folds = 1) {
  const c = roll(k), q = g.createLinearGradient(0, 0, 0, h); c.forEach((x, i) => q.addColorStop(i / (c.length - 1), x)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { const x = r() * w, b = g.createLinearGradient(x - w * .2, 0, x + w * .2, 0); b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(.5, `rgba(255,255,255,${.05 + .07 * r()})`); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(0, 0, w, h); }
}
export function wear(g, w, h, r, folds = 1) {
  g.save(); g.fillStyle = g.createPattern(grained(), 'repeat'); g.fillRect(0, 0, w, h);
  const crease = (x0, y0, x1, y1) => { const nx = y1 - y0, ny = x0 - x1, l = Math.hypot(nx, ny), s = w * .03, a = g.createLinearGradient(x0 - nx / l * s, y0 - ny / l * s, x0 + nx / l * s, y0 + ny / l * s); a.addColorStop(0, 'rgba(255,255,255,0)'); a.addColorStop(.47, 'rgba(255,255,255,.20)'); a.addColorStop(.5, 'rgba(255,255,255,.55)'); a.addColorStop(.52, 'rgba(0,0,0,.16)'); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(0, 0, w, h); };
  if (folds) { crease(0, h * (.49 + .02 * r()), w, h * (.49 + .02 * r())); if (folds > 1) crease(w * (.49 + .02 * r()), 0, w * (.49 + .02 * r()), h); } g.restore();
}

const batchim = t => (t.charCodeAt(t.length - 1) - 44032) % 28 > 0;
export const wa = t => batchim(t) ? '과' : '와';

// where to look in the cut-outs: the whole of him, or from the chest up
const BUST = [90, 0, 420, 400], HALF = [0, 0, 600, 750];

// a bout. b: { id, foes:[{title, img}], place, map, day, prize, kind, trial, tabs } on a sheet of w x h; the lowest part is left for the tabs
export const TABS = .155;
export function flyer(b, w = 600) {
  const h = Math.round(w * 1.44), c = sheet(w, h), g = c.getContext('2d'), u = w / 600, r = rng(hash(b.id)), F = b.foes, last = F[F.length - 1], foot = h * (1 - TABS), m = 26 * u; stock(g, w, h, b.trial ? 'trial' : b.map, r); g.fillStyle = INK;
  const dots = (f, x, y, W, H, crop, o = {}) => {
    if (!f.img) return; const q = halftone(f.img, W, H, { cell: 4.4 * u * (o.cell || 1), crop, flip: o.flip }); g.save(); if (o.cut) { g.beginPath(); g.rect(0, 0, w, o.cut); g.clip(); }
    // he stands in front of what is printed: his shape is left open in it, with a thin margin the way scissors leave one
    if (o.front) { const s = sheet(W, H), a = s.getContext('2d'), e = 4 * u; if (o.flip) { a.translate(W, 0); a.scale(-1, 1); } for (let i = 0; i < 8; i++) a.drawImage(f.img, crop[0], crop[1], crop[2], crop[3], e * Math.cos(i * .785), e * Math.sin(i * .785), W, H); a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-in'; const k = roll(b.trial ? 'trial' : b.map), z = a.createLinearGradient(0, -y, 0, h - y); k.forEach((c_, i) => z.addColorStop(i / (k.length - 1), c_)); a.fillStyle = z; a.fillRect(0, 0, W, H); g.drawImage(s, x, y); }
    g.globalCompositeOperation = 'multiply'; g.drawImage(q, x, y); g.restore();
  };
  const band = (t, y, H, pad = .16) => { g.fillStyle = INK; g.fillRect(0, y, w, H); g.save(); g.globalCompositeOperation = 'source-over'; const q = g.createLinearGradient(0, 0, 0, h), k = roll(b.trial ? 'trial' : b.map); k.forEach((x, i) => q.addColorStop(i / (k.length - 1), x)); g.fillStyle = q; fit(g, t, m, y + H * pad, w - m * 2, H * (1 - 2 * pad)); g.restore(); g.fillStyle = INK; };
  const top = (a, z) => { line(g, a, m, 45 * u, 25 * u, 800); line(g, z, w - m, 45 * u, 25 * u, 800, 'right'); g.fillRect(m, 58 * u, w - 2 * m, 4 * u); };
  const night = b.vs || b.room !== undefined ? '오늘 밤' : `${b.day}일째 밤`;
  if (b.vs) {                      // a bout of his own making: two names, one step apart
    const A = F[0].title, Z = last.title, H = 112 * u, n = t => clamp(wide(g, t, H) * 1.12, 128 * u, w - 2 * m - 96 * u); top(night, b.place); const wa_ = n(A), wz = n(Z); fit(g, A, m, 78 * u, wa_, H); fit(g, '대', m + wa_ + 20 * u, 78 * u, 56 * u, 56 * u); fit(g, Z, w - m - wz, 206 * u, wz, H);
    dots(F[0], -44 * u, 262 * u, 390 * u, 488 * u, HALF, { flip: true, front: true, cut: 640 * u }); dots(last, 232 * u, 282 * u, 400 * u, 500 * u, HALF, { front: true, cut: 640 * u }); band(b.run ? `${Z}부터 끝까지` : b.kind === 'dagger' ? '단검 들고 한 판' : b.kind === 'knuckle' ? '너클 끼고 한 판' : '맨주먹 한 판', 612 * u, 92 * u);
  } else if (b.room !== undefined) {      // a friend is wanted: the number of the room as large as it goes, or the asking
    top(night, b.place); if (b.room) { fit(g, b.room, m, 80 * u, w - 2 * m, 172 * u); dots(last, 96 * u, 196 * u, 448 * u, 560 * u, HALF, { front: true, cut: 640 * u }); g.save(); fit(g, '방', m, 276 * u, 96 * u, 60 * u); fit(g, '번호', m, 346 * u, 118 * u, 60 * u); g.restore(); band('이 번호로 들어온다', 612 * u, 92 * u); }
    else { fit(g, '친구랑', m, 80 * u, w - 2 * m, 176 * u); dots(last, 96 * u, 176 * u, 448 * u, 560 * u, HALF, { front: true, cut: 640 * u }); fit(g, '한 판', m, 284 * u, 150 * u, 62 * u); fit(g, '붙자', m, 356 * u, 138 * u, 62 * u); band('링크 하나로 온다', 612 * u, 92 * u); }
  } else if (b.trial) {
    top(night, b.place); fit(g, '승급전', m, 80 * u, w - 2 * m, 168 * u); [1, 0, 2].map(i => [F[i], i]).forEach(([f, i]) => dots(f, (i * 176 - 6) * u, (278 + (i === 1 ? 0 : 26)) * u, 244 * u, 300 * u, [60, 0, 480, 590], { cell: .86, flip: i === 0, front: i !== 1, cut: 580 * u }));
    g.fillStyle = INK; const y = 560 * u, cw = (w - 2 * m) / 3; g.fillRect(0, y, w, 62 * u); const q = roll('trial'); g.fillStyle = q[2]; F.forEach((f, i) => { const W = Math.min(cw - 22 * u, wide(g, f.title, 36 * u)); fit(g, f.title, m + cw * i + (cw - W) / 2, y + 13 * u, W, 36 * u); }); g.fillStyle = INK; fit(g, '셋을 이기면 올라간다', m, 640 * u, w - 2 * m, 62 * u);
  } else if (F.length > 1) {
    top(night, b.place); fit(g, `${F[0].title}, ${last.title}`, m, 80 * u, w - 2 * m, 118 * u); fit(g, '둘을 연달아 이길 사람', m, 214 * u, w - 2 * m, 52 * u); dots(F[0], -34 * u, 292 * u, 380 * u, 440 * u, [40, 0, 520, 602], { flip: true, cut: 640 * u }); dots(last, 254 * u, 276 * u, 396 * u, 458 * u, [40, 0, 520, 602], { front: true, cut: 640 * u });
    band(`상금 ${b.prize}만 원`, 612 * u, 92 * u);
  } else if (b.kind === 'dagger' || b.kind === 'knuckle') {
    const knife = b.kind === 'dagger', x = 330 * u; top(night, b.place); fit(g, knife ? '단검' : '너클', m, 82 * u, x - m - 22 * u, 176 * u); fit(g, knife ? '들고 붙는 판' : '끼고 붙는 판', x, 86 * u, w - x - m, 50 * u); fit(g, last.title, x, 154 * u, w - x - m, 104 * u);
    // the thing itself, as large as the sheet lets it be, and him in front of it
    g.save(); g.fillStyle = INK; g.beginPath(); if (knife) { g.translate(26 * u, 640 * u); g.rotate(-.62); const q = (x, y) => g.lineTo(x * u, y * u); g.moveTo(0, -20 * u); q(14, -30); q(34, -28); q(44, -20); q(176, -17); q(182, -66); q(204, -66); q(208, -28); q(520, -26); g.quadraticCurveTo(610 * u, -18 * u, 668 * u, 0); g.quadraticCurveTo(610 * u, 18 * u, 520 * u, 26 * u); q(208, 28); q(204, 66); q(182, 66); q(176, 17); q(44, 20); q(34, 28); q(14, 30); q(0, 20); g.closePath(); g.fill(); g.fillStyle = roll(b.map)[2]; g.fillRect(222 * u, -2 * u, 290 * u, 4 * u); }
    else { g.translate(300 * u, 418 * u); g.rotate(-.10); const R = 78 * u, D = 134 * u, X = -1.5 * D; for (let i = 0; i < 4; i++) g.arc(X + i * D, 0, R, Math.PI + (i ? .54 : 0), i < 3 ? -.54 : 0); g.lineTo(X + 3 * D + R * .7, 96 * u); g.quadraticCurveTo(X + 3 * D, 176 * u, X + 2.4 * D, 172 * u); g.quadraticCurveTo(0, 150 * u, X + .6 * D, 172 * u); g.quadraticCurveTo(X, 176 * u, X - R * .7, 96 * u); g.closePath(); for (let i = 0; i < 4; i++) { g.moveTo(X + i * D + 47 * u, 6 * u); g.arc(X + i * D, 6 * u, 47 * u, 0, Math.PI * 2, true); } g.fill('evenodd'); } g.restore();
    dots(last, (knife ? 92 : 78) * u, 262 * u, 432 * u, 540 * u, HALF, { front: true, flip: !knife, cut: 640 * u }); band(`상금 ${b.prize}만 원`, 612 * u, 92 * u);
  } else {
    const L = Math.floor(r() * 3), t = last.title, n = [...t].length;
    if (L === 0 || n > 3) {        // the name across the whole width, him standing in it
      top(night, b.place); fit(g, t, m, 80 * u, w - 2 * m, 196 * u); dots(last, 96 * u, 168 * u, 448 * u, 560 * u, HALF, { flip: r() < .5, front: true, cut: 640 * u }); g.save(); g.translate(m, 0); fit(g, `${wa(t)} 붙을`, 0, 306 * u, 150 * u, 50 * u); fit(g, '사람 구함', 0, 368 * u, 150 * u, 50 * u); g.restore(); band(`상금 ${b.prize}만 원`, 612 * u, 92 * u);
    } else if (L === 1) {          // the name standing up along one side
      const W = 196 * u, H = (foot - 40 * u) / n; [...t].forEach((q, i) => fit(g, q, m, 24 * u + i * H, W, H - 20 * u)); dots(last, 176 * u, 150 * u, 460 * u, 575 * u, HALF, { front: true, cut: 660 * u }); const x = 250 * u, X = w - m - x; line(g, night, x, 48 * u, 25 * u); line(g, b.place, w - m, 48 * u, 25 * u, 800, 'right'); g.fillRect(x, 60 * u, X, 4 * u); fit(g, '붙을 사람 구함', x, 78 * u, X, 58 * u); g.save(); g.fillStyle = INK; g.fillRect(x - 6 * u, 622 * u, w - x + 6 * u, 88 * u); g.fillStyle = roll(b.map)[1]; fit(g, `상금 ${b.prize}만 원`, x + 10 * u, 638 * u, X - 10 * u, 56 * u); g.restore();
    } else {                       // a face as large as the sheet, everything else on top of it
      dots(last, -30 * u, 84 * u, 660 * u, 628 * u, BUST, { cell: 1.4, flip: r() < .5, cut: 560 * u }); fit(g, '사람 구함', m, 28 * u, w - 2 * m, 84 * u); band(t, 520 * u, 128 * u, .13); line(g, `${night}, ${b.place}`, m, 688 * u, 27 * u, 900); line(g, `상금 ${b.prize}만 원`, w - m, 688 * u, 27 * u, 900, 'right');
    }
  }
  // what the tabs are cut from
  if (b.tabs !== 0) strip(g, b, 0, foot, w, h - foot, u, r);
  wear(g, w, h, r, r() < .5 ? 2 : 1);
  if (b.done) stamp(g, b.done > 0 ? '이김' : '짐', w * .5, h * .46, 210 * u, r, b.done > 0 ? '#1b3fd0' : '#c4161c');
  return c;
}
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) || 1; };

function strip(g, b, x, y, w, h, u, r) {
  g.save(); g.fillStyle = INK; g.fillRect(x, y, w, 3 * u); const n = 6, W = w / n; for (let i = 0; i < n; i++) { if (i) g.fillRect(x + i * W - 1 * u, y, 2 * u, h); g.save(); g.translate(x + (i + .5) * W, y + h / 2); g.rotate(-Math.PI / 2); const t = b.fee ? `참가 ${b.fee}만` : '참가비 없음', H = 25 * u, L = Math.min(h - 26 * u, wide(g, t, H)); fit(g, t, -L / 2, -H - 3 * u, L, H); line(g, b.short || b.place, 0, 30 * u, 19 * u, 700, 'center'); g.restore(); } g.restore();
  if (b.torn) { g.save(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) if (b.torn > i) { g.beginPath(); g.moveTo(x + i * W, y + (4 + 9 * r()) * u); for (let k = 1; k <= 6; k++) g.lineTo(x + (i + k / 6) * W, y + (3 + 12 * r()) * u); g.lineTo(x + (i + 1) * W, y + h + 9); g.lineTo(x + i * W, y + h + 9); g.fill(); } g.restore(); }
}

// a rubber stamp brought down in a hurry
export function stamp(g, t, x, y, s, r, col) {
  const q = sheet(s * 1.5, s), a = q.getContext('2d'), W = q.width, H = q.height; a.strokeStyle = a.fillStyle = col; a.lineWidth = s * .055; a.strokeRect(s * .06, s * .06, W - s * .12, H - s * .12); fit(a, t, s * .17, s * .17, W - s * .34, H - s * .34); a.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { a.globalAlpha = .25 + .6 * r(); a.beginPath(); a.arc(r() * W, r() * H, s * (.002 + .012 * r() * r()), 0, 7); a.fill(); }
  g.save(); g.translate(x, y); g.rotate(-.21 + .1 * r()); g.globalAlpha = .93; g.drawImage(q, -W / 2, -H / 2); g.restore();
}

// one tab, as the button it is
export function tab(w, h, map, big, small) {
  const c = sheet(w, h), g = c.getContext('2d'), u = w / 100, k = roll(map); g.fillStyle = k[k.length - 1]; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); const H = Math.min(w * .34, 40 * u), L = Math.min(h - 20 * u, wide(g, big, H)); fit(g, big, -L / 2, -H - 2 * u, L, H); if (small) line(g, small, 0, 26 * u, 20 * u, 700, 'center'); g.restore(); g.save(); g.fillStyle = g.createPattern(grained(), 'repeat'); g.fillRect(0, 0, w, h); g.restore(); return c;
}

// a page of the day calendar that hangs in every back room
export function daypage(day, w = 600) {
  const h = Math.round(w * 1.44), c = sheet(w, h), g = c.getContext('2d'), u = w / 600, r = rng(day * 31 + 5), wd = (day + 1) % 7, col = wd === 0 ? '#d3202a' : wd === 6 ? '#1747c8' : INK; g.fillStyle = '#f8f9f7'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f7a4d'; g.fillRect(0, 0, w, 74 * u); g.fillStyle = 'rgba(255,255,255,.92)'; for (const x of [.2, .8]) { g.beginPath(); g.arc(w * x, 37 * u, 11 * u, 0, 7); g.fill(); }
  g.fillStyle = col; const s = String(day), W = Math.min(w - 90 * u, wide(g, s, 400 * u) * 1.05); fit(g, s, (w - W) / 2, 176 * u, W, 400 * u); line(g, `${'일월화수목금토'[wd]}요일`, w / 2, 138 * u, 34 * u, 900, 'center'); g.fillStyle = INK; fit(g, '자고 일어나기', 70 * u, 628 * u, w - 140 * u, 66 * u); line(g, '새 전단이 붙고 몸이 조금 낫는다', w / 2, 752 * u, 28 * u, 700, 'center'); g.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 1; i < 4; i++) g.fillRect(0, h - i * 5 * u, w, 1.2 * u); wear(g, w, h, r, 0); return c;
}

// what goes up on the wall afterwards: the last moment in dots, one word over it. The lower part is left open for figures
export function verdict(o, w = 600, flat = 0) {
  if (flat) return across(o, w, flat);
  const h = Math.round(w * 1.72), c = sheet(w, h), g = c.getContext('2d'), u = w / 600, r = rng(hash(o.word + o.line)), m = 26 * u, H = 384 * u, y = 232 * u; stock(g, w, h, o.map, r); g.fillStyle = INK;
  if (o.frame) { const f = o.frame, a = w / H, k = Math.min(f.width, f.height * a), kh = k / a, q = halftone(f, w, H, { cell: 4.2 * u, crop: [(f.width - k) / 2, (f.height - kh) * .42, k, kh], gain: 2.1 / (f.dim || 1), base: .56, spread: .95 }); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(q, 0, y); g.restore(); }
  fit(g, o.word, m, 30 * u, w - 2 * m, 184 * u); g.fillStyle = INK; g.fillRect(0, y + H, w, 74 * u); g.fillStyle = roll(o.map)[0]; const L = Math.min(w - 2 * m, wide(g, o.line, 42 * u) * 1.1); fit(g, o.line, m, y + H + 16 * u, L, 42 * u); wear(g, w, h, r, 2); return c;
}
// the same on a screen held sideways: the picture on the left, the word and the figures beside it
function across(o, w, h) {
  const c = sheet(w, h), g = c.getContext('2d'), u = h / 370, r = rng(hash(o.word + o.line)), X = w * .52, R = w * .96 - X, pw = Math.round(w * .49), ph = Math.round(h * .84); stock(g, w, h, o.map, r); g.fillStyle = INK;
  if (o.frame) { const f = o.frame, a = pw / ph, k = Math.min(f.width, f.height * a), kh = k / a, q = halftone(f, pw, ph, { cell: 3.2 * u, crop: [(f.width - k) / 2, (f.height - kh) * .5, k, kh], gain: 2.1 / (f.dim || 1), base: .56, spread: .95 }); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(q, 0, 0); g.restore(); }
  g.fillStyle = INK; fit(g, o.word, X, h * .045, Math.min(R, wide(g, o.word, h * .155) * 1.3), h * .155); g.fillRect(pw, h * .228, w - pw, h * .088); g.fillStyle = roll(o.map)[0]; fit(g, o.line, X, h * .246, Math.min(R, wide(g, o.line, h * .052) * 1.1), h * .052); wear(g, w, h, r, 1); return c;
}
