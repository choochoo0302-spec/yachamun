// What a blow does. No numbers over anybody's head: a skull that is rattled, a body that hurts, breath that runs out, arms that go dead.
// The push itself comes out of the physics; this reads it and decides what it does to the man.
import { add, sub, mul, mad, norm, len, dot, mix, sat, clamp, ease, ramp, smooth, wob } from './math.js';

// how much nearer a blow to the head brings him to his end: on his feet he rides it, on the floor he cannot, and out cold nothing in him takes any of it
const END = { fight: .020, rise: .026, down: .056, ko: .090 };
const zoneOf = c => c.zone === 'head' || c.part === 'head' ? 'head' : /chest|belly|pelvis/.test(c.part) ? 'body' : /arm|hand/.test(c.part) ? 'arm' : 'leg';

export class Brawl {
  // h: { blow(ev), over(f): he is dead, cold(f): he is out, woke(f), fading(f): he will not come round, real() }
  constructor(world, men, h) { this.world = world; this.men = men; this.h = h; this.t = 0; this.done = false; world.onHit = c => this.touch(c); for (const f of men) this.fresh(f); }
  fresh(f) { f.wake = 1; f.hurtBody = 0; f.rattled = f.rattled || 0; f.bleed = 0; f.choke = 0; f.out = 0; f.lay = 0; f.nods = 0; f.nodT = -9; f.dead = false; f.brain = 0; f.inner = 0; f.air = 0; f.kos = 0; f.dying = 0; f.arms = f.arms || { L: 0, R: 0 }; f.legHurt = f.legHurt || { L: 0, R: 0 }; f.liver = 0; }

  // two men touched somewhere
  touch(c) {
    if (c.p.wood || c.q.wood) { this.world.onWood && this.world.onWood(c); return; }
    const A = c.p.body.owner.fighter, B = c.q.body.owner.fighter; if (A === B) return; const sp = -c.vn, a = this.weapon(A, c.p, sp), b = this.weapon(B, c.q, sp); if (!a && !b) return;
    const rv = [c.rvx, c.rvy, c.rvz], n = [c.nx, c.ny, c.nz], P = [c.px, c.py, c.pz];
    if (a && (!b || a.v >= b.v)) this.land(A, B, a, c.p, c.q, P, n, rv, sp); else this.land(B, A, b, c.q, c.p, P, mul(n, -1), mul(rv, -1), sp);
  }
  // is that limb striking, or just in the way?
  weapon(f, cap, sp) {
    const m = /^(hand|farm|uarm|foot|shin|head)([LR]?)$/.exec(cap.part); if (!m) return null; const S = m[2], v = sp;
    if (/hand|farm|uarm/.test(m[1])) { const H = f.hands; if (!H || H.armed(S)) return null; const h = H.h[S]; if (h.spent || !(h.live > 0) || (m[1] !== 'hand' && sp < 3.0) || m[1] === 'uarm') return null; return { S, h, v, own: m[1] }; }
    if (/foot|shin/.test(m[1])) { const g = f.ground && f.ground.kick; if (g && g.S === S && !g.hit) return sp > 1.4 ? { S, k: g, v, own: m[1], low: true } : null; const k = f.mo.kick; if (!k || k.S !== S || k.hit) return null; const e = k.m.e; return f.mo.f > e - 9 && f.mo.f < e + 6 ? { S, k, v, own: m[1] } : null; }
    return null;
  }

  land(by, on, w, mine, his, p, n, rv, sp) {
    const all = len(rv), kick = !!w.k; if ((kick ? sp : .55 * sp + .45 * all) < (kick ? 1.6 : 2.3)) return; const zone = zoneOf(his), rig = on.rig, mo = on.mo, B = by.rig.b;
    // how much of him is behind it: a straight wrist and elbow, a shoulder that comes along
    const e = mine.body, u = kick ? [0, 0, 0] : by.rig.b['farm' + w.S].dir(by.rig.rest[w.S].f, [0, 0, 0]), line = kick ? 1 : Math.abs(dot(u, n)), sh = kick ? 0 : Math.max(0, -(B.chest.vx * n[0] + B.chest.vy * n[1] + B.chest.vz * n[2])), turn = kick ? 0 : sat(Math.abs(B.chest.wy) / 7);
    const iron = !kick && !!by.iron && w.own === 'hand', v = .62 * sp + .38 * Math.min(all, 13), mass = kick ? (w.low ? 7.0 : 8.5) : (w.own === 'hand' ? 1 : .62) * (1.35 + 1.9 * line + .9 * sat(sh / 1.6) + 1.1 * turn), J = mass * v * (kick ? .95 : 1.05) * Math.sqrt(by.stat.power) * mix(1, .74, by.mo.fatigue) * (iron ? 1.10 : 1);
    if (kick) w.k.hit = w.k.t || .01; else by.hands.landed(w.S);
    const h = rig.b.head, loc = h.undir([p[0] - h.x, p[1] - h.y, p[2] - h.z], [0, 0, 0]), dir = norm(add(mul(rv, 1 / (all || 1)), mul(n, -.8))), chin = zone === 'head' && loc[1] < -.02 && loc[2] > -.01, brow = zone === 'head' && loc[1] > .045 * rig.s && loc[2] > .02; let blocked = zone === 'arm', k = J / 30;
    // --- the push
    const push = J * (zone === 'head' ? .30 : zone === 'body' ? .55 : zone === 'arm' ? .45 : .5) * (kick ? 1.55 : 1), b = his.body; b.blow(p[0], p[1], p[2], dir[0] * push, dir[1] * push * .6, dir[2] * push); { const c = rig.b.chest, g = rig.b.pelvis, q = J * (blocked ? .30 : .55) * (kick ? 1.9 : 1); c.blow(c.x, c.y + .06, c.z, dir[0] * q * .6, 0, dir[2] * q * .6); g.blow(g.x, g.y, g.z, dir[0] * q * .4, 0, dir[2] * q * .4); }
    // --- what it does
    const tough = on.stat.tough, ld = mo.dirL(dir), f = Math.min(1.25, k * 1.05) * (blocked ? .35 : 1), up = on.state === 'fight'; let dmg = 0;
    const limp = (n, x) => { rig.b[n].hurt = Math.max(rig.b[n].hurt || 0, Math.min(.97, x)); };
    if (zone === 'head') {
      const place = chin ? 1.30 : brow ? .72 : loc[2] < 0 ? 1.18 : 1.0, soft = 1 + .55 * on.rattled + .35 * on.mo.fatigue; dmg = Math.pow(k, 1.45) * place * (iron ? 1.24 : 1) * (1 + .5 * sat((this.t - 110) / 120)); const raw = dmg * .195 * soft * (up || on.state === 'rise' ? 1 : kick ? 1.9 : 1.45) / tough * (on.worn && on.worn.mouth ? (chin ? .80 : .92) : 1), loss = .34 * (1 - Math.exp(-raw / .34)); on.wake -= loss; on.rattled = Math.min(1.4, on.rattled + dmg * .085); on.shock = Math.max(on.shock, sat(loss * 1.9)); on.pain = Math.min(1, on.pain + dmg * .35); on.brain += dmg * END[on.state] * (kick && !up ? 1.15 : 1) * (iron ? .82 : 1) / tough;
      limp('head', .95 * f + .2); limp('chest', .5 * f); limp('belly', .35 * f); for (const s of ['uarmL', 'uarmR', 'farmL', 'farmR']) limp(s, .55 * f);
      mo.flinch((clamp((loc[2] * ld[0] - loc[0] * ld[2]) * 60, -7, 7) * f + ld[0] * 3 * f) * .6, (ld[2] * 7 * f + ld[1] * -5 * f) * .6, -ld[0] * 5 * f * .6); if (brow && k > .8 && !kick) by.arms[w.S] = Math.min(1, by.arms[w.S] + .10 * k * (by.worn && by.worn.wrap ? .4 : 1));
      mo.react(ld[1] > .42 ? 'up' : Math.abs(ld[0]) > .5 ? 'side' : 'face', f * .8, clamp(ld[0] + (loc[2] * ld[0] - loc[0] * ld[2]) * 4, -1, 1), ld[2]);
    } else if (zone === 'body') {
      const bl = rig.b.belly.undir([p[0] - rig.b.belly.x, p[1] - rig.b.belly.y, p[2] - rig.b.belly.z], [0, 0, 0]), liver = bl[0] < -.02 && his.part !== 'pelvis' && !kick; dmg = Math.pow(k, 1.3) * (liver ? 1.35 : 1) * (his.part === 'chest' ? .75 : 1) * (kick ? .55 : 1) * (iron ? 1.35 : 1); if (on.worn && on.worn.belt) dmg *= .78; on.wind = Math.max(0, on.wind - dmg * 13); on.hurtBody = Math.min(1.5, on.hurtBody + dmg * .20 / tough); on.inner += dmg * END[on.state] * .55 / tough; on.pain = Math.min(1, on.pain + dmg * .5); if (liver && dmg > .7) on.liver = Math.max(on.liver, .42);
      limp('belly', .6 * f); limp('chest', .45 * f); mo.flinch(ld[0] * 2 * f, 4 * f, -ld[0] * 2.5 * f); const flank = Math.abs(ld[0]) > .5; mo.react(flank ? 'rib' : 'gut', f * (liver ? 1.1 : .9) * (flank ? .85 : 1) * (kick ? .8 : 1), flank ? Math.sign(ld[0]) : ld[0], ld[2]);
    } else if (zone === 'arm') { const S = his.part.slice(-1); dmg = k * .3; on.arms[S] = Math.min(1, on.arms[S] + Math.pow(k, 1.5) * (iron ? .15 : .055) / tough); on.wind = Math.max(0, on.wind - k * 3.5); limp(his.part, .45 * k); }
    else { const S = his.part.slice(-1); dmg = k * .4; on.legHurt[S] = Math.min(1, on.legHurt[S] + k * .12 / tough); on.shock = Math.max(on.shock, (w.low ? .45 : .22) * k); if (w.low && J > 14) on.legT = Math.max(on.legT || 0, Math.min(.42, .10 + .009 * J)); limp(his.part, .7 * k);      // a heel on the shin from below takes the leg away for a moment
      mo.react('leg', f, ld[0], ld[2], S); }
    if (on.hands && on.hands.grips && J > 15 && Math.random() < sat((J - 12) / 24)) on.hands.let_();      // struck, he lets go
    if (on.state === 'down' && on.ground && !blocked) on.ground.struck(Math.min(1.4, dmg));
    if (!blocked) { on.sinceHit = 0; on.hits++; by.landed++; }
    const ev = { by, on, p, dir, n, zone, part: his.zone || his.part, dmg: dmg * 5.2, force: Math.min(12, k * 7), blocked, chin, local: zone === 'head' ? loc : null, kick, J, v, down: false, ko: false, S: w.S, iron };
    // --- does he stay on his feet?
    if (zone === 'head' && !blocked && dmg > .3 && (front(loc) || dmg > .7)) { const cut = (dmg - .30) * (brow ? 1.1 : .8) * (.6 + on.rattled) * (iron ? 1.9 : 1); if (Math.random() < cut * 1.6 || on.bleed > 0) { on.bleed = Math.min(1.5, on.bleed + cut * .5); ev.blood = true; } }
    // when his wits run out he goes down; whether the lights go out for good depends on how often that has happened, and on what hit him. He may come round and fight on
    if (on.wake <= 0 && !on.out && !up && this.t - (on.nodT ?? -9) < 3.5) { on.wake = .05; on.shock = 1; }      // he has only just blacked out and come round: for a while nothing but instinct keeps him going, and that takes no notice
    if (on.state === 'ko' && !on.dead && !blocked) { on.out += Math.min(.6, .30 * dmg); if (on.dying > 0) on.dying -= .9 * dmg; }      // as long as they keep coming he does not come round
    const last = this.h.real() && !on.dead && (on.brain >= 1 || on.inner >= 1); if (last) { ev.dead = true; ev.ko = true; ev.down = up; this.end(on, zone === 'head' && chin && Math.random() < .5 ? 'stiff' : '', dir); }
    else if (on.wake <= 0 && !on.out) {
      const n = on.nods || 0, gone = [0, .28, .60, .88, 1][Math.min(4, n)] + [.08, .22, .30, .30, 0][Math.min(4, n)] * sat((dmg - 1.3) / 1.2) - (on.heart || 0) * .10; if (Math.random() < gone) { this.knock(on, dir, dmg, chin, ld); ev.ko = true; ev.down = up; }
      else { on.nods = n + 1; on.nodT = this.t; on.wake = .16 + .06 * Math.random(); on.rattled = Math.min(1.4, on.rattled + .10); if (up || on.state === 'rise') on.topple(chin ? 'fold' : Math.abs(ld[0]) > .5 && Math.random() < .5 ? 'spin' : '', dir); else on.shock = 1; ev.down = up; ev.floored = true; }
    }
    // beaten down again while he was getting up
    else if (on.state === 'rise' && !blocked && J > (zone === 'head' ? 13 : 18) * (1 + .45 * on.ground.agains)) { on.ground.agains++; on.topple('', dir); ev.again = true; }      // each time it takes more, or he would never see the end of it
    else if (up && !blocked && zone === 'head' && (dmg > 1.25 || dmg > .75 && on.wake < .38)) { this.buckle(on, dir, dmg); ev.down = true; }
    this.h.blow(ev); if (last) this.h.over(on); else if (ev.ko) this.h.cold && this.h.cold(on); return ev;
  }

  // the lights go out. How he falls comes from how he was hit: stiff, folding, or turned about
  knock(on, dir, dmg, chin, ld) { on.out = 3.5 + 5 * sat(dmg - .6) + 2 * on.rattled; on.wake = 0; on.kos++; on.brain += .08; if (!on.byHand && this.h.real() && (on.brain > .82 || on.kos > 2 + ((on.heart || 0) > .6 ? 1 : 0))) this.fade(on, 4 + 3.5 * Math.random()); const r = Math.random(), was = on.state; if (was === 'fight' || was === 'rise') on.topple(chin && r < .45 ? 'stiff' : Math.abs(ld[0]) > .5 && r < .7 ? 'spin' : r > .8 ? 'fold' : '', dir); on.state = 'ko'; on.downT = 0; }
  // out, by whatever way: he lies as he fell, and breathes
  cold(f, secs) { if (f.dead || f.state === 'ko' && f.out > 0) return; if (f.state === 'fight' || f.state === 'rise') f.topple('fold'); f.state = 'ko'; f.downT = 0; f.out = secs; f.wake = 0; f.kos++; if (f.hands && f.hands.let_) f.hands.let_(); if (this.h.real()) this.h.cold && this.h.cold(f); }
  // this time he will not come round: what breath there is left in him runs out by itself
  fade(f, secs) { if (f.dead || f.dying > 0) return; f.dying = secs; this.h.fading && this.h.fading(f); }
  // and that was the last of it
  end(f, style = '', dir = null) { if (f.dead || this.done) return; if (f.state === 'fight' || f.state === 'rise') f.topple(style, dir); if (f.state !== 'ko') f.downT = 0; f.state = 'ko'; f.dead = true; f.deadT = 0; f.out = 1e9; f.dying = 0; f.wake = 0; if (f.hands && f.hands.let_) f.hands.let_(); this.done = true; this.lost = f; }
  // his head is still there, his legs are not
  buckle(on, dir, dmg) { on.legs = 0; on.legT = .55 + .5 * sat(dmg - .8); }

  // hands on a throat. There is one rule: it is over when one of them is dead
  judge(dt) {
    for (const f of this.men) {
      const foe = f.foe, H = foe.hands; let n = 0; if (H) for (const S of ['L', 'R']) { const g = H.h[S].grip; if (g && g.neck && g.t > .5) n += H.grips === 2 && H.steer[1] > .45 ? 2 : 1; } const was = f.choke; f.choke = clamp(f.choke + dt * (n ? .075 * n * (f.state === 'fight' ? 1 : 1.5) : -.30), 0, 1.02); if (n) { f.wind = Math.max(0, f.wind - dt * 9 * n); f.pain = Math.max(f.pain, .4); } f.choked = n > 0; if (f.choke >= 1 && was < 1 && !f.out) { f.brain += .14; this.cold(f, 5.5); H && H.let_(); }
      if (n && f.state === 'ko' && !f.dead && this.h.real() && (f.air += dt * .09 * n) >= 1) { this.end(f); this.h.over(f); }
    }
  }

  update(dt) {
    this.t += dt; this.judge(dt);
    for (const f of this.men) {
      if (f.dead) f.deadT += dt; else if (!this.h.real()) { f.brain = Math.min(f.brain, .4); f.inner = Math.min(f.inner, .4); f.dying = 0; }      // nobody dies of a spar behind the menu
      if (f.dead) f.wake = 0;
      else if (f.dying > 0) { f.out = Math.max(f.out, 1); if ((f.dying -= dt) <= 0) { this.end(f); this.h.over(f); } }
      else if (f.out > 0) { f.out -= dt; if (f.out <= 0 && f.state === 'ko' && f.downT < 1.2) f.out = .05; if (f.out <= 0) { f.out = 0; f.wake = Math.max(.16, .36 - .05 * f.kos); if (f.state === 'ko') { f.state = 'down'; f.downT = .2; f.still = 0; if (f.ground) f.ground.need = Math.min(f.ground.need, f.ground.t + (f.byHand ? 1.3 : 2.4)); this.h.woke && this.h.woke(f); } } }
      else f.wake = Math.min(1 - .42 * sat(f.rattled), Math.max(f.wake, 0) + dt * (f.state === 'down' ? .036 : f.sinceHit > 3 ? .018 : .008));      // a clear head comes back slowly, and quickest lying down
      f.hurtBody = Math.max(0, f.hurtBody - dt * .018); if (f.legT > 0) { f.legT -= dt; if (f.legT <= 0) f.legT = 0; } f.legs = f.legT > 0 ? .25 : Math.min(1, f.legs + dt * 2.6);
      if (f.liver > 0 && (f.liver -= dt) <= 0) { f.liver = 0; if (f.state === 'fight' && Math.random() < .35 + f.hurtBody) { f.legT = .7; f.legs = .2; f.pain = 1; } }
      const daze = ramp(1 - f.wake, .30, .92); f.mo.daze += (daze - f.mo.daze) * ease(daze > f.mo.daze ? 9 : 1.6, dt); f.bal.calm = mix(.28, .07, daze) + (f.worn && f.worn.shoes ? .03 : 0); f.bal.sharp = f.worn && f.worn.shoes ? .08 : .05; if (f.hands) for (const S of ['L', 'R']) f.hands.weak[S] = f.arms[S];
      // what his condition comes to, for the crowd, the lens and the other man's brain
      f.hp = f.state === 'ko' ? 0 : 100 * clamp(Math.min(.62 * f.wake + .38 * (1 - f.hurtBody / 1.5), 1 - (f.lost_ || 0) / .46, 1.15 - f.brain) - .1 * f.pain, .02, 1);
    }
  }
}
const front = l => l && l[2] > .02;
