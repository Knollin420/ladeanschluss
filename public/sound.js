// Kurze, selbst erfundene Töne aus dem Synthesizer des Browsers.
let ac = null, on = true;
try { on = localStorage.getItem('ton') !== 'aus'; } catch { /* privater Modus */ }
export const soundOn = () => on;
export function toggleSound() { on = !on; try { localStorage.setItem('ton', on ? 'an' : 'aus'); } catch { /* egal */ } return on; }
// iOS erlaubt Ton erst nach einer Berührung.
export function unlock() {
  try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch { /* kein Ton */ }
}
function note(type, from, to, at, len, vol = .08) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
const FX = {
  jump: () => note('square', 190, 430, 0, .13, .05),
  loot: () => { note('square', 620, 640, 0, .07); note('square', 930, 950, .08, .14); },
  door: () => [440, 554, 740, 880].forEach((f, i) => note('triangle', f, f, i * .1, .16, .14)),
  tube: () => note('sawtooth', 120, 900, 0, .5, .05),
  gate: () => { note('sawtooth', 300, 60, 0, .25, .07); note('square', 70, 50, .25, .12, .1); },
  stun: () => note('square', 260, 80, 0, .35, .07),
  hide: () => note('triangle', 500, 250, 0, .12, .1),
  win: () => [392, 494, 440, 587, 784].forEach((f, i) => note('square', f, f, i * .12, .14, .06)),
  lose: () => [330, 294, 233, 175].forEach((f, i) => note('square', f, f, i * .16, .2, .06)),
  tick: () => note('square', 1000, 900, 0, .04, .04),
};
export function play(name) { if (on && ac?.state === 'running') FX[name](); }
