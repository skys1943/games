// 骨白色刑場地面＋一張整場不消失的戰痕貼圖（R＝血、G＝裂痕、B＝焦痕）。
import * as THREE from 'three';
import { rng } from './palette.js';

const AREA_W = 44;
const AREA_H = 33;
const TILE = 13;

function tileNoise(size, cells, rand) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (x, y) => {
    const u = (x / size) * cells, v = (y / size) * cells;
    const x0 = Math.floor(u), y0 = Math.floor(v);
    let fx = u - x0, fy = v - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => g[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)];
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
}

// 可接縫的石板與骨灰：先做高度圖，再用低角度光烘出立體感
function bakeTile(size) {
  const rand = rng(7);
  const n1 = tileNoise(size, 6, rand), n2 = tileNoise(size, 16, rand), n3 = tileNoise(size, 48, rand), n4 = tileNoise(size, 170, rand);
  const N = 7;
  const pts = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push([(i + 0.18 + rand() * 0.64 + (j % 2) * 0.3) / N, (j + 0.2 + rand() * 0.6) / N, rand(), (rand() - 0.5) * 0.9, (rand() - 0.5) * 0.9]);
  const H = new Float32Array(size * size);
  const S = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const w = (n3(x, y) - 0.5) * 0.022 + (n2(x, y) - 0.5) * 0.03;
      const u = x / size + w, v = y / size - w;
      let d1 = 9, d2 = 9, best = null, bx = 0, by = 0;
      const ci = Math.floor(u * N), cj = Math.floor(v * N);
      for (let oj = -2; oj <= 2; oj++) {
        for (let oi = -2; oi <= 2; oi++) {
          const p = pts[(((cj + oj) % N) + N) % N * N + ((((ci + oi) % N) + N) % N)];
          let dx = u - p[0], dy = v - p[1];
          dx -= Math.round(dx);
          dy -= Math.round(dy);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) { d2 = d1; d1 = d; best = p; bx = dx; by = dy; } else if (d < d2) d2 = d;
        }
      }
      const edge = (d2 - d1) * N;
      const e = Math.min(1, edge / 0.13);
      const sand = Math.min(1, Math.max(0, (n1(x, y) * 0.65 + n2(x, y) * 0.35 - 0.36) / 0.2));
      const stone = e * e * (3 - 2 * e) * 0.9 + (best[3] * bx + best[4] * by) * 2.2 + (n3(x, y) - 0.5) * 0.34;
      const dust = 0.72 + (n2(x, y) - 0.5) * 0.36 + (n3(x, y) - 0.5) * 0.2;
      const grit = (n4(x, y) - 0.5) * 0.16;
      H[y * size + x] = stone * (1 - sand) + dust * sand + grit;
      S[y * size + x] = (0.8 + best[2] * 0.22) * (1 - sand) + 1.04 * sand - (1 - e) * 0.42 * (1 - sand) + (n1(x, y) - 0.5) * 0.12;
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const k = size / 1024 * 3.6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const gx = H[i] - H[y * size + ((x + 1) % size)];
      const gy = H[i] - H[((y + 1) % size) * size + x];
      const lit = 1 + (-gx * 0.75 - gy * 0.7) * k;
      const v = Math.max(0.1, Math.min(1.35, S[i] * Math.max(0.35, Math.min(1.4, lit)))) * 186;
      img.data[i * 4] = v * 1.0;
      img.data[i * 4 + 1] = v * 0.972;
      img.data[i * 4 + 2] = v * 0.925;
      img.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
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
    this.mat = new THREE.MeshLambertMaterial({ map: bakeTile(quality === 'low' ? 512 : 1024) });
    // 場景樣式：石板花樣、灰土比例、色調、井口挖空、石台邊界
    this.style = { uPat: { value: 0 }, uSand: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uArea: { value: new THREE.Vector2(AREA_W, AREA_H) }, uPits: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uDeck: { value: new THREE.Vector3() }, uT: { value: 0 }, uMid: { value: new THREE.Vector2() } };
    this.scroll = { value: new THREE.Vector3() }; // 標題：地面流動量；戰鬥時為 0
    this.mat.onBeforeCompile = (s) => {
      s.uniforms.uMarks = { value: this.rt.texture };
      Object.assign(s.uniforms, this.style);
      s.uniforms.uScroll = this.scroll;
      s.uniforms.uFresh = { value: this.fresh.texture };
      s.uniforms.uKeep = this.keep;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uMarks; uniform sampler2D uFresh; uniform float uKeep; varying vec2 vW; uniform vec3 uScroll; uniform float uPat; uniform float uSand; uniform vec3 uTint; uniform vec2 uArea; uniform vec3 uPits[2]; uniform vec3 uDeck; uniform float uT; uniform vec2 uMid; vec3 gEm;
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
 vec4 h = fract(sin(vec4(dot(i,vec2(12.9,78.2)),dot(i+vec2(1,0),vec2(12.9,78.2)),dot(i+vec2(0,1),vec2(12.9,78.2)),dot(i+1.0,vec2(12.9,78.2))))*43758.5);
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }`)
        .replace('#include <map_fragment>', `for (int i = 0; i < 2; i++) if (uPits[i].z > 0.0 && distance(vW, uPits[i].xy) < uPits[i].z) discard;
if (uDeck.z > 0.0 && (abs(vW.x) > uDeck.x || abs(vW.y) > uDeck.y)) discard;
gEm = vec3(0.0);
vec2 fW = vW + uScroll.xy;
vec2 tuv = fW / ${TILE.toFixed(1)};
vec3 alb = texture2D(map, tuv).rgb;
float raw = dot(alb, vec3(0.333));
float sandy = uSand * smoothstep(0.25, 0.6, vn(fW * 0.21 + 4.0) + uSand * 0.35);
alb = mix(alb, vec3(0.47, 0.455, 0.425) * (0.86 + 0.28 * vn(fW * 2.3)) * (0.96 + 0.08 * sin(fW.x * 5.0 + fW.y * 2.4 + vn(fW * 0.7) * 6.0)), sandy);
if (uPat > 0.5) {
  float jt = 1.0; float id = 0.0; vec2 jw = fW + (vn(fW * 3.0) - 0.5) * 0.045;
  if (uPat < 1.5) { float ro = floor(jw.y / 1.05); vec2 q = vec2(jw.x / 2.3 + mod(ro, 2.0) * 0.5, jw.y / 1.05); vec2 f = abs(fract(q) - 0.5); jt = min((0.5 - f.x) * 2.3, (0.5 - f.y) * 1.05); id = fract(sin(dot(floor(q), vec2(12.9, 78.2))) * 43758.5); }
  else if (uPat > 3.5 && uPat < 4.5) { vec2 pc = jw - uMid; float ra = length(pc); float ri = floor(ra / 1.25); float cnt = floor(ri * 4.0 + 6.0); float an = atan(pc.x, pc.y) / 6.2832 * cnt + ri * 0.37; jt = min((0.5 - abs(fract(ra / 1.25) - 0.5)) * 1.25, (0.5 - abs(fract(an) - 0.5)) * 6.28 * ra / cnt); id = fract(sin(ri * 12.9 + floor(an) * 78.2) * 43758.5); jt = mix(jt, 1.0, smoothstep(10.0, 13.0, ra)); }
  else if (uPat > 4.5) { float ro = floor(jw.y / 2.2); vec2 q = vec2(jw.x / 3.4 + mod(ro, 2.0) * 0.5, jw.y / 2.2); vec2 f = abs(fract(q) - 0.5); jt = min((0.5 - f.x) * 3.4, (0.5 - f.y) * 2.2) * 0.8; id = fract(sin(dot(floor(q), vec2(12.9, 78.2))) * 43758.5); }
  if (uPat < 1.5 || uPat > 3.5) { alb = mix(alb, vec3(raw * 0.5 + 0.21) * vec3(1.0, 0.975, 0.93), 0.45) * (0.82 + 0.32 * id); alb *= 1.0 - 0.78 * (1.0 - smoothstep(0.02, 0.075, jt)); alb *= 1.0 + 0.16 * smoothstep(0.16, 0.08, jt) * smoothstep(0.05, 0.08, jt); }
  else if (uPat < 3.5 && uPat > 2.5) { float ck = 1.0 - smoothstep(0.05, 0.17, raw); float zone = smoothstep(0.52, 0.80, vn(fW * 0.19 + 2.0)); gEm = vec3(1.9, 0.20, 0.012) * ck * zone * (0.55 + 0.45 * sin(uT * 1.7 + vn(fW * 0.6) * 9.0)); alb *= mix(1.0, 0.62, smoothstep(0.4, 0.75, vn(fW * 0.33 + 7.0))); }
}
alb *= uTint;
float mac = vn(fW * 0.13) * 0.6 + vn(fW * 0.37 + 9.0) * 0.4;
alb *= 0.80 + mac * 0.42;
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
float edge = smoothstep(13.0, 23.0, length(vW * vec2(0.74, 1.0)));
alb *= 1.0 - edge * 0.22;
diffuseColor.rgb *= alb;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;');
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
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vC;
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
      fragmentShader: 'uniform float k; void main(){ gl_FragColor = vec4(vec3(k), 0.0); }',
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
  setStyle({ pattern, sand, tint, hw, hh, pits = [], deck = false, mid = [0, 0] }) {
    const u = this.style;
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
