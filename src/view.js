// 3D表示。ルールの状態を受け取って描くだけで、判断はしない。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { key, stairDir, bridgeOn, bridgeInfo, DX, DZ } from './rules.js';

const FLOOR_COLORS = [0x7cc4a4, 0xf2c879, 0xee9a86, 0xa9a0e0];
const MARK = { a: 0xd8344f, b: 0x2f6fd6, 1: 0xe8751a, 2: 0x0f8f94 };
const SLAB = 0.2, OFFSET = 0.42, ELEV = 0.72;
const mats = new Map();
const mat = (color, extra = {}) => {
  const k = color + JSON.stringify(extra);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra }));
  return mats.get(k);
};
const faded = new Map();
const fadedOf = (m) => {
  if (!faded.has(m)) {
    const c = m.clone();
    c.transparent = true; c.opacity = 0.2; c.depthWrite = false;
    faded.set(m, c);
  }
  return faded.get(m);
};
const geo = {
  cube: new RoundedBoxGeometry(0.98, 0.98, 0.98, 2, 0.07),
  slab: new RoundedBoxGeometry(0.98, SLAB, 0.98, 2, 0.06),
  plank: new RoundedBoxGeometry(0.98, SLAB * 0.8, 0.27, 2, 0.05),
  step: new THREE.BoxGeometry(0.9, 0.25, 0.25),
  a: new THREE.TorusGeometry(0.15, 0.06, 10, 24),
  b: new THREE.OctahedronGeometry(0.21),
  1: new THREE.CylinderGeometry(0.24, 0.24, 0.1, 3),
  2: new THREE.CylinderGeometry(0.27, 0.27, 0.1, 4),
  pad: new THREE.CylinderGeometry(0.4, 0.42, 0.08, 28),
};
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const r = i % 2 ? 0.14 : 0.32, a = Math.PI / 2 + i * Math.PI / 5;
  starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
}
geo.star = new THREE.ExtrudeGeometry(starShape, { depth: 0.1, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
geo.star.translate(0, 0, -0.05);

const ease = (t) => t * t * (3 - 2 * t);

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a7c9, 2.1));
    this.sun = new THREE.DirectionalLight(0xfff1d8, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    this.ray = new THREE.Raycaster();
    this.turn = 0;      // 90度単位の向き(0-3)
    this.yaw = OFFSET;  // 表示中の角度
    this.anims = [];
    this.makePlayer();
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      this.frame(dt, now / 1000);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  makePlayer() {
    const g = this.player = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.27, 28, 20), mat(0xffffff, { roughness: 0.4 }));
    body.position.y = 0.27;
    body.castShadow = true;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 24), mat(0xd8344f));
    hat.position.y = 0.6;
    hat.castShadow = true;
    g.add(body, hat);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), mat(0x2b2440));
      eye.position.set(sx * 0.095, 0.32, 0.245);
      g.add(eye);
    }
    this.scene.add(g);
  }

  load(map, state) {
    if (this.world) this.scene.remove(this.world);
    this.anims = [];
    this.map = map;
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.solids = [];
    this.dyn = [];
    this.spin = [];
    this.liftObjs = [];
    this.center = new THREE.Vector3((map.W - 1) / 2, (map.F - 1) / 2, (map.D - 1) / 2);
    for (const t of map.tiles.values()) this.buildTile(t);
    map.lifts.forEach((l) => {
      const m = this.mesh(geo.slab, mat(0xffffff), this.world, l.x, 0, l.z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 28), mat(0x7a5cc9));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = SLAB / 2 + 0.01;
      m.add(ring);
      this.liftObjs.push(m);
      const [lo, hi] = l.floors;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, hi - lo + 0.5, 8), mat(0x7a5cc9));
        pole.position.set(l.x + sx * 0.46, (lo + hi) / 2 + 0.05, l.z + sz * 0.46);
        this.world.add(pole);
      }
    });
    const c = this.center;
    this.sun.position.set(c.x + 5, c.y + 13, c.z + 8);
    this.sun.target.position.copy(c);
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -10; s.right = s.top = 10; s.near = 1; s.far = 40;
    s.updateProjectionMatrix();
    this.player.rotation.set(0, Math.PI / 5, 0);
    this.sync(state);
  }

  mesh(g, m, parent, x, y, z) {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    o.userData.base = m;
    parent.add(o);
    this.solids.push(o);
    return o;
  }

  mark(k, parent, y, scale = 1) {
    const o = new THREE.Mesh(geo[k], mat(MARK[k], { roughness: 0.4 }));
    o.position.y = y;
    o.scale.setScalar(scale);
    o.castShadow = true;
    parent.add(o);
    return o;
  }

  buildTile(t) {
    const { x, f, z, c } = t, W = this.world;
    const color = FLOOR_COLORS[f % 4];
    const tint = new THREE.Color(color).multiplyScalar((x + z) % 2 ? 1 : 0.93).getHex();
    const g = new THREE.Group();
    g.position.set(x, f, z);
    W.add(g);
    if (c === 'E') return;

    if (bridgeInfo(c)) {
      const k = String(bridgeInfo(c)[0]);
      const slab = this.mesh(geo.slab, mat(new THREE.Color(MARK[k]).lerp(new THREE.Color(0xffffff), 0.45).getHex()), g, 0, -SLAB / 2, 0);
      const m = this.mark(k, slab, SLAB / 2 - 0.02, 0.8);
      const ghost = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.9, SLAB, 0.9)),
        new THREE.LineBasicMaterial({ color: MARK[k] }));
      ghost.position.y = -SLAB / 2;
      const flat = new THREE.Mesh(geo[k], fadedOf(mat(MARK[k], { roughness: 0.4 })));
      flat.position.y = -SLAB / 2;
      flat.scale.setScalar(0.8);
      g.add(ghost, flat);
      this.dyn.push((s) => { const on = bridgeOn(c, s); slab.visible = m.visible = on; ghost.visible = flat.visible = !on; });
      return;
    }
    if (c === '=') {
      for (const dz of [-0.33, 0, 0.33]) this.mesh(geo.plank, mat(0xb98254), g, 0, -SLAB * 0.4, dz);
      return;
    }
    if (c === '%') {
      const slab = new THREE.Group();
      g.add(slab);
      const m = mat(0xd9cfc4);
      for (const [px, pz, w, d] of [[-0.25, -0.2, 0.44, 0.54], [0.25, -0.28, 0.44, 0.38], [-0.25, 0.3, 0.44, 0.34], [0.25, 0.22, 0.44, 0.5]]) {
        this.mesh(new RoundedBoxGeometry(w, SLAB * 0.7, d, 1, 0.03), m, slab, px, -SLAB * 0.35, pz);
      }
      this.dyn.push((s) => { slab.visible = !s.gone.includes(key(x, f, z)); });
      t.obj = slab;
      return;
    }

    // ふつうの床: 真下に道がなければ地面まで積む
    let below = f - 1;
    while (below >= 0 && !this.map.tiles.has(key(x, below, z))) below--;
    if (below >= 0) {
      this.mesh(geo.slab, mat(tint), g, 0, -SLAB / 2, 0);
    } else {
      for (let y = f; y >= 0; y--) {
        const col = y === f ? tint : new THREE.Color(FLOOR_COLORS[y % 4]).multiplyScalar(0.9).getHex();
        this.mesh(geo.cube, mat(col), W, x, y - 0.5, z);
      }
    }
    const d = stairDir(c);
    if (d !== undefined) {
      const st = new THREE.Group();
      st.rotation.y = -d * Math.PI / 2;
      g.add(st);
      const m = mat(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55).getHex());
      for (let i = 0; i < 4; i++) for (let j = 0; j <= i; j++) {
        this.mesh(geo.step, m, st, 0, 0.125 + j * 0.25, 0.375 - i * 0.25);
      }
    }
    if (c === 'a' || c === 'b') {
      const k = this.mark(c, g, 0.38);
      this.spin.push(k);
      this.dyn.push((s) => { k.visible = !(s.keys & (c === 'a' ? 1 : 2)); });
    }
    if (c === 'A' || c === 'B') {
      const k = c.toLowerCase();
      const door = new THREE.Group();
      g.add(door);
      const box = this.mesh(new RoundedBoxGeometry(0.8, 0.78, 0.8, 2, 0.07), mat(new THREE.Color(MARK[k]).lerp(new THREE.Color(0xffffff), 0.35).getHex()), door, 0, 0.39, 0);
      for (let i = 0; i < 4; i++) {
        const side = new THREE.Group();
        side.rotation.y = i * Math.PI / 2;
        box.add(side);
        const e = this.mark(k, side, 0);
        e.position.z = 0.4;
        e.scale.set(1.1, 1.1, 0.4);
      }
      this.mark(k, box, 0.4).rotation.x = Math.PI / 2;
      this.dyn.push((s) => { door.visible = !(s.keys & (k === 'a' ? 1 : 2)); });
    }
    if (c === '1' || c === '2') {
      const pad = new THREE.Mesh(geo.pad, mat(0xffffff));
      pad.position.y = 0.04;
      pad.receiveShadow = true;
      g.add(pad);
      this.mark(c, g, 0.09);
    }
    if (c === 'G') {
      const s = new THREE.Mesh(geo.star, mat(0xffc928, { emissive: 0xffa800, emissiveIntensity: 0.55, roughness: 0.35 }));
      s.position.y = 0.5;
      s.castShadow = true;
      g.add(s);
      this.spin.push(s);
      this.dyn.push((st) => { s.visible = !st.won; });
    }
  }

  standY(s) {
    return s.f + (stairDir(this.map.tiles.get(key(s.x, s.f, s.z)).c) !== undefined ? 0.5 : 0);
  }

  sync(s) {
    this.dyn.forEach((fn) => fn(s));
    s.lifts.forEach((f, i) => { this.liftObjs[i].position.y = f - SLAB / 2; });
    this.player.position.set(s.x, this.standY(s), s.z);
    this.player.scale.setScalar(1);
  }

  tween(dur, fn) {
    return new Promise((done) => this.anims.push({ t: 0, dur, fn, done }));
  }

  face(dir) { this.player.rotation.y = Math.atan2(DX[dir], DZ[dir]); }

  async step(prev, next, dir, events) {
    const p = this.player, world = this.world;
    this.face(dir);
    const lift = events.find((e) => e.type === 'lift');
    if (lift && lift.waiting !== lift.from) {
      const o = this.liftObjs[lift.index];
      await this.tween(0.3, (t) => { o.position.y = lift.waiting + (lift.from - lift.waiting) * t - SLAB / 2; });
    }
    const y0 = this.standY(prev), y1 = lift ? lift.from : this.standY(next);
    const x0 = prev.x, z0 = prev.z;
    await this.tween(0.17, (t) => {
      p.position.set(x0 + (next.x - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 0.12, z0 + (next.z - z0) * t);
    });
    if (lift) {
      const o = this.liftObjs[lift.index];
      await this.tween(0.5, (t) => {
        p.position.y = lift.from + (lift.to - lift.from) * t;
        o.position.y = p.position.y - SLAB / 2;
      });
    }
    if (events.some((e) => e.type === 'crumble')) {
      const o = this.map.tiles.get(key(prev.x, prev.f, prev.z)).obj;
      this.tween(0.3, (t) => { if (this.world === world) { o.position.y = -t * 1.2; o.scale.setScalar(1 - t * 0.8); } })
        .then(() => { o.position.y = 0; o.scale.setScalar(1); if (this.world === world) this.dyn.forEach((fn) => fn(this.latest || next)); });
    }
  }

  async bump(state, dir) {
    this.face(dir);
    const p = this.player;
    await this.tween(0.14, (t) => {
      const k = Math.sin(t * Math.PI) * 0.12;
      p.position.x = state.x + DX[dir] * k;
      p.position.z = state.z + DZ[dir] * k;
    });
  }

  cheer() {
    const p = this.player, y = p.position.y, r = p.rotation.y;
    return this.tween(0.7, (t) => {
      p.position.y = y + Math.abs(Math.sin(t * Math.PI * 2)) * 0.4;
      p.rotation.y = r + t * Math.PI * 2;
    });
  }

  rotate(d) { this.turn += d; }
  resetTurn() { this.turn = 0; this.yaw = OFFSET; }

  // 画面上の向き(右+, 上+)に一番近い迷路の向き
  dirFromScreen(sx, sy) {
    const yaw = OFFSET - this.turn * Math.PI / 2;
    let best = 0, score = -Infinity;
    for (let d = 0; d < 4; d++) {
      const rx = DX[d] * Math.cos(yaw) - DZ[d] * Math.sin(yaw);
      const ry = -(DX[d] * Math.sin(yaw) + DZ[d] * Math.cos(yaw)) * Math.sin(ELEV);
      const v = (rx * sx + ry * sy) / Math.hypot(rx, ry);
      if (v > score) { score = v; best = d; }
    }
    return best;
  }
  dirFromKey(k) { return (((k + this.turn) % 4) + 4) % 4; }

  frame(dt, now) {
    if (!this.map) return;
    for (const a of [...this.anims]) {
      a.t = Math.min(1, a.t + dt / a.dur);
      a.fn(ease(a.t));
      if (a.t === 1) { this.anims.splice(this.anims.indexOf(a), 1); a.done(); }
    }
    this.spin.forEach((o) => { o.rotation.y = now * 1.6; });
    const goalYaw = OFFSET - this.turn * Math.PI / 2;
    this.yaw += (goalYaw - this.yaw) * Math.min(1, dt * 9);
    this.placeCamera();
    this.fade();
    this.renderer.render(this.scene, this.camera);
  }

  placeCamera() {
    const c = this.camera, m = this.map;
    const dir = this.toCam = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(this.yaw) * Math.cos(ELEV));
    c.position.copy(this.center).addScaledVector(dir, 40);
    c.lookAt(this.center);
    c.updateMatrixWorld();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const v = new THREE.Vector3();
    for (const x of [-0.6, m.W - 0.4]) for (const y of [-1, m.F - 0.2]) for (const z of [-0.6, m.D - 0.4]) {
      v.set(x, y, z).applyMatrix4(c.matrixWorldInverse);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const w = innerWidth, h = innerHeight;
    if (this.w !== w || this.h !== h) {
      this.w = w; this.h = h;
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      this.renderer.setSize(w, h, false);
    }
    const top = 64, bottom = 92, side = 10;
    const scale = Math.min((w - side * 2) / (x1 - x0), Math.max(60, h - top - bottom) / (y1 - y0)); // px/マス
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + (top - bottom) / 2 / scale;
    c.left = cx - w / 2 / scale; c.right = cx + w / 2 / scale;
    c.top = cy + h / 2 / scale; c.bottom = cy - h / 2 / scale;
    c.updateProjectionMatrix();
  }

  // 主人公を隠しているものだけ半透明にする
  fade() {
    const hit = new Set();
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const o = new THREE.Vector3();
    for (const [h, r] of [[0.15, 0], [0.7, 0], [0.35, 0.3], [0.35, -0.3]]) {
      o.copy(this.player.position).addScaledVector(right, r);
      o.y += h;
      this.ray.set(o, this.toCam);
      for (const i of this.ray.intersectObjects(this.solids, false)) hit.add(i.object);
    }
    for (const m of this.solids) m.material = hit.has(m) ? fadedOf(m.userData.base) : m.userData.base;
  }
}
