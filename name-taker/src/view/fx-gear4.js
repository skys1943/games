// 第四批八件裝備與十四種共鳴（docs/gear4.md）：回雷、裂痕、墜棺、守靈圈、撞飛、骨刺、碑帳。
// 多出來的實體只有四種：棺身、棺蓋、木片（釘子也用它）、骨刺；其餘全部畫進現有批次。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, chamfer, M } from './stage-build.js';
import { G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';
import { pool } from './fx-props.js';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const MOLTEN = [2.4, 1.0, 0.24], BONE = [1.5, 1.3, 0.92], SHADE = [0.62, 0.4, 1.7], PALE = [0.6, 1.1, 1.7], SOUL2 = [0.35, 1.5, 0.6], ICE = [0.5, 0.95, 1.5], DEBT = [2.2, 1.12, 0.3], SHOVE = [1.5, 1.25, 0.85], ASH = [0.1, 0.085, 0.08], DUSTY = [0.25, 0.225, 0.19];
// 正字五筆：碑記了幾筆，看字就數得出來
const ZHENG = [[-0.42, 0.5, 0.42, 0.5], [0, 0.5, 0, -0.5], [0, 0.04, 0.36, 0.04], [-0.28, 0.1, -0.28, -0.5], [-0.5, -0.5, 0.5, -0.5]];

const OUT = [[-0.34, 0], [0.34, 0], [0.62, 1.86], [0.37, 2.62], [-0.37, 2.62], [-0.62, 1.86]];
const flag = (g, v) => { g.setAttribute('aIron', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
const shape = (k, d) => new THREE.Shape(OUT.map(([x, y]) => new THREE.Vector2(x * k, 1.3 + (y - 1.3) * d)));
const plate = (s, d, bev = 0.03) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, curveSegments: 1 });
const at = (y) => { for (let i = 1; i < 3; i++) { const [x0, y0] = OUT[i], [x1, y1] = OUT[i + 1]; if (y <= y1) return lerp(x0, x1, (y - y0) / (y1 - y0)); } return 0.37; }; // 這個高度的半寬
const wood = (g, o) => flag(bake(g, 'wood', { uv: 1.1, ...o }), 0), iron = (g, o) => flag(bake(g, 'iron', { uv: 1.2, ...o }), 1);
/** 六角棺：挖空的棺身，三道鐵箍，四角釘滿釘 */
function bodyGeo() {
  const wall = shape(1, 1); wall.holes.push(new THREE.Path(OUT.map(([x, y]) => new THREE.Vector2(x * 0.84, 1.3 + (y - 1.3) * 0.94))));
  const P = [wood(plate(wall, 0.5), { m: M(0, 0, -0.3), tint: 1.5, jitter: 0.012 }), wood(plate(shape(1, 1), 0.06), { m: M(0, 0, -0.38), tint: 1.05 })];
  for (const y of [0.42, 1.24, 2.1]) for (const s of [-1, 1]) P.push(iron(chamfer(0.05, 0.15, 0.66, 0.015), { m: M(s * (at(y) + 0.045), y, -0.06, 0, 0, s * -0.12), tint: 1.5 }));
  for (const y of [0.42, 1.24, 2.1]) P.push(iron(chamfer(at(y) * 2 + 0.12, 0.15, 0.05, 0.015), { m: M(0, y, -0.43), tint: 1.5 }));
  return mergeGeometries(P);
}
/** 棺蓋：三片直板、兩道鐵箍、正中一根大釘 */
function lidGeo() {
  const P = [wood(plate(shape(1.06, 1.03), 0.07), { m: M(0, -1.3, 0), tint: 1.7, jitter: 0.012 })];
  for (const s of [-1, 0, 1]) P.push(wood(chamfer(0.3, 2.3 - Math.abs(s) * 0.55, 0.05, 0.02), { m: M(s * 0.32, Math.abs(s) * 0.1, 0.115), tint: 1.9 - Math.abs(s) * 0.35, seed: s + 5 }));
  for (const y of [-0.62, 0.55]) { const w = at(y + 1.3); P.push(iron(chamfer(w * 2 + 0.16, 0.17, 0.07, 0.02), { m: M(0, y, 0.15), tint: 1.7 })); for (const s of [-0.85, -0.4, 0.4, 0.85]) P.push(iron(new THREE.ConeGeometry(0.055, 0.07, 6), { m: M(s * w, y, 0.2, 0, Math.PI / 2), tint: 2.4 })); }
  P.push(iron(chamfer(0.15, 1.5, 0.06, 0.02), { m: M(0, 0.02, 0.16), tint: 1.7 }), iron(new THREE.OctahedronGeometry(0.14), { m: M(0, 0.55, 0.22), tint: 2.2 }));
  return mergeGeometries(P);
}
const plankGeo = () => wood(chamfer(0.16, 1, 0.06, 0.02), { tint: 1.7, jitter: 0.05 });
/** 骨刺：三節，越上面越細，微微往外彎 */
function spikeGeo() {
  const P = []; let x = 0, y = 0; for (const [r0, r1, h, a] of [[0.12, 0.085, 0.42, 0.06], [0.1, 0.055, 0.36, 0.2], [0.06, 0.004, 0.38, 0.38]]) { P.push(bake(new THREE.CylinderGeometry(r1, r0, h, 5), 'bone', { m: M(x + Math.sin(a) * h / 2, y + Math.cos(a) * h / 2, 0, 0, 0, -a), uv: 14, tint: 3.4 })); x += Math.sin(a) * h * 0.94; y += Math.cos(a) * h * 0.94; }
  return mergeGeometries(P);
}

export function createGear4Fx(X) {
  const { scene, stage, time, parts, gnd, cards, rib, zag } = X, { BOLT, FIRE, GREEN } = X;
  // 棺材：同一種木頭與鐵，多一層「燒紅」：木頭的裂縫透光，鐵件整片紅
  const src = stage.mats.wood, mat = src.clone();
  mat.onBeforeCompile = (s) => {
    src.onBeforeCompile(s); s.uniforms.uVeil = { value: 1 }; s.uniforms.uTint = { value: new THREE.Color(0xb59c86) }; s.uniforms.uGain = { value: 1.25 }; s.uniforms.uSat = { value: 0.8 };
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aIron; attribute vec2 aHot; varying vec2 vHot; varying float vFe; varying vec3 vL;\nvoid main() { vHot = aHot; vFe = max(aIron, aHot.y); vL = position;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vHot; varying float vFe; varying vec3 vL;\nvoid main() {')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5, vFe);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec2 q = vec2(vL.x * 0.9 + vL.z * 0.7, vL.y * 0.32); float a1 = texture2D(uGrime, q * 0.9 + 0.13).g, a2 = texture2D(uGrime, q * 2.7 + 0.4).g, h = vHot.x, n = a1 + (a2 - 0.33) * 0.5;
  float gap = smoothstep(0.075, 0.02, abs(fract(vL.x * 3.1 + 0.5) - 0.5) + (a2 - 0.33) * 0.12), cr = max(gap * smoothstep(0.16, 0.42, a1) * 1.1, smoothstep(0.012, 0.0, abs(a2 - 0.33)) * smoothstep(0.3, 0.42, a1)), flow = 0.7 + 0.5 * sin(uTime * 7.0 + vL.y * 5.0 + vL.x * 9.0), low = smoothstep(1.7, -0.4, vL.y);
  diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.6, min(h, 1.0)), vec3(0.11, 0.10, 0.10) * (0.5 + 1.6 * a2), vFe);
  vec3 em = mix(vec3(2.6, 0.62, 0.09) * (cr * (0.55 + 0.7 * low) + 0.05 * low), vec3(2.5, 0.42, 0.05) * (0.2 + 0.6 * smoothstep(0.2, 0.5, a2)), vFe);
  totalEmissiveRadiance += em * h * flow; }`);
  };
  mat.customProgramCacheKey = () => src.customProgramCacheKey() + 'coffin'; mat.envMap = scene.environment; mat.envMapIntensity = 0.5; mat.side = THREE.DoubleSide;
  mat.defines = { ...src.defines, VEIL: 1 }; if (!X.low()) { mat.alphaToCoverage = true; mat.defines.VEIL_MS = 1; }
  const hotPool = (geo, max, opt) => { // 每個實例多帶：多燙、是不是鐵
    const h = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aHot', h); const P = pool(scene, geo, mat, max, opt);
    return { begin: P.begin, end() { P.end(); h.needsUpdate = true; }, put(x, y, z, rx, ry, rz, sx, sy, sz, hot, fe = 0) { const i = P.mesh.count; if (i >= max) return; h.setXY(i, hot, fe); P.put(x, y, z, rx, ry, rz, sx, sy, sz); } };
  };
  const bodies = hotPool(bodyGeo(), 8), lids = hotPool(lidGeo(), 8), planks = hotPool(plankGeo(), 72, { cast: false }), spikes = pool(scene, spikeGeo(), stage.mats.bone, 120, { cast: false });
  const wrecks = [], chips = [], bursts = [], shoves = [], marks = [], ownSeam = new Map(), lastBlast = { t: 9, x: 0, z: 0 }; let zaps = 0, recoilN = 0, boneN = 0, clock = 0, echoLine = null;
  const BIG = 1.42, SIT = 1.15; // 棺多大；插在落點前面一點，中段才落在正中央
  const has = (g, id) => !!g.player.combos?.includes(id), foe = (g, id) => g.enemies.find((e) => e.id === id);
  // 主角身前不立高的東西
  const clear = (g, x, z) => { const p = g.player; return Math.abs(x - p.x) < 1 && z - p.z > -0.6 && z - p.z < 2.4; };
  const chip = (x, y, z, n, v, fe, up = 1) => { for (let i = Math.ceil(n * (X.low() ? 0.4 : 1)); i > 0; i--) { const a = R() * TAU, u = rr(0.35, 1) * v; chips.push({ x: x + Math.sin(a) * 0.3, y: y + rr(0, 1), z: z + Math.cos(a) * 0.3, vx: Math.sin(a) * u, vy: rr(3, 8) * up, vz: Math.cos(a) * u, rx: R() * 6, ry: R() * 6, rz: R() * 6, w: rr(-15, 15), l: fe ? rr(0.22, 0.34) : rr(0.35, 0.95), k: fe ? 0.45 : rr(0.7, 1.3), fe, t: 0, dur: rr(1.1, 1.9) }); } if (chips.length > 72) chips.splice(0, chips.length - 72); };
  const flames = (g, x, z, r, n, h0, h1, c = FIRE, dur = 0.6) => { const o = R() * TAU; for (let i = 0; i < n; i++) { const a = o + i * TAU / n, fx = x + Math.cos(a) * r, fz = z + Math.sin(a) * r * 0.9; if (!clear(g, fx, fz)) X.card(C.FLAME, fx, 0, fz, { w: rr(0.9, 1.4), h: rr(h0, h1), c, dur: dur * rr(0.7, 1.3), grow: 0.4, a: 0.85 }); } };
  const tally = (x, y, z, n, s, k, c = DEBT) => { const g5 = Math.ceil(n / 5); for (let i = 0; i < n; i++) { const [a, b, q, d] = ZHENG[i % 5], ox = x + (Math.floor(i / 5) - (g5 - 1) / 2) * s * 1.35; rib.seg(ox + a * s, y + b * s, z, ox + q * s, y + d * s, z, 0.06 * s + 0.02, 0.045 * s + 0.02, c[0], c[1], c[2], k, k, 0.8); } };

  function event(e, g) {
    const { x, z } = e, p = g.player;
    switch (e.type) {
      // ── 回燈索 ──
      case 'recoil': {
        const few = ++recoilN < 3, dx = e.x1 - e.x0, dz = e.z1 - e.z0, L = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz);
        for (const [w, k] of few ? [[0.26, 1.2], [0.12, 1]] : [[0.13, 0.8]]) X.bolts.push({ pts: [{ x: e.x0, y: 1.1, z: e.z0 }, { x: e.x1, y: 1.15, z: e.z1 }], t: 0, dur: few ? 0.34 : 0.24, w, s: R() * 99, sky: false, c: PALE, k });
        X.decal(G.CUT, e.x0 + dx / 2, e.z0 + dz / 2, { rot: a, sx: few ? 0.5 : 0.3, sz: L / 2, c: BOLT, dur: 1.3, ember: 1 });
        for (let i = 0; i < (few ? 4 : 2); i++) { const s = (i - 1.5) * 0.28; X.fly.push({ set: 'streak', x: e.x0 + dz / L * s, y: 0.5 + i * 0.35, z: e.z0 - dx / L * s, x2: e.x1, z2: e.z1, c: PALE, s: 0.14, t: 0, dur: 0.3 }); }
        X.flare(e.x0, 1.1, e.z0, BOLT, 1.3, 0.12);
        if (few) { X.decal(G.RING, e.x1, e.z1, { sx: 1.9, c: PALE, dur: 0.3, p: 0.26, grow: 1 }); X.sparks(e.x1, 1.1, e.z1, BOLT, 12, 6, 0.09, 0.3, 6, dx / L * 0.6, dz / L * 0.6); X.light(e.x0 + dx * 0.6, 1.7, e.z0 + dz * 0.6, BOLT, 60, 0.3, 13); }
        break;
      }
      // ── 縫裂刀 ──
      case 'echoDash': echoLine = { ...e, t: clock }; break;
      case 'seamCut': {
        const dx = e.x1 - e.x0, dz = e.z1 - e.z0, L = Math.hypot(dx, dz) || 1; X.decal(G.LINE, e.x0 + dx / 2, e.z0 + dz / 2, { rot: Math.atan2(dx, dz), sx: 0.5, sz: L / 2, c: MOLTEN, dur: 0.22, a: 0.5 });
        for (let i = X.n_(16); i > 0; i--) { const u = R(); parts.emit(e.x0 + dx * u, 0.06, e.z0 + dz * u, rr(-1, 1), rr(1.6, 4), rr(-1, 1), rr(0.3, 0.6), 0.08, 0.02, CELL.SPARK, 5, 1.9, 0.4, 1, 1, 9, 1, 0, 0.12); } break;
      }
      case 'seamBoom': { // 沿兩道縫一起爆：四個方向各噴一排火，交點最高
        const r = e.r || 2.6; X.decal(G.CRACK, x, z, { sx: r * 0.9, c: MOLTEN, dur: 2.6, p: 9, ember: 1, a: 0.7 }); X.decal(G.RING, x, z, { sx: r * 1.15, c: FIRE, dur: 0.3, p: 0.14, grow: 1, a: 0.8 }); X.sparks(x, 0.4, z, MOLTEN, 24, 9, 0.12, 0.6, 12); X.dust(x, z, 1, 8, 4);
        for (const a of [e.a || 0, e.b ?? (e.a || 0) + 1.57]) for (const s of [-1, 1]) {
          const ux = Math.sin(a) * s, uz = Math.cos(a) * s; X.decal(G.CUT, x + ux * r * 0.62, z + uz * r * 0.62, { rot: a, sx: 0.5, sz: r * 0.66, c: FIRE, dur: 2.4, ember: 1 });
          for (let i = 1; i < 5; i++) { const d = r * i * 0.27, fx = x + ux * d, fz = z + uz * d; if (!clear(g, fx, fz)) X.card(C.FLAME, fx, 0, fz, { w: 1.1 - i * 0.1, h: 2.9 - i * 0.48, c: FIRE, dur: 0.34 + i * 0.05, grow: 0.3, a: 0.9, t: -i * 0.022 }); }
          for (const y of [0.12, 0.5]) X.fly.push({ set: 'streak', x, y, z, x2: x + ux * r * 1.5, z2: z + uz * r * 1.5, c: MOLTEN, s: 0.15, t: 0, dur: 0.3 });
          X.sparks(x, 0.4, z, MOLTEN, 9, 9, 0.12, 0.5, 10, ux * 0.9, uz * 0.9);
        }
        X.debris('stone', x, 0.15, z, 10, 7, 0.24, 1.2, 1.6); X.light(x, 1.7, z, FIRE, 90, 0.45, 14);
        if (has(g, 'boots+seam')) flames(g, x, z, 1.5, 8, 1.1, 1.8, FIRE, 1);
        break;
      }
      // ── 墜棺 ──
      case 'coffinDrop': X.decal(G.RUNE, x, z, { sx: (e.r || 2.2) * 1.05, c: FIRE, dur: Math.max(0.4, e.dur || 0.6), y: 0.05 }); break;
      case 'coffinSlam': {
        const r = e.r || 2.2, near = Math.hypot(x - p.x, z - p.z) < 1.5, o = R() * TAU, s = R() < 0.5 ? -1 : 1;
        wrecks.push({ x, z, t: 0, dur: near ? 0.8 : 1.75, big: near ? BIG * 0.72 : BIG, /* 砸在自己身邊：小一點、快點沉，不擋主角 */ ry: s * rr(0.18, 0.34), rz: -s * rr(0.1, 0.2), rx: rr(-0.92, -0.8), n: R() * 9, near, lid: { x: x + s * 0.3, y: 1.9, z: z + 0.5, vx: s * rr(3.6, 5), vy: rr(7.5, 9), vz: rr(0.8, 2), rx: -0.3, ry: 0, rz: 0, wx: rr(6, 9), wy: s * rr(3, 5), wz: s * rr(-4, -2), down: 0 } }); if (wrecks.length > 8) wrecks.shift();
        X.decal(G.SCORCH, x, z, { sx: r * 1.25, c: FIRE, p: 0.5, dur: 4.5 }); X.decal(G.CRACK, x, z, { sx: r * 1.5, c: FIRE, dur: 4, p: 14, ember: 1, a: 0.9 }); X.decal(G.GLOW, x, z, { sx: r * 1.8, c: FIRE, dur: 0.16, a: 0.4 });
        for (let i = 0; i < 5; i++) { const a = o + i * TAU / 5 + rr(-0.25, 0.25), d = r * rr(0.85, 1.1); X.decal(G.CUT, x + Math.sin(a) * d, z + Math.cos(a) * d, { rot: a, sx: rr(0.24, 0.36), sz: d * 0.6, c: FIRE, a: 0.8, dur: 3.4, ember: 1 }); }
        X.wave(x, z, 0.5, r * 1.5, 0.36, FIRE, 1.6, 0.85); X.decal(G.RING, x, z, { sx: r * 1.7, c: FIRE, dur: 0.36, p: 0.22, grow: 1 });
        chip(x, 0.6, z, 22, 7, 0); chip(x, 0.9, z, 16, 9, 1, 1.15);
        for (let i = 0; i < 8; i++) { const a = (i < 4 ? -1 : 1) * (1.15 + (i % 4) * 0.42), fx = x + Math.sin(a) * r * 1.05, fz = z + Math.cos(a) * r; if (!clear(g, fx, fz)) X.card(C.FLAME, fx, 0, fz, { w: rr(0.9, 1.3), h: rr(1, 1.8), c: FIRE, dur: rr(0.4, 0.7), grow: 0.4, a: 0.75 }); } /* 火只圍在兩側與後面，棺身看得清楚 */
        for (let i = X.n_(30); i > 0; i--) { const a = R() * TAU, v = rr(4, 9); parts.emit(x + Math.cos(a) * 0.7, 0.25, z + Math.sin(a) * 0.7, Math.cos(a) * v, rr(0.3, 2), Math.sin(a) * v, rr(0.7, 1.3), rr(0.5, 0.8), rr(1.5, 2.6), CELL.SMOKE, ...ASH, 0.6, 0, -0.15, 3, rr(-0.8, 0.8)); }
        X.sparks(x, 0.7, z, FIRE, 46, 12, 0.14, 0.85, 12); if (!X.low()) X.debris('stone', x, 0.1, z, 14, 7.5, 0.28, 1.1, 2); /* 低畫質少一次繪製 */ X.light(x, 1.8, z, FIRE, 130, 0.6, 17);
        if (has(g, 'coffin+mask')) { X.decal(G.GRAVE, x, z + 0.9, { sx: 1.2, c: GREEN, dur: 1.1, lin: 1, y: 0.045 }); for (let i = 0; i < 4; i++) X.card(C.WISP, x + rr(-0.5, 0.5), 0.2, z + 0.5, { w: 1.2, h: rr(1.8, 2.8), c: [0.1, 0.6, 0.22], hot: 0.4, a: 0.85, dur: rr(0.7, 1.1), grow: 0.4 }); X.light(x, 1, z + 1, GREEN, 40, 0.9, 8); }
        break;
      }
      // ── 守靈圈 ──
      case 'vigilBlock': { const th = (g.thralls || []).find((q) => q.id === e.id), bx = x ?? th?.x, bz = z ?? th?.z; if (!Number.isFinite(bx)) break; const a = Math.atan2(bx - p.x, bz - p.z); X.flare(bx, 1.2, bz, SOUL2, 1.4, 0.12); X.decal(G.SLASH, bx, bz, { rot: a, sx: 1.25, c: SOUL2, dur: 0.24, p: 2.4, y: 1, lin: 1 }); X.sparks(bx, 1.2, bz, SOUL2, 12, 7, 0.09, 0.35, 8, Math.sin(a) * 0.8, Math.cos(a) * 0.8); X.decal(G.RING, bx, bz, { sx: 1.2, c: SOUL2, dur: 0.26, p: 0.28, grow: 1 }); break; }
      case 'vigilBite': { const f = foe(g, e.id), bx = f?.x ?? x, bz = f?.z ?? z; if (Number.isFinite(bx)) { X.sparks(bx, 1, bz, GREEN, 3, 4, 0.08, 0.25, 8); parts.emit(bx, 1, bz, 0, 0, 0, 0.14, 0.5, 0.7, CELL.GLOW, 0.3, 1.5, 0.5, 0.5, 1, 0, 0); } break; }
      case 'bolt': if (e.source === 'rod') zaps++; break;
      case 'chant': if (has(g, 'choir+vigil')) X.decal(G.RING, p.x, p.z, { sx: 4.2, c: SOUL2, dur: 0.42, p: 0.12, grow: 1 }); break;
      // ── 撞棺肩 ──
      case 'ram': {
        const f = foe(g, e.id), bx = f?.x ?? x, bz = f?.z ?? z, a = e.a ?? p.a, ux = Math.sin(a), uz = Math.cos(a), cold = has(g, 'frost+ram'), c = cold ? ICE : SHOVE, n = shoves.filter((s) => s.t < 0.12).length;
        shoves.push({ id: e.id, t: 0, dur: 0.55, c, hx: bx, hz: bz }); if (shoves.length > 14) shoves.shift();
        if (n < 2) { X.decal(G.SLASH, bx - ux * 0.4, bz - uz * 0.4, { rot: a, sx: 1.5, c, dur: 0.24, p: 2.2, y: 0.9, lin: 1 }); if (!n) X.decal(G.RING, bx, bz, { sx: 1.5, c, dur: 0.24, p: 0.14, grow: 1, a: 0.7 }); X.flare(bx, 1, bz, c, 1.3, 0.1); X.light(bx, 1.4, bz, c, 24, 0.2, 7); }
        X.dust(bx, bz, 0.3, 5, 3, DUSTY, 0.5, 0.8); X.sparks(bx, 0.9, bz, c, n < 3 ? 12 : 5, 9, 0.1, 0.32, 9, ux * 0.9, uz * 0.9); break;
      }
      case 'ramHit': { // 兩具身體撞在一起：十字火星加一圈骨屑
        const f = foe(g, e.id), bx = f?.x ?? x, bz = f?.z ?? z, k = has(g, 'hook+ram') ? 1.4 : 1, c = has(g, 'frost+ram') ? ICE : SHOVE; if (!Number.isFinite(bx)) break;
        X.flare(bx, 1, bz, c, 1.7 * k, 0.13); X.decal(G.RING, bx, bz, { sx: 1.3 * k, c, dur: 0.24, p: 0.14, grow: 1, a: 0.7 }); X.sparks(bx, 1, bz, c, 14 * k, 8, 0.11, 0.4); X.debris('bone', bx, 0.9, bz, 3, 5, 0.13, 1, 1.1); X.dust(bx, bz, 0.3, 4, 3, DUSTY, 0.5, 0.8); break;
      }
      // ── 踏骨靴 ──
      case 'blast': lastBlast.t = 0; lastBlast.x = x; lastBlast.z = z; break;
      case 'boneBurst': {
        const r = e.r || 2.4, full = ++boneN < 4; bursts.push({ x, z, r, t: 0, dur: full ? 0.62 : 0.46, n: full ? 15 : 7, s: R() * 99, full }); if (bursts.length > 16) bursts.shift();
        if (full) X.decal(G.CRACK, x, z, { sx: r * 0.8, c: BONE.map((v) => v * 0.3), dur: 1.2, p: 12, ember: 1, a: 0.8 }); if (full) X.decal(G.RING, x, z, { sx: r * 1.12, c: BONE, dur: 0.24, p: 0.1, grow: 1, a: 0.6 });
        X.debris('bone', x, 0.4, z, full ? 6 : 2, 6, 0.14, 1.1, 1.1); X.sparks(x, 0.4, z, BONE, full ? 10 : 4, 7, 0.09, 0.3); if (full) X.dust(x, z, 0.6, 7, 4, [0.3, 0.28, 0.24], 0.45, 0.8);
        if (has(g, 'grave+mask') && lastBlast.t < 0.35) X.fly.push({ set: 'streak', x: lastBlast.x, y: 0.5, z: lastBlast.z, x2: x, z2: z, c: GREEN, s: 0.22, t: 0, dur: 0.28 });
        if (has(g, 'coal+grave')) for (let i = 0; i < 3; i++) X.card(C.FLAME, x + rr(-0.5, 0.5), 0, z + rr(-0.4, 0.4), { w: 0.6, h: 1, c: FIRE, dur: 0.45, a: 0.7 });
        break;
      }
      // ── 骨牌座、記恨碑 ──
      case 'steleRise': if (e.link > 1) { const o = marks.last; if (o) for (let i = 0; i < 3; i++) X.fly.push({ set: 'streak', x: o.x, y: 0.15 + i * 0.3, z: o.z, x2: x, z2: z, c: DEBT, s: 0.2, t: -i * 0.03, dur: 0.34 }); flames(g, x, z, 1.5, 4 + e.link * 2, 0.5, 0.9, MOLTEN, 0.3); } if (!e.hostile) marks.last = { x, z }; break;
      case 'debtMark': { const s = (g.steles || []).find((q) => q.id === e.id) || e; marks.push({ id: e.id, x: s.x, z: s.z, t: 0, dur: 0.4 }); if (marks.length > 8) marks.shift(); X.sparks(s.x, 2.6, s.z + 0.3, DEBT, 7, 3, 0.08, 0.4, 2); break; }
      case 'debtFire': {
        const a = e.a ?? 0, n = e.n || 2; X.decal(G.SLASH, x, z, { rot: a, sx: 2.6, c: DEBT, dur: 0.34, p: 1.9, y: 0.9, lin: 1 }); X.decal(G.RUNE, x, z, { sx: 1.7, c: DEBT, dur: 0.5, y: 0.05 }); X.flare(x, 1.1, z, DEBT, 2 + n * 0.08, 0.15); X.sparks(x, 1, z, DEBT, 12 + n * 2, 10, 0.11, 0.4, 7, Math.sin(a) * 0.9, Math.cos(a) * 0.9); X.light(x, 1.7, z, DEBT, 40 + n * 5, 0.35, 11); break;
      }
      case 'debtHit': X.flare(x, 1.1, z, DEBT, 1, 0.1); X.sparks(x, 1.1, z, DEBT, 7, 6, 0.09, 0.3, 8); break;
      default:
    }
  }

  function update(g, dt, alpha, opt, px, pz) {
    const t = time.value, frame = Math.floor(t / 0.045), low = X.low(), ix = (o) => lerp(o.px ?? o.x, o.x, alpha), iz = (o) => lerp(o.pz ?? o.z, o.z, alpha);
    clock += dt; lastBlast.t += dt; recoilN = Math.max(0, recoilN - dt * 14); boneN = Math.max(0, boneN - dt * 12);
    bodies.begin(); lids.begin(); planks.begin(); spikes.begin();
    if (opt.menu) { bodies.end(); lids.end(); planks.end(); spikes.end(); return; }
    // 整圈放雷：同一格有雷從亡僕身上跳出來，把圈連起來
    const ring = (g.thralls || []).filter((q) => q.orbit && q.act !== 'spawn');
    if (zaps && ring.length > 1 && has(g, 'rod+vigil')) { const L = [...ring].sort((a, b) => Math.atan2(a.z - pz, a.x - px) - Math.atan2(b.z - pz, b.x - px)); X.bolts.push({ pts: [...L, L[0]].map((q) => ({ x: q.x, y: 1.3, z: q.z })), t: 0, dur: 0.34, w: 0.15, s: R() * 99, sky: false, c: BOLT, k: 1 }); X.decal(G.RING, px, pz, { sx: 3.1, c: BOLT, dur: 0.36, p: 0.14, grow: 1 }); } zaps = 0;

    // 等回程：節點上纏著電，一條細線指著你現在站的地方
    for (const o of g.recoils || []) { const k = clamp(o.t / (o.dur || 0.12)), x = o.x0, z = o.z0; parts.emit(x, 1.1, z, 0, 0, 0, 0.02 + dt, 0.5 + k * 0.5, 0.5 + k * 0.5, CELL.GLOW, 0.8, 1.8, 2.8, 0.6, 1, 0, 0); zag(x, 1.1, z, px, 1.15, pz, 0.045, PALE, 0.5 + k * 0.5, frame * 3 + o.id, 0.18); }

    // 地上的裂痕：黑縫裡是熔金，縫口掛著斷線，快消失時一明一滅
    for (const s of g.seams || []) {
      if (!ownSeam.has(s.id)) { ownSeam.set(s.id, !!(echoLine && clock - echoLine.t < 0.1 && Math.hypot((echoLine.x0 + echoLine.x1 - s.x0 - s.x1) / 2, (echoLine.z0 + echoLine.z1 - s.z0 - s.z1) / 2) < 0.9)); if (ownSeam.size > 24) for (const k of ownSeam.keys()) if (!g.seams.some((q) => q.id === k)) ownSeam.delete(k); }
      const c = ownSeam.get(s.id) ? SHADE : MOLTEN, dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz); if (L < 0.1) continue;
      const a = Math.atan2(dx, dz), left = s.dur - s.t, k = sm(0, 0.16, s.t) * sm(0, 0.35, left) * (left < 1.3 ? 0.62 + 0.38 * Math.sin(left * 15) : 1), mx = s.x0 + dx / 2, mz = s.z0 + dz / 2, hot = 0.75 + 0.9 * Math.exp(-s.t * 3), sd = s.id % 9;
      gnd.put(G.CUT, mx, mz, a, 0.62, L * 0.53, 0, 0, c[0] * 0.34, c[1] * 0.3, c[2] * 0.3, k, 0.036, 0, sd, 1); gnd.put(G.CUT, mx, mz, a, 0.25, L * 0.5, 0, 0, c[0], c[1], c[2], k, 0.04, 0, sd, hot * (0.9 + 0.14 * Math.sin(t * 5 + sd)));
      const n = Math.min(8, Math.floor(L / 0.85)); for (let i = 0; i < n; i++) { const u = (i + 0.5 + (hash(sd + i) - 0.5) * 0.4) / n, w = (hash(sd * 3 + i) - 0.5) * 0.7; gnd.put(G.CUT, s.x0 + dx * u, s.z0 + dz * u, a + Math.PI / 2 + w, 0.12, 0.42, 0, 0, c[0] * 0.5, c[1] * 0.4, c[2] * 0.4, k * 0.9, 0.042, 0, i, 1); } // 像縫線被扯斷的短口
      if (dt > 0 && R() < dt * (low ? 6 : 16)) { const u = R(); parts.emit(s.x0 + dx * u, 0.06, s.z0 + dz * u, rr(-0.2, 0.2), rr(0.6, 1.6), rr(-0.2, 0.2), rr(0.5, 1), 0.07, 0.015, CELL.GLOW, c[0] * 2, c[1] * 2, c[2] * 2, 1, 1, -0.2, 0.4); }
    }

    // 棺：落點是一圈往內收的橘環，影子越來越濃；棺斜斜砸下來，拖著火
    for (const q of g.coffins || []) {
      const k = clamp((q.t + dt * 0.5) / (q.dur || 0.6)), x = q.x, z = q.z, r = q.r || 2.2, y = 8.5 * (1 - k ** 1.5) - 0.3 * k, b = k, zb = z + SIT * k - (1 - k) * 0.6, c = FIRE;
      gnd.put(G.SCORCH, x, z, 0, r * (0.5 + 0.5 * k), r * (0.5 + 0.5 * k), 0, 0, 0, 0, 0, 0.25 + 0.6 * k, 0.035, 0, q.id % 9); gnd.put(G.RING, x, z, 0, r, r, 0, 0.07, c[0], c[1], c[2], 0.95, 0.05); { const s = r * (1.9 - 0.95 * k); gnd.put(G.RING, x, z, 0, s, s, 0, 0.13, c[0], c[1], c[2], k, 0.052); }
      if (has(g, 'coffin+crown') && q.dur - q.t < 0.4) { for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + t, v = (t * 3.2 + hash(i)) % 1, d = 5 * (1 - v) + 0.5; rib.seg(x + Math.cos(a) * (d + 1.1), 0.4, z + Math.sin(a) * (d + 1.1), x + Math.cos(a) * d, 0.4, z + Math.sin(a) * d, 0.02, 0.1, c[0], c[1], c[2], 0, 1.3 * v, 0.5); } gnd.put(G.RING, x, z, 0, 5 * (1 - k * 0.6), 5 * (1 - k * 0.6), 0, 0.1, c[0], c[1], c[2], 0.7, 0.05); }
      const ry = Math.sin(q.id) * 0.3, rx = -0.86 + (1 - k) * 0.5, rz = Math.sin(q.id * 3) * 0.16 + Math.sin(t * 50) * 0.02;
      const B = BIG * lerp(0.72, 1, sm(1, 3, Math.hypot(x - g.player.x, z - g.player.z)));
      bodies.put(x, y, zb, rx, ry, rz, B, B, B, 0.6 + 0.4 * b); { const q1 = lidAt(x, y, zb, rx, ry, rz, B); lids.put(q1.x, q1.y, q1.z, rx, ry, rz, B, B, B, 0.6 + 0.4 * b); }
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5, ox = Math.cos(a) * 0.5, oz = Math.sin(a) * 0.4; rib.seg(x + ox * 0.7, y + 6, zb - 2.4 + oz, x + ox * 1.6, y + 2, zb + oz - 1.8, 0.04, 0.2, c[0], c[1], c[2], 0, 0.95, 0.35); }
      parts.emit(x, y + 1.5, zb - 2.4, 0, 0, 0, 0.02 + dt, 3.6, 3.6, CELL.GLOW, 1.6, 0.42, 0.07, 0.35, 1, 0, 0); for (let i = -1; i < 2; i++) cards.put(C.FLAME, x + i * 0.45, y + 2.3 - Math.abs(i) * 0.5, zb - 2.5, 1.2, 2.6, c[0], c[1], c[2], 0.8, 1, q.id % 7 + i * 3);
      if (dt > 0) for (let i = X.n_(2); i > 0; i--) parts.emit(x + rr(-0.5, 0.5), y + rr(0.5, 2.8), zb, rr(-1, 1), rr(0, 3), rr(-1, 0.5), rr(0.3, 0.6), 0.12, 0.02, CELL.SPARK, 5, 1.6, 0.3, 1, 1, 2, 1, 0, 0.12);
      gnd.put(G.GLOW, x, z, 0, r * 1.3, r * 1.3, 0, 0, c[0], c[1], c[2], 0.1 + 0.6 * k * k);
    }
    // 砸完：棺身斜插在地裡燒，蓋子翻出去落在旁邊，最後沉進焦土
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const w = wrecks[i], zs = w.z + SIT; w.t += dt; if (w.t > w.dur) { wrecks.splice(i, 1); continue; }
      const jolt = Math.exp(-w.t * 9) * Math.sin(w.t * 60) * 0.06, sink = sm(w.dur - 0.55, w.dur, w.t), y = -0.32 - sink * 2.8, heat = 0.3 + 0.6 * Math.exp(-w.t * 1.3), rx = w.rx + jolt;
      bodies.put(w.x, y, zs, rx, w.ry, w.rz + jolt, w.big, w.big, w.big, heat);
      if (!w.near) for (let j = 0; j < 3; j++) cards.put(C.FLAME, w.x + (j - 1) * 0.62, y + 1.5, zs - 2.5, 0.9, 1.5 * (1 - sink), FIRE[0], FIRE[1], FIRE[2], 0.75 * (1 - sm(0.9, w.dur, w.t)), 0.9, w.n + j * 3); // 火從棺頭後面冒
      gnd.put(G.GLOW, w.x, w.z, 0, 2.2, 2.2, 0, 0, FIRE[0], FIRE[1], FIRE[2], 0.14 * (1 - sink));
      const l = w.lid; if (!l.down) { l.vy -= 20 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; l.rx += l.wx * dt; l.ry += l.wy * dt; l.rz += l.wz * dt; if (l.y < 0.16 && l.vy < 0) { l.down = 1e-4; l.y = 0.14; l.fx = Math.round((l.rx - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; X.dust(l.x, l.z, 0.6, 8, 3, [0.16, 0.13, 0.11], 0.5, 0.8); X.sparks(l.x, 0.2, l.z, FIRE, 10, 5, 0.09, 0.45); X.decal(G.SCORCH, l.x, l.z, { sx: 1.1, c: FIRE, p: 1, dur: 2 }); } else if (dt > 0 && R() < dt * 50) parts.emit(l.x, l.y, l.z, 0, 0.6, 0, 0.4, 0.3, 0.9, CELL.SMOKE, ...ASH, 0.45, 0, 0, 1); } else { l.down += dt; l.rx += (l.fx - l.rx) * Math.min(1, dt * 22); l.rz *= Math.exp(-dt * 6); }
      lids.put(l.x, l.y + (l.down ? Math.abs(Math.sin(Math.min(1, l.down * 4) * Math.PI)) * 0.14 : 0) - sink * 0.5, l.z, l.rx, l.ry, l.rz, w.big, w.big, w.big, heat * 0.9);
    }
    for (let i = chips.length - 1; i >= 0; i--) {
      const f = chips[i]; f.t += dt; const k = f.t / f.dur; if (k >= 1) { chips.splice(i, 1); continue; }
      f.vy -= 19 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.rx += f.w * dt; f.rz += f.w * 0.6 * dt; if (f.y < 0.08) { f.y = 0.08; f.vy *= -0.3; f.vx *= 0.5; f.vz *= 0.5; f.w *= 0.4; }
      const s = 1 - sm(0.72, 1, k); planks.put(f.x, f.y, f.z, f.rx, f.ry, f.rz, f.k * s, f.l * s, (f.fe ? 0.9 : 1) * s, 1.3 * Math.exp(-f.t * 1.5), f.fe);
      if (!low && dt > 0 && f.t < 0.45 && R() < dt * 14) parts.emit(f.x, f.y, f.z, 0, 0.3, 0, 0.35, 0.09, 0.02, CELL.GLOW, 4, 1.2, 0.2, 0.9, 1, 0, 0);
    }

    // 守靈圈：腳下一圈紙錢灰綠的軌跡，每具後面拖一段弧
    if (ring.length) {
      let m = 0; for (const q of ring) m += Math.hypot(ix(q) - px, iz(q) - pz) / ring.length; gnd.put(G.RING, px, pz, 0, m + 0.12, m + 0.12, 0, 0.06, GREEN[0], GREEN[1], GREEN[2], 0.5, 0.045, 0, 3);
      for (const q of ring) { const x = ix(q), z = iz(q), d = Math.hypot(x - px, z - pz), a0 = Math.atan2(z - pz, x - px), vx = q.x - (q.px ?? q.x), vz = q.z - (q.pz ?? q.z), dir = (x - px) * vz - (z - pz) * vx < 0 ? -1 : 1, s = q.scale || 1; if (d < 0.6) continue;
        for (const [y, w] of low ? [[0.9, 0.2]] : [[0.5, 0.13], [1.15, 0.17]]) for (let j = 0; j < 5; j++) { const b0 = a0 - dir * j * 0.14, b1 = a0 - dir * (j + 1) * 0.14, f0 = 1 - j / 5, f1 = 1 - (j + 1) / 5; rib.seg(px + Math.cos(b1) * d, y * s, pz + Math.sin(b1) * d, px + Math.cos(b0) * d, y * s, pz + Math.sin(b0) * d, w * f1 * s, w * f0 * s, GREEN[0], GREEN[1], GREEN[2], f1 * 0.7, f0 * 0.7, 0.25); }
        if (dt > 0 && R() < dt * 4) parts.emit(x, rr(0.6, 1.5), z, 0, rr(0.2, 0.7), 0, rr(0.7, 1.2), 0.14, 0.08, CELL.SHARD, 0.62, 0.56, 0.4, 0.8, 0, 0.4, 1, rr(-4, 4)); } // 紙錢
    }

    // 撞飛：飛出去的人後面拖兩條線；串骨時用鐵線連成一串
    for (let i = shoves.length - 1; i >= 0; i--) { const s = shoves[i]; s.t += dt; const k = s.t / s.dur, f = foe(g, s.id); if (k >= 1 || !f) { shoves.splice(i, 1); continue; } const x = ix(f), z = iz(f), d = Math.hypot(x - s.hx, z - s.hz); if (d < 0.3) continue; const m = Math.min(1, 2.6 / d), hx = lerp(x, s.hx, m), hz = lerp(z, s.hz, m), nx = (z - s.hz) / d * 0.28, nz = -(x - s.hx) / d * 0.28; for (const q of [-1, 1]) rib.seg(hx + nx * q, 0.7, hz + nz * q, x + nx * q, 0.9, z + nz * q, 0.01, 0.15, s.c[0], s.c[1], s.c[2], 0, 1.1 * (1 - k), 0.5); if (f.fly > 0 && dt > 0 && R() < dt * 30) parts.emit(x, 0.15, z, rr(-1, 1), rr(0.4, 1.2), rr(-1, 1), 0.6, 0.4, 1.1, CELL.SMOKE, ...(s.c === ICE ? [0.3, 0.42, 0.52] : DUSTY), 0.45, 0, 0, 2); }
    if (has(g, 'hook+ram')) { let b = null; for (const e of g.enemies) if (e.fly > 0) { if (b && Math.hypot(b.x - e.x, b.z - e.z) < 5) rib.seg(ix(b), 1, iz(b), ix(e), 1, iz(e), 0.05, 0.05, 1.2, 1.35, 1.7, 1, 1, 0.9); b = e; } }

    // 等著噴的屍體：骨縫發白；噴出來的骨刺一圈往外斜
    for (const s of g.spikes || []) { const k = clamp(s.t / (s.dur || 0.1)); gnd.put(G.CRACK, s.x, s.z, s.id, 0.9 + k * 0.6, 0.9 + k * 0.6, 0.6 + 0.4 * k, 9, BONE[0], BONE[1], BONE[2], 0.9, 0.045, 0, s.id % 9, 0.5 + 0.4 * k); }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.t += dt; const k = b.t / b.dur; if (k >= 1) { bursts.splice(i, 1); continue; }
      const u = k < 0.16 ? 1 - (1 - k / 0.16) ** 3 : 1 - sm(0.55, 1, k), cast = low ? Math.ceil(b.n * 0.55) : b.n;
      for (let j = 0; j < cast; j++) { const inner = j % 3 === 0, a = (j / cast) * TAU + b.s, d = b.r * (inner ? 0.3 : 0.5 + hash(b.s + j) * 0.34), x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d; if (clear(g, x, z)) continue; const h = (inner ? 1.35 : 0.95) * (0.75 + hash(j * 3 + b.s) * 0.5) * (b.full ? 1 : 0.75); spikes.put(x, -0.1 - (1 - u) * 0.3, z, 0, a - Math.PI / 2, -(0.28 + d / b.r * 0.5), h * 1.15, h * u, h * 1.15); }
    }

    // 碑上記的帳：正字浮在碑頂，多一筆就亮一下；還出去的彈是暖金色的
    for (const s of g.steles || []) if (s.owed > 0 && s.act !== 'fall') { const m = marks.find((q) => q.id === s.id), pop = m ? Math.exp(-m.t * 8) : 0, sz = 0.52 + pop * 0.22; tally(s.x, 3.75 * (s.act === 'rise' ? clamp(s.actT / s.actDur) : 1) + Math.sin(t * 2.2) * 0.05, s.z + 0.3, Math.min(8, s.owed), sz, 1.25 + pop * 1.4); gnd.put(G.RING, s.x, s.z, 0, 1.55, 1.55, 0, 0.05 + s.owed * 0.012, DEBT[0], DEBT[1], DEBT[2], 0.35 + s.owed * 0.07, 0.05); }
    for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; m.t += dt; if (m.t > m.dur) marks.splice(i, 1); }
    for (const d of g.debts || []) { const x = ix(d), z = iz(d), y = 1.1; parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 0.95, 0.95, CELL.GLOW, 1.9, 0.75, 0.14, 0.85, 1, 0, 0); parts.emit(x, y, z, 0, 0, 0, 0.02 + dt, 0.36, 0.36, CELL.GLOW, 6, 4, 1.8, 1, 1, 0, 0); rib.seg(x - d.vx * 0.075, y, z - d.vz * 0.075, x, y, z, 0.01, 0.2, DEBT[0], DEBT[1], DEBT[2], 0, 1.4, 0.7); gnd.put(G.GLOW, x, z, 0, 0.8, 0.8, 0, 0, DEBT[0], DEBT[1], DEBT[2], 0.28); }
    bodies.end(); lids.end(); planks.end(); spikes.end();
  }
  // 蓋子蓋在棺身前面：跟著棺身的傾斜算位置
  const V = new THREE.Vector3(), E = new THREE.Euler(), lidAt = (x, y, z, rx, ry, rz, B = BIG) => { V.set(0, 1.3 * B, 0.27 * B).applyEuler(E.set(rx, ry, rz, 'YXZ')); V.x += x; V.y += y; V.z += z; return V; };
  return { event, update, clear() { wrecks.length = chips.length = bursts.length = shoves.length = marks.length = 0; marks.last = null; ownSeam.clear(); zaps = recoilN = boneN = 0; echoLine = null; lastBlast.t = 9; } };
}
