// The other man's head: keeps his distance, picks combinations, reads your shoulders.
import { mix, sat, clamp } from './math.js';

// l = lead hand, r = rear hand; [hand, sideways(inward+), up, load seconds, pause after]
const BOOK = {
  jab: [['l', 0, 0, .05, .10]],
  one2: [['l', 0, 0, .04, .02], ['r', 0, 0, .16, .15]],
  double: [['l', 0, 0, .04, .02], ['l', 0, 0, .05, .02], ['r', 0, 0, .20, .2]],
  crossHook: [['r', 0, 0, .14, .02], ['l', 1, 0, .16, .2]],
  body: [['l', .8, -1, .16, .05], ['l', 1, 0, .18, .2]],
  gut: [['l', 0, 0, .04, .02], ['r', .2, -1, .22, .2]],
  upper: [['r', 0, 1, .22, .03], ['l', 1, .1, .16, .22]],
  haymaker: [['r', 1, 0, .55, .35]],
  flurry: [['l', 0, 0, .03, 0], ['r', 0, 0, .08, 0], ['l', 1, 0, .09, 0], ['r', 1, 0, .14, .25]],
};

// who stands on the other side. brain: nerve to come forward, reaction time, guard, slips, distance he likes, kicks, wind-up, rest between attacks, favourite combinations
export const FOES = {
  chuli: { taste: { 17: 0, 13: .06, 14: .20, 15: .40 }, form: [5, 1.5], title: '추리닝', line: '동네에서 제일 빠르다고 우기는 놈. 겁 없이 덤빈다', stat: { power: .78, speed: 1.02, tough: .98, wind: .90 }, brain: { nerve: .42, react: .40, guard: .22, slip: .06, gap: 1.22, kick: .06, load: 1.2, rest: [1.0, 2.1], plan: { jab: 3, one2: 3, haymaker: 2, double: 2 } } },
  rider: { taste: { 13: .10, 14: 0, 15: .20, 17: .10 }, form: [4, 2], title: '라이더', line: '오토바이 세워 두고 왔다. 길쭉한 팔을 휙휙 던진다', lead: 'R', stat: { power: .82, speed: 1.04, tough: .97, wind: .98 }, brain: { nerve: .46, react: .37, guard: .24, slip: .14, gap: 1.32, kick: .14, load: 1.15, rest: [.85, 1.8], plan: { jab: 4, one2: 3, haymaker: 2, crossHook: 2, double: 1 } } },
  dump: { taste: { 13: 0, 15: .12, 14: .35, 17: .35 }, form: [3, 2.5], title: '덤프', line: '맞으면서 밀고 들어온다. 한 방이 무겁다', stat: { power: 1.0, speed: .84, tough: 1.04, wind: .92 }, brain: { nerve: .45, react: .36, guard: .28, slip: .04, gap: 1.16, kick: .05, load: 1.25, rest: [.90, 1.95], plan: { haymaker: 5, body: 3, one2: 2, crossHook: 2, jab: 1 } } },
  marathon: { taste: { 14: 0, 17: 0, 13: .20, 15: .40 }, form: [9, 3], title: '마라톤', line: '숨이 안 찬다. 뒤로 갈수록 빨라진다', stat: { power: .80, speed: 1.08, tough: 1.00, wind: 1.6 }, brain: { nerve: .50, react: .33, guard: .30, slip: .16, gap: 1.30, kick: .12, load: 1.05, rest: [.62, 1.45], plan: { jab: 4, one2: 4, double: 3, flurry: 2, gut: 1 } } },
  bujang: { taste: { 15: 0, 13: .15, 14: .25, 17: .40 }, form: [9, 5], title: '부장님', line: '퇴근하고 바로 왔다. 맷집은 회사에서 길렀다', stat: { power: 1.06, speed: .88, tough: 1.20, wind: .95 }, brain: { nerve: .50, react: .32, guard: .40, slip: .06, gap: 1.16, kick: .04, load: 1.2, rest: [.75, 1.6], plan: { one2: 3, haymaker: 3, body: 3, upper: 3, crossHook: 2 } } },
  utong: { taste: { 14: 0, 13: .05, 17: .10, 15: .25 }, form: [5, 3], title: '웃통', line: '웃통부터 까고 시작한다. 맞을수록 신이 난다', stat: { power: .94, speed: 1.02, tough: 1.06, wind: 1.05 }, brain: { nerve: .60, react: .31, guard: .26, slip: .10, gap: 1.18, kick: .08, load: 1.15, rest: [.62, 1.4], plan: { haymaker: 3, one2: 4, crossHook: 3, flurry: 2, body: 2 } } },
  denim: { taste: { 13: 0, 14: .10, 15: .20, 17: .10 }, form: [1.5, 4], title: '청자켓', line: '몸통부터 무너뜨린다. 갈비뼈를 조심할 것', stat: { power: .94, speed: .98, tough: 1.03, wind: 1.05 }, brain: { nerve: .54, react: .30, guard: .36, slip: .12, gap: 1.18, kick: .06, load: 1.1, rest: [.66, 1.45], plan: { body: 6, gut: 4, crossHook: 3, upper: 2, one2: 1 } } },
  hopi: { taste: { 15: 0, 13: .10, 14: .20, 17: .30 }, form: [6, 4], title: '호피', line: '금목걸이는 안 푼다. 붙으면 어퍼부터 올라온다', stat: { power: 1.05, speed: .90, tough: 1.12, wind: .92 }, brain: { nerve: .50, react: .29, guard: .36, slip: .08, gap: 1.14, kick: .04, load: 1.15, rest: [.70, 1.5], plan: { upper: 5, body: 3, haymaker: 3, crossHook: 3, one2: 2 } } },
  shade: { taste: { 15: 0, 14: .15, 13: .20, 17: .30 }, form: [4, 3], title: '그림자', line: '후드를 눌러쓰고 기다린다. 빗나간 주먹에 바로 대가가 온다', stat: { power: .96, speed: 1.05, tough: 1.0, wind: 1.1 }, brain: { nerve: .34, react: .22, guard: .42, slip: .34, gap: 1.36, kick: .08, load: 1.0, rest: [.85, 1.75], plan: { crossHook: 4, one2: 3, upper: 3, jab: 2 } } },
  zero: { taste: { 14: 0, 17: .05, 13: .25, 15: .30 }, form: [7, 2], title: '제로백', line: '긴 팔로 치고 빠진다. 손이 눈보다 빠르다', lead: 'R', stat: { power: .84, speed: 1.13, tough: .98, wind: 1.1 }, brain: { nerve: .50, react: .27, guard: .34, slip: .24, gap: 1.34, kick: .10, load: 1.0, rest: [.62, 1.40], plan: { jab: 3, one2: 4, double: 3, crossHook: 2, flurry: 2, gut: 2, upper: 1 } } },
  paltosi: { taste: { 13: 0, 14: .05, 15: .15, 17: .15 }, form: [7, 3], title: '팔토시', line: '팔에 새긴 만큼 싸워 봤다. 맞고도 눈을 안 감는다', stat: { power: 1.03, speed: 1.02, tough: 1.10, wind: 1.10 }, brain: { nerve: .54, react: .26, guard: .40, slip: .16, gap: 1.22, kick: .10, load: 1.05, rest: [.60, 1.35], plan: { one2: 4, crossHook: 4, body: 3, upper: 2, double: 2, flurry: 1 } } },
  cheolgeun: { taste: { 13: 0, 15: .05, 14: .20, 17: .30 }, form: [6, 4], title: '철근', line: '공사장에서 온 거인. 지하 3층 무패', stat: { power: 1.04, speed: .93, tough: 1.16, wind: 1.05 }, brain: { nerve: .52, react: .28, guard: .38, slip: .10, gap: 1.24, kick: .12, load: 1.15, rest: [.70, 1.5], plan: { one2: 3, haymaker: 2, crossHook: 3, upper: 3, body: 3, flurry: 2, double: 2 } } },
  suit: { taste: { 14: 0, 15: .10, 13: .25, 17: .20 }, form: [9, 5], title: '수트', line: '넥타이도 안 풀고 온다. 빈틈에만 꽂는다', lead: 'R', stat: { power: .98, speed: 1.10, tough: 1.04, wind: 1.15 }, brain: { nerve: .46, react: .22, guard: .44, slip: .26, gap: 1.32, kick: .10, load: 1.0, rest: [.60, 1.35], plan: { jab: 3, one2: 4, crossHook: 3, upper: 2, double: 2, gut: 2 } } },
  dukchi: { taste: { 15: 0, 13: .20, 14: .30, 17: .20 }, form: [8, 5], title: '덩치', line: '문틀을 다 가린다. 때려도 안 밀리고, 잡히면 끝이다', stat: { power: 1.10, speed: .86, tough: 1.24, wind: .92 }, brain: { nerve: .54, react: .28, guard: .38, slip: .04, gap: 1.16, kick: .05, load: 1.2, rest: [.68, 1.45], plan: { haymaker: 4, body: 4, one2: 3, upper: 3, crossHook: 3 } } },
  yacha: { taste: { 13: 0, 14: 0, 17: .05, 15: .15 }, form: [3, 4], title: '야차', line: '이 판에 이름을 남긴 사내. 아무도 끝까지 서 있지 못했다', stat: { power: 1.04, speed: 1.10, tough: 1.16, wind: 1.25 }, brain: { nerve: .56, react: .20, guard: .46, slip: .24, gap: 1.26, kick: .16, load: 1.05, rest: [.52, 1.2], plan: { one2: 3, crossHook: 4, upper: 3, body: 3, flurry: 3, gut: 2, haymaker: 1 } } },
};

export class Brain {
  constructor(me, cfg, ease = 1) { this.me = me; this.c = cfg; this.ease = ease; this.reset(); }
  reset() { this.wait = .9; this.q = []; this.side = 0; this.sideT = 0; this.io = 0; this.gT = 0; this.lean = [0, 0]; this.lt = 0; this.seen = null; this.hold = 0; this.cool = 0; this.back = 0; }

  pick() { const p = { ...this.c.plan }, foe = this.me.foe; if (foe.mo.g > .5) { p.body = (p.body || 0) + 4; p.gut = (p.gut || 0) + 2; p.upper = (p.upper || 0) + 2; delete p.jab; } if (this.me.wind < 40) { delete p.flurry; delete p.double; }
    let s = 0; for (const k in p) s += p[k]; let r = Math.random() * s; for (const k in p) if ((r -= p[k]) <= 0) return BOOK[k]; return BOOK.jab; }

  update(dt) {
    const me = this.me, foe = me.foe, c = this.c, mo = me.mo;
    if (!me.up) { this.q = []; this.hold = 0; me.walk(0, 0); if (me.floored) me.struggle += dt / clamp(1.0 + me.downs * .55 + (1 - me.hp / 100) * 1.3, 1.2, 4); return; }
    const p = me.pos(), q = foe.pos(), dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, s = (me.rig.s + foe.rig.s) / 2, gap = d / s;
    this.wait -= dt; this.gT -= dt; this.cool -= dt; this.back -= dt; this.sideT -= dt; this.lt -= dt;
    this.rhythm(dt);

    // --- reading the shoulders
    const k = foe.mo.strike, danger = foe.up && gap < 1.5 && ((k && (k.state === 'go' || (k.state === 'load' && k.charge > .12))) || foe.mo.kick);
    if (danger && this.seen !== (k || foe.mo.kick)) {
      this.seen = k || foe.mo.kick; const r = Math.random(), wit = c.guard * (1 - .6 * mo.daze) * this.ease * (mo.strike ? .35 : 1), t = c.react * (.7 + .6 * Math.random());
      if (r < wit) this.todo = { t, act: 'guard' }; else if (r < wit + c.slip * (1 - mo.daze)) this.todo = { t: t * .8, act: Math.random() < .6 ? 'slip' : 'duck' }; else if (r < wit + c.slip + .10) this.todo = { t, act: 'back' };
    }
    if (this.todo && (this.todo.t -= dt) <= 0) {
      const a = this.todo.act; this.todo = null;
      if (a === 'guard') this.gT = .35 + Math.random() * .4; else if (a === 'back') this.back = .35; else { this.lt = .32; this.lean = a === 'duck' ? [0, .9] : [Math.random() < .5 ? 1 : -1, .1]; if (Math.random() < c.nerve) this.wait = Math.min(this.wait, .28); }
    }
    const hurt = mo.daze > .4, cover = this.gT > 0 || (hurt && !this.q.length);
    me.guard(cover && !this.q.length); me.lean(...(this.lt > 0 ? this.lean : [0, 0]));

    // --- feet
    let want = c.gap; if (this.q.length) want = this.q[0][1] > .5 || this.q[0][2] ? .98 : 1.10; if (hurt) want = 1.75; if (this.back > 0) want = 1.6; if (!foe.up) want = 2.0; if (me.wind < 22) want = Math.max(want, 1.45);
    want += this.io; const err = gap - want; let f = clamp(err * 3.2, -1, 1); if (Math.abs(err) < .06) f = 0; let sd = this.side * (foe.up ? .42 : .25) * (this.q.length ? .2 : 1);
    if (Math.hypot(p[0], p[2]) > 3.5 && f < 0) { f *= .3; sd = this.side || 1; }          // do not back onto the ropes
    const v = f > 0 ? 1.35 : 1.15; me.walk(fx * f * v + fz * sd * .95, fz * f * v - fx * sd * .95);

    // --- hands
    const st = mo.strike;
    if (st && st.state === 'load' && this.hold > 0) {
      this.hold -= dt; const m = this.cur; me.wind_(m.fx, m.fy);
      if (this.hold <= 0) { if (gap < 1.62 || m.late) { me.fling(m.fx, m.fy); this.wait = m.rest; } else { this.hold = .05; m.late = (m.n = (m.n || 0) + 1) > 12; } }
      return;
    }
    if (!foe.up || cover) { if (!foe.up) this.q = []; return; }
    if (this.q.length && this.wait <= 0) {
      if (gap > 1.7) { this.q = []; return; }
      const m = this.q[0], S = m[0] === 'l' ? mo.lead : mo.rear, sg = S === 'L' ? 1 : -1;
      if (me.cock(S)) { this.q.shift(); const load = m[3] * c.load * (.8 + .5 * Math.random()) / Math.min(1.15, this.ease + .1); this.cur = { fx: -sg * m[1] * (.85 + .15 * Math.random()), fy: m[2], rest: m[4] }; this.hold = load + .02; if (!this.q.length) this.wait = 0; }
      return;
    }
    if (!this.q.length && this.wait <= 0 && !st && !mo.kick) {
      if (gap < 1.38 && me.wind > 14) {
        if (Math.random() < c.kick * (foe.mo.g > .5 ? 2.5 : 1) && gap > .95 && this.cool < 0) { me.kickOut(); this.cool = 3; this.wait = .8; return; }
        this.q = this.pick().map(x => x.slice()); this.rested = false;
      } else this.wait = .08;
    }
    if (!this.q.length && this.wait <= 0 && !this.rested) { this.rested = true; const [a, b] = c.rest; this.wait = mix(b, a, sat(c.nerve * .7 + (foe.mo.daze > .4 ? .6 : 0) + Math.random() * .3)) / this.ease; if (Math.random() < .3) this.back = .3; }
  }
}

// Footwork has a beat: a few steps one way, a moment on the spot, in and out again.
function rhythm() {
  if (this.sideT < 0) { const go = this.side ? Math.random() < .35 : true, near = Math.random(); this.side = go ? (near < .5 ? 1 : -1) * (.75 + .5 * Math.random()) : 0; this.sideT = go ? .35 + .65 * Math.random() : .30 + .80 * Math.random(); this.io = Math.random() < .5 ? 0 : (Math.random() - .5) * .26; }
}
Brain.prototype.rhythm = rhythm;
