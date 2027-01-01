// 所有人物：照規則層的狀態擺姿勢、換動作、布料、受擊閃光、屍體。只讀 g，不改規則。
import * as THREE from 'three'
import heroB from '../../assets/hero.glb'
import thrallB from '../../assets/thrall.glb'
import crawlerB from '../../assets/crawler.glb'
import ghoulB from '../../assets/ghoul.glb'
import shieldB from '../../assets/shield.glb'
import casterB from '../../assets/caster.glb'
import bellB from '../../assets/bellking.glb'
import scribeB from '../../assets/scribe.glb'
import inklingB from '../../assets/inkling.glb'
import binderB from '../../assets/binder.glb'
import { loadActorTextures, loadBakedTextures, actorMaterial } from './actor-material.js'
import { parseGlb, makeActor, applyPose, commit, cloth, F, PN } from './actor-rig.js'
import { CLIPS, basePose, sample } from './actor-moves.js'
import { newHold, startHold, stepHold, tossOf, tossAt, tossTime, slide } from './hit-plan.js'
import { createBellArmor, bodyPlug } from './bell-armor.js'
import { BYTES3, BOSS3, K3, setup3, clip3, gait3, live3 } from './actors-tomb3.js'

const BYTES = { hero: heroB, thrall: thrallB, crawler: crawlerB, ghoul: ghoulB, shield: shieldB, caster: casterB, bellking: bellB, scribe: scribeB, inkling: inklingB, binder: binderB }
// 兩位王：動作照 e.move 挑，倒地不飛
const BOSS = { bellking: 1, scribe: 1 }
// D 一個循環走多遠、st 腳著地比例、lift 抬腳、lean 前傾、bob 起伏、arm 擺手、size 模型縮放、rim 邊光、glow 發光
const K = {
  hero: { D: 2.9, st: 0.36, lift: 0.26, lean: 0.3, bob: 0.05, arm: 0.2, ref: 5, size: 1.18, tall: 1.1, base: 1.15, rim: 0xffb070, rimK: 3.2, fill: 0xc4d2ff, fillK: 0.95, glow: 0xff8a2c, glowK: 2.2, warm: 1 },
  thrall: { D: 1.7, st: 0.55, lift: 0.14, lean: 0.12, bob: 0.03, arm: 0.12, ref: 3, size: 1, rim: 0x2fdc84, fill: 0x66ffae, fillK: 0.8, glow: 0x5dffa0, glowK: 3, warm: 4 },
  crawler: { D: 1.5, st: 0.5, lift: 0.14, ref: 4, size: 1, rim: 0x24353a, glow: 0x9dffb0, glowK: 2.4, warm: 14 },
  ghoul: { D: 2.5, st: 0.4, lift: 0.22, lean: 0.12, bob: 0.07, arm: 0.26, ref: 5, size: 1, rim: 0x2b383c, glow: 0xffb040, glowK: 2.6, warm: 5 },
  shield: { D: 1.35, st: 0.6, lift: 0.1, lean: 0.08, bob: 0.035, arm: 0.04, ref: 2.6, size: 1.06, rim: 0x263438, glow: 0xff8a40, glowK: 3, warm: 3 },
  caster: { D: 9, st: 1, lift: 0, lean: 0.2, bob: 0, arm: 0, ref: 3, size: 1.05, rim: 0x3a2848, glow: 0xc27bff, glowK: 3.2, warm: 3 },
  bellking: { D: 1.55, st: 0.62, lift: 0.13, lean: 0.06, bob: 0.04, arm: 0.1, ref: 1, size: 1, rim: 0xa87a4c, fill: 0xcfe0e8, fillK: 0.75, glow: 0xff8a34, glowK: 2.2, warm: 1 /* 著色器是他專用的，先編好才不會出場時卡一下 */ },
  scribe: { D: 1.5, st: 0.62, lift: 0.1, lean: 0.1, bob: 0.03, arm: 0.03, ref: 1.2, size: 1.0, rim: 0xffe2b0, rimK: 1.5, fill: 0xf4ecd8, fillK: 1.7, glow: 0x4dffd8, glowK: 2.6, warm: 0, rep: 1.25 },
  inkling: { D: 1.6, st: 0.46, lift: 0.16, lean: 0.2, bob: 0.05, arm: 0.22, ref: 4, size: 1, rim: 0x5fe8d0, fill: 0xa0e8e0, fillK: 1.5, glow: 0x5dffdc, glowK: 3, warm: 10 },
  binder: { D: 1.3, st: 0.62, lift: 0.07, lean: 0.08, bob: 0.02, arm: 0.03, ref: 2.4, size: 1.08, rim: 0x3a6868, fill: 0xd8dcd0, fillK: 0.8, glow: 0xff4a30, glowK: 2.4, warm: 2 },
}
// 命中閃光跟著招式色；沒列的用原本的暖白
Object.assign(BYTES, BYTES3); Object.assign(BOSS, BOSS3); Object.assign(K, K3)
// 小怪加補光與邊光：要比地面亮一階，才看得出輪廓
for (const k of ['crawler', 'ghoul', 'shield', 'caster']) Object.assign(K[k], { fill: 0xc4d2e0, fillK: 1.1, rimK: 2.6 })
const HIT = { bolt: 0x8fc4f4, dash: 0xffb060, rain: 0xff7a2a, fire: 0xff8436, claw: 0x7dff9a, bone: 0x7dff9a }
// 白閃的份量：一群人同時中，只有前幾個真的閃
const FLASH = { bolt: 0.75, dash: 0.9, rain: 0.25, fire: 0.8, claw: 0.6, bone: 0.8 }
const HOUND = { st: 0.42, lift: 0.2 }
const ELITE_RIM = 0xffa040, TAU = Math.PI * 2, HOLD = new Set(['walk', 'idle', 'run'])
// 巨屍的外身：好幾具屍體縫成一具。綁同一副骨架、用同一套人物材質，只多一次繪製
function giantGeo(model) {
  const A = { position: [], normal: [], uv: [], color: [], _misc: [], skinIndex: [], skinWeight: [] }, P = (n) => model.pos[model.id(n)].clone(), V = (x, y, z) => new THREE.Vector3(x, y, z)
  const tone = [[0.4, 0.44, 0.33], [0.42, 0.29, 0.32], [0.52, 0.46, 0.36], [0.28, 0.33, 0.33]], BONE = [0.82, 0.76, 0.6], IRON = [0.34, 0.33, 0.34], RAG = [0.3, 0.24, 0.2]
  const nz = (p) => Math.sin(p.x * 13 + p.y * 7) * 0.5 + Math.sin(p.z * 17 - p.y * 11 + 2) * 0.3 + Math.sin(p.x * 29 + p.z * 23) * 0.2
  // 把幾何體推進去：b 骨頭；layer 材質層；c 顏色或 null（拼皮）；glow 發光；rough 起伏
  const add = (g, m, b, layer, c, { glow = 0, rough = 0, k = 0 } = {}) => {
    g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(m); const p = g.attributes.position, v = V(), n = g.attributes.normal, w = V()
    if (rough) { for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); w.fromBufferAttribute(n, i); v.addScaledVector(w, nz(v) * rough); p.setXYZ(i, v.x, v.y, v.z) } const flat = g.clone(); flat.computeVertexNormals(); for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(n, i).lerp(v.fromBufferAttribute(flat.attributes.normal, i), 0.45).normalize(); n.setXYZ(i, w.x, w.y, w.z) } }
    const id = model.id(b)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); w.fromBufferAttribute(n, i); const q = c || tone[(Math.floor(v.x * 5.2 + 40.3) + Math.floor(v.y * 4.1 + 0.4 * Math.sin(v.x * 9)) * 3 + (v.z > 0 ? 1 : 0) + k) & 3], sh = glow ? 1 : 0.72 + 0.28 * Math.max(-0.6, w.y) + nz(v) * 0.09
      A.position.push(v.x, v.y, v.z); A.normal.push(w.x, w.y, w.z); A.uv.push(v.x + v.z * 0.6, v.y + v.z * 0.4); A.color.push(q[0] * sh, q[1] * sh, q[2] * sh, 1); A._misc.push(layer, glow, 0, 0); A.skinIndex.push(id, 0, 0, 0); A.skinWeight.push(1, 0, 0, 0)
    }
  }
  const T = (o, s = V(1, 1, 1), e = [0, 0, 0]) => new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)), s), up = V(0, 1, 0)
  const lump = (b, o, r, k = 0, e) => add(new THREE.SphereGeometry(1, 18, 13), T(o, V(...r), e), b, 6, null, { rough: 0.035, k })
  const limb = (b, a, c, r0, r1, col, layer = 6, k = 0) => { const d = c.clone().sub(a), L = d.length(); add(new THREE.CylinderGeometry(r1, r0, L, 11, 4), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), V(1, 1, 1)), b, layer, col, { rough: layer === 6 ? 0.018 : 0, k }) }
  // 縫線：沿著點走一條黑線，再橫著釘發光的針腳
  const seam = (b, pts, wide = 0.055) => { const cv = new THREE.CatmullRomCurve3(pts); add(new THREE.TubeGeometry(cv, pts.length * 5, 0.013, 4), new THREE.Matrix4(), b, 1, [0.12, 0.08, 0.08]); const n = Math.max(4, Math.round(cv.getLength() / 0.075)); for (let i = 0; i <= n; i++) { const o = cv.getPointAt(i / n), t = cv.getTangentAt(i / n), out = o.clone().sub(center).normalize(), x = t.cross(out).normalize(); limb(b, o.clone().addScaledVector(x, -wide).addScaledVector(out, 0.008), o.clone().addScaledVector(x, wide * (i % 2 ? 0.8 : 1)).addScaledVector(out, 0.008), 0.009, 0.009, [0.75, 0.75, 0.75], 7); const m = A._misc, c0 = m.length / 4; for (let q = lastN; q < c0; q++) if (m[q * 4] === 7) m[q * 4 + 1] = 200; lastN = c0 } }
  let center = V(0, 0, 0), lastN = 0
  const C = P('chest'), S = P('spine'), H = P('hips'), at = (o, x, y, z) => o.clone().add(V(x, y, z))
  // 駝背、肚子、腰：三具軀幹疊在一起
  lump('chest', at(C, 0, 0.2, -0.14), [0.42, 0.3, 0.32]); lump('chest', at(C, 0.14, 0.38, -0.24), [0.25, 0.22, 0.22], 1, [0.3, 0, 0.4]); lump('chest', at(C, -0.17, 0.3, -0.26), [0.24, 0.2, 0.2], 2); lump('chest', at(C, 0, 0.04, 0.05), [0.35, 0.27, 0.22], 3); lump('spine', at(S, 0, 0, 0.03), [0.32, 0.25, 0.25], 1); lump('hips', at(H, 0, 0.02, 0), [0.28, 0.19, 0.22], 2)
  for (const s of ['L', 'R']) {
    const sx = s === 'L' ? 1 : -1, big = s === 'R' ? 1.22 : 1, u = P('uarm' + s), f = P('farm' + s), h = P('hand' + s), t = P('thigh' + s), k = P('shin' + s), a = P('foot' + s)
    lump('uarm' + s, u.clone().add(V(sx * 0.05, 0.05, -0.02)), [0.21 * big, 0.2 * big, 0.21 * big], sx + 1); limb('uarm' + s, u, f, 0.145 * big, 0.105 * big, null, 6, 1); lump('farm' + s, f, [0.115 * big, 0.115 * big, 0.115 * big], 2); limb('farm' + s, f, h, 0.105 * big, 0.135 * big, null, 6, 3); lump('hand' + s, h.clone().add(h.clone().sub(f).normalize().multiplyScalar(0.07)), [0.135 * big, 0.125 * big, 0.135 * big], 1)
    limb('thigh' + s, t, k, 0.165, 0.115, null, 6, 2); limb('shin' + s, k, a, 0.115, 0.095, null, 6, 1); lump('foot' + s, at(a, 0, -0.03, 0.07), [0.1, 0.07, 0.17], 3)
    for (const [b, p0, p1, q] of [['farm' + s, f, h, 0.55], ['shin' + s, k, a, 0.5]]) { const o = p0.clone().lerp(p1, q), d = p1.clone().sub(p0).normalize(); add(new THREE.CylinderGeometry(0.14 * (b[0] === 'f' ? big : 0.85), 0.14 * (b[0] === 'f' ? big : 0.85), 0.05, 12, 1, true), new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromUnitVectors(up, d), V(1, 1, 1)), b, 2, IRON) }
    // 肩膀的縫線繞一圈
    center = u.clone().add(V(sx * 0.05, 0.05, -0.02)); const ring = []; for (let i = 0; i <= 8; i++) { const q = i / 8 * Math.PI * 1.5 - 0.6; ring.push(center.clone().add(V(-sx * 0.05, Math.sin(q) * 0.215 * big, Math.cos(q) * 0.22 * big))) } seam('uarm' + s, ring, 0.05)
  }
  // 背上趴著另外兩具：頭、垂下來的手、伸出去的手、露出的肋骨
  const head = (o, e, sc = 1) => { add(new THREE.SphereGeometry(0.115 * sc, 12, 9), T(o, V(0.92, 1.05, 1.1), e), 'chest', 3, BONE, { rough: 0.006 }); const m = T(o, V(1, 1, 1), e); add(new THREE.BoxGeometry(0.12 * sc, 0.06, 0.1), m.clone().multiply(T(V(0, -0.1 * sc, 0.055))), 'chest', 3, BONE); for (const k of [-1, 1]) add(new THREE.SphereGeometry(0.024, 6, 5), m.clone().multiply(T(V(k * 0.042, 0.015, 0.112 * sc))), 'chest', 7, [0.9, 0.9, 0.9], { glow: 230 }) }
  head(at(C, 0.31, 0.52, -0.1), [0.35, 0.5, -0.45]); head(at(C, -0.3, 0.5, -0.2), [-0.5, -0.4, 0.5], 1.05)
  const arm = (L, r, c) => { for (let i = 1; i < L.length; i++) limb('chest', L[i - 1], L[i], r * (1.15 - i * 0.12), r * (1 - i * 0.12), c, c ? 3 : 6, i); const o = L[L.length - 1], d = o.clone().sub(L[L.length - 2]).normalize(); for (let i = -1.5; i < 2; i++) limb('chest', o, o.clone().addScaledVector(d, 0.13).add(V(i * 0.035, 0, 0.03)), 0.013, 0.008, BONE, 3) }
  arm([at(C, 0.2, 0.52, -0.3), at(C, 0.36, 0.78, -0.32), at(C, 0.3, 1.04, -0.16)], 0.055, null); arm([at(C, -0.22, 0.44, -0.36), at(C, -0.5, 0.66, -0.46), at(C, -0.62, 0.92, -0.32)], 0.05, null); arm([at(C, 0.12, 0.3, -0.5), at(C, 0.2, 0.04, -0.6), at(C, 0.13, -0.22, -0.56)], 0.05, null); arm([at(C, -0.3, 0.34, 0.1), at(C, -0.32, 0.08, 0.26), at(C, -0.24, -0.12, 0.3)], 0.045, null)
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.2 - i * 0.012, 0.02, 5, 12, 2.3), T(at(C, 0.03, 0.3 - i * 0.085, -0.34 - 0.02 * i), V(1, 1, 0.8), [Math.PI / 2, 0, -Math.PI / 2 - 1.15 + Math.PI / 2 * 1]), 'chest', 3, BONE)
  for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(0.03, 0.3, 5), T(at(C, Math.sin(i * 2.1) * 0.2, 0.46 - i * 0.07, -0.42 - (i % 2) * 0.05), V(1, 1, 1), [-1.0, 0, Math.sin(i * 2.1) * 0.7]), 'chest', 2, IRON)
  // 背脊、胸口、肚子的大縫線
  center = at(C, 0, 0.12, -0.1); seam('chest', [at(C, -0.36, 0.26, 0.1), at(C, -0.17, 0.5, -0.09), at(C, 0.0, 0.52, -0.2), at(C, 0.12, 0.62, -0.2), at(C, 0.33, 0.44, -0.33)], 0.07); seam('chest', [at(C, 0.0, 0.5, -0.12), at(C, 0.0, 0.42, 0.07), at(C, 0.05, 0.2, 0.25), at(C, -0.04, -0.02, 0.285), at(C, 0.02, -0.15, 0.26)], 0.06)
  center = S; seam('spine', [at(S, -0.3, 0.05, 0.12), at(S, -0.12, -0.02, 0.285), at(S, 0.12, 0.03, 0.29), at(S, 0.3, -0.03, 0.12)], 0.055)
  for (const [y, r] of [[0.02, 0.3]]) add(new THREE.TorusGeometry(r, 0.03, 6, 22), T(at(H, 0, y + 0.1, 0), V(1, 0.82, 1), [Math.PI / 2, 0, 0]), 'hips', 1, RAG)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A.normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2))
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(A.color.map((v) => clamp(v, 0, 1) * 255)), 4, true)); g.setAttribute('_misc', new THREE.BufferAttribute(new Uint8Array(A._misc), 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(A.skinIndex), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(A.skinWeight.map((v) => v * 255)), 4, true))
  return g
}
const clamp = THREE.MathUtils.clamp, lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => a - TAU * Math.round(a / TAU)

// 黑石地上的倒影：共用同一副骨架上下翻過來再畫一次。只給主角、倒影人與王，一般敵人不畫
const REFL = () => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0.5 } }, depthWrite: false, depthFunc: THREE.GreaterDepth, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, vertexColors: true,
  vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN, vK; varying float vY;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vN = objectNormal; vK = color.rgb; vY = transformed.y; gl_Position = projectionMatrix * viewMatrix * vec4(transformed.x + sin(transformed.y * 9.0 + transformed.z * 4.0) * 0.012, -transformed.y, transformed.z, 1.0); }`,
  fragmentShader: `uniform float k; varying vec3 vN, vK; varying float vY; void main(){ if (vY < 0.0) discard; vec3 n = normalize(vN + vec3(0.0, 1e-4, 0.0)); float l = 0.35 + 0.65 * max(0.0, dot(n, vec3(-0.3, 0.5, 0.8))); gl_FragColor = vec4(pow(max(vK, 0.0), vec3(1.8)) * l * k * exp(-vY * 0.42), 0.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor.a = 0.0; }`,
});

export function createActors(scene, { quality = 'high' } = {}) {
  const root = new THREE.Group(); root.name = 'actors'; scene.add(root)
  const hero = new THREE.Group(), bossHead = new THREE.Object3D(); hero.name = 'hero'; root.add(hero, bossHead)
  const models = {}, pool = {}, live = new Map(), tmp = new Float32Array(PN), keep = new Float32Array(PN), killed = new Map() // killed：誰被哪一招殺的，屍體要用
  let shakeK = 1, flashK = 1
  // 腳下的接地陰影：全部人物共用一個實例網格
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; { const c = cv.getContext('2d'), d = c.createRadialGradient(32, 32, 2, 32, 32, 31); d.addColorStop(0, '#fff'); d.addColorStop(0.45, '#888'); d.addColorStop(1, '#000'); c.fillStyle = d; c.fillRect(0, 0, 64, 64) }
  const blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, alphaMap: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 90), bm = new THREE.Matrix4(); blob.frustumCulled = false; blob.renderOrder = 2; blob.count = 0; root.add(blob)
  const foot = (x, z, r) => { if (blob.count < 90) blob.setMatrixAt(blob.count++, bm.makeScale(r, 1, r * 0.85).setPosition(x, 0.018, z)) }
  let ground = () => 0, tx = null, baked = {}, H = null, lastT = 0, time = 0, q = quality, seen = 0, dead = false, armor = null, sparksTo = null
  const ready = loadActorTextures(quality === 'low' ? 256 : 512, quality === 'high' ? 4 : 1).then(async (t) => {
    if (dead) return t.dispose(); tx = t; { const n = quality === 'high' ? 2048 : quality === 'mid' ? 1024 : 512, an = quality === 'high' ? 4 : 1; [baked.hero, baked.bellking] = await Promise.all([loadBakedTextures('hero', n, an), loadBakedTextures('bellking', n, an)]) }
    for (const k in BYTES) { models[k] = parseGlb(BYTES[k]); if (k === 'bellking') models[k].wpnBig = 1.4; pool[k] = []; await new Promise((r) => setTimeout(r)) }
    armor = createBellArmor(root, models.bellking, (plug) => matOf('bellking', plug)); armor.sparks(sparksTo)
    H = make('hero'); hero.add(H.root); H.root.visible = true
    for (const k in K) for (let i = 0; i < K[k].warm; i++) if (k !== 'hero') put(make(k))
    put(make('hero')) // 蛻下的皮用的假人
  })
  function matOf(kind, plug = null) {
    const c = K[kind], m = actorMaterial(tx, { baked: baked[kind] || null, rim: c.rim, fill: c.fill || 0, glow: c.glow, glowK: c.glowK, rep: c.rep || (kind === 'bellking' ? 2.1 : 1), plug }), u = m.userData.u; if (c.base) u.uBK.value = c.base
    u.uFill.value.multiplyScalar(c.fillK || 0); u.uRim.value.multiplyScalar(c.rimK || 1); if (kind === 'bellking') u.uCap.value = 0.95
    return m
  }
  function make(kind) {
    const c = K[kind], plug = kind === 'bellking' ? bodyPlug() : null, A = makeActor(models[kind], matOf(kind, plug)); A.plug = plug?.u
    Object.assign(A, { kind, cfg: c, pose: basePose[kind].slice(), from: new Float32Array(PN), out: new Float32Array(PN), ph: 0, sp: 0, dx: 0, dz: 1, fade: 0, fadeD: 1, clip: null, ct: 0, act: '', actT: 0, bv: 0, yaw: 0, stamp: 0 })
    A.mesh.castShadow = q !== 'low'; A.root.visible = false
    if (kind === 'crawler') { A.elbowOut = 1.1; A.kneeOut = 1.6; A.kneeUp = 0.5 } if (kind === 'ghoul') { A.kneeOut = 0.5; A.elbowOut = 1 } if (kind === 'inkling') A.elbowOut = 1; if (kind === 'scribe') { A.kneeOut = 0.35; A.elbowOut = 1.3 } if (kind === 'bellking') { A.kneeOut = 0.45; A.elbowOut = 1 }
    setup3(A)
    return A
  }
  function put(A) { A.root.visible = false; if (!A.root.parent) root.add(A.root); (pool[A.kind] ||= []).push(A) }
  function take(kind, id, e) {
    const old = live.get(id); if (old) put(old)
    const A = pool[kind].pop() || make(kind); if (!A.root.parent) root.add(A.root)
    A.id = id; A.root.visible = true; A.act = ''; A.actT = 0; A.clip = null; A.fade = 0; A.sp = 0; A.ph = (id * 0.37) % 1; A.seed = (id * 1.618) % 1; A.yaw = e.a; A.corpse = null; A.chains.forEach((c) => { c.fresh = true }); A.pose.set(basePose[kind]); A.clapX = A.clapZ = A.clapV = 0; A.shield = 1; A.first = true; A.hold = newHold(); A.hit = null; A.sx = A.sz = undefined; A.flK = 1; A.toss = null; A.flew = A.flyT = 0; A.root.scale.y = 1
    A.u.uRim.value.set(e.elite ? ELITE_RIM : A.cfg.rim).multiplyScalar(e.elite ? 1 : A.cfg.rimK || 1); A.u.uGlowK.value = A.cfg.glowK * (e.elite ? 1.6 : 1); A.u.uFlash.value = A.u.uBurn.value = A.u.uDead.value = 0; if (A.plug) armor.fresh(A); live.set(id, A); return A
  }

  // ---------- 走路：腳著地時跟地面同速，不滑 ----------
  function loco(A, o, sd) {
    const c = A.cfg, s = A.sp, m = clamp(s / c.ref, 0, 1), t = time + A.seed * 9; o.set(basePose[A.form || A.kind]); A.ph = (A.ph + (s * sd) / (A.form === 'hound' ? 2.3 : c.D)) % 1; const ph = A.ph * TAU
    if (A.form === 'hound') { // 四足奔跑：前腳一對、後腳一對，背一弓一展
      const amp = 0.44 * m; limb(o, F.R, A.ph, amp, HOUND, m, A); limb(o, F.L, A.ph + 0.1, amp, HOUND, m, A); limb(o, F.fR, A.ph + 0.5, amp, HOUND, m, A); limb(o, F.fL, A.ph + 0.6, amp, HOUND, m, A)
      o[F.h + 1] += Math.sin(ph * 2) * 0.07 * m + Math.sin(t * 2.3) * 0.012; o[F.hr] += Math.sin(ph) * 0.2 * m; o[F.c] -= Math.sin(ph) * 0.24 * m; o[F.hd] += Math.sin(ph + 0.6) * 0.12 * m; o[F.hd + 1] += Math.sin(t * 1.7) * 0.22 * (1 - m); o[F.hd + 2] += Math.sin(t * 2.9) * 0.1; return
    }
    if (A.kind === 'caster') { const b = Math.sin(t * 1.7) * 0.05; o[F.h + 1] += b; o[F.R + 1] += b * 0.6; o[F.hr] += A.dz * m * 0.22; o[F.hr + 2] -= A.dx * m * 0.22; o[F.c + 1] += Math.sin(t * 0.8) * 0.08; o[F.L + 1] += Math.sin(t * 1.3) * 0.04; return }
    if (A.kind === 'crawler') {
      const amp = c.st * c.D * 0.5 * m; limb(o, F.R, A.ph, amp, c, m, A); limb(o, F.fL, A.ph + 0.08, amp, c, m, A); limb(o, F.L, A.ph + 0.5, amp, c, m, A); limb(o, F.fR, A.ph + 0.58, amp * 0.8, c, m, A)
      o[F.h + 1] += Math.abs(Math.sin(ph)) * 0.05 * m; o[F.hr + 1] += Math.sin(ph) * 0.22 * m; o[F.c + 1] -= Math.sin(ph) * 0.3 * m; o[F.c + 2] += Math.cos(ph) * 0.14 * m; o[F.hd + 1] += Math.sin(ph) * 0.2 * m + Math.sin(t * 2.1) * 0.15 * (1 - m); o[F.h] += Math.sin(ph) * 0.05 * m; o[F.hd + 2] += Math.sin(t * 1.3) * 0.15; return
    }
    const br = Math.sin(t * 1.9), i = 1 - m
    if (m > 0.02) {
      const amp = Math.min(c.st * c.D * 0.5, 0.56) * (s > c.ref ? 1 : Math.max(0.35, m)); for (const [f, off, sx] of [[F.fR, 0, -1], [F.fL, 0.5, 1]]) { const bx = o[f] * 0.4 + 0, bz = o[f + 2]; o[f] = lerp(o[f], bx - sx * 0.07 * (A.kind === 'hero' ? 1 : 0.3), m); o[f + 2] = bz * i; o[f + 3] *= i; limb(o, f, A.ph + off, amp, c, m, A) }
      const sw = Math.sin(ph + 0.6), run = c.st < 0.5
      o[F.h + 1] += (Math.cos(ph * 2 + (run ? 0.9 : 2.4)) * c.bob - (run ? 0.07 : 0.02)) * m; o[F.h] += Math.sin(ph) * -0.025 * m
      o[F.hr] += c.lean * 0.5 * A.dz * m; o[F.s] += c.lean * 0.35 * A.dz * m; o[F.c] += c.lean * 0.3 * A.dz * m; o[F.hd] -= c.lean * 0.7 * A.dz * m; o[F.hr + 2] -= c.lean * 0.7 * A.dx * m
      o[F.hr + 1] = o[F.hr + 1] * (1 - 0.7 * m) + sw * 0.2 * m; o[F.c + 1] -= sw * 0.34 * m; o[F.c + 2] += Math.cos(ph) * 0.05 * m; o[F.hd + 1] += sw * 0.14 * m
      o[F.R + 2] -= sw * c.arm * m; o[F.L + 2] += sw * c.arm * m; o[F.L + 1] += Math.abs(sw) * c.arm * 0.4 * m
      if (A.kind === 'hero') { // 跑起來把劍從肩上放下，拖在右後方，劍尖貼地
        const d = clamp((m - 0.25) / 0.6, 0, 1); o[F.R] = lerp(o[F.R], -0.42, d); o[F.R + 1] = lerp(o[F.R + 1], -0.3, d); o[F.R + 2] = lerp(o[F.R + 2], -0.14 - sw * 0.04, d); o[F.w] = lerp(o[F.w], -0.42, d); o[F.w + 1] = lerp(o[F.w + 1], -0.3, d); o[F.w + 2] = lerp(o[F.w + 2], -0.85, d); o[F.L + 1] += 0.12 * m }
    }
    o[F.c] += br * 0.025 * i; o[F.R + 1] += br * 0.012 * i; o[F.L + 1] += br * 0.012 * i; o[F.h + 1] += (br * 0.008 - 0.004) * i; o[F.h] += Math.sin(t * 0.7) * 0.02 * i; o[F.hd + 1] += Math.sin(t * 0.6 + 1) * 0.1 * i
    if (A.kind === 'ghoul') { o[F.hd + 2] += Math.sin(t * 3.1) * 0.12; o[F.c + 2] += Math.sin(t * 2.2) * 0.06 }
    if (A.kind === 'inkling') { o[F.hd + 2] += Math.sin(t * 2.7) * 0.2; o[F.c + 2] += Math.sin(t * 3.3) * 0.08 }
    if (A.kind === 'scribe') { // 四隻手各自在空中寫字，永遠沒有停下來的時候
      const f = A.busy ? 1.9 : 1, q = A.busy ? 1.7 : 1; for (const [k, a, b, s] of [[F.R, 1.7, 0, 1], [F.L, 1.45, 2, 1], [F.R2, 1.2, 4, 0.8], [F.L2, 1.05, 5.4, 0.8]]) { const u = t * a * f + b; o[k] += Math.sin(u) * 0.09 * s * q; o[k + 1] += Math.sin(u * 2 + 0.7) * 0.055 * s * q; o[k + 2] += Math.cos(u * 1.3) * 0.05 * s * q }
      if (A.busy) { o[F.R + 1] -= 0.2; o[F.L + 1] -= 0.2; o[F.w + 1] = -0.5; o[F.wL + 1] = -0.5; o[F.w + 2] = o[F.wL + 2] = 0.9; o[F.c] += 0.12 }
      o[F.hd + 1] += Math.sin(t * 0.9) * 0.12; o[F.hd + 2] += Math.sin(t * 0.63) * 0.08
    }
    if (A.kind === 'bellking') { o[F.b + 1] += Math.sin(m > 0.1 ? ph : t * 1.1) * 0.08; o[F.b] += Math.cos(ph * 2) * 0.05 * m }
    gait3(A, o, m, ph, t)
  }
  function limb(o, f, u, amp, c, m, A) {
    u -= Math.floor(u); let z, y = 0, p = 0
    if (u < c.st) { const k = u / c.st; z = amp - 2 * amp * k; if (k > 0.65) { p = ((k - 0.65) / 0.35) * 0.6; y = p * 0.11 } else if (k < 0.15) p = -0.25 * (1 - k / 0.15) }
    else { const k = (u - c.st) / (1 - c.st), e = k * k * (3 - 2 * k); z = -amp + 2 * amp * e; y = Math.sin(Math.PI * Math.pow(k, 0.75)) * c.lift + 0.066 * (1 - k); p = lerp(1.0, -0.25, Math.min(1, k * 1.25)) }
    o[f] += A.dx * z; o[f + 1] += y * m; o[f + 2] += A.dz * z; if (f >= F.fR) o[f + 3] += p * m * (0.4 + 0.6 * Math.abs(A.dz))
  }

  // ---------- 挑動作 ----------
  function clipOf(A, e) {
    const C = CLIPS[A.form || A.kind], a = e.act; if (HOLD.has(a)) return null
    const c3 = clip3(A, e); if (c3 !== undefined) return c3
    if (A.kind === 'hero' && a === 'dash' && C[e.dash?.kind]) return C[e.dash.kind]
    if (A.kind === 'hero') return a === 'dash' && e.__back ? C.dashBack : C[a] || null
    if (BOSS[A.kind]) { const m = e.move; if (a === 'windup') return C[m] || C.mine || null; if (a === 'attack') return C[m + 'Hit'] || C.mineHit || null; if (a === 'recover') return C[m + 'Rec'] || null; return C[a] || null }
    if (a === 'windup' && e.move === 'curse' && C.curse) return C.curse
    if (a === 'windup' && e.move === 'link' && C.link) return C.link
    return C[a] || null
  }
  function pose(A, e, sd, alpha, dt) {
    const C = clipOf(A, e), at = e.actT + alpha / 60, restart = e.act !== A.act || e.actT < A.actT - 1e-4
    if (restart) {
      const tail = !C && A.clip && A.clip.end > 1 && HOLD.has(e.act)
      if (!tail) { A.from.set(A.out); for (let i = 0; i < 3; i++) A.from[F.r + i] = wrap(A.from[F.r + i]); A.fadeD = A.first ? 0 : C ? (e.act === 'dash' || e.act === 'bolt' ? 0.045 : e.act === 'windup' ? 0.12 : e.act === 'attack' ? 0.05 : e.act === 'recover' ? 0.09 : 0.07) : 0.22; A.fade = A.fadeD; A.clip = C; A.dur = Math.max(0.05, e.actDur || 0.5) } else { A.tail = 1; A.ct = 1 }
      if (C) A.tail = 0; A.act = e.act
    }
    A.actT = e.actT; A.first = false; loco(A, A.pose, sd); const o = A.out; o.set(A.pose)
    if (A.clip) {
      const c = A.clip; if (A.tail) A.ct += sd / Math.min(A.dur, 0.36); else A.ct = c.loop ? at / 1.3 : Math.min(at / A.dur, 1)
      if (A.ct >= c.end && A.tail) { A.clip = null; A.from.set(o) } else {
        sample(c, A.ct, tmp); const w = A.tail ? 1 - clamp((A.ct - 1) / (c.end - 1), 0, 1) ** 2 : 1, mv = clamp(A.sp / 2, 0, 1), low = A.tail ? w * (1 - mv) : c.upper ? 1 - mv : 1
        for (let i = 0; i < PN; i++) { const lower = i < 6 || (i >= F.fR && i < F.sp), k = lower ? low : w; if (k > 0) o[i] += (tmp[i] - o[i]) * k }
      }
    }
    if (A.fade > 0) { A.fade -= sd || 0; const k = clamp(1 - A.fade / A.fadeD, 0, 1), s = k * k * (3 - 2 * k); if (k < 1) for (let i = 0; i < PN; i++) o[i] = A.from[i] + (o[i] - A.from[i]) * s }
  }
  function speed(A, e, sd) {
    const vx = (e.x - e.px) * 60, vz = (e.z - e.pz) * 60, v = Math.min(9, Math.hypot(vx, vz)), k = 1 - Math.exp(-14 * sd); A.sp += (v / A.scale - A.sp) * k; if (A.sp < 0.05) A.sp = 0
    if (v > 0.3) { const s = Math.sin(e.a), c = Math.cos(e.a), lz = (vx * s + vz * c) / v, lx = (vx * c - vz * s) / v; A.dx += (lx - A.dx) * k; A.dz += (lz - A.dz) * k; const n = Math.hypot(A.dx, A.dz) || 1; A.dx /= n; A.dz /= n }
  }
  function bell(A, e, sd) {
    A.out[F.b] -= 0.1
    if (e.act === 'attack' && e.move === 'rings') { const T = Math.max(0.2, (e.actDur - 0.25) / 2); A.out[F.b] += Math.cos((e.actT / T) * TAU * 0.5 * 2) * -0.26; A.out[F.b + 1] += Math.sin((e.actT / T) * TAU) * 0.12 }
    if (e.act === 'windup' && e.move === 'dome') { const k = e.actT / e.actDur, s = k * k * 0.05; A.out[F.b] += Math.sin(time * 47) * s; A.out[F.b + 1] += Math.sin(time * 53) * s; A.out[F.c + 2] += Math.sin(time * 41) * s * 0.5 }
    // 身體後仰時鐘頭少仰一點：仰過頭在斜俯視下只剩一片鐘內壁，看不出是鐘
    { const o = A.out, up = o[F.hr] + o[F.s] + o[F.c] + o[F.hd]; if (e.act !== 'die') o[F.b] = Math.max(o[F.b], -0.42 - up) }
    if (sd > 0) { const a = A.out[F.b] + A.out[F.hd] * 0.5 + A.out[F.c] * 0.5; A.clapV += ((-a * 0.9 - A.clapX) * 90 - A.clapV * 3.2) * sd; A.clapX = clamp(A.clapX + A.clapV * sd, -0.55, 0.55); A.clapZ = -A.out[F.b + 1] * 0.8 }
  }
  function finish(A, x, y, z, a, e, dt, sd) {
    const r = A.root; r.position.set(x, y, z); r.rotation.y = a; if (A.big) r.scale.set(A.scale * 1.1, A.scale, A.scale * 1.08); else if (A.form === 'hound') r.scale.set(A.scale * 1.16, A.scale * 1.12, A.scale * 1.22); else r.scale.set(A.scale, A.scale * (A.cfg.tall || 1), A.scale); /* 俯視會把主角壓扁 */ A.upright = Math.abs(wrap(A.out[F.r])) < 0.5
    if (A.hit) { keep.set(A.out); react(A, dt); applyPose(A, A.out); A.out.set(keep) } else applyPose(A, A.out)
    cloth(A, sd > 0 ? Math.max(sd, dt) : dt * 0.15, A.kind === 'hero' ? 2.2 : 1.2, time); commit(A)
    A.u.uTime.value = time
  }
  // 挨打的反應疊在姿勢上，不寫回去：往受力方向一仰、鏈雷的抽搐、身體抖動
  function react(A, dt) {
    const h = A.hit, o = A.out; h.t += dt; const k = 1 - h.t / h.dur; if (k <= 0) { A.hit = null; return }
    const n = (i) => Math.sin(h.t * 95 + i * 2.4 + A.seed * 40), j = shakeK * k * h.w; A.root.position.x += n(1) * 0.035 * j; A.root.position.z += n(2) * 0.025 * j
    if (!h.pose) return
    const s = Math.sin(A.yaw), c = Math.cos(A.yaw), lz = h.dx * s + h.dz * c, lx = h.dx * c - h.dz * s, b = 0.34 * h.lean * k
    o[F.c] += lz * b; o[F.s] += lz * b * 0.6; o[F.hd] -= lz * b * 0.9; o[F.c + 2] -= lx * b; o[F.hr + 2] -= lx * b * 0.5
    if (h.zap && shakeK > 0) { const z = shakeK * k * 0.3; o[F.c] += n(3) * z; o[F.c + 2] += n(4) * z; o[F.hd] += n(5) * z * 1.5; o[F.hd + 1] += n(6) * z; o[F.R + 1] += n(7) * z * 0.6; o[F.L + 1] += n(8) * z * 0.6 }
  }
  // 閃光一下就收；連續挨打會越閃越淡，不會整隻一直白著
  function flash(A, e, dt) { const f = clamp(e.flash || 0, 0, 1), n = A.tired || 0; if (f > (A.fl || 0) + 0.2) A.tired = Math.min(1, n + 0.4); else A.tired = Math.max(0, n - dt * 1.6); A.fl = f; A.u.uFlash.value = f * f * (e.burn > 0 ? 0.3 : 0.8) * (1 - 0.7 * n) * (A.flK ?? 1) * flashK; const b = e.burn > 0 ? (BOSS[A.kind] ? 0.3 : 1) : 0; A.u.uBurn.value += (b * 0.9 - A.u.uBurn.value) * (1 - Math.exp(-8 * dt)) }

    // 亡僕的另外兩種站法（菁英的名）：屍犬、屍盾。骨架與模型都一樣，只換姿勢與比例
  function reshape(A, form) { if (A.form === form) return; A.form = form; A.kneeOut = form === 'hound' ? 0.5 : undefined; A.kneeUp = form === 'hound' ? 0.25 : undefined; A.elbowOut = form === 'hound' ? 0.5 : undefined; A.first = true; A.act = ''; A.clip = null }
  // 守靈：不管規則層在做什麼，都用走的繞圈，面向圈的切線
  function circling(x, p) { const ox = x.x - p.x, oz = x.z - p.z, vx = x.x - x.px - (p.x - p.px), vz = x.z - x.pz - (p.z - p.pz), s = oz * vx - ox * vz < 0 ? -1 : 1, still = Math.hypot(vx, vz) < 1e-4; return { ...x, act: 'walk', actT: x.t, a: still ? x.a : Math.atan2(oz * s, -ox * s) } }
  function foe(e, kind, sd, dt, alpha) {
    let A = live.get(e.id); if (!A || A.kind !== kind) A = take(kind, e.id, e)
    A.stamp = seen; A.scale = (e.scale || 1) * A.cfg.size; if (!A.big) A.u.uCap.value = kind === 'hero' ? 99 : BOSS[kind] ? 0.95 : e.elite ? 0.5 : kind === 'thrall' ? 0.4 : 0.34; A.u.uEdge.value.setHex(wet && !BOSS[kind] && kind !== 'hero' && kind !== 'thrall' ? 0x5fb0a8 : 0); const iced = e.frozen > 0
    if (iced !== !!A.iced) { A.iced = iced; A.u.uRim.value.set(iced ? 0x9fdcff : e.elite ? ELITE_RIM : A.cfg.rim).multiplyScalar(iced || e.elite ? 1 : A.cfg.rimK || 1); A.u.uFill.value.set(iced ? 0x6fc4ff : A.cfg.fill || 0).multiplyScalar(iced ? 1.9 : A.cfg.fillK || 0); A.u.uGlowK.value = iced ? 0.3 : A.cfg.glowK * (e.elite ? 1.6 : 1) }
    if (A.big && !iced && A.u.uGlowK.value === A.cfg.glowK) A.big = false // 剛解凍：重設巨屍的顏色
    stitch(A, !!e.giant); if (kind === 'thrall') reshape(A, e.form)
    A.busy = kind === 'scribe' && e.writeT > 0 && (e.act === 'walk' || e.act === 'idle')
    let X = lerp(e.px, e.x, alpha), Z = lerp(e.pz, e.z, alpha); const still = stepHold(A.hold, dt, e.act, X, Z) && !A.first; X += A.hold.ox; Z += A.hold.oz
    if (!iced && !still) { speed(A, e, sd); pose(A, e, sd, alpha, dt); if (e.giant) { A.out[F.c] += 0.26; A.out[F.s] += 0.1; A.out[F.hd] -= 0.3; A.out[F.fR] -= 0.07; A.out[F.fL] += 0.07 } } if (kind === 'bellking') bell(A, e, sd)
    const da = wrap(e.a - A.yaw); A.yaw += da * (1 - Math.exp(-22 * dt)); flash(A, e, dt)
    live3(A, e, sd, dt)
    const up = thrown(A, e, sd)
    if (A.model.shd >= 0 && !A.t3) { const w = e.shieldUp === false ? 0.001 : 1; A.bones[A.model.shd].scale.setScalar(w) }
    if (e.act !== 'spawn' && kind !== 'caster') foot(X, Z, (kind === 'crawler' ? 0.75 : 0.55) * A.scale)
    if (A.hit && (e.act === 'windup' || e.act === 'attack')) A.hit.pose = false; A.sx = X; A.sz = Z; finish(A, X, (e.y || 0) + ground(X, Z) + up, Z, A.yaw, e, dt, sd); if (up) A.out.set(upright); if (A.plug) armor.foe(A, e, sd); return A
  }
  // 被撞飛：背朝前、身體往後倒、手腳甩在後面，落地再爬起來。回傳離地多高
  const upright = new Float32Array(PN)
  function thrown(A, e, sd) {
    const on = e.fly > 0, k0 = A.flew || 0; if (!on && k0 <= 0) return 0
    const k = A.flew = on ? Math.min(1, k0 + sd * 11) : Math.max(0, k0 - sd * 4.5), s = k * k * (3 - 2 * k), o = A.out; upright.set(o)
    if (on) { const vx = e.x - e.px, vz = e.z - e.pz; if (Math.hypot(vx, vz) > 0.02) A.yaw += wrap(Math.atan2(-vx, -vz) - A.yaw) * Math.min(1, sd * 24); A.flyT = (A.flyT || 0) + sd } else if (k === 0) A.flyT = 0
    const w = Math.sin((A.flyT || 0) * 26 + A.seed * 9) * s; if (A.kind === 'crawler') { o[F.r] -= 0.9 * s; o[F.r + 2] += 0.5 * w } else { o[F.r] -= 1.12 * s; o[F.r + 2] += (A.seed - 0.5) * 0.7 * s; o[F.hd] += 0.5 * s; o[F.R + 1] += 0.32 * s + 0.12 * w; o[F.L + 1] += 0.32 * s - 0.12 * w; o[F.R + 2] += 0.3 * s; o[F.L + 2] += 0.3 * s; o[F.fR + 2] += 0.3 * s + 0.1 * w; o[F.fL + 2] += 0.16 * s - 0.1 * w }
    return s * (A.kind === 'crawler' ? 0.35 : 0.55) * A.scale
  }
  // 巨屍：亡僕的骨架外面套上縫合的身體。A.big 記住現在是不是，回收重用時要換回來
  let sewn = null
  function stitch(A, on) {
    if (on === !!A.big) return
    A.big = on; A.u.uCap.value = on ? 0.42 : 99; // 高過主角頭上的燈，壓住過亮的肩膀
    A.u.uFill.value.set(on ? 0xdfe6cc : A.cfg.fill || 0).multiplyScalar(on ? 0.3 : A.cfg.fillK || 0); A.u.uRim.value.set(on ? 0x1c5a3c : A.cfg.rim); A.u.uGlowK.value = on ? 1.5 : A.cfg.glowK
    if (on && !A.sew) { A.sew = new THREE.SkinnedMesh(sewn ||= giantGeo(A.model), A.mat); A.sew.castShadow = q !== 'low'; A.sew.receiveShadow = true; A.sew.frustumCulled = false; A.root.add(A.sew); A.sew.bind(A.mesh.skeleton, new THREE.Matrix4()) }
    if (A.sew) A.sew.visible = on
  }
  // 掉進裂谷：手腳亂揮往下墜，直到被霧吞掉
  // 倒影網格最多三個，換人時換骨架
  const refl = []; let rn = 0, wet = false // wet：浸書墓，敵人加一圈冷青邊光才不會融進黑水
  function reflect(A, k) {
    if (q === 'low') return
    let r = refl[rn]; if (!r) { r = refl[rn] = new THREE.SkinnedMesh(A.mesh.geometry, REFL()); r.bindMode = 'detached'; r.frustumCulled = false; r.matrixAutoUpdate = r.matrixWorldAutoUpdate = false; r.renderOrder = -9; scene.add(r) }
    rn++; if (r.skeleton !== A.mesh.skeleton) { r.geometry = A.mesh.geometry; r.bind(A.mesh.skeleton, new THREE.Matrix4()) } r.visible = true; r.material.uniforms.k.value = k
  }
  const falls = []
  function drop(e, g) {
    const A = live.get(e.id); if (!A) return; live.delete(e.id)
    const pit = (g?.arena?.pits || []).find((q) => e.x > q.x0 - 0.6 && e.x < q.x1 + 0.6 && e.z > q.z0 - 0.6 && e.z < q.z1 + 0.6), cz = pit ? lerp(e.z, (pit.z0 + pit.z1) / 2 - 0.35, 0.85) : e.z, r = A.root.position; falls.push({ A, t: 0, x: r.x, z: r.z, tx: e.x, tz: cz, y: r.y, s: A.seed > 0.5 ? 1 : -1 })
  }
  function stepFalls(sd, dt) {
    for (let i = falls.length - 1; i >= 0; i--) {
      const f = falls[i], A = f.A; f.t += sd; if (f.t > 0.95) { falls.splice(i, 1); A.first = true; put(A); continue }
      const k = Math.min(1, f.t / 0.32), o = A.out; o[F.r] += sd * 3.4 * f.s; o[F.r + 2] += sd * 1.6; o[F.R + 1] = 0.35 + Math.sin(f.t * 30) * 0.2; o[F.L + 1] = 0.35 + Math.cos(f.t * 27) * 0.2
      finish(A, lerp(f.x, f.tx, k), f.y + 3.4 * f.t - 9.5 * f.t * f.t, lerp(f.z, f.tz, k), A.yaw + f.t * f.s, A, dt, sd)
    }
  }
  const fuse = new Map()
  function corpse(c, sd, dt) {
    let A = live.get(c.id); if (!A || A.kind !== c.kind) A = take(c.kind, c.id, c); const boss = !!BOSS[c.kind]
    if (!A.corpse) { A.corpse = { x0: A.root.position.lengthSq() ? A.root.position.x : c.x, z0: A.root.position.lengthSq() ? A.root.position.z : c.z }; A.from.set(A.out); for (let i = 0; i < 3; i++) A.from[F.r + i] = wrap(A.from[F.r + i]); A.y0 = A.root.position.y; A.to = c.dx || c.dz ? Math.atan2(-c.dx, -c.dz) : A.yaw; A.spin = (A.seed - 0.5) * 1.2; A.scale = (c.scale || A.scaleKeep || 1) * A.cfg.size; A.how = killed.get(c.id) || ''; killed.delete(c.id); A.toss = tossOf(clamp(c.power ?? 1, 0.2, 5), boss ? '' : A.how) }
    A.stamp = seen; const O = A.toss, t = boss ? c.t : tossTime(c.t, O.stop), pw = clamp(c.power ?? 1, 0.2, 5), D = boss ? 1.8 : O.turn ? O.T / 0.65 : 0.62 + pw * 0.08, k = CLIPS[c.kind].die
    sample(k, Math.min(1, t / D), A.out); const s = clamp(t / 0.09, 0, 1); if (s < 1) for (let i = 0; i < PN; i++) A.out[i] = A.from[i] + (A.out[i] - A.from[i]) * s
    let x = c.x, z = c.z, y = 0
    if (!boss) { const d = slide(t, pw), u = tossAt(O, t), f = u.f; x += (c.dx || 0) * d; z += (c.dz || 0) * d; y = u.y + A.y0 * (1 - f); A.out[F.r] -= u.turn * TAU; // 往後翻一圈再躺平
      A.yaw += wrap(A.to + A.spin * f - A.yaw) * (1 - Math.exp(-14 * sd)) }
    const sink = c.dur ? clamp((t - (c.dur - 1.3)) / 1.3, 0, 1) : 0; y -= sink * sink * (boss ? 2.4 : 0.8); A.sp = 0
    A.u.uFlash.value *= Math.exp(-14 * dt); A.u.uBurn.value *= Math.exp(-(boss ? 1.2 : 4) * dt); if (!boss) { A.u.uDead.value = 0.7 * clamp((t - 0.15) / 0.35, 0, 1) + 0.3 * clamp((t - 0.7) / 1.6, 0, 1); const f = clamp((t - 1.1) / 1.8, 0, 1); y -= 0.12 * f * f * (3 - 2 * f) } /* 倒地就沉進地面，跟活的分開 */ if (A.how === 'rain') { const f = clamp((t - 0.25) / 0.9, 0, 1); A.u.uDead.value = Math.max(A.u.uDead.value, clamp(t / 0.3, 0, 1)); A.u.uBurn.value = 0.9 * (1 - f); y -= 0.16 * f * f } else if (A.how === 'bolt') A.u.uDead.value = Math.max(A.u.uDead.value, 0.85 * clamp((t - 0.04) / 0.14, 0, 1)) // 燒焦 A.u.uGlowK.value = A.cfg.glowK * Math.max(0, 1 - t / 0.8); if (A.model.shd >= 0 && !(A.bones[A.model.shd].scale.x > 0.5)) A.bones[A.model.shd].scale.setScalar(0.001)
    if (c.kind === 'bellking' && sd > 0) bell(A, { act: 'die' }, sd)
    const fz = fuse.get(c.id); if (fz !== undefined) { A.u.uDead.value = 0; A.u.uFlashC.value.setRGB(1, 0.92, 0.72); A.u.uFlash.value = 0.25 + (0.35 + 0.35 * Math.sin(time * 42)) * fz * (0.3 + 0.7 * flashK); x += Math.sin(time * 91) * 0.05 * fz; z += Math.cos(time * 77) * 0.05 * fz; y += Math.abs(Math.sin(time * 60)) * 0.06 * fz } // 骨頭發白、顫動
    finish(A, x, y, z, A.yaw, c, dt, sd); if (A.plug) armor.corpse(A, sd)
  }

  return {
    ready, hero, bossHead,
    /** 特效的粒子系統（index.js 接上），護甲炸開時噴火星 */
    sparks(parts) { sparksTo = parts; armor?.sparks(parts) },
    /** 換鏡頭或一格走太遠：布料直接落到定位，不甩 */
    settle() { for (const A of [H, ...live.values()]) A?.chains.forEach((c) => { c.fresh = true }) },
    update(g, dt, alpha = 1, { menu = false, ground: gy, black = false, shake = 1, flash: flashOn = true } = {}) {
      if (!H) return
      shakeK = shake; flashK = flashOn ? 1 : 0.15
      ground = menu || !gy ? () => 0 : gy
      const sd = clamp(g.t - lastT, 0, 0.1) || (menu ? Math.min(dt, 0.1) : 0); if (menu || g.t < lastT) armor.clear(); armor.begin({ low: q === 'low', flash: flashK, ground, arena: g.arena }); lastT = g.t; blob.count = 0; time += g.freeze > 0 ? 0 : Math.min(dt, 0.1); seen++
      wet = g.tomb === 2; const p = g.player; H.scale = H.cfg.size; if (!H.id) { H.id = -1; H.seed = 0.2; H.first = true; H.yaw = p.a }
      speed(H, p, sd); const e = menu ? { act: 'menu', actT: 0, actDur: 1, x: p.x, z: p.z, px: p.x, pz: p.z, a: p.a } : p; if (menu) H.sp = 0
      // 斬中人時主角只凍姿勢，位置照走；一有新動作就放開
      H.hold ||= newHold(); if (H.hold.t > 0 && p.act !== H.act && p.act !== 'idle' && p.act !== 'run' && p.act !== 'walk') H.hold.t = 1e-9
      if (!stepHold(H.hold, dt, menu ? 'attack' : 'idle', 0, 0)) pose(H, e, sd, alpha, dt); if (menu) { const b = Math.sin(time * 1.5); H.out[F.c] += b * 0.02; H.out[F.hd] += b * 0.02; H.out[F.hd + 1] += Math.sin(time * 0.5) * 0.08 }
      H.u.uRim.value.set(menu ? 0xffa45c : H.cfg.rim).multiplyScalar(menu ? 4.5 : H.cfg.rimK); H.gust = menu ? 24 + Math.sin(time * 0.9) * 6 + Math.sin(time * 2.3) : 9 + Math.sin(time * 1.1) * 4 + Math.sin(time * 2.7) * 2; H.u.uFill.value.set(menu ? 0xbcd4ff : H.cfg.fill).multiplyScalar(menu ? 1.0 : H.cfg.fillK); if (menu) H.yaw = p.a;
      H.yaw += wrap(p.a - H.yaw) * (1 - Math.exp(-(p.act === 'dash' || p.act === 'bolt' ? 45 : 20) * dt)); H.u.uFlash.value = p.act === 'hurt' ? Math.max(0, 0.28 - p.actT * 2.8) * flashK : 0; H.u.uGlowK.value = H.cfg.glowK * (p.act === 'dash' ? 2 : 1)
      const hx = lerp(p.px ?? p.x, p.x, alpha), hz = lerp(p.pz ?? p.z, p.z, alpha); finish(H, hx, ground(hx, hz) + (p.y || 0), hz, H.yaw, p, dt, sd)
      foot(H.root.position.x, H.root.position.z, 0.6); if (menu) { const a = H.yaw, s = Math.sin(a), c = Math.cos(a); for (const [x, z] of [[-0.16, 0], [0.16, 0.08], [-0.07, 0.4]]) foot(H.root.position.x + x * c + z * s, H.root.position.z - x * s + z * c, z > 0.3 ? 0.07 : 0.2) }
      let B = null
      for (const x of g.enemies) { if (!models[x.kind]) continue; const A = foe(x, x.kind, sd, dt, alpha); if (BOSS[x.kind]) B = A; if (x.veiled !== A.veil) { A.veil = x.veiled; A.u.uRim.value.set(x.veiled ? 0xb690ff : A.cfg.rim).multiplyScalar(x.veiled ? 3.4 : A.cfg.rimK || 1); A.u.uFill.value.set(x.veiled ? 0x6a4cc0 : A.cfg.fill || 0).multiplyScalar(x.veiled ? 0.25 : A.cfg.fillK || 0) } }
      for (const x of g.thralls) foe(x.orbit && x.act !== 'spawn' ? circling(x, p) : x, 'thrall', sd, dt, alpha)
      if (!menu) for (const x of g.decoys || []) { const A = foe({ ...x, act: 'idle', actT: 0, actDur: 0, px: x.x, pz: x.z }, 'hero', sd, dt, alpha); A.u.uRim.value.set(0xb79cff); A.u.uFill.value.set(0xa894d8).multiplyScalar(1.1); A.u.uGlowK.value = 0.2 }
      if (!menu) for (const x of g.shades || []) { const n = blob.count, A = foe({ ...x, move: 'lunge', act: x.act || 'idle', actT: x.actT || 0, actDur: x.actDur || 0.6, px: x.x, pz: x.z, scale: 1.7, shade: true }, 'nameless', sd, dt, alpha); blob.count = n; foot(x.x, x.z, 0.42); A.u.uCap.value = 0.17 } // 假身的影子又小又淡
      if (!menu && B && B.kind === 'nameless') for (let i = 0; i < 2; i++) foot(B.root.position.x, B.root.position.z, 1.3 + i * 0.35)
      let MI = null; if (!menu && g.mirror) { const m = g.mirror; MI = foe({ ...m, id: -77, x: -p.x, z: p.z, px: -(p.px ?? p.x), pz: p.pz ?? p.z }, 'hero', sd, dt, alpha); MI.u.uRim.value.set(0xa884ff).multiplyScalar(1.6); MI.u.uFill.value.set(0x9a82d8).multiplyScalar(0.7); MI.u.uGlowK.value = 1; MI.u.uCap.value = 0.6 }
      rn = 0; if (black && !menu) { const k = 0.3 * (g.boss?.blank ? 0.4 : 1); reflect(H, k * 1.7); if (MI) reflect(MI, k); if (B) reflect(B, k * 2.2) } for (let i = rn; i < refl.length; i++) refl[i].visible = false
      stepFalls(sd, dt); armor.update(sd)
      fuse.clear(); for (const w of g.warns) if (w.bones) fuse.set(w.corpse ?? w.eid, w.t / w.dur) // 墓相〈爆骨〉：要炸的屍體
      for (const c of g.corpses) if (models[c.kind]) corpse(c, sd, dt)
      blob.instanceMatrix.needsUpdate = true
      for (const [id, A] of live) if (A.stamp !== seen) { live.delete(id); put(A) }
      if (B) { B.root.updateMatrixWorld(true); B.bones[B.model.bell >= 0 ? B.model.bell : B.model.id('head')].getWorldPosition(bossHead.position) }
    },
    event(e, g) { if (H && e.type === 'fall') drop(e, g); if (H && e.type === 'dashEnd') H.back = !!e.back; if (H && e.type === 'hit') { const A = live.get(e.id); if (A && A.kind === 'bellking') A.clapV += (e.dmg || 10) * 0.05 } },
    /** 這一格的命中：停頓、抖動、白閃顏色。規劃見 hit-plan.js */
    hits(plan, g) {
      if (!H) return
      for (const h of plan.hits) {
        const A = live.get(h.id); if (!A || A.corpse) continue; const boss = !!BOSS[A.kind]
        A.u.uFlashC.value.setHex(HIT[h.style] || 0xfff1da); A.flK = (FLASH[h.style] ?? 0.8) * (h.full ? 1 : 0.4)
        if (h.style === 'rain' || h.hold <= 0) continue
        if (!A.hit || A.hit.t > 0.05) A.hit = { t: 0, dur: h.style === 'bolt' ? 0.14 : h.hold + 0.1, dx: h.dx, dz: h.dz, w: boss ? 0.8 : h.heavy ? 1.2 : 0.7, lean: h.heavy ? 1 : 0.4, zap: h.style === 'bolt', pose: !boss }
        const e = g.enemies.find((q) => q.id === h.id); if (e) startHold(A.hold, h.hold, A.sx ?? e.x, A.sz ?? e.z, e.act, boss)
      }
      if (plan.hits.some((h) => h.style === 'dash' && h.source !== 'echo' && h.source !== 'moon')) startHold(H.hold, 0.05, 0, 0, 'idle')
      for (const k of plan.kills) killed.set(k.id, k.style); if (killed.size > 80) killed.clear()
    },
    setQuality(n) { q = n; const s = n !== 'low'; if (H) H.mesh.castShadow = s; for (const A of live.values()) A.mesh.castShadow = s; for (const k in pool) for (const A of pool[k]) A.mesh.castShadow = s; for (const A of [...live.values(), ...(pool.thrall || [])]) if (A.sew) A.sew.castShadow = s },
    dispose() { dead = true; armor?.dispose(); scene.remove(root); for (const k in models) models[k].geo.dispose(); tx?.dispose(); for (const k in baked) baked[k].dispose() },
  }
}
