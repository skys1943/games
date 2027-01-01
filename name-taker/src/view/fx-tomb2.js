// 浸書墓的特效：水上的東西、書架、墨、裝訂線、捲軸牆、墨潮、落款連環爆、抄錄、除名，以及第二批裝備。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch, M, bake } from './stage-build.js';
import { bookcase, MOUND_H } from './stage-tomb2.js';
import { G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';
import { pool } from './fx-props.js';
import { makeGlyphs, CH } from './fx-glyph.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
export const JADE = [0.16, 1.35, 1.0], CINN = [1.65, 0.06, 0.13], PAPER = [1.25, 1.15, 0.85];
export const isBoss = (k) => k === 'bellking' || k === 'scribe' || k === 'nameless';
const SKILL = { bolt: [0.32, 0.85, 1.55], dash: [0.95, 1.08, 1.35], rain: [2.3, 0.68, 0.13], raise: [0.28, 1.15, 0.38], name: [1.9, 1.02, 0.3], name2: JADE, toll: [1.9, 1.02, 0.3], edict: JADE, roll: [0.8, 0.6, 1.5] };
const SH = 2.9, HEAD = 5.3;

export function createTomb2Fx(X) {
  const { scene, stage, time, parts, gnd, cards, rib, zag } = X, { FIRE, BOLT, STEEL, GREEN, GOLD } = X, water = stage.water, M_ = stage.mats;
  const gl = makeGlyphs(scene, time);
  // ── 實體：書架、浮紙、捲軸牆、安全的紙頁
  const B = new Batch(); bookcase(B, B, M(0, 0, 0.17), 2.2, SH, 7, { miss: 0.12, D: 0.4 }); bookcase(B, B, M(0, 0, -0.17, Math.PI), 2.2, SH, 19, { miss: 0.12, D: 0.4, back: false });
  const MAT = { wood: M_.shelfW, book: M_.shelfB, page: M_.shelfP }, shelf = Object.keys(B.b).map((k) => pool(scene, mergeGeometries(B.b[k]), MAT[k], 8, { colors: true }));
  const leaf = new THREE.PlaneGeometry(0.34, 0.46, 2, 3).rotateX(-Math.PI / 2); { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getZ(i) * 6) * 0.03 + p.getX(i) ** 2 * 0.5); leaf.computeVertexNormals(); }
  const LN = 72, leaves = pool(scene, bake(leaf, 'page', { tint: 0.9, uv: 1.1 }), M_.page, LN, { cast: false }), drift = Array.from({ length: LN }, (_, i) => ({ x: (hash(i) - 0.5) * 29, z: (hash(i + 50) - 0.5) * 21, a: hash(i + 90) * TAU, vx: 0, vz: 0, va: 0, s: 0.75 + hash(i + 130) * 0.75 }));
  const pn = new THREE.PlaneGeometry(1.12, 2.3, 2, 8); { const p = pn.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 2.3 + 0.5; p.setZ(i, (1 - v) ** 2 * -0.55 + Math.sin(v * 3.1) * 0.22 + v ** 3 * 0.35); p.setY(i, p.getY(i) + 1.15); } pn.computeVertexNormals(); }
  const lit = M_.page.clone(); lit.onBeforeCompile = M_.page.onBeforeCompile; lit.customProgramCacheKey = M_.page.customProgramCacheKey; lit.userData = M_.page.userData; lit.emissive = new THREE.Color(0.30, 0.27, 0.19); lit.emissiveMap = lit.map;
  const panels = pool(scene, bake(pn, 'page', { tint: 1.25, uv: 1.3 }), lit, 48, { colors: true }), rod = pool(scene, bake(new THREE.CylinderGeometry(0.11, 0.11, 2.9, 9), 'wood', { tint: 1.8 }), M_.wood, 8);
  const sg = new THREE.PlaneGeometry(3.3, 3.3, 8, 8).rotateX(-Math.PI / 2); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.max(Math.abs(x), Math.abs(z)) / 1.65; p.setY(i, Math.sin(x * 2.2 + z) * 0.03 + e ** 4 * 0.12); p.setX(i, x * (1 + 0.03 * Math.sin(z * 9))); p.setZ(i, z * (1 + 0.03 * Math.sin(x * 8 + 2))); } sg.computeVertexNormals(); }
  const sheets = pool(scene, bake(sg, 'page', { tint: 1.9, uv: 2.4 }), lit, 4, { cast: false });
  const all = [...shelf, leaves, panels, rod, sheets];

  const falls = new Map(), pops = [], steps = new Map(), cuts = [], splats = [];
  let last = null, booms = 0;
  const cap = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };
  const pop = (o) => { pops.push({ t: 0, dur: 0.6, s: 1, up: 1.6, c: JADE, grow: 1, y: 0.4, rot: 0, ...o }); cap(pops, 44); };
  // 濺起的墨：黑的，靠後面的光襯出來
  const ink = (x, y, z, n, v, up = 1, s = 0.2) => { for (let i = X.n_(n); i > 0; i--) { const a = R() * TAU, u = rr(0.25, 1) * v; parts.emit(x, y, z, Math.cos(a) * u, rr(0.5, 1.15) * v * up, Math.sin(a) * u, rr(0.45, 0.9), s * rr(0.6, 1.5), s * 0.3, CELL.DROP, 0.004, 0.012, 0.012, 1, 0, 15, 0.5, 0, 0.07); } };
  const puff = (x, z, r, n, a = 0.75) => { for (let i = X.n_(n); i > 0; i--) { const t = R() * TAU; parts.emit(x + Math.cos(t) * r * 0.4, rr(0.2, 0.8), z + Math.sin(t) * r * 0.4, Math.cos(t) * r * 1.4, rr(0.6, 2.2), Math.sin(t) * r * 1.4, rr(0.6, 1.1), rr(0.6, 1), rr(1.6, 2.4), CELL.SMOKE, 0.006, 0.02, 0.02, a, 0, -0.2, 2.6, rr(-0.8, 0.8)); } };
  const splash = (x, z, k = 1) => { if (!water.mesh.visible) return; water.ripple(x, z, k); for (let i = X.n_(5 * k); i > 0; i--) { const a = R() * TAU; parts.emit(x + Math.cos(a) * 0.25, water.y + 0.05, z + Math.sin(a) * 0.25, Math.cos(a) * rr(0.6, 2.2) * k, rr(1.2, 3) * Math.sqrt(k), Math.sin(a) * rr(0.6, 2.2) * k, rr(0.3, 0.5), rr(0.05, 0.1), 0.02, CELL.DROP, 0.12, 0.5, 0.46, 0.75, 0.4, 13, 0.4, 0, 0.06); } };
  const cellOf = (n) => ((n || 1) * 5 + 3) % 16;
  const paper = (x, y, z, n, v) => { for (let i = X.n_(n); i > 0; i--) { const a = R() * TAU; parts.emit(x, y, z, Math.cos(a) * rr(0.3, 1) * v, rr(0.4, 1.2) * v, Math.sin(a) * rr(0.3, 1) * v, rr(1, 2), rr(0.18, 0.34), rr(0.14, 0.2), CELL.SHARD, 0.40, 0.38, 0.27, 0.95, 0, 3.2, 1.9, rr(-7, 7)); } };

  function event(e, g, opt) {
    const { x, z } = e, p = g.player;
    switch (e.type) {
      case 'room': case 'tomb': falls.clear(); pops.length = 0; steps.clear(); cuts.length = 0; break;
      case 'water': if (e.rising) { for (let i = 0; i < 6; i++) splash(p.x + rr(-6, 6), p.z + rr(-4, 4), 1.5); X.wave(0, 0, 3, 17, 1.4, JADE, 0.4, 0.45); } break;
      case 'shock': {
        water.shock(x, z, 7, 0.95); X.light(x, 1.4, z, BOLT, 45, 0.5, 15); X.decal(G.RING, x, z, { sx: 7, c: BOLT, dur: 0.4, p: 0.14, grow: 1 });
        for (const q of (e.pts || []).slice(0, 14)) { X.bolts.push({ pts: [{ x, y: 0.5, z }, { x: q.x, y: 0.5, z: q.z }], t: 0, dur: 0.34, w: 0.13, s: R() * 99 }); X.decal(G.GLOW, q.x, q.z, { sx: 1.7, c: BOLT, dur: 0.3, a: 0.9 }); splash(q.x, q.z, 1.6); X.sparks(q.x, 0.5, q.z, BOLT, 8, 5, 0.09, 0.35); }
        if (e.self) { X.flare(p.x, 1, p.z, BOLT, 2, 0.16); X.sparks(p.x, 0.7, p.z, BOLT, 18, 6, 0.1, 0.4); } break;
      }
      case 'shelfFall': {
        falls.set(e.id, { t: 0, a: e.a, fire: e.fire, hit: false, x, z, len: e.len || 4 }); X.dust(x, z, 0.8, 8, 3, [0.13, 0.13, 0.11], 0.5, 1); paper(x, 2, z, 16, 3.5); break;
      }
      case 'split': puff(x, z, 0.8, 8); ink(x, 0.3, z, 16, 4); X.decal(G.RING, x, z, { sx: 1.6, c: JADE, dur: 0.35, p: 0.3, grow: 1 }); pop({ x, z, cell: 6, c: JADE, s: 0.7, up: 1.2, dur: 0.5 }); break;
      case 'inkBurn': X.card(C.FLAME, x, 0, z, { w: 1.7, h: 2, c: FIRE, dur: 0.6, grow: 0.4 }); X.card(C.FLAME, x + 0.5, 0, z + 0.2, { w: 1.1, h: 1.3, c: JADE, dur: 0.5 }); X.sparks(x, 0.3, z, FIRE, 8, 4, 0.09, 0.6, -1); break;
      case 'link': { const l = (g.links || []).find((q) => q.id === e.id); if (l) for (const [a, b] of [[l.x1, l.z1], [l.x2, l.z2]]) { X.decal(G.RING, a, b, { sx: 1.3, c: CINN, dur: 0.45, p: 0.25, grow: 1 }); X.flare(a, 1.1, b, CINN, 1.1, 0.16); } break; }
      case 'linkCut': X.flare(x, 1, z, STEEL, 2.2, 0.18); X.sparks(x, 1, z, CINN, 22, 7, 0.1, 0.55); X.light(x, 1.4, z, CINN, 34, 0.35, 9); cuts.push({ x, z, t: 0, dur: 0.5, a: R() * TAU }); cap(cuts, 6); break;
      case 'glyph': if (!e.hostile) { X.decal(G.GLOW, x, z, { sx: 1.2, c: JADE, dur: 0.3, a: 0.6 }); X.sparks(x, 0.15, z, JADE, 5, 2.4, 0.07, 0.45, 4); splash(x, z, 0.7); } else splash(x, z, 0.6); break;
      case 'glyphBoom': boom(e, x, z, g); break;
      case 'edictEnd': X.wave(p.x, p.z, 0.6, 5, 0.4, JADE, 0.9, 0.8); X.decal(G.RUNE, p.x, p.z, { sx: 2.2, c: JADE, dur: 0.7, y: 0.05 }); X.light(p.x, 2, p.z, JADE, 60, 0.4, 14); for (const k of g.glyphs || []) X.sparks(k.x, 0.2, k.z, JADE, 2, 2, 0.07, 0.4, -1); booms = 0; break;
      case 'copied': { const c = SKILL[e.skill] || JADE; pop({ x, z, y: HEAD + 0.6, cell: CH[e.skill] ?? 5, c, s: 2.6, grow: 1.7, up: 0.6, dur: 0.8 }); X.wave(x, z, 1, 9, 0.55, c, 1.4); X.light(x, 4, z, c, 110, 0.6, 18); X.sparks(x, HEAD, z, c, 40, 9, 0.13, 0.8); X.decal(G.RUNE, x, z, { sx: 4, c, dur: 1, y: 0.05 }); break; }
      case 'copyBreak': { const c = SKILL[last] || STEEL; X.flare(x, HEAD - 0.6, z, STEEL, 6, 0.22); for (let i = 0; i < 5; i++) pop({ x: x + rr(-0.6, 0.6), z: z + rr(-0.3, 0.3), y: HEAD - 0.4, cell: CH[last] ?? cellOf(i), c, s: 0.9, up: rr(-1, 2.6), dx: rr(-4, 4), dz: rr(-2, 3), rot: rr(-1, 1), spin: rr(-6, 6), dur: 0.8, grow: 0.6 }); ink(x, HEAD - 0.6, z, 44, 7, 0.7, 0.26); paper(x, 3.4, z, 26, 5); X.wave(x, z, 1, 9, 0.5, STEEL, 1.8); X.light(x, 3.5, z, STEEL, 130, 0.5, 18); X.decal(G.CRACK, x, z, { sx: 3.8, c: STEEL, dur: 3, p: 13, ember: 1 }); break; }
      case 'mine': { const c = SKILL[e.skill] || CINN; pop({ x, z, y: HEAD + 0.5, cell: CH[e.skill] ?? 5, c, s: 1.7, grow: 1.25, up: 0.4, dur: 0.9 }); X.light(x, 4, z, c, 50, 0.6, 14); break; }
      case 'scrolls': X.dust(x, z, 1.2, 10, 5, [0.05, 0.09, 0.09], 0.5, 1); paper(x, 3, z, 14, 5); break;
      case 'tide': if (e.on) { X.wave(x, z, 1, 16, 0.6, CINN, 0.9); X.light(p.x, 1.5, p.z, CINN, 46, 0.6, 16); for (let i = 0; i < X.n_(16); i++) { const a = R() * TAU, d = rr(3, 9); ink(p.x + Math.cos(a) * d, 0.1, p.z + Math.sin(a) * d * 0.8, 6, 5, 1.2, 0.26); } } else { X.wave(x, z, 1, 12, 1.1, [0.05, 0.18, 0.17], 1); for (const q of g.tide?.pages || []) { X.decal(G.RING, q.x, q.z, { sx: 3.2, c: PAPER, dur: 0.6, p: 0.2, grow: 1 }); X.light(q.x, 1.4, q.z, PAPER, 20, 0.6, 7); splash(q.x, q.z, 1.8); } } break;
      case 'erase': { const c = SKILL[e.skill] || STEEL; pop({ x: p.x, z: p.z, y: 3.2, cell: CH[e.skill] ?? 5, c, s: 1.5, grow: 1, up: 0.2, dur: 1 }); pop({ x: p.x, z: p.z, y: 3.2, cell: CH.cross, c: CINN.map((q) => q * 0.7), s: 1.9, grow: 0.9, up: 0.2, dur: 1.1, late: 0.12 }); X.wave(p.x, p.z, 0.5, 4, 0.4, CINN, 1); X.sparks(p.x, 1.6, p.z, CINN, 26, 6, 0.1, 0.6); X.light(p.x, 2, p.z, CINN, 60, 0.5, 12); ink(p.x, 1.6, p.z, 14, 4); break; }
      case 'unseal': pop({ x: p.x, z: p.z, y: 2.5, cell: CH[e.skill] ?? 5, c: SKILL[e.skill] || JADE, s: 1.1, grow: 2, up: 0.6, dur: 0.7 }); X.decal(G.RING, p.x, p.z, { sx: 2.6, c: SKILL[e.skill] || JADE, dur: 0.45, p: 0.25, grow: 1 }); X.sparks(p.x, 1.6, p.z, SKILL[e.skill] || JADE, 24, 5, 0.1, 0.7, -1); break;
      // ── 裝備
      case 'loopBoom': {
        const P = e.pts || []; if (P.length < 3) break; let ax = 0, az = 0; for (const v of P) { ax += v.x / P.length; az += v.z / P.length; } let r = 1; for (const v of P) r = Math.max(r, Math.hypot(v.x - ax, v.z - az));
        X.explode(ax, az, Math.min(6, r * 0.9), JADE, 1.8); X.wave(ax, az, 0.5, r * 1.4, 0.5, JADE, 2.4); X.light(ax, 2.5, az, JADE, 170, 0.8, 22); pop({ x: ax, z: az, y: 1.4, cell: 12, c: JADE, s: Math.min(6, r * 1.5), grow: 1.5, up: 2.4, dur: 1.1 });
        for (let i = 0; i < X.n_(34); i++) { const k = Math.floor(R() * P.length), A = P[k], Q = P[(k + 1) % P.length]; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } X.card(C.FLAME, ax + (A.x - ax) * u + (Q.x - ax) * v, 0, az + (A.z - az) * u + (Q.z - az) * v, { w: rr(0.9, 1.5), h: rr(1.6, 3), c: JADE, dur: rr(0.4, 0.9), t: -R() * 0.15, a: 0.9 }); } ink(ax, 0.5, az, 40, 9, 1, 0.3); break;
      }
      case 'bellAgain': X.wave(x, z, 0.8, 5, 0.4, GOLD, 1.7); X.decal(G.RING, x, z, { sx: 5, c: GOLD, dur: 0.45, p: 0.25, grow: 1 }); X.sparks(x, 0.8, z, GOLD, 24, 8, 0.1, 0.5); X.light(x, 2, z, GOLD, 80, 0.5, 13); break;
      case 'pallBreak': X.wave(x, z, 0.5, e.r || 4, 0.35, GOLD, 2); X.flare(x, 1.2, z, GOLD, 3, 0.18); X.debris('bronze', x, 1.2, z, 12, 6, 0.2, 0.9, 1.4); X.sparks(x, 1.2, z, GOLD, 34, 8, 0.11, 0.6); X.light(x, 1.8, z, GOLD, 80, 0.4, 12); break;
      case 'nail': X.sparks(x, 1.2, z, BOLT, 12, 4, 0.08, 0.4); X.decal(G.CRACK, x, z, { sx: 0.9, c: BOLT, dur: 1.6, p: 7, ember: 1 }); X.fly.push({ set: 'streak', x, y: 2.6, z: z - 0.5, x2: x, z2: z, c: BOLT, s: 0.12, t: 0, dur: 0.2 }); break;
      case 'coal': X.sparks(x, 0.4, z, FIRE, 8, 3, 0.08, 0.5, 3); break;
      case 'bindHurt': X.flare(x, 1, z, GREEN, 1, 0.12); X.sparks(x, 1, z, GREEN, 6, 4, 0.08, 0.35); break;
      case 'dashStart': case 'roll': splash(x, z, 1.3); break;
      case 'dashEnd': if (water.mesh.visible) { const n = 5; for (let i = 0; i <= n; i++) splash(lerp(e.x0, x, i / n), lerp(e.z0, z, i / n), 1.1); } break;
      case 'land': {
        splash(x, z, Math.min(3, 1 + (e.r || 1) * 0.4));
        if (e.move === 'quill') { const b = g.boss || p; for (const k of [-1, 0, 1]) { const a = b.a + k * 0.42, s = Math.sin(a), c = Math.cos(a); X.decal(G.CUT, x + s * 4.2, z + c * 4.2, { rot: a, sx: 0.75, sz: 4.2, c: CINN, dur: 2.2, ember: 1 }); for (let i = 0; i < 3; i++) X.fly.push({ set: 'streak', x: x + s, y: 0.9 + i * 0.3, z: z + c, x2: x + s * 8.4 + c * (i - 1) * 0.3, z2: z + c * 8.4 - s * (i - 1) * 0.3, c: i === 1 ? JADE : CINN, s: 0.2, t: -0.02 * i, dur: 0.3 }); for (let i = 1; i < 5; i++) ink(x + s * i * 1.9, 0.4, z + c * i * 1.9, 7, 4.5); } X.light(x + Math.sin(b.a) * 4, 1.5, z + Math.cos(b.a) * 4, CINN, 60, 0.35, 13); break; }
        if (e.move === 'hookline') { const b = g.enemies.find((q) => q.kind === 'binder' && Math.hypot(q.x - x, q.z - z) < 0.6); if (b) hooks.push({ x, z, a: b.a, t: 0, dur: 0.42 }); X.flare(x, 1.2, z, CINN, 1.2, 0.12); } break;
      }
      case 'take': case 'taken': steps.clear(); break;
      default:
    }
  }
  const hooks = [];

  // ── 落款炸開：字跳起來、墨往外潑、青綠的柱。連著炸時越後面越高
  function boom(e, x, z, g) {
    const c = e.hostile ? CINN : JADE, r = e.r || 1.9, n = e.n || 1, crowded = pops.length > 24;
    if (e.hostile || n % 2) X.decal(G.GLOW, x, z, { sx: r * 1.3, c, dur: 0.32, a: 0.42 }); if (e.hostile || n % 2) X.decal(G.RING, x, z, { sx: r * 1.1, c, dur: 0.32, p: 0.2, grow: 1, a: 0.6 }); splats.push({ x, z, s: r * rr(0.75, 0.95), t: 0, c, seed: R() * 9, rot: R() * TAU }); cap(splats, 30);
    if (e.hostile || n % 2) pop({ x, z, y: 0.5, cell: cellOf(n), c: c.map((q) => q * 0.62), s: r * (e.hostile ? 0.9 : 1.2), up: e.hostile ? 1.8 : 3.2, grow: 1.35, dur: e.hostile ? 0.5 : 0.7, rot: rr(-0.25, 0.25) });
    if (e.hostile || n % 3 === 0) X.card(C.PILLAR, x, 0, z, { w: r * 0.6, h: e.hostile ? 2.6 : 4.6, c, dur: 0.34, a: 0.5, hot: 0.7 }); ink(x, 0.3, z, crowded ? 12 : 18, 7, 1, 0.34); if (!crowded || n % 2) puff(x, z, r * 0.8, 4, 0.85); X.sparks(x, 0.4, z, c, crowded ? 6 : 12, 8, 0.11, 0.5);
    X.light(x, 1.6, z, c, e.hostile ? 30 : 42, 0.28, 10); splash(x, z, 1.6);
    if (!e.hostile && ++booms % 5 === 0) { X.wave(x, z, 0.5, 5, 0.4, JADE, 1.6); paper(x, 0.6, z, 5, 5); }
  }

  const v = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), mt = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1);
  function shelfAt(p, dt) {
    const f = falls.get(p.id), burn = p.burn > 0, dead = !!p.dead, k = dead ? (f ? clamp(f.t / 0.42) : 1) : 0, th = dead ? (k < 1 ? k ** 2.3 : 1 + (f && f.t < 0.7 ? Math.sin((f.t - 0.42) * 22) * 0.03 * (0.7 - f.t) * 3 : 0)) * 1.45 : burn ? Math.sin(time.value * 40) * 0.012 : 0;
    const a = p.fallA ?? f?.a ?? 0; v.set(Math.cos(a), 0, -Math.sin(a)); qa.setFromAxisAngle(v, th); qb.setFromAxisAngle(up, p.a || 0); qa.multiply(qb); const y = 0.1 + (dead ? k * 0.32 : 0); sc.set(1, 1 + 0.26 * k, 1); mt.compose(v.set(p.x, y, p.z), qa, sc);
    const char_ = dead && (f?.fire || burn) ? 0.38 : burn ? 0.75 : dead ? 0.8 : 1; for (const q of shelf) q.putM(mt, char_, char_, char_);
    if (f && dt > 0) { const was = f.t; f.t += dt; if (was < 0.42 && f.t >= 0.42) { const s = Math.sin(a), c = Math.cos(a); for (let i = 1; i < 5; i++) { X.dust(p.x + s * i, p.z + c * i, 0.9, 6, 4.5, [0.13, 0.14, 0.12], 0.55, 1.2); splash(p.x + s * i, p.z + c * i, 2); paper(p.x + s * i, 0.5, p.z + c * i, 9, 5); } X.debris('stone', p.x + s * 2.4, 0.3, p.z + c * 2.4, 8, 5, 0.2); X.decal(G.RING, p.x + s * 2, p.z + c * 2, { sx: 3.4, c: f.fire ? FIRE : PAPER, dur: 0.4, p: 0.25, grow: 1 }); X.light(p.x + s * 2, 1.5, p.z + c * 2, f.fire ? FIRE : PAPER, 40, 0.4, 10); } }
    const fire = burn && !dead ? 1 : dead && f?.fire ? Math.max(0, 1 - f.t / 4.5) : 0;
    if (fire > 0) { const s = Math.sin(a), c = Math.cos(a), ca = Math.cos(p.a || 0), sa = Math.sin(p.a || 0); for (let i = 0; i < 9; i++) { const h = hash(i + p.x), u = (i % 3 - 1) * 0.75, w = (Math.floor(i / 3) + h * 0.6) / 3; const x = dead ? p.x + s * w * 3.7 * k + c * u : p.x + ca * u, z = dead ? p.z + c * w * 3.7 * k - s * u : p.z - sa * u + 0.42, y = dead ? 0.5 + (1 - k) * w * 2.4 : 0.2 + w * 2.5; cards.put(C.FLAME, x, y, z, 1.0, (1.2 + h) * fire, 2.2, 0.66, 0.1, 0.95 * fire, 1, h * 9 + i); } gnd.put(G.GLOW, p.x + s * 1.6 * k, p.z + c * 1.6 * k, 0, 3, 3, 0, 0, FIRE[0], FIRE[1], FIRE[2], 0.6 * fire); if (dt > 0 && R() < dt * 5) X.light(p.x, 2, p.z + 0.6, FIRE, 34 * fire, 0.4, 10); if (dt > 0 && R() < dt * 26) parts.emit(p.x + rr(-0.9, 0.9), rr(0.6, 2.6), p.z + 0.3, rr(-0.5, 0.5), rr(1.5, 3.4), 0, rr(0.8, 1.6), 0.09, 0.02, CELL.GLOW, 5, 1.6, 0.3, 1, 1, -0.4, 0.4); }
  }

  function update(g, dt, alpha, opt, px, pz) {
    const t = time.value, frame = Math.floor(t / 0.045), on = water.mesh.visible, p = g.player, ix = (o) => lerp(o.px ?? o.x, o.x, alpha), iz = (o) => lerp(o.pz ?? o.z, o.z, alpha), wy = Math.max(0.03, on ? water.y : 0);
    for (const q of all) q.begin(); gl.flat.begin(); gl.up.begin();
    if (on && !opt.menu) {
      // 走過就起漣漪；水深時濺得更高
      const walk = (o, x, z, k) => { const s = steps.get(o.id ?? 'p'); if (!s) { steps.set(o.id ?? 'p', { x, z }); return; } if (Math.hypot(x - s.x, z - s.z) > (o === p ? 0.85 : 1.5)) { s.x = x; s.z = z; if (o === p || R() < 0.45) splash(x, z, k * (0.6 + water.level * 0.8)); } };
      walk(p, px, pz, 1); if (steps.size > 90) steps.clear(); for (const e of g.enemies) if (Math.abs(e.x - px) < 11 && Math.abs(e.z - pz) < 8) walk(e, e.x, e.z, isBoss(e.kind) ? 2.2 : 0.7);
      const n = X.low() ? 26 : LN; for (let i = 0; i < n; i++) {
        const o = drift[i], dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz), f = d < 1.5 ? (1.5 - d) * 5 : 0; o.vx += (dx / (d || 1) * f + Math.sin(t * 0.13 + i) * 0.05) * dt; o.vz += (dz / (d || 1) * f + Math.cos(t * 0.11 + i * 2) * 0.05) * dt; o.va += f * dt * (i % 2 ? 1.4 : -1.4); const q = Math.exp(-1.5 * dt); o.vx *= q; o.vz *= q; o.va *= q; o.x = clamp(o.x + o.vx * dt, -15.4, 15.4); o.z = clamp(o.z + o.vz * dt, -10.8, 10.8); o.a += o.va * dt;
        if (stage.pits.some((r) => o.x > r.x0 && o.x < r.x1 && o.z > r.z0 && o.z < r.z1) || stage.ground(o.x, o.z) > 0) continue; leaves.put(o.x, wy + 0.012 + Math.sin(t * 1.3 + i) * 0.008, o.z, Math.sin(t * 0.9 + i) * 0.05, o.a, 0, o.s);
      }
      // 半空緩緩落下的紙
      if (dt > 0 && R() < dt * (X.low() ? 1.2 : 3)) parts.emit(px + rr(-8, 8), rr(4, 6), pz + rr(-7, 5), rr(-0.4, 0.4), -0.6, rr(-0.3, 0.3), rr(4, 6), 0.26, 0.24, CELL.SHARD, 0.26, 0.29, 0.22, 0.9, 0, 0.12, 0.3, rr(-1.6, 1.6));
      if (dt > 0 && R() < dt * 7) parts.emit(px + rr(-10, 10), 0.2, pz + rr(-7, 6), rr(-0.15, 0.15), rr(0.15, 0.5), 0, rr(2, 3.5), 0.075, 0.02, CELL.GLOW, 0.3, 2.4, 1.8, 0.9, 1, -0.02, 0.1);
      if ((/^boss2/.test(g.room?.id || '') || g.boss?.kind === 'scribe') && !g.tide) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + t * 0.012; gl.flat.put(Math.sin(a) * 7.4, 0.05, Math.cos(a) * 7.4, 1.35, i, JADE[0] * 0.5, JADE[1] * 0.5, JADE[2] * 0.5, 0.34 + 0.12 * Math.sin(t * 0.9 + i * 1.7), 1, a + Math.PI, 0); }
    }
    for (const q of opt.menu ? [] : g.arena.props || []) if (q.kind === 'shelf') shelfAt(q, dt);

    // 墨灘：比水更黑、邊上泛青，會冒泡
    for (const k of g.inks || []) { const o = sm(0, 0.25, k.t) * sm(0, 0.8, (k.dur || 8) - k.t), r = (k.r || 1.1) * 1.15; gnd.put(G.INK, k.x, k.z, 0, r, r, sm(0, 0.4, k.t), 0, JADE[0], JADE[1], JADE[2], o, 0.04, 0, (k.id || 1) % 9); if (dt > 0 && R() < dt * 3) parts.emit(k.x + rr(-0.6, 0.6), wy + 0.05, k.z + rr(-0.6, 0.6), 0, rr(0.3, 0.9), 0, 0.6, 0.1, 0.16, CELL.GLOW, 0.15, 1.2, 0.9, 0.7, 1, 0, 0.4); }
    for (let i = splats.length - 1; i >= 0; i--) { const s = splats[i]; s.t += dt; if (s.t > 2.6) { splats.splice(i, 1); continue; } gnd.put(G.INK, s.x, s.z, s.rot, s.s, s.s, sm(0, 0.12, s.t), 0, s.c[0], s.c[1], s.c[2], 1 - sm(1.4, 2.6, s.t), 0.036, 0, s.seed, 0.35); }

    // 裝訂線：硃砂色的縫線，繃緊、打結，腳下各一個圈
    for (const l of g.links || []) {
      const a = g.enemies.find((e) => e.id === l.a), b = g.enemies.find((e) => e.id === l.b), x1 = a ? ix(a) : l.x1, z1 = a ? iz(a) : l.z1, x2 = b ? ix(b) : l.x2, z2 = b ? iz(b) : l.z2; if (x1 == null || x2 == null) continue;
      const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(4, Math.min(14, Math.ceil(L / 0.5))), o = sm(0, 0.25, l.t ?? 1);
      for (let w = 0; w < 2; w++) { let qx = x1, qy = 1.05, qz = z1; for (let i = 1; i <= n; i++) { const u = i / n, y = 1.05 - Math.sin(u * Math.PI) * 0.22 + Math.sin(u * L * 5 + t * 5 + w * 3.1) * 0.07, nx = lerp(x1, x2, u), nz = lerp(z1, z2, u); rib.seg(qx, qy, qz, nx, y, nz, w ? 0.05 : 0.085, w ? 0.05 : 0.085, CINN[0], CINN[1], CINN[2], 1.1 * o, 1.1 * o, w ? 0.5 : 0.25); qx = nx; qy = y; qz = nz; } }
      gnd.put(G.LINE, (x1 + x2) / 2, (z1 + z2) / 2, Math.atan2(x2 - x1, z2 - z1), 0.09, L / 2, 1, 0, CINN[0], CINN[1], CINN[2], 0.4 * o, 0.05, 0, 1); for (const [x, z] of [[x1, z1], [x2, z2]]) { gnd.put(G.RUNE, x, z, 0, 0.85, 0.85, 0, 0, CINN[0], CINN[1], CINN[2], 0.9 * o, 0.05, 0, 2); gl.up.put(x, 2.35, z, 0.42, CH.seal, CINN[0], CINN[1], CINN[2], 0.85 * o); }
    }
    for (let i = hooks.length - 1; i >= 0; i--) { const h = hooks[i]; h.t += dt; const k = h.t / h.dur; if (k >= 1) { hooks.splice(i, 1); continue; } const d = 9 * (k < 0.3 ? k / 0.3 : 1 - (k - 0.3) / 0.7), s = Math.sin(h.a), c = Math.cos(h.a); rib.seg(h.x, 1.2, h.z, h.x + s * d, 0.95, h.z + c * d, 0.05, 0.07, CINN[0], CINN[1], CINN[2], 1.3, 1.3, 0.4); rib.seg(h.x + s * Math.max(0, d - 1.1), 0.97, h.z + c * Math.max(0, d - 1.1), h.x + s * d, 0.95, h.z + c * d, 0.13, 0.02, 1.4, 1.5, 1.7, 1.5, 1.6, 1); gnd.put(G.CUT, h.x + s * d / 2, h.z + c * d / 2, h.a, 0.3, d / 2 + 0.1, 0, 0, CINN[0], CINN[1], CINN[2], 1 - k, 0.045); }
    for (let i = cuts.length - 1; i >= 0; i--) { const c = cuts[i]; c.t += dt; const k = c.t / c.dur; if (k >= 1) { cuts.splice(i, 1); continue; } for (const s of [-1, 1]) rib.seg(c.x + Math.cos(c.a) * s * 0.2, 1.05 - k, c.z + Math.sin(c.a) * s * 0.2, c.x + Math.cos(c.a) * s * (1.2 + k), 1.2 - k * 1.1, c.z + Math.sin(c.a) * s * (1.2 + k), 0.07, 0.02, CINN[0], CINN[1], CINN[2], 1 - k, 0.2, 0.4); }

    // 捲軸牆：從兩側壓過來，缺口兩端立著亮的木軸，地上一條安全的通道
    for (const s of g.scrolls || []) {
      const moving = s.t >= (s.wait || 0), rise = sm(0, Math.max(0.3, (s.wait || 0.5) * 0.8), s.t), x = ix(s) - (moving ? 0 : s.dir * (1 - rise) * 0.8), hw = s.gapW / 2, HH = g.arena.hh || 11, fade = sm(0, 0.18, (s.dur ?? 9) - s.t);
      for (let z = -HH + 0.45, j = 0; z < HH; z += 0.92, j++) { const d = Math.abs(z - s.gapZ); if (d < hw + 0.35 || s.holes?.some((o) => Math.abs(z - o.z) < o.w / 2)) continue; const h = hash(z * 3.1 + s.dir); panels.put(x + Math.sin(z * 1.1 + t * 3) * 0.08, (rise - 1) * 2.4, z, -0.12, (j % 2 ? 0.62 : Math.PI - 0.62) * 1, Math.sin(t * 5 + z * 0.8) * 0.05, 1.05, (0.95 + h * 0.16) * fade, 1, 1.7, 1.6, 1.3); if (moving && dt > 0 && R() < dt * 5) ink(x + s.dir * 0.5, 0.2, z, 2, 2.6, 0.8, 0.13); if (moving && R() < dt * 1.5) water.ripple(x, z, 1.1); }
      for (const k of [-1, 1]) { const z = s.gapZ + k * (hw + 0.02); rod.put(x, 1.35 - (1 - rise) * 2.6, z, 0, 0, 0, 1); cards.put(C.PILLAR, x, 0, z, 0.7, 3.6 * rise, JADE[0], JADE[1], JADE[2], 0.9 * fade, 0.8, k + 3); gnd.put(G.GLOW, x, z, 0, 1.3, 1.3, 0, 0, JADE[0], JADE[1], JADE[2], 0.8 * fade); }
      const far = 0.6, L = Math.abs(far * -s.dir - x) / 2; if (L > 0.3) gnd.put(G.LINE, (x + far * -s.dir) / 2, s.gapZ, Math.PI / 2 * s.dir, hw, L, (t * 0.7) % 1, 0, JADE[0], JADE[1], JADE[2], 0.42 * rise * fade, 0.045, 0, 1);
      for (const k of [-1, 1]) { const a = k < 0 ? -HH : s.gapZ + hw, b = k < 0 ? s.gapZ - hw : HH; const cut = (a, b) => { if (b - a > 0.4) { gnd.put(G.CUT, x + s.dir * 0.55, (a + b) / 2, 0, 0.5, (b - a) / 2, 0, 0, CINN[0], CINN[1], CINN[2], rise * fade, 0.05, 0, 3, 1.1); gnd.put(G.GLOW, x + s.dir * 1.1, (a + b) / 2, 0, 1.5, (b - a) / 2, 0, 0, CINN[0], CINN[1], CINN[2], 0.55 * rise * fade); } }; let from = a; for (const o of [...(s.holes || [])].sort((p, q) => p.z - q.z)) if (o.z + o.w / 2 > from && o.z - o.w / 2 < b) { cut(from, Math.min(b, o.z - o.w / 2)); from = o.z + o.w / 2; } cut(from, b); } // 火燒出的洞那一段沒有紅線
      if (dt > 0 && R() < dt * 5) X.light(x + s.dir, 1.6, rr(-6, 6), JADE, 16, 0.5, 8);
    }
    // 墨潮的安全紙頁
    if (g.tide) for (const [i, q] of (g.tide.pages || []).entries()) {
      const k = sm(0, 0.45, g.tide.t), r = q.r || 1.8, s = r / 1.8 * k; sheets.put(q.x, wy + 0.035 + Math.sin(t * 1.7 + i) * 0.015, q.z, Math.sin(t * 1.3 + i) * 0.012, hash(q.x + i) * TAU, 0, s); const pu = 0.75 + 0.25 * Math.sin(t * 6);
      gnd.put(G.RING, q.x, q.z, 0, r * 1.1 * k, r * 1.1 * k, 0, 0.08, PAPER[0] * 1.3, PAPER[1] * 1.3, PAPER[2] * 1.3, pu, wy + 0.1); cards.put(C.PILLAR, q.x, 0.1, q.z, 3.4, 2.1 * k, PAPER[0], PAPER[1], PAPER[2], 0.16 * pu, 0, i);
      if (dt > 0 && R() < dt * 5) parts.emit(q.x + rr(-1.4, 1.4), wy + 0.1, q.z + rr(-1.4, 1.4), 0, rr(0.6, 1.4), 0, 1, 0.09, 0.02, CELL.GLOW, 2.4, 2.2, 1.5, 0.9, 1, 0, 0.2);
    }
    if (g.tide?.on && dt > 0) for (let i = X.n_(2); i > 0; i--) { const x = px + rr(-9, 9), z = pz + rr(-6, 6); if (R() < dt * 26 && !(g.tide.pages || []).some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.4)) { ink(x, 0.1, z, 5, 3.6, 1.2, 0.2); parts.emit(x, 0.3, z, 0, 1.2, 0, 0.4, 0.7, 0.2, CELL.GLOW, 1.8, 0.12, 0.05, 0.6, 1, 0, 0); } }

    // 主角的落款：一路留下的青字，依序點亮等著炸
    const list = g.glyphs || []; for (const [i, k] of list.entries()) { const w = sm(0, 0.2, k.t), arm = k.boomT != null ? clamp(1 - k.boomT / 0.35) : 0, b = 0.85 + 0.2 * Math.sin(t * 5 - (k.n || i) * 0.7) + arm * 0.9, y = stage.ground(k.x, k.z) + Math.max(0.05, wy + 0.02), h = hash((k.n || i) * 1.3); gl.flat.put(k.x, y, k.z, 1.28 * (1 + arm * 0.35), cellOf(k.n || i), JADE[0] * b, JADE[1] * b, JADE[2] * b, 1, w, (h - 0.5) * 0.5, 0.95); gnd.put(G.GLOW, k.x, k.z, 0, 1.15 + arm, 1.15 + arm, 0, 0, JADE[0], JADE[1], JADE[2], 0.12 + arm * 0.22);
      const n = list[i + 1]; if (n && Math.hypot(n.x - k.x, n.z - k.z) < 1.6) gnd.put(G.LINE, (k.x + n.x) / 2, (k.z + n.z) / 2, Math.atan2(n.x - k.x, n.z - k.z), 0.05, 0.4, 1, 0, JADE[0], JADE[1], JADE[2], 0.5, 0.05); }
    if (g.player.write && list.length > 2) { const k = list[0], d = Math.hypot(px - k.x, pz - k.z); if (d < 2.4 && p.relics?.includes('loop')) gnd.put(G.RING, k.x, k.z, 0, 2, 2, 0, 0.1, JADE[0], JADE[1], JADE[2], 1, 0.06); }
    // 他寫在你腳後的字：硃砂，越快炸越亮
    for (const w of g.warns) if (w.glyph) { const k = clamp(w.t / (w.dur || 1.2)), b = 0.55 + k * k * 1.3, y = stage.ground(w.x, w.z) + Math.max(0.05, wy + 0.02); gl.flat.put(w.x, y, w.z, 1.35, cellOf(w.n), CINN[0] * b, CINN[1] * b, CINN[2] * b, 1, sm(0, 0.22, k), (hash(w.n || w.x) - 0.5) * 0.5, 0.95); gnd.put(G.RING, w.x, w.z, 0, w.r, w.r, 0, 0.07, CINN[0], CINN[1], CINN[2], 0.35 + k * 0.6, 0.05); gnd.put(G.GLOW, w.x, w.z, 0, w.r * k * 1.1, w.r * k * 1.1, 0, 0, CINN[0], CINN[1], CINN[2], 0.7 * k); }

    // 抄經王：舉筆時頭上慢慢寫出正在抄的那一招
    const b = g.boss; if (b?.kind === 'scribe' && !opt.menu) {
      const x = ix(b), z = iz(b), cp = b.copying || 0; if (b.copyOf) last = b.copyOf;
      if (cp > 0) {
        const c = SKILL[b.copyOf] || JADE, y = HEAD + 1.1 + cp * 0.2, s = 1.2 + cp * 0.65; gl.up.put(x, y, z, s, CH[b.copyOf] ?? 5, c[0] * 1.2, c[1] * 1.2, c[2] * 1.2, 1, 0.12 + cp * 0.95, Math.sin(t * 21) * 0.02 * cp, 0.95);
        parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 2.4 + cp, 2.4 + cp, CELL.GLOW, c[0], c[1], c[2], 0.07 + cp * 0.06, 1, 0, 0); gnd.put(G.WARN, x, z, 0, 2.6, 2.6, cp, 0, c[0], c[1], c[2], 0.95, 0.05, 0, 1); gnd.put(G.RUNE, x, z, 0, 3.3, 3.3, 0, 0, c[0], c[1], c[2], 0.9, 0.05, 0, 3);
        if (dt > 0) for (let i = X.n_(3); i > 0; i--) if (R() < dt * 34) { const T = rr(0.45, 0.7), sx = px + rr(-0.3, 0.3), sz = pz + rr(-0.3, 0.3); parts.emit(sx, 1.2, sz, (x - sx) / T, (y - 1.2) / T, (z - sz) / T, T, 0.14, 0.05, CELL.SPARK, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 1, 1, 0, 0, 0, 0.06); }
        if (dt > 0 && R() < dt * 9) X.light(x, 4.6, z - 1.8, c, 14 + cp * 22, 0.3, 13);
      } else if (b.copied && b.act !== 'kneel') { const c = SKILL[b.copied] || JADE; gl.up.put(x, HEAD + 0.75, z, 0.72, CH[b.copied] ?? 5, c[0], c[1], c[2], 0.75); }
      if (b.seal > 0) { const q = 1.15 + (1 - b.seal) * 0.4 + Math.sin(t * 7) * 0.05; gl.up.put(x + Math.sin(b.a) * 0.9, 2.5, z + Math.cos(b.a) * 0.9, q, CH.seal, CINN[0] * 1.1, CINN[1], CINN[2], 0.45 + b.seal * 0.55, 0.15 + b.seal * 0.85); rib.seg(px, 1.4, pz, x, 2.5, z, 0.03, 0.06, CINN[0], CINN[1], CINN[2], 0.35, 0.6, 0.2); }
      if (b.writeT > 0 && dt > 0 && R() < dt * 24) parts.emit(x + rr(-1.3, 1.3), rr(0.8, 2.4), z + rr(0, 1.2), rr(-1, 1), rr(-0.5, 0.5), rr(-1, 1), 0.6, 0.12, 0.03, CELL.GLOW, 3, 0.25, 0.08, 1, 1, 2, 0.5);
      if (b.move === 'mine' && b.copied === 'dash' && b.act === 'attack') { const s = Math.sin(b.a), c = Math.cos(b.a); for (let i = -1; i < 2; i++) rib.seg(x - s * 7 + c * i * 0.8, 1.4, z - c * 7 - s * i * 0.8, x + c * i * 0.8, 1.4, z - s * i * 0.8, 0.05, 0.6, STEEL[0], STEEL[1], STEEL[2], 0, 1.1, 0.4); }
    }
    if (p.sealed && !opt.menu) { const c = SKILL[p.sealed.skill] || STEEL, y = 2.75 + Math.sin(t * 3) * 0.05; gl.up.put(px, y, pz, 0.7, CH[p.sealed.skill] ?? 5, c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, 0.9); gl.up.put(px, y, pz + 0.01, 0.85, CH.cross, CINN[0], CINN[1], CINN[2], 1, 1, 0, 0.3); gnd.put(G.RING, px, pz, 0, 1.15, 1.15, 0, 0.1, CINN[0], CINN[1], CINN[2], 0.7, 0.05); }

    for (let i = pops.length - 1; i >= 0; i--) { const o = pops[i]; o.t += dt; const k0 = o.t - (o.late || 0); if (k0 < 0) continue; const k = k0 / o.dur; if (k >= 1) { pops.splice(i, 1); continue; } const u = 1 - (1 - k) ** 3, s = o.s * (0.55 + 0.45 * sm(0, 0.18, k)) * lerp(1, o.grow, u), f = (1 - k * k) * 1.5; gl.up.put(o.x + (o.dx || 0) * u * 0.5, o.y + o.up * u, o.z + (o.dz || 0) * u * 0.5, s, o.cell, o.c[0] * f, o.c[1] * f, o.c[2] * f, 1 - k * k * k, 1, o.rot + (o.spin || 0) * k * 0.4, 0.9); }

    // ── 裝備：刀氣、火種、同命線、留著的鐘、鐘罩
    const crowd = Math.max(1, (g.moons || []).length / 6), dim = 1 / crowd, MOON = g.player.core === 'chain' ? [2.1, 0.95, 0.28] : STEEL; // 連斬三級場上最多 24 道：超過六道就只留刃、變淡、不打燈
    for (const m of g.moons || []) { const x = ix(m), z = iz(m), f = sm(0, 0.06, m.t) * sm(0, 0.14, m.dur - m.t), w = m.w || 3.5, s = Math.sin(m.a), c = Math.cos(m.a); for (const [k, y, q] of crowd > 1 ? [[1, 0.8, 1.6 * Math.sqrt(dim)]] : [[1, 0.8, 1.6], [0.82, 0.55, 0.9]]) gnd.put(G.SLASH, x - s * w * 0.42, z - c * w * 0.42, m.a, w * 0.62 * k, w * 0.62 * k, 0.55, 2.7, MOON[0] * q, MOON[1] * q, MOON[2] * q * 1.1, f, y); gnd.put(G.GLOW, x, z, m.a, w * 0.6, 1.1, 0, 0, MOON[0], MOON[1], MOON[2], 0.8 * f * dim); if (dt > 0 && R() < dt * 40 * dim) parts.emit(x + c * rr(-1, 1) * w / 2, rr(0.2, 1.1), z - s * rr(-1, 1) * w / 2, -s * 2, rr(0, 1), -c * 2, 0.35, 0.1, 0.02, CELL.SPARK, 2, 2.3, 3, 1, 1, 3, 1, 0, 0.12); if (crowd <= 1 && dt > 0 && R() < dt * 9) X.light(x, 1.2, z, MOON, 26, 0.25, 8); }
    for (const o of g.coals || []) { const x = ix(o), z = iz(o), f = sm(0, 0.2, o.t) * sm(0, 0.8, (o.dur || 9) - o.t); cards.put(C.FLAME, x, 0.02, z, 0.6 * f, 0.95 * f, 2.2, 0.7, 0.12, 0.95 * f, 1.2, (o.id || 1) % 9); gnd.put(G.GLOW, x, z, 0, 0.95, 0.95, 0, 0, FIRE[0], FIRE[1], FIRE[2], 0.7 * f, wy + 0.02); gnd.put(G.RUNE, x, z, 0, 0.6, 0.6, 0, 0, FIRE[0], FIRE[1], FIRE[2], 0.8 * f, wy + 0.03, 0, 1); }
    for (const [i, l] of (g.binds || []).entries()) { if (l.x1 == null) continue; zag(l.x1, 1.1, l.z1, l.x2, 1.0, l.z2, 0.05, GREEN, 0.8, i * 13 + Math.floor(t * 6), 0.1, 0.4); gnd.put(G.LINE, (l.x1 + l.x2) / 2, (l.z1 + l.z2) / 2, Math.atan2(l.x2 - l.x1, l.z2 - l.z1), 0.07, Math.hypot(l.x2 - l.x1, l.z2 - l.z1) / 2, 1, 0, GREEN[0], GREEN[1], GREEN[2], 0.45, 0.05, 0, 1); }
    if (p.pall > 0 || p.pall?.t != null) { cards.put(C.PILLAR, px, 0, pz, 2.2, 2.9, GOLD[0], GOLD[1], GOLD[2], 0.3, 0.2, 2); for (let i = 0; i < 3; i++) gnd.put(G.RING, px, pz, 0, 1.15 - i * 0.18, 1.15 - i * 0.18, 0, 0.1, GOLD[0], GOLD[1], GOLD[2], 0.7, 0.1 + i * 0.75); }
    for (const q of all) q.end(); gl.flat.end(); gl.up.end();
  }
  return { event, update, clear() { falls.clear(); pops.length = 0; steps.clear(); cuts.length = hooks.length = splats.length = 0; last = null; water.clear(); } };
}
export { MOUND_H };
