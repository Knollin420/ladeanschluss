// Spielkern von „Ladenschluss“: reine Logik ohne Browser- oder Serverabhängigkeit.
// Läuft gleich auf dem Handy (Vorhersage, Einzelspiel) und auf dem Server (Wahrheit).
// Der gesamte Zustand ist einfaches JSON, 60 Schritte pro Sekunde.

export const W = 320, H = 180, TPS = 60;
export const BIT = { L: 1, R: 2, U: 4, D: 8, JUMP: 16, ACT: 32 };
export const DET = 0, THIEF = 1; // Index der Figuren in s.p
export const NEED = 5, ROUND_SEC = 80, ROUNDS = 4;
export const READY_T = 200, END_T = 330;
export const floorY = f => 176 - f * 40;

// x-Positionen je Etage. Etage 0 ist unten.
export const MAPS = [
  { name: 'Haupthaus',
    ladders: [[60, 0], [250, 0], [150, 1], [300, 1], [40, 2], [210, 2]],
    tubes: [[[20, 0], [110, 3]], [[190, 1], [275, 3]]],
    racks: [[165, 0], [95, 1], [245, 2], [150, 3]],
    loot: [[120, 0], [285, 0], [25, 1], [120, 2], [180, 2], [235, 3]],
    doors: [[305, 0], [14, 3]],
    robots: [[200, 0, 90, 235], [80, 2, 60, 195]],
    det: [160, 0], thief: [285, 3] },
  { name: 'Altbau',
    ladders: [[160, 0], [35, 0], [95, 1], [265, 1], [160, 2], [300, 2]],
    tubes: [[[285, 0], [60, 2]], [[215, 1], [25, 3]]],
    racks: [[95, 0], [180, 1], [210, 2], [100, 3]],
    loot: [[60, 0], [240, 0], [300, 1], [130, 1], [20, 2], [225, 3]],
    doors: [[14, 0], [276, 3]],
    robots: [[130, 3, 60, 240], [70, 1, 55, 250]],
    det: [160, 1], thief: [60, 3] },
  { name: 'Neubau',
    ladders: [[110, 0], [280, 0], [30, 1], [200, 1], [120, 2], [260, 2]],
    tubes: [[[190, 0], [60, 2]], [[300, 1], [60, 3]]],
    racks: [[60, 0], [135, 1], [160, 2], [220, 3]],
    loot: [[25, 0], [240, 0], [70, 1], [245, 1], [300, 2], [160, 3]],
    doors: [[306, 0], [14, 3]],
    robots: [[220, 0, 130, 265], [230, 2, 135, 250]],
    det: [70, 0], thief: [160, 2] },
];

const fig = (x, f, face) => ({ x, f, z: 0, vz: 0, face, lad: -1, q: 0, tube: 0, tt: null, tcd: 0, hid: 0, hcd: 0, stun: 0, inv: 0, prev: 0 });

export function newMatch(no = 0) {
  const m = { no, round: 0, score: [0, 0], over: false, s: null };
  m.s = newRound(m);
  return m;
}
// Spieler (0/1), der in dieser Runde den Detektiv spielt. Rollen wechseln jede Runde.
export const detPlayer = m => (m.no + m.round) % 2;
export const roleOf = (m, player) => (detPlayer(m) === player ? DET : THIEF);

export function newRound(m) {
  const level = m.no * 2 + (m.round >> 1), map = level % MAPS.length, M = MAPS[map];
  return {
    phase: 'ready', t: 0, time: ROUND_SEC * TPS, map, level,
    loot: M.loot.map(() => false), got: 0, door: -1,
    robots: M.robots.slice(0, level > 0 ? 2 : 1).map(([x, f]) => ({ x, f, d: 1 })),
    sh: [], cd: 0, alarm: 0, res: null,
    p: [fig(...M.det, 1), fig(...M.thief, -1)],
  };
}

export const speedUp = s => 1 + Math.min(s.level, 6) * 0.05;
export function figY(s, p) {
  if (p.lad >= 0) return floorY(MAPS[s.map].ladders[p.lad][1]) - 40 * p.q;
  return floorY(p.f) - p.z;
}
const near = (p, [x, f], r = 9) => p.lad < 0 && p.f === f && Math.abs(p.x - x) <= r;
export const rackAt = (s, p) => MAPS[s.map].racks.findIndex(r => near(p, r));
export function tubeAt(s, p) {
  const T = MAPS[s.map].tubes;
  for (let i = 0; i < T.length; i++) for (let j = 0; j < 2; j++) if (near(p, T[i][j])) return [i, j];
  return null;
}
// Was die Aktionstaste gerade bewirken würde (für die Beschriftung).
export function actionFor(s, role) {
  const p = s.p[role];
  if (p.lad >= 0 || p.stun || p.tube) return null;
  if (role === THIEF) {
    if (p.hid) return 'raus';
    if (p.hcd === 0 && rackAt(s, p) >= 0) return 'versteck';
    if (p.tcd === 0 && tubeAt(s, p)) return 'rohr';
    return null;
  }
  if (rackAt(s, p) >= 0) return 'suchen';
  return s.cd === 0 ? 'gitter' : null;
}
const shutterBetween = (s, f, a, b) => s.sh.some(g => g.f === f && (g.x - a) * (g.x - b) < 0);

// Sieht der Detektiv den Dieb? Taschenlampe nach vorn, ein kleiner Kreis ringsum, Alarm immer.
export function thiefVisible(s) {
  const d = s.p[DET], t = s.p[THIEF];
  if (s.phase !== 'play') return true;
  if (t.hid || t.tube) return false;
  if (s.alarm > 0) return true;
  const dx = t.x - d.x, dy = Math.abs(figY(s, t) - figY(s, d));
  if (Math.abs(dx) < 45 && dy < 30) return true;
  return dy < 18 && Math.abs(dx) < 135 && dx * d.face > 0 && !(d.lad < 0 && shutterBetween(s, d.f, d.x, t.x));
}

function moveFig(s, role, inp) {
  const M = MAPS[s.map], p = s.p[role], hit = inp & ~p.prev;
  p.prev = inp;
  for (const k of ['hcd', 'tcd', 'inv']) if (p[k] > 0) p[k]--;
  if (p.stun > 0) { p.stun--; if (p.z > 0) fall(p); return; }
  if (p.tube > 0) {
    if (--p.tube === 0) { [p.x, p.f] = p.tt; p.tt = null; p.tcd = 5 * TPS; }
    return;
  }
  const v = (role === DET ? 1.06 : 1.06) * speedUp(s);
  if (p.lad >= 0) {
    const dir = inp & BIT.U ? 1 : inp & BIT.D ? -1 : 0;
    p.q += dir * (role === DET ? 1 / 42 : 1 / 36) * speedUp(s);
    const f = M.ladders[p.lad][1];
    if (p.q >= 1) { p.f = f + 1; p.lad = -1; p.q = 0; }
    else if (p.q <= 0) { p.f = f; p.lad = -1; p.q = 0; }
    return;
  }
  if (p.hid > 0) {
    p.hid--;
    if (p.hid === 0 || hit & (BIT.ACT | BIT.JUMP | BIT.L | BIT.R)) { p.hid = 0; p.hcd = 5 * TPS; }
    return;
  }
  const dx = (inp & BIT.R ? 1 : 0) - (inp & BIT.L ? 1 : 0);
  if (dx) {
    p.face = dx;
    let nx = Math.max(7, Math.min(W - 7, p.x + dx * v));
    if (role === THIEF && s.sh.some(g => g.f === p.f && (Math.abs(nx - g.x) < 6) && Math.abs(nx - g.x) < Math.abs(p.x - g.x))) nx = p.x;
    p.x = nx;
  }
  if (p.z > 0 || p.vz > 0) { fall(p); return; }
  if (hit & BIT.JUMP) { p.vz = 2.3; fall(p); return; }
  if (inp & (BIT.U | BIT.D)) {
    const up = !!(inp & BIT.U);
    const i = M.ladders.findIndex(([x, f]) => (up ? f : f + 1) === p.f && Math.abs(x - p.x) <= 7);
    if (i >= 0) { p.lad = i; p.x = M.ladders[i][0]; p.q = up ? 0.02 : 0.98; return; }
  }
  if (hit & BIT.ACT) {
    const a = actionFor(s, role);
    if (a === 'versteck') { p.x = M.racks[rackAt(s, p)][0]; p.hid = 4 * TPS; }
    else if (a === 'rohr') { const [i, j] = tubeAt(s, p); p.tt = M.tubes[i][1 - j].slice(); p.tube = 40; }
    else if (a === 'suchen') {
      const r = rackAt(s, p), t = s.p[THIEF];
      if (t.hid && rackAt(s, t) === r) finish(s, DET, 'versteck');
      else p.stun = 18;
    } else if (a === 'gitter') {
      s.sh.push({ x: Math.max(10, Math.min(W - 10, p.x + p.face * 14)), f: p.f, t: 6 * TPS });
      s.cd = 11 * TPS;
    }
  }
}
function fall(p) {
  p.z += p.vz; p.vz -= 0.14;
  if (p.z <= 0) { p.z = 0; p.vz = 0; }
}
function finish(s, win, why) {
  if (s.phase !== 'play') return;
  s.phase = 'end'; s.t = 0; s.res = { win, why };
}

export function stepRound(s, inDet, inThief) {
  s.t++;
  if (s.phase !== 'play') {
    if (s.phase === 'ready' && s.t >= READY_T) { s.phase = 'play'; s.t = 0; }
    return;
  }
  const M = MAPS[s.map], d = s.p[DET], t = s.p[THIEF];
  s.time--;
  if (s.cd > 0) s.cd--;
  if (s.alarm > 0) s.alarm--;
  for (const g of s.sh) g.t--;
  s.sh = s.sh.filter(g => g.t > 0);
  s.robots.forEach((r, i) => {
    const [, , a, b] = M.robots[i];
    r.x += r.d * 0.55 * speedUp(s);
    if (r.x > b) { r.x = b; r.d = -1; } else if (r.x < a) { r.x = a; r.d = 1; }
  });
  moveFig(s, DET, inDet);
  if (s.phase !== 'play') return;
  moveFig(s, THIEF, inThief);
  for (const p of s.p) {
    if (p.lad >= 0 || p.tube || p.hid || p.inv || p.stun) continue;
    if (s.robots.some(r => r.f === p.f && Math.abs(r.x - p.x) < 6 && p.z < 6)) { p.stun = 50; p.inv = 120; }
  }
  if (!t.hid && !t.tube && Math.abs(d.x - t.x) < 9 && Math.abs(figY(s, d) - figY(s, t)) < 13) return finish(s, DET, 'gefasst');
  if (t.lad < 0 && !t.tube && !t.hid) {
    M.loot.forEach((l, i) => {
      if (s.loot[i] || !near(t, l, 8)) return;
      s.loot[i] = true; s.got++; s.alarm = 70;
      if (s.got === NEED) {
        // Es öffnet sich die Tür, die weiter vom Detektiv entfernt ist.
        const far = ([x, f]) => Math.abs(x - d.x) + Math.abs(f - d.f) * 90;
        s.door = far(M.doors[0]) >= far(M.doors[1]) ? 0 : 1;
      }
    });
    if (s.door >= 0 && near(t, M.doors[s.door], 7)) return finish(s, THIEF, 'flucht');
  }
  if (s.time <= 0) finish(s, DET, 'zeit');
}

// Punkte einer beendeten Runde als [Detektiv, Dieb].
export function roundPoints(s) {
  const sec = Math.ceil(s.time / TPS), loot = s.got * 100;
  if (s.res.win === THIEF) return [0, loot + 400 + sec * 5];
  return [s.res.why === 'zeit' ? 300 : 500 + sec * 5, loot];
}

// Ein Schritt für die ganze Partie; inputs[i] gehört zu Spieler i.
export function step(m, inputs) {
  if (m.over) return;
  const who = detPlayer(m), was = m.s.phase;
  stepRound(m.s, inputs[who], inputs[1 - who]);
  if (was === 'play' && m.s.phase === 'end') {
    const pts = roundPoints(m.s);
    m.score[who] += pts[DET]; m.score[1 - who] += pts[THIEF];
  }
  if (m.s.phase === 'end' && m.s.t >= END_T) {
    if (m.round + 1 >= ROUNDS) m.over = true;
    else { m.round++; m.s = newRound(m); }
  }
}
