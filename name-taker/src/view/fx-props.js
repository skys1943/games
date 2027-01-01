// 特效用的實體：落鐘、鐘罩、墓中伸出的手、碎塊、六件裝備、被扯出的名字。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bellGeo, bake, chamfer, rock, M } from './stage-build.js';
import { NOISE } from './fx-batch.js';

const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const hide = new THREE.Matrix4().makeScale(0, 0, 0);

// 固定容量的實例網格
export function pool(scene, geo, mat, max, { cast = true, colors = false } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  if (colors) for (let i = 0; i < max; i++) m.setColorAt(i, new THREE.Color(1, 1, 1));
  m.count = 0; m.setMatrixAt(0, hide);
  scene.add(m);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), mt = new THREE.Matrix4(), c = new THREE.Color();
  return {
    mesh: m,
    begin() { m.count = 0; },
    put(x, y, z, rx, ry, rz, sx, sy = sx, sz = sx, r, g, b) { if (m.count >= max) return; const i = m.count++; m.setMatrixAt(i, mt.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz))); if (colors) m.setColorAt(i, c.setRGB(r ?? 1, g ?? 1, b ?? 1)); },
    putM(mx, r, g, b) { if (m.count >= max) return; const i = m.count++; m.setMatrixAt(i, mx); if (colors) m.setColorAt(i, c.setRGB(r ?? 1, g ?? 1, b ?? 1)); },
    end() { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (colors) m.instanceColor.needsUpdate = true; },
  };
}

/** 半透明的鐘影：只亮輪廓，實例顏色就是亮度 */
export function spectral() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec3 vN, vV, vC; varying float vY; void main(){ vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -mv.xyz; vC = instanceColor; vY = position.y; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vN, vV, vC; varying float vY; void main(){ float f = 1.0 - abs(dot(normalize(vN + vec3(0.0, 0.0, 1e-5)), normalize(vV))); gl_FragColor = vec4(vC * (0.05 + 0.9 * f * f * f + 0.25 * smoothstep(0.12, 0.0, vY)), 0.0);${TAIL} gl_FragColor.a = 0.0; }`,
  });
}
export function bellMesh(seg = 48) {
  const a = bake(bellGeo(seg), 'bronze', { uv: 0.8 });
  const b = bake(new THREE.TorusGeometry(0.1, 0.032, 8, 16), 'bronze', { m: M(0, 1.03, 0), uv: 0.8, tint: 0.7 });
  const parts = [a, b];
  // 鐘身浮雕：一圈凸釘與兩道帶
  for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; parts.push(bake(new THREE.SphereGeometry(0.026, 6, 5), 'bronze', { m: M(Math.cos(t) * 0.414, 0.56, Math.sin(t) * 0.414), tint: 1.4 })); }
  for (let i = 0; i < 4; i++) { const t = i / 4 * Math.PI * 2 + 0.4; parts.push(bake(chamfer(0.16, 0.2, 0.03, 0.01), 'bronze', { m: M(Math.sin(t) * 0.458, 0.29, Math.cos(t) * 0.458, t, -0.1), tint: 1.25, uv: 0.8 })); }
  return mergeGeometries(parts);
}
// 骨手：前臂加彎曲的指頭，從地面往上伸
export function handGeo() {
  const g = [];
  const bone = (x, y, z, l, r, rx, rz) => g.push(bake(new THREE.CapsuleGeometry(r, l, 2, 5), 'bone', { m: M(x, y, z, 0, rx, rz), uv: 1 }));
  bone(-0.035, 0.26, 0, 0.46, 0.028, 0, 0.03); bone(0.035, 0.26, 0.01, 0.46, 0.024, 0, -0.04);
  g.push(bake(chamfer(0.17, 0.15, 0.06, 0.02), 'bone', { m: M(0, 0.6, 0, 0, 0.15), uv: 1 }));
  for (let i = 0; i < 4; i++) { const x = -0.07 + i * 0.047, sp = (i - 1.5) * -0.16; bone(x + -sp * 0.06, 0.73, 0.02, 0.1, 0.016, 0.25, sp); bone(x - sp * 0.16, 0.85, 0.08, 0.08, 0.013, 0.85, sp); bone(x - sp * 0.2, 0.9, 0.17, 0.05, 0.01, 1.7, sp); }
  bone(0.12, 0.64, 0.05, 0.1, 0.017, 0.7, -0.9);
  return mergeGeometries(g);
}
export const shardGeo = () => bake(chamfer(1, 0.24, 0.8, 0.12), 'slab', { jitter: 0.22, uv: 3 });
export const chunkGeo = () => bake(rock, 'slab', { jitter: 0.4, uv: 3 });

export function domeMesh(scene, T, time) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time, map: { value: T.metalC }, k: { value: 0 }, charge: { value: 0 }, crack: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec2 vUv; void main(){ vUv = uv; vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float time, k, charge, crack; uniform sampler2D map; varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec2 vUv;${NOISE}
void main(){ vec3 n = normalize(vN + vec3(0.0, 0.0, 1e-5)); float f = 1.0 - abs(dot(n, normalize(vV))); float an = atan(vL.x, vL.z);
 vec3 tx = texture2D(map, vec2(an * 0.95, vL.y * 1.6)).rgb; float band = smoothstep(0.012, 0.0, abs(vL.y - 0.45)) + smoothstep(0.012, 0.0, abs(vL.y - 0.16)) + smoothstep(0.01, 0.0, abs(vL.y - 0.7)) + smoothstep(0.05, 0.02, vL.y);
 vec2 q = vec2(an * 2.6, vL.y * 5.0); float c1 = abs(vn(q + vn(q * 2.0) * 0.6) - 0.5); float cr = smoothstep(0.035 * crack, 0.0, c1) * step(0.01, crack) * smoothstep(0.2, 0.7, vn(q * 0.6 + 3.0) + crack * 0.5);
 float grow = smoothstep(k * 1.15, k * 1.15 - 0.15, 1.0 - vL.y); float pulse = 0.6 + 0.4 * sin(time * (6.0 + charge * 14.0));
 float lit = 0.35 + 0.75 * max(0.0, dot(n, normalize(vec3(-0.35, 0.8, 0.45)))); float bump = 0.55 + 0.9 * vn(vec2(an * 9.0, vL.y * 22.0)); vec3 col = tx * tx * vec3(1.25, 0.95, 0.7) * lit * bump * 1.5 + vec3(0.9, 0.42, 0.14) * pow(f, 3.0) * 0.8 + vec3(1.9, 0.6, 0.16) * band * (0.12 + charge * pulse * 0.9) + vec3(3.2, 1.3, 0.35) * cr; col += vec3(1.6, 0.25, 0.08) * charge * charge * 0.35 * pulse;
 float a = (gl_FrontFacing ? 0.42 + 0.4 * pow(f, 1.6) + 0.12 * bump : 0.3) + band * 0.35 + cr; a *= grow; gl_FragColor = vec4(max(col, 0.0), clamp(a, 0.0, 0.92));${TAIL} }`,
  });
  const m = new THREE.Mesh(bellGeo(56), mat);
  m.visible = false; m.renderOrder = 11; m.frustumCulled = false;
  scene.add(m);
  return m;
}

// 名字：每個字一張發光的字卡
export function nameMeshes(scene, time) {
  const draw = (ch) => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '176px "Brush","Yuji Boku","Noto Serif TC","Noto Serif CJK TC",serif';
    x.shadowColor = '#f00'; x.shadowBlur = 22; x.fillStyle = '#f00'; x.fillText(ch, 128, 134);
    x.shadowBlur = 0; x.fillStyle = '#ff0'; x.fillText(ch, 128, 134);
    return new THREE.CanvasTexture(c);
  };
  return ['喪', '鐘', '落', '款', '奪', '名'].map((ch, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { time, map: { value: null }, a: { value: 0 }, form: { value: 0 }, burst: { value: 0 }, seed: { value: ch.charCodeAt(0) % 9 }, tint: { value: i > 3 ? new THREE.Vector3(0.62, 0.72, 2.1) : i < 2 ? new THREE.Vector3(1, 1, 1) : new THREE.Vector3(0.1, 1.05, 1.5) } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform sampler2D map; uniform float time, a, form, burst, seed; uniform vec3 tint; varying vec2 vUv;${NOISE}
void main(){ vec2 u = vUv; u.x += (vn(vec2(u.y * 9.0, time * 7.0 + seed)) - 0.5) * 0.10 * (1.0 - form); vec2 e = u - 0.5; u -= e * burst * 0.3; vec4 t = texture2D(map, u); float n = fbm(vUv * 5.0 + seed); float er = smoothstep(1.0 - form, 1.25 - form, n + 0.25) * (1.0 - smoothstep(burst * 1.3 - 0.25, burst * 1.3, 1.0 - n) * step(0.001, burst));
 float hl = t.r * t.r; vec3 c = vec3(1.3, 0.42, 0.07) * hl * hl * hl * 0.1 * (1.0 - t.g) + vec3(2.3, 1.55, 0.72) * t.g * (0.75 + 0.5 * n); c *= tint; gl_FragColor = vec4(max(c * er, 0.0), 1.0);${TAIL}
 gl_FragColor = vec4(gl_FragColor.rgb * a, max(hl * hl * 0.25, t.g) * er * a * 0.8); }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.visible = false; m.renderOrder = 30; m.frustumCulled = false; m.userData.draw = () => { if (!mat.uniforms.map.value) mat.uniforms.map.value = draw(ch); };
    scene.add(m);
    return m;
  });
}

// 六件裝備：可辨識的小模型。每件 1～2 個網格
export function relicModels(scene, mats) {
  const mk = (list, glow) => {
    const g = new THREE.Group(), by = {};
    for (const [mat, geo, m, o] of list) (by[mat] ||= []).push(bake(geo, mat, { m, uv: 1.2, ...o }));
    for (const k in by) { const mesh = new THREE.Mesh(mergeGeometries(by[k]), k === 'glow' ? new THREE.MeshStandardMaterial({ color: 0x111111, emissive: glow, emissiveIntensity: 3.2 }) : mats[k]); mesh.castShadow = true; g.add(mesh); }
    g.visible = false; scene.add(g);
    return g;
  };
  const tor = (R, r, a = 6.3) => new THREE.TorusGeometry(R, r, 8, 26, a), cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s), sph = (r) => new THREE.SphereGeometry(r, 14, 10), cyl = (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s);
  const curve = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 20, r, 7);
  const cape = new THREE.PlaneGeometry(0.95, 1.05, 12, 10);
  { const p = cape.attributes.position; for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i) / 1.05, x = p.getX(i); p.setX(i, x * (0.5 + v * 0.75)); p.setZ(i, Math.sin(x * 16) * 0.06 * v - Math.abs(x) * 0.5 * (1 - v)); if (v > 0.95) p.setY(i, p.getY(i) + Math.sin(x * 31) * 0.09); } cape.computeVertexNormals(); }
  const visor = new THREE.SphereGeometry(0.42, 20, 14, 0, 6.3, 0, 1.75);
  return {
    // 戒指：蛇信分岔夾住雷石
    fork: mk([['bronze', tor(0.36, 0.06), M(0, 0, 0)], ['bronze', curve([[0, 0.34, 0], [-0.08, 0.5, 0], [-0.24, 0.62, 0.02]], 0.035), M()], ['bronze', curve([[0, 0.34, 0], [0.08, 0.5, 0], [0.24, 0.62, 0.02]], 0.035), M()], ['glow', new THREE.OctahedronGeometry(0.13), M(0, 0.56, 0)]], 0x4fc8ff),
    cloak: mk([['cloth', cape, M(0, -0.05, 0), { color: 0xb8451c }], ['iron', cyl(0.05, 0.05, 0.62), M(0, 0.46, 0.0, 0, 0, Math.PI / 2)], ['glow', new THREE.TorusGeometry(0.1, 0.025, 6, 14), M(0, 0.42, 0.07)], ['glow', chamfer(0.52, 0.03, 0.02, 0.008), M(0, -0.5, 0.05)]], 0xff5a18),
    boots: mk([-1, 1].flatMap((s) => [['iron', cyl(0.15, 0.12, 0.5), M(s * 0.2, 0.1, -0.08), { tint: 1.4 }], ['iron', cyl(0.19, 0.16, 0.1), M(s * 0.2, 0.36, -0.08), { tint: 1.7 }], ['iron', chamfer(0.22, 0.17, 0.46, 0.07), M(s * 0.2, -0.2, 0.08), { tint: 1.4 }], ['glow', chamfer(0.24, 0.045, 0.5, 0.015), M(s * 0.2, -0.3, 0.08)], ['glow', chamfer(0.03, 0.34, 0.03, 0.01), M(s * 0.2, 0.1, 0.07)]]), 0xff6a1a),
    // 引雷釘：長釘，釘帽上纏電弧環
    rod: mk([['iron', cone(0.1, 0.95, 5), M(0, -0.12, 0, 0, Math.PI), { tint: 1.8 }], ['bronze', cyl(0.2, 0.14, 0.12, 8), M(0, 0.4, 0)], ['glow', tor(0.22, 0.02), M(0, 0.16, 0, 0, 1.3)], ['glow', tor(0.16, 0.018), M(0, -0.08, 0, 0, 1.8)], ['glow', sph(0.07), M(0, 0.52, 0)]], 0x6fd8ff),
    // 回身斬柄：斷劍柄，兩端都有刃光
    hilt: mk([['leather', cyl(0.05, 0.05, 0.42), M(0, 0, 0)], ['iron', chamfer(0.58, 0.08, 0.12, 0.03), M(0, 0.24, 0), { tint: 1.9 }], ['iron', chamfer(0.58, 0.08, 0.12, 0.03), M(0, -0.24, 0), { tint: 1.9 }], ['glow', cone(0.075, 0.5, 4), M(0, 0.52, 0)], ['glow', cone(0.075, 0.5, 4), M(0, -0.52, 0, 0, Math.PI)]].map((v) => (v[0] === 'leather' ? ['wood', ...v.slice(1)] : v)), 0xcfe0ff),
    mask: mk([['bone', visor, M(0, 0.02, 0, 0, 1.25, 0, [1, 1, 1.2])], ['bone', chamfer(0.36, 0.2, 0.12, 0.05), M(0, -0.36, 0.3)], ['glow', sph(0.1), M(-0.16, 0.06, 0.4, 0, 0, 0.3, [1.15, 0.6, 0.6])], ['glow', sph(0.1), M(0.16, 0.06, 0.4, 0, 0, -0.3, [1.15, 0.6, 0.6])], ['iron', cone(0.06, 0.34), M(-0.36, 0.34, 0.05, 0, 0, 0.5)], ['iron', cone(0.06, 0.34), M(0.36, 0.34, 0.05, 0, 0, -0.5)]], 0x4dff7a),
    // 遊魂珠、吞雷管、遲來的影、拖屍鉤、傾火壺、灰燼冠、縫屍線、牽魂索、霜骨踝、蛻下的皮
    orb: mk([['glow', sph(0.26), M(0, -0.12, 0)], ['bronze', tor(0.33, 0.035), M(0, -0.12, 0, 0, 0.5)], ['bronze', tor(0.33, 0.035), M(0, -0.12, 0, 1.57, 0.2)], ['iron', curve([[-0.42, 0.62, 0], [-0.3, 0.36, 0.03], [0, 0.2, 0.06], [0.3, 0.36, 0.03], [0.42, 0.62, 0]], 0.03), M(), { tint: 1.8 }]], 0x5fc8ff),
    beam: mk([['iron', cyl(0.17, 0.24, 0.86, 12), M(0, -0.06, 0), { tint: 1.6 }], ['bronze', tor(0.24, 0.045), M(0, -0.44, 0, 0, 1.57)], ['bronze', tor(0.2, 0.05), M(0, 0.36, 0, 0, 1.57)], ['bronze', tor(0.21, 0.035), M(0, 0, 0, 0, 1.57)], ['glow', sph(0.15), M(0, 0.44, 0)], ...[0, 1, 2].map((i) => ['glow', chamfer(0.035, 0.5, 0.03, 0.01), M(Math.sin(i * 2.09) * 0.21, -0.12, Math.cos(i * 2.09) * 0.21, i * 2.09)])], 0x7fe0ff),
    echo: mk([['iron', new THREE.SphereGeometry(0.4, 14, 8, 0, 6.3, 0, 1.4), M(0, -0.1, 0, 0, 0, 0.25, [1.15, 0.9, 0.9]), { tint: 1.7 }], ['iron', new THREE.SphereGeometry(0.33, 14, 8, 0, 6.3, 0, 1.4), M(0.12, -0.3, 0, 0, 0, -0.1, [1.15, 0.8, 0.9]), { tint: 1.4 }], ['iron', cone(0.08, 0.5), M(-0.2, 0.36, 0, 0, 0, 0.35), { tint: 1.7 }], ['glow', tor(0.42, 0.028), M(0.02, -0.12, 0, 0, 1.4, 0.25)], ['glow', tor(0.36, 0.022), M(0.14, -0.34, 0, 0, 1.5)]], 0xa070ff),
    hook: mk([['iron', curve([[0, 0.56, 0], [0, 0.1, 0], [0.08, -0.28, 0], [-0.16, -0.5, 0], [-0.38, -0.28, 0], [-0.34, -0.08, 0]], 0.06), M(), { tint: 1.9 }], ['iron', cone(0.09, 0.24), M(-0.32, 0.02, 0, 0, 0, -0.2), { tint: 2 }], ['bronze', tor(0.13, 0.04), M(0, 0.66, 0)], ['glow', curve([[-0.13, -0.42, 0.06], [-0.32, -0.28, 0.06], [-0.32, -0.12, 0.06]], 0.022), M()]], 0xbfd4ff),
    wave: mk([['bronze', new THREE.LatheGeometry([[0.12, -0.5], [0.2, -0.48], [0.34, -0.2], [0.33, 0.02], [0.14, 0.26], [0.12, 0.42], [0.2, 0.5]].map((v) => new THREE.Vector2(...v)), 18), M(0, 0, 0, 0, 0, 0.4), { tint: 1.5 }], ['bronze', tor(0.18, 0.03), M(0.3, 0.12, 0, 0, 0, 0.3)], ['glow', cone(0.17, 0.4, 8), M(-0.3, 0.58, 0, 0, 0, 0.5)], ['glow', tor(0.335, 0.025), M(0.03, -0.08, 0, 0, 1.57, 0)]], 0xff6a18),
    crown: mk([['iron', cyl(0.36, 0.32, 0.18, 14), M(0, -0.18, 0), { tint: 1.2 }], ...[0, 1, 2, 3, 4, 5].flatMap((i) => [['iron', cone(0.085, 0.5, 4), M(Math.sin(i * 1.047) * 0.34, 0.12, Math.cos(i * 1.047) * 0.34, i * 1.047, 0.12), { tint: 1.5 }], ['glow', sph(0.05), M(Math.sin(i * 1.047 + 0.52) * 0.36, -0.16, Math.cos(i * 1.047 + 0.52) * 0.36)]])], 0xff5a14),
    giant: mk([['bone', cyl(0.025, 0.045, 1.15, 6), M(0, 0, 0, 0, 0, 0.6)], ['bone', tor(0.07, 0.022), M(-0.36, 0.52, 0)], ['glow', curve([[-0.36, 0.52, 0], [0.1, 0.5, 0.16], [0.36, 0.2, 0.02], [0, 0, 0.18], [-0.34, -0.18, 0.04], [0.1, -0.42, 0.12]], 0.022), M()], ['cloth', chamfer(0.34, 0.22, 0.05, 0.02), M(-0.14, -0.3, 0, 0, 0, 0.3), { color: 0x7a8a5a }]], 0x5dff80),
    leash: mk([...[0, 1, 2, 3, 4, 5, 6].map((i) => ['iron', new THREE.TorusGeometry(0.11, 0.032, 6, 12), M(Math.sin(i * 0.95) * 0.32, 0.5 - i * 0.16, Math.cos(i * 0.95) * 0.1, i % 2 ? 1.57 : 0, 0, 0, [0.85, 1.2, 1]), { tint: 1.9 }]), ['glow', sph(0.1), M(-0.2, -0.62, 0)], ['glow', tor(0.16, 0.024), M(0, 0.62, 0)]], 0x58ff90),
    frost: mk([['bone', tor(0.32, 0.07), M(0, -0.12, 0, 0, 1.25), { tint: 1.2 }], ...[0, 1, 2, 3, 4].map((i) => ['glow', cone(0.07, 0.3 + (i % 2) * 0.18, 5), M(Math.sin(i * 1.257) * 0.33, 0.06 + (i % 2) * 0.05, Math.cos(i * 1.257) * 0.33, i * 1.257, 0.25)])], 0x60b8ff),
    decoy: mk([['cloth', cape, M(0, -0.1, 0, 0.15, 0, 0, [0.8, 0.95, 1]), { color: 0xa090b8 }], ['bone', new THREE.SphereGeometry(0.2, 12, 8, 0, 6.3, 0, 1.9), M(0, 0.5, 0.02, 0, 0.5, 0, [0.85, 1.1, 0.8])], ['glow', sph(0.035), M(-0.07, 0.5, 0.17)], ['glow', sph(0.035), M(0.07, 0.5, 0.17)], ['glow', chamfer(0.02, 0.7, 0.02, 0.006), M(0, -0.1, 0.06)]], 0xb08cff),
    // 第二座墓：鐘舌、蒙喪布、圈赦筆、眉批、穿喉釘、缺月刃、火種袋、同命線
    tongue: mk([['bronze', curve([[0, 0.6, 0], [0, 0.2, 0], [0, -0.1, 0]], 0.05), M(), { tint: 1.4 }], ['bronze', sph(0.24), M(0, -0.3, 0), { tint: 1.6 }], ['bronze', tor(0.12, 0.035), M(0, 0.66, 0)], ['glow', tor(0.25, 0.028), M(0, -0.3, 0, 0, 1.57)], ['glow', sph(0.06), M(0, -0.58, 0)]], 0xffb040),
    pall: mk([['cloth', cape, M(0, -0.05, 0, 0, 0, 0, [0.95, 1.05, 1]), { color: 0x5a5048 }], ['bronze', tor(0.2, 0.04), M(0, 0.46, 0, 0, 1.4), { tint: 1.6 }], ['glow', chamfer(0.5, 0.03, 0.02, 0.008), M(0, -0.42, 0.05)], ['glow', sph(0.07), M(0, 0.3, 0.1)]], 0xffb040),
    loop: mk([['wood', cyl(0.035, 0.045, 0.95, 8), M(0.1, 0.06, 0, 0, 0, 0.5), { tint: 1.6 }], ['bronze', cyl(0.06, 0.06, 0.09, 8), M(-0.1, -0.29, 0, 0, 0, 0.5), { tint: 1.7 }], ['glow', cone(0.075, 0.3, 8), M(-0.2, -0.47, 0, 0, 0, 0.5 + Math.PI)], ['glow', tor(0.36, 0.024, 5.3), M(0, -0.05, 0.05, 0, 0, 0.6)]], 0x30ffcc),
    margin: mk([['page', chamfer(0.34, 0.98, 0.03, 0.01), M(0, -0.04, 0, 0, 0, 0.12), { tint: 1.7, uv: 0.8 }], ['cloth', chamfer(0.05, 0.36, 0.03, 0.01), M(-0.04, 0.6, 0, 0, 0, 0.12), { color: 0xa02414 }], ['glow', chamfer(0.035, 0.7, 0.045, 0.01), M(0.1, -0.03, 0, 0, 0, 0.12)], ['glow', chamfer(0.12, 0.12, 0.05, 0.01), M(-0.09, 0.26, 0, 0, 0, 0.12)]], 0x30ffcc),
    nail: mk([['iron', cone(0.075, 1.05, 4), M(0, -0.1, 0, 0, Math.PI), { tint: 2 }], ['iron', chamfer(0.3, 0.1, 0.3, 0.03), M(0, 0.46, 0), { tint: 2 }], ['iron', cone(0.05, 0.7, 4), M(0.24, -0.06, 0, 0, Math.PI, 0.3), { tint: 1.7 }], ['glow', tor(0.13, 0.022), M(0, 0.1, 0, 0, 1.57)], ['glow', chamfer(0.02, 0.6, 0.1, 0.006), M(0, 0.05, 0.04)]], 0x6fd8ff),
    moon: mk([['iron', tor(0.42, 0.075, 3.7), M(0.12, 0, 0, 0, 0, 1.3), { tint: 2.2 }], ['wood', cyl(0.045, 0.045, 0.36), M(0.0, -0.52, 0, 0, 0, 0.6), { tint: 1.2 }], ['glow', tor(0.5, 0.022, 3.5), M(0.12, 0, 0, 0, 0, 1.4)]], 0xdce8ff),
    coal: mk([['cloth', new THREE.SphereGeometry(0.34, 14, 10), M(0, -0.16, 0, 0, 0, 0, [1, 0.95, 0.85]), { color: 0x7a3a1c }], ['cloth', cyl(0.24, 0.12, 0.22, 10), M(0, 0.24, 0), { color: 0x8a4a24 }], ['bronze', tor(0.14, 0.035), M(0, 0.14, 0, 0, 1.57)], ['glow', sph(0.12), M(0, 0.36, 0)], ['glow', sph(0.06), M(0.16, 0.5, 0)], ['glow', sph(0.05), M(-0.13, 0.55, 0)]], 0xff6a18),
    bind: mk([['cloth', tor(0.3, 0.05), M(-0.17, 0.06, 0, 0.4), { color: 0x9a2015 }], ['cloth', tor(0.3, 0.05), M(0.17, -0.06, 0, -0.4), { color: 0x3a6a3a }], ['glow', curve([[-0.42, -0.4, 0], [-0.1, -0.1, 0.12], [0.1, 0.1, -0.12], [0.42, 0.44, 0]], 0.026), M()], ['glow', sph(0.075), M(0, 0, 0.05)]], 0x58ff90),
    // 刻碑刻開的：歸雷環、灰燼殼、刻名刀、餓火、啞唱班、閃骨、掌中口、歸刃索
    ward: mk([['bronze', cyl(0.3, 0.36, 0.36, 14), M(0, -0.04, 0), { tint: 1.5 }], ['bronze', tor(0.36, 0.045), M(0, 0.15, 0, 0, 1.57)], ['bronze', tor(0.38, 0.045), M(0, -0.22, 0, 0, 1.57)], ['glow', tor(0.5, 0.022, 4.4), M(0, 0, 0, 0, 1.2)], ['glow', tor(0.5, 0.022, 4.4), M(0, 0, 0, 2, 1.9)], ['glow', new THREE.OctahedronGeometry(0.11), M(0, -0.03, 0.36)]], 0x6fd8ff),
    shell: mk([['iron', new THREE.SphereGeometry(0.46, 14, 10, 0, 6.3, 0, 1.9), M(0, -0.12, 0, 0, 0, 0, [1, 1.05, 0.62]), { tint: 0.85 }], ['iron', chamfer(0.3, 0.16, 0.34, 0.06), M(-0.38, 0.24, 0, 0, 0, 0.35), { tint: 1.1 }], ['iron', chamfer(0.3, 0.16, 0.34, 0.06), M(0.38, 0.24, 0, 0, 0, -0.35), { tint: 1.1 }], ['glow', curve([[0.02, 0.28, 0.24], [0.1, 0.1, 0.31], [-0.04, -0.06, 0.32], [0.08, -0.3, 0.26]], 0.022), M()], ['glow', curve([[-0.04, -0.06, 0.32], [-0.22, -0.02, 0.27], [-0.3, 0.1, 0.2]], 0.016), M()]], 0xff5a18),
    sigil: mk([['iron', new THREE.TorusGeometry(0.29, 0.1, 6, 8), M(0, 0, 0), { tint: 1.9 }], ['iron', chamfer(0.13, 0.52, 0.05, 0.02), M(0, 0.42, 0), { tint: 2.2 }], ['cloth', cyl(0.05, 0.05, 0.42, 8), M(0, -0.48, 0), { color: 0x7a2318 }], ['glow', tor(0.3, 0.018), M(0, 0, 0.1)], ['glow', chamfer(0.24, 0.035, 0.05, 0.01), M(0, 0.05, 0.03)], ['glow', chamfer(0.035, 0.26, 0.05, 0.01), M(0.02, -0.02, 0.03, 0, 0, 0.3)]], 0xffb040),
    hunger: mk([['iron', chamfer(0.68, 0.36, 0.5, 0.06), M(0, -0.3, 0), { tint: 1.5 }], ...[-1, 0, 1].map((i) => ['bone', cone(0.07, 0.2, 4), M(i * 0.2, -0.03, 0.2, 0, 0, 0)]), ['glow', cone(0.2, 0.55, 7), M(0, 0.18, 0)], ['glow', cone(0.11, 0.36, 6), M(0.18, 0.08, 0.02, 0, 0, -0.3)], ['glow', cone(0.1, 0.3, 6), M(-0.18, 0.05, 0.02, 0, 0, 0.3)]], 0xff6a18),
    choir: mk([['wood', chamfer(0.3, 0.92, 0.09, 0.03), M(-0.22, 0, 0, 0.35, 0, 0.16), { tint: 2 }], ['wood', chamfer(0.3, 0.92, 0.09, 0.03), M(0.22, 0, 0, -0.35, 0, -0.16), { tint: 2 }], ['cloth', tor(0.12, 0.03), M(0, 0.5, 0), { color: 0x8a2416 }], ...[0.26, 0, -0.26].map((y) => ['glow', sph(0.085), M(0, y, 0.12)])], 0x58ff90),
    flash: mk([['bone', cyl(0.09, 0.07, 0.6, 8), M(0, 0.24, 0), { tint: 1.3 }], ['bone', sph(0.15), M(0, -0.1, 0), { tint: 1.3 }], ['bone', chamfer(0.2, 0.14, 0.46, 0.06), M(0, -0.26, 0.12), { tint: 1.3 }], ['glow', curve([[0.22, 0.56, 0], [0.12, 0.22, 0.1], [0.28, 0.14, 0.05], [0.14, -0.26, 0.12]], 0.024), M()], ['glow', curve([[-0.2, 0.46, -0.06], [-0.3, 0.1, -0.06], [-0.2, -0.3, -0.04]], 0.016), M()]], 0x7fe0ff),
    maw: mk([['cloth', chamfer(0.44, 0.46, 0.16, 0.07), M(0, -0.16, 0), { color: 0x5b4a72 }], ...[-0.17, -0.06, 0.06, 0.17].map((x, i) => ['cloth', new THREE.CapsuleGeometry(0.052, 0.3, 3, 7), M(x, 0.24 + (i === 1 || i === 2 ? 0.06 : 0), 0, 0, 0, -x * 0.9), { color: 0x5b4a72 }]), ['cloth', new THREE.CapsuleGeometry(0.055, 0.2, 3, 7), M(0.3, -0.06, 0.02, 0, 0, -0.9), { color: 0x5b4a72 }], ['glow', new THREE.TorusGeometry(0.12, 0.022, 6, 16), M(0, -0.14, 0.09, 0, 0, 0, [1.3, 0.8, 1])], ...[-0.08, 0, 0.08].map((x) => ['bone', cone(0.03, 0.1, 4), M(x, -0.09, 0.1, 0, Math.PI), { tint: 1.5 }])], 0xb890ff),
    return: mk([['iron', cone(0.12, 0.62, 4), M(0.16, 0.24, 0, 0, 0, -0.5), { tint: 2.3 }], ['iron', chamfer(0.28, 0.06, 0.1, 0.02), M(0, -0.04, 0, 0, 0, -0.5), { tint: 1.8 }], ['cloth', cyl(0.045, 0.045, 0.28, 8), M(-0.08, -0.17, 0, 0, 0, -0.5), { color: 0x3c3058 }], ['glow', curve([[-0.16, -0.3, 0], [-0.42, -0.34, 0.04], [-0.5, 0.06, 0.04], [-0.24, 0.42, 0], [0.1, 0.62, 0]], 0.02), M()], ['glow', cone(0.07, 0.16, 5), M(0.16, 0.64, 0, 0, 0, -1.3)]], 0xb890ff),
    // 第四批：回燈索、縫裂刀、墜棺、守靈圈、撞棺肩、踏骨靴、骨牌座、記恨碑
    recoil: mk([...[0, 1, 2, 3].map((i) => ['iron', new THREE.TorusGeometry(0.1, 0.03, 6, 12), M(-0.24 + i * 0.02, 0.58 - i * 0.16, 0, i % 2 ? 1.57 : 0, 0, 0, [0.85, 1.2, 1]), { tint: 1.9 }]), ['bronze', cyl(0.2, 0.24, 0.1, 8), M(0.06, 0.02, 0), { tint: 1.6 }], ['bronze', cyl(0.24, 0.2, 0.08, 8), M(0.06, -0.5, 0), { tint: 1.6 }], ...[0, 1, 2, 3].map((i) => ['bronze', cyl(0.018, 0.018, 0.46, 5), M(0.06 + Math.sin(i * 1.57 + 0.8) * 0.2, -0.24, Math.cos(i * 1.57 + 0.8) * 0.2)]), ['glow', new THREE.OctahedronGeometry(0.14), M(0.06, -0.24, 0, 0, 0, 0, [1, 1.3, 1])], ['glow', curve([[0.2, -0.1, 0.1], [0.5, 0.1, 0.05], [0.42, 0.48, 0], [0.1, 0.56, 0.04], [-0.1, 0.34, 0.1]], 0.022), M()]], 0x6fd8ff),
    seam: mk([['iron', cone(0.12, 0.72, 4), M(0.12, 0.26, 0, 0, 0, -0.35, [1, 1, 0.35]), { tint: 2.4 }], ['iron', chamfer(0.3, 0.07, 0.1, 0.02), M(-0.02, -0.1, 0, 0, 0, -0.35), { tint: 1.7 }], ['wood', cyl(0.05, 0.06, 0.4, 8), M(-0.1, -0.32, 0, 0, 0, -0.35), { tint: 1.6 }], ['glow', curve([[-0.5, 0.42, 0.08], [-0.22, 0.2, 0.08], [0.06, 0.16, 0.1], [0.48, -0.2, 0.08]], 0.024), M()], ...[-0.34, -0.06, 0.2].map((v, i) => ['glow', chamfer(0.02, 0.2, 0.02, 0.005), M(v, 0.28 - i * 0.09, 0.1, 0, 0, 0.5)])], 0xffa030),
    coffin: mk([['wood', new THREE.ExtrudeGeometry(new THREE.Shape([[-0.18, -0.62], [0.18, -0.62], [0.34, 0.24], [0.2, 0.62], [-0.2, 0.62], [-0.34, 0.24]].map((v) => new THREE.Vector2(...v))), { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), M(0, 0, -0.08, 0, 0, 0.16), { tint: 1.9 }], ['iron', chamfer(0.66, 0.08, 0.04, 0.01), M(-0.03, 0.22, 0.12, 0, 0, 0.16), { tint: 2 }], ['iron', chamfer(0.44, 0.08, 0.04, 0.01), M(0.06, -0.36, 0.12, 0, 0, 0.16), { tint: 2 }], ['iron', cone(0.05, 0.4, 5), M(0, 0.02, 0.28, 0, -1.57), { tint: 2.2 }], ['glow', curve([[-0.1, 0.5, 0.11], [0.02, 0.3, 0.12], [-0.08, 0.02, 0.11], [0.1, -0.2, 0.12], [0.06, -0.56, 0.11]], 0.02), M()], ['glow', chamfer(0.42, 0.03, 0.2, 0.01), M(0.1, -0.64, 0, 0, 0, 0.16)]], 0xff5a18),
    vigil: mk([...Array.from({ length: 9 }, (_, i) => ['page', new THREE.TorusGeometry(0.085, 0.032, 4, 14), M(Math.sin(i * 0.698) * 0.4, Math.cos(i * 0.698) * 0.4, 0, i * 0.5, 0, 0), { tint: 2.1 }]), ['cloth', tor(0.4, 0.014), M(), { color: 0x9a2015 }], ['bone', new THREE.SphereGeometry(0.16, 12, 9), M(0, 0.02, 0, 0, 0, 0, [0.9, 1.05, 0.9]), { tint: 1.4 }], ['bone', chamfer(0.16, 0.08, 0.12, 0.03), M(0, -0.14, 0.05), { tint: 1.4 }], ['glow', sph(0.035), M(-0.06, 0.03, 0.14)], ['glow', sph(0.035), M(0.06, 0.03, 0.14)]], 0x58ff90),
    ram: mk([['iron', new THREE.SphereGeometry(0.42, 14, 8, 0, 6.3, 0, 1.5), M(0, 0, 0, 0, 0, 0.35, [1.1, 0.9, 0.95]), { tint: 1.6 }], ['iron', new THREE.SphereGeometry(0.36, 14, 8, 0, 6.3, 0, 1.4), M(0.2, -0.2, 0, 0, 0, -0.3, [1.1, 0.8, 0.95]), { tint: 1.3 }], ...[[-0.38, 0.28, 0.9], [-0.1, 0.46, 0.25], [0.2, 0.38, -0.35]].map(([x, y, a]) => ['bone', cone(0.085, 0.36, 5), M(x, y, 0.06, 0, 0, a), { tint: 1.5 }]), ['bronze', tor(0.42, 0.035), M(0.02, -0.04, 0, 0, 1.45, 0.35), { tint: 1.6 }], ['glow', chamfer(0.42, 0.035, 0.03, 0.01), M(0.04, 0.1, 0.38, 0, 0, 0.35)]], 0xffd890),
    grave: mk([['cloth', cyl(0.15, 0.13, 0.5), M(0, 0.16, -0.1), { color: 0x6a4a34 }], ['iron', cyl(0.17, 0.17, 0.08), M(0, 0.36, -0.1), { tint: 1.7 }], ['cloth', chamfer(0.25, 0.2, 0.56, 0.08), M(0, -0.16, 0.06), { color: 0x6a4a34 }], ['iron', chamfer(0.28, 0.06, 0.6, 0.02), M(0, -0.28, 0.06), { tint: 1.8 }], ...[[-0.09, -0.12], [0.09, -0.12], [-0.09, 0.08], [0.09, 0.08], [0, 0.28]].map(([x, z]) => ['bone', cone(0.045, 0.24, 5), M(x, -0.42, z, 0, Math.PI), { tint: 1.6 }]), ['glow', chamfer(0.3, 0.025, 0.62, 0.008), M(0, -0.24, 0.06)], ['glow', sph(0.05), M(0, 0.02, 0.3)]], 0xffe0a0),
    domino: mk([...[[-0.34, 0.5, 0], [0.0, 0.62, -0.2], [0.36, 0.74, -0.62]].map(([x, h, a]) => ['marble', chamfer(0.13, h, 0.34, 0.03), M(x, h / 2 - 0.34 - Math.abs(a) * 0.06, 0, 0, 0, a), { tint: 1.5 }]), ['stone', chamfer(1.05, 0.13, 0.5, 0.04), M(0.02, -0.42, 0), { tint: 1.5 }], ...[-0.34, 0.02, 0.45].map((x, i) => ['glow', chamfer(0.03, 0.3, 0.02, 0.008), M(x, -0.06 + i * 0.03, 0.18, 0, 0, [0, -0.2, -0.62][i])])], 0xffb040),
    ledger: mk([['page', chamfer(0.62, 0.86, 0.06, 0.02), M(0, 0, 0, 0.2, 0, 0.06), { tint: 0.5 }], ['wood', chamfer(0.72, 0.1, 0.12, 0.03), M(-0.03, 0.46, 0, 0.2, 0, 0.06), { tint: 2 }], ['wood', chamfer(0.72, 0.1, 0.12, 0.03), M(0.03, -0.46, 0, 0.2, 0, 0.06), { tint: 2 }], ...[[0, 0.26, 0.34, 0.035], [0, 0.03, 0.035, 0.46], [0.08, 0.05, 0.16, 0.035], [-0.11, -0.04, 0.035, 0.28], [0, -0.2, 0.42, 0.035]].map(([x, y, w, h]) => ['glow', chamfer(w, h, 0.03, 0.008), M(x, y, 0.05, 0.2, 0, 0.06)])], 0xffb040),
  };
}
export const RELIC_COLOR = { recoil: [0.45, 1.0, 1.55], seam: [1.9, 0.9, 0.25], coffin: [1.9, 0.5, 0.1], vigil: [0.35, 1.3, 0.5], ram: [1.4, 1.1, 0.7], grave: [1.35, 1.15, 0.8], domino: [1.8, 1.0, 0.3], ledger: [1.9, 0.95, 0.26], ward: [0.4, 1, 1.5], shell: [1.9, 0.5, 0.1], sigil: [1.9, 1, 0.28], hunger: [1.9, 0.6, 0.12], choir: [0.35, 1.3, 0.5], flash: [0.5, 1.1, 1.6], maw: [1, 0.75, 1.6], return: [1, 0.8, 1.6], fork: [0.35, 0.85, 1.5], cloak: [1.8, 0.5, 0.12], boots: [1.9, 0.62, 0.12], rod: [0.45, 0.95, 1.5], hilt: [1.0, 1.1, 1.35], mask: [0.3, 1.3, 0.45], orb: [0.4, 0.9, 1.5], beam: [0.45, 1.05, 1.5], echo: [0.75, 0.45, 1.7], hook: [0.9, 1.05, 1.4], wave: [1.9, 0.6, 0.12], crown: [1.8, 0.42, 0.1], giant: [0.35, 1.3, 0.4], leash: [0.3, 1.3, 0.55], frost: [0.45, 1.0, 1.6], decoy: [0.85, 0.62, 1.4], tongue: [1.8, 1.0, 0.3], pall: [1.6, 0.95, 0.4], loop: [0.18, 1.35, 1.0], margin: [0.2, 1.3, 1.05], nail: [0.4, 0.95, 1.5], moon: [1.0, 1.15, 1.45], coal: [1.9, 0.6, 0.12], bind: [0.35, 1.25, 0.45] };
