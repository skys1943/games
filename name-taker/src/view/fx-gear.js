// 十件新裝備與共鳴的畫面、觸控瞄準的落點圈。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, linkGeo, M } from './stage-build.js';
import { G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';
import { pool } from './fx-props.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
export const ECHO = [0.62, 0.4, 1.7], ICE = [0.55, 1.05, 1.5], HUSK = [0.75, 0.55, 1.1];
const AIM = { bolt: [0.32, 0.85, 1.55], dash: [0.95, 1.08, 1.35], rain: [2.1, 0.68, 0.13], raise: [0.28, 1.15, 0.38], name: [1.9, 1.02, 0.3], name2: [1.9, 1.02, 0.3] };

const iceGeo = () => mergeGeometries([[0, 0, 0, 1.05, 0.2], [0.26, 0.08, 0.35, 0.72, 0.15], [-0.25, 0.1, -0.32, 0.8, 0.16], [0.08, 0.28, 0.4, 0.55, 0.13], [-0.12, -0.27, -0.3, 0.6, 0.14], [0.3, -0.2, 0.55, 0.42, 0.11], [-0.33, -0.1, -0.6, 0.4, 0.1]].map(([x, z, t, h, r]) => bake(new THREE.CylinderGeometry(0.012, r, h, 5), 'slab', { m: M(x, h * 0.42, z, x * 3, z * 1.6, -t * 0.8) })));

export function createGearFx(X) {
  const { scene, stage, time, parts, gnd, cards, rib, zag } = X, { BOLT, FIRE, GREEN, STEEL } = X;
  const links = pool(scene, bake(linkGeo, 'iron', { tint: 2.2 }), stage.mats.iron, 220, { cast: false });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x9cd2ff, emissive: 0x1c6cb0, emissiveIntensity: 0.65, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.78 });
  const ice = pool(scene, iceGeo(), iceMat, 70, { cast: false });
  const beams = [], chains = [], rainAt = new Map(), tiles = new Map();
  // 鐵鍊：從 a 到 b，中間略垂
  const chain = (ax, ay, az, bx, by, bz, sag, s = 1.5) => {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.min(40, Math.max(2, Math.round(L / (0.13 * s)))), a = Math.atan2(bx - ax, bz - az), p = Math.atan2(by - ay, Math.hypot(bx - ax, bz - az));
    for (let i = 0; i <= n; i++) { const k = i / n; links.put(lerp(ax, bx, k), Math.max(0.06, lerp(ay, by, k) - Math.sin(k * Math.PI) * sag), lerp(az, bz, k), Math.PI / 2 - p, a, i % 2 ? Math.PI / 2 : 0, s, s * 1.35, s); }
  };
  const inward = (x, z, r, c, n) => { for (let i = X.n_(n); i > 0; i--) { const a = R() * TAU, d = r * rr(0.6, 1), v = d / 0.36; parts.emit(x + Math.cos(a) * d, rr(0.1, 1.4), z + Math.sin(a) * d, -Math.cos(a) * v, rr(-0.5, 0.5), -Math.sin(a) * v, 0.34, 0.16, 0.08, CELL.SPARK, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 1, 1, 0, 0, 0, 0.09); } };

  function event(e, g) {
    const { x, z } = e, p = g.player;
    switch (e.type) {
      case 'orb': X.decal(G.RING, x, z, { sx: 2.7, c: BOLT, dur: 0.4, p: 0.2, grow: 1 }); X.flare(x, 1.1, z, BOLT, 2, 0.16); X.light(x, 1.4, z, BOLT, 40, 0.5, 10); break;
      case 'beam': {
        const dx = e.x1 - e.x0, dz = e.z1 - e.z0, L = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz);
        beams.push({ ...e, L, a, t: 0, dur: 0.42, s: R() * 99 }); if (beams.length > 4) beams.shift();
        X.decal(G.CUT, (e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2, { rot: a, sx: 0.8, sz: L / 2, c: BOLT, dur: 2.4, ember: 1 });
        for (let k = 0; k < 7; k++) { const u = (k + 0.5) / 7, bx = e.x0 + dx * u, bz = e.z0 + dz * u; X.decal(G.GLOW, bx, bz, { sx: 2.8, c: BOLT, dur: 0.4, a: X.low() ? 0.28 : 0.7 }); X.sparks(bx, 1, bz, BOLT, 9, 8, 0.1, 0.35, 6, dx / L * 0.8, dz / L * 0.8); if (k % 2) X.dust(bx, bz, 0.6, 3, 4, [0.14, 0.19, 0.25], 0.4, 0.9); }
        X.flare(e.x0, 1.25, e.z0, BOLT, X.low() ? 1.8 : 4, 0.2); X.light(e.x0 + dx * 0.3, 1.8, e.z0 + dz * 0.3, BOLT, 130, 0.45, 16); X.light(e.x0 + dx * 0.75, 1.8, e.z0 + dz * 0.75, BOLT, 100, 0.4, 14); X.decal(G.RING, e.x0, e.z0, { sx: 2.2, c: BOLT, dur: 0.3, p: 0.3, grow: 1 }); break;
      }
      case 'echoDash': {
        const dx = e.x1 - e.x0, dz = e.z1 - e.z0, L = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz), ux = dx / L, uz = dz / L;
        X.decal(G.CUT, (e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2, { rot: a, sx: 0.34, sz: L * 0.52, c: ECHO, dur: 2, ember: 1 });
        for (const [k, s, o, tl] of [[0.25, 2.1, -0.5, -0.35], [0.6, 2.5, 0.45, 0.3]]) X.decal(G.SLASH, e.x0 + dx * k, e.z0 + dz * k, { rot: a + o, sx: s, c: ECHO.map((v) => v * 1.7), dur: 0.36 + k * 0.1, p: 3.1, y: 0.8, tilt: tl, lin: 1 });
        for (let i = 0; i < 6; i++) X.card(C.GHOST, e.x0 + dx * i / 5, 0, e.z0 + dz * i / 5, { w: 1.4, h: 2.05, c: ECHO, a: 0.3 + i * 0.13, dur: 0.22 + i * 0.07 });
        for (let i = 0; i < 4; i++) { const s = (i - 1.5) * 0.3; X.fly.push({ set: 'streak', x: e.x0 + uz * s, y: 0.5 + i * 0.35, z: e.z0 - ux * s, x2: e.x1 + uz * s, z2: e.z1 - ux * s, c: ECHO, s: 0.12, t: 0, dur: 0.3 + i * 0.04 }); }
        X.light(e.x0 + dx * 0.6, 1.4, e.z0 + dz * 0.6, ECHO, 46, 0.35, 11); break;
      }
      case 'hook': {
        const D = (g.drags || []).filter((d) => d.e && d.t < 0.05).slice(0, 14);
        for (const d of D) chains.push({ x, z, e: d.e, ex: d.e.x, ez: d.e.z, t: 0, dur: 0.6, c: STEEL });
        if (!D.length) for (let i = 0; i < Math.min(8, e.n || 3); i++) { const a = i * 2.4; chains.push({ x, z, ex: x + Math.sin(a) * 3, ez: z + Math.cos(a) * 3, t: 0, dur: 0.5, c: STEEL }); }
        while (chains.length > 22) chains.shift();
        X.decal(G.RING, x, z, { sx: 2.4, c: STEEL, dur: 0.4, p: 0.25, grow: 1 }); X.decal(G.CRACK, x, z, { sx: 1.7, c: STEEL, dur: 2.2, p: 9, ember: 1 }); X.sparks(x, 0.5, z, [1.6, 1.1, 0.5], 24, 6, 0.09, 0.5); X.dust(x, z, 1.2, 12, -2.5, [0.2, 0.2, 0.22], 0.5, 0.9); X.light(x, 1.3, z, STEEL, 30, 0.4, 9); break;
      }
      case 'wave2': X.decal(G.GLOW, x, z, { sx: 3, c: FIRE, dur: 0.4, a: 0.9 }); X.sparks(x, 0.6, z, FIRE, 20, 7, 0.1, 0.6, 4); X.light(x, 1.5, z, FIRE, 50, 0.5, 12); break;
      case 'implode': {
        const r = e.r || 5, c = (g.implodes || []).some((m) => m.source === 'blast' && Math.hypot(m.x - x, m.z - z) < 0.1) ? GREEN : FIRE;
        inward(x, z, r, c, 70); X.decal(G.ZONE, x, z, { sx: r, c, dur: 0.5, a: 0.8 }); X.light(x, 1.2, z, c, 40, 0.5, 10); for (let i = 0; i < 9; i++) { const a = i * 0.7; X.fly.push({ set: 'streak', x: x + Math.cos(a) * r, y: 0.4, z: z + Math.sin(a) * r, x2: x, z2: z, c, s: 0.13, t: -0.02 * i, dur: 0.34 }); } break;
      }
      case 'giantSlam': {
        const r = e.r || 2.6, K = p.combos || []; X.explode(x, z, r, GREEN, 1.3); X.wave(x, z, 0.5, r * 1.2, 0.36, GREEN, 1.4); X.debris('stone', x, 0.1, z, 16, 6.5, 0.3); X.debris('bone', x, 0.8, z, 5, 5, 0.18); X.dust(x, z, r * 0.5, 16, 6, [0.2, 0.22, 0.18], 0.6, 1.5);
        if (K.includes('giant+rod')) { X.wave(x, z, 0.8, r * 1.5, 0.4, BOLT, 1.8); X.decal(G.RING, x, z, { sx: r * 1.5, c: BOLT, dur: 0.45, p: 0.3, grow: 1 }); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2, d = r * 1.35; X.bolts.push({ pts: [{ x, y: 1.4, z }, { x: x + Math.cos(a) * d, y: 0.1, z: z + Math.sin(a) * d }], t: 0, dur: 0.32, w: 0.14, s: R() * 99 }); } X.light(x, 2, z, BOLT, 80, 0.4, 13); }
        if (K.includes('boots+giant')) for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; X.card(C.FLAME, x + Math.cos(a) * r, 0, z + Math.sin(a) * r, { w: 1.2, h: rr(1.4, 2.2), c: FIRE, dur: rr(0.5, 0.9), a: 0.95 }); }
        break;
      }
      case 'leash': {
        for (const th of (g.thralls || []).slice(0, 8)) chains.push({ x: p.x, z: p.z, hero: true, e: th, ex: th.x, ez: th.z, t: 0, dur: 0.55, c: GREEN, glow: 1 });
        X.decal(G.WARN, e.tx ?? x, e.tz ?? z, { sx: 1.7, c: GREEN, dur: 0.4, fillT: 1, y: 0.04 }); X.decal(G.RUNE, p.x, p.z, { sx: 1.8, c: GREEN, dur: 0.6, y: 0.05 }); X.light(p.x, 1.4, p.z, GREEN, 30, 0.4, 9); break;
      }
      case 'freeze': X.flare(x, 1, z, ICE, 1.5, 0.16); X.decal(G.RING, x, z, { sx: 1.3, c: ICE, dur: 0.3, p: 0.3, grow: 1 }); X.sparks(x, 0.8, z, ICE, 9, 3, 0.08, 0.5, 4); break;
      case 'shatter': if (p.combos?.includes('fork+frost')) { // 霜導：冰裂的瞬間把雷分出去
          X.decal(G.FROST, x, z, { sx: 2, c: ICE, dur: 0.9, lin: 1 }); X.decal(G.RUNE, x, z, { sx: 1.5, c: ICE, dur: 0.6, y: 0.05 }); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; X.bolts.push({ pts: [{ x, y: 1, z }, { x: x + Math.cos(a) * 1.7, y: 0.1, z: z + Math.sin(a) * 1.7 }], t: 0, dur: 0.34, w: 0.1, s: R() * 99 }); }
        } X.debris('ice', x, 0.8, z, 11, 6.5, 0.26, 1, 1.1); X.flare(x, 1, z, ICE, 2.4, 0.16); X.sparks(x, 0.9, z, ICE, 22, 8, 0.1, 0.5); X.decal(G.RING, x, z, { sx: 2.2, c: ICE, dur: 0.32, p: 0.3, grow: 1 }); X.light(x, 1.3, z, ICE, 34, 0.3, 9); X.dust(x, z, 0.3, 6, 2.5, [0.3, 0.42, 0.52], 0.4, 0.8); break;
      case 'decoy': X.decal(G.RUNE, x, z, { sx: 1.5, c: HUSK, dur: 1.8, y: 0.045 }); X.sparks(x, 0.9, z, HUSK, 14, 3, 0.08, 0.7, 2); X.light(x, 1.4, z, HUSK, 20, 0.5, 8); break;
      case 'decoyEnd': for (let i = X.n_(26); i > 0; i--) parts.emit(x + rr(-0.35, 0.35), rr(0.2, 1.9), z + rr(-0.25, 0.25), rr(-2, 2), rr(0.5, 3), rr(-2, 2), rr(0.6, 1.2), rr(0.12, 0.26), 0.05, CELL.SHARD, 0.42, 0.36, 0.5, 0.9, 0, 5, 1.5, rr(-8, 8)); X.card(C.GHOST, x, 0, z, { w: 1.4, h: 2, c: HUSK, dur: 0.4, grow: 0.4, a: 0.8 }); X.decal(G.RING, x, z, { sx: 1.8, c: HUSK, dur: 0.35, p: 0.25, grow: 1 }); break;
      default:
    }
  }

  function update(g, dt, alpha, opt, px, pz) {
    const t = time.value, frame = Math.floor(t / 0.045), p = g.player, ix = (o) => lerp(o.px ?? o.x, o.x, alpha), iz = (o) => lerp(o.pz ?? o.z, o.z, alpha);
    links.begin(); ice.begin();
    // 雷球：一顆纏著電的亮珠，地上一圈範圍
    for (const o of g.orbs || []) {
      const th = o.on != null && (g.thralls || []).find((q) => q.id === o.on), x = ix(o), z = iz(o), f = sm(0, 0.15, o.t) * sm(0, 0.25, o.dur - o.t), y = (th ? 1.5 + 1.2 * (th.scale || 1) : 1.15) + Math.sin(t * 3 + o.id) * 0.1, gs = th ? 1.7 : 2.5, r = o.r || 2.7;
      parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, gs * f, gs * f, CELL.GLOW, BOLT[0] * 1.5, BOLT[1] * 1.5, BOLT[2] * 1.5, 0.8, 1, 0, 0); parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 0.75 * f, 0.75 * f, CELL.GLOW, 5, 7, 8, 1, 1, 0, 0);
      for (let i = 0; i < 6; i++) { const a = hash(frame * 0.7 + i * 3 + o.id) * TAU, v = hash(frame + i * 7) * 2 - 1, d = 0.5 + hash(i + frame * 1.3) * 0.3; zag(x, y, z, x + Math.cos(a) * d, y + v * 0.55, z + Math.sin(a) * d, 0.055, BOLT, 1.1 * f, frame * 3 + i * 11 + o.id, 0.16); }
      for (let i = 0; i < 2; i++) { const a = hash(frame * 0.31 + i * 5 + o.id) * TAU, d = r * rr(0.6, 1); zag(x, y - 0.2, z, x + Math.cos(a) * d, 0.06, z + Math.sin(a) * d, 0.05, BOLT, 0.7 * f, frame * 2.1 + i * 17, 0.3); }
      gnd.put(G.RING, x, z, 0, r, r, 0, 0.07, BOLT[0], BOLT[1], BOLT[2], 0.75 * f, 0.05, 0, o.id % 7); gnd.put(G.GLOW, x, z, 0, r, r, 0, 0, BOLT[0], BOLT[1], BOLT[2], (th ? 0.25 : 0.5) * f);
      if (dt > 0 && R() < dt * 5) X.light(x, 1.5, z, BOLT, 24, 0.35, 8);
      if (th) { // 牽雷：電纏在亡僕身上，腳下多一圈雷紋
        const tx = ix(th), tz = iz(th), hs = th.scale || 1; zag(x, y, z, tx, 1.7 * hs, tz, 0.11, BOLT, 1.4 * f, frame * 4 + o.id, 0.2); gnd.put(G.RUNE, tx, tz, 0, 1.15 * hs, 1.15 * hs, 0, 0, BOLT[0], BOLT[1], BOLT[2], 1.2 * f, 0.055, 0, 3);
        for (let i = 0; i < 4; i++) { const a = t * 6 + i * 1.57, b2 = a + 1.3; zag(tx + Math.cos(a) * 0.5 * hs, (0.3 + i * 0.4) * hs, tz + Math.sin(a) * 0.5 * hs, tx + Math.cos(b2) * 0.5 * hs, (0.6 + i * 0.4) * hs, tz + Math.sin(b2) * 0.5 * hs, 0.065, BOLT, 1.3 * f, frame * 3 + i * 19, 0.14); }
      }
    }
    // 吞雷管：蓄力時電往手上收，滿了地上亮出整條線
    const ch = p.charge || 0;
    if (ch > 0.02 && !opt.menu) {
      const s = Math.sin(p.a), c = Math.cos(p.a), hx = px + s * 0.75, hz = pz + c * 0.75, full = ch >= 0.99 ? 1 : 0, w = 0.25 + ch * 0.65;
      parts.emit(hx, 1.25, hz, 0, 0, 0, 0.02 + dt, 0.5 + ch * 1.5, 0.5 + ch * 1.5, CELL.GLOW, BOLT[0] * 2, BOLT[1] * 2, BOLT[2] * 2, 0.8, 1, 0, 0); parts.emit(hx, 1.25, hz, 0, 0, 0, 0.02 + dt, 0.2 + ch * 0.4 + full * 0.35 * Math.abs(Math.sin(t * 22)), 0.3 + ch * 0.4, full ? CELL.STAR : CELL.GLOW, 6, 8, 9, 1, 1, 0, 0);
      for (let i = 0; i < 2 + ch * 4; i++) { const a = hash(frame + i * 9) * TAU, d = 1.5 - ch * 0.6; zag(hx + Math.cos(a) * d, 0.3 + hash(i + frame) * 1.8, hz + Math.sin(a) * d, hx, 1.25, hz, 0.05, BOLT, 0.5 + ch * 0.6, frame * 3 + i * 13, 0.2); }
      gnd.put(G.LINE, px + s * 8.6, pz + c * 8.6, p.a, w, 8, ch, 0, BOLT[0], BOLT[1], BOLT[2], 0.25 + ch * 0.45, 0.045, 0, 1); gnd.put(G.RING, px, pz, 0, 2.1 - ch * 1.1, 2.1 - ch * 1.1, 0, 0.15, BOLT[0], BOLT[1], BOLT[2], ch, 0.05);
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i]; b.t += dt; const k = b.t / b.dur; if (k >= 1) { beams.splice(i, 1); continue; }
      const lo = X.low() ? 0.34 : 1, f0 = (1 - k) * (1 - k * 0.4), f = f0 * lo, y = 1.15, W = (b.w || 1.8) * 0.5, ux = Math.sin(b.a), uz = Math.cos(b.a), dx = b.x1 - b.x0, dz = b.z1 - b.z0, n = Math.max(4, Math.ceil(b.L / 1.1));
      for (let j = 0; j < n; j++) { const u0 = j / n, u1 = (j + 1) / n, P = [b.x0 + dx * u0, y, b.z0 + dz * u0, b.x0 + dx * u1, y, b.z0 + dz * u1]; rib.seg(...P, W * (0.5 + 0.9 * f0), W * (0.5 + 0.9 * f0), BOLT[0], BOLT[1], BOLT[2], f * 1.9, f * 1.9, 1); rib.seg(...P, W * 0.42 * f0, W * 0.42 * f0, 1.8, 2.3, 2.6, f * 2, f * 2, 1); }
      for (let s = 0; s < 3; s++) { let qx = b.x0, qy = y, qz = b.z0; const m = 22; for (let j = 1; j <= m; j++) { const u = j / m, a = u * 15 + s * 2.09 - b.t * 32, rad = W * (0.9 + 0.5 * k) * Math.min(1, u * 6), nx = b.x0 + dx * u + uz * Math.cos(a) * rad, ny = y + Math.sin(a) * rad, nz = b.z0 + dz * u - ux * Math.cos(a) * rad; rib.seg(qx, qy, qz, nx, ny, nz, 0.09, 0.09, BOLT[0], BOLT[1], BOLT[2], f * 1.5, f * 1.5, 1); qx = nx; qy = ny; qz = nz; } }
      for (let s = 0; s < 2; s++) zag(b.x0, y, b.z0, b.x1, y, b.z1, 0.13, BOLT, f * 1.4, frame * 5 + s * 31 + b.s, 0.8);
      gnd.put(G.GLOW, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.a, 2.6, b.L * 0.62, 0, 0, BOLT[0], BOLT[1], BOLT[2], f);
    }
    // 遲來的影：原地站著一道紫影，地上標出它要走的線
    for (const o of g.echoes || []) {
      const k = clamp(o.t / (o.dur || 0.8)), a = o.a ?? Math.atan2(o.x1 - o.x0, o.z1 - o.z0), L = Math.hypot(o.x1 - o.x0, o.z1 - o.z0);
      for (let i = 0; i < 2; i++) cards.put(C.GHOST, o.x0 + Math.sin(t * 40 + i * 2) * 0.05 * k, 0, o.z0, 1.35 + i * 0.25, 2 + i * 0.12, ECHO[0], ECHO[1], ECHO[2], (0.45 + 0.75 * k) * (1 - i * 0.55), 0, o.id % 9);
      gnd.put(G.LINE, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2, a, 0.45, L / 2, k, 0, ECHO[0], ECHO[1], ECHO[2], 0.3 + 0.4 * k, 0.045, 0, 1); gnd.put(G.GLOW, o.x0, o.z0, 0, 1.4, 1.4, 0, 0, ECHO[0], ECHO[1], ECHO[2], 0.6);
      if (dt > 0 && R() < dt * 26) { const b2 = R() * TAU; parts.emit(o.x0 + Math.cos(b2), rr(0.2, 1.8), o.z0 + Math.sin(b2), -Math.cos(b2) * 2.4, 0, -Math.sin(b2) * 2.4, 0.4, 0.12, 0.05, CELL.GLOW, 1.4, 0.9, 3.4, 1, 1, 0, 0); }
    }
    // 鎖鏈：拖屍鉤、牽魂索
    for (let i = chains.length - 1; i >= 0; i--) {
      const c = chains[i]; c.t += dt; const k = c.t / c.dur; if (k >= 1) { chains.splice(i, 1); continue; }
      const ax = c.hero ? px : c.x, az = c.hero ? pz : c.z, bx = c.e ? c.e.x : c.ex, bz = c.e ? c.e.z : c.ez, y = 0.85 * (1 - sm(0.6, 1, k)) + 0.05, out = c.hero ? sm(0, 0.14, k) : 1;
      if (Math.hypot(bx - ax, bz - az) < 0.4) continue;
      const ex = lerp(ax, bx, out), ez = lerp(az, bz, out); chain(ax, y + (c.hero ? 0.3 : 0), az, ex, y, ez, c.hero ? 0.25 : 0.1);
      rib.seg(ax, y, az, ex, y, ez, 0.16, 0.16, c.c[0], c.c[1], c.c[2], (1 - k) * 0.75, (1 - k) * 0.75, c.glow ? 0.35 : 0.12);
    }
    for (const th of g.thralls || []) if (th.leap) { const x = ix(th), z = iz(th), l = th.leap, s = th.scale || 1; for (let i = 0; i < 3; i++) rib.seg(l.x0 + (i - 1) * 0.25, 0.7 + i * 0.4, l.z0, x + (i - 1) * 0.25, (0.7 + i * 0.4) * s, z, 0.02, 0.24 * s, GREEN[0], GREEN[1], GREEN[2], 0, 1.4, 0.5); cards.put(C.GHOST, x, 0, z, 1.5 * s, 2 * s, GREEN[0], GREEN[1], GREEN[2], 0.5, 0, 3); }
    // 火浪：一堵往前推的火牆，前緣捲起、後面拖著焦痕
    for (const w of g.waves || []) {
      const x = ix(w), z = iz(w), s = Math.sin(w.a), c = Math.cos(w.a), f = sm(0, 0.12, w.t) * sm(0, 0.18, w.dur - w.t), n = Math.max(2, Math.min(11, Math.round(w.w / 0.48))), hK = w.ring ? 0.72 : 1;
      for (let i = 0; i <= n; i++) {
        const u = i / n - 0.5, h = hash(i * 3.7 + w.id), bow = (0.25 - u * u) * 1.5 * (w.ring ? 0.4 : 1), bx = x + c * u * w.w + s * bow, bz = z - s * u * w.w + c * bow, H = (1.75 + h * 0.9) * hK * f * (0.72 + bow * 0.8);
        cards.put(C.FLAME, bx, -0.05, bz, 1.15, H, 2.2, 0.66, 0.1, 0.95 * f, 1.1, h * 9 + i); if (!w.ring || i % 2) cards.put(C.FLAME, bx - s * 0.75, -0.05, bz - c * 0.75, 1.1, H * 0.62, 1.9, 0.42, 0.06, 0.8 * f, 0.6, h * 7 + i + 3);
        if (dt > 0 && R() < dt * 5) parts.emit(bx, H * 0.7, bz, s * 5, rr(1, 3), c * 5, rr(0.4, 0.8), 0.11, 0.02, CELL.SPARK, 5, 1.6, 0.3, 1, 1, 3, 1, 0, 0.1);
      }
      if (p.combos?.includes('orb+wave') || p.combos?.includes('cloak+rod')) { // 雷鋒：火牆頂上爬著電
        const hx = c * w.w / 2, hz = -s * w.w / 2, hy = 1.7 * hK; for (let j = 0; j < (w.ring ? 1 : 3); j++) zag(x - hx + s * 0.3, hy - j * 0.6, z - hz + c * 0.3, x + hx + s * 0.3, hy - j * 0.6, z + hz + c * 0.3, 0.13, BOLT, 1.6 * f, frame * 5 + j * 23 + w.id, 0.5);
        gnd.put(G.CUT, x + s * 0.9, z + c * 0.9, w.a + Math.PI / 2, 0.4, w.w * 0.5, 0, 0, BOLT[0], BOLT[1], BOLT[2], f, 0.045, 0, w.id % 5);
      }
      gnd.put(G.GLOW, x, z, w.a, w.w * 0.75, 2.6, 0, 0, FIRE[0], FIRE[1], FIRE[2], 0.85 * f); gnd.put(G.CUT, x + s * 0.35, z + c * 0.35, w.a + Math.PI / 2, 0.5, w.w * 0.52, 0, 0, 2.2, 0.8, 0.15, f, 0.04, 0, w.id % 7);
      const d = Math.floor(w.t * (w.ring ? 3 : 8)); if (tiles.get(w.id) !== d) { if (tiles.size > 60) tiles.clear(); tiles.set(w.id, d); const m = w.ring ? 1 : 3; for (let i = 0; i < m; i++) { const u = m > 1 ? (i / (m - 1) - 0.5) * 0.8 : 0; X.decal(G.SCORCH, x + c * u * w.w, z - s * u * w.w, { sx: rr(0.9, 1.35), c: FIRE, p: 1.5, dur: 2.6 }); } }
      if (dt > 0 && R() < dt * 7) X.light(x + s, 1.6, z + c, FIRE, w.ring ? 22 : 50, 0.4, 11);
    }
    // 內吸：黑核加往內收的圈
    for (const m of g.implodes || []) { const k = clamp(m.t / m.dur), c = m.source === 'blast' ? GREEN : FIRE, r = m.r * (1 - k * 0.92); gnd.put(G.RING, m.x, m.z, 0, r, r, 0, 0.22, c[0] * 1.4, c[1] * 1.4, c[2] * 1.4, 0.4 + k, 0.05); gnd.put(G.GRAVE, m.x, m.z, t * 5, 1.5, 1.5, k, 0, c[0], c[1], c[2], 1, 0.05); parts.emit(m.x, 0.9, m.z, 0, 0, 0, 0.02 + dt, 0.6 + k * 1.6, 0.6 + k * 1.6, CELL.GLOW, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, k, 1, 0, 0); }
    // 聚殮：火雨被移走的瞬間留下一道拖痕
    for (const r of g.rains || []) { const o = rainAt.get(r.id); if (o && !r.follow && Math.hypot(o.x - r.x, o.z - r.z) > 1) { X.explode(r.x, r.z, 2, FIRE, 0.7); for (let i = 0; i < 4; i++) X.fly.push({ set: 'streak', x: o.x, y: 0.3 + i * 0.3, z: o.z, x2: r.x, z2: r.z, c: FIRE, s: 0.22, t: 0, dur: 0.35 }); } rainAt.set(r.id, { x: r.x, z: r.z }); } if (rainAt.size > 30) rainAt.clear();
    // 結霜
    for (const f of g.frosts || []) { const k = sm(0, 0.18, f.t) * sm(0, 0.6, f.dur - f.t); gnd.put(G.FROST, f.x, f.z, f.id, f.r * 1.25, f.r * 1.25, sm(0, 0.35, f.t), 0, ICE[0], ICE[1], ICE[2], k, 0.034, 0, f.id % 9); if (dt > 0 && R() < dt * 3) parts.emit(f.x + rr(-0.9, 0.9), 0.15, f.z + rr(-0.9, 0.9), 0, 0.3, 0, 0.9, 0.5, 1, CELL.SMOKE, 0.2, 0.3, 0.38, 0.25, 0, 0, 0.5); }
    for (const e of g.enemies || []) if (e.frozen > 0) { const s = (e.scale || 1) * (e.kind === 'bellking' || e.kind === 'scribe' ? 2.1 : e.kind === 'crawler' ? 0.95 : 1.15), k = Math.min(1, e.frozen * 9); ice.put(ix(e), 0, iz(e), 0, e.id * 1.7, 0, s, s * k, s); gnd.put(G.GLOW, ix(e), iz(e), 0, 1.3 * s, 1.3 * s, 0, 0, ICE[0], ICE[1], ICE[2], 0.5); if (dt > 0 && R() < dt * 5) parts.emit(ix(e) + rr(-0.4, 0.4), rr(0.4, 1.5) * s, iz(e) + 0.3, 0, 0.1, 0, 0.3, 0.3, 0.05, CELL.STAR, 2.4, 3.2, 4, 0.9, 1, 0, 0); }
    // 蛻下的皮：假人腳下的紫圈與剝落的碎屑
    for (const o of g.decoys || []) { const k = clamp(o.t / (o.dur || 2)); gnd.put(G.WARN, o.x, o.z, 0, 0.95, 0.95, 1 - k, 0, HUSK[0], HUSK[1], HUSK[2], 0.7, 0.045); gnd.put(G.GLOW, o.x, o.z, 0, 1.6, 1.6, 0, 0, HUSK[0], HUSK[1], HUSK[2], 0.5); if (dt > 0 && R() < dt * (8 + k * 20)) parts.emit(o.x + rr(-0.35, 0.35), rr(0.3, 1.8), o.z + rr(-0.1, 0.3), rr(-0.4, 0.4), rr(0.2, 0.8), 0.2, 1, 0.13, 0.04, CELL.SHARD, 0.5, 0.42, 0.62, 0.9, 0, 0.6, 0.6, rr(-4, 4)); }
    // 巨屍腳下的光
    for (const th of g.thralls || []) if (th.giant) { const s = th.scale || 1.5, x = ix(th), z = iz(th); gnd.put(G.RUNE, x, z, 0, 0.8 * s, 0.8 * s, 0, 0, GREEN[0], GREEN[1], GREEN[2], 0.8, 0.045, 0, 4); gnd.put(G.GLOW, x, z, 0, 1.5 * s, 1.5 * s, 0, 0, GREEN[0], GREEN[1], GREEN[2], 0.5); if (dt > 0 && R() < dt * 9) parts.emit(x + rr(-0.4, 0.4) * s, rr(0.6, 1.8) * s, z + 0.3, 0, 1, 0, 0.9, 0.12, 0.03, CELL.GLOW, 0.7, 3, 1.1, 1, 1, 0, 0.4); }

    // 觸控瞄準
    const A = opt.aim, edict = A && (A.skill === 'name' || A.skill === 'name2') && p.cd?.[A.skill]?.id === 'edict', c0 = A && (edict ? [0.16, 1.35, 1.0] : AIM[A.skill]);
    if (c0 && !opt.menu) {
      const c = A.cancel ? [0.55, 0.03, 0.03] : c0, a1 = A.cancel ? 0.55 : 1, pul = 0.5 + 0.5 * Math.sin(t * 7);
      if (edict) { gnd.put(G.RING, px, pz, 0, 1.2, 1.2, 0, 0.14, c[0], c[1], c[2], a1, 0.06); gnd.put(G.RUNE, px, pz, 0, 1.7, 1.7, 0, 0, c[0], c[1], c[2], a1, 0.061, 0, 2); }
      else if (A.skill === 'bolt' || A.skill === 'dash') {
        const a = Math.atan2(A.x - px, A.z - pz), s = Math.sin(a), k = Math.cos(a), w = A.skill === 'dash' ? 0.6 : 0.26, L = 6.5;
        gnd.put(G.LINE, px + s * (L / 2 + 0.5), pz + k * (L / 2 + 0.5), a, w, L / 2, (t * 1.6) % 1, 0, c[0], c[1], c[2], 0.85 * a1, 0.06, 0, 1);
        gnd.put(G.CONE, px + s * (L + 1.35), pz + k * (L + 1.35), a + Math.PI, 1.0, 1.0, 1, 0.95, c[0], c[1], c[2], a1, 0.062, 0, 1); gnd.put(G.RING, px, pz, 0, 0.95, 0.95, 0, 0.12, c[0], c[1], c[2], a1, 0.06);
      } else {
        const me = A.skill === 'name' || A.skill === 'name2', x = me ? px : A.x, z = me ? pz : A.z, r = me ? 6.5 : A.skill === 'raise' ? 1.6 : 3;
        gnd.put(G.WARN, x, z, 0, r, r, 0, 0, c[0], c[1], c[2], 0.9 * a1, 0.06, 0, 1); gnd.put(G.RING, x, z, 0, r * (0.55 + pul * 0.4), r * (0.55 + pul * 0.4), 0, 0.12, c[0], c[1], c[2], 0.5 * a1, 0.061); gnd.put(G.GLOW, x, z, 0, r, r, 0, 0, c[0], c[1], c[2], (me ? 0.12 : 0.35) * a1); gnd.put(G.RUNE, x, z, 0, r * 0.72, r * 0.72, 0, 0, c[0], c[1], c[2], 0.6 * a1, 0.062, 0, 2);
        if (!me) { const d = Math.hypot(x - px, z - pz); if (d > r + 0.9) { const a = Math.atan2(x - px, z - pz), m = (d - r + 0.8) / 2; gnd.put(G.LINE, px + Math.sin(a) * m, pz + Math.cos(a) * m, a, 0.07, m - 0.8, 1, 0, c[0], c[1], c[2], 0.5 * a1, 0.055, 0, 1); } }
      }
    }
    links.end();
  }
  return { event, update, ice, clear() { beams.length = chains.length = 0; rainAt.clear(); tiles.clear(); } };
}
