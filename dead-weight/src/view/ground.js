// 骨白色刑場地面＋一張整場不消失的戰痕貼圖（R＝血、G＝裂痕、B＝焦痕）。
import * as THREE from 'three';
import { SAFE } from './safe.js';
import { grime } from './grime.js';
import { rng } from './palette.js';

const AREA_W = 44;
const AREA_H = 33;
const TILE = 13;

// 可接縫的石板與骨灰：高度圖加低角度光，用顯示卡烘一次（原本用 CPU 算要 0.6 秒，拖慢開機）
function bakeTile(renderer, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: SAFE + `precision highp float; varying vec2 u;
float h1(vec2 p, float s){ vec3 q = fract(vec3(p.xyx + s) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p, float c){ p *= c; vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
 return mix(mix(h1(mod(i, c), c), h1(mod(i + vec2(1,0), c), c), f.x), mix(h1(mod(i + vec2(0,1), c), c), h1(mod(i + 1.0, c), c), f.x), f.y); }
const float N = 7.0;
vec2 surf(vec2 p){
 float a = n(p, 6.0), b = n(p, 16.0), c = n(p, 48.0), d = n(p, 170.0);
 float w = (c - 0.5) * 0.022 + (b - 0.5) * 0.03; vec2 q = (p + vec2(w, -w)) * N; vec2 g = floor(q); float d1 = 9.0, d2 = 9.0; vec2 bd = vec2(0.0), id = vec2(0.0);
 for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 cell = g + vec2(i, j); vec2 m = mod(cell, N);
  vec2 pt = cell + vec2(0.12 + h1(m, 1.7) * 0.76, 0.14 + h1(m, 5.3) * 0.72); vec2 v = q - pt; float l = length(v); if (l < d1) { d2 = d1; d1 = l; bd = v; id = m; } else if (l < d2) d2 = l; }
 float e = min(1.0, (d2 - d1) / 0.13); float sand = clamp((a * 0.65 + b * 0.35 - 0.36) / 0.2, 0.0, 1.0);
 float stone = e*e*(3.0-2.0*e) * 0.9 + dot(bd, vec2(h1(id, 9.1), h1(id, 3.9)) - 0.5) * 0.28 + (c - 0.5) * 0.34;
 float dust = 0.72 + (b - 0.5) * 0.36 + (c - 0.5) * 0.2;
 return vec2(mix(stone, dust, sand) + (d - 0.5) * 0.16, (0.8 + h1(id, 7.7) * 0.22) * (1.0 - sand) + 1.04 * sand - (1.0 - e) * 0.42 * (1.0 - sand) + (a - 0.5) * 0.12); }
void main(){ float px = 1.0 / ${size.toFixed(1)}; vec2 p = vec2(u.x, 1.0 - u.y); vec2 s = surf(p); float k = ${((size / 1024) * 3.6).toFixed(3)};
 float gx = s.x - surf(p + vec2(px, 0.0)).x, gy = s.x - surf(p + vec2(0.0, px)).x;
 float v = clamp(s.y * clamp(1.0 + (-gx * 0.75 - gy * 0.7) * k, 0.35, 1.4), 0.1, 1.35) * 0.7294;
 gl_FragColor = vec4(spow3(vec3(v, v * 0.972, v * 0.925), vec3(2.2)), 1.0); }`,
  });
  // 存線性值會在暗部損失一點精度，用半精度浮點避免色帶
  rt.texture.type = THREE.HalfFloatType;
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
  renderer.setRenderTarget(prev);
  quad.geometry.dispose();
  mat.dispose();
  return rt.texture;
}

// 4×4 圖章：0-3 拖痕、4-7 血濺、8-11 放射裂痕、12-13 直裂、14 焦痕、15 柔點
function bakeStamps() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S * 4;
  const x = c.getContext('2d');
  const r = rng(21);
  x.fillStyle = '#000';
  x.fillRect(0, 0, S * 4, S * 4);
  const cell = (i, fn) => {
    x.save();
    x.beginPath();
    x.rect((i % 4) * S, Math.floor(i / 4) * S, S, S);
    x.clip();
    x.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2);
    x.fillStyle = '#fff';
    x.strokeStyle = '#fff';
    fn();
    x.restore();
  };
  for (let i = 0; i < 4; i++) cell(i, () => {
    for (let k = 0; k < 70; k++) {
      const y = (r() + r() - 1) * 84, l = 50 + r() * 60, w = 1 + r() * 9;
      const g = x.createLinearGradient(-l, 0, l, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${0.12 + r() * 0.4})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.save();
      x.translate((r() - 0.5) * 24, 0);
      x.fillRect(-l, y, l * 2, w);
      x.restore();
    }
  });
  for (let i = 4; i < 8; i++) cell(i, () => {
    for (let k = 0; k < 16; k++) {
      const a = r() * 6.28, d = r() * 26;
      x.beginPath();
      x.ellipse(Math.cos(a) * d, Math.sin(a) * d, 12 + r() * 26, 10 + r() * 18, a, 0, 7);
      x.fill();
    }
    for (let k = 0; k < 60; k++) {
      const a = (r() - 0.5) * 2.0 + (r() < 0.3 ? 3 : 0), d = 30 + r() * 84, q = (1.5 + r() * 7) * (1 - d / 150);
      x.beginPath();
      x.ellipse(Math.cos(a) * d, Math.sin(a) * d, q * (1.4 + r() * 2.4), q, a, 0, 7);
      x.fill();
    }
  });
  // 砸地的地縫：中段最寬、兩端收尖的鋸齒裂口，旁邊帶短岔縫
  const fissure = (x0, y0, ang, len, wide, n) => {
    const top = [], bot = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, w = Math.sin(Math.PI * Math.min(1, t * 1.06)) ** 0.7 * wide * (0.45 + r() * 0.75);
      const off = Math.sin(t * 9 + ang * 5) * len * 0.018 + (r() - 0.5) * len * 0.035 * (k % n ? 1 : 0);
      top.push([t * len, off - w]);
      bot.unshift([t * len, off + w * 0.8]);
    }
    x.save();
    x.translate(x0, y0);
    x.rotate(ang);
    x.beginPath();
    for (const [px, py] of top.concat(bot)) x.lineTo(px, py);
    x.fill();
    x.restore();
  };
  const crack = (px, py, a, l, w, depth) => {
    x.lineWidth = w;
    x.beginPath();
    x.moveTo(px, py);
    const n = 5;
    for (let k = 0; k < n; k++) {
      a += (r() - 0.5) * 0.8;
      px += (Math.cos(a) * l) / n;
      py += (Math.sin(a) * l) / n;
      x.lineTo(px, py);
      if (depth > 0 && r() < 0.34) {
        const q = [px, py];
        x.stroke();
        crack(px, py, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.6), l * 0.45, w * 0.55, depth - 1);
        x.lineWidth = w;
        x.beginPath();
        x.moveTo(q[0], q[1]);
      }
    }
    x.stroke();
  };
  x.lineJoin = 'bevel';
  for (let i = 8; i < 12; i++) cell(i, () => {
    const n = 6 + i % 3;
    for (let k = 0; k < n; k++) fissure(0, 0, (k / n) * 6.28 + r() * 0.8, 30 + r() * r() * 80, 2.4, 9);
    for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = 24 + r() * 40; crack(Math.cos(a) * d, Math.sin(a) * d, a + 1.5, 26 + r() * 24, 3, 0); }
    x.beginPath();
    x.arc(0, 0, 13, 0, 7);
    x.fill();
  });
  for (let i = 12; i < 14; i++) cell(i, () => {
    fissure(-122, 0, 0, 244, 6, 17);
    for (let k = 0; k < 11; k++) {
      const px = -96 + k * 18 + r() * 8, s = k % 2 ? 1 : -1;
      fissure(px, s * 5, s * (0.45 + r() * 0.7), 14 + r() * 26, 1.8, 6);
    }
  });
  const soft = (a) => {
    const g = x.createRadialGradient(0, 0, 4, 0, 0, 122);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.55, `rgba(255,255,255,${a * 0.5})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(-128, -128, 256, 256);
  };
  cell(14, () => {
    soft(0.95);
    x.strokeStyle = 'rgba(255,255,255,.4)';
    for (let k = 0; k < 40; k++) {
      const a = r() * 6.28;
      x.lineWidth = 1 + r() * 4;
      x.beginPath();
      x.moveTo(Math.cos(a) * 40, Math.sin(a) * 40);
      x.lineTo(Math.cos(a) * (70 + r() * 50), Math.sin(a) * (70 + r() * 50));
      x.stroke();
    }
  });
  cell(15, () => soft(1));
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  return t;
}

const MAXS = 96;

export class Ground {
  constructor(scene, renderer, quality) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(quality === 'low' ? 1024 : 2048, quality === 'low' ? 768 : 1536, { depthBuffer: false });
    this.rt.texture.generateMipmaps = false;
    // 新鮮的痕跡：約 11 秒內退掉，只剩底下那層淡淡的戰鬥軌跡
    this.fresh = new THREE.WebGLRenderTarget(1024, 768, { depthBuffer: false });
    this.fresh.texture.generateMipmaps = false;
    this.keep = { value: 0.36 };
    this.fadeT = 0;
    this.mat = new THREE.MeshLambertMaterial({ map: bakeTile(renderer, quality === 'low' ? 512 : 1024) });
    // 場景樣式：石板花樣、灰土比例、色調、井口挖空、石台邊界
    this.style = { uPat: { value: 0 }, uSand: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uArea: { value: new THREE.Vector2(AREA_W, AREA_H) }, uPits: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uDeck: { value: new THREE.Vector3() }, uT: { value: 0 }, uGr: { value: grime() }, uHalf: { value: new THREE.Vector2(17, 12) }, uPool: { value: new THREE.Vector4(0, 0, 1, 0) }, uTone: { value: new THREE.Vector3(1, 0.4, 1) }, uWet: { value: 0.3 }, uMid: { value: new THREE.Vector2() } };
    this.scroll = { value: new THREE.Vector3() }; // 標題：地面流動量；戰鬥時為 0
    this.mat.onBeforeCompile = (s) => {
      s.uniforms.uMarks = { value: this.rt.texture };
      Object.assign(s.uniforms, this.style);
      s.uniforms.uScroll = this.scroll;
      s.uniforms.uFresh = { value: this.fresh.texture };
      s.uniforms.uKeep = this.keep;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
      s.fragmentShader = SAFE + s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uMarks; uniform sampler2D uFresh; uniform float uKeep; varying vec2 vW; uniform vec3 uScroll; uniform float uPat; uniform float uSand; uniform vec3 uTint; uniform vec2 uArea; uniform vec3 uPits[2]; uniform vec3 uDeck; uniform float uT; uniform vec2 uMid; uniform sampler2D uGr; uniform vec2 uHalf; uniform vec4 uPool; uniform vec3 uTone; uniform float uWet; vec3 gEm;`)
        .replace('#include <map_fragment>', `for (int i = 0; i < 2; i++) if (uPits[i].z > 0.0 && distance(vW, uPits[i].xy) < uPits[i].z) discard;
if (uDeck.z > 0.0 && (abs(vW.x) > uDeck.x || abs(vW.y) > uDeck.y)) discard;
gEm = vec3(0.0);
vec2 fW = vW + uScroll.xy;
vec2 tuv = fW / ${TILE.toFixed(1)};
vec3 alb = texture2D(map, tuv).rgb;
float raw = dot(alb, vec3(0.333));
vec4 A = texture2D(uGr, fW * 0.021), M = texture2D(uGr, fW * 0.083 + 0.3), F = texture2D(uGr, fW * 0.41 + 0.7);
float relief = 0.0; // 磚縫與磚面的假受光
float slab = 0.0;
if (uPat > 0.5 && (uPat < 1.5 || uPat > 3.5)) {
  vec2 jw = fW + (M.rg - 0.5) * 0.09 + (F.rg - 0.5) * 0.02; vec2 f; vec2 sz; vec2 cid; float ra = 9.0;
  if (uPat > 3.5 && uPat < 4.5) { vec2 pc = jw - uMid; ra = length(pc); float ri = floor(ra / 1.25); float cnt = floor(ri * 4.0 + 6.0); float an = ang(pc) / 6.2832 * cnt + ri * 0.37; cid = vec2(ri, floor(an)); sz = vec2(6.28 * max(ra, 0.4) / cnt, 1.25); f = vec2(fract(an), fract(ra / 1.25)) - 0.5; }
  else {
    sz = uPat < 1.5 ? vec2(2.3, 1.12) : vec2(3.1, 2.1);
    float ro = floor(jw.y / sz.y); float sh = fract(sin(ro * 12.9898) * 43758.5); // 每排錯縫量不同、磚寬也不同
    float qx = jw.x / sz.x + sh * 3.0; qx += sin(qx * 2.1 + ro * 4.0) * 0.16; cid = vec2(floor(qx), ro); f = vec2(fract(qx), fract(jw.y / sz.y)) - 0.5;
  }
  vec2 e2 = (0.5 - abs(f)) * sz; float jt = min(e2.x, e2.y);
  float id = fract(sin(dot(cid, vec2(12.9898, 78.233))) * 43758.5), id2 = fract(id * 57.31), id3 = fract(id * 913.7);
  float gone = smoothstep(0.86, 0.9, id2); // 少數整塊碎掉、陷下去
  float gap = 0.028 + 0.03 * M.g + 0.06 * smoothstep(0.6, 0.9, F.r);
  float joint = 1.0 - ss(gap * 0.5, gap + 0.03, jt);
  float chip = smoothstep(0.55, 0.8, M.r + 0.25 * F.g) * fall(0.05, 0.30, jt);
  vec2 bev = vec2(-sign(f.x) * fall(0.06, 0.18, e2.x), -sign(f.y) * fall(0.06, 0.18, e2.y)); // 斜邊：朝光亮、背光暗
  relief = (bev.x * uPool.x + bev.y * uPool.y) * -0.55 + dot(f, vec2(id3 - 0.5, id2 - 0.5)) * 0.5;
  float ck = smoothstep(0.55, 0.9, texture2D(uGr, fW * 0.085 + id * 7.0).b) * smoothstep(0.62, 0.72, id) * 0.8; // 裂縫各走各的，不跨磚
  slab = 0.60 + 0.52 * id + 0.10 * (F.g - 0.5);
  vec3 st = mix(vec3(0.44, 0.46, 0.50), vec3(0.50, 0.46, 0.40), id3) * slab;
  st *= 0.78 + 0.34 * M.r + 0.22 * (F.g - 0.5) + 0.22 * (raw - 0.4);
  st = mix(st, vec3(0.15, 0.145, 0.14) * (0.7 + 0.6 * F.g), max(chip * 0.7, gone * (0.6 + 0.3 * F.r)));
  st *= 1.0 - 0.72 * ck; st = mix(st, vec3(0.05, 0.05, 0.055), joint * 0.92);
  alb = mix(st, alb * 0.8, smoothstep(10.0, 13.0, ra) * step(3.5, uPat) * step(uPat, 4.5));
} else {
  float ck = smoothstep(0.30, 0.85, M.b) * smoothstep(0.35, 0.6, A.g);
  alb *= (0.70 + 0.5 * M.r + 0.24 * (F.g - 0.5)); alb *= 1.0 - 0.5 * ck;
  if (uPat > 2.5) { float k2 = 1.0 - smoothstep(0.05, 0.17, raw); float zone = smoothstep(0.50, 0.72, A.r + 0.15 * M.r - 0.05); gEm = vec3(1.3, 0.13, 0.008) * max(k2, ck * 0.8) * zone * (0.45 + 0.4 * sin(uT * 1.7 + M.r * 9.0)); alb *= mix(1.0, 0.5, smoothstep(0.4, 0.7, M.r)); }
}
// 積灰：大片骨灰漂在低處，表面有被風吹出的細紋
float dune = smoothstep(0.62 - uSand * 0.42, 0.86 - uSand * 0.34, A.r * 0.75 + M.r * 0.35);
vec3 dust = vec3(0.40, 0.41, 0.425) * (0.80 + 0.26 * M.r + 0.20 * (F.g - 0.5)) * (0.93 + 0.10 * sin(fW.x * 4.6 + fW.y * 2.2 + M.r * 11.0));
alb = mix(alb, dust, dune * (0.35 + 0.6 * uSand)); relief *= 1.0 - dune * 0.8;
// 水漬與濕地：邊緣一圈鹽垢，中間反天光
float wetF = texture2D(uGr, fW * 0.034 + 0.55).r + (M.r - 0.5) * 0.18; float wet = ss(0.70 - uWet * 0.22, 0.75 - uWet * 0.22, wetF); float rimW = ss(0.655 - uWet * 0.22, 0.695 - uWet * 0.22, wetF) - wet;
alb *= 1.0 - 0.52 * wet; alb += vec3(0.05) * max(0.0, rimW); 
alb *= clamp(1.0 + relief, 0.4, 1.5) * uTint;
// 大尺度光影：斜進來的幾大片天光，其餘沉在影子裡；越靠場邊越暗
vec2 ld = nrm2(uPool.xy); float across = dot(vW, vec2(-ld.y, ld.x)) * uPool.z + uPool.w + (A.r - 0.5) * 1.1; float along = dot(vW, ld);
float shaft = ss(0.06, 0.62, sin(across) * 0.5 + 0.5 + 0.10 * sin(across * 2.3 + 1.0) + 0.06 * sin(along * 0.31));
float cloud = smoothstep(0.30, 0.72, texture2D(uGr, vW * 0.0125 + vec2(uT * 0.0016, 0.21)).r);
float lit = mix(uTone.y, uTone.x, shaft * (0.45 + 0.55 * cloud));
vec2 er = abs(vW) / uHalf; float side = smoothstep(0.62, 1.12, max(er.x, er.y)); lit *= 1.0 - side * 0.55 * uTone.z;
if (uPat > 0.5 && uPat < 1.5) { // 籠巷：頭頂鐵柵的影子只落在光裡
  float b1 = 1.0 - smoothstep(0.08, 0.20, abs(fract((vW.x + vW.y * 0.35) / 1.9) - 0.5) * 1.9); float b2 = 1.0 - smoothstep(0.12, 0.24, abs(fract(vW.y / 4.2 + 0.2) - 0.5) * 4.2);
  lit *= 1.0 - 0.42 * max(b1, b2) * shaft;
}
alb *= lit;
// 貼地飄的灰：一縷一縷橫過地面
float wisp = smoothstep(0.60, 0.92, texture2D(uGr, vec2(vW.x * 0.035 - uT * 0.021, vW.y * 0.10 + 0.05 * sin(vW.x * 0.3 + uT * 0.2))).r * 0.6 + texture2D(uGr, vec2(vW.x * 0.08 - uT * 0.05, vW.y * 0.17)).r * 0.5); gEm += vec3(0.045, 0.052, 0.062) * wisp * (0.35 + 0.65 * shaft);
gEm += vec3(0.035, 0.044, 0.056) * wet * lit * (0.5 + 0.9 * F.r);
vec2 muv = vec2(vW.x / uArea.x + 0.5, 0.5 - vW.y / uArea.y);
vec3 mk = vec3(0.0);
if (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0) {
  mk = max(texture2D(uMarks, muv).rgb * uKeep, texture2D(uFresh, muv).rgb);
  vec2 muu = muv + vec2(-0.00055, 0.0007); float up = max(texture2D(uMarks, muu).g * uKeep, texture2D(uFresh, muu).g);
  float blood = smoothstep(0.02, 0.85, mk.r) * 0.92;
  vec3 bc = mix(vec3(0.15, 0.028, 0.02), vec3(0.052, 0.012, 0.011), smoothstep(0.3, 0.95, mk.r));
  alb = mix(alb, bc * (0.75 + alb * 0.6), blood);
  alb = mix(alb, vec3(0.028), smoothstep(0.03, 0.9, mk.b) * 0.86);
  alb *= 1.0 + clamp(up - mk.g, -0.6, 0.6) * 0.5;
  alb = mix(alb, vec3(0.02, 0.019, 0.02), smoothstep(0.12, 0.8, mk.g) * 0.7);
}
diffuseColor.rgb *= okc(alb);`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += okc(gEm);');
    };
    const geo = new THREE.PlaneGeometry(190, 150).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    // 圖章：整批一次畫進貼圖
    this.sScene = new THREE.Scene();
    this.sCam = new THREE.OrthographicCamera(-AREA_W / 2, AREA_W / 2, AREA_H / 2, -AREA_H / 2, -1, 1);
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4);
    this.cc = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 2), 2);
    q.setAttribute('aA', this.a);
    q.setAttribute('aB', this.b);
    q.setAttribute('aC', this.cc);
    this.sMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: bakeStamps() } },
      vertexShader: `attribute vec4 aA; attribute vec4 aB; attribute vec2 aC; varying vec2 vUv; varying vec3 vC;
void main(){ vec2 p = position.xy * vec2(aC.y, aA.w); float c = cos(aA.z), s = sin(aA.z);
 p = vec2(p.x*c - p.y*s, p.x*s + p.y*c) + vec2(aA.x, -aA.y);
 float cell = aC.x; vUv = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + position.xy * 0.98 + 0.5) / 4.0;
 vC = aB.rgb * aB.a; gl_Position = projectionMatrix * vec4(p, 0.0, 1.0); }`,
      fragmentShader: SAFE + `uniform sampler2D map; varying vec2 vUv; varying vec3 vC;
void main(){ float m = texture2D(map, vUv).r; gl_FragColor = vec4(vC * m, 1.0); }`,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.sMesh = new THREE.Mesh(q, this.sMat);
    this.sMesh.frustumCulled = false;
    this.sScene.add(this.sMesh);
    this.fadeScene = new THREE.Scene();
    const fq = new THREE.Mesh(new THREE.PlaneGeometry(AREA_W, AREA_H), new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelMatrix * vec4(position, 1.0); }',
      fragmentShader: SAFE + 'uniform float k; void main(){ gl_FragColor = vec4(vec3(k), 0.0); }',
      blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    }));
    fq.frustumCulled = false;
    this.fadeQuad = fq;
    this.fadeScene.add(fq);
    this.fadeMat = fq.material;
    this.n = 0;
    this.rand = rng(5);
    this.needClear = true;
  }

  /** 換場景樣式。hw,hh＝場地半寬半高，deck＝高台（場外看得到下面一層） */
  setStyle({ pattern, sand, tint, hw, hh, pits = [], deck = false, mid = [0, 0], pool = [0.6, 0.8, 0.35, 0.5], tone = [1, 0.45, 0.6], wet = 0.3 }) {
    const u = this.style;
    u.uPool.value.set(...pool);
    u.uTone.value.set(...tone);
    u.uWet.value = wet;
    u.uHalf.value.set(hw, hh);
    u.uPat.value = pattern;
    u.uSand.value = sand;
    u.uTint.value.setRGB(tint[0], tint[1], tint[2]);
    u.uMid.value.set(mid[0], mid[1]);
    const w = Math.max(AREA_W, hw * 2 + 10), h = Math.max(24, hh * 2 + 9);
    u.uArea.value.set(w, h);
    Object.assign(this.sCam, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    this.sCam.updateProjectionMatrix();
    this.fadeQuad.scale.set(w / AREA_W, h / AREA_H, 1);
    for (let i = 0; i < 2; i++) pits[i] ? u.uPits.value[i].set(pits[i].x, pits[i].z, pits[i].r) : u.uPits.value[i].set(0, 0, 0);
    u.uDeck.value.set(hw + 1.2, hh + 1.2, deck ? 1 : 0);
    this.size = [hw, hh];
  }

  // 長 sx、寬 sz、角度為世界朝向角（sin a, cos a）
  stamp(cell, x, z, a, sx, sz, r, g, b, k) {
    if (this.n >= MAXS) return;
    const i = this.n++;
    this.a.setXYZW(i, x, z, a - Math.PI / 2, sz);
    this.b.setXYZW(i, r, g, b, k);
    this.cc.setXY(i, cell, sx);
  }

  smear(x, z, a, len, w, k) { this.stamp(Math.floor(this.rand() * 4), x, z, a, len, w, 1, 0, 0, k); }
  splat(x, z, a, size, k = 0.8) { this.stamp(4 + Math.floor(this.rand() * 4), x, z, a, size, size * 0.85, 1, 0, 0, k); }
  crack(x, z, size, k = 1) { this.stamp(8 + Math.floor(this.rand() * 4), x, z, this.rand() * 6.28, size, size, 0, 1, 0, k); }
  crackLine(x, z, a, len, w, k = 1) { this.stamp(12 + Math.floor(this.rand() * 2), x, z, a, len, w, 0, 1, 0, k); }
  scorch(x, z, size, k = 0.7) { this.stamp(14, x, z, this.rand() * 6.28, size, size, 0, 0, 1, k); }
  dirt(x, z, size, k) { this.stamp(15, x, z, 0, size, size, 0, 0, 1, k); }

  clear() {
    this.needClear = true;
    this.n = 0;
  }

  // 刑場本來就有的舊痕
  history() {
    const r = this.rand;
    for (let i = 0; i < 12; i++) this.splat((r() - 0.5) * 32, (r() - 0.5) * 22, r() * 6.28, 1 + r() * 1.8, 0.28);
    for (let i = 0; i < 9; i++) this.crack((r() - 0.5) * 34, (r() - 0.5) * 24, 1.5 + r() * 2.6, 0.5);
    for (let i = 0; i < 12; i++) this.smear((r() - 0.5) * 30, (r() - 0.5) * 20, r() * 6.28, 3 + r() * 3, 0.9, 0.35);
  }

  flush(dt = 0) {
    this.fadeT += dt;
    const fade = this.fadeT > 0.3;
    if (!this.n && !this.needClear && !fade) return;
    const R = this.renderer;
    const prev = R.getRenderTarget();
    const auto = R.autoClear;
    const sh = R.shadowMap.autoUpdate;
    R.autoClear = false;
    R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.rt);
    if (this.needClear) {
      R.setClearColor(0x000000, 1);
      R.clear(true, false, false);
      R.setRenderTarget(this.fresh);
      R.clear(true, false, false);
      R.setRenderTarget(this.rt);
      this.needClear = false;
    }
    if (this.n) {
      this.a.needsUpdate = this.b.needsUpdate = this.cc.needsUpdate = true;
      this.sMesh.geometry.instanceCount = this.n;
      R.render(this.sScene, this.sCam);
      R.setRenderTarget(this.fresh);
      R.render(this.sScene, this.sCam);
      this.n = 0;
    }
    if (fade) {
      this.fadeMat.uniforms.k.value = this.fadeT / 11;
      this.fadeT = 0;
      R.setRenderTarget(this.fresh);
      R.render(this.fadeScene, this.sCam);
    }
    R.setRenderTarget(prev);
    R.autoClear = auto;
    R.shadowMap.autoUpdate = sh;
  }
}
