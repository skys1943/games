// 沉鐘墓：地面、牆拱、鐘、棺槨、鐵鍊、火盆與固定燈光。
import * as THREE from 'three';
import { createMaterials, rng, TILE } from './stage-mats.js';
import { Batch, DETAIL, setDetail, M, chamfer, rock, bellGeo, chain, bake } from './stage-build.js';
import { LOOK, roomId, dress, portals, pitRects, REWARD_COLOR } from './stage-rooms.js';
import { makeArena } from '../sim/rooms.js';
import { ruin } from './stage-ruin.js';
import { LOOK2, shell2, dress2, MOUND_H } from './stage-tomb2.js';
import { LOOK3, shell3, dress3, createTomb3 } from './stage-tomb3.js';
import { createWater } from './water.js';

const cyl = (r0, r1, h, s = 12) => new THREE.CylinderGeometry(r0, r1, h, s);

// 一面牆：x 從 -L/2 到 L/2，正面朝 +z，openings 為拱門 [中心, 半寬, 起拱高]
function wall(b, L, H, thick, openings, T, seed) {
  const r = rng(seed);
  const s = new THREE.Shape();
  s.moveTo(-L / 2, 0); s.lineTo(L / 2, 0);
  for (let x = L / 2; x > -L / 2; ) { const w = 0.6 + r() * 1.6, h = H - r() * r() * 1.4; s.lineTo(x, h); x -= w; s.lineTo(Math.max(-L / 2, x), h); }
  s.lineTo(-L / 2, 0);
  for (const [c, hw, sp] of openings) { const h = new THREE.Path(); h.moveTo(c - hw, 0.02); h.lineTo(c - hw, sp); h.absarc(c, sp, hw, Math.PI, 0, true); h.lineTo(c + hw, 0.02); h.lineTo(c - hw, 0.02); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 14 });
  g.translate(0, 0, -thick);
  const at = (x, y, z, ry = 0, rz = 0) => T.clone().multiply(M(x, y, z, ry, 0, rz));
  b.add('stone', g, T);
  const dark = 0.5;
  for (const [c, hw, sp, deep = 1.6, open] of openings) {
    // 拱石
    const n = Math.max(7, Math.round(hw * 5.5));
    for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; const k = i === n >> 1 ? 1.3 : 1; b.add('slab', chamfer(0.42 * k, (Math.PI * (hw + 0.2) / n) * 0.96, 0.42 * k + r() * 0.08, 0.05), at(c + Math.cos(a) * (hw + 0.17), sp + Math.sin(a) * (hw + 0.17), 0.02, 0, a), { tint: 0.85 + r() * 0.3 }); }
    for (const sd of [-1, 1]) for (let y = 0; y < sp - 0.1; ) { const h = Math.min(sp - y, 0.42 + r() * 0.24); b.add('slab', chamfer(0.44 + r() * 0.12, h - 0.02, 0.44, 0.05), at(c + sd * (hw + 0.17), y + h / 2, 0.02), { tint: 0.8 + r() * 0.35 }); y += h; }
    if (!open) {
      b.add('stone', new THREE.PlaneGeometry(hw * 2 + 0.6, sp + hw + 0.4), at(c, (sp + hw) / 2, -deep), { tint: dark });
      for (const sd of [-1, 1]) b.add('stone', new THREE.PlaneGeometry(deep, sp + hw + 0.4), at(c + sd * hw, (sp + hw) / 2, -deep / 2, -sd * Math.PI / 2), { tint: 0.7 });
      b.add('slab', chamfer(hw * 2, 0.24, deep, 0.05), at(c, 0.12, -deep / 2 + 0.05), { tint: 0.9 });
    }
  }
  // 牆腳兩階、腰線
  b.add('slab', chamfer(L, 0.3, 0.7, 0.05), at(0, 0.06, 0.3), { tint: 0.9 });
  for (let x = -L / 2 + 0.6; x < L / 2; ) { const w = 0.8 + r() * 1.1; if (!openings.some(([c, hw, sp]) => Math.abs(x - c) < hw + 0.7 && sp + hw > 3.1)) b.add('slab', chamfer(w - 0.03, 0.3, 0.5, 0.06), at(x, 3.7 + r() * 0.03, 0.08), { tint: 0.75 + r() * 0.4 }); x += w; }
}
// 帶凹槽的柱身；ragged 為斷口
function drum(R, h, seed, ragged) {
  const g = new THREE.CylinderGeometry(R, R, h, 28, ragged ? 3 : 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), d = Math.hypot(x, z);
    if (d < 1e-3) { if (ragged && y > 0) p.setY(i, y - 0.22); continue; }
    const a = Math.atan2(z, x), k = Math.round(a / (Math.PI / 14)), f = k % 2 ? 0.94 : 1, n = Math.sin(k * 2.7 + seed) * 0.5 + Math.sin(k * 0.9 + seed * 2) * 0.5;
    p.setX(i, x * f); p.setZ(i, z * f);
    if (ragged && y > -h / 2 + 0.01) p.setY(i, y + n * 0.17 * (y / h + 0.5));
  }
  g.computeVertexNormals();
  return g;
}
function buttress(b, x, z, ry, h, seed) {
  const r = rng(seed);
  let y = 0, w = 1.25;
  while (y < h) { const s = 0.5 + r() * 0.25; b.add('slab', chamfer(w + r() * 0.06, s - 0.02, w * 0.85 + r() * 0.06, 0.06), M(x, y + s / 2, z, ry + (r() - 0.5) * 0.03), { tint: 0.75 + r() * 0.4 }); y += s; if (y > 0.55) w = 1.02; if (y > h - 1) w = 1.18; }
}
function coffin(b, x, z, ry, seed, { open = 0, stand = 0 } = {}) {
  const r = rng(seed);
  const T = M(x, 0, z, ry, stand);
  const at = (...a) => T.clone().multiply(M(...a));
  b.add('slab', chamfer(1.3, 0.22, 2.7, 0.06), at(0, 0.11, 0));
  b.add('slab', chamfer(1.08, 0.62, 2.45, 0.07), at(0, 0.5, 0), { tint: 1.1 });
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) b.add('slab', chamfer(0.09, 0.52, 0.16, 0.03), at(s * 0.55, 0.5, i * 0.52), { tint: 0.7 });
  const L = at(open * 0.62, 0.92 - open * 0.12, open * 0.2, open * 0.24, 0, open * -0.3);
  const s = new THREE.Shape([[-0.42, -1.25], [0.42, -1.25], [0.62, 0.55], [0.36, 1.25], [-0.36, 1.25], [-0.62, 0.55]].map((p) => new THREE.Vector2(...p)));
  const lid = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
  lid.rotateX(-Math.PI / 2);
  b.add('slab', lid, L.clone().multiply(M(0, -0.08, 0)), { tint: 1.25 });
  // 蓋上刻的死者輪廓
  const f = (g, ...a) => b.add('slab', g, L.clone().multiply(M(...a)), { tint: 1.15 });
  f(new THREE.SphereGeometry(0.17, 8, 6), 0, 0.14, -0.78, 0, 0, 0, [1, 0.7, 1.2]);
  f(chamfer(0.5, 0.18, 0.9, 0.08), 0, 0.14, -0.12); f(chamfer(0.34, 0.14, 0.9, 0.06), 0, 0.13, 0.7);
  f(chamfer(0.12, 0.1, 1.2, 0.03), 0, 0.27, 0.1);
  if (open) b.add('bone', new THREE.SphereGeometry(0.16, 8, 6), at(-0.2, 0.8, -0.8));
  return r;
}
function rubble(b, x, z, n, spread, seed, s0 = 0.08, s1 = 0.36) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { const a = r() * 7, d = Math.sqrt(r()) * spread, s = s0 + r() * r() * (s1 - s0); b.add(r() < 0.6 ? 'slab' : 'stone', r() < 0.45 ? chamfer(1.5, 0.9, 1.1, 0.16) : rock, M(x + Math.cos(a) * d, s * 0.35, z + Math.sin(a) * d, r() * 6, r() * 0.8, r() * 0.8, [s, s * (0.6 + r() * 0.4), s * (0.7 + r() * 0.5)]), { jitter: 0.3, tint: 0.7 + r() * 0.5, uv: 3 }); }
}
function candles(b, x, z, n, seed, flames, y = 0) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { const a = r() * 7, d = r() * 0.42, h = 0.1 + r() * 0.34, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; b.add('wax', cyl(0.035 + r() * 0.02, 0.055 + r() * 0.03, h, 7), M(px, y + h / 2, pz)); if (r() < 0.75) flames.push({ x: px, y: y + h, z: pz, w: 0.13, h: 0.24, s: r() * 9 }); }
  b.add('wax', cyl(0.24, 0.34, 0.03, 9), M(x, y + 0.015, z), { tint: 0.12 });
}
function bell(b, x, y, z, s, rx = 0, rz = 0, ry = 0) {
  const T = M(x, y, z, ry, rx, rz, s);
  b.add('bronze', bellGeo(30), T, { uv: 3 });
  b.add('iron', new THREE.TorusGeometry(0.09, 0.03, 6, 12), T.clone().multiply(M(0, 1.02, 0)));
  b.add('iron', new THREE.SphereGeometry(0.1, 8, 6), T.clone().multiply(M(0.04, 0.06, 0)));
}
function skull(b, x, z, a, s = 1) {
  b.add('bone', new THREE.SphereGeometry(0.13, 9, 7), M(x, 0.12 * s, z, a, 0.2, 0, [s, s * 0.95, s * 1.15]));
  b.add('bone', chamfer(0.14, 0.09, 0.12, 0.03), M(x + Math.sin(a) * 0.09 * s, 0.05 * s, z + Math.cos(a) * 0.09 * s, a, 0, 0, s));
}

export async function createStage(scene, quality) {
  const { mats, T, shared } = await createMaterials(quality);
  const root = new THREE.Group();
  scene.add(root);
  const flames = []; // 固定小火（燭火）
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(64, 52, 1, 1), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  const fu = floor.geometry.attributes.uv, fp = floor.geometry.attributes.position;
  for (let i = 0; i < fu.count; i++) fu.setXY(i, fp.getX(i) / TILE + 0.37, fp.getY(i) / TILE + 0.13);
  floor.receiveShadow = true;
  root.add(floor);

  const b = new Batch(), sb = new Batch(true); // sb：碎石、燭、骨、鐵鍊，不投影
  const BZ = -12.6, SX = 16.6;
  wall(b, 36, 6.6, 1.1, [[0, 3.3, 2.7, 5, true], [-7.4, 1.25, 1.9], [7.4, 1.25, 1.9], [-12.2, 1.25, 1.9], [12.2, 1.25, 1.9]], M(0, 0, BZ), 3);
  wall(b, 30, 6.2, 1.1, [[-7, 1.4, 1.8], [0, 1.4, 1.8], [7, 1.4, 1.8]], M(-SX, 0, 1.5, Math.PI / 2), 4);
  wall(b, 30, 6.2, 1.1, [[-7, 1.4, 1.8], [0, 1.4, 1.8], [7, 1.4, 1.8]], M(SX, 0, 1.5, -Math.PI / 2), 5);
  portals(b);
  for (const x of [-9.8, 9.8, -15.6, 15.6]) buttress(b, x, BZ + 0.45, 0, 5.8, 10 + x * 3 | 0);
  for (const z of [-7.2, -2, 5, 11.5]) for (const s of [-1, 1]) buttress(b, s * (SX - 0.45), z, Math.PI / 2, 5.2, 40 + z * 7 + s | 0);
  // 正中大拱：三級台階、後殿與巨鐘
  for (let i = 0; i < 4; i++) b.box('slab', 0, 0, BZ - 0.3 - i * 0.55, 6.5, 0.16 + i * 0.17, 0.62, { bev: 0.05, tint: 0.9 + i * 0.05 });
  b.box('slab', 0, 0, BZ - 5.4, 13, 0.62, 7.2);
  b.add('stone', new THREE.PlaneGeometry(22, 14), M(0, 6, BZ - 8.6), { tint: 0.55 });
  for (const s of [-1, 1]) { b.add('stone', new THREE.PlaneGeometry(9, 14), M(s * 6.4, 6, BZ - 5, -s * Math.PI / 2), { tint: 0.6 }); buttress(b, s * 4.6, BZ - 7.6, 0, 9, 70 + s); }
  bell(b, 0, 2.5, BZ - 4.6, 5.6, 0.06, 0.05);
  chain(sb, -1.6, 7.6, 11.5, BZ - 4.6, 0.2, 2.4); chain(sb, 1.6, 7.6, 11.5, BZ - 4.6, 0.2, 2.4);
  // 牆前掛著的大小古鐘與鐵鍊
  const hang = [[-14.4, 2.7, -11.3, 0.95], [-9.8, 3.1, -11.2, 0.7], [9.9, 2.4, -11.2, 1.2], [14.2, 3, -11.3, 0.75], [-15.4, 2.6, -4.6, 1.05], [-15.5, 3.2, 2, 0.7], [-15.3, 2.4, 8, 1.1], [15.4, 2.8, -4.4, 0.8], [15.3, 2.4, 2.2, 1.2], [15.5, 3, 8.2, 0.75]];
  hang.forEach(([x, y, z, s], i) => { bell(b, x, y, z, s, Math.sin(i * 7) * 0.1, Math.cos(i * 5) * 0.12, i); chain(sb, x, y + s * 1.05, 7.4, z, 0.05, 1.1); });
  for (const [x, z, y] of [[-12.6, -11.5, 1.3], [12, -11.5, 1.7], [-15.7, -8.4, 1.2], [15.7, -7, 1.6], [15.7, 5.2, 1.4], [-15.7, 5.4, 1.9]]) chain(sb, x, y, 7, z, 0.09, 0.95);
  // 掉在地上的鐘
  bell(b, -14.3, 0.55, -10.2, 1.7, 1.35, 0, 0.9); bell(b, 14.6, 0.35, 9.6, 1.25, 1.42, 0, -2.2); bell(b, 14.8, -0.05, -9.7, 1.5, 0.12, 0.1);
  // 棺槨
  coffin(b, -15.6, -1.2, 0.06, 21, { open: 1 }); coffin(b, 15.7, -1.6, -0.05, 22); coffin(b, -14.9, 9.9, 1.5, 23); coffin(b, 13.4, -11.1, 1.62, 24, { open: 1 }); coffin(b, -8.4, -11.3, 1.55, 25); coffin(b, 15.6, 5.6, 0.1, 26);
  // 壁龕裡直立的棺與燭火
  for (const x of [-7.4, 7.4, -12.2, 12.2]) { b.add('wood', chamfer(1.15, 2.3, 0.35, 0.08), M(x, 1.35, BZ - 1.2, 0, -0.08)); b.add('iron', chamfer(1.2, 0.09, 0.4, 0.02), M(x, 0.9, BZ - 1.19, 0, -0.08)); b.add('iron', chamfer(1.2, 0.09, 0.4, 0.02), M(x, 1.9, BZ - 1.13, 0, -0.08)); candles(sb, x + 0.7, BZ - 0.35, 5, 31 + x | 0, flames, 0.24); }
  for (const s of [-1, 1]) for (const z of [-5.5, 1.5, 8.5]) { b.add('bone', new THREE.SphereGeometry(0.16, 9, 7), M(s * (SX + 0.6), 0.42, z, 0)); candles(sb, s * (SX + 0.35), z + 0.5, 6, 50 + z * 3 + s | 0, flames, 0.24); }
  for (const [x, z, n] of [[-7.4, -11.2, 5], [7.6, -11.2, 5], [-11, -11.4, 7], [11.2, -11.4, 6], [-15.2, -6.6, 6], [15.2, 3.6, 7], [-15.1, 7, 6], [15, 8.2, 5]]) candles(sb, x, z, n, 60 + x * 5 + z | 0, flames);
  // 破布幡
  const flag = (x, y, z, ry, h, seed) => { const g = new THREE.PlaneGeometry(1.15, h, 7, 14), p = g.attributes.position, r = rng(seed); for (let i = 0; i < p.count; i++) { const v = p.getY(i) / h + 0.5; p.setZ(i, Math.sin(p.getX(i) * 5 + seed) * 0.07 * (1.2 - v) + 0.05); if (v < 0.02) p.setY(i, p.getY(i) + r() * 0.75); p.setX(i, p.getX(i) * (0.86 + v * 0.14)); } g.computeVertexNormals(); b.add('cloth', g, M(x, y - h / 2, z, ry), { color: 0x3f1512 }); b.add('iron', cyl(0.035, 0.035, 1.4, 6), M(x, y, z + 0.02, ry, 0, Math.PI / 2)); };
  flag(-9.8, 3.3, BZ + 1.05, 0, 2.1, 3); flag(9.8, 3.3, BZ + 1.05, 0, 2.3, 4);
  flag(-SX + 1.02, 3.3, -2, Math.PI / 2, 2.3, 5); flag(SX - 1.02, 3.3, 5, -Math.PI / 2, 2.2, 6);
  // 靠鏡頭側：矮斷牆與往下的台階，沒入黑暗
  const r = rng(9);
  for (let x = -16.5; x < 16.5; ) { const w = 0.7 + r() * 1.1; const gap = Math.abs(x) < 3.4; if (!gap) { b.box('slab', x + w / 2, 0, 12.15 + r() * 0.1, w - 0.03, 0.34 + r() * r() * 0.55, 0.7, { tint: 0.7 + r() * 0.4, ry: (r() - 0.5) * 0.06 }); if (r() < 0.5) rubble(sb, x, 11.6, 4, 0.7, 100 + x * 9 | 0, 0.06, 0.22); } x += w; }
  for (let i = 0; i < 6; i++) b.box('slab', 0, -0.02, 12.2 + i * 0.6, 7 - i * 0.05, 0.14 - i * 0.02, 0.58, { tint: 1 - i * 0.14 });
  // 碎石、骨頭
  for (const [x, z, n, s] of [[-13.4, -10.4, 26, 2], [13.2, -10, 22, 2], [-14.8, 5.6, 18, 1.6], [14.6, 9.8, 20, 1.8], [-14.6, 10.6, 16, 1.5], [15, -5.6, 14, 1.4], [15, 1, 10, 1.3]]) rubble(sb, x, z, n, s, 200 + x * 7 + z | 0);
  for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 30, z = (r() - 0.5) * 22; rubble(sb, x, z, 3, 0.8, 300 + i, 0.025, 0.09); }
  for (let i = 0; i < 26; i++) { const e = r() < 0.5; const x = e ? (r() < 0.5 ? -1 : 1) * (13.4 + r() * 1.6) : (r() - 0.5) * 29, z = e ? (r() - 0.5) * 21 : (r() < 0.6 ? -10.6 : 10.8); skull(sb, x, z, r() * 6, 0.9 + r() * 0.3); if (r() < 0.7) b.add('bone', cyl(0.025, 0.035, 0.5, 6), M(x + r() - 0.5, 0.04, z + r() - 0.5, r() * 6, 1.57)); }
  const shell1 = new THREE.Group(); root.add(shell1); b.meshes(mats, shell1); sb.meshes(mats, shell1, { cast: false });

  // 依 g.arena 擺的東西：斷柱、火盆
  const coal = new THREE.MeshStandardMaterial({ color: 0x1a0d08, emissive: 0xff5a14, emissiveIntensity: 2.4, roughness: 1 });
  mats.coal = coal;
  let braziers = [];
  const high = quality === 'high';

  // 燈：數量固定。冷月光（主影子）、後殿暖光（high 有影子）、火盆 4、主角 1
  const hemi = new THREE.HemisphereLight(0x7f9fc4, 0x1d1a1c, 0.95);
  const moon = new THREE.DirectionalLight(0x9cc4ee, 1.55);
  moon.position.set(-9, 19, 5); moon.target.position.set(0, 0, -0.5);
  moon.castShadow = true;
  const sm = quality === 'high' ? 2048 : 1024;
  moon.shadow.mapSize.set(sm, sm);
  Object.assign(moon.shadow.camera, { left: -19, right: 19, top: 15, bottom: -16, near: 4, far: 42 });
  moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.035; moon.shadow.radius = 2.5; moon.shadow.intensity = 0.86;
  const hearth = new THREE.SpotLight(0xffa052, 900, 46, 0.62, 0.8, 1.75);
  hearth.position.set(0, 7.4, -21); hearth.target.position.set(0, 0, -3);
  hearth.castShadow = high; hearth.shadow.mapSize.set(1024, 1024); hearth.shadow.bias = -0.001; hearth.shadow.normalBias = 0.03; hearth.shadow.camera.near = 3;
  // 逆光：從後上方低角度掃過來，勾出人物頭肩的輪廓，地面吃得少
  const back = new THREE.DirectionalLight(0x9fd0ff, 1.2); back.position.set(4, 7.5, -15);
  const fires = Array.from({ length: 4 }, () => new THREE.PointLight(0xff8d38, 0, 13, 1.7));
  const hero = new THREE.PointLight(0xdfeaff, 26, 8, 1.6);
  scene.add(back, hemi, moon, moon.target, hearth, hearth.target, ...fires, hero);
  scene.fog = new THREE.FogExp2(0x070b12, 0.0085);

  // 第二座墓的殼：第一次踏進去（畫面全黑那一刻）才建，不拖慢開場
  let second = null, third = null;
  const tomb2 = () => {
    if (second) return second;
    const G2 = new THREE.Group(), fl = [], q = new Batch(), sq = new Batch(true); shell2(q, sq, fl, { wall, buttress, rubble, candles, portals }); q.meshes(mats, G2); sq.meshes(mats, G2, { cast: false }); root.add(G2);
    return (second = { group: G2, flames: fl });
  };
  const tomb3 = () => {
    if (third) return third;
    const G3 = new THREE.Group(), fl = [], q = new Batch(), sq = new Batch(true); shell3(q, sq, fl, { wall, buttress, rubble, candles, portals }); q.meshes(mats, G3); sq.meshes(mats, G3, { cast: false }); root.add(G3);
    return (third = { group: G3, flames: fl });
  };
  const black = createTomb3(scene, mats, T, [hero, ...fires], scene.environment);
  const water = createWater(scene, [hero, ...fires]);

  // 每種場地只建一次：載入時先建好，換房只切換顯示
  const sets = new Map();
  const keyOf = (room, A, tomb = 1) => tomb + room + JSON.stringify([A.pillars.map((p) => [p.x, p.z, p.r]), A.braziers.length, room === 'crumble' ? 0 : (A.pits || []).length, (A.mounds || []).map((m) => [m.x, m.z]), (A.props || []).map((p) => [p.kind, p.x, p.z])]);
  const layout = (room, arena, tomb = 1) => {
    if (room === 'crumble') arena = { ...arena, pits: [] }; // 崩階的洞由地板塊自己畫
    const local = new THREE.Group(), flames = [], braziers = [];
    const q = new Batch(), sq = new Batch(true), pq = new Batch(), tall = []; // pq：擋到人會變淡的柱子
    arena.pillars.forEach((p, i) => {
      const rr = rng(500 + i);
      const back = p.z < 0;
      const h = back ? 3.4 + rr() * 0.8 : 1.35 + rr() * 0.5;
      const R = p.r; tall.push({ x: p.x, z: p.z, r: R * 1.05, h: h + 0.4, span: R * 1.65 });
      pq.add('slab', chamfer(R * 2.25, 0.26, R * 2.25, 0.07), M(p.x, 0.13, p.z, 0.02), { tint: 0.95 });
      pq.add('slab', cyl(R * 0.98, R * 1.08, 0.2, 18), M(p.x, 0.36, p.z), { tint: 1.1 });
      let y = 0.46;
      while (y < h) { const s = 0.7 + rr() * 0.3; const last = y + s >= h; pq.add('slab', drum(R * 0.86, s - 0.015, i + y, last), M(p.x + (rr() - 0.5) * 0.05, y + s / 2, p.z + (rr() - 0.5) * 0.05), { tint: 0.95 + rr() * 0.4, uv: 15 }); y += s; }
      pq.add('bronze', new THREE.TorusGeometry(R * 0.93, 0.06, 6, 28), M(p.x, 0.52, p.z, 0, Math.PI / 2));
      for (let k = 0; k < 3; k++) pq.add('iron', new THREE.TorusGeometry(R * 0.87, 0.035, 5, 20), M(p.x, 0.9 + k * 0.17, p.z, 0, Math.PI / 2 + 0.08 * (k - 1), 0.1 * k));
      const a = rr() * 6;
      // 斷下來的一截
      q.add('slab', cyl(R * 0.7, R * 0.74, 0.62, 13), M(p.x + Math.cos(a) * (R + 0.42), R * 0.34, p.z + Math.sin(a) * (R + 0.42) * 0.8, a, 1.45, 0, 0.55), { jitter: 0.1 });
      rubble(sq, p.x, p.z, 9, R + 0.65, 510 + i, 0.05, 0.2);
      candles(sq, p.x + Math.cos(a + 2) * (R + 0.22), p.z + Math.sin(a + 2) * (R + 0.22), 4, 520 + i, flames);
    });
    arena.braziers.forEach((p, i) => {
      braziers.push({ x: p.x, z: p.z, s: i * 1.7 });
      const prof = [[0.1, 0], [0.34, 0.05], [0.52, 0.22], [0.6, 0.42], [0.64, 0.42], [0.62, 0.46], [0.54, 0.44], [0.46, 0.3], [0, 0.3]].map((v) => new THREE.Vector2(...v));
      q.add('iron', new THREE.LatheGeometry(prof, 16), M(p.x, 0.78, p.z), { tint: 1.1 });
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + i; q.add('iron', cyl(0.035, 0.05, 1.15, 6), M(p.x + Math.cos(a) * 0.36, 0.52, p.z + Math.sin(a) * 0.36, -a, 0, 0.24)); q.add('iron', new THREE.ConeGeometry(0.05, 0.3, 5), M(p.x + Math.cos(a) * 0.6, 1.36, p.z + Math.sin(a) * 0.6)); }
      q.add('iron', new THREE.TorusGeometry(0.4, 0.025, 5, 16), M(p.x, 0.4, p.z, 0, Math.PI / 2));
      for (let k = 0; k < 9; k++) q.add('coal', rock, M(p.x + Math.cos(k * 2.4) * 0.05 * k, 1.13 + Math.sin(k) * 0.03, p.z + Math.sin(k * 2.4) * 0.05 * k, k, k, 0, 0.11), { jitter: 0.3 });
    });
    dress(room, arena, q, sq, flames, { candles, rubble }); if (tomb === 1) ruin(arena, q, sq, flames); if (tomb === 2) dress2(room, arena, q, sq, flames, { candles, pq }); else if (tomb === 3) dress3(room, arena, q, sq, flames, { rubble, candles, pq });
    q.meshes(mats, local); pq.meshes({ slab: mats.slabV, iron: mats.ironV, bronze: mats.bronzeV, page: mats.pageV, cloth: mats.clothV }, local);
    sq.meshes(mats, local, { cast: false });
    root.add(local); local.visible = false;
    const PR = pitRects(arena), lamp = (arena.props || []).find((p) => p.kind === 'lamp');
    const set = { local, tall, flames, braziers, pits: PR, lamp: lamp && { x: lamp.x, z: lamp.z } };
    sets.set(keyOf(room, arena, tomb), set);
    return set;
  };
  for (const room in LOOK) { layout(room, makeArena({ nid: 0 }, room)); await new Promise((ok) => setTimeout(ok)); }

  let tomb = 1, A0 = null, tide = null, key = '', fresh = true, was = 0, look = LOOK.hall, cur = null, all = flames, lampK = 1, bright = 1, dark = 0;
  const doorSrc = [{ x: -5, z: -10.4, s: 1, y: 1.6, k: 0 }, { x: 5, z: -10.4, s: 2, y: 1.6, k: 0 }], col = new THREE.Color();
  const setLook = (id, tomb) => {
    look = (tomb === 3 ? LOOK3 : tomb === 2 ? LOOK2 : LOOK)[id]; moon.color.setHex(look.moon[0]); hemi.color.setHex(look.hemi[0]); hearth.color.setHex(look.hearth[0]); back.color.setHex(look.back[0]);
    mats.floor.userData.u.uTint.value.setHex(look.floor); mats.floor.userData.u.uGain.value = look.gain * (tomb === 1 ? 0.78 : 1); mats.stone.userData.u.uTint.value.setHex(look.wall); shared.uMark.value = look.mark; shared.uEmber.value.setRGB(...(tomb === 1 ? look.ember2 || [1.5, 0.34, 0.05] : [0, 0, 0]));
    { const S = look.slab || [0xb2c2d2, 0.52]; mats.slab.userData.u.uTint.value.setHex(S[0]); mats.slab.userData.u.uGain.value = S[1]; } mats.wax.emissive.setHex(id === 'crypt' ? 0x1f6a3a : 0x9a4418); mats.wax.emissiveIntensity = 0.03;
    if (look.crack) black.u.uCrk.value.setRGB(...look.crack);
    if (look.water) water.u.uTint.value.setRGB(...look.water);
    if (look.coal) coal.emissive.setRGB(...look.coal); else coal.emissive.setRGB(...(id === 'crypt' ? [0.1, 0.8, 0.25] : [1, 0.1, 0.007]));
  };
  return {
    root, mats, T, shared, hero,
    /** 低畫質只畫一半的場邊碎物，隨時可切 */
    low(v) {
      DETAIL.low = v; root.traverse(setDetail);
      for (const k in mats) { const m = mats[k]; if (!m.userData.u?.uVeil?.value || m.alphaToCoverage === !v) continue; m.alphaToCoverage = !v; if (v) delete m.defines.VEIL_MS; else m.defines.VEIL_MS = 1; m.needsUpdate = true; } // 低畫質沒有 MSAA，變淡改用網點；遊戲中途降畫質也要換
    },
    get flames() { return all; }, get look() { return look; }, get pits() { return cur?.pits || []; }, get tall() { return cur?.tall || []; }, get bright() { return bright * (1 - 0.8 * dark); }, get dark() { return dark; }, get lampK() { return lampK; }, doorSrc, fires, hearth, moon, hemi, back,
    get braziers() { return braziers; },
    get key() { return key; }, water, black, get tomb() { return tomb; },
    // 站得上去的地方有多高：書堆與墨潮的紙頁
    ground(x, z) { if (tomb !== 2) return 0; let y = 0; for (const m of A0?.mounds || []) { const d = Math.hypot(x - m.x, z - m.z) / (m.r || 1.8); if (d < 1.12) y = Math.max(y, MOUND_H * Math.min(1, (1.12 - d) / 0.22)); } for (const p of tide?.pages || []) if (Math.hypot(x - p.x, z - p.z) < (p.r || 1.8)) y = Math.max(y, water.y + 0.04); return y; },
    update(g, t, dim, heroPos, menu) {
      const T_ = g.tomb === 2 || g.tomb === 3 ? g.tomb : 1, id = roomId(g), A = g.arena, k = A === A0 && T_ === tomb && key ? key : keyOf(id, A, T_); A0 = A; tide = g.tide;
      if (k !== key) {
        key = k; tomb = T_; if (cur) cur.local.visible = false; cur = sets.get(k) || layout(id, A, tomb); cur.local.visible = true; const two = tomb === 2 ? tomb2() : tomb === 3 ? tomb3() : null; shell1.visible = !two; if (second) second.group.visible = two === second; if (third) third.group.visible = two === third; floor.visible = tomb !== 3; all = (two ? two.flames : flames).concat(cur.flames); water.clear(); water.snap(g.water?.level || 0); braziers = cur.braziers;
        shared.uPit.value.forEach((v, i) => { const q = cur.pits[i]; if (q) v.set(q.x0, q.z0, q.x1, q.z1); else v.set(1e4, 1e4, 1e4, 1e4); });
        setLook(id, tomb); fires.forEach((l) => { l.userData.f = null; }); fresh = true; lampK = bright = 1;
      }
      const dt = Math.min(0.1, Math.max(0, t - was));
      // 守燈：燈血越少越暗，滅了只剩主角與招式
      const lp = (A.props || []).find((p) => p.kind === 'lamp'), lk = lp ? (lp.dead || g.room?.dark ? 0 : 0.25 + 0.75 * Math.max(0, lp.hp / (lp.hpMax || 1))) : 1;
      lampK += (lk - lampK) * (1 - Math.exp(-dt * 5)); const bk = lp ? (lk === 0 ? 0.1 : 0.5 + 0.5 * lk) : 1; bright += (bk - bright) * (1 - Math.exp(-dt * 5));
      dark += ((g.boss?.blank ? 1 : 0) - dark) * (1 - Math.exp(-dt * 6)); // 抹面：全場燈都熄，只剩他身上的名與你
      const nk = 1 - 0.93 * dark, L = (1 - dim * 0.8) * bright * nk, step = dt * 2.4; was = t;
      // 四盞火光輪流服務離主角最近的火盆：先暗下去再換位置，看不出跳動
      const src = [...braziers]; for (const d of doorSrc) if (d.k > 0.02) src.push(d);
      const nearest = src.length > fires.length ? src.sort((a, b2) => Math.hypot(a.x - heroPos.x, a.z - heroPos.z) - Math.hypot(b2.x - heroPos.x, b2.z - heroPos.z)).slice(0, fires.length) : src;
      if (cur.lamp) { cur.lamp.lamp = true; cur.lamp.s = 0; if (!nearest.includes(cur.lamp)) { if (nearest.length >= fires.length) nearest.pop(); nearest.push(cur.lamp); } }
      const free = nearest.filter((f) => !fires.some((l) => l.userData.f === f));
      for (let i = 0; i < fires.length; i++) {
        const l = fires[i], u = l.userData, keep = nearest.includes(u.f);
        u.k = Math.max(0, Math.min(1, (u.k || 0) + (keep ? step : -1.5 * step)));
        if (!keep && (u.k <= 0 || !u.f)) { u.f = free.shift(); if (fresh) u.k = 1; }
        const f = u.f;
        if (!f) { l.intensity = 0; continue; }
        const w = 0.82 + 0.12 * Math.sin(t * 9.1 + f.s * 5) + 0.09 * Math.sin(t * 23.7 + f.s * 11) + 0.06 * Math.sin(t * 3.3 + f.s);
        l.position.set(f.x + Math.sin(t * 7 + f.s) * 0.06, 2.15 + Math.sin(t * 11 + f.s) * 0.07, f.z + 0.1);
        l.color.setHex(look.fire); l.distance = 18; l.intensity = 125 * w * L * u.k * look.fireK;
        if (f.lamp) { const w2 = lampK * (0.9 + 0.1 * w); l.color.setHex(0xffab48); l.distance = 24; l.position.y = 3.6; l.position.z += 0.5; l.intensity = 150 * w2 * u.k * (1 - dim * 0.8); }
        else if (f.c) { const m = Math.max(...f.c); l.color.copy(col.setRGB(f.c[0] / m, f.c[1] / m, f.c[2] / m)); l.position.y = f.y; l.intensity = 34 * f.k * u.k * L; }
      }
      fresh = false;
      shared.uTime.value = t; coal.emissiveIntensity = (2 + Math.sin(t * 5) * 0.5) * L * (cur.lamp ? lampK : 1);
      hearth.intensity = (menu ? 620 : 700) * (hearth.castShadow ? 1 : 0.5) * look.hearth[1] * (0.92 + 0.08 * Math.sin(t * 6.3) + 0.04 * Math.sin(t * 17)) * L;
      moon.intensity = (menu ? 0.8 : look.moon[1]) * L; back.intensity = look.back[1] * (1 - dim * 0.5) * (0.35 + 0.65 * bright) * nk; hemi.intensity = look.hemi[1] * (1 - dim * 0.6) * (0.2 + 0.8 * bright) * nk; scene.environmentIntensity = 1.25 * (0.4 + 0.6 * bright) * (0.15 + 0.85 * nk); black.update(g, t, tomb === 3 && !menu, id, (1 - dim * 0.8) * bright * nk, heroPos);
      water.update(g, t, dt, tomb === 2 && !menu, A);
      if (menu) { hero.position.set(heroPos.x + 1.1, 2.7, heroPos.z - 1.5); hero.intensity = 46; hero.color.setHex(0xff9a4a); } else { hero.color.setHex(0xffb878); hero.position.set(heroPos.x + 0.9, 2.9, heroPos.z + 1.3); hero.intensity = 13 + dim * 20; }
    },
  };
}
export { bake, REWARD_COLOR };
