// 人形批次。每種人一個實例網格，骨頭矩陣寫進一張浮點貼圖，由頂點著色器讀。
// 40 個人只花「出現的種類數」次繪製（影子再一倍）。
import * as THREE from 'three';
import { SAFE } from './safe.js';
import { grime } from './grime.js';
import { MODELS as BODY_MODELS, DIMS, B, BONES } from './bodies.js';
import { STAGE_MODELS } from './stagemodels.js';

const MODELS = { ...BODY_MODELS, ...STAGE_MODELS };

export const POSE_LEN = 54; // 16 骨 × 3 角度 + 位移 3 + 傾倒 3
const TEXW = BONES * 3 + 3;
const ROWS = 640;
const CAP = { player: 2, butcher: 3, arrow: 130, pot: 16, axe: 2, hook: 8, sack: 24, guillotine: 8, emberspear: 8, soulscythe: 8 };

const COMMON = /* glsl */ `
attribute vec4 aCol; attribute vec3 aBone; attribute float aRow;
uniform highp sampler2D uBones;
mat4 boneAt(float bf){
  int r = int(aRow + 0.5); int c = int(bf + 0.5) * 3;
  vec4 a = texelFetch(uBones, ivec2(c, r), 0);
  vec4 b = texelFetch(uBones, ivec2(c + 1, r), 0);
  vec4 d = texelFetch(uBones, ivec2(c + 2, r), 0);
  return transpose(mat4(a, b, d, vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 skinM(){
  mat4 m = boneAt(aBone.x);
  if (aBone.z > 0.003) { mat4 n = boneAt(aBone.y); m = m * (1.0 - aBone.z) + n * aBone.z; }
  return m;
}
`;

export function mulTR(out, o, p, po, tx, ty, tz, rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const a0 = cy * cz + sy * sx * sz, a1 = -cy * sz + sy * sx * cz, a2 = sy * cx;
  const b0 = cx * sz, b1 = cx * cz, b2 = -sx;
  const c0 = -sy * cz + cy * sx * sz, c1 = sy * sz + cy * sx * cz, c2 = cy * cx;
  for (let i = 0; i < 3; i++) {
    const q = po + i * 4, w = o + i * 4;
    const p0 = p[q], p1 = p[q + 1], p2 = p[q + 2], p3 = p[q + 3];
    out[w] = p0 * a0 + p1 * b0 + p2 * c0;
    out[w + 1] = p0 * a1 + p1 * b1 + p2 * c1;
    out[w + 2] = p0 * a2 + p1 * b2 + p2 * c2;
    out[w + 3] = p0 * tx + p1 * ty + p2 * tz + p3;
  }
}

export const SHADE = { value: 0.62 }; // 低畫質壓平影子的濃度，跟著場景走
export function planarShadowMaterial(vertexHead, positionCode, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: null }, uShade: SHADE, ...uniforms },
    vertexShader: `${vertexHead}
uniform vec3 uSun;
void main(){
  ${positionCode}
  p.y = max(p.y, 0.0);
  p.xz -= uSun.xz / uSun.y * p.y;
  p.y = 0.03;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: SAFE + 'uniform float uShade; void main(){ gl_FragColor = vec4(0.05, 0.05, 0.07, uShade); }',
    transparent: true, depthWrite: false,
    stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilZPass: THREE.IncrementStencilOp,
    side: THREE.DoubleSide,
  });
}

export class Figures {
  constructor(scene, sun) {
    this.data = new Float32Array(TEXW * ROWS * 4);
    this.tex = new THREE.DataTexture(this.data, TEXW, ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
    this.uni = { uBones: { value: this.tex }, uRim: { value: new THREE.Color(0xcfd2da) }, uFill: { value: 0.9 }, uGr: { value: grime() }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uAmb: { value: new THREE.Color(1, 1, 1) } };
    this.sun = sun;
    this.mat = this.makeMaterial();
    // 淡出用：先只寫深度，再畫一次半透明，所以不會看到內部重疊的面
    this.fadeMat = this.makeMaterial(true);
    this.fadeMat.depthFunc = THREE.LessEqualDepth;
    this.preMat = new THREE.ShaderMaterial({
      uniforms: this.uni, colorWrite: false, transparent: true, side: THREE.DoubleSide,
      vertexShader: `${COMMON}\nvoid main(){ vec3 transformed = (skinM() * vec4(position, 1.0)).xyz; vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition; }`,
      fragmentShader: SAFE + 'void main(){ gl_FragColor = vec4(1.0); }',
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    });
    this.depth = this.makeDepth();
    this.planar = planarShadowMaterial(COMMON, 'vec4 p = skinM() * vec4(position, 1.0);', this.uni);
    this.planar.uniforms.uSun.value = sun;
    this.ghostMat = new THREE.ShaderMaterial({
      uniforms: this.uni, depthFunc: THREE.GreaterDepth, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `${COMMON}\nvarying float vY; void main(){ vY = (skinM() * vec4(position, 1.0)).y; gl_Position = projectionMatrix * viewMatrix * skinM() * vec4(position, 1.0); }`,
      fragmentShader: SAFE + `varying float vY; void main(){ if (vY < 0.12 || mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 3.0) > 1.5) discard; gl_FragColor = vec4(1.25, 0.26, 0.02, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    // 輪廓線：同一份頂點往外推，只畫背面。顏色與粗細看每個人的邊光
    this.lineMat = new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide,
      vertexShader: `${COMMON}
attribute vec3 aSm; varying vec3 vL;
void main(){ mat4 m = skinM(); vec4 rim = texelFetch(uBones, ivec2(${BONES * 3 + 2}, int(aRow + 0.5)), 0); vec4 fc = texelFetch(uBones, ivec2(${BONES * 3 + 1}, int(aRow + 0.5)), 0);
 vec4 p = viewMatrix * (m * vec4(position, 1.0)); vec3 n = mat3(viewMatrix) * mat3(m) * aSm; float l = length(n); n = l > 1e-5 ? n / l : vec3(0.0);
 float px = rim.a > 3.5 ? 0.0021 : rim.a > 2.5 ? 0.0021 : rim.a > 1.5 ? 0.0013 : 0.0015; p.xyz += n * px * -p.z; vL = rim.rgb; gl_Position = projectionMatrix * p; gl_Position.z += 0.0011 * gl_Position.w; }`,
      fragmentShader: SAFE + `varying vec3 vL; void main(){ gl_FragColor = vec4(okc(vL), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    this.groups = {};
    this.rows = 0;
    this.root = new Float32Array(12);
    this.scene = scene;
    this.queue = Object.keys(MODELS); // 沒用到的模型先不建：第一次出現時、或標題閒著時才補
    this.flatShadows = false;
  }

  build(k) {
    this.queue = this.queue.filter((q) => q !== k);
    {
      const m = MODELS[k]();
      const geo = m.build(true);
      const cap = CAP[k] || 56;
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aRow', attr);
      geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, this.mat);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = this.depth;
      mesh.visible = false;
      const flat = new THREE.Mesh(geo, this.planar);
      flat.frustumCulled = false;
      flat.visible = false;
      flat.renderOrder = 2;
      this.scene.add(mesh, flat);
      const g = { mesh, flat, attr, cap, n: 0, tris: m.tris };
      if (k === 'player') {
        // 被擋住時透出來的暖色剪影：排在其他人之後、玩家本體之前，只畫被遮住的像素
        mesh.renderOrder = 5;
        g.ghost = new THREE.Mesh(geo, this.ghostMat);
        g.ghost.frustumCulled = false;
        g.ghost.renderOrder = 4;
        this.scene.add(g.ghost);
      }
      this.groups[k] = g;
      return g;
    }
  }

  // 同一種模型的半透明版本：共用頂點，只有實例清單不同
  fadeGroup(kind) {
    const base = this.groups[kind] || this.build(kind);
    if (base.fade) return base.fade;
    const geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'aCol', 'aBone']) geo.setAttribute(k, base.mesh.geometry.getAttribute(k));
    const cap = Math.min(base.cap, 24);
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aRow', attr);
    geo.instanceCount = 0;
    const mk = (mat, order) => {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = order;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    const pre = mk(this.preMat, 7);
    const mesh = mk(this.fadeMat, 8);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = this.depth;
    const flat = mk(this.planar, 2);
    base.fade = { mesh, pre, flat, attr, cap, n: 0, tris: base.tris };
    this.groups[kind + '~'] = base.fade;
    return base.fade;
  }

  // 描邊用的實例清單
  lineGroup(kind) {
    const base = this.groups[kind] || this.build(kind);
    if (base.line) return base.line;
    const geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'aSm', 'aBone']) geo.setAttribute(k, base.mesh.geometry.getAttribute(k));
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(24), 1);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aRow', attr);
    geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, this.lineMat);
    mesh.frustumCulled = mesh.visible = false;
    mesh.renderOrder = 5;
    const flat = new THREE.Object3D();
    this.scene.add(mesh);
    base.line = { mesh, flat, attr, cap: 24, n: 0, tris: 0 };
    this.groups[kind + '='] = base.line;
    return base.line;
  }

  // 標題閒置時一次補一個
  idle() {
    if (this.queue.length) this.build(this.queue[0]);
  }

  makeMaterial(fade = false) {
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: fade });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uni);
      s.vertexShader = SAFE + s.vertexShader
        .replace('#include <common>', `#include <common>\n${COMMON}
varying vec3 vCol; varying vec3 vEm; varying vec2 vFx; varying vec4 vRim; varying float vLin; varying vec4 vO;`)
        .replace('#include <beginnormal_vertex>', `mat4 bm = skinM();
vec3 objectNormal = nrm(mat3(bm) * normal);
vec4 fx = texelFetch(uBones, ivec2(${BONES * 3}, int(aRow + 0.5)), 0);
vec4 fc = texelFetch(uBones, ivec2(${BONES * 3 + 1}, int(aRow + 0.5)), 0);
vRim = texelFetch(uBones, ivec2(${BONES * 3 + 2}, int(aRow + 0.5)), 0);
vCol = aCol.rgb * fc.a;
vO = vec4(position, aCol.a > 0.1 && aCol.a < 0.5 ? 1.0 : 0.0);
float lum = dot(vCol, vec3(0.34));
if (vRim.a >= 0.0 && vRim.a <= 1.0) vCol = mix(vCol, vec3(0.115, 0.122, 0.135) * (0.75 + lum * 2.2), vRim.a); // 地上的死人：蒙灰
else if (vRim.a < 0.0) vCol = mix(vCol, (lum + 0.012) * vec3(0.62, 0.95, 1.55), -vRim.a); // 活敵人：冷藍
else if (vRim.a < 2.5) vCol = mix(vec3(lum), vCol, 0.6) * 0.7 + vec3(0.013, 0.014, 0.016); // 鏈上的人：炭灰
vFx = vec2(fx.x, fx.w); vEm = vec3(0.0);
vLin = 0.0;
if (aCol.a > 3.5) { float e = aCol.a - 4.0; vLin = 1.0; vEm = vec3(0.34, 0.03, 0.003) * e * e * (0.45 + 0.75 * fx.y); }
else if (aCol.a > 2.5) { vEm = fc.rgb * 1.7; vCol = vec3(0.05); }
else if (aCol.a > 1.5) { vEm = aCol.rgb * 2.1 * fx.z; }
else if (aCol.a > 0.5) { float h = fx.y; vEm = vec3(h * h * 2.4, h * h * h * 0.42 + max(0.0, h - 0.82) * 1.5, max(0.0, h - 0.86) * 0.9); }
vEm += fc.rgb * 0.045 * step(0.001, fc.r + fc.g + fc.b);`)
        .replace('#include <begin_vertex>', 'vec3 transformed = (bm * vec4(position, 1.0)).xyz;');
      s.fragmentShader = SAFE + s.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uRim; uniform float uFill; uniform sampler2D uGr; uniform vec3 uSunV; uniform vec3 uAmb; varying vec4 vO; varying vec3 vCol; varying vec3 vEm; varying vec2 vFx; varying vec4 vRim; varying float vLin;`)
        .replace('#include <color_fragment>', `vec2 gq = vec2(vO.x + vO.z * 0.7, vO.y + vO.z * 0.3);
vec4 g1 = texture2D(uGr, gq * 0.9), g2 = texture2D(uGr, gq * vec2(3.1, 1.3) + 0.37);
float dirt = mix(0.62 + 0.5 * g1.r + 0.28 * (g2.a - 0.5), 1.0, step(0.99, vFx.x)); // 布：髒汙與織紋
float rust = smoothstep(0.42, 0.68, g1.r * 0.6 + g2.g * 0.4);
vec3 base = vO.w > 0.5 ? mix(vCol * (0.7 + 0.5 * g2.g), dot(vCol, vec3(0.5)) * vec3(1.25, 0.52, 0.24), rust * 0.72) : vCol * dirt;
diffuseColor.rgb *= base;
${fade ? 'diffuseColor.a = vFx.y;' : ''}`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vEm; if (vLin > 0.5 && gl_FrontFacing) totalEmissiveRadiance += vec3(0.055, 0.007, 0.002);')
        .replace('#include <opaque_fragment>', `outgoingLight += base * uAmb * (0.30 + 0.75 * clamp(normal.z, 0.0, 1.0)) * uFill;
vec3 vv = nrm(vViewPosition);
if (vO.w > 0.5) { // 鐵：一道硬反光加上下明暗的假環境
  vec3 rf = reflect(-vv, normal); float sp = spow(max(0.0, dot(rf, uSunV)), 22.0); float sky = smoothstep(-0.1, 0.9, rf.y);
  outgoingLight += (vec3(0.85, 0.92, 1.05) * sp * 1.1 + uAmb * vec3(0.16, 0.18, 0.22) * sky * sky) * (1.0 - rust * 0.75) * (0.5 + 0.8 * g2.g); }
float ndv = clamp(1.0 - abs(dot(normal, vv)), 0.0, 1.0); float ink = spow(ndv, 1.6);
outgoingLight *= 1.0 - 0.8 * ink * smoothstep(0.08, 0.3, vCol.r); // 淺色零件壓一圈墨邊，才不會跟骨白地面混在一起
float fr = spow(ndv, 2.6);
outgoingLight += uRim * fr * (0.15 + 0.85 * clamp(normal.y * 0.7 + 0.3, 0.0, 1.0)) * 0.55;
outgoingLight += vRim.rgb * (vRim.a > 1.5 ? spow(ndv, 3.4) * 0.55 : spow(ndv, 2.3)) * (0.35 + 0.65 * clamp(normal.y + 0.4, 0.0, 1.0));
outgoingLight = okc(mix(outgoingLight, vec3(1.0, 0.93, 0.82), clamp(vFx.x, 0.0, 1.0)));
#include <opaque_fragment>`);
    };
    return mat;
  }

  makeDepth() {
    const mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uni);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${COMMON}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = (skinM() * vec4(position, 1.0)).xyz;');
    };
    return mat;
  }

  setPlanar(on) {
    this.flatShadows = on;
  }

  begin() {
    this.rows = 0;
    for (const k in this.groups) this.groups[k].n = 0;
  }

  alloc(kind, alpha = 1) {
    if (alpha < 0.02) return -1;
    let g = this.groups[kind] || (MODELS[kind] ? this.build(kind) : null);
    if (g && alpha < 0.985) g = this.fadeGroup(kind);
    if (!g || g.n >= g.cap || this.rows >= ROWS) return -1;
    const row = this.rows++;
    g.attr.array[g.n++] = row;
    return row * TEXW * 4;
  }

  // fx: {flash, heat, life, alpha, r, g, b, tint}
  params(o, fx) {
    const d = this.data;
    const q = o + BONES * 12;
    d[q] = fx.flash; d[q + 1] = fx.heat; d[q + 2] = fx.life; d[q + 3] = fx.alpha;
    d[q + 4] = fx.r; d[q + 5] = fx.g; d[q + 6] = fx.b; d[q + 7] = fx.tint;
    d[q + 8] = fx.rr; d[q + 9] = fx.rg; d[q + 10] = fx.rb; d[q + 11] = fx.ash;
  }

  // 根矩陣（骨盆位置）M 由呼叫端給；寫完回傳資料位移，讓外面讀手的位置
  human(kind, M, pose, fx) {
    const o = this.alloc(kind, fx.alpha);
    if (o < 0) return -1;
    const d = this.data;
    const D = DIMS[kind];
    const s = pose;
    const at = (b) => o + b * 12;
    const j = (b, par, x, y, z) => mulTR(d, at(b), d, at(par), x, y, z, s[b * 3], s[b * 3 + 1], s[b * 3 + 2]);
    mulTR(d, at(0), M, 0, s[48], s[49], s[50], s[0], s[1], s[2]);
    j(B.CHEST, 0, 0, 0.08, 0);
    j(B.HEAD, B.CHEST, 0, D.torso + 0.05, 0.02);
    j(B.UAL, B.CHEST, D.sh, D.torso - 0.06, 0);
    j(B.LAL, B.UAL, 0, -D.arm1, 0);
    j(B.UAR, B.CHEST, -D.sh, D.torso - 0.06, 0);
    j(B.LAR, B.UAR, 0, -D.arm1, 0);
    j(B.ULL, 0, D.hip, 0, 0);
    j(B.LLL, B.ULL, 0, -D.leg1, 0);
    j(B.ULR, 0, -D.hip, 0, 0);
    j(B.LLR, B.ULR, 0, -D.leg1, 0);
    j(B.CAPE, B.CHEST, 0, D.torso - 0.02, -0.1);
    j(B.CAPE2, B.CAPE, 0, -0.5, 0);
    this.held(o, B.WEAPON, B.LAR, -D.arm2 - 0.04, M, s);
    this.held(o, B.OFF, B.LAL, -D.arm2 - 0.02, M, s);
    j(B.SKIRT, 0, 0, 0, 0);
    this.params(o, fx);
    if (fx.line && fx.alpha > 0.98) this.outline(kind, o);
    return o;
  }

  outline(kind, o) {
    const g = this.lineGroup(kind);
    if (g.n < g.cap) g.attr.array[g.n++] = o / (TEXW * 4);
  }

  // 手持物：位置跟手，方向跟身體
  held(o, b, hand, ly, M, s) {
    const d = this.data, w = o + b * 12, h = o + hand * 12;
    mulTR(d, w, M, 0, 0, 0, 0, s[b * 3], s[b * 3 + 1], s[b * 3 + 2]);
    for (let i = 0; i < 12; i += 4) d[w + i + 3] = d[h + i + 1] * ly + d[h + i + 3];
  }

  hideBone(o, b) {
    this.data.fill(0, o + b * 12, o + b * 12 + 12);
  }

  copyBone(o, b, out) {
    for (let i = 0; i < 12; i++) out[i] = this.data[o + b * 12 + i];
    return out;
  }

  // M2：第二根骨頭（門的凹陷、旗的下緣、鳥的翅尖）
  object(kind, M, fx, M2 = null) {
    const o = this.alloc(kind, fx.alpha);
    if (o < 0) return;
    if (fx.line && fx.alpha > 0.98 && kind === 'sack') this.outline(kind, o);
    this.data.set(M, o);
    this.data.set(M2 || M, o + 12);
    this.params(o, fx);
  }

  end() {
    this.tex.needsUpdate = true;
    for (const k in this.groups) {
      const g = this.groups[k];
      const on = g.n > 0;
      g.mesh.visible = on;
      g.flat.visible = on && this.flatShadows;
      if (g.ghost) g.ghost.visible = on;
      if (g.pre) g.pre.visible = on;
      g.mesh.geometry.instanceCount = g.n;
      if (on) g.attr.needsUpdate = true;
    }
  }
}
