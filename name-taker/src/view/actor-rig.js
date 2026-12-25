// 讀自家 GLB、複製骨架、用姿勢數值擺人（脊椎正向、四肢兩段反向）、布料骨鏈。
import * as THREE from 'three'
const V = THREE.Vector3, Q = THREE.Quaternion

export function parseGlb(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), jl = dv.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)))
  const bin = bytes.slice(28 + jl).buffer, T = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SZ = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
  const arr = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = SZ[a.type], st = v.byteStride ? v.byteStride / T[a.componentType].BYTES_PER_ELEMENT : n; return { a: new T[a.componentType](bin, v.byteOffset, a.count * st), n, st, norm: !!a.normalized } }
  const p = g.meshes[0].primitives[0], geo = new THREE.BufferGeometry(), NM = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color', _MISC: '_misc', JOINTS_0: 'skinIndex', WEIGHTS_0: 'skinWeight' }
  for (const k in p.attributes) { const q = arr(p.attributes[k]); geo.setAttribute(NM[k], q.st === q.n ? new THREE.BufferAttribute(q.a, q.n, q.norm) : new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(q.a, q.st), q.n, 0, q.norm)) }
  geo.setIndex(new THREE.BufferAttribute(arr(p.indices).a, 1)); geo.boundingSphere = new THREE.Sphere(new V(0, 1, 0), 6)
  const names = [], parent = [], off = [], pos = []
  g.skins[0].joints.forEach((n, i) => { const nd = g.nodes[n]; names.push(nd.name); off.push(new V(...nd.translation)); parent[i] = -1 })
  g.skins[0].joints.forEach((n, i) => (g.nodes[n].children || []).forEach((c) => { parent[g.skins[0].joints.indexOf(c)] = i }))
  names.forEach((_, i) => { pos[i] = off[i].clone(); if (parent[i] >= 0) pos[i].add(pos[parent[i]]) })
  const x = g.nodes[g.scenes[0].nodes[0]].extras, inv = pos.map((q) => new THREE.Matrix4().makeTranslation(-q.x, -q.y, -q.z))
  const id = (n) => names.indexOf(n), vec = (a) => new V(...a), model = { geo, names, parent, off, pos, inv, id, tris: x.tris, limbs: {}, chains: [], wpn: id('wpn'), shd: id('shd'), bell: id('bell'), clap: id('clap') }
  for (const s of ['L', 'R']) {
    model.limbs['arm' + s] = limb(pos, id('uarm' + s), id('farm' + s), id('hand' + s), new V(s === 'L' ? 0.4 : -0.4, -0.3, -1))
    if (id('uarm2' + s) >= 0) { model.four = true; model.limbs['arm2' + s] = limb(pos, id('uarm2' + s), id('farm2' + s), id('hand2' + s), new V(s === 'L' ? 0.4 : -0.4, -0.3, -1)) }
    model.limbs['leg' + s] = limb(pos, id('thigh' + s), id('shin' + s), id('foot' + s), new V(0, 0, 1))
    const h = pos[id('hand' + s)], f = pos[id('farm' + s)]; model['grip' + s] = basis(vec(x['grip' + s]), vec(x['palm' + s]).sub(f), new Q()).invert(); model['palm' + s] = vec(x['palm' + s]).sub(h); model['fdir' + s] = vec(x['palm' + s]).sub(f).normalize()
  }
  const roots = {}; names.forEach((n, i) => { const k = /^(\w+)_(\d)$/.exec(n); if (k) (roots[k[1]] ||= [])[+k[2]] = i })
  for (const k in roots) { const b = roots[k], last = pos[b[b.length - 1]], prev = b.length > 1 ? pos[b[b.length - 2]] : pos[parent[b[0]]]; const end = last.clone().add(last.clone().sub(prev).multiplyScalar(0.85)); model.chains.push({ name: k, trunk: /^(hips|spine|chest)$/.test(names[parent[b[0]]]), b, anchor: parent[b[0]], pts: [...b.map((i) => pos[i]), end], len: b.map((i, j) => (j + 1 < b.length ? pos[b[j + 1]] : end).distanceTo(pos[i])) }) }
  return model
}
const X = new V(), Y = new V(), Z = new V(), M = new THREE.Matrix4()
/** 主軸 a、次軸 b 靠近的正交座標 → 四元數 */
function basis(a, b, out) { Y.copy(a).normalize(); X.copy(b).addScaledVector(Y, -b.dot(Y)); if (X.lengthSq() < 1e-6) X.set(Y.y, -Y.x, 0.01); X.normalize(); Z.crossVectors(X, Y); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z)) }
function limb(pos, a, b, c, pole) {
  const A = pos[a], B = pos[b], C = pos[c], n = pole.clone()
  return { a, b, c, la: A.distanceTo(B), lb: B.distanceTo(C), qa: basis(B.clone().sub(A), n, new Q()).invert(), qb: basis(C.clone().sub(B), n, new Q()).invert() }
}

export function makeActor(model, mat) {
  const bones = model.names.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(model.off[i]); return b }); model.parent.forEach((p, i) => p >= 0 && bones[p].add(bones[i]))
  const mesh = new THREE.SkinnedMesh(model.geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.boundingSphere = model.geo.boundingSphere
  const root = new THREE.Group(); root.add(mesh); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones, model.inv), new THREE.Matrix4())
  return { model, root, mesh, mat, u: mat.userData.u, bones, wq: bones.map(() => new Q()), wp: bones.map(() => new V()), chains: model.chains.map((c) => ({ p: c.pts.map(() => new V()), o: c.pts.map(() => new V()), fresh: true })) }
}

// 姿勢欄位（都是人類尺寸的公尺與弧度）
export const F = { h: 0, hr: 3, s: 6, c: 9, hd: 12, R: 15, L: 18, w: 21, g: 24, fR: 26, fL: 30, sp: 34, r: 35, ry: 38, b: 39, wl: 41, ws: 42, R2: 43, L2: 46, wL: 49, wR2: 52, wL2: 55 }
export const FN = { h: 3, hr: 3, s: 3, c: 3, hd: 3, R: 3, L: 3, w: 3, g: 2, fR: 4, fL: 4, sp: 1, r: 3, ry: 1, b: 2, wl: 1, ws: 1, R2: 3, L2: 3, wL: 3, wR2: 3, wL2: 3 }
export const PN = 58

const E = new THREE.Euler(), q1 = new Q(), q2 = new Q(), q3 = new Q(), rootQ = new Q(), yawQ = new Q(), v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), piv = new V(), rootP = new V(), wd = new V()
const eul = (p, o, out, k = 1) => out.setFromEuler(E.set(p[o] * k, p[o + 1] * k, p[o + 2] * k, 'YXZ'))
function fk(A, i, q) { const m = A.model, p = m.parent[i]; A.wp[i].copy(m.off[i]).applyQuaternion(A.wq[p]).add(A.wp[p]); A.wq[i].copy(A.wq[p]); if (q) A.wq[i].multiply(q) }
function toRoot(v) { return v.sub(piv).applyQuaternion(rootQ).add(piv).add(rootP) }
function solve(A, L, target, pole) {
  const S = A.wp[L.a], d = v3.copy(target).sub(S); let len = d.length(); const mx = (L.la + L.lb) * 0.995; if (len > mx) { target.copy(S).addScaledVector(d, mx / len); d.multiplyScalar(mx / len); len = mx }
  if (len < Math.abs(L.la - L.lb) + 0.03) len = Math.abs(L.la - L.lb) + 0.03
  d.normalize(); const c = (L.la * L.la + len * len - L.lb * L.lb) / (2 * L.la * len), s = Math.sqrt(Math.max(0, 1 - c * c)); v4.copy(pole).addScaledVector(d, -pole.dot(d)).normalize()
  const el = v5.copy(S).addScaledVector(d, c * L.la).addScaledVector(v4, s * L.la)
  A.wq[L.a].copy(basis(v1.subVectors(el, S), v4, q1)).multiply(L.qa); A.wp[L.b].copy(el); A.wq[L.b].copy(basis(v2.subVectors(target, el), v4, q1)).multiply(L.qb); A.wp[L.c].copy(target)
}
const pole = new V(), tgt = new V(), tgL = new V()

/** 依姿勢 p 算出每根骨頭（人物座標），寫回骨架。 */
export function applyPose(A, p) {
  const m = A.model, id = A.ids ||= Object.fromEntries(m.names.map((n, i) => [n, i])), wq = A.wq, wp = A.wp
  eul(p, F.r, rootQ); piv.set(0, m.pos[0].y + p[F.h + 1], 0); rootP.set(0, p[F.ry], 0)
  toRoot(wp[0].copy(m.pos[0]).add(v1.set(p[F.h], p[F.h + 1], p[F.h + 2]))); wq[0].copy(rootQ).multiply(eul(p, F.hr, q1))
  fk(A, id.spine, eul(p, F.s, q1)); fk(A, id.chest, eul(p, F.c, q1)); fk(A, id.neck, eul(p, F.hd, q1, 0.45)); fk(A, id.head, eul(p, F.hd, q1, 0.55))
  if (m.bell >= 0) { fk(A, m.bell, q1.setFromEuler(E.set(p[F.b], 0, p[F.b + 1]))); fk(A, m.clap, q1.setFromEuler(E.set(A.clapX || 0, 0, A.clapZ || 0))) }
  const ch = id.chest, sp = p[F.sp]
  const place = (o, t) => { t.set(p[o], p[o + 1], p[o + 2]); if (sp > 0) v2.copy(t); t.applyQuaternion(wq[ch]).add(wp[ch]); if (sp > 0) t.lerp(toRoot(v2), sp); return t }
  // 手臂：先右手與武器，再左手（可握同一把）
  place(F.R, tgt); wd.set(p[F.w], p[F.w + 1], p[F.w + 2]).normalize(); if (p[F.ws] > 0) { v2.copy(wd).applyQuaternion(rootQ); wd.applyQuaternion(wq[ch]).lerp(v2, p[F.ws]).normalize() } else wd.applyQuaternion(sp > 0.5 ? rootQ : wq[ch])
  arm('R', tgt); const hR = id.handR, dir = v1.copy(m.fdirR).applyQuaternion(wq[id.farmR]); if (p[F.wl] < 0.99) { wq[hR].copy(basis(wd, dir, q1)).multiply(m.gripR); if (p[F.wl] > 0) wq[hR].slerp(wq[id.farmR], p[F.wl]) } else wq[hR].copy(wq[id.farmR])
  place(F.L, tgL); if (p[F.g] > 0) { v2.copy(m.palmR).applyQuaternion(wq[hR]).add(wp[hR]).addScaledVector(wd, p[F.g + 1]); v2.addScaledVector(v1.copy(v2).sub(wp[id.uarmL]).normalize(), -0.08 * (m.wpnBig || 1)); tgL.lerp(v2, p[F.g]) }
  arm('L', tgL); wq[id.handL].copy(wq[id.farmL]); if (p[F.g] > 0) { q2.copy(basis(wd, v1.copy(m.fdirL).applyQuaternion(wq[id.farmL]), q1)).multiply(m.gripL); wq[id.handL].slerp(q2, p[F.g]) }
  if (m.four) { // 抄經王：左手也有筆，另外還有一對手
    hand('L', 'handL', 'farmL', F.wL)
    for (const s of ['R', 'L']) { place(F[s + '2'], tgt); const L = m.limbs['arm2' + s], sx = s === 'L' ? 1 : -1; fk(A, L.a); pole.set(sx * 0.9, -0.55, -0.4).applyQuaternion(wq[ch]); solve(A, L, tgt, pole); hand(s, 'hand2' + s, 'farm2' + s, F['w' + s + '2']) }
  }
  if (m.wpn >= 0) fk(A, m.wpn); if (m.shd >= 0) fk(A, m.shd, A.shieldQ)
  // 腿
  yawQ.setFromAxisAngle(v1.set(0, 1, 0), p[F.hr + 1] * 0.5)
  for (const s of ['R', 'L']) {
    const o = F['f' + s], L = m.limbs['leg' + s], sx = s === 'L' ? 1 : -1; fk(A, L.a); tgt.copy(m.pos[L.c]).add(v1.set(p[o], p[o + 1], p[o + 2])); toRoot(tgt)
    pole.set(sx * (A.kneeOut ?? 0.22), A.kneeUp || 0, 1).applyQuaternion(yawQ).applyQuaternion(rootQ); solve(A, L, tgt, pole)
    const f = L.c, t = id['toe' + s]; wq[f].copy(rootQ).multiply(yawQ).multiply(q1.setFromEuler(E.set(p[o + 3], sx * 0.12, 0))); fk(A, t); if (p[o + 3] > 0) wq[t].copy(rootQ).multiply(yawQ)
  }
  function hand(s, h, f, o) { wd.set(p[o], p[o + 1], p[o + 2]); if (wd.lengthSq() < 0.01) { wq[id[h]].copy(wq[id[f]]); return } wd.normalize().applyQuaternion(wq[ch]); wq[id[h]].copy(basis(wd, v1.copy(m['fdir' + s]).applyQuaternion(wq[id[f]]), q1)).multiply(m['grip' + s]) }
  function arm(s, t) {
    const L = m.limbs['arm' + s], c = id['clav' + s], sx = s === 'L' ? 1 : -1; fk(A, c); const up = v1.copy(t).sub(wp[c]).applyQuaternion(q1.copy(wq[ch]).invert()); const lift = THREE.MathUtils.clamp(up.y * 0.75, -0.1, 0.42), fw = THREE.MathUtils.clamp(up.z * 0.45, -0.25, 0.3)
    wq[c].multiply(q1.setFromEuler(E.set(0, -sx * fw, sx * lift))); fk(A, L.a); wq[L.a].copy(wq[c]); pole.set(sx * (A.elbowOut ?? 0.75), -0.75, -0.45).applyQuaternion(wq[ch]); solve(A, L, t, pole)
  }
}
/** 寫回骨頭（布料骨鏈先算好） */
export function commit(A) {
  const m = A.model
  for (let i = 0; i < A.bones.length; i++) { const p = m.parent[i], b = A.bones[i]; if (p < 0) { b.quaternion.copy(A.wq[i]); b.position.copy(A.wp[i]) } else b.quaternion.copy(q1.copy(A.wq[p]).invert()).multiply(A.wq[i]) }
}
const w1 = new V(), w2 = new V(), w3 = new V(), aq = new Q(), iq = new Q()
/** 布料：世界座標的繩段，有慣性、風、不穿腿的下限。 */
export function cloth(A, dt, wind, t) {
  const m = A.model, r = A.root, s = r.scale.x; iq.copy(r.quaternion).invert(); const h = Math.min(dt, 0.05), fl = r.position.y > -0.3 ? 0.04 : -9
  m.chains.forEach((c, k) => {
    const S = A.chains[k], aP = A.wp[c.anchor], aQ = A.wq[c.anchor], front = c.pts[0].z > m.pos[0].z + 0.02
    const rest = (i, o) => o.copy(c.pts[i]).sub(m.pos[c.anchor]).applyQuaternion(aQ).add(aP).multiplyScalar(s).applyQuaternion(r.quaternion).add(r.position)
    rest(0, w1); if (S.fresh || w1.distanceToSquared(S.p[0]) > 9 * s * s) { S.fresh = false; S.p.forEach((q, i) => { rest(i, q); S.o[i].copy(q) }) }
    S.p[0].copy(w1); S.o[0].copy(w1); const n = h > 0 ? Math.max(1, Math.round(h * 90)) : 0, d = h / (n || 1), damp = Math.exp(-3.4 * d)
    const wx = Math.sin(t * 1.3 + k) * 0.5 + Math.sin(t * 2.9 + k * 2) * 0.3
    for (let q = 0; q < n; q++) for (let i = 1; i < S.p.length; i++) {
      const p = S.p[i], o = S.o[i]; w2.copy(p).sub(o).multiplyScalar(damp); o.copy(p); p.add(w2); p.y -= 9 * d * d * s; p.x += (wx * wind + (A.gust || 0)) * d * d * s; if (A.gust) p.z -= A.gust * 0.25 * d * d; rest(i, w3); p.lerp(w3, 1 - Math.exp(-(front ? 9 : 4.2) * d / (0.6 + i * 0.5)))
      const u = S.p[i - 1]; w2.copy(p).sub(u); const l = w2.length() || 1, L = c.len[i - 1] * s; p.copy(u).addScaledVector(w2, L / l); if (p.y < fl) p.y = fl
      // 不往身體裡穿：在人物座標裡限制前後
      w2.copy(p).sub(r.position).applyQuaternion(iq); const lim = c.pts[i].z * s; if (A.upright && c.trunk && (front ? w2.z < lim * 0.75 : w2.z > lim * 0.8)) { w2.z = front ? lim * 0.75 : lim * 0.8; p.copy(w2.applyQuaternion(r.quaternion)).add(r.position) }
    }
    for (let i = 0; i < c.b.length; i++) {
      const b = c.b[i]; w1.copy(S.p[i + 1]).sub(S.p[i]).applyQuaternion(iq).normalize(); w2.copy(c.pts[i + 1]).sub(c.pts[i]).normalize().applyQuaternion(aQ); aq.setFromUnitVectors(w2, w1); A.wq[b].copy(aq).multiply(aQ)
      const pa = m.parent[b]; A.wp[b].copy(m.off[b]).applyQuaternion(A.wq[pa]).add(A.wp[pa])
    }
  })
}
