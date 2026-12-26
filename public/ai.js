// Computergegner. Er bekommt nur, was die jeweilige Rolle auch als Mensch sehen könnte.
import { MAPS, BIT, DET, THIEF, W, floorY, figY, thiefVisible, rackAt } from './core.js';

const LADDER = 45, TUBE = 45, BLOCK = 400;

// Alle Wegpunkte eines Hauses: Leiterenden, Rohrpost, Verstecke, Beute, Türen.
function nodesOf(M) {
  const n = [];
  M.ladders.forEach(([x, f], i) => n.push({ x, f, lad: i, up: true }, { x, f: f + 1, lad: i, up: false }));
  M.tubes.forEach((t, i) => t.forEach(([x, f], j) => n.push({ x, f, tube: i, j })));
  M.racks.forEach(([x, f], i) => n.push({ x, f, rack: i }));
  M.loot.forEach(([x, f], i) => n.push({ x, f, loot: i }));
  M.doors.forEach(([x, f], i) => n.push({ x, f, door: i }));
  for (let f = 0; f < 4; f++) for (const x of [12, W / 2, W - 12]) n.push({ x, f });
  return n;
}
const NODES = MAPS.map(nodesOf);

function walk(s, role, f, a, b) {
  let c = Math.abs(a - b);
  if (role === THIEF) {
    if (s.sh.some(g => g.f === f && (g.x - a) * (g.x - b) < 0)) c += BLOCK;
    const d = s.p[DET];
    if (d.lad < 0 && d.f === f && (d.x - a) * (d.x - b) < 0) c += BLOCK;
  }
  return c;
}
// Kürzeste Wege vom Standort zu allen Wegpunkten.
function routes(s, role) {
  const N = NODES[s.map], p = s.p[role], M = MAPS[s.map];
  const dist = N.map(() => Infinity), prev = N.map(() => -1), done = N.map(() => false);
  if (p.lad >= 0) N.forEach((n, i) => { if (n.lad === p.lad) dist[i] = LADDER * (n.up ? p.q : 1 - p.q); });
  else N.forEach((n, i) => { if (n.f === p.f) dist[i] = walk(s, role, p.f, p.x, n.x); });
  for (;;) {
    let b = -1;
    for (let i = 0; i < N.length; i++) if (!done[i] && dist[i] < Infinity && (b < 0 || dist[i] < dist[b])) b = i;
    if (b < 0) break;
    done[b] = true;
    const n = N[b];
    for (let i = 0; i < N.length; i++) {
      if (done[i]) continue;
      const k = N[i];
      let c = Infinity;
      if (n.lad !== undefined && k.lad === n.lad) c = LADDER;
      else if (role === THIEF && n.tube !== undefined && k.tube === n.tube) c = TUBE + p.tcd;
      else if (k.f === n.f) c = walk(s, role, n.f, n.x, k.x);
      // Orte nah am Detektiv meidet der Dieb.
      if (role === THIEF) { const gap = Math.abs(k.x - s.p[DET].x) + Math.abs(floorY(k.f) - figY(s, s.p[DET])); if (gap < 70) c += (70 - gap) * 4; }
      if (dist[b] + c < dist[i]) { dist[i] = dist[b] + c; prev[i] = b; }
    }
  }
  return { N, dist, prev };
}
// Erste Taste auf dem Weg zum Wegpunkt.
function press(s, role, R, goal) {
  const p = s.p[role], path = [];
  for (let i = goal; i >= 0; i = R.prev[i]) path.unshift(i);
  if (p.lad >= 0) return R.N[path[0]].up ? BIT.D : BIT.U;
  for (let k = 0; k < path.length; k++) {
    const n = R.N[path[k]], nx = R.N[path[k + 1]];
    if (Math.abs(n.x - p.x) > 3) return n.x > p.x ? BIT.R : BIT.L;
    if (nx && n.lad !== undefined && nx.lad === n.lad) return n.up ? BIT.U : BIT.D;
    if (nx && n.tube !== undefined && nx.tube === n.tube) return p.tcd ? 0 : BIT.ACT;
  }
  return 0;
}
const best = (arr, f) => arr.reduce((b, x) => { const v = f(x); return v < b.v ? { v, x } : b; }, { v: Infinity, x: null }).x;

export function makeAI(role, rnd = Math.random) {
  let t = 0, held = 0, commit = 0, fleeing = false, seen = null, goal = null, search = 0;
  function think(s) {
    const p = s.p[role], foe = s.p[1 - role], idx = NODES[s.map].map((_, i) => i);
    const R = routes(s, role);
    if (role === THIEF) {
      const D = routes(s, DET);
      const danger = Math.abs(foe.x - p.x) + Math.abs(figY(s, foe) - figY(s, p)) * 2;
      if (p.hid) return danger < 25 && p.hid < 40 ? BIT.ACT : 0;
      if (danger < 75 && p.hcd === 0 && rackAt(s, p) >= 0 && !thiefVisible(s)) return BIT.ACT;
      const open = i => { const n = R.N[i]; return s.door >= 0 ? n.door === s.door : n.loot !== undefined && !s.loot[n.loot]; };
      // Ziel eine Weile beibehalten, sonst zappelt er zwischen zwei Wegen hin und her.
      const scared = danger < 40 + 40 * Math.min(1, s.time / 2400);
      if (goal === null || (scared && !fleeing) || --commit <= 0 || R.dist[goal] < 3) {
        const fear = Math.min(1, s.time / 2400);
        fleeing = scared;
        if (scared) {
          goal = best(idx, i => R.dist[i] * 0.5 - D.dist[i] + (R.dist[i] > D.dist[i] - 12 ? 300 : 0) + rnd() * 20);
          commit = 25;
        } else {
          goal = best(idx.filter(open), i => R.dist[i] + 1.3 * fear * Math.max(0, 150 - D.dist[i]) + rnd() * 40);
          commit = 50;
        }
      }
      return press(s, role, R, goal);
    }
    if (thiefVisible(s)) { seen = { x: foe.x, f: foe.lad >= 0 ? MAPS[s.map].ladders[foe.lad][1] + (foe.q > .5 ? 1 : 0) : foe.f }; search = 0; goal = null; }
    if (seen) {
      if (p.lad < 0 && p.f === seen.f) {
        const gap = seen.x - p.x;
        if (Math.abs(gap) > 4) {
          // Gitter fallen lassen, wenn der Dieb auf derselben Etage knapp entwischt.
          if (s.cd === 0 && rackAt(s, p) < 0 && Math.abs(gap) < 14 && rnd() < .05) return BIT.ACT;
          return gap > 0 ? BIT.R : BIT.L;
        }
        seen = null;
      } else return press(s, role, R, best(idx, i => R.N[i].f === seen.f ? R.dist[i] + Math.abs(R.N[i].x - seen.x) : Infinity));
    }
    if (rackAt(s, p) >= 0 && search === 0) { search = 1; if (rnd() < .5) return BIT.ACT; }
    if (rackAt(s, p) < 0) search = 0;
    if (goal === null || R.dist[goal] < 5) {
      const want = idx.filter(i => { const n = R.N[i]; return s.door >= 0 ? n.door === s.door : (n.loot !== undefined && !s.loot[n.loot]) || n.rack !== undefined; });
      goal = want[Math.floor(rnd() * want.length)];
      if (R.dist[goal] < 5) { goal = null; return p.face > 0 ? BIT.L : BIT.R; }
    }
    return press(s, role, R, goal);
  }
  return s => {
    if (s.phase !== 'play') { held = 0; seen = goal = null; return 0; }
    const p = s.p[role];
    held = p.stun || p.tube ? 0 : think(s);
    if (t++ % 2) held &= ~BIT.ACT; // Tasten auch wieder loslassen
    let out = held;
    if (p.lad < 0 && !p.z && !p.hid) for (const r of s.robots) {
      if (r.f !== p.f) continue;
      const side = Math.sign(r.x - p.x), mine = held & BIT.R ? 1 : held & BIT.L ? -1 : 0;
      const closing = side * (mine - r.d * 0.55); // Tempo, mit dem beide aufeinander zukommen
      if (closing > 0 && Math.abs(r.x - p.x) < 8 + closing * 6 && !(p.prev & BIT.JUMP)) out |= BIT.JUMP;
    }
    return out;
  };
}
