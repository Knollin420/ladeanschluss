import { newMatch, step, roleOf, actionFor, figY, roundPoints, newRound, BIT, DET, THIEF, NEED, ROUNDS, TPS, READY_T } from './core.js';
import { makeAI } from './ai.js';
import { draw } from './draw.js';
import { play, unlock, toggleSound, soundOn } from './sound.js';

const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* privater Modus */ } } };
const K = 3, view = $('view').getContext('2d');
view.imageSmoothingEnabled = false;
const STEP = 1000 / TPS;

// ---------- Eingabe ----------
let bits = 0; const keys = new Set(); let padBits = 0, jumpOn = false, actOn = false;
const KEY = { ArrowLeft: BIT.L, KeyA: BIT.L, ArrowRight: BIT.R, KeyD: BIT.R, ArrowUp: BIT.U, KeyW: BIT.U, ArrowDown: BIT.D, KeyS: BIT.D, Space: BIT.JUMP, KeyE: BIT.ACT, Enter: BIT.ACT };
const readInput = () => { bits = padBits | (jumpOn ? BIT.JUMP : 0) | (actOn ? BIT.ACT : 0); for (const c of keys) bits |= KEY[c]; };
addEventListener('keydown', e => { if (!$('game').hidden && KEY[e.code] && e.target.tagName !== 'BUTTON') { keys.add(e.code); e.preventDefault(); readInput(); } });
addEventListener('keyup', e => { keys.delete(e.code); readInput(); });
const pad = $('pad'); let padId = null;
function padMove(e) {
  const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  const a = Math.abs(x), b = Math.abs(y);
  padBits = Math.hypot(x, y) < .09 ? 0 : a > b * .8 ? (x > 0 ? BIT.R : BIT.L) : (y > 0 ? BIT.D : BIT.U);
  const n = Math.max(1, Math.hypot(x, y) / .3);
  pad.querySelector('b').style.transform = `translate(${x / n * 170}%,${y / n * 170}%)`;
  readInput();
}
const padEnd = e => { if (e.pointerId !== padId) return; padId = null; padBits = 0; pad.querySelector('b').style.transform = ''; readInput(); };
pad.addEventListener('pointerdown', e => { e.preventDefault(); padId = e.pointerId; try { pad.setPointerCapture(padId); } catch { /* egal */ } padMove(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === padId) padMove(e); });
for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, padEnd);
function hold(el, set) {
  const off = () => { set(false); el.classList.remove('on'); readInput(); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); set(true); el.classList.add('on'); readInput(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, off);
}
hold($('jump'), v => { jumpOn = v; }); hold($('act'), v => { actOn = v; });
function releaseAll() { keys.clear(); padBits = 0; jumpOn = actOn = false; padId = null; pad.querySelector('b').style.transform = ''; readInput(); }
addEventListener('blur', releaseAll);
addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
addEventListener('pointerdown', unlock, true); addEventListener('touchend', unlock, true);
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------- Bildschirme ----------
function show(id) { for (const s of ['home', 'lobby', 'game']) $(s).hidden = s !== id; if (id !== 'game') releaseAll(); }
let lock = null;
async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* nicht erlaubt */ } }

// ---------- Spiel ----------
// G: { mode, me, m (angezeigter Stand), auth (letzter Serverstand), ai, off, ... }
let G = null;
const fresh = o => ({ off: [[0, 0], [0, 0]], tick: 0, hist: [], inputs: [0, 0], score: [0, 0], over: false, ...o });
function solo(role) {
  leaveRoom();
  // Übungspartie: Runde 1 beginnt in der gewählten Rolle, dann wird getauscht.
  G = fresh({ mode: 'solo', me: role === DET ? 0 : 1, m: newMatch(0) });
  G.ai = [makeAI(DET), makeAI(THIEF)];
  begin();
}
function begin() { show('game'); before = null; awake(); }

function localStep() {
  if (G.mode === 'solo') {
    const foe = 1 - G.me, fr = roleOf(G.m, foe), inp = [0, 0];
    inp[G.me] = bits; inp[foe] = G.ai[fr](G.m.s);
    step(G.m, inp); G.score = G.m.score; G.over = G.m.over;
    return;
  }
  G.tick++; G.hist[G.tick % 256] = bits;
  if (bits !== G.sent || G.tick - G.sentAt > 120) { G.sent = bits; G.sentAt = G.tick; send({ k: 'i', b: bits, t: G.tick }); }
  if (!G.hold) predict(bits);
}
// Eigene Bewegung sofort zeigen; ob jemand gefasst wurde, entscheidet nur der Server.
function predict(own) {
  if (G.frozen || G.ahead > 45) return;
  G.ahead++;
  const inp = G.inputs.slice(); inp[G.me] = own;
  step(G.m, inp);
  if (G.auth === 'play' && G.m.s.phase === 'end') { G.m.s.phase = 'play'; G.frozen = true; }
}
function snapshot(o) {
  const old = G.m && G.m.round === o.m.round && G.m.no === o.m.no ? G.m.s.p.map((p, i) => [p.x + G.off[i][0], figY(G.m.s, p) + G.off[i][1]]) : null;
  G.m = o.m; G.auth = o.m.s.phase; G.inputs = o.i; G.hold = o.h; G.frozen = false; G.ahead = 0;
  G.score = o.m.score.slice(); G.over = o.m.over;
  const [at, since] = o.a[G.me], n = Math.max(0, Math.min(30, G.tick - at - since));
  if (!o.h && !o.m.over) for (let j = n - 1; j >= 0; j--) predict(G.hist[(G.tick - j + 256) % 256] ?? 0);
  G.ahead = 0;
  G.off = G.m.s.p.map((p, i) => {
    if (!old) return [0, 0];
    const dx = old[i][0] - p.x, dy = old[i][1] - figY(G.m.s, p);
    return Math.hypot(dx, dy) > 30 ? [0, 0] : [dx, dy];
  });
}

// Töne aus dem Unterschied zweier Bilder ableiten, damit Vorhersage und Server gleich klingen.
let before = null;
function effects(s, role) {
  const now = { got: s.got, door: s.door, sh: s.sh.length, ph: s.phase, sec: Math.ceil(s.time / TPS), p: s.p.map(p => ({ j: p.z > 0, st: p.stun > 20, tb: p.tube > 0, h: p.hid > 0 })) };
  const b = before; before = now;
  if (!b) return;
  if (now.door >= 0 && b.door < 0) play('door'); else if (now.got > b.got) play('loot');
  if (now.sh > b.sh) play('gate');
  if (now.ph === 'end' && b.ph !== 'end') { play(s.res?.win === role ? 'win' : 'lose'); try { navigator.vibrate?.(120); } catch { /* egal */ } }
  if (now.ph === 'play' && now.sec !== b.sec && now.sec <= 10) play('tick');
  now.p.forEach((p, i) => {
    const o = b.p[i];
    if (i === role && p.j && !o.j) play('jump');
    if (p.st && !o.st) play('stun');
    if (i === role && p.tb && !o.tb) play('tube');
    if (i === role && p.h && !o.h) play('hide');
  });
}

const WHY = { gefasst: 'Der Dieb wurde gefasst.', versteck: 'Der Dieb saß im Kleiderständer.', zeit: 'Die Zeit ist um, die Polizei ist da.', flucht: 'Der Dieb ist mit der Beute entkommen.' };
const LABEL = { versteck: 'Verstecken', raus: 'Rauskommen', rohr: 'Rohrpost', suchen: 'Durchsuchen', gitter: 'Rollgitter' };
const text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
function hud(role) {
  const s = G.m.s, sec = Math.ceil(s.time / TPS);
  text('who', role === DET ? 'Detektiv' : 'Dieb');
  text('loot', s.door >= 0 ? 'Tür offen!' : `Beute ${s.got}/${NEED}`);
  text('clock', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`); $('clock').className = sec <= 10 ? 'low' : '';
  const a = s.phase === 'play' ? actionFor(s, role) : null;
  text('act', a ? LABEL[a] : role === DET && s.cd > 0 ? `Gitter in ${Math.ceil(s.cd / TPS)}` : 'Aktion');
  $('act').className = (a ? '' : 'off') + (actOn ? ' on' : '');
  const score = `Du ${G.score[G.me]} : ${G.score[1 - G.me]} ${G.mode === 'solo' ? 'Computer' : 'Gegner'}`;
  $('card').hidden = s.phase === 'play' && !G.over;
  if (G.over) {
    const d = G.score[G.me] - G.score[1 - G.me];
    text('cardTitle', d > 0 ? 'Du hast gewonnen!' : d < 0 ? 'Diesmal verloren' : 'Unentschieden');
    text('cardText', 'Die Partie ist zu Ende.'); text('cardScore', score);
  } else if (s.phase === 'ready') {
    text('cardTitle', role === DET ? 'Du bist der Detektiv' : 'Du bist der Dieb');
    text('cardText', role === DET ? 'Fang den Dieb, bevor er mit der Beute verschwindet.' : `Hol ${NEED} Beutestücke und flieh durch die grüne Tür.`);
    text('cardScore', `Runde ${G.m.round + 1} von ${ROUNDS}, los in ${Math.max(1, Math.ceil((READY_T - s.t) / TPS))}`);
  } else if (s.phase === 'end' && s.res) {
    const pts = roundPoints(s);
    text('cardTitle', s.res.win === role ? 'Runde gewonnen' : 'Runde verloren');
    text('cardText', `${WHY[s.res.why]} Du bekommst ${pts[role]} Punkte.`); text('cardScore', score);
  }
  $('again').hidden = !G.over;
}

let last = 0, acc = 0, frame = 0;
function loop(t) {
  requestAnimationFrame(loop);
  acc = Math.min(acc + t - last, 250); last = t;
  if (!G || $('game').hidden) { acc = 0; return; }
  while (acc >= STEP) {
    acc -= STEP; frame++;
    if (G.m || G.mode === 'net') { if (G.m && !G.over) localStep(); else if (G.mode === 'net') heartbeat(); }
    for (const o of G.off) { o[0] *= .85; o[1] *= .85; }
  }
  if (!G.m) return;
  const role = roleOf(G.m, G.me), s = G.m.s;
  draw(view, K, s, s.phase === 'play' ? role : null, G.off, frame);
  effects(s, role); hud(role);
}
requestAnimationFrame(loop);

// ---------- Online ----------
let net = null; // { room, ws, timer, tries }
const LETTERS = 'ABCDEFGHKLMNPRSTUVWXYZ';
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), n => LETTERS[n % LETTERS.length]).join('');
let myId = store.get('id');
if (!myId) { myId = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join(''); store.set('id', myId); }
const send = o => { if (net?.ws?.readyState === 1) net.ws.send(JSON.stringify(o)); };
function heartbeat() { G.tick++; if (G.tick - (G.sentAt || 0) > 120) { G.sentAt = G.tick; send({ k: 'i', b: 0, t: G.tick }); } }

function enter(room) {
  leaveRoom(); G = null;
  net = { room, tries: 0 };
  store.set('raum', room);
  history.replaceState(null, '', '/?raum=' + room);
  $('manifest').href = '/manifest.webmanifest?raum=' + room;
  text('roomCode', room); text('shareMsg', ''); lobby('Verbinde …'); connect();
}
function lobby(title) { text('lobbyTitle', title); show('lobby'); }
function connect() {
  const n = net; if (!n || document.hidden) return;
  clearTimeout(n.timer);
  const ws = n.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${n.room}?id=${myId}`);
  ws.onmessage = e => {
    if (net !== n || n.ws !== ws) return;
    const o = JSON.parse(e.data);
    if (o.k === 'hello') { n.tries = 0; G = fresh({ mode: 'net', me: o.seat }); lobby('Warte auf Mitspieler'); }
    else if (o.k === 'wait') { if (G) G.m = null; lobby('Warte auf Mitspieler'); }
    else if (o.k === 'idle') lobby('Pause, weil keiner gespielt hat');
    else if (o.k === 'full') { leaveRoom(); show('home'); text('msg', 'In diesem Raum spielen schon zwei.'); }
    else if (o.k === 's' && G) { snapshot(o); if ($('game').hidden) begin(); }
  };
  ws.onclose = e => {
    if (net !== n || n.ws !== ws || document.hidden) return;
    if (e.code === 4001) { leaveRoom(); show('home'); text('msg', 'Das Spiel läuft in einem anderen Fenster weiter.'); return; }
    lobby('Verbindung weg, ich versuche es weiter …');
    n.timer = setTimeout(connect, Math.min(8000, 500 * 2 ** n.tries++));
  };
}
function leaveRoom() { const n = net; net = null; if (n) { clearTimeout(n.timer); n.ws?.close(); } }
function goHome() { leaveRoom(); G = null; lock?.release?.().catch(() => {}); lock = null; history.replaceState(null, '', '/'); $('manifest').href = '/manifest.webmanifest'; $('code').value = store.get('raum') || ''; text('msg', ''); show('home'); }
document.addEventListener('visibilitychange', () => {
  releaseAll();
  if (document.hidden) { if (net) { clearTimeout(net.timer); net.ws?.close(); } }
  else { last = performance.now(); if (net) { lobby('Verbinde …'); net.tries = 0; connect(); } if (G) awake(); }
});

// ---------- Knöpfe ----------
$('create').onclick = () => enter(newCode());
$('join').onsubmit = e => {
  e.preventDefault();
  const c = $('code').value.trim().toUpperCase();
  if (/^[A-Z]{5}$/.test(c)) { $('code').blur(); enter(c); } else text('msg', 'Der Raumcode hat fünf Buchstaben.');
};
$('soloT').onclick = () => solo(THIEF); $('soloD').onclick = () => solo(DET);
$('help').onclick = () => $('rules').showModal();
$('quit').onclick = $('leave').onclick = goHome;
$('again').onclick = () => { if (G.mode === 'solo') { const no = G.m.no + 1, me = G.me; G = fresh({ mode: 'solo', me, m: newMatch(no), ai: [makeAI(DET), makeAI(THIEF)] }); before = null; } else send({ k: 'again' }); };
text('mute', soundOn() ? 'Ton an' : 'Ton aus');
$('mute').onclick = () => text('mute', toggleSound() ? 'Ton an' : 'Ton aus');
$('share').onclick = async () => {
  const url = `${location.origin}/?raum=${net.room}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Ladenschluss', text: 'Spiel mit mir Ladenschluss!', url });
    else { await navigator.clipboard.writeText(url); text('shareMsg', 'Link kopiert, jetzt in WhatsApp einfügen.'); }
  } catch (e) { if (e.name !== 'AbortError') text('shareMsg', url); }
};

// ---------- Installation ----------
const standalone = navigator.standalone || ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode:${m})`).matches);
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
if (!standalone && matchMedia('(pointer:coarse)').matches) {
  $('install').hidden = false;
  text('installText', ios ? 'Ohne Browserleisten spielen: in Safari auf „Teilen“ tippen, dann auf „Zum Home-Bildschirm“. Danach über das neue Icon starten.'
    : 'Ohne Browserleisten spielen: im Chrome-Menü (drei Punkte) auf „Zum Startbildschirm hinzufügen“ tippen und über das neue Icon starten.');
}
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('installBtn').hidden = false; });
$('installBtn').onclick = async () => { ask?.prompt(); await ask?.userChoice; ask = null; $('installBtn').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// ---------- Start ----------
{
  const s = newRound({ no: 0, round: 0 }); s.phase = 'play';
  Object.assign(s.p[DET], { x: 118, f: 1, face: 1, prev: 2 }); Object.assign(s.p[THIEF], { x: 205, f: 1, face: 1, prev: 2, z: 7 }); s.got = 3;
  const c = $('cover').getContext('2d'); c.imageSmoothingEnabled = false; draw(c, K, s, null, [[0, 0], [0, 0]], 5);
  const r = (new URLSearchParams(location.search).get('raum') || '').toUpperCase();
  if (/^[A-Z]{5}$/.test(r)) enter(r); else $('code').value = store.get('raum') || '';
}
