// 浸書墓的場邊：泡爛的書堆成坡、每間房各自的擺設。全部在走得到的範圍外（或谷裡），不影響碰撞。
import * as THREE from 'three';
import { rng } from './stage-mats.js';
import { M, chamfer, chain } from './stage-build.js';
import { pitRects } from './stage-rooms.js';

const cyl = (a, b, h, s = 7) => new THREE.CylinderGeometry(a, b, h, s), PI = Math.PI;
export const AMBER = [1.9, 0.86, 0.24];

/** kit：stage-tomb2.js 的 book、bookcase、hang 與共用的 candles */
export function drown(room, arena, b, s, flames, kit) {
  const { book, bookcase, hang, candles } = kit, r = rng(5200 + room.length * 31 + room.charCodeAt(0));
  const W = arena.hw, D = arena.hh, wallX = W + 0.3, pits = pitRects(arena);
  const free = (x, z, m = 0.6) => !pits.some((q) => x > q.x0 - m && x < q.x1 + m && z > q.z0 - m && z < q.z1 + m)
    && !(z < -D + 1 && (Math.abs(x) < 3.6 || Math.abs(Math.abs(x) - 5) < 2.1)); // 門口與中央台階留空
  const lit = (x, z, n, y, c) => { const f = []; candles(s, x, z, n, 5300 + x * 7 + z * 3 | 0, f, y); for (const o of f) flames.push(c ? { ...o, c } : o); };
  const deep = room === 'flood' ? 1.25 : room === 'crypt' || room === 'hold' ? 0.7 : 1; // 書坡多高

  // 書坡：靠牆越疊越高，有幾處攤著一本打開的。放 s（不投影），省三角形
  const bank = (x, z, nx, nz, k) => {
    for (let i = 0; i < 15; i++) {
      const out = r() * 0.8, side = (r() - 0.5) * 1.9, y = (0.05 + out * 0.85 * (0.45 + r() * 0.75)) * k, w = 0.36 + r() * 0.26;
      book(s, M(x + nx * out + (nx ? 0 : side), y, z + nz * out + (nz ? 0 : side), r() * 6.3, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8), w, 0.09 + r() * 0.1, w * 1.35, r, true, 1.9);
    }
    if (r() < 0.45) {
      const T = M(x + nx * 0.55, 0.62 * k, z + nz * 0.55, Math.atan2(-nx, -nz) + (r() - 0.5) * 0.7, 0.5);
      for (const e of [-1, 1]) s.add('page', chamfer(0.44, 0.05, 0.62, 0.015), T.clone().multiply(M(e * 0.22, 0, 0, 0, 0, e * 0.26)), { tint: 1.15 });
    }
  };
  for (const sd of [-1, 1]) for (let z = -D + 0.9, i = 0; z < D + 0.6; z += 1.75, i++) {
    if (!free(W * sd, z)) continue;
    bank(sd * (W + 0.1), z, sd, 0, deep * (0.7 + r() * 0.6)); if (i % 4 === 1) lit(sd * (W + 0.35), z + 0.5, 4, 0.5 * deep);
  }
  for (let x = -W + 1.4; x < W - 1; x += 1.8) { if (free(x, -D)) bank(x, -D - 0.25, 0, -1, deep * (0.6 + r() * 0.5)); bank(x, D + 0.7, 0, 1, 0.32); } // 靠鏡頭那側壓低

  ({ flood, shelves, crypt: coffins, hold, pit, boss2 })[room]?.();

  // 漲水：長卷從書牆一路拖進水裡
  function flood() {
    for (const sd of [-1, 1]) for (const [z, w, h] of [[-8.4, 1.1, 4.6], [-3.2, 0.9, 4.2], [2.6, 1.2, 4.7], [7.4, 0.9, 4.3]]) hang(b, M(sd * wallX, 4.7, z, -sd * PI / 2, 0.1), w, h, 41 + z * 3 + sd | 0, { tint: 0.95, torn: 0.05 });
  }
  // 書牆：還有人在用的書庫，梯子、卷軸桶、暖燭
  function shelves() {
    for (const [x, z, ry] of [[-wallX, -6.2, PI / 2], [wallX, -2.4, -PI / 2], [-wallX, 5, PI / 2], [wallX, 7.6, -PI / 2], [-9.4, -D - 0.5, 0], [10.4, -D - 0.5, 0]]) {
      const T = M(x, 0, z, ry, -0.16), at = (...a) => T.clone().multiply(M(...a));
      for (const e of [-1, 1]) b.add('wood', chamfer(0.09, 4.3, 0.09, 0.02), at(e * 0.33, 2.15, 0), { tint: 2.4 });
      for (let k = 0; k < 9; k++) b.add('wood', cyl(0.03, 0.03, 0.66, 6), at(0, 0.35 + k * 0.45, 0.01, 0, 0, PI / 2), { tint: 2.6 });
    }
    for (const [x, z] of [[-15.4, -2.6], [15.4, -6], [-15.4, 8.4], [15.4, 3.4], [-11.4, -11.4], [8.6, -11.5]]) {
      b.add('wood', cyl(0.36, 0.3, 0.72, 12), M(x, 0.36, z), { tint: 1.9 });
      for (const y of [0.16, 0.58]) b.add('iron', new THREE.TorusGeometry(0.345, 0.025, 5, 16), M(x, y, z, 0, PI / 2));
      for (let k = 0; k < 7; k++) s.add('page', cyl(0.05, 0.05, 0.9, 7), M(x + Math.cos(k * 0.9) * 0.18, 0.85, z + Math.sin(k * 0.9) * 0.18, r() * 6, 0.22 * r(), 0.2 * (r() - 0.5)), { tint: 1.1 });
      lit(x, z + 0.75, 5, 0.12, AMBER);
    }
  }
  // 棺列：書牆前立著石棺，棺面貼經紙
  function coffins() {
    const shape = new THREE.Shape([[-0.45, 0], [0.45, 0], [0.68, 1.75], [0.4, 2.5], [-0.4, 2.5], [-0.68, 1.75]].map((p) => new THREE.Vector2(...p)));
    const side = [-7, 0.4, 7].flatMap((z) => [[-wallX, z, PI / 2], [wallX, z, -PI / 2]]);
    for (const [x, z, ry] of [...side, [-9.6, -D - 0.7, 0], [9.6, -D - 0.7, 0]]) {
      const T = M(x, 0, z, ry, -0.12), at = (...a) => T.clone().multiply(M(...a)), wall = Math.abs(x) > 14;
      b.add('slab', new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }), at(0, 0.1, -0.2), { tint: 1.5 });
      b.add('page', new THREE.PlaneGeometry(0.42, 1.5), at(0, 1.3, 0.29), { tint: 1.1 }); b.add('iron', chamfer(1.25, 0.09, 0.06, 0.02), at(0, 1.72, 0.29), { tint: 1.5 });
      lit(x + (wall ? 0 : 1), z + (wall ? 1 : 0.4), 5, 0.1);
    }
  }
  // 守燈：立棺之外，牆邊掛鐵籠燈
  function hold() {
    coffins();
    for (const sd of [-1, 1]) for (const z of [-8.6, -3.4, 3.6, 9]) {
      const x = sd * (W + 0.1), y = 2.5 + r() * 0.5; chain(s, x, y + 0.5, 6.4, z, 0.04, 1);
      for (const e of [0, 0.5]) b.add('iron', new THREE.TorusGeometry(0.2, 0.025, 5, 12), M(x, y + e, z, 0, PI / 2), { tint: 1.6 });
      for (let k = 0; k < 5; k++) b.add('iron', cyl(0.014, 0.014, 0.5, 4), M(x + Math.cos(k * 1.257) * 0.2, y + 0.25, z + Math.sin(k * 1.257) * 0.2), { tint: 1.6 });
      flames.push({ x, y: y + 0.03, z, w: 0.3, h: 0.5, s: r() * 9, c: AMBER });
    }
  }
  // 斷谷：書庫塌進谷裡，書櫃歪插著往下滑，頂端不高過地面
  function pit() {
    for (const q of pits) {
      if (q.x1 - q.x0 < 4) continue;
      const mid = (q.z0 + q.z1) / 2;
      for (let x = q.x0 + 1.6; x < q.x1 - 1.4; x += 3.4 + r() * 1.6) bookcase(b, s, M(x, -2.6 - r() * 0.4, mid + (r() - 0.5) * 0.6, (r() - 0.5) * 1.6, -0.35 - r() * 0.35, (r() - 0.5) * 0.7), 1.9, 2.7, 5500 + x * 9 + mid | 0, { miss: 0.45 });
    }
  }
  // 抄經堂：兩本攤開的巨書、垂到地的經幡、硃砂封條
  function boss2() {
    for (const sd of [-1, 1]) {
      const T = M(sd * 9.6, 0.1, -D - 0.55, -sd * 0.12, 0.62), at = (...a) => T.clone().multiply(M(...a));
      b.add('book', chamfer(3.5, 0.12, 2.3, 0.04), at(0, 0.62, 0), { color: 0x5a2018, tint: 1.6 });
      for (const e of [-1, 1]) {
        b.add('page', chamfer(1.62, 0.2, 2.1, 0.05), at(e * 0.83, 0.78, 0, 0, 0, e * 0.09), { tint: 0.5, uv: 1.7 });
        b.add('cloth', new THREE.PlaneGeometry(0.16, 2.3).rotateX(-PI / 2), at(e * 1.2, 0.99, 0.06, 0, 0, e * 0.09), { color: 0xc0201c, tint: 1.6 });
      }
      lit(sd * 7.7, -D - 0.5, 6, 0.1); lit(sd * 11.7, -D - 0.5, 6, 0.1);
      for (const z of [-9, -6, -3, 0, 3, 6, 9]) {
        hang(b, M(sd * wallX, 4.9, z, -sd * PI / 2, 0.05), 0.8, 3.9, 61 + z * 5 + sd | 0, { tint: 1.1, torn: 0.04 });
        b.add('cloth', new THREE.PlaneGeometry(0.3, 0.3), M(sd * (wallX - 0.18), 3.5, z, -sd * PI / 2, 0.05), { color: 0xc0201c, tint: 1.7 });
      }
    }
  }
}
