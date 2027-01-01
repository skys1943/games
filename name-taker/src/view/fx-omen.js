// 墓相與整張撕下（docs/omen.md）：爆骨、撲咬的外圈、〈念〉的鬼臉、熄燈時敵人的眼睛。全部畫進現有的批次，不增加繪製次數。
// 爆骨敵我都傷：骨白的面與圈，只有最外緣一道細紅；純敵方的預警是紅面紅框，一眼分得開。
import { G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const BONE = [1.5, 1.38, 1.08], RED = [1.75, 0.1, 0.05], MAW = [1.7, 1.2, 0.7], GRIEF = [1.5, 0.16, 0.42];
const HUE = { bones: BONE, knell: [1.9, 1.02, 0.3], shade: [0.85, 0.5, 1.6], dark: [0.5, 0.55, 0.75], coffin: [0.28, 1.15, 0.38], guard: [1.1, 0.95, 0.8] }; // 揭曉時腳下的圈；不用紅色，才不會被當成預警

export function createOmenFx(X) {
  const { time, parts, gnd, top, cards, rib } = X, rings = [];
  let few = 0; // 連鎖時只有前幾個給完整的效果
  return {
    event(e, g) {
      const { x, z } = e, p = g.player;
      if (e.type === 'boneBlast') {
        const r = e.r || 2.6, full = ++few <= 4;
        X.decal(G.RING, x, z, { sx: r * 1.15, c: BONE, dur: 0.32, p: 0.26, grow: 1 }); X.decal(G.CRACK, x, z, { sx: r * 0.9, c: [1.1, 0.5, 0.22], p: 12, dur: 2, ember: 1, a: 0.6 });
        X.flare(x, 0.9, z, BONE, full ? 2.2 : 1.2, 0.11); X.sparks(x, 0.7, z, BONE, full ? 22 : 8, 9, 0.11, 0.45, 12); X.debris('bone', x, 0.5, z, full ? 12 : 5, 8, 0.2, 1.1, 1.3);
        for (let i = 0; i < (full && !X.low() ? 11 : 5); i++) { const a = i * 0.571 + R(); X.fly.push({ set: 'streak', x: x + Math.sin(a) * 0.3, y: 0.55, z: z + Math.cos(a) * 0.3, x2: x + Math.sin(a) * r, z2: z + Math.cos(a) * r, c: BONE, s: 0.13, t: 0, dur: 0.24 }); }
        if (full) { X.dust(x, z, r * 0.3, 9, 5, [0.3, 0.28, 0.24], 0.5, 0.9); X.light(x, 1.2, z, BONE, 34, 0.25, 8); }
      } else if (e.type === 'pounceWave') { // 掀起的外圈：地面一整圈往外翻
        const r = e.r || 4.6; rings.push({ x, z, r, t: 0, dur: 0.5, s: R() * 9 }); if (rings.length > 3) rings.shift();
        X.decal(G.CRACK, x, z, { sx: r * 0.98, c: [1.6, 0.34, 0.12], p: 14, dur: 2.8, ember: 1 }); X.decal(G.RING, x, z, { sx: r * 1.08, c: MAW, dur: 0.4, p: 0.16, grow: 1 }); X.wave(x, z, 1.4, r * 1.1, 0.34, MAW, 1.5, 0.8);
        for (let i = 0; i < 14; i++) { const a = i * 0.449 + R() * 0.2; X.debris('stone', x + Math.sin(a) * r * 0.7, 0.1, z + Math.cos(a) * r * 0.7, 1, 4.5, 0.26, 1.4, 1.5); }
        X.dust(x, z, r * 0.72, 24, 5, [0.23, 0.2, 0.18], 0.5, 1.2); X.light(x, 1.6, z, MAW, 40, 0.3, 13);
      } else if (e.type === 'grudgeCast') {
        rings.push({ face: 1, x, z, t: 0, dur: (e.dur || 0.9) + 0.35, cast: e.dur || 0.9, s: R() * 9 }); X.light(x * 0.94, 2, z * 0.94, GRIEF, 40, e.dur || 0.9, 11); X.decal(G.RUNE, x, z, { sx: 2, c: GRIEF, dur: 1.1, y: 0.05 });
      } else if (e.type === 'grudgeHunger') {
        X.decal(G.RING, p.x, p.z, { sx: 1.9, c: GRIEF, dur: 0.6, p: 0.2, grow: 1 }); for (let i = X.n_(9); i > 0; i--) parts.emit(p.x + rr(-0.4, 0.4), rr(0.5, 1.6), p.z + rr(-0.3, 0.3), rr(-0.5, 0.5), rr(-0.3, 0.8), rr(-0.5, 0.5), 0.7, 0.16, 0.04, CELL.GLOW, 2.4, 0.2, 0.14, 1, 1, 5, 1);
      } else if (e.type === 'omen') {
        const c = HUE[e.id] || BONE; X.wave(p.x, p.z, 0.6, 9, 0.9, c, 1, 0.5); X.decal(G.RUNE, p.x, p.z, { sx: 2.6, c, dur: 1.4, y: 0.05, a: 0.7 });
      }
    },
    update(g, dt, alpha, opt) {
      few = Math.max(0, few - dt * 16);
      if (opt.menu) return;
      const t = time.value, low = X.low();
      for (const w of g.warns) { // 要炸的屍體：骨頭從裡面頂出來，越抖越兇；骨白的面往外漲，漲到細紅邊就炸
        if (!w.bones) continue;
        const k = clamp(w.t / w.dur), a = Math.min(1, w.t * 7), id = w.corpse ?? w.id ?? 1, seed = id % 7, sh = 0.03 + 0.07 * k, r = w.r, jx = Math.sin(t * 71 + id) * sh, jz = Math.cos(t * 83 + id) * sh;
        top.put(G.WARN, w.x, w.z, 0, r, r, k, 0, BONE[0] * 0.5, BONE[1] * 0.47, BONE[2] * 0.38, a * 0.62, 0.042, 0, seed);
        top.put(G.RING, w.x, w.z, 0, r + 0.06, r + 0.06, 0, 0.055, RED[0], RED[1], RED[2], a, 0.052, 0, seed);
        for (let i = 0; i < (low ? 4 : 7); i++) { const q = i * 0.9 + seed, out = 0.12 + 0.3 * k, h = (0.35 + 0.55 * k) * (0.7 + 0.3 * Math.sin(i * 7.3 + seed)), bx = w.x + jx + Math.cos(q) * 0.2, bz = w.z + jz + Math.sin(q) * 0.14; rib.seg(bx, 0.12, bz, bx + Math.cos(q) * out, 0.15 + h, bz + Math.sin(q) * out, 0.075, 0.02, BONE[0], BONE[1], BONE[2], a * 1.1, a * (0.8 + 0.5 * k), 0.5); }
        if (dt > 0 && R() < dt * (low ? 7 : 18)) parts.emit(w.x + rr(-0.3, 0.3), 0.3, w.z + rr(-0.2, 0.2), rr(-1, 1), rr(1, 2.6), rr(-1, 1), 0.4, 0.08, 0.02, CELL.SPARK, BONE[0] * 2, BONE[1] * 2, BONE[2] * 2, 1, 1, 8, 1, 0, 0.1);
      }
      if (g.omen === 'dark') for (const e of g.enemies) { // 熄燈：黑裡先看到一雙眼睛
        if (e.act === 'spawn' || e.veiled) continue;
        const x = lerp(e.px ?? e.x, e.x, alpha), z = lerp(e.pz ?? e.z, e.z, alpha), s = e.scale || 1, big = e.kind === 'bellking' || e.kind === 'scribe' || e.kind === 'nameless'; if (big) continue;
        const ux = Math.sin(e.a || 0), uz = Math.cos(e.a || 0), y = (e.kind === 'crawler' || e.kind === 'inkling' ? 0.95 : e.kind === 'ghoul' ? 1.35 : 1.62) * s + Math.sin(t * 5 + e.id) * 0.02;
        for (const q of low ? [0] : [-1, 1]) parts.emit(x + ux * 0.34 * s + uz * q * 0.09 * s, y, z + uz * 0.34 * s - ux * q * 0.09 * s, 0, 0, 0, 0.02 + dt, 0.17 * s, 0.17 * s, CELL.GLOW, 4.2, 0.62, 0.2, 1, 1, 0, 0);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const o = rings[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { rings.splice(i, 1); continue; }
        if (o.face) { // 念：奧榭的臉從牆裡浮出來，張嘴唸三個字
          const u = clamp(o.t / o.cast), f = sm(0, 0.25, u) * (1 - sm(0.72, 1, k)), L = Math.hypot(o.x, o.z) || 1, x = o.x - o.x / L * 0.3, z = o.z - o.z / L * 0.3, s = (1.9 + 1.1 * u) * (1 + Math.sin(t * 37) * 0.03 * u);
          cards.put(C.FACE, x, 0.3, z, s, s * 1.25, GRIEF[0], GRIEF[1], GRIEF[2], f, 0.3 + 0.7 * u, o.s); cards.put(C.WISP, x, 0, z - 0.1, s * 1.3, s * 1.7, 0.3, 0.02, 0.1, f * 0.8, 0.2, o.s + 2);
          top.put(G.RING, x, z, 0, 0.5 + 1.9 * (1 - u), 0.5 + 1.9 * (1 - u), 0, 0.12, RED[0], RED[1], RED[2], f, 0.05, 0, o.s); gnd.put(G.GLOW, x, z, 0, 3, 3, 0, 0, GRIEF[0], GRIEF[1], GRIEF[2], f * 0.5);
          continue;
        }
        const f = (1 - k) ** 1.3, q = o.r * (0.3 + 0.75 * (1 - (1 - k) ** 2.4)), n = low ? 9 : 18;
        for (let j = 0; j < n; j++) { const a = j * TAU / n + o.s, h = (0.5 + 0.9 * f) * (0.7 + 0.5 * Math.abs(Math.sin(j * 5.1 + o.s))), x = o.x + Math.sin(a) * q, z = o.z + Math.cos(a) * q; rib.seg(x, 0.02, z, x + Math.sin(a) * 0.45, h, z + Math.cos(a) * 0.45, 0.24, 0.02, MAW[0], MAW[1], MAW[2], f * 1.1, f * 0.5, 0.35); }
      }
    },
    clear() { rings.length = 0; few = 0; },
  };
}
