// 特效用的四種單次繪製批次：光帶、貼地圖形、直立火卡、貼地音波牆。全部是固定容量，每幀重填。
import * as THREE from 'three';
import { HERO, VEIL } from './fx-particles.js';
import { PITS, HOLES } from './stage-mats.js';

const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;
export const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p)*0.55 + vn(p*2.13+7.1)*0.3 + vn(p*4.31+3.7)*0.15; }`;
const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// ── 光帶：面向鏡頭的線段（閃電、刀痕、尾跡）。純加亮
export class Ribbons {
  constructor(scene, max) {
    this.max = max; this.n = 0;
    const g = new THREE.BufferGeometry();
    const f = (k) => new THREE.BufferAttribute(new Float32Array(max * 4 * k), k).setUsage(THREE.DynamicDrawUsage);
    this.pos = f(3); this.uv = f(2); this.col = f(4);
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv); g.setAttribute('aC', this.col);
    const ix = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) ix.set([0, 1, 2, 2, 1, 3].map((v) => v + i * 4), i * 6);
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...blend, uniforms: { uHero: HERO }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 aC; varying vec2 vUv; varying vec4 vC; void main(){ vUv = uv; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${VEIL}varying vec2 vUv; varying vec4 vC;
void main(){ float d = abs(vUv.y * 2.0 - 1.0), e = max(0.0, 1.0 - d); float core = smoothstep(0.80, 0.93, 1.0 - d * 0.999) ; float glow = e * e * e; float cap = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x); cap = mix(1.0, cap, step(1.5, vC.a));
 float w = vC.a > 1.5 ? vC.a - 2.0 : vC.a; vec3 c = vC.rgb * glow * 0.6 + (vC.rgb * 0.5 + 0.7 * max(vC.r, max(vC.g, vC.b))) * core * w; gl_FragColor = vec4(max(c * cap, 0.0), 0.0);${TAIL}
 gl_FragColor.a = 0.0; gl_FragColor.rgb *= veil(); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 18;
    scene.add(this.mesh);
    this.eye = new THREE.Vector3();
  }

  begin(camera, px = 0) { this.n = 0; camera.getWorldPosition(this.eye); this.px = px; } // px：每公尺距離一像素有多寬

  // 一段線，寬 w0→w1，亮度 k0→k1，core 為白芯比重
  seg(ax, ay, az, bx, by, bz, w0, w1, r, g, b, k0, k1, core = 1) {
    if (this.n >= this.max) return;
    const E = this.eye, mx = (ax + bx) / 2 - E.x, my = (ay + by) / 2 - E.y, mz = (az + bz) / 2 - E.z;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    let nx = dy * mz - dz * my, ny = dz * mx - dx * mz, nz = dx * my - dy * mx;
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-6)) return;
    nx /= l; ny /= l; nz /= l;
    const lo = this.px * Math.hypot(mx, my, mz); if (w0 < lo) { k0 *= w0 / lo; w0 = lo; } if (w1 < lo) { k1 *= w1 / lo; w1 = lo; }
    const o = this.n++ * 4, P = this.pos.array, U = this.uv.array, C = this.col.array;
    const put = (i, x, y, z, w, u, v, k) => { const p = (o + i) * 3, q = (o + i) * 2, c = (o + i) * 4; P[p] = x + nx * w; P[p + 1] = y + ny * w; P[p + 2] = z + nz * w; U[q] = u; U[q + 1] = v; C[c] = r * k; C[c + 1] = g * k; C[c + 2] = b * k; C[c + 3] = core; };
    put(0, ax, ay, az, -w0, 0, 0, k0); put(1, ax, ay, az, w0, 0, 1, k0); put(2, bx, by, bz, -w1, 1, 0, k1); put(3, bx, by, bz, w1, 1, 1, k1);
  }

  end() {
    this.mesh.geometry.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
    for (const a of [this.pos, this.uv, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; }
  }
}

export function instanced(scene, base, max, attrs, mat, order) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  const a = {};
  for (const k of attrs) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); }
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = order;
  scene.add(mesh);
  return {
    mesh, n: 0,
    push(...vals) { if (this.n >= max) return; const o = this.n++ * 4; attrs.forEach((k, i) => a[k].array.set(vals[i], o)); },
    begin() { this.n = 0; },
    end() { g.instanceCount = this.n; mesh.visible = this.n > 0; for (const k of attrs) { a[k].clearUpdateRanges(); a[k].addUpdateRange(0, this.n * 4); a[k].needsUpdate = true; } },
  };
}

// ── 貼地圖形。kind 見 G
export const G = { GLOW: 0, SCORCH: 1, RING: 2, WARN: 3, CONE: 4, LINE: 5, CRACK: 6, SLASH: 7, ZONE: 8, GRAVE: 9, CUT: 10, BLOOD: 11, RUNE: 12, FROST: 13, INK: 14, EMBER: 15, CLAW: 16, HEX: 17, PAW: 18 };
export function makeGround(scene, max, time) {
  const plane = new THREE.PlaneGeometry(2, 2); plane.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    ...blend, uniforms: { time, uPit: { value: PITS }, uHole: { value: HOLES } }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    // aA: x,z,旋轉,kind  aB: 半寬,半長,t(0..1),參數  aC: rgb,a  aD: y,傾斜,種子,亮度
    vertexShader: `attribute vec4 aA, aB, aC, aD; varying vec2 vP; flat varying vec4 vC; flat varying vec3 vK; flat varying vec4 vS; varying vec3 vW;
void main(){ vec2 q = position.xz * aB.xy; float s = sin(aA.z), c = cos(aA.z); float ty = q.y * sin(aD.y); q.y *= cos(aD.y); vec3 w = vec3(aA.x + q.x * c + q.y * s, aD.x + ty, aA.y - q.x * s + q.y * c);
 vP = position.xz; vC = aC; vK = vec3(aA.w, aB.z, aB.w); vS = vec4(aB.xy, aD.z, aD.w); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform float time; uniform vec4 uPit[4]; uniform float uHole[24]; varying vec3 vW; varying vec2 vP; flat varying vec4 vC; flat varying vec3 vK; flat varying vec4 vS;${NOISE}
float line(float d, float w){ return smoothstep(w, w * 0.35, abs(d)); }
void main(){
 if (vW.y < 0.3) for (int i = 0; i < 4; i++) if (vW.x > uPit[i].x && vW.x < uPit[i].z && vW.z > uPit[i].y + 0.1 && vW.z < uPit[i].w - 0.1) discard;
 if (vW.y < 0.3 && abs(vW.x) < 15.0 && abs(vW.z) < 11.0 && uHole[int((vW.x + 15.0) / 5.0) + 6 * int((vW.z + 11.0) / 5.5)] > 0.5) discard;
 int k = int(vK.x + 0.5); float t = vK.y, p = vK.z, r = length(vP), sd = vS.z; vec2 m = vP * vS.xy; float R = vS.x; float ang = r > 1e-4 ? atan(vP.x, vP.y) : 0.0;
 vec3 col = vec3(0.0); float a = 0.0; float px = fwidth(m.x) + fwidth(m.y);
 if (r > 1.0 && k != 5 && k != 10 && k != 7 && k != 16) discard;
 if (k == 0) { float g = max(0.0, 1.0 - r); col = vC.rgb * g * g; }
 else if (k == 1) { float n = fbm(m * 2.2 + sd * 7.0); float e = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.7); a = e * 0.85; float em = smoothstep(0.52, 0.72, fbm(m * 5.0 + sd)) * e * p; col = vC.rgb * em; }
 else if (k == 2) { float w = max(0.02, p); float x = (r - (1.0 - w)) / w; float b = x > 0.0 ? x * x * smoothstep(1.0, 0.86, x) : 0.0; float n = 0.65 + 0.7 * vn(vec2(ang * 9.0, r * 5.0 + sd)); col = vC.rgb * b * n; }
 else if (k == 3 || k == 4) {
  float half_ = k == 4 ? p * 0.5 : 9.0; float da = (half_ - abs(ang)) * r * R; if (k == 4 && da < 0.0) discard;
  float dE = min((1.0 - r) * R, k == 4 ? da : 99.0);
  float fill = smoothstep(t + 0.02, t - 0.02, r); float n = fbm(m * 1.6 + sd); float cut = smoothstep(0.50, 0.40, abs(fract((ang + sd) * 24.0 / 6.2832) - 0.5)) ;
  float edge = line(dE - 0.09, 0.09 + px) ; float in2 = line(dE - 0.32, 0.03 + px) * cut; float tick = line(dE - 0.55, 0.12) * smoothstep(0.42, 0.47, abs(fract(ang * 36.0 / 6.2832) - 0.5));
  float front = smoothstep(max(0.05, 0.12 / R), 0.0, abs(r - t)) * step(r, 1.0); float pul = 0.85 + 0.15 * sin(time * 16.0) * t;
  float gr = 0.7 + 0.6 * vn(m * 5.0 + sd); col = vC.rgb * (edge * 1.35 * pul * gr + (in2 * 0.5 * gr + tick * 0.35 + fill * (0.05 + n * n * 0.2)) * vS.w + front * 0.8); a = 0.28 * (0.55 + 0.45 * fill) + edge * 0.5; }
 else if (k == 5) { vec2 q = vP; float dE = min((1.0 - abs(q.x)) * vS.x, (1.0 - abs(q.y)) * vS.y); float along = q.y * 0.5 + 0.5; float edge = line(dE - 0.08, 0.08 + px), fill = smoothstep(t + 0.02, t - 0.02, along); col = vC.rgb * (edge * 1.35 + fill * (0.05 + 0.16 * fbm(m * 1.6)) * vS.w + smoothstep(0.06, 0.0, abs(along - t)) * 0.7); a = 0.24 + edge * 0.45; }
 else if (k == 6) { // 放射裂縫：t 往外長，p 為餘燼亮度
  float n = 0.0, w = 0.0; float sec = ang * p / 6.2832 + sd; float id = floor(sec); float f = fract(sec) - 0.5; float j = (vn(vec2(r * R * 1.9, mod(id, p) * 7.3 + sd)) - 0.5) * 0.85; float dd = abs(f + j) * 6.2832 / p * r * R; float len = 0.45 + 0.55 * h21(vec2(mod(id, p), sd)); float on = smoothstep(len * t, len * t - 0.16, r); w = 0.055 * (1.2 - r / len) + 0.012; float c = smoothstep(w + px, w * 0.4, dd) * on;
  float con = line((r - 0.42 - vn(vec2(ang * 5.0, sd)) * 0.12) * R, 0.035) * step(0.42, vn(vec2(ang * 3.0, sd + 4.0))) * step(0.5, t); c = max(c, con * 0.8);
  a = c * 0.92; float hot = smoothstep(w * 4.0 + 0.05, 0.0, dd) * on * (1.0 - r * 0.7); col = vC.rgb * (hot * 0.5 + c * c * 1.3) * vS.w; }
 else if (k == 7) { // 新月刀光：t 掃過的進度，p 為全角
  float u = ang / p + 0.5; if (u < 0.0 || u > 1.0 || r > 1.0) discard; float th = 0.42 * sin(3.1416 * u); float x = (r - (1.0 - th)) / max(th, 1e-3); if (x < 0.0) discard; float sw = smoothstep(t * 1.35, t * 1.35 - 0.12, u) * smoothstep(t * 1.35 - 1.0, t * 1.35 - 0.1, u);
  float st = 0.55 + 0.6 * vn(vec2(r * 26.0, u * 2.0 + sd)); float e = smoothstep(1.0, 0.95, r); col = vC.rgb * sw * e * (x * x * st + smoothstep(0.78, 1.0, x) * 1.7); }
 else if (k == 8) { // 火雨範圍：焦黑地面、裂縫裡的餘燼、細邊
  float n = fbm(m * 1.1 + sd), en = vn(vec2(ang * 7.0, time * 0.8 + sd)), dE = (1.0 - r) * R - n * 0.22; float edge = line(dE - 0.1, 0.035 + 0.045 * en + px) * (0.3 + 0.8 * en);
  float c1 = abs(vn(m * 1.5 + vn(m * 3.0 + sd) * 0.9 + sd) - 0.5); float cr = smoothstep(0.045, 0.0, c1) * smoothstep(0.35, 0.65, fbm(m * 0.9 + time * 0.25 + sd)); col = vC.rgb * (edge * 0.62 + cr * 0.55 * smoothstep(1.0, 0.85, r)); a = (0.5 + 0.25 * n) * smoothstep(1.0, 0.86, r); }
 else if (k == 9) { // 墳口：t 為張開程度
  float n = fbm(vec2(ang * 2.0 + sd, 1.0)) * 0.35 + fbm(m * 2.0 + sd) * 0.3; float o = r + n; float hole = smoothstep(t * 0.78, t * 0.62, o); float rim = smoothstep(0.16, 0.0, abs(o - t * 0.74)); a = hole * 0.96; col = vC.rgb * (rim * 1.5 + smoothstep(1.3, 0.5, o) * 0.16 * t + hole * smoothstep(0.35, 0.75, fbm(m * 2.4 + vec2(0.0, time))) * 0.5); }
 else if (k == 10) { // 地上切痕：vP.y 沿線
  float w = (1.0 - abs(vP.y)); float x = abs(vP.x + (vn(vec2(vP.y * 9.0, sd)) - 0.5) * 0.36); float c = smoothstep(max(0.06, 0.26 * min(1.0, w * 5.0)), 0.05, x) * smoothstep(0.0, 0.04, w); a = c * 0.9; col = vC.rgb * (c * 1.3 + smoothstep(1.0, 0.0, x) * 0.22 * min(1.0, w * 4.0)) * vS.w; }
 else if (k == 11) { float n = fbm(m * 3.1 + sd * 3.0) + 0.35 * vn(vec2(ang * 6.0, sd)); float e = smoothstep(0.62, 0.52, r * 0.62 + n * 0.42); a = e * 0.72; col = vC.rgb * e; }
 else if (k == 13) { // 結霜：羽狀冰晶從中心長出去
  float n = fbm(m * 2.2 + sd), e = smoothstep(t, t * 0.55, r + (n - 0.5) * 0.55); float an = ang * 6.0 / 6.2832 + sd; float f = abs(fract(an) - 0.5); float sp = smoothstep(0.05, 0.0, f * r - 0.004) ; float br = smoothstep(0.06, 0.0, abs(fract((r * 5.0 - f * 7.0)) - 0.5) - 0.02) * smoothstep(0.42, 0.1, f); float gl = pow(vn(m * 13.0 + sd), 6.0) * (0.6 + 0.4 * sin(time * 3.0 + n * 30.0));
  float edge = smoothstep(0.12, 0.0, abs(r + (n - 0.5) * 0.55 - t * 0.72)); col = vC.rgb * e * (0.07 + 0.13 * n + sp * 0.3 + br * 0.26 + gl * 1.4) + vC.rgb * edge * 0.22 * e; a = e * 0.5; }
 else if (k == 14) { // 墨灘：邊緣參差、四面甩出細條，黑得發亮
  float n = fbm(m * 1.7 + sd * 3.0), fg = pow(vn(vec2(ang * 5.0 + sd * 9.0, sd)), 2.0) * 0.42; float o = r * (1.28 - fg) + (n - 0.5) * 0.5; float e = smoothstep(t * 0.86, t * 0.86 - 0.07, o), rim = smoothstep(0.10, 0.0, abs(o - t * 0.80)); float sh = smoothstep(0.62, 0.8, vn(m * 2.1 + vec2(time * 0.25, sd))) * e; a = e * 0.95; col = vC.rgb * (rim * 0.75 * vS.w + sh * 0.10) + vec3(0.002, 0.006, 0.006) * e; }
 else if (k == 15) { // 主角的刀光：外緣白金、身子熔金、內側血紅，尾巴像火一樣燒散
  float u = ang / p + 0.5; if (u < 0.0 || u > 1.0) discard; float th = 0.44 * sin(3.1416 * u); float x = (r - (1.0 - th)) / max(th, 1e-3); if (x < 0.0) discard; float hd = t * 1.5, sw = smoothstep(hd, hd - 0.10, u), old = clamp((hd - u) * 0.95, 0.0, 1.0);
  float n = fbm(vec2(r * 9.0 + sd, u * 5.0 - time * 1.5)); float live = smoothstep(old - 0.14, old + 0.10, n * 0.8 + x * 0.34); float e = smoothstep(1.0, 0.965, r);
  col = (mix(vec3(0.62, 0.03, 0.02), vC.rgb, x * x) * (0.2 + 0.65 * x) + vec3(1.9, 1.25, 0.6) * smoothstep(0.86, 0.98, x) * (1.0 - old)) * sw * e * live; }
 else if (k == 16) { // 五道爪痕：由上往下劃開，邊緣翻起，溝底透光。t 劃到哪
  float y = vP.y * 0.5 + 0.5, best = 0.0, deep = 0.0; for (int i = 0; i < 5; i++) { float f = float(i) - 2.0, c = f * 0.36 * (1.0 - 0.3 * y) + 0.10 * sin(y * 3.0 + f) + (vn(vec2(y * 9.0, f * 3.0 + sd)) - 0.5) * 0.06, a0 = abs(f) * 0.07, a1 = 1.0 - abs(f) * 0.10, u = (y - a0) / (a1 - a0); if (u < 0.0 || u > 1.0) continue; float w = 0.085 * sin(3.1416 * pow(u, 0.6)) + 0.004, d = abs(vP.x - c), on = smoothstep(t * 1.15 - 0.12, t * 1.15 - 0.2, 1.0 - u); best = max(best, smoothstep(w + px / R, w * 0.55, d) * on); deep = max(deep, smoothstep(w * 2.6, 0.0, d) * on); }
  a = max(best * 0.96, deep * 0.4); col = vC.rgb * (best * best * 1.15 + deep * 0.25) * vS.w; }
 else if (k == 17) { // 咒字圈：兩圈轉動的密字，中間一道折線。t 為進度（字一個個亮），p 為轉速
  float N = floor(R * 7.0), rr = r + 0.0; col = vec3(0.0); float ink = smoothstep(1.0, 0.9, r) * smoothstep(0.3, 0.8, r);
  for (int b = 0; b < 2; b++) { float r0 = b == 0 ? 0.76 : 0.52, h = b == 0 ? 0.18 : 0.13, v = (r - r0) / h; if (v < 0.0 || v > 1.0) continue; float an = (ang + time * p * (b == 0 ? 1.0 : -1.6)) / 6.2832 * N * (b == 0 ? 1.0 : 0.72), M = floor(N * (b == 0 ? 1.0 : 0.72)); an = an * M / (N * (b == 0 ? 1.0 : 0.72)); float id = mod(floor(an), M), u = fract(an) * 1.25 - 0.12; if (u < 0.0 || u > 1.0) continue;
   float s = id * 7.3 + sd + float(b) * 31.0, e = 0.0, lw = 0.075; for (int i = 0; i < 3; i++) { float f = float(i), yy = 0.16 + 0.34 * f; e = max(e, smoothstep(lw + 0.05, lw, abs(v - yy)) * step(h21(vec2(s, f)) * 0.45, u) * step(u, 0.62 + 0.38 * h21(vec2(s, f + 4.0)))); float xx = 0.18 + 0.32 * f; e = max(e, smoothstep(lw + 0.05, lw, abs(u - xx)) * step(h21(vec2(s, f + 9.0)) * 0.9, v) * step(0.35, h21(vec2(s, f + 13.0)))); }
   col += vC.rgb * e * (0.55 + 1.1 * smoothstep(0.0, 0.1, t - h21(vec2(s, 2.0)) * 0.9)); }
  float ln = line((r - 0.975) * R, 0.03 + px) + line((r - 0.725) * R, 0.018 + px) * 0.7 + line((r - 0.49) * R, 0.016 + px) * 0.6; float q = mod(ang - time * p * 0.7 + 3.1416, 2.0944) - 1.0472; ln += line((r * cos(q) - 0.235) * R, 0.02 + px) * step(r, 0.48) * 0.8; col += vC.rgb * ln * 0.75; a = ink * 0.62 * vS.w; }
 else if (k == 18) { // 爪印圈：四組三爪往內扣。t 為落地進度，越近收得越緊
  float q = mod(ang + 3.1416 + sd, 1.5708) - 0.7854, lim = mix(1.0, 0.82, t); float cl = 0.0; for (int i = 0; i < 3; i++) { float f = float(i) - 1.0, d = abs(q - f * 0.24 * (1.3 - r * 0.5)) * r, u = (lim - r) / (0.46 - abs(f) * 0.08); if (u > 0.0 && u < 1.0) cl = max(cl, smoothstep(0.055 * (1.0 - u) + px / R, 0.03 * (1.0 - u), d)); }
  float dash = line((r - 0.97) * R, 0.03 + px) * step(0.5, fract(ang * 18.0 / 6.2832)); col = vC.rgb * (cl * (0.9 + 0.6 * t) + dash * 0.5); a = max(cl * 0.7, smoothstep(1.0, 0.3, r) * 0.45 * vS.w); }
 else { float d1 = line((r - 0.93) * R, 0.035 + px), d2 = line((r - 0.74) * R, 0.02 + px); float g = step(0.35, h21(vec2(floor((ang + time * 0.3) * 20.0 / 6.2832), sd))) * smoothstep(0.06, 0.03, abs(r - 0.835)) * step(0.25, fract((ang + time * 0.3) * 20.0 / 6.2832)); float br = smoothstep(0.25, 0.6, vn(vec2(ang * 4.0 + time * 0.5, sd))); float dia = smoothstep(0.055, 0.03, abs(r - 0.835) + abs(fract(ang * 12.0 / 6.2832 + time * 0.05) - 0.5) * 0.28); col = vC.rgb * (d1 * (0.35 + 0.6 * br) + d2 * 0.4 * (1.0 - br) + dia * 0.55 + g * 0.0); }
 gl_FragColor = vec4(max(col, 0.0), 1.0);${TAIL}
 gl_FragColor = vec4(gl_FragColor.rgb * vC.a, clamp(a, 0.0, 1.0) * vC.a); }`,
  });
  const I = instanced(scene, plane, max, ['aA', 'aB', 'aC', 'aD'], mat, 5);
  const [A, B, C, D] = [[], [], [], []];
  I.put = (kind, x, z, rot, sx, sz, t, p, r, g, b, a, y = 0.03, tilt = 0, seed = 0, k = 1) => {
    A[0] = x; A[1] = z; A[2] = rot; A[3] = kind; B[0] = sx; B[1] = sz; B[2] = t; B[3] = p; C[0] = r; C[1] = g; C[2] = b; C[3] = a; D[0] = y; D[1] = tilt; D[2] = seed; D[3] = k;
    I.push(A, B, C, D);
  };
  return I;
}

// ── 直立卡：kind 0 火焰 1 光柱 2 殘影 3 霧柱 4 鬼臉（hot＝張口多大）
export const C = { FLAME: 0, PILLAR: 1, GHOST: 2, WISP: 3, FACE: 4 };
export function makeCards(scene, max, time) {
  const plane = new THREE.PlaneGeometry(1, 1); plane.translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    ...blend, uniforms: { time, uHero: HERO }, side: THREE.DoubleSide,
    // aA: xyz,種子  aB: 寬,高,kind,濃度  aC: rgb（火焰＝外焰色）,白熱度
    vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vUv; flat varying vec4 vC; flat varying vec3 vK;
void main(){ vec3 cr = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]); cr = normalize(cr + vec3(1e-5, 0.0, 0.0)); vec3 up = vec3(0.0, 1.0, 0.0); vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); up = normalize(mix(up, cu, aB.z < 0.5 ? 0.45 : aB.z > 3.5 ? 1.0 : aB.z > 2.5 ? 0.6 : 0.0));
 vec3 w = aA.xyz + cr * position.x * aB.x + up * position.y * aB.y; vUv = uv; vC = aC; vK = vec3(aB.z, aB.w, aA.w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `${VEIL}uniform float time; varying vec2 vUv; flat varying vec4 vC; flat varying vec3 vK;${NOISE}
void main(){ int k = int(vK.x + 0.5); vec2 u = vUv; float x = u.x * 2.0 - 1.0; vec3 col = vec3(0.0); float a = 0.0, s = vK.z;
 if (k == 0) { float n = fbm(vec2(u.x * 2.4 + s * 5.3, u.y * 1.9 - time * 2.3 - s)); float n2 = vn(vec2(u.x * 5.0 - s * 3.1, u.y * 3.6 - time * 3.6)); float sway = (vn(vec2(s * 9.0, u.y * 1.6 - time * 1.7)) - 0.5) * u.y * 0.9; float w = mix(0.72, 0.06, pow(u.y, 0.8)); float d = 1.0 - abs(x + sway) / max(w, 0.02); float f = d * 0.9 + (n - 0.5) * 1.5 + (n2 - 0.5) * 0.5 - u.y * 0.55; f *= smoothstep(0.0, 0.1, u.y); float m = smoothstep(0.08, 0.34, f); float h = smoothstep(0.42, 1.0, f);
  vec3 fc = vC.rgb * 0.74;
  col = fc * m * mix(vec3(0.42, 0.2, 0.2), vec3(1.0), smoothstep(0.08, 0.5, f)) * (0.5 + 0.7 * smoothstep(0.1, 0.6, f)) + mix(fc, vec3(1.0, 0.8, 0.42) * max(fc.r, max(fc.g, fc.b)), 0.55) * h * vC.a * 0.9; a = m * (0.55 + 0.35 * h); }
 else if (k == 1) { float e = max(0.0, 1.0 - abs(x)); float n = 0.6 + 0.6 * vn(vec2(x * 3.0, u.y * 3.0 - time * 0.7 + s)); col = vC.rgb * (pow(e, 3.0) * 0.55 * n + pow(e, 18.0) * 0.8 * vC.a) * pow(max(0.0, 1.0 - u.y), 1.4); }
 else if (k == 2) { float wd = mix(0.70, 0.40, smoothstep(0.0, 0.66, u.y)); wd = mix(wd, 0.23, smoothstep(0.66, 0.78, u.y)); wd *= sqrt(max(0.0, 1.0 - pow(max(0.0, (u.y - 0.8) / 0.18), 2.0))); wd += (vn(vec2(u.y * 7.0 + x, s)) - 0.5) * 0.12 * (1.0 - u.y); float m = smoothstep(wd, wd - 0.1, abs(x)) * smoothstep(0.02, 0.28, u.y + (vn(vec2(x * 6.0, s)) - 0.5) * 0.22); float rim = m * (1.0 - smoothstep(0.0, 0.32, wd - abs(x))); col = vC.rgb * (m * 0.3 + rim * 0.9) * (0.7 + 0.5 * vn(vec2(x * 4.0, u.y * 14.0))); }
 else if (k == 4) { // 鬼臉：額寬下巴尖，兩個空眼窩往下垮，嘴張著喊，臉邊燒散
  float y = u.y * 2.0 - 1.0, n = fbm(vec2(x * 2.2 + s, y * 2.0 - time * 2.6)), op = vC.a; vec2 q = vec2(x, y); float wd = mix(0.24, 0.66, smoothstep(-0.95, 0.3, y)) * sqrt(max(0.0, 1.0 - pow(abs(y * 0.95), 4.0))); float d = wd - abs(x) + (n - 0.5) * 0.3; float m = smoothstep(0.0, 0.16, d); float halo = smoothstep(-0.42, 0.05, d) * (0.35 + n * 0.5);
  vec2 ey = vec2(abs(x) - 0.27, y - 0.13 + abs(x) * 0.5); float eye = smoothstep(0.20, 0.12, length(ey * vec2(0.9, 1.25)) - 0.06 * n); float mo = smoothstep(0.05, -0.04, length(vec2(x * (1.5 - 0.35 * op), (y + 0.45) / (0.7 + 0.75 * op))) - 0.29 - 0.05 * n); float nose = smoothstep(0.07, 0.03, length(vec2(x * 1.3, y + 0.06))); float hole = max(max(eye, mo), nose * 0.8);
  float cheek = (0.5 + 0.5 * smoothstep(0.1, 0.5, d) + 0.35 * smoothstep(0.35, 0.6, y)) * (0.6 + 0.8 * n) * (1.0 - 0.6 * smoothstep(0.16, 0.0, abs(abs(x) - 0.34 - y * 0.25)) * step(y, -0.02)); hole = max(hole, smoothstep(0.025, 0.0, abs(x + 0.18 + 0.06 * sin(y * 17.0))) * step(0.35, y) * 0.8); col = vC.rgb * (m * cheek * (1.0 - hole) + halo * 0.45 * (1.0 - m)) + vC.rgb * eye * smoothstep(0.045, 0.0, length(ey)) * 1.6; a = max(m * 0.75, hole * m * 0.95); }
 else { float n = fbm(vec2(x * 1.3 + s * 4.0, u.y * 1.7 - time * 0.55)); float m = smoothstep(0.3, 0.75, n + (1.0 - abs(x)) * 0.35 - u.y * 0.25) * smoothstep(1.0, 0.5, abs(x)) * smoothstep(1.0, 0.55, u.y) * smoothstep(0.0, 0.15, u.y); col = vC.rgb * m; a = m * vC.a; }
 gl_FragColor = vec4(max(col, 0.0), 1.0);${TAIL}
 gl_FragColor = vec4(gl_FragColor.rgb * vK.y, clamp(a, 0.0, 1.0) * vK.y) * veil(); }`,
  });
  const I = instanced(scene, plane, max, ['aA', 'aB', 'aC'], mat, 12);
  const [A, B, D] = [[], [], []];
  I.put = (kind, x, y, z, w, h, r, g, b, a, hot = 1, seed = 0) => { A[0] = x; A[1] = y; A[2] = z; A[3] = seed; B[0] = w; B[1] = h; B[2] = kind; B[3] = a; D[0] = r; D[1] = g; D[2] = b; D[3] = hot; I.push(A, B, D); };
  return I;
}

// ── 音波：立起來的圓環牆，看得出高度與厚度
export function makeWaves(scene, max, time) {
  const base = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true); base.translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    ...blend, uniforms: { time }, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 aA, aB; varying vec2 vUv; varying vec4 vC; varying vec3 vW; void main(){ vUv = uv; vC = aB; vec3 w = vec3(aA.x + position.x * (aA.z + position.y * 0.35), position.y * aA.w, aA.y + position.z * (aA.z + position.y * 0.35)); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `uniform float time; varying vec2 vUv; varying vec4 vC; varying vec3 vW;${NOISE}
void main(){ float n = 0.45 + 0.75 * vn(vec2(vW.x, vW.z) * 2.2 + time * 3.0); float y = vUv.y; float v = pow(1.0 - y, 1.7) * 0.75 * n * n + smoothstep(0.12, 0.0, y) * 0.55; float l = smoothstep(0.05, 0.0, abs(y - 0.45 - 0.1 * sin(vUv.x * 150.0))) * 0.35; gl_FragColor = vec4(max(vC.rgb * (v + l * (1.0 - y)), 0.0), 1.0);${TAIL}
 gl_FragColor = vec4(gl_FragColor.rgb * vC.a, 0.0); }`,
  });
  const I = instanced(scene, base, max, ['aA', 'aB'], mat, 13);
  const [A, B] = [[], []];
  I.put = (x, z, r, h, cr, cg, cb, a) => { A[0] = x; A[1] = z; A[2] = r; A[3] = h; B[0] = cr; B[1] = cg; B[2] = cb; B[3] = a; I.push(A, B); };
  return I;
}

// ── 傷害數字：一張數字圖集，每個字一個實例
export function makeDigits(scene, max) {
  const S = 64, c = document.createElement('canvas'); c.width = S * 10; c.height = S * 1.5;
  const x = c.getContext('2d');
  x.font = '900 74px Georgia,"Noto Serif TC","Times New Roman",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (let i = 0; i < 10; i++) { x.lineWidth = 11; x.strokeStyle = '#000'; x.strokeText(i, i * S + S / 2, S * 0.78); x.fillStyle = '#fff'; x.fillText(i, i * S + S / 2, S * 0.78); }
  const map = new THREE.CanvasTexture(c);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map } }, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'attribute vec4 aA, aB, aC; varying vec2 vUv; varying vec4 vC; void main(){ vec4 mv = viewMatrix * vec4(aA.xyz, 1.0); mv.xy += (position.xy * vec2(0.68, 1.0) + vec2(aB.x, 0.0)) * aB.y; vUv = vec2((aB.z + uv.x * 0.96 + 0.02) / 10.0, uv.y); vC = aC; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.02) discard; gl_FragColor = vec4(vC.rgb * t.r, t.a * vC.a);${TAIL} }`,
  });
  const I = instanced(scene, new THREE.PlaneGeometry(1, 1), max, ['aA', 'aB', 'aC'], mat, 40);
  I.num = (n, x2, y, z, s, r, g, b, a) => { const t = String(Math.max(0, Math.round(n))); for (let i = 0; i < t.length; i++) I.push([x2, y, z, 0], [(i - (t.length - 1) / 2) * 0.52, s, +t[i], 0], [r, g, b, a]); };
  return I;
}
