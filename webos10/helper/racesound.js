// What the race needs of the TV's sound: its own files, computed once (sounds.js)
// in a process of their own, and the picture's sound out of the way while
// somebody drives. The volume of the streams on screen goes to 0 and back to what
// it was; what was changed is kept in a file too, so that a helper that died
// meanwhile puts it right when it starts again.
'use strict';
const path = require('path');
const sounds = require('./sounds');
const AUDIO = 'luna://com.webos.service.audiooutput/audio/setInputVolume';
const STREAMS = 'luna://com.webos.service.audio/getStreamStatus';

class RaceSound {
  // folder: the sounds'; note: the file of changed streams; luna(uri, params) =>
  // Promise; run(script, folder, done) makes the files.
  constructor(options) { Object.assign(this, { fs: require('fs'), log: () => {}, lease: 130000, again: 4000 }, options); this.held = {}; this.wanted = false; this.making = false; this.queue = Promise.resolve(); }
  start() {
    let left = null;
    try { left = JSON.parse(this.fs.readFileSync(this.note, 'utf8')); } catch (e) {}
    if (left && typeof left === 'object') { this.held = left; this.later(() => this.restore()); }
  }
  // The folder when its files are there; else they are made, for the next time.
  files() {
    if (sounds.ready(this.folder)) return this.folder;
    if (!this.making) { this.making = true; this.run(path.join(__dirname, 'sounds.js'), this.folder, (e) => { this.making = false; this.log('race sounds: ' + (e ? e.message : 'made')); }); }
    return '';
  }
  on() {
    this.wanted = true; this.renew();
    clearInterval(this.watch);
    this.watch = setInterval(() => this.later(() => this.quiet()), this.again);   // a channel's new stream
    return this.later(() => this.quiet());
  }
  renew() { if (!this.wanted) return; clearTimeout(this.end); this.end = setTimeout(() => this.off(), this.lease); }
  off() { this.wanted = false; clearTimeout(this.end); clearInterval(this.watch); return this.later(() => this.restore()); }
  later(work) { this.queue = this.queue.then(work).catch((e) => this.log('race sound: ' + e.message)); return this.queue; }
  async quiet() {
    if (!this.wanted) return;
    const r = await this.luna(STREAMS, {});
    for (const s of (r && r.streamObject) || []) {
      // The mixers carry the apps' own sounds, the race's among them.
      if (!s || !s.source || !s.sink || s.activeStatus === false || /MIXER/i.test(s.source) || !(s.inputVolume > 0)) continue;
      const key = s.source + ' ' + s.sink;
      if (!(key in this.held)) this.held[key] = s.inputVolume;
      this.keep();
      await this.luna(AUDIO, { source: s.source, sink: s.sink, volume: 0 });
    }
  }
  async restore() {
    if (this.wanted) return;
    for (const key of Object.keys(this.held)) {
      const at = key.split(' '), r = await this.luna(AUDIO, { source: at[0], sink: at[1], volume: this.held[key] });
      if (!r || !r.returnValue) this.log('race sound: ' + key + ' not put back');
      delete this.held[key];
    }
    this.keep();
  }
  keep() {
    try { if (Object.keys(this.held).length) this.fs.writeFileSync(this.note, JSON.stringify(this.held)); else this.fs.unlinkSync(this.note); } catch (e) {}
  }
}
module.exports = { RaceSound };
