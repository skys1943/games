// 全部特效。持續的東西讀 g 的陣列；一次性的東西由事件觸發，放進固定容量的清單。
import * as THREE from 'three';
import { Particles, CELL, makeAsh, HERO } from './fx-particles.js';
import { Ribbons, makeGround, G, makeCards, C, makeWaves, makeDigits, NOISE } from './fx-batch.js';
import { pool, bellMesh, spectral, handGeo, shardGeo, chunkGeo, domeMesh, nameMeshes, relicModels, RELIC_COLOR } from './fx-props.js';

import { makeGhosts } from './fx-ghost.js';
import { makeBlade } from './fx-blade.js';
import { createHitFx } from './fx-hit.js';
import { createRoomFx } from './fx-rooms.js';
import { createGearFx, ECHO, ICE } from './fx-gear.js';
import { createTomb3Fx, RIP } from './fx-tomb3.js';
import { createSteleFx } from './fx-stele.js';
import { createOathFx } from './fx-oath.js';
import { createGear4Fx } from './fx-gear4.js';
import { createCoreFx } from './fx-core.js';
import { createTornFx, TORN_HUE } from './fx-torn.js';
import { createOmenFx } from './fx-omen.js';
import { createTomb2Fx, JADE, CINN, isBoss } from './fx-tomb2.js';

const R = Math.random, TAU = Math.PI * 2;
const rr = (a, b) => a + R() * (b - a);
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const V1 = new THREE.Vector3();
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const FIRE = [2.3, 0.68, 0.13], FIRE0 = FIRE, GOLD0 = [1.9, 1.02, 0.3], FOEF = [1.15, 0.05, 0.05], BOLT = [0.32, 0.85, 1.55], BOLT0 = BOLT, VIO = [0.85, 0.5, 1.6], STEEL = [0.95, 1.08, 1.35], GREEN = [0.28, 1.15, 0.38], GOLD = [1.9, 1.02, 0.3], FOE = [1.55, 0.17, 0.07], FOE2 = [1.5, 0.05, 0.13] /* 浸書墓：偏緋紅，跟火雨的橘分開 */, RED = [1.25, 0.09, 0.05], SOUL = [1.2, 0.07, 0.24];
const HUE = { bolt: BOLT, rod: BOLT, web: BOLT, storm: BOLT, wallbolt: BOLT, dash: STEEL, rain: FIRE, wall: FIRE, burn: FIRE, inferno: FIRE, fireball: FIRE, blast: GREEN, thrall: GREEN, toll: GOLD, beam: BOLT, tree: BOLT, orb: BOLT, spite: BOLT, wave: FIRE, implode: FIRE, giant: GREEN, leash: GREEN, echo: ECHO, ice: ICE, edict: JADE, loop: JADE, margin: JADE, shock: BOLT, shelf: [1.3, 0.85, 0.45], moon: STEEL, coal: FIRE, bind: GREEN, nail: BOLT, seize: RIP, blade: RIP, stele: GOLD, steleRise: GOLD, ward: BOLT, shell: FIRE, sigil: GOLD, choir: GREEN, recoil: BOLT, seam: [2.4, 1.0, 0.24], coffin: FIRE, vigil: GREEN, ram: [1.5, 1.25, 0.85], bone: [1.5, 1.3, 0.92], debt: GOLD, burst: BOLT, ember: FIRE, roll: [1.5, 1.3, 0.92], after: [1.0, 0.55, 2.0], ...TORN_HUE };

const INKY = { inkling: [0.006, 0.026, 0.026], scribe: [0.006, 0.022, 0.022], statue: [0.16, 0.16, 0.19], nameless: [0.05, 0.03, 0.09] }; // 墨做的東西流的是墨

export function createFx(scene, stage, quality, heroObj) {
  const ghosts = makeGhosts(scene, heroObj);
  let ghostT = 0, swingT = 0;
  const time = { value: 0 };
  let q = quality, scrH = 720;
  const parts = new Particles(scene, 2600);
  const rib = new Ribbons(scene, 2600);
  const gnd = makeGround(scene, 320, time);
  const top = makeGround(scene, 110, time); top.mesh.renderOrder = 19; // 敵人的預警與主角的圈
  const cards = makeCards(scene, 460, time);
  const waves = makeWaves(scene, 16, time);
  const digits = makeDigits(scene, 200);
  const ash = makeAsh(scene, 420);
  const M_ = stage.mats;
  const BG = bellMesh(), bells = pool(scene, BG, M_.bell, 14, { colors: true }), bellGhost = pool(scene, BG, spectral(), 4, { cast: false, colors: true });
  bellGhost.mesh.renderOrder = 7;
  const hands = pool(scene, handGeo(), M_.bone, 24);
  const shards = pool(scene, shardGeo(), M_.slab, 60, { colors: true });
  const chunks = pool(scene, chunkGeo(), M_.bronze, 40);
  const dome = domeMesh(scene, stage.T, time);
  const chars = nameMeshes(scene, time);
  const relics = relicModels(scene, M_);
  // 貼地薄霧
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(46, 36), new THREE.ShaderMaterial({
    uniforms: { time, k: { value: 1 }, ca: { value: new THREE.Color(0.1, 0.16, 0.22) } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float time, k; uniform vec3 ca; varying vec2 vP;${NOISE}
void main(){ float n = fbm(vP * 0.2 + vec2(time * 0.05, time * 0.02)), m = fbm(vP * 0.47 - vec2(time * 0.07, 0.0) + n); float e = max(smoothstep(8.0, 15.0, abs(vP.x)), smoothstep(6.0, 11.5, abs(vP.y))); float a = smoothstep(0.4, 0.85, n * 0.6 + m * 0.55) * (0.10 + 0.34 * e) * k; gl_FragColor = vec4(ca, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  mist.rotation.x = -Math.PI / 2; mist.position.y = 0.55; mist.renderOrder = 8;
  scene.add(mist);

  // ── 燈池：數量固定，只改強度
  const LN = { high: 4, mid: 3, low: 1 };
  const lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffffff, 0, 12, 1.7); l.u = { k: 0, d: 1, t: 9, dur: 1 }; scene.add(l); return l; });
  let fk = 1; // 「閃光」關掉時，星芒、亮面、瞬間燈光只剩不到兩成
  const light = (x, y, z, c, k, dur, dist = 12) => {
    k *= fk;
    let best = null, b = 1e9;
    for (let i = 0; i < (LN[q] || 3); i++) { const l = lights[i], v = l.u.k * Math.max(0, 1 - l.u.t / l.u.dur); if (v < b) { b = v; best = l; } }
    if (!best || b > k) return;
    best.position.set(x, y, z); const m = Math.max(c[0], c[1], c[2], 0.01); best.color.setRGB(c[0] / m, c[1] / m, c[2] / m); best.distance = dist; best.u.k = k; best.u.t = 0; best.u.dur = dur;
  };

  // ── 一次性清單
  const blade = makeBlade(scene, heroObj, time), SLASH = [2.1, 0.72, 0.17], SHADOW = [1.5, 0.2, 0.08]; // 主角的斬行：熔金刀光、血紅殘影
  const bolts = [], decals = [], fly = [], meteors = [], waveL = [], nums = [], cardsL = [], gore = [], bigBells = [], graves = [], again = new Map();
  const cap = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };
  const decal = (kind, x, z, o) => { decals.push({ kind, x, z, t: 0, dur: 1, rot: R() * TAU, sx: 1, c: FIRE, a: 1, seed: R() * 9, y: 0.03, tilt: 0, p: 0, grow: 0, k: 1, ...o }); if (fk < 1 && (kind === G.GLOW || (kind === G.RING && o.grow))) decals[decals.length - 1].a *= fk; cap(decals, 110); };
  const card = (kind, x, y, z, o) => { cardsL.push({ kind, x, y, z, t: 0, dur: 0.5, w: 1, h: 1, c: FIRE, a: 1, hot: 1, seed: R() * 9, grow: 0, vy: 0, ...o }); cap(cardsL, 90); };
  const n_ = (n) => Math.ceil(n * (q === 'high' ? 1 : q === 'mid' ? 0.7 : 0.4));
  const sparks = (x, y, z, c, n, v = 6, s = 0.1, life = 0.4, grav = 11, dx = 0, dz = 0) => { for (let i = n_(n); i > 0; i--) { const a = R() * TAU, u = rr(0.3, 1) * v; parts.emit(x, y, z, Math.cos(a) * u + dx * v, rr(0.1, 0.9) * v, Math.sin(a) * u + dz * v, life * rr(0.6, 1.4), s * rr(0.7, 1.3), s * 0.3, CELL.SPARK, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 1, 1, grav, 1.5, 0, 0.13); } };
  const dust = (x, z, r, n, v, c = [0.16, 0.17, 0.19], a = 0.5, life = 1.2) => { for (let i = n_(n); i > 0; i--) { const t = R() * TAU; parts.emit(x + Math.cos(t) * r, rr(0.1, 0.4), z + Math.sin(t) * r, Math.cos(t) * v * rr(0.5, 1.1), rr(0.3, 1.5), Math.sin(t) * v * rr(0.5, 1.1), life * rr(0.7, 1.3), rr(0.5, 0.9), rr(1.6, 2.6), CELL.SMOKE, ...c, a, 0, -0.1, 2.4, rr(-0.6, 0.6)); } };
  const flare = (x, y, z, c, s, life = 0.14) => parts.emit(x, y, z, 0, 0, 0, life, s, s * 1.3, CELL.STAR, c[0] * 2 * fk, c[1] * 2 * fk, c[2] * 2 * fk, 1, 1, 0, 0);
  const glow = (x, y, z, c, s, life = 0.2, a = 0.7) => parts.emit(x, y, z, 0, 0, 0, life, s, s * 1.2, CELL.GLOW, c[0], c[1], c[2], a * fk, 1, 0, 0);
  const debris = (set, x, y, z, n, v, s, up = 1, life = 2.2) => { for (let i = Math.ceil(n * (q === 'low' ? 0.4 : 1)); i > 0; i--) { const a = R() * TAU, u = rr(0.3, 1) * v; fly.push({ set, x, y, z, vx: Math.cos(a) * u, vy: rr(0.5, 1.1) * v * up, vz: Math.sin(a) * u, rx: R() * 6, ry: R() * 6, rz: R() * 6, w: rr(-9, 9), s: s * rr(0.5, 1.3), t: 0, dur: life * rr(0.8, 1.2) }); } cap(fly, 90); };
  const wave = (x, z, r0, r1, dur, c, h, a = 1, delay = 0) => { waveL.push({ x, z, r0, r1, dur, c, h, a: a * fk, t: -delay }); cap(waveL, 10); };

  // ── 閃電：折線每 45 毫秒重抖一次
  const zag = (ax, ay, az, bx, by, bz, w, c, k, seed, amp = 0.3, core = 1) => {
    const d = Math.hypot(bx - ax, by - ay, bz - az);
    if (!(d > 1e-4)) return;
    const n = Math.min(26, Math.max(2, Math.ceil(d / 0.42)));
    const ux = (bz - az) / d, uz = -(bx - ax) / d, flat = Math.hypot(ux, uz) > 0.2;
    let px = ax, py = ay, pz = az;
    for (let i = 1; i <= n; i++) {
      const t = i / n, env = i === n ? 0 : Math.min(1, Math.sin(t * Math.PI) * 1.6), o = (hash(seed + i * 1.7) - 0.5) * 2 * amp * env, v = (hash(seed + i * 3.1 + 5) - 0.5) * 1.5 * amp * env;
      const x = lerp(ax, bx, t) + (flat ? ux : 1) * o, y = lerp(ay, by, t) + (flat ? v : 0), z = lerp(az, bz, t) + (flat ? uz * o : v);
      rib.seg(px, py, pz, x, y, z, w, w, c[0], c[1], c[2], k, k, core);
      if (hash(seed + i * 7.7) > 0.8 && i < n) { // 分支
        let qx = x, qy = y, qz = z; const an = hash(seed + i) * TAU, L = 0.35 + hash(seed + i * 2.2) * 0.5;
        for (let j = 1; j <= 3; j++) { const nx = qx + Math.cos(an) * L * 0.55 + (hash(seed + i + j * 9) - 0.5) * 0.35, ny = Math.max(0.04, qy - 0.22 * j * L), nz = qz + Math.sin(an) * L * 0.55 + (hash(seed + i + j * 5) - 0.5) * 0.35; rib.seg(qx, qy, qz, nx, ny, nz, w * 0.5 * (1 - j * 0.2), w * 0.5 * (0.8 - j * 0.2), c[0], c[1], c[2], k * 0.75, k * 0.5, 0.8); qx = nx; qy = ny; qz = nz; }
      }
      px = x; py = y; pz = z;
    }
  };

  const explode = (x, z, r, c, pow = 1) => {
    decal(G.GLOW, x, z, { sx: r * 1.5, c, dur: 0.3, a: 0.6 });
    decal(G.RING, x, z, { sx: r * 1.25, dur: 0.34, c: c.map((v) => v * 1.3), p: 0.18, grow: 1, a: 0.8 });
    decal(G.CRACK, x, z, { sx: r * 0.95, dur: 3.2, c, p: 11, a: 0.95, ember: 1 });
    sparks(x, 0.4, z, c, 26 * pow, 7 + r, 0.12, 0.6, 12); dust(x, z, r * 0.5, 12 * pow, 4);
    glow(x, 0.8, z, c, r * 1.1, 0.12, 0.45); light(x, 1.5, z, c, 42 * pow, 0.4, 12); // 亮面短一點，才看得到誰被炸到
  };

  const X = { scene, stage, time, parts, rib, gnd, top, cards, zag, decal, card, sparks, dust, flare, glow, debris, wave, light, explode, n_, fk: () => fk, low: () => q === 'low', fly, bolts, FIRE, BOLT, STEEL, GREEN, GOLD, FOE, RED };
  const rooms = createRoomFx(X), gear = createGearFx(X), tomb = createTomb2Fx(X), tomb3 = createTomb3Fx(X), strike = createHitFx(X, { HUE, INKY, nums });
  const stele = createSteleFx(X, (c) => ghosts.capture(c, 0.42));
  const oath = createOathFx(X, bellGhost), gear4 = createGear4Fx(X), core = createCoreFx(X, (c) => ghosts.capture(c, 0.5)), torn = createTornFx(X, (c) => ghosts.capture(c, 0.4)), omens = createOmenFx(X);
  X.marks = (g, gl, dt) => { stele.glyphs(g, gl, dt); torn.glyphs(g, gl); };

  function event(e, g, opt) {
    const { x, z } = e, p = g.player; fk = opt.flash === false ? 0.18 : 1;
    rooms.event(e, g); gear.event(e, g); tomb.event(e, g, opt); tomb3.event(e, g); stele.event(e, g); oath.event(e, g); gear4.event(e, g); core.event(e, g); torn.event(e, g); omens.event(e, g);
    switch (e.type) {
      case 'cast': {
        const hx = p.x + Math.sin(p.a) * 0.55, hz = p.z + Math.cos(p.a) * 0.55;
        const own = (k) => p.torn?.includes(k); // 換成菁英的名：起手的光在 fx-torn.js
        if (own(e.skill === 'bolt' ? 'brand' : e.skill === 'rain' ? 'volley' : '')) break;
        if (e.skill === 'bolt') { flare(hx, 1.35, hz, BOLT, 0.9, 0.1); }
        else if (e.skill === 'rain') { decal(G.RUNE, p.x, p.z, { sx: 1.5, c: FIRE, dur: 0.6, y: 0.05 }); sparks(p.x, 1.9, p.z, FIRE, 14, 3, 0.09, 0.5, -3); light(p.x, 2, p.z, FIRE, 20, 0.4); }
        else if (e.skill === 'raise') { decal(G.RUNE, p.x, p.z, { sx: 1.5, c: GREEN, dur: 0.6, y: 0.05 }); light(p.x, 1, p.z, GREEN, 18, 0.4); }
        else if (e.skill === 'name' || e.skill === 'name2') { decal(G.RUNE, p.x, p.z, { sx: 2.4, c: e.id === 'edict' ? JADE : e.id === 'seize' ? RIP : GOLD, dur: e.id === 'seize' || e.id === 'stele' ? 0.5 : 1.5, y: 0.05 }); }
        break;
      }
      case 'bolt': {
        const same = bolts.reduce((n, b) => n + (b.t === 0), 0), crowd = same > 2; // 同一格好幾道雷：後面的只畫細線，不疊亮面
        const w = (e.source === 'player' ? 0.17 : 0.12) * (crowd ? 0.6 : 1), BOLT = e.source === 'mirror' ? VIO : BOLT0;
        bolts.push({ pts: e.pts.map((v) => ({ ...v })), t: 0, dur: e.source === 'rain' ? 0.32 : crowd ? 0.2 : 0.27, w, s: R() * 99, sky: e.source === 'rain', c: BOLT, k: crowd ? 0.6 : 1 }); cap(bolts, 26);
        for (let i = 1; i < e.pts.length; i++) { const v = e.pts[i], few = crowd || i > 3; if (!few) { flare(v.x, v.y, v.z, BOLT, 0.6, 0.08); decal(G.GLOW, v.x, v.z, { sx: 1.3, c: BOLT, dur: 0.14, a: 0.5 }); } sparks(v.x, v.y, v.z, BOLT, few ? 2 : 6, 8, 0.07, 0.16, 9); for (let j = 0; j < (few ? 1 : 4); j++) { const a = R() * TAU, l = rr(0.45, 1.05), y2 = v.y + rr(-0.5, 0.7); fly.push({ set: 'streak', x: v.x, y: Math.max(0.08, y2), z: v.z, x2: v.x + Math.cos(a) * l, z2: v.z + Math.sin(a) * l, c: BOLT, s: 0.05, t: 0, dur: rr(0.09, 0.15) }); } }
        if (!crowd) { const m = e.pts[e.pts.length >> 1]; light(m.x, 1.7, m.z, BOLT, e.source === 'player' ? 40 : 22, 0.2, 11); }
        if (e.source === 'rain') { const l = e.pts[e.pts.length - 1]; decal(G.RING, l.x, l.z, { sx: 1.5, dur: 0.28, c: BOLT, p: 0.3, grow: 1 }); }
        break;
      }
      case 'dashStart': dust(x, z, 0.3, 7, 3, [0.2, 0.21, 0.24], 0.4, 0.7); break;
      case 'dashEnd': {
        const dx = x - e.x0, dz = z - e.z0, L = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz), ux = dx / L, uz = dz / L, col = e.thrall ? GREEN : SLASH;
        decal(G.CUT, (x + e.x0) / 2, (z + e.z0) / 2, { rot: a, sx: 0.24, sz: L * 0.52, c: col, dur: 2.4, ember: 1, a: 0.95 });
        const sd = e.back ? -1 : 1;
        for (const [k, s, o, tl] of [[0.3, 1.75, 0.5, 0.35], [0.64, 2.15, -0.42, -0.28]]) decal(e.thrall ? G.SLASH : G.EMBER, e.x0 + dx * k, e.z0 + dz * k, { rot: a + o * sd, sx: e.thrall ? s : s * 1.18, c: e.thrall ? col.map((v) => v * 1.5) : col, dur: (e.thrall ? 0.3 : 0.4) + k * 0.1, p: 3.1, y: 0.75, tilt: tl, lin: 1 });
        if (!e.thrall) { // 劍過之處燒焦，焦痕上還冒著火星
          const m = Math.max(2, Math.round(L / 1.5)); for (let i = 0; i < m; i++) { const k = (i + 0.5) / m; decal(G.SCORCH, e.x0 + dx * k + rr(-0.15, 0.15), e.z0 + dz * k + rr(-0.15, 0.15), { sx: rr(0.75, 1.05), c: SLASH, p: 0.9, dur: 2.2 + k * 0.6 }); }
          for (let i = n_(26); i > 0; i--) { const k = R(); parts.emit(e.x0 + dx * k + rr(-0.2, 0.2), 0.08, e.z0 + dz * k + rr(-0.2, 0.2), rr(-0.4, 0.4), rr(0.7, 2.4), rr(-0.4, 0.4), rr(0.6, 1.5), 0.06, 0.015, CELL.GLOW, 3.4, 1.3, 0.28, 1, 1, -0.4, 0.5); }
        }
        if (e.thrall) for (let i = 0; i < 4; i++) card(C.GHOST, e.x0 + dx * i / 4.6, 0, e.z0 + dz * i / 4.6, { w: 1.3, h: 1.95, c: col, a: 0.14 + i * 0.12, dur: 0.2 + i * 0.07 });
        for (let i = 0; i < 3; i++) { const s = (i - 1) * 0.3; fly.push({ set: 'streak', x: e.x0 + uz * s, y: 0.7 + i * 0.35, z: e.z0 - ux * s, x2: x + uz * s - ux * 0.6, z2: z - ux * s - uz * 0.6, c: col, s: i === 1 ? 0.13 : 0.06, t: 0, dur: 0.22 + i * 0.05 }); }
        for (let i = n_(14); i > 0; i--) { const k = R(); parts.emit(e.x0 + dx * k, rr(0.1, 1.3), e.z0 + dz * k, ux * rr(1, 5), rr(0, 1.5), uz * rr(1, 5), rr(0.25, 0.5), 0.09, 0.02, CELL.SPARK, col[0] * 1.6, col[1] * 1.6, col[2] * 1.6, 1, 1, 5, 2, 0, 0.12); }
        light(e.x0 + dx * 0.6, 1.4, e.z0 + dz * 0.6, col, 26, 0.25, 9);
        break;
      }
      case 'rainStart': decal(G.GLOW, x, z, { sx: 3.4, c: FIRE, dur: 0.5, a: 0.5 }); break;
      case 'fireball': meteors.push({ x, z, x0: x + 3, z0: z - 4, h: 11, t: 0, dur: 0.16, s: 1.25, r: e.r, big: true }); break;
      case 'inferno': {
        const P = e.pts; let ax = 0, az = 0; for (const v of P) { ax += v.x / P.length; az += v.z / P.length; }
        // 以三角扇撒火
        for (let i = 0; i < n_(60); i++) { const k = Math.floor(R() * P.length), A = P[k], B = P[(k + 1) % P.length]; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const fx = ax + (A.x - ax) * u + (B.x - ax) * v, fz = az + (A.z - az) * u + (B.z - az) * v; card(C.FLAME, fx, 0, fz, { w: rr(0.9, 1.5), h: rr(1.3, 2.7), c: FIRE, dur: rr(0.5, 1.1), t: -R() * 0.18, a: 0.85 }); if (i % 6 === 0) decal(G.SCORCH, fx, fz, { sx: rr(1, 1.7), c: FIRE, p: 1.6, dur: 3.4 }); if (i % 3 === 0) sparks(fx, 0.5, fz, FIRE, 2, 5, 0.1, 0.8, -1); }
        for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / 0.6); for (let j = 0; j < n; j++) card(C.FLAME, lerp(A.x, B.x, j / n), 0, lerp(A.z, B.z, j / n), { w: 0.9, h: rr(0.9, 1.6), c: FIRE, dur: rr(0.6, 1.2), a: 0.9 }); }
        light(ax, 2, az, FIRE, 90, 0.8, 15);
        break;
      }
      case 'raise': {
        decal(G.CRACK, x, z, { sx: 2.6, c: GREEN, dur: 2.6, p: 13, ember: 1 }); decal(G.GLOW, x, z, { sx: 3.2, c: GREEN, dur: 1, a: 0.6 });
        light(x, 0.8, z, GREEN, 34, 1.1, 10); sparks(x, 0.2, z, GREEN, 14, 4, 0.09, 0.8, 1);
        for (let i = 0; i < 5; i++) card(C.WISP, x + rr(-1.6, 1.6), 0, z + rr(-1.3, 1.3), { w: rr(1, 1.7), h: rr(1.4, 2.3), c: [0.08, 0.42, 0.14], hot: 0.3, a: 0.75, dur: rr(0.9, 1.5) });
        for (let i = 0; i < e.n; i++) { const a = i / e.n * TAU + 0.6; for (let k = 0; k < 2; k++) graves.push({ x: x + Math.sin(a) * 1.3 + rr(-0.4, 0.4), z: z + Math.cos(a) * 1.3 + rr(-0.35, 0.35), a: R() * TAU, t: -R() * 0.15, dur: 0.95, s: rr(0.95, 1.3) }); }
        cap(graves, 24); break;
      }
      case 'thrallDie': card(C.WISP, x, 0, z, { w: 1.3, h: 2, c: [0.06, 0.34, 0.12], hot: 0.4, a: 0.7, dur: 0.8 }); sparks(x, 0.8, z, GREEN, 8, 3, 0.08, 0.6, 2); decal(G.SCORCH, x, z, { sx: 0.9, c: GREEN, p: 0.8, dur: 2.5 }); break;
      case 'blast': { const many = decals.filter((d) => d.boom && d.t < 0.18).length; if (many) { decal(G.RING, x, z, { sx: e.r * 1.25, dur: 0.38, c: GREEN, p: 0.2, grow: 1 }); decal(G.CRACK, x, z, { sx: e.r * 0.9, dur: 3, c: GREEN, p: 11, a: 0.9, ember: 1 }); sparks(x, 0.4, z, GREEN, 14, 8, 0.11, 0.5); } else explode(x, z, e.r, GREEN, 0.7); decal(G.GLOW, x, z, { sx: 0.6, c: GREEN, dur: 0.2, a: 0.2, boom: 1 }); if (many > 1) break; } for (let i = 0; i < 5; i++) { const a = i * 1.257; card(C.FLAME, x + Math.cos(a) * 0.8, 0, z + Math.sin(a) * 0.7, { w: 1.5, h: 2.3, c: GREEN, dur: 0.5, grow: 0.6 }); } debris('bone', x, 0.7, z, 6, 6, 0.17); break;
      case 'bellAgain': again.set(e.id, 0); break;
      case 'tollDrop': if (!e.hostile) { bigBells.push({ x, z: z - 2.5, t: 0, dur: 2.6, n: 0 }); cap(bigBells, 2); decal(G.WARN, x, z, { sx: 2.6, c: GOLD, dur: 0.36, fillT: 1, y: 0.04 }); } break;
      case 'toll': {
        if (e.hostile) { light(x, 2.5, z, RED, 40, 0.5, 14); decal(G.RING, x, z, { sx: 4, c: RED, dur: 0.4, p: 0.3, grow: 1 }); sparks(x, 2.6, z, RED, 10, 6, 0.1, 0.5, 6); break; }
        const n = e.n, r = [2.5, 4.5, 6.5][n - 1] || 6.5, b = bigBells[bigBells.length - 1]; if (b) b.n = n;
        wave(x, z, 0.8, r * 1.12, 0.34, GOLD, 1.5 + n * 0.3); wave(x, z, 0.5, r * 0.95, 0.42, GOLD, 0.7, 0.6, 0.06);
        decal(G.RING, x, z, { sx: r * 1.2, c: GOLD.map((v) => v * 1.4), dur: 0.42, p: 0.3, grow: 1 }); decal(G.GLOW, x, z, { sx: r * 1.4, c: GOLD, dur: 0.5, a: 0.55 });
        decal(G.RUNE, x, z, { sx: r, c: GOLD, dur: 0.8, y: 0.05 });
        light(x, 3, z - 1, GOLD, 90 + n * 30, 0.4, 18); dust(x, z, r * 0.45, 12 + n * 6, 6 + n * 2, [0.24, 0.2, 0.15], 0.5, 1.5);
        if (n === 1) { decal(G.CRACK, x, z - 1.7, { sx: 5.2, c: GOLD, dur: 5, p: 15, ember: 1 }); debris('stone', x, 0.2, z - 1.8, 20, 7.5, 0.34, 1.1, 2.6); sparks(x, 0.3, z - 1.8, GOLD, 50, 11, 0.13, 0.8, 13); dust(x, z - 2, 2, 26, 8, [0.26, 0.23, 0.19], 0.6, 1.9); } else { sparks(x, 0.3, z, GOLD, 22, 10, 0.1, 0.6, 9); debris('stone', x, 0.1, z - 1.5, 6, 5, 0.18); }
        break;
      }
      // 命中的長相由 hits() 一次畫（fx-hit.js）；這裡只留血跡與菁英的爆光
      case 'die': {
        if (!INKY[e.kind] && e.source !== 'rain' && e.source !== 'wall' && e.source !== 'burn') gore.push({ x: x + (e.dx || 0) * 0.5, z: z + (e.dz || 0) * 0.5, s: rr(0.6, 1) * (e.kind === 'crawler' ? 0.8 : 1.15) * (e.elite ? 1.6 : 1), t: 0, seed: R() * 9, rot: R() * TAU }); cap(gore, 26);
        if (e.elite) { explode(x, z, 2.2, GOLD, 0.8); card(C.PILLAR, x, 0, z, { w: 1.6, h: 5, c: GOLD, dur: 1.1 }); }
        break;
      }
      case 'block': { const l = Math.hypot(p.x - x, p.z - z) || 1, ux = (p.x - x) / l, uz = (p.z - z) / l; flare(x + ux * 0.5, 1.1, z + uz * 0.5, [1.5, 1.2, 0.7], 0.75, 0.09); sparks(x + ux * 0.5, 1.1, z + uz * 0.5, [1.5, 1.0, 0.4], 9, 4, 0.08, 0.3, 11, ux * 0.8, uz * 0.8); break; } // 火星彈回出手的人那邊
      case 'shieldBreak': light(x, 1.6, z, [1.6, 1.1, 0.6], 24, 0.22, 8); break; // 切線與鐵片在 fx-hit.js
      case 'spawn': if (!isBoss(e.kind)) { dust(x, z, 0.35, 5, 1.6, [0.14, 0.15, 0.16], 0.5, 0.9); decal(G.CRACK, x, z, { sx: 0.95, c: [0.05, 0.05, 0.06], dur: 1.6, p: 8 }); } break;
      case 'hurt': flare(p.x, 1.2, p.z, RED, 1.5, 0.12); for (let i = n_(12); i > 0; i--) { const a = R() * TAU; parts.emit(p.x, 1.1, p.z, Math.cos(a) * rr(1, 5), rr(1, 4), Math.sin(a) * rr(1, 5), 0.5, 0.13, 0.04, CELL.DROP, 0.6, 0.02, 0.02, 1, 0, 13, 0.6, 0, 0.05); } break;
      case 'roll': dust(x, z, 0.25, 8, 2.6, [0.2, 0.21, 0.23], 0.42, 0.7); break;
      case 'shoot': flare(x, 1.3, z, SOUL, 1.2, 0.16); light(x, 1.5, z, SOUL, 16, 0.3, 8); break;
      case 'land': {
        const r = e.r || 2;
        if (e.move === 'quill' || e.move === 'hookline' || e.move === 'lunge' || e.move === 'flurry' || e.move === 'seize' || e.move === 'grave' /* fx-oath.js */) break;
        if (e.move === 'leap') { dust(x, z, 0.4, 6, 3); break; }
        if (e.move === 'curse') { explode(x, z, r, SOUL, 0.7); for (let i = 0; i < 4; i++) card(C.FLAME, x + rr(-1, 1), 0, z + rr(-1, 1), { w: 1.1, h: 1.9, c: SOUL, dur: 0.45 }); break; }
        if (e.move === 'sweep') { const b = g.boss || p; decal(G.SLASH, x, z, { rot: b.a, sx: r, c: FOE.map((v) => v * 1.5), dur: 0.34, p: 2.6, y: 1, tilt: 0, lin: 1 }); dust(x + Math.sin(b.a) * r * 0.6, z + Math.cos(b.a) * r * 0.6, 1.5, 14, 4); light(x + Math.sin(b.a) * 3, 1.5, z + Math.cos(b.a) * 3, FOE, 36, 0.3); break; }
        const big = e.move === 'slam' || e.move === 'bells';
        decal(G.CRACK, x, z, { sx: r * 1.15, c: FOE, dur: 4, p: 12, ember: 1 }); decal(G.RING, x, z, { sx: r * 1.4, c: FOE, dur: 0.36, p: 0.3, grow: 1 });
        dust(x, z, r * 0.45, big ? 18 : 9, 5.5, [0.2, 0.18, 0.17], 0.55, 1.4); sparks(x, 0.3, z, FOE, big ? 26 : 10, 8, 0.11, 0.55); debris('stone', x, 0.1, z, big ? 10 : 4, 5.5, 0.24); light(x, 1.4, z, FOE, big ? 46 : 20, 0.4, 11);
        break;
      }
      case 'clear': wave(x, z, 1, 14, 0.9, [0.5, 0.62, 0.8], 0.5, 0.5); break;
      case 'drop': { if (e.core) break; const c = RELIC_COLOR[e.relic] || GOLD; decal(G.RING, x, z, { sx: 2.4, c, dur: 0.6, p: 0.25, grow: 1 }); sparks(x, 0.5, z, c, 20, 5, 0.1, 0.8, 6); light(x, 1.5, z, c, 26, 0.8, 9); break; }
      case 'relic': case 'combo': { const c = e.type === 'relic' ? RELIC_COLOR[e.id] || GOLD : GOLD; decal(G.RUNE, x, z, { sx: 2.2, c, dur: 1, y: 0.05 }); decal(G.RING, x, z, { sx: 3, c, dur: 0.5, p: 0.2, grow: 1 }); sparks(x, 0.6, z, c, 26, 5, 0.1, 0.9, -2); light(x, 2, z, c, 34, 0.7, 10); card(C.PILLAR, x, 0, z, { w: 1.4, h: 4.6, c, dur: 0.7, a: 0.7, hot: 0.4 }); break; }
      case 'boss': if (g.boss?.kind === 'scribe') { decal(G.INK, x, z, { sx: 5, c: JADE, dur: 4, lin: 0 }); wave(x, z, 1, 9, 0.7, JADE, 1.2); light(x, 3, z, JADE, 90, 1.6, 18); sparks(x, 0.4, z, JADE, 40, 8, 0.12, 1); break; } decal(G.CRACK, x, z, { sx: 4.5, c: [0.3, 0.04, 0.02], dur: 3, p: 15, ember: 1 }); dust(x, z, 1.6, 30, 6, [0.2, 0.18, 0.17], 0.6, 2.2); debris('stone', x, 0.2, z, 16, 7, 0.3); light(x, 3, z, FOE, 80, 1.6, 18); wave(x, z, 1, 7, 0.5, [0.45, 0.42, 0.4], 0.8, 0.5); break;
      case 'bossPhase': if (g.boss?.kind === 'scribe') { wave(x, z, 1, 13, 0.7, CINN, 1.5); wave(x, z, 1, 9, 0.6, JADE, 1, 1, 0.1); light(x, 3, z, CINN, 90, 0.9, 18); sparks(x, 2.5, z, JADE, 40, 9, 0.12, 0.9); break; } wave(x, z, 1, 13, 0.7, RED, 1.5); light(x, 3, z, RED, 90, 0.9, 18); sparks(x, 2.5, z, GOLD, 40, 9, 0.12, 0.9); debris('bronze', x, 3, z, 10, 6, 0.24); break;
      case 'domeBreak': dome.userData.break = 0; flare(x, 3, z, GOLD, 7, 0.25); debris('bronze', x, 2.6, z, 26, 9, 0.5, 0.9, 2.6); sparks(x, 2.6, z, GOLD, 60, 12, 0.14, 0.9); wave(x, z, 2, 9, 0.5, GOLD, 2); light(x, 3, z, GOLD, 130, 0.6, 18); break;
      case 'domeBurst': for (let i = 0; i < 3; i++) wave(x, z, 2, 22, 0.8, RED, 3 - i * 0.7, 1, i * 0.09); decal(G.RING, x, z, { sx: 20, c: RED.map((v) => v * 1.4), dur: 0.8, p: 0.2, grow: 1 }); light(x, 4, z, RED, 180, 0.9, 26); sparks(x, 2, z, RED, 70, 16, 0.14, 1); break;
      case 'bossKneel': dust(x, z, 1.4, 26, 5, [0.2, 0.18, 0.17], 0.6, 1.8); if (g.boss?.kind === 'scribe') { wave(x, z, 1, 8, 0.6, JADE, 0.8, 0.7); break; } debris('bronze', x, 3.4, z, 12, 5, 0.26); wave(x, z, 1, 8, 0.6, GOLD, 0.8, 0.7); break;
      case 'taken': {
        const GOLD = e.id === 'edict' ? JADE : e.id === 'seize' ? RIP : GOLD0, T = tear; T.burst = 1e-4; const X = T.x, Z = T.z;
        for (let i = 0; i < 3; i++) wave(X, Z, 0.5, 9 + i * 5, 0.6 + i * 0.2, GOLD, 2.4 - i * 0.6, 1, i * 0.08);
        decal(G.CRACK, X, Z, { sx: 5, c: GOLD, dur: 5, p: 15, ember: 1 }); decal(G.GLOW, X, Z, { sx: 9, c: GOLD, dur: 0.6, a: 0.45 });
        sparks(X, T.y, Z, GOLD, 110, 15, 0.16, 1.1, 5); flare(X, T.y, Z, GOLD, 5, 0.22); light(X, 3, Z, GOLD, 120, 0.9, 24); dust(X, Z, 1, 30, 9, [0.3, 0.24, 0.16], 0.5, 1.8);
        break;
      }
      case 'finale': wave(p.x, p.z, 1, 18, 1.1, GOLD, 0.8, 0.6); break;
      case 'dead': decal(G.BLOOD, x, z, { sx: 1.7, c: [0.2, 0.008, 0.01], dur: 99, a: 0.9 }); break;
      case 'revive': { // 未亡：碑裂開，熔金從腳下衝出來。亮面都在地上與外圈，不蓋住主角和預警
        for (let i = 0; i < 3; i++) wave(x, z, 1.7, 5.4 + i * 1.4, 0.45 + i * 0.12, GOLD, 1.9 - i * 0.45, 0.85, i * 0.08);
        decal(G.CRACK, x, z, { sx: 5, c: GOLD, dur: 3.2, p: 15, ember: 1 }); decal(G.RUNE, x, z, { sx: 3, c: GOLD, dur: 1.6, y: 0.05 });
        decal(G.RING, x, z, { sx: 6, c: GOLD, dur: 0.5, p: 0.26, grow: 1 }); decal(G.GLOW, x, z, { sx: 5, c: FIRE, dur: 0.3, a: 0.22 });
        card(C.PILLAR, x, 0, z - 0.9, { w: 2.2, h: 6, c: GOLD, dur: 0.9, a: 0.75, hot: 0.4 });
        for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.4; card(C.FLAME, x + Math.cos(a) * 1.7, 0, z + Math.sin(a) * 1.4, { w: 0.9, h: 1.7, c: FIRE, dur: 0.6 + i * 0.05, grow: 0.4, a: 0.8, hot: 0.6 }); }
        debris('stone', x, 0.2, z, 14, 7, 0.24, 1.1, 2); sparks(x, 0.5, z, GOLD, 70, 11, 0.13, 1, 7); dust(x, z, 1, 16, 7, [0.26, 0.2, 0.13], 0.45, 1.4); light(x, 2.4, z, GOLD, 120, 0.9, 18);
        break;
      }
      case 'spite': { // 記仇的人：一圈雷繞著身體炸開，跟鏈雷同一種光
        const r = e.r || 3.2, ring = (k, y, n, w, dur) => { const o = R() * TAU; bolts.push({ pts: Array.from({ length: n + 1 }, (_, i) => ({ x: x + Math.cos(o + i * TAU / n) * r * k, y, z: z + Math.sin(o + i * TAU / n) * r * k })), t: 0, dur, w, s: R() * 99, sky: false, c: BOLT, k: 1 }); };
        ring(0.96, 0.35, 14, 0.17, 0.42); ring(0.62, 0.7, 9, 0.11, 0.24);
        for (let i = 0; i < 4; i++) { const a = R() * 0.6 + i * TAU / 4; bolts.push({ pts: [{ x, y: 1, z }, { x: x + Math.cos(a) * r, y: 0.15, z: z + Math.sin(a) * r }], t: 0, dur: 0.26, w: 0.12, s: R() * 99, sky: false, c: BOLT, k: 0.9 }); }
        cap(bolts, 26);
        decal(G.RING, x, z, { sx: r * 1.15, c: BOLT, dur: 0.4, p: 0.24, grow: 1 }); decal(G.SCORCH, x, z, { sx: r * 0.7, c: BOLT, p: 0.8, dur: 1.4, a: 0.6 }); sparks(x, 0.6, z, BOLT, 26, 9, 0.09, 0.35, 8); light(x, 1.8, z, BOLT, 60, 0.35, 11);
        break;
      }
      default:
    }
  }

  const tear = { x: 0, y: 2.6, z: 0, burst: 0, set: 0 };
  let tick = 0;
  function update(g, dt, alpha, camera, opt) {
    time.value += dt; fk = opt.flash === false ? 0.18 : 1; const t = time.value, p = g.player;
    const NAMEC = g.boss?.kind === 'scribe' ? JADE : g.boss?.kind === 'nameless' ? RIP : GOLD; // 撕名演出的顏色
    tick += dt;
    const frame = Math.floor(t / 0.045);
    const ix = (o) => lerp(o.px ?? o.x, o.x, alpha), iz = (o) => lerp(o.pz ?? o.z, o.z, alpha);
    const px = ix(p), pz = iz(p);
    // 主角前方的特效讓路；畫面外快到的敵人在邊緣地上先亮一塊
    { const e = camera.matrixWorldInverse.elements, vz = -(e[2] * px + e[6] * 0.95 + e[10] * pz + e[14]); V1.set(px, 0.95, pz).project(camera); HERO.value.set((V1.x * 0.5 + 0.5) * scrH * camera.aspect, (V1.y * 0.5 + 0.5) * scrH, opt.menu ? 0.01 : scrH * 0.5 * camera.projectionMatrix.elements[5] * 1.15 / Math.max(1, vz), V1.z * 0.5 + 0.5); }
    rib.begin(camera, 1.1 / (scrH * 0.5 * camera.projectionMatrix.elements[5])); gnd.begin(); top.begin(); cards.begin(); waves.begin(); digits.begin(); bells.begin(); bellGhost.begin(); hands.begin(); shards.begin(); chunks.begin();

    const FL = stage.look.flame, lit = stage.bright < 0.45 ? Math.max(0, (stage.bright - 0.12) / 0.33) : 1, mu = mist.material.uniforms; mu.ca.value.setRGB(...stage.look.mist);
    rooms.update(g, dt, opt); stele.update(g, dt, alpha, opt, px, pz); gear.update(g, dt, alpha, opt, px, pz); tomb.update(g, dt, alpha, opt, px, pz); tomb3.update(g, dt, alpha, opt, px, pz); oath.update(g, dt, opt); gear4.update(g, dt, alpha, opt, px, pz); core.update(g, dt, alpha, opt, px, pz); torn.update(g, dt, alpha, opt, px, pz); omens.update(g, dt, alpha, opt); ash.u.ember.value.setRGB(...(stage.look.ember || (stage.look.wet ? [0.25, 2.2, 1.7] : [3.2, 1.0, 0.22]))); ash.u.rise.value = (g.tomb === 3 ? 1 : 0);
    // 固定火：燭火與火盆
    for (const f of stage.flames) cards.put(C.FLAME, f.x, f.y - 0.03, f.z, f.w, f.h, (f.c || FL)[0], (f.c || FL)[1], (f.c || FL)[2], (opt.dim ? 0.35 : 0.95) * lit, 1, f.s);
    if (!opt.menu) for (const f of stage.flames) if (f.g) { const c = f.c || FL, k = 0.34 * lit * (0.9 + 0.1 * Math.sin(t * 9 + f.s)); gnd.put(G.GLOW, f.x, f.z, 0, f.g, f.g, 0, 0, c[0], c[1], c[2], k); if (dt > 0 && R() < dt * 2.5) parts.emit(f.x + rr(-0.2, 0.2), 0.8, f.z, rr(-0.4, 0.4), rr(1, 2.2), rr(-0.4, 0.4), rr(0.8, 1.6), 0.06, 0.02, CELL.GLOW, c[0] * 2, c[1] * 2, c[2] * 2, 1, 1, -0.4, 0.4); }
    for (const f of stage.braziers) {
      const k = (opt.dim ? 0.4 : 1) * lit; if (k < 0.02) continue; const F0 = FL[0], F1 = FL[1] * 0.8, F2 = FL[2] * 0.6;
      cards.put(C.FLAME, f.x, 1.02, f.z + 0.12, 1.25, 1.75, F0, F1, F2, 0.95 * k, 0.9, f.s); cards.put(C.FLAME, f.x - 0.14, 1.04, f.z - 0.05, 0.8, 1.25, F0, F1, F2, 0.8 * k, 1, f.s + 4); cards.put(C.FLAME, f.x + 0.16, 1.04, f.z + 0.02, 0.7, 1.1, F0, F1, F2, 0.8 * k, 1, f.s + 7);
      if (dt > 0 && R() < dt * 5) parts.emit(f.x + rr(-0.2, 0.2), 1.6, f.z, rr(-0.4, 0.4), rr(1, 2.6), rr(-0.4, 0.4), rr(0.9, 1.8), 0.07, 0.02, CELL.GLOW, F0 * 2.3, F1 * 2.3, F2 * 2.3, 1, 1, -0.4, 0.4);
    }
    if (opt.menu) { cards.put(C.WISP, 0, 0.5, -20.4, 9, 6.5, 0.5, 0.15, 0.03, 1, 0, 3); for (let i = 0; i < 17; i++) cards.put(C.FLAME, (i - 8) * 0.5 + Math.sin(i * 5) * 0.2, 0.55, -18.4 + Math.cos(i * 3) * 0.5, 0.85, 1.0 + Math.sin(i * 7) * 0.4, 1.9, 0.6, 0.1, 0.9, 0.8, i * 1.3); };
    gnd.put(G.GLOW, px, pz, 0, 2.3, 2.3, 0, 0, 0.95, 0.36, 0.10, opt.menu || opt.cine ? 0.08 : g.tomb === 3 ? 0.18 : g.tomb === 2 ? 0.12 : 0.2);
    let ringAt = null; // 骨白圈最後才畫，見預警之後
    if (!opt.menu && !opt.cine) { // 腳下一圈細的骨白：看得出自己在哪，又不把黑衣照成剪影。不用金色，那是菁英怪的圈
      const y = stage.ground(px, pz) + Math.max(0.05, stage.water.y + 0.03), k = 0.8 + 0.12 * Math.sin(t * 3);
      ringAt = { y, k };
      // 身上飄起的餘燼，衝刺時更多
      if (dt > 0 && R() < dt * (p.act === 'dash' ? 90 : 20) * (q === 'low' ? 0.4 : 1)) { const a = R() * TAU, d = rr(0.1, 0.45); parts.emit(px + Math.cos(a) * d, rr(0.2, 1.7), pz + Math.sin(a) * d, rr(-0.3, 0.3), rr(0.6, 1.7), rr(-0.3, 0.3), rr(0.6, 1.3), 0.055, 0.015, CELL.GLOW, 3.4, 1.35, 0.3, 1, 1, -0.4, 0.4); }
    }

    // 血跡
    for (const b of gore) { b.t += dt; const a = (g.tomb === 2 ? 0.45 : 0.85) * (1 - sm(5, 8, b.t)); if (a > 0) gnd.put(G.BLOOD, b.x, b.z, b.rot, b.s * sm(0, 0.25, b.t + 0.08), b.s * sm(0, 0.25, b.t + 0.08), 0, 0, 0.038, 0.003, 0.004, a, 0.02, 0, b.seed); }

    // 火雨
    for (const r of g.rains) {
      const FIRE = r.hostile ? FOEF : FIRE0;
      const x = r.follow ? px : r.x, z = r.follow ? pz : r.z, k = sm(0, 0.3, r.t) * sm(0, 0.45, r.dur - r.t) * (r.t < (r.delay || 0) ? 0.4 : 1);
      gnd.put(G.ZONE, x, z, 0, r.r * 1.03, r.r * 1.03, 0, 0, FIRE[0] * 0.8, FIRE[1] * 0.8, FIRE[2] * 0.8, k, 0.035, 0, r.id % 7);
    }
    for (const r of g.rains) {
      const s = rainT.get(r.id) || 0; const n = s + dt * (r.small ? 7 : q === 'low' ? 8 : 20) * (r.t < r.dur - 0.35 && r.t > (r.delay || 0) - 0.25 ? 1 : 0);
      for (let i = Math.floor(s); i < Math.floor(n); i++) { const a = R() * TAU, d = Math.sqrt(R()) * r.r * 0.92, x = (r.follow ? px : r.x) + Math.cos(a) * d, z = (r.follow ? pz : r.z) + Math.sin(a) * d; meteors.push({ x, z, x0: x + rr(1.6, 2.6), z0: z - rr(1.5, 2.5), h: 8.5, t: 0, dur: rr(0.3, 0.4), s: rr(0.24, 0.4) * (r.small ? 0.75 : 1), r: 0.8, foe: !!r.hostile }); }
      rainT.set(r.id, n); cap(meteors, 34);
      if (dt > 0 && R() < dt * 6) light((r.follow ? px : r.x) + rr(-1, 1), 1.6, (r.follow ? pz : r.z) + rr(-1, 1), r.hostile ? FOEF : FIRE, r.small ? 9 : 17, 0.35, 10);
    }
    if (rainT.size > 12) for (const k of rainT.keys()) if (!g.rains.some((r) => r.id === k)) rainT.delete(k);
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i], FIRE = m.foe ? FOEF : FIRE0; m.t += dt; const k = m.t / m.dur;
      if (k >= 1) {
        meteors.splice(i, 1);
        if (m.big) { explode(m.x, m.z, m.r * 1.15, FIRE, 1.8); debris('stone', m.x, 0.1, m.z, 12, 7, 0.28); for (let j = 0; j < 8; j++) { const a = j * 0.785, fx = m.x + Math.cos(a) * m.r * 0.5, fz = m.z + Math.sin(a) * m.r * 0.45; if (Math.abs(fx - px) < 1.1 && fz - pz > -0.7 && fz - pz < 2.6) continue; /* 主角身前不立火柱 */ card(C.FLAME, fx, 0, fz, { w: 1.7, h: rr(1.8, 3), c: FIRE, dur: rr(0.45, 0.8), grow: 0.4, a: 0.75 }); } decal(G.SCORCH, m.x, m.z, { sx: m.r * 1.3, c: FIRE, p: 1.8, dur: 5 }); light(m.x, 2, m.z, FIRE, 80, 0.55, 16); } else {
          decal(G.GLOW, m.x, m.z, { sx: 1.5, c: FIRE, dur: 0.35, a: 0.9 }); decal(G.SCORCH, m.x, m.z, { sx: rr(0.5, 0.75), c: FIRE, p: 0.8, dur: 1.4 }); { const own = Math.abs(m.x - px) < 0.9 && m.z - pz > -0.4 && m.z - pz < 2 ? 0.35 : 1; card(C.FLAME, m.x, 0, m.z, { w: 1.1, h: rr(1.2, 1.8) * (own < 1 ? 0.6 : 1), c: FIRE, dur: rr(0.3, 0.5), grow: 0.5, a: own }); } sparks(m.x, 0.2, m.z, FIRE, 6, 5.5, 0.09, 0.45);
        }
        continue;
      }
      const at = (u) => [lerp(m.x0, m.x, u), lerp(m.h, 0.1, u), lerp(m.z0, m.z, u)], [x, y, z] = at(k), [tx, ty, tz] = at(Math.max(-0.25, k - (m.big ? 0.4 : 0.3)));
      rib.seg(tx, ty, tz, x, y, z, m.s * 0.1, m.s * 0.95, FIRE[0], FIRE[1], FIRE[2], 0.0, 1.5, 0.7);
      parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, m.s * 2.6, m.s * 2.6, CELL.GLOW, m.foe ? 2.2 : 5, m.foe ? 0.12 : 1.7, m.foe ? 0.1 : 0.4, 1, 1, 0, 0);
      if (R() < 0.6) parts.emit(x, y, z, rr(-0.5, 0.5), rr(0, 1), rr(-0.5, 0.5), 0.4, m.s * 0.9, m.s * 1.8, CELL.SMOKE, 0.09, 0.075, 0.07, 0.4, 0, 0, 1);
      gnd.put(G.GLOW, m.x, m.z, 0, m.s * 3, m.s * 3, 0, 0, FIRE[0], FIRE[1], FIRE[2], k * k * 0.5);
    }

    // 火牆
    for (const w of g.walls) {
      const dx = w.x2 - w.x1, dz = w.z2 - w.z1, L = Math.hypot(dx, dz); if (L < 0.1) continue;
      const n = Math.min(24, Math.max(2, Math.round(L / 0.36))), fade = sm(0, 0.5, w.dur - w.t), ch = w.charged > 0 ? 1 : 0, a = Math.atan2(dx, dz);
      gnd.put(G.CUT, (w.x1 + w.x2) / 2, (w.z1 + w.z2) / 2, a, 0.62, L / 2 + 0.2, 0, 0, ch ? 0.3 : 1.7, ch ? 0.8 : 0.42, ch ? 1.6 : 0.06, fade, 0.035, 0, w.id % 9, 0.9);
      for (let i = 0; i <= n; i++) { const u = i / n, s = hash(w.id * 3.3 + i), up = sm(0, 0.22, w.t - 0.02 * i / n), h = (1.15 + s * 0.85) * up * (0.35 + 0.65 * fade); cards.put(C.FLAME, w.x1 + dx * u + (s - 0.5) * 0.24, -0.04, w.z1 + dz * u + (hash(i * 5.1) - 0.5) * 0.24, 0.95 + s * 0.35, h, ch ? 0.5 : 2.0, ch ? 1.1 : 0.55, ch ? 2.0 : 0.09, fade * 0.95, ch ? 1.4 : 0.85, s * 9 + i); }
      if (ch) for (let k = 0; k < 3; k++) zag(w.x1, 0.3 + k * 0.55, w.z1, w.x2, 0.3 + k * 0.55, w.z2, 0.11, BOLT, 1.3 * Math.min(1, w.charged * 3), frame * 7.3 + k * 31 + w.id, 0.42);
      if (dt > 0 && R() < dt * 14) { const u = R(); parts.emit(w.x1 + dx * u, 0.7, w.z1 + dz * u, rr(-0.3, 0.3), rr(1.2, 3), rr(-0.3, 0.3), rr(0.5, 1), 0.08, 0.02, CELL.GLOW, 4.5, 1.3, 0.2, 1, 1, -0.5, 0.5); }
      if (dt > 0 && R() < dt * 3) light(w.x1 + dx * 0.5, 1.2, w.z1 + dz * 0.5, ch ? BOLT : FIRE, ch ? 40 : 20, 0.5, 9);
    }
    strike.update(g, dt, frame);
    // 燃燒的敵人、菁英光
    for (const e of g.enemies) {
      const x = ix(e), z = iz(e), s = e.scale || 1;
      if (e.burn > 0 && !isBoss(e.kind)) { const low = e.kind === 'crawler'; for (let k = 0; k < 3; k++) { const h = hash(e.id * 1.7 + k), a = h * TAU + e.a; cards.put(C.FLAME, x + Math.cos(a) * 0.26 * s, (low ? 0.15 : 0.35 + k * 0.4) * s, z + Math.sin(a) * 0.2 * s, (0.3 + h * 0.18) * s, (low ? 0.5 : 0.62) * (0.8 + h * 0.5) * s, 2, 0.55, 0.08, 0.7, 0.6, h * 9 + k); } if (dt > 0 && R() < dt * 5) parts.emit(x + rr(-0.3, 0.3), (low ? 0.4 : 1.2) * s, z, rr(-0.3, 0.3), rr(1, 2.2), 0, rr(0.4, 0.8), 0.07, 0.02, CELL.GLOW, 4, 1.2, 0.2, 1, 1, -0.4, 0.5); }
      if (!opt.menu && g.phase !== 'taking') { V1.set(x, 0.9, z).project(camera); const m = Math.max(Math.abs(V1.x), Math.abs(V1.y)); if (m > 1.02 && m < 1.9) { V1.x = clamp(V1.x, -0.97, 0.97); V1.y = clamp(V1.y, -0.95, 0.95); V1.z = 0.5; V1.unproject(camera).sub(camera.position); const u = -camera.position.y / Math.min(-0.05, V1.y); gnd.put(G.GLOW, camera.position.x + V1.x * u, camera.position.z + V1.z * u, 0, 0.9, 0.9, 0, 0, RED[0], RED[1], RED[2], (e.act === 'windup' ? 0.95 : 0.5) * sm(1.9, 1.3, m), 0.05); } }
      if (e.elite) { gnd.put(G.RUNE, x, z, 0, 1.25, 1.25, 0, 0, GOLD[0] * 0.8, GOLD[1] * 0.8, GOLD[2] * 0.8, 0.9, 0.04, 0, e.id % 5); if (dt > 0 && R() < dt * 9) parts.emit(x + rr(-0.5, 0.5), rr(0.2, 1), z + rr(-0.5, 0.5), 0, rr(0.8, 1.6), 0, 0.9, 0.09, 0.02, CELL.GLOW, 3.2, 1.7, 0.4, 1, 1, 0, 0.4); }
      if (e.stun > 0 && e.kind !== 'crawler') { const y = (e.kind === 'nameless' ? 3.9 : isBoss(e.kind) ? 5.1 : 2.1 * s); for (let k = 0; k < 3; k++) { const a = t * 5 + k * 2.09; parts.emit(x + Math.cos(a) * 0.45 * s, y, z + Math.sin(a) * 0.45 * s, 0, 0, 0, 0.02 + dt, 0.3, 0.3, CELL.STAR, 2.6, 2.1, 1, 0.9, 1, 0, 0); } }
      if (e.kind === 'caster' && e.act === 'windup') { const k = clamp(e.actT / (e.actDur || 1)); parts.emit(x + Math.sin(e.a) * 0.4, 1.75 * s, z + Math.cos(e.a) * 0.4, 0, 0, 0, 0.02 + dt, 0.3 + k * 0.6, 0.3 + k * 0.6, CELL.GLOW, 2.2, 0.18, 0.55, 0.9, 1, 0, 0); }
    }

    // 魂彈：深紅紫，跟玩家的顏色分開
    for (const s of g.shots) {
      if (s.blade) continue; // 無名王的名刃在 fx-tomb3.js
      const x = ix(s), z = iz(s), y = s.y || 1.1;
      parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 0.95, 0.95, CELL.GLOW, 1.6, 0.12, 0.4, 0.9, 1, 0, 0); parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 0.36, 0.36, CELL.GLOW, 5, 1.7, 2.2, 1, 1, 0, 0);
      rib.seg(x - s.vx * 0.16, y, z - s.vz * 0.16, x, y, z, 0.02, 0.2, SOUL[0], SOUL[1], SOUL[2], 0, 1.2, 0.4); gnd.put(G.GLOW, x, z, 0, 0.9, 0.9, 0, 0, SOUL[0], SOUL[1], SOUL[2], 0.22);
      if (dt > 0 && R() < dt * 20) parts.emit(x, y, z, rr(-0.4, 0.4), rr(-0.2, 0.5), rr(-0.4, 0.4), 0.5, 0.2, 0.05, CELL.GLOW, 1.6, 0.2, 0.7, 0.8, 1, 0, 1);
    }

    // 敵意音波（玩家的金色音波由事件畫，比規則的圈更久）
    for (const r of g.rings) {
      if (!r.hostile) continue;
      const a = sm(0, 1.5, r.rMax - r.r); waves.put(r.x, r.z, r.r, 1.0, RED[0], RED[1], RED[2], a * 1.1);
      top.put(G.RING, r.x, r.z, 0, r.r + r.w * 0.5, r.r + r.w * 0.5, 0, clamp((r.w * 1.7) / (r.r + r.w * 0.5), 0.05, 0.9), RED[0] * 1.15, RED[1] * 1.15, RED[2] * 1.15, a, 0.05, 0, r.id % 7);
    }
    for (let i = waveL.length - 1; i >= 0; i--) { const w = waveL[i]; w.t += dt; if (w.t < 0) continue; const k = w.t / w.dur; if (k >= 1) { waveL.splice(i, 1); continue; } const u = 1 - Math.pow(1 - k, 2.2); waves.put(w.x, w.z, lerp(w.r0, w.r1, u), w.h * (1 - k * 0.5), w.c[0] * 1.5, w.c[1] * 1.5, w.c[2] * 1.5, w.a * (1 - k * k)); }

    // 落鐘
    for (const b of g.bells) {
      if (!b.hostile) continue;
      const at = b.land ?? b.dur - 0.8, fall = 0.3, k = clamp((b.t - (at - fall)) / fall), s = 2.35 * (0.55 + 0.45 * sm(0, 0.5, k));
      if (b.t < at - fall) { gnd.put(G.GLOW, b.x, b.z, 0, 1, 1, 0, 0, 0, 0, 0, 0.1); continue; }
      const y = 7.5 * (1 - k * k), after = b.t - at, sink = sm(0.28, 0.7, after);
      bells.put(b.x, after > 0 ? -0.18 - sink * 2.9 : y, b.z, after > 0 ? 0.13 * Math.exp(-after * 6) * Math.sin(after * 38) : 0, b.id, after > 0 ? 0.06 : 0, s, s, s, 2.3, 1.0, 0.6);
      if (k < 1) { rib.seg(b.x, y + 5, b.z, b.x, y + 1.5, b.z, 0.2, 1.1, FOE[0], FOE[1], FOE[2], 0, 0.35, 0); }
    }
    for (let i = bigBells.length - 1; i >= 0; i--) {
      const b = bigBells[i]; b.t += dt; if (b.t > b.dur) { bigBells.splice(i, 1); continue; }
      // 砸到地的那一下是實心，隨即抽成一口半透明的金色鐘影往上升，不擋人
      const S = 4.6, k = clamp(b.t / 0.35), after = b.t - 0.35, up = sm(0.06, 1.35, after), ring = after > 0 ? Math.exp(-((after % 0.35)) * 7) * (after < 1.05 ? 1 : Math.exp(-(after - 1.05) * 6)) : 0;
      const y = after > 0 ? -0.22 + up * 3.4 : 16 * (1 - k * k * k), rx = ring * 0.035 * Math.sin(after * 44), rz = ring * 0.03 * Math.sin(after * 37), bx = b.x + Math.sin(t * 90) * 0.03 * ring;
      if (after < 0.1) bells.put(bx, y, b.z, rx, 0.4, rz, S, S, S, 4.4 + ring * 3.4, 2.1 + ring * 1.8, 0.85 + ring * 0.6);
      else { const f = (1 - sm(0.7, 1.45, after)) * (0.2 + ring * 0.4), s = S * (1 - up * 0.18); if (f > 0.004) bellGhost.put(bx, y, b.z, rx, 0.4, rz, s, s, s, GOLD[0] * f, GOLD[1] * f, GOLD[2] * f); }
      if (k < 1) for (let j = 0; j < 5; j++) { const a = j * 1.257; rib.seg(b.x + Math.cos(a) * 2.4, y + 7, b.z + Math.sin(a) * 2.4, b.x + Math.cos(a) * 2.6, y + 0.6, b.z + Math.sin(a) * 2.6, 0.05, 0.3, GOLD[0], GOLD[1], GOLD[2], 0, 0.9, 0.3); }
      if (after > 0 && after < 1.6) stage.shared.uGlow.value = Math.max(stage.shared.uGlow.value, ring * 1.4);
      gnd.put(G.GLOW, b.x, b.z, 0, 4.2, 4.2, 0, 0, GOLD[0], GOLD[1], GOLD[2], (after > 0 ? ring * 0.8 : k * 0.4) * fk);
    }
    // 鐘舌：留在原地的小鐘，約人的一倍半高；擋到主角時自己變淡
    for (const b of g.bells) {
      if (b.hostile || !(b.dur > 4 || b.stay)) continue;
      if (b.t < 1.1) continue;
      let r = again.get(b.id) ?? 9; if (dt > 0) again.set(b.id, r + dt); r = Math.exp(-r * 5); const u = sm(1.1, 1.4, b.t) * sm(0, 0.35, b.dur - b.t), s = 2.05 * u;
      bells.put(b.x, -0.06, b.z, r * 0.12 * Math.sin(t * 40), 0.4, r * 0.09 * Math.sin(t * 33), s, s, s, 2.6 + r * 4, 1.3 + r * 2, 0.6 + r * 0.8); gnd.put(G.RING, b.x, b.z, 0, 1.35 * u, 1.35 * u, 0, 0.06, GOLD[0], GOLD[1], GOLD[2], 0.5 + r * 0.5, 0.05); gnd.put(G.GLOW, b.x, b.z, 0, 1.9, 1.9, 0, 0, GOLD[0], GOLD[1], GOLD[2], (0.3 + r * 0.5) * u);
    }
    if (again.size > 8) for (const k of again.keys()) if (!g.bells.some((b) => b.id === k)) again.delete(k);
    stage.shared.uGlow.value *= Math.exp(-dt * 3.5);

    // 雷
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i], BOLT = b.c || BOLT0; b.t += dt; if (b.t > b.dur) { bolts.splice(i, 1); continue; }
      const k = b.t / b.dur, f = (1 - k * k) * (hash(frame + b.s) > 0.18 ? 1 : 0.45) * 1.5 * (b.k || 1), P = b.pts, w = b.w * (1.25 - k * 0.7);
      for (let j = 1; j < P.length; j++) { const A = P[j - 1], B = P[j]; zag(A.x, A.y, A.z, B.x, B.y, B.z, w, BOLT, f, b.s + frame * 3.7 + j * 13, b.sky ? 0.42 : 0.3); if (bolts.length < 9) zag(A.x, A.y, A.z, B.x, B.y, B.z, w * 0.45, BOLT, f * 0.65, b.s + frame * 5.1 + j * 29 + 50, 0.5, 0.6); }
    }
    for (let i = 0; i < g.web.length; i++) { const w = g.web[i], s = frame * 2.3 + i * 17; zag(w.x1, 1.0, w.z1, w.x2, 1.0, w.z2, 0.12, BOLT, 0.95, s, 0.26); zag(w.x1, 0.5, w.z1, w.x2, 1.3, w.z2, 0.055, BOLT, 0.7, s + 40, 0.36); gnd.put(G.CUT, (w.x1 + w.x2) / 2, (w.z1 + w.z2) / 2, Math.atan2(w.x2 - w.x1, w.z2 - w.z1), 0.5, Math.hypot(w.x2 - w.x1, w.z2 - w.z1) / 2, 0, 0, BOLT[0], BOLT[1], BOLT[2], 0.5, 0.035, 0, i, 0.6); }

    // 起屍的手與墳口；亡僕腳下綠光
    for (let i = graves.length - 1; i >= 0; i--) { const h = graves[i]; h.t += dt; if (h.t > h.dur) { graves.splice(i, 1); continue; } if (h.t < 0) continue; const u = sm(0, 0.22, h.t) * sm(0, 0.3, h.dur - h.t); gnd.put(G.GRAVE, h.x, h.z, h.a, 0.85, 0.7, u, 0, GREEN[0], GREEN[1], GREEN[2], 1, 0.032, 0, h.s * 5); hands.put(h.x, -1.05 * h.s + u * 1.05 * h.s, h.z, 0.25 + Math.sin(h.t * 17) * 0.14, h.a, Math.sin(h.t * 13) * 0.16, h.s * 1.25); }
    for (const th of g.thralls) { gnd.put(G.GLOW, ix(th), iz(th), 0, 1.05, 1.05, 0, 0, GREEN[0], GREEN[1], GREEN[2], g.thralls.length > 5 ? 0.22 : 0.42); if (th.act === 'spawn') gnd.put(G.GRAVE, th.x, th.z, th.id, 1.1, 0.9, clamp(th.actT / 0.15), 0, GREEN[0], GREEN[1], GREEN[2], 1, 0.032, 0, th.id % 9); if (dt > 0 && R() < dt * 4) parts.emit(ix(th) + rr(-0.3, 0.3), rr(0.3, 1.4), iz(th) + rr(-0.3, 0.3), 0, 0.9, 0, 0.8, 0.09, 0.02, CELL.GLOW, 0.5, 2.2, 0.8, 0.9, 1, 0, 0.5); }

    // 斬行途中的尾光
    if (p.act !== 'dash') ghostT = 0; swingT = p.act === 'dash' ? 0.1 : swingT - dt;
    if (blade.update(dt, !opt.menu && !opt.cine && swingT > 0) && !opt.menu && !opt.cine && dt > 0 && (p.act === 'run' || p.act === 'idle' || p.act === 'walk') && blade.tip.y < 0.4 && Math.hypot(p.x - (p.px ?? p.x), p.z - (p.pz ?? p.z)) * 60 > 2.5 && R() < dt * (q === 'low' ? 12 : 34)) // 拖劍跑：劍尖刮地冒火星
      parts.emit(blade.tip.x, 0.07, blade.tip.z, -Math.sin(p.a) * rr(0, 1.6) + rr(-0.8, 0.8), rr(0.5, 2.2), -Math.cos(p.a) * rr(0, 1.6) + rr(-0.8, 0.8), rr(0.2, 0.5), 0.06, 0.015, CELL.SPARK, 3.6, 1.7, 0.45, 1, 1, 6, 1.5, 0, 0.1);
    ghosts.update(dt); ghosts.show(!opt.menu && !opt.cine && (g.phase === 'boss' || g.enemies.some((e) => Math.abs(e.x - px) < 2.6 && e.z - pz > -0.6 && e.z - pz < 3.4) || g.thralls.some((e) => Math.abs(e.x - px) < 2 && Math.abs(e.z - pz - 1) < 2) || (g.arena.props || []).some((e) => Math.hypot(e.x - px, e.z - pz) < 4.5)));
    if (p.act === 'dash' && p.dash) { ghostT -= dt; if (ghostT <= 0) { ghosts.capture(p.dash.kind === 'bulwark' ? [0.42, 0.24, 0.06] : p.dash.kind ? [0.3, 0.03, 0.03] : SHADOW); ghostT = p.dash.kind ? 0.08 : 0.052; } if (!p.dash.kind) { const ux = Math.sin(p.a), uz = Math.cos(p.a); for (let i = 0; i < 3; i++) { const s = (i - 1) * 0.32; rib.seg(p.dash.x0 + uz * s, 0.6 + i * 0.4, p.dash.z0 - ux * s, px + uz * s - ux * 0.5, 0.6 + i * 0.4, pz - ux * s - uz * 0.5, 0.02, i === 1 ? 0.15 : 0.09, SLASH[0], SLASH[1], SLASH[2], 0, 0.9, 0.5); } } }

    // 鐘罩
    const boss = g.boss; dome.visible = false;
    if (boss && boss.dome > 0) { const c = clamp(boss.actT / (boss.actDur || 1)); dome.visible = true; dome.position.set(ix(boss), -0.05, iz(boss)); dome.scale.set(5.9, 6.3, 5.9); const u = dome.material.uniforms; u.k.value = boss.dome; u.charge.value = c; u.crack.value = c * 0.55; gnd.put(G.RUNE, dome.position.x, dome.position.z, 0, 3.9, 3.9, 0, 0, FOE[0], FOE[1], FOE[2], 0.6, 0.04, 0, 3); gnd.put(G.GLOW, dome.position.x, dome.position.z, 0, 3 + c * 5, 3 + c * 5, 0, 0, FOE[0], FOE[1], FOE[2], 0.25 + c * 0.6); }
    if (dome.userData.break !== undefined) { const b = (dome.userData.break += dt); if (b < 0.16) { dome.visible = true; dome.material.uniforms.k.value = 1; dome.material.uniforms.crack.value = 0.6 + b * 6; dome.scale.setScalar(6 * (1 + b * 0.9)); } else dome.userData.break = undefined; }

    // 撕名
    const taking = g.phase === 'taking', kneel = g.phase === 'take';
    if (kneel && g.boss) { const b = g.boss; gnd.put(G.RUNE, b.x, b.z, 0, 2.4, 2.4, 0, 0, NAMEC[0], NAMEC[1], NAMEC[2], 1, 0.05); parts.emit(b.x, 2.3, b.z + 0.7, 0, 0, 0, 0.02 + dt, 1.6 + Math.sin(t * 5) * 0.3, 1.7, CELL.GLOW, 2.6, 1.3, 0.35, 0.9, 1, 0, 0); if (dt > 0 && R() < dt * 16) parts.emit(b.x + rr(-0.4, 0.4), 2.1, b.z + 0.7, rr(-0.5, 0.5), rr(0.6, 2), rr(0, 0.8), 1, 0.1, 0.02, CELL.GLOW, 3.4, 1.7, 0.4, 1, 1, 0, 0.5); }
    if (taking && g.boss) {
      const b = g.boss, u = clamp(g.phaseT / (g.phaseDur || 2)), dx = px - b.x, dz = pz - b.z, L = Math.hypot(dx, dz) || 1, cx = b.x + dx / L * 0.8, cz = b.z + dz / L * 0.8, out = sm(0.16, 0.72, u);
      tear.x = lerp(cx, lerp(cx, px, 0.5), out); tear.z = lerp(cz, lerp(cz, pz, 0.5), out); tear.y = lerp(2.1, 3.1, out); tear.burst = 0;
      const shake = (1 - out) * 0.1 + 0.02;
      tear.set = b.kind === 'nameless' ? 4 : b.kind === 'scribe' ? 2 : 0; chars.forEach((m0, i0) => { if (i0 < tear.set || i0 > tear.set + 1) { m0.visible = false; return; } const m = m0, i = i0 - tear.set; m.userData.draw(); const s = lerp(0.25, 1.9, out) * (1 + Math.sin(t * 31 + i) * 0.03); m.visible = u > 0.08; m.position.set(tear.x + (i - 0.5) * s * 0.92 + rr(-shake, shake), tear.y + rr(-shake, shake), tear.z); m.scale.setScalar(s); const U = m.material.uniforms; U.a.value = sm(0.08, 0.2, u); U.form.value = lerp(0.3, 1, sm(0.2, 0.7, u)); U.burst.value = 0; });
      // 名字的筋：從胸口拉長、繃斷
      for (let i = 0; i < 12; i++) { const cut = 0.45 + hash(i * 3.7) * 0.42; if (u > cut || u < 0.06) continue; const sx = tear.x + (hash(i) - 0.5) * 2.6 * out, sy = tear.y + (hash(i + 9) - 0.5) * 1.3 * out; zag(cx + (hash(i + 4) - 0.5) * 0.5, 2.1 + (hash(i + 2) - 0.5) * 0.4, cz, sx, sy, tear.z, 0.045 + 0.03 * hash(i), NAMEC, 0.9, i * 11 + Math.floor(t * 9), 0.12 + 0.1 * (1 - u), 0.7); }
      for (let i = 0; i < 4; i++) zag(px, 1.3, pz, tear.x + (hash(i + 40) - 0.5) * out, tear.y - 0.3, tear.z, 0.03, NAMEC, 0.6 * sm(0.1, 0.3, u), i * 7 + frame, 0.18, 0.5);
      if (dt > 0) { for (let i = n_(2); i > 0; i--) parts.emit(cx + rr(-0.3, 0.3), 2.1, cz, dx / L * rr(0.5, 3), rr(-0.5, 2), dz / L * rr(0.5, 3), rr(0.5, 1), 0.1, 0.02, CELL.GLOW, 3.4, 1.7, 0.4, 1, 1, 0, 1); if (R() < dt * 8) light(tear.x, tear.y, tear.z, NAMEC, 40 + u * 60, 0.4, 14); }
      parts.emit(tear.x, tear.y, tear.z, 0, 0, 0, 0.02 + dt, 2 + out * 4, 2 + out * 4, CELL.GLOW, 0.8, 0.3, 0.06, 0.3, 1, 0, 0);
    } else if (tear.burst > 0) {
      tear.burst += dt; const k = tear.burst / 0.55;
      if (k >= 1) { tear.burst = 0; chars.forEach((m) => { m.visible = false; }); } else chars.slice(tear.set, tear.set + 2).forEach((m, i) => { m.userData.draw(); m.visible = true; const s = 1.9 + k * 3.4; m.position.set(tear.x + (i - 0.5) * s * 0.92, tear.y + k * 0.5, tear.z); m.scale.setScalar(s); m.material.uniforms.a.value = 1 - k * k; m.material.uniforms.form.value = 1; m.material.uniforms.burst.value = k; });
    } else for (const m of chars) m.visible = false;

    // 掉落裝備
    for (const k in relics) relics[k].visible = false;
    for (const d of g.drops) {
      const m = relics[d.relic], c = RELIC_COLOR[d.relic] || GOLD; if (!m) continue;
      const u = sm(0, 0.5, d.t), near = clamp(d.near || 0);
      m.visible = true; m.position.set(d.x, 0.45 + u * 1.05 + Math.sin(t * 2.1 + d.id) * 0.09, d.z); m.rotation.y = Math.sin(t * 1.3 + d.id) * 0.85; m.rotation.x = -0.35; m.scale.setScalar((1.5 + near * 0.3) * u);
      cards.put(C.PILLAR, d.x, 0, d.z - 0.1, 1.7, 6.2 * u, c[0], c[1], c[2], 0.62 + near * 0.4, 0.55, d.id % 7); gnd.put(G.RUNE, d.x, d.z, 0, 1.45, 1.45, 0, 0, c[0], c[1], c[2], 0.62, 0.045, 0, d.id % 5); gnd.put(G.GLOW, d.x, d.z, 0, 2.4, 2.4, 0, 0, c[0], c[1], c[2], 0.32);
      if (near > 0) gnd.put(G.WARN, d.x, d.z, 0, 1.2, 1.2, near, 0, c[0], c[1], c[2], 1, 0.05);
      if (dt > 0 && R() < dt * 10) parts.emit(d.x + rr(-0.6, 0.6), 0.1, d.z + rr(-0.5, 0.5), 0, rr(0.8, 2), 0, rr(0.8, 1.4), 0.09, 0.02, CELL.GLOW, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 1, 1, 0, 0.2);
    }

    // 一次性貼地
    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i]; d.t += dt; const k = d.t / d.dur; if (k >= 1) { decals.splice(i, 1); continue; }
      const u = 1 - Math.pow(1 - k, 2.4), s = d.sx * (d.grow ? 0.15 + 0.85 * u : 1), sz = (d.sz ?? d.sx) * (d.grow ? 0.15 + 0.85 * u : 1);
      const slow = d.kind === G.CRACK || d.kind === G.SCORCH || d.kind === G.BLOOD || d.kind === G.CUT, a = d.a * (slow ? 1 - sm(0.55, 1, k) : 1 - k * k) * (d.kind === G.CRACK ? 0.3 + 0.7 * Math.exp(-d.t * 2) : 1); // 裂縫的黑很快退掉，不跟敵人搶
      const pt = d.kind === G.CRACK ? clamp(d.t / 0.14) * 1.02 + 0.001 : d.lin ? 0.15 + k * 1.3 : d.fillT ? k : k;
      gnd.put(d.kind, d.x, d.z, d.rot, s, sz, pt, d.kind === G.SCORCH ? d.p * Math.exp(-d.t * 1.6) : d.p, d.c[0], d.c[1], d.c[2], a, d.y, d.tilt, d.seed, d.ember ? Math.exp(-d.t * 3.2) * 1.5 : d.k);
    }
    for (let i = cardsL.length - 1; i >= 0; i--) { const c = cardsL[i]; c.t += dt; if (c.t < 0) continue; const k = c.t / c.dur; if (k >= 1) { cardsL.splice(i, 1); continue; } const s = 1 + c.grow * k; cards.put(c.kind, c.x, c.y, c.z, c.w * s, c.h * s * (c.kind === C.FLAME ? 0.4 + 0.6 * Math.sin(Math.min(1, k * 1.7 + 0.2) * 1.571) : 1), c.c[0], c.c[1], c.c[2], c.a * (1 - k * k), c.hot, c.seed); }
    for (let i = fly.length - 1; i >= 0; i--) {
      const f = fly[i]; f.t += dt; const k = f.t / f.dur; if (k >= 1) { fly.splice(i, 1); continue; }
      if (f.t < 0) continue; if (f.set === 'streak') { const s = k * 0.55; rib.seg(lerp(f.x, f.x2, s), f.y, lerp(f.z, f.z2, s), f.x2, f.y, f.z2, f.s * 0.2, f.s * (1 - k), f.c[0], f.c[1], f.c[2], 0.1, 1.7 * (1 - k), 1); continue; }
      f.vy -= 17 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.rx += f.w * dt; f.rz += f.w * 0.7 * dt;
      if (f.y < f.s * 0.25) { f.y = f.s * 0.25; f.vy *= -0.32; f.vx *= 0.55; f.vz *= 0.55; f.w *= 0.45; }
      const s = f.s * (1 - sm(0.75, 1, k)); (f.set === 'bronze' ? chunks : f.set === 'ice' ? gear.ice : shards).put(f.x, f.y, f.z, f.rx, f.ry, f.rz, s, s * (f.flat || (f.set === 'bone' ? 0.6 : 1)), s, f.col?.[0], f.col?.[1], f.col?.[2]);
    }
    for (let i = nums.length - 1; i >= 0; i--) { const n = nums[i]; n.t += dt; const k = n.t / n.dur; if (k >= 1) { nums.splice(i, 1); continue; } const pop = 1 + Math.max(0, 0.12 - n.t) * 6; const m = 0.45; digits.num(n.n, n.x, n.y + n.v * n.t - 1.4 * n.t * n.t, n.z, n.s * pop, lerp(1.1, n.c[0], m), lerp(1.05, n.c[1], m), lerp(1, n.c[2], m), 1 - k * k * k); }

    // 預警：自己一批，疊在所有特效上面，後期滿場都在炸也看得清楚
    const under = p.core ? 0.2 + 0.13 * Math.min(3, g.tomb) : 0; // 有流派之後場上很滿：預警底下先墊一塊黑
    for (const w of g.warns) {
      if (w.glyph || w.grave || w.bones) continue; // 字的預警在 fx-tomb2.js，屍體的在 fx-oath.js
      const two = g.tomb === 2, c = two ? FOE2 : FOE, k = clamp(w.t / w.dur), a = Math.min(1, w.t * 9), fill = two ? 0.3 : 1; // fill：圈內花紋的份量，框線與進度不減
      if (under) { if (w.shape === 'circle') top.put(G.SCORCH, w.x, w.z, 0, w.r * 1.25, w.r * 1.25, 0, 0, 0, 0, 0, under * a, 0.043); else if (w.shape === 'cone') top.put(G.CONE, w.x, w.z, w.a, w.r, w.r, 1, w.arc, 0, 0, 0, a, 0.043, 0, 1, 0); else top.put(G.LINE, w.x + Math.sin(w.a) * w.len / 2, w.z + Math.cos(w.a) * w.len / 2, w.a, w.w / 2, w.len / 2, 1, 0, 0, 0, 0, a, 0.043, 0, 1, 0); }
      if (w.shape === 'circle') top.put(G.WARN, w.x, w.z, 0, w.r, w.r, k, 0, c[0], c[1], c[2], a, 0.045, 0, 1, fill);
      else if (w.shape === 'cone') top.put(G.CONE, w.x, w.z, w.a, w.r, w.r, k, w.arc, c[0], c[1], c[2], a, 0.045, 0, 1, fill);
      else top.put(G.LINE, w.x + Math.sin(w.a) * w.len / 2, w.z + Math.cos(w.a) * w.len / 2, w.a, w.w / 2, w.len / 2, k, 0, c[0], c[1], c[2], a, 0.045, 0, 1, fill);
    }

    // 主角的圈疊在預警上面；踩在預警裡時加粗加亮，紅圈底下也找得到自己
    if (ringAt) { const hot = g.warns.some((w) => { const dx = px - w.x, dz = pz - w.z; if (w.shape !== 'line') return Math.hypot(dx, dz) < w.r + 1; const u = clamp(dx * Math.sin(w.a) + dz * Math.cos(w.a), 0, w.len); return Math.hypot(dx - Math.sin(w.a) * u, dz - Math.cos(w.a) * u) < w.w / 2 + 1; }); if (p.core && g.tomb > 1) top.put(G.SCORCH, px, pz, 0, 1.5, 1.5, 0, 0, 0, 0, 0, 0.16 * g.tomb, ringAt.y - 0.005, 0, 2); /* 後期腳下墊暗，人才浮得出來 */ top.put(G.RING, px, pz, 0, hot ? 1.06 : 1, hot ? 1.06 : 1, 0, hot ? 0.13 : p.core && g.tomb > 1 ? 0.085 : 0.05, hot ? 1.7 : 1.35, hot ? 1.9 : 1.2, hot ? 2.1 : 0.98, hot ? 1 : ringAt.k * 0.75, ringAt.y + (hot ? 0.03 : 0)); }

    for (const l of lights) { l.u.t += dt; const k = l.u.t / l.u.dur; l.intensity = k >= 1 ? 0 : l.u.k * (1 - k) * (1 - k); }
    ash.u.t.value = t; ash.u.c.value.set(px, 0, pz);
    mu.k.value = (opt.dim ? 0.5 : 1) * stage.look.mistK * (0.4 + 0.6 * stage.bright);
    parts.update(dt);
    rib.end(); gnd.end(); top.end(); cards.end(); waves.end(); digits.end(); bells.end(); bellGhost.end(); hands.end(); shards.end(); chunks.end(); gear.ice.end();
  }
  const rainT = new Map();
  return {
    event, update, lights, light, parts,
    hits(plan, g, opt) { fk = opt.flash === false ? 0.18 : 1; strike.play(plan, g, opt); },
    setQuality(v) { q = v;
      const keep = new Set([M_.shelfW, M_.shelfB, M_.shelfP, M_.bell]); scene.traverse((o) => { if (!o.isInstancedMesh) return; o.userData.cast ??= o.castShadow; o.castShadow = o.userData.cast && (v !== 'low' || keep.has(o.material)); }); // 低畫質影子不是每格重畫，飛的碎塊不投影，才不會留下殘影
      lights.forEach((l, i) => { l.visible = i < (LN[v] || 3); }); mist.visible = v !== 'low'; ash.mesh.geometry.setDrawRange(0, v === 'high' ? 420 : v === 'mid' ? 260 : 110); parts.cap = v === 'high' ? 2600 : v === 'mid' ? 1500 : 700; parts.head = 0; },
    clear() { strike.clear(); ghosts.clear(); blade.clear(); rooms.clear(); gear.clear(); tomb.clear(); tomb3.clear(); stele.clear(); gear4.clear(); core.clear(); torn.clear(); omens.clear(); for (const a of [bolts, decals, fly, meteors, waveL, nums, cardsL, gore, bigBells, graves]) a.length = 0; parts.life.fill(0); rainT.clear(); tear.burst = 0; dome.userData.break = undefined; lights.forEach((l) => { l.u.t = 9; }); stage.shared.uGlow.value = 0; },
    size(h, tan) { scrH = h; ash.u.s.value = h / (2 * tan) * 0.012; },
  };
}
