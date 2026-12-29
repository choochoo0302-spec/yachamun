// 야차문: bare-knuckle bouts. Ties body, place, lens, sound and rules together.
import * as THREE from 'three';
import { World } from './physics.js';
import { Man } from './man.js';
import { Brawl } from './brawl.js';
import { Brawler, Blader, apart } from './brawler.js';
import { unpackClips } from './motion.js';
import { setMoves, DB } from './moves.js';
import { loadTextures } from './look.js';
import { Person, loadPerson, PERSON_FILES } from './people.js';
import { PIT } from './arena.js';
import { Garage } from './garage.js';
import { Roof } from './roof.js';
import { Factory } from './factory.js';
import { Alley } from './alley.js';
import { Hanok } from './hanok.js';
import { Beach } from './beach.js';
import { Pool } from './pool.js';
import { Port } from './port.js';
import { Scrap } from './scrap.js';
import { Chat } from './chat.js';
import { View } from './view.js';
import { Blood, Surface } from './gore.js';
import { Smear } from './smear.js';
import { Sound } from './sound.js';
import { Pad } from './pad.js';
import { FOES } from './brain.js';
import { Knife } from './knife.js';
import { Steel } from './steel.js';
import { Cheat, word } from './cheat.js';
import { GearLook } from './gearlook.js';
import { Career, RANKS, won as cash } from './career.js';
import { Hub, Doll, moves } from './hub.js';
import { Net, able, room, match } from './net.js';
import { thumbs } from './wire.js';
import { roll, verdict } from './paper.js';
import { Tape, pace } from './replay.js';
import { at, file, load } from './unpack.js';
import { sat, mix, clamp, ease } from './math.js';

const $ = id => document.getElementById(id);
// the places to fight in
const STONE = ['conc_a*', '!conc_n*'];
// grade: how bright, how hard the middle, how much colour, how dark the corners; then the tint of the shadows and of the lights
const MAPS = {
  garage: { name: '지하주차장', make: Garage, lid: 2.18, tiles: STONE, data: ['crowd', 'garage'], pics: ['crowd.webp', 'garage'], dust: [.105, .108, .108], fill: 0xe9f4ff, grade: [1.55, .20, 1.02, .36], cold: [.95, 1.0, 1.06], warm: [1.035, 1, .95], wait: '지하 3층 불 켜는 중' },
  roof: { name: '옥상', make: Roof, tiles: STONE, data: ['crowd', 'roof'], pics: ['crowd.webp', 'roof', 'sky_city.webp'], sky: 'sky_city.webp', dust: [.10, .11, .10], fill: 0xffe6c8, grade: [1.60, .20, 1.04, .40], cold: [.92, .99, 1.09], warm: [1.03, 1, .945], wait: '옥상 문 따는 중' },
  alley: { name: '비 오는 골목', make: Alley, tiles: STONE, data: ['crowd', 'alley'], pics: ['crowd.webp', 'alley'], dust: [.12, .13, .15], fill: 0xf4f0ec, grade: [2.05, .20, 1.0, .32], cold: [.94, .99, 1.07], warm: [1.025, 1, .945], wait: '비 맞으러 나가는 중' },
  factory: { name: '폐공장', make: Factory, tiles: STONE, data: ['crowd', 'factory'], pics: ['crowd.webp', 'factory', 'factory_sun'], extra: 'factory_sun', dust: [.42, .37, .30], fill: 0xfff4e4, grade: [1.05, .30, 1.04, .34], cold: [.97, 1.0, 1.04], warm: [1.03, 1, .955], wait: '공장 문 여는 중' },
  hanok: { name: '눈 오는 한옥', make: Hanok, lid: 2.40, tiles: STONE, data: ['crowd', 'hanok'], pics: ['crowd.webp', 'hanok'], dust: [.30, .33, .40], fill: 0xffe2c4, grade: [1.70, .20, 1.03, .36], cold: [.93, .99, 1.09], warm: [1.03, 1, .95], wait: '마당 눈 밟는 중' },
  beach: { name: '노을 바닷가', make: Beach, tiles: STONE, data: ['crowd', 'beach'], pics: ['crowd.webp', 'beach', 'sky_dusk.webp'], sky: 'sky_dusk.webp', dust: [.44, .33, .22], fill: 0xffe0c0, grade: [1.02, .26, 1.05, .30], cold: [.96, .99, 1.05], warm: [1.03, 1, .96], wait: '모래밭 고르는 중' },
  pool: { name: '물 뺀 수영장', make: Pool, lid: 2.44, tiles: STONE, data: ['crowd', 'pool'], pics: ['crowd.webp', 'pool'], dust: [.13, .15, .15], fill: 0xeaf6ff, grade: [1.50, .22, 1.03, .36], cold: [.92, 1.0, 1.07], warm: [1.03, 1, .955], wait: '수영장 물 빼는 중' },
  port: { name: '컨테이너 부두', make: Port, tiles: STONE, data: ['crowd', 'port'], pics: ['crowd.webp', 'port', 'sky_port.webp'], sky: 'sky_port.webp', dust: [.11, .11, .11], fill: 0xffe8cc, grade: [1.60, .20, 1.05, .38], cold: [.93, .99, 1.08], warm: [1.035, 1, .945], soft: .72, wait: '부두 뒷문 여는 중' },
  scrap: { name: '새벽 폐차장', make: Scrap, tiles: STONE, data: ['crowd', 'scrap'], pics: ['crowd.webp', 'scrap', 'sky_scrap.webp'], sky: 'sky_scrap.webp', dust: [.22, .19, .15], fill: 0xffe2c4, grade: [1.18, .25, 1.05, .34], cold: [.95, .99, 1.07], warm: [1.035, 1, .95], soft: .58, wait: '드럼통에 불 피우는 중' },
};
const ME = 'sinip', ORDER = Object.keys(FOES);
let chat;
// how each man takes the light, and the colour his arm leaves behind when it flies
const LOOK = { sinip: { smear: [.62, .40, .30], fold: .95 }, chuli: { smear: [.42, .05, .05] }, dump: { smear: [.34, .06, .05], hat: .97, tucked: 1 }, zero: { smear: [.03, .10, .40], hat: .82 }, shade: { smear: [.26, .24, .21], hat: .95 }, marathon: { smear: [.62, .38, .27] }, denim: { smear: [.08, .11, .17] }, bujang: { smear: [.62, .63, .68], tucked: 1 }, suit: { smear: [.05, .045, .04] }, cheolgeun: { smear: [.03, .17, .33] }, utong: { smear: [.60, .40, .30] }, paltosi: { smear: [.05, .045, .045] }, hopi: { smear: [.48, .32, .17], tucked: 1 }, rider: { smear: [.05, .045, .045] }, dukchi: { smear: [.04, .035, .035] }, yacha: { smear: [.34, .22, .17] } };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('yachamun.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('yachamun.' + k, JSON.stringify(v)); } catch { } } };

const G = { mode: 'fist', state: 'load', time: 0, slow: 1, stop: 0, acc: 0, last: 0, foeKey: ORDER[0], map: 'garage', data: {}, stats: null };
const coarse = matchMedia('(pointer:coarse)').matches, tier = coarse ? 1 : 2;
let life, hub, dollA, dollB;
// what can be set by hand
const CONF = { vol: .9, buzz: true, first: false, punch: 'stick', sense: 1, shake: 1, gore: 1, pix: 'auto', replay: true, free: {}, ...store.get('conf', {}) };
const tape = new Tape();
let R, scene, view, arena, fx, snd, pad, T, clips, world, me, foe, brain, myBrain, steel, brawl, net, cheat = null;
// a bout with a friend on another device. One of the two devices works it out (the host), the other one shows what it is told (the guest)
const online = () => !!(G.match && G.match.online), guest = () => online() && net.role === 'guest', hosting = () => online() && net.role === 'host', pair = () => guest() ? [foe, me] : [me, foe], ix = f => f === pair()[0] ? 0 : 1, r3 = v => Math.round(v * 1000) / 1000, r3s = L => L ? L.map(r3) : null;
const cast = (k, ...a) => { if (hosting()) net.cast(k, a); };
// what they fight with: 'fist', 'knuckle' or 'dagger'
const kind = () => G.match ? G.match.kind : 'fist', bladed = () => kind() === 'dagger', WON = { fist: 'won', knuckle: 'wonKnuckle', dagger: 'wonDagger' }, RUN = { fist: 'run', knuckle: 'runKnuckle', dagger: 'runDagger' }, mine = () => G.match && G.match.as || ME;      // whom he goes in as
const buzz = n => { if (coarse && CONF.buzz && navigator.vibrate) try { navigator.vibrate(Math.round(n)); } catch { } };

const JS = {}, PIC = {};
const cuts = {}, cut = k => cuts[k] || (cuts[k] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete cuts[k]; no(Error('cut ' + k)); }; i.src = at(`cut_${k}.webp`); }));
// the letters come with the game
const TYPE = [['Black Han Sans', 'f_head', '400'], ['Gothic A1', 'f_500', '500'], ['Gothic A1', 'f_700', '700'], ['Gothic A1', 'f_900', '900']];
const letters = () => Promise.race([Promise.all(TYPE.map(async ([n, f, w]) => { const x = new FontFace(n, await file(f + '.woff2'), { weight: w }); await x.load(); document.fonts.add(x); })).catch(e => console.warn('letters', e)), new Promise(r => setTimeout(r, 4000))]);
const person = async (k, tick) => G.data[k] || (G.data[k] = await loadPerson(k, tier < 2, tick));

const picture = n => new THREE.TextureLoader().loadAsync(at(n.includes('.') ? n : n + '.jpg')).then(x => { x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; });

async function boot() {
  if (store.get('first', null) !== null) { CONF.first = store.get('first', false); }
  waiting('불 켜는 중', MAPS[store.get('map', '')] ? store.get('map') : 'garage'); const type = letters();
  R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false });
  R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.info.autoReset = true;
  scene = new THREE.Scene(); view = new View(R, scene, tier); snd = new Sound(); chat = new Chat($('chat'), $('watch'), $('clock'));
  pad = new Pad($('view'), {
    tap: () => snd.start(), last: () => { const H = !guest() && me && me.hands; return H ? H.cur || H.last : null; }, grips: () => guest() ? me && me.hold_ || 0 : me && me.hands ? me.hands.grips : 0, steel: () => !!steel,
    kick: () => { if (online()) { net.cnt.kick++; coach('kick'); } else doKick(me); }, grab: () => { if (online()) net.cnt.grab++; else doGrab(me); }, view: flip, pause: () => pause(), look: (x, y) => { view.yawOff = clamp(view.yawOff - x * .0022, -.7, .7); view.pitchOff = clamp(view.pitchOff + y * .0022, -.4, .4); },
  });
  view.wantFirst = CONF.first; label(); document.body.dataset.kind = kind(); moves($('moves'));
  life = new Career(store, ORDER, Object.keys(MAPS)); dollA = new Doll($('dollA')); dollB = new Doll($('dollB'));
  hub = new Hub(life, { order: ORDER, me: ME, maps: MAPS, conf: CONF, now: () => G.map, foe: k => FOES[k], img: cut, tick: () => { snd.start(); snd.tick(); }, rip: () => { snd.start(); snd.rip(); buzz(18); }, page: () => { snd.start(); snd.page(); }, sheet, sign, free, tab: page, net: () => net && net.draw(), beaten: k => store.get(WON[k] || 'won', []), set, body: () => { if (me && mine() === ME) { me.act.U.bulk.value.set(...life.bulk); } }, cheat: () => { $('cheat').classList.add('show'); $('cheatno').value = ''; $('cheatno').focus({ preventScroll: true }); }, help: () => sheet('help') });
  net = new Net({ hub, order: ORDER, me: ME, maps: MAPS, foe: k => FOES[k], now: () => G.map, saved: CONF.net, keep: v => { CONF.net = v; store.set('conf', CONF); }, meet, lost: apart_, quiet: b => note(b ? `${net.pal} 쪽 연결이 흔들린다` : ''), away: b => note(b ? `${net.pal}가 잠깐 자리를 비웠다` : ''), seeking, found, warm, wants, told: v => v ? store.set('stranger', 1) : store.get('stranger', 0), power: () => tier + (navigator.hardwareConcurrency >= 8 ? .5 : 0), tick: () => { snd.start(); snd.tick(); }, note, letters: fullType }); net.bind();
  buttons(); layout(); addEventListener('resize', layout); { const again = () => { for (const t of [60, 400, 1500]) setTimeout(() => { if (innerWidth !== G.lw || innerHeight !== G.lh) layout(); }, t); }; again(); addEventListener('orientationchange', again); addEventListener('pageshow', again); }      // an iPhone tells the size of the glass a moment too late
  for (const e of ['touchend', 'click']) addEventListener(e, () => { if (snd.ready) snd.start(); }, { passive: true });      // and lets sound go on only from there, once a call has cut it off
  await type; await enter(MAPS[store.get('map', 'garage')] ? store.get('map', 'garage') : 'garage', true);
  if (room() && able) { hub.tab('net'); net.enter(room()); } else if (match() && able) { hub.tab('net'); net.ask(); }
  document.addEventListener('visibilitychange', () => { if (online()) { if (net.link) net.link.say({ k: 'away', on: document.hidden }); return; } if (document.hidden && G.state === 'fight') pause(true); });
  // a phone that was busy with something else may have thrown the whole picture away; much of it is drawn only once, so start afresh
  $('view').addEventListener('webglcontextlost', () => { if (G.state === 'fight') pause(true); });
  $('view').addEventListener('webglcontextrestored', () => { const now = Date.now(); if (now - store.get('again', 0) > 15000) { store.set('again', now); location.reload(); } });
  requestAnimationFrame(loop);
}

// the sheet that covers everything while something is fetched: in the colours of where he is going, its tabs torn off as it comes in
let shown = 0;
function waiting(t, map) { const c = roll(map), L = $('load'), T = $('loadtabs'), r = document.documentElement.style; r.setProperty('--c1', c[0]); r.setProperty('--c2', c[c.length - 1]); $('loadmsg').textContent = t; if (!T.children.length || !L.classList.contains('on')) T.replaceChildren(...Array.from({ length: 8 }, () => { const i = document.createElement('i'), b = document.createElement('b'); b.textContent = '야차문'; i.append(b); return i; })); if (!L.classList.contains('on')) { L.classList.add('on'); shown = performance.now(); } }
function progress(k) { const T = $('loadtabs').children, n = Math.min(7, Math.floor(k * 8)); for (let i = 0; i < n; i++) if (!T[i].className) { T[i].className = 'off'; T[i].style.animationDelay = `${(i % 3) * 40}ms`; } }
const arrived = async () => { const d = 260 - (performance.now() - shown); if (d > 0) await new Promise(r => setTimeout(r, d)); $('load').classList.remove('on'); if (G.state === 'title' && hub) hub.paint(hub.at === 'free' && hub.f ? hub.f.map : G.map); };

// go to one of the places, fetching only what it needs
async function enter(map, first, quiet) {
  if (G.busy || (G.map === map && !first)) return; G.busy = true; const M = MAPS[map]; waiting(M.wait, map); let ok = false;
  if (!first) await new Promise(r => setTimeout(r, 200));
  try {
    const foes = [...new Set([mine(), G.foeKey])], base = ['!cloth*', '!skin_d*', '!fold*'], tiles = [...(first ? base : []), ...M.tiles].filter(n => !T || !T[n.replace(/[!*]/g, '')]); let done = 0; const jobs = [], total = (first ? 2 : 0) + tiles.length + M.data.length + M.pics.length + foes.filter(k => !G.data[k]).length * PERSON_FILES, tick = v => { progress(++done / total); return v; };
    const get = (n, box) => box[n] ? tick(box[n]) : load(n).then(v => tick(box[n] = v));
    if (first) jobs.push(load('clips').then(v => tick(clips = unpackClips(v))), load('moves').then(v => tick(setMoves(v))));
    jobs.push(loadTextures('assets/', tiles, tick).then(o => { T = { ...T, ...o }; })); for (const n of M.data) jobs.push(get(n, JS)); for (const n of M.pics) jobs.push(PIC[n] ? tick() : picture(n).then(v => tick(PIC[n] = v))); for (const n of foes) if (!G.data[n]) jobs.push(person(n, tick));
    await Promise.all(jobs); await new Promise(r => setTimeout(r, 30));
    if (arena) arena.dispose(); G.map = map; store.set('map', map);
    const low = tier < 2; arena = new M.make(scene, T, R, { low, room: JS[map], photo: PIC[map], sky: PIC[M.sky], extra: PIC[M.extra], crowd: { data: JS.crowd, atlas: PIC['crowd.webp'] } });
    if (!fx) fx = new Blood(scene, arena, low); fx.arena = arena; fx.strands.lit(arena); view.mirror = arena.mirror || null; quality(); fx.dustC.value.setRGB(...M.dust); view.fill.color.set(M.fill); view.grade(M.grade, M.cold, M.warm, M.soft); view.lid = M.lid || 9; snd.setPlace(map); chat.place = map; set('gore', CONF.gore, true);
    if (quiet) { G.last = 0; ok = true; G.busy = false; return true; } await pairUp(G.foeKey); title(); if (first) hub.tab(store.get('tab', 'card')); G.last = 0; ok = true; arrived();
  } catch (e) { console.error(e); $('loadmsg').textContent = '불러오지 못했다. 새로고침하면 다시 해 본다'; } G.busy = false; return ok;
}

// ---- what the switches do
function set(k, v, quiet) {
  if (k === 'free') { CONF.free = { ...v }; store.set('conf', CONF); return; } CONF[k] = v; if (!quiet) store.set('conf', CONF);
  if (k === 'vol') snd.loud(v); else if (k === 'first') { view.wantFirst = v; store.set('first', v); label(); } else if (k === 'punch') punchway(); else if (k === 'sense') pad.sense = v; else if (k === 'shake') view.calm = v; else if (k === 'gore') { fx.much = v; for (const f of [me, foe]) if (f && f.act && f.act.skin) f.act.skin.much = v; } else if (k === 'pix') { store.set('q', null); view.scale = 1; quality(); layout(); }
}
function quality() {
  const q = CONF.pix === 'auto' ? store.get('q', null) : null, low = CONF.pix === 'low'; view.fixed = CONF.pix !== 'auto'; view.scale = low ? .66 : q ? clamp(q[0], .5, 1) : 1; if (view.mirror) view.mirror.on = low ? false : q ? q[1] !== false : true; view.shadeOn = low ? false : q ? q[2] !== false : view.shadeCan !== false; view.targets();
}

// which page of the menu is up decides what goes on behind it
async function page(k) {
  store.set('tab', k); const was = view.mode; if (G.state !== 'title') return; const solo = k === 'self'; view.mode = solo ? 'turn' : 'title'; if (solo) { view.turn = view.turn ?? .5; view.snapNow = was !== 'turn'; } else if (was === 'turn') { view.snapNow = true; view.orbit = 2.5; }
  hub.paint(k === 'free' && hub.f ? hub.f.map : G.map); if (foe) foe.act.group.visible = !solo; if (solo && me && (!me.up || me.hands && me.hands.grips) && !G.busy) { G.busy = true; try { await pairUp(G.foeKey); title(true); } catch (e) { console.error(e); } G.busy = false; }
}

// in a life of bouts the dead stay dead: who comes next is his brother
const named = k => online() ? { title: G.match.his } : G.match && G.match.life ? life.who(k, FOES[k]) : FOES[k];
const withh = t => t + ((t.charCodeAt(t.length - 1) - 44032) % 28 ? '과' : '와');
const live = () => G.state === 'fight' && me && me.up, floor = () => G.state === 'fight' && me && me.ground && me.state === 'down';

function layout() {
  const w = G.lw = innerWidth, h = G.lh = innerHeight, d = Math.min(devicePixelRatio || 1, tier > 1 ? 1.75 : 1.6), cap = Math.sqrt((tier > 1 ? 2.3e6 : 1.15e6) / (w * h * d * d));
  view.size(w, h, d * Math.min(1, cap) * (CONF.pix === 'high' ? 1.25 : 1)); document.body.classList.toggle('tall', h > w); if (hub && G.state === 'title') { clearTimeout(G.lay); G.lay = setTimeout(() => { if (G.state === 'title') { hub.kept.clear(); hub.draw(); } }, 180); }
}

// a phone has little room for pictures: men and places that are not in sight give theirs back (they are sent again when needed)
function frugal(key) {
  for (const k in G.data) if (k !== mine() && k !== key && G.data[k].T) for (const t of Object.values(G.data[k].T)) if (t && t.dispose) t.dispose();
  for (const k in G.data) if (k !== mine() && k !== key) { const d = G.data[k].data; for (const o of [d, d && d.wear, d && d.legs]) if (o) o.ready = null; }      // clothes laid out once more take a moment, but eight stances of cloth are a lot to keep
  const M = MAPS[G.map], keep = new Set(M.pics); for (const n in PIC) if (!keep.has(n)) PIC[n].dispose();
}

// ------------------------------------------------------------------ setting up a pair
function dispose(f) { if (!f) return; if (f.held) f.held.dispose(); scene.remove(f.act.group); f.act.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.customDepthMaterial) o.customDepthMaterial.dispose(); }); f.act.skel.dispose && f.act.skel.dispose(); f.act.skin.dispose(); f.smear.dispose(scene); }

async function pairUp(key) {
  const my = mine(); await Promise.all([person(key), person(my)]);
  frugal(key);
  dispose(me); dispose(foe); G.foeKey = key; const on_ = online(), far_ = guest(), F = FOES[key] || {}, EVEN = { power: 1, speed: 1, tough: 1.1, wind: 1.1 };
  world = new World(); world.radius = PIT; fx.clear(); arena.clean();
  const mk = (name, id, z, yaw, stat, lead, taste, form) => { const f = new Man({ world, clips, data: name === ME && !id && G.match && G.match.life ? { ...G.data[name].data, mass: G.data[name].data.mass * life.mass } : G.data[name].data, name, id, x: 0, z, yaw, stat, lead, taste, form, fx: hooks }); f.act = new Person(f, G.data[name], T, { ...LOOK[name], few: tier < 2, ...(on_ && my === key && id ? { dye: [2.3, .62, .50] } : {}) }); if (name === ME && !id && life && !on_) f.act.U.bulk.value.set(...life.bulk); f.act.U.soak.value = arena.soaked || 0; f.act.skin = new Surface(R, G.data[name].data, f.rig, tier > 1 ? 1536 : 768); f.act.skin.much = CONF.gore; f.act.U.blood.value = f.act.skin.rt.texture; f.act.targets = f.rig.caps.filter(c => /chest|belly|head|uarm|farm|thigh/.test(c.part)); f.smear = new Smear(scene, new THREE.Color(...LOOK[name].smear).multiplyScalar(arena.trail[0]), arena.trail[1]); scene.add(f.act.group); f.mo.onStep = (S, t, sp) => { const p = f.mo.feet[S].p, w = f.sole = f.sole || { L: 0, R: 0 }, on = arena.damp(p[0], p[1]);
    cast('st', ix(f), S, r3(p[0]), r3(p[1]), r3(f.mo.feet[S].yaw), r3(sp));
    // what he has stood in goes with him, fainter every step
    if (w[S] > .07) { const y = f.mo.feet[S].yaw, s = f.rig.s; arena.print(p[0] + Math.sin(y) * .035 * s, p[1] + Math.cos(y) * .035 * s, Math.atan2(Math.cos(y), Math.sin(y)), Math.min(.62, w[S] * .75), false, s); w[S] *= .74; } if (on > .16) w[S] = Math.max(w[S], Math.min(1, on * 1.1)); if (arena.soft) arena.press(p[0] + Math.sin(f.mo.feet[S].yaw) * .035, p[1] + Math.cos(f.mo.feet[S].yaw) * .035, Math.atan2(Math.cos(f.mo.feet[S].yaw), Math.sin(f.mo.feet[S].yaw)), .75, name === 'yacha' ? 1 : 0, .15 * f.rig.s); if (arena.tread) { const q = arena.tread(p[0], p[1], sat((sp - .2) / 1.6), fx); if (q > .5) w[S] *= .8; } if (f.mo.lame[S] > .25 && G.state === 'fight' && Math.random() < .7) snd.scrape(.30 * f.mo.lame[S]); if (sp > .5) { snd.foot(sat(sp / 2)); if (Math.random() < .5) fx.sand(p[0], p[1], .06 + .08 * sat(sp - .8)); } }; return f; };
  const z0 = bladed() ? 1.15 : .85, form = [18, 3]; tape.clear(); me = on_ ? mk(my, far_ ? 1 : 0, far_ ? z0 : -z0, far_ ? Math.PI : 0, EVEN, 'L', { 14: 0, 13: .12, 17: .05, 15: .16 }, form) : mk(my, 0, -z0, 0, G.match && G.match.life ? life.stat() : my === ME ? { wind: 1.1, tough: 1.12 } : { ...FOES[my].stat, wind: Math.max(1, FOES[my].stat.wind) }, 'L', { 14: 0, 13: .12, 17: .05, 15: .16 }, form); foe = on_ ? mk(key, far_ ? 0 : 1, far_ ? -z0 : z0, far_ ? 0 : Math.PI, EVEN, 'L', { 14: 0, 13: .12, 17: .05, 15: .16 }, form) : mk(key, 1, z0, Math.PI, F.stat, F.lead, F.taste, form); me.foe = foe; foe.foe = me;
  fx.people = [me.act, foe.act]; brain = null; myBrain = null; steel = null; if (cheat) { cheat.dispose(); cheat = null; }
  brawl = new Brawl(world, [me, foe], { blow, over: f => death(f), cold, woke, fading, real: () => G.state === 'fight', say: k => snd[k] && snd[k]() }); const env = arena.env && arena.env.texture;
  if (bladed()) {
    for (const f of [me, foe]) { f.knife = f.hands.steel = new Knife(f, f.mo.rear, world); f.held = new GearLook(f, 'dagger', env, scene); }
    steel = new Steel([me, foe], { fx, snd, arena, chat, view, brawl, over: f => death(f), gore: () => CONF.gore, mine: f => f === me, show: () => G.state === 'fight' || G.state === 'over', real: () => G.state === 'fight', stop: s => { G.stop = Math.max(G.stop, s); }, drag: s => { if (G.time > (G.dragAt || 0)) { G.drag = s; G.dragAt = G.time + 3.2; } }, buzz, tell: (by, where, d) => { if (by === me) count(d, `cm ${where}`, 1.5); }, last: h => { G.lastHit = { t: G.time, ...h }; } });
  } else if (kind() === 'knuckle') for (const f of [me, foe]) { f.iron = true; f.held = new GearLook(f, 'knuckle', env, scene, ORDER.indexOf(f.name) % 2 === 1); }
  terms(key); pad.arms = true; pad.fists = true; view.arms = false; chat.kind = kind();
  let rt = 0, gt = 0; world.onRope = (b, d, v) => { const f = b.owner.fighter; if (!f) return; arena.lean(f.id, b.x, b.z, Math.min(.42, d + .05), clamp(b.y, .5, 1.25)); if (G.time - rt > .5 && v > 1) { rt = G.time; snd.rope(sat(v / 3)); } };
  world.onGround = k => { if (arena.tread && k.vn < -2 && G.time - (arena.trT || 0) > .06) { arena.trT = G.time; arena.tread(k.px, k.pz, sat((-k.vn - 1) / 4), fx); } if (/foot/.test(k.p.part) && k.vn > -3) return; const v = -k.vn; if (arena.soft && G.time - (k.p.dent || 0) > .22) { k.p.dent = G.time; dent(k.p.part, k.px, k.pz, v); cast('de', k.p.part, r3(k.px), r3(k.pz), r3(v)); } if (v > 1.7 && G.time - gt > .10) { gt = G.time; thud(k.p.part, k.px, k.pz, v); cast('th', k.p.part, r3(k.px), r3(k.pz), r3(v)); } };
  view.snap(me, foe);
}

// a body comes down
const dent = (part, x, z, v) => { if (arena.soft) arena.press(x, z, Math.random() * 6.28, .30 + .5 * sat(v / 3), 2, /chest|pelvis|belly/.test(part) ? .26 : /head|thigh/.test(part) ? .15 : .09); };
const thud = (part, x, z, v) => { const w = sat((v - 1.2) / 4) * (/chest|pelvis|belly|head/.test(part) ? 1 : .45); snd.body(w); fx.sand(x, z, w); };

// what he brings from yesterday, and how the other one goes about it
function terms(key) {
  if (online()) { brain = null; me.heart = foe.heart = .3; return; }
  const M = G.match, F = FOES[key], i = ORDER.indexOf(key); brain = new (bladed() ? Blader : Brawler)(foe, { ...F.brain, grab: bladed() ? .30 : .22, mean: .35 + .45 * i / (ORDER.length - 1) }, M ? M.edge + (M.more || 0) * M.k : 1); foe.heart = i / (ORDER.length - 1); me.heart = .3;      // how often a man comes round again after the lights flicker
  if (M && M.life) { const kin = life.kin(key); if (kin) { foe.heart = Math.min(1, foe.heart + .15); brain.c.mean = Math.min(.92, brain.c.mean + .12); }      // he has somebody to pay back
    const h = M.carry || life.s.hurt, g = life.s.gear; me.rattled = h.head * .9; me.hurtBody = h.body * .7; me.arms = { L: h.armL, R: h.armR }; me.legHurt = { L: h.legL, R: h.legR }; me.wake = 1 - .42 * Math.min(1, me.rattled); me.brain = .22 * h.head; me.worn = { wrap: g.includes('wrap'), mouth: g.includes('mouth'), belt: g.includes('belt'), shoes: g.includes('shoes') }; }
}
const left = f => ({ head: Math.min(1, Math.max((f.rattled || 0) / .9, f.brain || 0) + (f.state === 'ko' ? .18 : 0)), body: Math.min(1, (f.hurtBody || 0) / 1.3), armL: f.arms.L, armR: f.arms.R, legL: f.legHurt.L, legR: f.legHurt.R });

const hooks = {
  swing: (f, k) => { const p = k ? k.pow : .7; cast('sw', ix(f), r3(p)); snd.swing(p); if (p > .3 || Math.random() < .4) snd.breath(p, f.rig.s > 1.1); },
  down: f => { if (G.state === 'title') return; cast('dn', ix(f)); if (steel && G.state === 'fight' && Math.random() < .12) steel.dropped(f); if (G.stats && G.state === 'fight') G.stats[f === me ? 'foe' : 'me'].down++; const o = f === me ? foe : me; if (o.hands && (o.hands.grips || G.time - (o.hands.last || -9) < .6)) chat.react('throw', .9); else chat.react('down', .7); arena.roar(1); snd.roar(.75); },
  rose: f => { cast('up', ix(f)); chat.react('up', .5); arena.roar(.6); snd.roar(.35); },
};

// ------------------------------------------------------------------ a blow lands
// places on the face, measured from between the eyes
const NOSTRIL = [.008, -.049, .040], LIP = [.015, -.070, .037], BROW = [.042, .015, .020];
const onHead = (f, l, flip = 1) => { const c = f.rig.eye, s = f.rig.s; return [c[0] + l[0] * s * flip, c[1] + l[1] * s, c[2] + l[2] * s]; };
function blow(e) {
  if (hosting()) cast('bl', [ix(e.by), ix(e.on), e.part, r3s(e.p), r3s(e.dir), e.zone, r3(e.force), r3(e.dmg), (e.blocked ? 1 : 0) | (e.chin ? 2 : 0) | (e.kick ? 4 : 0) | (e.ko ? 8 : 0) | (e.again ? 16 : 0) | (e.iron ? 32 : 0) | (e.dead ? 64 : 0), r3s(e.local), e.S || '', e.by.combo || 0]);
  if (steel && e.kick) steel.boot(e); if (cheat) cheat.struck(e);
  const { by, on, p, dir, zone, force, blocked, chin } = e, dmg = e.dmg * 2.2, k = sat(dmg / 17), mine = on === me, show = G.state === 'fight' || G.state === 'over';
  if (G.state === 'title') { on.hp = Math.max(on.hp, 46); }
  snd.blow(blocked ? sat(force / 9) : Math.max(.10, k), zone, blocked, e.ko); if (e.iron) snd.clack(.10 + .30 * (blocked ? sat(force / 9) : k), true);
  if (zone !== 'arm') { on.act.jolt(e.part, p, dir, blocked ? .003 : .004 + .015 * k); on.shud = { d: dir, a: (blocked ? .003 : .004 + .012 * k), t: 0 }; }
  const a = on.act, skin = a.skin, b0 = on.rig.b[e.part] || on.rig.b.head, dr = b0.undir(dir, [0, 0, 0]), h = on.rig.b.head;
  if (zone === 'head' && !blocked) {
    const raw = on.raw = Math.min(1.6, (on.raw || 0) + dmg * .019), b = sat((dmg - 3) / 14) * (.30 + .80 * raw) * (e.iron ? 1.45 : 1), side = Math.random() < .5 ? 1 : -1, at = skin.toRest('head', p), front = e.local && e.local[2] > .02 * on.rig.s;
    a.stain('head', p, 0, .20 + .55 * k, .028 + .022 * k); if (dmg > 3) a.swell(p, sat((dmg - 2) / 12));
    if (b > .02) {
      skin.burst('head', at, dr, b);
      if (dmg > (e.iron ? 4 : 9)) skin.cut('head', at, (.30 * b + .12) * (e.iron ? 1.7 : 1)); if (e.iron) { by.ironWet = Math.min(1, (by.ironWet || 0) + .35 * b); for (let i = 0; i < 2; i++) skin.mark(skin.near('head', at), b0.undir([(Math.random() - .5), 1, (Math.random() - .5)], [0, 0, 0]), .009 + .010 * k, .0022 + .002 * k, 1, 1); }
      if (front) { skin.cut('head', onHead(on, NOSTRIL, side), .25 + .7 * b); if (chin || dmg > 11) skin.cut('head', onHead(on, LIP, -side), .20 + .6 * b); }
      // it leaves by the nearest opening: the cut, the nose or the mouth
      const open = front ? on.facePos([0, chin ? -.070 : -.047, .045]) : p, src = [mix(p[0], open[0], .6), mix(p[1], open[1], .6), mix(p[2], open[2], .6)];
      const lx = h.undir([src[0] - h.x, src[1] - h.y, src[2] - h.z], [0, 0, 0]); fx.spray(src, dir, b, a, [h.vx, h.vy, h.vz], () => h.point(lx, [0, 0, 0]));
      if (b > .3) for (let i = 0; i < 1 + 3 * b; i++) { const c = on.rig.b.chest; skin.drop('chest', skin.toRest('chest', c.point([(Math.random() - .5) * .22, (.02 + .16 * Math.random()) * on.rig.s, .13 * on.rig.s], [0, 0, 0])), .0016 + .003 * Math.random()); }
      const hn = e.kick ? 'foot' + by.mo.rear : by.lastFist || 'handR', B = by.rig.b[hn]; by.act.skin.burst(hn, by.act.skin.toRest(hn, p), B.undir([-dir[0], .2, -dir[2]], [0, 0, 0]), .10 + .45 * b);
    }
    if (dmg > 5) fx.sweat(h.point([0, .05 * on.rig.s, .02], [0, 0, 0]), dir, k);
    if (dmg > 13 && on.hp < 55 && Math.random() < .30) fx.tooth(p, dir);
    if (dmg > 9 && on.state !== 'ko') snd.groan(k, on.rig.s > 1.07);
  } else if (zone === 'body' && !blocked) { a.stain(e.part === 'pelvis' ? 'belly' : e.part, p, 0, .25 + .5 * k, .055); fx.sweat(p, dir, k * .8); if (dmg > 4 && on.state !== 'ko') snd.groan(.35 + k * .5, on.rig.s > 1.07); if ((on.raw || 0) > .7 && k > .3) fx.spray(on.facePos([0, -.070, .045]), [h.dir([0, -.2, 1], [0, 0, 0])[0], .05, h.dir([0, -.2, 1], [0, 0, 0])[2]], .18, a); }
  else if (zone === 'arm') { a.stain(e.part, p, e.iron ? .35 * sat(force / 8) : 0, e.iron ? .45 : .12, e.iron ? .022 : .035); fx.sweat(p, dir, .15); }
  if (!show) return; if (!blocked && (zone !== 'arm') && dmg > 3) G.lastHit = { t: G.time, on, by, p: [...p], d: [...dir], k, zone };
  const w = blocked ? .10 + .14 * sat(force / 9) : .16 + .84 * k; view.hit(dir, w * (e.kick ? 1.2 : 1), mine);
  if (view.wantFirst && zone === 'head' && !blocked) { if (mine && dmg > 6) view.splat(1 + Math.round(3 * k), true); else if (!mine && dmg > 10) view.splat(1 + Math.round(2 * k), false); }
  // the world holds its breath for as long as the blow deserves, and a great one drags on
  G.stop = Math.max(G.stop, blocked ? .014 + .02 * sat(force / 9) : .026 + .085 * Math.pow(k, 1.2) + (e.ko ? .09 : 0));
  if (!blocked && k > .72 && !e.ko && G.time > (G.dragAt || 0)) { G.drag = .34; G.dragAt = G.time + 4.5; }
  if (k > .2) buzz(12 + 34 * k);
  { if (on.state === 'ko' && !e.ko) { if (!blocked) chat.react('finish', .35 + .3 * k); } else if (e.again) chat.react('again', .8); else if (blocked) { if (Math.random() < .4) chat.react('block', .1); } else if (zone !== 'arm') chat.react(mine ? 'hurt' : by.combo >= 3 ? 'combo' : k > .55 ? 'big' : Math.random() < .2 && (on.raw || 0) > .6 ? 'blood' : 'hit', k); }
  arena.roar(.25 + .7 * k); if (k > .42 || by.combo >= 3) snd.roar(.25 + .55 * k);
  if (G.stats && !blocked) { const s = G.stats[by === me ? 'me' : 'foe']; s.n++; s.best = Math.max(s.best, dmg); if (by === me) { s.combo = Math.max(s.combo, by.combo); if (by.combo >= 2) count(by.combo, '연타', 1.3); } }
}

// It is cold down there: every breath shows for a moment, quicker and thicker the more it has cost him
function breath(dt) {
  for (const f of [me, foe]) {
    const tired = 1 - f.wind / 100; f.puffT = (f.puffT ?? Math.random() * 2) - dt; if (f.puffT > 0 || f.dead) continue; f.puffT = (2.3 - 1.35 * tired) * (.85 + .3 * Math.random()) * (f.dying > 0 ? 1.7 : 1);
    const h = f.rig.b.head, s = f.rig.s, d = h.dir([0, -.22, 1], [0, 0, 0]), own = f === me && view.first > .5; for (let i = 0; i < 3; i++) { const p = h.point([0, -.066 * s, (.105 + .03 * i) * s], [0, 0, 0]), v = .55 + .25 * i; fx.puff(p[0], p[1], p[2], .045, .20 + .12 * tired + .03 * i, (own ? .035 : .075) * (.7 + .7 * tired), .75 + .3 * tired, 1, d[0] * v + h.vx * .3, d[1] * v + .10, d[2] * v + h.vz * .3); }
  }
}

// Someone who lies bleeding lies in it: it runs out by the spoonful and finds its own way over the floor (film.js)
function pools(dt) {
  for (const f of [me, foe]) {
    if (f.up || f.state === 'knee' && !(f.bleed > 1)) { f.pool = null; continue; } const raw = Math.max((f.raw || 0) - .45, 0); if (raw < .08) continue;
    const P = f.pool || (f.pool = { t: 0, s: 0, ml: 0 }); P.t += dt; if (P.t < .7 || (P.s -= dt) > 0) continue; P.s = .10; const h = f.rig.b.head, p = f.facePos([0, -.066, .03]); if (Math.min(h.y, p[1]) > .30) continue;
    // fast at first, then less and less; a spoonful a second out of a broken nose
    const ml = (3 + 17 * Math.min(1.2, raw)) * Math.exp(-P.ml / 260) * CONF.gore * P.s; P.ml += ml; arena.pour(p[0] + (Math.random() - .5) * .03, p[2] + (Math.random() - .5) * .03, ml, .016 + .008 * Math.random());
    // and whatever cloth he has in it drinks
    if (P.ml > 25 && (P.w = (P.w || 0) + 1) % 3 === 0) wick(f, p[0], p[2], Math.sqrt(P.ml / 4.7) * .032);
  }
}

const WICK = ['chest', 'belly', 'pelvis', 'uarmL', 'uarmR', 'farmL', 'farmR', 'thighL', 'thighR', 'chest', 'belly'], LOW = ['chest', 'belly', 'pelvis', 'uarmL', 'uarmR', 'farmL', 'farmR', 'thighL', 'thighR', 'shinL', 'shinR', 'shinL', 'shinR', 'head'];
// whoever goes down takes some of the floor with him: dust, earth, snow on whatever touched it, more where he slides
function soil(dt) {
  for (const f of [me, foe]) {
    if (f.up && f.state !== 'knee' || !f.act.skin) continue; if ((f.soilT = (f.soilT || 0) - dt) > 0) continue; f.soilT = .07; const d = MAPS[G.map].dust, W = f.act.U.dirt.value; W.set(d[0] * 1.02, d[1] * 1.02, d[2] * 1.02);
    for (let i = 0; i < 3; i++) {
      const n = LOW[Math.random() * LOW.length | 0], b = f.rig.b[n], c = b && b.caps[0]; if (!c || !c.wa) continue; const t = Math.random(), q = [0, 1, 2].map(k => c.wa[k] + (c.wb[k] - c.wa[k]) * t); if (q[1] > c.r + .022) continue;
      const v = Math.hypot(b.vx, b.vz), s = f.act.skin, r = c.r * (.75 + .75 * Math.random()), p = s.toRest(n, [q[0], q[1] - c.r, q[2]]); s.mark(s.near(n, p), [0, 1, 0], r, r * (.6 + .4 * Math.random()), Math.min(.6, .12 + .24 * v), 4);
    }
  }
}

function wick(f, x, z, R) {
  const b = f.rig.b[WICK[Math.random() * WICK.length | 0]], c = b && b.caps[0]; if (!c || !c.wa) return; const t = Math.random(), q = [0, 1, 2].map(i => c.wa[i] + (c.wb[i] - c.wa[i]) * t); if (q[1] > c.r + .05) return;
  const d = Math.hypot(q[0] - x, q[2] - z); if (d > R + c.r) return; const l = d || 1; f.act.stain(b.name, [q[0] + (x - q[0]) / l * c.r * .75, q[1] - c.r * .62, q[2] + (z - q[2]) / l * c.r * .75], .42, 0, .034 + .03 * Math.random());
}

// ------------------------------------------------------------------ out cold, awake again, dead
const big_ = f => f.rig.s > 1.07, called = (t, s) => { say(t); G.callT = s; }, tip = (t, s) => { G.tip = t; G.tipT = s; };
// out is not over: he lies there and breathes, and the other one goes on
function cold(f) {
  cast('co', ix(f));
  if (G.state !== 'fight') return; const mine_ = f === me; G.stats[mine_ ? 'foe' : 'me'].ko++; called('기절', 1.05); chat.react(mine_ ? 'mecold' : 'cold', 1); arena.roar(1); snd.roar(.9); snd.last(big_(f), .55); if (G.time > (G.dragAt || 0)) { G.drag = .5; G.dragAt = G.time + 3; }
  if (mine_) { G.taps = 0; G.pulse = 0; } else if (!steel) { const n = store.get('taughtCold', 0); if (n < 3) { store.set('taughtCold', n + 1); tip('아직 안 끝났다. 빨간 막대가 남은 숨이다', 4.5); } }
}
function woke(f) { cast('wo', ix(f)); if (G.state !== 'fight') return; snd.gasp(big_(f)); called(f === me ? '정신이 든다' : '깨어났다', .9); G.tipT = 0; chat.react('woke', 1); arena.roar(.9); snd.roar(.6); if (f === me) { view.jolt = .8; G.floorHint = 0; } }
// he will not come round any more: it is only a matter of how long the breath lasts
function fading(f) { cast('fa', ix(f)); if (G.state !== 'fight') return; f.last_ = f.dying; chat.react('fading', .9); snd.last(big_(f), .8); }
// a thumb hammering on the glass brings the player back sooner
// anywhere on the screen, any key, any button
addEventListener('pointerdown', () => rouse(), true); addEventListener('keydown', e => { if (!e.repeat && e.key !== 'Escape') rouse(); }, true);
const outCold = f => f && f.state === 'ko' && !f.dead && !(f.dying > 0) && f.downT > .3;
const wakeUp = f => { if (outCold(f)) f.out = Math.max(.03, f.out - .30 / (1 + .35 * Math.max(0, f.kos - 1))); };      // every time it is harder to come back
function rouse() { if (G.state !== 'fight' || !outCold(me)) return; if (online()) net.cnt.tap++; else wakeUp(me); G.pulse = 1; buzz(8); if ((G.taps = (G.taps || 0) + 1) % 3 === 0) snd.heart(); }

// the end of it. Nobody shouts at first
function death(f) {
  cast('ov', ix(f));
  if (G.state !== 'fight') return; G.state = 'over'; G.over = 0; G.won = f === foe; say(''); G.callT = 0; G.tipT = 0; pad.enabled = false; pad.drop(); document.body.classList.remove('play'); document.body.classList.add('hush'); if (foe.hands) for (const x of [me, foe]) { x.hands.want(false); x.hands.let_(); }
  const struck = G.lastHit && G.lastHit.on === f && G.time - G.lastHit.t < .25; if (struck) tape.mark(G.lastHit); const M = G.match, more = M && (G.won && M.k + 1 < M.foes.length); G.more = more; if (more) G.quick = true;
  chat.react(G.won ? 'win' : 'lose', 1); G.slow = struck ? .22 : .55; G.cut = view.first > .5; if (!G.cut) view.mode = 'ko'; snd.still(more ? 1.6 : 2.6); snd.last(big_(f), 1); G.hearts = [.30, 1.20, 2.45]; snd.play = false; if (!more && document.exitPointerLock) try { document.exitPointerLock(); } catch { }
}

// ------------------------------------------------------------------ screens
function say(t) { const e = $('call'), x = e.firstElementChild; if (!t) { if (e.classList.contains('show')) e.className = 'show gone'; return; } x.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'show'; }
function count(n, t, s) { const e = $('combo'), b = document.createElement('b'); b.textContent = n; e.replaceChildren(b, t); e.classList.add('show'); G.comboT = s; }
function sheet(id) { for (const e of document.querySelectorAll('.sheet')) if (e.id !== 'found') e.classList.toggle('show', e.id === id); }
function label() { $('eye').classList.toggle('own', view.wantFirst); $('eye').setAttribute('aria-label', view.wantFirst ? '1인칭 시점, 눌러서 3인칭으로' : '3인칭 시점, 눌러서 1인칭으로'); }
function flip() { set('first', !view.wantFirst); }

function title(same) {
  G.state = 'title'; if (!same) { view.mode = 'title'; view.orbit = 2.5; view.snapNow = true; } document.body.classList.remove('play', 'hush'); pad.enabled = false; sheet('title'); say(''); hub.draw(); hub.paint();
  myBrain = new Brawler(me, { ...FOES[ORDER[1]].brain, nerve: .4 }); G.slow = 1; snd.play = true; snd.heat = .05; if (!same) page(hub.at);
}

// a bout from the wall: pay, go there, fight
async function sign(c, bet) {
  if (G.busy || !life.pay(c, bet)) { sheet('title'); return; } if (net.st === 'seek') { net.leave(); note('상대 찾기는 그만뒀다'); } start({ life: true, card: c, bet, kind: c.kind, foes: c.foes, map: c.map, edge: life.edge(c) });
}
// a bout of his own: anybody he has beaten may stand in for him, and one man after the other may come
function free(f) { const i = ORDER.indexOf(f.foe), n = ORDER.length - 1, e = k => mix(.80, 1.10, k / n); start({ free: true, kind: f.kind, as: f.as === ME ? undefined : f.as, foes: f.run ? [...ORDER.slice(i), ...ORDER, ...ORDER] : [f.foe], run: f.run, more: f.run ? .012 : 0, map: f.map, edge: f.run ? .86 : e(i), pick: f }); }
// M: { kind, foes, map, edge, life?, free?, run?, as? }: one man after the other, each until somebody does not get up
async function start(M) {
  if (G.busy) return; M.k = 0; G.match = M; document.body.dataset.kind = kind(); waiting(MAPS[M.map].wait, M.map); sheet(null); if (M.map !== G.map) { G.foeKey = M.foes[0]; if (!await enter(M.map, false, true)) return; } await begin(M.foes[0]);
}
async function begin(key) {
  snd.start(); if (G.busy) return; G.busy = true; waiting(G.match.k ? '다음 사람 나오는 중' : G.data[key] ? MAPS[G.map].wait : '상대 부르는 중', G.map);
  await new Promise(r => setTimeout(r, 200)); try { await pairUp(key); progress(1); } catch (e) { console.error(e); G.busy = false; G.match = null; await home(); arrived(); $('togo').textContent = '상대를 불러오지 못했다. 다시 떼어 보라'; return; } G.busy = false;
  me.raw = foe.raw = 0; G.stats = { me: { n: 0, best: 0, combo: 0, down: 0, ko: 0 }, foe: { n: 0, best: 0, combo: 0, down: 0, ko: 0 } }; G.t0 = G.time; chat.reset(); bell();
}
// ---- with a friend: both devices fetch the same place and the same two men, and only when both have them the bell goes
const settled = async () => { for (let i = 0; i < 400 && (G.busy || G.state === 'load'); i++) await new Promise(r => setTimeout(r, 50)); };
async function meet(o) {
  await settled(); if (!net.link || net.st !== 'bout') return; if (G.state === 'replay') endrun(); $('pause').classList.remove('show'); const i = net.role === 'guest' ? 1 : 0, N = net.meets = (net.meets || 0) + 1, off = () => N !== net.meets || net.st !== 'bout' || !net.link;
  const M = G.match = { online: true, kind: o.kind, map: o.map, as: o.men[i], foes: [o.men[1 - i]], edge: 1, k: 0, my: net.name(net.mine, o.men[i]), his: net.name(net.yours, o.men[1 - i]) }; document.body.dataset.kind = kind(); document.body.classList.remove('hush'); G.state = 'load'; sheet(null); snd.start(); waiting(MAPS[M.map].wait, M.map);
  try {
    if (M.map !== G.map) { G.foeKey = M.foes[0]; if (!await enter(M.map, false, true)) throw Error('place'); } if (off()) return; waiting(`${net.pal} 부르는 중`, M.map);
    G.busy = true; await new Promise(r => setTimeout(r, 120)); await pairUp(M.foes[0]); progress(1); G.busy = false; if (off()) return; $('loadmsg').textContent = `${net.pal}를 기다리는 중`; if (!await net.both() || off()) return;
    me.raw = foe.raw = 0; G.stats = { me: { n: 0, best: 0, combo: 0, down: 0, ko: 0 }, foe: { n: 0, best: 0, combo: 0, down: 0, ko: 0 } }; G.t0 = G.time; chat.reset(); bell();
  } catch (e) { console.error(e); G.busy = false; net.leave(); await home(); arrived(); hub.tab('net'); note('불러오지 못했다. 다시 해 본다'); }
}
// the other end has gone. why: 'bye' he walked away, else the line broke
async function apart_(why) {
  if (!online()) return; const was = G.state; net.meets = (net.meets || 0) + 1; for (let i = 0; i < 400 && G.busy; i++) await new Promise(r => setTimeout(r, 50)); if (/end|over|replay/.test(was) || G.state === 'end') { if (G.state !== 'end') return; if (net.random) retab('나갔다', '상대가 없다'); else note(why === 'bye' ? '친구가 나갔다' : '연결이 끊겼다'); return; }
  const any = net.random, ran = any && why === 'bye' && was === 'fight'; if (ran) net.mark(true); $('goneback').textContent = any ? '다음 상대 찾기' : '방으로'; $('goneout').hidden = !any;
  document.body.classList.remove('play', 'hush'); pad.enabled = false; G.state = 'gone'; view.mode = 'ko'; snd.under(false); snd.play = false; $('goneword').textContent = why === 'bye' ? '도망갔다' : '끊겼다'; $('gonewhy').textContent = why === 'bye' ? `${net.pal}가 판을 두고 나갔다.${ran ? ' 이긴 것으로 친다.' : ''}` : `${net.pal} 쪽 연결이 끊어졌다.`; arrived(); sheet('gone');
}
let noteT = 0; function note(t) { const e = $('toast'); clearTimeout(noteT); if (!t) { e.classList.remove('show'); return; } e.textContent = t; e.classList.add('show'); noteT = setTimeout(() => e.classList.remove('show'), 4200); }
// names can hold any letter there is: the whole of the heavy type is only fetched for that
let whole = null; const fullType = () => whole || (whole = (async () => { const x = new FontFace('Black Han Sans', await file('f_full.woff2'), { weight: '400' }); await x.load(); document.fonts.add(x); })());

// to their places. The wounds of the last round come along
function bell() {
  const M = G.match; if (kind() !== 'fist') snd.arm(); sheet(null); document.body.classList.remove('hush'); document.body.classList.add('play'); $('myname').textContent = M.online ? M.my : M.as ? FOES[M.as].title : '나'; $('foename').textContent = named(G.foeKey).title; $('rule').textContent = M.run ? `${M.k + 1}번째` : M.foes.length > 1 ? `${M.k + 1}번째, 모두 ${M.foes.length}명` : ''; $('dots').textContent = M.card && M.card.trial ? '승급전' : ''; G.slow = 1; G.quick = false; G.still = null; G.lastHit = null;
  view.mode = 'fight'; view.first = view.wantFirst ? 1 : 0; view.snap(me, foe); view.low = 0; for (const d of view.drops) d.w = 0; G.endT = 0;
  G.state = 'ready'; G.ready = 0; G.go = 0; pad.drop(); pad.enabled = true; arrived(); say(named(G.foeKey).title); G.callT = G.tipT = 0; view.fade = 1; snd.big(); arena.roar(.7); snd.roar(.5); snd.play = true;
}
// the next of them, with whatever the last one left him
async function again() { const M = G.match; if (G.busy) return; M.k++; M.carry = left(me); const s = G.stats, t = G.t0; await begin(M.foes[M.k]); G.stats = s; G.t0 = t; }

function finish() {
  G.state = 'end'; document.body.classList.remove('hush'); const M = G.match, s = G.stats, secs = Math.max(1, Math.round((G.endT || G.time) - G.t0)), F = named(G.foeKey), arms = !!steel, dm = arms && steel.stats.get(me), df = arms && steel.stats.get(foe), key = WON[kind()], list = store.get(key, []), long = `${secs >= 60 ? Math.floor(secs / 60) + '분 ' : ''}${secs % 60}초`;
  if (G.won && !M.online && !list.includes(G.foeKey)) store.set(key, [...list, G.foeKey]); let word = G.won ? '이겼다' : M.life ? '죽다 살았다' : '죽었다', line = G.won ? `${F.title}, ${long} 만에 숨지다` : M.life ? `${F.title} 앞에서 숨만 붙어 실려 나가다` : `${F.title} 앞에서 숨지다`; const rows = [];
  if (M.life) {
    const o = life.settle(M.card, M.bet, G.won, left(me), M.foes.slice(0, M.k + (G.won ? 1 : 0)), !G.won); M.done = true; if (o.up) { word = RANKS[life.s.rank]; line = life.s.rank >= RANKS.length - 1 ? '이 판에 이름이 남았다' : '승급했다. 이제 그렇게 불린다'; } rows.push(G.won ? ['상금', cash(o.prize)] : ['잃은 참가비', cash(M.card.fee * M.bet)]); if (o.days) rows.push(['누워 있던 날', `${o.days}일`]); if (!o.up && life.s.rank < RANKS.length - 1) rows.push(['승급까지', life.ready ? '승급전 붙음' : `${life.need - life.s.pts}점`]);
  }
  if (M.run) { const n = M.k + (G.won ? 1 : 0), k = RUN[kind()], b = store.get(k, 0); if (n > b) store.set(k, n); word = n ? `${n}명` : '죽었다'; line = n ? `${n}명을 보내고 ${F.title} 앞에서 숨지다` : line; rows.push(['가장 많이', `${Math.max(n, b)}명`]); }
  rows.push(...(arms ? [['찌르기', dm.n + '번'], ['베기', dm.cuts + '번'], ['가장 깊이', Math.round(dm.deep) + 'cm'], ['찔리고 베임', df.n + df.cuts + '번']] : [['때린 주먹', s.me.n + '번'], ['맞은 주먹', s.foe.n + '번'], ['넘어뜨림', s.me.down + '번'], ['기절시킴', s.me.ko + '번']]), ['걸린 시간', long], ['최고 시청자', chat.best.toLocaleString('ko-KR') + '명']);
  if (M.online && net.random) { net.mark(!!G.won); rows.push(['온라인 전적', `${net.rec.w}승 ${net.rec.l}패`]); }
  if (rows.length > 8) rows.splice(rows.length - 3, 1);      // eight lines is what the sheet has room for
  $('stats').replaceChildren(...rows.map(([a, b]) => { const li = document.createElement('li'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; li.append(x, y); return li; }));
  const i = ORDER.indexOf(G.foeKey), next = G.won && !M.run && !M.online && i < ORDER.length - 1 ? ORDER[i + 1] : null, go = k => () => { const n = ORDER.length - 1; start({ ...M, foes: k ? [k] : M.foes, edge: k ? mix(.80, 1.10, ORDER.indexOf(k) / n) : M.edge }); }, T = M.life ? [['대진으로', '', () => { hub.tab('card'); home(); }]] : M.warm ? [['한 번 더', '컴퓨터와', () => warm(M.kind, M.as || ME)], ['나가기', net.st === 'seek' ? '계속 찾는다' : '', home]] : M.online && net.random ? [!net.on ? ['나갔다', '상대가 없다', () => { }] : ['다시 붙기', net.agn && net.agn.you ? '상대는 벌써 눌렀다' : '둘 다 누르면', () => { if (!net.on) { retab('나갔다', '상대가 없다'); return; } net.more(); if (G.state === 'end') retab('기다려', '상대가 누르면'); }], ['다음 상대', '', next], ['나가기', '', () => room_()]] : M.online ? [['다시 붙기', net.role === 'host' ? '' : '방장에게 말하기', () => { if (!net.on) { room_(); return; } if (!net.more()) { room_(); note('한 판 더 하자고 말했다'); } }], ['방으로', '', () => room_()]] : [next ? [FOES[next].title, '다음 상대와 붙기', go(next)] : ['다시 붙기', '', go()], ...(next ? [['다시 붙기', FOES[G.foeKey].title, go()]] : []), ['나가기', '', home]];
  $('endtabs').replaceChildren(...T.map(([t, u, fn]) => { const b = document.createElement('button'), x = document.createElement('b'); x.textContent = t; b.append(x); if (u) { const y = document.createElement('span'); y.textContent = u; b.append(y); } if (M.online && /다시|나갔/.test(t)) { b.dataset.re = '1'; b.disabled = net.random && !net.on; } b.addEventListener('click', () => { if (b.dataset.re && net.random) { snd.start(); snd.tick(); buzz(12); fn(); } else hub.rip(b, fn); }); return b; }));
  sheet('end'); hub.paint(G.map); const box = $('end').querySelector('.open'), px = Math.round(box.offsetWidth * Math.min(2, devicePixelRatio || 1)), pic = $('endpic'); const c = verdict({ word, line, map: G.map, frame: G.still }, px, innerWidth > innerHeight && innerHeight < 620 ? Math.round(px * pic.offsetHeight / (pic.offsetWidth || 1)) : 0); pic.replaceChildren(c); box.classList.remove('come'); void box.offsetWidth; box.classList.add('come'); snd.page(); $('endline').textContent = `${word}. ${line}`; $('endtabs').firstElementChild.focus({ preventScroll: true });
}
async function home() { G.match = null; document.body.dataset.kind = kind(); await pairUp(FOES[G.foeKey] ? G.foeKey : ORDER[0]); title(); }
// back to the paper both of them look at
async function room_() { if (net.random) net.leave(); else net.back(); hub.at = 'net'; await home(); hub.tab('net'); }

// ---- whoever is there. While he is looked for one may warm up on the machine; when he is at the door everything else stands still
let door = null;
const clockword = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
function seeking(on, n = 0, bad = '') { document.body.classList.toggle('seeking', !!on); if (on) $('seek').textContent = bad ? '다시 연결 중' : `찾는 중 ${clockword(n)}`; }
async function next() { net.leave(); hub.at = 'net'; await home(); hub.tab('net'); net.seek(); }
function warm(k, man) { const L = ORDER.slice(0, 9).filter(q => q !== man && !(G.match && G.match.foes[0] === q)); start({ free: true, warm: true, kind: k, as: man === ME ? undefined : man, foes: [L[Math.floor(Math.random() * L.length)]], map: G.map, edge: .9 }); }
// the tab for one more, once it has been pressed or there is nobody left to press it for
function retab(t, u) { const b = $('endtabs').querySelector('[data-re]'); if (!b) return; b.disabled = true; b.querySelector('b').textContent = t; const q = b.querySelector('span'); if (q) q.textContent = u; }
// he wants another one: it is written on the tab where one says yes to it
function wants() { const b = $('endtabs').querySelector('[data-re] span'); if (G.state === 'end' && b && !b.parentNode.disabled) { b.textContent = '상대는 벌써 눌렀다'; snd.tick(); buzz(12); } return true; }
async function found(o, why) {
  const s = $('found'), yes = $('foundyes'), no = $('foundno'); if (door) clearInterval(door.t);
  if (!o) { if (!door) return; const W = door; door = null; s.classList.remove('show'); if (why) note(why); if (W.held && G.state === 'pause') pause(); return; }
  const W = door = { end: performance.now() + o.secs * 1000 }; await settled(); if (door !== W) return; if (G.state === 'replay') endrun(); if (/fight|ready/.test(G.state)) { pause(true); $('pause').classList.remove('show'); W.held = true; } for (const k of ['stranger', 'dial']) $(k).classList.remove('show');
  $('foundwho').textContent = o.name; $('foundpic').src = at(`cut_${o.man}.webp`); no.style.visibility = ''; const t0 = performance.now(), word = () => { const n = Math.max(0, Math.ceil((W.end - performance.now()) / 1000)); const r = net.link && net.link.rtt; $('foundping').textContent = r ? `핑 ${Math.max(1, Math.round(r))}${r > 260 ? ', 느린 연결이다' : ''}` : ''; yes.textContent = W.said ? '상대가 누르기를 기다린다' : `붙는다 ${n}`; if (n <= 0 && !W.said) { o.no(); note('대답이 없어서 그만 찾았다'); } };
  // a thumb that was fighting a moment ago has not said yes to anything
  yes.disabled = false; yes.onclick = () => { if (W.said || performance.now() - t0 < 450) return; W.said = true; snd.start(); snd.rip(); buzz(18); yes.disabled = true; no.style.visibility = 'hidden'; word(); o.yes(); }; no.onclick = () => { if (performance.now() - t0 < 450) return; snd.tick(); o.no(); }; W.t = setInterval(word, 250); word(); s.classList.add('show'); hub.paint(G.map); snd.start(); snd.gong(); buzz(120); if (!W.held) yes.focus({ preventScroll: true });
  if (document.hidden) { const t = document.title; document.title = '상대가 잡혔다'; document.addEventListener('visibilitychange', () => { document.title = t; }, { once: true }); }
}

// ---- the last blow once more, from the side
const still = () => { const c = document.createElement('canvas'), v = $('view'), k = Math.min(1, 760 / v.width); c.width = Math.round(v.width * k); c.height = Math.round(v.height * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.dim = clamp(view.fade, .25, 1); G.still = c; };
function rerun() {
  const h = tape.hit, men = [me, foe]; tape.keep(men); G.state = 'replay'; G.rt = Math.max(tape.from, h.t - .62); G.rend = Math.min(tape.to, h.t + 1.15); G.rhit = false; G.still = null; say(''); for (const f of men) f.smear.m.visible = false; document.body.classList.remove('play', 'hush'); $('again').classList.add('on'); hub.paint(G.map); me.act.hideHead(false);
  const a = Math.atan2(h.d[0], h.d[2]), c = [h.p[0], h.p[2]], open_ = mix(1.40, 2.05, sat((1.05 - innerWidth / innerHeight) / .5)), pick = [a + open_, a - open_].map(q => [q, Math.hypot(c[0] + Math.sin(q) * 2.2, c[1] + Math.cos(q) * 2.2)]).sort((x, y) => x[1] - y[1])[0][0]; view.replay = { a: pick, side: Math.sign(Math.sin(pick - a)), p: [h.p[0] - Math.sin(a) * .20, h.p[1], h.p[2] - Math.cos(a) * .20], t: 0 }; view.mode = 'replay'; view.low = 0; view.fade = 1; view.first = 0; fx.clearAir && fx.clearAir(); G.slow = 1;
}
function rerunStep(real) {
  const h = tape.hit, d = G.rt - h.t, k = pace(d); G.rt += real * k; tape.pose(G.rt, [me, foe]); for (const f of [me, foe]) if (f.held) f.held.draw(real);
  if (!G.rhit && G.rt >= h.t) { G.rhit = true; if (h.steel) snd.stab(.9, false); else snd.blow(Math.max(.6, h.k), h.zone, false, true); arena.roar(.8); snd.roar(.4); view.jolt = .7; if (h.zone === 'head') { const b = h.on.rig.b.head; fx.spray(h.p, h.d, .35 + .5 * h.k, h.on.act, [b.vx * 0, 0, 0]); fx.sweat(h.p, h.d, .8); } }
  fx.update(real * k); arena.update(real * .4); view.replay.t += real; view.update(real, me, foe); if (arena.shade) arena.shade([me, foe]); arena.dust.uniforms.px.value = view.main.height / 700; view.render(); if (!G.still && G.rt > h.t + .030) still();
  if (G.rt >= G.rend) endrun();
}
function endrun() { if (G.state !== 'replay') return; tape.back([me, foe]); $('again').classList.remove('on'); if (!G.still) still(); view.mode = 'ko'; finish(); }

function pause(force) {
  if (online()) { if (force || !/ready|fight/.test(G.state)) return; const open = $('pause').classList.contains('show'); sheet(open ? null : 'pause'); $('pausenote').hidden = false; $('pausenote').textContent = `${net.pal}는 멈추지 않는다.${net.random ? ' 나가면 진 것으로 친다.' : ''}`; document.body.classList.toggle('play', open); pad.drop(); try { document.exitPointerLock && document.exitPointerLock(); } catch { } return; } $('pausenote').hidden = true;  if (G.state === 'fight' || G.state === 'ready') { G.was = G.state; G.state = 'pause'; pad.drop(); sheet('pause'); document.body.classList.remove('play'); try { document.exitPointerLock && document.exitPointerLock(); } catch { } } else if (G.state === 'pause' && !force) { G.state = G.was; sheet(null); document.body.classList.add('play'); G.last = performance.now(); } }

function buttons() {
  const on = (id, fn) => $(id).addEventListener('click', e => { e.preventDefault(); snd.start(); snd.tick(); fn(e); });
  on('helpback', () => sheet(G.state === 'pause' ? 'pause' : 'title')); on('eye', flip); on('hold', () => pause()); on('resume', () => pause()); on('how2', () => sheet('help')); { const go = () => { const ok = word($('cheatno').value); $('cheatno').blur(); if (!ok) { snd.tick(); $('cheatno').value = ''; note('그런 코드는 없다'); return; } $('cheat').classList.remove('show'); snd.start(); snd.gong(); if (CONF.cheat === undefined) set('cheat', 'fire'); note('치트가 풀렸다. 불꽃 주먹과 총을 고를 수 있다'); hub.kept.clear(); hub.draw(); }; on('cheatgo', go); on('cheatno_', () => $('cheat').classList.remove('show')); $('cheatno').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') go(); }); }
  on('pausepunch', () => { snd.tick(); set('punch', CONF.punch === 'button' ? 'stick' : 'button'); }); on('skip', endrun);
  on('goneback', () => net.random ? next() : room_()); on('goneout', () => room_());
  on('quit', async () => { if (online()) { if (net.random && G.state === 'fight') net.mark(false); net.leave(); net.meets++; G.state = 'load'; sheet(null); await room_(); return; }  const M = G.match; if (M && M.life && !M.done) life.settle(M.card, M.bet, false, left(me), M.foes.slice(0, M.k)); await home(); });
  // his own body turns with the finger
  const t = $('turn'); let x = null; t.addEventListener('pointerdown', e => { x = e.clientX; try { t.setPointerCapture(e.pointerId); } catch { } }); t.addEventListener('pointermove', e => { if (x === null) return; view.turn = (view.turn || 0) - (e.clientX - x) * .011; view.spin = 0; x = e.clientX; }); for (const k of ['pointerup', 'pointercancel']) t.addEventListener(k, () => { x = null; });
  snd.loud(CONF.vol); punchway(); pad.sense = CONF.sense; view.calm = CONF.shake;
}

// short hints that leave once the player has done the thing
const BLADEHINTS = [['up', '오른쪽 화면을 위로 튕기면 찌른다. 손을 떼면 칼을 도로 뺀다', '마우스 버튼을 누른 채 위로 밀면 찌르고, 놓으면 칼을 뺀다', '찌르기를 누르면 찌르고, 손을 떼면 칼을 도로 뺀다', '왼쪽 클릭이나 J로 찌르고, 놓으면 칼을 뺀다'], ['side', '옆으로 뺐다가 반대쪽으로 그으면 벤다', '누른 채 옆으로 뺐다가 반대쪽으로 그으면 벤다', '베기를 누르면 옆으로 긋는다', '오른쪽 클릭이나 K는 베기다'], ['down', '아래로 튕기면 배와 허벅지를 찌른다', '누른 채 아래로 밀면 배와 허벅지를 찌른다', '배를 누르면 배와 허벅지를 찌른다', 'L을 누르면 배와 허벅지를 찌른다'], ['grab', '붙어서 잡기를 누르면 빈손으로 칼 든 팔을 붙든다', '붙어서 E를 누르면 빈손으로 칼 든 팔을 붙든다']];
const HINTS = [['guard', '오른쪽 화면을 누르고 가만히 있으면 얼굴을 감싼다', '스페이스를 누르면 얼굴을 감싼다', '막기를 누르고 있으면 얼굴을 감싼다', '스페이스를 누르면 얼굴을 감싼다'], ['up', '누른 채 위로 튕기면 스트레이트. 계속 튕기면 두 손이 번갈아 나간다', '마우스 버튼을 누른 채 위로 밀면 그 손이 나간다', '주먹을 연달아 누르면 두 손이 번갈아 나간다', '왼쪽 클릭이나 J를 누르면 두 손이 번갈아 나간다'], ['side', '옆으로 뺐다가 반대쪽으로 돌리면 훅. 빠를수록 세다', '옆으로 뺐다가 반대쪽으로 돌리면 훅. 빠를수록 세다', '훅을 누르면 주먹이 옆에서 돌아 들어간다', '오른쪽 클릭이나 K는 훅이다'], ['down', '아래로 튕기면 몸통을 친다', '아래로 밀면 몸통을 친다', '몸통을 누르면 배를 친다', 'L을 누르면 배를 친다'], ['grab', '붙어서 잡기를 누르면 멱살을 잡는다. 오른쪽 화면으로 끌어 넘긴다', '붙어서 E를 누르면 멱살을 잡는다. 마우스로 끌어 넘긴다', '붙어서 잡기를 누르면 멱살을 잡는다. 넘기기를 누르고 있으면 넘어뜨린다', '붙어서 E를 누르면 멱살을 잡는다. J를 누르고 있으면 넘어뜨린다']];
const TAUGHT = () => bladed() ? 'taughtDagger' : 'taughtHands';
function coach(what, x = 0, y = 0) { if (G.hint === undefined) return; const h = (bladed() ? BLADEHINTS : HINTS)[G.hint]; if (!h) return; const ok = h[0] === what; if (ok) { G.hint++; G.hintT = .9; } }
function hints(dt) {
  if (me.state === 'ko') { const b = me.dying <= 0 && me.downT > .5; if (b) $('hint').textContent = pad.touch ? '화면을 빠르게 두드려 정신을 차린다' : '아무 키나 빠르게 눌러 정신을 차린다'; $('hint').classList.toggle('show', b); G.outHint = true; return; } if (G.outHint) { G.outHint = false; $('hint').classList.remove('show'); }
  if (G.tipT > 0) { G.tipT -= dt; $('hint').textContent = G.tip; $('hint').classList.toggle('show', G.tipT > 0); return; }
  if (floor()) { if (!G.floorHint) { const n = store.get('taughtFloor', 0); G.floorHint = n < 3 ? 2 : 1; if (n < 3) store.set('taughtFloor', n + 1); } if (G.floorHint === 2 && me.downT > .7) { $('hint').textContent = pad.touch ? `왼쪽은 기어서 도망, ${pad.easy ? '주먹을 누르면' : '오른쪽을 튕기면'} 누워서 차고 때린다. 잡기는 다리를 붙든다` : `WASD는 기어서 도망, ${pad.easy ? '클릭하면' : '마우스를 튕기면'} 누워서 차고 때린다. E는 다리를 붙든다`; $('hint').classList.add('show'); } return; }
  if (steel && me.knife.lost && me.up) { G.emptyT = (G.emptyT || 0) + dt; if (G.emptyT < 6) { $('hint').textContent = pad.touch ? '칼을 놓쳤다. 떨어진 데로 가서 줍기를 누른다' : '칼을 놓쳤다. 떨어진 데로 가서 E를 누른다'; $('hint').classList.add('show'); return; } } else if (G.emptyT) { G.emptyT = 0; $('hint').classList.remove('show'); }
  if (G.floorHint) { G.floorHint = 0; $('hint').classList.remove('show'); }
  if (G.hint === undefined) return; if (G.hintT > 0) { G.hintT -= dt; $('hint').classList.remove('show'); return; }
  const h = (bladed() ? BLADEHINTS : HINTS)[G.hint]; if (!h) { G.hint = undefined; store.set(TAUGHT(), true); $('hint').classList.remove('show'); return; } $('hint').textContent = h[(pad.easy && h[3] ? 2 : 0) + (pad.touch ? 1 : 2)]; $('hint').classList.add('show');
}

// two thumbs, two hands: the left one walks, the right one is a fist. Resting it on the glass is a guard, pushing it is a blow
function fistwork(dt, M = me, P = pad, C = G) {
  const i = P.read(), y = M.mo.yaw, s = Math.sin(y), c = Math.cos(y), H = M.hands; if (!M.up) { if (M.state === 'ko') { const g = P.pads(), n = g ? g.buttons.filter(b => b.pressed).length : 0; if (n > (C.padN || 0)) rouse(); C.padN = n; } M.walk(0, 0); for (const S of ['L', 'R']) H.drive(S, 0, 0, false); M.cover_ = false; if (floorOf(M)) onfloor(i, P.weapon(dt), M, C, M === me && P === pad ? camYaw() : P.s.cam); return; }
  if (H.fetch) { const g = H.fetch.p, p = M.pos(), dx = g[0] - p[0], dz = g[2] - p[2], d = Math.hypot(dx, dz) || 1, v = clamp((d - .26) * 4, 0, 1.3); M.walk(dx / d * v, dz / d * v); for (const S of ['L', 'R']) H.drive(S, 0, 0, false); M.cover_ = false; P.weapon(dt); return; }
  const h = P.weapon(dt), r = Math.hypot(h[0], h[1]), both = H.grips === 2, mouse = P.btn.L || P.btn.R; if (M === me && cheat && cheat.gun && !both) cheat.hold(H, h, dt); else if (steel && H.steel) H.single(mouse || !P.btn || P.touch || P.ws || P.play ? h[0] : 0, mouse || P.touch || P.ws || P.play ? h[1] : 0, dt); else if (mouse && !both) { for (const S of ['L', 'R']) H.drive(S, h[0], h[1], P.btn[S]); H.pullBy(0, 0); } else H.single(h[0], h[1], dt);
  const guard = (i.guard || P.ws && r < .24 && G.time - (C.lastBlow || -9) > .22 || mouse && r < .16) && !both; if (H.h.L.live > 0 || H.h.R.live > 0) C.lastBlow = G.time; M.cover_ = !!guard;
  const k = (H.grips ? .62 : guard ? .72 : 1) * (M.heldBy ? .7 : 1), f = i.y * (i.y > 0 ? 1.45 : 1.25) * k, l = i.x * 1.2 * k; M.walk(s * f + c * l, c * f - s * l);
  // the left stick snapped back: a hop out of reach; snapped to the side: the head goes off the line
  C.hopT = (C.hopT || 0) - dt; const m = Math.hypot(i.x, i.y); if (m < .4) C.hopA = G.time; else if (m > .85 && G.time - (C.hopA ?? -9) < .13 && C.hopT < 0 && M.wind > 8 && !H.grips) { if (i.y < -.75) { C.hopT = .7; M.wind -= 5; M.mo.hop = .22; M.mo.dodge = [-s * 2.3, -c * 2.3]; snd.foot(.8); } else if (Math.abs(i.x) > .8) { C.hopT = .5; M.wind -= 3; C.slipT = .30; C.slipX = Math.sign(i.x); snd.foot(.5); } } C.slipT = Math.max(0, (C.slipT || 0) - dt); M.lean(C.slipT > 0 ? C.slipX * .95 : i.lean[0], C.slipT > 0 ? .25 : i.lean[1]);
  if (M !== me) return; if (h[1] > .75) coach('up'); if (h[1] < -.7) coach('down'); if (Math.abs(h[0]) > .8) coach('side'); if (guard) coach('guard'); if (H.grips) coach('grab');
}

// down there the same thumbs do what is left to do: the left one drags him away, a flick of the right one is a heel or a fist from below
const fwd = new THREE.Vector3(), camYaw = () => { view.cam.getWorldDirection(fwd); return Math.atan2(fwd.x, fwd.z); };
function onfloor(i, h, M, C, cam) {
  const A = M.ground.ask, r = Math.hypot(h[0], h[1]); if (Math.hypot(i.x, i.y) > .35) { const s = Math.sin(cam), c = Math.cos(cam); A.move = [s * i.y + c * i.x, 0, c * i.y - s * i.x]; }
  if (r > .6) { if (!C.flick) { C.flick = true; A.hit = 1; } } else if (r < .35) C.flick = false;
}
// the two buttons
const floorOf = f => G.state === 'fight' && f && f.ground && f.state === 'down', liveOf = f => G.state === 'fight' && f && f.up;
function doKick(f) { if (floorOf(f)) f.ground.ask.kick = 1; else if (liveOf(f) && f.kickOut() && f === me) coach('kick'); }
function doGrab(f) { if (floorOf(f)) { f.ground.ask.grab = 1; return; } if (!liveOf(f) || !f.hands) return; const H = f.hands; if (f.near_ && !H.fetch) { H.fetch = { t: 0, p: f.held.loose.g }; return; } if (H.grips || H.wish) H.want(false), H.let_(); else H.want(true); }

// ------------------------------------------------------------------ one step of the world
// what the word has unlocked: against the machine only, with bare hands or the knuckles
function cheats() {
  const k = CONF.cheat && !online() && !steel && G.state !== 'title' ? CONF.cheat : ''; if ((cheat ? cheat.k : '') === k && (!cheat || cheat.me === me)) return; if (cheat) { cheat.dispose(); cheat = null; } if (!k) return;
  const env = arena.env && arena.env.texture; cheat = new Cheat(k, { scene, view, snd, brawl, me, env, low: tier < 2, foe: () => foe, tip: (t, s) => tip(t, s), real: () => G.state === 'fight' }); if (k === 'gun') tip(pad.easy ? '쏘기는 몸통, 머리와 다리는 따로 누른다' : '위로 튕기면 몸통, 옆은 머리, 아래는 다리를 쏜다', 5);
}
function step(dt) {
  G.time += dt;
  if (G.state === 'fight') {
    if (online()) { net.near.add(thumbs(pad, dt, camYaw(), net.cnt)); for (const [f, P, C] of [[me, net.near, net.cn], [foe, net.far, net.cf]]) { const o = P.next(); if (o.grab & 1) doGrab(f); if (o.kick) doKick(f); for (let i = 0; i < Math.min(4, o.tap); i++) wakeUp(f); fistwork(dt, f, P, C); } }
    else { fistwork(dt); brain.update(dt); }
  } else if (G.state === 'title' && hub.at === 'self') { for (const f of [me, foe]) { f.walk(0, 0); if (f.hands) { f.cover_ = false; f.hands.want(false); for (const S of ['L', 'R']) f.hands.drive(S, 0, 0, false); } } }
  else if (G.state === 'title') { brain.update(dt); myBrain.update(dt); me.wind = Math.max(me.wind, 50); foe.wind = Math.max(foe.wind, 50); for (const f of [me, foe]) if (f.floored) f.struggle = 1; }
  else if (G.state === 'ready' || G.state === 'gone') { for (const f of [me, foe]) { f.walk(0, 0); for (const S of ['L', 'R']) f.hands.drive(S, 0, 0, false); } }
  else if (G.state === 'over') { const w = G.won ? me : foe; if (w.up) apart(w, w.foe); else w.walk(0, 0); w.guard(false); w.spent = G.over > .8; if (w.hands) for (const S of ['L', 'R']) w.hands.drive(S, 0, 0, false); if (w.mo.strike && w.mo.strike.state === 'load') w.mo.strike = null; }
  for (const f of [me, foe]) { const k = f.mo.strike; if (k && k.state === 'go') f.lastFist = 'hand' + k.S; if (f.hands) for (const S of ['L', 'R']) if (f.hands.h[S].live > 0) f.lastFist = 'hand' + S; }
  me.byHand = G.state === 'fight'; if (online()) foe.byHand = me.byHand; me.update(dt); foe.update(dt); world.step(dt); me.after(dt); foe.after(dt); brawl.update(dt); if (steel) steel.update(dt); cheats(); if (cheat) cheat.update(dt); handwork();
  for (const f of [me, foe]) f.comboT = Math.max(0, f.comboT - dt);
}

// what the hands did this instant, for the ear
function handsound(f, e) { if (e.kind === 'swing') { snd.swing(.25 + .6 * e.big); if (Math.random() < .25 + .5 * e.big) snd.breath(.3 + .5 * e.big, f.rig.s > 1.1); } else if (e.kind === 'grab') { snd.cloth(.6, e.part === 'neck'); if (G.state === 'fight' && Math.random() < .7) chat.react(e.part === 'neck' ? 'choke' : 'grab', .2); } else if (e.kind === 'let') { snd.cloth(.25); f.hands.last = G.time; } else if (e.kind === 'groan') { if (G.state === 'fight') snd.groan(e.big * .7, f.rig.s > 1.07); } else if (e.kind === 'scrape') snd.scrape(e.big); else if (e.kind === 'push') { snd.cloth(.7); snd.breath(.8, f.rig.s > 1.1); } }
function handwork() {
  for (const f of [me, foe]) for (const e of f.hands.events.splice(0)) { if (G.state === 'title') continue; cast('ha', ix(f), e.kind, r3(e.big || 0), e.part || ''); handsound(f, e); }
  if (G.state === 'fight') for (const f of [me, foe]) {      // what he still tries down there does not go unseen
    const g = f.ground, k = g.act && g.act.k; if (k !== f.didLast) { f.didLast = k; const w = k === 'crawl' || k === 'scoot' ? 'crawl' : k === 'hold' ? 'leg' : k === 'stamp' || k === 'swing' || k === 'shove' ? 'below' : null; if (w && G.time > (G.sawT || 0) && Math.random() < .6) { G.sawT = G.time + 2.2; chat.react(w, w === 'leg' ? .6 : .3); arena.roar(.45); cast('re', w, w === 'leg' ? .6 : .3); } } if (g.slips > (f.slipN || 0)) { chat.react('slip', .7); arena.roar(.7); snd.roar(.4); } f.slipN = g.slips;
  }
  grabKey(me.hands.grips, me.hands.wish);
}
// the right thumb's stick or its buttons; and what the buttons are called just now
function punchway() { const b = CONF.punch === 'button'; pad.drop(); pad.easy = b; document.body.dataset.punch = b ? 'button' : 'stick'; $('pausepunch').textContent = b ? '주먹 조작: 버튼' : '주먹 조작: 조이스틱'; }
const KEYS = { fist: { jab: '주먹', hook: '훅', body: '몸통' }, steel: { jab: '찌르기', hook: '베기', body: '배' }, gun: { jab: '쏘기', hook: '머리', body: '다리' }, both: { jab: '넘기기', hook: '밀기', body: '' } };
function keynames(m) { if (m === G.keys_) return; G.keys_ = m; for (const b of $('keys').children) { const t = KEYS[m][b.dataset.p]; if (t !== undefined) { b.textContent = t; b.hidden = !t; } } }
function grabKey(grips, wish) { if (G.state !== 'fight') return; keynames(grips === 2 ? 'both' : steel ? 'steel' : cheat && cheat.gun ? 'gun' : 'fist'); const g = grips || wish || me.near_; $('grab').classList.toggle('on', !!g); const t = me.near_ ? '줍기' : grips ? '놓기' : '잡기'; if ($('grab').textContent !== t) $('grab').textContent = t; }

function rules(dt) {
  arena.mood = G.state === 'fight' ? foe.dying > 0 || me.dying > 0 ? .16 : .46 : G.state === 'over' ? G.over < 2.4 ? .02 : .30 : .16;      // nobody stands still while two men go at each other
  if (G.state === 'ready') { G.ready += dt; if (G.ready > 1.5 && !G.go) { G.go = 1; say('시작'); snd.gong(); arena.roar(1); snd.roar(.7); } if (G.ready > 2.1) { G.go = 0; G.state = 'fight'; if (brain) brain.reset(); if (!store.get(TAUGHT(), false)) { G.hint = 0; G.hintT = .6; } setTimeout(() => { if (G.state === 'fight') say(''); }, 500); } }
  if (G.state === 'fight') {
    hints(dt);
    const low = sat((34 - me.hp) / 34); view.low = mix(view.low, low * .85, ease(3, dt)); if (low > .1) { G.beat = (G.beat || 0) - dt; if (G.beat <= 0) { G.beat = mix(1.1, .72, low); snd.heart(); } }
    snd.heat = mix(snd.heat, sat(1.15 - Math.min(me.hp, foe.hp) / 90), ease(1, dt));
  } else { $('hint').classList.remove('show'); view.low = mix(view.low, G.state === 'over' && !G.won ? 1 : 0, ease(2, dt)); }
  if (G.callT > 0 && (G.callT -= dt) <= 0 && G.state === 'fight') say('');
  // out, the world goes dark and comes back in beats; dead, it does not come back
  { G.pulse = Math.max(0, (G.pulse || 0) - dt * 3.2); const out = me && me.state === 'ko' && (G.state === 'fight' || G.state === 'over'), f = !out ? 1 : me.dead ? mix(.50, .05, sat((G.over - .4) / 2.6)) : Math.min(1, mix(.46, .13, view.first) + .30 * G.pulse + .35 * (1 - sat(me.out / 2.5))); view.fade = mix(view.fade, f, ease(out && G.pulse > .7 ? 14 : 3.2, dt)); snd.under(!!out); }
  if (G.state === 'over') {
    G.over += dt; if (G.cut && G.over > 1.1) { G.cut = false; view.mode = 'ko'; view.first = 0; view.snapNow = true; view.orbit = me.mo.yaw + 1.1; } if (G.over > 1.5) G.slow = mix(G.slow, 1, ease(1.6, dt)); if (!G.endT || G.endT < G.t0) G.endT = G.time; if (!G.still && G.over > .2) G.keep = true;
    while (G.hearts.length && G.over > G.hearts[0]) { G.hearts.shift(); snd.heart(); }      // it beats slower, and then it does not
    if (G.over > 1.5 && G.over - dt <= 1.5) say(G.more ? `${G.match.k + 1}명째` : '숨이 멎었다'); if (G.over > 2.7 && G.over - dt <= 2.7 && G.won) { arena.roar(.9); snd.roar(.8); }
    if (G.over > (G.more ? 2.9 : 3.7) && !G.busy) { say(''); if (G.more) again(); else if (CONF.replay && !cheat && tape.hit && tape.ready(G.won ? foe : me)) rerun(); else finish(); }
  }
  if (G.comboT > 0 && (G.comboT -= dt) <= 0) $('combo').classList.remove('show');
}

// what is left of a man who is out: the bar under his name turns red and shows it
const breathLeft = f => f.dead ? 0 : Math.min(clamp(1 - Math.max(f.brain, f.inner, f.air, (f.lost_ || 0) / .60), .02, 1), f.dying > 0 ? f.dying / (f.last_ || 7) : 1);
const wounds = f => { return { head: Math.max(1 - f.wake, (f.rattled || 0) * .55, f.brain), body: Math.max((f.hurtBody || 0) / 1.4, (f.lost_ || 0) / .46), armL: f.arms.L, armR: f.arms.R, legL: f.legHurt.L, legR: f.legHurt.R }; };
function hud(dt) {
  if (G.state === 'title' || G.state === 'end') return; dollA.set(wounds(me)); dollB.set(wounds(foe)); for (const [f, id] of [[me, 'stA'], [foe, 'stB']]) { const out = f.state === 'ko', e = $(id); e.style.transform = `scaleX(${out ? breathLeft(f).toFixed(3) : f.wind / 100})`; if (f.wasOut !== out) { f.wasOut = out; e.classList.toggle('last', out); e.parentNode.classList.toggle('last', out); } } $('stA').classList.toggle('dry', me.wind < 22);
}

let slowN = 0, sumT = 0, cntT = 0, maxT = 0, upN = 0, ups = 0;
// behind paper half the pictures do, and nobody gains from more than the world has steps
const calmly = () => G.state === 'end' || G.state === 'title' && hub && hub.at !== 'self';
function loop(now) {
  requestAnimationFrame(loop); const gone = now - (G.last || 0), slow = calmly(); if (gone < (slow ? 30 : 10.5) && gone >= 0) return;
  let real = Math.min(.1, (now - (G.last || now)) / 1000); G.last = now; if (G.state === 'pause' || G.state === 'load' || !arena || !foe) return;
  frame(real); if (slow) { sumT = cntT = maxT = 0; return; }
  // give up resolution before smoothness
  sumT += real; cntT++; maxT = Math.max(maxT, real); if (cntT >= 30) {
    const a = sumT / cntT, jerk = maxT > .085 && a < .040; sumT = cntT = maxT = 0; if (document.hidden || jerk || view.fixed) return;        // one long hitch is not a slow machine
    if (a > .0235 && view.scale > .5) { upN = 0; if (++slowN >= 2 || a > .034) { slowN = 0; if (view.mirror && view.mirror.on && view.scale < .74) view.mirror.on = false; else if (view.shadeOn && view.scale < .66) view.shadeOn = false; else { view.scale = Math.max(.5, view.scale * clamp(Math.sqrt(.0185 / a), .70, .90)); view.targets(); } store.set('q', [+view.scale.toFixed(2), !view.mirror || view.mirror.on, view.shadeOn]); } }
    // a long smooth stretch earns some of it back, once
    else { slowN = 0; if (a < .0174 && view.scale < .95 && ups < 3) { if (++upN >= 24) { upN = 0; ups++; view.scale = Math.min(1, view.scale * 1.10); view.targets(); store.set('q', [+view.scale.toFixed(2), !view.mirror || view.mirror.on, view.shadeOn]); } } else upN = 0; }
  }
}

// on the guest's side: the two men stand where the host says, and what happened to them is seen and heard here as if it had happened here
function onlook(real) {
  G.time += real; G.stop = G.drag = 0; const now = performance.now(), men = [foe, me]; net.acc = Math.min(.1, net.acc + real); while (net.acc >= 1 / 60) { net.acc -= 1 / 60; if (G.state === 'fight') { fistlook(); net.pour(thumbs(pad, 1 / 60, camYaw(), net.cnt)); } } net.flush();
  if (net.play) { net.play.show(now, real, men); for (const e of net.play.due()) try { heard(e, men); } catch (x) { console.warn('heard', e && e[0], x); } } for (const f of men) f.comboT = Math.max(0, f.comboT - real); grabKey(me.hold_, me.wish_);
  const n = Math.max(1, Math.round(real * 60)); for (const f of men) f.smear.push(f, real); if (arena.props) for (let i = 0; i < Math.min(3, n); i++) arena.props.step(1 / 60, [me, foe]); rules(real); show(real, 1, real, real);
}
// the first hints still go by what the thumbs do
function fistlook() { const h = pad.weapon(0), g = pad.ws && Math.hypot(h[0], h[1]) < .24; if (h[1] > .75) coach('up'); if (h[1] < -.7) coach('down'); if (Math.abs(h[0]) > .8) coach('side'); if (g) coach('guard'); if (me.hold_) coach('grab'); }
function heard(e, men) {
  const [k, a, b, c, d, f, g] = e, M = men[a];
  if (k === 'bl') { const [by, on, part, p, dir, zone, force, dmg, fl, local, S, combo] = a, B = men[by]; B.combo = combo; if (combo) B.comboT = 1; if (S) B.lastFist = 'hand' + S; blow({ by: B, on: men[on], part, p, dir, zone, force, dmg, blocked: !!(fl & 1), chin: !!(fl & 2), kick: !!(fl & 4), ko: !!(fl & 8), again: !!(fl & 16), iron: !!(fl & 32), dead: !!(fl & 64), local, S }); }
  else if (k === 'sw') hooks.swing(M, { pow: b }); else if (k === 'dn') hooks.down(M); else if (k === 'up') hooks.rose(M); else if (k === 'ha') handsound(M, { kind: b, big: c, part: d });
  else if (k === 'st') { const q = M.mo.feet[b]; q.p = [c, d]; q.yaw = f; M.mo.onStep(b, 0, g); } else if (k === 'de') dent(a, b, c, d); else if (k === 'th') thud(a, b, c, d); else if (k === 're') { chat.react(a, b); arena.roar(.45); }
  else if (k === 'co') { M.kos++; cold(M); } else if (k === 'wo') woke(M); else if (k === 'fa') fading(M); else if (k === 'ov') { G.state = 'fight'; death(M); }
}

function frame(real) {
  if (G.state === 'replay') { rerunStep(real); return; } if (guest() && /ready|fight|over/.test(G.state)) { onlook(real); return; }
  let k = G.slow, held = 1; if (G.stop > 0) { G.stop -= real; held = .035; } else if (G.drag > 0) { G.drag -= real; held = mix(1, .30, sat(G.drag / .16)); }
  G.acc += real * k * held; let n = 0; const h = 1 / 60;
  while (G.acc >= h && n < 4) { step(h); for (const f of [me, foe]) { f.smear.push(f, h); } if (arena.props) arena.props.step(h, [me, foe]); G.acc -= h; n++; } if (n === 4) G.acc = 0; if (hosting() && /ready|fight|over/.test(G.state)) net.tick(performance.now(), [me, foe]);
  rules(real); show(real, n, h, real * k * Math.max(held, .24));
}
// how it looks. n steps of h seconds have gone by for the bodies, dt seconds for what flies about
function show(real, n, h, dt) {
  for (const f of [me, foe]) {
    const q = f.shud; if (q) { q.t += real; const a = q.a * Math.exp(-q.t * 13) * Math.cos(q.t * 175); f.rig.shake = q.t < .3 ? [q.d[0] * a, q.d[1] * a, q.d[2] * a] : null; if (q.t >= .3) f.shud = null; }
    f.act.ripple(dt); if (n || q) { f.rig.skin(); { const p = f.hands && f.hands.press; f.act.update(h * n, p && p.k > .5 && f.pain > .2 ? f.rig.b[p.w.part].point(p.w.e, [0, 0, 0]) : (f === me ? foe : me).headPos()); } if (f.held) f.held.draw(h * n, arena.env && arena.env.texture); } f.smear.draw();
  }
  if (n && CONF.replay && (G.state === 'fight' || G.state === 'over')) tape.roll(G.time, [me, foe]);
  if (n) for (const f of [me, foe]) for (const p of f.act.skin.update(h * n)) { const b = f.rig.b.head; fx.bead(p[0], p[1], p[2], b.vx * .5, Math.min(0, b.vy * .3), b.vz * .5, .0013 + .0010 * Math.random(), f.act); }
  fx.update(dt); if (CONF.gore) pools(dt); soil(dt); breath(dt); if (arena.shade) arena.shade([me, foe]); arena.update(real * Math.max(.35, G.slow)); view.update(real, me, foe);
  me.act.hideHead(view.first > .55 && view.mode === 'fight'); arena.dust.uniforms.px.value = view.main.height / 700;
  { const c = view.cam.position, r = Math.hypot(c.x, c.z); arena.beam.visible = view.first < .3 && r > (3.5 - c.y) / 4.2 * 3.4 + .35; }
  if (G.state !== 'title') chat.update(real, G.state === 'fight'); hud(real); G.info = view.render(); if (G.keep) { G.keep = false; still(); }
}

boot().catch(e => { console.error(e); $('loadmsg').textContent = '불러오지 못했다. 새로고침하면 다시 해 본다'; });
// hooks for checking the game from outside
window.yacha = { get cheat() { return cheat; }, G, MAPS, start, found, get net() { return net; }, meet, get life() { return life; }, get hub() { return hub; }, get brawl() { return brawl; }, get DB() { return DB; }, get R() { return R; }, get me() { return me; }, get foe() { return foe; }, get view() { return view; }, get arena() { return arena; }, get fx() { return fx; }, get brain() { return brain; }, get steel() { return steel; }, get pad() { return pad; }, tape, CONF, set, page, finish, free, enter, begin, frame, pause, flip, title, blow, rouse };
