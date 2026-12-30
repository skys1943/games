// 主角大劍的刀光：跟著劍身真正掃過的面走，不是貼圖。另外提供劍尖位置（拖劍跑時冒火星用）。
import * as THREE from 'three';
import { NOISE } from './fx-batch.js';

const N = 18, SUB = 5, M = (N - 1) * SUB + 1, LIFE = 0.24; // 每兩格之間補 5 段曲線，衝得再快也不會變折線
const cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
export function makeBlade(scene, hero, time) {
  let bone = null, tried = 0, on = false;
  const tipL = new THREE.Vector3(), midL = new THREE.Vector3(), tip = new THREE.Vector3(), mid = new THREE.Vector3(), list = [];
  const find = () => { // 從綁在 wpn 骨上的頂點找出離握把最遠的一點
    let m = null; hero.traverse((o) => { if (o.isSkinnedMesh && !m) m = o; }); if (!m) return;
    const i = m.skeleton.bones.findIndex((b) => b.name === 'wpn'); if (i < 0) { tried = 999; return; }
    const g = m.geometry.attributes, inv = m.skeleton.boneInverses[i], v = new THREE.Vector3(); let far = 0;
    for (let k = 0; k < g.position.count; k++) { if (g.skinIndex.getX(k) !== i) continue; v.fromBufferAttribute(g.position, k).applyMatrix4(inv); const d = v.lengthSq(); if (d > far) { far = d; tipL.copy(v); } }
    midL.copy(tipL).multiplyScalar(0.3); bone = m.skeleton.bones[i];
  };
  const geo = new THREE.BufferGeometry(), f = (n) => new THREE.BufferAttribute(new Float32Array(M * 2 * n), n).setUsage(THREE.DynamicDrawUsage), pos = f(3), uv = f(2);
  geo.setAttribute('position', pos); geo.setAttribute('uv', uv);
  const ix = []; for (let i = 0; i < M - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } geo.setIndex(ix);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { time }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    // vUv.x 新舊（0 剛掃過），vUv.y 握把到劍尖
    fragmentShader: `uniform float time; varying vec2 vUv; varying vec3 vW;${NOISE}
void main(){ float k = vUv.x, y = vUv.y, n = fbm(vW.xz * 3.2 + vec2(vW.y * 2.0, -time * 2.0)); float live = smoothstep(k * 1.15 - 0.12, k * 1.15 + 0.12, n * 0.75 + y * 0.42);
 float edge = smoothstep(0.80, 0.97, y) * (1.0 - k); vec3 c = mix(vec3(0.75, 0.04, 0.02), vec3(2.0, 0.62, 0.14), y * y * (1.0 - k)) * (0.15 + 0.6 * y) * (1.0 - k * 0.7) + vec3(2.2, 1.5, 0.75) * edge;
 c *= live * smoothstep(0.0, 0.25, y); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 gl_FragColor.a = live * 0.12 * y * (1.0 - k); }`,
  }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 15; scene.add(mesh);
  return {
    tip,
    /** 回傳劍尖位置有沒有算好 */
    update(dt, swing) {
      if (!bone && tried++ < 900) find(); if (!bone) return false;
      hero.updateMatrixWorld(true); tip.copy(tipL).applyMatrix4(bone.matrixWorld); mid.copy(midL).applyMatrix4(bone.matrixWorld);
      if (swing && !on) list.length = 0; on = swing;
      for (const q of list) q.t += dt; while (list.length && list[list.length - 1].t > LIFE) list.pop();
      if (swing && dt > 0) { list.unshift({ a: mid.clone(), b: tip.clone(), t: 0 }); if (list.length > N) list.pop(); }
      const n = list.length; mesh.visible = n > 1; if (n < 2) return true;
      const m = (n - 1) * SUB + 1;
      for (let i = 0; i < m; i++) {
        const j = Math.min(n - 2, Math.floor(i / SUB)), u = i / SUB - j, P = list[Math.max(0, j - 1)], A = list[j], B = list[j + 1], Q = list[Math.min(n - 1, j + 2)];
        for (const [e, o] of [['a', 0], ['b', 1]]) pos.setXYZ(i * 2 + o, cr(P[e].x, A[e].x, B[e].x, Q[e].x, u), Math.max(0.05, cr(P[e].y, A[e].y, B[e].y, Q[e].y, u)), cr(P[e].z, A[e].z, B[e].z, Q[e].z, u));
        const k = Math.max(A.t + (B.t - A.t) * u, 0) / LIFE; uv.setXY(i * 2, Math.max(k, i / (m - 1)), 0); uv.setXY(i * 2 + 1, Math.max(k, i / (m - 1)), 1); // 尾端一定收乾淨
      }
      pos.needsUpdate = uv.needsUpdate = true; geo.setDrawRange(0, (m - 1) * 6); return true;
    },
    clear() { list.length = 0; on = false; mesh.visible = false; },
  };
}
