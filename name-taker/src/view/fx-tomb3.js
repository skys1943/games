// 無面墓的特效：倒影、蒙面、崩階、石化、偷名、奪（抓取、繞身、甩出），以及無名王的各招。
import * as THREE from 'three';
import { G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';
import { pool } from './fx-props.js';
import { makeGlyphs, CH } from './fx-glyph.js';
import { JADE } from './fx-tomb2.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const RIP = [1.25, 1.0, 1.75], SHADE = [0.72, 0.52, 1.35], DUST3 = [0.15, 0.14, 0.19], EDGE = [0.105, 0.09, 0.145];
const NAMES = { toll: [CH.toll, [1.9, 1.02, 0.3]], edict: [CH.edict, JADE], seize: [CH.seize, RIP], stele: [CH.stele, [2, 1.08, 0.32]] };
const SKILL = { bolt: [0.32, 0.85, 1.55], dash: [0.95, 1.08, 1.35], rain: [2.3, 0.68, 0.13], raise: [0.28, 1.15, 0.38] };

// 名刃：一片撕下來的名牌，一頭尖
function bladeGeo() { const s = new THREE.Shape([[-0.13, -0.42], [0.13, -0.36], [0.16, 0.18], [0, 0.62], [-0.15, 0.22]].map((p) => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); g.translate(0, 0, -0.025); g.rotateX(Math.PI / 2); return g; }

export function createTomb3Fx(X) {
  const { scene, stage, time, parts, gnd, cards, rib, zag } = X, { BOLT, STEEL, FOE, RED } = X;
  const gl = makeGlyphs(scene, time), knives = pool(scene, bladeGeo(), new THREE.MeshBasicMaterial({ color: 0xffffff }), 60, { cast: false, colors: true });
  const pops = [], pulls = []; let rush = null, last = null;
  const cap = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };
  const pop = (o) => { pops.push({ t: 0, dur: 0.7, s: 1, up: 1.6, c: RIP, y: 1.4, rot: 0, ...o }); cap(pops, 30); };
  /** 一個名字從這裡被扯到那裡：to 是會動的東西 */
  const pull = (x, y, z, to, ty, cell, c, dur = 0.5, s = 1) => { pulls.push({ x, y, z, to, ty, cell, c, t: 0, dur, s, side: R() < 0.5 ? 1 : -1 }); cap(pulls, 16); };
  const chips = (x, y, z, n, c, v = 5) => { for (let i = X.n_(n); i > 0; i--) { const a = R() * TAU; parts.emit(x, y, z, Math.cos(a) * rr(0.3, 1) * v, rr(0.3, 1.1) * v, Math.sin(a) * rr(0.3, 1) * v, rr(0.5, 1.1), rr(0.12, 0.3), 0.08, CELL.SHARD, c[0], c[1], c[2], 1, 0, 9, 0.8, rr(-9, 9)); } };
  const smoke = (x, z, r, n, c = [0.05, 0.035, 0.09]) => { for (let i = X.n_(n); i > 0; i--) { const a = R() * TAU; parts.emit(x + Math.cos(a) * r * 0.4, rr(0.2, 1.8), z + Math.sin(a) * r * 0.4, Math.cos(a) * r, rr(0.5, 2), Math.sin(a) * r, rr(0.5, 1), rr(0.5, 0.9), rr(1.4, 2.2), CELL.SMOKE, c[0], c[1], c[2], 0.7, 0, -0.3, 2.4, rr(-0.8, 0.8)); } };

  function event(e, g) {
    const { x, z } = e, p = g.player, b = g.boss;
    switch (e.type) {
      case 'mirrorCast': X.decal(G.RING, x, z, { sx: 1.7, c: SHADE, dur: 0.35, p: 0.25, grow: 1 }); X.flare(x, 1.3, z, SHADE, 1.1, 0.12); break;
      case 'veilBlock': { // 打不到：招從他身上滑開，同時點亮倒影
        X.decal(G.RING, x, z, { sx: 1.5, c: SHADE, dur: 0.35, p: 0.35, grow: 1 }); smoke(x, z, 0.7, 4); X.flare(x, 1.2, z, SHADE, 1.3, 0.12);
        const m = g.mirror; if (m && time.value - (event.v || -9) > 0.5) { event.v = time.value; X.decal(G.RING, m.x, m.z, { sx: 2.6, c: RIP, dur: 0.6, p: 0.2, grow: 1 }); pop({ x: m.x, z: m.z, y: 2.5, up: 0.5, cell: CH.shade, c: RIP, s: 1 }); } break;
      }
      case 'tileCrack': X.dust(x, z, 1.8, 10, 1.6, DUST3, 0.5, 1); X.debris('stone', x, 0, z, 4, 2.6, 0.13); break;
      case 'tileDown': for (let i = 0; i < 4; i++) { const a = i * 1.57; X.dust(x + Math.cos(a) * 2.2, z + Math.sin(a) * 2.4, 0.8, 5, 2.4, DUST3, 0.6, 1.4); } X.debris('stone', x, 0, z, 12, 5, 0.26); X.decal(G.GLOW, x, z, { sx: 3.6, c: RED, dur: 0.3, a: 0.6 }); break;
      case 'tileRise': X.dust(x, z, 2.4, 10, 1.8, DUST3, 0.45, 1); break;
      case 'fallHurt': smoke(x, z, 1.4, 14); X.flare(p.x, 1.2, p.z, STEEL, 2.4, 0.2); X.decal(G.RING, p.x, p.z, { sx: 2.6, c: STEEL, dur: 0.5, p: 0.22, grow: 1 }); for (let i = 0; i < 3; i++) X.fly.push({ set: 'streak', x: x + (i - 1) * 0.3, y: 0.2, z, x2: p.x + (i - 1) * 0.2, z2: p.z, c: STEEL, s: 0.12, t: -0.03 * i, dur: 0.35 }); break;
      case 'stone': X.decal(G.RING, x, z, { sx: 1.3, c: e.on ? [0.9, 0.9, 1.0] : SHADE, dur: 0.3, p: 0.25, grow: 1 }); if (e.on) { X.dust(x, z, 0.4, 7, 1.8, [0.3, 0.3, 0.33], 0.5, 0.8); chips(x, 1.3, z, 4, [0.32, 0.32, 0.36], 2); } else X.dust(x, z, 0.4, 3, 1.4, DUST3, 0.4, 0.6); break;
      case 'crackStone': X.flare(x, 1.4, z, STEEL, 3, 0.18); X.decal(G.CRACK, x, z, { sx: 2.4, c: RIP, dur: 2.6, p: 11, ember: 1 }); X.decal(G.RING, x, z, { sx: 3, c: STEEL, dur: 0.35, p: 0.3, grow: 1 }); X.debris('stone', x, 1.3, z, 16, 7, 0.24, 1.1, 1); chips(x, 1.4, z, 12, [0.4, 0.4, 0.45], 6); X.sparks(x, 1.4, z, STEEL, 24, 9, 0.1, 0.5); X.light(x, 1.6, z, STEEL, 50, 0.35, 10); break;
      case 'steal': { const c = SKILL[e.skill] || RIP, q = g.enemies.find((o) => o.id === e.id) || e; pull(p.x, 1.5, p.z, q, 2.2, CH[e.skill] ?? 20, c, 0.35, 1.1); X.decal(G.RING, p.x, p.z, { sx: 2, c: RED, dur: 0.35, p: 0.3, grow: 1 }); smoke(p.x, p.z, 0.8, 8); break; }
      case 'stealBack': { const c = SKILL[e.skill] || RIP; pull(x, 1.4, z, p, 1.6, CH[e.skill] ?? 20, c, 0.4, 1.5); X.wave(p.x, p.z, 0.4, 3.4, 0.45, c, 1.4); X.decal(G.RUNE, p.x, p.z, { sx: 2.2, c, dur: 0.9, y: 0.05 }); X.sparks(x, 1, z, c, 26, 7, 0.1, 0.6); X.light(p.x, 2, p.z, c, 46, 0.6, 10); break; }
      case 'seizeCast': { // 五道爪痕扯回來，名牌跟著飛到身邊
        const a = e.a ?? p.a, L = g.mirror ? [[x, z, a, 1], [-x, z, -a, 0.55]] : [[x, z, a, 1]];
        for (const [cx, cz, q, k] of L) { const c = RIP.map((v) => v * k); if (!p.relics?.includes('maw')) X.decal(G.CONE, cx, cz, { rot: q, sx: 7, c: c.map((v) => v * 0.55), dur: 0.32, p: 1.571, fillT: 1, y: 0.05 }); X.decal(G.SLASH, cx, cz, { rot: q, sx: 6.6, c: c.map((v) => v * 1.3), dur: 0.3, p: 1.7, y: 0.9, lin: 1 });
          for (let i = 0; i < 7; i++) { const w = q + (i - 3) * 0.23, s = Math.sin(w), d = Math.cos(w); X.fly.push({ set: 'streak', x: cx + s * 7, y: 1.5 - Math.abs(i - 3) * 0.2, z: cz + d * 7, x2: cx + s * 0.8, z2: cz + d * 0.8, c, s: i % 2 ? 0.09 : 0.2, t: -0.012 * i, dur: 0.3 }); } }
        X.flare(x, 1.4, z, RIP, 2.4, 0.16); X.light(x + Math.sin(a) * 2.5, 1.8, z + Math.cos(a) * 2.5, RIP, 60, 0.4, 13); break;
      }
      case 'die': if (e.source === 'seize') { pull(x, 1.2, z, p, 1.3, (Math.abs(e.id | 0) * 5) % 16, RIP, rr(0.24, 0.4), 0.95); chips(x, 1, z, 5, [0.5, 0.45, 0.62], 4); } break;
      case 'bladeFly': { const a = e.a ?? p.a; X.decal(G.SLASH, x, z, { rot: a, sx: 3, c: RIP, dur: 0.22, p: 2.4, y: 1, lin: 1 }); X.decal(G.RING, x, z, { sx: 3, c: RIP, dur: 0.3, p: 0.25, grow: 1 }); X.sparks(x, 1.2, z, RIP, 20, 9, 0.1, 0.35, 4, Math.sin(a) * 0.8, Math.cos(a) * 0.8); X.light(x, 1.6, z, RIP, 46, 0.3, 11); break; }
      case 'bladeHit': X.flare(x, 1.1, z, RIP, 1.0, 0.1); X.sparks(x, 1.1, z, RIP, 5, 6, 0.08, 0.3); break;
      case 'seized': { const [cell, c] = NAMES[e.id] || NAMES.seize; pull(x, 1.6, z, b || e, 4.0, cell, c, 0.55, 2); for (let i = 0; i < 2; i++) X.wave(x, z, 0.5, 4 + i * 2, 0.4, RED, 1.4, 1, i * 0.07); X.decal(G.CRACK, x, z, { sx: 2.6, c, dur: 2.4, p: 11, ember: 1 }); X.sparks(x, 1.4, z, c, 44, 9, 0.12, 0.7); X.light(x, 2, z, c, 80, 0.6, 14); break; }
      case 'takeBack': { const [cell, c] = NAMES[e.id] || NAMES.seize; pull(x, 3.4, z, p, 1.8, cell, c, 0.45, 2.3); X.flare(x, 2.6, z, c, 5, 0.22); X.wave(x, z, 0.8, 8, 0.5, c, 2); X.wave(x, z, 0.5, 5.4, 0.55, STEEL, 1.2, 1, 0.08); X.decal(G.CRACK, x, z, { sx: 4, c, dur: 3.4, p: 13, ember: 1 }); X.sparks(x, 2.6, z, c, 70, 12, 0.14, 0.9); chips(x, 2.4, z, 12, [0.5, 0.42, 0.6], 6); X.light(x, 3, z, c, 120, 0.7, 18); break; }
      case 'hit': if (b?.held && e.id === b.id && e.source !== 'dash' && time.value - (event.g || -9) > 0.16) { // 他拿你的名擋著：招打在名牌上濺開
        event.g = time.value; const [cell, c] = NAMES[b.held] || NAMES.seize, a = Math.atan2(p.x - b.x, p.z - b.z), hx = b.x + Math.sin(a), hz = b.z + Math.cos(a); X.decal(G.SLASH, b.x, b.z, { rot: a, sx: 1.9, c, dur: 0.22, p: 1.9, y: 1.7 }); X.flare(hx, 2.1, hz, c, 1.7, 0.12); X.sparks(hx, 2.1, hz, c, 9, 6, 0.09, 0.3, 11, Math.sin(a) * 0.6, Math.cos(a) * 0.6); pop({ x: hx, z: hz, y: 2, up: 0.15, cell, c, s: 1.5, dur: 0.25 }); } break;
      case 'held': { const [cell, c] = NAMES[e.id] || NAMES.seize; X.decal(G.RUNE, x, z, { sx: 3, c, dur: 1, y: 0.05 }); X.wave(x, z, 0.5, 3, 0.4, c, 1.1); pop({ x, z, y: 4.4, up: 0.6, cell, c, s: 2.4, dur: 0.6 }); break; }
      case 'shades': smoke(x, z, 1.6, 14); X.wave(x, z, 0.6, 7, 0.4, SHADE, 1.3); for (const s of g.shades || []) { X.fly.push({ set: 'streak', x, y: 1.4, z, x2: s.x, z2: s.z, c: SHADE, s: 0.4, t: 0, dur: 0.34 }); smoke(s.x, s.z, 1.1, 9); } break;
      case 'shadeBreak': smoke(x, z, 1.4, 14); chips(x, 1.6, z, 12, [0.3, 0.22, 0.45], 6); X.decal(G.RING, x, z, { sx: 2.4, c: SHADE, dur: 0.35, p: 0.25, grow: 1 }); X.sparks(x, 1.6, z, SHADE, 20, 7, 0.1, 0.5); break;
      case 'blank': X.wave(x, z, e.on ? 14 : 0.5, e.on ? 0.6 : 15, 0.5, e.on ? [0.5, 0.36, 0.9] : RIP, 1.3); if (e.on) smoke(x, z, 2, 16, [0.012, 0.01, 0.02]); else X.light(x, 3, z, RIP, 90, 0.6, 18); break;
      case 'land': if (b?.kind === 'nameless' && !e.hostileProp) {
        if (e.move === 'lunge') { X.dust(x, z, 0.5, 10, 3.5, DUST3); X.flare(x, 1.5, z, FOE, 2, 0.12); }
        else if (e.move === 'flurry') { const n = e.n || 0; X.decal(G.SLASH, x, z, { rot: b.a, sx: 4.1, c: FOE.map((v) => v * (n === 2 ? 1.8 : 1.4)), dur: n === 2 ? 0.34 : 0.24, p: n === 2 ? 2.6 : 2.2, y: n === 1 ? 1.5 : 1, tilt: 0, lin: 1 }); X.decal(G.SLASH, x, z, { rot: b.a, sx: 3.4, c: SHADE, dur: 0.2, p: 2.1, y: 1.2, lin: 1 }); if (n === 2) { X.decal(G.CRACK, x + Math.sin(b.a) * 2.4, z + Math.cos(b.a) * 2.4, { sx: 2.6, c: FOE, dur: 2.4, p: 10, ember: 1 }); X.debris('stone', x + Math.sin(b.a) * 2.4, 0.1, z + Math.cos(b.a) * 2.4, 8, 6, 0.2); } X.sparks(x + Math.sin(b.a) * 2, 1.2, z + Math.cos(b.a) * 2, FOE, 14, 8, 0.1, 0.4); X.light(x + Math.sin(b.a) * 2, 1.6, z + Math.cos(b.a) * 2, FOE, 34, 0.25, 9); }
        else if (e.move === 'seize') { for (let i = 0; i < 9; i++) { const w = b.a + (i - 4) * 0.21, s = Math.sin(w), d = Math.cos(w); X.fly.push({ set: 'streak', x: x + s * 7.2, y: 1.7 - Math.abs(i - 4) * 0.16, z: z + d * 7.2, x2: x + s, z2: z + d, c: i % 2 ? RED : RIP, s: i % 2 ? 0.14 : 0.26, t: -0.01 * i, dur: 0.34 }); } X.decal(G.SLASH, x, z, { rot: b.a, sx: 7, c: RED, dur: 0.3, p: 1.75, y: 1, lin: 1 }); X.light(x + Math.sin(b.a) * 3, 2, z + Math.cos(b.a) * 3, RIP, 60, 0.35, 13); }
      } else if (e.move === 'smash') X.debris('stone', x, 0.2, z, 6, 5, 0.18); break;
      default:
    }
  }

  function update(g, dt, alpha, opt, px, pz) {
    const t = time.value, p = g.player, ix = (o) => lerp(o.px ?? o.x, o.x, alpha), iz = (o) => lerp(o.pz ?? o.z, o.z, alpha), b = g.boss?.kind === 'nameless' ? g.boss : null;
    knives.begin(); gl.flat.begin(); gl.up.begin();
    if (g.tomb === 3 && !opt.menu) {
      if (dt > 0 && R() < dt * 9 * stage.bright) parts.emit(px + rr(-10, 10), 0.1, pz + rr(-7, 6), rr(-0.2, 0.2), rr(0.4, 1.1), rr(-0.1, 0.1), rr(2.5, 4), rr(0.05, 0.12), 0.03, CELL.SHARD, 0.2, 0.19, 0.25, 0.9, 0, -0.08, 0.1, rr(-2, 2));
    }
    if (!opt.menu) {
      if (g.mirror) { // 中線：一排矮光幕，兩邊互為鏡像
        const m = g.mirror, x = -px, z = pz; for (let i = 0; i < 9; i++) cards.put(C.PILLAR, 0, 0, -10 + i * 2.5, 0.9, 1.1 + 0.35 * Math.sin(t * 1.3 + i * 1.9), RIP[0] * 0.5, RIP[1] * 0.5, RIP[2] * 0.5, 0.55, 0.3, i);
        gnd.put(G.RING, x, z, 0, 0.98, 0.98, 0, 0.09, SHADE[0] * 1.2, SHADE[1] * 1.2, SHADE[2] * 1.2, 0.85, 0.05); gnd.put(G.GLOW, x, z, 0, 2, 2, 0, 0, SHADE[0], SHADE[1], SHADE[2], 0.4);
        if (m.act === 'dash') for (let i = 0; i < 3; i++) rib.seg(x + Math.sin(p.a) * 2.6 , 0.6 + i * 0.4, z - Math.cos(p.a) * 2.6, x, 0.6 + i * 0.4, z, 0.02, 0.17, SHADE[0], SHADE[1], SHADE[2], 0, 1.3, 0.6);
      }
    }
    // 塌掉的洞：邊緣一圈不發光的灰紫（紅色只留給快要發生的危險）；升回來時轉白
    for (const k of g.tiles || []) if (k.state !== 'crack') { const up = k.state === 'rise', c = up ? STEEL : EDGE, a = up ? 0.9 : sm(0, 0.25, k.t); gnd.put(G.LINE, (k.x0 + k.x1) / 2, (k.z0 + k.z1) / 2, 0, (k.x1 - k.x0) / 2 + 0.16, (k.z1 - k.z0) / 2 + 0.16, 0, 0, c[0], c[1], c[2], a, 0.03); }
    for (const e of g.enemies) {
      const x = ix(e), z = iz(e);
      if (e.veiled) { // 蒙面：頭上一個「影」，腳下兩圈虛線，跟倒影同色
        gl.up.put(x, 2.75 + Math.sin(t * 2 + e.id) * 0.06, z, 0.8, CH.shade, RIP[0], RIP[1], RIP[2], 0.95); gnd.put(G.RUNE, x, z, 0, 1.15, 1.15, 0, 0, SHADE[0] * 1.3, SHADE[1] * 1.3, SHADE[2] * 1.3, 1, 0.05, 0, e.id % 7);
        if (dt > 0 && R() < dt * 9) parts.emit(x + rr(-0.4, 0.4), rr(0.2, 1.8), z + rr(-0.3, 0.3), 0, rr(0.4, 1), 0, 0.8, 0.5, 0.9, CELL.SMOKE, 0.06, 0.04, 0.11, 0.6, 0, 0, 1);
      }
      if (e.kind === 'thief') { const s = p.stolen; if (e.loot) { const k = s?.skill, c = SKILL[k] || RIP; gl.up.put(x, 2.5 + Math.sin(t * 6) * 0.08, z, 1.0, CH[k] ?? CH.toll, c[0], c[1], c[2], 1); gnd.put(G.GLOW, x, z, 0, 1.6, 1.6, 0, 0, c[0], c[1], c[2], 0.7); gnd.put(G.RUNE, x, z, 0, 1.1, 1.1, 0, 0, c[0], c[1], c[2], 0.9, 0.05); cards.put(C.PILLAR, x, 0, z, 1.1, 3.6, c[0], c[1], c[2], 0.45, 0.4, 3); if (dt > 0 && R() < dt * 24) parts.emit(x, rr(0.6, 1.6), z, rr(-0.5, 0.5), rr(0.2, 1), rr(-0.5, 0.5), 0.6, 0.12, 0.02, CELL.GLOW, c[0] * 2, c[1] * 2, c[2] * 2, 1, 1, 0, 1); } else if (e.act === 'windup') gnd.put(G.WARN, x, z, 0, 1.2, 1.2, clamp(e.actT / (e.actDur || 1)), 0, FOE[0], FOE[1], FOE[2], 0.9, 0.05); }
      if (e.kind === 'statue' && e.stone > 0.5) gnd.put(G.RING, x, z, 0, 0.85, 0.85, 0, 0.12, 0.55, 0.55, 0.65, 0.45 + 0.1 * Math.sin(t * 4 + e.id), 0.05);
    }
    // 名刃：繞身與射出；倒影那組較暗
    for (const k of g.blades || []) {
      const fly = k.state !== 'orbit', x = fly ? k.x - k.vx * (1 - alpha) / 60 : k.x, z = fly ? k.z - k.vz * (1 - alpha) / 60 : k.z, m = k.mirror ? 0.5 : 1, y = 1.15 + (fly ? 0 : Math.sin(t * 5 + k.id) * 0.12), a = fly ? k.a : k.a + Math.PI / 2, s = fly ? 1.25 : 1.05 * sm(0, 0.2, k.t), end = !fly && k.dur - k.t < 1 ? 0.6 + 0.4 * Math.sin(t * 30) : 1;
      knives.put(x, y, z, fly ? 0 : 0.25, a, fly ? t * 14 : 0.5, s, s, s, 1.5 * m * end, 1.25 * m * end, 2.1 * m * end);
      const sx = Math.sin(a), cz = Math.cos(a), L = fly ? 1.9 : 0.75; rib.seg(x - sx * L, y, z - cz * L, x, y, z, 0.02, fly ? 0.2 : 0.13, RIP[0] * m, RIP[1] * m, RIP[2] * m, 0, fly ? 1.5 : 0.9, 0.5);
      gnd.put(G.GLOW, x, z, 0, 0.75, 0.75, 0, 0, RIP[0] * m, RIP[1] * m, RIP[2] * m, 0.35);
    }
    if ((g.blades || []).some((k) => k.state === 'orbit' && !k.mirror)) gnd.put(G.RING, px, pz, 0, 1.95, 1.95, 0, 0.1, RIP[0], RIP[1], RIP[2], 0.4, 0.05);
    // 他甩出來的名刃：紅，跟你的分開
    for (const s of g.shots) if (s.blade) { const x = ix(s), z = iz(s), a = Math.atan2(s.vx, s.vz); knives.put(x, s.y || 1.1, z, 0, a, t * 12, 1.4, 1.4, 1.4, 2.4, 0.32, 0.3); rib.seg(x - s.vx * 0.2, 1.1, z - s.vz * 0.2, x, 1.1, z, 0.02, 0.24, FOE[0], FOE[1], FOE[2], 0, 1.4, 0.4); gnd.put(G.GLOW, x, z, 0, 0.95, 0.95, 0, 0, FOE[0], FOE[1], FOE[2], 0.4); }
    // 無名王
    if (b && !opt.menu && b.act !== 'kneel') {
      const x = ix(b), z = iz(b), s = Math.sin(b.a), c = Math.cos(b.a);
      gnd.put(G.GLOW, x, z, 0, 2.2, 2.2, 0, 0, SHADE[0], SHADE[1], SHADE[2], b.blank ? 0.12 : 0.34);
      // 真身：胸前一圈名牌發光、腳下一圈暗金；假身兩樣都沒有，整個人偏暗
      if (g.shades?.length) { const k = 0.8 + 0.2 * Math.sin(t * 6); for (let i = 0; i < 5; i++) { const a = b.a + (i - 2) * 0.5; parts.emit(x + Math.sin(a) * 0.5, 2.25 - Math.abs(i - 2) * 0.05, z + Math.cos(a) * 0.5, 0, 0, 0, 0.02 + dt, 0.55, 0.55, CELL.GLOW, 2.2 * k, 1.35 * k, 0.5 * k, 0.95, 1, 0, 0); } gnd.put(G.RING, x, z, 0, 1.3, 1.3, 0, 0.12, 1.3, 0.8, 0.3, 0.7, 0.05); }
      if (b.rush && b.act === 'attack') { if (!rush) rush = [b, ...(g.shades || [])].map((o) => ({ o, x: o.x, z: o.z })); for (const r of rush) { const ox = ix(r.o), oz = iz(r.o); for (let i = 0; i < 4; i++) rib.seg(r.x, 0.7 + i * 0.55, r.z, ox, 0.7 + i * 0.55, oz, 0.03, 0.26, ...(r.o === b ? FOE : SHADE), 0, 1.3, 0.5); } } else if (rush) { for (const r of rush) X.decal(G.CUT, (r.x + r.o.x) / 2, (r.z + r.o.z) / 2, { rot: Math.atan2(r.o.x - r.x, r.o.z - r.z), sx: 0.6, sz: Math.hypot(r.o.x - r.x, r.o.z - r.z) / 2 + 0.3, c: r.o === b ? FOE : SHADE, dur: 1.3, ember: 1 }); rush = null; }
      if (b.move === 'seize' && b.act === 'windup') { const k = clamp(b.actT / (b.actDur || 1)), hx = x + c * 0.8, hz = z - s * 0.8; parts.emit(hx, 2.6, hz, 0, 0, 0, 0.02 + dt, 0.6 + k * 1.4, 0.6 + k * 1.4, CELL.GLOW, RIP[0], RIP[1] * 0.5, RIP[2], 0.8, 1, 0, 0); if (dt > 0 && R() < dt * 40) { const w = b.a + rr(-0.8, 0.8), d = rr(3, 7), T = 0.35, ax = x + Math.sin(w) * d, az = z + Math.cos(w) * d; parts.emit(ax, 0.3, az, (hx - ax) / T, 2.3 / T, (hz - az) / T, T, 0.13, 0.04, CELL.SPARK, 2.4, 0.5, 1.6, 1, 1, 0, 0, 0, 0.06); } }
      if (b.held) { // 舉著你的名：俯視也看得到的大字牌，跟你之間還連著一條線
        const [cell, q] = NAMES[b.held] || NAMES.seize, y = 5.0 + Math.sin(t * 2.4) * 0.08, pu = 0.9 + 0.12 * Math.sin(t * 7); last = b.held;
        gl.up.put(x, y, z, 1.7, cell, q[0] * pu, q[1] * pu, q[2] * pu, 1, 1, Math.sin(t * 1.8) * 0.06, 0.95); parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 3, 3, CELL.GLOW, q[0], q[1], q[2], 0.16, 1, 0, 0);
        gnd.put(G.RUNE, x, z, 0, 2.1, 2.1, 0, 0, q[0], q[1], q[2], 0.95, 0.05, 0, 3); cards.put(C.PILLAR, x, 0, z, 1.6, 5.4, q[0], q[1], q[2], 0.26, 0.3, 4);
        zag(px, 1.4, pz, x, 3.7, z, 0.028, q, 0.5, Math.floor(t * 9) * 3.1, 0.16, 0.4);
      }
      if (b.blank) for (let i = 0; i < 3; i++) { const a = t * 1.7 + i * 2.09; parts.emit(x + Math.cos(a) * 0.5, 1.9 + i * 0.3, z + Math.sin(a) * 0.4, 0, 0, 0, 0.02 + dt, 0.5, 0.5, CELL.GLOW, 1.6, 1.2, 2.2, 0.8, 1, 0, 0); }
    } else rush = null;
    for (const s of g.shades || []) { if (dt > 0 && R() < dt * 14) parts.emit(s.x + rr(-0.5, 0.5), rr(0.3, 2.6), s.z + rr(-0.4, 0.4), 0, rr(0.6, 1.6), 0, 0.7, 0.5, 1, CELL.SMOKE, 0.07, 0.045, 0.13, 0.5, 0, 0, 1); }
    if (p.robbed && !opt.menu) { const [cell, q] = NAMES[p.robbed.id] || NAMES.seize; gl.up.put(px, 2.75, pz, 0.7, cell, q[0] * 0.3, q[1] * 0.3, q[2] * 0.3, 0.8); gl.up.put(px, 2.75, pz + 0.01, 0.85, CH.cross, 1.75, 0.15, 0.055, 1, 1, 0, 0.3); }
    if (p.stolen && !opt.menu) { const q = SKILL[p.stolen.skill] || RIP, w = p.robbed ? 0.85 : 0; gl.up.put(px + w, 2.75, pz, 0.7, CH[p.stolen.skill] ?? CH.toll, q[0] * 0.4, q[1] * 0.4, q[2] * 0.4, 0.9); gl.up.put(px + w, 2.75, pz + 0.01, 0.85, CH.cross, 1.75, 0.15, 0.055, 1, 1, 0, 0.3); }
    for (let i = pulls.length - 1; i >= 0; i--) { const o = pulls[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { pulls.splice(i, 1); X.flare(o.to.x, o.ty, o.to.z, o.c, 1.4 * o.s, 0.14); continue; } const u = k * k * (2.2 - 1.2 * k), at = (v) => { const w = Math.sin(v * Math.PI) * 0.9 * o.side; return [lerp(o.x, o.to.x, v) + w, lerp(o.y, o.ty, v) + Math.sin(v * Math.PI) * 1.1, lerp(o.z, o.to.z, v) + w * 0.4]; }, [x, y, z] = at(u), [a, d, f] = at(Math.max(0, u - 0.22)); gl.up.put(x, y, z, o.s * (0.75 + 0.35 * Math.sin(k * Math.PI)), o.cell, o.c[0] * 1.2, o.c[1] * 1.2, o.c[2] * 1.2, 1, 1, (1 - k) * o.side * 0.8, 0.8); rib.seg(a, d, f, x, y, z, 0.03, 0.2 * o.s, o.c[0], o.c[1], o.c[2], 0, 1.2, 0.5); }
    for (let i = pops.length - 1; i >= 0; i--) { const o = pops[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { pops.splice(i, 1); continue; } gl.up.put(o.x, o.y + o.up * (1 - (1 - k) ** 3), o.z, o.s * (0.7 + 0.3 * sm(0, 0.2, k)), o.cell, o.c[0] * 1.3, o.c[1] * 1.3, o.c[2] * 1.3, 1 - k ** 3, 1, o.rot, 0.8); }
    X.marks?.(g, gl, dt); // 刻名借用這裡的字批次
    knives.end(); gl.flat.end(); gl.up.end();
  }
  return { event, update, clear() { pops.length = pulls.length = 0; rush = last = null; } };
}
