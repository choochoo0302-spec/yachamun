// A man on his own feet. The same body and the same recorded footwork as before, but nothing carries him any more except his legs:
// he can be shoved, dragged and tripped, he steps to save himself, and when he cannot he goes down and has to get up again.
import { Fighter } from './fighter.js';
import { Balance } from './balance.js';
import { Hands } from './hands.js';
import { Ground, twitch } from './ground.js';
import { SOFT, PARTS } from './rig.js';
import { add, sub, mul, mad, norm, len, dot, cross, mix, sat, clamp, ease, ramp, smooth, qmul, qinv, qrot, qx, qy, qz, qaxis, qfromto, slerp, euler, wrapA, wob, RAD } from './math.js';

const LR = ['L', 'R'], LIKE = [['chest', 1.6], ['thighL', 1], ['thighR', 1], ['shinL', .8], ['shinR', .8], ['uarmL', .4], ['uarmR', .4]].map(([n, w]) => [PARTS.indexOf(n), w]);

export class Man extends Fighter {
  constructor(o) { super(o); this.rig.drive = SOFT; this.bal = this.mo.bal = new Balance(this, o.world); this.arms_(); if (o.hands !== false) this.hands = this.mo.pole = new Hands(this); this.ground = new Ground(this); }
  // How much of what an arm does pushes back on him: all of it while it holds or leans on somebody, little while it swings free, for then his legs have braced for it
  arms_() { const b = this.rig.b, H = this.hands; for (const S of LR) { const h = H && H.h[S], k = h && (h.grip || h.spent || H.steel && H.steel.S === S && H.steel.pins.length) ? 1 : .22; for (const n of ['uarm', 'farm', 'hand']) b[n + S].rho = k; } }
  reset(x, z, yaw) { super.reset(x, z, yaw); this.lost = 0; this.wobble = 0; this.shock = 0; this.legs = 1; if (this.bal) this.bal.reset(); if (this.hands) this.hands.reset(); if (this.ground) this.ground.reset(); this.cover_ = false; this.failAt = 0; this.slow = 1; }

  // on a bad leg nobody is quick
  walk(x, z) { const l = this.mo.lame, k = 1 - .46 * Math.max(l.L, l.R); super.walk(x * k, z * k); }

  get stable() { return this.state === 'fight' && this.bal.urge < .3; }

  // a man who lies there is not kicked away but trodden on: the heel comes down on whatever part of his body is nearest
  kickOut() {
    const foe = this.foe; if (!foe || foe.state !== 'down' && foe.state !== 'ko') return super.kickOut(); if (!this.up || this.wind < 10 || this.mo.kn > .12) return false; const B = foe.rig.b, a = this.pos(); let t = null, l = 1.05 * this.rig.s;
    for (const n of ['chest', 'belly', 'pelvis', 'thighL', 'thighR']) { const d = Math.hypot(B[n].x - a[0], B[n].z - a[2]); if (d < l) { l = d; t = B[n]; } } if (!t) return false; if (!this.mo.startKick(() => [t.x, Math.max(.10, t.y), t.z])) return false; this.mo.kick.down = t; this.wind -= 9; this.fx.swing && this.fx.swing(this, null); return true;
  }

  // ------------------------------------------------------------------ per frame, before physics
  update(dt) {
    const { rig, mo, bal } = this, st = this.state, foe = this.foe;
    this.sinceHit += dt; this.pain = Math.max(0, this.pain - dt * .5); this.shock = Math.max(0, this.shock - dt * 2.6);
    for (const b of rig.list) if (b.hurt > 0) b.hurt = Math.max(0, b.hurt - dt * (b.hurt > .5 ? 3.4 : 2.2));
    mo.fatigue += (sat(1 - this.wind / 62) - mo.fatigue) * ease(2, dt); if (st === 'fight') this.wind = Math.min(100, this.wind + dt * 13 * this.stat.wind * (this.cover_ ? .6 : 1));
    { const h = this.legHurt, l = mo.lame; if (h) for (const S of LR) { const w = sat((h[S] - .10) / .55) * (.80 + .20 * this.pain); l[S] += (w - l[S]) * ease(w > l[S] ? 7 : 2, dt); } }
    if (st === 'fight' || st === 'rise') { const t = mo.fatigue, a = this.hands && this.hands.ache || 0, br = .5 + .5 * Math.sin(mo.t * (4.4 + 2 * t)), hit = this.hands && Math.max(this.hands.h.L.live, this.hands.h.R.live) > .1; rig.jaw = mix(rig.jaw, hit ? -.01 : -.012 + (.15 * t + .08 * a) * br + .17 * mo.daze + .20 * sat((this.pain - .35) / .65), ease(hit ? 18 : 10, dt)); }
    if (st === 'fight') {
      if (foe) { const h = foe.headPos(), p = this.pos(); mo.look = foe.up ? h : [h[0], h[1] + .15, h[2]]; const t = mo.kick && mo.kick.down; mo.faceTo = t ? Math.atan2(t.x - p[0], t.z - p[2]) : Math.atan2(h[0] - p[0], h[2] - p[2]); }
      this.stoop(dt); this.follow(dt); mo.update(dt);
      bal.on = Math.max(0, this.legs * (1 - .45 * this.shock)); bal.low = mo.kn > .25; bal.stand();
      rig.tense(1, 0); if (this.hands) this.hands.power(); this.arms_(); for (const S of LR) rig.curl[S] = mix(rig.curl[S], this.hands ? this.hands.curl(S) : 1, ease(14, dt)); this.falling(dt);
    } else if (st === 'down' || st === 'ko') this.lie(dt);
    else if (st === 'rise') this.rising(dt);
    for (const [c, list] of rig.selfs) c.self = this.limp ? list : null;
    // a man on his feet steps round and over one who lies there, he does not wade through him; kicks and blows still land
    { const flat = m => m.state === 'down' || m.state === 'ko' || m.state === 'rise', over = st === 'fight' && !!foe && flat(foe), low = flat(this), b = rig.b, K = mo.kick, G = this.ground.kick; for (const S of LR) for (const n of ['foot', 'shin', 'thigh']) { const x = b[n + S]; x.over = over && !(K && K.S === S); x.low = low && !(G && G.S === S && n !== 'thigh'); } b.pelvis.over = b.belly.over = over; for (const n of ['pelvis', 'belly', 'chest', 'head']) b[n].low = low; for (const S of LR) { const h = this.hands && this.hands.h[S], w = low && !(h && (h.live || h.grip)); for (const n of ['uarm', 'farm', 'hand']) b[n + S].low = w; } }
    rig.aim();
  }
  // over a man who is down: one knee beside him, and back up as soon as there is nothing to do there
  stoop(dt) {
    const { mo, foe, hands: H } = this; let on = false; if (H && foe && (foe.state === 'down' || foe.state === 'ko') && foe.downT > .42 && foe.rig.b.pelvis.y < .56 * foe.rig.s) { const a = this.pos(), h = foe.headPos(), c = foe.chestPos(), d = Math.min(Math.hypot(h[0] - a[0], h[2] - a[2]), Math.hypot(c[0] - a[0], c[2] - a[2])), use = H.h.L.on || H.h.R.on || H.wish; this.stoopT = use ? .9 : Math.max(0, (this.stoopT || 0) - dt); const w = mo.want, wl = Math.hypot(w[0], w[1]), near = Math.hypot(h[0] - a[0], h[2] - a[2]) < Math.hypot(c[0] - a[0], c[2] - a[2]) ? h : c, go = wl > .45 && !use && w[0] * (near[0] - a[0]) + w[1] * (near[2] - a[2]) < .3 * wl * d;      // walking off gets him up, pressing on does not
      this.goT = go ? (this.goT || 0) + dt : 0; on = d < (mo.kneeTo ? 1.25 : 1.0) && this.stoopT > 0 && !(mo.kneeTo ? this.goT > .3 : go); if (on && mo.kn < .2) { mo.want = [0, 0]; if (Math.hypot(this.bal.v[0], this.bal.v[2]) > .55) on = false; } }      // first he stands, then he kneels
    mo.kneeTo = on ? 1 : 0; if (on) mo.knS = mo.rear; if (mo.kn > .15) { const q = 1 - .85 * mo.kn; mo.want = [mo.want[0] * q, mo.want[1] * q]; } this.reachDown = on ? sat(mo.kn * 1.6 - .5) * .8 : 0; this.bal.help = .30 * mo.kn;      // a knee and a hand on him are more to stand on than two feet
  }
  after(dt) { this.bal.feel(dt); if (this.hands) this.hands.after(dt); }

  // the plan stays with the body: wherever he was pushed, that is where he goes on from
  follow(dt) {
    const { rig, mo } = this, b = rig.b.pelvis, t = rig.p.pelvis, ex = b.x - t[0], ez = b.z - t[2], l = Math.hypot(ex, ez), k = ease(9 + 60 * l, dt); mo.push(ex * k, ez * k);
    // room to swing: nobody walks into another man's chest unless he has hold of him
    { const f = this.foe; if (f && f.up && f.mo && f.mo.x !== undefined && !this.holding && !f.holding) { const dx = mo.x - f.mo.x, dz = mo.z - f.mo.z, d = Math.hypot(dx, dz) || 1, min = .70 * (rig.s + f.rig.s) / 2; if (d < min) { const q = (min - d) * ease(6, dt) * .5; mo.push(dx / d * q, dz / d * q); } } }
    { const f = this.foe; if (f && (f.state === 'down' || f.state === 'ko' || f.state === 'rise') && !this.holding) { const B = f.rig.b, L = [B.pelvis, B.chest, B.head]; let d = 9, nx = 0, nz = 0; for (let i = 0; i < 2; i++) { const a = L[i], c = L[i + 1], ux = c.x - a.x, uz = c.z - a.z, t = clamp(((mo.x - a.x) * ux + (mo.z - a.z) * uz) / (ux * ux + uz * uz + 1e-6), 0, 1), x = mo.x - a.x - ux * t, z = mo.z - a.z - uz * t, q = Math.hypot(x, z); if (q < d) { d = q; nx = x; nz = z; } } const min = (f.state === 'rise' ? .64 : .46) * rig.s; if (d < min && d > 1e-3) { const q = Math.min((min - d) * ease(f.state === 'rise' ? 9 : 7, dt), 1.6 * dt); mo.push(nx / d * q, nz / d * q); if (f.state === 'rise' && f.mo.rise) { f.mo.rise.x -= nx / d * q * .5; f.mo.rise.z -= nz / d * q * .5; } } } }
    const R = this.world.radius - .12, r = Math.hypot(mo.x, mo.z); if (r > R) { const k = (1 - R / r) * ease(9, dt); mo.push(-mo.x * k, -mo.z * k); const vr = (mo.ux * mo.x + mo.uz * mo.z) / r; if (vr > 0) { mo.ux -= mo.x / r * vr; mo.uz -= mo.z / r * vr; } }
  }

  // is he still up, or does he only think so?
  falling(dt) {
    const { bal, rig } = this, l = Math.hypot(...bal.lead), s = rig.s, kn = this.mo.kn > .2, bent = bal.trunk > .80 && bal.tilt > .75, low = bal.sag > .26 * s || bal.c[1] < (kn ? .24 : .42) * s;
    const lying = low || bent && (kn ? rig.b.chest.y < .36 * s : bal.out > .25 && bal.out < 9 || rig.b.head.y < .78 * s), gone = l > .95 && bal.out > .30;      // doubled up over his own feet is not down yet
    this.lost = lying || gone ? this.lost + dt : bent && !kn ? this.lost + dt * .3 : Math.max(0, this.lost - dt * 2); if (this.lost > (lying ? .05 : .16)) this.topple();
  }

  // style: '' as he goes; 'stiff' like a plank; 'fold' straight down; 'spin' turned round by the blow. slipped: he was not really up yet
  topple(style = '', dir = null, slipped = this.state === 'rise') {
    if (this.state === 'down' || this.state === 'ko') return; this.state = 'down'; this.downT = 0; this.still = 0; this.lost = 0; this.limp = true; this.failAt = 0; if (!slipped) this.downs++; this.ground.begin(slipped); const mo = this.mo, B = this.rig.b; mo.strike = mo.kick = mo.rise = null; mo.want = [0, 0]; mo.kn = mo.kneeTo = mo.knv = 0; this.bal.on = 0; this.fs = style; this.rig.clean(); if (this.hands) this.hands.let_ && this.hands.let_(); for (const b of this.rig.list) b.im = 1 / b.m;
    if (style === 'spin' && dir) { const f = B.chest.dir([0, 0, 1], [0, 0, 0]), w = (f[2] * dir[0] - f[0] * dir[2] > 0 ? 1 : -1) * 4.2, c = B.chest; for (const n in B) { const b = B[n], u = /foot|shin/.test(n) ? .15 : /thigh|pelvis/.test(n) ? .6 : 1; b.vx += w * u * (b.z - c.z); b.vz -= w * u * (b.x - c.x); b.wy += w * u; } }
    if (!slipped) this.fx.down && this.fx.down(this);
  }

  // on the ground: muscles only, against himself and the floor. Out cold he lies as he fell; as long as there is any light left in him he fights on from there
  lie(dt) {
    const { rig, bal } = this, b = rig.b, out = this.state === 'ko'; this.downT += dt; bal.on = 0; bal.low = true; bal.stand(); const T = this.downT, p = b.pelvis, v = Math.hypot(p.vx, p.vy, p.vz), c = b.chest; this.still = v < .8 && p.y < .55 && c.y < .75 ? (this.still || 0) + dt : 0;
    for (const S of LR) rig.curl[S] = mix(rig.curl[S], out ? .25 : .75, ease(4, dt)); rig.jaw = mix(rig.jaw, out ? .30 : .16, ease(6, dt));
    if (!out && (this.still > .06 && T > .38 || T > 1.3)) { this.settled = true; this.ground.update(dt); return; }
    if (T < dt * 1.5) this.settled = false; if (!out && this.settled) { this.ground.update(dt); return; }
    const tone = out ? (this.fs === 'stiff' && T < .55 ? 700 : mix(60, 5, sat(T / .5))) : 260; if (!(out && this.fs === 'stiff')) this.curlUp(out ? 0 : 1); this.ground.free(tone); if (out && T > 1.2 && !(this.dead && this.deadT > 1.6)) twitch(this, dt);      // out cold he breathes; dead, a last shiver and then nothing
  }
  // the shape he wants to take down there
  curlUp(w) {
    const { rig } = this, b = rig.b, q = rig.q, P = [b.pelvis.qx, b.pelvis.qy, b.pelvis.qz, b.pelvis.qw], f = b.chest.dir([0, 0, 1], [0, 0, 0]), back = f[1] > 0; q.pelvis = P;
    q.belly = qmul(P, qx(.16 * w)); q.chest = qmul(q.belly, qx(.20 * w)); q.head = qmul(q.chest, qx((back ? .45 : -.10) * w)); const Y = q.chest;
    for (const S of LR) {
      const sg = S === 'L' ? 1 : -1, r = rig.rest[S]; const u = norm([sg * .42, -.62, .72]), h = norm(cross(u, [-sg * .30, .92, .10]));      // elbows in front of the ribs, fists by the face
      const fa = norm([-sg * .30, .88, .36]); q['uarm' + S] = qmul(Y, qmul(basis(u, norm(cross(u, fa))), r.uf)); q['farm' + S] = qmul(Y, qmul(basis(fa, norm(cross(u, fa))), r.ff)); q['hand' + S] = q['farm' + S];
      const kn = back ? 1.15 : .55, t = euler(sg * .10, -kn * w, sg * .16), th = qmul(P, t); q['thigh' + S] = th; q['shin' + S] = qmul(th, qx((back ? 1.55 : 1.0) * w)); q['foot' + S] = qmul(q['shin' + S], qx(.10));
    }
  }
  // he gets up from wherever he is: the recording is joined at the moment that looks most like how he lies, kneels or sits now
  getUp() {
    const { rig, mo } = this, B = rig.b, s = rig.s, Qp = [B.pelvis.qx, B.pelvis.qy, B.pelvis.qz, B.pelvis.qw], mine = PARTS.map(n => { const b = B[n]; return qmul(qinv(Qp), [b.qx, b.qy, b.qz, b.qw]); }), up = B.pelvis.dir([0, 1, 0], [0, 0, 0]), fw = B.pelvis.dir([0, 0, 1], [0, 0, 0]); let best = 1e9, at = 0, clip = null;
    for (const k of ['back', 'front']) { const c = this.clips[k], n = Math.floor(c.n * .62); for (let i = 0; i < n; i += 3) {
      const q = j => { const o = (i * 16 + j) * 4; return [c.Q[o], c.Q[o + 1], c.Q[o + 2], c.Q[o + 3]]; }, P = q(0), u = qrot(P, [0, 1, 0]), f = qrot(P, [0, 0, 1]); let d = 26 * (c.p[i * 3 + 1] * s - B.pelvis.y) ** 2 + 2.2 * (u[1] - up[1]) ** 2 + 2.2 * (f[1] - fw[1]) ** 2 + i / c.n * .25;
      for (const [j, w] of LIKE) { const r = qmul(qinv(P), q(j)), m = mine[j], g = Math.min(1, Math.abs(r[0] * m[0] + r[1] * m[1] + r[2] * m[2] + r[3] * m[3])); d += w * (1 - g * g); if (d > best) break; } if (d < best) { best = d; at = i; clip = c; } } }
    const o = at * 16 * 4, q0 = [clip.Q[o], clip.Q[o + 1], clip.Q[o + 2], clip.Q[o + 3]], a = qrot(q0, [0, 1, 0]), b = qrot(q0, [0, 0, 1]), flat = v => Math.hypot(v[0], v[2]), [v, w] = flat(a) > flat(b) ? [a, up] : [b, fw], yaw = wrapA(Math.atan2(w[0], w[2]) - Math.atan2(v[0], v[2]));
    mo.startRise(clip, yaw, B.pelvis.x, B.pelvis.z); const r = mo.rise; r.t = at / clip.fps; { const e = mo.risePelvis(at); r.x += B.pelvis.x - e[0]; r.z += B.pelvis.z - e[2]; } this.state = 'rise'; this.pin = 0; this.bal.on = 0; this.riseT = 0; this.fx.rising && this.fx.rising(this);
  }
  rising(dt) {
    const { rig, mo, bal } = this; this.riseT += dt; if (this.riseT < dt * 1.5) this.ground.free(0);
    // his legs give way under him once more
    if (this.failAt && this.riseT > this.failAt) { this.ground.slips++; this.topple('fold', null, true); this.lie(dt); return; }
    this.pin = Math.min(1, this.pin + dt * 1.6); bal.low = true; bal.stand(); bal.on = smooth(this.riseT / .35); const c = mo.rise, end = c && c.t >= c.len - dt * 3 && bal.trunk > .42 && (this.heldUp = (this.heldUp || 0) + dt) < .8, done = !end && mo.updateRise(dt, (2.0 + .4 * this.stat.speed - .5 * mo.daze) * (this.slow || 1)); if (end) mo.riseHold(); rig.tense(.15 + .85 * smooth(this.pin), 90 * (1 - this.pin)); bal.help = .25;
    for (const S of LR) rig.curl[S] = mix(rig.curl[S], done ? 1 : .55, ease(4, dt)); if (done) { this.state = 'fight'; this.failAt = 0; this.heldUp = 0; bal.help = 0; this.pin = 1; this.limp = false; bal.low = false; this.fx.rose && this.fx.rose(this); }
  }
}
import { qbasis as basis } from './math.js';
