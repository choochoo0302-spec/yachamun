// A fighter: body + motion + everything that can go wrong with them.
import { Rig } from './rig.js';
import { Motion, flingType } from './motion.js';
import { add, sub, mul, mad, norm, len, dot, mix, sat, clamp, ease, ramp, smooth, qrot, qinv, slerp, wrapA, RAD } from './math.js';

const V = [0, 0, 0];

export class Fighter {
  constructor(o) {
    this.o = o; this.world = o.world; this.clips = o.clips;
    this.name = o.name; this.id = o.id;
    this.rig = new Rig(o.data, o.world);
    this.rig.fighter = this;
    this.stat = { power: 1, speed: 1, tough: 1, wind: 1, ...o.stat };
    this.mo = new Motion(this.rig, o.lead || 'L', o.taste, o.form); this.mo.quick = this.stat.speed; this.mo.tempo = mix(1, this.stat.speed, .6);
    this.fx = o.fx || {};

    this.reset(o.x || 0, o.z || 0, o.yaw || 0);
  }

  reset(x, z, yaw) {
    this.state = 'fight';
    this.hp = 100;
    this.wind = 100;             // stamina
    this.conc = 0;               // rattled brain
    this.pin = 1; this.tone = 0; this.downT = 0; this.downs = 0; this.struggle = 0; this.count = 0;
    this.combo = 0; this.comboT = 0; this.sinceHit = 9; this.hits = 0; this.landed = 0;
    this.pain = 0; this.stun = 0; this.buf = this.auto = null; this.gut = 0; this.kneelIn = 0; this.fs = ''; this.wipeT = 3;
    this.rig.up = 0; this.limp = false;
    for (const b of this.rig.list) { b.hurt = 0; b.im = 1 / b.m; }
    this.mo.rise = null;
    this.mo.reset(x, z, yaw);
    this.rig.snap();
    this.rig.tense(1, 0);
    this.rig.skin();
  }

  get up() { return this.state === 'fight'; }
  // takes a long weapon in both hands
  take(arm) { this.arm = arm; this.mo.pole = arm; }
  get floored() { return this.state === 'down' || this.state === 'knee'; }   // the count is running
  headPos() { const b = this.rig.b.head; return [b.x, b.y, b.z]; }
  // a spot on the face, wherever the head is turned (from between the eyes: left+, up+, forward+, metres on a man of scale 1)
  facePos(l) { const s = this.rig.s, e = this.rig.eye, c = this.rig.b.head.c; return this.rig.b.head.point([e[0] - c[0] + l[0] * s, e[1] - c[1] + l[1] * s, e[2] - c[2] + l[2] * s], [0, 0, 0]); }
  chestPos() { const b = this.rig.b.chest; return [b.x, b.y, b.z]; }
  pos() { const b = this.rig.b.pelvis; return [b.x, b.y, b.z]; }

  // ------------------------------------------------------------------ orders
  walk(x, z) { this.mo.want = [x * this.stat.speed, z * this.stat.speed]; }

  // may a new punch start? the other hand can follow almost at once
  ready(S) {
    if (!this.up || this.wind < 3 || this.stun > 0 || this.mo.kick) return false;
    const k = this.mo.strike; return !k || (k.state === 'back' && k.t > (k.S === S ? .13 : .035) + (k.hit ? 0 : .045));
  }

  cock(S) { if (!this.ready(S) || !this.mo.load(S)) return false; const k = this.mo.strike; k.btn = S; k.t0 = 0; return true; }

  // the player's finger goes down / up. Early presses are remembered, so combinations flow.
  press(S) { this.auto = null; if (this.cock(S)) { this.buf = null; return; } this.buf = { S, t: .45, held: true, fx: 0, fy: 0 }; }
  release(S, fx, fy) {
    const k = this.mo.strike;
    if (this.buf && this.buf.S === S) { this.buf.held = false; this.buf.fx = fx; this.buf.fy = fy; this.buf.t = Math.max(this.buf.t, .30); return; }
    if (k && k.btn === S && k.state === 'load') { if (k.t0 >= .05) this.fling(fx, fy); else this.auto = { S, fx, fy }; }
  }
  buffered(dt) {
    const b = this.buf, k = this.mo.strike, a = this.auto;
    if (b && (b.held || (b.t -= dt) > 0)) { if (this.cock(b.S)) { this.buf = null; if (!b.held) this.auto = b; } } else this.buf = null;
    if (a) { if (!k || k.btn !== a.S || k.state !== 'load') this.auto = null; else if (k.t0 >= .05) { this.auto = null; this.fling(a.fx, a.fy); } }
  }

  // while cocked: which way the player is about to fling the fist
  wind_(fx, fy) { const k = this.mo.strike; if (this.buf) { this.buf.fx = fx; this.buf.fy = fy; } if (k && k.state === 'load') { k.fx = fx; k.fy = fy; this.mo.choose(k); } }

  fling(fx, fy) {
    const k = this.mo.strike; if (!k || k.state !== 'load') return false; const foe = this.foe, pow = k.charge;
    this.wind = Math.max(0, this.wind - (2.6 + 7 * pow) / this.stat.wind);
    this.mo.throw(fx, fy, pow, q => {
      if (q.u > .30 && q.to && Math.hypot(foe.mo.lean[0], foe.mo.lean[1]) > .3) return null;      // he saw it coming and is no longer there
      const c = foe.chestPos(), b = foe.pos(), body = [mix(c[0], b[0], .40), mix(c[1], b[1], .40), mix(c[2], b[2], .40)];
      const t = q.type === 'Body' ? body : foe.facePos({ Straight: [0, -.050, -.06], Hook: [0, -.060, -.065], Upper: [0, -.100, -.05] }[q.type]);
      // drive through the target, not to its skin
      const me = this.chestPos(), d = norm([t[0] - me[0], 0, t[2] - me[2]]), deep = { Straight: .085, Hook: .045, Upper: .035, Body: .08 }[q.type]; return [t[0] + d[0] * deep, t[1], t[2] + d[2] * deep];
    });
    this.clear(k); this.fx.swing && this.fx.swing(this, k); return true;
  }

  // lazy arms are swept aside; a raised guard is not
  clear(k) {
    const T = k.T * 1.8 + .06, open = this.foe.mo.g < .5, low = k.type === 'Body';
    for (const o of this.rig.caps) {
      if (o.part !== 'hand' + k.S && o.part !== 'farm' + k.S) continue;
      for (const w of this.foe.rig.caps) {
        if (/farm|hand|uarm/.test(w.part)) { if (open) this.world.slip(o, w, T, true); }
        else if (low ? /thigh|shin/.test(w.part) : /chest|belly|pelvis|thigh/.test(w.part) && !w.zone) this.world.slip(w, o, T, true);      // glides up along the ribs
      }
    }
  }

  guard(v) { this.mo.guard = v ? 1 - .55 * sat(this.mo.daze * 1.3) : 0; }
  lean(x, y) { this.mo.lean = [x, y]; }

  kickOut() {
    if (!this.up || this.wind < 12) return false;
    const foe = this.foe;
    if (!this.mo.startKick(() => { const c = foe.chestPos(), p = foe.pos(); return [mix(c[0], p[0], .6), mix(c[1], p[1], .55), mix(c[2], p[2], .6)]; })) return false;
    this.wind -= 12; this.fx.swing && this.fx.swing(this, null);
    return true;
  }

  // ------------------------------------------------------------------ per frame, before physics
  update(dt) {
    const { rig, mo } = this, foe = this.foe, st = this.state;
    this.stun = Math.max(0, (this.stun || 0) - dt); this.buffered(dt);
    this.sinceHit += dt; this.pain = Math.max(0, this.pain - dt * 1.4);
    for (const b of rig.list) if (b.hurt > 0) b.hurt = Math.max(0, b.hurt - dt * (b.hurt > .5 ? 3.4 : 2.2));
    this.conc = Math.max(0, this.conc - dt * (st === 'fight' ? .16 : .3)); this.gut = Math.max(0, this.gut - dt * .10);
    const tired = sat(1 - this.wind / 62);
    mo.fatigue += (tired - mo.fatigue) * ease(2, dt);
    const daze = ramp(this.conc, .42, 1.0);
    mo.daze += (daze - mo.daze) * ease(daze > mo.daze ? 9 : 1.6, dt);

    if (st === 'fight') {
      const k = mo.strike, idle = !k && !mo.kick;
      this.wind = Math.min(100, this.wind + dt * (this.arm ? 11 : idle ? (mo.guard ? 9 : 17) : 3) * this.stat.wind);
      if (k && k.state === 'load') {
        k.t0 += dt; k.charge = sat((k.t0 - .05) / .55);
        if (k.t0 > 1.5) this.wind = Math.max(0, this.wind - dt * 8);
      }
      if (foe) {
        const h = foe.headPos(), p = this.pos();
        mo.look = foe.up ? h : [h[0], h[1] + .3, h[2]];
        mo.faceTo = Math.atan2(h[0] - p[0], h[2] - p[2]);
      }
      // a shot to the liver takes a moment to arrive
      if (this.kneelIn > 0 && (this.kneelIn -= dt) <= 0) { this.kneelIn = 0; this.kneel(); return this.update(dt); }
      if (idle && foe && foe.up && !mo.wipe && mo.g < .2 && this.sinceHit > 1.1 && (this.raw || 0) > .35 && (this.wipeT -= dt) < 0) {
        const p = this.pos(), q = foe.pos(); if (Math.hypot(p[0] - q[0], p[2] - q[2]) > 1.35) mo.wipe = { S: Math.random() < .5 ? 'L' : 'R', t: 0 }; this.wipeT = 3 + Math.random() * 5;
      }
      this.follow(dt);
      mo.update(dt);
      this.pin += (1 - this.pin) * ease(5, dt);
      this.fists();
      rig.tense(this.pin, 60 * (1 - this.pin));
      rig.jaw = mix(rig.jaw, -.012 + .15 * mo.fatigue + .22 * mo.daze + (this.arm ? .10 * this.pain + (.26 + .07 * Math.sin(mo.t * 6.5)) * (this.arm.agony || 0) + .10 * (this.arm.faint || 0) : .3 * this.pain), ease(12, dt));
    } else if (st === 'knee') {
      this.downT += dt; mo.want = [0, 0]; mo.guard = 0;
      if (foe) { const h = foe.headPos(), p = this.pos(); mo.look = [mix(p[0], h[0], .6), .7, mix(p[2], h[2], .6)]; }
      this.follow(dt); mo.update(dt);
      this.pin += (1 - this.pin) * ease(5, dt); this.fists(); rig.tense(this.pin, 60 * (1 - this.pin));
      rig.jaw = mix(rig.jaw, .16 + .10 * Math.sin(mo.t * 5), ease(8, dt));
      if (mo.kneeTo && this.struggle >= 1 && this.downT > 1.3) { mo.kneeTo = 0; this.fx.rising && this.fx.rising(this); }
      if (!mo.kneeTo && mo.kn < .05) { this.state = 'fight'; this.gut = Math.min(this.gut, .35); this.wind = Math.max(this.wind, 25); this.fx.rose && this.fx.rose(this); }
    } else if (st === 'down' || st === 'ko') {
      this.downT += dt;
      this.pin = Math.max(0, this.pin - dt * 9);
      // a loose but living body: brace while falling, then go slack
      const T = this.downT, brace = this.fs === 'stiff' ? (T < .62 ? 1100 : mix(120, st === 'ko' ? 5 : 16, sat((T - .62) / .2))) : this.fs === 'fold' ? mix(16, 4, sat(T / .4)) : st === 'ko' ? mix(34, 5, sat(T / .5)) : mix(70, 16, sat(T / .7));
      rig.tense(this.pin, brace);
      for (const S of ['L', 'R']) rig.curl[S] = mix(rig.curl[S], st === 'ko' ? .25 : .6, ease(3, dt));
      rig.jaw = mix(rig.jaw, st === 'ko' ? .32 : .2, ease(6, dt));
      if (st === 'down') {
        const p = rig.b.pelvis, v = Math.hypot(p.vx, p.vy, p.vz);
        this.still = v < .7 && p.y < .55 ? (this.still || 0) + dt : 0;
        if (this.struggle >= 1 && this.still > .25) this.getUp();
      }
    } else if (st === 'rise') {
      this.pin = Math.min(1, this.pin + dt * 1.5);
      const done = mo.updateRise(dt, 2.0 + .3 * this.stat.speed - .5 * mo.daze);
      rig.tense(.12 + .88 * smooth(this.pin), 90 * (1 - this.pin));
      for (const S of ['L', 'R']) rig.curl[S] = mix(rig.curl[S], done ? 1 : .55, ease(4, dt));
      if (done) { this.state = 'fight'; this.pin = .9; this.limp = false; this.conc = Math.min(this.conc, .35); this.fx.rose && this.fx.rose(this); }
    }
    if (st === 'fight' || (this.arm && st === 'knee')) for (const S of ['L', 'R']) rig.curl[S] = mix(rig.curl[S], this.arm ? this.arm.curl(S) : 1, ease(this.arm ? 14 : 8, dt));
    for (const [c, list] of rig.selfs) c.self = this.limp ? list : null;
    rig.aim();
    if (st === 'fight') this.untangle(dt);
  }

  // An arm that got caught the wrong way round (a grip twisted about itself, an elbow behind a back) is drawn back
  // to where it should be within a few frames, instead of straining against its own joints for ever
  untangle(dt) {
    const { rig, mo } = this, T = this.tang = this.tang || { L: 0, R: 0 }, busy = mo.strike && mo.strike.state === 'go';
    for (const S of ['L', 'R']) {
      const b = rig.b['uarm' + S], q = rig.q['uarm' + S]; if (b.dead) { T[S] = 0; continue; }
      const gap = 2 * Math.acos(Math.min(1, Math.abs(b.qx * q[0] + b.qy * q[1] + b.qz * q[2] + b.qw * q[3]))); T[S] = gap > (T[S] > .16 ? .25 : 1.3) ? T[S] + dt : 0;
    }
    if (busy || Math.max(T.L, T.R) < .16) return;
    for (const S of ['L', 'R']) if (T[S] >= .16) for (const n of ['uarm', 'farm', 'hand']) {
      const b = rig.b[n + S], p = rig.p[n + S], w = .38, q = slerp([b.qx, b.qy, b.qz, b.qw], rig.q[n + S], w), c = rig.b.chest; b.x += (p[0] - b.x) * w; b.y += (p[1] - b.y) * w; b.z += (p[2] - b.z) * w; [b.qx, b.qy, b.qz, b.qw] = q; b.vx = c.vx; b.vy = c.vy; b.vz = c.vz; b.wx = b.wy = b.wz = 0; b.stale = true;
    }
  }

  // the plan follows the body: a shoved pelvis drags the footwork along
  follow(dt) {
    const { rig, mo } = this, b = rig.b.pelvis, t = rig.p.pelvis;
    let ex = b.x - t[0], ez = b.z - t[2];
    const l = Math.hypot(ex, ez);
    if (l > .008) { const k = ease(7 + 30 * Math.max(0, l - .08), dt); mo.push(ex * k, ez * k); }
    if (l > .42) { if (this.arm) mo.push(ex * .25, ez * .25); else this.fall([ex, 0, ez], .6); }
    // keep inside the ropes
    const R = this.world.radius - .12, r = Math.hypot(mo.x, mo.z);
    if (r > R) { const k = (1 - R / r) * ease(9, dt); mo.push(-mo.x * k, -mo.z * k); const vr = (mo.ux * mo.x + mo.uz * mo.z) / r; if (vr > 0) { mo.ux -= mo.x / r * vr; mo.uz -= mo.z / r * vr; } }
    const f = this.foe;
    if (f && f.up) {
      const dx = mo.x - f.mo.x, dz = mo.z - f.mo.z, d = Math.hypot(dx, dz) || 1, min = (this.mo.strike || f.mo.strike ? .74 : .86) * (this.rig.s + f.rig.s) / 2;
      if (d < min) { const k = (min - d) * ease(10, dt) * .5; mo.push(dx / d * k, dz / d * k); }
    }
  }

  // a driven fist carries the arm behind it
  fists() {
    const k = this.mo.strike, q = this.mo.kick;
    for (const S of ['L', 'R']) {
      const go = k && k.S === S && k.state === 'go', h = this.rig.b['hand' + S], f = this.rig.b['farm' + S];
      h.im = 1 / (h.m * (go ? 2.6 : 1)); f.im = 1 / (f.m * (go ? 1.7 : 1));
      if (go) { const b = this.rig.b.pelvis; k.v = Math.max((k.v || 0) * .86, Math.hypot(h.vx - b.vx, h.vy - b.vy, h.vz - b.vz)); }
      const kk = q && q.S === S, ft = this.rig.b['foot' + S];
      ft.im = 1 / (ft.m * (kk ? 3 : 1));
    }
  }

  getUp() {
    const { rig, mo } = this, B = rig.b, fw = B.chest.dir([0, 0, 1], [0, 0, 0]);
    const clip = this.clips[fw[1] > 0 ? 'back' : 'front'];
    // heading of the spine now, and at the first frame of the recording
    const now = Math.atan2(B.head.x - B.pelvis.x, B.head.z - B.pelvis.z);
    const Q = clip.Q, q0 = [Q[0], Q[1], Q[2], Q[3]], q1 = [Q[8], Q[9], Q[10], Q[11]];
    const up = add(qrot(q0, [0, .3, 0]), qrot(q1, [0, .4, 0])), yaw = wrapA(now - Math.atan2(up[0], up[2]));
    mo.startRise(clip, yaw, B.pelvis.x, B.pelvis.z);
    this.state = 'rise'; this.pin = 0; this.fx.rising && this.fx.rising(this);
  }

  // down on one knee, holding the body: hurt, not out
  kneel() {
    if (this.state !== 'fight') return;
    const mo = this.mo; this.state = 'knee'; this.downT = 0; this.struggle = 0; this.downs++; mo.drop(); this.buf = this.auto = null; mo.want = [0, 0]; mo.knS = mo.rear; mo.kneeTo = 1; mo.kx *= .4; mo.kz *= .4;
    this.fx.down && this.fx.down(this);
  }

  // style: '' the trunk goes on while the legs stop; 'stiff' like a plank; 'fold' straight down; 'spin' turned round by a hook
  fall(dir, hard = 1, style = '') {
    if (this.state === 'down' || this.state === 'ko') return;
    const again = this.state === 'knee'; this.fs = style; this.mo.kn = this.mo.kneeTo = 0;
    if (style === 'stiff') this.plank();
    this.state = 'down'; this.downT = 0; this.struggle = 0; this.still = 0; if (!again) this.downs++;
    this.limp = true; this.mo.strike = this.mo.kick = this.mo.rise = null;
    this.mo.want = [0, 0];
    for (const b of this.rig.list) b.im = 1 / b.m;
    // legs buckle, the trunk keeps going
    const d = norm([dir[0], 0, dir[2]]), B = this.rig.b, go = style === 'fold' ? .25 : style === 'stiff' ? 1.25 : .9;
    for (const n of ['chest', 'belly', 'head']) { const b = B[n]; b.vx += d[0] * go * hard; b.vz += d[2] * go * hard; }
    if (style === 'fold') { B.pelvis.vy -= .8; B.chest.vy -= .5; for (const S of ['L', 'R']) { const b = B['shin' + S], f = B.pelvis.dir([0, 0, 1], [0, 0, 0]); b.vx += f[0] * .9; b.vz += f[2] * .9; } }
    else for (const S of ['L', 'R']) { const b = B['shin' + S]; b.vx -= d[0] * .5 * hard; b.vz -= d[2] * .5 * hard; }
    if (style === 'spin') {
      const f = B.chest.dir([0, 0, 1], [0, 0, 0]), w = (f[2] * d[0] - f[0] * d[2] > 0 ? 1 : -1) * 6.5, c = B.chest;
      for (const n in B) { const b = B[n], up = /foot|shin/.test(n) ? .15 : /thigh|pelvis/.test(n) ? .6 : 1; b.vx += w * up * (b.z - c.z); b.vz -= w * up * (b.x - c.x); b.wy += w * up; }
    }
    if (!again) this.fx.down && this.fx.down(this);
  }

  // the brain is off before the legs know: everything locks, one arm reaches out
  plank() {
    const { rig, mo } = this, q = rig.q, S = mo.lead, sg = S === 'L' ? 1 : -1;
    q.belly = slerp(q.belly, q.pelvis, .7); q.chest = slerp(q.chest, q.pelvis, .6); q.head = slerp(q.head, q.chest, .5); rig.place(rig.p.pelvis);
    for (const K of ['L', 'R']) { const h = rig.hipPos(K), a = rig.p['foot' + K], v = norm(sub(a, h)); rig.leg(K, mad(h, v, rig.legLen * .985), mo.dirW([0, 0, 1])); }
    rig.arm(S, add(rig.shoulderPos(S), mo.dirW([sg * .12, .18, .42])), mo.dirW([sg, -.5, 0]));
  }

  // ------------------------------------------------------------------ taking a blow
  // c: physics contact, S: attacker's fist (or kick), n points from me towards the attacker
  struck(by, part, p, n, rv, speed, kick) {
    const { rig, mo } = this, k = by.mo.strike, pow = kick ? .8 : k ? k.pow : .3;
    const zone = part === 'head' ? 'head' : /chest|belly|pelvis/.test(part) ? 'body' : /arm|hand/.test(part) ? 'arm' : 'leg';
    const total = len(rv), dir = norm(add(mul(rv, 1 / (total || 1)), mul(n, -.8)));
    const fast = kick || !k ? total : 1.32 * Math.max(total, k.v || 0), swing = 9 * Math.tanh(fast / 9);
    const force = Math.max(0, .25 * Math.min(12, kick ? speed : speed * 1.3) + .75 * swing - 2.4);
    let dmg = Math.pow(force / 6.2, 1.35) * 5.0 * by.stat.power / this.stat.tough * (kick ? .55 : mix(.62, 1.7, pow) * (k && k.S === by.mo.lead && Math.hypot(k.fx, k.fy) < .3 ? .75 : 1)) * mix(1, .72, by.mo.fatigue);
    const h = rig.b.head, local = h.undir([p[0] - h.x, p[1] - h.y, p[2] - h.z], [0, 0, 0]);
    const chin = zone === 'head' && local[1] < -.02 && local[2] > -.01;
    const from = zone === 'head' ? local : null;
    let blocked = false, stagger = 0;
    if (zone === 'arm') { blocked = true; dmg *= mo.g > .4 ? .10 : .22; }
    else if (zone === 'leg') dmg *= .3;
    else if (zone === 'body') { this.wind = Math.max(0, this.wind - dmg * 1.5); dmg *= .5; stagger = dmg * .024; }
    else { dmg *= chin ? 1.3 : 1; stagger = dmg * (chin ? .058 : .042); }
    const stand = this.state === 'fight', kne = this.state === 'knee';
    if (!stand) { dmg *= kne ? .7 : .35; stagger *= kne ? .8 : .3; }

    // the push itself
    const J = (blocked ? .55 : 1) * (kick ? 5.2 : 1.5 + 1.1 * pow) * Math.min(12, force + 1.5) * Math.sqrt(by.stat.power);
    const b = rig.b[part];
    b.kick(p[0], p[1], p[2], dir[0] * J, dir[1] * J * .7, dir[2] * J);
    if (stand || kne) {
      const share = zone === 'head' ? .55 : .8, c = rig.b.chest;
      c.kick(c.x, c.y + .1, c.z, dir[0] * J * share, 0, dir[2] * J * share);
      const kb = J / rig.data.mass * (kick ? 5 : 6.2) * (blocked ? .8 : 1);
      mo.shove(dir[0] * kb, dir[2] * kb);
      const ld = mo.dirL(dir), f = Math.min(1.25, force / 7) * (blocked ? .35 : 1);
      const hurt = (n, v) => { rig.b[n].hurt = Math.max(rig.b[n].hurt || 0, v * f); };
      if (zone === 'head') {
        hurt('head', .97); hurt('chest', .55); hurt('belly', .4); for (const p of ['uarmL', 'uarmR', 'farmL', 'farmR']) hurt(p, .45);
        this.stun = Math.max(this.stun, .07 + .17 * f);
        mo.flinch((clamp((local[2] * ld[0] - local[0] * ld[2]) * 85, -10, 10) * f + ld[0] * 4.6 * f) * .7, (ld[2] * 10.5 * f + ld[1] * -7.5 * f) * .7, -ld[0] * 7.5 * f * .7, .95 * f);
        const turn = clamp(ld[0] + (local[2] * ld[0] - local[0] * ld[2]) * 4, -1, 1), kind = ld[1] > .42 || (chin && ld[1] > .30) ? 'up' : Math.abs(ld[0]) > .50 ? 'side' : 'face';
        mo.react(kind, f, turn, ld[2]); if (f > .75 && !blocked) mo.react('reel', Math.min(1, (f - .6) * 1.25), clamp(ld[0] * 1.2, -1, 1), ld[2]); mo.coverT = .30 + .16 * f; if (dmg > 6) mo.shakeIn = .8;
      } else if (zone === 'body') {
        hurt('belly', .75); hurt('chest', .6); hurt('pelvis', .35);
        mo.flinch(ld[0] * 3 * f, 6 * f, -ld[0] * 3.5 * f, .4 * f); this.stun = Math.max(this.stun, .06 + .14 * f);
        // the liver sits on his right, under the ribs
        const bl = rig.b.belly.undir([p[0] - rig.b.belly.x, p[1] - rig.b.belly.y, p[2] - rig.b.belly.z], [0, 0, 0]), liver = bl[0] < -.02 && part !== 'pelvis';
        { const flank = Math.abs(ld[0]) > .5; mo.react(flank ? 'rib' : 'gut', f * (liver ? 1.12 : .95) * (flank ? .85 : 1), flank ? Math.sign(ld[0]) * Math.min(1, Math.abs(ld[0]) * 1.3) : ld[0], ld[2]); } this.gut += dmg * .15 * (liver ? 1.45 : 1);
        if (stand && this.gut > 1 && !this.kneelIn && this.hp - dmg > 0) this.kneelIn = liver ? .34 : .16;
      } else if (zone === 'leg') { mo.react('leg', f, ld[0], ld[2], part.slice(-1)); hurt(part, .8); }
      else if (zone === 'arm') { hurt(part, .8); if (f > .25) mo.flinch(ld[0] * 1.6 * f, ld[2] * 2.2 * f, 0, 0); }
      if (!blocked && force > 3.0 && mo.strike && mo.strike.state === 'load') { mo.drop(); this.buf = this.auto = null; }   // beaten to the punch
    }
    this.hp = Math.max(0, this.hp - dmg);
    if (!blocked) { this.sinceHit = 0; this.pain = Math.min(1, this.pain + dmg * .10); this.hits++; by.landed++; }
    this.conc = Math.min(1.35, this.conc + stagger);
    const ev = { by, on: this, p, dir, n, zone, part, dmg, force, blocked, chin, local: from, kick, down: false, ko: false };
    const ld = mo.dirL(dir), r = Math.random(), hook = Math.abs(ld[0]) > .5;
    if (this.hp <= 0 && this.state !== 'ko') {
      const style = zone === 'body' || kne ? 'fold' : hook && r < .62 ? 'spin' : chin && r < .55 ? 'stiff' : r > .72 ? 'fold' : '';
      if (this.state !== 'down') this.fall(dir, style === 'fold' ? 1 : 1.5, style);
      this.state = 'ko'; this.downT = 0; ev.ko = true;
    } else if (this.state === 'fight' && !blocked && (this.conc > 1.02 || (dmg > 8.2 && this.hp < 50 && this.conc > .55))) {
      this.fall(dir, 1 + force * .06, hook && r < .4 ? 'spin' : r > .74 ? 'fold' : ''); this.conc = .75; ev.down = true;
    } else if (kne && zone === 'head' && force > 2.6) { this.fall(dir, .9, r < .5 ? 'fold' : ''); ev.down = true;
    } else if (stand && !blocked && zone === 'head' && this.conc > .58 && force > 3.6) { mo.react('buckle', Math.min(1.1, .45 + this.conc * .6), ld[0], ld[2]);   // the legs go for a moment
    } else if (this.state === 'rise' && dmg > 3) { this.fall(dir, .8); ev.down = true; }
    return ev;
  }
}

// physics contact -> who hit whom
export function referee(world, a, b, onBlow) {
  const strikes = (f, part) => {
    const S = part.slice(-1), k = f.mo.strike, q = f.mo.kick;
    if (k && k.S === S && k.state === 'go' && !k.hit && /hand|farm/.test(part)) return k;
    if (q && q.S === S && !q.hit && f.mo.f > q.m.e - 7 && f.mo.f < q.m.e + 5 && /foot|shin/.test(part)) return q;
    return null;
  };
  world.onHit = c => {
    if (c.p.wood || c.q.wood) { world.onWood && world.onWood(c); return; }
    const fa = c.p.body.owner.fighter, fb = c.q.body.owner.fighter;
    if (fa === fb) return;
    const speed = -c.vn, rv = [c.rvx, c.rvy, c.rvz], p = [c.px, c.py, c.pz], n = [c.nx, c.ny, c.nz];
    const sa = strikes(fa, c.p.part), sb = strikes(fb, c.q.part);
    const land = (by, on, st, part, own, vel, nn) => {
      const kick = st === by.mo.kick;
      // the forearm only counts when the fist has already gone past
      if (/farm|shin/.test(own) && speed < 3) return;
      if (.55 * speed + .45 * len(vel) < 3.6 && !kick) return;      // too soft to matter
      const ev = on.struck(by, part, p, nn, vel, speed, kick);
      if (kick) st.hit = st.t; else by.mo.land(st, ev.force > 4.5 && !ev.blocked);
      by.combo = by.comboT > 0 && !ev.blocked ? by.combo + 1 : 1; by.comboT = 1.4;
      onBlow(ev);
    };
    if (sa) land(fa, fb, sa, c.q.zone || c.q.part, c.p.part, rv, n);
    else if (sb) land(fb, fa, sb, c.p.zone || c.p.part, c.q.part, mul(rv, -1), mul(n, -1));
  };
}
