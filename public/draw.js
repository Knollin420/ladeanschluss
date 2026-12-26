// Zeichnet das Kaufhaus. Alle Figuren und Möbel bestehen aus selbst entworfenen Pixelrechtecken.
import { W, H, MAPS, DET, THIEF, NEED, floorY, figY, thiefVisible } from './core.js';

const WALL = ['#2f8f83', '#d9694a', '#dda62f', '#8b5a9f'], WALL2 = ['#287b71', '#c65a3d', '#cb9526', '#7c4e90'];
const INK = '#2b1a3d', CREAM = '#fbeed3';

function box(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h); }

// Deko je Etage: Lebensmittel, Mode, Möbel, Spielzeug.
const DECO = [
  (g, x, y) => { box(g, INK, x, y - 22, 26, 22); for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) box(g, [CREAM, '#e9573f', '#f0b429'][(i + r) % 3], x + 2 + i * 5, y - 20 + r * 7, 3, 4); },
  (g, x, y) => { box(g, INK, x + 9, y - 6, 2, 6); box(g, INK, x + 5, y - 1, 10, 1); box(g, '#f6d9a8', x + 8, y - 25, 4, 4); box(g, '#2f6f8f', x + 5, y - 21, 10, 9); box(g, '#1f4f6b', x + 4, y - 12, 12, 7); },
  (g, x, y) => { box(g, '#8f3b2e', x, y - 13, 28, 9); box(g, '#b04a39', x - 2, y - 8, 32, 6); box(g, INK, x, y - 2, 2, 2); box(g, INK, x + 26, y - 2, 2, 2); box(g, CREAM, x + 34, y - 26, 8, 5); box(g, INK, x + 37, y - 21, 2, 21); },
  (g, x, y) => { box(g, '#e9573f', x, y - 8, 8, 8); box(g, '#f0b429', x + 8, y - 8, 8, 8); box(g, '#2f8f83', x + 4, y - 16, 8, 8); box(g, CREAM, x + 20, y - 14, 10, 10); box(g, INK, x + 23, y - 11, 1, 1); box(g, INK, x + 27, y - 11, 1, 1); box(g, CREAM, x + 19, y - 17, 3, 4); box(g, CREAM, x + 28, y - 17, 3, 4); box(g, CREAM, x + 21, y - 4, 8, 4); },
];
const LOOT = [
  (g, x, y) => { box(g, '#e8e8ee', x - 5, y - 7, 10, 7); box(g, INK, x - 3, y - 9, 2, 3); box(g, INK, x + 1, y - 9, 2, 3); }, // Toaster
  (g, x, y) => { box(g, '#f7d154', x - 4, y - 9, 8, 8); box(g, CREAM, x - 3, y - 8, 6, 6); box(g, INK, x, y - 7, 1, 3); box(g, INK, x, y - 5, 2, 1); }, // Wecker
  (g, x, y) => { box(g, INK, x - 6, y - 2, 12, 2); box(g, INK, x - 3, y - 8, 6, 6); box(g, '#e9573f', x - 3, y - 4, 6, 1); }, // Hut
  (g, x, y) => { box(g, INK, x - 5, y - 7, 10, 7); box(g, '#9bd7e8', x - 2, y - 6, 4, 4); box(g, CREAM, x + 3, y - 9, 2, 2); }, // Kamera
  (g, x, y) => { box(g, '#f7d154', x - 1, y - 6, 2, 5); box(g, '#f7d154', x - 3, y - 1, 6, 1); box(g, '#f7d154', x - 4, y - 10, 8, 5); }, // Pokal
  (g, x, y) => { box(g, '#7a3fb0', x - 5, y - 6, 10, 6); box(g, CREAM, x - 2, y - 9, 4, 1); box(g, CREAM, x - 2, y - 8, 1, 2); box(g, CREAM, x + 1, y - 8, 1, 2); }, // Handtasche
];

const cache = [];
function backdrop(map, k) {
  if (cache[map]?.k === k) return cache[map].c;
  const c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
  const g = c.getContext('2d'); g.scale(k, k);
  const M = MAPS[map];
  box(g, INK, 0, 0, W, H);
  for (let f = 0; f < 4; f++) {
    const y = floorY(f);
    box(g, WALL[f], 0, y - 38, W, 38);
    for (let x = 0; x < W; x += 16) box(g, WALL2[f], x, y - 38, 8, 38);
    for (let x = 30; x < W; x += 64) { box(g, INK, x, y - 38, 1, 4); box(g, '#fff3c4', x - 4, y - 34, 9, 3); }
    // Deko nur dort, wo nichts Spielwichtiges steht.
    const busy = [...M.racks, ...M.tubes.flat(), ...M.doors, ...M.loot, ...M.ladders.flatMap(([x, a]) => [[x, a], [x, a + 1]])].filter(q => q[1] === f).map(q => q[0]);
    const w = [28, 20, 44, 34][f];
    for (let x = 6; x < W - w; x += 3) if (busy.every(b => b < x - 13 || b > x + w + 13)) { DECO[f](g, x, y); x += w + 26; }
    box(g, CREAM, 0, y, W, 2); box(g, INK, 0, y + 2, W, 2);
  }
  M.tubes.forEach((t, i) => t.forEach(([x, f]) => {
    const y = floorY(f), col = ['#38c6e0', '#ff8fc4'][i];
    box(g, INK, x - 8, y - 38, 16, 38); box(g, col, x - 7, y - 38, 14, 12); box(g, '#ffffff', x - 5, y - 38, 2, 12);
    box(g, col, x - 7, y - 3, 14, 3); box(g, '#101018', x - 5, y - 24, 10, 20);
  }));
  M.ladders.forEach(([x, f]) => {
    const y = floorY(f);
    box(g, INK, x - 6, y - 40, 2, 40); box(g, INK, x + 4, y - 40, 2, 40);
    for (let i = 0; i < 7; i++) box(g, CREAM, x - 5, y - 4 - i * 6, 10, 2);
  });
  cache[map] = { k, c };
  return c;
}

function rack([x, f], g, shake) {
  const y = floorY(f), dx = shake ? Math.sin(shake) : 0;
  box(g, INK, x - 12, y - 25, 24, 2); box(g, INK, x - 12, y - 25, 1, 25); box(g, INK, x + 11, y - 25, 1, 25);
  ['#e9573f', '#38c6e0', '#f7d154', '#7a3fb0', '#fbeed3'].forEach((c, i) => box(g, c, x - 11 + i * 4.5 + dx, y - 23, 4, 16 + (i % 2) * 3));
}
function door([x, f], g, open, t) {
  const y = floorY(f);
  box(g, INK, x - 9, y - 30, 18, 30);
  if (open) { box(g, '#101018', x - 7, y - 28, 14, 28); box(g, t % 30 < 15 ? '#8df07a' : '#e6ffd9', x - 7, y - 36, 14, 5); box(g, '#fff3c4', x - 3, y - 4, 6, 4); }
  else { for (let i = 0; i < 7; i++) box(g, i % 2 ? '#9a9aa8' : '#b7b7c4', x - 7, y - 28 + i * 4, 14, 4); }
}
function legs(g, c, x, y, walk, air) {
  const a = air ? 2 : walk ? Math.round(Math.sin(walk) * 3) : 0;
  box(g, c, x - 3 + a, y - 6, 3, air ? 4 : 6); box(g, c, x + 1 - a, y - 6, 3, 6);
}
function detective(g, x, y, p, walk) {
  legs(g, '#3a2b23', x, y, walk, p.z > 0);
  const f = p.face;
  box(g, '#c98a2b', x - 5, y - 17, 10, 12); box(g, '#a87020', x - 5, y - 9, 10, 1); box(g, '#fbeed3', x - 1 + f, y - 17, 2, 4);
  box(g, '#f2c79b', x - 3, y - 23, 7, 6); box(g, INK, x + (f > 0 ? 2 : -2), y - 21, 1, 1);
  box(g, '#5b3a86', x - 4, y - 26, 9, 3); box(g, '#5b3a86', x + (f > 0 ? 4 : -6), y - 24, 3, 1);
  if (p.lad < 0) { box(g, '#c98a2b', x + (f > 0 ? 4 : -7), y - 14, 4, 3); box(g, '#dfe6ee', x + (f > 0 ? 8 : -10), y - 14, 3, 3); }
}
function thief(g, x, y, p, walk, got) {
  legs(g, '#1f6f4a', x, y, walk, p.z > 0);
  const f = p.face, s = 5 + Math.min(got, 6);
  box(g, '#e8e0c8', x + (f > 0 ? -4 - s : 4), y - 17, s, s + 3); box(g, '#b9ad8c', x + (f > 0 ? -4 - s : 4), y - 17, s, 2);
  box(g, '#2f9e68', x - 4, y - 16, 9, 11); box(g, CREAM, x - 4, y - 12, 9, 1);
  box(g, '#d79a6a', x - 3, y - 22, 7, 6); box(g, INK, x + (f > 0 ? 2 : -2), y - 20, 1, 1);
  box(g, '#e23b3b', x - 4, y - 25, 9, 4); box(g, '#ffffff', x, y - 27, 2, 2);
}
const stars = (g, x, y, t) => { for (let i = 0; i < 3; i++) box(g, '#f7d154', x + Math.cos(t / 6 + i * 2.1) * 9 - 1, y - 29 + Math.sin(t / 6 + i * 2.1) * 2, 2, 2); };

let shade;
// view: Rolle des Betrachters (DET sieht den Dieb nur im Licht, null zeigt alles).
export function draw(ctx, k, s, view, off, tick) {
  const g = ctx, M = MAPS[s.map], d = s.p[DET], t = s.p[THIEF];
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(backdrop(s.map, k), 0, 0);
  g.setTransform(k, 0, 0, k, 0, 0);
  M.doors.forEach((q, i) => door(q, g, s.door === i, tick));
  M.racks.forEach(q => rack(q, g, t.hid && q[0] === t.x && q[1] === t.f && (view === THIEF || t.hid % 80 < 14) ? tick / 2 : 0));
  M.loot.forEach(([x, f], i) => { if (!s.loot[i]) { const y = floorY(f); box(g, CREAM, x - 7, y - 7, 14, 7); box(g, INK, x - 7, y - 7, 14, 1); LOOT[i](g, x, y - 7); } });
  s.sh.forEach(q => { const y = floorY(q.f), n = q.t < 60 && q.t % 10 < 5 ? '#6d6d7c' : '#c9c9d6'; for (let i = 0; i < 9; i++) box(g, i % 2 ? '#8d8d9c' : n, q.x - 2, y - 38 + i * 4.2, 4, 4.2); });
  s.robots.forEach(r => { const y = floorY(r.f); box(g, '#e8e8ee', r.x - 7, y - 7, 14, 5); box(g, '#38c6e0', r.x + r.d * 4 - 1.5, y - 9, 3, 2); box(g, INK, r.x - 6, y - 2, 12, 2); box(g, tick % 40 < 20 ? '#e9573f' : '#7a2b20', r.x - 1, y - 9, 2, 2); });

  const at = i => [s.p[i].x + off[i][0], figY(s, s.p[i]) + off[i][1]];
  const [dx, dy] = at(DET), [tx, ty] = at(THIEF);
  const walk = (p, x) => (p.lad >= 0 ? p.q * 30 : (p.prev & 3) && !p.stun ? x / 3 : 0);
  // Dunkelheit mit Taschenlampe
  if (!shade) { shade = document.createElement('canvas'); shade.width = W; shade.height = H; }
  const h = shade.getContext('2d');
  h.globalCompositeOperation = 'source-over'; h.clearRect(0, 0, W, H);
  if (s.phase === 'play') {
    h.fillStyle = `rgba(27,14,46,${view === DET ? .5 : .3})`; h.fillRect(0, 0, W, H);
    h.globalCompositeOperation = 'destination-out'; h.fillStyle = '#000';
    h.beginPath(); h.arc(dx, dy - 13, 30, 0, 7); h.fill();
    if (d.lad < 0) { const f = d.face, y = dy - 13; h.beginPath(); h.moveTo(dx, y); h.lineTo(dx + 135 * f, y - 22); h.lineTo(dx + 135 * f, y + 12); h.fill(); }
    g.drawImage(shade, 0, 0, W, H);
    if (s.alarm > 0 && s.alarm % 16 < 8) { g.fillStyle = 'rgba(233,87,63,.22)'; g.fillRect(0, floorY(t.f) - 38, W, 38); }
  }
  if (!t.tube && !t.hid && (view !== DET || thiefVisible(s))) { thief(g, tx, ty, t, walk(t, tx), s.got); if (t.stun) stars(g, tx, ty, tick); }
  if (t.hid && view === THIEF) { box(g, '#fff', tx - 3, ty - 18, 2, 2); box(g, '#fff', tx + 2, ty - 18, 2, 2); }
  detective(g, dx, dy, d, walk(d, dx)); if (d.stun) stars(g, dx, dy, tick);
}
