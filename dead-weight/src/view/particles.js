// 粒子：單一實例網格、單一貼圖圖集、單次繪製。顏色預乘，add＝1 時變成加亮。
import * as THREE from 'three';
import { SAFE } from './safe.js';
import { rng } from './palette.js';

export const CELL = { PUFF: 0, SHARD: 1, SPARK: 2, GLOW: 3, FLAME: 4, DROP: 5, SMOKE: 6, RAG: 7 };

function atlas() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S * 4;
  c.height = S * 2;
  const x = c.getContext('2d');
  const r = rng(3);
  const cell = (i, fn) => {
    x.save();
    x.beginPath();
    x.rect((i % 4) * S, Math.floor(i / 4) * S, S, S);
    x.clip();
    x.translate((i % 4) * S + 64, Math.floor(i / 4) * S + 64);
    fn();
    x.restore();
  };
  const rad = (px, py, R, a) => {
    const g = x.createRadialGradient(px, py, 0, px, py, R);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.5, `rgba(255,255,255,${a * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(px - R, py - R, R * 2, R * 2);
  };
  const cloud = (n, spread, a) => {
    for (let i = 0; i < n; i++) {
      const an = r() * 6.28, d = r() * spread;
      rad(Math.cos(an) * d, Math.sin(an) * d, 14 + r() * 18, a);
    }
  };
  cell(0, () => cloud(22, 30, 0.15));
  cell(1, () => {
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(-46, -8); x.lineTo(-30, -20); x.lineTo(-18, -8); x.lineTo(26, -10); x.lineTo(50, 2); x.lineTo(24, 9); x.lineTo(-20, 10); x.lineTo(-34, 20); x.lineTo(-48, 8);
    x.fill();
  });
  cell(2, () => {
    for (let k = 0; k < 30; k++) rad(-30 + k * 2.4, 0, 4 + k * 0.3, 0.16);
  });
  cell(3, () => rad(0, 0, 62, 1));
  cell(4, () => {
    for (let k = 0; k < 26; k++) {
      const t = k / 26;
      rad(Math.sin(t * 7) * 7 * t, 34 - t * 84, 27 * (1 - t) + 4, 0.3);
    }
  });
  cell(5, () => {
    x.fillStyle = '#fff';
    x.beginPath();
    x.ellipse(0, 0, 40, 17, 0, 0, 7);
    x.fill();
  });
  cell(6, () => cloud(40, 34, 0.12));
  cell(7, () => {
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(-30, -26); x.lineTo(24, -34); x.lineTo(34, 6); x.lineTo(12, 34); x.lineTo(4, 12); x.lineTo(-18, 30);
    x.fill();
  });
  return new THREE.CanvasTexture(c);
}

export class Particles {
  constructor(scene, max) {
    this.max = max;
    this.head = 0;
    const f = (n) => new Float32Array(max * n);
    this.p = f(3); this.v = f(3); this.life = f(1); this.dur = f(1); this.s0 = f(1); this.s1 = f(1);
    this.rot = f(1); this.spin = f(1); this.g = f(1); this.drag = f(1); this.cell = f(1); this.rgba = f(4); this.add = f(1); this.str = f(1);
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    this.aP = new THREE.InstancedBufferAttribute(f(4), 4);
    this.aQ = new THREE.InstancedBufferAttribute(f(4), 4);
    this.aC = new THREE.InstancedBufferAttribute(f(4), 4);
    for (const a of [this.aP, this.aQ, this.aC]) a.setUsage(THREE.DynamicDrawUsage);
    q.setAttribute('aP', this.aP);
    q.setAttribute('aQ', this.aQ);
    q.setAttribute('aC', this.aC);
    this.geo = q;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas() } },
      vertexShader: `attribute vec4 aP; attribute vec4 aQ; attribute vec4 aC; varying vec2 vUv; varying vec4 vC; varying float vA;
void main(){ vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); float c = cos(aQ.x), s = sin(aQ.x); vec2 q = position.xy * vec2(aP.w * aQ.w, aP.w);
 mv.xy += vec2(q.x*c - q.y*s, q.x*s + q.y*c); mv.z += 0.25;
 vUv = (vec2(mod(aQ.y, 4.0), 1.0 - floor(aQ.y / 4.0)) + position.xy * 0.98 + 0.5) * vec2(0.25, 0.5); vC = aC; vA = aQ.z;
 gl_Position = projectionMatrix * mv; }`,
      fragmentShader: SAFE + `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; varying float vA;
void main(){ float a = oka(texture2D(map, vUv).a * vC.a); if (a < 0.004) discard; gl_FragColor = vec4(okc(vC.rgb), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - clamp(vA, 0.0, 1.0))); }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(q, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    scene.add(this.mesh);
  }

  // o: {x,y,z,vx,vy,vz,life,s0,s1,cell,r,g,b,a,add,grav,drag,rot,spin,stretch}
  emit(x, y, z, vx, vy, vz, life, s0, s1, cell, r, g, b, a, add = 0, grav = 0, drag = 1, spin = 0, stretch = 0) {
    const i = this.head;
    this.head = (i + 1) % this.max;
    const i3 = i * 3, i4 = i * 4;
    this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z;
    this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.life[i] = this.dur[i] = life;
    this.s0[i] = s0; this.s1[i] = s1; this.cell[i] = cell;
    this.rgba[i4] = r; this.rgba[i4 + 1] = g; this.rgba[i4 + 2] = b; this.rgba[i4 + 3] = a;
    this.add[i] = add; this.g[i] = grav; this.drag[i] = drag;
    this.rot[i] = Math.random() * 6.28; this.spin[i] = spin; this.str[i] = stretch;
  }

  clear() { this.life.fill(0); }

  update(dt) {
    let n = 0;
    const P = this.aP.array, Q = this.aQ.array, C = this.aC.array;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = 1 - Math.max(0, this.life[i]) / this.dur[i];
      const i3 = i * 3, i4 = i * 4, o = n * 4;
      const dr = Math.exp(-this.drag[i] * dt);
      this.v[i3] *= dr; this.v[i3 + 2] *= dr;
      this.v[i3 + 1] = this.v[i3 + 1] * dr - this.g[i] * dt;
      this.p[i3] += this.v[i3] * dt; this.p[i3 + 1] += this.v[i3 + 1] * dt; this.p[i3 + 2] += this.v[i3 + 2] * dt;
      if (this.g[i] > 0 && this.p[i3 + 1] < 0.05) {
        this.p[i3 + 1] = 0.05;
        this.v[i3 + 1] *= -0.32; this.v[i3] *= 0.6; this.v[i3 + 2] *= 0.6; this.spin[i] *= 0.4;
      }
      this.rot[i] += this.spin[i] * dt;
      P[o] = this.p[i3]; P[o + 1] = this.p[i3 + 1]; P[o + 2] = this.p[i3 + 2];
      P[o + 3] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      let rot = this.rot[i], st = 1;
      if (this.str[i] > 0) {
        const sx = this.v[i3], sy = this.v[i3 + 1] * 0.68 - this.v[i3 + 2] * 0.73;
        rot = Math.atan2(sy, sx);
        st = 1 + Math.hypot(sx, sy) * this.str[i];
      }
      Q[o] = rot; Q[o + 1] = this.cell[i]; Q[o + 2] = this.add[i]; Q[o + 3] = st;
      C[o] = this.rgba[i4]; C[o + 1] = this.rgba[i4 + 1]; C[o + 2] = this.rgba[i4 + 2];
      C[o + 3] = this.rgba[i4 + 3] * (k < 0.08 ? k / 0.08 : 1 - Math.pow((k - 0.08) / 0.92, 2));
      n++;
    }
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.aP.needsUpdate = this.aQ.needsUpdate = this.aC.needsUpdate = true;
  }
}

// 飄灰：全在顯示卡算
export function makeAsh(scene, n) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3);
  const r = rng(8);
  for (let i = 0; i < n * 3; i++) p[i] = r();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const u = { t: { value: 0 }, c: { value: new THREE.Vector3() }, s: { value: 6 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float t; uniform vec3 c; uniform float s; varying float vD;
void main(){ vec3 box = vec3(30.0, 9.0, 24.0); vec3 q = position * box; q += vec3(t*0.55 + sin(t*0.6 + position.y*20.0)*0.5, -t*(0.28 + position.x*0.3), t*0.32 + cos(t*0.5 + position.x*30.0)*0.4);
 q = mod(q - c + box*0.5, box) - box*0.5 + c; q.y = mod(q.y, box.y);
 vec4 mv = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; vD = step(0.62, position.z); gl_PointSize = s * (0.5 + position.z) * 14.0 / -mv.z; }`,
    fragmentShader: SAFE + `varying float vD; void main(){ vec2 d = gl_PointCoord - 0.5; float a = fall(0.15, 0.5, length(d * vec2(1.0, 1.5))); gl_FragColor = vec4(mix(vec3(0.93), vec3(0.16), vD), oka(a * 0.62)); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 22;
  scene.add(m);
  return { mesh: m, u };
}
