// 移動と仕掛けのルール。画面には一切触らない。
// 向き: 0=北(-z) 1=東(+x) 2=南(+z) 3=西(-x)
export const DX = [0, 1, 0, -1];
export const DZ = [-1, 0, 1, 0];
const STAIR = { '^': 0, '>': 1, 'v': 2, '<': 3 };
const KEYS = { a: 1, b: 2 };
const DOORS = { A: 1, B: 2 };
const SWITCHES = { 1: 1, 2: 2 };
// 小文字=最初から出ている橋、大文字=最初は消えている橋
const BRIDGES = { p: [1, true], P: [1, false], q: [2, true], Q: [2, false] };

export const key = (x, f, z) => `${x},${f},${z}`;
export const stairDir = (c) => STAIR[c];
export const bridgeInfo = (c) => BRIDGES[c];

export function parse(level) {
  const tiles = new Map();
  let start = null, goal = null;
  const lifts = [];
  level.floors.forEach((rows, f) => rows.forEach((row, z) => [...row].forEach((c, x) => {
    if (c === '.') return;
    if (!/[#=SG^v<>EabAB12pPqQ%]/.test(c)) throw new Error(`不明な記号 ${c}`);
    tiles.set(key(x, f, z), { x, f, z, c });
    if (c === 'S') start = { x, f, z };
    if (c === 'G') goal = { x, f, z };
    if (c === 'E') {
      const l = lifts.find((l) => l.x === x && l.z === z);
      if (l) l.floors.push(f); else lifts.push({ x, z, floors: [f] });
    }
  })));
  return {
    tiles, start, goal, lifts,
    W: Math.max(...level.floors.flat().map((r) => r.length)),
    D: Math.max(...level.floors.map((r) => r.length)),
    F: level.floors.length,
  };
}

export function initial(map) {
  return { ...map.start, keys: 0, toggle: 0, gone: [], lifts: map.lifts.map((l) => l.floors[0]), steps: 0, won: false };
}

export function bridgeOn(c, state) {
  const [bit, on] = BRIDGES[c];
  return on !== !!(state.toggle & bit);
}

// その場所に今、立てるなら記号を返す
function at(map, s, x, f, z) {
  const t = map.tiles.get(key(x, f, z));
  if (!t) return null;
  if (t.c === '%' && s.gone.includes(key(x, f, z))) return null;
  if (BRIDGES[t.c] && !bridgeOn(t.c, s)) return null;
  if (DOORS[t.c] && !(s.keys & DOORS[t.c])) return null;
  return t.c;
}

// 1マス進む。進めなければ null
export function move(map, s, dir) {
  if (s.won) return null;
  const here = map.tiles.get(key(s.x, s.f, s.z)).c;
  let level = s.f;
  if (here in STAIR) {
    if (dir === STAIR[here]) level = s.f + 1;
    else if (dir !== (STAIR[here] + 2) % 4) return null;
  }
  const x = s.x + DX[dir], z = s.z + DZ[dir];
  let f = level;
  let c = at(map, s, x, level, z);
  if (c && c in STAIR && STAIR[c] !== dir) return null;
  if (!c) {
    f = level - 1;
    c = at(map, s, x, f, z);
    if (!c || !(c in STAIR) || STAIR[c] !== (dir + 2) % 4) return null;
  }
  const n = { ...s, x, f, z, steps: s.steps + 1 };
  const events = [];
  if (here === '%') {
    n.gone = [...s.gone, key(s.x, s.f, s.z)].sort();
    events.push({ type: 'crumble' });
  }
  if (KEYS[c] && !(s.keys & KEYS[c])) {
    n.keys = s.keys | KEYS[c];
    events.push({ type: 'key', key: c });
  }
  if (SWITCHES[c]) {
    n.toggle = s.toggle ^ SWITCHES[c];
    events.push({ type: 'switch' });
  }
  if (c === 'E') {
    const i = map.lifts.findIndex((l) => l.x === x && l.z === z);
    const to = map.lifts[i].floors.find((v) => v !== f);
    events.push({ type: 'lift', index: i, waiting: s.lifts[i], from: f, to });
    n.lifts = s.lifts.map((v, j) => (j === i ? to : v));
    n.f = to;
  }
  if (c === 'G') { n.won = true; events.push({ type: 'goal' }); }
  return { state: n, events };
}

const id = (s) => `${s.x},${s.f},${s.z}|${s.keys}|${s.toggle}|${s.gone.join(' ')}`;

// 最短の手順を返す。解けなければ null
export function solve(map, from = initial(map)) {
  if (from.won) return [];
  const seen = new Map([[id(from), null]]);
  let queue = [from];
  while (queue.length) {
    const next = [];
    for (const s of queue) for (let d = 0; d < 4; d++) {
      const r = move(map, s, d);
      if (!r || seen.has(id(r.state))) continue;
      seen.set(id(r.state), [id(s), d]);
      if (r.state.won) {
        const path = [];
        for (let p = seen.get(id(r.state)); p; p = seen.get(p[0])) path.unshift(p[1]);
        return path;
      }
      next.push(r.state);
    }
    queue = next;
  }
  return null;
}

export function stars(steps, best) {
  return steps <= best ? 3 : steps <= best * 1.5 ? 2 : 1;
}
