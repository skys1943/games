// 刑場：場內道具、場外的樁牆與城牆剪影、鏡頭前失焦的鐵鉤與枯枝。
import * as THREE from 'three';
import { Mesher } from './mesher.js';
import { rng, FOG } from './palette.js';
import { planarShadowMaterial } from './figures.js';

const W = 0x2e2826, W2 = 0x3d3530, ST = 0x9a968d, ST2 = 0x7d7a73, IR = 0x2c2d32, BONE = 0xc9bfaa;

function chainDown(m, x, y, z, len) {
  for (let i = 0; i * 0.15 < len; i++) m.box(0, 0.075, 0.13, 0.03, { p: [x, y - i * 0.15, z], r: [0, (i % 2) * 1.57, 0], c: IR, rough: 0 });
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
      p: [p.x, h / 2 + 0.3, p.z], r: [0, r() * 3, 0], c: ST, rough: 0.04,
      shape: (v) => { if (v.y > h * 0.45) v.y += Math.sin(Math.atan2(v.z, v.x) * 2 + 1) * 0.34 + (v.x > 0 ? 0.3 : -0.25); },
    });
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.28, d = p.r + 0.3 + r() * 0.8, s = 0.12 + r() * 0.24;
      m.box(0, s * 1.6, s, s * 1.2, { p: [p.x + Math.sin(a) * d, s * 0.4, p.z + Math.cos(a) * d], r: [r(), r() * 6, r()], c: ST2, rough: 0.05 });
    }
    // 柱上的鐐銬
    m.cyl(0, p.r * 1.04, p.r * 1.04, 0.1, 9, { p: [p.x, 1.25, p.z], c: IR, rough: 0 });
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
    m.cyl(0, R * 1.05, R * 1.1, 0.16, 10, { p: [p.x, 0.08, p.z], c: IR });
    m.cyl(0, R * 1.02, R * 1.02, 0.09, 10, { p: [p.x, h * 0.55, p.z], c: IR, open: true, rough: 0 });
    m.cyl(0, 0.12, R * 1.03, 0.4, 10, { p: [p.x, h + 0.18, p.z], c: IR, open: true, rough: 0 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      if (i === 3) continue;
      m.box(0, 0.055, h, 0.055, { p: [p.x + Math.sin(a) * R, h / 2, p.z + Math.cos(a) * R], r: [i === 4 ? 0.1 : 0, a, 0], c: IR, rough: 0 });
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

// 遠景城牆：平塗剪影，兩層，越遠越淡
function skyline() {
  const g = new THREE.Group();
  const layer = (z, base, amp, col, seed, step) => {
    const r = rng(seed);
    const sh = new THREE.Shape();
    sh.moveTo(-130, -2);
    let x = -130;
    while (x < 130) {
      const tower = r() < 0.2;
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
      fragmentShader: `uniform vec3 a; uniform vec3 b; uniform float h; varying float y;
void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-1.0, h * 1.1, y)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      side: THREE.DoubleSide,
    }));
    mesh.position.z = z;
    g.add(mesh);
  };
  layer(-62, 15, 14, 0x8f8f90, 3, 9);
  layer(-46, 7.5, 9, 0x6e6e71, 11, 7);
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
  }, 7);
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
  }, 6);
  const mk = (tex, w, h, o) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0x121115, transparent: true, opacity: o, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    m.renderOrder = 90;
    grp.add(m);
    return m;
  };
  const hook = mk(hookTex, 0.22, 0.22, 0.62);
  const hook2 = mk(hookTex, 0.13, 0.13, 0.5);
  const branch = mk(branchTex, 0.3, 0.3, 0.55);
  camera.add(grp);
  return {
    grp,
    layout(halfW, halfH, menu) {
      const s = menu ? 1.5 : 1;
      hook.scale.setScalar(s);
      hook2.scale.setScalar(s);
      branch.scale.setScalar(s);
      hook.position.set(halfW * 0.955, halfH - (menu ? 0.1 : 0.05), -1);
      hook2.position.set(halfW * (menu ? 0.84 : 0.87), halfH - (menu ? 0.05 : 0.02), -1);
      branch.position.set(-halfW + 0.1 * s, halfH - 0.09 * s, -1);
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
    fragmentShader: `uniform vec3 b; varying vec2 p;
float h(vec2 q){ return fract(sin(dot(q, vec2(12.98, 78.23))) * 43758.5); }
float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y); }
void main(){ float y = p.y + 62.0; vec2 s = p - vec2(9.0, -36.0); float d = length(s);
 float cl = n(p * vec2(0.03, 0.10)) * 0.6 + n(p * vec2(0.08, 0.26)) * 0.4;
 vec3 c = mix(b, vec3(0.16, 0.17, 0.20), smoothstep(8.0, 62.0, y + (cl - 0.5) * 34.0));
 c += vec3(0.62, 0.56, 0.46) * exp(-d * 0.045) * (0.65 + 0.5 * cl); c = mix(c, vec3(1.6, 1.5, 1.32), smoothstep(8.4, 7.9, d) * 0.85);
 gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  m.position.set(0, 60, -90);
  m.renderOrder = -5;
  return m;
}

export class Arena {
  constructor(scene, sun) {
    this.scene = scene;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.planar = planarShadowMaterial('', 'vec4 p = vec4(position, 1.0);', {});
    this.planar.uniforms.uSun.value = sun;
    this.out = new THREE.Mesh(outskirts(17, 12).build(false), this.mat);
    this.out.castShadow = true;
    this.out.receiveShadow = true;
    scene.add(this.out, skyline(), sky());
    this.key = '';
    this.props = null;
  }

  setProps(arena) {
    const list = arena?.props || [];
    const key = JSON.stringify(list);
    if (key === this.key) return;
    this.key = key;
    for (const o of [this.props, this.propShadow]) if (o) this.scene.remove(o);
    this.props?.geometry.dispose();
    const m = new Mesher();
    const r = rng(17);
    for (const p of list) (PROPS[p.kind] || PROPS.stump)(m, p, r);
    if (!m.pos.length) { this.props = null; return; }
    this.props = new THREE.Mesh(m.build(false), this.mat);
    this.props.castShadow = this.props.receiveShadow = true;
    this.props.frustumCulled = false;
    this.propShadow = new THREE.Mesh(this.props.geometry, this.planar);
    this.propShadow.renderOrder = 2;
    this.propShadow.frustumCulled = false;
    this.scene.add(this.props, this.propShadow);
  }

  update(menu, flat) {
    if (this.props) {
      this.props.visible = !menu;
      this.propShadow.visible = !menu && flat;
    }
  }
}
