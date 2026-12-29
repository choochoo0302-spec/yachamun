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

// strangers see the name as well: one that is only there to insult is left out
const FOUL = /[씨시쉬]\s*[발팔벌]|ㅅㅂ|병\s*신|ㅂㅅ|좆|좃|존나|새끼|섀끼|ㅅㄲ|개년|썅|쌍년|창녀|보지|자지|섹스|느금|니애미|니미|엠창|애미|애비|장애인|한남|김치녀|짱깨|쪽바리|깜둥|노무현|운지|일베|fuck|shit|bitch|cunt|nigg|fag|sex|porn|nazi|hitler/i;
export const decent = n => FOUL.test(n.replace(/[^\p{L}]/gu, '')) ? '' : n;

const PHONE = matchMedia('(pointer:coarse)').matches, nap = ms => new Promise(r => setTimeout(r, ms));
export const match = () => /[#&]match\b/.test(location.hash);

export class Net {
  // h: { hub, order, me, maps, foe(k), now(), saved, keep(v), meet(cfg), lost(why), quiet(b), away(b), heard(e), tick(), note(t) }
  constructor(h) {
    const s = h.saved || {}; this.h = h; this.st = 'off'; this.say = ''; this.mine = { nick: (s.nick || '').slice(0, 8), man: s.man === h.me || h.order.includes(s.man) ? s.man : h.me }; this.yours = null; this.random = false; this.rec = { w: 0, l: 0, ...(s.rec || {}) }; this.cfg = { kind: WAYS.some(([k]) => k === s.kind) ? s.kind : 'fist', map: h.maps[s.map] ? s.map : h.now() }; this.role = null;
  }
  keep() { this.h.keep({ nick: this.mine.nick, man: this.mine.man, kind: this.cfg.kind, map: this.cfg.map, rec: this.rec }); }
  // only bouts with strangers go on the slate
  mark(won) { if (!this.random) return; this.rec[won ? 'w' : 'l']++; this.keep(); }
  get pal() { return this.random ? '상대' : '친구'; }
  get on() { return this.st === 'in' || this.st === 'bout'; }
  name(who, k) { return who && who.nick || (k === this.h.me ? who === this.mine ? '나' : this.random ? '손님' : '친구' : this.h.foe(k).title); }
  to(st, say = '') { this.st = st; this.say = say; if (st !== 'seek') this.h.seeking(false); this.lamp(st === 'seek' || st === 'found' || st === 'open' || st === 'in' || st === 'bout' || st === 'joining'); this.draw(); }
  // while somebody is awaited the screen stays on
  async lamp(on) { try { if (on && !this.lit && navigator.wakeLock && !document.hidden) { this.lit = true; this.wl = await navigator.wakeLock.request('screen'); this.wl.addEventListener('release', () => { this.lit = false; }); if (!this.want_) this.wl.release(); } this.want_ = on; if (!on && this.wl) { this.wl.release(); this.wl = null; } } catch { this.lit = false; } }

  // ---- the room
  wire() {
    const L = this.link = new Link({
      code: c => { if (this.link !== L) return; this.code = c; this.to('open'); }, open: () => { this.yours = null; L.say({ k: 'hi', v: WIRE, ...this.mine, kind: this.cfg.kind, map: this.cfg.map, pw: this.h.power() }); if (this.random) setTimeout(() => { if (this.link === L && this.st === 'seek') this.refuse('mute'); }, 6000); if (this.role === 'host' && !this.random) L.say({ k: 'cfg', ...this.cfg }); }, say: o => { if (this.link === L) this.hear(o); }, quiet: b => { if (b && this.random && this.st === 'found') { this.strayed('found'); return; } if (b && this.far) this.far.rest(); this.h.quiet(b); },
      fast: b => { const t = new Uint8Array(b)[0]; if (t === 1 && this.play) this.play.take(b, performance.now()); else if (t === 2 && this.far) this.far.take(b); },
      lost: why => { if (this.link !== L) return; const was = this.st; if (this.random) { this.strayed(was, why); return; } this.yours = null; this.stop(); if (this.role === 'host') { this.to('open', '친구가 나갔다. 방은 그대로 있다'); } else { this.drop(); this.to('off', '연결이 끊겼다'); } if (was === 'bout') this.h.lost(why); },
    }); if (this.random) L.patience = 12000; return L;
  }
  async make() { this.random = false; this.role = 'host'; const L = this.wire(); this.to('making', '방을 만드는 중'); try { await L.host(); } catch (e) { if (this.link !== L) return; this.drop(); this.to('off', WHY[e.message] || WHY.network); } }
  async enter(code) { if (this.link) this.drop(); this.random = false; this.role = 'guest'; this.code = code; const L = this.wire(); this.to('joining', `${code}번 방에 들어가는 중`); const t0 = Date.now();
    // whoever sent the link is often still in the app he sent it with, and his room is asleep: knock again until he is back
    for (;;) { try { await L.join(code); return; } catch (e) { if (this.link !== L) return; if ((e.message === 'peer-unavailable' || e.message === 'no-answer') && Date.now() - t0 < 120000) { this.to('joining', `${code}번 방이 아직 안 보인다. 방장이 게임 화면에 있어야 한다`); await new Promise(r => setTimeout(r, 2500)); if (this.link !== L) return; continue; } this.drop(); this.to('off', WHY[e.message] || WHY['no-answer']); return; } }
  }

  // ---- whoever is there. There is no list of players anywhere, only a few corners with names both devices know: he who finds one empty waits there, he who finds it taken has found his man
  async seek(since = Date.now(), lull = 0) {
    if (this.link) this.drop(); clearTimeout(this.giveup); this.yours = null; this.random = true; this.since = since; this.trouble = ''; const N = this.round = (this.round || 0) + 1, on = () => this.round === N && this.st === 'seek'; this.to('seek'); this.tick_(); clearInterval(this.clock); this.clock = setInterval(() => { if (this.st === 'seek') this.tick_(); else clearInterval(this.clock); }, 1000); if (lull) await nap(lull);
    for (let k = 0, bad = 0; on();) {
      if (document.hidden && PHONE) { await nap(400); continue; }
      const id = `yachamun-any${WIRE}-${k}`; this.role = 'host'; this.nudge = false; const L = this.wire();
      try { await L.wait(id); bad = 0; this.trouble = ''; } catch (e) {
        L.close(); if (!on()) return; if (e.message !== 'unavailable-id') { this.trouble = ++bad > 1 ? WHY[e.message] || WHY.network : ''; for (const T = Date.now() + Math.min(12000, 1500 * bad); on() && !this.nudge && Date.now() < T;) await nap(250); continue; }
        this.role = 'guest'; const M = this.wire(); try { await M.knock(id, 9000); return; } catch { M.close(); if (!on()) return; k = (k + 1) % 5; await nap(200 + 500 * Math.random()); continue; }
      }
      // the first corner is the place to stay, taken anew now and then because a line can be dead without a word. From the others he goes back to look, or two could wait next to each other for ever
      const till = Date.now() + (k ? 12000 : 45000) + 5000 * Math.random(); while (on() && !L.live && !L.cut && !this.nudge && (Date.now() < till || L.busy && Date.now() < till + 9000)) await nap(300);
      if (L.live) return; L.close(this.nudge); if (!on()) return; k = 0; await nap(150 + 250 * Math.random());
    }
  }
  tick_() { const n = Math.floor((Date.now() - this.since) / 1000); this.say = this.trouble || `상대를 찾는 중 ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}${n > 30 ? '. 아직 찾는 사람이 없다' : ''}`; const e = $('netsay'); if (e && !$('tab-net').hidden) e.textContent = this.say; this.h.seeking(true, n, this.trouble); }
  // two have met: each says yes, or it was nothing. The stronger of the two devices works it out
  met(o) {
    const L = this.link, his = +o.pw || 1, pw = this.h.power(); if (his !== pw) this.role = pw > his ? 'host' : 'guest'; setTimeout(() => L.free(), 2500); this.acc = { me: false, you: false };
    this.deal = { kind: this.cfg.kind === 'knuckle' && o.kind === 'knuckle' ? 'knuckle' : 'fist', map: Math.random() < .5 && this.h.maps[o.map] ? o.map : this.cfg.map }; this.to('found');
    this.h.found({ name: this.name(this.yours, this.yours.man), man: this.yours.man, secs: 15, yes: () => { if (this.st !== 'found' || this.acc.me) return; this.acc.me = true; this.link.say({ k: 'yes' }); clearTimeout(this.giveup); this.giveup = setTimeout(() => { if (this.st === 'found') this.strayed('found'); }, 18000); this.agreed(); }, no: () => { if (this.st === 'found' && !this.acc.me) this.leave(); } });
  }
  agreed() { if (this.role === 'host' && this.acc.me && this.acc.you && this.st === 'found') this.again(); }
  // a stranger has gone
  strayed(was, why) { if (was === 'seek') { this.seek(this.since, 300); return; } if (was === 'found') { this.h.found(null, '상대가 안 붙었다. 다시 찾는다'); this.seek(this.since, 600 + 900 * Math.random()); return; } this.drop(); this.to('off', '상대가 나갔다'); if (was === 'bout') this.h.lost(why); }
  // the link that takes whoever opens it straight into the search
  async spread() { await this.hand(`${location.origin}${location.pathname}#match`, '야차문에서 지금 붙을 사람. 들어오면 바로 잡힌다'); if (PHONE) this.h.note('이 화면을 켜 두어야 잡힌다'); }

  drop() { const L = this.link; this.link = null; this.stop(); this.yours = null; if (L) L.close(); if (room()) history.replaceState(null, '', location.pathname + location.search); }
  leave() { this.round = (this.round || 0) + 1; clearTimeout(this.giveup); this.h.found(null); if (this.link) this.link.say({ k: 'bye' }); const L = this.link; this.link = null; this.stop(); this.yours = null; if (L) setTimeout(() => L.close(), 120); if (room()) history.replaceState(null, '', location.pathname + location.search); this.to('off'); }

  hear(o) {
    const h = this.h; switch (o.k) {
      case 'hi': if (o.v !== WIRE) { this.link.say({ k: 'old' }); this.refuse('old'); return; } this.yours = { nick: String(o.nick || '').slice(0, 8), man: o.man === h.me || h.order.includes(o.man) ? o.man : h.me }; if (this.random) { this.yours.nick = decent(this.yours.nick); if (this.st === 'seek') this.met(o); return; } h.tick(); this.to('in'); break;
      case 'yes': if (this.random && this.acc) { this.acc.you = true; this.agreed(); } break;
      case 'cfg': if (this.role === 'guest' && !this.random) { if (KINDS[o.kind] && o.kind !== 'dagger') this.cfg.kind = o.kind; if (h.maps[o.map]) this.cfg.map = o.map; if (this.st === 'in') this.draw(); } break;
      case 'man': if (this.yours) { this.yours.nick = String(o.nick || '').slice(0, 8); if (this.random) this.yours.nick = decent(this.yours.nick); if (o.man === h.me || h.order.includes(o.man)) this.yours.man = o.man; if (this.st === 'in') this.draw(); } break;
      case 'go': if (this.role !== 'guest' || !this.yours || !h.maps[o.map] || !WAYS.some(([k]) => k === o.kind) || !Array.isArray(o.men) || o.men.length !== 2 || o.men.some(m => m !== h.me && !h.order.includes(m)) || this.random && !(this.st === 'found' ? this.acc.me : this.agn && this.agn.me)) break; this.fight(o); break;
      case 'ok': this.ready.you = true; this.check(); break;
      case 'bell': if (this.ring) { const r = this.ring; this.ring = null; r(true); } break;
      case 'e': if (this.play) this.play.tell(o.t, o.L); break;
      case 'more': if (this.random) { if (!this.agn) break; this.agn.you = true; if (this.role === 'host' && this.agn.me) { this.again(); break; } if (h.wants()) break; } h.note(`${this.name(this.yours, this.yours.man)}, 한 판 더 하자고 한다`); break;
      case 'away': h.away(!!o.on); break;
      case 'full': case 'old': this.refuse(o.k); break;
      case 'bye': { const was = this.st; if (this.random) { this.strayed(was, 'bye'); break; } this.yours = null; this.stop(); if (this.role === 'guest') { this.drop(); this.to('off', '방장이 방을 닫았다'); } else this.to('open', '친구가 나갔다. 방은 그대로 있다'); if (was === 'bout') h.lost('bye'); break; }
    }
  }
  refuse(why) { if (this.random) { if (this.st === 'seek') this.seek(this.since, 500 + 900 * Math.random()); return; } this.drop(); this.to('off', WHY[why]); }

  // ---- the bout
  go() { if (this.role !== 'host' || !this.yours) return; const o = { k: 'go', kind: this.cfg.kind, map: this.cfg.map, men: [this.mine.man, this.yours.man] }; this.link.say(o); this.fight(o); }
  again() { const o = { k: 'go', ...this.deal, men: [this.mine.man, this.yours.man] }; this.link.say(o); this.fight(o); }
  more() { if (this.random) { this.agn.me = true; if (this.link) this.link.say({ k: 'more' }); if (this.role === 'host' && this.agn.you) this.again(); return true; } if (this.role === 'host') { this.go(); return true; } if (this.link) this.link.say({ k: 'more' }); return false; }
  fight(o) { this.st = 'bout'; clearTimeout(this.giveup); this.h.found(null); this.agn = { me: false, you: false }; this.ready = { me: false, you: false }; this.ring = null; this.play = this.role === 'guest' ? new Play() : null; this.far = this.role === 'host' ? new FarPad(1) : null; this.near = this.role === 'host' ? new FarPad(1) : null; this.cnt = { grab: 0, kick: 0, tap: 0 }; this.cn = {}; this.cf = {}; this.ev = []; this.hist = []; this.n = this.m = 0; this.sent = 0; this.acc = 0; this.over = false; this.h.meet(o); }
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
  share() { return this.hand(address(this.code), `야차문에서 한 판 붙자. 방 번호 ${this.code}`); }
  async hand(url, text) {
    if (navigator.share && PHONE) try { await navigator.share({ title: '야차문', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); this.h.note('링크를 복사했다. 붙여 넣어서 보낸다'); } catch { prompt('이 주소를 보낸다', url); }
  }
  // the first time: what it means to be tied to a stranger's device
  ask() { if (this.h.told()) { this.seek(); return; } const s = $('stranger'); s.classList.add('show'); }
  dial() { const s = $('dial'), i = $('dialno'); s.classList.add('show'); i.value = ''; i.focus(); }
  draw() {
    const T = $('tab-net'); if (!T || T.hidden) return; const h = this.h, st = this.st, S = $('netsay');
    if (!able) { $('nmine').replaceChildren(); S.replaceChildren(document.createTextNode('사람이랑 붙기는 이 주소에서 된다. '), Object.assign(el('a', '', HOME.replace(/^https:\/\//, '').replace(/\/$/, '')), { href: HOME, target: '_blank', rel: 'noopener' })); T.classList.add('mute'); return; }
    if (!this.type) { this.type = true; h.letters().then(() => { this.h.hub.kept.clear(); this.draw(); }).catch(() => { }); }
    const box = $('nmine'), px = Math.round((box.offsetWidth || 240) * Math.min(2, devicePixelRatio || 1)), tabs = el('div', 'tabs'), tab = (t, u, fn, off) => { const b = el('button'); b.append(el('b', '', t)); if (u) b.append(el('span', '', u)); b.disabled = !!off; b.addEventListener('click', () => { h.tick(); fn(b); }); tabs.append(b); return b; };
    const both = (st === 'in' || st === 'found') && this.yours, host = this.role === 'host', men = both ? host ? [this.mine, this.yours] : [this.yours, this.mine] : [this.mine], M = h.maps[this.cfg.map];
    if (st === 'in' || st === 'bout') { if (host) tab('붙기', '', b => h.hub.rip(b, () => this.go())); else tab('기다려', '방장이 시작한다', () => { }, true); tab('나가기', '', () => this.leave()); }
    else if (st === 'open') { tab('부르기', '링크 보내기', () => this.share()); tab('방 닫기', '', () => this.leave()); }
    else if (st === 'seek' || st === 'found') { tab('몸 풀기', '컴퓨터와', () => h.warm(this.cfg.kind, this.mine.man), st === 'found'); tab('퍼뜨리기', '링크 보내기', () => this.spread()); tab('그만', '', () => this.leave()); }
    else { const busy = st === 'making' || st === 'joining'; if (busy) { tab(st === 'making' ? '만드는 중' : '가는 중', '', () => { }, true); tab('그만', '', () => this.leave()); } else { tab('상대 찾기', '아무나', () => this.ask()); tab('친구랑', '번호나 링크로', () => this.dial()); } }
    const key = `net/${st === 'bout' ? 'in' : st}${this.random ? 'r' : ''}/${this.code || ''}/${men.map(m => m.man + '.' + m.nick).join('/')}/${this.cfg.kind}/${px}|${this.cfg.map}`; box.replaceChildren(); h.hub.put(box, key, px, () => h.hub.bill({ id: `n${men[0].man}${this.cfg.map}`, foes: men.map(m => m.man), foe: men[men.length - 1].man, map: this.cfg.map, kind: this.cfg.kind, prize: 0, fee: 0 }, px, both ? { names: men.map(m => this.name(m, m.man)), vs: true, torn: 6 } : { names: men.map(m => this.name(m, m.man)), words: st === 'open' ? [this.code, '방', '번호', '이 번호로 들어온다'] : st === 'seek' ? ['찾는 중', '아무나', '나와라', '잡히면 바로 붙는다'] : ['아무나', '한 판', '붙자', '지금 있는 사람끼리'], torn: 6 }), true); box.append(tabs); h.hub.paint(this.cfg.map);
    S.textContent = this.say || (st === 'open' ? '링크를 보내고 이 화면으로 돌아와 기다린다' : both ? host ? '친구가 왔다. 고르고 붙는다' : '싸울 곳과 무기는 방장이 고른다' : st === 'off' ? this.rec.w + this.rec.l ? `온라인 ${this.rec.w}승 ${this.rec.l}패` : '지금 찾는 사람과 바로 붙거나, 친구를 부른다' : '');
    const F = $('nmen'), x = F.scrollLeft, first = !F.children.length; F.replaceChildren(...[h.me, ...h.order].map(k => { const q = el('button'), i = new Image(120, 150); i.loading = 'lazy'; i.src = at(`cut_${k}.webp`); i.alt = ''; q.append(i); q.setAttribute('aria-pressed', String(k === this.mine.man)); q.setAttribute('aria-label', k === h.me ? '나' : h.foe(k).title); q.addEventListener('click', () => { h.tick(); this.mine.man = k; this.keep(); if (this.link) this.link.say({ k: 'man', ...this.mine }); this.draw(); }); return q; })); F.scrollLeft = x; if (first) { const p = F.querySelector('[aria-pressed=true]'); if (p) middle(F, p); }
    const lock = !this.random && this.role === 'guest' && st !== 'off', P = $('nmaps'), y = P.scrollLeft, new_ = !P.children.length; P.replaceChildren(...Object.keys(h.maps).map(k => { const q = el('button'), i = new Image(160, 100); i.loading = 'lazy'; i.src = at(`place_${k}.webp`); i.alt = ''; q.append(i, el('span', '', h.maps[k].name)); q.setAttribute('aria-pressed', String(k === this.cfg.map)); q.disabled = lock; q.addEventListener('click', () => { h.tick(); this.cfg.map = k; this.set(); }); return q; })); P.scrollLeft = y; if (new_ || lock) { const p = P.querySelector('[aria-pressed=true]'); if (p) middle(P, p); }
    const p = el('div', 'pick'); p.setAttribute('role', 'group'); p.setAttribute('aria-label', '무기'); p.append(...WAYS.map(([k, t]) => { const q = el('button', '', t); q.setAttribute('aria-pressed', String(k === this.cfg.kind)); q.disabled = lock; q.addEventListener('click', () => { h.tick(); this.cfg.kind = k; this.set(); }); return q; })); $('nkind').replaceChildren(p);
    const n = $('nick'); if (document.activeElement !== n) n.value = this.mine.nick;
  }
  set() { this.keep(); if (this.link && this.role === 'host' && !this.random) this.link.say({ k: 'cfg', ...this.cfg }); this.draw(); }
  // once, when the page is there
  bind() {
    const n = $('nick'); n.addEventListener('change', () => { this.mine.nick = n.value.trim().slice(0, 8); n.value = this.mine.nick; this.keep(); if (this.link) this.link.say({ k: 'man', ...this.mine }); this.draw(); }); n.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); });
    const s = $('dial'), i = $('dialno'), shut = () => s.classList.remove('show'), try_ = () => { const c = i.value.replace(/\D/g, ''); if (c.length !== 5) { i.focus(); return; } this.h.tick(); shut(); i.blur(); this.enter(c); }; i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') try_(); if (e.key === 'Escape') shut(); }); $('dialgo').addEventListener('click', try_); $('dialno_').addEventListener('click', shut); $('dialnew').addEventListener('click', () => { this.h.tick(); shut(); this.make(); });
    { const w = $('stranger'); $('strangeryes').addEventListener('click', () => { this.h.tick(); w.classList.remove('show'); this.h.told(true); this.seek(); }); $('strangerno').addEventListener('click', () => w.classList.remove('show')); }
    addEventListener('hashchange', () => { if (match() && this.st === 'off') { this.h.hub.tab('net'); this.ask(); return; } const c = room(); if (c && c !== this.code) { this.h.hub.tab('net'); this.enter(c); } }); addEventListener('online', () => { this.nudge = true; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.hid = Date.now(); if (PHONE && this.st === 'seek' && this.link && !this.link.live) this.link.close(true); return; } if (this.st === 'open' && this.link && Date.now() - (this.hid || 0) > 3000) this.link.wake(); if (this.st === 'seek' && Date.now() - (this.hid || 0) > 20000) this.nudge = true; if (this.st !== 'off') this.lamp(true); }); addEventListener('pagehide', () => { if (this.link) this.link.say({ k: 'bye' }); });
  }
}
export { room };
