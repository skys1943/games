// 粒子：單一實例網格、單一圖集、一次繪製。預乘色，add＝1 為加亮。
import * as THREE from 'three';
import { rng } from './stage-mats.js';

import { HERO } from './fx-hero.js';
export { HERO };
// 擋在主角前面的光與火在這一圈內變淡，永遠看得到人
export const VEIL = `uniform vec4 uHero;
float veil(){ vec2 d = (gl_FragCoord.xy - uHero.xy) / vec2(uHero.z * 0.72, uHero.z); return gl_FragCoord.z < uHero.w ? mix(0.2, 1.0, smoothstep(0.55, 1.2, length(d))) : 1.0; }
`;
export const CELL = { PUFF: 0, SHARD: 1, SPARK: 2, GLOW: 3, FLAME: 4, DROP: 5, SMOKE: 6, STAR: 7 };
function atlas() {
  const S = 128, c = document.createElement('canvas');
  c.width = S * 4; c.height = S * 2;
  const x = c.getContext('2d'), r = rng(3);
  const cell = (i, fn) => { x.save(); x.beginPath(); x.rect((i % 4) * S + 2, Math.floor(i / 4) * S + 2, S - 4, S - 4); x.clip(); x.translate((i % 4) * S + 64, Math.floor(i / 4) * S + 64); fn(); x.restore(); };
  const rad = (px, py, R, a, col = '255,255,255') => { const g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.45, `rgba(${col},${a * 0.4})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(px - R, py - R, R * 2, R * 2); };
  const cloud = (n, spread, a) => { for (let i = 0; i < n; i++) { const an = r() * 6.28, d = Math.sqrt(r()) * spread; rad(Math.cos(an) * d, Math.sin(an) * d, 8 + r() * 20, a); } x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n * 0.6; i++) { const an = r() * 6.28, d = 14 + r() * 40; rad(Math.cos(an) * d, Math.sin(an) * d, 7 + r() * 12, 0.3); } x.globalCompositeOperation = 'source-over'; };
  cell(0, () => cloud(26, 30, 0.2));
  cell(1, () => { x.fillStyle = '#fff'; x.beginPath(); [[-40, -10], [-20, -30], [18, -22], [42, 4], [16, 26], [-26, 22]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.fill(); x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.moveTo(-40, -10); x.lineTo(16, 26); x.lineTo(-26, 22); x.fill(); });
  cell(2, () => { for (let k = 0; k < 34; k++) rad(-44 + k * 2.6, 0, 3 + k * 0.32, 0.2); });
  cell(3, () => rad(0, 0, 60, 1));
  cell(4, () => { for (let k = 0; k < 26; k++) { const t = k / 26; rad(Math.sin(t * 7) * 7 * t, 34 - t * 84, 27 * (1 - t) + 4, 0.3); } });
  cell(5, () => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 0, 38, 20, 0, 0, 7); x.fill(); rad(0, 0, 50, 0.3); });
  cell(6, () => cloud(52, 34, 0.14));
  cell(7, () => { rad(0, 0, 26, 1); x.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, -5); x.quadraticCurveTo(12, -2, 58, 0); x.quadraticCurveTo(12, 2, 0, 5); x.fill(); } });
  return new THREE.CanvasTexture(c);
}

export class Particles {
  constructor(scene, max) {
    this.max = max; this.cap = max; this.head = 0;
    const f = (n) => new Float32Array(max * n);
    for (const [k, n] of [['p', 3], ['v', 3], ['life', 1], ['dur', 1], ['s0', 1], ['s1', 1], ['rot', 1], ['spin', 1], ['g', 1], ['drag', 1], ['cell', 1], ['rgba', 4], ['ad', 1], ['str', 1]]) this[k] = f(n);
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['aP', 'aQ', 'aC']) { this[k] = new THREE.InstancedBufferAttribute(f(4), 4).setUsage(THREE.DynamicDrawUsage); q.setAttribute(k, this[k]); }
    this.geo = q;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas() }, uHero: HERO },
      vertexShader: `attribute vec4 aP; attribute vec4 aQ; attribute vec4 aC; varying vec2 vUv; varying vec4 vC; varying float vA;
void main(){ vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); float c = cos(aQ.x), s = sin(aQ.x); vec2 q = position.xy * vec2(aP.w * aQ.w, aP.w);
 mv.xy += vec2(q.x*c - q.y*s, q.x*s + q.y*c); mv.z += 0.2;
 vUv = (vec2(mod(aQ.y, 4.0), 1.0 - floor(aQ.y / 4.0)) + position.xy * 0.96 + 0.5) * vec2(0.25, 0.5); vC = aC; vA = aQ.z;
 gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${VEIL}uniform sampler2D map; varying vec2 vUv; varying vec4 vC; varying float vA;
void main(){ float a = texture2D(map, vUv).a * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(max(vC.rgb, 0.0), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vA)) * veil(); }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(q, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
    scene.add(this.mesh);
  }

  emit(x, y, z, vx, vy, vz, life, s0, s1, cell, r, g, b, a, add = 0, grav = 0, drag = 1, spin = 0, stretch = 0) {
    const i = this.head; this.head = (i + 1) % this.cap;
    const i3 = i * 3, i4 = i * 4;
    this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z;
    this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.life[i] = this.dur[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.cell[i] = cell;
    this.rgba[i4] = r; this.rgba[i4 + 1] = g; this.rgba[i4 + 2] = b; this.rgba[i4 + 3] = a;
    this.ad[i] = add; this.g[i] = grav; this.drag[i] = drag; this.rot[i] = Math.random() * 6.28; this.spin[i] = spin; this.str[i] = stretch;
  }

  update(dt) {
    let n = 0;
    const P = this.aP.array, Q = this.aQ.array, C = this.aC.array;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = Math.min(1, 1 - Math.max(0, this.life[i]) / this.dur[i]), i3 = i * 3, i4 = i * 4, o = n * 4, dr = Math.exp(-this.drag[i] * dt);
      this.v[i3] *= dr; this.v[i3 + 2] *= dr; this.v[i3 + 1] = this.v[i3 + 1] * dr - this.g[i] * dt;
      this.p[i3] += this.v[i3] * dt; this.p[i3 + 1] += this.v[i3 + 1] * dt; this.p[i3 + 2] += this.v[i3 + 2] * dt;
      if (this.g[i] > 0 && this.p[i3 + 1] < 0.05) { this.p[i3 + 1] = 0.05; this.v[i3 + 1] *= -0.3; this.v[i3] *= 0.6; this.v[i3 + 2] *= 0.6; this.spin[i] *= 0.4; }
      this.rot[i] += this.spin[i] * dt;
      P[o] = this.p[i3]; P[o + 1] = this.p[i3 + 1]; P[o + 2] = this.p[i3 + 2]; P[o + 3] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      let rot = this.rot[i], st = 1;
      if (this.str[i] > 0) { const sx = this.v[i3], sy = this.v[i3 + 1] * 0.62 - this.v[i3 + 2] * 0.79; rot = Math.atan2(sy, sx); st = 1 + Math.hypot(sx, sy) * this.str[i]; }
      Q[o] = rot; Q[o + 1] = this.cell[i]; Q[o + 2] = this.ad[i]; Q[o + 3] = st;
      C[o] = this.rgba[i4]; C[o + 1] = this.rgba[i4 + 1]; C[o + 2] = this.rgba[i4 + 2];
      C[o + 3] = this.rgba[i4 + 3] * (k < 0.08 ? k / 0.08 : 1 - Math.pow((k - 0.08) / 0.92, 2));
      n++;
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) this.aP.needsUpdate = this.aQ.needsUpdate = this.aC.needsUpdate = true;
  }
}

// 空中灰燼：全在顯示卡算。少數是火星。
export function makeAsh(scene, n) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), r = rng(8);
  for (let i = 0; i < n * 3; i++) p[i] = r();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const u = { t: { value: 0 }, c: { value: new THREE.Vector3() }, s: { value: 6 }, ember: { value: new THREE.Color(3.2, 1.0, 0.22) }, rise: { value: 0 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float t; uniform vec3 c; uniform float s, rise; varying float vD; varying float vF;
void main(){ vec3 box = vec3(32.0, 9.0, 26.0); vec3 q = position * box; float up = step(0.8, position.z); q += vec3(t*0.3 + sin(t*0.6 + position.y*20.0)*0.6, mix(mix(-t, t*1.6, rise)*(0.16 + position.x*0.2), t*0.55, up), t*0.16 + cos(t*0.5 + position.x*30.0)*0.5);
 q = mod(q - c + box*0.5, box) - box*0.5 + c; q.y = mod(q.y, box.y);
 vec4 mv = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; vD = up; vF = 0.55 + 0.45 * sin(t * 3.0 + position.x * 60.0); gl_PointSize = clamp(s * (0.35 + position.x) * mix(1.0, 0.75, up) * 10.0 / max(0.5, -mv.z), 1.5, s * 1.1); }`,
    fragmentShader: `uniform vec3 ember; varying float vD; varying float vF; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(d * vec2(1.0, 1.5))); gl_FragColor = vec4(mix(vec3(0.42, 0.5, 0.6), ember, vD), a * mix(0.42, vF, vD)); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 22;
  scene.add(m);
  return { mesh: m, u };
}
