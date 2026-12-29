// Two devices that find each other by a room number and then talk to one another directly. PeerJS only introduces them; after that nothing of the bout goes through a server.
const PRE = 'yachamun-room-', wait = ms => new Promise(r => setTimeout(r, ms));
// numbers that are easy to read out over the phone: five digits, the first not a nought
export const number = () => String(10000 + Math.floor(Math.random() * 90000));
export const room = () => { const m = /[#&?]room=(\d{5})/.exec(location.hash + location.search); return m ? m[1] : ''; };
export const address = code => `${location.origin}${location.pathname}#room=${code}`;

let lib = null;
const fetchLib = () => lib || (lib = new Promise((ok, no) => { if (window.Peer) { ok(window.Peer); return; } const s = document.createElement('script'); s.src = new URL('./lib/peerjs.min.js' + (window.MARKS && window.MARKS.peerjs ? '?v=' + window.MARKS.peerjs : ''), import.meta.url).href; s.onload = () => window.Peer ? ok(window.Peer) : no(Error('peerjs')); s.onerror = () => { lib = null; no(Error('peerjs')); }; document.head.append(s); }));
// for trying it at home: ?sig=port uses an introduction server on this machine
const opts = () => { const m = /[?&]sig=(\d+)/.exec(location.search), relay = /[?&]relay=1/.test(location.search); const o = { debug: 0 }; if (m && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) Object.assign(o, { host: location.hostname, port: +m[1], path: '/', secure: false }); if (relay) o.config = { iceServers: [{ urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }], iceTransportPolicy: 'relay' }; return o; };

export class Link {
  // on: { code(c), open(), say(o), fast(buf), quiet(bool), lost(why) }
  constructor(on) { this.on = on; this.rtt = 0; this.live = false; this.heard = 0; }
  peer(id) {
    return fetchLib().then(Peer => new Promise((ok, no) => {
      const p = id ? new Peer(id, opts()) : new Peer(opts()), T = setTimeout(() => { p.destroy(); no(Error('slow')); }, 14000);
      p.on('open', () => { clearTimeout(T); ok(p); }); p.on('error', e => { clearTimeout(T); if (!p.open) { if (!this.live) p.destroy(); no(Error(e.type || 'net')); } else if (this.failed) this.failed(e.type || 'net'); });
      p.on('disconnected', () => { this.cut = true; if (!p.destroyed && !this.gone && !this.loose) setTimeout(() => { if (!p.destroyed && !this.gone && p.disconnected) try { p.reconnect(); } catch { } }, 1500); });
    }));
  }
  async host() {
    for (let i = 0; ; i++) { const c = number(); try { this.p = await this.peer(PRE + c); this.code = c; break; } catch (e) { if (this.gone) return; if (e.message !== 'unavailable-id' && i > 1 || i > 5) throw e; await wait(400); } }
    if (this.gone) { this.p.destroy(); return; } this.on.code(this.code);
    this.p.on('connection', c => this.tie(c));
  }
  // a corner where one man may wait: whoever finds it empty waits there, whoever finds it taken has found him
  async wait(id) { this.loose = true; this.p = await this.peer(id); this.cut = false; if (this.gone) { this.p.destroy(); return; } this.p.on('connection', c => this.tie(c)); }
  async knock(id, ms) { this.loose = true; await this.reach(id, ms); }
  // the two have met: nobody needs to be introduced any more, and the corner is free for the next
  free() { try { if (this.p && !this.p.disconnected) this.p.disconnect(); } catch { } }
  async join(code) { this.code = code; await this.reach(PRE + code, 20000); }
  async reach(id, ms) {
    if (!this.p || this.p.destroyed || this.p.disconnected) this.p = await this.peer(); if (this.gone) { this.p.destroy(); return; }
    await new Promise((ok, no) => { const T = setTimeout(() => no(Error('no-answer')), ms); this.failed = t => { clearTimeout(T); no(Error(t)); }; const c = this.p.connect(id, { reliable: true, serialization: 'json', metadata: { v: 1 } }); this.tie(c, () => { clearTimeout(T); this.failed = null; ok(); }); });
  }
  tie(c, done) {
    if (!this.live) this.c = c;
    c.on('open', () => {
      // two may knock at once: the first whose line stands is in, the other hears that the place is taken
      if (this.live || this.gone) { c.send({ k: 'full' }); setTimeout(() => c.close(), 400); return; } this.c = c;
      // a second lane for what is only worth something if it comes at once
      try { const f = this.f = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 211, ordered: false, maxRetransmits: 0 }); f.binaryType = 'arraybuffer'; f.onmessage = e => { this.heard = performance.now(); this.on.fast(e.data); }; } catch (e) { console.warn('fast lane', e); }
      this.live = true; this.heard = performance.now(); this.beat = setInterval(() => this.pulse(), 1000); setTimeout(() => this.pulse(), 60); setTimeout(() => this.way(), 1500); done && done(); this.on.open();
    });
    c.on('data', o => { if (this.c !== c) return; this.heard = performance.now(); if (!o || typeof o !== 'object') return; if (o.k === '~') { this.say({ k: '=', t: o.t }); return; } if (o.k === '=') { const r = performance.now() - o.t; this.rtt = this.rtt ? this.rtt + (r - this.rtt) * .3 : r; return; } this.on.say(o); });
    const over = why => { if (this.c !== c) return; const was = this.live; this.untie(); if (was) this.on.lost(why); }; c.on('close', () => over('left')); c.on('error', () => over('broken'));
    const watch = () => { const s = c.peerConnection && c.peerConnection.iceConnectionState; if (s === 'failed') over('broken'); }; setTimeout(() => { if (c.peerConnection) c.peerConnection.addEventListener('iceconnectionstatechange', watch); }, 0);
  }
  // back from another app: a phone cuts the line to the introduction server without a word, so the room is put up again under the same number
  wake() { const p = this.p; if (!p || p.destroyed || this.gone || this.live) return; try { if (!p.disconnected) p.disconnect(); setTimeout(() => { if (!p.destroyed && p.disconnected && !this.gone) p.reconnect(); }, 60); } catch (e) { console.warn('wake', e); } }
  // is it going round by a relay? Then it is somebody else's line, and half as many pictures will do
  async way() { try { const pc = this.c && this.c.peerConnection; if (!pc) return; const S = await pc.getStats(), by = new Map(); let pair = null; S.forEach(r => { by.set(r.id, r); if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r; }); if (!pair) return; const a = by.get(pair.localCandidateId), b = by.get(pair.remoteCandidateId); this.relay = [a, b].some(c => c && c.candidateType === 'relay'); } catch { } }
  untie() { clearInterval(this.beat); this.live = false; this.hush = false; if (this.f) try { this.f.close(); } catch { } this.f = null; this.c = null; }
  pulse() { if (!this.live) return; this.say({ k: '~', t: performance.now() }); const q = performance.now() - this.heard, h = q > 3500; if (h !== !!this.hush) { this.hush = h; this.on.quiet(h); } if (q > (this.patience || 25000)) { const c = this.c; this.untie(); try { c.close(); } catch { } this.on.lost('silent'); } }
  say(o) { if (this.c && this.c.open) try { this.c.send(o); } catch (e) { console.warn('say', e); } }
  dash(b) { const f = this.f; if (f && f.readyState === 'open' && f.bufferedAmount < 30000) try { f.send(b); } catch { } }
  // is somebody at the door who has not got in yet?
  get busy() { return !!this.c && !this.c.open; }
  // now: a phone that is put away stops the page at once, and what is not let go of by then stays taken for a minute and a half
  close(now) { this.gone = this.cut = true; const c = this.c, p = this.p, end = () => { try { p && p.destroy(); } catch { } }; this.untie(); try { c && c.close(); } catch { } if (now) end(); else setTimeout(end, 300); }
}
