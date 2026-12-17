// ScummVM's games among the apps: each game ScummVM has in its list is a tile
// of its own, opened straight into the game. The list is ScummVM's settings
// file, read again with each app list, so a game added or removed there comes
// and goes here. The pictures are the ScummVM project's own icons, fetched once
// per game (github.com/scummvm/scummvm-icons) and kept with the other icons;
// until one is there, or for a game without one, ScummVM's icon stands in.
'use strict';
const fs = require('fs');
const path = require('path');
const ID = 'org.scummvm.scummvm';
const PREFIX = 'scummvm:';
const ICONS = 'https://raw.githubusercontent.com/scummvm/scummvm-icons/master/icons/';
const NAME = /^[A-Za-z0-9_-]+$/;

// The games of a settings file: [{target, title, engine, game, path}].
function parse(text) {
  const games = [];
  let game = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim(), head = /^\[(.+)\]$/.exec(line), at = line.indexOf('=');
    if (head) {
      game = NAME.test(head[1]) && head[1] !== 'scummvm' && head[1] !== 'keymapper' && head[1] !== 'cloud' ? { target: head[1] } : null;
      if (game) games.push(game);
    } else if (game && at > 0 && line[0] !== '#' && line[0] !== ';') {
      const key = line.slice(0, at).trim(), value = line.slice(at + 1).trim();
      if (key === 'description') game.title = value;
      else if (key === 'engineid') game.engine = value;
      else if (key === 'gameid') game.game = value;
      else if (key === 'path') game.path = value;
    }
  }
  return games.filter((g) => g.game || g.path);
}
// "The Curse of Monkey Island (Windows/Italian)": the version is left out,
// unless two games would then read the same.
function titles(games) {
  const short = (g) => (g.title || g.target).replace(/\s*\([^()]*\)\s*$/, '') || g.title;
  return games.map((g) => games.filter((o) => short(o) === short(g)).length > 1 ? g.title || g.target : short(g));
}

class ScummVM {
  // folder: the installed app's; cache: where icons go; luna(uri, params) =>
  // Promise; fetch(url, done(buffer or null)); measure as the other icons'.
  constructor(options) {
    Object.assign(this, { proc: '/proc', log: () => {}, wait: 250 }, options);
    this.asked = {};
  }
  list() {
    let text = null;
    for (const file of ['.config/scummvm/scummvm.ini', 'scummvm.ini']) {
      try { text = fs.readFileSync(path.join(this.folder, file), 'utf8'); break; } catch (e) {}
    }
    if (text === null) return [];
    // A game on a drive that is not plugged in stays out until it is.
    const games = parse(text).filter((g) => !g.path || fs.existsSync(g.path));
    const names = titles(games);
    return games.map((g, i) => ({ id: PREFIX + g.target, title: names[i], icon: this.icon(g) }));
  }
  // "cache/<name>" once the picture is here, else '' and it is asked for.
  icon(g) {
    if (!NAME.test(g.engine || '') || !NAME.test(g.game || '')) return '';
    const name = 'scummvm-' + g.engine + '-' + g.game + '.png';
    if (fs.existsSync(path.join(this.cache, name))) return 'cache/' + name;
    // Asked for again after ten minutes: the TV may have been offline.
    if (!(Date.now() - this.asked[name] < 600000)) {
      this.asked[name] = Date.now();
      this.take(name, [g.engine + '-' + g.game, g.engine]);
    }
    return '';
  }
  take(name, from) {
    if (!from.length) return;
    this.fetch(ICONS + from[0] + '.png', (data) => {
      if (!data || data.length < 8 || data.readUInt32BE(0) !== 0x89504e47) return this.take(name, from.slice(1));
      try {
        fs.mkdirSync(this.cache, { recursive: true });
        fs.writeFileSync(path.join(this.cache, name + '.new'), data, { mode: 0o644 });
        fs.renameSync(path.join(this.cache, name + '.new'), path.join(this.cache, name));
        this.log('ScummVM icon ' + from[0]);
      } catch (e) { this.log('ScummVM icon ' + from[0] + ': ' + e.message); }
    });
  }
  // What runs now: null (ScummVM does not), '' (its own list) or a game.
  running() {
    let pids = [];
    try { pids = fs.readdirSync(this.proc).filter((p) => /^\d+$/.test(p)); } catch (e) {}
    for (const pid of pids) {
      let line = '';
      try { line = fs.readFileSync(path.join(this.proc, pid, 'cmdline'), 'utf8'); } catch (e) { continue; }
      if (!/(^|\/)scummvm\.bin\0/.test(line)) continue;
      const m = /"target"\s*:\s*"([A-Za-z0-9_-]+)"/.exec(line);
      return m ? m[1] : '';
    }
    return null;
  }
  // ScummVM reads the game only as it starts: the same game still open comes
  // back as it was left, for another one it is closed first.
  async launch(id) {
    const target = id.slice(PREFIX.length), now = this.running(), app = 'luna://com.webos.applicationManager/';
    if (!NAME.test(target)) return { returnValue: false, errorText: 'unknown game' };
    if (now === target) return this.luna(app + 'launch', { id: ID });
    if (now !== null) {
      await this.luna(app + 'closeByAppId', { id: ID });
      for (let i = 0; i < 20 && this.running() !== null; i++) await new Promise((ok) => setTimeout(ok, this.wait));
    }
    return this.luna(app + 'launch', { id: ID, params: { target: target } });
  }
}
module.exports = { ScummVM, parse, titles, ID, PREFIX };
