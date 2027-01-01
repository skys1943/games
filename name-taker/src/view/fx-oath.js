// 墓誌的特效：不瞑（屍體上的墓火與往內縮的圈）、回彈、餘響（牆邊的鐘影）。全部畫進現有的批次，不增加繪製次數。
import { G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a);
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const BONE = [1.35, 1.2, 0.86], PYRE = [0.95, 0.5, 0.2], ASH = [0.17, 0.155, 0.14], RED = [1.75, 0.1, 0.05], SOUL = [1.2, 0.07, 0.24];

/** X 是 fx.js 的工具箱；ghost 是半透明鐘的批次。 */
export function createOathFx(X, ghost) {
  const { time, parts, gnd, top, cards } = X;
  const ash = (x, z, n, v, c = ASH, a = 0.6, life = 1.3) => { for (let i = X.n_(n); i > 0; i--) { const q = R() * TAU; parts.emit(x + Math.cos(q) * 0.3, rr(0.3, 0.8), z + Math.sin(q) * 0.3, Math.cos(q) * v * rr(0.3, 1), rr(0.6, 2.4), Math.sin(q) * v * rr(0.3, 1), life * rr(0.6, 1.3), rr(0.4, 0.7), rr(1.3, 2.1), CELL.SMOKE, ...c, a, 0, -0.15, 2.6, rr(-0.8, 0.8)); } };
  return {
    event(e, g) {
      const { x, z } = e;
      if (e.type === 'land' && e.move === 'grave') { // 屍炸：骨灰往外噴，中間一團暗火
        const r = e.r || 1.5;
        X.decal(G.SCORCH, x, z, { sx: r * 1.1, c: [0.9, 0.22, 0.06], p: 0.7, dur: 2.6 }); X.decal(G.RING, x, z, { sx: r * 1.2, c: BONE, dur: 0.3, p: 0.3, grow: 1 });
        for (let i = 0; i < (X.low() ? 3 : 5); i++) { const a = i * 1.257 + 0.5; X.card(C.FLAME, x + Math.cos(a) * 0.55, 0, z + Math.sin(a) * 0.45, { w: 1, h: rr(1.3, 2), c: PYRE, dur: rr(0.3, 0.5), grow: 0.5, hot: 0.5, a: 0.9 }); }
        X.debris('bone', x, 0.5, z, 9, 6, 0.17, 1, 1.2); ash(x, z, 14, 4.2); X.sparks(x, 0.5, z, BONE, 12, 6, 0.08, 0.45); X.light(x, 1.2, z, PYRE, 26, 0.3, 8);
      } else if (e.type === 'graveCalm') { // 被叫走了：一縷白煙往上飄
        for (let i = X.n_(7); i > 0; i--) parts.emit(x + rr(-0.15, 0.15), 0.15 + i * 0.08, z + rr(-0.1, 0.1), rr(-0.12, 0.12), rr(0.7, 1.5), rr(-0.1, 0.1), rr(0.8, 1.3), 0.22, rr(0.5, 0.8), CELL.SMOKE, 0.62, 0.62, 0.58, 0.5, 0, -0.1, 0.6, rr(-0.6, 0.6));
      } else if (e.type === 'shotBounce') {
        X.flare(x, 1.15, z, SOUL, 1.5, 0.14); X.sparks(x, 1.1, z, [1.6, 0.7, 0.6], 11, 6, 0.08, 0.35); X.decal(G.RING, x, z, { sx: 0.95, c: SOUL, dur: 0.28, p: 0.3, grow: 1 });
      } else if (e.type === 'oathEcho') {
        X.light(x * 0.9, 2.6, z * 0.9, RED, 46, 1.1, 13); X.dust(x * 0.96, z * 0.96, 1, 10, 2.2, [0.16, 0.13, 0.12], 0.5, 1.2);
      } else if (e.type === 'toll' && e.by === 'echo') X.decal(G.CRACK, x * 0.96, z * 0.96, { sx: 2.6, c: RED, dur: 1.6, p: 11, ember: 1 });
    },
    update(g, dt, opt) {
      if (opt.menu) return;
      const t = time.value;
      // 不瞑：地面燒黑，骨白的外框不動，紅圈從外往屍體縮，縮到底就炸；屍體上的墓火越燒越高。一般預警是紅框往外填
      for (const w of g.warns) {
        if (!w.grave) continue;
        const k = clamp(w.t / w.dur), a = Math.min(1, w.t * 9), seed = (w.corpse ?? 1) % 7;
        top.put(G.ZONE, w.x, w.z, 0, w.r, w.r, 0, 0, RED[0] * 0.5, RED[1], RED[2], a * 0.85, 0.04, 0, seed);
        top.put(G.RING, w.x, w.z, 0, w.r + 0.05, w.r + 0.05, 0, 0.11, BONE[0], BONE[1], BONE[2], a, 0.05, 0, seed);
        const r = w.r * (1 - 0.86 * k), pulse = 1 + 0.35 * Math.sin(t * 30) * k;
        top.put(G.RING, w.x, w.z, 0, r, r, 0, Math.min(0.6, 0.17 / r), RED[0] * 1.3 * pulse, RED[1] * 1.3, RED[2] * 1.3, a, 0.055, 0, seed + 3);
        const h = (0.45 + 1.05 * k) * (1 + 0.08 * Math.sin(t * 23 + seed));
        cards.put(C.FLAME, w.x, 0.08, w.z + 0.06, 0.5 + 0.45 * k, h, BONE[0] * 0.8, BONE[1] * 0.62, BONE[2] * 0.4, 0.9 * a, 0.5, seed); cards.put(C.FLAME, w.x + 0.24, 0.05, w.z, 0.38, h * 0.62, RED[0], 0.22, 0.06, 0.8 * a, 0.3, seed + 4);
        if (dt > 0 && R() < dt * (X.low() ? 8 : 20)) { const q = R() * TAU; parts.emit(w.x + Math.cos(q) * w.r, 0.1, w.z + Math.sin(q) * w.r, -Math.cos(q) * 2.2, rr(0.2, 0.7), -Math.sin(q) * 2.2, 0.5, 0.09, 0.03, CELL.GLOW, 2.6, 1.7, 0.9, 1, 1, 0, 0.3); }
      }
      // 餘響：牆邊浮出一口鐘影，地上一圈一圈往外推，告訴你音波從哪裡來
      const o = g.oathS?.echo;
      if (o) {
        const k = clamp(o.t / o.dur), a = sm(0, 0.18, k), L = Math.hypot(o.x, o.z) || 1, x = o.x - o.x / L * 0.7, z = o.z - o.z / L * 0.7, swing = Math.sin(t * 9) * 0.16 * k, s = 2.7, f = a * (0.3 + 0.3 * k + 0.1 * Math.sin(t * 24) * k);
        ghost.put(x, 0.7, z, 0, 0.4, swing, s, s, s, 1.7 * f, 0.34 * f, 0.2 * f);
        for (let i = 0; i < 3; i++) { const u = (k * 1.6 + i / 3) % 1; top.put(G.RING, x, z, 0, 0.8 + u * 3.4, 0.8 + u * 3.4, 0, 0.16, RED[0], RED[1], RED[2], a * (1 - u) * 0.95, 0.05, 0, i); }
        top.put(G.GLOW, x, z, 0, 3.4, 3.4, 0, 0, RED[0], RED[1], RED[2], a * (0.3 + 0.4 * k));
      }
    },
  };
}
