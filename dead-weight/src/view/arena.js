// 刑場：場內道具、場外的樁牆與城牆剪影、鏡頭前失焦的鐵鉤與枯枝。
import * as THREE from 'three';
import { SAFE } from './safe.js';
import { grime } from './grime.js';
import { Mesher } from './mesher.js';
import { rng, FOG } from './palette.js';
import { planarShadowMaterial } from './figures.js';
import { buildScene, hazardTrim } from './scenes.js';

const W = 0x2e2826, W2 = 0x3d3530, ST = 0x9a968d, ST2 = 0x7d7a73, IR = 0x2c2d32, BONE = 0xc9bfaa;

function chainDown(m, x, y, z, len) {
  for (let i = 0; i * 0.15 < len; i++) m.box(0, 0.075, 0.13, 0.03, { p: [x, y - i * 0.15, z], r: [0, (i % 2) * 1.57, 0], c: IR, em: 0.25, rough: 0 });
}

// 掛著的死人（場景用，姿勢固定）
function hanged(m, x, y, z, a, s = 1) {
  const c = 0x1f1d21;
  const q = (px, py, pz) => [x + (px * Math.cos(a) + pz * Math.sin(a)) * s, y + py * s, z + (-px * Math.sin(a) + pz * Math.cos(a)) * s];
  m.ball(0, 0.11 * s, 0.14 * s, 0.12 * s, { p: q(0.04, -0.1, 0.05), c: 0x8f8778 });
  m.box(0, 0.36 * s, 0.6 * s, 0.2 * s, { p: q(0, -0.55, 0), r: [0, a, 0], c, taper: 1.3 });
  m.box(0, 0.4 * s, 0.6 * s, 0.24 * s, { p: q(0, -1.05, 0), r: [0, a, 0], c: 0x29252a, taper: 0.7, rough: 0.05 });
  for (const k of [1, -1]) {
    m.box(0, 0.07 * s, 0.76 * s, 0.07 * s, { p: q(k * 0.23, -0.66, 0.02), r: [0, a, k * 0.06], c });
    m.box(0, 0.1 * s, 0.74 * s, 0.1 * s, { p: q(k * 0.09, -1.55, 0.02), r: [0, a, k * 0.03], c });
    m.box(0, 0.09 * s, 0.09 * s, 0.2 * s, { p: q(k * 0.09, -1.95, 0.05), r: [0.7, a, 0], c });
  }
}

const PROPS = {
  pillar(m, p, r) {
    const h = 1.7 + r() * 1.6;
    m.cyl(0, p.r * 1.3, p.r * 1.42, 0.34, 8, { p: [p.x, 0.17, p.z], c: ST2, rough: 0.05 });
    m.add(0, new THREE.CylinderGeometry(p.r * 0.94, p.r, h, 9, 4), {
      p: [p.x, h / 2 + 0.3, p.z], r: [0, r() * 3, 0], c: ST, rough: 0.02,
      shape: (v) => { if (v.y > h * 0.45) v.y += Math.sin(Math.atan2(v.z, v.x) * 2 + 1) * 0.16 + (v.x > 0 ? 0.16 : -0.14); },
    });
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.28, d = p.r + 0.3 + r() * 0.8, s = 0.12 + r() * 0.24;
      m.box(0, s * 1.6, s, s * 1.2, { p: [p.x + Math.sin(a) * d, s * 0.4, p.z + Math.cos(a) * d], r: [r(), r() * 6, r()], c: ST2, rough: 0.05 });
    }
    // 柱上的鐐銬
    m.cyl(0, p.r * 1.04, p.r * 1.04, 0.1, 9, { p: [p.x, 1.25, p.z], c: IR, em: 0.25, rough: 0 });
    chainDown(m, p.x + p.r * 0.75, 1.2, p.z + p.r * 0.75, 0.9);
  },
  gallows(m, p, r) {
    const a = p.a || 0, h = 4.3;
    const dir = Math.abs(p.x) > 1 ? -Math.sign(p.x) : 1;
    m.box(0, 0.26, h, 0.26, { p: [p.x, h / 2, p.z], r: [0, a, 0], c: W, taper: 0.85, rough: 0.02 });
    m.box(0, 2.7, 0.2, 0.22, { p: [p.x + dir * 1.0, h - 0.2, p.z], c: W2, rough: 0.02 });
    m.box(0, 0.13, 1.5, 0.13, { p: [p.x + dir * 0.55, h - 0.75, p.z], r: [0, 0, -dir * 0.8], c: W });
    for (let i = 0; i < 4; i++) m.box(0, 0.16, 0.2, 1.3 - i * 0.08, { p: [p.x, 0.1, p.z], r: [0, a + (i * Math.PI) / 4, 0], c: W2, rough: 0.03 });
    m.cyl(0, 0.024, 0.024, 0.9, 4, { p: [p.x + dir * 1.95, h - 0.7, p.z], c: 0x6d6250, rough: 0 });
    hanged(m, p.x + dir * 1.95, h - 1.12, p.z, 0.6 + r() * 2, 0.98);
  },
  stump(m, p, r) {
    const R = Math.max(0.35, p.r || 0.5);
    m.cyl(0, R * 0.95, R * 1.15, 0.62, 9, { p: [p.x, 0.31, p.z], c: W2, rough: 0.05 });
    m.cyl(0, R * 0.8, R * 0.85, 0.05, 9, { p: [p.x, 0.65, p.z], c: 0x8d7f6b, rough: 0.01 });
    // 卡著的行刑斧與一顆頭
    m.cyl(0, 0.035, 0.04, 1.15, 5, { p: [p.x + 0.34, 1.12, p.z - 0.06], r: [0.2, 0, -0.72], c: W, rough: 0 });
    m.box(0, 0.44, 0.34, 0.05, { p: [p.x - 0.04, 0.76, p.z], r: [0, 0, 0.18], c: 0x8a8c92, rough: 0.01 });
    m.ball(0, 0.13, 0.14, 0.15, { p: [p.x + R + 0.25, 0.12, p.z + 0.3], r: [0.4, r() * 6, 0.6], c: BONE });
  },
  cage(m, p, r) {
    const R = Math.max(0.6, p.r || 0.8), h = 2.1;
    m.cyl(0, R * 1.05, R * 1.1, 0.16, 10, { p: [p.x, 0.08, p.z], c: IR, em: 0.25 });
    m.cyl(0, R * 1.02, R * 1.02, 0.09, 10, { p: [p.x, h * 0.55, p.z], c: IR, em: 0.25, open: true, rough: 0 });
    m.cyl(0, 0.12, R * 1.03, 0.4, 10, { p: [p.x, h + 0.18, p.z], c: IR, em: 0.25, open: true, rough: 0 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      if (i === 3) continue;
      m.box(0, 0.055, h, 0.055, { p: [p.x + Math.sin(a) * R, h / 2, p.z + Math.cos(a) * R], r: [i === 4 ? 0.1 : 0, a, 0], c: IR, em: 0.25, rough: 0 });
    }
    chainDown(m, p.x, h + 0.9, p.z, 0.6);
    hanged(m, p.x, 1.55, p.z - R * 0.35, r() * 1.2 - 0.6, 0.78);
  },
};

function outskirts(hw, hh) {
  const m = new Mesher();
  const r = rng(99);
  const X = hw + 1.3, Z = hh + 1.3;
  // 場邊：削尖的木樁與矮石牆，靠鏡頭那側壓低
  const per = [];
  for (let x = -X; x <= X; x += 0.62) per.push([x, -Z, 0], [x, Z, 1]);
  for (let z = -Z; z <= Z; z += 0.62) per.push([-X, z, 2], [X, z, 2]);
  for (const [x, z, side] of per) {
    if (r() < 0.13) continue;
    const near = side === 1;
    const h = near ? 0.35 + r() * 0.35 : 1.3 + r() * 1.3;
    const px = x + (r() - 0.5) * 0.3, pz = z + (r() - 0.5) * 0.5;
    m.cyl(0, 0.02, 0.13 + r() * 0.06, h, 5, { p: [px, h / 2, pz], r: [(r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35], c: r() < 0.5 ? W : W2, rough: 0.02 });
    if (!near && r() < 0.09) m.ball(0, 0.13, 0.15, 0.15, { p: [px, h + 0.02, pz], c: BONE });
  }
  for (let i = 0; i < 46; i++) {
    const far = i % 3 !== 0;
    const x = (r() - 0.5) * 2 * (X + 6), z = far ? -Z - 0.8 - r() * 4 : Z + 0.6 + r() * 2;
    const s = 0.3 + r() * 0.8;
    m.box(0, s * 1.7, s, s * 1.2, { p: [x, s * 0.3, z], r: [r() * 0.5, r() * 6, r() * 0.5], c: r() < 0.5 ? ST : ST2, rough: 0.09 });
  }
  // 場外一排排絞架與輪刑柱
  for (let i = 0; i < 9; i++) {
    const x = -26 + i * 6.4 + r() * 2, z = -Z - 5 - r() * 7;
    if (i % 3 === 1) {
      m.cyl(0, 0.08, 0.12, 6.4, 5, { p: [x, 3.2, z], c: W, rough: 0.02 });
      m.cyl(0, 1.0, 1.0, 0.12, 12, { p: [x, 6.4, z], c: W, open: true, rough: 0 });
      for (let k = 0; k < 4; k++) m.box(0, 2, 0.08, 0.08, { p: [x, 6.4, z], r: [0, k * 0.785, 0], c: W, rough: 0 });
      hanged(m, x + 0.8, 6.3, z, r() * 6, 0.95);
    } else PROPS.gallows(m, { x, z, a: 0 }, r);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) PROPS.gallows(m, { x: s * (X + 4 + r() * 3), z: -8 + i * 8 + r() * 2, a: 0 }, r);
  // 堆起來的死人（場外小丘）
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (X + 1.6 + r() * 1.6), z = (r() - 0.5) * 20;
    m.box(0, 0.36, 1.3, 0.24, { p: [x, 0.2 + r() * 0.4, z], r: [1.5, r() * 6, 0], c: 0x27242a, taper: 0.6, rough: 0.05 });
    m.ball(0, 0.12, 0.13, 0.13, { p: [x + r() - 0.5, 0.35 + r() * 0.3, z + r() - 0.5], c: BONE });
    m.box(0, 0.07, 0.7, 0.07, { p: [x + r() - 0.5, 0.5, z], r: [r() - 0.5, 0, r() * 2 - 1], c: 0x8b8272 });
  }
  return m;
}

// 標題專用的背景樁牆：可左右接續循環，鏡頭跟著人走時往左流
const LOOP = 38.44;
function titleRow() {
  const m = new Mesher();
  const r = rng(31);
  for (let x = 0; x < LOOP - 0.1; x += 0.62) {
    if (r() < 0.13) continue;
    const h = 1.3 + r() * 1.3, z = -13.3 + (r() - 0.5) * 0.5;
    m.cyl(0, 0.02, 0.13 + r() * 0.06, h, 5, { p: [x, h / 2, z], r: [(r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35], c: r() < 0.5 ? W : W2, rough: 0.02 });
    if (r() < 0.09) m.ball(0, 0.13, 0.15, 0.15, { p: [x, h + 0.02, z], c: BONE });
  }
  for (let i = 0; i < 22; i++) {
    const s = 0.3 + r() * 0.8;
    m.box(0, s * 1.7, s, s * 1.2, { p: [r() * LOOP, s * 0.3, -14.1 - r() * 4], r: [r() * 0.5, r() * 6, r() * 0.5], c: r() < 0.5 ? ST : ST2, rough: 0.09 });
  }
  for (let i = 0; i < 6; i++) {
    const x = 3 + i * 6.4 + r() * 1.6, z = -18.5 - r() * 6;
    if (i % 3 === 1) {
      m.cyl(0, 0.08, 0.12, 6.4, 5, { p: [x, 3.2, z], c: W, rough: 0.02 });
      m.cyl(0, 1.0, 1.0, 0.12, 12, { p: [x, 6.4, z], c: W, open: true, rough: 0 });
      hanged(m, x + 0.8, 6.3, z, r() * 6, 0.95);
    } else PROPS.gallows(m, { x, z, a: 0 }, r);
  }
  return m;
}

// 遠景城牆：平塗剪影，兩層，越遠越淡
function skyline() {
  const g = new THREE.Group();
  const layer = (z, base, amp, col, seed, step, gap) => {
    const r = rng(seed);
    const sh = new THREE.Shape();
    sh.moveTo(-130, -2);
    let x = -130;
    while (x < 130) {
      const tower = r() < 0.24 && !(x > gap - 26 && x < gap + 20);
      const w = tower ? step * 0.7 : step * (1 + r());
      const h = base + (tower ? amp * (0.7 + r()) : r() * amp * 0.12);
      if (tower) {
        sh.lineTo(x, h);
        if (r() < 0.5) sh.lineTo(x + w / 2, h + amp * 0.6);
        sh.lineTo(x + w, h);
      } else {
        for (let k = 0; k < w; k += 1.6) {
          sh.lineTo(x + k, h);
          sh.lineTo(x + k + 0.8, h);
          sh.lineTo(x + k + 0.8, h - 0.8);
          sh.lineTo(x + k + 1.6, h - 0.8);
        }
      }
      x += w;
    }
    sh.lineTo(130, -2);
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.ShaderMaterial({
      fog: false, uniforms: { a: { value: new THREE.Color(col) }, b: { value: new THREE.Color(FOG) }, h: { value: base } },
      vertexShader: 'varying float y; void main(){ y = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SAFE + `uniform vec3 a; uniform vec3 b; uniform float h; varying float y;
void main(){ gl_FragColor = vec4(mix(b, a, ss(-1.0, h * 1.1, y)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      side: THREE.DoubleSide,
    }));
    mesh.position.z = z;
    g.add(mesh);
  };
  // 太陽前面不放塔樓，讓人影壓在日輪上
  layer(-62, 12, 15, 0x8a8a8c, 5, 9, 28);
  layer(-46, 6.5, 9, 0x626266, 14, 7, 21);
  return g;
}

function blurTex(draw, blur) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  // 用多次偏移疊出失焦，不依賴 ctx.filter（iOS 不支援）
  const src = document.createElement('canvas');
  src.width = src.height = 256;
  const s = src.getContext('2d');
  s.strokeStyle = s.fillStyle = '#000';
  s.lineCap = 'round';
  draw(s);
  const N = 28;
  x.globalAlpha = 1 / 7;
  for (let i = 0; i < N; i++) {
    const a = i * 2.4, d = blur * Math.sqrt((i + 0.5) / N);
    x.drawImage(src, Math.cos(a) * d, Math.sin(a) * d);
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

export function makeForeground(camera) {
  const grp = new THREE.Group();
  const hookTex = blurTex((s) => {
    s.lineWidth = 10;
    for (let y = -4; y < 120; y += 24) {
      s.beginPath();
      s.ellipse(128, y + 10, (y / 24) % 2 < 1 ? 9 : 3, 15, 0, 0, 7);
      s.stroke();
    }
    s.lineWidth = 17;
    s.beginPath();
    s.moveTo(128, 120);
    s.lineTo(128, 160);
    s.arc(98, 172, 38, -0.3, 2.7);
    s.stroke();
  }, 4);
  const branchTex = blurTex((s) => {
    const br = (x, y, a, l, w) => {
      if (l < 9) return;
      s.lineWidth = w;
      s.beginPath();
      s.moveTo(x, y);
      const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
      s.lineTo(nx, ny);
      s.stroke();
      br(nx, ny, a + 0.35, l * 0.72, w * 0.68);
      br(nx, ny, a - 0.5, l * 0.64, w * 0.6);
    };
    br(4, 30, 0.45, 70, 14);
  }, 4);
  const mk = (tex, w, h, o) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0x121115, transparent: true, opacity: o, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    m.renderOrder = 90;
    grp.add(m);
    return m;
  };
  const hook = mk(hookTex, 0.15, 0.15, 0.8);
  const hook2 = mk(hookTex, 0.09, 0.09, 0.7);
  const branch = mk(branchTex, 0.2, 0.2, 0.75);
  camera.add(grp);
  return {
    grp,
    layout(halfW, halfH, menu) {
      const s = menu ? 1.7 : 1;
      hook.scale.setScalar(s);
      hook2.scale.setScalar(s);
      branch.scale.setScalar(s);
      // 戰鬥時避開左上、右上的介面：鐵鉤掛在上緣中間偏右，枯枝伸在左緣中段
      hook.position.set(halfW * (menu ? 0.95 : 0.42), halfH - (menu ? 0.1 : 0.035), -1);
      hook2.position.set(halfW * (menu ? 0.84 : 0.37), halfH - (menu ? 0.05 : 0.012), -1);
      branch.position.set(-halfW + 0.07 * s - (menu ? 0 : 0.035), menu ? halfH - 0.05 * s : halfH * 0.2, -1);
    },
    update(t) {
      hook.rotation.z = Math.sin(t * 0.7) * 0.05;
      hook2.rotation.z = Math.sin(t * 0.9 + 1) * 0.07;
      branch.rotation.z = Math.sin(t * 0.5) * 0.012;
    },
  };
}

// 天空：霧裡一團低垂的白日，把遠景與人影推成剪影
function sky() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(420, 150), new THREE.ShaderMaterial({
    uniforms: { b: { value: new THREE.Color(FOG) } }, depthWrite: false,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: SAFE + `uniform vec3 b; varying vec2 p;
float h(vec2 q){ return fract(sin(dot(q, vec2(12.98, 78.23))) * 43758.5); }
float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y); }
void main(){ float y = p.y + 62.0; vec2 s = p - vec2(45.0, -46.0); float d = length(s);
 float cl = n(p * vec2(0.03, 0.10)) * 0.6 + n(p * vec2(0.08, 0.26)) * 0.4;
 vec3 c = mix(b, vec3(0.16, 0.17, 0.20), smoothstep(2.0, 48.0, y + (cl - 0.5) * 30.0 - s.x * 0.10));
 c += vec3(0.62, 0.56, 0.46) * exp(-d * 0.042) * (0.65 + 0.5 * cl); c = mix(c, vec3(1.6, 1.5, 1.32), fall(11.1, 11.6, d) * 0.8);
 gl_FragColor = vec4(okc(c), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  m.position.set(0, 60, -90);
  m.renderOrder = -5;
  return m;
}

// 牆、柱、樁、道具共用的材質：大塊汙漬、顆粒、直向水痕、牆腳潮黑、頂面積灰；鐵件另外反光
const DET_V = `attribute float aEm; varying vec3 vWp; varying float vMetal;`;
const DET_C = `vec3 fN = nrm(cross(dFdx(vWp), dFdy(vWp))); vec3 aN = abs(fN);
vec2 tq = aN.y > aN.x && aN.y > aN.z ? vWp.xz : aN.x > aN.z ? vWp.zy : vWp.xy;
vec4 t1 = texture2D(uGr, tq * 0.11 + 0.13), t2 = texture2D(uGr, tq * 0.47 + 0.6), t3 = texture2D(uGr, vec2(tq.y * 0.05 + 0.2, tq.x * 0.35));
float grain = (0.52 + 0.62 * t1.r) * (0.80 + 0.40 * t2.g) * (0.86 + 0.28 * t3.a); float low = 1.0 - smoothstep(-0.1, 1.5, vWp.y); float topD = smoothstep(0.55, 0.95, aN.y) * smoothstep(0.35, 0.6, t1.r + t2.r * 0.3);
float crk = smoothstep(0.5, 0.95, t1.b); float rs = smoothstep(0.38, 0.62, t1.g * 0.4 + t2.r * 0.6);
if (vMetal > 0.5) diffuseColor.rgb = mix(vec3(0.052, 0.056, 0.064), vec3(0.135, 0.055, 0.026), rs * 0.8) * (0.6 + 0.8 * t2.g);
else { diffuseColor.rgb *= grain * (1.0 - 0.45 * low) * (1.0 - 0.5 * crk) * uGain; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.31, 0.33) * uGain, topD * 0.35); }`;
// 背光面補一點冷光，朝鏡頭的石牆與門柱才看得出材質
const FILL = `outgoingLight += diffuseColor.rgb * vec3(0.86, 0.96, 1.14) * (0.16 + 0.62 * clamp(normal.z, 0.0, 1.0)) * 0.62;
if (vMetal > 0.5) { vec3 vv = nrm(vViewPosition); vec3 rf = reflect(-vv, normal); outgoingLight += (vec3(0.75, 0.86, 1.0) * spow(max(0.0, dot(rf, nrm(vec3(-0.35, 0.8, 0.45)))), 14.0) * 0.55 + vec3(0.08, 0.095, 0.12) * smoothstep(0.0, 1.0, rf.y)) * (1.0 - rs * 0.7) * (0.4 + 0.9 * t2.g); }
outgoingLight = okc(outgoingLight);
#include <opaque_fragment>`;
const GAIN = { value: 1 };
function detail(s, fragExtra = '') {
  s.uniforms.uGr = { value: grime() };
  s.uniforms.uGain = GAIN;
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DET_V}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xyz; vMetal = aEm > 0.1 && aEm < 0.5 ? 1.0 : 0.0;');
  s.fragmentShader = SAFE + s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying float vMetal; uniform sampler2D uGr; uniform float uGain;')
    .replace('#include <color_fragment>', `#include <color_fragment>\n${fragExtra}\n${DET_C}`).replace('#include <opaque_fragment>', FILL);
}

export class Arena {
  constructor(scene, sun) {
    this.scene = scene;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (s) => detail(s);
    this.planar = planarShadowMaterial('', 'vec4 p = vec4(position, 1.0);', {});
    this.planar.uniforms.uSun.value = sun;
    this.out = null; // 原刑場的佈景，用到才建
    scene.add(skyline(), sky());
    const row = titleRow().build(false);
    this.rows = [0, 1, 2].map(() => {
      const o = new THREE.Mesh(row, this.mat);
      o.castShadow = true;
      o.frustumCulled = false;
      o.visible = false;
      scene.add(o);
      return o;
    });
    this.key = '';
    // 道具各自淡出：頂點帶編號，著色器用網點溶掉
    this.fades = new Float32Array(32).fill(1);
    this.boxes = [];
    // 兩份材質：一份只畫沒淡出的，一份把淡出的畫成真半透明（先寫深度，內部不會透出來）
    const patch = (mat, fade) => {
      mat.onBeforeCompile = (s) => {
        s.uniforms.uFade = { value: this.fades };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aProp; uniform float uFade[32]; varying float vFade;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = uFade[int(aProp + 0.5)];');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;');
        detail(s, fade ? 'if (vFade >= 0.985) discard; diffuseColor.a = vFade;' : 'if (vFade < 0.985) discard;');
      };
      mat.customProgramCacheKey = () => (fade ? 'prop-fade' : 'prop');
      return mat;
    };
    this.propMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false);
    this.propFade = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true }), true);
    this.propPre = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), true);
    this.props = null;
  }

  /** 換場：建新場外佈景、釋放舊的。theme 為 'field' 時用原本的刑場 */
  setScene(theme, arena, doors) {
    for (const o of [this.set, this.shade, this.shadeFlat, this.lower]) if (o) {
      this.scene.remove(o);
      o.geometry.dispose();
    }
    this.set = this.shade = this.shadeFlat = this.lower = null;
    this.theme = theme;
    if (theme === 'field') {
      if (!this.out) {
        this.out = new THREE.Mesh(outskirts(17, 12).build(false), this.mat);
        this.out.castShadow = this.out.receiveShadow = true;
        this.scene.add(this.out);
      }
      return null;
    }
    const b = buildScene(theme, arena.hw, arena.hh, doors);
    this.set = new THREE.Mesh(b.mesh.build(false), this.mat);
    this.set.castShadow = this.set.receiveShadow = true;
    this.set.frustumCulled = false;
    this.scene.add(this.set);
    if (b.shadow.pos.length) {
      // 只留影子的東西：頭頂的鐵柵與枝條
      this.ghost ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      this.shade = new THREE.Mesh(b.shadow.build(false), this.ghost);
      this.shade.castShadow = true;
      this.shade.frustumCulled = false;
      this.shadeFlat = new THREE.Mesh(this.shade.geometry, this.planar);
      this.shadeFlat.renderOrder = 2;
      this.shadeFlat.frustumCulled = false;
      this.scene.add(this.shade, this.shadeFlat);
    }
    if (b.low) {
      this.lowMat ||= new THREE.MeshLambertMaterial({ color: 0x5f5b56 });
      this.lower = new THREE.Mesh(new THREE.PlaneGeometry(190, 150).rotateX(-Math.PI / 2), this.lowMat);
      this.lower.position.y = b.low;
      this.lower.receiveShadow = true;
      this.scene.add(this.lower);
    }
    delete b.mesh;
    return b;
  }

  setProps(arena, staged) {
    // 會壞的（籠、絞架、火盆）由 stage.js 逐件畫，這裡只合併不會動的
    const list = (arena?.props || []).filter((p) => p.kind !== 'gibbet' && p.kind !== 'brazier' && !(p.kind === 'cage' && (staged || p.hp !== undefined)));
    for (const o of [this.props, this.propShadow, this.propA, this.propB]) if (o) this.scene.remove(o);
    this.props?.geometry.dispose();
    const m = new Mesher();
    const r = rng(17);
    const ids = [];
    this.boxes = [];
    this.fades.fill(1);
    const trim = arena?.hazards?.length;
    if (trim) {
      hazardTrim(m, arena.hazards);
      while (ids.length < m.pos.length / 3) ids.push(31);
    }
    list.forEach((p, i) => {
      (PROPS[p.kind] || PROPS.stump)(m, p, r);
      const k = Math.min(30, i);
      while (ids.length < m.pos.length / 3) ids.push(k);
      const dir = Math.abs(p.x) > 1 ? -Math.sign(p.x) : 1;
      const tall = { gallows: 4.4, pillar: 3.2, cage: 3, stump: 1.2 }[p.kind] || 1.5;
      const w = p.kind === 'gallows' ? 1.7 : (p.r || 0.6) + 0.5;
      this.boxes.push({ x: p.x + (p.kind === 'gallows' ? dir * 1.0 : 0), z: p.z, w, tall });
    });
    if (!m.pos.length) { this.props = null; return; }
    const geo = m.build(false);
    geo.setAttribute('aProp', new THREE.Float32BufferAttribute(ids, 1));
    this.props = new THREE.Mesh(geo, this.propMat);
    this.props.castShadow = this.props.receiveShadow = true;
    this.props.frustumCulled = false;
    this.propShadow = new THREE.Mesh(this.props.geometry, this.planar);
    this.propShadow.renderOrder = 2;
    this.propShadow.frustumCulled = false;
    this.propA = new THREE.Mesh(geo, this.propPre);
    this.propB = new THREE.Mesh(geo, this.propFade);
    this.propA.renderOrder = 7;
    this.propB.renderOrder = 8;
    this.propB.receiveShadow = true;
    for (const o of [this.propA, this.propB]) o.frustumCulled = o.visible = false;
    this.scene.add(this.props, this.propShadow, this.propA, this.propB);
  }

  // 人站在道具後面（螢幕上被蓋住）時，把那件道具溶成剪影
  occlude(g, dt) {
    const k = 1 - Math.exp(-9 * dt);
    const n = Math.min(31, this.boxes.length);
    let any = false;
    for (let i = 0; i < n; i++) {
      const b = this.boxes[i];
      const hid = (o, pad) => o.z < b.z + 0.1 && o.z > b.z - b.tall * 0.95 - pad && Math.abs(o.x - b.x) < b.w + pad;
      let on = hid(g.player, 0.35);
      for (let j = 0; j < g.enemies.length && !on; j++) on = hid(g.enemies[j], 0.1);
      for (let j = 0; j < g.corpses.length && !on; j++) on = hid(g.corpses[j], 0);
      this.fades[i] += ((on ? 0.26 : 1) - this.fades[i]) * k;
      if (!on && this.fades[i] > 0.98) this.fades[i] = 1;
      any ||= this.fades[i] < 0.985;
    }
    if (this.propA) this.propA.visible = this.propB.visible = any;
  }

  flow(x) {
    const s = ((x % LOOP) + LOOP) % LOOP;
    this.rows.forEach((o, i) => { o.position.x = -36 - s + i * LOOP; });
  }

  setGain(v) { GAIN.value = v; }

  update(menu, flat) {
    if (this.out) this.out.visible = !menu && (this.theme || 'field') === 'field';
    for (const o of [this.set, this.lower, this.shade]) if (o) o.visible = !menu;
    if (this.shadeFlat) this.shadeFlat.visible = !menu && flat;
    for (const o of this.rows) o.visible = menu;
    if (this.props) {
      this.props.visible = !menu;
      this.propShadow.visible = !menu && flat;
      if (menu) this.propA.visible = this.propB.visible = false;
    }
  }
}
