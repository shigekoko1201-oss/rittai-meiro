import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, initial, move, solve, stars } from '../src/rules.js';

const play = (floors, dirs) => {
  const map = parse({ floors });
  let s = initial(map);
  for (const c of dirs) {
    const r = move(map, s, 'NESW'.indexOf(c));
    if (!r) return null;
    s = r.state;
  }
  return s;
};

test('段差や何もない場所へは進めない', () => {
  assert.equal(play([['S.']], 'E'), null);
  assert.equal(play([['S#']], 'W'), null);
});
test('階段で上り下りでき、横からは入れない', () => {
  const m = [['S>.', '.#.'], ['..G']];
  assert.equal(play(m, 'EE').f, 1);
  assert.ok(play(m, 'EE').won);
  assert.equal(play(m, 'ES'), null);
  assert.equal(play([['#>.'], ['..S']], 'WW').f, 0);
});
test('橋は上も下も通れる', () => {
  assert.equal(play([['S#G'], ['.=.']], 'EE').won, true);
});
test('エレベーターは反対の階へ運び、何度でも迎えに来る', () => {
  const m = [['SE#'], ['.E#']];
  assert.equal(play(m, 'E').f, 1);
  const s = play(m, 'EEWE');
  assert.deepEqual([s.x, s.f], [2, 0]);
  assert.equal(play(m, 'EEWWE').f, 1);
});
test('鍵がないと扉は通れない', () => {
  assert.equal(play([['aSAG']], 'E'), null);
  assert.ok(play([['aSAG']], 'WEEE').won);
  assert.equal(play([['aSBG']], 'WEE'), null);
});
test('スイッチを踏むたびに橋が入れ替わる', () => {
  const row = [['pS1P']];
  assert.ok(play(row, 'W'));
  assert.equal(play(row, 'EWW'), null);
  assert.ok(play(row, 'EE'));
  assert.ok(play(row, 'EWEWW'));
});
test('くずれる床は離れると消える', () => {
  assert.equal(play([['S%#']], 'EEW'), null);
  assert.equal(play([['S%#']], 'EWE'), null);
});
test('ゴール後は動けない・歩数を数える・元の状態は変わらない', () => {
  assert.equal(play([['SG#']], 'EE'), null);
  assert.equal(play([['S#G']], 'EE').steps, 2);
  const map = parse({ floors: [['S%G']] });
  const s = initial(map), before = JSON.stringify(s);
  move(map, move(map, s, 1).state, 1);
  assert.equal(JSON.stringify(s), before);
});
test('解けない面は null、星の境目', () => {
  assert.equal(solve(parse({ floors: [['S.G']] })), null);
  assert.deepEqual([stars(10, 10), stars(11, 10), stars(15, 10), stars(16, 10)], [3, 2, 2, 1]);
});
