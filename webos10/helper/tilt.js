// How far the Magic Remote is turned about its length, for steering the
// screensaver's race: GET /tilt answers with a stream of lines, tenths of a
// degree, some sixty a second while the remote is awake. The TV's remote service
// gives the motion sensors a hundred times a second, through luna-send, and only
// while the pointer is on: an arrow key puts it out, moving the remote brings it
// back, so the question is asked again until somebody stops listening.
'use strict';
const { spawn } = require('child_process');
const SENSOR = 'luna://com.webos.service.mrcu/sensor/getSensorData';

// The turn in degrees from one answer, or null. Lying flat is 0; what the hand
// does along the remote's length does not count.
function turn(line) {
  const at = line.indexOf('"acceleration"');
  if (at < 0) return null;
  const m = /"x":\s*(-?[\d.eE+-]+),\s*"y":\s*(-?[\d.eE+-]+),\s*"z":\s*(-?[\d.eE+-]+)/.exec(line.slice(at, at + 160));
  if (!m) return null;
  const x = Number(m[1]), z = Number(m[3]);
  if (!isFinite(x) || !isFinite(z) || Math.abs(x) + Math.abs(z) < 2) return null;
  return -Math.atan2(x, Math.abs(z)) * 180 / Math.PI;
}

// write(text) for each step; returns stop().
function follow(write, options) {
  const o = Object.assign({ spawn: spawn, retry: 400, every: 15, now: Date.now }, options);
  let child = null, timer = null, over = false, smooth = null, sent = 0;
  function ask() {
    let text = '';
    child = o.spawn('luna-send', ['-i', SENSOR, JSON.stringify({ callbackInterval: 1, subscribe: true })], { stdio: ['ignore', 'pipe', 'ignore'] });
    const mine = child;
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      text += d;
      const lines = text.split('\n');
      text = lines.pop();
      for (const line of lines) {
        if (/"returnValue":\s*false/.test(line)) { mine.kill(); return; }
        const now = turn(line);
        if (now === null) continue;
        smooth = smooth === null ? now : smooth + (now - smooth) * 0.35;
        if (o.now() - sent < o.every) continue;
        sent = o.now();
        write(Math.round(smooth * 10) + '\n');
      }
    });
    child.on('error', () => {});
    child.on('close', () => { if (!over) timer = setTimeout(ask, o.retry); });
  }
  ask();
  return () => { over = true; clearTimeout(timer); if (child) child.kill(); };
}

// The one who listens. The panel asks anew about once a minute, and the next
// answer takes over without the sensors stopping in between; off() when the
// driving is over, since the panel's Qt leaves a request it gave up open. Should
// neither come, it ends by itself: the sensors would empty the remote's battery.
class Tilt {
  constructor(options) { this.options = options; this.most = (options || {}).most || 120000; this.res = null; this.stop = null; this.last = null; }
  listen(res) {
    const before = this.res;
    this.res = res;
    if (before) before.end();
    clearTimeout(this.last);
    this.last = setTimeout(() => this.off(), this.most);
    res.on('close', () => { if (this.res === res) this.off(); });
    if (!this.stop) this.stop = follow((text) => { if (this.res) this.res.write(text); }, this.options);
  }
  off() {
    const res = this.res, stop = this.stop;
    this.res = this.stop = null;
    clearTimeout(this.last);
    if (stop) stop();
    if (res) res.end();
  }
}
// A helper that was killed leaves its luna-send behind, and the sensors on: the
// next one ends it, by its exact command.
function endStale(fs, kill) {
  fs = fs || require('fs'); kill = kill || ((pid) => process.kill(pid));
  let n = 0;
  let all = []; try { all = fs.readdirSync('/proc'); } catch (e) {}
  for (const pid of all.filter((p) => /^\d+$/.test(p))) {
    try {
      const args = fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8').split('\0');
      if (/(^|\/)luna-send$/.test(args[0]) && args[1] === '-i' && args[2] === SENSOR) { kill(Number(pid)); n++; }
    } catch (e) {}
  }
  return n;
}
module.exports = { Tilt, follow, turn, endStale };
