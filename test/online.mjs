// Spielt mit zwei Computerspielern eine ganze Partie über den Server.
// Vorher in einem zweiten Fenster: npm run dev. Dann: npm run test:online
import { makeAI } from '../public/ai.js';
import { roleOf } from '../public/core.js';
const base = process.argv[2] || 'ws://localhost:8787', room = 'TEST' + 'ABCDEFGHKLMNPRSTUVWXYZ'[Math.random() * 22 | 0];
let sent = 0, done = false; const t0 = Date.now(), log = [];
const stop = (ok, why) => { console.log(ok ? 'ok' : 'FEHLER', why, log.join(' | '), `${sent} Nachrichten in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(ok ? 0 : 1); };
setTimeout(() => stop(false, 'Zeit um'), 400_000);
for (const id of ['bot-a', 'bot-b']) {
  const ws = new WebSocket(`${base}/ws/${room}?id=${id}${t0}`), ai = [makeAI(0), makeAI(1)];
  let seat = 0, bits = -1, at = 0, res = '';
  const put = o => { sent++; ws.send(JSON.stringify(o)); };
  ws.onmessage = e => {
    const o = JSON.parse(e.data);
    if (o.k === 'hello') seat = o.seat;
    if (o.k !== 's') return;
    if (done) { if (!o.m.over) stop(o.m.no === 1 && o.m.score.join() === '0,0', 'Revanche'); return; }
    const r = roleOf(o.m, seat), b = ai[r](o.m.s), key = `${o.m.round}${o.m.s.res?.why}`;
    if (b !== bits || Date.now() - at > 2000) { bits = b; at = Date.now(); put({ k: 'i', b, t: 0 }); }
    if (seat === 0 && o.m.s.res && key !== res) { res = key; log.push(`Runde ${o.m.round + 1}: ${o.m.s.res.why} ${o.m.score}`); }
    if (o.m.over && seat === 0) { done = true; put({ k: 'again' }); }
  };
}
