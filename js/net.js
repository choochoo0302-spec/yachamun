// A friend at the other end: the room and its number, the paper both of them look at before the bout, and the wire between them while it lasts.
import { Link, room, address } from './link.js';
import { WIRE, pack, packIn, Play, FarPad } from './wire.js';
import { KINDS } from './career.js';
import { el, middle } from './hub.js';
import { at } from './unpack.js';
import { clamp } from './math.js';
const $ = id => document.getElementById(id);
export const HOME = 'https://choochoo0302-spec.github.io/yachamun/';
// a page that may not speak to anybody (a file on a disk, a preview) says where to go instead
export const able = /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname) && typeof RTCPeerConnection === 'function';
const WAYS = Object.entries(KINDS).filter(([k]) => k !== 'dagger');
const WHY = { 'peer-unavailable': '그 번호의 방이 없다. 번호를 다시 본다', 'no-answer': '방은 있는데 연결이 안 된다. 둘 다 와이파이로 해 본다', slow: '인터넷이 느리다. 다시 해 본다', network: '인터넷이 끊겼다. 다시 해 본다', 'server-error': '지금은 연결해 주는 곳이 쉰다. 조금 뒤에 다시 해 본다', full: '그 방에는 벌써 다른 사람이 있다', old: '한쪽 게임이 옛날 것이다. 둘 다 새로고침한다' };

export class Net {
  // h: { hub, order, me, maps, foe(k), now(), saved, keep(v), meet(cfg), lost(why), quiet(b), away(b), heard(e), tick(), note(t) }
  constructor(h) {
    const s = h.saved || {}; this.h = h; this.st = 'off'; this.say = ''; this.mine = { nick: (s.nick || '').slice(0, 8), man: s.man === h.me || h.order.includes(s.man) ? s.man : h.me }; this.yours = null; this.cfg = { kind: WAYS.some(([k]) => k === s.kind) ? s.kind : 'fist', map: h.maps[s.map] ? s.map : h.now() }; this.role = null;
  }
  keep() { this.h.keep({ nick: this.mine.nick, man: this.mine.man, kind: this.cfg.kind, map: this.cfg.map }); }
  get on() { return this.st === 'in' || this.st === 'bout'; }
  name(who, k) { return who && who.nick || (k === this.h.me ? who === this.mine ? '나' : '친구' : this.h.foe(k).title); }
  to(st, say = '') { this.st = st; this.say = say; this.lamp(st === 'open' || st === 'in' || st === 'bout' || st === 'joining'); this.draw(); }
  // while somebody is awaited the screen stays on
  async lamp(on) { try { if (on && !this.lit && navigator.wakeLock && !document.hidden) { this.lit = true; this.wl = await navigator.wakeLock.request('screen'); this.wl.addEventListener('release', () => { this.lit = false; }); if (!this.want_) this.wl.release(); } this.want_ = on; if (!on && this.wl) { this.wl.release(); this.wl = null; } } catch { this.lit = false; } }

  // ---- the room
  wire() {
    const L = this.link = new Link({
      code: c => { if (this.link !== L) return; this.code = c; this.to('open'); }, open: () => { this.yours = null; L.say({ k: 'hi', v: WIRE, ...this.mine }); if (this.role === 'host') L.say({ k: 'cfg', ...this.cfg }); }, say: o => { if (this.link === L) this.hear(o); }, quiet: b => { if (b && this.far) this.far.rest(); this.h.quiet(b); },
      fast: b => { const t = new Uint8Array(b)[0]; if (t === 1 && this.play) this.play.take(b, performance.now()); else if (t === 2 && this.far) this.far.take(b); },
      lost: why => { if (this.link !== L) return; const was = this.st; this.yours = null; this.stop(); if (this.role === 'host') { this.to('open', '친구가 나갔다. 방은 그대로 있다'); } else { this.drop(); this.to('off', '연결이 끊겼다'); } if (was === 'bout') this.h.lost(why); },
    }); return L;
  }
  async make() { this.role = 'host'; const L = this.wire(); this.to('making', '방을 만드는 중'); try { await L.host(); } catch (e) { if (this.link !== L) return; this.drop(); this.to('off', WHY[e.message] || WHY.network); } }
  async enter(code) { if (this.link) this.drop(); this.role = 'guest'; this.code = code; const L = this.wire(); this.to('joining', `${code}번 방에 들어가는 중`); const t0 = Date.now();
    // whoever sent the link is often still in the app he sent it with, and his room is asleep: knock again until he is back
    for (;;) { try { await L.join(code); return; } catch (e) { if (this.link !== L) return; if ((e.message === 'peer-unavailable' || e.message === 'no-answer') && Date.now() - t0 < 120000) { this.to('joining', `${code}번 방이 아직 안 보인다. 방장이 게임 화면에 있어야 한다`); await new Promise(r => setTimeout(r, 2500)); if (this.link !== L) return; continue; } this.drop(); this.to('off', WHY[e.message] || WHY['no-answer']); return; } }
  }
  drop() { const L = this.link; this.link = null; this.stop(); this.yours = null; if (L) L.close(); if (room()) history.replaceState(null, '', location.pathname + location.search); }
  leave() { if (this.link) this.link.say({ k: 'bye' }); const L = this.link; this.link = null; this.stop(); this.yours = null; if (L) setTimeout(() => L.close(), 120); if (room()) history.replaceState(null, '', location.pathname + location.search); this.to('off'); }

  hear(o) {
    const h = this.h; switch (o.k) {
      case 'hi': if (o.v !== WIRE) { this.link.say({ k: 'old' }); this.refuse('old'); return; } this.yours = { nick: String(o.nick || '').slice(0, 8), man: o.man === h.me || h.order.includes(o.man) ? o.man : h.me }; h.tick(); this.to('in'); break;
      case 'cfg': if (this.role === 'guest') { if (KINDS[o.kind] && o.kind !== 'dagger') this.cfg.kind = o.kind; if (h.maps[o.map]) this.cfg.map = o.map; if (this.st === 'in') this.draw(); } break;
      case 'man': if (this.yours) { this.yours.nick = String(o.nick || '').slice(0, 8); if (o.man === h.me || h.order.includes(o.man)) this.yours.man = o.man; if (this.st === 'in') this.draw(); } break;
      case 'go': if (this.role === 'guest' && this.yours) this.fight(o); break;
      case 'ok': this.ready.you = true; this.check(); break;
      case 'bell': if (this.ring) { const r = this.ring; this.ring = null; r(true); } break;
      case 'e': if (this.play) this.play.tell(o.t, o.L); break;
      case 'more': h.note(`${this.name(this.yours, this.yours.man)}, 한 판 더 하자고 한다`); break;
      case 'away': h.away(!!o.on); break;
      case 'full': case 'old': this.refuse(o.k); break;
      case 'bye': { const was = this.st; this.yours = null; this.stop(); if (this.role === 'guest') { this.drop(); this.to('off', '방장이 방을 닫았다'); } else this.to('open', '친구가 나갔다. 방은 그대로 있다'); if (was === 'bout') h.lost('bye'); break; }
    }
  }
  refuse(why) { this.drop(); this.to('off', WHY[why]); }

  // ---- the bout
  go() { if (this.role !== 'host' || !this.yours) return; const o = { k: 'go', kind: this.cfg.kind, map: this.cfg.map, men: [this.mine.man, this.yours.man] }; this.link.say(o); this.fight(o); }
  more() { if (this.role === 'host') { this.go(); return true; } if (this.link) this.link.say({ k: 'more' }); return false; }
  fight(o) { this.st = 'bout'; this.ready = { me: false, you: false }; this.ring = null; this.play = this.role === 'guest' ? new Play() : null; this.far = this.role === 'host' ? new FarPad(1) : null; this.near = this.role === 'host' ? new FarPad(1) : null; this.cnt = { grab: 0, kick: 0, tap: 0 }; this.cn = {}; this.cf = {}; this.ev = []; this.hist = []; this.n = this.m = 0; this.sent = 0; this.acc = 0; this.over = false; this.h.meet(o); }
  // both have everything: only then the bell
  both() { return new Promise(ok => { this.ring = ok; this.ready.me = true; this.link && this.link.say({ k: 'ok' }); this.check(); }); }
  check() { if (this.role === 'host' && this.ready.me && this.ready.you && this.ring) { const r = this.ring; this.ring = null; this.link.say({ k: 'bell' }); r(true); } }
  stop() { if (this.ring) { const r = this.ring; this.ring = null; r(false); } this.play = this.far = this.near = null; }
  back() { if (this.st === 'bout') { this.stop(); this.to(this.yours ? 'in' : this.role === 'host' && this.link ? 'open' : 'off', this.say); } }

  // the one who works it out: what happened, and some sixty times a second how the two of them stand
  cast(k, a) { if (this.ev) this.ev.push([k, ...a]); }
  tick(now, men) {
    if (!this.link) return; if (this.ev.length) { this.link.say({ k: 'e', t: Math.round(now), L: this.ev }); this.ev = []; } const gap = this.link.relay || this.link.rtt > 260 ? 31 : 15; if (now - this.sent > gap) { this.sent = now - Math.min(8, now - this.sent - gap); this.link.dash(pack(men, now, this.n++)); }
    // his own thumbs wait a little as well, or he would always be first
    this.near.hold = Math.round(clamp((this.link.rtt + 90) * .38 / 16.7, 1, 6));
  }
  // the one who looks on and tells what his thumbs do
  pour(s) { this.hist.push(s); if (this.hist.length > 6) this.hist.shift(); this.m++; this.fresh = true; }
  flush() { if (this.fresh && this.link) { this.fresh = false; this.link.dash(packIn(this.hist, this.m)); } }

  // ---- the paper
  async share() {
    const url = address(this.code), text = `야차문에서 한 판 붙자. 방 번호 ${this.code}`; if (navigator.share && matchMedia('(pointer:coarse)').matches) try { await navigator.share({ title: '야차문', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); this.h.note('링크를 복사했다. 붙여 넣어서 보낸다'); } catch { prompt('이 주소를 보낸다', url); }
  }
  dial() { const s = $('dial'), i = $('dialno'); s.classList.add('show'); i.value = ''; i.focus(); }
  draw() {
    const T = $('tab-net'); if (!T || T.hidden) return; const h = this.h, st = this.st, S = $('netsay');
    if (!able) { $('nmine').replaceChildren(); S.replaceChildren(document.createTextNode('친구랑 붙기는 이 주소에서 된다. '), Object.assign(el('a', '', HOME.replace(/^https:\/\//, '').replace(/\/$/, '')), { href: HOME, target: '_blank', rel: 'noopener' })); T.classList.add('mute'); return; }
    if (!this.type) { this.type = true; h.letters().then(() => { this.h.hub.kept.clear(); this.draw(); }).catch(() => { }); }
    const box = $('nmine'), px = Math.round((box.offsetWidth || 240) * Math.min(2, devicePixelRatio || 1)), tabs = el('div', 'tabs'), tab = (t, u, fn, off) => { const b = el('button'); b.append(el('b', '', t)); if (u) b.append(el('span', '', u)); b.disabled = !!off; b.addEventListener('click', () => { h.tick(); fn(b); }); tabs.append(b); return b; };
    const both = st === 'in' && this.yours, host = this.role === 'host', men = both ? host ? [this.mine, this.yours] : [this.yours, this.mine] : [this.mine], M = h.maps[this.cfg.map];
    if (st === 'in' || st === 'bout') { if (host) tab('붙기', '', b => h.hub.rip(b, () => this.go())); else tab('기다려', '방장이 시작한다', () => { }, true); tab('나가기', '', () => this.leave()); }
    else if (st === 'open') { tab('부르기', '링크 보내기', () => this.share()); tab('방 닫기', '', () => this.leave()); }
    else { const busy = st === 'making' || st === 'joining'; if (busy) { tab(st === 'making' ? '만드는 중' : '가는 중', '', () => { }, true); tab('그만', '', () => this.leave()); } else { tab('방 만들기', '', () => this.make()); tab('들어가기', '방 번호로', () => this.dial()); } }
    const key = `net/${st === 'bout' ? 'in' : st}/${this.code || ''}/${men.map(m => m.man + '.' + m.nick).join('/')}/${this.cfg.kind}/${px}|${this.cfg.map}`; box.replaceChildren(); h.hub.put(box, key, px, () => h.hub.bill({ id: `n${men[0].man}${this.cfg.map}`, foes: men.map(m => m.man), foe: men[men.length - 1].man, map: this.cfg.map, kind: this.cfg.kind, prize: 0, fee: 0 }, px, both ? { names: men.map(m => this.name(m, m.man)), vs: true, torn: 6 } : { names: men.map(m => this.name(m, m.man)), room: st === 'open' ? this.code : '', torn: 6 }), true); box.append(tabs); h.hub.paint(this.cfg.map);
    S.textContent = this.say || (st === 'open' ? '링크를 보내고 이 화면으로 돌아와 기다린다' : both ? host ? '친구가 왔다. 고르고 붙는다' : '싸울 곳과 무기는 방장이 고른다' : st === 'off' ? '방을 만들고 링크를 보내면 친구가 들어온다' : '');
    const F = $('nmen'), x = F.scrollLeft, first = !F.children.length; F.replaceChildren(...[h.me, ...h.order].map(k => { const q = el('button'), i = new Image(120, 150); i.loading = 'lazy'; i.src = at(`cut_${k}.webp`); i.alt = ''; q.append(i); q.setAttribute('aria-pressed', String(k === this.mine.man)); q.setAttribute('aria-label', k === h.me ? '나' : h.foe(k).title); q.addEventListener('click', () => { h.tick(); this.mine.man = k; this.keep(); if (this.link) this.link.say({ k: 'man', ...this.mine }); this.draw(); }); return q; })); F.scrollLeft = x; if (first) { const p = F.querySelector('[aria-pressed=true]'); if (p) middle(F, p); }
    const lock = this.role === 'guest' && st !== 'off', P = $('nmaps'), y = P.scrollLeft, new_ = !P.children.length; P.replaceChildren(...Object.keys(h.maps).map(k => { const q = el('button'), i = new Image(160, 100); i.loading = 'lazy'; i.src = at(`place_${k}.webp`); i.alt = ''; q.append(i, el('span', '', h.maps[k].name)); q.setAttribute('aria-pressed', String(k === this.cfg.map)); q.disabled = lock; q.addEventListener('click', () => { h.tick(); this.cfg.map = k; this.set(); }); return q; })); P.scrollLeft = y; if (new_ || lock) { const p = P.querySelector('[aria-pressed=true]'); if (p) middle(P, p); }
    const p = el('div', 'pick'); p.setAttribute('role', 'group'); p.setAttribute('aria-label', '무기'); p.append(...WAYS.map(([k, t]) => { const q = el('button', '', t); q.setAttribute('aria-pressed', String(k === this.cfg.kind)); q.disabled = lock; q.addEventListener('click', () => { h.tick(); this.cfg.kind = k; this.set(); }); return q; })); $('nkind').replaceChildren(p);
    const n = $('nick'); if (document.activeElement !== n) n.value = this.mine.nick;
  }
  set() { this.keep(); if (this.link && this.role === 'host') this.link.say({ k: 'cfg', ...this.cfg }); this.draw(); }
  // once, when the page is there
  bind() {
    const n = $('nick'); n.addEventListener('change', () => { this.mine.nick = n.value.trim().slice(0, 8); n.value = this.mine.nick; this.keep(); if (this.link) this.link.say({ k: 'man', ...this.mine }); this.draw(); }); n.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); });
    const s = $('dial'), i = $('dialno'), shut = () => s.classList.remove('show'), try_ = () => { const c = i.value.replace(/\D/g, ''); if (c.length !== 5) { i.focus(); return; } this.h.tick(); shut(); i.blur(); this.enter(c); }; i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') try_(); if (e.key === 'Escape') shut(); }); $('dialgo').addEventListener('click', try_); $('dialno_').addEventListener('click', shut);
    addEventListener('hashchange', () => { const c = room(); if (c && c !== this.code) { this.h.hub.tab('net'); this.enter(c); } }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.hid = Date.now(); return; } if (this.st === 'open' && this.link && Date.now() - (this.hid || 0) > 3000) this.link.wake(); if (this.st !== 'off') this.lamp(true); }); addEventListener('pagehide', () => { if (this.link) this.link.say({ k: 'bye' }); });
  }
}
export { room };
