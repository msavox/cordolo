// The race's sounds, computed here rather than shipped: the music (a techno loop
// of 32 bars at 140 beats a minute, and the ones of tracks.js) and the ship's
// effects, written once as WAV files.
//   node sounds.js <folder>
// Everything is made of oscillators, noise and filters; nothing is sampled.
'use strict';
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const tracks = require('./tracks');
const RATE = 44100, STEP = 4725;        // a sixteenth at 140 BPM is a whole number of samples
const VERSION = 4, STAMP = 'race-sounds.json';
const LOUD = 0.312;                      // the first loop's loudness (RMS), which the others take
const TAU = 2 * Math.PI;
let seed = 7;
const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };
const note = (n) => 440 * Math.pow(2, (n - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function wav(file, left, right) {
  const two = !!right, n = left.length, b = Buffer.alloc(44 + n * (two ? 4 : 2));
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(two ? 2 : 1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * (two ? 4 : 2), 28); b.writeUInt16LE(two ? 4 : 2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(b.length - 44, 40);
  for (let i = 0, at = 44; i < n; i++) {
    b.writeInt16LE(Math.round(clamp(left[i], -1, 1) * 32767), at); at += 2;
    if (two) { b.writeInt16LE(Math.round(clamp(right[i], -1, 1) * 32767), at); at += 2; }
  }
  fs.writeFileSync(file + '.part', b); fs.renameSync(file + '.part', file);
}
// A resonant low pass (Chamberlin's), run twice a sample to stay stable.
function lowpass() {
  let low = 0, band = 0;
  return (x, hz, q) => { const f = 2 * Math.sin(Math.PI * Math.min(hz, 9000) / (RATE * 2)); for (let k = 0; k < 2; k++) { low += f * band; band += f * (x - low - q * band); } return low; };
}

// --- The loop ----------------------------------------------------------------
// Bars 0-7 kick, bass and hats; 8-13 the acid line; 14-15 a break; 16-31 chords
// and arpeggio on top. What rings past the end comes in again at the start.
function music(bars) {
  seed = 372747072;                                                // always the same loop
  const total = bars * 16 * STEP, L = new Float32Array(total), R = new Float32Array(total), sendL = new Float32Array(total), sendR = new Float32Array(total);
  const duck = new Float32Array(total).fill(1);
  const roots = [33, 33, 29, 31];                                  // A A F G, two bars each
  const chords = [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
  const broken = (bar) => bar === 14 || bar === 15;
  const at = (bar, step) => (bar * 16 + step) * STEP;
  const add = (from, length, fn) => { for (let i = 0; i < length; i++) fn((from + i) % total, i / RATE, i); };

  for (let bar = 0; bar < bars; bar++) for (let beat = 0; beat < 4; beat++) {
    const from = at(bar, beat * 4);
    if (!broken(bar)) {
      let phase = 0;
      add(from, 15000, (k, t) => { phase += TAU * (46 + 170 * Math.exp(-t * 42)) / RATE; const v = Math.tanh(2.4 * Math.sin(phase) * Math.exp(-t * 8.5)) * 0.62 + noise() * Math.exp(-t * 700) * 0.2; L[k] += v; R[k] += v; });
      add(from, 11000, (k, t) => { duck[k] = Math.min(duck[k], 0.22 + 0.78 * Math.min(1, t / 0.2)); });
    }
    if (bar >= 4 && beat % 2 === 1 || bar === 15) {
      let last = 0;
      add(from, 9000, (k, t) => { const n = noise(), v = (n - last) * 0.5 * (t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 24)) * 0.3; last = n * 0.6; L[k] += v; R[k] += v * 0.9; sendL[k] += v * 0.15; });
    }
  }
  for (let bar = 0; bar < bars; bar++) for (let s = 0; s < 16; s++) {
    const open = s % 4 === 2;
    if (bar < 2 && !open) continue;
    if (bar === 14) continue;
    let last = 0;
    add(at(bar, s), open ? 6500 : 2200, (k, t) => { const n = noise(), v = (n - last) * Math.exp(-t * (open ? 22 : 95)) * (open ? 0.15 : s % 2 ? 0.05 : 0.08); last = n; L[k] += v * (s % 4 === 1 ? 0.6 : 1); R[k] += v * (s % 4 === 3 ? 0.6 : 1); });
  }
  // The bass: three sixteenths between the kicks.
  { const f = lowpass(); let phase = 0;
    for (let bar = 0; bar < bars; bar++) for (let s = 0; s < 16; s++) {
      const hz = note(roots[(bar >> 1) % 4] + (s % 8 === 7 ? 12 : 0)), on = s % 4 !== 0 && !broken(bar);
      add(at(bar, s), STEP, (k, t) => { phase = (phase + hz / RATE) % 1; const e = on ? Math.min(1, t * 400) * Math.exp(-t * 9) : 0; const v = Math.tanh(f((2 * phase - 1) * e, 180 + 900 * Math.exp(-t * 26), 0.7) * 2.2) * 0.4; L[k] += v; R[k] += v; });
    } }
  // The acid line: a saw through a filter that opens over the bars, with slides.
  { const f = lowpass(), line = [0, 0, 12, 0, 3, 0, 10, 12, 0, 7, 0, 15, 12, 0, 10, 7], rest = [0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0], hard = [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0];
    let phase = 0, hz = 110;
    for (let bar = 8; bar < bars; bar++) for (let s = 0; s < 16; s++) {
      const goal = note(roots[(bar >> 1) % 4] + 12 + line[s]), slide = line[s] > 9 ? 0.0012 : 0.02, sweep = bar < 16 ? (bar - 8) / 8 : 0.35 + 0.45 * Math.sin((bar - 16) / 16 * Math.PI), base = 260 + 1500 * sweep;
      add(at(bar, s), STEP, (k, t) => { hz += (goal - hz) * slide; phase = (phase + hz / RATE) % 1; const e = rest[s] ? 0 : Math.min(1, t * 300) * Math.exp(-t * (hard[s] ? 5 : 9)); const v = Math.tanh(f((2 * phase - 1) * e, base + (hard[s] ? 2600 : 1300) * Math.exp(-t * 16), 0.16) * 1.5) * (bar < 16 ? 0.2 : 0.15) * (0.35 + 0.65 * duck[k]); L[k] += v * 0.85; R[k] += v; sendL[k] += v * 0.4; sendR[k] += v * 0.25; });
    } }
  // Chords struck off the beat, and the arpeggio over them.
  for (let bar = 12; bar < bars; bar++) {
    const c = chords[(bar >> 1) % 4], hits = bar < 16 ? [0] : [3, 6, 11, 14];
    for (const s of hits) {
      const f = lowpass(), g = lowpass(), length = bar < 16 ? 16 * STEP : 9000, ph = [0, .3, .6, .1, .5, .8];
      add(at(bar, s), length, (k, t) => { let a = 0, b = 0; for (let i = 0; i < 3; i++) { const h = note(c[i]) / RATE; ph[i] = (ph[i] + h * 1.004) % 1; ph[i + 3] = (ph[i + 3] + h * 0.996) % 1; a += ph[i]; b += ph[i + 3]; }
        const e = bar < 16 ? Math.min(1, t * 1.2) * Math.min(1, (length / RATE - t) * 30) * 0.5 : Math.min(1, t * 500) * Math.exp(-t * 13), cut = bar < 16 ? 500 + 900 * ((bar - 12) / 4 + t / 7) : 700 + 3200 * Math.exp(-t * 14);
        const l = f((a * 2 - 3) * e, cut, 0.6) * 0.15 * duck[k], r = g((b * 2 - 3) * e, cut, 0.6) * 0.15 * duck[k]; L[k] += l; R[k] += r; sendL[k] += l * 0.5; sendR[k] += r * 0.5; });
    }
    if (bar >= 20) for (let s = 0; s < 16; s++) {
      const hz = note(c[[0, 1, 2, 1][s % 4]] + (s % 8 > 3 ? 24 : 12)); let p = 0;
      add(at(bar, s), 5200, (k, t) => { p = (p + hz / RATE) % 1; const v = (p < 0.25 ? 1 : -0.33) * Math.min(1, t * 600) * Math.exp(-t * 24) * 0.065 * (bar < 24 ? (bar - 19) / 5 : 1) * duck[k]; L[k] += v * (s % 2 ? 1 : 0.3); R[k] += v * (s % 2 ? 0.3 : 1); sendL[k] += v * 0.6; sendR[k] += v * 0.6; });
    }
  }
  // Rising noise into bar 16 and into the loop's start; a crash where each lands.
  for (const bar of [14, bars - 2]) { const f = lowpass(), n = 32 * STEP; let last = 0; add(at(bar, 0), n, (k, t, i) => { const x = i / n, w = f(noise(), 400 + 7000 * x * x, 0.5), v = (w - last * 0.7) * x * x * 0.22; last = w; L[k] += v; R[k] -= v * 0.6; }); }
  for (const bar of [0, 8, 16, 24]) { let last = 0; add(at(bar, 0), 70000, (k, t) => { const n = noise(), v = (n - last) * Math.exp(-t * 3.2) * 0.11; last = n; L[k] += v; R[k] += (n * 0.6) * Math.exp(-t * 3.2) * 0.06; }); }
  // A delay of three sixteenths, crossing sides, over the loop twice so that it
  // has no beginning.
  const D = 3 * STEP, eL = new Float32Array(total), eR = new Float32Array(total);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < total; i++) { const j = (i - D + total) % total; eL[i] = sendL[j] + eR[j] * 0.45; eR[i] = sendR[j] + eL[j] * 0.45; }
  let peak = 0;
  for (let i = 0; i < total; i++) { const d = 0.4 + 0.6 * duck[i]; L[i] = Math.tanh((L[i] + eL[i] * 0.6 * d) * 1.15); R[i] = Math.tanh((R[i] + eR[i] * 0.6 * d) * 1.15); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const g = 0.8 / peak; for (let i = 0; i < total; i++) { L[i] *= g; R[i] *= g; }
  return [L, R];
}

// --- The ship ----------------------------------------------------------------
function shot(seconds, fn, level) {
  const n = Math.round(seconds * RATE), out = new Float32Array(n); let peak = 1e-6;
  for (let i = 0; i < n; i++) { out[i] = fn(i / RATE, i / n) * Math.min(1, (n - i) / 400); peak = Math.max(peak, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= level / peak;
  return out;
}
// Struck metal: tones that are no harmonics of one another, the high ones gone
// first, and the blow itself.
const IRON = [1, 1.47, 2.09, 2.56, 3.39, 4.11, 5.43, 6.79];
function iron(t, hz, fall) {
  if (t < 0) return 0;
  let v = noise() * Math.exp(-t * 190) * 1.8;
  for (let i = 0; i < IRON.length; i++) v += Math.sin(TAU * hz * IRON[i] * t + i * 1.7) * Math.exp(-t * fall * (1 + i * 0.4)) * 0.6;
  return Math.tanh(v);
}
function thump(t, hz, fall) { return t < 0 ? 0 : Math.tanh(2.6 * Math.sin(TAU * (hz * t + 2.6 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * fall)); }
// The same in a hall of concrete.
function hall(dry, amount, level) {
  const n = dry.length, out = Float32Array.from(dry);
  for (const [d, g] of [[1557, 0.74], [1867, 0.72], [2203, 0.7], [2741, 0.68]]) { const line = new Float32Array(d); let p = 0, damp = 0; for (let i = 0; i < n; i++) { const y = line[p]; damp += (y - damp) * 0.4; line[p] = dry[i] + damp * g; p = (p + 1) % d; out[i] += y * amount; } }
  let peak = 1e-6; for (let i = 0; i < n; i++) { out[i] *= Math.min(1, (n - i) / 3000); peak = Math.max(peak, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= level / peak;
  return out;
}
// Two seconds of every tone a whole number of times: a hum without a seam.
function engine() {
  const n = RATE * 2, out = new Float32Array(n), f = lowpass(); let peak = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const t = i / RATE; let v = 0; for (const [hz, a] of [[55, 1], [55.5, 1], [110.5, 0.6], [165, 0.35], [221, 0.2]]) v += a * (2 * ((hz * t) % 1) - 1); out[i] = f(v, 420 + 120 * Math.sin(TAU * 3 * t), 0.7) * (0.85 + 0.15 * Math.sin(TAU * 11 * t)); if (pass) peak = Math.max(peak, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= 0.5 / peak;
  return out;
}
// The pilot, when another ship runs into ours: an angry "ngul", the u held, with
// the faint vowel that ends it in Naples. A throat's pulses and breath go
// through five resonances one after the other, as in a mouth; at a time: the
// first three resonances, then how strong the voice, the breath and the burst are.
const SHOUT = [
  [0.00, 270, 1100, 2200, 0.00, 0.00, 0], [0.015, 270, 1100, 2200, 0.45, 0.00, 0], [0.07, 270, 1250, 2100, 0.50, 0.00, 0],    // n
  [0.085, 220, 1200, 2000, 0.04, 0.00, 0], [0.145, 220, 1100, 2000, 0.04, 0.00, 0], [0.15, 250, 1050, 2000, 0.05, 0.40, 1.8], // g, shut
  [0.17, 330, 1000, 2100, 0.80, 0.45, 0.8], [0.19, 325, 750, 2250, 1.00, 0.20, 0], [0.24, 335, 680, 2250, 1.00, 0.14, 0],     // and let go: u
  [0.66, 335, 680, 2250, 1.00, 0.16, 0], [0.69, 380, 1350, 2700, 0.55, 0.08, 0], [0.78, 360, 1450, 2750, 0.50, 0.08, 0],      // l
  [0.80, 520, 1400, 2500, 0.60, 0.20, 0], [0.86, 500, 1350, 2450, 0.25, 0.25, 0], [0.90, 450, 1350, 2450, 0.00, 0.00, 0]      // e
];
function shout() {
  const width = [70, 90, 130, 220, 280], y1 = new Float64Array(5), y2 = new Float64Array(5), burst = lowpass();
  let p = 0, at = 0, tilt = 0, jitter = 1, rough = 1, sway = 0, soft = 0, air = 0; const slow = [0, 0, 0, 0];
  return hall(shot(1.25, (t) => {
    while (at < SHOUT.length - 2 && t >= SHOUT[at + 1][0]) at++;
    const a = SHOUT[at], b = SHOUT[at + 1], m = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), now = a.map((v, i) => { const want = v + (b[i] - v) * m; if (i > 0 && i < 4) return slow[i] = slow[i] ? slow[i] + (want - slow[i]) * 0.0035 : want; return want; });   // a mouth does not jump
    // Anger: it leaps into the vowel, trembles and drops, no two pulses of the
    // throat come alike, and it shuts hard.
    const hz = (t < 0.15 ? 140 + 60 * t : 118 + 135 * Math.exp(-Math.pow((t - 0.25) / (t < 0.25 ? 0.075 : 0.27), 2)) + 3.5 * Math.sin(TAU * 5.7 * t + 1) * Math.min(1, t * 2)) * jitter;
    p += hz / RATE; if (p >= 1) { p -= 1; const rage = t > 0.15 ? 1 : 0.3; sway = sway * 0.86 + noise() * 0.013; jitter = 1 + sway + noise() * 0.013 * rage; rough = rough * 0.4 + 0.6 * (1 + noise() * 0.24 * rage); }
    const shut = 0.5 - 0.06 * Math.min(1, t * 3), top = shut * 0.76, open = (p < top ? 0.5 - 0.5 * Math.cos(Math.PI * p / top) : p < shut ? Math.cos(Math.PI / 2 * (p - top) / (shut - top)) : 0) * rough;
    const pulse = open - tilt; tilt = open;                                                  // what the lips let out
    let v = pulse * 34 * now[4] + (air += (noise() - air) * 0.6) * now[5] * (0.25 + open) * 1.5 + burst(noise(), 1600, 0.4) * now[6] * 2.2;
    [now[1], now[2], now[3], 3300, 3900].forEach((f, i) => { const r = Math.exp(-Math.PI * width[i] * (i < 2 ? 1 + 1.1 * open : 1.15) / RATE), c = 2 * r * Math.cos(TAU * f / RATE), g = 1 - c + r * r; v = g * v + c * y1[i] - r * r * y2[i]; y2[i] = y1[i]; y1[i] = v; });
    soft += (v - soft) * 0.55;                                                              // a chest, not a tin
    return Math.tanh((v * 0.35 + soft * 0.85) * 1.15) * (t < 0.2 ? 1 : 1 - 0.45 * Math.min(1, (t - 0.2) / 0.6));
  }, 0.6), 0.035, 0.85);
}
const EFFECTS = {
  ngul: shout,
  engine: engine,
  // A breaker thrown, then the turbine coming up.
  start: () => { let p = 0; const f = lowpass(), g = lowpass(); return hall(shot(1.6, (t, x) => { p = (p + (38 + 120 * x * x) / RATE) % 1; const up = t < 0.12 ? 0 : Math.min(1, (t - 0.12) * 4); return iron(t, 205, 16) * 1.1 + thump(t, 46, 9) + (Math.tanh(f(2 * p - 1, 250 + 1500 * x, 0.5) * 2) * 0.5 + g(noise(), 300 + 5200 * x * x, 0.5) * (0.3 + x)) * up * (x < 0.75 ? 1 : (1 - x) * 4); }, 0.6), 0.18, 0.62); },
  // Fuel catching fire.
  turbo: () => { const f = lowpass(), g = lowpass(); return shot(1.4, (t) => thump(t, 40, 5) * 0.9 + Math.tanh(f(noise(), 350 + 4200 * Math.exp(-t * 2.6), 0.5) * 2.2) * Math.min(1, t * 40) * Math.exp(-t * 2.4) * (0.8 + 0.2 * Math.sin(TAU * 31 * t)) + g(noise(), 160, 0.5) * 3 * Math.exp(-t * 2), 0.7); },
  // A magnetic rail letting go: a clamp, and a rush of air.
  pad: () => { const f = lowpass(); let last = 0; return hall(shot(0.75, (t, x) => { const w = f(noise(), 500 + 5200 * Math.exp(-Math.pow((t - 0.12) * 9, 2)), 0.28), v = w - last * 0.75; last = w; return v * 1.5 * Math.min(1, t * 25) * Math.exp(-t * 5.5) + iron(t, 188, 20) * 0.75 + thump(t, 52, 15) * 0.9; }, 0.6), 0.1, 0.55); },
  // Plates against the wall.
  hit: () => { const f = lowpass(); return hall(shot(0.8, (t) => iron(t, 148, 11) + iron(t - 0.035, 233, 17) * 0.8 + thump(t, 43, 10) * 1.1 + Math.tanh(f(noise(), 900 + 4200 * Math.exp(-t * 16), 0.35) * 2) * Math.exp(-t * 12) * 0.8, 0.6), 0.12, 0.75); },
  // Another ship's wake: air that drops as it goes by.
  pass: () => { const f = lowpass(), g = lowpass(); let p = 0; return shot(0.8, (t, x) => { const near = Math.exp(-Math.pow((t - 0.26) * 6.2, 2)), drop = 1 / (1 + Math.exp((t - 0.28) * 16)); p = (p + (58 + 44 * drop) / RATE) % 1; return (Math.tanh(g(2 * p - 1, 480, 0.5) * 2.2) * 0.7 + f(noise(), 350 + 2700 * drop, 0.4) * 1.3) * near; }, 0.5); },
  // The lights: a press coming down, dry.
  count: () => hall(shot(0.5, (t) => iron(t, 196, 22) + thump(t, 58, 14), 0.6), 0.08, 0.62),
  // A rocket leaving its rail.
  rocket: () => { const f = lowpass(); return hall(shot(1.2, (t) => iron(t, 240, 30) * 0.7 + Math.tanh(f(noise(), 500 + 5200 * Math.exp(-Math.pow((t - 0.1) * 3.2, 2)), 0.32) * 2.6) * Math.min(1, t * 30) * Math.exp(-t * 3) + thump(t, 70, 9) * 0.6, 0.6), 0.07, 0.65); },
  // What it does.
  boom: () => { const f = lowpass(), g = lowpass(); return hall(shot(1.7, (t) => thump(t, 34, 3.6) * 1.5 + Math.tanh(f(noise(), 250 + 5000 * Math.exp(-t * 9), 0.4) * 3) * Math.exp(-t * 4.2) + g(noise(), 140, 0.5) * 3 * Math.exp(-t * 2.4) + iron(t - 0.06, 133, 7) * 0.5, 0.6), 0.2, 0.8); },
  // Something is after us: a plant's horn, twice.
  alarm: () => { const f = lowpass(); let p = 0, q = 0; return shot(0.42, (t) => { p = (p + 233 / RATE) % 1; q = (q + 247 / RATE) % 1; return Math.tanh(f((2 * p - 1) + (2 * q - 1), 1500, 0.4) * 1.6) * (t % 0.21 < 0.14 ? Math.min(1, (t % 0.21) * 200) : 0); }, 0.42); },
  // A clamp taking hold of a weapon.
  grab: () => hall(shot(0.45, (t) => iron(t, 310, 26) * 0.8 + iron(t - 0.09, 207, 20) + thump(t - 0.09, 66, 18) * 0.7, 0.6), 0.06, 0.5),
  // The air pushed away all round.
  wave: () => { const f = lowpass(); return hall(shot(1.3, (t) => thump(t, 30, 3) * 1.6 + f(noise(), 180 + 3400 * Math.exp(-Math.pow((t - 0.18) * 5, 2)), 0.3) * Math.min(1, t * 12) * Math.exp(-t * 3.2) * 1.3, 0.6), 0.12, 0.75); },
  // A field closing round the hull: two hums that beat.
  shield: () => { const f = lowpass(); let p = 0, q = 0; return shot(0.95, (t, x) => { p = (p + (82 + 30 * x) / RATE) % 1; q = (q + (85 + 30 * x) / RATE) % 1; return (f((2 * p - 1) + (2 * q - 1), 400 + 1800 * Math.sin(Math.PI * Math.min(1, t * 2.2)), 0.35) + noise() * 0.08) * Math.min(1, t * 25) * Math.exp(-t * 2.2) + iron(t, 176, 18) * 0.4; }, 0.55); },
  // A forge hammer as the line goes by.
  lap: () => hall(shot(1.5, (t) => thump(t, 39, 4.5) * 1.2 + iron(t, 167, 5) + iron(t - 0.21, 251, 8) * 0.7, 0.6), 0.22, 0.66),
  // Three blows ever closer, and the hall ringing.
  record: () => { const f = lowpass(); return hall(shot(2.6, (t) => { let v = f(noise(), 200 + 4200 * Math.min(1, t / 0.85), 0.4) * (t < 0.85 ? Math.pow(t / 0.85, 2) * 0.8 : 0); for (const [at, hz, a] of [[0, 142, 0.6], [0.38, 168, 0.7], [0.64, 199, 0.8]]) v += (iron(t - at, hz, 13) * 0.8 + thump(t - at, 45, 11)) * a; const u = t - 0.86; return v + iron(u, 112, 3.2) * 1.2 + iron(u, 187, 4.5) + thump(u, 36, 3) * 1.5; }, 0.6), 0.28, 0.72); }
};

// The files of this version, all there?
function ready(dir) { try { return JSON.parse(fs.readFileSync(path.join(dir, STAMP), 'utf8')).version === VERSION; } catch (e) { return false; } }
// One process for each piece of music: the TV has little memory to spare, and a
// process gives all of it back.
function make(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const name in EFFECTS) wav(path.join(dir, 'race-' + name + '.wav'), EFFECTS[name]());
  for (const name of [''].concat(Object.keys(tracks.STEPS))) execFileSync(process.execPath, [__filename, dir, name || 'volt'], { stdio: 'ignore' });
  fs.writeFileSync(path.join(dir, STAMP), JSON.stringify({ version: VERSION }));
}
function makeTrack(dir, name) {
  const first = name === 'volt', t = first ? music(32) : tracks[name](LOUD);
  wav(path.join(dir, 'race-music' + (first ? '' : '-' + name) + '.wav'), t[0], t[1]);
}
module.exports = { make, ready, music, EFFECTS, RATE, STEP, LOUD };
if (require.main === module) { if (process.argv[3]) makeTrack(process.argv[2], process.argv[3]); else make(process.argv[2]); }
