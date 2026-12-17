'use strict';
// The remote's turn for steering: which way is right, the stream, and that the
// sensors are let go when nobody listens.
const assert = require('assert'), EventEmitter = require('events');
const { Tilt, follow, turn } = require('../webos10/helper/tilt.js');
const line = (x, z) => JSON.stringify({ returnValue: true, deviceId: 0, gyroscope: { x: 9, y: 9, z: 9 }, acceleration: { x: x, y: -3, z: z }, quaternion: { q0: 0 } }) + '\n';
// Turned right, the remote's right side points down: x goes below zero.
assert(Math.abs(turn(line(-5, 8.66)) - 30) < 0.1);
assert(Math.abs(turn(line(5, 8.66)) + 30) < 0.1);
assert.strictEqual(turn(JSON.stringify({ returnValue: true, subscribed: true })), null);
assert.strictEqual(turn(line(0, 0)), null);
console.log('PASS right is positive; answers without motion are left out');
let born = [], now = 0, out = [];
const spawn = (cmd, args) => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stdout.setEncoding = () => {}; c.args = args; c.killed = 0; c.kill = () => { c.killed++; setImmediate(() => c.emit('close')); }; born.push(c); return c; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const stop = follow((t) => out.push(t), { spawn, retry: 5, now: () => now });
  now = 100; const l = line(-5, 8.66); born[0].stdout.emit('data', l.slice(0, 40)); born[0].stdout.emit('data', l.slice(40));
  now = 105; born[0].stdout.emit('data', l);
  now = 120; born[0].stdout.emit('data', l);
  assert.deepStrictEqual(out, ['300\n', '300\n']);
  console.log('PASS one step each 15 ms, a line cut in two is put together');
  born[0].stdout.emit('data', '{ "returnValue": false, "errorCode": "1003" }\n');
  await wait(30);
  assert(born[0].killed === 1 && born.length === 2);
  console.log('PASS a remote asleep is asked again');
  stop(); await wait(30);
  assert(born[1].killed === 1 && born.length === 2);
  console.log('PASS nobody listening: the sensors are let go, and not asked again');
  born = [];
  const res = () => { const r = new EventEmitter(); r.text = ''; r.ended = 0; r.write = (t) => { r.text += t; }; r.end = () => { r.ended++; setImmediate(() => r.emit('close')); }; return r; };
  const t = new Tilt({ spawn, retry: 5, most: 60 }), a = res(), b = res(), c = res(), d = res();
  t.listen(a); t.listen(b); await wait(10);
  born[0].stdout.emit('data', l);
  assert(born.length === 1 && born[0].killed === 0 && a.ended === 1 && a.text === '' && b.text === '300\n');
  console.log('PASS asked anew: the next answer takes over, the sensors go on');
  t.off(); await wait(20);
  assert(b.ended === 1 && born[0].killed === 1 && born.length === 1);
  t.listen(c); c.emit('close'); await wait(20);
  assert(born.length === 2 && born[1].killed === 1);
  t.listen(d); await wait(100);
  assert(d.ended === 1 && born.length === 3 && born[2].killed === 1);
  console.log('PASS the sensors stop when told, when the panel goes, and by themselves');
})().catch((e) => { console.error(e); process.exit(1); });
