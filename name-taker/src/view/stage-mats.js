// 場景材質：CC0 貼圖載入、把石面拼成大石板、統一的冷調與髒污著色。
import * as THREE from 'three';
import floorC from '../../../studio/cc0-textures/floor-color.webp';
import floorN from '../../../studio/cc0-textures/floor-normal.webp';
import floorA from '../../../studio/cc0-textures/floor-arm.webp';
import wallC from '../../../studio/cc0-textures/wall-color.webp';
import wallN from '../../../studio/cc0-textures/wall-normal.webp';
import wallA from '../../../studio/cc0-textures/wall-arm.webp';
import metalC from '../../../studio/cc0-textures/metal-color.webp';
import metalN from '../../../studio/cc0-textures/metal-normal.webp';
import metalA from '../../../studio/cc0-textures/metal-arm.webp';
import clothC from '../../../studio/cc0-textures/cloth-color.webp';
import clothN from '../../../studio/cc0-textures/cloth-normal.webp';
import woodC from '../../../studio/cc0-textures/wood-color.webp';
import woodN from '../../../studio/cc0-textures/wood-normal.webp';
import groundC from '../../../studio/cc0-textures/ground-color.webp';
import groundN from '../../../studio/cc0-textures/ground-normal.webp';
import leatherC from '../../../studio/cc0-textures/leather-color.webp';
import leatherN from '../../../studio/cc0-textures/leather-normal.webp';
import { paperCanvas } from './paper.js';
import { HERO } from './fx-hero.js';
import { OCC, SPOTS } from './stage-veil.js';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const tex = (img, srgb, aniso = 4) => {
  const t = new THREE.Texture(img);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
};

// 原圖裡完整石面的位置（1024 座標）：每塊石板各挑一面放大，縫裡露出泥地
const FACES = [[90, 76, 172, 116], [506, 116, 180, 96], [134, 239, 108, 102], [284, 222, 152, 116], [440, 524, 190, 118], [76, 524, 180, 104], [290, 559, 126, 72], [730, 522, 136, 116], [254, 700, 146, 140], [292, 884, 136, 134], [459, 884, 182, 132], [668, 884, 184, 118], [364, 90, 98, 100]];
export const TILE = 12; // 公尺

function slabs(img, S) {
  const r = rng(77);
  const k = S / 2048;
  const out = [canvas(S, S), canvas(S, S), canvas(S, S)];
  const [col, nor, arm] = out.map((o) => o[1]);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    col.drawImage(img.groundC, i * S / 2, j * S / 2, S / 2, S / 2);
    nor.drawImage(img.groundN, i * S / 2, j * S / 2, S / 2, S / 2);
  }
  col.fillStyle = 'rgba(10,10,12,.62)'; col.fillRect(0, 0, S, S);
  arm.fillStyle = 'rgb(90,235,0)'; arm.fillRect(0, 0, S, S);
  const slab = (x, y, w, h) => {
    const f = FACES[Math.floor(r() * FACES.length)];
    const pts = [];
    const j = () => (r() - 0.5) * 9 * k;
    const c = () => (r() < 0.1 ? 20 + r() * 40 : 7 + r() * 9) * k; // 有些角崩掉
    const [a, b, d, e] = [c(), c(), c(), c()];
    pts.push([x + a, y + j()], [x + w * 0.5, y + j()], [x + w - b, y + j()], [x + w + j(), y + b], [x + w + j(), y + h * 0.5], [x + w + j(), y + h - d], [x + w - d, y + h + j()], [x + w * 0.5, y + h + j()], [x + e, y + h + j()], [x + j(), y + h - e], [x + j(), y + h * 0.5], [x + j(), y + a]);
    const shade = r();
    const tone = r();
    const tilt = [(r() - 0.5) * 46, (r() - 0.5) * 46];
    const m = 0.82 + r() * 0.18;
    const sw = f[2] * m, sh = f[3] * m, sx = f[0] + (f[2] - sw) * r(), sy = f[1] + (f[3] - sh) * r();
    for (const ox of [0, -S]) for (const oy of [0, -S]) {
      if (x + w + ox < -20 || y + h + oy < -20) continue;
      const path = (g) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] + ox, p[1] + oy)); g.closePath(); };
      const X = x + ox - 12, Y = y + oy - 12, W = w + 24, H = h + 24;
      for (const [g, im] of [[col, img.floorC], [nor, img.floorN], [arm, img.floorA]]) {
        g.save(); path(g); g.clip();
        g.drawImage(im, sx, sy, sw, sh, X, Y, W, H);
        g.restore();
      }
      col.save(); path(col); col.clip();
      col.fillStyle = shade < 0.62 ? `rgba(12,14,20,${0.1 + shade * 0.55})` : `rgba(230,225,215,${(shade - 0.62) * 0.34})`;
      col.fillRect(X, Y, W, H);
      if (tone < 0.3) { col.fillStyle = 'rgba(70,92,96,.28)'; col.fillRect(X, Y, W, H); }
      col.lineWidth = 15 * k; col.strokeStyle = 'rgba(8,9,12,.24)'; path(col); col.stroke();
      col.lineWidth = 5 * k; col.strokeStyle = 'rgba(5,6,8,.42)'; path(col); col.stroke();
      col.restore();
      nor.save(); path(nor); nor.clip();
      nor.fillStyle = `rgba(${128 + tilt[0] | 0},${128 + tilt[1] | 0},245,.36)`; nor.fillRect(X, Y, W, H);
      const e2 = 12 * k;
      const edge = (x0, y0, x1, y1, c2) => { const gr = nor.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c2 + '.95)'); gr.addColorStop(1, c2 + '0)'); nor.fillStyle = gr; nor.fillRect(X, Y, W, H); };
      edge(x + ox, 0, x + ox + e2, 0, 'rgba(28,128,170,');
      edge(x + ox + w, 0, x + ox + w - e2, 0, 'rgba(228,128,170,');
      edge(0, y + oy, 0, y + oy + e2, 'rgba(128,228,170,');
      edge(0, y + oy + h, 0, y + oy + h - e2, 'rgba(128,28,170,');
      nor.restore();
    }
  };
  const cut = (total, lo, hi) => { const a = []; let s = 0; while (s < total - lo * 0.6) { const v = lo + r() * (hi - lo); a.push(v); s += v; } return a.map((v) => v * total / s); };
  const gap = 9 * k;
  let y = 0;
  for (const h of cut(S, 170 * k, 262 * k)) {
    let x = r() * 200 * k;
    for (const w of cut(S, 200 * k, 400 * k)) {
      if (w > 330 * k && r() < 0.4) { const q = h * (0.42 + r() * 0.16); slab(x % S, y, w - gap, q - gap); slab(x % S, y + q, w - gap, h - q - gap); } else slab(x % S, y, w - gap, h - gap);
      x += w;
    }
    y += h;
  }
  return out.map((o) => o[0]);
}

// 地面標記：R 刻痕與裂縫、G 水漬、B 煤灰。涵蓋 AREA 公尺的範圍。
export const AREA = [40, 30];
function marks(W) {
  const H = W * AREA[1] / AREA[0];
  const [c, g] = canvas(W, H);
  const m = W / AREA[0];
  const r = rng(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  const blob = (x, y, R, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, col + a + ')'); gr.addColorStop(0.55, col + a * 0.7 + ')'); gr.addColorStop(1, col + '0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); };
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() * H;
    for (let j = 0; j < 7; j++) blob(x + (r() - 0.5) * 3.4 * m, y + (r() - 0.5) * 1.8 * m, (0.5 + r() * 1.1) * m, 'rgba(0,255,0,', 0.42);
  }
  for (let i = 0; i < 40; i++) blob(r() * W, r() * H, (1 + r() * 2.6) * m, 'rgba(0,0,255,', 0.35);
  g.save();
  g.translate(W / 2, H / 2);
  g.strokeStyle = 'rgba(255,0,0,.85)'; g.fillStyle = 'rgba(255,0,0,.8)';
  const ring = (R, w) => { g.lineWidth = w * m; g.beginPath(); g.arc(0, 0, R * m, 0, 7); g.stroke(); };
  ring(5.6, 0.09); ring(5.38, 0.035); ring(4.3, 0.035); ring(4.12, 0.08); ring(1.5, 0.05); ring(1.32, 0.03);
  const words = '沉鐘之下亡者留名鳴則身起默則骨眠王銘於此千載不渝';
  g.font = `${0.8 * m}px "Brush","Yuji Boku","Noto Serif TC","Noto Serif CJK TC",serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < words.length; i++) { g.save(); g.rotate(i / words.length * Math.PI * 2); g.translate(0, -4.84 * m); g.fillText(words[i], 0, 0); g.restore(); }
  // 中央：八口鐘的剪影朝外排成一圈
  for (let i = 0; i < 8; i++) {
    g.save(); g.rotate(i / 8 * Math.PI * 2); g.translate(0, -2.75 * m); g.scale(m, m); g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(-0.62, 0.62); g.quadraticCurveTo(-0.42, 0.4, -0.4, -0.1); g.quadraticCurveTo(-0.36, -0.62, 0, -0.68); g.quadraticCurveTo(0.36, -0.62, 0.4, -0.1); g.quadraticCurveTo(0.42, 0.4, 0.62, 0.62); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(-0.47, 0.36); g.lineTo(0.47, 0.36); g.moveTo(-0.39, -0.2); g.lineTo(0.39, -0.2); g.moveTo(0, 0.62); g.lineTo(0, 1.1); g.moveTo(1.02, -1.2); g.lineTo(1.02, 0.9); g.stroke();
    g.restore();
  }
  g.restore();
  // 裂縫
  const crack = (x, y, a, len, w) => {
    g.beginPath(); g.moveTo(x, y); g.lineWidth = Math.max(1, w * m);
    while (len > 0) { const s = (0.14 + r() * 0.3) * m; a += (r() - 0.5) * 1.15; x += Math.cos(a) * s; y += Math.sin(a) * s; len -= s / m; g.lineTo(x, y); if (r() < 0.13 && w > 0.03) { g.stroke(); crack(x, y, a + (r() < 0.5 ? 0.9 : -0.9), len * 0.5, w * 0.6); g.beginPath(); g.moveTo(x, y); g.lineWidth = Math.max(1, w * m); } }
    g.stroke();
  };
  g.strokeStyle = 'rgba(255,0,0,1)';
  for (const [x, z, a, l] of [[-9, -6, 0.5, 7], [-9, -6, 2.6, 4], [8, 5, 3.7, 6], [8, 5, 0.4, 5], [10, -7, 2, 5], [-11, 6, -0.6, 6], [2, 8.6, 0.1, 5], [-3, -8.5, 0.2, 6], [3.4, 1.2, 0.6, 5]]) crack(W / 2 + x * m, H / 2 + z * m, a, l, 0.065);
  for (const [x, z, a, l] of [[-14, -2, 0.3, 8], [14, 0, 2.9, 8], [-13, 9, -0.7, 7], [13, 9, -2.4, 7], [-6, -10, 1.2, 5], [6.5, -10, 1.9, 5], [13, -8, 2.6, 6]]) crack(W / 2 + x * m, H / 2 + z * m, a, l, 0.11);
  return c;
}

// 裂谷的範圍（x0,z0,x1,z1）：地板與貼地特效在這裡面不畫
export const PITS = Array.from({ length: 4 }, () => new THREE.Vector4(1e4, 1e4, 1e4, 1e4));
/** 崩階塌掉的塊（6×4）：貼地特效不畫在洞上面 */
export const HOLES = new Float32Array(24);
const COMMON = `
uniform vec3 uTint; uniform float uSat; uniform float uGain; uniform sampler2D uGrime; uniform float uMode; uniform sampler2D uMarks; uniform float uGlow; uniform vec3 uGlowC; uniform float uMark; uniform vec3 uEmber; uniform float uTime; float gEmber; uniform vec4 uPit[4]; uniform float uVeil; uniform vec4 uHeroS;
#ifdef VEIL
uniform vec4 uOcc[${SPOTS}];
#endif
varying vec3 vWp; float gWet; float gCut; float gHeat; float gSoil;`;

export async function createMaterials(quality) {
  const names = { floorC, floorN, floorA, wallC, wallN, wallA, metalC, metalN, metalA, clothC, clothN, woodC, woodN, groundC, groundN, leatherC, leatherN };
  const img = {};
  await Promise.all(Object.keys(names).map(async (k) => { img[k] = await load(names[k]); }));
  await Promise.race([document.fonts?.load('80px Brush', '鐘').catch(() => 0), new Promise((ok) => setTimeout(ok, 1500))]);
  const big = quality === 'low' ? 1024 : 2048;
  const [sc, sn, sa] = slabs(img, big);
  const T = {
    slabC: tex(sc, true, 8), slabN: tex(sn, false, 8), slabA: tex(sa),
    wallC: tex(img.wallC, true), wallN: tex(img.wallN), wallA: tex(img.wallA),
    metalC: tex(img.metalC, true), metalN: tex(img.metalN), metalA: tex(img.metalA),
    clothC: tex(img.clothC, true), clothN: tex(img.clothN), woodC: tex(img.woodC, true), woodN: tex(img.woodN),
    leatherC: tex(img.leatherC, true), leatherN: tex(img.leatherN), page: tex(paperCanvas(quality === 'low' ? 512 : 1024, { cols: 9, rows: 12, seed: 23, ink: 0.85 }), true, 4),
    grime: tex(img.groundC), rockC: tex(img.groundC, true, 4), rockN: tex(img.groundN, false, 4),
    marks: tex(marks(big)),
  };
  T.rockC.repeat.set(2.4, 2.4); T.rockN.repeat.set(2.4, 2.4); // 石像用細顆粒，不用磚牆那張
  T.marks.wrapS = T.marks.wrapT = THREE.ClampToEdgeWrapping;
  const shared = { uGrime: { value: T.grime }, uMarks: { value: T.marks }, uGlow: { value: 0 }, uGlowC: { value: new THREE.Color(1, 0.62, 0.2) }, uMark: { value: 1 }, uEmber: { value: new THREE.Color(0, 0, 0) }, uTime: { value: 0 }, uPit: { value: PITS } };
  // mode 0 一般、1 地面、2 金屬（不去色）
  const mk = (o, { tint = 0xffffff, sat = 0.3, gain = 1, mode = 0, veil = 0 /* 1 主角周圍開洞＋整件變淡、2 只整件變淡 */ } = {}, like = null) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: mode !== 1, ...o });
    const u = { ...shared, uTint: { value: new THREE.Color(tint) }, uSat: { value: sat }, uGain: { value: gain }, uMode: { value: mode }, uVeil: { value: veil }, uHeroS: HERO, uOcc: OCC, ...(like && { uTint: like.userData.u.uTint, uGain: like.userData.u.uGain }) };
    m.userData.u = u; if (veil) m.defines = { ...m.defines, VEIL: 1 }; if (veil && quality !== 'low') { m.alphaToCoverage = true; m.defines = { ...m.defines, VEIL_MS: 1 }; } // 靠 MSAA 變淡，不會有條紋
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <project_vertex>', `#include <project_vertex>
vec4 wp0 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wp0 = instanceMatrix * wp0;
#endif
vWp = (modelMatrix * wp0).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + COMMON)
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef VEIL
{ float ig = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), va = 1.0;
if (uVeil < 1.5 && gl_FragCoord.z < uHeroS.w) { float hd = length((gl_FragCoord.xy - uHeroS.xy) / vec2(uHeroS.z * 0.85, uHeroS.z * 1.1)); va = smoothstep(0.75, 1.3, hd); }
float oc = 0.0; for (int i = 0; i < ${SPOTS}; i++) if (uOcc[i].w > 0.0 && distance(vWp.xz, uOcc[i].xy) < uOcc[i].z) oc = max(oc, uOcc[i].w);
va = min(va, 1.0 - 0.7 * oc * smoothstep(0.35, 0.9, vWp.y));
#ifdef VEIL_MS
 diffuseColor.a = clamp(va + (ig - 0.5) * 0.25 * step(0.01, va) * step(va, 0.99), 0.0, 1.0); if (diffuseColor.a < 0.03) discard;
#else
 if (va < ig * 0.94 + 0.03) discard;
#endif
}
#endif
float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, uSat) * uTint * uGain;
vec2 gp = uMode > 0.5 && uMode < 1.5 ? vWp.xz : vec2(vWp.x + vWp.z, vWp.y);
float g1 = texture2D(uGrime, gp * 0.043 + 0.31).g, g2 = texture2D(uGrime, gp.yx * 0.17).g;
float mac = clamp(g1 * 2.1 + g2 * 0.9, 0.0, 1.6);
diffuseColor.rgb *= mix(0.55, 1.25, mac * 0.75);
#ifdef CARVED
{ // 石像與碑：細裂痕、從上往下流的髒污、凹處積黑
  vec2 cp = vec2(vWp.x + vWp.z * 0.8, vWp.y); float a1 = texture2D(uGrime, cp * 0.13 + 0.21).g, a2 = texture2D(uGrime, cp.yx * 0.41 + 0.4).g, a3 = a1 + (a2 - 0.35) * 0.22;
  float cr = smoothstep(0.011, 0.002, abs(a3 - 0.34)) * smoothstep(0.24, 0.40, texture2D(uGrime, cp * 0.05).g); float run = texture2D(uGrime, vec2(cp.x * 0.42, cp.y * 0.035)).g;
  diffuseColor.rgb *= (1.0 - 0.82 * cr) * mix(0.42, 1.12, smoothstep(0.18, 0.46, run)); }
#endif
gWet = 0.0; gCut = 0.0; gHeat = 0.0; gSoil = 0.0; gEmber = 0.0;
if (uMode > 0.5 && uMode < 1.5) {
  diffuseColor.rgb = mix(uTint * uGain * 0.2, diffuseColor.rgb, 0.8); // 地面是背景：壓低磚縫與刮痕的反差，人物才跳得出來
  vec2 mu = vec2(vWp.x / ${AREA[0]}.0 + 0.5, 0.5 - vWp.z / ${AREA[1]}.0);
  for (int i = 0; i < 4; i++) if (vWp.x > uPit[i].x && vWp.x < uPit[i].z && vWp.z > uPit[i].y && vWp.z < uPit[i].w) discard;
  vec4 mk = texture2D(uMarks, mu); mk.r *= mix(step(5.9, length(vWp.xz)), 1.0, uMark);
  gCut = mk.r; gWet = smoothstep(0.28, 0.62, mk.g + (g2 - 0.32) * 0.9 - mk.r * 0.3) * smoothstep(3.5, 6.5, length(vWp.xz));
  diffuseColor.rgb *= 1.0 - gCut * 0.78;
  diffuseColor.rgb *= mix(1.0, 0.45, mk.b * smoothstep(0.1, 0.5, g1 + g2));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.5, 0.56), gWet);
  // 焦土蓋住石板：靠牆多、中間少
  float ew = max(smoothstep(8.0, 15.5, abs(vWp.x)), smoothstep(6.0, 11.5, abs(vWp.z))); vec3 soil = texture2D(uGrime, vWp.xz * 0.21, 3.0).rgb; float sm_ = smoothstep(0.42, 0.62, mk.b * 0.55 + ew * 0.42 + (g2 - 0.3) * 0.9 + (soil.g - 0.3) * 0.5) * (1.0 - gCut * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, soil * vec3(0.30, 0.34, 0.38), sm_ * 0.82); gSoil = sm_; gWet *= (1.0 - sm_ * 0.7) * (1.0 - ew * 0.8);
  float pat = texture2D(uGrime, vWp.zx * 0.0165 + vec2(0.13, 0.57)).g + g1 * 0.6; diffuseColor.rgb *= mix(0.5, 1.22, smoothstep(0.24, 0.62, pat)) * mix(1.0, 0.78, smoothstep(3.0, 11.0, vWp.z));
  float rr = length(vWp.xz); gHeat = gCut * smoothstep(6.2, 5.4, rr);
  // 圈外的裂縫底下還在燒：一段亮一段暗，慢慢流動
  { float fl = texture2D(uGrime, vWp.xz * 0.06 + vec2(uTime * 0.006, 0.2)).g; gEmber = gCut * max(smoothstep(8.0, 13.0, abs(vWp.x)), smoothstep(5.5, 9.5, abs(vWp.z))) * smoothstep(0.24, 0.5, fl) * (0.8 + 0.2 * sin(uTime * 1.7 + vWp.x * 1.3 + vWp.z)); }
  vec2 ed = smoothstep(vec2(15.0, 11.5), vec2(24.0, 18.0), abs(vWp.xz)); diffuseColor.rgb *= (1.0 - ed.x) * (1.0 - ed.y);
} else { diffuseColor.rgb *= mix(1.0, 0.05, smoothstep(3.2, 9.5, vWp.y)) * mix(0.5, 1.0, smoothstep(-0.1, 1.1, vWp.y)); }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.24, gWet * 0.9);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uMode > 0.5 && uMode < 1.5) {
  vec2 mu = vec2(vWp.x / ${AREA[0]}.0 + 0.5, 0.5 - vWp.z / ${AREA[1]}.0); vec2 e = vec2(1.6 / ${big}.0, 0.0);
  float hx = texture2D(uMarks, mu + e.xy).r - texture2D(uMarks, mu - e.xy).r, hy = texture2D(uMarks, mu + e.yx * 1.33).r - texture2D(uMarks, mu - e.yx * 1.33).r;
  vec3 wn = normalize(vec3(0.0, 1.0, 0.0) + vec3(hx, 0.0, -hy) * 0.8);
  vec3 vn = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  normal = normalize(mix(normal, vn, gWet * 0.82) + (viewMatrix * vec4(wn - vec3(0.0, 1.0, 0.0), 0.0)).xyz * mix(step(5.9, length(vWp.xz)), 1.0, uMark));
}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += uGlowC * gHeat * (uGlow + 0.035) + uEmber * gEmber * 0.6;`);
    };
    m.customProgramCacheKey = () => 'nt-stage' + big;
    return m;
  };
  const n = (x, y = x) => new THREE.Vector2(x, y);
  const mats = {
    floor: mk({ map: T.slabC, normalMap: T.slabN, roughnessMap: T.slabA, normalScale: n(0.7), roughness: 0.95 }, { tint: 0xb4c6d8, sat: 0.3, gain: 0.36, mode: 1 }),
    slab: mk({ map: T.slabC, normalMap: T.slabN, roughnessMap: T.slabA, normalScale: n(1.1), roughness: 1 }, { tint: 0xb2c2d2, sat: 0.3, gain: 0.52 }),
    stone: mk({ map: T.wallC, normalMap: T.wallN, roughnessMap: T.wallA, normalScale: n(1.05), roughness: 1 }, { tint: 0xa4b8cc, sat: 0.35, gain: 0.62 }),
    iron: mk({ map: T.metalC, normalMap: T.metalN, roughnessMap: T.metalA, metalness: 0.75, roughness: 0.85 }, { tint: 0xa9b2c0, sat: 0.35, gain: 0.75, mode: 2 }),
    bronze: mk({ map: T.metalC, normalMap: T.metalN, roughnessMap: T.metalA, metalness: 0.85, roughness: 0.62, normalScale: n(1.4), side: THREE.DoubleSide }, { tint: 0xa8a884, sat: 0.22, gain: 1.05, mode: 2 }),
    bell: mk({ map: T.metalC, normalMap: T.metalN, roughnessMap: T.metalA, metalness: 0.85, roughness: 0.62, normalScale: n(1.4), side: THREE.DoubleSide }, { tint: 0xa8a884, sat: 0.22, gain: 1.05, mode: 2, veil: 1 }),
    wood: mk({ map: T.woodC, normalMap: T.woodN, roughness: 0.9 }, { tint: 0xa79a90, sat: 0.6, gain: 0.55 }),
    cloth: mk({ map: T.clothC, normalMap: T.clothN, roughness: 1, side: THREE.DoubleSide }, { tint: 0xffffff, sat: 0.4, gain: 0.8 }),
    book: mk({ map: T.leatherC, normalMap: T.leatherN, roughness: 0.62, normalScale: n(0.8) }, { sat: 0.6, gain: 2.3 }),
    page: mk({ map: T.page, normalMap: T.clothN, roughness: 0.72, normalScale: n(0.35), side: THREE.DoubleSide }, { tint: 0xd8dcc0, sat: 0.7, gain: 0.62 }),
    shelfW: mk({ map: T.woodC, normalMap: T.woodN, roughness: 0.75 }, { tint: 0xb8967c, sat: 0.8, gain: 1.05, veil: 1 }),
    shelfB: mk({ map: T.leatherC, normalMap: T.leatherN, roughness: 0.62 }, { sat: 0.6, gain: 5, veil: 1 }),
    shelfP: mk({ map: T.page, roughness: 0.75, side: THREE.DoubleSide }, { tint: 0xd8dcc0, sat: 0.7, gain: 0.8, veil: 1 }),
    marble: mk({ map: T.rockC, normalMap: T.rockN, normalScale: n(0.55), roughness: 0.88, defines: { STANDARD: '', CARVED: 1 } }, { tint: 0xa8a2b8, sat: 0.1, gain: 1.45 }),
    mirror: mk({ roughness: 0.22, metalness: 0.7, emissive: 0x46557e, emissiveIntensity: 0.55, side: THREE.DoubleSide }, { tint: 0xc8d2f0, sat: 1, gain: 0.9, mode: 2 }),
    spore: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.25, 1.9, 1.4) }),
    bone: mk({ map: T.slabC, roughness: 0.8 }, { tint: 0xe6dcc6, sat: 0.4, gain: 0.8 }),
    wax: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x5c5140, emissive: 0xff7a28, emissiveIntensity: 0.04, roughness: 0.6 }),
  };
  // 柱子專用：顏色跟原材質連動，擋到人時整根變淡
  const map = (c, n2, a) => ({ map: T[c], normalMap: T[n2], ...(a && { roughnessMap: T[a] }) }), P2 = { veil: 2 };
  mats.slabV = mk({ ...map('slabC', 'slabN', 'slabA'), normalScale: n(1.1), roughness: 1 }, { sat: 0.3, ...P2 }, mats.slab);
  mats.ironV = mk({ ...map('metalC', 'metalN', 'metalA'), metalness: 0.75, roughness: 0.85 }, { sat: 0.35, mode: 2, ...P2 }, mats.iron);
  mats.bronzeV = mk({ ...map('metalC', 'metalN', 'metalA'), metalness: 0.85, roughness: 0.62, normalScale: n(1.4), side: THREE.DoubleSide }, { sat: 0.22, mode: 2, ...P2 }, mats.bronze);
  mats.pageV = mk({ ...map('page', 'clothN'), roughness: 0.72, normalScale: n(0.35), side: THREE.DoubleSide }, { sat: 0.7, ...P2 }, mats.page);
  mats.clothV = mk({ ...map('clothC', 'clothN'), roughness: 1, side: THREE.DoubleSide }, { sat: 0.4, ...P2 }, mats.cloth);
  return { mats, T, shared };
}
