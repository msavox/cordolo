// The quick panel's settings (UP on the Home row): sleep timer, sound output,
// picture mode and panel light, read from and written to LG's settings service
// with luna-send. What a setting may take is what this TV describes
// (getSystemSettingDesc), never a list of our own, except the sleep timer's
// where the TV describes none. The sound outputs it describes are all those
// webOS knows, present or not (seen on a B4, webOS 11): only those the audio
// service also names are offered, and with fewer than two there is no tile. A setting the TV does not have, hides or greys
// out is left out. The picture's values belong to one input: read and written
// without a dimension they are those of the picture on screen, and which
// input that is goes along, so the panel can tell when it is another one.
// Plain ES5: on webOS 4 this runs on node 0.12.
'use strict';
var SERVICE = 'luna://com.webos.settingsservice/';
var AUDIO = 'luna://com.webos.service.audio/getSoundOutput';
var KEYS = [
  {key: 'sleepTimer', category: 'time', values: ['off', '10', '30', '60', '90', '120']},
  {key: 'soundOutput', category: 'sound'},
  {key: 'pictureMode', category: 'picture'},
  {key: 'backlight', category: 'picture', range: true}
];

function entryFor(key) {
  for (var i = 0; i < KEYS.length; i++) if (KEYS[i].key === key) return KEYS[i];
  return null;
}
function simple(v) { return (typeof v === 'string' && v !== '') || typeof v === 'number'; }

// A whole number from a number or its text, else null.
function whole(v) {
  if (!simple(v) || !/^\d+(\.0+)?$/.test(String(v))) return null;
  return Math.round(Number(v));
}

// One setting from the two answers, or null when it has no place in the panel.
function parse(entry, got, desc) {
  var settings = got && got.returnValue !== false && got.settings, value = settings && settings[entry.key];
  if (!simple(value)) return null;
  var about = null, list = (desc && desc.results) || [], i;
  for (i = 0; i < list.length; i++) if (list[i] && list[i].key === entry.key) about = list[i];
  if (about && about.ui && (about.ui.visible === false || about.ui.active === false)) return null;
  var values = (about && about.values) || {}, out = {key: entry.key, value: String(value)};
  if (entry.category === 'picture') {
    out.input = String((got.dimension && got.dimension.input) || '');
    // Gallery holds the picture as it is.
    if (out.input === 'gallery') return null;
  }
  if (entry.range) {
    var r = values.range || values, min = whole(r.min), max = whole(r.max), now = whole(value);
    if (now === null) return null;
    out.value = String(now);
    out.min = min === null ? 0 : min;
    out.max = max === null ? 100 : max;
    return out.max > out.min ? out : null;
  }
  var choices = [], from = values.arrayExt || values.array;
  if (Array.isArray(from)) from.forEach(function (v) {
    var one = v && typeof v === 'object' ? v : {value: v};
    if (simple(one.value) && one.visible !== false && one.active !== false && choices.indexOf(String(one.value)) < 0) choices.push(String(one.value));
  });
  if (!choices.length && entry.values) choices = entry.values.slice(0);
  if (!choices.length) return null;
  // The value it has now is always one of them.
  if (choices.indexOf(out.value) < 0) choices.unshift(out.value);
  out.choices = choices;
  return out;
}

// The sound output with only what the audio service names, or null.
function present(item, audio) {
  var named = audio && audio.returnValue !== false && audio.settingsSoundOutputs;
  if (!item || !Array.isArray(named)) return null;
  item.choices = item.choices.filter(function (v) { return v === item.value || named.indexOf(v) >= 0; });
  return item.choices.length > 1 ? item : null;
}

function allowed(item, value) {
  if (item.choices) return item.choices.indexOf(value) >= 0;
  var n = whole(value);
  return n !== null && String(n) === value && n >= item.min && n <= item.max;
}

// luna(uri, params, done(answer or null))
function Quick(luna) { this.luna = luna; }
Quick.prototype.one = function (entry, done) {
  var luna = this.luna, ask = {category: entry.category, keys: [entry.key]};
  luna(SERVICE + 'getSystemSettings', ask, function (got) {
    if (!parse(entry, got, entry.values || entry.range ? null : {results: [{key: entry.key, values: {array: ['x']}}]})) return done(null);
    luna(SERVICE + 'getSystemSettingDesc', ask, function (desc) {
      var item = parse(entry, got, desc);
      if (!item || entry.key !== 'soundOutput') return done(item);
      luna(AUDIO, {}, function (audio) { done(present(item, audio)); });
    });
  });
};
Quick.prototype.read = function (done) {
  var self = this, found = [], left = KEYS.length;
  KEYS.forEach(function (entry, i) {
    self.one(entry, function (item) {
      found[i] = item;
      if (--left === 0) done({ok: true, items: found.filter(function (x) { return x; })});
    });
  });
};
// Checked against what the TV allows now, not when the panel read it: the
// input on screen may have changed since. input: the one the panel showed.
Quick.prototype.write = function (key, value, input, done) {
  var self = this, entry = entryFor(key);
  if (!entry || typeof value !== 'string') return done({ok: false, error: 'setting'});
  self.one(entry, function (item) {
    if (!item || !allowed(item, value)) return done({ok: false, error: 'value'});
    if (item.input !== undefined && item.input !== input) return done({ok: false, error: 'input'});
    var settings = {};
    settings[key] = value;
    self.luna(SERVICE + 'setSystemSettings', {category: entry.category, settings: settings}, function (r) {
      if (!r || r.returnValue !== true) return done({ok: false, error: 'refused'});
      self.read(done);
    });
  });
};

// luna-send, as root: the one way that is the same on every webOS here.
// Its stdin is /dev/null: on a pipe that is closed it leaves before the answer
// (seen on webOS 11, exit code 0 and nothing printed), on an open one it may wait.
function lunaSend(uri, params, done) {
  var text = '', over = false, child;
  function end() {
    if (over) return;
    over = true;
    clearTimeout(timer);
    var answer = null;
    try { answer = JSON.parse(text); } catch (e) {}
    done(answer);
  }
  var timer = setTimeout(function () { if (child) child.kill(); end(); }, 5000);
  try {
    child = require('child_process').spawn('luna-send', ['-n', '1', uri, JSON.stringify(params)], {stdio: ['ignore', 'pipe', 'ignore']});
  } catch (e) { return end(); }
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', function (d) { text += d; });
  child.on('error', end);
  child.on('close', end);
}

module.exports = {Quick: Quick, parse: parse, allowed: allowed, present: present, lunaSend: lunaSend, KEYS: KEYS};
