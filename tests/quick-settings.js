// shared/quick.js: what the quick panel offers is what the TV describes, and a
// change is checked against it at that moment; the server's /quick route too.
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { Quick, parse, present, KEYS } = require('../shared/quick');
const entry = (k) => KEYS.find((e) => e.key === k);
const got = (k, v, dimension) => ({ returnValue: true, settings: { [k]: v }, dimension });
const ext = (...v) => v.map((x) => (typeof x === 'object' ? x : { value: x, visible: true, active: true }));
const desc = (key, values, ui) => ({ returnValue: true, results: [{ key, values, ui }] });

// Choices: only those visible and active; the current value always among them.
let r = parse(entry('soundOutput'), got('soundOutput', 'tv_speaker'), desc('soundOutput', { arrayExt: ext('tv_speaker', 'external_arc', { value: 'headphone', visible: false }, { value: 'bt_soundbar', active: false }) }));
assert.deepStrictEqual(r, { key: 'soundOutput', value: 'tv_speaker', choices: ['tv_speaker', 'external_arc'] });
r = parse(entry('soundOutput'), got('soundOutput', 'odd'), desc('soundOutput', { array: ['tv_speaker'] }));
assert.deepStrictEqual(r.choices, ['odd', 'tv_speaker']);
// Nothing described: nothing offered, except the sleep timer's known values and the light's range.
assert.strictEqual(parse(entry('soundOutput'), got('soundOutput', 'tv_speaker'), null), null);
assert.strictEqual(parse(entry('pictureMode'), got('pictureMode', 'cinema', { input: 'hdmi1' }), { returnValue: false }), null);
assert.deepStrictEqual(parse(entry('sleepTimer'), got('sleepTimer', 'off'), null).choices, ['off', '10', '30', '60', '90', '120']);
assert.deepStrictEqual(parse(entry('backlight'), got('backlight', '40', { input: 'hdmi1' }), null), { key: 'backlight', value: '40', input: 'hdmi1', min: 0, max: 100 });
assert.strictEqual(parse(entry('backlight'), got('backlight', 40, { input: 'ip' }), desc('backlight', { range: { min: 5, max: 50, interval: 1 } })).max, 50);
// Hidden, greyed, missing, refused, or held by Gallery: left out.
for (const ui of [{ visible: false }, { active: false }]) assert.strictEqual(parse(entry('backlight'), got('backlight', 40, {}), desc('backlight', { range: { min: 0, max: 100 } }, ui)), null);
for (const bad of [null, {}, { returnValue: false }, { returnValue: true, settings: {} }, got('backlight', { a: 1 }), got('backlight', 'x')]) assert.strictEqual(parse(entry('backlight'), bad, null), null);
assert.strictEqual(parse(entry('backlight'), got('backlight', 40, { input: 'gallery' }), null), null);

// The outputs described are all webOS knows: only those the audio service names
// are offered, and one alone, or no answer, is no choice.
const out = () => ({ key: 'soundOutput', value: 'tv_speaker', choices: ['tv_speaker', 'external_arc', 'headphone'] });
assert.deepStrictEqual(present(out(), { returnValue: true, settingsSoundOutputs: ['tv_speaker', 'external_arc', 'unknown'] }).choices, ['tv_speaker', 'external_arc']);
for (const a of [{ returnValue: true, soundOutput: 'tv_speaker', settingsSoundOutputs: ['tv_speaker'] }, { returnValue: true, soundOutput: 'tv_speaker' }, { returnValue: false }, null]) assert.strictEqual(present(out(), a), null);

// A TV to write to.
const tv = { sleepTimer: 'off', soundOutput: 'tv_speaker', pictureMode: 'cinema', backlight: '40', input: 'hdmi2', named: ['tv_speaker', 'external_arc'], refuse: false, writes: [] };
const about = { sleepTimer: null, soundOutput: { arrayExt: ext('tv_speaker', 'external_arc') }, pictureMode: { arrayExt: ext('cinema', 'game') }, backlight: { range: { min: 0, max: 100 } } };
const luna = (uri, p, done) => setImmediate(() => {
  const m = uri.split('/').pop(), k = p.keys && p.keys[0];
  if (m === 'getSoundOutput') return done({ returnValue: true, soundOutput: tv.soundOutput, settingsSoundOutputs: tv.named });
  if (m === 'getSystemSettings') return done(got(k, tv[k], p.category === 'picture' ? { input: tv.input } : undefined));
  if (m === 'getSystemSettingDesc') return done(about[k] ? desc(k, about[k]) : { returnValue: false });
  assert.strictEqual(m, 'setSystemSettings'); tv.writes.push(p);
  if (tv.refuse) return done({ returnValue: false });
  Object.assign(tv, p.settings); done({ returnValue: true });
});
const quick = new Quick(luna);
const write = (k, v, i) => new Promise((ok) => quick.write(k, v, i, ok));
(async () => {
  const all = await new Promise((ok) => quick.read(ok));
  assert.deepStrictEqual(all.items.map((i) => i.key), ['sleepTimer', 'soundOutput', 'pictureMode', 'backlight']);
  r = await write('sleepTimer', '30');
  assert(r.ok && r.items[0].value === '30'); assert.deepStrictEqual(tv.writes, [{ category: 'time', settings: { sleepTimer: '30' } }]);
  assert((await write('backlight', '60', 'hdmi2')).ok && tv.backlight === '60');
  // Refused without a write: unknown setting or value, and an input that has changed since.
  tv.writes = [];
  for (const [k, v, i, e] of [['sleepTimer', '15', undefined, 'value'], ['soundOutput', 'headphone', undefined, 'value'], ['backlight', '101', 'hdmi2', 'value'], ['backlight', '-1', 'hdmi2', 'value'],
    ['backlight', '4e1', 'hdmi2', 'value'], ['backlight', 60, 'hdmi2', 'setting'], ['energySaving', 'off', undefined, 'setting'], ['__proto__', 'x', undefined, 'setting'], ['pictureMode', 'game', 'hdmi1', 'input'], ['pictureMode', 'game', undefined, 'input']])
    assert.deepStrictEqual(await write(k, v, i), { ok: false, error: e }, k + ' ' + v);
  assert.strictEqual(tv.writes.length, 0);
  tv.named = ['tv_speaker']; assert.deepStrictEqual(await write('soundOutput', 'external_arc'), { ok: false, error: 'value' }); assert.strictEqual(tv.writes.length, 0);
  tv.named = ['tv_speaker', 'external_arc']; tv.refuse = true; assert.deepStrictEqual(await write('soundOutput', 'external_arc'), { ok: false, error: 'refused' });

  // The route: loopback Host, and the panel's header for a change. This luna-send, like a TV's, answers only with /dev/null as its stdin.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quick-')), bin = path.join(dir, 'bin'); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'luna-send'), '#!/bin/sh\n[ -c /dev/stdin ] || exit 0\ncase "$3" in */getSystemSettings) case "$4" in *sleepTimer*) echo \'{"returnValue":true,"settings":{"sleepTimer":"off"}}\';; *) echo \'{"returnValue":false}\';; esac;; */setSystemSettings) echo "$4" > "' + dir + '/wrote"; echo \'{"returnValue":true}\';; *) echo \'{"returnValue":false}\';; esac\n', { mode: 0o755 });
  process.env.PATH = bin + ':' + process.env.PATH;
  const setup = require('../shared/setup'), server = setup.start(dir);
  await new Promise((ok, no) => { server.on('listening', ok); server.on('error', no); });
  const ask = (method, headers, body) => new Promise((ok, no) => {
    const q = http.request({ host: '127.0.0.1', port: setup.PORT, path: '/quick', method, headers }, (res) => { let t = ''; res.on('data', (c) => t += c); res.on('end', () => ok([res.statusCode, JSON.parse(t)])); });
    q.on('error', no); q.end(body);
  });
  r = await ask('GET', {}); assert(r[0] === 200 && r[1].items.length === 1 && r[1].items[0].key === 'sleepTimer', JSON.stringify(r));
  const change = JSON.stringify({ key: 'sleepTimer', value: '60' });
  assert.strictEqual((await ask('POST', {}, change))[0], 403); assert(!fs.existsSync(dir + '/wrote'));
  assert.notStrictEqual((await ask('GET', { Host: 'evil.example:8898' }))[0], 200);
  assert.strictEqual((await ask('POST', { 'X-Homebar': '1' }, 'nonsense'))[0], 400);
  r = await ask('POST', { 'X-Homebar': '1' }, change); assert(r[1].ok); assert.deepStrictEqual(JSON.parse(fs.readFileSync(dir + '/wrote', 'utf8')), { category: 'time', settings: { sleepTimer: '60' } });
  server.close(); fs.rmSync(dir, { recursive: true });
  console.log('PASS quick settings: offered as described, checked before a write, route guarded');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
