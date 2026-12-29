// What steel does to a man: the hole, the cut, the blood that goes, and what is left of him when enough of it is gone.
import { HARM, Wounds, nearOn } from './knife.js';
import { add, sub, mul, mad, norm, len, dot, mix, sat, clamp, ramp, ease } from './math.js';
const NAME = { head: '머리', neck: '목', chest: '가슴', belly: '배', pelvis: '아랫배', thigh: '허벅지', shin: '정강이', foot: '발', uarm: '위팔', farm: '팔뚝', hand: '손' };
const rnd = (a, b) => a + (b - a) * Math.random(), LR = ['L', 'R'];

export class Steel {
  // h: { fx, snd, arena, chat, view, brawl, over(f), gore(), stop(s), drag(s), buzz(ms), show(), real(), mine(f), tell(by, where, cm) }
  constructor(men, h) { this.men = men; this.h = h; this.t = 0; this.clashT = 0; this.stats = new Map(men.map(f => [f, { n: 0, deep: 0, cuts: 0 }])); for (const f of men) { f.blood = 1; f.wounds = new Wounds(f); f.faint = 0; } }

  update(dt) {
    this.t += dt; this.clashT -= dt; const h = this.h;
    for (const f of this.men) { const k = f.knife; if (!k) continue; k.after(dt); for (const e of k.events.splice(0)) this[e.kind] && this[e.kind](e); for (const p of k.pins) if (p.in && !p.said && p.t > .10 && p.v < .2) this.told(p, f); this.fly(f, k, dt); }
    this.clash();
    for (const f of this.men) { this.stoop(f, dt); this.drain(f, dt); }
  }
  // what clings to the blade goes where the blade goes
  fly(f, k, dt) {
    if (k.lost || k.wet < .02 || k.stuck) return; const fx = this.h.fx, d = k.len - Math.random() * k.wet, p = k.along(d); if (k.v > 3.2 && k.wetT < 8) fx.fling(p, k.tv, .8 * Math.exp(-k.wetT * .35), f.act);
    k.dripT = (k.dripT || 0) - dt * Math.exp(-k.wetT * .22); if (k.dripT <= 0 && k.v < 2.5 && k.wetT < 12) { k.dripT = .10 + .25 * Math.random(); const q = k.along(k.len * (k.dir()[1] < 0 ? 1 : .1 + .8 * Math.random())); fx.bead(q[0], q[1] - .008, q[2], k.tv[0] * .6, k.tv[1] * .6, k.tv[2] * .6, .0009 + .0012 * Math.random(), f.act); }
  }

  place(e) { return e.p.body.point(e.p.e, [0, 0, 0]); }
  spot(b, l) { return [l[0] + b.c[0], l[1] + b.c[1], l[2] + b.c[2]]; }
  feel(on, by, dmg, trunk) { on.pain = 1; on.sinceHit = 0; on.hits++; by.landed++; on.shock = Math.max(on.shock, trunk ? .30 : .18); }

  in(e) {
    const { on, by, p } = e, P = this.place(e), u = by.knife.dir(), n = p.body.dir(p.n, [0, 0, 0]), k = sat(e.v / 7), h = this.h, zone = p.zone, l = on.mo.dirL(u), at = this.spot(p.body, p.e);
    p.w = on.wounds.add({ part: p.part, zone, e: p.e, n: p.n, sev: .12, kind: 'stab', pin: p }); this.stats.get(by).n++; this.feel(on, by, 0, p.trunk);
    on.shud = { d: u, a: .005 + .008 * k, t: 0 }; on.act.jolt(p.part, P, u, .005 + .014 * k);
    { const skin = on.act.skin, ed = p.body.undir(by.knife.edge(), [0, 0, 0]); for (const w of [.0040, .0034]) skin.mark(skin.near(p.part, at), ed, .016, w, 1, 1); skin.burst(p.part, at, p.n, .14 + .22 * k); }
    if (h.gore()) h.fx.spray(P, add(mul(n, .8), [0, .12, 0]), .08 + .14 * k, on.act, [p.body.vx, p.body.vy, p.body.vz], null, { beads: 6 });
    h.snd.stab(.35 + .6 * k, zone === 'head' || zone === 'chest' && p.bone < 1); const mo = on.mo; mo.flinch(l[0] * -2.0 * k * (p.e[0] > 0 ? 1 : -1), (zone === 'belly' || zone === 'pelvis' ? 4 : -2.0) * k, -l[0] * 2.6 * k);
    if (zone === 'head' || zone === 'neck') mo.react('face', .8, l[0], l[2]); else if (p.trunk) mo.react(Math.abs(l[0]) > .6 ? 'rib' : 'gut', .35 + .5 * k * HARM[zone].fold, Math.abs(l[0]) > .6 ? Math.sign(l[0]) : l[0], l[2]); else if (/thigh|shin/.test(zone)) mo.react('leg', .8, l[0], l[2], p.part.slice(-1));
    if (on.hands && on.hands.grips && Math.random() < .5) on.hands.let_();
    if (h.show()) { h.view.hit(u, .24 + .40 * k, h.mine(on)); h.stop(.026 + .035 * k); h.buzz(18 + 26 * k); h.chat.react(h.mine(on) ? 'hurt' : 'stab', .3 + .5 * k); h.arena.roar(.5 + .3 * k); h.snd.roar(.3 + .35 * k); }
  }
  deep(e) {
    const { on, by, p, dd } = e, H = HARM[p.zone], cm = p.deep * 100, st = this.stats.get(by), S = p.part.slice(-1), k = dd / H.max / Math.sqrt(on.stat.tough || 1); st.deep = Math.max(st.deep, cm); if (p.w) p.w.sev = Math.max(p.w.sev, Math.min(1, cm / H.max * .95 + .10)); if (!(dd > 0)) return;
    if (cm > 3.5 && this.h.last) this.h.last({ on, by, p: this.place(e), d: by.knife.dir(), k: sat(cm / 13), zone: p.zone === 'head' || p.zone === 'neck' ? 'head' : 'body', steel: true });
    on.blood -= H.now * k; on.raw = Math.min(1.5, (on.raw || 0) + .05 * k); on.sinceHit = 0; on.pain = 1;
    if (p.trunk) { on.hurtBody = Math.min(1.5, on.hurtBody + .34 * k * (p.zone === 'chest' ? .8 : 1)); on.wind = Math.max(0, on.wind - 22 * k); if (p.zone === 'head') { on.wake -= .16 * k; on.rattled = Math.min(1.4, on.rattled + .1 * k); } }
    else if (/arm|hand/.test(p.zone)) { on.arms[S] = Math.min(1, on.arms[S] + .50 * k); if (!p.shook && cm > 3 && /farm|hand/.test(p.zone)) { p.shook = true; this.loosen(on, S, .30); } } else on.legHurt[S] = Math.min(1, on.legHurt[S] + .55 * k);
    // far enough in to feel it: he folds over it, grabs at the hand that did it
    if (!p.felt && cm > 5.5 && p.trunk) {
      p.felt = true; on.shock = Math.max(on.shock, .5 + .3 * H.fold * k); this.h.snd.groan(.85, on.rig.s > 1.07); if (H.fold > .8) { on.legs = Math.min(on.legs, .55); on.legT = Math.max(on.legT || 0, .16); } if (on.hands && on.state === 'fight') on.hands.reflex(by, p);
      if (this.h.show()) { this.h.stop(.045); this.h.drag(.40); this.h.view.hit(by.knife.dir(), .40, this.h.mine(on)); }
    }
  }
  // how deep it went, once it has stopped going in
  told(p, by) { p.said = true; const d = Math.round(p.deep * 100); if (d >= 2 && this.h.show()) this.h.tell(by, NAME[p.zone] || '몸', d); }
  through(e) { const { on, by, p } = e, u = by.knife.dir(), P = mad(this.place(e), u, p.thick + .01), b = p.body, l = b.undir(sub(P, [b.x, b.y, b.z]), [0, 0, 0]), n = b.undir(u, [0, 0, 0]); if (p.w) p.w.exit = { e: l, n }; if (this.h.gore()) this.h.fx.spray(P, add(u, [0, .1, 0]), .22, on.act, [b.vx, b.vy, b.vz]); on.act.skin.burst(p.part, add(l, b.c), n, .4); }
  free(e) {
    if (!e.p.said) this.told(e.p, e.by); const { on, by, p, u } = e, w = p.w, sev = w ? w.sev : .3, b = p.body, P = this.place(e), n = b.dir(p.n, [0, 0, 0]), big = p.zone === 'neck' ? 1 : p.trunk ? .70 : .42, h = this.h; on.wounds.gone(p);
    h.snd.pull(.35 + .6 * sev); if (h.gore()) h.fx.spray(P, add(n, [0, .10, 0]), clamp(.14 + .55 * sev * big, .12, .8), on.act, [b.vx, b.vy, b.vz], null, { beads: 10 + 26 * sev * big }); on.act.skin.burst(p.part, this.spot(b, p.e), p.n, .20 + .45 * sev); on.pain = 1;
    if (w) { w.gush = .6 + .6 * sev; w.sev = Math.min(1, w.sev + Math.min(.25, p.tear * 1.6)); const neck = p.zone === 'neck', m = neck ? 7 : p.trunk ? 3 : 2; for (let i = 1; i <= m; i++) on.wounds.jets.push({ w, t: 0, at: i * (neck ? .44 : .36) + Math.random() * .08, k: (neck ? .40 : .22) * sev * Math.exp(-i * (neck ? .16 : .55)) }); if (on.hands && p.trunk && sev > .3) on.hands.hold(w, 1.0 + 1.6 * sev); }
    if (on.state === 'fight') { on.mo.shove(-u[0] * .35 * sev, -u[2] * .35 * sev); if (p.trunk) on.mo.react('gut', .40 * sev, 0, -1); }
    if (h.show()) { h.view.hit(mul(u, -1), .15, h.mine(on)); if (sev > .4) h.arena.roar(.5); }
  }

  // the edge, drawn along him: a line that opens as it goes
  line(e) {
    const { on, c, from, to } = e, b = c.body, skin = on.act.skin, q = this.spot(b, to), k = sat((c.v - 1.2) / 6) * (.4 + .6 * c.ed); if (k < .03) return; const x = skin.near(c.part, q), wide = .0011 + .0024 * k;
    if (from) { const d = sub(to, from), L = len(d); if (L > .0015 && L < .12) { const s = skin.near(c.part, this.spot(b, from)), dl = mul(d, 1 / L), n = Math.max(1, Math.ceil(L / .010)); for (let i = 0; i < n; i++) { if (!skin.walk(s, dl, L / n, true)) break; skin.mark(s, s.v || dl, L / n * .75, wide, .95); skin.mark(s, s.v || dl, L / n * .6, wide * .45, 1, 1); } return; } }
    skin.mark(x, c.w, .008, wide, .9);
  }
  cut(e) {
    const { on, by, c } = e, b = c.body, k = sat((c.v - 1.4) / 6.5) * (.35 + .65 * c.ed) * sat(c.len / .09), h = this.h, H = HARM[c.zone], S = c.part.slice(-1); if (k < .05) return; const P = b.point(c.at, [0, 0, 0]), n = b.dir(c.n, [0, 0, 0]), d = b.dir(c.w, [0, 0, 0]), tough = Math.sqrt(on.stat.tough || 1), sev = (.10 + .36 * k) * (c.zone === 'neck' ? 1.4 : 1);
    this.stats.get(by).cuts++; this.feel(on, by, 0, false); on.wounds.add({ part: c.part, zone: c.zone, e: c.at, n: c.n, sev, kind: 'cut' }); by.knife.wet = Math.max(by.knife.wet, .05 + .06 * k); by.knife.wetT = 0; on.blood -= H.now * .45 * k / tough;
    if (/arm|hand/.test(c.zone)) { on.arms[S] = Math.min(1, on.arms[S] + .16 * k / tough); if (c.zone === 'hand') this.loosen(on, S, k); } else if (/thigh|shin/.test(c.zone)) on.legHurt[S] = Math.min(1, on.legHurt[S] + .13 * k / tough); else if (c.zone === 'head') { on.bleed = Math.min(1.5, on.bleed + .3 * k); on.raw = Math.min(1.5, (on.raw || 0) + .25 * k); } else on.hurtBody = Math.min(1.5, on.hurtBody + .05 * k);
    if (h.gore()) h.fx.spray(P, norm(add(mul(d, 1), mul(n, .5))), .10 + .40 * k, on.act, [b.vx, b.vy, b.vz], null, { beads: 8 + 22 * k, n: 1 + Math.round(k) }); on.act.skin.burst(c.part, this.spot(b, c.at), c.w, .12 + .34 * k); on.act.skin.cut(c.part, this.spot(b, c.at), .4 + .5 * k); on.act.jolt(c.part, P, d, .003 + .006 * k);
    h.snd.slash(.25 + .7 * k); const l = on.mo.dirL(d); if (c.zone === 'head') on.mo.react(Math.abs(l[0]) > .5 ? 'side' : 'face', .25 + .5 * k, l[0], l[2]); else on.mo.flinch(l[0] * 2 * k, l[2] * 2 * k, -l[0] * 2 * k);
    if (h.show()) { h.view.hit(d, .14 + .26 * k, h.mine(on)); h.stop(.010 + .022 * k); h.buzz(10 + 18 * k); h.chat.react(h.mine(on) ? 'hurt' : 'cut', .2 + .5 * k); h.arena.roar(.3 + .3 * k); }
  }
  // struck or cut across the fingers he may lose hold of it
  loosen(f, S, k) { const K = f.knife; if (!K || K.lost || K.S !== S || Math.random() > .10 + .4 * k + .35 * f.arms[S]) return; this.dropped(f); }
  dropped(f) { const K = f.knife; if (!K || K.lost) return; f.held.fall(k => this.h.snd.clack(.12 + .5 * k, true)); for (const p of K.pins) if (p.w) p.w.pin = null; K.drop(); f.hands.steel = null; if (this.h.show()) { this.h.chat.react('drop', .8); this.h.arena.roar(.8); } }

  // it lies there: whoever is empty-handed and near enough may stoop for his own
  stoop(f, dt) {
    const K = f.knife, H = f.hands, L = f.held && f.held.loose, x = H.fetch; if (!K || !K.lost || !L) { H.fetch = null; return; } const g = L.g, p = f.pos(), d = Math.hypot(g[0] - p[0], g[2] - p[2]); f.near_ = f.state === 'fight' && !H.grips && !f.heldBy && L.t > .5 && d < .95;
    if (x) { x.t += dt; x.p = g; const h = K.body, l = Math.hypot(h.x - g[0], h.y - g[1], h.z - g[2]); if (f.state !== 'fight' || d > 1.15 || x.t > 1.3 || f.sinceHit < .12 && x.t > .1) H.fetch = null; else if (l < .27 && x.t > .16 || d < .62 && x.t > .44) { H.fetch = null; f.held.join(.14); K.take(); H.steel = K; f.near_ = false; if (this.h.show()) this.h.snd.clack(.12, true); } }
  }

  // blade on blade
  clash() {
    const a = this.men[0].knife, b = this.men[1].knife; if (!a || !b || a.lost || b.lost || this.clashT > 0) return; const P = a.along(0), Q = a.tip, R = b.along(0), T = b.tip, d1 = sub(Q, P), d2 = sub(T, R); let s = .5, t = .5; for (let i = 0; i < 4; i++) { const p = mad(P, d1, s); t = clamp(dot(sub(p, R), d2) / dot(d2, d2), 0, 1); const q = mad(R, d2, t); s = clamp(dot(sub(q, P), d1) / dot(d1, d1), 0, 1); } const p = mad(P, d1, s), q = mad(R, d2, t), n = sub(p, q), l = len(n); if (l > .022) return;
    const va = a.body.velAt(p[0], p[1], p[2], [0, 0, 0]), vb = b.body.velAt(q[0], q[1], q[2], [0, 0, 0]), v = sub(va, vb), sp = len(v); if (sp < 2.2) return; this.clashT = .16; const k = sat((sp - 1.6) / 8), d = mul(v, 1 / sp), J = .5 + 1.4 * k; a.body.blow(p[0], p[1], p[2], -d[0] * J, -d[1] * J, -d[2] * J); b.body.blow(q[0], q[1], q[2], d[0] * J, d[1] * J, d[2] * J); this.h.snd.clack(.35 + .6 * k, true); this.h.fx.spark && this.h.fx.spark(p, d, k); if (this.h.show()) { this.h.view.hit(d, .10 + .14 * k, true); this.h.stop(.012 + .016 * k); this.h.buzz(10 + 12 * k); this.h.chat.react('clash', .4); }
  }

  // a heel in the belly gets a man off the blade
  boot(e) { for (const f of [e.by, e.on]) if (f.knife) for (const p of f.knife.pins) if (p.in) p.loose = .5; }

  // the slow part: he grows tired, then cold, then his knees go, and at last the lights
  drain(f, dt) {
    const h = this.h, gone = f.wounds.update(dt, { fx: h.fx, arena: h.arena, gore: h.gore() }), real = h.real(); if (f.dead) return; f.blood -= gone / Math.sqrt(f.stat.tough || 1) * (f.drain || 1); if (!real) f.blood = Math.max(f.blood, .80);
    const lost = f.lost_ = 1 - f.blood; if (f.state === 'ko') { if (real && lost > .455) h.brawl.fade(f, f.byHand ? 3 + Math.random() : 4.5 + 2.5 * Math.random()); if (real && lost > .60) { h.brawl.end(f); h.over(f); } return; } f.faint = ramp(lost, .16, .42); f.wind = Math.min(f.wind, 100 - 70 * f.faint); f.wake = Math.min(f.wake, 1 - .62 * f.faint); f.legs = Math.min(f.legs, 1 - .42 * f.faint); f.bleed = Math.max(f.bleed || 0, 0);
    if (lost > .30 && f.state === 'fight' && !(f.legT > 0) && Math.random() < dt * (.10 + 3.2 * (lost - .30))) { f.legT = .5 + .5 * Math.random(); h.snd.groan(.4, f.rig.s > 1.07); }
    if (lost > .385) { f.canRise = false; f.blood -= dt * .0075; if (f.state === 'fight') { f.topple('fold'); h.snd.groan(.6, f.rig.s > 1.07); if (h.show()) h.chat.react('down', .8); } }
    if (lost > .455 && real) { h.brawl.cold(f, 99); h.brawl.fade(f, f.byHand ? 3.5 + 1.5 * Math.random() : 5.5 + 3 * Math.random()); }      // too much of it is on the floor: he is out, and he will not come round
  }
}
export { nearOn };
