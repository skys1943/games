// 命中與擊殺特效：鏈雷＝電爬在身上、斬行＝熔金切線、火雨＝餘燼、起屍＝爪痕與骨片。份量由 hit-plan.js 決定。
import { CELL } from './fx-particles.js';
import { G, C } from './fx-batch.js';
import { tossOf, tossAt, tossTime, slide } from './hit-plan.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const MOLTEN = [2.3, 0.95, 0.24], BLOOD = [1.5, 0.1, 0.05], ARC = [0.42, 1.0, 1.6], CLAW = [0.3, 1.35, 0.42], EMBER = [3.6, 1.15, 0.22];
const BONE = [2.5, 2.15, 1.55], STONE = [1.3, 1.3, 1.45], CHAR = [0.12, 0.11, 0.11];
// 碎片跟著敵人的料走：[池子, 數量, 大小, 顏色]
const BITS = { crawler: [['bone', 2, 0.1, BONE]], ghoul: [['bone', 4, 0.12, BONE]], shield: [['bronze', 4, 0.13], ['bone', 2, 0.12, BONE]], caster: [['bone', 3, 0.11, BONE]], inkling: [], binder: [['bone', 2, 0.11, BONE]], statue: [['stone', 7, 0.18, STONE]], thief: [['bone', 3, 0.1, BONE]] };

export function createHitFx(X, { HUE, INKY, nums }) {
  const { parts, rib, decal, card, dust, flare, glow, debris, fly } = X, strokes = [], zaps = [], dying = [];
  const m_ = (n) => (X.low() ? Math.floor(n * 0.4) : X.n_(n)); // 低畫質四成以下
  const cap = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };
  const heightOf = (e) => (e.kind === 'crawler' ? 0.5 : e.boss || e.kind === 'bellking' || e.kind === 'scribe' || e.kind === 'nameless' ? 2.4 : 1.05);
  // 往 (dx,dz) 噴的扇形火星；spread 為全角
  const spray = (x, y, z, c, n, dx, dz, spread, v, s = 0.1, life = 0.32, up = 0.35, grav = 11) => { const a0 = Math.atan2(dx, dz); for (let i = m_(n); i > 0; i--) { const a = a0 + (R() - 0.5) * spread, u = rr(0.45, 1) * v; parts.emit(x, y + rr(-0.2, 0.2), z, Math.sin(a) * u, rr(-0.1, 1) * v * up, Math.cos(a) * u, life * rr(0.6, 1.4), s * rr(0.7, 1.2), s * 0.25, CELL.SPARK, c[0] * 2, c[1] * 2, c[2] * 2, 1, 1, grav, 1.6, 0, 0.11); } };
  const drops = (e, y, n, dx, dz, v) => { const c = INKY[e.kind] || [0.2, 0.012, 0.014]; for (let i = m_(n); i > 0; i--) parts.emit(e.x, y, e.z, dx * rr(0.4, 1) * v + rr(-1.2, 1.2), rr(0.8, 3.6), dz * rr(0.4, 1) * v + rr(-1.2, 1.2), rr(0.35, 0.6), rr(0.08, 0.15), 0.04, CELL.DROP, ...c, 0.95, 0, 14, 0.6, 0, 0.05); };
  const embers = (x, y, z, n, w = 0.35) => { for (let i = m_(n); i > 0; i--) parts.emit(x + rr(-w, w), y * rr(0.2, 1.1), z + rr(-w, w), rr(-0.3, 0.3), rr(1.4, 3), rr(-0.3, 0.3), rr(0.3, 0.6), 0.08, 0.015, CELL.GLOW, ...EMBER, 1, 1, -0.5, 0.7); };
  // 有方向的硬碎片，落地後兩秒內淡掉
  const shed = (set, x, y, z, n, dx, dz, spread, v, s, col) => { const a0 = Math.atan2(dx, dz); for (let i = m_(n); i > 0; i--) { const a = a0 + (R() - 0.5) * spread, u = rr(0.35, 1) * v; fly.push({ set, x, y: y + rr(-0.2, 0.3), z, vx: Math.sin(a) * u, vy: rr(2.2, 5), vz: Math.cos(a) * u, rx: R() * 6, ry: R() * 6, rz: R() * 6, w: rr(-14, 14), s: s * rr(0.6, 1.25), t: 0, dur: rr(1.2, 1.7), col, flat: set === 'bronze' ? 0.3 : 0 }); } cap(fly, 90); };
  // 一刀：中間粗兩頭尖。a→b，w 為半寬
  const cut = (ax, ay, az, bx, by, bz, w, c, dur, o = {}) => { strokes.push({ ax, ay, az, bx, by, bz, w, c, dur, t: -(o.delay || 0), bow: o.bow || 0, core: o.core ?? 1, k: o.k || 1 }); cap(strokes, 60); };
  const zap = (id, x, z, y0, y1, r, dur, n, delay = 0) => { zaps.push({ id, x, z, y0, y1, r, dur, n, t: -delay, s: R() * 99 }); cap(zaps, 24); };
  const body = (e) => (e.kind === 'crawler' ? [0.12, 0.75, 0.42] : e.boss ? [0.6, 3.4, 0.95] : [0.25, 1.75, 0.4]);

  const HIT = {
    bolt(e, y, big) {
      if (!big) { X.sparks(e.x, y, e.z, ARC, m_(2) && 2, 5, 0.07, 0.16, 6); return; }
      const [a, b, r] = body(e); zap(e.id, e.x, e.z, a, b, r, 0.13, 3); flare(e.x, y, e.z, ARC, 0.5, 0.07); X.sparks(e.x, y, e.z, ARC, 4, 6, 0.07, 0.16, 7);
      if (!e.dead) drops(e, y, 2, e.dx, e.dz, 1.5);
    },
    dash(e, y, big) {
      if (!big) { spray(e.x, y, e.z, MOLTEN, 3, e.dx, e.dz, 0.6, 9, 0.09, 0.26); return; }
      // 陡一點地劈過身體：刀光與殘影都是橫的，順著它們畫就看不出每人都挨了一刀。等刀光過去才亮
      const s = e.boss ? 1.7 : e.kind === 'crawler' ? 0.75 : 1, f = hash(e.id || 1) > 0.5 ? 1 : -1, H = 0.95 * s, L = 0.62 * s, z = e.z + 0.45;
      const A = [e.x - e.dx * L, Math.max(0.1, y + H * f), z - e.dz * L], B = [e.x + e.dx * L * 1.3, Math.max(0.1, y - H * f), z + e.dz * L * 1.3];
      cut(...A, ...B, 0.3, BLOOD, 0.36, { core: 0, delay: 0.03 }); cut(...A, ...B, 0.15, MOLTEN, 0.3, { delay: 0.03, k: 1.25 });
      spray(e.x + e.dx * 0.3, y, e.z + e.dz * 0.3, MOLTEN, 9, e.dx, e.dz, 0.65, 13, 0.15, 0.32); if (!e.dead) drops(e, y, 5, e.dx, e.dz, 5);
    },
    rain(e, y, big) { if (big) embers(e.x, y, e.z, 2); else if (R() < 0.5) embers(e.x, y, e.z, 1); },
    fire(e, y, big) {
      if (!big) { embers(e.x, y, e.z, 2); return; }
      for (let i = 0; i < 2; i++) card(C.FLAME, e.x + e.dx * (0.2 + i * 0.4) + rr(-0.15, 0.15), 0.1 + i * 0.2, e.z + e.dz * (0.2 + i * 0.4), { w: 0.9, h: 1.5 - i * 0.3, c: [1.9, 0.55, 0.1], dur: 0.32 + i * 0.1, grow: 0.7, a: 0.8, hot: 0.6 });
      for (let i = m_(2); i > 0; i--) parts.emit(e.x, y, e.z, e.dx * 2 + rr(-1, 1), rr(0.6, 1.6), e.dz * 2 + rr(-1, 1), 0.7, 0.6, 1.7, CELL.SMOKE, 0.09, 0.07, 0.06, 0.5, 0, -0.2, 1.8, rr(-1, 1));
      spray(e.x, y, e.z, EMBER.map((v) => v * 0.6), 6, e.dx, e.dz, 1.6, 7, 0.1, 0.45, 0.6);
    },
    claw(e, y, big) {
      if (!big) { X.sparks(e.x, y, e.z, CLAW, m_(2) && 2, 4, 0.07, 0.2, 8); return; }
      const f = hash((e.id || 1) + Math.floor(R() * 9)) > 0.5 ? 1 : -1, s = e.boss ? 1.6 : e.kind === 'crawler' ? 0.7 : 1; // 三道平行爪痕，正對鏡頭
      for (let i = -1; i < 2; i++) cut(e.x + (-0.42 * f + i * 0.2) * s, y + 0.5 * s, e.z + 0.42, e.x + (0.3 * f + i * 0.2) * s, Math.max(0.1, y - 0.45 * s), e.z + 0.42, 0.075, CLAW, 0.22, { delay: 0.015 * (i + 1), bow: 0.13 * f });
      for (let i = m_(3); i > 0; i--) parts.emit(e.x, y, e.z + 0.2, rr(-2.4, 2.4), rr(1, 3), rr(-1, 2.4), rr(0.35, 0.6), rr(0.07, 0.13), 0.04, CELL.SHARD, 0.5, 0.45, 0.34, 1, 0, 12, 0.8, rr(-9, 9)); if (!e.dead) drops(e, y, 2, e.dx, e.dz, 2);
    },
    bone(e, y, big) {
      if (!big) { spray(e.x, y, e.z, CLAW, 2, e.dx, e.dz, 1.2, 6, 0.08, 0.26); return; }
      card(C.FLAME, e.x + e.dx * 0.25, 0.1, e.z + e.dz * 0.25, { w: 1, h: 1.6, c: [0.22, 1, 0.3], dur: 0.36, grow: 0.5, a: 0.7, hot: 0.5 });
      spray(e.x, y, e.z, CLAW, 4, e.dx, e.dz, 1.4, 7, 0.09, 0.3); for (let i = m_(4); i > 0; i--) parts.emit(e.x, y, e.z, e.dx * rr(2, 6) + rr(-2, 2), rr(1.5, 4), e.dz * rr(2, 6) + rr(-2, 2), rr(0.4, 0.7), rr(0.1, 0.18), 0.06, CELL.SHARD, 0.55, 0.5, 0.38, 1, 0, 13, 0.6, rr(-12, 12));
    },
    name(e, y, big, c) { spray(e.x, y, e.z, c, big ? 6 : 2, e.dx, e.dz, 1.1, 7, 0.09, 0.3, 0.5); if (big && !e.dead) drops(e, y, 3, e.dx, e.dz, 3); },
    plain(e, y, big, c) { if (big) flare(e.x, y, e.z, c, e.crit ? 1.1 : 0.8, 0.09); spray(e.x, y, e.z, c, big ? 5 : 2, e.dx, e.dz, 2.2, 6, 0.09, 0.28); if (big && !e.dead) drops(e, y, 3, e.dx, e.dz, 2); },
  };

  // 四人以上的合併效果：整群只有一個
  const MANY = {
    bolt(o, g) { // 地上一片放電，把被打的人連起來
      decal(G.GLOW, o.x, o.z, { sx: o.r * 1.1, c: ARC, dur: 0.2, a: 0.3 }); const N = 9, q0 = R() * TAU, on = (i) => { const a = q0 + i / N * TAU, d = o.r * (0.75 + 0.25 * hash(i % N + q0)); return [o.x + Math.cos(a) * d, o.z + Math.sin(a) * d]; };
      for (let i = 0; i < N; i++) { const [x, z] = on(i), [x2, z2] = on(i + 1); if (Math.hypot((x + x2) / 2 - g.player.x, (z + z2) / 2 - g.player.z) > 1.3) zaps.push({ ground: 1, x, z, x2, z2, dur: 0.22, t: -0.03, s: R() * 99 }); }
      for (const q of o.pts.slice(0, 8)) zaps.push({ ground: 1, x: o.x, z: o.z, x2: q.x + (q.x - o.x) * 0.25, z2: q.z + (q.z - o.z) * 0.25, dur: 0.2, t: 0, s: R() * 99 });
    },
    dash(o) { // 一道長切線穿過整群，盡頭噴一把扇形火星
      let lo = 9, hi = -9; for (const q of o.pts) { const u = (q.x - o.x) * o.dx + (q.z - o.z) * o.dz; lo = Math.min(lo, u); hi = Math.max(hi, u); } lo -= 1.1; hi += 1.7;
      const A = [o.x + o.dx * lo, 0.75, o.z + o.dz * lo], B = [o.x + o.dx * hi, 1.25, o.z + o.dz * hi], k = X.fk();
      cut(...A, ...B, 0.34, BLOOD, 0.34, { core: 0, k }); cut(...A, ...B, 0.13, MOLTEN, 0.24, { k });
      spray(B[0] - o.dx, 1, B[2] - o.dz, MOLTEN, 14, o.dx, o.dz, 1.1, 14, 0.11, 0.36);
    },
    rain(o) { embers(o.x, 0.6, o.z, 3, o.r * 0.7); },
    fire(o) {
      decal(G.RING, o.x, o.z, { sx: o.r * 1.3, c: [1.8, 0.5, 0.1], dur: 0.36, p: 0.3, grow: 1, a: 0.8 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rr(-0.2, 0.2), q = o.r * 0.85; card(C.FLAME, o.x + Math.sin(a) * q, 0, o.z + Math.cos(a) * q, { w: 1.3, h: rr(1, 1.5), c: [1.7, 0.48, 0.09], dur: 0.45, grow: 0.6, a: 0.75 * X.fk(), hot: 0.5, t: -0.05 }); } dust(o.x, o.z, o.r * 0.6, 5, 4.5, [0.13, 0.1, 0.09], 0.45, 1.1);
    },
    bone(o) { decal(G.RING, o.x, o.z, { sx: o.r * 1.3, c: CLAW, dur: 0.36, p: 0.22, grow: 1, a: 0.8 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; shed('bone', o.x, 0.6, o.z, 1, Math.sin(a), Math.cos(a), 0.4, 8, 0.15, BONE); } },
    claw(o) { decal(G.RING, o.x, o.z, { sx: o.r * 1.1, c: CLAW, dur: 0.3, p: 0.12, grow: 1, a: 0.6 }); },
  };

  const KILL = {
    bolt(e, y, n) { // 燒焦的碎屑與一口黑煙
      for (let i = m_(n ? 7 : 2); i > 0; i--) parts.emit(e.x + rr(-0.2, 0.2), y, e.z + rr(-0.2, 0.2), e.dx * rr(0, 2.5) + rr(-1.8, 1.8), rr(1.5, 4.5), e.dz * rr(0, 2.5) + rr(-1.8, 1.8), rr(0.5, 0.9), rr(0.09, 0.2), 0.05, CELL.SHARD, 0.02, 0.022, 0.028, 1, 0, 11, 0.8, rr(-10, 10));
      if (n) for (let i = m_(3); i > 0; i--) parts.emit(e.x, y, e.z, rr(-0.5, 0.5), rr(0.6, 1.4), rr(-0.5, 0.5), 0.9, 0.4, 1.3, CELL.SMOKE, 0.05, 0.055, 0.065, 0.5, 0, -0.3, 1.4, rr(-1, 1));
    },
    dash(e, y, n) { // 順著刀向的扇形：骨片、血、熔金火星
      spray(e.x, y, e.z, MOLTEN, n ? 8 : 2, e.dx, e.dz, 0.9, 12, 0.1, 0.42); drops(e, y, n ? 6 : 2, e.dx, e.dz, 7);
    },
    rain(e, y, n) { // 化成灰往上飄
      embers(e.x, y, e.z, n ? 7 : 2, 0.4); for (let i = m_(n ? 7 : 2); i > 0; i--) parts.emit(e.x + rr(-0.4, 0.4), rr(0.1, 1) * y, e.z + rr(-0.35, 0.35), rr(-0.35, 0.35), rr(0.5, 1.5), rr(-0.3, 0.3), rr(0.9, 1.6), rr(0.07, 0.15), 0.03, CELL.SHARD, 0.17, 0.155, 0.15, 0.85, 0, -0.5, 0.8, rr(-4, 4));
      if (n) for (let i = m_(2); i > 0; i--) parts.emit(e.x, y * 0.5, e.z, rr(-0.2, 0.2), rr(0.7, 1.3), rr(-0.2, 0.2), 1.2, 0.5, 1.5, CELL.SMOKE, 0.12, 0.11, 0.105, 0.42, 0, -0.3, 0.8, rr(-0.8, 0.8));
    },
    fire(e, y, n) { spray(e.x, y, e.z, EMBER.map((v) => v * 0.6), n ? 7 : 2, e.dx, e.dz, 1.4, 8, 0.11, 0.6, 0.7); },
    claw(e, y, n) { sink(e, y, n ? 6 : 2); },
    bone(e, y, n) { sink(e, y, n ? 6 : 2); },
    name(e, y, n, c) { drops(e, y, n ? 5 : 1, e.dx, e.dz, 4); wisp(e, y, n ? 3 : 1, c); },
    plain(e, y, n, c) { drops(e, y, n ? 6 : 2, e.dx, e.dz, 3); wisp(e, y, n ? 3 : 1, c); },
  };
  const wisp = (e, y, n, c) => { for (let i = m_(n); i > 0; i--) parts.emit(e.x + rr(-0.2, 0.2), y, e.z + rr(-0.2, 0.2), rr(-0.3, 0.3), rr(1, 2.2), rr(-0.3, 0.3), rr(0.6, 1), 0.07, 0.01, CELL.GLOW, c[0] * 2, c[1] * 2, c[2] * 2, 0.9, 1, -0.6, 0.6); };
  // 綠光先散開再被吸回地面
  const sink = (e, y, n) => { decal(G.GLOW, e.x, e.z, { sx: 1.1, c: CLAW, dur: 0.7, a: 0.35 }); for (let i = m_(n); i > 0; i--) { const a = R() * TAU, d = rr(0.5, 1.1), T = rr(0.4, 0.6); parts.emit(e.x + Math.cos(a) * d, y + rr(0.2, 0.9), e.z + Math.sin(a) * d, -Math.cos(a) * d / T, -(y + 0.4) / T, -Math.sin(a) * d / T, T, 0.11, 0.03, CELL.GLOW, 0.5, 2.6, 0.8, 1, 1, 0, 0); } };

  function kill(k) {
    const y = k.kind === 'crawler' ? 0.35 : 0.8, pw = Math.max(0.5, Math.min(5, k.power || 1)), inky = INKY[k.kind];
    (KILL[k.style] || KILL.plain)(k, y, k.full, HUE[k.source] || [0.95, 1.08, 1.35]);
    if (k.full) parts.emit(k.x, y, k.z, k.dx * 1.5, 0.6, k.dz * 1.5, 0.5, 0.45, 1.4, CELL.PUFF, ...(k.style === 'rain' ? [0.05, 0.045, 0.045] : inky || [0.2, 0.016, 0.02]), 0.55, 0, 0, 2);
    // 硬碎片：重擊成扇形往外，起屍的散一地，火雨不外炸
    if (k.style !== 'rain') { const wide = k.style === 'dash' ? 0.95 : k.style === 'fire' ? 1.5 : k.style === 'bolt' ? 2.6 : TAU, v = k.heavy ? 5 + pw * 1.4 : 3 + pw * 0.6, add = k.style === 'claw' || k.style === 'bone' ? 2 : 0;
      for (const [set, n, s, col] of BITS[k.kind] || BITS.ghoul) shed(set, k.x, y, k.z, (k.full ? n : Math.ceil(n / 3)) + (set === 'bone' ? add : 0), k.dx, k.dz, wide, v, s, k.style === 'bolt' && set === 'bone' ? CHAR : col); }
    dying.push({ id: k.id, x: k.x, z: k.z, fx: k.fx, fz: k.fz, pw: Math.max(0.2, Math.min(5, k.power ?? 1)), o: tossOf(k.power ?? 1, k.style), style: k.style, full: k.full, t: 0, n: 0, crawl: k.kind === 'crawler' }); cap(dying, 24);
  }

  return {
    /** 這一格的命中。規劃見 hit-plan.js */
    play(plan, g, opt) {
      for (const h of plan.hits) {
        const c = HUE[h.source] || [0.95, 1.08, 1.35], y = heightOf(h);
        if (h.type === 'shieldBreak') { // 盾被撞開：鐵片順著刀向飛
          if (h.style === 'dash') HIT.dash({ ...h, dead: true }, 1.05, true); decal(G.RING, h.x, h.z, { sx: 1.4, c: [1.5, 1.0, 0.5], dur: 0.2, p: 0.12, grow: 1, a: 0.5 }); shed('bronze', h.x, 1, h.z, 8, h.dx, h.dz, 1.3, 9, 0.15); continue;
        }
        const soft = h.style === 'rain' || h.source === 'web';
        if (opt.numbers && nums.length < 60) nums.push({ x: h.x + rr(-0.35, 0.35), y: y + 0.7 + (h.num < 1 ? rr(-0.3, 0.3) : 0), z: h.z, n: h.dmg, t: 0, c, s: (h.crit ? 0.78 : soft ? 0.4 : h.source === 'toll' ? 0.42 : h.heavy ? 0.62 : 0.52) * (h.dmg > 60 ? 1.25 : 1) * h.num, dur: (soft ? 0.5 : 0.75) * (h.num < 1 ? 0.75 : 1), v: rr(1.4, 2.2) });
        HIT[h.style](h, y, h.full, c);
        if (h.full && !soft) { if (h.kind === 'bellking') spray(h.x, y, h.z, [1.9, 1.02, 0.3], 7, -h.dx, -h.dz, 2, 7, 0.09, 0.45, 0.6); else if (h.kind === 'scribe') for (let i = m_(5); i > 0; i--) parts.emit(h.x, y + 0.5, h.z, rr(-4, 4), rr(1, 5), rr(-3, 4), rr(0.4, 0.9), rr(0.15, 0.3), 0.08, CELL.SHARD, 0.4, 0.38, 0.27, 1, 0, 9, 1, rr(-8, 8)); }
      }
      for (const k of plan.kills) kill(k);
      for (const o of plan.merged) MANY[o.style]?.(o, g);
    },
    update(g, dt, frame) {
      for (let i = strokes.length - 1; i >= 0; i--) {
        const s = strokes[i]; s.t += dt; if (s.t < 0) continue; const k = s.t / s.dur; if (k >= 1) { strokes.splice(i, 1); continue; }
        // 前兩成時間拉開，之後從尾巴收掉
        const head = Math.min(1, 0.45 + k * 3), tail = Math.max(0, (k - 0.35) / 0.65) ** 2 * 0.85, w = s.w * (1 - k * 0.55), lum = s.k * (1 - k * k), N = 6;
        const at = (u) => { const b = Math.sin(u * Math.PI) * s.bow; return [s.ax + (s.bx - s.ax) * u + b, s.ay + (s.by - s.ay) * u + b * 0.4, s.az + (s.bz - s.az) * u]; }, wd = (j) => w * Math.sin(Math.PI * Math.min(1, j / N) ** 1.35);
        let P = at(tail); for (let j = 1; j <= N; j++) { const Q = at(tail + (head - tail) * j / N); rib.seg(...P, ...Q, wd(j - 1), wd(j), s.c[0], s.c[1], s.c[2], lum, lum, s.core); P = Q; }
      }
      for (let i = zaps.length - 1; i >= 0; i--) {
        const z = zaps[i]; z.t += dt; if (z.t < 0) continue; const k = z.t / z.dur; if (k >= 1) { zaps.splice(i, 1); continue; }
        const f = 1.25 * (1 - k * k) * (hash(frame + z.s) > 0.15 ? 1 : 0.5);
        if (z.ground) { X.zag(z.x, 0.1, z.z, z.x2, 0.1, z.z2, 0.055, ARC, f * 0.85 * X.fk(), z.s + frame * 3.7, 0.4, 0.8); continue; }
        const e = z.follow || g.enemies.find((q) => q.id === z.id); if (e) { z.x = e.x; z.z = e.z; }
        for (let a = 0; a < z.n; a++) { // 繞著身體往上爬的細電弧，45 毫秒換一次
          const s = z.s + frame * 5.3 + a * 17, a0 = a / z.n * TAU + hash(s) * 1.4, h0 = z.y0 + (z.y1 - z.y0) * hash(s + 1) * 0.5, h1 = h0 + (z.y1 - z.y0) * (0.35 + 0.3 * hash(s + 2)); let P = null;
          for (let j = 0; j <= 5; j++) { const u = j / 5, an = a0 + u * 2.1, r = z.r * (0.6 + 0.85 * hash(s + j * 3.1)), Q = [z.x + Math.cos(an) * r, h0 + (h1 - h0) * u + (hash(s + j * 7) - 0.5) * 0.4, z.z + Math.sin(an) * r + 0.1]; if (P) rib.seg(...P, ...Q, 0.05, 0.05, ARC[0], ARC[1], ARC[2], f, f, 0.9); P = Q; }
        }
      }
      for (let i = dying.length - 1; i >= 0; i--) {
        const d = dying[i], was = d.t; d.t += dt; if (d.t > 1.4) { dying.splice(i, 1); continue; }
        const tt = tossTime(d.t, d.o.stop), s = slide(tt, d.pw), x = d.x + d.fx * s, z = d.z + d.fz * s, y = tossAt(d.o, tt).y, hit = (T) => was < T && d.t >= T;
        if (d.style === 'bolt' && d.full) { d.at ||= {}; d.at.x = x + d.fx * 0.25; d.at.z = z + d.fz * 0.25; for (const [T, n] of [[0.24, 2], [0.5, 1]]) if (hit(T)) { const h = y + 0.75 * (1 - tossAt(d.o, tt).f); zap(d.id, x + d.fx * 0.25, z + d.fz * 0.25, 0.1 + h, 0.65 + h, 0.5, 0.1, n); zaps[zaps.length - 1].follow = d.at; } }
        if (d.style === 'fire' && d.full && d.t < 0.6 && dt > 0 && R() < dt * (X.low() ? 14 : 36)) { parts.emit(x + rr(-0.2, 0.2), y + rr(0.3, 0.9), z + rr(-0.2, 0.2), rr(-0.3, 0.3), rr(0.4, 1.4), rr(-0.3, 0.3), rr(0.25, 0.45), 0.5, 0.12, CELL.FLAME, 2.2, 0.6, 0.1, 0.8, 1, -1, 0.5, rr(-2, 2)); }
        if (d.style === 'rain' && d.full && d.t > 0.15 && d.t < 0.9 && dt > 0 && R() < dt * (X.low() ? 4 : 11)) embers(x, 0.3, z, 3, 0.45);
        if (d.o.turn && d.full && (hit(d.o.T) || hit(d.o.T2))) dust(x, z, 0.25, X.low() ? 1 : d.t < d.o.T2 ? 4 : 2, 2.2, [0.17, 0.16, 0.16], 0.42, 0.8);
      }
    },
    clear() { strokes.length = zaps.length = dying.length = 0; },
  };
}
