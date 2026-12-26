import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, initial, move, solve, key, stairDir } from '../src/rules.js';
import { LEVELS } from '../src/levels.js';

test('10面ある', () => assert.equal(LEVELS.length, 10));

LEVELS.forEach((lv, i) => test(`${i + 1}面 ${lv.name}`, (t) => {
  const map = parse(lv);
  const path = solve(map);
  assert.ok(path, 'クリアできる');
  t.diagnostic(`最短 ${path.length} 手 ${path.map((d) => 'NESW'[d]).join('')}`);
  let s = initial(map);
  for (const d of path) s = move(map, s, d).state;
  assert.ok(s.won);
  for (const l of map.lifts) assert.equal(l.floors.length, 2);
  for (const tile of map.tiles.values()) {
    if (stairDir(tile.c) !== undefined) assert.ok(!map.tiles.has(key(tile.x, tile.f + 1, tile.z)), '階段の真上は空ける');
  }
}));

const without = (n, re, to) => solve(parse({ floors: LEVELS[n - 1].floors.map((f) => f.map((r) => r.replace(re, to))) }));
test('仕掛けを使わないとクリアできない', () => {
  assert.equal(without(5, /a/g, '#'), null);
  assert.equal(without(6, /E/g, '#'), null);
  assert.equal(without(7, /[12]/g, '#'), null);
  for (const re of [/a/g, /b/g]) { assert.equal(without(8, re, '#'), null); assert.equal(without(10, re, '#'), null); }
  for (const re of [/a/g, /1/g, /2/g]) assert.equal(without(9, re, '#'), null);
  for (const re of [/E/g, /1/g]) assert.equal(without(10, re, '#'), null);
});
