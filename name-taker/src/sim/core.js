// 共用：亂數、幾何、傷害、放電、爆炸
import { KINDS, RULES, STEP, SHIELD_BACK, SHIELD_DASH } from './data.js'

export const hyp = (x, z) => Math.sqrt(x * x + z * z)
export const dist = (a, b) => hyp(a.x - b.x, a.z - b.z)
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
export const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
export function turn(cur, want, max) { return wrap(cur + clamp(wrap(want - cur), -max, max)) }

export function rnd(g) { // mulberry32
  g.rs = (g.rs + 0x6D2B79F5) | 0
  let t = Math.imul(g.rs ^ (g.rs >>> 15), 1 | g.rs)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const id = (g) => ++g.nid
export const emit = (g, type, x, z, more) => { g.events.push({ type, x, z, ...more }) }
export const has = (g, r) => g.player.relics.includes(r)
export const combo = (g, c) => g.player.combos.includes(c)
export const freeze = (g, s) => { g.freeze = Math.min(0.12, Math.max(g.freeze, s)) }

export function segDist(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, l = dx * dx + dz * dz
  const t = l < 1e-9 ? 0 : clamp(((px - x1) * dx + (pz - z1) * dz) / l, 0, 1)
  return hyp(px - x1 - dx * t, pz - z1 - dz * t)
}
export function segCross(a, b, c, d) { // 兩線段最近距離是否 <0.6（含相交）
  const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)
  if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true
  return Math.min(segDist(a.x, a.z, c.x, c.z, d.x, d.z), segDist(b.x, b.z, c.x, c.z, d.x, d.z),
    segDist(c.x, c.z, a.x, a.z, b.x, b.z), segDist(d.x, d.z, a.x, a.z, b.x, b.z)) < 0.6
}
export function inPoly(x, z, pts) {
  let c = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j]
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c
  }
  return c
}
export function confine(g, o, r = 0.5) {
  const A = g.arena
  o.x = clamp(o.x, -A.hw + r, A.hw - r); o.z = clamp(o.z, -A.hh + r, A.hh - r)
  for (const p of A.pillars) {
    const dx = o.x - p.x, dz = o.z - p.z, d = hyp(dx, dz), m = p.r + r
    if (d < m) { if (d < 1e-6) o.x = p.x + m; else { o.x = p.x + (dx / d) * m; o.z = p.z + (dz / d) * m } }
  }
}
export const inWarn = (w, x, z, r = 0) => {
  const dx = x - w.x, dz = z - w.z, d = hyp(dx, dz)
  if (w.shape === 'circle') return d <= w.r + r
  if (w.shape === 'cone') return d <= w.r + r && (d < r + 0.6 || Math.abs(wrap(Math.atan2(dx, dz) - w.a)) <= w.arc / 2)
  return segDist(x, z, w.x, w.z, w.x + Math.sin(w.a) * w.len, w.z + Math.cos(w.a) * w.len) <= w.w / 2 + r
}

export function addWarn(g, w) {
  const o = { id: id(g), shape: 'circle', x: 0, z: 0, a: 0, r: 0, arc: 0, len: 0, w: 0, t: 0, dur: 0.6, owner: 0, ...w }
  g.warns.push(o); return o
}
export const dropWarns = (g, owner) => { for (const w of g.warns) if (w.owner === owner) w.gone = true }

export const fighting = (g) => g.phase === 'wave' || g.phase === 'relic' || g.phase === 'boss' || g.phase === 'finale'

export function hurtPlayer(g, dmg, by, x, z) {
  const p = g.player
  if (p.inv > 0 || !fighting(g)) return false
  if (g.phase === 'finale') dmg = Math.min(dmg * 0.3, Math.max(0, p.hp - 1))
  dmg = Math.round(dmg)
  p.hp = Math.max(0, p.hp - dmg); p.inv = RULES.hurtInv; p.hurtT = 0.25
  const d = hyp(p.x - x, p.z - z) || 1
  p.kx = ((p.x - x) / d) * 5; p.kz = ((p.z - z) / d) * 5
  emit(g, 'hurt', p.x, p.z, { dmg, hp: p.hp }); freeze(g, 0.06)
  if (p.hp <= 0) {
    g.phase = 'dead'; g.phaseT = 0; g.phaseDur = 3; p.act = 'dead'; p.actT = 0; p.actDur = 1.4; g.deadBy = by
    p.vx = p.vz = 0
    emit(g, 'dead', p.x, p.z, { by })
  }
  return true
}

const BLOCKED = { bolt: 1, thrall: 1, rod: 1 }
const DOT = { rain: 1, burn: 1, wall: 1, web: 1, thrall: 1 }
/** 回傳造成的傷害；-1＝被擋。o: {source,sx,sz,push,power} */
export function damage(g, e, dmg, o) {
  if (e.dead || e.act === 'kneel') return 0
  const sx = o.sx ?? g.player.x, sz = o.sz ?? g.player.z, src = o.source
  let dx = e.x - sx, dz = e.z - sz; const d = hyp(dx, dz) || 1; dx /= d; dz /= d
  if (e.kind === 'bellking' && e.dome > 0) {
    if (src === 'dash' || src === 'toll') {
      e.dome = 0; e.stun = 3.6; e.act = 'stun'; e.actT = 0; e.actDur = 3.6; dropWarns(g, e.id)
      emit(g, 'domeBreak', e.x, e.z); freeze(g, 0.12)
    } else { if (!(e.blockT > 0)) { emit(g, 'block', e.x, e.z, { id: e.id }); e.blockT = 0.25 } return -1 }
  }
  if (e.shieldUp) {
    if (src === 'dash' || src === 'toll') {
      e.shieldUp = false; e.downT = SHIELD_BACK; e.stun = 1.5; e.act = 'stun'; e.actT = 0; e.actDur = 1.5; dropWarns(g, e.id)
      emit(g, 'shieldBreak', e.x, e.z, { id: e.id }); freeze(g, 0.06); if (src === 'dash') return 0
    } else if (BLOCKED[src] && Math.abs(wrap(Math.atan2(-dx, -dz) - e.a)) <= (70 * Math.PI) / 180) {
      if (!(e.blockT > 0)) { emit(g, 'block', e.x, e.z, { id: e.id }); e.blockT = 0.2 }
      return -1
    }
  }
  const crit = e.stun > 0 && !DOT[src] && !(o.noCrit)
  if (crit) dmg *= 1.5
  if (e.kind === 'shield' && (src === 'dash' || src === 'inferno')) dmg *= SHIELD_DASH
  dmg = Math.round(dmg)
  e.hp -= dmg; e.flash = 1
  emit(g, 'hit', e.x, e.z, { id: e.id, kind: e.kind, dmg, source: src, crit })
  const K = KINDS[e.kind], push = (o.push ?? (DOT[src] ? 0 : 3)) * K.power * (e.elite ? 0.4 : 1)
  e.kx += dx * push; e.kz += dz * push
  if (e.hp <= 0) {
    if (e.kind === 'bellking') { e.hp = 0; e.fall = true; return dmg }
    kill(g, e, dx, dz, o.power ?? 1, src)
  } else if (!DOT[src] && K.power >= 0.9 && !e.elite && e.act !== 'attack' && e.act !== 'stun') {
    e.act = 'hurt'; e.actT = 0; e.actDur = 0.25; dropWarns(g, e.id)
  }
  return dmg
}
export function kill(g, e, dx, dz, power, source) {
  if (e.dead) return
  e.dead = true; dropWarns(g, e.id)
  g.corpses.push({ id: e.id, kind: e.kind, x: e.x, z: e.z, a: e.a, t: 0, dur: e.kind === 'bellking' ? 9 : 6, power, dx, dz, scale: e.scale, elite: e.elite })
  g.kills++; g.combo++; g.comboT = 2.5
  emit(g, 'die', e.x, e.z, { id: e.id, kind: e.kind, elite: e.elite, dx, dz, power, source })
  if (e.elite) { freeze(g, 0.1); if (e.loot) g.lootAt = { x: e.x, z: e.z } }
}
export function multi(g, n, source, x, z) { if (n >= 4) { emit(g, 'multi', x, z, { n, source }); freeze(g, 0.05) } }

export function areaHit(g, x, z, r, dmg, o) {
  let n = 0
  for (const e of g.enemies) if (!e.dead && dist(e, { x, z }) <= r + e.r) { if (damage(g, e, dmg, { sx: x, sz: z, ...o }) > 0) n++ }
  return n
}
export const alive = (e) => !e.dead && e.act !== 'kneel'
export { STEP }
