// 浸書墓：書架牆、倒塌的書櫃、垂掛的長卷、書堆；加上各房間的光色。只換殼與光，房間機關沿用 stage-rooms.js。
import * as THREE from 'three';
import { rng } from './stage-mats.js';
import { M, chamfer, rock } from './stage-build.js';
import { drown, AMBER } from './stage-drown.js';

const L = (o) => ({ moon: [0xa4ccd0, 1.2], hemi: [0x64868e, 0.7], hearth: [0x58c8b8, 0.32], back: [0x8ff2e0, 1.5], fire: 0x3cf0c4, fireK: 0.62, flame: [0.24, 1.5, 1.12], mist: [0.010, 0.042, 0.043], mistK: 0.75, floor: 0x90b8b4, gain: 0.2, mark: 0, wall: 0x84a8a8, coal: [0.04, 0.75, 0.5], wet: 1, water: [0.05, 0.42, 0.36], ...o });
// water：水的顏色。每間房一種光：漲水藍青、書庫暖黃、棺列灰綠、斷谷深藍、抄經堂青玉
export const LOOK2 = {
  hall: L({}),
  flood: L({ moon: [0x86cfe8, 1.3], hearth: [0x4fb4d8, 0.4], back: [0x86e0ff, 1.6], fire: 0x3cd8e0, flame: [0.22, 1.25, 1.4], mistK: 1.3, floor: 0x8cb4c4, wall: 0x7ca0b4, water: [0.04, 0.36, 0.46] }),
  shelves: L({ moon: [0xb8d0b0, 1.1], hemi: [0x86886a, 0.85], hearth: [0xffb25a, 0.85], back: [0xd8f0b8, 1.3], fire: 0xffa648, fireK: 0.85, flame: AMBER, mist: [0.05, 0.05, 0.026], floor: 0xb0ae8c, gain: 0.25, wall: 0xa89c7c, coal: [1, 0.24, 0.03], water: [0.09, 0.30, 0.19] }),
  boss2: L({ moon: [0x7cc8c0, 1.05], hearth: [0x48ccac, 0.55], back: [0x9cf4d8, 1.75], fireK: 0.8, mistK: 1.2, water: [0.03, 0.40, 0.31] }),
  pit: L({ moon: [0x7cb4f0, 1.45], hemi: [0x5878a8, 0.75], hearth: [0x3f8cd8, 0.45], back: [0x74b8f4, 1.7], fire: 0x4aa0ff, fireK: 0.55, flame: [0.24, 0.8, 1.7], mist: [0.018, 0.075, 0.16], mistK: 1.4, floor: 0x8ca4c8, wall: 0x7890b8, coal: [0.03, 0.3, 0.9], water: [0.05, 0.24, 0.52] }),
  hold: L({ moon: [0x7c98a0, 0.6], hemi: [0x62706c, 0.5], hearth: [0xe0a050, 0.35], back: [0xf0d8a0, 0.8], fireK: 0.4, mistK: 0.7, gain: 0.3, water: [0.07, 0.27, 0.22] }),
  crypt: L({ moon: [0xb4ccc0, 1.0], hemi: [0x76867c, 0.75], hearth: [0x8cb890, 0.35], back: [0xc8e8c4, 1.2], fire: 0xb4d8b4, fireK: 0.36, flame: [0.8, 1.35, 0.8], mist: [0.034, 0.05, 0.036], mistK: 1.3, floor: 0xa4b4a4, wall: 0x94a494, coal: [0.3, 0.65, 0.3], water: [0.10, 0.27, 0.21] }),
};

const COVER = [0x5a2018, 0x1f4a48, 0x54391f, 0x27324a, 0x6a5328, 0x331a1c, 0x2c4430, 0x4a4238];
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
// 一本書：封皮加露出來的紙。at 為底面中心
function book(b, T, w, h, d, r, page = true, k = 1) {
  const c = COVER[Math.floor(r() * COVER.length)], t = (0.8 + r() * 0.7) * k;
  b.add('book', box(w, h, d), T, { color: c, tint: t });
  if (page) { b.add('page', box(w * 0.94, h * 0.72, d * 0.03), T.clone().multiply(M(0, 0, d * 0.5)), { tint: 0.75 * Math.min(2.6, k) }); b.add('page', box(0.03, h * 0.72, d * 0.9), T.clone().multiply(M(w * 0.5, 0, 0)), { tint: 0.6 * Math.min(2.6, k) }); }
}
/** 書櫃：T 為底邊中心，正面 +z。miss 為缺書比例 */
export function bookcase(b, s, T, W, H, seed, { miss = 0.2, D = 0.62, back = true } = {}) {
  const r = rng(seed), at = (...a) => T.clone().multiply(M(...a)), n = Math.max(3, Math.round(H / 0.72)), g = (H - 0.3) / n;
  for (const k of [-1, 1]) { b.add('wood', chamfer(0.13, H, D, 0.03), at(k * W / 2, H / 2, 0), { tint: 1.1 }); b.add('wood', chamfer(0.2, 0.2, D + 0.1, 0.04), at(k * W / 2, H - 0.1, 0), { tint: 1.3 }); }
  if (back) b.add('wood', box(W, H, 0.05), at(0, H / 2, -D / 2 + 0.03), { tint: 0.5 });
  b.add('wood', chamfer(W + 0.4, 0.17, D + 0.16, 0.04), at(0, H, 0), { tint: 1.35 }); b.add('wood', chamfer(W + 0.24, 0.24, D + 0.1, 0.04), at(0, 0.12, 0), { tint: 1 });
  for (let i = 0; i < n; i++) {
    const y = 0.24 + i * g; if (i) b.add('wood', box(W - 0.08, 0.06, D - 0.06), at(0, y - 0.03, 0.01), { tint: 1.15 });
    if (r() < miss * 0.4) continue;
    if (r() < 0.28) { for (let k = 0, x = -W / 2 + 0.22; x < W / 2 - 0.2; x += 0.15, k++) for (let j = 0; j < 2; j++) if (r() > miss) { s.add('page', cyl(0.062, 0.062, D * 0.92, 7), at(x + (j ? 0.07 : 0), y + 0.07 + j * 0.125, 0.04, 0, Math.PI / 2), { tint: 0.4 + r() * 0.4 }); } continue; }
    for (let x = -W / 2 + 0.1; x < W / 2 - 0.14;) {
      const w = 0.05 + r() * 0.075, h = g * (0.52 + r() * 0.32);
      if (r() < miss) { x += w * 2.4; continue; }
      if (r() < 0.06 && x < W / 2 - 0.55) { for (let k = 0; k < 3; k++) s.add('book', box(0.36, 0.07, D * 0.72), at(x + 0.2, y + 0.035 + k * 0.075, 0.02, (r() - 0.5) * 0.3), { color: COVER[(k * 3 + seed) % 8], tint: 1 }); x += 0.44; continue; }
      s.add('book', box(w - 0.008, h, D * 0.72), at(x + w / 2, y + h / 2, 0.05 + r() * 0.05, 0, 0, r() < 0.1 ? 0.16 : 0), { color: COVER[Math.floor(r() * 8)], tint: 0.7 + r() * 0.7 }); x += w;
    }
  }
}
/** 散落的書與卷 */
export function spill(b, x, z, n, spread, seed, y = 0) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { const a = r() * 7, d = Math.sqrt(r()) * spread, w = 0.26 + r() * 0.16, T = M(x + Math.cos(a) * d, y + 0.05 + r() * 0.1, z + Math.sin(a) * d, r() * 6, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5); if (r() < 0.25) b.add('page', cyl(0.06, 0.06, 0.6, 7), T.clone().multiply(M(0, 0, 0, 0, Math.PI / 2)), { tint: 0.6 }); else book(b, T, w, 0.06 + r() * 0.07, w * 1.35, r); }
}
/** 站得上去的書堆：外圈亂、中間平，頂上墊著一塊門板 */
export const MOUND_H = 0.5;
export function mound(b, s, x, z, R, seed) {
  const r = rng(seed);
  for (let lay = 0; lay < 5; lay++) { const y = lay * 0.095, q = R * (1.0 - lay * 0.055); for (let d = lay < 4 ? q * 0.52 : 0.2; d <= q; d += 0.36) { const n = Math.max(5, Math.round(d * 6.283 / 0.46)); for (let i = 0; i < n; i++) { const a = (i + r() * 0.5) / n * 6.283, w = 0.34 + r() * 0.12; book(b, M(x + Math.cos(a) * (d - 0.12), y + 0.05 + r() * 0.02, z + Math.sin(a) * (d - 0.12), -a + (r() - 0.5) * 0.7, (r() - 0.5) * 0.12, (r() - 0.5) * 0.14), w, 0.095, w * 1.3, r, true, 3.4); } } }
  for (let i = -2; i <= 2; i++) b.add('wood', chamfer(0.44, 0.07, 1.9 - Math.abs(i) * 0.24 + r() * 0.2, 0.025), M(x + i * 0.46, 0.475 + r() * 0.012, z + (r() - 0.5) * 0.12, (r() - 0.5) * 0.05), { tint: 5.5 + r() * 1.6 });
  for (const k of [-0.55, 0.55]) b.add('iron', chamfer(2.2, 0.04, 0.09, 0.01), M(x, 0.52, z + k, 0.02), { tint: 1.5 });
  spill(s, x, z, 12, R + 0.6, seed + 5);
}
// 垂掛的長卷：上下木軸，微微鼓起，下緣破
function hang(b, T, w, h, seed, { torn = 0.12, tint = 0.6 } = {}) {
  const g = new THREE.PlaneGeometry(w, h, 6, 12), p = g.attributes.position, r = rng(seed);
  for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i) / h; p.setZ(i, Math.sin(v * 5 + seed) * 0.09 * v + Math.sin(p.getX(i) / w * 3) * 0.05); if (v > 0.99) p.setY(i, p.getY(i) + r() * h * torn); }
  g.computeVertexNormals(); b.add('page', g, T.clone().multiply(M(0, -h / 2, 0)), { tint, uv: w * 1.05 });
  b.add('wood', cyl(0.06, 0.06, w + 0.3, 8), T.clone().multiply(M(0, 0, 0, 0, 0, Math.PI / 2)), { tint: 1.2 });
}

/** 整座墓不動的殼 */
export function shell2(b, s, flames, { wall, buttress, rubble, candles, portals }) {
  const BZ = -12.6, SX = 16.6, r = rng(2);
  wall(b, 36, 6.6, 1.1, [[0, 3.3, 2.7, 5, true]], M(0, 0, BZ), 13);
  wall(b, 30, 6.2, 1.1, [], M(-SX, 0, 1.5, Math.PI / 2), 14); wall(b, 30, 6.2, 1.1, [], M(SX, 0, 1.5, -Math.PI / 2), 15);
  portals(b, false);
  for (const x of [-9.7, 9.7, -15.8, 15.8]) buttress(b, x, BZ + 0.45, 0, 5.8, 110 + x * 3 | 0);
  // 三面都是頂到天花板的書牆
  for (const [x, w, h] of [[-12.7, 4.3, 4.9], [12.7, 4.3, 4.7]]) bookcase(b, s, M(x, 0, BZ + 0.55), w, h, 40 + x | 0);
  for (const sd of [-1, 1]) for (const [i, z] of [-8.6, -4.7, -0.8, 3.1, 7.0, 10.6].entries()) bookcase(b, s, M(sd * (SX - 0.45), 0, z, -sd * Math.PI / 2), 3.4, 4.2 + (i * 7 % 3) * 0.35, 60 + i * 3 + sd, { miss: 0.16 + (i % 3) * 0.12 });
  // 正中大拱：台階、三幅垂到水裡的巨卷，後面透著磷光
  for (let i = 0; i < 4; i++) b.box('slab', 0, 0, BZ - 0.3 - i * 0.55, 6.5, 0.16 + i * 0.17, 0.62, { bev: 0.05, tint: 0.9 + i * 0.05 });
  b.box('slab', 0, 0, BZ - 5.4, 13, 0.62, 7.2); b.add('stone', new THREE.PlaneGeometry(22, 14), M(0, 6, BZ - 8.6), { tint: 0.5 });
  for (const k of [-1, 1]) { b.add('stone', new THREE.PlaneGeometry(9, 14), M(k * 6.4, 6, BZ - 5, -k * Math.PI / 2), { tint: 0.55 }); bookcase(b, s, M(k * 4.4, 0.6, BZ - 4.2, -k * 0.5), 2.6, 5.4, 90 + k); }
  hang(b, M(0, 7.6, BZ - 4.4), 2.6, 6.6, 1, { tint: 1.05, torn: 0.05 }); hang(b, M(-2.5, 7.2, BZ - 3.7, 0.22), 1.7, 5.4, 2, { tint: 0.75 }); hang(b, M(2.5, 7.4, BZ - 3.8, -0.2), 1.7, 5.9, 3, { tint: 0.75 });
  // 牆前垂掛的經卷
  for (const [x, w, h, k] of [[-14.7, 0.9, 2.6, 4], [-10.9, 0.8, 3.1, 5], [10.9, 0.9, 2.7, 6], [14.6, 0.8, 3.2, 7], [-2.95, 0.7, 2.5, 8], [2.95, 0.7, 2.2, 9]]) hang(b, M(x, 5.1, BZ + 1.35), w, h, k);
  for (const sd of [-1, 1]) for (const [z, w, h, k] of [[-6.6, 0.9, 2.9, 11], [1.2, 1, 2.6, 12], [5.2, 0.8, 3.1, 13]]) hang(b, M(sd * (SX - 1.15), 5, z, -sd * Math.PI / 2), w, h, k + sd);
  // 倒塌的書櫃：斜靠、趴倒、只剩骨架。趴倒的放在矮牆外、書朝上，不蓋住預警
  for (const [x, z, ry, rx, rz, y, w, h, m] of [[-12.6, 13.6, 1.75 + Math.PI, -1.4, 0, -0.1, 2.6, 3.6, 0.55], [12.2, 13.7, -1.7 + Math.PI, -1.38, 0, -0.1, 2.7, 3.7, 0.5], [-14.6, 1.0, 1.35, -0.42, 0.1, 0, 2.2, 3.4, 0.45], [14.7, 4.6, -1.5, -0.5, -0.12, 0, 2.2, 3.3, 0.5]]) bookcase(b, s, M(x, y, z, ry, rx, rz), w, h, 200 + x * 7 + z | 0, { miss: m });
  for (const [x, z, n, q] of [[-12.6, -9.2, 26, 1.9], [12.4, -9, 24, 1.8], [-13.2, 7.2, 22, 1.7], [12.6, 8.4, 24, 1.9], [-13.6, 3, 14, 1.3], [13.6, 1.6, 14, 1.4], [0, -11.4, 10, 2.4], [-7.4, -11.2, 12, 1.2], [7.6, -11.2, 12, 1.2]]) { spill(s, x, z, n, q, 260 + x * 5 + z | 0); spill(s, x, z, n >> 1, q * 0.5, 290 + x * 5 + z | 0, 0.13); }
  for (let i = 0; i < 40; i++) spill(s, (r() - 0.5) * 29, (r() - 0.5) * 21, 1, 0.5, 320 + i, -0.03);
  // 靠鏡頭側的矮牆與沉在水裡的書
  for (let x = -16.5; x < 16.5;) { const w = 0.7 + r() * 1.1; b.box('slab', x + w / 2, 0, 12.15 + r() * 0.1, w - 0.03, 0.34 + r() * r() * 0.5, 0.7, { tint: 0.7 + r() * 0.4, ry: (r() - 0.5) * 0.06 }); if (r() < 0.6) spill(s, x, 11.5, 4, 0.7, 380 + x * 9 | 0); x += w; }
  for (const [x, z, n, q] of [[-14.8, 5.6, 9, 1.6], [14.6, 9.8, 10, 1.8], [15, -5.6, 8, 1.4]]) rubble(s, x, z, n, q, 400 + x * 7 + z | 0);
  // 磷光菌：書櫃腳、牆縫，一叢叢的小點
  for (let i = 0; i < 26; i++) { const e = i % 3, sd = r() < 0.5 ? -1 : 1, x = e ? sd * (14.6 + r()) : (r() - 0.5) * 28, z = e ? (r() - 0.5) * 21 : -11.5 + r() * 0.4; for (let k = 0; k < 6; k++) { const q = 0.035 + r() * 0.055, h = 0.1 + r() * 0.34; s.add('spore', new THREE.SphereGeometry(1, 6, 4, 0, 6.3, 0, 1.7), M(x + (r() - 0.5) * 0.7, h, z + (r() - 0.5) * 0.6, 0, 0, 0, [q, q * 0.7, q]), { tint: 0.5 + r() * 0.6 }); s.add('bone', cyl(0.012, 0.016, h, 4), M(x + (r() - 0.5) * 0.6, h / 2, z + (r() - 0.5) * 0.5), { tint: 0.4 }); } }
  // 只留幾盞暖燭，讓冷色有對照
  const warm = []; for (const [x, z, n, y] of [[-11.2, -11.3, 4, 0], [11.4, -11.3, 4, 0], [-15, -10.6, 3, 0], [15, 7.4, 3, 0]]) candles(s, x, z, n, 460 + x * 5 + z | 0, warm, y);
  for (const f of warm) flames.push({ ...f, c: [1.9, 0.72, 0.18] });
}

/** 依房型擺在場中的東西（柱、火盆與 props 由共用的 layout／dress 處理） */
export function dress2(room, arena, b, s, flames, { candles, pq }) {
  drown(room, arena, b, s, flames, { book, bookcase, hang, candles });
  arena.pillars.forEach((p, i) => { spill(s, p.x, p.z, 8, p.r + 0.7, 600 + i); const h = p.z < 0 ? 2.9 : 1.2; for (let k = 0; k < 2; k++) { const g = new THREE.CylinderGeometry(p.r * 0.91, p.r * 0.93, 0.34, 20, 1, true, k * 2.2 + i, 4.4); pq.add('page', g, M(p.x, 0.85 + k * (h - 0.9) * 0.55, p.z, 0, 0.07 * (k ? 1 : -1), 0.06), { tint: 0.7 }); } });
  (arena.mounds || []).forEach((m, i) => mound(b, s, m.x, m.z, m.r || 1.8, 700 + i));
  for (const p of arena.props || []) if (p.kind === 'shelf') { spill(s, p.x, p.z, 7, 1.7, 740 + p.x * 3 + p.z | 0); b.add('slab', chamfer(2.7, 0.12, 1.3, 0.04), M(p.x, 0.04, p.z, p.a || 0), { tint: 0.8 }); }
}
