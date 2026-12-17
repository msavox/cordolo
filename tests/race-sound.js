'use strict';
// The race's sounds: what is computed, and the picture's sound put back as it was.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { music, EFFECTS, STEP, LOUD } = require('../webos10/helper/sounds'), tracks = require('../webos10/helper/tracks'), { RaceSound } = require('../webos10/helper/racesound'), { endStale } = require('../webos10/helper/tilt');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const [l, r] = music(4);
  assert(l.length === 4 * 16 * STEP && r.length === l.length && l.every((v) => Math.abs(v) <= 0.81));
  for (const k in EFFECTS) { const s = EFFECTS[k](); assert(s.length > 10000 && s.every((v) => Math.abs(v) < 0.9), k); }
  for (const k in tracks.STEPS) {
    const [a, b] = tracks[k](LOUD); let sum = 0, most = 0;
    for (let i = 0; i < a.length; i++) { sum += a[i] * a[i] + b[i] * b[i]; most = Math.max(most, Math.abs(a[i]), Math.abs(b[i])); }
    const rms = Math.sqrt(sum / a.length / 2);
    assert(a.length === tracks.BARS * 16 * tracks.STEPS[k] && most <= 0.851 && rms > LOUD * 0.85 && rms < LOUD * 1.02, k + ' ' + rms + ' ' + most);
  }
  const named = /raceTracks: (\[[^\]]*\])/.exec(fs.readFileSync(path.join(__dirname, '../ui/Launcher.qml'), 'utf8'));
  assert.deepStrictEqual(JSON.parse(named[1]), ['volt'].concat(Object.keys(tracks.STEPS)));
  console.log('PASS the loop is whole bars, nothing clips');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'race-')), note = path.join(dir, 'note.json');
  const tv = { 'ADEC1 MAIN': 80, 'MIXER1 MAIN': 100 }, sent = [];
  const luna = async (uri, p) => { if (/getStreamStatus/.test(uri)) return { streamObject: Object.keys(tv).map((k) => ({ source: k.split(' ')[0], sink: k.split(' ')[1], inputVolume: tv[k], activeStatus: true })) }; sent.push(p); tv[p.source + ' ' + p.sink] = p.volume; return { returnValue: true }; };
  let made = 0;
  const make = (o) => new RaceSound(Object.assign({ folder: path.join(dir, 's'), note, luna, again: 15, run: (s, f, done) => { made++; setTimeout(done, 5); } }, o));
  let s = make(); assert(s.files() === '' && s.files() === '' && made === 1);
  await s.on(); assert.deepStrictEqual(tv, { 'ADEC1 MAIN': 0, 'MIXER1 MAIN': 100 }); assert(fs.existsSync(note));
  tv['ADEC2 MAIN'] = 60; await wait(40); assert(tv['ADEC2 MAIN'] === 0);
  await s.off(); assert(tv['ADEC1 MAIN'] === 80 && tv['ADEC2 MAIN'] === 60 && !fs.existsSync(note));
  const n = sent.length; await wait(40); assert(sent.length === n);
  console.log('PASS the picture goes quiet, a new stream too, and comes back as it was');
  s = make({ lease: 30 }); s.on(); await wait(80); assert(tv['ADEC1 MAIN'] === 80);
  s = make(); await s.on(); clearInterval(s.watch); clearTimeout(s.end); assert(tv['ADEC1 MAIN'] === 0);
  const next = make(); next.start(); await next.queue; assert(tv['ADEC1 MAIN'] === 80);
  console.log('PASS put back with nobody driving, and by the next helper after one died');
  const proc = { 12: 'luna-send\0-i\0luna://com.webos.service.mrcu/sensor/getSensorData\0{}\0', 13: 'luna-send\0-i\0luna://other\0', 14: 'sh\0-c\0luna-send -i luna://com.webos.service.mrcu/sensor/getSensorData\0' }, killed = [];
  assert(endStale({ readdirSync: () => ['12', '13', '14', 'self'], readFileSync: (f) => proc[f.split('/')[2]] }, (p) => killed.push(p)) === 1 && killed[0] === 12);
  console.log('PASS only a sensor reader left behind is ended');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
