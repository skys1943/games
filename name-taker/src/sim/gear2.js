// 第二批裝備：鐘舌、蒙喪布、圈赦筆、眉批、穿喉釘、缺月刃、火種袋、同命線，以及它們的共鳴
import { SKILLS, STEP } from './data.js'
import { isBoss, hyp, dist, angTo, emit, id, has, combo, freeze, segDist, inPoly, damage, multi, areaHit, alive, dropWarns, inPit, hitProps } from './core.js'
import { addRain } from './player.js'
import { FIRE, cutLinks } from './tomb2.js'
import { chill } from './gear.js'

export const GEAR2 = {
  tongue: { stay: 6, n: 3, r: 5, hit: 1, gap: 0.7, zap: 24, arcs: 10 },
  pall: { dur: 4, r: 4, push: 15, stun: 0.6 },
  loop: { near: 2, min: 6, area: 4, mul: 2, burn: 4, walls: 8 },
  margin: { step: 0.7, arm: 0.25, ring: 8, ringR: 1.5 },
  nail: { dur: 1.5, reach: 9, r: 2.6, dmg: 44 },
  moon: { w: 3.5, len: 8, dur: 0.5, dmg: 22, max: 6 },
  coal: { dur: 9, max: 12, r: 2, burn: 2, near: 0.95, v: 2.8, seek: 6 },
  bind: { r: 6, mul: 3, boss: 1 },
}
const push = (list, o, max) => { list.push(o); while (list.length > max) list.shift(); return o }
/** 牆（火牆）太多就先收掉最舊的 */
const addWall = (g, x1, z1, x2, z2, dur = 4) => push(g.walls, { id: id(g), x1, z1, x2, z2, t: 0, dur, charged: 0 }, 14)

// ── 鐘舌：鐘留在原地，任何招打到就再響 ──
export function keepBell(b) { const T = GEAR2.tongue, S = SKILLS.toll; b.stay = true; b.left = T.n; b.next = S.delay + S.gap * 3; b.dur = S.delay + S.gap * 2 + T.stay }
const ready = (b) => b.stay && b.left > 0 && b.n >= 3
/** 鏈雷可以瞄的鐘；接著往下跳要有雷鐘 */
export const tollNodes = (g) => g.bells.filter(ready).map((b) => ({ id: b.id, x: b.x, z: b.z, r: GEAR2.tongue.hit, prop: true, toll: true, dead: false }))
export function ringAgain(g, s, source) {
  const T = GEAR2.tongue; if (source === 'toll') return
  for (const b of g.bells) {
    if (!ready(b) || b.t < b.next || (s.r != null ? hyp(b.x - s.x, b.z - s.z) - s.r : segDist(b.x, b.z, s.x0, s.z0, s.x1, s.z1) - (s.w || 0)) > T.hit) continue
    b.left--; b.next = b.t + T.gap; if (!b.left) b.dur = b.t + 0.3
    emit(g, 'bellAgain', b.x, b.z, { id: b.id }); freeze(g, 0.05)
    g.rings.push({ id: id(g), x: b.x, z: b.z, r: 0.3, rMax: T.r, w: 0.8, v: T.r / 0.25, hostile: false, hit: new Set(), n: 4, c: 0 })
    hitProps(g, { x: b.x, z: b.z, r: T.r }, 'toll', SKILLS.toll.dmg)
    if (!combo(g, 'rod+tongue')) continue
    const near = g.enemies.filter((e) => alive(e) && dist(e, b) <= T.r + e.r).sort((p, q) => dist(p, b) - dist(q, b)).slice(0, T.arcs); let n = 0 // 雷鐘
    for (const e of near) { emit(g, 'bolt', b.x, b.z, { pts: [{ x: b.x, z: b.z, y: 1.8 }, { x: e.x, z: e.z, y: 1 }], source: 'rod' }); if (damage(g, e, T.zap, { source: 'rod', sx: b.x, sz: b.z, power: 1.4 }) > 0) n++ }
    multi(g, n, 'rod', b.x, b.z)
  }
}

// ── 蒙喪布：替你擋下一次，震開身邊的人 ──
export function breakPall(g) {
  const p = g.player, P = GEAR2.pall; p.pall = 0; p.inv = Math.max(p.inv, 0.6); emit(g, 'pallBreak', p.x, p.z, { r: P.r }); freeze(g, 0.08)
  for (const s of g.shots) if (dist(s, p) < P.r) s.gone = true
  for (const e of g.enemies) {
    if (!alive(e) || isBoss(e) || dist(e, p) > P.r + e.r) continue
    const a = angTo(p, e), k = P.push * (e.elite ? 0.4 : 1); halt(g, e); e.kx = Math.sin(a) * k; e.kz = Math.cos(a) * k; e.stun = Math.max(e.stun, P.stun); e.act = 'stun'; e.actT = 0; e.actDur = e.stun
  }
}
function halt(g, e) { e.leap = null; e.y = 0; e.move = null; dropWarns(g, e.id) }

// ── 圈赦筆：字路首尾相接，圈裡一起炸 ──
/** 封口了就回傳 true（字照樣炸，傷害加倍） */
export function closeLoop(g, w) {
  const L = GEAR2.loop, p = g.player, P = w.pts
  if (!has(g, 'loop') || P.length < L.min || dist(P[0], p) > L.near) return false
  let s = 0, x = 0, z = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; s += a.x * b.z - b.x * a.z; x += a.x / P.length; z += a.z / P.length }); if (Math.abs(s) / 2 < L.area) return false
  const S = SKILLS.edict, dmg = S.dmg * S.each * L.mul; let n = 0, r = 0; for (const a of P) r += hyp(a.x - x, a.z - z) / P.length
  w.mul = L.mul; emit(g, 'loopBoom', x, z, { pts: P.map((a) => ({ x: a.x, z: a.z })) }); freeze(g, 0.1)
  for (const e of g.enemies) if (alive(e) && inPoly(e.x, e.z, P)) { w.hit.set(e.id, S.each); if (damage(g, e, dmg, { source: 'loop', sx: x, sz: z, push: 4, power: 3 }) > 0) n++ }
  hitProps(g, { x, z, r: r * 0.8 }, 'loop', dmg); multi(g, n, 'loop', x, z)
  if (combo(g, 'boots+loop')) { // 火牢：圈上燒牆，圈裡也燒
    const k = Math.max(1, Math.ceil(P.length / L.walls)), Q = P.filter((_, i) => i % k === 0)
    Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length]; addWall(g, a.x, a.z, b.x, b.z, L.burn) }); addRain(g, x, z, Math.min(4.5, Math.max(1.5, r)), L.burn, false, true)
  }
  return true
}

// ── 眉批：字被踩到就炸 ──
export const stepped = (g, k) => { const M = GEAR2.margin; if (k.t < M.arm) return false; for (const e of g.enemies) if (alive(e) && e.act !== 'spawn' && dist(e, k) < M.step + e.r) return true; return false }
/** 假款：假人腳下一圈字，假人消失時一起炸 */
export function decoyScript(g, o) {
  if (!combo(g, 'decoy+margin')) return
  const M = GEAR2.margin, w = o.w = { n: M.ring, hit: new Map(), pts: [] }
  for (let i = 0; i < M.ring; i++) { const a = (i / M.ring) * 6.283185, x = o.x + Math.sin(a) * M.ringR, z = o.z + Math.cos(a) * M.ringR; g.glyphs.push({ id: id(g), x, z, t: 0, n: i + 1, boomT: null, w }); emit(g, 'glyph', x, z, { n: i + 1, hostile: false }) }
}
export function decoyScriptEnd(g, o) { if (o.w) for (const k of g.glyphs) if (k.w === o.w && k.boomT == null) k.boomT = (k.n - 1) * SKILLS.edict.gap }

// ── 穿喉釘 ──
export function nail(g, e) {
  if (!has(g, 'nail') || !alive(e)) return
  const s = GEAR2.nail.dur * (e.elite ? 0.6 : 1); if (!(e.nail > 0)) { e.nailX = e.x; e.nailZ = e.z } e.nail = s
  if (!isBoss(e) && e.act !== 'spawn' && e.act !== 'stun') { halt(g, e); e.act = 'hurt'; e.actT = 0; e.actDur = 0.35 }
  emit(g, 'nail', e.x, e.z, { id: e.id }); if (combo(g, 'frost+nail')) chill(g, e, !e.elite && !isBoss(e)) // 冰釘
}
/** 下一發雷打中釘子，釘子炸開，波及身邊的人 */
export function burstNail(g, e) { const N = GEAR2.nail; emit(g, 'nail', e.x, e.z, { id: e.id }); areaHit(g, e.x, e.z, N.r, N.dmg, { source: 'bolt' }) }
function stepNails(g) {
  for (const e of g.enemies) if (e.nail > 0) { e.nail = Math.max(0, e.nail - STEP); if (!isBoss(e)) { e.x = e.nailX; e.z = e.nailZ; e.kx = e.kz = 0 } }
}

// ── 缺月刃 ──
export function throwMoon(g, x, z, a, max = GEAR2.moon.max) {
  const M = GEAR2.moon, m = push(g.moons, { id: id(g), x, z, px: x, pz: z, a, w: M.w, t: 0, dur: M.dur, hit: new Set(), n: 0, wall: combo(g, 'boots+moon') ? addWall(g, x, z, x, z) : null }, max)
  emit(g, 'moon', x, z, { a }); return m
}
function stepMoons(g) {
  const M = GEAR2.moon, A = g.arena
  for (const m of g.moons) {
    const s = Math.sin(m.a), c = Math.cos(m.a), d = (M.len / M.dur) * STEP, hx = (c * m.w) / 2, hz = (-s * m.w) / 2
    m.t += STEP; m.px = m.x; m.pz = m.z; m.x += s * d; m.z += c * d; if (m.wall) { m.wall.x2 = m.x; m.wall.z2 = m.z }
    for (const e of g.enemies) {
      if (!alive(e) || m.hit.has(e.id)) continue
      const dx = e.x - m.x, dz = e.z - m.z, f = dx * s + dz * c; if (f < -d - e.r - 0.2 || f > e.r + 0.3 || Math.abs(dx * c - dz * s) > m.w / 2 + e.r * 0.5) continue
      m.hit.add(e.id); if (damage(g, e, M.dmg * (m.mul ?? 1), { source: 'moon', sx: e.x - s, sz: e.z - c, push: 6, power: 2 }) > 0) m.n++
    }
    if (g.links.length) cutLinks(g, m.px, m.pz, m.x, m.z)
    hitProps(g, { x0: m.x - hx, z0: m.z - hz, x1: m.x + hx, z1: m.z + hz, w: 0.3 }, 'moon', M.dmg)
    if (m.t >= m.dur - 1e-6 || Math.abs(m.x) > A.hw || Math.abs(m.z) > A.hh) { m.gone = true; multi(g, m.n, 'moon', m.x, m.z) }
  }
  if (g.moons.length) g.moons = g.moons.filter((m) => !m.gone)
}

// ── 火種袋 ──
const NO_COAL = { lamp: 1, kneel: 1, take: 1 }
export function dropCoal(g, e, source) {
  if (!has(g, 'coal') || NO_COAL[source] || !(FIRE[source] || source === 'volley' || e.burn > 0) || isBoss(e) || inPit(g, e.x, e.z)) return
  push(g.coals, { id: id(g), x: e.x, z: e.z, px: e.x, pz: e.z, t: 0, dur: GEAR2.coal.dur }, GEAR2.coal.max)
}
function stepCoals(g) {
  const C = GEAR2.coal, p = g.player, float = combo(g, 'coal+orb')
  for (const o of g.coals) {
    o.t += STEP; o.px = o.x; o.pz = o.z; if (o.t < 0.3) continue
    let lit = segDist(o.x, o.z, p.px, p.pz, p.x, p.z) < C.near
    if (float && !lit) { // 燐火
      let b = null, bd = C.seek; for (const e of g.enemies) if (alive(e)) { const d = dist(e, o); if (d < bd) { bd = d; b = e } }
      if (b) { const a = angTo(o, b); o.x += Math.sin(a) * C.v * STEP; o.z += Math.cos(a) * C.v * STEP; lit = bd < b.r + 0.5 }
    }
    if (lit) { o.t = o.dur; emit(g, 'coal', o.x, o.z); addRain(g, o.x, o.z, C.r, C.burn, false, true) }
  }
  if (g.coals.length) g.coals = g.coals.filter((o) => o.t < o.dur)
}

// ── 同命線 ──
function stepBinds(g) {
  if (!has(g, 'bind')) return
  const B = GEAR2.bind
  for (const b of g.binds) {
    const t = b.th, e = b.e, hp = Math.max(0, t.hp), lost = b.hp - hp; b.hp = hp
    if (lost > 0 && alive(e)) { emit(g, 'bindHurt', e.x, e.z, { id: e.id }); damage(g, e, lost * B.mul, { source: 'bind', sx: t.x, sz: t.z, push: 1, power: 1.4 }) }
    b.x1 = t.x; b.z1 = t.z; b.x2 = e.x; b.z2 = e.z; b.gone = t.dead || !alive(e) || dist(t, e) > B.r + 4 || !g.enemies.includes(e)
  }
  if (g.binds.length) g.binds = g.binds.filter((b) => !b.gone)
  for (const t of g.thralls) {
    if (t.dead || t.hp <= 0 || t.act === 'spawn' || g.binds.some((b) => b.th === t)) continue
    let e = null, bd = 1e9; for (const o of g.enemies) if (alive(o)) { const d = dist(o, t); if (d > B.r || (isBoss(o) && g.binds.filter((b) => b.e === o).length >= B.boss)) continue; const k = d + (g.binds.some((b) => b.e === o) ? 20 : 0); if (k < bd) { bd = k; e = o } } // 先綁還沒被綁的；頭目身上最多兩條
    if (e) g.binds.push({ id: id(g), th: t, e, hp: t.hp, x1: t.x, z1: t.z, x2: e.x, z2: e.z })
  }
}
/** 同葬：亡僕爆炸，綁著的人原地也炸 */
export function buryBoth(g, t) { if (!combo(g, 'bind+mask')) return null; const b = g.binds.find((q) => q.th === t); return b && alive(b.e) ? { x: b.e.x, z: b.e.z } : null }

export function stepGear2(g) {
  const p = g.player; if (p.pall > 0) p.pall = Math.max(0, p.pall - STEP)
  stepNails(g); if (g.moons.length) stepMoons(g); if (g.coals.length) stepCoals(g); stepBinds(g)
}
