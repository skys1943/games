// 墓園地圖：1 公尺一格。0 不能走、1 可走、2 主要道路（不放障礙）。
export function makeMap(r, level) {
  const rooms = [], ri = (a, b) => a + (r() * (b - a + 1) | 0);
  const hit = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && Math.abs(a.z - b.z) < (a.h + b.h) / 2 + 4;
  const links = []; let cur = { x: 0, z: 0, w: 14, h: 14, kind: 'start' }; rooms.push(cur);
  const add = (from, kind) => {
    for (let n = 0; n < 40; n++) {
      const big = kind === 'boss', w = big ? 22 : ri(14, 19), h = big ? 20 : ri(13, 18), d = [[1, 0], [0, -1], [0, 1], [-1, 0]][kind === 'side' ? r() * 4 | 0 : r() * 3 | 0];
      const o = { x: from.x + d[0] * (Math.ceil((from.w + w) / 2) + ri(6, 9)) + (d[0] ? 0 : ri(-3, 3)), z: from.z + d[1] * (Math.ceil((from.h + h) / 2) + ri(6, 9)) + (d[1] ? 0 : ri(-3, 3)), w, h, kind };
      if (rooms.every(q => !hit(q, o))) { rooms.push(o); links.push([from, o]); return o; }
    }
    return null;
  };
  for (let i = 0; i < 7; i++) cur = add(cur, 'room') ?? cur;
  let boss = add(cur, 'boss');
  if (!boss) return makeMap(r, level); // 卷成一團放不下頭目間，整張重來
  const main = rooms.filter(q => q.kind === 'room');
  for (let i = 0; i < 2; i++) add(main[r() * main.length | 0], 'side');
  const M = 9, x0 = Math.min(...rooms.map(q => q.x - (q.w >> 1))) - M, z0 = Math.min(...rooms.map(q => q.z - (q.h >> 1))) - M;
  for (const q of rooms) { q.x -= x0; q.z -= z0; }
  const W = Math.max(...rooms.map(q => q.x + (q.w >> 1))) + M + 1, H = Math.max(...rooms.map(q => q.z + (q.h >> 1))) + M + 1, g = new Uint8Array(W * H), props = [];
  const fill = (ax, az, bx, bz, v) => { for (let z = Math.min(az, bz); z <= Math.max(az, bz); z++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) if (g[z * W + x] < v) g[z * W + x] = v; };
  for (const q of rooms) fill(q.x - (q.w >> 1), q.z - (q.h >> 1), q.x + (q.w >> 1), q.z + (q.h >> 1), 1);
  for (const [a, b] of links) {
    if (Math.abs(a.x - b.x) > Math.abs(a.z - b.z)) { fill(a.x, a.z - 2, b.x, a.z + 2, 2); fill(b.x - 2, a.z, b.x + 2, b.z, 2); }
    else { fill(a.x - 2, a.z, a.x + 2, b.z, 2); fill(a.x, b.z - 2, b.x, b.z + 2, 2); }
  }
  // 房內障礙：墓碑成排，不擋道路與房間中心
  const free = (x, z, rw, rh) => { for (let j = z - rh; j <= z + rh; j++) for (let i = x - rw; i <= x + rw; i++) if (g[j * W + i] !== 1) return false; return true; };
  const put = (type, x, z, rw, rh, rot = 0, s = 1) => { if (!free(x, z, rw + 1, rh + 1)) return false; for (let j = z - rh; j <= z + rh; j++) for (let i = x - rw; i <= x + rw; i++) g[j * W + i] = 0; props.push({ type, x: x + 0.5, z: z + 0.5, rot, s }); return true; };
  for (const q of rooms) {
    if (q.kind === 'start') { props.push({ type: 'lantern_standing', x: q.x + 3.5, z: q.z - 2, rot: 0, s: 1.2 }); continue; }
    fill(q.x - 3, q.z - 3, q.x + 3, q.z + 3, 2);
    const L = q.x - (q.w >> 1), R = q.x + (q.w >> 1), Tt = q.z - (q.h >> 1), B = q.z + (q.h >> 1);
    if (q.kind !== 'boss' && r() < 0.45) put('crypt', r() < 0.5 ? L + 5 : R - 5, Tt + 5, 2, 3, 0, 0.72);
    for (let n = 0; n < 2; n++) put('post_lantern', r() < 0.5 ? L + 2 : R - 2, ri(Tt + 2, B - 2), 0, 0, r() * 6.28, 1);
    for (let z = Tt + 3; z < B - 1; z += 4) for (let x = L + 3; x < R - 1; x += 4) if (r() < (q.kind === 'boss' ? 0.18 : 0.42)) put(['grave_A', 'grave_B', 'grave_A_destroyed', 'gravestone', 'shrine_candles', 'pillar'][Math.min(5, r() * 6.4 | 0)], x, z, 0, 0, (r() - 0.5) * 0.3, 0.95);
  }
  return { W, H, g, rooms, props, level };
}
export const walk = (m, x, z) => x >= 0 && z >= 0 && x < m.W && z < m.H && m.g[(z | 0) * m.W + (x | 0)] > 0;
export const fits = (m, x, z, r) => walk(m, x - r, z - r) && walk(m, x + r, z - r) && walk(m, x - r, z + r) && walk(m, x + r, z + r);
export function slide(m, e, dx, dz, r) {
  r = Math.min(r, 0.45); // 大型怪也用半格半徑通過，避免卡在通道
  const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.4) || 1; let moved = false;
  for (let i = 0; i < n; i++) { if (fits(m, e.x + dx / n, e.z, r)) { e.x += dx / n; moved = true; } if (fits(m, e.x, e.z + dz / n, r)) { e.z += dz / n; moved = true; } }
  return moved;
}
export function sight(m, ax, az, bx, bz, r = 0.47) { // 要比角色半徑大一點，否則會貼著轉角卡住
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.35);
  for (let i = 1; i < n; i++) if (!fits(m, ax + (bx - ax) * i / n, az + (bz - az) * i / n, r)) return false;
  return true;
}
// 從目標往外的步數表，任何位置都能順著它走過去
export function field(m, tx, tz) {
  const f = new Int32Array(m.W * m.H).fill(-1), q = [(tz | 0) * m.W + (tx | 0)]; if (!m.g[q[0]]) return f; f[q[0]] = 0;
  for (let i = 0; i < q.length; i++) { const c = q[i]; for (const n of [c - 1, c + 1, c - m.W, c + m.W]) if (m.g[n] && f[n] < 0) { f[n] = f[c] + 1; q.push(n); } }
  return f;
}
export function follow(m, f, x, z) {
  const cx = x | 0, cz = z | 0; let best = f[cz * m.W + cx], bx = 0, bz = 0; if (best < 0) best = 1e9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const v = f[(cz + j) * m.W + cx + i]; if (v < 0 || v >= best || (i && j && (!m.g[cz * m.W + cx + i] || !m.g[(cz + j) * m.W + cx]))) continue;
    best = v; bx = cx + i + 0.5 - x; bz = cz + j + 0.5 - z;
  }
  const d = Math.hypot(bx, bz) || 1; return [bx / d, bz / d];
}
export function nearestWalk(m, x, z) {
  if (walk(m, x, z)) return [x, z]; let b = null, bd = 1e9;
  for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const px = (x | 0) + i + 0.5, pz = (z | 0) + j + 0.5, d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd && walk(m, px, pz)) { bd = d; b = [px, pz]; } }
  return b;
}
