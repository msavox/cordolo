'use strict';
// Cordolo Race's rules: circuits that close, points, cups, players and records.
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = {}; const text = fs.readFileSync(path.join(__dirname, '../ui/Race.js'), 'utf8').replace('.pragma library', '');
new Function('out', text + '\nfor (const k of ["circuits","circuit","cups","points","levels","valid","addPlayer","dropPlayer","record","bestLap","newSeason","score","standing","over","draw","outline","clean","clockText"]) out[k] = eval(k);')(R);
const F = 2 * Math.PI / 14400;
for (const base of R.circuits) for (const c of [base, R.circuit(base.id + '-r')]) {
  for (const w of [c.x, c.y]) for (const n of [w[1], w[3]]) assert(n === Math.round(n) && (c.lap === 14400 || n % 2 === 0), c.id + ' does not close');
  const bend = Math.abs(c.x[0]) * (c.x[1] * F) ** 2 + Math.abs(c.x[2]) * (c.x[3] * F) ** 2, slope = Math.abs(c.x[0]) * c.x[1] * F + Math.abs(c.x[2]) * c.x[3] * F;
  assert(bend < 0.0175 && slope < 0.75, c.id + ' ' + bend + ' ' + slope);
  assert((c.lap / 4) % c.gate === 0 && (c.lap / 4) % 300 === 0);
  const line = R.outline(c); line.forEach((p, i) => { const q = line[(i + 1) % line.length], dx = Math.abs(p[0] - q[0]), dy = Math.abs(p[1] - q[1]); assert(p[0] >= 0 && p[0] <= 1.6 && p[1] >= 0 && p[1] <= 1 && (dx < 1e-9 || dy < 1e-9 || Math.abs(dx - dy) < 1e-9), c.id); });
}
assert(R.circuit('vesuvio-r').x[0] === -R.circuit('vesuvio').x[0] && R.circuit('vesuvio').name === 'Vesuvio' && R.circuit('what').id === 'lungomare');
for (const cup of R.cups) { assert(cup.races.length === 4); for (const id of cup.races) assert(R.circuit(id).id === id, id); }
console.log('PASS every circuit closes, both ways round, and can be driven');
let d = R.valid(null); assert.deepStrictEqual(d, { players: [], at: 0, level: 0, records: {} });
d = R.addPlayer(d, '  matteo!'); d = R.addPlayer(d, 'Giò'); assert.deepStrictEqual(d.players.map((p) => p.name), ['MATTEO', 'GI']);
d = R.addPlayer(d, 'matteo'); assert(d.players.length === 2 && d.at === 0); assert(R.addPlayer(d, ' ! ').players.length === 2);
for (let i = 0; i < 12; i++) d = R.addPlayer(d, 'P' + i); assert(d.players.length === 8);
d.at = 3; d = R.dropPlayer(d, 1); assert(d.at === 2 && d.players.length === 7);
console.log('PASS players: names cleaned, none twice, eight at most');
assert(R.record(d, 'molo', 'lap', 'ANNA', 60.123) === 1 && R.record(d, 'molo', 'lap', 'BEA', 59) === 1 && R.record(d, 'molo', 'lap', 'ANNA', 61) === 0);
assert(R.record(d, 'molo', 'lap', 'ANNA', 58) === 1 && d.records.molo.lap.length === 2 && R.bestLap(d, 'molo') === 58 && R.bestLap(d, 'vesuvio') === 0);
for (const [i, n] of ['C', 'D', 'E', 'F'].entries()) R.record(d, 'molo', 'lap', n, 70 + i); assert(d.records.molo.lap.length === 5 && R.record(d, 'molo', 'lap', 'G', 99) === 0);
assert.deepStrictEqual(R.valid(JSON.parse(JSON.stringify(d))), d);
assert.deepStrictEqual(R.valid({ players: [{ name: 'A', season: { cup: 9, points: [1] } }, 7, { name: 'a' }], records: { molo: { lap: [{ name: 'x', time: 'y' }] }, other: {} }, at: 44 }), { players: [{ name: 'A', ship: 0, cup: 0, season: null }], at: 0, level: 0, records: { molo: { lap: [], race: [] } } });
console.log('PASS records: one line a name, five at most; what is kept is checked');
let s = R.newSeason(0, 2); for (const order of [[0, 1, 2, 3, 4], [1, 0, 2, 3, 4], [4, 3, 2, 1, 0]]) s = R.score(s, order);
assert.deepStrictEqual(s.points, [18, 20, 15, 11, 11].map((v, i) => [10 + 7 + 1, 7 + 10 + 3, 5 + 5 + 5, 3 + 3 + 7, 1 + 1 + 10][i])); assert(!R.over(s));
s = R.score(s, [0, 1, 2, 3, 4]); assert(R.over(s) && R.standing(s)[0] === 0);
for (const place of [1, 2, 5]) { const seen = new Set(); for (let i = 0; i < 1000; i++) seen.add(R.draw(place, i / 1000)); assert([...seen].every((w) => w >= 1 && w <= 5) && seen.has(1) === (place !== 1)); }
assert(R.clockText(61.234) === '1:01.23' && R.clockText(0) === '-:--.--');
console.log('PASS points, standings and the draw of weapons');
