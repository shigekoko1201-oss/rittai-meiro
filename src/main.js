import { parse, initial, move, solve, stars } from './rules.js';
import { LEVELS } from './levels.js';
import { View } from './view.js';
import { sound, play } from './sound.js';

const $ = (id) => document.getElementById(id);
const SAVE = 'rittai-meiro-v1';
const save = { best: {}, muted: false };
try {
  const d = JSON.parse(localStorage.getItem(SAVE));
  if (d && typeof d.best === 'object' && d.best) save.best = d.best;
  save.muted = !!(d && d.muted);
} catch { /* 保存できない環境 */ }
const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* 同上 */ } };

const maps = LEVELS.map(parse);
const mins = maps.map((m) => solve(m).length);
const starsOf = (i) => (Number.isFinite(save.best[i]) ? stars(save.best[i], mins[i]) : 0);
const opened = (i) => i === 0 || starsOf(i - 1) > 0;

let view;
try { view = new View($('stage')); } catch (e) {
  $('error').hidden = false;
  throw e;
}

let level = 0, map, state, history = [], busy = false, queued = null, run = 0;

const starRow = (n) => [1, 2, 3].map((i) => `<svg class="star ${i <= n ? 'on' : ''}" viewBox="0 0 24 24"><use href="#i-star"/></svg>`).join('');

function hud() {
  $('level-no').textContent = level + 1;
  $('level-name').textContent = LEVELS[level].name;
  $('steps').textContent = state.steps;
  $('key-a').hidden = !(state.keys & 1);
  $('key-b').hidden = !(state.keys & 2);
  $('undo').disabled = !history.length;
  // もう届かなくなったら「戻す」を光らせる
  const risky = LEVELS[level].floors.flat().some((r) => r.includes('%'));
  $('undo').classList.toggle('pulse', risky && !state.won && !solve(map, state));
}

function hints() {
  $('hint').hidden = !(level === 0 && state.steps === 0);
  const turn = level === 1 && view.turn === 0;
  $('left').classList.toggle('pulse', turn);
  $('right').classList.toggle('pulse', turn);
}

function start(i) {
  run++;
  level = i;
  map = maps[i];
  state = initial(map);
  history = [];
  busy = false;
  queued = null;
  view.resetTurn();
  view.latest = null;
  view.load(map, state);
  $('clear').hidden = $('select').hidden = true;
  hud();
  hints();
}

const playing = () => $('clear').hidden && $('select').hidden;

async function go(dir) {
  if (!playing() || state.won) return;
  if (busy) { queued = dir; return; }
  busy = true;
  const me = run;
  const r = move(map, state, dir);
  if (!r) {
    play('bump');
    await view.bump(state, dir);
  } else {
    const prev = state;
    history.push(prev);
    state = r.state;
    view.latest = state;
    hud();
    hints();
    play('step');
    const ev = r.events;
    if (ev.some((e) => e.type === 'crumble')) play('crumble');
    if (ev.some((e) => e.type === 'lift')) play('lift');
    await view.step(prev, state, dir, ev);
    if (me !== run) return;
    for (const t of ['key', 'switch']) if (ev.some((e) => e.type === t)) play(t);
  }
  if (me !== run) return;
  view.sync(state);
  if (state.won) return finish(me);
  busy = false;
  const q = queued;
  queued = null;
  if (q !== null) go(q);
}

async function finish(me) {
  const before = save.best[level];
  save.best[level] = Number.isFinite(before) ? Math.min(before, state.steps) : state.steps;
  store();
  play('goal');
  await view.cheer();
  if (me !== run) return;
  const n = stars(state.steps, mins[level]), last = level === LEVELS.length - 1;
  $('clear-title').textContent = last ? '全部の面をクリア！' : `${level + 1}面 クリア！`;
  $('clear-stars').innerHTML = starRow(n);
  $('clear-steps').textContent = n === 3 ? `${state.steps}歩　最短です！` : `${state.steps}歩　（最短は${mins[level]}歩）`;
  $('next').textContent = last ? '面えらびへ' : '次の面へ';
  $('clear').hidden = false;
  $('next').focus({ preventScroll: true });
}

function undo() {
  if (!playing() || state.won || !history.length) return;
  run++;
  busy = false;
  queued = null;
  view.anims = [];
  state = history.pop();
  view.latest = state;
  view.sync(state);
  play('undo');
  hud();
  hints();
}

function turn(d) {
  if (!playing()) return;
  view.rotate(d);
  hints();
}

function openSelect() {
  $('grid').innerHTML = LEVELS.map((l, i) => `<button class="cell" data-i="${i}" ${opened(i) ? '' : 'disabled'}
    aria-label="${i + 1}面 ${l.name}${opened(i) ? '' : ' まだ開いていません'}"><b>${i + 1}</b>
    ${opened(i) ? `<span class="stars">${starRow(starsOf(i))}</span>` : '<svg class="lock" viewBox="0 0 24 24"><use href="#i-lock"/></svg>'}</button>`).join('');
  $('close').hidden = state.won;
  $('clear').hidden = true;
  $('select').hidden = false;
}

function mute(v) {
  sound.muted = save.muted = v;
  $('mute').setAttribute('aria-pressed', v);
  $('mute-icon').setAttribute('href', v ? '#i-mute' : '#i-sound');
}

$('menu').onclick = openSelect;
$('close').onclick = () => { $('select').hidden = true; };
$('grid').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) start(+b.dataset.i); };
$('left').onclick = () => turn(-1);
$('right').onclick = () => turn(1);
$('undo').onclick = undo;
$('reset').onclick = () => start(level);
$('retry').onclick = () => start(level);
$('next').onclick = () => (level === LEVELS.length - 1 ? openSelect() : start(level + 1));
$('mute').onclick = () => { mute(!save.muted); store(); play('step'); };

const KEYMAP = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code in KEYMAP) {
    if (playing()) { e.preventDefault(); go(view.dirFromKey(KEYMAP[e.code])); }
  } else if (e.repeat) return;
  else if (e.code === 'KeyQ') turn(-1);
  else if (e.code === 'KeyE') turn(1);
  else if (e.code === 'KeyZ') undo();
  else if (e.code === 'KeyR' && playing()) start(level);
  else if (e.code === 'Escape' && !$('select').hidden && !state.won) $('select').hidden = true;
});

// 指を離さずに動かし続けると、続けて進む
let touch = null;
const stage = $('stage');
stage.addEventListener('pointerdown', (e) => { touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => {
  if (!touch || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
  if (Math.hypot(dx, dy) < 34) return;
  touch.x = e.clientX;
  touch.y = e.clientY;
  go(view.dirFromScreen(dx, -dy));
});
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, () => { touch = null; });

mute(save.muted);
const first = LEVELS.findIndex((_, i) => !starsOf(i));
start(0);
if (first !== 0) openSelect();
