// 五種房間的差別：光色、地面、專屬佈置。同一座墓，只換光與中間的東西。
import * as THREE from 'three';
import { rng } from './stage-mats.js';
import { M, chamfer, rock, bellGeo, chain } from './stage-build.js';
import { LOOK2 } from './stage-tomb2.js';
import { LOOK3 } from './stage-tomb3.js';

const L = (o) => ({ moon: [0xa8bcd8, 1.05], hemi: [0x8a92a4, 0.7], hearth: [0xff9a4a, 1.45], back: [0x9fd0ff, 1.2], fire: 0xff8d38, fireK: 1, flame: [1.9, 0.72, 0.18], mist: [0.10, 0.16, 0.22], mistK: 1, floor: 0xc4bdb4, gain: 0.4, mark: 1, wall: 0xaeb0b4, slab: [0xc2bcb4, 0.52], ...o });
export const LOOK = {
  hall: L({}),
  boss: L({}),
  // 斷橋：月光最冷，暖光只剩牆邊的火
  pit: L({ moon: [0x94c4ff, 1.7], hemi: [0x6a94c8, 0.85], hearth: [0x5fa8e8, 0.45], back: [0x7fc4ff, 1.6], fireK: 0.55, mist: [0.10, 0.27, 0.42], mistK: 1.5, ember2: [0.12, 0.5, 1.1], slab: [0xb2c2d2, 0.52], floor: 0xa2bad4, gain: 0.35, mark: 0, wall: 0x8fb0d8 }),
  // 懸鐘：古銅與青綠
  bells: L({ moon: [0x9fd8c0, 1.0], hemi: [0x8a9a78, 0.9], hearth: [0xffb04a, 1.15], back: [0xffcf8a, 1.3], fire: 0xffa040, fireK: 1.1, flame: [1.9, 0.9, 0.24], mist: [0.17, 0.15, 0.08], floor: 0xd0bc92, gain: 0.37, mark: 0, wall: 0xc4b48e }),
  // 守燈：四周壓暗，光從中間來
  hold: L({ moon: [0x7f98c8, 0.6], hemi: [0x6a7aa0, 0.5], hearth: [0xff9a40, 0.3], back: [0xffb868, 0.8], fire: 0xff9030, fireK: 0.5, mist: [0.16, 0.10, 0.05], mistK: 0.7, floor: 0xd0bca0, gain: 0.38, mark: 1, wall: 0xb0a898 }),
  // 棺列：冷灰石，只有棺縫與燭火是綠的
  crypt: L({ moon: [0xb8cbdc, 1.0], hemi: [0x76848f, 0.8], hearth: [0x9fb4b4, 0.28], back: [0xbfe0d8, 1.1], fire: 0x6cffa0, fireK: 0.2, flame: [0.42, 1.75, 0.62], ember2: [0.12, 1.0, 0.3], mist: [0.09, 0.13, 0.13], mistK: 1.3, floor: 0xb4bfca, gain: 0.33, mark: 0, wall: 0xa2acb4 }),
};
export const REWARD_COLOR = { bolt: [0.32, 0.85, 1.6], dash: [1.0, 1.1, 1.4], rain: [2.0, 0.6, 0.12], raise: [0.28, 1.3, 0.42], roll: [0.85, 0.5, 1.7], heal: [1.7, 0.12, 0.2], any: [1.9, 1.05, 0.32], boss: [1.7, 0.3, 0.1] };
export const roomId = (g) => { const k = g.room?.id, T = g.tomb === 3 ? LOOK3 : g.tomb === 2 ? LOOK2 : LOOK; return T[k] ? k : g.tomb > 1 && /^boss/.test(k || g.phase || '') ? 'boss' + g.tomb : 'hall'; };

const cyl = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s);
// 谷邊到牆：把貼牆那側多挖到牆腳
export const pitRects = (arena) => (arena.pits || []).slice(0, 4).map((q) => ({ x0: q.x0 <= -arena.hw + 0.1 ? -17 : q.x0, x1: q.x1 >= arena.hw - 0.1 ? 17 : q.x1, z0: q.z0, z1: q.z1 }));

// b：會投影；s：碎物；flames：固定小火；candles：共用的蠟燭產生器
export function dress(room, arena, b, s, flames, { candles, rubble }) {
  const r = rng(900 + room.length * 7);
  for (const q of pitRects(arena)) {
    // 谷壁：一層層往下變暗
    for (let k = 0; k < 7; k++) for (let x = q.x0; x < q.x1; ) { const w = Math.min(q.x1 - x, 0.8 + r() * 1.3); s.add(k > 2 ? 'stone' : 'slab', chamfer(w - 0.02, 0.6, 0.6, 0.1), M(x + w / 2, -0.24 - k * 0.6, q.z0 - 0.3 + r() * 0.2 + k * 0.06), { tint: [0.5, 0.26, 0.15, 0.1, 0.07, 0.05, 0.04][k] * (0.75 + r() * 0.5), jitter: 0.09 }); x += w; }
    for (const [x, sd] of [[q.x0, 1], [q.x1, -1]]) if (Math.abs(x) < 15) for (let k = 0; k < 6; k++) s.add('slab', chamfer(0.7, 0.6, q.z1 - q.z0 + 0.3, 0.1), M(x - sd * 0.34, -0.24 - k * 0.6, (q.z0 + q.z1) / 2), { tint: [0.5, 0.26, 0.15, 0.1, 0.07, 0.05][k], jitter: 0.1 });
    // 斷裂的石板邊：參差、翹起、懸空
    for (const [z, sd] of [[q.z0, 1], [q.z1, -1]]) for (let x = q.x0; x < q.x1 - 0.2; ) {
      const w = Math.min(q.x1 - x, 0.55 + r() * 1.2), out = r() < 0.3 ? 0.3 + r() * 0.35 : r() * 0.16, d = 0.7 + r() * 0.3;
      b.add('slab', chamfer(w - 0.05, 0.24 + r() * 0.1, d, 0.06), M(x + w / 2, -0.055 - r() * 0.03 + (out > 0.28 ? -0.05 : 0), z + sd * (out - d / 2 + 0.12), (r() - 0.5) * 0.1, sd * (out > 0.28 ? 0.16 : (r() - 0.5) * 0.05), (r() - 0.5) * 0.07), { tint: 1.35 + r() * 0.8, jitter: 0.05 }); x += w;
    }
  }
  for (const q of arena.bridges || []) { // 石橋：護欄與斷柱
    const L2 = q.z1 - q.z0, zc = (q.z0 + q.z1) / 2;
    for (const sd of [-1, 1]) {
      const x = q.x + sd * (q.w / 2 + 0.02);
      for (let z = q.z0 - 0.3; z < q.z1 + 0.2; ) { const w = 0.55 + r() * 0.5; if (r() < 0.86) b.add('slab', chamfer(0.34, 0.3 + r() * 0.2, w - 0.04, 0.05), M(x, 0.17, z + w / 2, (r() - 0.5) * 0.1), { tint: 1.1 + r() * 0.4, jitter: 0.04 }); z += w; }
      for (const e of [-1, 1]) { const z = zc + e * (L2 / 2 + 0.35), h = 0.75 + r() * 0.7; b.add('slab', chamfer(0.62, 0.24, 0.62, 0.05), M(x, 0.12, z), { tint: 1.2 }); b.add('slab', chamfer(0.44, h, 0.44, 0.06), M(x, h / 2 + 0.2, z, 0.1 * sd, 0.03, 0.03 * e), { tint: 1.2, jitter: 0.06 }); b.add('iron', new THREE.TorusGeometry(0.3, 0.035, 5, 12), M(x, 0.55, z, 0, Math.PI / 2)); if (r() < 0.7) candles(s, x + sd * 0.05, z, 3, 700 + z * 9 + sd | 0, flames, h + 0.2); }
    }
  }
  for (const p of arena.props || []) {
    if (p.kind === 'bell') { // 鐘下的青銅地盤
      b.add('slab', cyl(1.25, 1.35, 0.1, 24), M(p.x, 0.03, p.z), { tint: 1.1 });
      for (const [R, w] of [[1.22, 0.05], [0.95, 0.03], [0.4, 0.04]]) s.add('bronze', new THREE.TorusGeometry(R, w, 4, 30), M(p.x, 0.08, p.z, 0, Math.PI / 2), { tint: 1.7 });
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; s.add('bronze', chamfer(0.07, 0.05, 0.22, 0.015), M(p.x + Math.sin(a) * 1.08, 0.08, p.z + Math.cos(a) * 1.08, a), { tint: 1.5 }); }
      rubble(s, p.x, p.z, 5, 1.7, 720 + p.x + p.z | 0, 0.04, 0.12);
    } else if (p.kind === 'lamp') { // 長明燈：八角台、銅柱、大盆與四支彎角
      for (const [R, h, y, t] of [[1.5, 0.14, 0.05, 0.9], [1.15, 0.22, 0.2, 1.1], [0.8, 0.26, 0.42, 1.25]]) b.add('slab', cyl(R - 0.05, R, h, 8), M(p.x, y, p.z, 0.39), { tint: t });
      b.add('bronze', new THREE.LatheGeometry([[0.5, 0.5], [0.42, 0.6], [0.2, 0.75], [0.16, 1.05], [0.26, 1.15], [0.17, 1.25], [0.2, 1.42], [0.5, 1.5], [0.86, 1.72], [0.98, 1.98], [1.06, 2.0], [1.03, 2.06], [0.93, 2.03], [0.8, 1.84], [0.3, 1.7], [0, 1.68]].map((v) => new THREE.Vector2(...v)), 24), M(p.x, 0, p.z), { tint: 1.7 });
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785, S = Math.sin(a), C = Math.cos(a), at = (d, y) => new THREE.Vector3(p.x + S * d, y, p.z + C * d); b.add('bronze', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(0.9, 0.3), at(1.28, 0.9), at(1.2, 1.7), at(1.02, 2.2), at(1.22, 2.7)]), 14, 0.055, 6), M(), { tint: 1.5 }); b.add('bronze', new THREE.ConeGeometry(0.075, 0.3, 6), M(p.x + S * 1.27, 2.8, p.z + C * 1.27, a, 0.3), { tint: 1.6 }); }
      for (let k = 0; k < 14; k++) b.add('coal', rock, M(p.x + Math.cos(k * 2.4) * 0.05 * k, 1.86, p.z + Math.sin(k * 2.4) * 0.05 * k, k, k, 0, 0.15), { jitter: 0.3 });
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; candles(s, p.x + Math.sin(a) * 1.32, p.z + Math.cos(a) * 1.32, 3, 740 + k, flames, 0.12); }
    } else if (p.kind === 'coffin') {
      b.add('slab', chamfer(1.75, 0.16, 3.0, 0.05), M(p.x, 0.05, p.z), { tint: 0.9 });
      for (const [dx, dz] of [[-0.98, -1.35], [0.98, 1.3], [0.98, -1.3]]) if (r() < 0.85) candles(s, p.x + dx, p.z + dz, 4, 760 + p.x * 3 + dz * 5 | 0, flames);
      rubble(s, p.x, p.z, 7, 1.8, 780 + p.x + p.z | 0, 0.04, 0.16);
    }
  }
  if (room === 'bells') for (const [x, y, z, k] of [[-10.6, 3.6, -8.7, 0.7], [-2.8, 3.9, -9.4, 0.55], [2.6, 3.5, -9.5, 0.75], [10.7, 3.9, -8.6, 0.6], [-12.2, 3.3, 5.4, 0.8], [12.3, 3.5, 5.2, 0.7]]) { s.add('bronze', bellGeo(14), M(x, y, z, 0, 0.05, 0.06, k), { uv: 3, tint: 1.3 }); chain(s, x, y + k, 7.4, z, 0.05, 1); }
  if (room === 'crypt') for (let i = 0; i < 30; i++) { const x = (r() - 0.5) * 27, z = (r() - 0.5) * 19; if (Math.abs(x) < 3 && Math.abs(z) < 3) continue; s.add('bone', new THREE.SphereGeometry(0.13, 8, 6), M(x, 0.1, z, r() * 6, 0.2, 0, [1, 0.95, 1.2])); s.add('bone', cyl(0.025, 0.035, 0.5, 5), M(x + 0.3, 0.04, z + r() * 0.4, r() * 6, 1.57)); }
}

// 北牆的兩個門洞（固定不動的石框）；鐵柵與光在 fx-rooms.js
export const DOOR_X = 5, DOOR_Z = -11.35;
export function portals(b, bells = true) {
  for (const sd of [-1, 1]) {
    const x = sd * DOOR_X, r = rng(80 + sd), shape = new THREE.Shape([[-1.85, 0], [1.85, 0], [1.85, 3.9], [1.2, 4.25], [0, 4.5], [-1.2, 4.25], [-1.85, 3.9]].map((p) => new THREE.Vector2(...p)));
    const h = new THREE.Path(); h.moveTo(-1.2, 0.01); h.lineTo(-1.2, 2.1); h.absarc(0, 2.1, 1.2, Math.PI, 0, true); h.lineTo(1.2, 0.01); h.lineTo(-1.2, 0.01); shape.holes.push(h);
    b.add('stone', new THREE.ExtrudeGeometry(shape, { depth: 1.15, bevelEnabled: false, curveSegments: 12 }), M(x, 0, DOOR_Z - 1.15), { tint: 0.95 });
    for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8, k = i === 4 ? 1.35 : 1; b.add('slab', chamfer(0.42 * k, 0.5, 0.36 * k, 0.05), M(x + Math.cos(a) * 1.4, 2.1 + Math.sin(a) * 1.4, DOOR_Z + 0.03, 0, 0, a), { tint: 1.0 + r() * 0.4 }); }
    for (const e of [-1, 1]) for (let y = 0; y < 2; ) { const q = Math.min(2.05 - y, 0.4 + r() * 0.25); b.add('slab', chamfer(0.5 + r() * 0.1, q - 0.02, 0.44, 0.05), M(x + e * 1.42, y + q / 2, DOOR_Z + 0.03), { tint: 0.95 + r() * 0.4 }); y += q; }
    b.add('slab', chamfer(3, 0.14, 0.9, 0.04), M(x, 0.03, DOOR_Z + 0.35), { tint: 1.1 });
    if (bells) b.add('bronze', bellGeo(16), M(x, 3.72, DOOR_Z + 0.16, 0, 0, 0, [0.42, 0.42, 0.25]), { tint: 1.5, uv: 3 });
  }
}
export function grateGeos() {
  const g = [];
  for (let i = -3; i <= 3; i++) { const x = i * 0.34, top = 2.1 + Math.sqrt(Math.max(0, 1.44 - x * x)); g.push([cyl(0.045, 0.045, top - 0.2, 6), M(x, (top + 0.2) / 2, 0)], [new THREE.ConeGeometry(0.07, 0.26, 5), M(x, 0.12, 0, 0, Math.PI)]); }
  for (const y of [0.55, 1.2, 1.85, 2.5]) g.push([chamfer(2.3 - Math.max(0, y - 2.1) * 0.6, 0.1, 0.05, 0.015), M(0, y, 0.03)]);
  return g;
}
