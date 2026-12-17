// webos10/helper/saver.js: when the timer starts the screensaver, when it does
// not, and whose wish for one it refuses.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Saver, CHOICES } = require('../webos10/helper/saver');
(async () => {
  let now = 1e6, launches = 0, asks = null, cancelled = 0, saved = [];
  const tv = { power: 'Active', video: [{ connected: false }], answers: [] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saver-'));
  fs.writeFileSync(path.join(dir, 'event0'), ''); fs.writeFileSync(path.join(dir, 'mouse0'), '');
  const make = (value) => new Saver({
    value, dir, now: () => now, save: (v) => saved.push(v),
    luna: async (uri, p) => {
      if (/getPowerState$/.test(uri)) return { returnValue: true, state: tv.power };
      if (/getStatus$/.test(uri)) return tv.video && { returnValue: true, video: tv.video };
      assert(/responseScreenSaverRequest$/.test(uri)); tv.answers.push(p.ack); return { returnValue: true };
    },
    subscribe: (uri, p, take) => { asks = take; return { cancel: () => { cancelled++; asks = null; } }; },
    launch: async () => { launches++; return { returnValue: true }; }
  });
  // Off, or a value that is none: nothing is read, asked or started.
  for (const v of ['off', undefined, '7', 5]) { const s = make(v); s.apply(); now += 1e8; assert.strictEqual(await s.tick(), false); assert(!asks && !Object.keys(s.devices).length && s.item().value === 'off'); }
  const s = make('5'); s.apply();
  assert.deepStrictEqual(s.item(), { key: 'saver', value: '5', choices: CHOICES });
  assert.deepStrictEqual(Object.keys(s.devices), ['event0']);
  now += 299000; assert(!await s.tick()); now += 2000;
  tv.power = 'Screen Off'; assert(!await s.tick()); tv.power = 'Active';
  tv.video = null; assert(!await s.tick());
  tv.video = [{ connected: false }, { connected: true, width: 1920, height: 1080 }]; assert(!await s.tick(), 'a video plays');
  // LG asks for a screensaver (a paused video): refused, and ours may start.
  asks({ returnValue: true, subscribed: true }); assert.deepStrictEqual(tv.answers, []);
  asks({ state: 'Active', timestamp: '1' }); assert.deepStrictEqual(tv.answers, [false]);
  assert(await s.tick()); assert.strictEqual(launches, 1);
  // Once, until something is pressed.
  now += 1e7; assert(!await s.tick()); assert.strictEqual(launches, 1);
  const size = process.arch === 'arm' || process.arch === 'ia32' ? 16 : 24, ev = Buffer.alloc(size);
  ev.writeUInt16LE(0, size - 8); fs.appendFileSync(path.join(dir, 'event0'), ev); s.poll(); assert(s.showing, 'a report alone is no press');
  ev.writeUInt16LE(1, size - 8); fs.appendFileSync(path.join(dir, 'event0'), ev); s.poll(); assert(!s.showing && !s.wanted);
  // An input with no signal: connected, with no picture.
  tv.video = [{ connected: true, width: 0, height: 0 }, { connected: false }]; now += 301000; assert(await s.tick()); assert.strictEqual(launches, 2);
  // A choice: checked, saved, and counted as a press; off lets LG's come again.
  assert(!s.set('3') && !s.set(1)); assert(s.set('1')); assert(!await s.tick()); now += 61000; assert(await s.tick());
  assert(s.set('off')); assert(cancelled === 1 && !Object.keys(s.devices).length); assert.deepStrictEqual(saved, ['1', 'off']);
  fs.rmSync(dir, { recursive: true });
  console.log('PASS screensaver timer: idle time, power, video, LG\'s request, one start, off');
})().catch((e) => { console.error(e); process.exit(1); });
