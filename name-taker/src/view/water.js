// 黑水：一片平面、自製著色。噪聲法線、假反射、燈的碎光、漣漪、墨潮、導電。low 走便宜的路。
import * as THREE from 'three';
import { NOISE } from './fx-batch.js';
import { PITS } from './stage-mats.js';

export const NR = 12, WATER_Y = 0.07, WATER_UP = 0.33;
const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));

export function createWater(scene, stageLights) {
  const u = {
    time: { value: 0 }, uLevel: { value: 0 }, uPit: { value: PITS }, uRip: { value: V4(NR) }, uLp: { value: V4(5) }, uLc: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
    uPg: { value: V4(4) }, uMd: { value: V4(4) }, uTide: { value: 0 }, uOn: { value: 0 }, uShock: { value: new THREE.Vector4(0, 0, 7, 0) }, uTint: { value: new THREE.Color(0.05, 0.42, 0.36) }, uK: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, defines: {},
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float time, uLevel, uTide, uOn, uK; uniform vec4 uPit[4], uRip[${NR}], uLp[5], uPg[4], uMd[4], uShock; uniform vec3 uLc[5], uTint; varying vec3 vW;${NOISE}
void main(){
 vec2 p = vW.xz; for (int i = 0; i < 4; i++) if (p.x > uPit[i].x && p.x < uPit[i].z && p.y > uPit[i].y && p.y < uPit[i].w) discard;
 vec3 V = normalize(cameraPosition - vW); vec2 g = vec2(0.0); float glow = 0.0;
 vec2 q = p * 0.9 + vec2(time * 0.10, time * 0.06), s = p * 2.3 - vec2(time * 0.17, -time * 0.12);
#ifdef LOW
 g = vec2(sin(q.x * 2.3 + sin(q.y * 1.7) * 1.3) + sin(s.y * 1.9 + s.x), sin(q.y * 2.1 + sin(q.x * 1.3) * 1.4) + sin(s.x * 1.7 - s.y)) * 0.05; float n0 = vn(p * 0.35 + time * 0.03);
#else
 float e = 0.09, n0 = fbm(q), a0 = n0 + 0.5 * vn(s); g = vec2(a0 - fbm(q + vec2(e, 0.0)) - 0.5 * vn(s + vec2(e * 2.3, 0.0)), a0 - fbm(q + vec2(0.0, e)) - 0.5 * vn(s + vec2(0.0, e * 2.3))) * 0.95;
 for (int i = 0; i < ${NR}; i++) { float t = uRip[i].z; if (t <= 0.0 || t > 1.5) continue; vec2 d = p - uRip[i].xy; float r = length(d) + 1e-4, w = r - t * 1.9 - 0.15, k = exp(-w * w * 26.0) * (1.0 - t / 1.5) * uRip[i].w; g += d / r * cos(w * 17.0) * k * 0.42; glow += k * k * smoothstep(0.5, 1.0, cos(w * 17.0) * 0.5 + 0.5); }
#endif
 float md = 9.0; for (int i = 0; i < 4; i++) if (uMd[i].z > 0.0) md = min(md, abs(length(p - uMd[i].xy) - uMd[i].z - 0.05 - 0.07 * sin(time * 1.4 + p.x * 3.0)));
 vec3 N = normalize(vec3(g.x * 2.6, 1.0, g.y * 2.6)), R = reflect(-V, N); float f = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
 // 倒影：上方冷光從書牆間漏下來，牆邊近黑
 float sky = smoothstep(0.35, 0.98, R.y + (n0 - 0.5) * 0.5); vec3 env = mix(vec3(0.004, 0.012, 0.014), uTint * 0.62 + vec3(0.02, 0.05, 0.06), sky * sky); float bars = smoothstep(0.55, 0.9, vn(vec2(p.x * 0.8 + g.x * 9.0, p.y * 0.16 + g.y * 5.0))); env += uTint * bars * 0.22 * smoothstep(2.0, -9.0, p.y);
 vec3 c = vec3(0.0016, 0.0042, 0.0054) + env * (0.016 + 0.95 * f) * (0.35 + 1.5 * smoothstep(0.35, 0.75, vn(p * 0.19 + 7.0)));
 for (int i = 0; i < 5; i++) { vec3 l = uLp[i].xyz - vW; float d = length(l); if (d > uLp[i].w) continue; vec3 H = normalize(l / d + V); float nh = max(dot(N, H), 0.0); c += uLc[i] * (pow(nh, 220.0) * 0.4 + pow(nh, 26.0) * 0.022) * pow(1.0 - d / uLp[i].w, 2.0); }
 // 月光碎成一片片
 { vec3 H = normalize(normalize(vec3(-0.42, 0.88, 0.22)) + V); float nh = max(dot(normalize(vec3(g.x * 5.0, 1.0, g.y * 5.0)), H), 0.0); c += vec3(0.16, 0.50, 0.46) * (pow(nh, 420.0) * 0.30 + pow(nh, 34.0) * 0.008); }
 // 磷光：水裡一絲絲的亮，靠近漣漪更亮
 float ph = vn(p * 1.3 + vec2(time * 0.05, 3.0)); float vein = smoothstep(0.055, 0.0, abs(n0 - 0.5)) * smoothstep(0.5, 0.85, ph); float dots = smoothstep(0.90, 0.99, vn(p * 7.0 + vec2(0.0, time * 0.15))) * smoothstep(0.4, 0.8, ph) * (0.5 + 0.5 * sin(time * 2.0 + p.x * 9.0));
 c += uTint * (vein * 0.07 + dots * 0.5 + glow * 0.22); c += vec3(0.16, 0.95, 0.76) * smoothstep(0.07, 0.0, md) * 0.32;
 float al = 0.80 + 0.17 * uLevel + f * 0.3 + glow * 0.2;
 if (uTide > 0.001) { // 墨潮：黑墨漫上來，紅脈越來越密；紙頁周圍讓開並亮一圈
  float pd = 99.0; for (int i = 0; i < 4; i++) if (uPg[i].z > 0.0) pd = min(pd, length(p - uPg[i].xy) - uPg[i].z);
  float n1 = fbm(p * 0.8 + vec2(time * mix(0.12, 0.7, uOn), -time * 0.1)), k = smoothstep(uTide * 1.35, uTide * 1.35 - 0.35, 1.0 - n1) * smoothstep(-0.05, 0.25, pd);
  float rv = smoothstep(mix(0.014, 0.020, uOn), 0.0, abs(n1 - 0.5)) * smoothstep(0.48, 0.80, vn(p * 0.55 - time * 0.2)); float nr = smoothstep(1.1, 0.0, pd);
  c = mix(c, vec3(0.0015, 0.002, 0.003), k * 0.96) + k * (vec3(0.62, 0.016, 0.012) * rv * mix(0.55, 0.85, uOn) + vec3(0.034, 0.0012, 0.0012) * uOn * (0.45 + smoothstep(0.35, 0.75, n1))) * (0.88 + 0.12 * sin(time * 5.0)); al = mix(al, 0.97, k); { vec3 H = normalize(vec3(-0.42, 0.88, 0.22) + V); c += vec3(0.5, 0.42, 0.42) * k * uOn * pow(max(dot(normalize(vec3((n1 - 0.5) * 2.4 + g.x * 5.0, 1.0, g.y * 6.0 + (vn(p * 1.7 + time) - 0.5) * 1.2)), H), 0.0), 90.0) * 0.09; }
  c += vec3(0.20, 0.30, 0.24) * nr * nr * step(0.0, pd) * uTide; c += vec3(0.75, 1.5, 1.25) * smoothstep(0.10, 0.02, abs(pd - 0.08)) * (0.55 + 0.25 * sin(time * 6.0)) * uTide; }
 if (uShock.w > 0.001) { float r = length(p - uShock.xy); vec2 z = p * 1.5 + vec2(floor(time * 22.0) * 3.7, 0.0); float a1 = abs(vn(z + vn(z * 2.0) * 0.8) - 0.5), l1 = smoothstep(0.045, 0.0, a1) + 0.5 * smoothstep(0.03, 0.0, abs(vn(z * 2.7 + 5.0) - 0.5)); float m = smoothstep(uShock.z, uShock.z - 1.5, r); c += vec3(0.30, 1.0, 1.6) * m * uShock.w * (l1 * 1.5 + 0.03); al = mix(al, 1.0, m * l1 * uShock.w); }
 vec2 ed = smoothstep(vec2(15.0, 11.5), vec2(23.0, 17.0), abs(p)); float ek = (1.0 - ed.x) * (1.0 - ed.y);
 gl_FragColor = vec4(max(c * uK * ek, 0.0), clamp(al, 0.0, 1.0));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 48).rotateX(-Math.PI / 2), mat); mesh.renderOrder = 3; mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
  let head = 0, level = 0; const c = new THREE.Color();
  return {
    mesh, u, get y() { return mesh.visible ? mesh.position.y : -9; }, get level() { return level; },
    low(v) { const has = 'LOW' in mat.defines; if (has !== v) { if (v) mat.defines.LOW = 1; else delete mat.defines.LOW; mat.needsUpdate = true; } },
    ripple(x, z, k = 1) { const r = u.uRip.value[head]; head = (head + 1) % NR; r.set(x, z, 0.001, k); },
    shock(x, z, r = 7, k = 1.3) { u.uShock.value.set(x, z, r, k); },
    snap(v) { level = v; },
    clear() { for (const r of u.uRip.value) r.z = 0; u.uShock.value.w = 0; u.uTide.value = u.uOn.value = 0; },
    update(g, t, dt, on, arena) {
      mesh.visible = on; if (!on) return;
      const want = Math.max(0, Math.min(1, g.water?.level || 0)); level += (want - level) * (1 - Math.exp(-dt * 6));
      mesh.position.y = WATER_Y + level * WATER_UP + Math.sin(t * 0.8) * 0.008; u.uLevel.value = level; u.time.value = t % 1000;
      for (const r of u.uRip.value) if (r.z > 0) { r.z += dt; if (r.z > 1.5) r.z = 0; }
      u.uShock.value.w = Math.max(0, u.uShock.value.w - dt * 2.1);
      stageLights.forEach((l, i) => { u.uLp.value[i].set(l.position.x, l.position.y, l.position.z, l.distance * 1.15 || 14); c.copy(l.color).multiplyScalar(l.visible === false ? 0 : Math.min(2.2, l.intensity / 30) * (i ? 1 : 0.42)); u.uLc.value[i].set(c.r, c.g, c.b); });
      const T = g.tide; u.uPg.value.forEach((v, i) => { const q = T?.pages?.[i]; if (q) v.set(q.x, q.z, q.r || 1.8, 1); else v.z = 0; });
      u.uMd.value.forEach((v, i) => { const q = arena.mounds?.[i]; if (q) v.set(q.x, q.z, (q.r || 1.8) * 0.98, 1); else v.z = 0; });
      const tk = T ? (T.on ? 1 : Math.min(1, T.t / 1.8) * 0.72) : 0; u.uTide.value += (tk - u.uTide.value) * (1 - Math.exp(-dt * (T ? 7 : 3))); u.uOn.value += ((T?.on ? 1 : 0) - u.uOn.value) * (1 - Math.exp(-dt * 9));
    },
  };
}
