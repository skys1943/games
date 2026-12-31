// 喪鐘王的護甲剝落：剩 2/3、1/3 血時炸開他身上那幾塊甲，破口露出熔岩裂紋。
// 三部分：判斷與軌跡（純計算，可用 Node 測）、身體破口的著色器、甲片網格。規格見 docs/armor.md。
import * as THREE from 'three'
const V = THREE.Vector3, Q = THREE.Quaternion

// 換模型只改這張。座標是綁定姿勢（人類尺寸的公尺，+z 是正面、-x 是他的右手）；c 橢球中心、r 半徑、n 碎成幾片。
// bone 是碎片起飛時跟著的骨頭；bone 為 bell 的列只切鐘，其他列只切身體
export const PLATES = [
  { stage: 1, bone: 'clavR', c: [-0.35, 1.5, -0.02], r: [0.19, 0.2, 0.23], n: 4 }, // 右肩甲
  { stage: 1, bone: 'farmL', c: [0.49, 1.1, -0.01], r: [0.13, 0.14, 0.16], n: 3 }, // 左前臂甲
  { stage: 1, bone: 'hips', c: [0.21, 0.78, 0.12], r: [0.16, 0.18, 0.2], n: 3 }, // 左腰側甲
  { stage: 1, bone: 'bell', c: [0.29, 1.65, 0.3], r: [0.19, 0.21, 0.2], n: 3 }, // 鐘口的缺角
  { stage: 2, bone: 'chest', c: [0, 1.33, 0.2], r: [0.2, 0.17, 0.15], n: 3 }, // 胸甲中央
  { stage: 2, bone: 'hips', c: [-0.02, 0.92, 0.24], r: [0.14, 0.18, 0.13], n: 2 }, // 腹甲
  { stage: 2, bone: 'clavL', c: [0.35, 1.5, -0.02], r: [0.19, 0.2, 0.23], n: 3 }, // 左肩甲
  { stage: 2, bone: 'farmR', c: [-0.49, 1.1, -0.01], r: [0.13, 0.14, 0.16], n: 2 }, // 右前臂甲
  { stage: 2, bone: 'shinR', c: [-0.21, 0.36, 0.06], r: [0.13, 0.2, 0.16], n: 2 }, // 右小腿甲
  { stage: 2, bone: 'bell', c: [-0.31, 1.7, 0.2], r: [0.15, 0.24, 0.19], n: 3 }, // 鐘的另一塊
]
/** 甲片多久後完全消失（秒） */
export const LIFE = 3
const LOW = 0.4, MAX = 16, FADE = 0.8, BAKED = 9, SUB = 0.06 // SUB：三角形邊長超過就切細，鐘面的三角形很大

// ---------- 判斷 ----------
/** 依頭目的階段決定破到第幾批、現在要炸哪幾批。was 為 null 代表人物剛建立：直接是那個樣子，不炸。 */
export function armorStep(was, phase) {
  const stage = Math.max(0, Math.min(2, (phase || 1) - 1)), burst = []
  if (was !== null) for (let s = was + 1; s <= stage; s++) burst.push(s)
  return { stage, burst }
}

// ---------- 切甲片 ----------
const plateD = (p, x, y, z) => (Math.hypot((x - p.c[0]) / p.r[0], (y - p.c[1]) / p.r[1], (z - p.c[2]) / p.r[2]) - 1) * Math.min(...p.r)
/** 每個頂點到兩批破口邊界的距離（裡面為負）；z＝1 是鐘，鐘在著色器裡直接算，才不受大三角形影響。 */
export function breakAttribute(model) {
  const g = model.geo, P = g.attributes.position, L = g.attributes._misc, S = g.attributes.skinIndex, W = g.attributes.skinWeight, out = new Float32Array(P.count * 3)
  for (let i = 0; i < P.count; i++) {
    const bell = S.getX(i) === model.bell && W.getX(i) > 0.5, on = L.getX(i) === BAKED
    for (const s of [1, 2]) { let d = 9; if (on && !bell) for (const p of PLATES) if (p.stage === s && p.bone !== 'bell') d = Math.min(d, plateD(p, P.getX(i), P.getY(i), P.getZ(i))); out[i * 3 + s - 1] = Math.min(d, 0.5) }
    out[i * 3 + 2] = bell && on ? 1 : 0
  }
  return new THREE.BufferAttribute(out, 3)
}
/** 切下一塊甲的三角形，分成 n 片。每片的頂點以自己的中心為原點。 */
export function cutPlate(model, p) {
  const g = model.geo, A = g.attributes, I = g.index, isBell = p.bone === 'bell', tri = []
  const vert = (i) => ({ p: new V().fromBufferAttribute(A.position, i), n: new V().fromBufferAttribute(A.normal, i), u: [A.uv.getX(i), A.uv.getY(i)], c: [0, 1, 2].map((k) => A.color.getComponent(i, k)), w: A._misc.getZ(i) })
  const mid = (a, b) => ({ p: a.p.clone().add(b.p).multiplyScalar(0.5), n: a.n.clone().add(b.n).normalize(), u: a.u.map((v, i) => (v + b.u[i]) / 2), c: a.c.map((v, i) => (v + b.c[i]) / 2), w: (a.w + b.w) / 2 })
  const cut = (a, b, c, deep) => {
    const e = [a.p.distanceTo(b.p), b.p.distanceTo(c.p), c.p.distanceTo(a.p)], m = Math.max(...e)
    if (deep < 6 && m > SUB) { const k = e.indexOf(m), [x, y, z] = [[a, b, c], [b, c, a], [c, a, b]][k], q = mid(x, y); cut(x, q, z, deep + 1); cut(q, y, z, deep + 1); return }
    const o = a.p.clone().add(b.p).add(c.p).multiplyScalar(1 / 3); if (plateD(p, o.x, o.y, o.z) < 0) tri.push({ v: [a, b, c], o, k: 0 })
  }
  const reach = Math.max(...p.r) + 0.3, C = new V(...p.c), t = new V()
  for (let i = 0; i < I.count; i += 3) {
    const a = I.getX(i); if (A._misc.getX(a) !== BAKED || (A.skinIndex.getX(a) === model.bell && A.skinWeight.getX(a) > 0.5) !== isBell || t.fromBufferAttribute(A.position, a).distanceTo(C) > reach) continue
    cut(vert(a), vert(I.getX(i + 1)), vert(I.getX(i + 2)), 0)
  }
  if (!tri.length) return []
  // 種子挑彼此最遠的點，三角形歸給最近的種子
  const seeds = [tri.reduce((a, b) => (b.o.distanceTo(C) > a.o.distanceTo(C) ? b : a)).o]
  while (seeds.length < p.n) seeds.push(tri.reduce((best, q) => { const d = Math.min(...seeds.map((s) => s.distanceTo(q.o))); return d > best.d ? { d, o: q.o } : best }, { d: -1, o: null }).o)
  for (let it = 0; it < 3; it++) { // 重算幾次中心，每片大小才平均
    for (const q of tri) { let d = 1e9; seeds.forEach((s, k) => { const e = s.distanceToSquared(q.o); if (e < d) { d = e; q.k = k } }) }
    if (it < 2) seeds.forEach((s, k) => { const L = tri.filter((q) => q.k === k); if (L.length) { s = seeds[k] = new V(); L.forEach((q) => s.add(q.o)); s.multiplyScalar(1 / L.length) } })
  }
  return seeds.map((_, k) => {
    const T = tri.filter((q) => q.k === k), o = new V(), n = new V(); if (!T.length) return null
    T.forEach((q) => { o.add(q.o); q.v.forEach((v) => n.add(v.n)) }); o.multiplyScalar(1 / T.length); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize()
    // 只屬於一個三角形的邊就是碎片的斷口
    const key = (v) => v.p.toArray().map((x) => Math.round(x * 2e4)).join(), E = new Map(), edge = new Set()
    for (const q of T) for (let i = 0; i < 3; i++) { const a = key(q.v[i]), b = key(q.v[(i + 1) % 3]), j = a < b ? a + '|' + b : b + '|' + a; E.set(j, (E.get(j) || 0) + 1) }
    for (const [j, c] of E) if (c === 1) j.split('|').forEach((a) => edge.add(a))
    let R = 0, h = 0; for (const q of T) for (const v of q.v) { const d = v.p.clone().sub(o), y = d.dot(n); h = Math.max(h, Math.abs(y)); R = Math.max(R, Math.sqrt(Math.max(0, d.lengthSq() - y * y))) }
    return { T, o, n, R, h, edge: (v) => edge.has(key(v)), bone: p.bone }
  }).filter(Boolean)
}
/** 一批的甲片。順序是每塊甲輪流出一片：低畫質只畫前面幾片，仍然每個位置都有。 */
export function cutStage(model, stage) {
  const L = PLATES.filter((p) => p.stage === stage).map((p) => cutPlate(model, p).sort((a, b) => b.T.length - a.T.length)), out = []
  for (let i = 0; L.some((l) => l[i]); i++) for (const l of L) if (l[i]) out.push(l[i])
  return out
}
export const shownPieces = (n, low) => (low ? Math.floor(n * LOW) : n)

// ---------- 軌跡 ----------
const GRAV = 19, STEP = 1 / 60, up = new V(0, 1, 0), a1 = new V(), a2 = new V(), dq = new Q(), dq2 = new Q()
/**
 * 一片甲起飛。p 起點、q 起始旋轉、n 甲片自己的法線、R／h 平面半徑與半厚（都是世界尺寸）、body 頭目位置與朝向、
 * arena 場地半寬半高、rnd 亂數、ground 地面高度。落點先決定好再倒推速度，才能保證離身 2～5 公尺又不出場。
 */
export function launch({ p, q, n, R, h, body, arena, rnd = Math.random, ground = () => 0 }) {
  let a = Math.atan2(p.x - body.x, p.z - body.z) + (rnd() - 0.5) * 0.7
  // 正面是玩家與紅色預警的位置：往兩邊撥開
  const f = a - body.a - Math.PI * 2 * Math.round((a - body.a) / (Math.PI * 2)); if (Math.abs(f) < 0.75) a += (f < 0 ? -1 : 1) * (0.75 - Math.abs(f) + rnd() * 0.35)
  const D = 2.3 + rnd() * 1.6, hw = (arena?.hw ?? 15) - 1.2, hh = (arena?.hh ?? 11) - 1.2, k = (v, m) => Math.max(-m, Math.min(m, v))
  const x = k(body.x + Math.sin(a) * D, hw), z = k(body.z + Math.cos(a) * D, hh), vy = 3.2 + rnd() * 3.4, H = Math.max(0, p.y - ground(x, z) - h), T = (vy + Math.sqrt(vy * vy + 2 * GRAV * H)) / GRAV
  return { p: p.clone(), q: q.clone(), n: n.clone(), R: R * 0.7, h, v: new V((x - p.x) / T, vy, (z - p.z) / T), w: new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(6 + rnd() * 8), t: 0, acc: 0, hits: 0, rest: false, hw: hw + 0.4, hh: hh + 0.4 }
}
/** 推進一片甲 dt 秒（內部固定步長，掉幀也落在同一個地方）。 */
export function stepPiece(s, dt, ground = () => 0) {
  s.t += dt; s.acc += dt
  while (s.acc >= STEP - 1e-9) {
    s.acc -= STEP; if (s.rest) continue
    s.v.y -= GRAV * STEP; s.p.addScaledVector(s.v, STEP); s.p.x = Math.max(-s.hw, Math.min(s.hw, s.p.x)); s.p.z = Math.max(-s.hh, Math.min(s.hh, s.p.z))
    const w = s.w.length(); if (w > 1e-4) s.q.premultiply(dq.setFromAxisAngle(a1.copy(s.w).multiplyScalar(1 / w), w * STEP))
    a1.copy(s.n).applyQuaternion(s.q); const side = a1.y < 0 ? -1 : 1
    if (s.hits) { a2.copy(up).multiplyScalar(side); dq.setFromUnitVectors(a1, a2); s.q.premultiply(dq2.identity().slerp(dq, s.hits > 1 ? 0.3 : 0.12)); a1.copy(s.n).applyQuaternion(s.q) } // 碰過地就慢慢躺平
    const c = Math.min(1, Math.abs(a1.y)), low = ground(s.p.x, s.p.z) + s.h * c + s.R * Math.sqrt(1 - c * c) + 0.015
    if (s.p.y < low) {
      s.p.y = low
      if (s.v.y < -1.2 && s.hits < 3) { s.hits++; s.v.y *= -0.3; s.v.x *= 0.45; s.v.z *= 0.45; s.w.multiplyScalar(0.45) }
      else { s.hits = Math.max(2, s.hits); s.v.y = 0; s.v.x *= 0.8; s.v.z *= 0.8; s.w.multiplyScalar(0.7); if (c > 0.9995 && s.v.lengthSq() < 0.01) { s.rest = true; s.v.set(0, 0, 0); s.w.set(0, 0, 0) } }
    }
  }
  return s
}
/** 淡掉的進度：0 完整、1 消失 */
export const fadeAt = (t) => Math.max(0, Math.min(1, (t - (LIFE - FADE)) / FADE))

// ---------- 著色器 ----------
const NOISE = `
float bwH(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float bwN(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(bwH(i),bwH(i+vec3(1,0,0)),f.x),mix(bwH(i+vec3(0,1,0)),bwH(i+vec3(1,1,0)),f.x),f.y),mix(mix(bwH(i+vec3(0,0,1)),bwH(i+vec3(1,0,1)),f.x),mix(bwH(i+vec3(0,1,1)),bwH(i+vec3(1,1,1)),f.x),f.y),f.z);}
`
const swap = (src, at, to) => { if (!src.includes(at)) throw new Error('找不到著色器段落 ' + at); return src.replace(at, to) }
const bellRows = [1, 2].map((s) => PLATES.find((p) => p.stage === s && p.bone === 'bell'))
/** 身體的破口。疊在 actorMaterial 的著色器上；發光加在壓亮度（uCap）之後。 */
export function bodyPlug() {
  const u = { uBroke: { value: new THREE.Vector2() }, uHeat: { value: 0 }, uSurge: { value: 0 }, uBreath: { value: 0 }, uBellC: { value: bellRows.map((p) => new V(...p.c)) }, uBellR: { value: bellRows.map((p) => new V(...p.r)) } }
  return {
    key: '-bellking', u,
    patch(s) {
      s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec3 _arm;varying vec3 vArm,vBind;uniform vec2 uBroke;'), '#include <begin_vertex>', `#include <begin_vertex>
vArm=_arm;vBind=position;transformed-=normal*(.02*(1.-_arm.z)*max(uBroke.x*smoothstep(0.,.02,-_arm.x),uBroke.y*smoothstep(0.,.02,-_arm.y)));`)
      let f = swap(s.fragmentShader, '#include <common>', `#include <common>\nvarying vec3 vArm,vBind;uniform vec2 uBroke;uniform float uHeat,uSurge,uBreath;uniform vec3 uBellC[2],uBellR[2];${NOISE}
float bwE(int i){return (length((vBind-uBellC[i])/uBellR[i])-1.)*min(uBellR[i].x,min(uBellR[i].y,uBellR[i].z));}`)
      // 到破口邊界的距離（綁定姿勢的公尺），加噪聲讓邊緣參差
      f = swap(f, '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
bool bwBell=vArm.z>.5;float bwD=9.;if(uBroke.x>.5)bwD=bwBell?bwE(0):vArm.x;if(uBroke.y>.5)bwD=min(bwD,bwBell?bwE(1):vArm.y);
if(bwD<.3)bwD+=(bwN(vBind*24.)-.5)*.055+(bwN(vBind*71.)-.5)*.018;if(bwBell&&bwD<0.)discard;`)
      f = swap(f, '#include <lights_physical_fragment>', `float bwI=1.-smoothstep(-.006,.004,bwD),bwL=0.,bwG=0.;
if(bwI>0.){ // 焦黑的底、兩層裂紋：粗的亮、細的暗
vec3 q=vBind*13.+bwN(vBind*27.)*1.1;float a=1.-abs(bwN(q)*2.-1.),b=1.-abs(bwN(q*2.3+7.)*2.-1.);bwG=smoothstep(.55,1.,a);bwL=smoothstep(.87,.985,a)+.4*smoothstep(.88,.99,b)*bwG;
float n=bwN(vBind*90.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.021,.018)*(.5+n),bwI);roughnessFactor=mix(roughnessFactor,.92,bwI);metalnessFactor*=1.-bwI;totalEmissiveRadiance*=1.-.85*bwI;}
#include <lights_physical_fragment>`)
      f = swap(f, '#include <opaque_fragment>', `{float w=.86+.14*sin(uBreath*2.1+vBind.y*5.),h=uHeat*w+uSurge;
vec3 hot=uGlow*vec3(1.,.8,.7);
if(bwI>0.)outgoingLight+=bwI*h*(hot*(bwL*2.1+bwG*.26+.055)+vec3(1.,.75,.35)*bwL*bwL*.3);
if(bwD<.3){float e=exp(-max(bwD,0.)*(bwBell?55.:85.))*(1.-bwI),r=exp(-max(bwD,0.)*13.)*(1.-bwI);outgoingLight+=hot*(e*1.25+r*.06)*(h*.8+uSurge);}
if(aB)outgoingLight+=uGlow*smoothstep(.3,.8,bM.r)*(h*1.15);}
#include <opaque_fragment>`)
      s.fragmentShader = f
    },
  }
}
/** 甲片：同一套人物著色器，不綁骨架，改用每片的位置與旋轉。 */
export function piecePlug() {
  const u = { uPos: { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, -99, 0, 1)) }, uRot: { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, 1)) }, uHot: { value: 0 }, uFade: { value: 0 }, uDim: { value: 1 } }
  return {
    key: '-bellchunk', u,
    patch(s) {
      s.vertexShader = swap(swap(swap(s.vertexShader, '#include <common>', `#include <common>\nattribute vec2 _pc;varying vec3 vBind;varying float vEdge;uniform vec4 uPos[${MAX}],uRot[${MAX}];
vec3 pcR(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}`), '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nint pcI=int(_pc.x+.5);objectNormal=pcR(objectNormal,uRot[pcI]);'), '#include <begin_vertex>', '#include <begin_vertex>\nvBind=position;vEdge=_pc.y;transformed=pcR(position*uPos[pcI].w,uRot[pcI])+uPos[pcI].xyz;')
      let f = swap(s.fragmentShader, '#include <common>', `#include <common>\nvarying vec3 vBind;varying float vEdge;uniform float uHot,uFade,uDim;${NOISE}`)
      f = swap(f, '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat pcF=uFade>0.?bwN(vBind*22.)*.75+bwN(vBind*60.)*.25-uFade*1.05+.02:1.;if(pcF<0.)discard;')
      f = swap(f, '#include <lights_physical_fragment>', 'if(!gl_FrontFacing){diffuseColor.rgb*=.35;roughnessFactor=.9;}\n#include <lights_physical_fragment>')
      f = swap(f, '#include <opaque_fragment>', `outgoingLight*=uDim;{float n=bwN(vBind*40.),e=smoothstep(.25,1.,vEdge+(n-.5)*.5);
outgoingLight+=uGlow*vec3(1.,.8,.7)*uHot*(e*2.6+(gl_FrontFacing?.10:.5)*uHot*(.4+n));if(uFade>0.)outgoingLight+=uGlow*(1.-uFade*.6)*(1.-smoothstep(0.,.12,pcF));}
#include <opaque_fragment>`)
      s.fragmentShader = f
    },
  }
}

// ---------- 甲片網格 ----------
function pieceGeo(list) {
  const D = { position: [], normal: [], uv: [], color: [], _misc: [], _pc: [] }
  list.forEach((c, k) => { for (const q of c.T) for (const v of q.v) { D.position.push(v.p.x - c.o.x, v.p.y - c.o.y, v.p.z - c.o.z); D.normal.push(...v.n); D.uv.push(...v.u); D.color.push(...v.c); D._misc.push(BAKED, 0, v.w, 0); D._pc.push(k, c.edge(v) ? 1 : 0) } })
  const g = new THREE.BufferGeometry(), F = (n, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(D[n], s))
  F('position', 3); F('normal', 3); F('uv', 2); F('color', 3); F('_misc', 4); F('_pc', 2); return g
}
const M = new THREE.Matrix4(), mp = new V(), mq = new Q(), ms = new V(), sp = new V()
const CELL_SPARK = 2, CELL_GLOW = 3 // 對應 fx-particles 的 CELL；直接引入會連貼圖一起帶進來，Node 測試就跑不動

/** makeMaterial(plug) 由 actors 給：用喪鐘王的貼圖與補光做一份材質。 */
export function createBellArmor(root, model, makeMaterial) {
  model.geo.setAttribute('_arm', breakAttribute(model))
  let parts = null, low = false, flash = 1, ground = () => 0, arena = null
  const R = Math.random, rr = (a, b) => a + R() * (b - a)
  const sets = [1, 2].map((stage) => {
    const list = cutStage(model, stage).slice(0, MAX), plug = piecePlug(), mat = makeMaterial(plug), mesh = new THREE.Mesh(pieceGeo(list), mat)
    mesh.name = 'bell-armor-' + stage; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.visible = false; root.add(mesh)
    return { stage, list, mesh, u: plug.u, t: 99, live: [] }
  })
  // 餘燼的出處：身體破口裡的頂點，跟著骨頭走
  const vents = PLATES.flatMap((p) => cutPlate(model, p).map((c) => ({ stage: p.stage, bone: model.id(p.bone), o: c.o, n: c.n })))
  const at = (A, bone, o) => sp.copy(o).applyMatrix4(M.multiplyMatrices(A.bones[bone].matrixWorld, model.inv[bone]))

  function burst(A, s) {
    const S = sets[s - 1], body = { x: A.root.position.x, z: A.root.position.z, a: A.yaw }, n = shownPieces(S.list.length, low), lit = new Set(); let count = 0
    S.live = S.list.slice(0, n).map((c) => {
      const b = model.id(c.bone); M.multiplyMatrices(A.bones[b].matrixWorld, model.inv[b]).decompose(mp, mq, ms); const k = ms.y; mp.copy(c.o).applyMatrix4(M); count += c.T.length * 3
      const P = launch({ p: mp, q: mq, n: c.n, R: c.R * k, h: c.h * k, body, arena, ground }); P.k = k
      if (parts) { // 每塊甲的位置噴熔岩火星，閃光設定關掉就壓暗
        const dx = mp.x - body.x, dz = mp.z - body.z, L = Math.hypot(dx, dz) || 1, m = low ? 3 : 9
        for (let i = 0; i < m; i++) { const u = rr(2, 8.5); parts.emit(mp.x, mp.y, mp.z, (dx / L) * u + rr(-2.5, 2.5), rr(0.5, 7), (dz / L) * u + rr(-2.5, 2.5), rr(0.35, 0.95), rr(0.09, 0.17), 0.03, CELL_SPARK, 4.6, 1.5, 0.3, 1, 1, 13, 1, 0, 0.1) }
        if (!lit.has(c.bone)) { lit.add(c.bone); parts.emit(mp.x, mp.y, mp.z, 0, 0, 0, 0.13, 1.1, 1.5, CELL_GLOW, 2.2 * flash, 0.7 * flash, 0.15 * flash, 0.6, 1, 0, 0) }
      }
      return P
    })
    S.mesh.geometry.setDrawRange(0, count); S.t = 0; S.mesh.visible = true; write(S)
  }
  function write(S) {
    S.live.forEach((P, i) => { S.u.uPos.value[i].set(P.p.x, P.p.y, P.p.z, P.k); S.u.uRot.value[i].copy(P.q) })
    const cool = Math.max(0, 1 - S.t / 1.05); S.u.uHot.value = cool * cool * (3 - 2 * cool); S.u.uFade.value = fadeAt(S.t); S.u.uDim.value = 1 - 0.5 * Math.max(0, Math.min(1, (S.t - 0.7) / 0.8))
  }
  const hide = (S) => { S.t = 99; S.live = []; S.mesh.visible = false }
  return {
    sets, sparks(p) { parts = p },
    /** 重開一場、回到標題：收掉還在飛的甲片 */
    clear() { sets.forEach(hide) },
    begin(o) { low = o.low; flash = o.flash; ground = o.ground; arena = o.arena },
    /** 物件取用時恢復完整 */
    fresh(A) { A.armor = { stage: null, heat: 0, surge: 0 }; paint(A, 0) },
    /** 活著：每格看 e.phase。骨頭要先擺好。 */
    foe(A, e, sd) {
      const S = A.armor, { stage, burst: go } = armorStep(S.stage, e.phase), was = S.stage
      if (was !== null && stage < was) sets.forEach(hide)
      if (go.length) { A.root.updateMatrixWorld(true); go.forEach((s) => burst(A, s)); S.surge = 1 }
      const want = [0, 0.5, 1][stage]; S.heat = was === null || stage < was ? want : S.heat + (want - S.heat) * (1 - Math.exp(-9 * sd)); S.stage = stage; paint(A, sd)
      if (stage === 2 && parts && sd > 0) for (let k = sd * (low ? 4 : 13); k > 0; k--) if (R() < k) { // 破口冒餘燼
        const v = vents[Math.floor(R() * vents.length)], p = at(A, v.bone, v.o); parts.emit(p.x + rr(-0.15, 0.15), p.y, p.z + rr(-0.15, 0.15), rr(-0.4, 0.4), rr(0.7, 1.9), rr(-0.4, 0.4), rr(0.7, 1.4), rr(0.06, 0.1), 0.015, CELL_GLOW, 3.6, 1.2, 0.24, 1, 1, -0.4, 0.5) }
    },
    /** 倒下：破的樣子留著，火慢慢熄成餘溫。沒活著出現過就當作全破。 */
    corpse(A, sd) { const S = A.armor; if (S.stage === null) { S.stage = 2; S.heat = 1 } S.heat += ((S.stage ? 0.35 : 0) - S.heat) * (1 - Math.exp(-0.7 * sd)); paint(A, sd) },
    update(sd) { for (const S of sets) { if (!S.mesh.visible) continue; S.t += sd; if (S.t >= LIFE) { hide(S); continue } for (const P of S.live) stepPiece(P, sd, ground); write(S) } },
    dispose() { for (const S of sets) { root.remove(S.mesh); S.mesh.geometry.dispose(); S.mesh.material.dispose() } },
  }
  function paint(A, sd) { const S = A.armor, u = A.plug; if (!u) return; S.surge *= Math.exp(-4.5 * sd); u.uBroke.value.set(S.stage > 0 ? 1 : 0, S.stage > 1 ? 1 : 0); u.uHeat.value = S.heat; u.uSurge.value = S.surge * 0.7 * flash; u.uBreath.value += sd }
}
