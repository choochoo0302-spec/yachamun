// Fingers, mouse and keys -> what the player wants to do.
// One rule for bare hands and spears alike: the hand (or the point) goes where the right thumb, the held mouse or the right stick goes.
import { clamp, sat } from './math.js';

// Buttons in place of the right stick. Each one plays the path a practised thumb would take, so that all that lies behind it (the weight of the blow, the reach, the breath, the other end of the line) stays what it was.
// t: seconds since it was pressed; g: 1 when the left hand is to come round, -1 for the right
const turn = (g, a) => [g * Math.sin(a), Math.cos(a)];
const PATH = {
  jab: [.12, () => [0, 1]],
  hook: [.18, (t, g) => turn(g, t < .05 ? 1.2 : 1.2 - 1.9 * sat((t - .05) / .10))],
  body: [.13, () => [0, -1]],
};
const HAUL = { jab: g => [.86 * g, -.5], hook: () => [0, 1], body: () => [0, -1] };      // both hands full of him: thrown round, shoved off, dragged down

export class Pad {
  constructor(root, act) {
    this.root = root; this.act = act;                // act: {tap, kick, grab, view, pause, look}
    this.move = [0, 0]; this.guard = false; this.lean = [0, 0]; this.keys = new Set(); this.enabled = false;
    this.stick = null; this.touch = matchMedia('(pointer:coarse)').matches;
    this.arms = false; this.hand = [0, 0]; this.wrap = 0; this.ws = null; this.fists = false; this.btn = { L: false, R: false }; this.poke = 0; this.easy = false; this.play = this.next = this.held = null; this.gap = 0;      // arms: a long weapon follows the right thumb
    this.bind();
  }

  mode(touch) { if (this.touch !== touch) { this.touch = touch; document.body.classList.toggle('touch', touch); } }

  bind() {
    const $ = id => document.getElementById(id), stick = $('stick'), knob = $('knob'), zone = $('zoneL');
    document.body.classList.toggle('touch', this.touch); $('pad').addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });      // a thumb near the edge must not turn the page back
    const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { } };
    // --- walking: anywhere on the left half
    zone.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return; e.preventDefault(); this.mode(true); this.act.tap();
      if (this.stick) return; cap(zone, e);
      const x = e.clientX, y = e.clientY, room = d => clamp(d - 5, 18, 46);
      this.stick = { id: e.pointerId, x, y, r: [room(x), 46, 46, room(innerHeight - y)] }; stick.style.left = x + 'px'; stick.style.top = y + 'px'; stick.classList.add('on');
      this.pull(e);
    });
    const up = e => { if (this.stick && e.pointerId === this.stick.id) { this.stick = null; this.move = [0, 0]; stick.classList.remove('on'); knob.style.transform = ''; stick.style.left = stick.style.top = ''; } };
    zone.addEventListener('pointermove', e => { if (this.stick && e.pointerId === this.stick.id) this.pull(e); });
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
    // --- the weapon: anywhere on the right half. Where the thumb comes down is the middle, and the point goes where the thumb goes
    const zr = $('zoneR'), ws = $('wstick'), wk = $('wknob');
    // ... or buttons, for those who would rather press. The big one is only drawn small: anywhere on the right half that is no other button is a fist
    const near = (el, k) => { const off = e => { if (this.held && this.held.id === e.pointerId || k === 'cover') this.lift(k); el.classList.remove('on'); }; el.addEventListener('pointerdown', e => { if (k === 'jab' && el === zr && !this.easy) return; if (e.pointerType === 'mouse') return; e.preventDefault(); e.stopPropagation(); this.mode(true); this.act.tap(); cap(el, e); this.press(k, e.pointerId); (el === zr ? $('keys').querySelector('[data-p=jab]') : el).classList.add('on'); }); el.addEventListener('pointerup', e => { off(e); if (el === zr) $('keys').querySelector('[data-p=jab]').classList.remove('on'); }); el.addEventListener('pointercancel', e => { off(e); if (el === zr) $('keys').querySelector('[data-p=jab]').classList.remove('on'); }); };
    for (const b of $('keys').children) near(b, b.dataset.p); near(zr, 'jab');
    zr.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return; e.preventDefault(); if (this.easy) return; this.mode(true); this.act.tap(); if (this.ws) return; cap(zr, e);
      const x = e.clientX, y = e.clientY, room = d => clamp(d - 5, 20, 58);      // near the edge of the glass there is less way to go, so there the same way counts for more
      this.ws = { id: e.pointerId, x, y, r: [room(x), room(innerWidth - x), room(y), room(innerHeight - y)] }; ws.style.left = x + 'px'; ws.style.top = y + 'px'; ws.classList.add('on'); this.steer(e);
    });
    zr.addEventListener('pointermove', e => { if (this.ws && e.pointerId === this.ws.id) this.steer(e); });
    const wu = e => { if (this.ws && e.pointerId === this.ws.id) { this.ws = null; this.hand = [0, 0]; ws.classList.remove('on'); wk.style.transform = ''; ws.style.left = ws.style.top = ''; } }; zr.addEventListener('pointerup', wu); zr.addEventListener('pointercancel', wu);
    const kk = $('kick'); kk.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.act.tap(); this.act.kick(); kk.classList.add('on'); setTimeout(() => kk.classList.remove('on'), 160); });
    const gb = $('grab'); gb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.mode(e.pointerType !== 'mouse'); this.act.tap(); this.act.grab(); });
    // --- mouse on the picture: left button = left fist, right button = right fist
    const cv = this.root; let lock = false;
    cv.addEventListener('contextmenu', e => e.preventDefault()); document.body.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return; this.mode(false); this.act.tap(); if (!this.enabled) return;
      try { const p = cv.requestPointerLock && cv.requestPointerLock(); p && p.catch && p.catch(() => { }); } catch { }
    });
    const side = e => e.button === 0 ? 'L' : e.button === 2 ? 'R' : null, press = S => { if (!this.btn.L && !this.btn.R) this.hand = [0, 0]; this.btn[S] = true; }, lift = S => { this.btn[S] = false; if (!this.btn.L && !this.btn.R) this.hand = [0, 0]; };
    addEventListener('mousedown', e => {
      if (!this.enabled || this.touch || e.target.closest('button,.sheet')) return; const S = side(e);
      if (this.easy) { if (S) this.press(S === 'L' ? 'jab' : 'hook', S); else if (e.button === 1) { e.preventDefault(); this.act.grab(); } return; }
      if (this.fists) { if (S) press(S); else if (e.button === 1) { e.preventDefault(); this.act.grab(); } } else if (this.arms && S === 'R') this.act.kick();
    });
    addEventListener('mousemove', e => { if (!this.enabled || this.touch) return; if (!this.easy && (this.arms || this.btn.L || this.btn.R)) this.drag(e.movementX, e.movementY); else this.act.look(e.movementX, e.movementY); });
    addEventListener('mouseup', e => { const S = side(e); if (this.held && this.held.id === S) this.lift(this.held.k); if (this.fists && S) lift(S); });
    // --- keys
    const alt = { KeyJ: 'L', KeyK: 'R' }, own = { KeyJ: 'jab', KeyK: 'hook', KeyL: 'body' };
    addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey) { if (/Arrow|Space/.test(e.code)) e.preventDefault(); return; } this.keys.add(e.code);
      if (/Arrow|Space|Tab/.test(e.code) && this.enabled) e.preventDefault();
      this.act.tap(); if (!this.enabled) return;
      if (e.code === 'KeyV') this.act.view(); if (e.code === 'KeyF') this.act.kick(); if (e.code === 'KeyE' && this.fists) this.act.grab(); if (e.code === 'Escape' || e.code === 'KeyP') this.act.pause();
      if (this.easy) { if (own[e.code]) this.press(own[e.code], e.code); } else if (alt[e.code] && this.fists) { press(alt[e.code]); this.poke = performance.now() + 190; }      // a key alone is a straight; with an arrow it goes that way
    });
    addEventListener('keyup', e => {
      this.keys.delete(e.code); if (this.held && this.held.id === e.code) this.lift(this.held.k); const S = alt[e.code]; if (S && this.fists) lift(S);
    });
    addEventListener('blur', () => this.drop());
  }

  // ---- the buttons
  press(k, id) { if (k === 'cover') { this.guard = true; return; } this.held = { k, id }; if (this.play || this.gap > 0) this.next = k; else this.begin(k); }
  lift(k) { if (k === 'cover') this.guard = false; else this.held = null; }
  begin(k) { const last = this.act.last(); this.side = last ? last === 'L' ? -1 : 1 : -(this.side || 1); this.play = { k, t: 0, g: this.side, both: this.act.grips() === 2 }; this.next = null; }
  // one press is one blow; kept down it goes on at an easy pace. A knife stays in as long as the button is held, and both hands pull as long as it is
  path(dt) {
    if (!this.play) { this.gap = Math.max(0, this.gap - dt); if (this.gap <= 0 && (this.next || this.held)) this.begin(this.next || this.held.k); if (!this.play) return [0, 0]; }
    const P = this.play, [T, f] = PATH[P.k], stay = this.held && !this.next && (P.both || this.act.steel()); P.t += dt; if (P.both) { if (P.t < .30 || stay) return HAUL[P.k](P.g); } else if (P.t < T || stay) return f(Math.min(P.t, T), P.g);
    this.play = null; this.gap = this.held && !this.next ? .24 : .07; return [0, 0];
  }

  pull(e) {
    const s = this.stick, R = 46, of = (d, a, b) => d < 0 ? d / a : d / b, u = of(e.clientX - s.x, s.r[0], s.r[1]), v = of(e.clientY - s.y, s.r[2], s.r[3]), l = Math.hypot(u, v), k = Math.min(1, l);
    document.getElementById('knob').style.transform = `translate(${l ? u / l * k * R : 0}px,${l ? v / l * k * R : 0}px)`;
    const g = sat((l - .16) / .84); this.move = l ? [-u / l * g, -v / l * g] : [0, 0];
  }

  steer(e) {
    const s = this.ws, R = 58, el = document.getElementById('wstick'), of = (d, a, b) => d < 0 ? d / a : d / b; let u = of(e.clientX - s.x, s.r[0], s.r[1]), v = of(e.clientY - s.y, s.r[2], s.r[3]), l = Math.hypot(u, v);
    if (l > 1.5) { const k = 1 - 1.5 / l; s.x += (e.clientX - s.x) * k; s.y += (e.clientY - s.y) * k; u -= u * k; v -= v * k; l = 1.5; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; const room = d => clamp(d - 5, 20, 58); s.r = [Math.max(s.r[0], room(s.x)), Math.max(s.r[1], room(innerWidth - s.x)), Math.max(s.r[2], room(s.y)), Math.max(s.r[3], room(innerHeight - s.y))]; }      // a thumb that runs on takes the ring along
    const k = Math.min(1, l); document.getElementById('wknob').style.transform = `translate(${l ? u / l * k * R : 0}px,${l ? v / l * k * R : 0}px)`; this.hand = l ? [-u / l * k, -v / l * k] : [0, 0];
  }
  // a mouse has no middle to spring back to: it creeps home by itself, and a quick pull stops there instead of shooting out on the far side
  drag(mx, my) { if (this.wrap > performance.now()) return; const h = this.hand, x = h[0] - mx / 150, y = h[1] - my / 150, l = Math.hypot(x, y), o = Math.hypot(h[0], h[1]); if (o > .25 && x * h[0] + y * h[1] < 0) { this.hand = [0, 0]; this.wrap = performance.now() + 90; return; } this.hand = l > 1 ? [x / l, y / l] : [x, y]; }
  pads() { if (this.noPad) return null; try { for (const g of navigator.getGamepads ? navigator.getGamepads() : []) if (g && g.connected && g.axes.length >= 4) return g; } catch { this.noPad = true; } return null; }
  // where the weapon is wanted: x to the fighter's left, y up
  weapon(dt) {
    const g = this.pads(), k = this.keys; if (g) { const x = g.axes[2], y = g.axes[3], l = Math.hypot(x, y); if (l > .12) return [-x, -y]; }
    const kx = (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0), ky = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0); if (kx || ky) { const l = Math.hypot(kx, ky); return [kx / l, ky / l]; } if (this.easy) return this.path(dt); if (this.poke > performance.now()) return [0, 1];
    if (!this.touch && !this.ws) { const q = Math.exp(-1.1 * dt); this.hand = [this.hand[0] * q, this.hand[1] * q]; } const u = this.sense || 1, [a, b] = this.hand; if (u === 1) return this.hand; const l = Math.hypot(a, b) * u; return l > 1 ? [a * u / l, b * u / l] : [a * u, b * u];
  }

  drop() { this.play = this.next = this.held = null; this.gap = 0; this.btn = { L: false, R: false }; this.hand = [0, 0]; this.ws = null; this.keys.clear(); this.move = [0, 0]; this.guard = false; this.lean = [0, 0]; this.poke = 0; this.stick = null; document.querySelectorAll('#stick,#wstick,.key').forEach(e => e.classList.remove('on')); }

  // walking in the fighter's own frame (x left+, y forward+)
  read() {
    const k = this.keys; let x = this.move[0], y = this.move[1];
    { const g = this.pads(); if (g) { const a = g.axes[0], b = g.axes[1], l = Math.hypot(a, b); if (l > .18) { x -= a; y -= b; } const B = i => g.buttons[i] && g.buttons[i].pressed, kick = B(0) || (this.fists ? false : B(5) || B(7)), st = B(9), gr = this.fists && (B(5) || B(4)); if (gr && !this.gg) this.act.grab(); this.gg = gr; this.gpGuard = this.fists && (B(6) || B(7)); if (kick && !this.gk) this.act.kick(); if (st && !this.gs) this.act.pause(); this.gk = kick; this.gs = st; } }
    if (k.size) { x += (k.has('KeyA') ? 1 : 0) - (k.has('KeyD') ? 1 : 0); y += (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0); }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    let lean = this.lean; const q = this.fists ? 0 : (k.has('KeyQ') ? 1 : 0) - (k.has('KeyE') ? 1 : 0), c = k.has('KeyC') || k.has('ControlLeft') ? 1 : 0; if (q || c) lean = [q, c];
    return { x, y, guard: this.guard || k.has('Space') || k.has('ShiftLeft') || !!this.gpGuard, lean };
  }
}
