// 菁英的名（docs/torn.md）：名牌，與六種改招的長相。
// 唸彈＝慘綠鬼臉、咒圈＝地上兩圈轉動的血字、撲咬＝黑影與五道爪痕、頂盾＝舊金大盾、屍犬＝貼地的綠眼、屍盾＝一排青銅盾。
// 自己的圈一律是「細線＋字或爪印」，敵人的預警是「粗紅邊＋由內往外填滿」，看形狀就分得開。
// 多出來的實體只有三種：名牌、亡僕的盾、身前的大盾；其餘全部畫進現有批次。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, chamfer, M } from './stage-build.js';
import { G, C, NOISE } from './fx-batch.js';
import { CELL } from './fx-particles.js';
import { pool } from './fx-props.js';
import { CH } from './fx-glyph.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
export const GHAST = [0.72, 1.5, 0.3], HEX = [0.62, 0.13, 1.5], MAW = [1.7, 1.42, 1.0], AEGIS = [1.6, 0.74, 0.17], HOUND = [0.4, 1.6, 0.5], RANK = [0.5, 1.5, 0.85];
const PLATE = [1.25, 1.18, 1.3], WOUND = [1.7, 0.14, 0.12], ASH = [0.17, 0.165, 0.17], SHADE = [0.85, 0.5, 1.6]; // 倒影的招都帶紫
export const TORN_HUE = { volley: GHAST, brand: HEX, pounce: MAW, hound: HOUND, bulwark: AEGIS, phalanx: RANK };
const tint = (c, m) => (m ? SHADE : c);

/** 塔盾：三片往後折的板、上緣尖、鐵箍與凸釘。原點在盾的中心，正面朝 +z */
function shieldGeo() {
  const P = [], b = (g, o) => P.push(bake(g, 'bronze', { uv: 0.9, ...o }));
  b(chamfer(0.5, 1.5, 0.07, 0.025), { m: M(0, 0, 0.06), tint: 1.5, jitter: 0.008 }); b(new THREE.CylinderGeometry(0, 0.35, 0.3, 4, 1).rotateY(Math.PI / 4), { m: M(0, 0.89, 0.055, 0, 0, 0, [1, 1, 0.13]), tint: 1.5 });
  for (const s of [-1, 1]) { b(chamfer(0.34, 1.36, 0.06, 0.02), { m: M(s * 0.39, -0.03, -0.02, s * 0.5), tint: 1.25, seed: 4 + s, jitter: 0.008 }); b(chamfer(0.05, 1.42, 0.11, 0.015), { m: M(s * 0.545, -0.03, -0.1, s * 0.5), tint: 1.9 }); }
  for (const y of [-0.5, 0.46]) { b(chamfer(0.54, 0.09, 0.05, 0.015), { m: M(0, y, 0.105), tint: 2.1 }); for (const s of [-1, 1]) b(chamfer(0.33, 0.09, 0.05, 0.015), { m: M(s * 0.4, y, 0.02, s * 0.5), tint: 2 }); for (const x of [-0.2, 0.2]) b(new THREE.SphereGeometry(0.035, 6, 5), { m: M(x, y, 0.14), tint: 2.6 }); }
  b(new THREE.SphereGeometry(0.17, 10, 6), { m: M(0, 0, 0.08, 0, 0, 0, [1, 1, 0.6]), tint: 2.3 }); b(new THREE.ConeGeometry(0.055, 0.2, 6), { m: M(0, 0, 0.25, 0, Math.PI / 2), tint: 2.6 });
  return mergeGeometries(P);
}
/** 名牌：一塊斷邊的銅牌，兩道鐵鍊交叉纏著 */
function plateGeo() {
  const P = [], b = (g, o) => P.push(bake(g, 'bronze', { uv: 0.9, ...o }));
  b(chamfer(0.84, 1.12, 0.1, 0.05), { tint: 1.15, jitter: 0.03 }); b(chamfer(0.66, 0.92, 0.06, 0.02), { m: M(0, 0, 0.04), tint: 0.6, seed: 3 }); b(new THREE.TorusGeometry(0.12, 0.035, 6, 14), { m: M(0, 0.65, 0), tint: 1.8 });
  return mergeGeometries(P);
}
/** 大盾的材質：舊金、半透明，邊緣亮、花紋一路往上流 */
function goldGlass(time) {
  return new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vN, vV, vC, vP; void main(){ vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -mv.xyz; vC = instanceColor; vP = position; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float time; varying vec3 vN, vV, vC, vP;${NOISE}
void main(){ vec3 n = normalize(vN + vec3(0.0, 0.0, 1e-5)), v = normalize(vV); float f = 1.0 - abs(dot(n, v)), ed = max(smoothstep(0.42, 0.56, abs(vP.x)), smoothstep(0.58, 0.76, abs(vP.y))); float l = 0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.3, 0.8, 0.5))));
 float w = fbm(vec2(vP.x * 5.0, vP.y * 4.0 - time * 1.6)), rune = smoothstep(0.05, 0.0, abs(w - 0.5)) ; float cr = smoothstep(0.02, 0.0, abs(vn(vP.xy * 4.5 + 3.0) - 0.5)) * 0.5;
 vec3 c = vC * (l * 0.16 + f * f * 0.12 + ed * 0.3 + rune * 0.42 + cr * 0.3); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 float a = min(1.0, max(vC.r, max(vC.g, vC.b))); gl_FragColor = vec4(gl_FragColor.rgb, a * (0.5 + 0.35 * ed)); }`,
  });
}

export function createTornFx(X, heroGhost) {
  const { scene, stage, time, parts, gnd, cards, rib } = X;
  const SG = shieldGeo(), shields = pool(scene, SG, stage.mats.bell, 30, { colors: true }), glass = pool(scene, SG, goldGlass(time), 3, { cast: false, colors: true }), slabs = pool(scene, plateGeo(), stage.mats.bronze, 2);
  glass.mesh.renderOrder = 14; glass.mesh.receiveShadow = false;
  const booms = [], lands = [], letters = [], bashes = [], tears = [], few = {};
  let plate = null, pushN = 0, lastTorn = 9;
  const full = (k, n) => { few[k] = (few[k] || 0) + 1; return few[k] <= n; };
  const push = (a, o, n) => { a.push(o); if (a.length > n) a.shift(); };
  const spokes = (x, z, r, n, c, s = 0.13, y = 0.35, dur = 0.26, a0 = R() * TAU, arc = TAU) => { for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) * arc / n; X.fly.push({ set: 'streak', x: x + Math.sin(a) * r * 0.25, y, z: z + Math.cos(a) * r * 0.25, x2: x + Math.sin(a) * r * 1.15, z2: z + Math.cos(a) * r * 1.15, c, s, t: 0, dur }); } };
  const smoke = (x, y, z, n, v, c = [0.012, 0.01, 0.014], a = 0.75, s = 0.5) => { for (let i = X.n_(n); i > 0; i--) { const q = R() * TAU; parts.emit(x, y + rr(-0.2, 0.3), z, Math.cos(q) * v * R(), rr(0, 0.8), Math.sin(q) * v * R(), rr(0.35, 0.7), s, s * 2.2, CELL.SMOKE, c[0], c[1], c[2], a, 0, -0.2, 2.4, rr(-1, 1)); } };
  const clear = (px, pz, x, z) => Math.abs(x - px) < 1.05 && z - pz > -0.7 && z - pz < 2.5; // 主角身前不立高的東西
  // 一道弧形的光帶（爪痕、牽線）
  const bow = (ax, ay, az, bx, by, bz, h, w, c, k, n = 6) => { let qx = ax, qy = ay, qz = az; for (let i = 1; i <= n; i++) { const u = i / n, x = lerp(ax, bx, u), y = lerp(ay, by, u) + Math.sin(u * Math.PI) * h, z = lerp(az, bz, u); rib.seg(qx, qy, qz, x, y, z, w * Math.sin((i - 1) / n * Math.PI * 0.9 + 0.15), w * Math.sin(u * Math.PI * 0.9 + 0.15), c[0], c[1], c[2], k, k, 0.9); qx = x; qy = y; qz = z; } };

  function event(e, g) {
    const { x, z } = e, p = g.player, mir = e.mirror;
    switch (e.type) {
      // ── 名牌 ──
      case 'plateDrop': X.decal(G.CRACK, x, z, { sx: 2.4, c: WOUND, dur: 3, p: 9, ember: 1 }); X.decal(G.RING, x, z, { sx: 2.6, c: PLATE, dur: 0.5, p: 0.2, grow: 1 }); X.sparks(x, 1, z, PLATE, 26, 6, 0.11, 0.8, 7); X.debris('bronze', x, 1, z, 7, 5, 0.16); X.dust(x, z, 0.4, 10, 3); break;
      case 'plateReady': X.wave(x, z, 0.4, 4.5, 0.55, PLATE, 1.3, 0.85); X.decal(G.RUNE, x, z, { sx: 2.4, c: WOUND, dur: 1.2, y: 0.05 }); X.card(C.PILLAR, x, 0, z - 0.3, { w: 2.6, h: 10, c: PLATE, dur: 0.9, a: 0.9, hot: 0.6 }); X.sparks(x, 1.2, z, PLATE, 30, 7, 0.11, 0.9, 5); X.light(x, 2, z, PLATE, 70, 0.8, 13); break;
      case 'torn': {
        const P = plate || { x: p.x, z: p.z - 1.2 }, kind = P.kind; lastTorn = 0; tears.length = 0;
        if (e.whole) { X.wave(P.x, P.z, 0.5, 8, 0.7, WOUND, 1.8, 1); X.card(C.FACE, P.x, 0.4, P.z, { w: 3, h: 3.8, c: WOUND, dur: 1, grow: 0.6, hot: 0.8 }); X.debris('bone', P.x, 1.2, P.z, 9, 6, 0.16); }
        push(tears, { x: P.x, z: P.z, t: 0, dur: 0.85, kind, c: TORN_HUE[HIT_OF[e.id]] || PLATE, s: R() * 99 }, 1);
        X.debris('bronze', P.x, 1.4, P.z, 16, 7, 0.17, 1, 1.8); X.sparks(P.x, 1.4, P.z, PLATE, 40, 9, 0.12, 0.7, 9); X.flare(P.x, 1.5, P.z, PLATE, 2.2, 0.14); X.light(P.x, 2, P.z, PLATE, 80, 0.5, 13);
        X.decal(G.CRACK, P.x, P.z, { sx: 2.8, c: WOUND, dur: 3, p: 11, ember: 1 }); X.wave(P.x, P.z, 0.4, 5, 0.45, WOUND, 1.3, 0.9); break;
      }
      case 'dropTorn': X.decal(G.RING, p.x, p.z, { sx: 1.9, c: ASH.map((v) => v * 3), dur: 0.4, p: 0.2, grow: 1 }); smoke(p.x, 1.1, p.z, 8, 2.5, [0.1, 0.09, 0.1], 0.5); X.debris('bronze', p.x, 1.1, p.z, 5, 4, 0.12, 1, 1); break;
      // ── 唸彈 ──
      case 'cast': {
        const T = p.torn || [], c = e.skill === 'rain' && T.includes('volley') ? GHAST : e.skill === 'bolt' && T.includes('brand') ? HEX : null; if (!c) break;
        X.decal(G.HEX, p.x, p.z, { sx: 1.35, c, dur: 0.45, p: 1.4, y: 0.05, lin: 1, k: 0.5, rot: 0, a: 0.5 }); X.light(p.x, 1.8, p.z, c, 16, 0.4, 8); break;
      }
      case 'volleyShot': { const hx = x ?? p.x, hz = z ?? p.z, a = e.a ?? p.a, ux = Math.sin(a), uz = Math.cos(a), c = tint(GHAST, mir); X.flare(hx + ux * 0.5, 1.4, hz + uz * 0.5, c, 0.8, 0.07); for (let i = X.n_(3); i > 0; i--) parts.emit(hx + ux * 0.5, 1.35, hz + uz * 0.5, ux * rr(2, 6) + rr(-1.5, 1.5), rr(-0.5, 1.5), uz * rr(2, 6) + rr(-1.5, 1.5), 0.3, 0.12, 0.03, CELL.GLOW, c[0] * 2, c[1] * 2, c[2] * 2, 1, 1, 0, 2); if (full('shot', 2)) X.light(hx, 1.6, hz, c, 20, 0.16, 7); break; }
      case 'volleyBoom': {
        const c = tint(GHAST, mir), r = e.r || 1.2, big = full('vboom', 4); X.decal(G.RING, x, z, { sx: r * 1.5, c, dur: 0.28, p: 0.22, grow: 1 }); X.decal(G.SCORCH, x, z, { sx: r * 0.9, c, p: 0.8, dur: 1.4, a: 0.7 }); X.sparks(x, 0.9, z, c, big ? 10 : 4, 7, 0.1, 0.35, 8);
        push(letters, { face: 1, x, y: 0.55, z, t: 0, dur: 0.38, s: 1.1 * r, c, sd: R() * 9 }, 22);
        if (big) { for (let i = 0; i < 3; i++) X.card(C.WISP, x + rr(-0.5, 0.5), 0, z + rr(-0.3, 0.3), { w: 1.1, h: rr(1.3, 2), c: [0.16, 0.42, 0.06], hot: 0.35, a: 0.7, dur: rr(0.4, 0.7), grow: 0.5 }); X.light(x, 1.2, z, c, 26, 0.25, 8); } break;
      }
      // ── 咒圈 ──
      case 'brandMark': { const c = tint(HEX, mir), r = e.r || 2.4; X.decal(G.RING, x, z, { sx: r * 1.1, c, dur: 0.3, p: 0.1, grow: 1, a: 0.8 }); X.sparks(x, 0.2, z, c, 8, 4, 0.08, 0.4, 1); break; }
      case 'brandBoom': {
        const c = tint(HEX, mir), r = e.r || 2.4, big = full('bboom', 3); push(booms, { x, z, r, t: 0, dur: 0.62, c, big, s: R() * 99 }, 7);
        X.decal(G.CRACK, x, z, { sx: r * 1.05, c, dur: 2.8, p: 12, ember: 1 }); X.decal(G.RING, x, z, { sx: r * 1.3, c, dur: 0.34, p: 0.2, grow: 1 }); X.decal(G.SCORCH, x, z, { sx: r * 0.9, c, p: 1.1, dur: 2.4 });
        for (let i = X.n_(big ? 26 : 9); i > 0; i--) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.9; parts.emit(x + Math.cos(a) * d, 0.1, z + Math.sin(a) * d, Math.cos(a) * 0.6, rr(5, 12), Math.sin(a) * 0.6, rr(0.3, 0.7), 0.1, 0.02, CELL.SPARK, c[0] * 2.4, c[1] * 2.4 + 0.1, c[2] * 2.4, 1, 1, 9, 1, 0, 0.16); }
        for (let i = big ? 6 : 2; i > 0; i--) push(letters, { x: x + rr(-0.8, 0.8) * r, y: 0.3, z: z + rr(-0.5, 0.3) * r, vy: rr(3, 5.5), t: -R() * 0.08, dur: rr(0.5, 0.8), s: rr(0.5, 0.85), c, ch: Math.floor(R() * 15), rot: rr(-0.5, 0.5) }, 22);
        if (big) { X.debris('stone', x, 0.1, z, 7, 6, 0.2, 1.2, 1.4); X.light(x, 1.8, z, c, 60, 0.4, 12); X.wave(x, z, 0.5, r * 1.15, 0.3, c, 1.5, 0.7); } break;
      }
      // ── 撲咬 ──
      case 'pounceStart': X.dust(x, z, 0.3, 12, 4, [0.18, 0.17, 0.18], 0.5, 0.9); smoke(x, 0.8, z, 14, 3); X.decal(G.CRACK, x, z, { sx: 1.5, c: [0.5, 0.14, 0.06], dur: 1.6, p: 8, ember: 1, a: 0.8 }); if (!mir) heroGhost([0.9, 0.16, 0.1]); break;
      case 'pounceLand': {
        const c = tint(MAW, mir), r = e.r || 2.6, a = e.a ?? p.a; push(lands, { x, z, r, a, t: 0, dur: 0.34, c }, 4);
        X.decal(G.CLAW, x, z, { rot: a + Math.PI, sx: r * 0.78, sz: r * 1.08, c: mir ? SHADE : [2.2, 0.75, 0.2], dur: 3.4, ember: 1, lin: 1, a: 1 }); X.decal(G.CRACK, x, z, { sx: r * 1.1, c: mir ? SHADE : [1.5, 0.3, 0.1], dur: 2.4, p: 13, ember: 1, a: 0.7 }); X.decal(G.RING, x, z, { sx: r * 1.25, c, dur: 0.24, p: 0.08, grow: 1, a: 0.45 });
        X.dust(x, z, r * 0.5, 18, 6, [0.21, 0.19, 0.18], 0.5, 1.2); smoke(x, 0.5, z, 12, 5, undefined, 0.6); X.debris('stone', x, 0.15, z, 12, 6.5, 0.22, 1.1, 1.6); X.sparks(x, 0.3, z, [2.1, 0.9, 0.3], 24, 9, 0.11, 0.45, 10); X.light(x, 1.4, z, c, 26, 0.3, 9); break;
      }
      // ── 屍犬 ──
      case 'houndLeap': { const t = (g.thralls || []).find((q) => q.id === e.id) || e; const a = t.a ?? p.a; if (full('leap', 2)) { X.dust(t.x, t.z, 0.2, 4, 2.5); X.decal(G.RING, t.x, t.z, { sx: 1.1, c: HOUND, dur: 0.24, p: 0.14, grow: 1, a: 0.7 }); X.flare(t.x + Math.sin(a) * 0.6, 0.75, t.z + Math.cos(a) * 0.6, HOUND, 0.7, 0.1); } break; }
      case 'houndBite': {
        const t = Number.isFinite(x) ? e : (g.thralls || []).find((q) => q.id === e.id); if (!t) break; const r = e.r || 1, big = full('bite', 4), a = t.a ?? R() * TAU;
        push(lands, { x: t.x, z: t.z, r: 0.9, big: r > 1.7 ? 1.5 : 1, a, t: 0, dur: 0.24, c: HOUND, jaw: 1 }, 9); X.sparks(t.x, 0.6, t.z, HOUND, big ? 9 : 3, 6, 0.09, 0.3, 8);
        if (big) { X.decal(G.CLAW, t.x, t.z, { rot: a + Math.PI, sx: 0.6 + r * 0.25, sz: 0.8 + r * 0.25, c: HOUND, dur: 1.6, ember: 1, lin: 1, a: 0.9 }); X.debris('bone', t.x, 0.5, t.z, 2, 5, 0.11, 1, 0.8); } break;
      }
      // ── 頂盾 ──
      case 'bulwarkStart': { pushN = 0; const a = e.a ?? p.a; X.dust(x ?? p.x, z ?? p.z, 0.4, 12, 4, [0.24, 0.21, 0.16], 0.5, 0.9); X.decal(G.RING, x ?? p.x, z ?? p.z, { sx: 1.9, c: tint(AEGIS, mir), dur: 0.3, p: 0.16, grow: 1 }); X.flare((x ?? p.x) + Math.sin(a), 1.2, (z ?? p.z) + Math.cos(a), tint(AEGIS, mir), 1.3, 0.12); break; }
      case 'bulwarkPush': { pushN = e.n || pushN + 1; const a = e.a ?? p.a, sx = (x ?? p.x) + Math.sin(a) * 1.2, sz = (z ?? p.z) + Math.cos(a) * 1.2; X.sparks(sx, 1, sz, AEGIS, 14, 9, 0.11, 0.4, 10); X.flare(sx, 1.1, sz, AEGIS, 1, 0.08); X.decal(G.RING, sx, sz, { sx: 1.5, c: AEGIS, dur: 0.2, p: 0.16, grow: 1, a: 0.7 }); break; }
      case 'bulwarkBash': {
        const c = tint(AEGIS, mir), r = e.r || 2.8, a = e.a ?? p.a, ux = Math.sin(a), uz = Math.cos(a), wall = e.wall; push(bashes, { x, z, a, t: 0, dur: 0.42, c, s: wall ? 1.5 : 1.2 }, 4);
        X.decal(G.CRACK, x + ux * 0.6, z + uz * 0.6, { sx: r * (wall ? 1.35 : 1), c, dur: 3.4, p: 15, ember: 1 }); X.decal(G.RING, x + ux, z + uz, { sx: r * 1.2, c, dur: 0.28, p: 0.1, grow: 1, a: 0.7 }); X.wave(x + ux * 0.6, z + uz * 0.6, 0.5, r * 1.3, 0.3, c, 0.9, 0.5);
        spokes(x, z, r, wall ? 11 : 7, c, 0.16, 0.6, 0.28, a - 1.3, 2.6); X.sparks(x + ux * 0.7, 1, z + uz * 0.7, c, wall ? 44 : 24, 11, 0.13, 0.6, 11, -ux * 0.3, -uz * 0.3); X.debris('stone', x + ux * 0.8, 0.5, z + uz * 0.8, wall ? 18 : 9, 7, 0.26, 1.1, 2); X.debris('bronze', x + ux * 0.6, 1, z + uz * 0.6, 6, 6, 0.15); X.dust(x, z, r * 0.4, wall ? 22 : 12, 6, [0.24, 0.21, 0.17], 0.5, 1.4); X.light(x + ux * 1.5, 1.8, z + uz * 1.5, c, wall ? 44 : 30, 0.3, 11); break;
      }
      // ── 屍盾 ──
      case 'phalanx': { const L = (g.thralls || []).filter((t) => t.form === 'phalanx' && !t.dead); L.forEach((t, i) => { X.decal(G.RING, t.x, t.z, { sx: 1.4, c: RANK, dur: 0.4, p: 0.16, grow: 1 }); X.card(C.PILLAR, t.x, 0, t.z - 0.1, { w: 0.9, h: 3.4, c: RANK, dur: 0.5 + i * 0.05, a: 0.55, hot: 0.4, t: -i * 0.04 }); X.dust(t.x, t.z, 0.3, 4, 2); }); break; }
      case 'phalanxMarch': { const a = e.a ?? p.a; for (const t of g.thralls || []) if (t.form === 'phalanx') { X.dust(t.x, t.z, 0.3, 5, 3, [0.2, 0.21, 0.2], 0.45, 0.9); X.flare(t.x + Math.sin(a) * 0.6, 1.1, t.z + Math.cos(a) * 0.6, RANK, 0.9, 0.1); } break; }
      default:
    }
  }

  /** 身前的大盾：三層，前面一面實的，後面兩面是拖出來的影 */
  function bigShield(x, z, a, k, c, hit, big = 1) {
    const ux = Math.sin(a), uz = Math.cos(a), y = 1.22 + hit * 0.06;
    for (let i = 0; i < (X.low() ? 1 : 2); i++) { const d = 1.0 - i * 0.28, f = (i ? 0.25 : 1) * k, s = 1.62 + i * 0.06; glass.put(x + ux * d, y, z + uz * d, -0.34, a, 0, s * 1.22 * big, s * (1 + (big - 1) * 0.2), s * 1.5, c[0] * f * (1 + hit * 0.8), c[1] * f * (1 + hit * 0.8), c[2] * f * (1 + hit * 0.8)); }
    for (const s of [-1, 1]) { const ex = x + ux * 0.72 + uz * s * 1.02 * big, ez = z + uz * 0.72 - ux * s * 1.02 * big; rib.seg(ex, 0.15, ez, ex, 2.35, ez, 0.02, 0.045, c[0], c[1], c[2], 0.8 * k, 0.7 * k, 0.7); rib.seg(ex, 0.25, ez, ex - ux * 1.9, 0.25, ez - uz * 1.9, 0.09, 0.01, c[0], c[1], c[2], 0.6 * k, 0, 0.3); }
  }

  /** 整張撕的屍盾站兩排：照前後距離分開，綠線只牽同一排 */
  const ranks = (row) => { if (row.length < 2) return []; const q = row[0], f = (o) => (o.x - q.x) * q.ux + (o.z - q.z) * q.uz, L = [...row].sort((a, b) => f(a) - f(b)), out = [[L[0]]]; for (let i = 1; i < L.length; i++) { if (f(L[i]) - f(L[i - 1]) > 0.7) out.push([]); out[out.length - 1].push(L[i]); } return out; };
  function update(g, dt, alpha, opt, px, pz) {
    const t = time.value, low = X.low(), p = g.player, ix = (o) => lerp(o.px ?? o.x, o.x, alpha), iz = (o) => lerp(o.pz ?? o.z, o.z, alpha), frame = Math.floor(t / 0.06);
    for (const k in few) few[k] = Math.max(0, few[k] - dt * 14); lastTorn += dt;
    shields.begin(); glass.begin(); slabs.begin();
    if (opt.menu || opt.cine) { shields.end(); glass.end(); slabs.end(); return; }

    // ── 名牌：還在打時暗著、鍊子纏緊；清完房間升起來，慘白光柱裡一道血線
    for (const o of g.plates || []) {
      const k = o.ready ? 1 : 0, near = clamp(o.near || 0), up = sm(0, 0.5, o.t), y = lerp(0.95, 1.55, k) * up + Math.sin(t * (1.4 + k) + o.id) * 0.06, ry = Math.sin(t * 0.8 + o.id) * (k ? 0.16 : 0.5), sc = (0.95 + k * 0.25 + near * 0.08) * up, c = PLATE; plate = { x: o.x, z: o.z, y, kind: o.kind };
      slabs.put(o.x, y, o.z, -0.34, ry, k ? 0 : 0.12, sc, sc, sc);
      // 鍊子：一節一節的短環，貼著牌面交叉；越靠近繃得越緊、越紅
      const link = near > 0 ? WOUND : k ? [0.75, 0.5, 0.48] : [0.34, 0.36, 0.42], sh = near * 0.05;
      for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const u0 = -1 + i * 2 / 7, u1 = u0 + 0.22, j = Math.sin(t * 40 + i) * sh, X0 = (u) => o.x + u * 0.62 * sc * Math.cos(ry), Y0 = (u) => y + s * u * 0.62 * sc + j, Z0 = (u) => o.z + 0.2 - s * u * 0.2 * sc; rib.seg(X0(u0), Y0(u0), Z0(u0), X0(u1), Y0(u1), Z0(u1), 0.055 * sc, 0.055 * sc, link[0], link[1], link[2], 0.9 * up, 0.9 * up, 0.35); }
      if (k) {
        cards.put(C.PILLAR, o.x, 0, o.z - 0.4, 2.2, 8.5, c[0], c[1], c[2], 0.5 + near * 0.3, 0.3, o.id % 7); cards.put(C.PILLAR, o.x, 0, o.z - 0.42, 0.55, 11, WOUND[0], WOUND[1], WOUND[2], 0.95, 1, (o.id + 3) % 7);
        gnd.put(G.RUNE, o.x, o.z, 0, 1.75, 1.75, 0, 0, c[0], c[1], c[2], 0.75, 0.045, 0, o.id % 5); gnd.put(G.GLOW, o.x, o.z, 0, 2.8, 2.8, 0, 0, WOUND[0], WOUND[1], WOUND[2], 0.35);
        if (near > 0) gnd.put(G.WARN, o.x, o.z, 0, 1.4, 1.4, near, 0, c[0], c[1], c[2], 1, 0.05);
        if (dt > 0 && R() < dt * 13) parts.emit(o.x + rr(-0.7, 0.7), 0.1, o.z + rr(-0.5, 0.5), 0, rr(1, 2.6), 0, rr(0.8, 1.5), 0.09, 0.02, CELL.GLOW, 2.6, 2.3, 2.6, 1, 1, 0, 0.2);
      } else gnd.put(G.RUNE, o.x, o.z, 0, 1.1, 1.1, 0, 0, 0.4, 0.38, 0.42, 0.55, 0.045, 0, 1);
    }
    for (let i = tears.length - 1; i >= 0; i--) { // 撕下來：字離開牌子、拉長、鑽進主角胸口
      const o = tears[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { tears.splice(i, 1); X.decal(G.RUNE, px, pz, { sx: 2.3, c: o.c, dur: 0.8, y: 0.05 }); X.decal(G.RING, px, pz, { sx: 2.8, c: o.c, dur: 0.35, p: 0.18, grow: 1 }); X.sparks(px, 1.2, pz, o.c, 26, 6, 0.11, 0.7, 3); X.light(px, 1.8, pz, o.c, 46, 0.4, 10); heroGhost(o.c); continue; }
      const u = k < 0.35 ? 0 : sm(0.35, 1, k), pull = sm(0, 0.35, k), cx = lerp(o.x, px, u), cz = lerp(o.z, pz, u), cy = lerp(1.55 + pull * 0.9, 1.3, u) + Math.sin(u * Math.PI) * 0.6; o.cx = cx; o.cy = cy; o.cz = cz; o.k = k;
      for (let j = 0; j < 9; j++) { const cut = 0.3 + hash(j * 3.7 + o.s) * 0.45; if (k > cut) continue; X.zag(o.x + (hash(j) - 0.5) * 0.7, 1.2 + hash(j + 5) * 0.6, o.z + 0.1, cx + (hash(j + 9) - 0.5) * 0.6, cy + (hash(j + 2) - 0.5) * 0.5, cz + 0.1, 0.045, WOUND, 0.95, j * 11 + Math.floor(t * 12), 0.12, 0.7); }
      for (let j = 0; j < 3; j++) X.zag(px, 1.3, pz, cx, cy, cz, 0.035, o.c, 0.8 * sm(0.1, 0.4, k), j * 7 + frame, 0.2, 0.6);
      if (dt > 0) for (let j = X.n_(2); j > 0; j--) parts.emit(cx + rr(-0.3, 0.3), cy + rr(-0.3, 0.3), cz, rr(-1, 1), rr(-0.5, 1.5), rr(-1, 1), 0.5, 0.1, 0.02, CELL.GLOW, o.c[0] * 2.2, o.c[1] * 2.2, o.c[2] * 2.2, 1, 1, 0, 1);
    }

    // ── 唸彈：嘴邊一圈轉動的綠字；每顆都是一張喊叫的臉，拖著兩股煙
    if (p.volley) { gnd.put(G.HEX, px, pz, 0, 1.35, 1.35, 1, 1.6, GHAST[0] * 0.5, GHAST[1] * 0.5, GHAST[2] * 0.5, 0.6, 0.047, 0, 3, 0.35); const ux = Math.sin(p.a), uz = Math.cos(p.a); parts.emit(px + ux * 0.45, 1.42, pz + uz * 0.45, 0, 0, 0, 0.02 + dt, 0.7 + 0.2 * Math.sin(t * 50), 0.7, CELL.GLOW, GHAST[0], GHAST[1], GHAST[2], 0.8, 1, 0, 0); }
    for (const h of g.hexes || []) {
      const x = ix(h), z = iz(h), c = tint(GHAST, h.mirror), a = h.a ?? Math.atan2(h.x - h.px, h.z - h.pz), ux = Math.sin(a), uz = Math.cos(a), id = h.id || 0, y = 1.02 + Math.sin(t * 9 + id) * 0.07, fade = sm(0, 0.08, h.t ?? 1), s = 0.92 + 0.1 * Math.sin(t * 13 + id * 2);
      for (const sd of low ? [0] : [-1, 1]) { let qx = x, qy = y, qz = z; for (let j = 1; j <= 4; j++) { const d = j * 0.5, w = Math.sin(t * 15 - j * 1.1 + id + sd) * 0.1 * j + sd * 0.1, nx = x - ux * d + uz * w, nz = z - uz * d - ux * w, ny = y + Math.cos(t * 11 - j + id) * 0.05 * j; rib.seg(nx, ny, nz, qx, qy, qz, 0.22 * (1 - j / 4.4), 0.22 * (1 - (j - 1) / 4.4), c[0], c[1], c[2], (1 - j / 4) * 0.9 * fade, (1 - (j - 1) / 4) * 0.9 * fade, 0.25); qx = nx; qy = ny; qz = nz; } }
      cards.put(C.FACE, x, y - 0.62 * s, z + 0.12, 1.05 * s, 1.34 * s, c[0] * 0.72, c[1] * 0.72, c[2] * 0.72, fade, 0.5 + 0.5 * Math.sin(t * 17 + id * 3), id % 13);
      gnd.put(G.GLOW, x, z, 0, 1.15, 1.15, 0, 0, c[0], c[1], c[2], 0.2 * fade);
      if (dt > 0 && R() < dt * (low ? 7 : 20)) parts.emit(x - ux * 0.3, y, z - uz * 0.3, rr(-0.5, 0.5), rr(0, 0.8), rr(-0.5, 0.5), rr(0.3, 0.6), 0.24, 0.5, CELL.SMOKE, c[0] * 0.2, c[1] * 0.22, c[2] * 0.15, 0.55, 0.2, -0.3, 1.5, rr(-2, 2));
    }

    // ── 咒圈：字一個個亮起來，外面一圈收到邊上就炸
    for (const b of g.brands || []) {
      const c = tint(HEX, b.mirror), k = clamp(b.t / (b.dur || 0.5)), r = b.r || 2.4, on = sm(0, 0.12, b.t), s = r * lerp(1.75, 1, k * k), pul = 1 + 0.25 * k * Math.sin(t * 40);
      gnd.put(G.HEX, b.x, b.z, 0, r, r, k * 1.3, 0.7 + k * 2.6, c[0] * pul, c[1] * pul, c[2] * pul, on, 0.047, 0, (b.id || 0) % 11, 1); gnd.put(G.RING, b.x, b.z, 0, s, s, 0, 0.045, c[0], c[1], c[2], on * (0.35 + k * 0.5), 0.048); gnd.put(G.GLOW, b.x, b.z, 0, r * 0.9, r * 0.9, 0, 0, c[0], c[1], c[2], k * k * 0.5 * X.fk());
      const n = low ? 3 : 6; for (let i = 0; i < n; i++) { const a = i * TAU / n + t * (0.8 + k * 3), q = r * lerp(1.1, 0.5, k), x = b.x + Math.cos(a) * q, z = b.z + Math.sin(a) * q; rib.seg(x, 0.05, z, x, 0.25 + k * 1.1, z, 0.05, 0.01, c[0], c[1], c[2], on, 0, 0.6); }
      if (dt > 0 && R() < dt * 24 * (low ? 0.4 : 1)) { const a = R() * TAU, T = 0.4; parts.emit(b.x + Math.cos(a) * r, 0.1, b.z + Math.sin(a) * r, -Math.cos(a) * r / T * 0.8, rr(0.2, 1), -Math.sin(a) * r / T * 0.8, T, 0.08, 0.02, CELL.GLOW, c[0] * 2, c[1] * 2, c[2] * 2, 1, 1, 0, 0); }
    }
    for (let i = booms.length - 1; i >= 0; i--) { // 往上噴：一根暗紫的柱，中間亮、外面是焰
      const o = booms[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { booms.splice(i, 1); continue; } const f = (1 - k) ** 1.4, rise = 1 - (1 - clamp(k * 3)) ** 3, mine = clear(px, pz, o.x, o.z) || Math.hypot(o.x - px, o.z - pz) < 1.4 ? 0.3 : 1, c = o.c;
      cards.put(C.PILLAR, o.x, 0, o.z, o.r * 1.9, 7 * rise, c[0] * 1.3, c[1], c[2], f * mine, 1, o.s % 7); cards.put(C.PILLAR, o.x, 0, o.z - 0.1, o.r * 0.6, 9 * rise, c[0] * 1.1, c[1] * 3 + 0.25, c[2] * 2, f * mine, 1, o.s % 5);
      const n = low || !o.big ? 5 : 10; for (let j = 0; j < n; j++) { const a = j * TAU / n + o.s, q = o.r * (0.72 + 0.12 * hash(j + o.s)), x = o.x + Math.cos(a) * q, z = o.z + Math.sin(a) * q; if (!clear(px, pz, x, z)) cards.put(C.FLAME, x, -0.05, z, 0.95, (1.9 + hash(j * 3 + o.s) * 1.7) * rise * (0.35 + 0.65 * f), c[0], c[1], c[2], f, 0.4, hash(j) * 9 + o.s); }
      gnd.put(G.HEX, o.x, o.z, 0, o.r * (1 + k * 0.2), o.r * (1 + k * 0.2), 2, 3, c[0] * 1.2, c[1] * 1.2, c[2] * 1.2, f * 0.8, 0.05, 0, 1, 1);
    }

    // ── 撲咬：落點先有爪印圈，空中拖著黑影與三道爪光
    const D = p.act === 'dash' ? p.dash : null;
    if (D?.kind === 'pounce') {
      const u = clamp(p.actT / (p.actDur || 0.4)), y = p.y || 0, tx = D.x1 ?? px, tz = D.z1 ?? pz, x0 = D.x0 ?? px, z0 = D.z0 ?? pz, L = Math.hypot(tx - x0, tz - z0) || 1, ux = (tx - x0) / L, uz = (tz - z0) / L;
      gnd.put(G.PAW, tx, tz, 0, 2.7 - u * 0.4, 2.7 - u * 0.4, u, 0, MAW[0] * 0.5, MAW[1] * 0.45, MAW[2] * 0.4, sm(0, 0.1, u), 0.05, 0, 0.4, 1);
      if (dt > 0) { smoke(px - ux * 0.3, y + 0.9, pz - uz * 0.3, 3, 1, undefined, 0.85, 0.7); if (R() < dt * 50) parts.emit(px, y + 0.8, pz, rr(-1, 1), rr(-1, 1), rr(-1, 1), 0.4, 0.1, 0.02, CELL.GLOW, 3.2, 0.7, 0.3, 1, 1, 0, 1); }
      const h = Math.max(1, y / Math.max(0.15, Math.sin(Math.max(0.05, u) * Math.PI))), arc = (v) => [lerp(x0, tx, v), 0.95 + Math.sin(v * Math.PI) * Math.min(h, 3), lerp(z0, tz, v)];
      for (const s of [-1, 0, 1]) { let q = arc(Math.max(0, u - 0.5)); for (let j = 1; j <= 6; j++) { const v = Math.max(0, u - 0.5) + Math.min(u, 0.5) * j / 6, n = arc(v), o = s * 0.26; rib.seg(q[0] + uz * o, q[1], q[2] - ux * o, n[0] + uz * o, n[1], n[2] - ux * o, 0.07 * (j - 1) / 6, 0.07 * j / 6, MAW[0], MAW[1] * 0.75, MAW[2] * 0.5, (j - 1) / 6, j / 6, 0.9); q = n; } }
    }
    for (let i = lands.length - 1; i >= 0; i--) { // 爪子抓下去的光：五道弧；屍犬是上下兩排牙
      const o = lands[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { lands.splice(i, 1); continue; } const f = 1 - k * k, ux = Math.sin(o.a), uz = Math.cos(o.a);
      if (o.jaw) { const sh = 1 - sm(0, 0.35, k), B = o.big || 1; for (const s of [-1, 1]) for (let j = -1; j < 2; j++) { const bx = o.x + uz * j * 0.24 * B, bz = o.z - ux * j * 0.24 * B + 0.3; rib.seg(bx, 0.62 * B + s * (0.5 + sh * 0.45) * B, bz, bx, 0.62 * B + s * (0.04 + sh * 0.4) * B, bz, 0.11 * B, 0.005, o.c[0], o.c[1], o.c[2], f * 1.3, f * 1.6, 1); } continue; }
      for (let j = -2; j < 3; j++) { const q = j * 0.34 * o.r * 0.5, w = o.r * (1 - Math.abs(j) * 0.13), ax = o.x + uz * q - ux * w * 0.9, az = o.z - ux * q - uz * w * 0.9, sweep = clamp(k * 3.2), bx = lerp(ax, o.x + uz * q * 1.3 + ux * w, sweep), bz = lerp(az, o.z - ux * q * 1.3 + uz * w, sweep); bow(ax, 0.25, az, bx, 0.12, bz, 0.5 * sweep, 0.12, o.c, f * 1.1, low ? 4 : 7); }
    }

    // ── 頂盾
    if (D?.kind === 'bulwark') { const hit = clamp(pushN * 0.25), ux = Math.sin(p.a), uz = Math.cos(p.a); bigShield(px, pz, p.a, 1, AEGIS, hit, p.whole?.includes('bulwark') ? 1.4 : 1); gnd.put(G.GLOW, px + ux, pz + uz, 0, 2.3, 2.3, 0, 0, AEGIS[0], AEGIS[1], AEGIS[2], 0.2);
      if (dt > 0) { for (const s of [-1, 1]) if (R() < dt * 70) parts.emit(px + ux * 0.9 + uz * s * 0.95, 0.1, pz + uz * 0.9 - ux * s * 0.95, -ux * rr(2, 6) + uz * s * rr(0, 2), rr(1, 4), -uz * rr(2, 6) - ux * s * rr(0, 2), rr(0.2, 0.5), 0.1, 0.02, CELL.SPARK, 4.2, 2.1, 0.6, 1, 1, 9, 1.2, 0, 0.12); if (R() < dt * 30) X.dust(px, pz, 0.5, 2, 1.5, [0.2, 0.18, 0.15], 0.4, 0.8); if (R() < dt * 26) for (const s of [-0.7, 0, 0.7]) X.decal(G.CUT, px + uz * s, pz - ux * s, { rot: p.a, sx: 0.09, sz: 0.5, c: AEGIS, dur: 1.6, ember: 1, a: 0.8 }); if (pushN && R() < dt * 30) X.sparks(px + ux * 1.3 + uz * rr(-0.9, 0.9), rr(0.5, 1.6), pz + uz * 1.3 - ux * rr(-0.9, 0.9), AEGIS, 4, 7, 0.1, 0.3, 9); }
    } else pushN = 0;
    for (let i = bashes.length - 1; i >= 0; i--) { const o = bashes[i]; o.t += dt; const k = o.t / o.dur; if (k >= 1) { bashes.splice(i, 1); continue; } const f = (1 - k) ** 1.5, s = 1.62 * (1 + k * 0.35 * o.s), d = 1 + k * 0.4; glass.put(o.x + Math.sin(o.a) * d, 1.22 + k * 0.2, o.z + Math.cos(o.a) * d, -0.1 - k * 0.3, o.a, 0, s * 1.22, s, s * 1.5, o.c[0] * f, o.c[1] * f, o.c[2] * f); }

    // ── 亡僕的兩種站法
    const row = [];
    for (const th of g.thralls || []) {
      if (!th.form || th.dead) continue; const x = ix(th), z = iz(th), a = th.a || 0, ux = Math.sin(a), uz = Math.cos(a), s = th.scale || 1, c = tint(th.form === 'hound' ? HOUND : RANK, th.mirror), vx = th.x - (th.px ?? th.x), vz = th.z - (th.pz ?? th.z), v = Math.hypot(vx, vz), out = th.act === 'spawn' ? clamp(th.actT / (th.actDur || 0.45)) : 1;
      if (th.form === 'hound') { // 眼睛兩點綠火，跑起來拖成兩道；背脊一排鬼火
        if (out < 0.5) continue; const hx = x + ux * 0.95 * s, hz = z + uz * 0.95 * s, hy = 0.6 * s, run = clamp(v * 60 / 5);
        for (const sd of [-1, 1]) { const ex = hx + uz * sd * 0.07, ez = hz - ux * sd * 0.07; parts.emit(ex, hy, ez, 0, 0, 0, 0.02 + dt, 0.13, 0.13, CELL.GLOW, c[0] * 3, c[1] * 2.4, c[2] * 2.4, 1, 1, 0, 0); if (run > 0.2) rib.seg(ex - ux * (0.5 + run * 1.2), hy - 0.04, ez - uz * (0.5 + run * 1.2), ex, hy, ez, 0.005, 0.035, c[0], c[1], c[2], 0, 0.8 * run, 0.5); }
        if (!low) for (let j = 0; j < 3; j++) { const d = 0.35 - j * 0.35; cards.put(C.FLAME, x + ux * d, 0.62 * s, z + uz * d, 0.34, 0.5 + 0.12 * Math.sin(t * 9 + j + th.id), c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 0.75, 0.3, (th.id * 1.7 + j) % 9); }
        const L = th.leap ? 1 : 0; if (L && run > 0.2) for (const sd of [-0.25, 0, 0.25]) rib.seg(x - ux * 2 + uz * sd, 0.6, z - uz * 2 - ux * sd, x + uz * sd, 0.8, z - ux * sd, 0.01, 0.07, c[0], c[1], c[2], 0, 0.55, 0.3);
        gnd.put(G.GLOW, x, z, 0, 1.2, 1.2, 0, 0, c[0], c[1], c[2], 0.16);
      } else {
        const mar = th.march > 0 ? 1 : 0, atk = th.act === 'attack' ? Math.sin(clamp(th.actT / (th.actDur || 0.4)) * Math.PI) * 0.25 : 0, d = 0.5 * s + atk, bob = Math.sin(t * 8 + th.id) * 0.02 * clamp(v * 30), sink = (1 - out) * 1.6; row.push({ x: x + ux * d, z: z + uz * d, a, ux, uz });
        shields.put(x + ux * d, 0.86 * s + bob - sink, z + uz * d, -0.12 - mar * 0.14, a, 0, s * 1.02, s, s, 3.4, 2.7, 1.7);
        gnd.put(G.RING, x + ux * d, z + uz * d, 0, 0.72 * s, 0.72 * s, 0, 0.09, c[0], c[1], c[2], 0.5 * out, 0.045);
        rib.seg(x + ux * (d + 0.15) - uz * 0.27, 0.62 * s, z + uz * (d + 0.15) + ux * 0.27, x + ux * (d + 0.15) + uz * 0.27, 0.62 * s, z + uz * (d + 0.15) - ux * 0.27, 0.03, 0.03, c[0], c[1], c[2], 0.8 * out, 0.8 * out, 0.4); rib.seg(x + ux * (d + 0.15), 0.5 * s, z + uz * (d + 0.15), x + ux * (d + 0.15), 1.5 * s, z + uz * (d + 0.15), 0.03, 0.03, c[0], c[1], c[2], 0.8 * out, 0.8 * out, 0.4);
        if (mar) { for (const sd of [-0.45, 0.45]) rib.seg(x - ux * 1.6 + uz * sd, 0.5, z - uz * 1.6 - ux * sd, x + uz * sd, 0.5, z - ux * sd, 0.02, 0.13, c[0], c[1], c[2], 0, 1.1, 0.4); if (dt > 0 && R() < dt * 16) X.sparks(x + ux * 0.8, 0.15, z + uz * 0.8, [1.6, 1.3, 0.6], 2, 5, 0.08, 0.25, 9); if (dt > 0 && R() < dt * 9) X.dust(x, z, 0.3, 2, 2); }
      }
    }
    // 一排盾之間牽著綠線：看得出哪裡擋得住、哪裡是缺口
    for (const R0 of ranks(row)) if (R0.length > 1) { const q = R0[0]; R0.sort((a, b) => (a.x - b.x) * q.uz - (a.z - b.z) * q.ux); for (let i = 1; i < R0.length; i++) { const A = R0[i - 1], B = R0[i]; if (Math.hypot(A.x - B.x, A.z - B.z) > 2.6) continue; const k = 0.5 + 0.2 * Math.sin(t * 5 + i); for (const y of [0.35, 1.45]) rib.seg(A.x, y, A.z, B.x, y, B.z, 0.035, 0.035, RANK[0], RANK[1], RANK[2], k, k, 0.5); gnd.put(G.CUT, (A.x + B.x) / 2, (A.z + B.z) / 2, Math.atan2(B.x - A.x, B.z - A.z), 0.16, Math.hypot(A.x - B.x, A.z - B.z) / 2, 0, 0, RANK[0], RANK[1], RANK[2], 0.6, 0.044, 0, i, 0.7); } }
    for (let i = letters.length - 1; i >= 0; i--) { const o = letters[i]; o.t += dt; if (o.t >= o.dur) { letters.splice(i, 1); continue; } if (o.face && o.t > 0) { const k = o.t / o.dur, s = o.s * (1 + k * 0.9); cards.put(C.FACE, o.x, o.y - 0.2 * s + k * 0.5, o.z + 0.1, s * 0.9, s * 1.15, o.c[0] * 1.3, o.c[1] * 1.3, o.c[2] * 1.3, (1 - k) ** 1.4, 1, o.sd); } }
    shields.end(); glass.end(); slabs.end();
  }
  /** 刻著字的部分借用字批次：名牌上的名、撕下來的名、咒圈炸出來的字 */
  function glyphs(g, gl) {
    for (const o of g.plates || []) { const k = o.ready ? 1 : 0, y = (plate?.y ?? 1.2) + 0.02, c = k ? PLATE : [0.5, 0.48, 0.52], s = (k ? 1.02 : 0.8) * sm(0.1, 0.5, o.t); gl.up.put(o.x + Math.sin(time.value * 0.8 + o.id) * 0.03, y, o.z + 0.16, s, CH[o.kind] ?? CH.name1, c[0], c[1], c[2], 1, 1, 0, 0.5); }
    for (const o of tears) if (o.cx != null) { const b = 1 + (1 - o.k) * 0.5; gl.up.put(o.cx + rr(-0.03, 0.03), o.cy, o.cz + 0.1, 1.05 + Math.sin(o.k * Math.PI) * 0.75, CH[o.kind] ?? CH.name1, lerp(PLATE[0], o.c[0], o.k) * b, lerp(PLATE[1], o.c[1], o.k) * b, lerp(PLATE[2], o.c[2], o.k) * b, 1, 1, Math.sin(o.k * 16) * 0.12, 0.7); }
    for (const o of letters) if (!o.face && o.t > 0) { const k = o.t / o.dur; gl.up.put(o.x, o.y + o.vy * o.t - 2 * o.t * o.t, o.z, o.s, o.ch, o.c[0] * 1.2, o.c[1] * 1.2, o.c[2] * 1.2, 1 - k * k, 1, o.rot + k * o.rot * 2, 0.55); }
  }
  return { event, update, glyphs, clear() { booms.length = lands.length = letters.length = bashes.length = tears.length = 0; plate = null; pushN = 0; for (const k in few) few[k] = 0; } };
}
/** 名 id → 傷害來源（hit 的 source） */
export const HIT_OF = { volley: 'volley', brand: 'brand', pounce: 'pounce', hounds: 'hound', bulwark: 'bulwark', phalanx: 'phalanx' };
