// The race's other music, beside the first loop in sounds.js: each 32 bars, a
// sixteenth a whole number of samples, so that it repeats without a seam.
//   piston    industrial, 135 beats a minute: a rumbling kick, iron and steam
//   hyperion  broken beats, 175: a growling bass under wide chords
//   afterburn trance, 147: a bass off the beat and a wall of saws
'use strict';
const RATE = 44100, TAU = 2 * Math.PI, BARS = 32;
const note = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Iron does not ring in harmonics.
const IRON = [1, 1.47, 2.09, 2.56, 3.39, 4.11, 5.43];

// Each loop's own noise: the same file every time.
function tools(step, seed) {
  const total = BARS * 16 * step, buf = () => new Float32Array(total);
  const L = buf(), R = buf(), sL = buf(), sR = buf(), duck = buf().fill(1);
  const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };
  const at = (bar, s) => (bar * 16 + s) * step;
  const add = (from, length, fn) => { for (let i = 0; i < length; i++) fn((from + i) % total, i / RATE, i); };
  const put = (k, v, pan, send) => { const l = v * Math.min(1, 1 - pan), r = v * Math.min(1, 1 + pan); L[k] += l; R[k] += r; if (send) { sL[k] += l * send; sR[k] += r * send; } };
  const each = (from, to, fn) => { for (let bar = from; bar < to; bar++) for (let s = 0; s < 16; s++) fn(bar, s); };
  const pump = (from, floor, back) => add(from, Math.round(back * RATE), (k, t) => { duck[k] = Math.min(duck[k], floor + (1 - floor) * t / back); });
  const hiss = (from, length, level, fall, pan, send) => { let last = 0; add(from, length, (k, t) => { const n = noise(); put(k, (n - last) * Math.exp(-t * fall) * level, pan, send); last = n; }); };
  const iron = (from, hz, level, fall, pan, send) => add(from, Math.round(RATE * Math.min(1.2, 5 / fall)), (k, t) => { let v = 0; for (let i = 0; i < IRON.length; i++) v += Math.sin(TAU * hz * IRON[i] * t + i) * Math.exp(-t * fall * (1 + i * 0.35)); v = Math.tanh(v * 1.1 + noise() * Math.exp(-t * 260) * 1.6); put(k, v * level, pan, send); });
  // The room (four combs a side) and a delay across the sides, over the loop
  // twice so that neither has a beginning; then the level.
  function finish(room, echo, level) {
    const wet = [buf(), buf()];
    [[sL, [1557, 1617, 1491, 1422]], [sR, [1580, 1640, 1514, 1445]]].forEach(([x, combs], side) => combs.forEach((n, c) => {
      const line = new Float32Array(n * 2); let p = 0, damp = 0; const g = room;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < total; i++) { const y = line[p]; damp += (y - damp) * 0.45; line[p] = x[i] + damp * g; p = (p + 1) % line.length; if (pass) wet[side][i] += (c % 2 ? -y : y) * 0.3; }
    }));
    const D = 3 * step, eL = buf(), eR = buf();
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < total; i++) { const j = (i - D + total) % total; eL[i] = sL[j] + eR[j] * 0.42; eR[i] = sR[j] + eL[j] * 0.42; }
    let sum = 0, peak = 0;
    for (let i = 0; i < total; i++) { const d = 0.3 + 0.7 * duck[i]; L[i] = Math.tanh((L[i] + (eL[i] * echo + wet[0][i]) * d) * 1.2); R[i] = Math.tanh((R[i] + (eR[i] * echo + wet[1][i]) * d) * 1.2); sum += L[i] * L[i] + R[i] * R[i]; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
    const g = Math.min(0.85 / peak, level / Math.sqrt(sum / total / 2));      // as loud as the first
    for (let i = 0; i < total; i++) { L[i] *= g; R[i] *= g; }
    return [L, R];
  }
  return { total, L, R, sL, sR, duck, noise, at, add, put, each, pump, hiss, iron, finish };
}
function lowpass() {
  let low = 0, band = 0;
  return (x, hz, q) => { const f = 2 * Math.sin(Math.PI * Math.min(hz, 9000) / (RATE * 2)); for (let k = 0; k < 2; k++) { low += f * band; band += f * (x - low - q * band); } return low; };
}
const broken = (bar) => bar === 15 || bar === 31;
// Noise that rises into a bar, and the crash where it lands.
function rise(o, step, lands, level) {
  for (const to of lands) { const f = lowpass(), n = 32 * step, from = o.at((to + BARS - 2) % BARS, 0); o.add(from, n, (k, t, i) => { const x = i / n; o.put(k, f(o.noise(), 300 + 7000 * x * x, 0.35) * x * x * level, Math.sin(t * 5) * 0.4, 0.3); }); o.hiss(o.at(to, 0), 70000, 0.12, 3.2, 0.2, 0.3); }
}

function piston(level) {
  const step = 4900, o = tools(step, 11), root = 28;       // E
  o.each(0, BARS, (bar, s) => {
    const from = o.at(bar, s);
    if (s % 4 === 0 && !(broken(bar) && s > 4)) {
      let p = 0;
      o.add(from, 15000, (k, t) => { p += TAU * (43 + 210 * Math.exp(-t * 48)) / RATE; o.put(k, Math.tanh(4.2 * Math.sin(p) * Math.exp(-t * 7.5) + o.noise() * Math.exp(-t * 420) * 0.8) * 0.6, 0, 0.05); });
      o.pump(from, 0.12, 0.24);
    }
    if (bar >= 1 && s % 2 === 0 && bar !== 15) o.hiss(from, 2400, s % 4 === 2 ? 0.14 : 0.07, 70, s % 8 === 2 ? 0.4 : -0.4, 0.04);
    if (bar >= 16 && s % 4 === 2) o.hiss(from, 9000, 0.11, 16, 0, 0.1);
    // A press on the second and fourth beats, iron between them.
    if (bar >= 4 && s % 8 === 4) { o.iron(from, 190, 0.2, 13, 0, 0.5); o.hiss(from, 9000, 0.26, 20, 0, 0.35); }
    if (bar >= 2 && [3, 6, 11, 14].includes(s)) o.iron(from, s === 11 ? 415 : s === 6 ? 560 : 310, 0.085, 22, s < 8 ? -0.5 : 0.5, 0.6);
    if (bar % 4 === 3 && s >= 13) o.iron(from, 240 + 60 * (s - 13), 0.12, 18, (s - 14) * 0.6, 0.5);
  });
  // The rumble under the kick, then a bass bent by its own second voice.
  { const f = lowpass(); o.add(0, o.total, (k, t) => { const v = f(Math.sin(TAU * note(root) * t) + o.noise() * 0.9, 95, 0.5); o.put(k, Math.tanh(v * 2.6) * 0.3 * Math.pow(o.duck[k], 2), 0, 0); }); }
  { const line = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1], up = [0, 0, 0, 0, 0, 0, 12, 1, 0, 0, 0, 0, 0, 3, 0, 12], f = lowpass(); let p = 0, m = 0;
    o.each(4, BARS, (bar, s) => { const hz = note(root + 12 + up[s] + (bar % 8 > 5 ? 1 : 0)), on = line[s] && bar !== 15, deep = 2 + 3.5 * (0.5 + 0.5 * Math.sin(bar / 16 * TAU)); o.add(o.at(bar, s), step, (k, t) => { p += TAU * hz / RATE; m += TAU * hz * 1.51 / RATE; const e = on ? Math.min(1, t * 500) * Math.exp(-t * 8) : 0; o.put(k, Math.tanh(f(Math.sin(p + deep * Math.exp(-t * 12) * Math.sin(m)) * e, 2600, 0.7) * 2.8) * 0.26, 0, 0.12); }); }); }
  // A machine hall: a far drone that opens, and short brutal stabs.
  for (let bar = 8; bar < BARS; bar += 4) { const f = lowpass(), g = lowpass(), n = 64 * step, hz = note(root + 24 + (bar % 8 ? 1 : 0)); o.add(o.at(bar, 0), n, (k, t, i) => { const x = i / n, e = Math.sin(Math.PI * x), cut = 250 + 1500 * x * (bar < 16 ? 0.6 : 1); const a = ((hz * t) % 1) + ((hz * 1.006 * t) % 1) - 1, b = ((hz * 0.994 * t) % 1) + ((hz * 1.498 * t) % 1) - 1; const d = o.duck[k] * e * 0.13; o.put(k, f(a, cut, 0.25) * d, -0.7, 0.5); o.put(k, g(b, cut, 0.25) * d, 0.7, 0.5); }); }
  o.each(16, BARS, (bar, s) => { if (![2, 5, 10].includes(s) || broken(bar)) return; const f = lowpass(), ns = [40, 41, 47, 52].map((n) => note(n + (bar % 8 > 5 ? 1 : 0))); o.add(o.at(bar, s), 9000, (k, t) => { let v = 0; for (const hz of ns) v += 2 * ((hz * t) % 1) - 1; o.put(k, Math.tanh(f(v * Math.exp(-t * 15), 500 + 3600 * Math.exp(-t * 20), 0.3) * 0.9) * 0.16 * (0.4 + 0.6 * o.duck[k]), s === 5 ? 0.4 : -0.3, 0.7); }); });
  rise(o, step, [0, 16], 0.28);
  return o.finish(0.82, 0.4, level);
}

function hyperion(level) {
  const step = 3780, o = tools(step, 23), roots = [29, 29, 32, 27], chords = [[53, 60, 63, 68], [53, 60, 63, 68], [56, 60, 63, 70], [51, 58, 63, 67]];
  const which = (bar) => (bar >> 1) % 4;
  const kick = (from) => { let p = 0; o.add(from, 11000, (k, t) => { p += TAU * (50 + 190 * Math.exp(-t * 45)) / RATE; o.put(k, Math.tanh(3 * Math.sin(p) * Math.exp(-t * 11)) * 0.62, 0, 0); }); o.pump(from, 0.3, 0.16); };
  const snare = (from, v) => { let p = 0, last = 0; o.add(from, 9000, (k, t) => { p += TAU * (185 + 120 * Math.exp(-t * 60)) / RATE; const n = o.noise(), w = (n - last * 0.5) * Math.exp(-t * 19) * 0.7 + Math.sin(p) * Math.exp(-t * 24) * 0.8; last = n; o.put(k, Math.tanh(w * 1.7) * 0.42 * v, 0, 0.16); }); if (v > 0.6) o.pump(from, 0.45, 0.12); };
  o.each(0, BARS, (bar, s) => {
    const from = o.at(bar, s), turn = bar % 4 === 3;
    if (bar !== 15) { if (s === 0 || s === 10 || (turn && s === 13) || (bar % 2 && s === 2)) kick(from); }
    if (s === 4 || s === 12) snare(from, bar === 15 ? 0.7 : 1);
    if (bar >= 2 && (s === 7 || s === 9 || (turn && s >= 14))) snare(from, 0.28);
    if (bar === 15 && s >= 8) snare(from, 0.2 + (s - 8) * 0.07);
    if (bar >= 1) o.hiss(from, s % 4 === 2 ? 5200 : 1900, [0.1, 0.045, 0.13, 0.06][s % 4], s % 4 === 2 ? 34 : 110, s % 2 ? 0.45 : -0.25, 0.04);
    if (bar >= 16 && s % 4 === 0) o.hiss(from, 12000, 0.07, 10, 0.3, 0.1);
    if (bar >= 8 && s === 6 && bar % 2) o.iron(from, 520, 0.07, 20, 0.6, 0.8);
  });
  // The bass: saws slightly apart, growling as the filter moves, and its sub.
  { const f = lowpass(), ph = [0, 0.4, 0.7]; let sub = 0, hz = note(29), w = 0;
    const gate = [1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0];
    o.each(4, BARS, (bar, s) => { const goal = note(roots[which(bar)] + (s === 14 ? 12 : s === 11 ? 3 : 0)), on = bar === 15 ? 0 : bar < 8 ? (s < 12 ? 1 : 0) : gate[s], rate = [3, 3, 6, 4][bar % 4]; let e = 0; o.add(o.at(bar, s), step, (k, t, i) => { hz += (goal - hz) * 0.002; w += rate * 175 / 240 / RATE; const open = on && i < step - 300 ? 1 : 0; e += (open - e) * 0.006; let v = 0; [0.988, 1, 1.013].forEach((d, n) => { ph[n] = (ph[n] + hz * 2 * d / RATE) % 1; v += 2 * ph[n] - 1; }); sub = (sub + hz / RATE) % 1; const growl = Math.tanh(f(v * 0.5 * e, 220 + 1500 * Math.pow(0.5 + 0.5 * Math.sin(TAU * w), 2), 0.3) * 2.4) * 0.22; o.put(k, (growl + Math.sin(TAU * sub) * e * 0.3) * (0.35 + 0.65 * o.duck[k]), 0, 0.03); }); }); }
  // Wide chords, then a line over them.
  for (let bar = 0; bar < BARS; bar += 2) { const c = chords[which(bar)], f = lowpass(), g = lowpass(), n = 32 * step, open = bar < 8 ? 500 + bar * 90 : bar < 16 ? 900 : 1900; o.add(o.at(bar, 0), n, (k, t) => { let a = 0, b = 0; for (const m of c) { const h = note(m); a += ((h * 1.005 * t) % 1) + ((h * 0.997 * t) % 1) - 1; b += ((h * 0.994 * t) % 1) + ((h * 1.002 * t) % 1) - 1; } const e = Math.min(1, t * 12) * Math.min(1, (n / RATE - t) * 12) * 0.065 * (0.4 + 0.6 * o.duck[k]), cut = open * (1 + 0.35 * Math.sin(TAU * t / (n / RATE))); o.put(k, f(a, cut, 0.7) * e, -0.75, 0.5); o.put(k, g(b, cut, 0.7) * e, 0.75, 0.5); }); }
  { const line = [0, -1, -1, 1, -1, -1, 2, -1, 3, -1, -1, 2, -1, -1, 1, -1]; o.each(16, BARS, (bar, s) => { if (line[s] < 0 || bar === 31) return; const hz = note(chords[which(bar)][line[s]] + 12), f = lowpass(); o.add(o.at(bar, s), 13000, (k, t) => { const v = (((hz * t) % 1) + ((hz * 1.007 * t) % 1) - 1) * Math.min(1, t * 300) * Math.exp(-t * 9); o.put(k, f(v, 900 + 3800 * Math.exp(-t * 9), 0.35) * 0.15 * (bar < 20 ? (bar - 15) / 5 : 1), s % 4 ? 0.35 : -0.35, 0.65); }); }); }
  rise(o, step, [0, 8, 16], 0.2);
  return o.finish(0.8, 0.5, level);
}

function afterburn(level) {
  const step = 4500, o = tools(step, 37), roots = [30, 26, 33, 28], chords = [[54, 57, 61], [54, 57, 62], [52, 57, 61], [52, 56, 59]];   // F# minor
  const which = (bar) => (bar >> 1) % 4;
  o.each(0, BARS, (bar, s) => {
    const from = o.at(bar, s), rest = bar >= 14 && bar < 16;
    if (s % 4 === 0 && !rest) { let p = 0; o.add(from, 13000, (k, t) => { p += TAU * (48 + 190 * Math.exp(-t * 40)) / RATE; o.put(k, Math.tanh(2.7 * Math.sin(p) * Math.exp(-t * 9) + o.noise() * Math.exp(-t * 600) * 0.4) * 0.62, 0, 0); }); o.pump(from, 0.15, 0.21); }
    if (bar >= 4 && s % 8 === 4 && !rest) o.hiss(from, 9000, 0.3, 22, 0, 0.25);
    if (bar >= 2 && s % 4 === 2 && !rest) o.hiss(from, 7000, 0.16, 19, 0, 0.05);
    if (bar >= 8 && !rest) o.hiss(from, 1800, s % 2 ? 0.05 : 0.07, 100, s % 4 === 1 ? -0.5 : 0.5, 0);
    if (bar === 15 && s % (s < 8 ? 2 : 1) === 0) o.hiss(from, 5000, 0.1 + s * 0.012, 30, 0, 0.3);
  });
  { const f = lowpass(); let p = 0; o.each(0, BARS, (bar, s) => { const hz = note(roots[which(bar)] + (s % 4 === 3 ? 12 : 0)), on = s % 4 !== 0 && !(bar >= 14 && bar < 16); o.add(o.at(bar, s), step, (k, t) => { p = (p + hz / RATE) % 1; const e = on ? Math.min(1, t * 400) * Math.exp(-t * 8) : 0; o.put(k, Math.tanh(f(((2 * p - 1) + Math.sin(TAU * p)) * e, 240 + 1300 * Math.exp(-t * 22), 0.5) * 2) * 0.36, 0, 0); }); }); }
  // Plucks that open bar by bar.
  { const order = [0, 2, 1, 2, 0, 1, 2, 1]; o.each(4, BARS, (bar, s) => { const c = chords[which(bar)], hz = note(c[order[s % 8]] + (s % 8 > 4 ? 12 : 0)), f = lowpass(), open = bar < 16 ? (bar - 4) / 12 : 0.6; o.add(o.at(bar, s), 8000, (k, t) => { const v = (((hz * t) % 1) + ((hz * 1.009 * t) % 1) - 1) * Math.min(1, t * 500) * Math.exp(-t * 14); o.put(k, f(v, 350 + 900 * open + 3000 * open * Math.exp(-t * 18), 0.3) * 0.17 * (0.35 + 0.65 * o.duck[k]), s % 2 ? 0.5 : -0.5, 0.5); }); }); }
  // The wall of saws: long in the pause, then in rhythm.
  const wall = (from, length, c, level2, cut, fall) => { const f = lowpass(), g = lowpass(), ph = c.map((m, i) => [0, 1, 2, 3].map((j) => (i * 0.31 + j * 0.27) % 1)), n = length / RATE; o.add(from, length, (k, t) => { let a = 0, b = 0; c.forEach((m, i) => { const h = note(m) / RATE; [0.989, 0.997, 1.004, 1.012].forEach((d, j) => { const q = ph[i][j] = (ph[i][j] + h * d) % 1; if (j % 2) a += q - 0.5; else b += q - 0.5; }); }); const e = Math.min(1, t * 60) * Math.min(1, (n - t) * 60) * (fall ? Math.exp(-t * fall) : 1) * level2 * (0.25 + 0.75 * o.duck[k]), w = typeof cut === 'function' ? cut(t / n) : cut; o.put(k, f(a, w, 0.6) * e, -0.7, 0.45); o.put(k, g(b, w, 0.6) * e, 0.7, 0.45); }); };
  for (const bar of [12, 14]) wall(o.at(bar, 0), 32 * step, chords[which(bar)], 0.1, (x) => 400 + (bar - 11) * 900 * (0.4 + x), 0);
  for (let bar = 16; bar < BARS; bar++) { const c = chords[which(bar)], up = bar >= 24 ? 12 : 0; for (const [s, len] of [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]]) wall(o.at(bar, s), len * step, [c[0], c[1], c[2], c[[0, 2, 1, 2, 0, 1][[0, 3, 6, 8, 11, 14].indexOf(s)]] + 12 + up], 0.16, 4200, 5); }
  rise(o, step, [0, 16, 24], 0.22);
  return o.finish(0.8, 0.5, level);
}
module.exports = { piston, hyperion, afterburn, STEPS: { piston: 4900, hyperion: 3780, afterburn: 4500 }, BARS };
