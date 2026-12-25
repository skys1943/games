// 貼地特效（預警、衝擊環、毒、火、熱光、玩家腳圈）與動態帶狀網格、傷害數字。
import * as THREE from 'three';
import { SAFE } from './safe.js';

export const G = { CIRCLE: 0, LINE: 1, CONE: 2, RING: 3, POISON: 4, FIRE: 5, GLOW: 6, MARK: 7, AURA: 8, STREAK: 9, WAVE: 10, GHOST: 11, LAVA: 12, WEDGE: 13, FOOT: 14, TAIL: 15 };

const quad = () => {
  const q = new THREE.InstancedBufferGeometry();
  q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  q.setIndex([0, 1, 2, 0, 2, 3]);
  return q;
};
const inst = (n, k) => {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k);
  a.setUsage(THREE.DynamicDrawUsage);
  return a;
};

export class GroundFx {
  // top＝只畫預警的邊線與倒數，永遠蓋在人、鏈子、披風之上
  constructor(scene, max = 128, top = false) {
    this.max = max;
    this.n = 0;
    const q = quad();
    this.A = inst(max, 4); this.B = inst(max, 4); this.C = inst(max, 4);
    q.setAttribute('aA', this.A);
    q.setAttribute('aB', this.B);
    q.setAttribute('aC', this.C);
    this.geo = q;
    this.u = { t: { value: 0 }, top: { value: top ? 1 : 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, depthTest: !top, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; varying vec2 vP; varying vec4 vB; varying vec4 vC; varying float vT;
void main(){ float c = cos(aA.z), s = sin(aA.z); vec2 q = position.xy * aB.xy; vT = aA.w; vP = position.xy * 2.0; vB = aB; vC = aC;
 float y = vT == 6.0 ? 0.06 : vT < 2.5 ? 0.05 : 0.035;
 vec3 w = vec3(aA.x + q.x*c + q.y*s, y, aA.y - q.x*s + q.y*c); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: SAFE + `uniform float t; uniform float top; varying vec2 vP; varying vec4 vB; varying vec4 vC; varying float vT;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y); }
void main(){
 float r = length(vP), k = vB.z, a = 0.0; vec3 col = vC.rgb; float add = 0.0; vec2 m = vP * vB.xy * 0.5;
 if (vT < 2.5) {
  // 預警：外框固定、內部填滿時就打下來
  float d; float fill;
  if (vT < 0.5) { d = (1.0 - r) * vB.x * 0.5; fill = step(r, k); }
  else if (vT < 1.5) { d = min((1.0 - abs(vP.x)) * vB.x, (1.0 - abs(vP.y)) * vB.y) * 0.5; fill = step(vP.y * 0.5 + 0.5, k); }
  else { float an = abs(ang(vP)); d = min((1.0 - r) * vB.x * 0.5, (vB.w - an) * r * vB.x * 0.5); fill = step(r, k); }
  if (d < 0.0) discard;
  float edge = 1.0 - smoothstep(0.15, 0.21, d); float front = vT < 1.5 && vT > 0.5 ? (k - vP.y * 0.5 - 0.5) * vB.y : (k - r) * vB.x * 0.5;
  front = fill * (1.0 - smoothstep(0.0, 0.5, front));
  float hatch = smoothstep(0.35, 0.6, abs(fract((m.x + m.y) * 1.5) - 0.5) * 2.0);
  float late = smoothstep(0.78, 1.0, k);
  a = max(edge * 0.95, fill * (0.72 + 0.08 * hatch) + 0.30 + hatch * 0.08 + front * 0.3);
  a = mix(a, max(a, 0.90), late);
  if (top > 0.5) a = max((1.0 - smoothstep(0.14, 0.19, d)) * 0.96, max(front * 0.7, fill * (0.24 + 0.36 * late) + 0.05));
  a *= smoothstep(0.0, 0.05, k + 0.02);
  col = mix(vec3(0.50, 0.0, 0.004), vec3(0.95, 0.004, 0.006), max(edge, front)); col = mix(col, vec3(2.4, 0.03, 0.02), late * (0.7 + 0.3 * sin(t * 50.0)));
  col *= mix(0.12, 1.0, smoothstep(0.02, 0.055, d)); // 最外一圈深色描邊，淺地深地都看得到
 } else if (vT < 3.5) {
  float w = 0.05 + 0.22 * (1.0 - k); float e = 1.0 - k; float an = ang(vP);
  float rr = r + (n(vec2(an * 6.0, vB.w)) - 0.5) * 0.05;
  a = ss(e * 0.0 + (0.96 * (1.0 - spow(1.0 - k, 3.0))) - w, 0.96 * (1.0 - spow(1.0 - k, 3.0)), rr) * (1.0 - ss(0.96 * (1.0 - spow(1.0 - k, 3.0)), 0.98 * (1.0 - spow(1.0 - k, 3.0)) + 0.02, rr)) * e * vC.a;
 } else if (vT < 4.5) {
  float q = n(m * 1.4 + vec2(t * 0.25, -t * 0.2) + vB.w) * 0.6 + n(m * 3.1 - t * 0.3) * 0.4; float e = 1.0 - smoothstep(0.62, 1.0, r + (q - 0.5) * 0.42);
  a = e * (0.5 + 0.4 * q) * vC.a; col = mix(vec3(0.045, 0.055, 0.02), vec3(0.33, 0.36, 0.10), smoothstep(0.45, 0.8, q)); col += smoothstep(0.75, 0.8, n(m * 5.0 + t)) * 0.12;
 } else if (vT < 5.5) {
  float q = n(m * 2.2 + vec2(0.0, -t * 1.6) + vB.w) * 0.6 + n(m * 5.0 + vec2(t * 0.7, -t * 2.6)) * 0.4; float e = 1.0 - smoothstep(0.45, 1.0, r + (q - 0.5) * 0.5);
  a = e * vC.a * 0.95; col = mix(vec3(0.10, 0.012, 0.004), vec3(2.2, 0.55, 0.06), smoothstep(0.38, 0.75, q * e + 0.12)); 
 } else if (vT < 6.5) { a = spow(max(0.0, 1.0 - r), 1.8) * vC.a; add = 0.45 * smoothstep(0.02, 0.2, max(col.r, col.g)); }
 else if (vT < 7.5) { float an = ang(vP); a = smoothstep(0.80, 0.86, r) * (1.0 - smoothstep(0.93, 0.98, r)) * smoothstep(-0.2, 0.1, sin(an * 3.0 + t * 0.8)) * vC.a + spow(max(0.0, 1.0 - r), 1.2) * 0.16; }
 else if (vT < 8.5) { float an = ang(vP); float q = n(vec2(an * 3.0 + t, r * 4.0 - t * 1.5)); a = spow(max(0.0, 1.0 - r), 0.8) * (0.25 + 0.75 * q) * vC.a; add = 0.35; }
 else if (vT < 9.5) { float e = 1.0 - k; float core = fall(0.0, e * 0.55 + 0.02, abs(vP.x)); a = max(core, spow(1.0 - abs(vP.x), 3.0) * 0.4) * fall(0.86, 1.0, vP.y) * smoothstep(-1.0, -0.8, vP.y) * vC.a * e; add = 0.35; }
 else if (vT < 10.5) { float an = ang(vP); float w = fall(vB.w * 0.7, vB.w, abs(an)); float f = 1.0 - spow(1.0 - k, 2.6);
  float rr = r + (n(vec2(an * 7.0, 3.0)) - 0.5) * 0.10; a = w * ss(f - 0.42, f, rr) * (1.0 - ss(f, f + 0.03, rr)) * (1.0 - k) * vC.a; }
 else if (vT > 14.5) { float an = ang(vP); a = smoothstep(0.80, 0.85, r) * fall(0.92, 0.97, r) * smoothstep(0.35, 0.45, abs(fract(an * 1.9099 + t * 0.12) - 0.5) * 2.0) * vC.a; }
 else if (vT > 13.5) {
  // 主角腳下：實心亮圈＋黑襯邊＋面向的楔形，不轉、不閃，永遠在
  float ringD = abs(r - 0.76); float tip = max(abs(vP.x) * 1.5 + (vP.y - 0.62) - 0.36, 0.80 - vP.y);
  float core = max(fall(0.035, 0.06, ringD), fall(-0.01, 0.02, tip)); float bed = max(fall(0.08, 0.15, ringD), fall(0.05, 0.10, tip));
  a = max(core, bed * 0.72) * vC.a; col = mix(vec3(0.012, 0.010, 0.010), vC.rgb, core); a = max(a, fall(0.2, 0.76, r) * 0.30);
 }
 else if (vT > 12.5) { float s = 1.0 - (vP.y * 0.5 + 0.5); float w = abs(vP.x) / (0.62 + 0.38 * (1.0 - s)); a = fall(0.72, 1.0, w) * spow(s, 1.3) * vC.a; add = 0.5; }
 else if (vT > 11.5) {
  // 熔紅的炭火：深色硬殼、裂縫透光
  float d = vB.z > 0.5 ? min((1.0 - abs(vP.x)) * vB.x, (1.0 - abs(vP.y)) * vB.y) * 0.5 : (1.0 - r) * vB.x * 0.5; if (d < 0.0) discard;
  vec2 q = m * 1.5; float flow = n(q + vec2(t * 0.10, -t * 0.16)); vec2 c = floor(q * 1.4 + flow); vec2 f = fract(q * 1.4 + flow) - 0.5;
  float crust = smoothstep(0.30, 0.46, max(abs(f.x), abs(f.y)) + (n(q * 5.0) - 0.5) * 0.24); float heat = 0.55 + 0.45 * n(q * 0.8 - t * 0.35);
  float hot = max(crust, smoothstep(0.62, 0.9, n(q * 2.2 + vec2(t * 0.3, t * 0.2)))) * heat * smoothstep(0.0, 0.35, d);
  col = mix(vec3(0.03, 0.010, 0.006), mix(vec3(1.3, 0.10, 0.008), vec3(3.4, 0.95, 0.10), hot), 0.10 + 0.9 * hot); a = smoothstep(0.0, 0.12, d);
 }
 else {
  // 屍體會落在這裡：趴著的人影
  vec2 q = vec2(abs(vP.x), vP.y); float d = length(vP - vec2(0.0, 0.74)) - 0.15;
  #define CAP(A, B, R) { vec2 pa = q - A, ba = B - A; d = min(d, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - R); }
  CAP(vec2(0.0, 0.42), vec2(0.0, 0.0), 0.24) CAP(vec2(0.25, 0.46), vec2(0.62, 0.62), 0.085) CAP(vec2(0.12, -0.05), vec2(0.27, -0.82), 0.11)
  a = (1.0 - smoothstep(-0.02, 0.03, d)) * 0.55 + (1.0 - smoothstep(0.015, 0.06, abs(d))) * 0.85; a *= vC.a; col = mix(vec3(0.02), vC.rgb, 1.0 - smoothstep(0.015, 0.06, abs(d)));
 }
 a = oka(a); add = clamp(add, 0.0, 1.0); if (a < 0.004) discard;
 gl_FragColor = vec4(okc(col), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add)); }`,
    });
    this.mesh = new THREE.Mesh(q, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = top ? 40 : 6;
    scene.add(this.mesh);
  }

  begin() { this.n = 0; }

  add(type, x, z, a, w, len, k, seed, r = 1, g = 1, b = 1, al = 1) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.A.setXYZW(i, x, z, a, type);
    this.B.setXYZW(i, w, len, k, seed);
    this.C.setXYZW(i, r, g, b, al);
  }

  end(t) {
    this.u.t.value = t % 1000;
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
  }
}

// 帶狀網格：每個截面兩點，附 (沿長度, 橫向, 透明度)
export class Ribbon {
  constructor(scene, max, fragment, order, extra = {}) {
    this.max = max;
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3);
    this.dat = new THREE.BufferAttribute(new Float32Array(max * 6), 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.dat.setUsage(THREE.DynamicDrawUsage);
    const idx = [];
    for (let i = 0; i < max - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('aD', this.dat);
    this.geo.setIndex(idx);
    this.u = { t: { value: 0 }, k: { value: 1 }, tint: { value: new THREE.Vector3(1.9, 0.2, 0.012) }, mode: { value: 0 } };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec3 aD; varying vec3 vD; void main(){ vD = aD; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: SAFE + `uniform float t; uniform float k; uniform vec3 tint; uniform float mode; varying vec3 vD;
float h(float p){ return fract(sin(p * 127.1) * 43758.5); }
float n1(float p){ float i = floor(p), f = fract(p); return mix(h(i), h(i + 1.0), f*f*(3.0-2.0*f)); }
void main(){ vec3 col = vec3(1.0); float a = 1.0; float add = 0.0; ${fragment}
 a = oka(a); add = clamp(add, 0.0, 1.0); if (a < 0.004) discard; gl_FragColor = vec4(okc(col), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add)); }`,
      ...extra,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.n = 0;
    scene.add(this.mesh);
  }

  begin() { this.n = 0; }

  push(x0, y0, z0, x1, y1, z1, u, alpha) {
    if (this.n >= this.max) return;
    const i = this.n * 2;
    this.pos.setXYZ(i, x0, y0, z0);
    this.pos.setXYZ(i + 1, x1, y1, z1);
    this.dat.setXYZ(i, u, 0, alpha);
    this.dat.setXYZ(i + 1, u, 1, alpha);
    this.n++;
  }

  end(t, k = 1) {
    this.u.t.value = t % 1000;
    this.u.k.value = k;
    const on = this.n > 1;
    this.mesh.visible = on;
    if (!on) return;
    this.geo.setDrawRange(0, (this.n - 1) * 6);
    this.pos.needsUpdate = this.dat.needsUpdate = true;
  }
}

// 直立的光：掉落物的光柱、門外灌進來的白光。鏡頭不轉，所以固定面向 +z
export class Beams {
  constructor(scene, max = 24) {
    this.max = max;
    this.n = 0;
    const q = quad();
    this.P = inst(max, 4); this.S = inst(max, 4); this.C = inst(max, 4);
    q.setAttribute('aP', this.P);
    q.setAttribute('aS', this.S);
    q.setAttribute('aC', this.C);
    this.geo = q;
    this.u = { t: { value: 0 } };
    this.mesh = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aP; attribute vec4 aS; attribute vec4 aC; varying vec2 v; varying vec4 vC; varying float k; void main(){ v = position.xy + 0.5; vC = aC; k = aS.z; gl_Position = projectionMatrix * viewMatrix * vec4(aP.x + position.x * aS.x, aP.y + v.y * aS.y, aP.z, 1.0); }',
      fragmentShader: SAFE + `varying vec2 v; varying vec4 vC; varying float k; uniform float t;
void main(){ float x = abs(v.x - 0.5) * 2.0; float a;
 if (k > 0.5) a = fall(0.8, 1.0, x) * fall(0.75, 1.0, v.y);
 else a = (spow(1.0 - x, 2.4) * 0.8 + fall(0.0, 0.22, x) * 0.55) * spow(1.0 - v.y, 1.35) * (0.85 + 0.15 * sin(v.y * 22.0 - t * 5.0));
 a *= vC.a; a = oka(a); if (a < 0.004) discard; gl_FragColor = vec4(okc(vC.rgb), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 gl_FragColor = vec4(gl_FragColor.rgb * a, a * (k > 0.5 ? 0.9 : 0.62)); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 16;
    scene.add(this.mesh);
  }

  begin() { this.n = 0; }

  add(x, y, z, w, h, r, g, b, a, door = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.P.setXYZW(i, x, y, z, 0);
    this.S.setXYZW(i, w, h, door, 0);
    this.C.setXYZW(i, r, g, b, a);
  }

  end(t) {
    this.u.t.value = t % 1000;
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.P.needsUpdate = this.S.needsUpdate = this.C.needsUpdate = true;
  }
}

const NUMS = 36;
const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
const DIGITS = 6;

export class Numbers {
  constructor(scene) {
    const S = 96;
    const c = document.createElement('canvas');
    c.width = S * 5;
    c.height = S * 2;
    const x = c.getContext('2d');
    x.font = `900 ${S * 0.92}px Georgia, "Times New Roman", serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    for (let i = 0; i < 10; i++) {
      const px = (i % 5) * S + S / 2, py = Math.floor(i / 5) * S + S / 2 + 4;
      x.strokeStyle = '#000';
      x.lineWidth = 15;
      x.strokeText(String(i), px, py);
      x.fillStyle = '#fff';
      x.fillText(String(i), px, py);
    }
    const tex = new THREE.CanvasTexture(c);
    this.items = [];
    this.v = new THREE.Vector3();
    this.w = 844;
    this.h = 390;
    for (let i = 0; i < NUMS; i++) this.items.push({ on: false, id: 0, src: '', v: 0, t: 0, x: 0, y: 0, z: 0, big: 0, hot: 0, pop: 0, dx: 0 });
    const q = quad();
    this.P = inst(NUMS * DIGITS, 4); this.Q = inst(NUMS * DIGITS, 4); this.C = inst(NUMS * DIGITS, 4);
    q.setAttribute('aP', this.P);
    q.setAttribute('aQ', this.Q);
    q.setAttribute('aC', this.C);
    this.geo = q;
    this.u = { map: { value: tex }, px: { value: new THREE.Vector2() } };
    this.mesh = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `attribute vec4 aP; attribute vec4 aQ; attribute vec4 aC; uniform vec2 px; varying vec2 vUv; varying vec4 vC;
void main(){ vec4 c = projectionMatrix * viewMatrix * vec4(aP.xyz, 1.0); c.xy += (position.xy * aQ.y + aQ.zw) * px * c.w; gl_Position = c;
 vUv = (vec2(mod(aQ.x, 5.0), 1.0 - floor(aQ.x / 5.0)) + position.xy * 0.98 + 0.5) * vec2(0.2, 0.5); vC = aC; }`,
      fragmentShader: SAFE + `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; void main(){ vec4 s = texture2D(map, vUv); if (s.a * vC.a < 0.01) discard; gl_FragColor = vec4(okc(vC.rgb * s.r), oka(s.a * vC.a)); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 60;
    scene.add(this.mesh);
    this.next = 0;
  }

  resize(w, h) {
    this.u.px.value.set(2 / w, 2 / h);
    this.w = w;
    this.h = h;
  }

  clear() { for (const i of this.items) i.on = false; }

  has(id, src) { return this.items.some((i) => i.on && i.id === id && i.src === src && i.t < 0.32); }

  // big：0 小、1 重、2 大招；hot：0 骨白、1 燒紅
  add(id, src, v, x, y, z, big, hot) {
    for (const i of this.items) {
      if (i.on && i.id === id && i.src === src && i.t < 0.32) {
        i.v += v; i.t = Math.min(i.t, 0.05); i.big = Math.max(i.big, big); i.pop = 1;
        return;
      }
    }
    const i = this.items[this.next];
    this.next = (this.next + 1) % NUMS;
    Object.assign(i, { on: true, id, src, v, t: 0, x, y, z, big, hot, pop: 1, dx: (Math.random() - 0.5) * 26, slot: undefined, sx: 0, sy: 0, px: -999, py: -999 });
  }

  // 大數字第一次出現時挑一個不撞到別人的高度；所有數字推離左上、右上的介面
  place(i, camera) {
    const w = this.w, h = this.h;
    this.v.set(i.x, i.y, i.z).project(camera);
    let x = (this.v.x * 0.5 + 0.5) * w, y = (0.5 - this.v.y * 0.5) * h;
    const half = i.big > 1 ? 62 : 26, x0 = x, y0 = y;
    const L = Math.min(270, w * 0.33), T = Math.min(150, h * 0.36);
    if (y - 40 < T && x - half < L) x = L + half;
    if (y - 40 < T * 0.7 && x + half > w - L * 0.95) x = w - L * 0.95 - half;
    x = clampN(x, half + 6, w - half - 6);
    y = clampN(y, (this.boss ? 96 : 66) + (i.big > 1 ? 30 : 0), h - 30);
    i.sx = x - x0;
    i.sy = y0 - y;
    const row = i.big > 1 ? 52 : 25;
    if (i.slot === undefined) {
      for (let k = 0; k < 6; k++) {
        i.slot = k;
        const yy = y + k * row;
        if (!this.items.some((o) => o !== i && o.on && o.slot !== undefined && Math.abs(o.px - x) < half + (o.big > 1 ? 62 : 26) && Math.abs(o.py - yy) < (row + (o.big > 1 ? 52 : 25)) / 2 - 3)) break;
      }
    }
    i.sy -= i.slot * row;
    i.px = x;
    i.py = y + i.slot * row;
  }

  update(dt, visible, camera, boss = false) {
    this.boss = boss;
    let n = 0;
    if (visible) for (const i of this.items) {
      if (!i.on) continue;
      i.t += dt;
      const dur = i.big > 1 ? 1.25 : i.big ? 0.85 : 0.6;
      if (i.t > dur) { i.on = false; continue; }
      this.place(i, camera);
      const k = i.t / dur;
      const size = [17, 27, 50][i.big] * (1 + Math.max(0, 1 - i.t / 0.13) * 0.8);
      const al = k > 0.62 ? 1 - (k - 0.62) / 0.38 : 1;
      const str = String(Math.max(1, Math.round(i.v))).slice(0, DIGITS);
      const adv = size * 0.58;
      const rise = (1 - Math.pow(1 - k, 3)) * (i.big > 1 ? 46 : 26);
      for (let d = 0; d < str.length; d++) {
        this.P.setXYZW(n, i.x, i.y, i.z, 0);
        this.Q.setXYZW(n, str.charCodeAt(d) - 48, size, (d - (str.length - 1) / 2) * adv + i.dx * (i.big > 1 ? 0 : 0.4) + i.sx, rise + i.sy);
        if (i.hot) this.C.setXYZW(n, 1, 0.5, 0.14, al);
        else this.C.setXYZW(n, 0.97, 0.94, 0.86, al);
        n++;
      }
    }
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.P.needsUpdate = this.Q.needsUpdate = this.C.needsUpdate = true;
  }
}
