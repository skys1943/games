// 第一座墓的廢墟：場地邊緣的碎石坡、插在地上的古劍、燒著的殘木。全部在走得到的範圍外，不影響碰撞。
import * as THREE from 'three';
import { rng } from './stage-mats.js';
import { M, chamfer, rock } from './stage-build.js';
import { pitRects } from './stage-rooms.js';

const cyl = (a, b, h, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
export function sword(b, x, z, ry, lean, k, r) {
  const T = M(x, -0.12, z, ry, lean, (r() - 0.5) * 0.3, k), at = (...a) => T.clone().multiply(M(...a)), g = chamfer(0.13, 1.25, 0.035, 0.014);
  b.add('iron', g, at(0, 0.62, 0), { tint: 1.5 + r() * 0.5 }); b.add('bronze', chamfer(0.46, 0.06, 0.08, 0.02), at(0, 1.27, 0), { tint: 1.5 });
  b.add('wood', cyl(0.028, 0.032, 0.3), at(0, 1.44, 0), { tint: 0.7 }); b.add('bronze', rock, at(0, 1.62, 0, 0, 0, 0, 0.055), { tint: 1.5 });
}
export function ruin(arena, b, s, flames) {
  const r = rng(4117), W = arena.hw, D = arena.hh, pits = pitRects(arena);
  const free = (x, z, m = 0.7) => !pits.some((q) => x > q.x0 - m && x < q.x1 + m && z > q.z0 - m && z < q.z1 + m) && !(z < -D + 1 && (Math.abs(x) < 3.4 || Math.abs(Math.abs(x) - 5) < 2)); // 門口與中央台階留空
  const spots = [];
  for (const sd of [-1, 1]) for (let z = -D + 0.6; z < D + 0.8; z += 1.5) spots.push([sd * (W + 0.75), z + (r() - 0.5) * 0.7, sd, 0]);
  for (let x = -W + 1; x < W; x += 1.7) { spots.push([x + (r() - 0.5) * 0.6, -D - 0.6, 0, -1]); spots.push([x + (r() - 0.5) * 0.6, D + 0.9, 0, 1]); }
  spots.forEach(([x, z, nx, nz], i) => {
    if (!free(x, z)) return;
    const near = nz > 0 ? 0.45 : 1, n = 2 + Math.floor(r() * 3); // 靠鏡頭那側壓低，不擋人
    for (let k = 0; k < n; k++) { // 掀起來的石板，越靠外越高
      const out = r() * 0.9, w = 0.7 + r() * 0.9, h = (0.12 + out * 0.38 * (0.5 + r())) * near, px = x + nx * out + (nx ? 0 : (r() - 0.5) * 1.3), pz = z + nz * out + (nz ? 0 : (r() - 0.5) * 1.3);
      b.add('slab', chamfer(w, 0.2 + r() * 0.1, 0.6 + r() * 0.6, 0.06), M(px, h, pz, r() * 6, (r() - 0.5) * 0.7 * near, (r() - 0.5) * 0.7 * near), { jitter: 0.07, tint: 0.95 + r() * 0.6 });
    }
    for (let k = 0; k < 6; k++) { const q = 0.06 + r() * r() * 0.22; s.add('stone', rock, M(x + (r() - 0.5) * 1.7 - nx * 0.3, q * 0.5, z + (r() - 0.5) * 1.7 - nz * 0.3, r() * 6, r(), 0, [q, q * 0.7, q]), { jitter: 0.3, tint: 0.8 + r() * 0.5 }); }
    if (nz <= 0 && r() < 0.5) sword(b, x - nx * 0.15 + (r() - 0.5) * 0.5, z + (r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.5, 0.95 + r() * 0.45, r);
    if (i % 7 === 3 && nz <= 0) { // 燒著的殘木
      for (let k = 0; k < 4; k++) b.add('wood', chamfer(0.14, 0.13, 0.9 + r() * 0.6, 0.03), M(x, 0.32 + k * 0.07, z, r() * 6, (r() - 0.5) * 0.5), { tint: 0.28, jitter: 0.04 });
      for (let k = 0; k < 5; k++) s.add('coal', rock, M(x + (r() - 0.5) * 0.7, 0.3, z + (r() - 0.5) * 0.7, r() * 6, r(), 0, 0.1), { jitter: 0.3 });
      flames.push({ x, y: 0.32, z, w: 0.8, h: 1.15, s: r() * 9, g: 2.6 }, { x: x + 0.22, y: 0.3, z: z + 0.12, w: 0.5, h: 0.7, s: r() * 9 });
    }
  });
}
