// 無面墓的場邊：砸碎的石像、插在地上的古劍、掀起來的黑石板，加上每間房各自的擺設。全部在走得到的範圍外（或谷裡），不影響碰撞。
import * as THREE from 'three';
import { rng } from './stage-mats.js';
import { M, chamfer, rock, bellGeo, chain } from './stage-build.js';
import { pitRects } from './stage-rooms.js';
import { sword } from './stage-ruin.js';

const cyl = (a, b, h, s = 9) => new THREE.CylinderGeometry(a, b, h, s), ball = (a, b) => new THREE.SphereGeometry(1, a, b), PI = Math.PI;
const WARM = [1.9, 0.86, 0.3];

// 石像的碎塊：磨平的頭、斷臂、裙襬、握劍的手。y 為貼地高度
function shard(b, x, y, z, r, k = 1) {
  const T = M(x, y, z, r() * 6.3, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, k), at = (...a) => T.clone().multiply(M(...a)), t = 1.1 + r() * 0.5, n = r();
  if (n < 0.28) { b.add('marble', ball(14, 10), at(0, 0.2, 0, 0, 0.5, 0.3, [0.24, 0.32, 0.27]), { tint: t * 1.15 }); b.add('marble', cyl(0.1, 0.15, 0.2), at(0.02, -0.08, -0.06), { tint: t, jitter: 0.04 }); }
  else if (n < 0.62) { b.add('marble', cyl(0.1, 0.15, 0.8), at(0, 0.14, 0, 0, PI / 2), { tint: t, jitter: 0.02 }); b.add('marble', cyl(0.13, 0.2, 0.46), at(0, 0.2, 0.52, 0, 1.0), { tint: t, jitter: 0.03 }); }
  else if (n < 0.85) b.add('marble', new THREE.LatheGeometry([[0.44, 0], [0.42, 0.3], [0.34, 0.72], [0.2, 0.8], [0, 0.76]].map((p) => new THREE.Vector2(...p)), 14), at(0, 0.05, 0, 0, 1.1), { tint: t, jitter: 0.06 });
  else b.add('marble', chamfer(0.62, 0.5, 0.42, 0.1), at(0, 0.18, 0), { tint: t, jitter: 0.12 });
}

/** kit：stage-tomb3.js 的 figure、stele 與共用的 candles */
export function faceless(room, arena, b, s, flames, kit) {
  const { figure, stele, candles } = kit, r = rng(6100 + room.length * 37 + room.charCodeAt(1)), W = arena.hw, D = arena.hh, wallX = W + 0.45, pits = pitRects(arena);
  const free = (x, z, m = 0.6) => !pits.some((q) => x > q.x0 - m && x < q.x1 + m && z > q.z0 - m && z < q.z1 + m)
    && !(z < -D + 1 && (Math.abs(x) < 3.6 || Math.abs(Math.abs(x) - 5) < 2.1)); // 門口與中央台階留空
  const lit = (x, z, n, y, c) => { const f = []; candles(s, x, z, n, 6200 + x * 7 + z * 3 | 0, f, y); for (const o of f) flames.push(c ? { ...o, c } : o); };
  const blades = { boss3: 0.95, crypt: 0.3, mirror: 0.2 }[room] ?? 0.45;

  // ── 場邊一圈：掀起的黑石板、碎石像、古劍；靠鏡頭那側壓低
  const edge = (x, z, nx, nz) => {
    const low = nz > 0 ? 0.4 : 1;
    for (let k = 0; k < 3; k++) { const out = r() * 0.8, w = 0.6 + r() * 0.9; b.add('slab', chamfer(w, 0.16 + r() * 0.12, 0.5 + r() * 0.7, 0.05), M(x + nx * out + (nx ? 0 : (r() - 0.5) * 1.4), (0.08 + out * 0.42 * (0.4 + r())) * low, z + nz * out + (nz ? 0 : (r() - 0.5) * 1.4), r() * 6, (r() - 0.5) * 0.7 * low, (r() - 0.5) * 0.7 * low), { jitter: 0.07, tint: 0.42 + r() * 0.3 }); }
    for (let k = 0; k < 2; k++) if (r() < 0.7) shard(b, x + nx * (0.1 + r() * 0.5) + (nx ? 0 : (r() - 0.5) * 1.5), 0.12 * low + r() * 0.2 * low, z + nz * (0.1 + r() * 0.5) + (nz ? 0 : (r() - 0.5) * 1.5), r, nz > 0 ? 0.7 : 0.9 + r() * 0.5);
    for (let k = 0; k < 6; k++) { const q = 0.05 + r() * r() * 0.18; s.add(r() < 0.5 ? 'marble' : 'stone', rock, M(x + (r() - 0.5) * 1.8, q * 0.5, z + (r() - 0.5) * 1.8, r() * 6, r(), 0, [q, q * 0.7, q]), { jitter: 0.3, tint: 0.7 + r() * 0.5 }); }
    if (nz <= 0 && r() < blades) sword(b, x + nx * 0.1, z + (r() - 0.5) * 0.9, r() * 6, (r() - 0.5) * 0.5, 0.95 + r() * 0.5, r);
  };
  for (const sd of [-1, 1]) for (let z = -D + 0.8; z < D + 0.6; z += 1.7) if (free(sd * W, z)) edge(sd * (W + 0.2), z + (r() - 0.5) * 0.4, sd, 0);
  for (let x = -W + 1.2; x < W - 1; x += 1.8) { if (free(x, -D)) edge(x, -D - 0.35, 0, -1); edge(x, D + 0.75, 0, 1); }

  ({ mirror, crumble, crypt, pit, bells, hold, boss3 })[room]?.();

  // 鏡廊：左右成對的長鏡碎片，立在牆邊互相對照
  function mirror() {
    for (const z of [-8.8, -5.6, -1, 3, 6.4, 9.6]) for (const sd of [-1, 1]) {
      const w = 0.8 + Math.abs(Math.sin(z * 3)) * 0.5, h = 2.6 + Math.abs(Math.cos(z * 5)) * 1.3, g = new THREE.ExtrudeGeometry(new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w * 0.42, h * 0.7], [w * 0.1, h], [-w * 0.36, h * 0.78]].map((p) => new THREE.Vector2(...p))), { depth: 0.05, bevelEnabled: false });
      b.add('mirror', g, M(sd * wallX, 0.05, z, -sd * PI / 2, -0.1, sd * 0.05), { tint: 1 }); b.add('iron', chamfer(w + 0.2, 0.16, 0.3, 0.03), M(sd * wallX, 0.1, z, -sd * PI / 2), { tint: 1.4 });
    }
  }
  // 崩階：地板往外裂走，斷成一階一階懸在牆邊
  function crumble() {
    for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) { const z = -9.6 + i * 2.4, y = 0.35 + Math.abs(Math.sin(i * 2.3)) * 1.5; b.add('slab', chamfer(1.0 + r() * 0.5, 0.42, 1.2 + r() * 0.6, 0.06), M(sd * (W + 0.75), y, z, r() * 0.8, (r() - 0.5) * 0.5, sd * 0.3), { jitter: 0.09, tint: 0.55 }); if (i % 2) shard(b, sd * (W + 0.7), y + 0.3, z, r, 0.9); }
  }
  // 棺列：碑林，一塊擠一塊
  function crypt() {
    for (const sd of [-1, 1]) for (const [i, z] of [-9.9, -8, -2.9, -0.2, 3.1, 5.9, 9.4].entries()) { stele(b, s, sd * wallX, z, -sd * PI / 2 + (r() - 0.5) * 0.5, 0.8 + r() * 0.4, 1.5 + r() * 1.5, 6300 + i * 7 + sd, (r() - 0.5) * 0.3); if (i % 2) lit(sd * (W + 0.1), z + 0.9, 4, 0.1); }
  }
  // 斷谷：石像掉在谷裡，只剩上半身仰著
  function pit() {
    for (const q of pits) { if (q.x1 - q.x0 < 4) continue; for (let x = q.x0 + 1.4, i = 0; x < q.x1 - 1.2; x += 2.9 + r() * 1.4, i++) figure(b, M(x, -3.6 - r() * 0.5, (q.z0 + q.z1) / 2 + (r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7, (r() - 0.5) * 0.9, 1.15), 1, 6400 + i + (x | 0), { sword: false, broken: r() < 0.3 }); }
  }
  // 懸鐘：掉下來裂在牆邊的鐘
  function bells() {
    for (const [x, z, k, a] of [[-15.3, -6.4, 1.5, 1.2], [15.4, -1.6, 1.8, -1.3], [-15.4, 4.2, 1.7, 1.5], [15.3, 7.8, 1.4, -1.1]]) b.add('bronze', bellGeo(22), M(x, 0.55 * k * 0.6, z, a * 2, 1.3, 0.2, k), { uv: 3, tint: 1.3 });
  }
  // 守燈：牆邊一排石像手裡捧著暖燭
  function hold() {
    for (const sd of [-1, 1]) for (const [i, z] of [-9, -4, 2, 7.4].entries()) { figure(b, M(sd * (W + 0.7), 0.05, z, -sd * PI / 2, 0, 0, 0.92), 1, 6500 + i + sd, { sword: false }); flames.push({ x: sd * (W + 0.15), y: 1.32, z, w: 0.26, h: 0.44, s: r() * 9, c: WARM }); lit(sd * (W + 0.1), z + 0.8, 3, 0.05, WARM); }
  }
  // 無名王：一整圈插滿劍，四角各一顆巨大的無臉石首
  function boss3() {
    for (const [x, z, a, k] of [[-14.9, -10.7, 0.8, 1.7], [14.9, -10.7, -0.8, 1.5], [-15.5, 1, 1.5, 1.3], [15.5, 3, -1.5, 1.4]]) {
      const T = M(x, k * 0.55, z, a, -0.35, 0.25, k), at = (...q) => T.clone().multiply(M(...q));
      b.add('marble', ball(26, 18), at(0, 0, -0.06, 0, 0, 0, [0.74, 0.98, 0.82]), { tint: 1.2, uv: 5 }); b.add('marble', ball(26, 18), at(0, -0.04, 0.16, 0, 0, 0, [0.56, 0.78, 0.68]), { tint: 1.8, uv: 6 });
    }
    for (const sd of [-1, 1]) for (let i = 0; i < 10; i++) sword(b, sd * (W + 0.15 + r() * 0.6), -9 + i * 2 + (r() - 0.5), r() * 6, (r() - 0.5) * 0.6, 1.1 + r() * 0.7, r);
  }
}
