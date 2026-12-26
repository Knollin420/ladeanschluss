import test from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, newRound, step, stepRound, MAPS, BIT, DET, THIEF, NEED, TPS, roundPoints, thiefVisible, roleOf, READY_T, END_T, floorY, figY } from '../public/core.js';
import { makeAI } from '../public/ai.js';

const round = (no = 0) => { const s = newRound({ no, round: 0 }); s.phase = 'play'; s.t = 0; s.robots = []; return s; };
const run = (s, n, d = 0, t = 0) => { for (let i = 0; i < n; i++) stepRound(s, d, t); };
export function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

test('Leiter führt eine Etage höher und wieder hinunter', () => {
  const s = round(), p = s.p[DET]; [p.x, p.f] = MAPS[0].ladders[0];
  run(s, 60, BIT.U); assert.equal(p.f, 1);
  run(s, 1, 0); run(s, 60, BIT.D); assert.equal(p.f, 0); assert.equal(p.lad, -1);
});
test('Rohrpost bringt nur den Dieb ans andere Ende', () => {
  const s = round(), t = s.p[THIEF]; [t.x, t.f] = MAPS[0].tubes[0][0]; s.p[DET].x = 250;
  run(s, 1, 0, BIT.ACT); run(s, 45); assert.deepEqual([t.x, t.f], MAPS[0].tubes[0][1]);
});
test('Verstecken schützt vor Berührung, Durchsuchen findet den Dieb', () => {
  const s = round(), [x, f] = MAPS[0].racks[0];
  Object.assign(s.p[THIEF], { x, f }); s.p[DET].x = x + 40;
  run(s, 1, 0, BIT.ACT); assert.equal(thiefVisible(s), false);
  Object.assign(s.p[DET], { x, f }); run(s, 5); assert.equal(s.phase, 'play');
  run(s, 1, BIT.ACT); assert.deepEqual(s.res, { win: DET, why: 'versteck' });
});
test('Rollgitter hält nur den Dieb auf und verschwindet wieder', () => {
  const s = round(), d = s.p[DET], t = s.p[THIEF];
  Object.assign(d, { x: 200, f: 3, face: 1 }); Object.assign(t, { x: 260, f: 3 });
  run(s, 1, BIT.ACT); assert.equal(s.sh.length, 1); Object.assign(d, { f: 0 });
  run(s, 100, 0, BIT.L); assert.ok(t.x > s.sh[0].x);
  run(s, 6 * TPS); assert.equal(s.sh.length, 0);
});
test('Reinigungsroboter bremst, Springen hilft', () => {
  const s = round(); s.robots = [{ x: 200, f: 0, d: 1 }];
  Object.assign(s.p[DET], { x: 200, f: 0 }); run(s, 1); assert.ok(s.p[DET].stun > 0);
  const u = round(); u.robots = [{ x: 200, f: 0, d: 1 }];
  Object.assign(u.p[DET], { x: 200, f: 0, z: 12, vz: 1 }); run(u, 1); assert.equal(u.p[DET].stun, 0);
});
test('Mit genug Beute öffnet eine Tür und die Flucht gelingt', () => {
  const s = round(), t = s.p[THIEF]; s.p[DET].x = 200;
  for (let i = 0; i < NEED; i++) { assert.equal(s.door, -1); [t.x, t.f] = MAPS[0].loot[i]; run(s, 1); }
  assert.ok(s.door >= 0); [t.x, t.f] = MAPS[0].doors[s.door]; run(s, 1);
  assert.equal(s.res.win, THIEF); assert.ok(roundPoints(s)[THIEF] >= 800);
});
test('Fangen und Zeitablauf gewinnt der Detektiv', () => {
  const s = round(); Object.assign(s.p[THIEF], { x: s.p[DET].x, f: s.p[DET].f }); run(s, 1); assert.equal(s.res.why, 'gefasst');
  const u = round(); run(u, 80 * TPS); assert.equal(u.res.why, 'zeit');
});
test('Karten sind gültig: alles auf Etagen, Leitern enden unter dem Dach', () => {
  for (const M of MAPS) {
    for (const [x, f] of [...M.loot, ...M.racks, ...M.doors, ...M.tubes.flat()]) assert.ok(x >= 7 && x <= 313 && f >= 0 && f <= 3);
    for (const [, f] of M.ladders) assert.ok(f <= 2);
    const spots = [...M.racks, ...M.tubes.flat(), ...M.ladders.flatMap(([x, f]) => [[x, f], [x, f + 1]]), ...M.doors];
    spots.forEach((a, i) => spots.slice(i + 1).forEach(b => assert.ok(a[1] !== b[1] || Math.abs(a[0] - b[0]) >= 18, `${M.name}: ${a} / ${b}`)));
  }
});
test('Partie: vier Runden, Rollen wechseln, danach Schluss', () => {
  const m = newMatch(), roles = [];
  for (let i = 0; i < 4 * (READY_T + END_T + 81 * TPS) && !m.over; i++) { roles[m.round] = roleOf(m, 0); step(m, [0, 0]); }
  assert.ok(m.over); assert.deepEqual(roles, [0, 1, 0, 1]); assert.deepEqual(m.score, [600, 600]);
});
test('Gleiche Eingaben ergeben den gleichen Zustand (wichtig fürs Online-Spiel)', () => {
  const play = () => { const m = newMatch(1), r = seeded(5); for (let i = 0; i < 3000; i++) step(m, [r() * 64 | 0, r() * 64 | 0]); return JSON.stringify(m); };
  assert.equal(play(), play());
});
test('Computer gegen Computer ist auf jeder Karte spannend', () => {
  for (const at of [{ no: 0, round: 0 }, { no: 0, round: 2 }, { no: 1, round: 0 }, { no: 1, round: 2 }]) {
    const why = {}; let sec = 0; const n = 25;
    for (let k = 0; k < n; k++) {
      const s = newRound(at), r = seeded(k * 77 + at.no), A = makeAI(DET, r), B = makeAI(THIEF, r);
      while (s.phase !== 'end') stepRound(s, A(s), B(s));
      why[s.res.why] = (why[s.res.why] || 0) + 1; sec += 80 - s.time / TPS;
    }
    console.log(MAPS[newRound(at).map].name, why, 'Ø', (sec / n).toFixed(0), 's');
    const w = (why.flucht || 0) / n; assert.ok(w > .15 && w < .97, `Dieb gewinnt ${w}`);
  }
});
