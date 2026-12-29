// A life in this trade: what is on today, what it costs, what it pays, what it leaves on the body.
import { clamp, rng, mix } from './math.js';

export const RANKS = ['뜨내기', '동네 주먹', '골목대장', '지하 단골', '이름난 꾼', '판쓸이', '문지기', '야차'];
// one rule for all of them: it is over when one of the two is dead. What changes is what they hold
export const KINDS = { fist: '맨주먹', knuckle: '너클', dagger: '단검' };
export const RULE = '한쪽이 죽을 때까지';
export const PARTS = [['head', '머리'], ['body', '몸통'], ['armL', '왼팔'], ['armR', '오른팔'], ['legL', '왼다리'], ['legR', '오른다리']];
export const UPS = { power: ['주먹', '샌드백 치기'], tough: ['맷집', '맞는 연습'], wind: ['숨', '계단 뛰기'], speed: ['손발', '줄넘기'] };
export const GEAR = {
  wrap: { name: '손 붕대', line: '이마를 쳐도 손이 덜 상한다', cost: 6 }, mouth: { name: '마우스피스', line: '턱을 맞아도 덜 흔들린다', cost: 8 }, shoes: { name: '접지 좋은 신발', line: '밀려도 덜 미끄러진다', cost: 9 }, belt: { name: '복대', line: '몸통이 덜 아프다', cost: 11 },
};
const FEE = [1, 2, 3, 4, 6, 8, 11, 15];
// a man who has died on this floor does not come back. Somebody of his own does, and he knows whom to ask for
const KIN = [['형', '동생이 여기서 죽었다. 그래서 왔다'], ['동생', '형 둘이 여기서 죽었다. 잃을 게 없다'], ['사촌', '그 집에 남은 마지막 사내다. 말이 없다'], ['친구', '초상집에서 네 이름을 듣고 왔다']];
export const word = v => v < .10 ? '멀쩡함' : v < .32 ? '욱신거림' : v < .62 ? '다침' : '심하게 다침';
export const won = n => `${n.toLocaleString('ko-KR')}만 원`;

export class Career {
  constructor(store, order, maps) { this.store = store; this.order = order; this.maps = maps; this.s = store.get('life', null) || this.birth(); if (!this.s.cards || this.s.cards.some(c => !KINDS[c.kind] || !order.includes(c.foe) || !maps.includes(c.map))) this.deal(); }
  birth() { return { v: 1, day: 1, money: 5, rank: 0, pts: 0, hurt: { head: 0, body: 0, armL: 0, armR: 0, legL: 0, legR: 0 }, up: { power: 0, tough: 0, wind: 0, speed: 0 }, mus: 0, gear: [], rec: { w: 0, l: 0 }, dead: {}, cards: null, trained: 0, seed: Math.floor(Math.random() * 1e9) }; }
  save() { this.store.set('life', this.s); }
  restart() { this.s = this.birth(); this.deal(); }
  get need() { return 4 + Math.floor(this.s.rank / 2); }
  get ready() { return this.s.pts >= this.need && this.s.rank < RANKS.length - 1; }
  get worst() { return Math.max(...Object.values(this.s.hurt)); }

  kin(k) { return Math.min(KIN.length, (this.s.dead || {})[k] || 0); }
  who(k, F) { const n = this.kin(k); return n ? { ...F, title: `${F.title} ${KIN[n - 1][0]}`, line: KIN[n - 1][1] } : F; }

  // whom a man of this standing is matched with: the first of the four or five
  get base() { return Math.round(this.s.rank * (this.order.length - 4) / 6.4); }

  // what is pinned up today
  deal() {
    const s = this.s, r = rng(s.seed + s.day * 7919 + s.rank * 131), n = this.order.length, pick = a => a[Math.floor(r() * a.length)], used = new Set(), iron = r() < .55 + .06 * s.rank ? 1 + Math.floor(r() * 3) : -1, what = s.rank > 0 && r() < .55 ? 'dagger' : 'knuckle', pair = r() < .30 + .06 * s.rank ? Math.floor(r() * 4) : -1, cards = [], base = this.base, grade = () => clamp(base + Math.floor(r() * 5) - (r() < .5 ? 1 : 0), 0, n - 1 - (s.rank < 6 ? 1 : 0));
    for (let i = 0; i < 4; i++) {
      let k = 0, t = 0; do k = grade(); while (used.has(k) && ++t < 9); used.add(k); const kind = i === iron ? what : 'fist', two = i === pair && kind === 'fist' && s.day + s.rank > 1, foes = two ? [this.order[Math.max(0, k - 1 - (r() < .4 ? 1 : 0))], this.order[k]] : [this.order[k]]; if (two && foes[0] === foes[1]) foes[0] = this.order[k + 1];
      const hard = Math.round((k - base) * .8), fee = Math.max(1, Math.round(FEE[s.rank] * (two ? 1.5 : 1)));
      cards.push({ id: `${s.day}-${i}`, kind, foes, foe: this.order[k], map: pick(this.maps), fee, prize: Math.max(fee + 2, Math.round(fee * (2.7 + .45 * Math.max(-1, hard) + (two ? .9 : 0) + (kind === 'dagger' ? 1.3 : kind === 'knuckle' ? .6 : 0) + r() * .8))), pts: two || hard >= 2 ? 2 : 1, done: 0 });
    }
    if (Math.min(...cards.map(c => c.fee)) > s.money) Object.assign(cards[0], { fee: 0, prize: 1 + Math.floor(s.rank / 2), foes: [cards[0].foe], pts: 1, free: true });
    s.cards = cards; s.trained = 0; this.save();
  }
  // three in a row, no rest in between, to go up a step
  trial() { const s = this.s, n = this.order.length, a = k => this.order[clamp(k, 0, n - 1)], last = s.rank >= 6 ? [n - 3, n - 2, n - 1] : [this.base, this.base + 2, this.base + 4]; const r = rng(s.seed + s.rank * 977); return { id: 'trial', trial: true, kind: 'fist', foes: last.map(a), foe: a(last[2]), map: this.maps[Math.floor(r() * this.maps.length)], fee: FEE[s.rank] * 2, prize: FEE[s.rank] * 12, pts: 0 }; }

  pay(c, bet) { const f = c.fee * bet; if (f > this.s.money) return false; this.s.money -= f; this.save(); return true; }
  // the bout is over: money, name, and what it did to him. killed: who did not walk away; died: he himself was carried out with a breath in him, and is on his back for days
  settle(c, bet, won_, left, killed = [], died = false) {
    const s = this.s, o = { won: won_, prize: 0, up: false, was: s.rank }; if (!s.dead) s.dead = {}; for (const k of killed) s.dead[k] = (s.dead[k] || 0) + 1; if (won_) { o.prize = c.prize * bet; s.money += o.prize; s.rec.w++; if (c.trial) { s.rank = Math.min(RANKS.length - 1, s.rank + 1); s.pts = 0; o.up = true; } else s.pts = Math.min(this.need, s.pts + c.pts); } else s.rec.l++;
    if (left) for (const k in s.hurt) s.hurt[k] = clamp(left[k], 0, 1); s.mus = Math.min(12, s.mus + (won_ ? .35 : .2)); const x = s.cards.find(q => q.id === c.id); if (x) x.done = won_ ? 1 : -1; if (died) { s.hurt.head = Math.max(.95, s.hurt.head); s.hurt.body = Math.max(.75, s.hurt.body); o.days = 3; for (let i = 1; i < o.days; i++) { s.day++; for (const k in s.hurt) s.hurt[k] = Math.max(0, s.hurt[k] - .24); } this.rest(); } else if (o.up) this.deal(); this.save(); return o;
  }
  rest() { const s = this.s; s.day++; for (const k in s.hurt) s.hurt[k] = Math.max(0, s.hurt[k] - .24); this.deal(); }
  get cure() { const s = this.s, w = Object.values(s.hurt).reduce((a, b) => a + b, 0); return w < .08 ? 0 : Math.max(1, Math.round((1 + s.rank * .8) * (1 + w * 1.6))); }
  heal() { const s = this.s, c = this.cure; if (!c || c > s.money) return false; s.money -= c; for (const k in s.hurt) s.hurt[k] = Math.max(0, s.hurt[k] - .62); this.save(); return true; }
  price(k) { return Math.round(2 + this.s.up[k] * 1.6 + this.s.rank * .5); }
  train(k) { const s = this.s, c = this.price(k); if (s.trained || s.up[k] >= 10 || c > s.money) return false; s.money -= c; s.up[k]++; s.mus = Math.min(12, s.mus + .25); s.trained = 1; this.save(); return true; }
  buy(k) { const s = this.s, g = GEAR[k]; if (s.gear.includes(k) || g.cost > s.money) return false; s.money -= g.cost; s.gear.push(k); this.save(); return true; }

  // how he goes into it
  stat() { const u = this.s.up, m = this.s.mus; return { power: .94 + .035 * u.power + .006 * m, tough: 1.02 + .045 * u.tough + .008 * m, wind: 1 + .06 * u.wind, speed: .97 + .018 * u.speed }; }
  get mass() { return 1 + .012 * this.s.mus; }
  // what training has put on him, for the eye: arms, trunk and legs
  get bulk() { const u = this.s.up, m = this.s.mus / 12; return [clamp(.55 * m + .055 * u.power, 0, 1), clamp(.45 * m + .06 * u.tough, 0, 1)]; }
  // how good the others are at this height
  edge(c) { const k = this.order.indexOf(c.foe); return mix(.74, 1.08, clamp((this.s.rank * .55 + k * 9 / (this.order.length - 1) * .45) / 8.2, 0, 1)); }
}
