// webos10/helper/scummvm.js: ScummVM's games as apps: which, under what name,
// with which icon, and how one is opened over another.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { ScummVM, parse, titles } = require('../webos10/helper/scummvm');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scummvm-')), p = (...a) => path.join(dir, ...a);
const here = p('games'); fs.mkdirSync(here); fs.mkdirSync(p('proc', '7'), { recursive: true }); fs.mkdirSync(p('app', '.config/scummvm'), { recursive: true });
const ini = `[scummvm]\nlastselectedgame=comi-it\npath=/x\n\n[comi-it]\ndescription=The Curse of Monkey Island (Windows/Italian)\npath=${here}\nengineid=scumm\ngameid=comi\n
[sky]\r\ndescription=Beneath a Steel Sky (v0.0372 CD/DOS)\r\npath=${here}\r\nengineid=sky\r\ngameid=sky\r\n[sky-it]\ndescription=Beneath a Steel Sky (Floppy/DOS)\ngameid=sky\nengineid=sky\n
[away]\ndescription=On a drive\npath=${here}/none\ngameid=a\nengineid=b\n[bad name]\ngameid=x\n[keymapper]\npath=/\n`;
assert.deepStrictEqual(parse(ini).map((g) => g.target), ['comi-it', 'sky', 'sky-it', 'away']);
assert.deepStrictEqual(titles(parse(ini)).slice(0, 3), ['The Curse of Monkey Island', 'Beneath a Steel Sky (v0.0372 CD/DOS)', 'Beneath a Steel Sky (Floppy/DOS)']);
(async () => {
  const calls = [], urls = [], png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0]);
  let closes = true;
  const run = (line) => line === null ? fs.rmSync(p('proc/7/cmdline'), { force: true }) : fs.writeFileSync(p('proc/7/cmdline'), line);
  const s = new ScummVM({ folder: p('app'), cache: p('cache'), proc: p('proc'), wait: 1,
    luna: async (uri, q) => { calls.push([uri.split('/').pop(), q]); if (/close/.test(uri) && closes) run(null); return { returnValue: true }; },
    fetch: (url, done) => { const n = url.split('/').pop(); urls.push(n); done(n === 'scumm-comi.png' || n === 'sky.png' ? png : n === 'sky-sky.png' ? Buffer.from('<html>not it') : null); } });
  assert.deepStrictEqual(s.list(), [], 'ScummVM never opened');
  fs.writeFileSync(p('app/scummvm.ini'), '[old]\ngameid=old\n'); assert.strictEqual(s.list()[0].id, 'scummvm:old');
  fs.writeFileSync(p('app/.config/scummvm/scummvm.ini'), ini);
  let l = s.list(); assert.deepStrictEqual(l.map((g) => g.id), ['scummvm:comi-it', 'scummvm:sky', 'scummvm:sky-it']);
  // The game's icon, else its engine's; one that is no picture is not kept.
  assert.deepStrictEqual(urls, ['scumm-comi.png', 'sky-sky.png', 'sky.png']);
  l = s.list(); assert.deepStrictEqual(l.map((g) => g.icon), ['cache/scummvm-scumm-comi.png', 'cache/scummvm-sky-sky.png', 'cache/scummvm-sky-sky.png']); assert.strictEqual(urls.length, 3);
  // Opening: straight in; the same one again as it was; another after a close.
  await s.launch('scummvm:sky'); assert.deepStrictEqual(calls.splice(0), [['launch', { id: 'org.scummvm.scummvm', params: { target: 'sky' } }]]);
  run('/media/x/scummvm.bin\0{"target":"sky"}\0'); await s.launch('scummvm:sky'); assert.deepStrictEqual(calls.splice(0), [['launch', { id: 'org.scummvm.scummvm' }]]);
  await s.launch('scummvm:comi-it'); assert.deepStrictEqual(calls.splice(0).map((c) => c[0]), ['closeByAppId', 'launch']);
  run('/media/x/scummvm.bin\0{}\0'); closes = false; assert.strictEqual(s.running(), ''); await s.launch('scummvm:sky'); assert.strictEqual(calls.splice(0).length, 2);
  assert.strictEqual((await s.launch('scummvm:a"b')).returnValue, false); assert.strictEqual(calls.length, 0);
  fs.rmSync(dir, { recursive: true });
  console.log('PASS ScummVM games: the list, names, icons, opening one over another');
})().catch((e) => { console.error(e); process.exit(1); });
