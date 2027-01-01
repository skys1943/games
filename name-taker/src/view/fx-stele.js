// 立碑：碑本身（升起、站著發光、倒下、碎成一條）與它的特效；第三批八件裝備與共鳴；雷打彈、火燒捲軸、火裡的乾地。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, chamfer, M } from './stage-build.js';
import { G, C, NOISE } from './fx-batch.js';
import { CELL, HERO, VEIL } from './fx-particles.js';
import { CH } from './fx-glyph.js';
import { pool } from './fx-props.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const H = 3, W = 1.5, D = 0.46; // 站著的高、寬、厚
const CARVE = [2.1, 1.12, 0.32], SIGIL = [2, 1.05, 0.28], RIP = [1.25, 1.0, 1.75], SOUL2 = [0.35, 1.5, 0.6], DUSTY = [0.25, 0.225, 0.19], ICE = [0.5, 0.95, 1.5];

/** 碑：上緣斷過、兩側崩角，底下一截粗座 */
function steleGeo() {
  const s = new THREE.Shape([[-0.5, 0], [0.5, 0], [0.49, 0.38], [0.455, 0.41], [0.48, 0.47], [0.47, 0.8], [0.4, 0.9], [0.22, 0.955], [0.1, 1], [-0.06, 0.972], [-0.2, 0.985], [-0.37, 0.9], [-0.42, 0.84], [-0.47, 0.82], [-0.46, 0.3], [-0.49, 0.24]].map(([x, y]) => new THREE.Vector2(x * W, y * H)));
  const g = new THREE.ExtrudeGeometry(s, { depth: D - 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -(D - 0.12) / 2);
  return mergeGeometries([bake(g, 'stone', { uv: 2.2, tint: 1.25 }), bake(chamfer(W * 1.16, 0.34, D * 1.7, 0.09), 'stone', { m: M(0, 0.17, 0), uv: 2, tint: 0.95, jitter: 0.03 })]);
}
/** 碑面的字：直排四字，鑿進石頭裡，從縫底透出光 */
function carving() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 320; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 320); x.globalCompositeOperation = 'lighter'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '74px "Brush","Yuji Boku","Noto Serif TC","Noto Serif CJK TC",serif';
  const draw = () => [...'亡者留名'].forEach((ch, i) => x.fillText(ch, 64, 44 + i * 77));
  x.shadowColor = x.fillStyle = '#f00'; x.shadowBlur = 16; draw(); x.shadowBlur = 0; x.fillStyle = '#0f0'; draw();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
function faceGeo() { // 前後兩面各一張
  const a = new THREE.PlaneGeometry(W * 0.8, H * 0.72); a.translate(0, H * 0.5, D / 2 + 0.012); const b = a.clone(); b.rotateY(Math.PI); return mergeGeometries([a, b]);
}

export function createSteleFx(X, heroGhost) {
  const { scene, stage, time, parts, gnd, cards, rib, zag } = X, { BOLT, FIRE, GOLD, FOE, GREEN } = X;
  const src = stage.mats.marble, mat = src.clone(); // 同一種石頭，多開「主角在後面時挖洞」
  mat.onBeforeCompile = (s) => { src.onBeforeCompile(s); s.uniforms.uVeil = { value: 1 }; s.uniforms.uTint = { value: new THREE.Color(0xc4b6a0) }; s.uniforms.uGain = { value: 1.55 }; };
  mat.customProgramCacheKey = src.customProgramCacheKey; mat.envMap = scene.environment; mat.envMapIntensity = 0.42;
  mat.defines = { ...src.defines, VEIL: 1 }; if (!X.low()) { mat.alphaToCoverage = true; mat.defines.VEIL_MS = 1; }
  const slabs = pool(scene, steleGeo(), mat, 16);
  const face = pool(scene, faceGeo(), new THREE.ShaderMaterial({ // 實例顏色：r 亮度、g 刻到哪、b 敵方
    uniforms: { time, map: { value: carving() }, uHero: HERO }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vUv; varying vec3 vC; varying float vS; void main(){ vUv = uv; vC = instanceColor; vS = instanceMatrix[3].x + instanceMatrix[3].z; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `${VEIL}uniform sampler2D map; uniform float time; varying vec2 vUv; varying vec3 vC; varying float vS;${NOISE}
void main(){ vec4 t = texture2D(map, vUv); float n = fbm(vUv * vec2(3.0, 7.0) + vS), w = smoothstep(vC.g * 1.2, vC.g * 1.2 - 0.15, 1.0 - vUv.y + (n - 0.5) * 0.12), p = 0.82 + 0.18 * sin(time * 3.1 + vUv.y * 5.0);
 vec3 c = mix(vec3(2.3, 1.18, 0.34), vec3(2.2, 0.2, 0.09), vC.b), core = mix(vec3(2.9, 2.1, 1.1), vec3(2.6, 0.8, 0.5), vC.b); float g = t.g * w, h = t.r * t.r * w;
 gl_FragColor = vec4(max((core * g * (0.55 + 0.6 * n) + c * h * 0.5) * vC.r * p, 0.0), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 gl_FragColor.a = clamp(t.g * 0.9 + t.r * 0.35, 0.0, 1.0) * 0.85; gl_FragColor *= veil(); }`,
  }), 16, { cast: false, colors: true });
  face.mesh.renderOrder = 9; slabs.mesh.userData.stele = face.mesh.userData.stele = true;
  const links = new Map(), LINK = (s) => 1 + ((s.link || 1) - 1) * 0.14; // 骨牌座：第幾座，一座比一座大
  const blink = new Map(), wards = { t: 9 }, hits = []; // blink：碑 id → 擋彈後幾秒
  const arc = (x, y, z, r, a0, a1, w, c, k, seed, tilt = 0) => { const n = 4; let qx = x + Math.cos(a0) * r, qy = y + Math.sin(a0 * 2) * tilt, qz = z + Math.sin(a0) * r; for (let i = 1; i <= n; i++) { const a = lerp(a0, a1, i / n), nx = x + Math.cos(a) * r, ny = y + Math.sin(a * 2) * tilt, nz = z + Math.sin(a) * r; zag(qx, qy, qz, nx, ny, nz, w, c, k, seed + i * 7, 0.11); qx = nx; qy = ny; qz = nz; } };
  const burstRing = (x, z, r, c, n, dur = 0.34) => { const o = R() * TAU; X.bolts.push({ pts: Array.from({ length: n + 1 }, (_, i) => ({ x: x + Math.cos(o + i * TAU / n) * r, y: 0.5, z: z + Math.sin(o + i * TAU / n) * r })), t: 0, dur, w: 0.15, s: R() * 99, sky: false, c, k: 1 }); };
  const push = (o) => { hits.push({ t: 0, dur: 0.5, ...o }); if (hits.length > 24) hits.shift(); };

  let slamAt = -9, slamN = 0; // 守碑一次倒三座：大亮面只給第一座，其餘留裂痕、碎石、火星
  function event(e, g) {
    const { x, z } = e, p = g.player, foe = e.hostile;
    if (e.type === 'steleSlam') { slamN = time.value - slamAt < 0.15 && time.value >= slamAt ? slamN + 1 : 0; slamAt = time.value; }
    switch (e.type) {
      // ── 立碑 ──
      case 'steleRise': { // 地先裂，碑頂著土石衝出來
        const c = foe ? FOE : CARVE, r = e.r || 2; links.set(e.id, e.link || 1); if (links.size > 12) links.delete(links.keys().next().value);
        X.decal(G.CRACK, x, z, { sx: 3.1, c, dur: 3.4, p: 13, ember: 1 }); X.decal(G.RING, x, z, { sx: r * 1.15, c, dur: 0.32, p: 0.26, grow: 1 }); X.decal(G.SCORCH, x, z, { sx: 1.5, c, p: 0.5, dur: 5, a: 0.8 });
        X.debris('stone', x, 0.1, z, 20, 7, 0.24, 1.25, 1.7); X.dust(x, z, 0.9, 20, 4.2, DUSTY, 0.6, 1.3); X.sparks(x, 0.3, z, c, 22, 7, 0.1, 0.6, 9); X.light(x, 1.3, z + 0.8, c, 50, 0.5, 10);
        for (let i = 0; i < 9; i++) { const a = i * TAU / 9; X.card(C.WISP, x + Math.cos(a) * 0.95, 0, z + Math.sin(a) * 0.7, { w: 1.2, h: rr(1.3, 2.3), c: DUSTY, hot: 0.5, a: 0.6, dur: rr(0.45, 0.8), grow: 0.4 }); }
        break;
      }
      case 'steleBlock': { // 魂彈撞在碑上：碑面一亮，火星往回彈
        const s = (g.steles || []).find((q) => q.id === e.id) || e, a = Math.atan2(x - s.x, z - s.z); blink.set(e.id, 0);
        X.flare(x, 1.2, z, CARVE, 1.7, 0.13); X.sparks(x, 1.2, z, CARVE, 16, 7, 0.1, 0.42, 9, Math.sin(a) * 0.9, Math.cos(a) * 0.9); X.decal(G.RING, s.x, s.z, { sx: 1.9, c: CARVE, dur: 0.28, p: 0.25, grow: 1 }); X.light(x, 1.4, z, CARVE, 26, 0.25, 7); X.debris('stone', x, 1.2, z, 3, 3, 0.1, 1, 0.8); break;
      }
      case 'steleFall': { const c = foe ? FOE : CARVE; X.decal(G.CRACK, x, z, { sx: 1.7, c, dur: 1, p: 9, ember: 1 }); X.dust(x, z, 0.6, 8, 3, DUSTY, 0.5, 0.7); X.debris('stone', x, 0.2, z, 6, 4, 0.16); X.light(x, 2, z, c, 30, 0.3, 9); break; }
      case 'steleSlam': { // 全場最重的一下：整條地裂開，塵土往兩側推，碎石往前噴
        const c = foe ? FOE : CARVE, dx = e.x1 - e.x0, dz = e.z1 - e.z0, L = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz), ux = dx / L, uz = dz / L, w = e.w || 1.3, big = (links.get(e.id) || 1) - 1;
        if (big > 0 && !slamN) { // 接著倒的：盡頭多一圈往外推的土浪，第三座再加一道沖天的金光
          const qx = e.x0 + dx * 0.8, qz = e.z0 + dz * 0.8; X.wave(qx, qz, 0.8, 5 + big * 1.6, 0.46, c, 1.4 + big * 0.6, 0.9, 0.05); X.decal(G.CRACK, qx, qz, { sx: 3 + big * 1.1, c, dur: 4, p: 15, ember: 1 }); X.debris('stone', qx, 0.2, qz, 8 + big * 6, 8 + big * 1.5, 0.3, 1.2, 1.9); X.dust(qx, qz, 1.4, 12 * big, 7 + big, DUSTY, 0.6, 1.4); X.sparks(qx, 0.4, qz, c, 16 * big, 11, 0.13, 0.8, 9);
          if (big > 1) { for (let i = 0; i < 7; i++) { const q = a + Math.PI + (i - 3) * 0.55; X.card(C.PILLAR, qx - Math.sin(q) * 2.2, 0, qz - Math.cos(q) * 2.2, { w: 0.8, h: rr(3, 5.5), c, dur: rr(0.5, 0.9), a: 0.6, hot: 0.5, t: -i * 0.012 }); } X.light(qx, 2.4, qz, c, 110, 0.7, 17); }
        }
        X.decal(G.CUT, x + dx / 2, z + dz / 2, { rot: a, sx: w * 0.55, sz: L * 0.56, c, dur: 3.6, ember: 1, a: 1 });
        for (let i = 0; i < 4; i++) { const u = 0.16 + i * 0.27; X.decal(G.CRACK, e.x0 + dx * u, e.z0 + dz * u, { sx: 2.1 + i * 0.35, c, dur: 3.6, p: 12 + i, ember: 1 }); }
        for (let i = 0; i < X.n_(slamN ? 12 : 46); i++) { const u = R(), s = R() < 0.5 ? -1 : 1, v = rr(3, 9); parts.emit(e.x0 + dx * u + uz * s * w * 0.8, 0.2, e.z0 + dz * u - ux * s * w * 0.8, uz * s * v + ux * 1.5, rr(0.4, 2.4), -ux * s * v + uz * 1.5, rr(0.7, 1.5), rr(0.5, 0.9), rr(1.7, 2.9), CELL.SMOKE, ...DUSTY, 0.6, 0, -0.1, 2.8, rr(-0.6, 0.6)); }
        for (let i = 0; i < 5; i++) { const u = 0.1 + i * 0.22, bx = e.x0 + dx * u, bz = e.z0 + dz * u; X.debris('stone', bx, 0.25, bz, 7, 7.5, 0.3, 1.15, 1.8); X.sparks(bx, 0.3, bz, c, 11, 9, 0.12, 0.65, 10, ux * 0.5, uz * 0.5); for (const s of [-1, 1]) X.card(C.WISP, bx + uz * s * w * 1.15, 0, bz - ux * s * w * 1.15, { w: 1.7, h: rr(1.5, 2.5), c: DUSTY, hot: 0.5, a: 0.55, dur: rr(0.5, 0.9), grow: 0.6, t: -i * 0.015 }); }
        for (const s of [-1, 1]) for (const y of [0.15, 0.5]) X.fly.push({ set: 'streak', x: e.x0 + uz * s * w, y, z: e.z0 - ux * s * w, x2: e.x1 + uz * s * w * 1.5, z2: e.z1 - ux * s * w * 1.5, c, s: 0.17, t: 0, dur: 0.3 });
        if (slamN) break;
        X.wave(e.x0 + dx * 0.72, e.z0 + dz * 0.72, 0.6, 5.2, 0.4, c, 1.3, 0.85); X.decal(G.RING, e.x0 + dx * 0.72, e.z0 + dz * 0.72, { sx: 4.6, c, dur: 0.36, p: 0.24, grow: 1 });
        X.light(e.x0 + dx * 0.2, 1.8, e.z0 + dz * 0.2, c, 40, 0.5, 12); X.light(e.x0 + dx * 0.85, 2, e.z0 + dz * 0.85, c, 55, 0.5, 14); break;
      }
      case 'steleEnd': X.debris('stone', x, 1.3, z, 14, 4, 0.24, 0.8, 1.5); X.dust(x, z, 0.5, 14, 2.6, DUSTY, 0.55, 1.2); X.sparks(x, 1.4, z, CARVE, 12, 3, 0.08, 0.8, 3); blink.delete(e.id); break;

      // ── 大家都有的應對 ──
      case 'shotBurst': { const c = e.src === 'rain' ? FIRE : BOLT; X.flare(x, 1.15, z, c, 1.5, 0.12); X.sparks(x, 1.15, z, [1.5, 0.3, 0.7], 8, 5, 0.09, 0.35, 5); X.sparks(x, 1.15, z, c, 9, 7, 0.09, 0.3, 7); X.decal(G.RING, x, z, { sx: 1.25, c, dur: 0.26, p: 0.3, grow: 1 }); if (e.src === 'rain') X.card(C.FLAME, x, 0.5, z, { w: 0.8, h: 1.2, c: FIRE, dur: 0.35 }); break; }
      case 'scrollBurn': { const n = 5, w = e.w || 4; for (let i = 0; i < n; i++) X.card(C.FLAME, x, 0, z + (i / (n - 1) - 0.5) * w * 0.8, { w: 1.3, h: rr(2.2, 3.3), c: FIRE, dur: rr(0.4, 0.7), grow: 0.4 }); for (let i = X.n_(26); i > 0; i--) parts.emit(x + rr(-0.3, 0.3), rr(0.3, 2.4), z + rr(-0.5, 0.5) * w, rr(-2, 2), rr(0.6, 3), rr(-1, 1), rr(0.6, 1.3), rr(0.12, 0.28), 0.04, CELL.SHARD, 0.9, 0.34, 0.08, 1, 0, 1.5, 1.2, rr(-8, 8)); X.light(x, 1.5, z, FIRE, 46, 0.5, 11); break; }
      case 'tideDry': X.wave(x, z, 0.5, 3.6, 0.5, [0.9, 0.85, 0.75], 0.9, 0.8); for (let i = X.n_(20); i > 0; i--) { const a = R() * TAU; parts.emit(x + Math.cos(a) * rr(1, 2.6), 0.3, z + Math.sin(a) * rr(1, 2.6), 0, rr(1, 2.6), 0, rr(0.7, 1.3), 0.5, 1.5, CELL.SMOKE, 0.5, 0.48, 0.44, 0.4, 0, -0.2, 1); } break;

      // ── 裝備 ──
      case 'wardUp': wards.t = 0; X.decal(G.RUNE, x, z, { sx: 1.7, c: BOLT, dur: 0.7, y: 0.05 }); X.decal(G.RING, x, z, { sx: 1.9, c: BOLT, dur: 0.35, p: 0.3, grow: 1 }); for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.4; X.bolts.push({ pts: [{ x: x + Math.cos(a) * 1.6, y: 2.6, z: z + Math.sin(a) * 1.3 }, { x, y: 1.1, z }], t: 0, dur: 0.26, w: 0.12, s: R() * 99, sky: false, c: BOLT, k: 1 }); } X.light(x, 1.8, z, BOLT, 40, 0.4, 9); break;
      case 'wardBreak': { const r = e.r || 3.2; burstRing(x, z, r * 0.95, BOLT, 14, 0.42); burstRing(x, z, r * 0.6, BOLT, 9, 0.26); for (let i = X.n_(20); i > 0; i--) { const a = R() * TAU, v = rr(5, 9); parts.emit(x + Math.cos(a) * 0.6, rr(0.5, 1.8), z + Math.sin(a) * 0.6, Math.cos(a) * v, rr(0, 3), Math.sin(a) * v, 0.45, 0.22, 0.05, CELL.SHARD, 1.2, 2.6, 3.6, 1, 1, 7, 1, rr(-9, 9)); } X.decal(G.RING, x, z, { sx: r * 1.15, c: BOLT, dur: 0.4, p: 0.26, grow: 1 }); X.flare(x, 1.2, z, BOLT, 2.6, 0.14); X.sparks(x, 0.8, z, BOLT, 26, 10, 0.1, 0.4, 8); X.light(x, 1.8, z, BOLT, 70, 0.4, 12); break; }
      case 'shellBreak': { const r = e.r || 4; X.explode(x, z, r, FIRE, 1.2); X.wave(x, z, 0.6, r * 1.1, 0.36, FIRE, 1.2, 0.8); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; X.card(C.FLAME, x + Math.cos(a) * r * 0.82, 0, z + Math.sin(a) * r * 0.82, { w: 1.2, h: rr(1.3, 2.1), c: FIRE, dur: rr(0.4, 0.7), grow: 0.4, a: 0.85 }); } for (let i = X.n_(30); i > 0; i--) { const a = R() * TAU, v = rr(3, 8); parts.emit(p.x, rr(0.4, 1.7), p.z, Math.cos(a) * v, rr(1, 4), Math.sin(a) * v, rr(0.6, 1.1), rr(0.2, 0.4), 0.1, CELL.SHARD, 0.13, 0.11, 0.1, 1, 0, 9, 1, rr(-9, 9)); } break; }
      case 'sigil': { const f = g.enemies.find((q) => q.id === e.id); if (f) push({ kind: 'mark', e: f, dur: 0.28 }); X.decal(G.SLASH, x, z, { rot: p.a, sx: 1.2, c: SIGIL, dur: 0.2, p: 2, y: 1, lin: 1 }); break; }
      case 'sigilBoom': { const r = e.r || 2.4, many = hits.filter((o) => o.kind === 'pop' && o.t < 0.2).length; push({ kind: 'pop', x, z, r, dur: 0.4 }); if (many > 1) X.sparks(x, 1.1, z, SIGIL, 6, 7, 0.1, 0.4, 8); /* 一次炸一群：只有前兩個畫亮圈 */ else { X.decal(G.RUNE, x, z, { sx: r * 0.8, c: SIGIL, dur: 0.4, y: 0.05, a: 0.7 }); X.decal(G.RING, x, z, { sx: r * 1.15, c: SIGIL, dur: 0.3, p: 0.28, grow: 1 }); X.sparks(x, 1.1, z, SIGIL, 20, 8, 0.11, 0.5, 8); X.light(x, 1.6, z, SIGIL, 30, 0.35, 9); } if (p.combos?.includes('fork+sigil')) for (const q of g.enemies) if (q.sigil > 0 && Math.hypot(q.x - x, q.z - z) < 5) X.fly.push({ set: 'streak', x, y: 1.3, z, x2: q.x, z2: q.z, c: SIGIL, s: 0.11, t: 0, dur: 0.26 }); break; } // 連名：字從這個身上飛到那個身上
      case 'hungerGrow': X.decal(G.RING, x, z, { sx: (e.r || 3) * 1.08, c: FIRE, dur: 0.45, p: 0.16, grow: 1 }); for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + R(); X.card(C.FLAME, x + Math.cos(a) * e.r * 0.95, 0, z + Math.sin(a) * e.r * 0.95, { w: 0.8, h: rr(0.9, 1.5), c: FIRE, dur: 0.45, grow: 0.5, a: 0.8 }); } break;
      case 'chant': { const all = p.combos?.includes('choir+rod'); for (const th of g.thralls || []) { X.decal(G.RING, th.x, th.z, { sx: 1.15, c: SOUL2, dur: 0.3, p: 0.28, grow: 1 }); X.flare(th.x + Math.sin(th.a) * 0.4, 1.5, th.z + Math.cos(th.a) * 0.4, SOUL2, 0.9, 0.1); } if (all && (g.thralls || []).length > 1) for (let i = 1; i < g.thralls.length; i++) { const A = g.thralls[i - 1], B = g.thralls[i]; X.fly.push({ set: 'streak', x: A.x, y: 1.5, z: A.z, x2: B.x, z2: B.z, c: BOLT, s: 0.07, t: 0, dur: 0.18 }); } break; }
      case 'flash': for (let i = 0; i < 4; i++) { const a = p.a + Math.PI + (i - 1.5) * 0.5; X.card(C.GHOST, x + Math.sin(a) * (0.7 + i * 0.25), 0, z + Math.cos(a) * (0.7 + i * 0.25), { w: 1.35, h: 2, c: BOLT, a: 0.75 - i * 0.1, dur: 0.34 + i * 0.07 }); } heroGhost([0.5, 1.5, 2.4]); X.wave(x, z, 0.6, 7, 0.5, ICE, 0.9, 0.7); X.decal(G.RING, x, z, { sx: 7, c: ICE, dur: 0.55, p: 0.1, grow: 1 }); X.decal(G.RUNE, x, z, { sx: 1.8, c: BOLT, dur: 0.6, y: 0.05 }); X.sparks(x, 1, z, BOLT, 20, 8, 0.09, 0.35, 4); X.light(x, 1.8, z, BOLT, 54, 0.4, 11); break;
      case 'mawPull': { const a = p.a, cx = x + Math.sin(a) * 2, cz = z + Math.cos(a) * 2; for (let i = 0; i < 18; i++) { const w = i * TAU / 18; X.fly.push({ set: 'streak', x: x + Math.sin(w) * 7, y: 0.5 + (i % 3) * 0.5, z: z + Math.cos(w) * 7, x2: cx, z2: cz, c: RIP, s: i % 2 ? 0.1 : 0.2, t: -0.01 * (i % 5), dur: 0.34 }); } X.decal(G.RING, x, z, { sx: 7.2, c: RIP, dur: 0.4, p: 0.05, a: 0.5 }); X.decal(G.GRAVE, cx, cz, { sx: 1.9, c: RIP, dur: 0.6, lin: 1, y: 0.045 }); X.light(cx, 1.6, cz, RIP, 50, 0.4, 11); break; }
      case 'bladeBack': X.decal(G.RING, p.x, p.z, { sx: 2.5, c: RIP, dur: 0.35, p: 0.2 }); for (const k of g.blades || []) if (k.state === 'back') { X.flare(k.x, 1.15, k.z, RIP, 1, 0.1); X.decal(G.SLASH, k.x, k.z, { rot: k.a + Math.PI, sx: 1, c: RIP, dur: 0.2, p: 2.8, y: 1.1, lin: 1 }); } break;
      default:
    }
  }

  function update(g, dt, alpha, opt, px, pz) {
    const t = time.value, frame = Math.floor(t / 0.045), p = g.player, low = X.low(); wards.t += dt;
    slabs.begin(); face.begin();
    const put = (x, y, z, rx, a, rz, sx, sy, sz, k, form, foe) => { slabs.put(x, y, z, rx, a, rz, sx, sy, sz); if (k > 0) face.put(x, y, z, rx, a, rz, sx, sy, sz, k, form, foe ? 1 : 0); };
    if (!opt.menu) for (const s of g.steles || []) {
      const foe = s.hostile, c = foe ? FOE : CARVE, B = LINK(s), w = wrap(s.a), back = Math.abs(w) > Math.PI / 2, turn = back ? wrap(w + Math.PI) : w; // 正反兩面都有字：站著時盡量面向鏡頭
      let b = blink.get(s.id) ?? 9; if (b < 9 && dt > 0) blink.set(s.id, b + dt); b = Math.exp(-b * 7) * X.fk();
      if (s.act === 'rise') {
        const k = clamp((s.actT + dt * 0.5) / s.actDur), u = 1 - (1 - k) ** 3, up = u + Math.sin(k * Math.PI) * 0.09, q = (1 - k) * 0.06;
        put(s.x + Math.sin(t * 90) * q, (up - 1) * H * 1.05, s.z, 0, turn * 0.35, Math.sin(t * 70) * q * 0.5, B, B, B, 0.3 + k * 1.6, k, foe);
        gnd.put(G.GRAVE, s.x, s.z, s.id, 1.55, 1.2, sm(0, 0.5, k), 0, c[0], c[1], c[2], 1, 0.032, 0, s.id % 9);
        if (dt > 0) for (let i = X.n_(3); i > 0; i--) { const a = R() * TAU; parts.emit(s.x + Math.cos(a) * 0.9, rr(0, 1.4), s.z + Math.sin(a) * 0.6, Math.cos(a) * 1.6, rr(-1, 2), Math.sin(a) * 1.6, rr(0.5, 0.9), 0.35, 1.2, CELL.SMOKE, ...DUSTY, 0.55, 0, 2, 1.6); }
      } else if (s.act === 'stand') {
        const left = s.dur - s.t, dying = !foe && left < 1.2 ? 0.45 + 0.55 * Math.abs(Math.sin(left * 9)) : 1, age = s.actT, dim = s.mirror ? 0.55 : 1;
        put(s.x + (foe ? Math.sin(t * 60) * 0.02 : 0), 0, s.z, 0, turn * 0.35, 0, B, B, B, (1.15 + b * 2.2 + Math.exp(-age * 4)) * dying * dim, 1, foe);
        gnd.put(G.RUNE, s.x, s.z, 0, 1.25, 1.25, 0, 0, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 0.8 * dying * dim, 0.045, 0, s.id % 5); gnd.put(G.GLOW, s.x, s.z + 0.5, 0, 2.6, 2.6, 0, 0, c[0], c[1], c[2], (0.28 + b * 0.4) * dying * dim);
        if (dt > 0 && R() < dt * 10) parts.emit(s.x + rr(-0.6, 0.6), rr(0.3, 2.6), s.z + 0.3, rr(-0.15, 0.15), rr(0.5, 1.3), 0, rr(0.8, 1.5), 0.075, 0.02, CELL.GLOW, c[0] * 2, c[1] * 2, c[2] * 2, 1, 1, -0.2, 0.3);
        if (!foe && !s.mirror && age > 0.3) { const a = Math.hypot(p.tx - s.x, p.tz - s.z) > 0.3 ? Math.atan2(p.tx - s.x, p.tz - s.z) : w; lane(s, a, 0.2, 0.12, c); } // 現在按下去會倒在哪
      } else {
        const k = clamp(s.actT / s.actDur), u = k * k * (0.35 + 0.65 * k), rx = (back ? -1 : 1) * u * Math.PI / 2, grow = lerp(1, s.len / H, sm(0.15, 1, k)), wide = lerp(1, (s.w * 2) / W * 0.9, sm(0.1, 0.9, k)), yaw = turn * lerp(0.35, 1, sm(0, 0.35, k));
        put(s.x, Math.sin(u * 1.57) * D * 0.5, s.z, rx, yaw, 0, wide * lerp(B, 1, k), grow * lerp(B, 1, k), 1.15 * B, 2.2, 1, foe);
        if (!foe) lane(s, s.a, 1, k, c);
      }
    }
    // 倒下之後的那條：碎成五截，最後沉下去
    for (const q of g.rubble || []) {
      const k = sm(0, 0.35, q.dur - q.t), dx = q.x1 - q.x0, dz = q.z1 - q.z0, a = Math.atan2(dx, dz), c = q.hostile ? FOE : CARVE, hot = Math.exp(-q.t * 2.2);
      for (let i = 0; i < 5; i++) { const h = hash(q.id + i * 3.7), u = 0.02 + i * 0.19, off = (hash(q.id + i * 9.1) - 0.5) * 0.7, flip = i % 2 ? 1 : -1, j = Math.max(0, 0.12 - q.t) * 2.2 * h; put(q.x0 + dx * u + Math.cos(a) * off, 0.14 + j - (1 - k) * 0.7, q.z0 + dz * u - Math.sin(a) * off, Math.PI / 2 - 0.05 * flip - h * 0.09, a + (h - 0.5) * 0.5, (h - 0.5) * 0.24, 1.15 + h * 0.3, 0.44 + h * 0.06, 0.95, 0); }
      face.put(q.x0 + dx * 0.05, 0.3 + Math.max(0, 0.12 - q.t) * 2.2 - (1 - k) * 0.7, q.z0 + dz * 0.05, Math.PI / 2, a, 0, (q.w * 2) / W * 0.85, Math.hypot(dx, dz) / H * 0.95, 1, (0.25 + 1.3 * hot) * k * X.fk(), 1, q.hostile ? 1 : 0); // 碑文攤在碎石上慢慢熄掉
      gnd.put(G.GLOW, (q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2, a, q.w * 1.9, Math.hypot(dx, dz) * 0.62, 0, 0, c[0], c[1], c[2], (0.1 + 0.22 * hot) * k);
      if (dt > 0 && R() < dt * 26) { const u = R(), o = rr(-1, 1) * q.w; parts.emit(q.x0 + dx * u + Math.cos(a) * o, 0.3, q.z0 + dz * u - Math.sin(a) * o, rr(-0.3, 0.3), rr(0.5, 1.4), rr(-0.3, 0.3), rr(0.7, 1.3), 0.5, 1.5, CELL.SMOKE, ...DUSTY, 0.35, 0, -0.1, 1); }
    }
    if (blink.size > 8) for (const k of blink.keys()) if (!(g.steles || []).some((s) => s.id === k)) blink.delete(k);

    if (!opt.menu && !opt.cine) {
      // 雷甲：兩道電弧繞著身體轉
      if (p.ward > 0) { const y0 = 0.45, k = 0.9 + 0.5 * Math.exp(-wards.t * 5); for (let i = 0; i < (low ? 2 : 3); i++) { const a = t * 4.2 * (i % 2 ? -1 : 1) + i * 2.1; arc(px, y0 + i * 0.5, pz, 1 - i * 0.08, a, a + 2.5, 0.12, BOLT, k * 2.4, frame * 3.1 + i * 23, 0.16); } gnd.put(G.RING, px, pz, 0, 1.3, 1.3, 0, 0.09, BOLT[0], BOLT[1], BOLT[2], 0.75, 0.055); }
      // 灰燼殼：站在自己的火裡，灰片貼著身體轉，告訴你這下不會痛
      if (p.relics?.includes('shell') && ((g.rains || []).some((r) => !r.small && !r.hostile && r.t > (r.delay ?? 0.5) && Math.hypot((r.follow ? px : r.x) - px, (r.follow ? pz : r.z) - pz) < r.r) || (g.waves || []).some((w) => Math.hypot(w.x - px, w.z - pz) < 2))) {
        for (let i = 0; i < 7; i++) { const a = t * 1.6 + i * TAU / 7, y = 0.45 + (i % 3) * 0.5; parts.emit(px + Math.cos(a) * 0.62, y, pz + Math.sin(a) * 0.55, 0, 0, 0, 0.02 + dt, 0.34, 0.34, CELL.SHARD, 0.17, 0.13, 0.11, 1, 0, 0, 0, a); parts.emit(px + Math.cos(a) * 0.66, y, pz + Math.sin(a) * 0.58, 0, 0, 0, 0.02 + dt, 0.3, 0.3, CELL.GLOW, 1.9, 0.5, 0.08, 0.55, 1, 0, 0); }
        gnd.put(G.RING, px, pz, 0, 1.3, 1.3, 0, 0.11, FIRE[0], FIRE[1], FIRE[2], 0.7, 0.055);
      }
      // 閃骨：敵人慢下來的那一秒，腳下結一圈藍
      if (g.slowT > 0) for (const e of g.enemies) { const s = e.scale || 1, k = Math.min(1, g.slowT * 4); gnd.put(G.RUNE, e.x, e.z, 0, 0.95 * s, 0.95 * s, 0, 0, ICE[0], ICE[1], ICE[2], 0.5 * k, 0.045, 0, e.id % 5); rib.seg(e.x - 0.3, 1.1 * s, e.z, e.x + 0.3, 1.1 * s, e.z, 0.05, 0.05, ICE[0], ICE[1], ICE[2], 0.5 * k, 0.5 * k, 0); }
      // 啞唱班站定：腳下綠圈；魂彈
      if (p.relics?.includes('choir')) for (const th of g.thralls || []) if (th.act !== 'spawn') gnd.put(G.RUNE, th.x, th.z, 0, 0.85 * (th.scale || 1), 0.85 * (th.scale || 1), 0, 0, GREEN[0], GREEN[1], GREEN[2], 0.75, 0.045, 0, 2);
      // 火圈裡是乾的：墨潮來時才畫，浮在墨面上
      if (g.tide?.on) { const y = Math.max(0.05, stage.water.y + 0.06); for (const r of g.rains || []) if (!r.hostile && r.t > (r.delay ?? 0.5)) { const x = r.follow ? px : r.x, z = r.follow ? pz : r.z, k = sm(0, 0.3, r.dur - r.t); gnd.put(G.SCORCH, x, z, 0, r.r * 1.1, r.r * 1.1, 0, 0.5, FIRE[0], FIRE[1], FIRE[2], k, y, 0, r.id % 7); gnd.put(G.RING, x, z, 0, r.r, r.r, 0, 0.06, 2, 1.5, 0.9, 0.95 * k, y + 0.02); if (dt > 0 && R() < dt * 22) { const a = R() * TAU; parts.emit(x + Math.cos(a) * r.r, y, z + Math.sin(a) * r.r, 0, rr(0.8, 2), 0, rr(0.6, 1.1), 0.4, 1.3, CELL.SMOKE, 0.5, 0.47, 0.42, 0.4, 0, -0.2, 1); } } }
    }
    for (const c of g.chants || []) {
      const x = lerp(c.px, c.x, alpha), z = lerp(c.pz, c.z, alpha), s = c.big ? 1.7 : 1, y = 1.25;
      parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 0.85 * s, 0.85 * s, CELL.GLOW, 0.4, 1.7, 0.7, 0.9, 1, 0, 0); parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 0.32 * s, 0.32 * s, CELL.GLOW, 2.2, 5, 3, 1, 1, 0, 0);
      rib.seg(x - c.vx * 0.1, y, z - c.vz * 0.1, x, y, z, 0.02, 0.19 * s, SOUL2[0], SOUL2[1], SOUL2[2], 0, 1.3, 0.5); gnd.put(G.GLOW, x, z, 0, 0.7, 0.7, 0, 0, SOUL2[0], SOUL2[1], SOUL2[2], 0.3);
    }
    for (const q of g.scrolls || []) for (const h of q.holes || []) { // 捲軸上燒出的洞：兩側焦邊還在燒，地上亮一條路
      for (const s of [-1, 1]) { const z = h.z + s * h.w / 2; cards.put(C.FLAME, q.x, 0, z, 1, 2.6, FIRE[0], FIRE[1], FIRE[2], 0.95, 1, s + 3); cards.put(C.FLAME, q.x, 0.9, z - s * 0.25, 0.7, 1.5, FIRE[0], FIRE[1], FIRE[2], 0.8, 1, s + 6); }
      gnd.put(G.LINE, q.x, h.z, Math.PI / 2, h.w / 2, 1.3, 1, 0, 1.9, 1.1, 0.4, 0.6, 0.05, 0, 1, 0.6);
    }
    slabs.end(); face.end();
  }
  const lane = (s, a, k, prog, c) => { const sx = Math.sin(a), cz = Math.cos(a); gnd.put(G.LINE, s.x + sx * s.len / 2, s.z + cz * s.len / 2, a, s.w, s.len / 2, prog, 0, c[0] * 0.66, c[1] * 0.5, c[2] * 0.3, k, 0.04, 0, 1, 0.5); };
  /** 刻名：疊在既有的字批次裡，不多一次繪製。 */
  function glyphs(g, gl, dt) {
    const t = time.value;
    for (const e of g.enemies) if (e.sigil > 0) { const y = (e.kind === 'nameless' ? 4.3 : /bellking|scribe/.test(e.kind) ? 5.4 : e.kind === 'crawler' ? 1.5 : 2.5 * (e.scale || 1)), k = e.sigil < 1.2 ? 0.5 + 0.5 * Math.sin(t * 22) : 1; gl.up.put(e.x, y, e.z, 0.72, CH.name1, SIGIL[0] * k, SIGIL[1] * k, SIGIL[2] * k, 1, 1, 0, 0.85); gnd.put(G.RING, e.x, e.z, 0, 0.8, 0.8, 0, 0.13, SIGIL[0], SIGIL[1], SIGIL[2], 0.6 * k, 0.05); }
    for (let i = hits.length - 1; i >= 0; i--) { const o = hits[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { hits.splice(i, 1); continue; } if (o.kind === 'pop') gl.up.put(o.x, 1.6 + k * 0.5, o.z, 1 + k * 2.2, CH.name1, SIGIL[0] * 1.3, SIGIL[1] * 1.3, SIGIL[2] * 1.3, (1 - k) ** 1.5, 1, 0, 0.3); else gl.up.put(o.e.x, 1.5, o.e.z, 2 - k * 1.2, CH.name1, SIGIL[0], SIGIL[1], SIGIL[2], k, k, 0, 0.3); }
  }
  return { event, update, glyphs, clear() { blink.clear(); links.clear(); hits.length = 0; wards.t = 9; } };
}
