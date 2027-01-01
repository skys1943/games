// 六種流派核心（docs/build.md）：選核心的大場面、場上的核心碑，與每一流自己的長相。
// 獨雷＝滿場雷、走火＝滿地火、領屍＝屍群、連斬＝熔金刀痕、滾骨＝殘影連爆、守碑＝三座一起倒。
// 多出來的實體只有核心碑（選的時候才有），其餘全部畫進現有批次；同時很多個時，前幾個畫完整，後面的只畫痕跡。
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { coreLv } from '../sim/cores.js';
import { bake, chamfer, M } from './stage-build.js';
import { G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';
import { pool } from './fx-props.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
export const CORE_COLOR = { solo: [0.4, 1.05, 1.75], walk: [2.3, 0.68, 0.13], lead: [0.3, 1.3, 0.42], chain: [2.3, 1.25, 0.5], tumble: [1.0, 0.55, 2.0], warden: [2.1, 1.1, 0.28] };
const RAGE = [0.85, 1.9, 0.35], MOLTEN = [2.4, 1.0, 0.24], BONE = [1.5, 1.3, 0.92], VIO = CORE_COLOR.tumble, STONE = CORE_COLOR.warden;

// 每一流一個字形：單位座標的折線，x 右、y 上；碑面與選下去的瞬間都用它
const arc = (x, y, r, a0, a1, n = 10, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [x + Math.cos(a) * r, y + Math.sin(a) * ry]; });
const box = (x, y, w, h, t) => [[-w, -h], [w, -h], [w, h * 0.8], [0, h], [-w, h * 0.8], [-w, -h]].map(([a, b]) => [x + a * Math.cos(t) + (b + h) * Math.sin(t), y - h + (b + h) * Math.cos(t) - a * Math.sin(t)]);
const GLYPH = {
  solo: [[[0.32, 1], [-0.42, 0], [0.04, 0], [-0.3, -1], [0.5, 0.22], [0.06, 0.22], [0.32, 1]]],
  walk: [[[0.05, 1], [0.38, 0.5], [0.62, 0.05], [0.55, -0.55], [0.1, -0.95], [-0.4, -0.8], [-0.62, -0.3], [-0.5, 0.2], [-0.28, -0.05], [-0.22, 0.5], [0.05, 1]], [[0.02, 0.1], [0.24, -0.3], [0.05, -0.68], [-0.2, -0.4], [0.02, 0.1]]],
  lead: [[...arc(0, 0.2, 0.68, -0.6, Math.PI + 0.6, 12), [-0.34, -0.5], [-0.34, -0.85], [0.34, -0.85], [0.34, -0.5], [0.56, -0.18]], arc(-0.27, 0.12, 0.17, 0, TAU, 6), arc(0.27, 0.12, 0.17, 0, TAU, 6), [[-0.1, -0.5], [-0.1, -0.82]], [[0.1, -0.5], [0.1, -0.82]]],
  chain: [arc(-0.95, 0.85, 0.75, -1.5, 0.1, 6), arc(-0.95, 0.95, 1.25, -1.5, 0.08, 8), arc(-0.95, 1.05, 1.85, -1.5, 0.06, 10)],
  tumble: [Array.from({ length: 23 }, (_, i) => { const a = 0.6 - i * 0.42, r = 0.14 + i * 0.037; return [Math.cos(a) * r, Math.sin(a) * r]; }), [[-0.92, -0.05], [-0.98, 0.42], [-0.55, 0.2]]],
  warden: [box(0, 0, 0.24, 0.92, 0), box(-0.42, -0.1, 0.17, 0.7, -0.45), box(0.42, -0.1, 0.17, 0.7, 0.45)],
};
const tabletGeo = () => mergeGeometries([bake(chamfer(1.5, 2, 0.26, 0.09), 'slab', { uv: 1.6, tint: 1.5, jitter: 0.03 }), bake(chamfer(1.05, 0.34, 0.24, 0.07), 'slab', { m: M(0.05, -1.12, 0), uv: 1.6, tint: 1.2, jitter: 0.04 }), bake(chamfer(0.9, 0.24, 0.24, 0.07), 'slab', { m: M(-0.08, 1.06, 0), uv: 1.6, tint: 1.4, jitter: 0.04 })]);

export function createCoreFx(X, heroGhost) {
  const { scene, stage, time, parts, gnd, cards, rib, zag } = X, { BOLT, FIRE, GREEN } = X;
  const tablets = pool(scene, tabletGeo(), stage.mats.slab, 3, { cast: false });
  const strikes = [], statics = [], rings = [], picks = [], pops = [], slams = [];
  const few = {}; // 每一種事件最近畫了幾個完整的，隨時間退掉
  const full = (k, n) => { few[k] = (few[k] || 0) + 1; return few[k] <= n; };
  const push = (a, o, n) => { a.push(o); if (a.length > n) a.shift(); };
  const has = (g, id) => g.player.core === id;
  // 主角身前不立高的東西
  const clear = (g, x, z) => { const p = g.player; return Math.abs(x - p.x) < 1.05 && z - p.z > -0.7 && z - p.z < 2.5; };
  /** 字形：x、y、z 為中心；微微仰起面向鏡頭 */
  const glyph = (id, x, y, z, s, w, c, k, core = 1, form = 1) => { for (const L of GLYPH[id] || []) { const n = (L.length - 1) * form; for (let i = 1; i < L.length && i <= n + 1; i++) { const [ax, ay] = L[i - 1]; let [bx, by] = L[i]; const u = Math.min(1, n - i + 1); if (u <= 0) break; bx = lerp(ax, bx, u); by = lerp(ay, by, u); rib.seg(x + ax * s, y + ay * s * 0.88, z - ay * s * 0.42, x + bx * s, y + by * s * 0.88, z - by * s * 0.42, w, w, c[0], c[1], c[2], k, k, core); } } };
  const loop = (x, z, r, n, w, dur, k = 1, y = 0.4) => { const o = R() * TAU; X.bolts.push({ pts: Array.from({ length: n + 1 }, (_, i) => ({ x: x + Math.cos(o + i * TAU / n) * r, y, z: z + Math.sin(o + i * TAU / n) * r })), t: 0, dur, w, s: R() * 99, sky: false, c: BOLT, k }); };
  const flames = (g, x, z, r, n, h0, h1, dur = 0.6) => { const o = R() * TAU; for (let i = 0; i < n; i++) { const a = o + i * TAU / n, fx = x + Math.cos(a) * r, fz = z + Math.sin(a) * r * 0.9; if (!clear(g, fx, fz)) X.card(C.FLAME, fx, 0, fz, { w: rr(0.8, 1.2), h: rr(h0, h1), c: FIRE, dur: dur * rr(0.7, 1.3), grow: 0.4, a: 0.85 }); } };
  const spokes = (x, z, r, n, c, s = 0.13, y = 0.35, dur = 0.26) => { const o = R() * TAU; for (let i = 0; i < n; i++) { const a = o + i * TAU / n; X.fly.push({ set: 'streak', x: x + Math.cos(a) * r * 0.25, y, z: z + Math.sin(a) * r * 0.25, x2: x + Math.cos(a) * r * 1.15, z2: z + Math.sin(a) * r * 1.15, c, s, t: 0, dur }); } };

  function bloom(id, x, z, big) { // big：選核心 1；長一級 0.6
    const c = CORE_COLOR[id]; push(picks, { id, t: 0, dur: 1.1 + big * 0.7, big }, 2);
    for (let i = 0; i < 3; i++) X.wave(x, z, 0.8, (5 + i * 3) * (0.5 + big * 0.5), 0.5 + i * 0.16, c, 2 - i * 0.5, 0.9, i * 0.09);
    X.decal(G.CRACK, x, z, { sx: 5.5 * big, c, dur: 4, p: 15, ember: 1 }); X.decal(G.RUNE, x, z, { sx: 4.4 * big, c, dur: 2, y: 0.05 }); X.decal(G.RUNE, x, z, { sx: 2.4 * big, c, dur: 1.6, y: 0.055 }); X.decal(G.RING, x, z, { sx: 8 * big, c, dur: 0.6, p: 0.18, grow: 1 });
    for (let i = 0; i < 5; i++) X.card(C.PILLAR, x + (i - 2) * 1.15 * big, 0, z - 1.2 + Math.abs(i - 2) * 0.35, { w: 1.5, h: (11 - Math.abs(i - 2) * 2.6) * big, c, dur: rr(0.9, 1.3), a: 0.75, hot: 0.5, t: -Math.abs(i - 2) * 0.05 });
    X.sparks(x, 0.6, z, c, 80 * big, 11, 0.13, 1, 5); X.dust(x, z, 1, 16, 7, [0.2, 0.18, 0.16], 0.45, 1.3); X.debris('stone', x, 0.2, z, 14 * big, 7, 0.24, 1.1, 1.8); X.light(x, 2.6, z, c, 130 * big, 1, 18);
    // 那一流的第一口氣
    if (id === 'solo') for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3, r = 3.2 * big; push(strikes, { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, t: -i * 0.06, dur: 0.34, s: R() * 99, k: 1, r: 1.1 }, 26); }
    if (id === 'walk') push(rings, { x, z, r: 6 * big, t: 0, dur: 0.6 }, 4);
    if (id === 'lead') for (let i = 0; i < 7; i++) { const a = i * TAU / 7; X.decal(G.GRAVE, x + Math.cos(a) * 3 * big, z + Math.sin(a) * 2.7 * big, { sx: 0.9, c: GREEN, dur: 1.1, lin: 1, y: 0.045 }); X.card(C.WISP, x + Math.cos(a) * 3 * big, 0, z + Math.sin(a) * 2.7 * big, { w: 1.3, h: rr(1.8, 2.8), c: [0.1, 0.6, 0.2], hot: 0.4, a: 0.85, dur: rr(0.8, 1.3), t: -i * 0.03 }); }
    if (id === 'chain') for (let i = 0; i < 3; i++) X.decal(G.EMBER, x, z, { rot: i * 2.1, sx: 2.4 + i * 1.3, c: MOLTEN, dur: 0.5 + i * 0.12, p: 4.2, y: 0.8 + i * 0.1, tilt: 0.16 * (i - 1), lin: 1 });
    if (id === 'tumble') for (let i = 0; i < 6; i++) { const a = i * TAU / 6; X.card(C.GHOST, x + Math.cos(a) * 2.6 * big, 0, z + Math.sin(a) * 2.3 * big, { w: 1.4, h: 2.1, c: VIO, a: 0.85, dur: 0.5 + i * 0.08 }); }
    if (id === 'warden') for (const s of [-0.5, 0, 0.5]) X.decal(G.CUT, x + Math.sin(s) * 3.5, z - Math.cos(s) * 3.5, { rot: -s, sx: 0.7, sz: 3.2, c: STONE, dur: 3, ember: 1 });
    heroGhost(c.map((v) => v * 1.4));
  }

  function event(e, g) {
    const { x, z } = e, p = g.player, lv = p.core ? coreLv(g) : 0;
    switch (e.type) {
      case 'core': bloom(e.id, x ?? p.x, z ?? p.z, 1); break;
      case 'coreGrow': bloom(e.id, p.x, p.z, 0.6 + (e.lv || 2) * 0.08); break;
      case 'drop': if (e.core) { const c = CORE_COLOR[e.core]; X.decal(G.CRACK, x, z, { sx: 2.6, c, dur: 2.4, p: 11, ember: 1 }); X.wave(x, z, 0.4, 3, 0.45, c, 1.2, 0.8); X.sparks(x, 0.5, z, c, 30, 7, 0.11, 0.9, 6); X.debris('stone', x, 0.1, z, 8, 5, 0.2); } break;
      // ── 獨雷 ──
      case 'coreBurst': { // 每個被打中的人身上炸一圈
        const k = e.k ?? 0.5, r = e.r || 1.7; push(statics, { x, z, r, t: 0, dur: 0.9 + k * 0.7, s: R() * 99 }, X.low() ? 8 : 16);
        if (full('burst', 4)) { X.decal(G.RING, x, z, { sx: r * (1 + k * 0.35), c: BOLT, dur: 0.3, p: 0.22, grow: 1 }); loop(x, z, r * 0.8, 8, 0.1 + k * 0.07, 0.26, 0.9); X.sparks(x, 0.9, z, BOLT, 8 + k * 10, 9, 0.1, 0.3, 8); spokes(x, z, r, 6, BOLT, 0.09 + k * 0.06); if (k > 0.6) X.light(x, 1.4, z, BOLT, 34, 0.25, 9); }
        else { X.decal(G.RING, x, z, { sx: r, c: BOLT, dur: 0.24, p: 0.16, grow: 1, a: 0.6 }); X.sparks(x, 0.9, z, BOLT, 4, 7, 0.08, 0.24, 8); }
        X.decal(G.SCORCH, x, z, { sx: r * 0.55, c: BOLT, p: 0.7, dur: 1.4, a: 0.6 }); break;
      }
      case 'skyBolt': { // 從天上劈下來：粗柱只留一瞬，地上的電再爬一會兒
        const r = e.r || 1.9, big = full('sky', 5); push(strikes, { x, z, t: 0, dur: big ? 0.36 : 0.26, s: R() * 99, k: big ? 1 : 0.7, r }, 26); push(statics, { x, z, r: r * 1.1, t: 0, dur: 1.5, s: R() * 99 }, X.low() ? 8 : 16);
        X.decal(G.CRACK, x, z, { sx: r * 0.9, c: BOLT, dur: 2, p: 9, ember: 1, a: 0.8 });
        if (big) { X.decal(G.RING, x, z, { sx: r * 1.3, c: BOLT, dur: 0.34, p: 0.2, grow: 1 }); X.sparks(x, 0.3, z, BOLT, 16, 10, 0.11, 0.4, 9); spokes(x, z, r, 7, BOLT, 0.12, 0.2); X.light(x, 2.4, z, BOLT, 34, 0.25, 9); X.debris('stone', x, 0.1, z, 3, 5, 0.16, 1, 1.1); } else X.sparks(x, 0.3, z, BOLT, 5, 8, 0.09, 0.3, 9);
        break;
      }
      // ── 走火 ──
      case 'fireRing': push(rings, { x, z, r: e.r || 7, t: 0, dur: 0.5 }, 4); X.wave(x, z, 1.5, (e.r || 7) * 1.02, 0.5, FIRE, 1.5, 0.75); X.decal(G.SCORCH, x, z, { sx: (e.r || 7) * 0.95, c: FIRE, p: 0.3, dur: 2.2, a: 0.5 }); X.sparks(x, 0.4, z, FIRE, 40, 12, 0.13, 0.7, 6); X.light(x, 2, z, FIRE, 45, 0.5, 14); break;
      case 'ember': { const f = Number.isFinite(x) ? e : (g.enemies || []).find((q) => q.id === e.id); if (!f) break; const big = full('ember', 4); flames(g, f.x, f.z, 0.55, big ? 4 : 2, 1.2, 2.1, 0.5); X.decal(G.SCORCH, f.x, f.z, { sx: 1.4, c: FIRE, p: 1.1, dur: 2.8 }); if (big) X.sparks(f.x, 0.5, f.z, FIRE, 9, 6, 0.1, 0.6, 2); break; }
      // ── 領屍 ──
      case 'rage': { X.wave(x ?? p.x, z ?? p.z, 0.6, 4.2, 0.4, RAGE, 0.9, 0.8); for (const th of g.thralls || []) if (th.rage > 0 && full('rage', 6)) { X.decal(G.RING, th.x, th.z, { sx: 1.7, c: RAGE, dur: 0.34, p: 0.24, grow: 1 }); X.flare(th.x, 1.5, th.z, RAGE, 1.1, 0.14); X.sparks(th.x, 1.1, th.z, RAGE, 6, 5, 0.09, 0.4, 2); } break; }
      case 'risen': { const th = (g.thralls || []).find((q) => q.id === e.id) || p; const rx = x ?? th.x, rz = z ?? th.z; X.decal(G.GRAVE, rx, rz, { sx: 1.15, c: GREEN, dur: 1, lin: 1, y: 0.045 }); X.decal(G.CRACK, rx, rz, { sx: 1.5, c: GREEN, dur: 1.8, p: 9, ember: 1 }); for (let i = 0; i < 3; i++) X.card(C.WISP, rx + rr(-0.4, 0.4), 0, rz + 0.1, { w: 1, h: rr(1.7, 2.7), c: [0.1, 0.62, 0.2], hot: 0.4, a: 0.85, dur: rr(0.6, 1), grow: 0.4 }); if (full('risen', 3)) X.light(rx, 1, rz, GREEN, 34, 0.7, 8); X.sparks(rx, 0.3, rz, GREEN, 9, 4, 0.09, 0.7, 0); break; }
      case 'hit': if (e.source === 'thrall' && lv >= 3 && has(g, 'lead') && full('bite', 3)) { X.decal(G.RING, x, z, { sx: 1.7, c: GREEN, dur: 0.26, p: 0.24, grow: 1 }); X.debris('bone', x, 0.7, z, 2, 5, 0.12, 1, 0.9); spokes(x, z, 1.4, 5, GREEN, 0.09, 0.7, 0.18); } break;
      // ── 連斬 ──
      case 'streak': if (e.n > 0) { const n = e.n, top = n >= 5; X.decal(G.RING, p.x, p.z, { sx: 1.3 + n * 0.28, c: MOLTEN, dur: 0.26 + n * 0.03, p: 0.16, grow: 1, a: 0.55 + n * 0.09 }); X.sparks(p.x, 1.1, p.z, MOLTEN, 4 + n * 4, 5 + n, 0.1, 0.45, 5); if (top && full('top', 1)) { X.decal(G.RUNE, p.x, p.z, { sx: 2.3, c: MOLTEN, dur: 0.6, y: 0.05 }); X.light(p.x, 1.6, p.z, MOLTEN, 50, 0.35, 10); } } break;
      case 'dashEnd': if (!e.thrall && has(g, 'chain')) { // 一刀比一刀長：層數越高，地上的熔金越寬、旁邊岔出的痕越多
        const n = p.streak || 0, dx = x - e.x0, dz = z - e.z0, L = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz), ux = dx / L, uz = dz / L, keep = 2.4 + lv * 1.1;
        X.decal(G.CUT, e.x0 + dx / 2, e.z0 + dz / 2, { rot: a, sx: 0.3 + n * 0.07, sz: L * 0.54, c: MOLTEN, dur: keep, ember: 1 });
        for (let i = 0; i < n; i++) { const u = (i + 0.7) / (n + 0.4), s = i % 2 ? 1 : -1; X.decal(G.CUT, e.x0 + dx * u + uz * s * 0.55, e.z0 + dz * u - ux * s * 0.55, { rot: a + s * 0.62, sx: 0.17, sz: 0.85 + n * 0.1, c: MOLTEN, dur: keep * 0.8, ember: 1 }); }
        if (n > 1) X.decal(G.EMBER, e.x0 + dx * 0.72, e.z0 + dz * 0.72, { rot: a, sx: 1.7 + n * 0.38, c: MOLTEN, dur: 0.34, p: 3.6, y: 0.7, tilt: 0.1, lin: 1 });
        if (n >= 4) for (const s of [-1, 1]) X.fly.push({ set: 'streak', x: e.x0 + uz * s * 0.9, y: 0.25, z: e.z0 - ux * s * 0.9, x2: x + uz * s * 1.1 + ux, z2: z - ux * s * 1.1 + uz, c: MOLTEN, s: 0.2, t: 0, dur: 0.3 });
      } break;
      // ── 滾骨 ──
      case 'roll': if (has(g, 'tumble')) { heroGhost([1.5, 0.8, 2.9]); X.decal(G.RING, p.x, p.z, { sx: 1.5, c: VIO, dur: 0.3, p: 0.2, grow: 1 }); } break;
      case 'rollHit': { const f = Number.isFinite(x) ? e : (g.enemies || []).find((q) => q.id === e.id); if (!f) break; if (full('rollHit', 3)) { X.flare(f.x, 1, f.z, BONE, 1.3, 0.1); X.decal(G.SLASH, f.x, f.z, { rot: p.a, sx: 1.4, c: VIO, dur: 0.22, p: 2.4, y: 0.8, lin: 1 }); X.debris('bone', f.x, 0.8, f.z, 3, 6, 0.13, 1, 1); } X.sparks(f.x, 0.9, f.z, BONE, 8, 8, 0.1, 0.3, 9, Math.sin(p.a) * 0.8, Math.cos(p.a) * 0.8); break; }
      case 'afterBurst': {
        const r = e.r || 2.2, big = full('after', 3); push(pops, { x, z, r, t: 0, dur: 0.34, a: 0 }, 8);
        X.decal(G.RING, x, z, { sx: r * 1.2, c: VIO, dur: 0.32, p: 0.24, grow: 1 }); X.decal(G.SCORCH, x, z, { sx: r * 0.8, c: VIO, p: 1, dur: 2.2 }); spokes(x, z, r, big ? 10 : 5, VIO, 0.14, 0.4);
        if (big) { X.wave(x, z, 0.4, r * 1.1, 0.3, VIO, 1.3, 0.75); X.decal(G.CRACK, x, z, { sx: r * 0.9, c: VIO, dur: 2.2, p: 9, ember: 1, a: 0.8 }); X.sparks(x, 0.8, z, VIO, 20, 9, 0.12, 0.5, 9); X.debris('bone', x, 0.6, z, 5, 6, 0.14, 1.1, 1.2); X.light(x, 1.4, z, VIO, 50, 0.3, 11); } else X.sparks(x, 0.8, z, VIO, 7, 8, 0.1, 0.35, 9);
        for (let i = X.n_(big ? 14 : 6); i > 0; i--) { const a = R() * TAU, v = rr(3, 8); parts.emit(x, rr(0.4, 1.5), z, Math.cos(a) * v, rr(0, 3), Math.sin(a) * v, rr(0.3, 0.6), 0.2, 0.04, CELL.SHARD, 2, 1, 3.6, 1, 1, 7, 1, rr(-9, 9)); }
        break;
      }
      // ── 守碑 ──
      case 'steleRise': if (!e.hostile && has(g, 'warden') && !(e.link > 1)) { const c = STONE; X.decal(G.RUNE, x, z, { sx: 2.3, c, dur: 0.9, y: 0.05 }); X.card(C.PILLAR, x, 0, z - 0.2, { w: 2, h: 6, c, dur: 0.5, a: 0.6, hot: 0.4 }); } break;
      case 'steleSlam': if (!e.hostile && has(g, 'warden')) { push(slams, { t: 0 }, 6); const n = slams.filter((s) => s.t < 0.12).length; if (n === 3) { // 三座一起到地：一道把三條連起來的大浪，金屑滿天
        X.wave(p.x, p.z, 2, 11, 0.55, STONE, 1.3, 0.55, 0.03); X.decal(G.RING, e.x0, e.z0, { sx: 10, c: STONE, dur: 0.5, p: 0.1, grow: 1 }); X.light(p.x, 3, p.z, STONE, 50, 0.5, 16);
        for (let i = X.n_(44); i > 0; i--) { const a = R() * TAU, d = rr(2, 8); parts.emit(e.x0 + Math.sin(a) * d, 0.2, e.z0 + Math.cos(a) * d, rr(-0.6, 0.6), rr(2, 6), rr(-0.6, 0.6), rr(0.7, 1.4), 0.1, 0.02, CELL.GLOW, 4, 2, 0.5, 1, 1, 2.5, 0.8); } } } break;
      // ── 換裝備 ──
      case 'dropRelic': X.decal(G.RING, p.x, p.z, { sx: 1.7, c: [0.5, 0.45, 0.4], dur: 0.4, p: 0.2, grow: 1 }); X.debris('bronze', p.x, 1.1, p.z, 6, 4, 0.14, 1, 1.2); X.dust(p.x, p.z, 0.3, 8, 2.4); break;
      case 'unpair': { const a0 = R() * TAU; for (let i = 0; i < 5; i++) { const a = a0 + i * TAU / 5; X.fly.push({ set: 'streak', x: p.x + Math.cos(a) * 0.5, y: 1.2, z: p.z + Math.sin(a) * 0.5, x2: p.x + Math.cos(a) * 1.8, z2: p.z + Math.sin(a) * 1.8, c: [1.5, 0.25, 0.12], s: 0.1, t: 0, dur: 0.28 }); } break; }
      case 'salvage': { const c = e.kind === 'heal' ? [1.6, 0.25, 0.16] : STONE; X.decal(G.RUNE, p.x, p.z, { sx: 1.9, c, dur: 0.8, y: 0.05 }); for (let i = X.n_(26); i > 0; i--) { const a = R() * TAU, d = rr(1, 2.6); parts.emit(p.x + Math.cos(a) * d, rr(0.1, 0.6), p.z + Math.sin(a) * d, -Math.cos(a) * d * 1.5, rr(1, 2.4), -Math.sin(a) * d * 1.5, 0.7, 0.13, 0.03, CELL.GLOW, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 1, 1, 0, 0.4); } X.light(p.x, 1.5, p.z, c, 30, 0.5, 8); break; }
      default:
    }
  }

  function update(g, dt, alpha, opt, px, pz) {
    const t = time.value, frame = Math.floor(t / 0.045), low = X.low(), p = g.player, id = p.core, lv = id ? coreLv(g) : 0, ix = (o) => lerp(o.px ?? o.x, o.x, alpha), iz = (o) => lerp(o.pz ?? o.z, o.z, alpha);
    for (const k in few) few[k] = Math.max(0, few[k] - dt * 14);
    tablets.begin();
    if (opt.menu || opt.cine) { tablets.end(); return; }

    // 場上的三塊核心碑：比裝備高得多的光柱，碑面浮著那一流的字形
    for (const d of g.drops) {
      if (!d.core) continue;
      const c = CORE_COLOR[d.core], u = 1 - (1 - clamp(d.t / 0.55)) ** 3, near = clamp(d.near || 0), y = -1.4 + u * 3.05 + Math.sin(t * 1.7 + d.id) * 0.07, tilt = -0.42, ry = Math.sin(t * 0.9 + d.id) * 0.12, s = 0.82 + near * 0.12, pul = 0.85 + 0.15 * Math.sin(t * 3 + d.id);
      tablets.put(d.x, y, d.z, tilt, ry, 0, s, s, s);
      glyph(d.core, d.x + Math.sin(ry) * 0.2, y + 0.1, d.z + 0.24, 0.72 * s, 0.085 + near * 0.03, c, (1.5 + near * 0.9) * pul * u, 0.35);
      for (const [w, h, a, o] of [[2.6, 11, 0.5, 0], [1.1, 14, 0.75, 3]]) cards.put(C.PILLAR, d.x, 0, d.z - 0.45, w, h * u, c[0], c[1], c[2], a + near * 0.3, 0.6, (d.id + o) % 7);
      gnd.put(G.RUNE, d.x, d.z, 0, 2.1, 2.1, 0, 0, c[0], c[1], c[2], 0.8, 0.045, 0, d.id % 5); gnd.put(G.GLOW, d.x, d.z, 0, 3.4, 3.4, 0, 0, c[0], c[1], c[2], 0.4);
      if (near > 0) gnd.put(G.WARN, d.x, d.z, 0, 1.6, 1.6, near, 0, c[0], c[1], c[2], 1, 0.05);
      if (dt > 0 && R() < dt * 16) parts.emit(d.x + rr(-1, 1), 0.1, d.z + rr(-0.8, 0.8), 0, rr(1, 3), 0, rr(0.9, 1.7), 0.1, 0.02, CELL.GLOW, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 1, 1, 0, 0.2);
    }
    // 選下去：字形從頭上撐開，蓋過全場再散掉
    for (let i = picks.length - 1; i >= 0; i--) {
      const o = picks[i], c = CORE_COLOR[o.id]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { picks.splice(i, 1); continue; }
      const s = (1.2 + 1.9 * (1 - (1 - clamp(k * 2.2)) ** 3) + k * 0.5) * (0.45 + o.big * 0.55), a = (k < 0.1 ? k / 0.1 : 1 - sm(0.35, 1, k)) * (X.fk() < 1 ? 0.5 : 1); // 關掉閃光：字形淡一點
      glyph(o.id, px, 3.3 + k * 0.5, pz - 0.6, s, 0.1 * s * 0.5 + 0.05, c, a * 1.15, 0.28, clamp(k * 4)); glyph(o.id, px, 3.3 + k * 0.5, pz - 0.65, s * (1.06 + k * 0.25), 0.05, c, a * 0.7, 0.3);
    }
    // 腳下一圈自己的顏色：走到哪都看得出是哪一流，一級比一級寬
    if (id && g.phase !== 'taking' && g.phase !== 'dead') { const c = CORE_COLOR[id], r = 1.18 + lv * 0.17; gnd.put(G.RUNE, px, pz, 0, r, r, 0, 0, c[0], c[1], c[2], 0.3 + lv * 0.09, 0.042, 0, 2); if (lv >= 3 && dt > 0 && R() < dt * 9) { const a = R() * TAU; parts.emit(px + Math.cos(a) * r, 0.1, pz + Math.sin(a) * r, 0, rr(0.8, 2), 0, rr(0.6, 1), 0.07, 0.02, CELL.GLOW, c[0] * 2.2, c[1] * 2.2, c[2] * 2.2, 1, 1, -0.3, 0.4); } }

    // ── 獨雷：蓄力時地上的電往腳下收；等著劈的地方先亮一個圈
    if (id === 'solo' && p.charge > 0.02) {
      const ch = p.charge, n = low ? 2 : 3 + Math.floor(ch * 5), r = 1.2 + ch * 1.6;
      gnd.put(G.RING, px, pz, 0, r, r, 0, 0.08 + ch * 0.06, BOLT[0], BOLT[1], BOLT[2], 0.35 + ch * 0.5, 0.048); gnd.put(G.GLOW, px, pz, 0, r * 1.5, r * 1.5, 0, 0, BOLT[0], BOLT[1], BOLT[2], ch * 0.28 * X.fk());
      for (let i = 0; i < n; i++) { const a = hash(frame * 1.3 + i * 5) * TAU; zag(px + Math.cos(a) * r, 0.1, pz + Math.sin(a) * r, px + Math.cos(a + 0.7) * 0.35, 0.3 + hash(i + frame) * 1.5, pz + Math.sin(a + 0.7) * 0.3, 0.05 + ch * 0.03, BOLT, 0.5 + ch * 0.8, frame * 3 + i * 17, 0.24); }
      if (ch >= 0.9) for (let i = 0; i < 3; i++) { const a = t * 7 + i * TAU / 3; rib.seg(px + Math.cos(a) * 0.8, 0.5 + i * 0.5, pz + Math.sin(a) * 0.8, px + Math.cos(a + 1.1) * 0.8, 0.9 + i * 0.5, pz + Math.sin(a + 1.1) * 0.8, 0.03, 0.15, BOLT[0], BOLT[1], BOLT[2], 0.1, 1.8, 1); }
    }
    for (const s of g.skies || []) { const k = clamp(s.t / (s.dur || 0.25)), r = (s.r || 1.9) * (1.5 - k * 0.7); gnd.put(G.RING, s.x, s.z, 0, r, r, 0, 0.1, BOLT[0], BOLT[1], BOLT[2], 0.4 + k * 0.5, 0.048); rib.seg(s.x, 9, s.z, s.x, 0.2, s.z, 0.01, 0.05 + k * 0.05, BOLT[0], BOLT[1], BOLT[2], 0, 0.5 + k, 0.6); }
    for (let i = strikes.length - 1; i >= 0; i--) { // 天雷：八節粗折線，往下越收越亮
      const s = strikes[i]; s.t += dt; if (s.t < 0) continue; const k = s.t / s.dur; if (k >= 1) { strikes.splice(i, 1); continue; }
      const near = Math.hypot(s.x - px, s.z - pz) < 2.2 ? 0.5 : 1 /* 劈在自己旁邊的淡一點 */, f = (1 - k) * (hash(frame + s.s) > 0.2 ? 1 : 0.5) * s.k * near, H = 11, n = 8, j0 = Math.floor(s.t / 0.07) * 3.1 + s.s; let qx = s.x + 1.6, qy = H, qz = s.z - 1.8;
      for (let j = 1; j <= n; j++) { const u = j / n, e = 1 - u, nx = s.x + 1.6 * e + (hash(j0 + j) - 0.5) * 1.5 * (e > 0 ? 1 : 0), ny = H * e + 0.05, nz = s.z - 1.8 * e + (hash(j0 + j * 2.3) - 0.5) * 1.1 * (e > 0 ? 1 : 0); rib.seg(qx, qy, qz, nx, ny, nz, 0.22 * s.k, 0.22 * s.k, BOLT[0], BOLT[1], BOLT[2], f * 2.2, f * 2.4, 1); if (!low && j > 2 && hash(j0 + j * 5) > 0.55) rib.seg(nx, ny, nz, nx + (hash(j0 + j * 7) - 0.5) * 2.4, ny - 1, nz + 0.3, 0.08, 0.01, BOLT[0], BOLT[1], BOLT[2], f * 1.5, 0, 0.8); qx = nx; qy = ny; qz = nz; }
      gnd.put(G.GLOW, s.x, s.z, 0, s.r * 1.25, s.r * 1.25, 0, 0, BOLT[0], BOLT[1], BOLT[2], f * 0.32 * X.fk(), 0.05);
    }
    // 殘電：炸過的地方還在爬，靠得近的互相接起來
    for (let i = statics.length - 1; i >= 0; i--) {
      const s = statics[i]; s.t += dt; const k = s.t / s.dur; if (k >= 1) { statics.splice(i, 1); continue; }
      if (hash(frame + s.s) < 0.25) continue; const f = (1 - k) * 0.95, a = hash(frame * 0.7 + s.s) * TAU, r = s.r * 0.85;
      zag(s.x + Math.cos(a) * r, 0.08, s.z + Math.sin(a) * r, s.x - Math.cos(a + 0.5) * r * 0.8, 0.1, s.z - Math.sin(a + 0.5) * r * 0.8, 0.085, BOLT, f * 1.2, frame * 2.7 + s.s, 0.3);
      if (!low && i > 0) { const q = statics[i - 1]; if (Math.hypot(q.x - s.x, q.z - s.z) < 4.5 && hash(frame * 1.7 + i) > 0.45) zag(s.x, 0.12, s.z, q.x, 0.12, q.z, 0.06, BOLT, f, frame * 4.1 + i * 9, 0.34); }
    }

    // ── 走火：圈邊一排火，越大越高；燒到最大時外面再轉一圈
    for (const r of g.rains) {
      if (r.hostile) continue; const x = r.follow ? px : r.x, z = r.follow ? pz : r.z, fade = sm(0, 0.3, r.t) * sm(0, 0.45, r.dur - r.t);
      if (r.core) {
        const u = clamp((r.r - 2.6) / 2.4), n = Math.round(r.r * (low ? 2.4 : 4.6)), top = u > 0.97;
        for (let i = 0; i < n; i++) { const h = hash(i * 3.7), a = i * TAU / n + h * 0.3, d = r.r * (0.93 + 0.06 * Math.sin(t * 2 + i)), fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d; cards.put(C.FLAME, fx, -0.05, fz, 0.7 + h * 0.35, (0.75 + u * 0.75) * (0.7 + h * 0.6) * fade, FIRE[0], FIRE[1], FIRE[2], 0.8 * fade, 0.75, h * 9 + i); }
        const m = low ? 4 : Math.round(r.r * r.r * 0.62); for (let i = 0; i < m; i++) { const h = hash(i * 7.1 + 2), a = i * 2.4 + Math.floor(t * 0.8 + h) * 1.7, d = Math.sqrt((i + 0.6) / m) * r.r * 0.85, fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d, life = (t * 0.8 + h) % 1; if (d < 1.7 || clear(g, fx, fz)) continue; cards.put(C.FLAME, fx, -0.05, fz, 0.8, (0.7 + h * 0.8) * Math.sin(life * Math.PI) * fade, FIRE[0], FIRE[1], FIRE[2], 0.75 * fade, 0.7, h * 9 + i); }
        gnd.put(G.RING, x, z, 0, r.r * 1.04, r.r * 1.04, 0, 0.045 + u * 0.03, FIRE[0], FIRE[1], FIRE[2], (0.55 + u * 0.4) * fade, 0.045);
        if (top) { const a = t * 2.2; for (let i = 0; i < 6; i++) { const b = a + i * TAU / 6, q = r.r * 1.12; rib.seg(x + Math.cos(b - 0.34) * q, 0.3, z + Math.sin(b - 0.34) * q, x + Math.cos(b) * q, 0.3, z + Math.sin(b) * q, 0.02, 0.2, FIRE[0], FIRE[1], FIRE[2], 0, 1.3 * fade, 0.6); } }
        if (dt > 0 && R() < dt * (10 + u * 26) * (low ? 0.4 : 1)) { const a = R() * TAU, d = Math.sqrt(R()) * r.r; parts.emit(x + Math.cos(a) * d, 0.3, z + Math.sin(a) * d, rr(-0.4, 0.4), rr(1.4, 3.4), rr(-0.4, 0.4), rr(0.6, 1.3), 0.09, 0.02, CELL.GLOW, 4.5, 1.4, 0.25, 1, 1, -0.5, 0.4); }
      } else if (r.small && id === 'walk') for (let i = 0; i < (low ? 1 : 3); i++) { const a = i * 2.1 + r.id, fx = x + Math.cos(a) * r.r * 0.45, fz = z + Math.sin(a) * r.r * 0.45; if (!clear(g, fx, fz)) cards.put(C.FLAME, fx, -0.05, fz, 0.95, (0.95 + hash(r.id + i) * 0.5) * fade, FIRE[0], FIRE[1], FIRE[2], 0.8 * fade, 0.8, hash(r.id * 3 + i) * 9); }
    }
    for (let i = rings.length - 1; i >= 0; i--) { // 噴火圈：一排火往外推
      const o = rings[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { rings.splice(i, 1); continue; }
      const u = 1 - (1 - k) ** 2, r = lerp(1.2, o.r, u), n = low ? 14 : 30, f = 1 - k * k; gnd.put(G.RING, o.x, o.z, 0, r * 1.06, r * 1.06, 0, 0.16, FIRE[0], FIRE[1], FIRE[2], f, 0.05);
      for (let j = 0; j < n; j++) { const a = j * TAU / n + o.r, h = hash(j * 3.3), fx = o.x + Math.cos(a) * r, fz = o.z + Math.sin(a) * r; if (!clear(g, fx, fz)) cards.put(C.FLAME, fx, -0.05, fz, 1.1 + u * 0.5, (1.5 + h * 1.1) * (0.5 + 0.5 * f), FIRE[0], FIRE[1], FIRE[2], 0.9 * f, 1, h * 9 + j); }
    }

    // ── 領屍：發狂的亡僕眼裡、背上都在冒光，跑過去留一道綠
    const thin = 1 / Math.max(1, Math.sqrt((g.thralls || []).length / 3)); // 擠在一起時每個都淡一點，才看得出是一群人
    if (id === 'lead') for (const th of g.thralls || []) {
      const x = ix(th), z = iz(th), s = th.scale || 1, mad = th.rage > 0 ? clamp(th.rage * 2) : 0; gnd.put(G.RING, x, z, 0, 0.72 * s, 0.72 * s, 0, 0.12, GREEN[0], GREEN[1], GREEN[2], 0.55, 0.045);
      if (!mad) continue;
      gnd.put(G.GLOW, x, z, 0, 1.7 * s, 1.7 * s, 0, 0, RAGE[0], RAGE[1], RAGE[2], 0.5 * mad * thin); cards.put(C.FLAME, x, 1.3 * s, z - 0.25, 0.7 * s, 1.1 * s, RAGE[0] * 0.7, RAGE[1] * 0.7, RAGE[2] * 0.7, 0.9 * mad * thin, 0.35, th.id % 9);
      const vx = th.x - (th.px ?? th.x), vz = th.z - (th.pz ?? th.z), v = Math.hypot(vx, vz); if (v > 0.02) for (const y of low ? [1] : [0.6, 1.25]) rib.seg(x - vx / v * 1.5, y * s, z - vz / v * 1.5, x, y * s, z, 0.01, 0.16, RAGE[0], RAGE[1], RAGE[2], 0, 1.3 * mad * thin, 0.3);
      if (!low && hash(frame + th.id) > 0.4) { const a = hash(frame * 1.3 + th.id) * TAU; zag(x + Math.cos(a) * 0.55, 0.2, z + Math.sin(a) * 0.5, x - Math.cos(a) * 0.3, 1.7 * s, z, 0.04, RAGE, 0.9 * mad, frame * 3 + th.id, 0.2); }
    }

    // ── 連斬：疊了幾層，背後就懸著幾片熔金刃；快斷了會閃
    if (id === 'chain' && p.streak > 0) {
      const n = Math.min(5, p.streak), left = clamp((p.streakT ?? 1.8) / 1.8), k = left < 0.3 ? 0.5 + 0.5 * Math.sin(t * 34) : 1, back = p.a + Math.PI;
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.5, a = back + o, d = 0.95, x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d, y = 1.15 + Math.cos(o) * 0.35 + Math.sin(t * 4 + i) * 0.04, L = 0.5 + n * 0.05, lx = Math.sin(a) * 0.34, lz = Math.cos(a) * 0.34; rib.seg(x - lx, y - L, z - lz, x, y, z, 0.01, 0.13, MOLTEN[0], MOLTEN[1], MOLTEN[2], 0.4 * k, 1.8 * k, 1); rib.seg(x, y, z, x + lx, y + L, z + lz, 0.13, 0.01, MOLTEN[0], MOLTEN[1], MOLTEN[2], 1.8 * k, 0.5 * k, 1); }
      gnd.put(G.RING, px, pz, 0, 1.35, 1.35, 0, 0.05 + n * 0.012, MOLTEN[0], MOLTEN[1], MOLTEN[2], 0.3 + left * 0.5, 0.046);
    }

    // ── 滾骨：殘影站在原地抖，圈收到腳下就炸
    for (const o of g.afters || []) {
      const k = clamp(o.t / (o.dur || 0.6)), r = o.r || 2.2, j = k * k * 0.14, jx = (hash(frame + o.id) - 0.5) * j, hot = 0.42 + k * 0.5;
      cards.put(C.GHOST, o.x + jx, 0, o.z, 1.5, 2.2, VIO[0] * hot, VIO[1] * hot, VIO[2] * hot, 1, 1, o.id % 7); cards.put(C.GHOST, o.x - jx * 2, 0, o.z - 0.05, 1.75 + k * 0.4, 2.4 + k * 0.2, VIO[0], VIO[1], VIO[2], 0.16, 1, o.id % 5);
      gnd.put(G.RING, o.x, o.z, 0, r, r, 0, 0.04, VIO[0], VIO[1], VIO[2], 0.5, 0.046); const s = lerp(r, 0.5, k); gnd.put(G.RING, o.x, o.z, 0, s, s, 0, 0.12, VIO[0], VIO[1], VIO[2], 0.5 + k * 0.5, 0.048); gnd.put(G.GLOW, o.x, o.z, 0, 1.6, 1.6, 0, 0, VIO[0], VIO[1], VIO[2], 0.16 + k * 0.3);
    }
    for (let i = pops.length - 1; i >= 0; i--) { const o = pops[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { pops.splice(i, 1); continue; } const f = (1 - k) ** 1.5, s = 1 + k * 1.3; if (!clear(g, o.x, o.z)) cards.put(C.GHOST, o.x, 0, o.z, 1.5 * s, 2.2 * s, VIO[0] * 1.5, VIO[1] * 1.5, VIO[2] * 1.5, f, 1, i); gnd.put(G.GLOW, o.x, o.z, 0, o.r, o.r, 0, 0, VIO[0], VIO[1], VIO[2], f * 0.7 * X.fk()); }
    for (const s of slams) s.t += dt;
    tablets.end();
  }
  return { event, update, glyph, clear() { strikes.length = statics.length = rings.length = picks.length = pops.length = slams.length = 0; for (const k in few) few[k] = 0; } };
}
