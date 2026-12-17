// The screensaver's timer: after so many minutes without a button or the
// pointer, and with no video playing, the panel is launched as a screensaver
// (ui/Saver.qml). Off unless chosen in the quick panel. The last press is read
// from the kernel's input devices, as button.js does: webOS tells nobody how
// long the remote has been idle. Whether a video plays is the video output's to
// say; a paused one still counts there, so LG's own wish for a screensaver (it
// asks every client first) counts as "nothing is playing" as well. While the
// timer is on that wish is refused, so that LG's does not come first.
'use strict';
const fsDefault = require('fs');
const CHOICES = ['off', '1', '5', '10', '20'];
const SIZE = process.arch === 'arm' || process.arch === 'ia32' ? 16 : 24;
const POWER = 'luna://com.webos.service.tvpower/power/';
const CLIENT = 'cordolo-screensaver';

// An input with nothing on it counts as connected too, with a picture of 0 by 0.
function playing(v) { return !!v && v.connected === true && !(v.width === 0 && v.height === 0); }

class Saver {
  // luna(uri, params) => Promise; subscribe(uri, params, onPayload) => {cancel()};
  // launch() => Promise; save(value); log(text)
  constructor(options) {
    Object.assign(this, { fs: fsDefault, dir: '/dev/input', now: Date.now, log: () => {}, save: () => {} }, options);
    this.value = CHOICES.includes(options.value) ? options.value : 'off';
    this.devices = {};
    this.chunk = Buffer.alloc(SIZE * 64);
    this.lastInput = this.now();
    this.wanted = false;    // LG asked for a screensaver since the last press
    this.showing = false;   // started, and nothing pressed since
    this.busy = false;
    this.asks = null;
  }
  start() {
    this.apply();
    setInterval(() => this.poll(), 1000);
    setInterval(() => { this.scan(); this.tick().catch(() => {}); }, 5000);
  }
  item() { return { key: 'saver', value: this.value, choices: CHOICES.slice() }; }
  set(value) {
    if (!CHOICES.includes(value)) return false;
    this.value = value;
    this.save(value);
    this.touched();
    this.apply();
    return true;
  }
  apply() {
    const on = this.value !== 'off';
    if (on) this.scan(); else this.closeDevices();
    if (on && !this.asks) {
      try { this.asks = this.subscribe(POWER + 'registerScreenSaverRequest', { subscribe: true, clientName: CLIENT }, (p) => this.asked(p)); }
      catch (e) { this.log('screensaver requests: ' + e.message); }
    } else if (!on && this.asks) {
      try { this.asks.cancel(); } catch (e) {}
      this.asks = null;
    }
  }
  asked(payload) {
    if (!payload || !payload.timestamp) return;
    this.wanted = true;
    this.luna(POWER + 'responseScreenSaverRequest', { clientName: CLIENT, ack: this.value === 'off', timestamp: payload.timestamp }).catch(() => {});
  }
  touched() { this.lastInput = this.now(); this.wanted = false; this.showing = false; }

  // Remotes come and go: the list is looked at again every few seconds.
  scan() {
    if (this.value === 'off') return;
    let names = [];
    try { names = this.fs.readdirSync(this.dir).filter((n) => /^event\d+$/.test(n)); } catch (e) {}
    const flags = this.fs.constants.O_RDONLY | this.fs.constants.O_NONBLOCK;
    names.forEach((n) => { if (!(n in this.devices)) try { this.devices[n] = this.fs.openSync(this.dir + '/' + n, flags); } catch (e) {} });
  }
  closeDevices() {
    Object.keys(this.devices).forEach((n) => this.drop(n));
  }
  drop(name) {
    try { this.fs.closeSync(this.devices[name]); } catch (e) {}
    delete this.devices[name];
  }
  poll() {
    let seen = false;
    Object.keys(this.devices).forEach((name) => {
      for (;;) {
        let n;
        try { n = this.fs.readSync(this.devices[name], this.chunk, 0, this.chunk.length, null); }
        catch (e) { if (e.code !== 'EAGAIN' && e.code !== 'EWOULDBLOCK') this.drop(name); return; }
        if (!n) return;
        // Keys, and the pointer's movement.
        for (let at = 0; at + SIZE <= n; at += SIZE) if ([1, 2, 3].includes(this.chunk.readUInt16LE(at + SIZE - 8))) seen = true;
        if (n < this.chunk.length) return;
      }
    });
    if (seen) this.touched();
  }
  async tick() {
    if (this.value === 'off' || this.showing || this.busy) return false;
    const since = this.lastInput;
    if (this.now() - since < Number(this.value) * 60000) return false;
    this.busy = true;
    try {
      const power = await this.luna(POWER + 'getPowerState', {});
      if (!power || power.state !== 'Active') return false;
      if (!this.wanted) {
        const out = await this.luna('luna://com.webos.service.videooutput/getStatus', {});
        if (!out || !Array.isArray(out.video) || out.video.some(playing)) return false;
      }
      // A press while the TV was answering.
      this.poll();
      if (this.lastInput !== since || this.value === 'off') return false;
      this.showing = true;
      const r = await this.launch();
      this.log('screensaver after ' + this.value + ' min: ' + !!(r && r.returnValue));
      return true;
    } finally { this.busy = false; }
  }
}
module.exports = { Saver, CHOICES };
