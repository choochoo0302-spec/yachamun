// The room before the fight: tonight's flyers on the wall, his body, a bout of one's own, the switches. Plain DOM over the live picture.
import { RANKS, KINDS, RULE, PARTS, UPS, GEAR, word, won } from './career.js';
import { flyer, daypage, roll, sheet as blank, stock, wa } from './paper.js';
import { rng, clamp } from './math.js';
import { at } from './unpack.js';
const $ = id => document.getElementById(id);
export const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const S = (n, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const calm = matchMedia('(prefers-reduced-motion:reduce)');

// a man in outline, each part as red as it is hurt. v: {head, body, armL, armR, legL, legR} 0..1
const SHAPE = { head: 'M20 2c4.4 0 7 3.2 7 7.4 0 4.6-2.8 8.4-7 8.4s-7-3.8-7-8.4C13 5.2 15.6 2 20 2z', body: 'M12.5 20h15c2.3 0 3.8 1.5 3.8 3.6L29 45c-.2 2-1.5 3-3.3 3H14.3c-1.8 0-3.1-1-3.3-3L8.7 23.600c0-2.1 1.5-3.6 3.8-3.600z', armR: 'M7.3 21.500c-2.6 1-3.9 3-4.3 5.800L.8 45.500c-.2 1.9.8 3 2.3 3.1 1.4.1 2.4-.8 2.7-2.500L9 28z', armL: 'M32.7 21.500c2.6 1 3.9 3 4.3 5.800l2.2 18.200c.2 1.9-.8 3-2.3 3.1-1.4.1-2.4-.8-2.7-2.500L31 28z', legR: 'M11.5 49.500h7.700l-.6 27.700c-.1 1.7-1.2 2.7-2.9 2.700s-2.7-1-2.9-2.700z', legL: 'M20.8 49.500h7.700l-1.3 27.700c-.1 1.7-1.2 2.7-2.9 2.700s-2.8-1-2.9-2.700z' };
export class Doll {
  constructor(box) { const s = S('svg', { viewBox: '0 0 40 82', 'aria-hidden': 'true' }); this.p = {}; this.was = {}; for (const k in SHAPE) { const p = S('path', { d: SHAPE[k] }); s.append(p); this.p[k] = p; } box.replaceChildren(s); this.set({}); }
  set(v) { for (const k in this.p) { const x = Math.round(Math.min(1, v[k] || 0) * 20) / 20; if (this.was[k] === x) continue; this.was[k] = x; const a = [255, 255, 255], b = [255, 170, 60], c = [214, 24, 34], m = (p, q, t) => p.map((u, i) => Math.round(u + (q[i] - u) * t)); this.p[k].setAttribute('fill', `rgb(${(x < .5 ? m(a, b, x * 2) : m(b, c, x * 2 - 1)).join(',')})`); this.p[k].style.opacity = x > .92 ? .62 : 1; } }
}

// points kept the way they are kept on a wall: five strokes to a character
const FIVE = ['M3 4H21', 'M12 4V20', 'M12 12H19', 'M6.5 11V20', 'M2 20H22'];
function tally(n, all) { const out = []; for (let i = 0; i < all; i += 5) { const s = S('svg', { viewBox: '0 0 24 24' }); for (let k = 0; k < 5 && i + k < all; k++) s.append(S('path', { d: FIVE[k], stroke: i + k < n ? '#121113' : '#cdd1cf' })); out.push(s); } return out; }

export class Hub {
  // on: { order, me, foe(k), maps, img(k), tick(), rip(), page(), sheet(id), sign(card, bet), free(cfg), tab(k), beaten(kind), conf, set(k, v), again(), help() }
  constructor(life, on) {
    this.life = life; this.on = on; this.at = 'card'; this.kept = new Map(); this.side = 1;
    for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { on.tick(); this.tab(b.dataset.tab); });
    const w = $('wall'); let q = 0; w.addEventListener('scroll', () => { if (!q) q = setTimeout(() => { q = 0; this.lean(); }, 12); }, { passive: true }); w.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { w.scrollBy({ left: e.deltaY > 0 ? this.fw() : -this.fw(), behavior: 'smooth' }); e.preventDefault(); } }, { passive: false });
    for (const s of ['foes', 'maps']) $(s).addEventListener('wheel', e => { const b = $(s); if (b.scrollWidth > b.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { b.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    $('fold').addEventListener('click', () => { on.tick(); this.close(); }); addEventListener('keydown', e => { if (e.key === 'Escape' && $('bout').classList.contains('show') && !this.gone) this.close(); });
    $('nav').addEventListener('keydown', e => { const L = [...$('nav').children], i = L.indexOf(document.activeElement), d = /Right|Down/.test(e.key) ? 1 : /Left|Up/.test(e.key) ? -1 : 0; if (d && i >= 0) { const b = L[(i + d + L.length) % L.length]; b.focus(); b.click(); e.preventDefault(); } });
  }
  tab(k) {
    if (!$('tab-' + k)) k = 'card'; const was = this.at; this.at = k; for (const b of document.querySelectorAll('[data-tab]')) { const on = b.dataset.tab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    for (const t of ['card', 'self', 'free', 'net', 'set']) { const e = $('tab-' + t); e.hidden = t !== k; e.classList.toggle('in', t === k && was !== k); } document.body.dataset.tab = k; this[{ card: 'cards', self: 'self', free: 'free', net: 'net', set: 'sets' }[k]](); this.on.tab(k);
  }
  draw() { this.line(); this[{ card: 'cards', self: 'self', free: 'free', net: 'net', set: 'sets' }[this.at]](); }
  net() { this.on.net(); }

  line() {
    const s = this.life.s, n = this.life.need, top = s.rank >= RANKS.length - 1; $('rank').textContent = RANKS[s.rank]; $('purse').textContent = won(s.money); const g = $('gauge'); g.replaceChildren(...(top ? [] : tally(s.pts, n))); g.setAttribute('aria-label', top ? '가장 높은 자리' : `승급까지 ${Math.max(0, n - s.pts)}점`);
    $('togo').textContent = top ? '더 올라갈 곳이 없다' : this.life.ready ? '승급전이 붙었다' : s.cards.every(c => c.done) ? '오늘 판은 끝났다. 자고 나면 새 전단이 붙는다' : `${n - s.pts}점 더 모으면 승급전이 붙는다`;
  }

  // whose name goes on a flyer: the dead have brothers
  who(k) { return this.life.who(k, this.on.foe(k)); }
  kin(c) { return c.foes.map(k => this.life.kin(k)).join(''); }

  // ---- the wall
  fw() { const f = $('wall').firstElementChild; return f ? f.offsetWidth + 16 : 300; }
  lean() { const w = $('wall'), m = w.scrollLeft + w.clientWidth / 2; for (const f of w.children) { const d = clamp((f.offsetLeft + f.offsetWidth / 2 - m) / (f.offsetWidth || 1), -1.3, 1.3); f.style.setProperty('--d', d.toFixed(3)); f.style.setProperty('--e', Math.abs(d).toFixed(3)); } }
  async bill(c, w, o = {}) { const M = this.on.maps[c.map], foes = await Promise.all((o.men || c.foes).map(async (k, i) => ({ title: o.names ? o.names[i] : k === this.on.me ? '나' : (o.vs ? this.on.foe(k) : this.who(k)).title, img: await this.on.img(k) }))); return flyer({ id: c.id, foes, place: M.name, map: c.map, day: this.life.s.day, prize: c.prize, fee: c.fee, kind: c.kind, trial: c.trial, done: c.done, torn: c.done ? 2 + (c.id.length * 7 + c.prize) % 3 : 0, ...o }, w); }
  // the empty sheet first, the print as soon as the pictures are here
  put(box, key, w, make, first) {
    const had = this.kept.get(key); if (had) { box.append(had); return; } const c = blank(w, w * 1.44); stock(c.getContext('2d'), c.width, c.height, key.split('|')[1], rng(3)); box.append(c);
    const print = () => c.isConnected ? make().then(d => { if (this.kept.size > 14) this.kept.delete(this.kept.keys().next().value); this.kept.set(key, d); if (c.parentNode === box) c.replaceWith(d); }).catch(e => console.warn(e)) : null; if (first) print(); else this.press = (this.press || Promise.resolve()).then(print).then(() => new Promise(r => setTimeout(r, 30)));      // one sheet after the other, with room to breathe in between
  }
  cards() {
    const s = this.life.s, L = this.life.ready ? [this.life.trial(), ...s.cards] : s.cards, w = $('wall'); this.line(); if (!$('title').offsetWidth && !w.children.length) return; const px = Math.round(this.span() * Math.min(1.7, devicePixelRatio || 1));
    const F = L.map((c, i) => {
      const b = el('button', 'fly' + (c.done ? ' ripped' : '')), f = this.who(c.foe); b.style.setProperty('--a', [-1.3, .9, -.6, 1.5, -.9][i % 5]); b.disabled = !!c.done; b.setAttribute('aria-label', `${c.trial ? '승급전' : c.foes.map(k => this.who(k).title).join(', ')}, ${this.on.maps[c.map].name}, ${KINDS[c.kind]}, 상금 ${c.prize}만 원, 참가비 ${c.fee}만 원${c.done > 0 ? ', 이김' : c.done < 0 ? ', 짐' : ''}`);
      this.put(b, `${s.day}/${s.rank}/${c.id}/${c.done}/${this.kin(c)}/${px}|${c.trial ? 'trial' : c.map}`, px, () => this.bill(c, px)); b.addEventListener('click', () => { if (this.away(b)) return; this.on.tick(); this.open(c, b); }); return b;
    });
    const d = el('button', 'fly page'); d.setAttribute('aria-label', `${s.day}일째. 자고 일어나기`); d.append(daypage(s.day, px)); d.style.setProperty('--a', .4); d.addEventListener('click', () => { if (this.away(d)) return; this.sleep(d); }); w.replaceChildren(...F, d);
    const go = L.findIndex(c => !c.done), t = w.children[go < 0 ? L.length : go]; w.style.scrollSnapType = 'none'; w.scrollLeft = t.offsetLeft + t.offsetWidth / 2 - w.clientWidth / 2; w.style.scrollSnapType = ''; this.lean();
  }
  span() { const p = el('div', 'fly'); $('wall').append(p); const w = p.offsetWidth; p.remove(); return w || 280; }
  // a flyer at the side comes to the middle first
  away(b) { const w = $('wall'), d = b.offsetLeft + b.offsetWidth / 2 - w.scrollLeft - w.clientWidth / 2; if (Math.abs(d) < b.offsetWidth * .4) return false; w.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - w.clientWidth / 2, behavior: 'smooth' }); return true; }
  // the page goes, the night passes
  sleep(b) { if (this.zz) return; this.zz = true; this.on.page(); const go = () => { this.zz = false; this.life.rest(); this.cards(); if (calm.matches) return; [...$('wall').children].forEach((f, i) => f.animate([{ opacity: 0, translate: '0 -46px' }, { opacity: 1, translate: '0 0' }], { duration: 260, delay: 50 * i, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })); }; if (calm.matches) { go(); return; } b.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '10px -4px', rotate: '3deg', offset: .25 }, { translate: '60px 105vh', rotate: '32deg' }], { duration: 560, easing: 'cubic-bezier(.45,.05,.85,.6)', fill: 'forwards' }).finished.then(go, go); }

  // ---- one flyer, taken down to be read. Its tabs are the stakes; tearing one off is saying yes
  open(c, from) {
    const s = this.life.s, box = $('bout').querySelector('.open'), pic = box.querySelector('.sheetp'), T = box.querySelector('.tabs'); this.gone = false; this.on.sheet('bout'); $('title').classList.add('show'); this.paint(c.trial ? 'trial' : c.map); const px = Math.round(box.offsetWidth * Math.min(2, devicePixelRatio || 1)); pic.replaceChildren(); this.put(pic, `big/${s.day}/${s.rank}/${c.id}/${this.kin(c)}/${px}|${c.trial ? 'trial' : c.map}`, px, () => this.bill(c, px, { torn: 6 }), true);
    const most = c.fee ? Math.min(3, Math.floor(s.money / c.fee)) : 1, n = c.fee && !c.trial ? 3 : 1; T.replaceChildren(...Array.from({ length: n }, (_, i) => { const k = i + 1, b = el('button'); b.append(el('b', '', c.fee ? `${c.fee * k}만 걸기` : '붙기'), el('span', '', `이기면 ${c.prize * k}만`)); b.disabled = k > most; b.addEventListener('click', () => this.rip(b, () => this.on.sign(c, k), from)); return b; }));
    const N = $('boutnote'), f = this.who(c.foe), hurt = PARTS.filter(([k]) => s.hurt[k] >= .32).map(([, n_]) => n_), say = c.trial ? '쉬지 않고 세 명을 이기면 한 단계 올라간다.' : c.foes.length > 1 ? `${this.who(c.foes[0]).title}부터, 이기면 바로 ${f.title}.` : `${f.line}.`; N.replaceChildren(el('b', '', most < 1 ? '돈이 모자란다. 떼어 갈 수 없다.' : '한 장 떼면 붙는 거다.'), document.createTextNode(` ${say} ${RULE} 싸운다.`)); if (hurt.length) N.append(el('span', 'bad', `${hurt.join(', ')}${(hurt[hurt.length - 1].charCodeAt(hurt[hurt.length - 1].length - 1) - 44032) % 28 ? '이' : '가'} 아직 낫지 않았다. 거기부터 무너진다.`)); if (!c.trial) N.append(el('span', '', ` 승급 점수 ${c.pts}점.`));
    if (from && !calm.matches) { const a = from.getBoundingClientRect(), b = box.getBoundingClientRect(); from.style.visibility = 'hidden'; box.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); for (const e of [N, $('fold')]) e.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { duration: 380 }); this.from = from; }
    const t = T.querySelector('button:not(:disabled)'); (t || $('fold')).focus({ preventScroll: true });
  }
  close() { const f = this.from; this.from = null; const done = () => { if (f) f.style.visibility = ''; this.on.sheet('title'); this.paint(); if (f && f.isConnected) f.focus({ preventScroll: true }); }; const box = $('bout').querySelector('.open'); if (!f || calm.matches) { done(); return; } const a = f.getBoundingClientRect(), b = box.getBoundingClientRect(); box.animate([{ transform: 'none' }, { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})` }], { duration: 200, easing: 'ease-in' }).finished.then(done, done); }
  // the strip comes away in his hand, then the sheet fills the view
  rip(b, then) { if (this.gone) return; this.gone = true; this.on.rip(); b.classList.add('torn'); const box = b.closest('.open,#mine'); setTimeout(() => { if (box && !calm.matches) box.animate([{ transform: 'none' }, { transform: 'scale(5.5)' }], { duration: 380, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' }).finished.then(a => setTimeout(() => a.cancel(), 500)); setTimeout(() => { this.gone = false; if (this.from) { this.from.style.visibility = ''; this.from = null; } then(); }, calm.matches ? 0 : 230); }, calm.matches ? 60 : 420); }
  // the colours of the paper, everywhere
  paint(k = this.on.now()) { const c = roll(k), r = document.documentElement.style; r.setProperty('--c1', c[0]); r.setProperty('--c2', c[c.length - 1]); }

  // ---- his body, as an examining office would write it down
  self() {
    const L = this.life, s = L.s, C = $('chart'), y = C.scrollTop, buy = (t, off, fn, name) => { const b = el('button', 'buy', t); b.disabled = off; b.setAttribute('aria-label', name); b.addEventListener('click', () => { if (fn()) { this.on.tick(); this.line(); this.self(); this.on.body(); } }); return b; }, row = (a, b, u, extra) => { const r = el('div', 'row'), d = el('div'); d.append(el('b', '', a), el('span', '', b)); if (extra) d.append(extra); r.append(d, u); return r; }, h = (t, m) => { const e = el('h3', '', t); if (m) e.append(el('small', '', m)); return e; };
    const first = el('div', 'first'); first.append(el('b', '', `${s.rec.w}승 ${s.rec.l}패`), el('span', '', `${s.day}일째, ${(72 * L.mass).toFixed(1)}kg`)); const body = el('ul'); body.id = 'body'; body.append(...PARTS.map(([k, n]) => { const v = s.hurt[k], li = el('li', v >= .32 ? 'bad' : v >= .10 ? 'mid' : ''); li.append(el('span', '', n), el('b', '', word(v))); return li; }));
    const cure = L.cure, heal = el('button', 'slab', cure ? `치료받기 ${cure}만 원` : '치료할 곳이 없다'); heal.id = 'cure'; heal.disabled = !cure || cure > s.money; heal.addEventListener('click', () => { if (L.heal()) { this.on.tick(); this.line(); this.self(); this.on.body(); } });
    const ups = Object.keys(UPS).map(k => { const [n, how] = UPS[k], c = L.price(k), full = s.up[k] >= 10, p = el('span', 'pips'); p.append(...Array.from({ length: 10 }, (_, i) => el('i', i < s.up[k] ? 'on' : ''))); return row(n, how, buy(full ? '끝' : `${c}만`, full || !!s.trained || c > s.money, () => L.train(k), `${n} 훈련, ${c}만 원`), p); });
    const gear = Object.keys(GEAR).map(k => { const g = GEAR[k], own = s.gear.includes(k); return row(g.name, g.line, buy(own ? '있음' : `${g.cost}만`, own || g.cost > s.money, () => L.buy(k), `${g.name}, ${g.cost}만 원`)); });
    C.replaceChildren(first, body, heal, h('훈련', s.trained ? '오늘은 했다' : '하루에 하나'), ...ups, h('장비'), ...gear); C.scrollTop = y;
  }

  // ---- a bout of one's own: the flyer changes as he chooses
  free() {
    const o = this.on, f = this.f || (this.f = { foe: o.order[0], as: o.me, map: o.now(), kind: 'fist', run: false, ...o.conf.free }); if (!KINDS[f.kind]) f.kind = 'fist'; const B = o.beaten(f.kind); if (!o.maps[f.map]) f.map = o.now(); if (!o.order.includes(f.foe)) f.foe = o.order[0]; if (f.as !== o.me && !B.includes(f.as)) f.as = o.me; const keep = () => o.set('free', f), again = () => { o.tick(); keep(); this.free(); };
    const box = $('mine'), px = Math.round((box.offsetWidth || 240) * Math.min(2, devicePixelRatio || 1)), t = el('div', 'tabs'), b = el('button'); b.append(el('b', '', '붙기')); t.append(b); b.addEventListener('click', () => this.rip(b, () => o.free({ ...f }))); box.replaceChildren(); const c = { id: `f${f.foe}${f.map}`, foes: [f.foe], foe: f.foe, map: f.map, kind: f.kind, prize: 0, fee: 0 };
    this.put(box, `free/${f.as}/${f.foe}/${f.kind}/${f.run}/${px}|${f.map}`, px, () => this.bill(c, px, { men: [f.as, f.foe], vs: true, run: f.run, torn: 6 }), true); box.append(t); this.paint(f.map); box.setAttribute('role', 'group'); box.setAttribute('aria-label', `${f.as === o.me ? '나' : o.foe(f.as).title} 대 ${o.foe(f.foe).title}, ${o.maps[f.map].name}`);
    const side = this.side, who = side ? f.foe : f.as, list = side ? o.order : [o.me, ...o.order], F = $('foes'), x = F.scrollLeft; F.setAttribute('aria-label', side ? '상대' : '내가 될 사람');
    F.replaceChildren(...list.map(k => { const q = el('button'), i = new Image(120, 150), shut = !side && k !== o.me && !B.includes(k); i.loading = 'lazy'; i.src = at(`cut_${k}.webp`); i.alt = ''; q.append(i); q.setAttribute('aria-pressed', String(k === who)); q.setAttribute('aria-label', (k === o.me ? '나' : o.foe(k).title) + (shut ? ', 이겨야 고를 수 있다' : '')); q.disabled = shut; if (shut) q.style.filter = 'brightness(.35) saturate(0)'; if (side && B.includes(k)) q.append(el('i', '', '이김')); q.addEventListener('click', () => { if (side) f.foe = k; else f.as = k; again(); }); return q; })); F.scrollLeft = x; if (this.sideWas !== side) { this.sideWas = side; const p = F.querySelector('[aria-pressed=true]'); if (p) middle(F, p); }
    const M = $('maps'), y = M.scrollLeft, fresh = !M.children.length; M.replaceChildren(...Object.keys(o.maps).map(k => { const q = el('button'), i = new Image(160, 100); i.loading = 'lazy'; i.src = at(`place_${k}.webp`); i.alt = ''; q.append(i, el('span', '', o.maps[k].name)); q.setAttribute('aria-pressed', String(k === f.map)); q.addEventListener('click', () => { f.map = k; again(); }); return q; })); M.scrollLeft = y; if (fresh) { const p = M.querySelector('[aria-pressed=true]'); if (p) middle(M, p); }
    const pick = (name, L, v, fn) => { const p = el('div', 'pick'); p.setAttribute('role', 'group'); p.setAttribute('aria-label', name); p.append(...L.map(([k, t_]) => { const q = el('button', '', t_); q.setAttribute('aria-pressed', String(k === v)); q.addEventListener('click', () => { fn(k); again(); }); return q; })); return p; };
    $('modes').replaceChildren(pick('고를 쪽', [[0, '내가 될 사람'], [1, '상대']], side, k => { this.side = k; }), pick('무기', Object.entries(KINDS), f.kind, k => { f.kind = k; }), pick('길이', [[false, '한 판'], [true, '끝까지']], f.run, k => { f.run = k; }));
  }

  // ---- the switches
  sets() {
    const o = this.on, C = o.conf, F = $('sets'), row = (a, b, u) => { const r = el('div', 'row'), d = el('div'); d.append(el('b', '', a)); if (b) d.append(el('span', '', b)); r.append(d, u); return r; };
    const stick = r => { r.classList.add('sticky'); return r; };
    const slide = (k, name, lo, hi) => { const i = el('input'); i.type = 'range'; i.min = lo; i.max = hi; i.step = 1; i.value = Math.round(C[k] * 100); i.setAttribute('aria-label', name); i.addEventListener('input', () => o.set(k, i.value / 100)); i.addEventListener('change', () => o.tick()); return i; };
    const pick = (k, name, L) => { const p = el('div', 'pick'); p.setAttribute('role', 'group'); p.setAttribute('aria-label', name); p.append(...L.map(([v, t]) => { const q = el('button', '', t); q.setAttribute('aria-pressed', String(C[k] === v)); q.addEventListener('click', () => { o.set(k, v); o.tick(); for (const e of p.children) e.setAttribute('aria-pressed', String(e === q)); }); return q; })); return p; };
    const help = el('button', 'buy', '보기'); help.addEventListener('click', () => { o.tick(); o.help(); }); const anew = el('button', 'buy', '지우기'); let sure = 0; anew.addEventListener('click', () => { o.tick(); if (!sure) { sure = setTimeout(() => { sure = 0; anew.textContent = '지우기'; }, 3500); anew.textContent = '정말 지우기'; return; } clearTimeout(sure); sure = 0; this.life.restart(); this.kept.clear(); this.draw(); this.line(); });
    F.replaceChildren(el('h2', '', '설정'), ...(window.YAPP ? window.YAPP.rows(row, el, o.tick) : []), row('조작법', '', help), row('소리', '', slide('vol', '소리 크기', 0, 100)), ...(navigator.vibrate ? [row('진동', '맞고 때릴 때 손에 온다', pick('buzz', '진동', [[true, '켬'], [false, '끔']]))] : []), row('시점', '싸우다가도 눈 모양을 누르면 바뀐다', pick('first', '시점', [[false, '3인칭'], [true, '1인칭']])), row('치트', C.cheat === undefined ? '코드를 넣으면 풀린다' : '컴퓨터와 하는 맨주먹, 너클 판에서만 된다', C.cheat === undefined ? (() => { const b = el('button', 'buy', '입력'); b.addEventListener('click', () => { o.tick(); o.cheat(); }); return b; })() : pick('cheat', '치트', [['', '끔'], ['fire', '불꽃 주먹'], ['gun', '총']])), row('주먹 조작', '스틱은 튕기는 대로, 버튼은 누르는 대로 나간다', pick('punch', '주먹 조작', [['stick', '조이스틱'], ['button', '버튼']])), stick(row('스틱 감도', '높이면 조금만 움직여도 멀리 나간다', slide('sense', '스틱 감도', 60, 160))), row('화면 흔들림', '', slide('shake', '화면 흔들림', 0, 100)), row('피', '', pick('gore', '피', [[1, '그대로'], [.35, '적게'], [0, '없음']])), row('화질', '자동은 끊기면 알아서 낮춘다', pick('pix', '화질', [['auto', '자동'], ['low', '가볍게'], ['high', '선명하게']])), row('마지막 한 방 다시 보기', '', pick('replay', '다시 보기', [[true, '켬'], [false, '끔']])), row('대진 처음부터', '돈, 승급, 상처, 훈련이 모두 사라진다', anew));
  }
}

// brings one of a strip into its middle, as far as the strip goes
export function middle(strip, e) { const a = strip.getBoundingClientRect(), b = e.getBoundingClientRect(); strip.scrollLeft += b.left - a.left - (a.width - b.width) / 2; }

// the strokes of the right thumb, drawn: a pad, where it starts and which way it goes
const WAYS = [['막기', null], ['스트레이트', 'M37 40V14M37 14l-7 8M37 14l7 8'], ['훅', 'M56 40C56 18 38 14 18 24M18 24l10-1M18 24l4 9'], ['어퍼컷', 'M50 58C58 40 48 22 34 13M34 13l2 10M34 13l10 0'], ['몸통', 'M37 34V60M37 60l-7-8M37 60l7-8']];
export function moves(box) { box.replaceChildren(...WAYS.map(([t, d]) => { const w = el('div'), s = S('svg', { viewBox: '0 0 74 74', 'aria-hidden': 'true' }); s.append(S('circle', { cx: 37, cy: 37, r: 34 }), S('circle', { class: 'dot', cx: t === '훅' ? 56 : t === '어퍼컷' ? 50 : 37, cy: t === '어퍼컷' ? 58 : t === '몸통' ? 32 : t === '막기' ? 37 : 42, r: t === '막기' ? 13 : 8 })); if (d) s.append(S('path', { class: 'way', d })); w.append(s, document.createTextNode(t)); return w; })); }
