// 無面墓：磨亮的黑石地、字被鑿掉的碑、沒有臉的石像、撕碎的長幡、斜落的光柱。崩階的地板塊也在這裡畫。
import * as THREE from 'three';
import { rng, HOLES, PITS } from './stage-mats.js';
import { M, chamfer } from './stage-build.js';
import { NOISE } from './fx-batch.js';
import { faceless } from './stage-faceless.js';

const L = (o) => ({ moon: [0xc2bcd6, 1.15], hemi: [0x7d788c, 0.62], hearth: [0xa492e0, 0.5], back: [0xcabfff, 1.5], fire: 0xc4b4f4, fireK: 0.55, flame: [1.0, 0.82, 1.65], mist: [0.075, 0.062, 0.105], mistK: 0.8, floor: 0x9a94b0, gain: 0.2, mark: 0, wall: 0x7d7690, slab: [0xaba6ba, 0.62], coal: [0.32, 0.2, 0.72], wet: 0, ember: [1.5, 1.3, 2.1], pit: 1, crack: [0.75, 0.62, 1.4], ...o });
// crack：靠牆地縫裡的光。鏡廊銀白、崩階艷紫、棺列青灰、懸鐘玫紅、守燈暖、斷谷藍紫、無名王深紫
export const LOOK3 = {
  hall: L({}),
  mirror: L({ moon: [0xd0daf4, 1.25], hemi: [0x7c86a0, 0.62], hearth: [0xa8bcec, 0.5], back: [0xdce8ff, 1.75], fire: 0xc8d8ff, flame: [0.85, 1.0, 1.6], wall: 0x7a849c, coal: [0.3, 0.4, 0.8], crack: [0.55, 0.72, 1.25] }),
  crumble: L({ moon: [0xb8a0e0, 1.05], hearth: [0x9a5ae0, 0.8], back: [0xd0a4ff, 1.6], fire: 0xb880ff, flame: [1.1, 0.55, 1.8], mist: [0.08, 0.04, 0.13], mistK: 0.5, crack: [0.95, 0.30, 1.5] }),
  boss3: L({ moon: [0xb4a4ec, 1.0], hearth: [0xa884ff, 0.8], back: [0xd0bcff, 1.85], fire: 0xb498ff, fireK: 0.5, flame: [0.95, 0.65, 1.75], crack: [0.85, 0.50, 1.7] }),
  bells: L({ moon: [0xd8bcc8, 1.1], hearth: [0xe08ca0, 0.65], back: [0xffd0d8, 1.45], fire: 0xffb0b0, flame: [1.5, 0.72, 0.85], mist: [0.10, 0.055, 0.08], wall: 0x907684, coal: [0.9, 0.2, 0.2], crack: [1.2, 0.42, 0.62] }),
  hold: L({ moon: [0x8f86b4, 0.55], hemi: [0x6a5e6c, 0.45], hearth: [0xd89858, 0.3], back: [0xffdcb8, 0.8], fireK: 0.4, mistK: 0.6, crack: [1.1, 0.55, 0.25] }),
  crypt: L({ moon: [0xb4c0c4, 1.0], hemi: [0x74808a, 0.62], hearth: [0x88a8b0, 0.45], back: [0xc8e0e4, 1.4], fire: 0xb8dce0, fireK: 0.4, flame: [0.65, 1.1, 1.2], mist: [0.05, 0.075, 0.085], wall: 0x74828a, coal: [0.15, 0.5, 0.55], crack: [0.35, 0.95, 1.0] }),
  pit: L({ moon: [0x9ca4ec, 1.35], hearth: [0x6068d8, 0.45], back: [0xb0b8ff, 1.7], fire: 0x9ca8ff, flame: [0.6, 0.7, 1.8], mist: [0.045, 0.05, 0.13], crack: [0.42, 0.50, 1.6] }),
};
// 六道從高處裂縫斜落的光：落點 x,z、寬、深、轉角、亮度
const SHAFTS = [[-9.2, -5.4, 1.5, 2.6, 0.25, 1], [8.6, -6.2, 1.2, 2.2, -0.2, 0.9], [-3.4, 3.4, 1.0, 1.9, 0.4, 0.55], [11.6, 4.4, 1.5, 2.4, 0.1, 0.8], [-12.4, 6.6, 1.1, 2.0, -0.3, 0.7], [3.2, -9.4, 1.1, 1.6, 0.15, 0.8]];
export const TNX = 6, TNZ = 4, TW = 5, TH = 5.5;

const cyl = (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s);
const ball = (a, b) => new THREE.SphereGeometry(1, a, b);

// 沒有臉的石像：長袍、垂袖、雙手扶劍、兜帽裡一片磨平的橢圓
function figure(b, T, k, seed, { sword = true, broken = false } = {}) {
  const r = rng(seed), at = (...a) => T.clone().multiply(M(...a)), t = 1.5 + r() * 0.4;
  const pr = [[0.62, 0], [0.6, 0.1], [0.5, 0.6], [0.42, 1.2], [0.37, 1.7], [0.42, 2.1], [0.44, 2.35], [0.3, 2.56], [0.12, 2.64]].map((v) => new THREE.Vector2(...v)), g = new THREE.LatheGeometry(pr, 22), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), f = 1 + Math.sin(a * 9 + seed + y) * 0.075 * Math.max(0.15, 1 - y / 2.3) + Math.sin(a * 4 + y * 2.2) * 0.04; p.setXYZ(i, x * f * 1.12, y, z * f * 0.82); }
  g.computeVertexNormals(); b.add('marble', g, at(0, 0, 0), { tint: t, uv: 5 });
  for (const s of [-1, 1]) { // 肩、垂袖
    b.add('marble', ball(9, 7), at(s * 0.34, 2.2, -0.01, 0, 0, s * -0.35, [0.3, 0.2, 0.25]), { tint: t * 1.1 });
    b.add('marble', cyl(0.12, 0.2, 0.86, 9), at(s * 0.47, 1.86, 0.1, 0, -0.34, s * 0.1), { tint: t }); b.add('marble', cyl(0.16, 0.24, 0.6, 9), at(s * 0.27, 1.42, 0.4, 0, -1.05, s * -0.55), { tint: t * 0.95 });
  }
  if (!broken) { // 兜帽往前罩，裡面磨平
    b.add('marble', ball(14, 10), at(0, 2.86, -0.03, 0, 0.18, 0, [0.27, 0.34, 0.3]), { tint: t });
    b.add('marble', ball(14, 10), at(0, 2.83, 0.1, 0, 0.1, 0, [0.2, 0.265, 0.235]), { tint: t * 1.9, uv: 14 });
  } else b.add('marble', chamfer(0.24, 0.2, 0.22, 0.05), at(0.02, 2.68, 0, 0.4, 0.2, 0.2), { tint: t, jitter: 0.08 });
  if (sword) { b.add('marble', chamfer(0.09, 1.5, 0.045, 0.02), at(0, 0.78, 0.66), { tint: t * 1.2 }); b.add('marble', chamfer(0.46, 0.07, 0.08, 0.02), at(0, 1.5, 0.66), { tint: t * 1.2 }); b.add('marble', chamfer(0.26, 0.14, 0.18, 0.05), at(0, 1.62, 0.64), { tint: t * 1.1 }); }
  b.add('marble', chamfer(1.5, 0.34, 1.3, 0.06), at(0, -0.17, 0.05), { tint: t * 0.7 });
}
// 碑：正面一格一格的字全被鑿掉，只剩坑；有幾塊裂開
function stele(b, s, x, z, ry, w, h, seed, lean = 0) {
  const r = rng(seed), T = M(x, 0, z, ry, lean, (r() - 0.5) * 0.06), at = (...a) => T.clone().multiply(M(...a));
  b.add('marble', chamfer(w + 0.3, 0.26, 0.62, 0.05), at(0, 0.13, 0), { tint: 0.9 });
  b.add('marble', chamfer(w, h, 0.3, 0.06), at(0, h / 2 + 0.2, 0), { tint: 1.25 + r() * 0.3, uv: 7 }); b.add('marble', chamfer(w * 0.72, 0.24, 0.3, 0.08), at(0, h + 0.28, 0), { tint: 1.3 });
  const nx = Math.max(2, Math.round(w / 0.34)), ny = Math.floor((h - 0.5) / 0.36);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { if (r() < 0.12) continue; const px = (i - (nx - 1) / 2) * 0.31, py = 0.55 + j * 0.36; for (let k = 0; k < 2; k++) s.add('marble', new THREE.BoxGeometry(0.17 + r() * 0.1, 0.05 + r() * 0.05, 0.03), at(px + (r() - 0.5) * 0.05, py + (k - 0.5) * 0.12, 0.155, 0, 0, (r() - 0.5) * 1.5), { tint: k ? 0.12 : 2.6 }); }
}
// 撕碎的長幡：好幾條長短不一的布從同一根橫桿垂下
function banner(b, T, w, h, seed, dark = 1) {
  const r = rng(seed), n = Math.max(2, Math.round(w / 0.42)); b.add('iron', cyl(0.045, 0.045, w + 0.4, 6), T.clone().multiply(M(0, 0, 0, 0, 0, Math.PI / 2)), { tint: 1.1 });
  for (let i = 0; i < n; i++) {
    const L2 = h * (0.45 + r() * 0.55), sw = w / n, g = new THREE.PlaneGeometry(sw * 0.96, L2, 2, 9), p = g.attributes.position, ph = r() * 6, skew = (r() - 0.5) * 0.35;
    for (let j = 0; j < p.count; j++) { const v = 0.5 - p.getY(j) / L2; p.setZ(j, Math.sin(v * 5 + ph) * 0.12 * v + Math.sin(p.getX(j) * 6 + ph) * 0.03); p.setX(j, p.getX(j) * (1 - v * v * (0.35 + r() * 0.3)) + skew * v * v + Math.sin(v * 9 + ph) * 0.03 * v); if (v > 0.98) p.setY(j, p.getY(j) + r() * 0.5); }
    g.computeVertexNormals(); b.add('cloth', g, T.clone().multiply(M((i - (n - 1) / 2) * sw, -L2 / 2, 0)), { color: r() < 0.3 ? 0xb0a8c4 : 0x5a4a80, tint: (0.9 + r() * 0.6) * dark });
  }
}

export function shell3(b, s, flames, { wall, buttress, rubble, candles, portals }) {
  const BZ = -12.6, SX = 16.6, r = rng(33);
  wall(b, 36, 6.6, 1.1, [[0, 3.3, 2.7, 5, true], [-9.6, 1.2, 2.3], [9.6, 1.2, 2.3], [-13.6, 1.2, 2.3], [13.6, 1.2, 2.3]], M(0, 0, BZ), 23);
  for (const k of [-1, 1]) wall(b, 30, 6.2, 1.1, [[-8.4, 1.25, 2.3], [-3.2, 1.25, 2.3], [3.2, 1.25, 2.3], [8.4, 1.25, 2.3]], M(k * SX, 0, 1.5, -k * Math.PI / 2), 24 + k);
  portals(b, false);
  for (const x of [-7.6, 7.6, -11.6, 11.6, -15.8, 15.8]) buttress(b, x, BZ + 0.4, 0, 6, 210 + x * 3 | 0);
  // 壁龕裡一排無臉像；兩個缺了頭
  for (const [i, x] of [-13.6, -9.6, 9.6, 13.6].entries()) figure(b, M(x, 0.3, BZ - 0.75, 0, 0, 0, 1.08), 1, 30 + i, { broken: i === 1 });
  for (const k of [-1, 1]) for (const [i, z] of [-6.9, -1.7, 4.7, 9.9].entries()) figure(b, M(k * (SX + 0.75), 0.3, z, -k * Math.PI / 2, 0, 0, 1.08), 1, 40 + i + k, { broken: i === 2 && k > 0 });
  // 後殿正中：頂天的一尊，臉磨得發亮
  for (let i = 0; i < 4; i++) b.box('slab', 0, 0, BZ - 0.3 - i * 0.55, 6.5, 0.16 + i * 0.17, 0.62, { bev: 0.05, tint: 0.9 + i * 0.05 });
  b.box('slab', 0, 0, BZ - 5.4, 13, 0.62, 7.2); b.add('stone', new THREE.PlaneGeometry(22, 14), M(0, 6, BZ - 8.6), { tint: 0.5 });
  for (const k of [-1, 1]) b.add('stone', new THREE.PlaneGeometry(9, 14), M(k * 6.4, 6, BZ - 5, -k * Math.PI / 2), { tint: 0.5 });
  figure(b, M(0, 0.9, BZ - 4.4, 0, 0, 0, 2.05), 2, 60); for (const k of [-1, 1]) { stele(b, s, k * 3.4, BZ - 3.3, -k * 0.35, 1.5, 4.2, 62 + k); banner(b, M(k * 2.2, 7.4, BZ - 2.6, k * 0.1), 1.3, 3.4, 64 + k); }
  // 沿牆一塊塊碑，有的歪、有的倒
  for (const [x, z, ry, w, h, l] of [[-14.7, -9.4, 0.8, 1.2, 2.5, -0.06], [-14.9, -4.4, 1.5, 1.3, 2.9, 0], [-14.8, 1.4, 1.62, 1.1, 2.3, -0.12], [-14.6, 7.4, 1.9, 1.3, 2.6, 0], [14.7, -9.3, -0.8, 1.3, 2.7, 0], [14.9, -4.2, -1.55, 1.1, 2.4, -0.1], [14.9, 1.6, -1.6, 1.4, 3, 0], [14.6, 7.6, -1.9, 1.1, 2.3, -0.05], [-7.6, -11.4, 0, 1.0, 2.2, -0.05], [7.6, -11.4, 0, 1.0, 2.4, 0]]) stele(b, s, x, z, ry, w, h, 300 + x * 9 + z | 0, l);
  for (const [i, x] of [-2.35, 2.35, -9.0, 9.0].entries()) figure(b, M(x, 0.25, -11.75, 0, 0, 0, 1.22), 1, 80 + i, { broken: i === 3 }); // 牆前一整排站著的
  for (const k of [-1, 1]) for (const [i, z] of [-6.8, -1.4, 4.6].entries()) figure(b, M(k * 15.6, 0.25, z, -k * Math.PI / 2, 0, 0, 1.2), 1, 90 + i + k * 3, { broken: i === 1 && k < 0 });
  for (const [x, z, a, w, h] of [[-13.2, 9.9, 0.6, 1.2, 2.4], [13.0, 9.8, -0.5, 1.1, 2.2], [-12.8, -10.4, 2.2, 1, 2]]) b.add('slab', chamfer(w, 0.28, h, 0.07), M(x, 0.16, z, a, 0.05, 0.04), { tint: 1.3 });
  // 倒在地上的石像頭：一顆磨平的蛋
  for (const [x, z, q] of [[-12.0, 8.4, 0.5], [13.7, -7.0, 0.42], [12.2, 10.4, 0.36]]) { b.add('marble', ball(14, 10), M(x, q * 0.7, z, 1, 0.9, 0.3, [q * 0.85, q * 1.1, q]), { tint: 1.7, uv: 9 }); }
  // 長幡：貼牆的、從高處垂到半空的
  for (const [x, w, h] of [[-11.6, 1.3, 4], [-7.6, 1.0, 3.2], [7.6, 1.1, 3.6], [11.6, 1.4, 4.2], [-15.6, 0.9, 3], [15.6, 0.9, 3.4], [-3.3, 0.8, 2.4], [3.3, 0.8, 2.8]]) banner(b, M(x, 4.5, BZ + 1.05), w, h, 400 + x * 10 | 0);
  for (const k of [-1, 1]) for (const [z, w, h] of [[-9.6, 1.2, 3.6], [-4.3, 1.5, 4.1], [1.5, 1.3, 3.4], [7.3, 1.5, 4.0], [11.4, 1.0, 3.2]]) banner(b, M(k * (SX - 0.9), 4.6, z, -k * Math.PI / 2), w, h, 430 + z * 5 + k | 0);
  // 掉在地上的碎布與碎石
  for (let i = 0; i < 26; i++) { const e = r() < 0.6, x = e ? (r() < 0.5 ? -1 : 1) * (12.6 + r() * 2.4) : (r() - 0.5) * 28, z = e ? (r() - 0.5) * 21 : (r() < 0.5 ? -10.4 : 10.6), g = new THREE.PlaneGeometry(0.3 + r() * 0.3, 0.8 + r() * 0.9, 2, 5).rotateX(-Math.PI / 2), p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setY(j, 0.03 + Math.abs(Math.sin(p.getZ(j) * 5 + i)) * 0.07); g.computeVertexNormals(); s.add('cloth', g, M(x, 0, z, r() * 6), { color: r() < 0.3 ? 0x7c758e : 0x3b3150, tint: 0.8 }); }
  for (const [x, z, n, q] of [[-13.4, -10.2, 16, 1.7], [13.4, -9.8, 16, 1.7], [-14.6, 10.2, 14, 1.5], [14.4, 9.6, 16, 1.7], [15, -1.4, 9, 1.1], [-15, 4.4, 9, 1.1]]) rubble(s, x, z, n, q, 500 + x * 7 + z | 0);
  for (let x = -16.5; x < 16.5;) { const w = 0.8 + r() * 1.2; b.box('slab', x + w / 2, 0, 12.15 + r() * 0.1, w - 0.03, 0.3 + r() * r() * 0.5, 0.7, { tint: 0.7 + r() * 0.3, ry: (r() - 0.5) * 0.05 }); x += w; }
  for (const [x, z, n] of [[-7.4, -10.9, 4], [7.4, -10.9, 4], [-14.2, -7.2, 4], [14.2, 4.4, 4], [-14, 5.4, 3]]) candles(s, x, z, n, 560 + x * 5 + z | 0, flames);
}
/** 場中：柱腳邊的碎字 */
export function dress3(room, arena, b, s, flames, { rubble, candles, pq }) { faceless(room, arena, b, s, flames, { figure, stele, candles }); arena.pillars.forEach((p, i) => { rubble(s, p.x, p.z, 7, p.r + 0.8, 620 + i, 0.05, 0.16); if (p.z < 0) banner(pq, M(p.x, 3.4, p.z + p.r + 0.12), 0.9, 2.2, 640 + i); }); }

const FLOOR = `
uniform vec3 uCrk; uniform float uT, uDim, uMid, uLow; uniform vec4 uSh[6], uLp3[5]; uniform vec3 uLc3[5];
varying vec3 vFw; varying vec2 vTile;${NOISE}
// 離最近兩個格心的距離差：接近 0 就是裂縫，邊直、會分岔
float cell(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float d = length(g + vec2(h21(i + g), h21(i + g + 17.0)) - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
// 真的鏡面算法只用在光源上：視線在地面反射後離光多近，就多亮；再順著視線拉長，像磨過的石頭
vec3 polish(vec3 w, vec3 V, vec2 g, float gloss){ vec3 R = reflect(-V, normalize(vec3(g.x, 1.0, g.y))), c = vec3(0.0); for (int i = 0; i < 5; i++) { vec3 l = uLp3[i].xyz - w; float t = max(0.0, dot(l, R)); vec3 d = l - R * t; d.y *= 0.42; float q = dot(d, d); c += uLc3[i] * (exp(-q * 2.6) * 0.75 + 0.10 * exp(-q * 0.35)) * step(0.02, t); } return c * gloss; }
float shaft(vec2 p){ float s = 0.0; for (int i = 0; i < 6; i++) { vec2 d = p - uSh[i].xy; float a = uSh[i].w; d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d; vec2 h = vec2(fract(uSh[i].z) * 10.0, floor(uSh[i].z) * 0.1); vec2 e = smoothstep(h + 0.35, h - 0.45, abs(d + (vn(p * 2.0) - 0.5) * 0.3)); s += e.x * e.y * (0.55 + 0.6 * vn(vec2(d.x * 3.5, d.y * 0.4 + float(i)))); } return s; }`;

export function createTomb3(scene, mats, T, stageLights, envMap) {
  const u = { uT: { value: 0 }, uDim: { value: 1 }, uMid: { value: 0 }, uLow: { value: 0 }, uCrk: { value: new THREE.Color(0.75, 0.62, 1.4) }, uSh: { value: SHAFTS.map(([x, z, w, d, a]) => new THREE.Vector4(x, z, Math.round(d * 10) + w / 10, a)) }, uLp3: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uLc3: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) }, uGrime3: { value: T.grime }, uPit3: { value: PITS } };
  const make = (tile) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0, envMap, envMapIntensity: 0.22, defines: tile ? { TILE: 1, STANDARD: '' } : { STANDARD: '' } });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFw; varying vec2 vTile;\n#ifdef TILE\nattribute vec2 aTile;\n#endif').replace('#include <project_vertex>', `#include <project_vertex>
vec4 fw = vec4(transformed, 1.0); vTile = vec2(0.0);
#ifdef TILE
fw = instanceMatrix * fw; vTile = aTile;
#endif
vFw = (modelMatrix * fw).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrime3; uniform vec4 uPit3[4];' + FLOOR)
        .replace('#include <map_fragment>', `vec2 fp = vFw.xz; vec2 tc = (fp + vec2(15.0, 11.0)) / vec2(2.5, 2.75), tf = abs(fract(tc) - 0.5); vec2 sd2 = (0.5 - tf) * vec2(2.5, 2.75); float seam = smoothstep(0.035, 0.012, min(sd2.x, sd2.y)); float bev = smoothstep(0.10, 0.03, min(sd2.x, sd2.y));
float gr = fbm(fp * 0.42), g2 = texture2D(uGrime3, fp.yx * 0.03).g, id = h21(floor(tc) + 3.0);
#ifdef TILE
if (vFw.y < -0.04 && abs(dot(vNormal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) < 0.6) { seam = bev = 0.0; }
#else
for (int i = 0; i < 4; i++) if (fp.x > uPit3[i].x && fp.x < uPit3[i].z && fp.y > uPit3[i].y && fp.y < uPit3[i].w) discard;
if (uLow > 0.5 && abs(fp.x) < 15.0 && abs(fp.y) < 11.0) discard;
#endif
float vein = smoothstep(0.018, 0.0, abs(fbm(fp * 0.55 + 3.0) - 0.5)) * smoothstep(0.4, 0.7, vn(fp * 0.7)); float worn = smoothstep(0.46, 0.74, gr + (g2 - 0.4) * 0.12);
diffuseColor.rgb = (vec3(0.0125, 0.0115, 0.0155) * (0.55 + 0.9 * id) + vec3(0.017, 0.0155, 0.020) * worn + vec3(0.10, 0.092, 0.125) * vein * 0.5) * (1.0 - seam * 0.85);
float sf = shaft(fp); vec2 ed = smoothstep(vec2(15.0, 11.5), vec2(24.0, 18.0), abs(fp)); float ek = (1.0 - ed.x) * (1.0 - ed.y); diffuseColor.rgb *= ek;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.16 + worn * 0.4 + seam * 0.5, 0.05, 1.0);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.05;') // 點光的亮斑會蓋掉人影，倒影改用下面自己算的
        .replace('#include <emissivemap_fragment>', `vec3 fV = normalize(cameraPosition - vFw); float gl = (1.0 - worn * 0.7) * (1.0 - seam) * ek;
vec2 fg = (vec2(vn(fp * 1.6), vn(fp * 1.6 + 9.0)) - 0.5) * 0.035 + (vec2(g2, gr) - 0.35) * 0.022;
totalEmissiveRadiance += (polish(vFw, fV, fg, gl) + vec3(0.15, 0.137, 0.195) * sf * (0.55 + 0.45 * worn + 0.5 * bev)) * uDim + vec3(0.022, 0.020, 0.031) * bev * (1.0 - seam) * ek * uDim;
#ifndef TILE
{ // 靠牆的黑石裂開，縫底透光，慢慢明滅；中間不裂，不跟預警搶
  float eg = max(smoothstep(10.5, 14.5, abs(fp.x)), smoothstep(7.5, 10.5, abs(fp.y))); if (eg > 0.01) { vec2 wq = fp * 0.42 + (vec2(vn(fp * 2.2), vn(fp * 2.2 + 7.0)) - 0.5) * 0.22; float n1 = cell(wq), n2 = cell(wq * 2.7 + 4.0), on = smoothstep(0.3, 0.75, eg + (vn(fp * 0.5 + 2.0) - 0.5) * 0.9);
  float ck = max(smoothstep(0.050, 0.012, n1), smoothstep(0.045, 0.01, n2) * 0.35 * smoothstep(0.3, 0.05, n1)) * on, halo = smoothstep(0.30, 0.0, n1) * on; diffuseColor.rgb *= 1.0 - ck * 0.9; totalEmissiveRadiance += uCrk * (ck * 0.42 + halo * halo * 0.05) * (0.65 + 0.35 * sin(uT * 0.9 + fp.x * 0.7 + fp.y)) * ek * uDim; } }
#endif
if (uMid > 0.01) { float mx = abs(fp.x), w = 0.02 + 0.012 * sin(uT * 3.0 + fp.y * 2.0); totalEmissiveRadiance += vec3(1.1, 1.02, 1.5) * uMid * uDim * step(abs(fp.y), 11.2) * (smoothstep(w + 0.05, w, mx) * 1.7 + exp(-mx * 3.2) * 0.22 * (0.7 + 0.5 * vn(vec2(fp.y * 1.2 - uT * 0.6, mx * 3.0))) + exp(-mx * 0.8) * 0.035); }
#ifdef TILE
if (vTile.x > 0.001) { // 裂開：從中心往外長、縫裡透紅光，快塌時整塊邊框亮起
  vec2 c0 = floor((fp + vec2(15.0, 11.0)) / vec2(5.0, 5.5)) * vec2(5.0, 5.5) + vec2(2.5, 2.75) - vec2(15.0, 11.0), q = fp - c0; float k = vTile.x, rr0 = length(q / vec2(2.5, 2.75));
  vec2 wq = q * 0.9 + (vec2(vn(q * 1.3 + c0), vn(q * 1.3 + c0 + 7.0)) - 0.5) * 1.6; float n1 = abs(vn(wq * 1.15 + c0 * 3.0) - 0.5), n2 = abs(vn(wq * 2.7 + c0) - 0.5), on = smoothstep(k * 1.7, k * 1.7 - 0.35, rr0);
  float ck = max(smoothstep(0.022 + 0.035 * k, 0.004, n1), smoothstep(0.022 * k + 0.006, 0.0, n2) * 0.6 * step(0.3, k)) * on; float be = min(2.5 - abs(q.x), 2.75 - abs(q.y)), pu = 0.72 + 0.28 * sin(uT * (8.0 + 16.0 * k));
  float fr = smoothstep(0.17, 0.10, be) * smoothstep(0.0, 0.05, be) * 1.5 + smoothstep(0.75, 0.0, be) * 0.28; diffuseColor.rgb *= 1.0 - ck * 0.9;
  totalEmissiveRadiance += vTile.y * (vec3(1.45, 0.13, 0.045) * (ck * (0.45 + k) + fr * pu) + vec3(0.17, 0.010, 0.005) * (0.35 + 0.9 * k) * pu); }
#endif`);
    };
    m.customProgramCacheKey = () => 'nt-black' + (tile ? 1 : 0); return m;
  };
  const fm = make(false), tm = make(true), pg = new THREE.PlaneGeometry(64, 52).rotateX(-Math.PI / 2), uv = pg.attributes.uv, pp = pg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / 12, pp.getZ(i) / 12);
  const floor = new THREE.Mesh(pg, fm); floor.receiveShadow = true; floor.renderOrder = -10; floor.visible = false; scene.add(floor);
  // ── 崩階：24 塊板
  const tg = chamfer(TW - 0.03, 0.62, TH - 0.03, 0.05).clone(), ta = new Float32Array(TNX * TNZ * 2), tp = tg.attributes.position, tu = new Float32Array(tp.count * 2); for (let i = 0; i < tp.count; i++) { tu[i * 2] = tp.getX(i) / 6; tu[i * 2 + 1] = (tp.getZ(i) + tp.getY(i)) / 6; } tg.setAttribute('uv', new THREE.BufferAttribute(tu, 2));
  const aT = new THREE.InstancedBufferAttribute(ta, 2).setUsage(THREE.DynamicDrawUsage); tg.setAttribute('aTile', aT);
  const tiles = new THREE.InstancedMesh(tg, tm, TNX * TNZ); tiles.frustumCulled = false; tiles.receiveShadow = true; tiles.renderOrder = -10; tiles.visible = false; scene.add(tiles);
  // 洞底：一片慢慢轉的灰紫霧
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(34, 26).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float uT, uDim; varying vec2 vP;${NOISE}
void main(){ float n = fbm(vP * 0.32 + vec2(uT * 0.05, uT * 0.03)), m = fbm(vP * 0.8 - vec2(0.0, uT * 0.08) + n * 2.0); vec3 c = vec3(0.004, 0.003, 0.007) + vec3(0.030, 0.020, 0.062) + vec3(0.36, 0.25, 0.66) * smoothstep(0.42, 0.85, n * 0.6 + m * 0.55); gl_FragColor = vec4(c * (0.3 + 0.7 * uDim), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); abyss.position.y = -5.5; abyss.renderOrder = -11; abyss.visible = false; scene.add(abyss);
  // ── 光柱：每道兩片交叉的板，頂端亮、底部散
  const sp = [], su = []; SHAFTS.forEach(([x, z, w, d, a, k], i) => { for (const [wx, wz] of [[Math.cos(a) * w, -Math.sin(a) * w], [Math.sin(a) * d * 0.5, Math.cos(a) * d * 0.5]]) { const top = [x + 4.6, 11, z - 5.4], q = [[x - wx, 0.02, z - wz], [x + wx, 0.02, z + wz], [top[0] - wx * 0.5, top[1], top[2] - wz * 0.5], [top[0] + wx * 0.5, top[1], top[2] + wz * 0.5]]; for (const j of [0, 1, 2, 2, 1, 3]) { sp.push(...q[j]); su.push(j % 2, j > 1 ? 1 : 0, i, k); } } });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('aS', new THREE.Float32BufferAttribute(su, 4));
  const beams = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'attribute vec4 aS; varying vec4 vS; void main(){ vS = aS; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float uT, uDim; varying vec4 vS;${NOISE}
void main(){ float x = abs(vS.x * 2.0 - 1.0), e = (1.0 - x) * (1.0 - x * 0.6); float n = vn(vec2(vS.x * 7.0 + vS.z * 5.0, uT * 0.07)) * 0.75 + 0.35 * vn(vec2(vS.x * 19.0, vS.z)); float a = e * n * smoothstep(0.0, 0.10, vS.y) * mix(0.75, 1.1, vS.y) * (0.85 + 0.15 * sin(uT * 0.4 + vS.z * 2.0)); gl_FragColor = vec4(vec3(0.20, 0.175, 0.30) * a * vS.w * uDim, 0.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.a = 0.0; }` })); beams.frustumCulled = false; beams.renderOrder = 9; beams.visible = false; scene.add(beams);
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(), by = new Array(TNX * TNZ);
  return {
    u, floor, tiles, get on() { return floor.visible; },
    update(g, t, on, room, dim, hero) {
      floor.visible = beams.visible = on; const cr = on && room === 'crumble'; tiles.visible = abyss.visible = cr; if (!cr) HOLES.fill(0); if (!on) return;
      u.uT.value = t % 1000; u.uDim.value = dim; u.uLow.value = cr ? 1 : 0; u.uMid.value += ((g.mirror ? 1 : 0) - u.uMid.value) * 0.2;
      stageLights.forEach((l, i) => { u.uLp3.value[i].set(l.position.x, i ? l.position.y * 0.7 : 1.5, l.position.z, 1); c.copy(l.color).multiplyScalar(l.visible === false ? 0 : i ? Math.min(1.6, l.intensity / 26) : 0.03); if (!i) u.uLp3.value[0].set(hero.x, 1.1, hero.z, 1); u.uLc3.value[i].set(c.r, c.g, c.b); });
      if (!cr) return;
      by.fill(null); for (const k of g.tiles || []) { const i = Math.round((k.x0 + 15) / TW) + TNX * Math.round((k.z0 + 11) / TH); by[i] = k; }
      for (let i = 0; i < by.length; i++) {
        const k = by[i], cx = -15 + (i % TNX + 0.5) * TW, cz = -11 + (Math.floor(i / TNX) + 0.5) * TH; let y = -0.31, rx = 0, rz = 0, x = cx, crk = 0, hot = 0; HOLES[i] = 0;
        if (k?.state === 'crack') { const f = Math.min(1, k.t / (k.dur || 1.4)); crk = 0.12 + 0.88 * f; hot = 1; const j = f * f * 0.05; x += Math.sin(t * 61 + i) * j; y += Math.sin(t * 53 + i * 2) * j * 0.8 - f * f * 0.12; }
        else if (k?.state === 'down') { const f = k.t; HOLES[i] = 1; y -= 0.12 + 13 * f * f; rx = Math.sin(i * 7) * f * 0.7; rz = Math.cos(i * 5) * f * 0.6; crk = 1; hot = Math.max(0, 1 - f * 2.2); }
        else if (k?.state === 'rise') { const f = Math.min(1, k.t / (k.dur || 0.8)), o = 1 - (1 - f) ** 3; HOLES[i] = f < 0.92 ? 1 : 0; y -= 4.6 * (1 - o); }
        tiles.setMatrixAt(i, mt.compose(v.set(x, y, cz), q.setFromEuler(e.set(rx, 0, rz)), one)); ta[i * 2] = crk; ta[i * 2 + 1] = hot;
      }
      tiles.instanceMatrix.needsUpdate = true; aT.needsUpdate = true;
    },
  };
}
