// 共用：亂數、幾何、傷害、放電、爆炸
import { KINDS, RULES, STEP, SHIELD_BACK, SHIELD_DASH, MOVES, isBoss } from './data.js'
import { FIRE, burnInks, touchShelf, wet, conduct, linkOf, LOS } from './tomb2.js'
import { hit3, mirrorCast, popShades, stealBack, steerTiles, nearSolid } from './tomb3.js'
import { ringAgain, breakPall, dropCoal } from './gear2.js'
import { rise, spite } from './boons.js'
import { sworn } from '../oath.js'
import { markGrave } from './oath.js'
import { shareHit } from './gear4.js'
import { dodged, guarded, popSigil, feed } from './gear3.js'
import { CORE, coreKill, streakOf } from './cores.js'
import { SLASH, shielded, dropPlate } from './torn.js'
import { markBones, coffinGift } from './omen.js'
export { isBoss, LOS }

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
/** 出招：送事件並記下來（抄經王會看最近十秒） */
export function cast(g, skill, more) { const p = g.player; emit(g, 'cast', p.x, p.z, { skill, ...more }); p.log.push({ t: g.t, skill }); if (p.log.length > 60) p.log.shift(); if (g.mirror) mirrorCast(g, skill, more) }
/** 這招現在不能用：被除名、被偷走、整格被撕走 */
export const isSealed = (p, k) => (!!p.sealed && p.sealed.skill === k) || (!!p.stolen && p.stolen.skill === k) || (!!p.robbed && p.robbed.slot === k)
/** 帶著菁英的名時，改不到新打法的裝備睡著（TORN 的 mute），連它的共鳴一起 */
const asleep = (p, c) => p.mute.some((r) => c.split('+').includes(r))
export const has = (g, r) => { const p = g.player; return p.relics.includes(r) && !(p.mute.length && p.mute.includes(r)) }
export const combo = (g, c) => { const p = g.player; return p.combos.includes(c) && !(p.mute.length && asleep(p, c)) }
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
/** 這個點在裂谷上嗎（m＞0 往內縮、m＜0 往外放） */
export const inPit = (g, x, z, m = 0) => { const P = g.arena.pits; if (P) for (const q of P) if (x > q.x0 + m && x < q.x1 - m && z > q.z0 + m && z < q.z1 - m) return true; return false }
/** 腳不著地：主角翻滾或斬行、敵人撲擊途中，或小怪正被打飛 */
export const airborne = (g, o) => o === g.player ? !!(o.roll || o.dash) : !!(o.leap && o.act === 'attack') || (!!o.kind && !o.elite && hyp(o.kx || 0, o.kz || 0) > 0.5)
/** 擋在牆、柱、機關、谷邊。落在谷上時推到最近的岸；airborne 的不推 */
export function confine(g, o, r = 0.5) {
  const A = g.arena
  if (g.tiles.length && !airborne(g, o) && inPit(g, o.x, o.z)) { const s = nearSolid(g, o, r); o.x = s.x; o.z = s.z } // 崩階的洞會相連，直接找最近的實地
  if (A.pits && A.pits.length && !airborne(g, o)) for (const q of A.pits) {
    if (o.x <= q.x0 - r || o.x >= q.x1 + r || o.z <= q.z0 - r || o.z >= q.z1 + r) continue
    const nx = o.x - clamp(o.x, q.x0, q.x1), nz = o.z - clamp(o.z, q.z0, q.z1), nd = hyp(nx, nz)
    if (nd > 1e-9) { if (nd < r) { o.x += (nx / nd) * (r - nd); o.z += (nz / nd) * (r - nd) } continue } // 腳在岸上：沿著谷邊滑，轉角不會勾住
    const up = o.z - (q.z0 - r), dn = q.z1 + r - o.z, lf = q.x0 > -A.hw + 0.1 ? o.x - (q.x0 - r) : 1e9, rt = q.x1 < A.hw - 0.1 ? q.x1 + r - o.x : 1e9
    const m = Math.min(up, dn, lf, rt)
    if (m === up) o.z = q.z0 - r; else if (m === dn) o.z = q.z1 + r; else if (m === lf) o.x = q.x0 - r; else o.x = q.x1 + r
  }
  o.x = clamp(o.x, -A.hw + r, A.hw - r); o.z = clamp(o.z, -A.hh + r, A.hh - r)
  for (const L of [A.pillars, A.props]) if (L) for (const p of L) {
    if (p.dead && p.kind !== 'lamp') continue
    const dx = o.x - p.x, dz = o.z - p.z, d = hyp(dx, dz), m = p.r + r
    if (d < m) { if (d < 1e-6) o.x = p.x + m; else { o.x = p.x + (dx / d) * m; o.z = p.z + (dz / d) * m } }
  }
}
/** 要走去 to，下一步該朝哪裡走：隔著裂谷就先走到橋頭，再過橋 */
export function steer(g, from, to, r = 0.5) {
  if (g.tiles.length) return steerTiles(g, from, to)
  let best = null, bd = 1e9
  for (const b of g.arena.bridges || []) {
    const above = from.z <= b.z0 - r + 1e-6, below = from.z >= b.z1 + r - 1e-6
    const cross = above ? to.z > b.z0 : below ? to.z < b.z1 : Math.abs(from.x - b.x) < b.w / 2 && !(from.z <= b.z0 && to.z <= b.z0) && !(from.z >= b.z1 && to.z >= b.z1)
    if (!cross) continue
    const d = above ? b.z0 - from.z : below ? from.z - b.z1 : -1; if (d >= bd) continue
    bd = d
    const slack = Math.max(0.1, b.w / 2 - r - 0.1), on = Math.abs(from.x - b.x) <= slack, x = clamp(from.x, b.x - slack * 0.5, b.x + slack * 0.5)
    if (!above && !below) best = to.z > b.z0 && to.z < b.z1 ? to : { x: b.x, z: to.z <= b.z0 ? b.z0 - r - 0.5 : b.z1 + r + 0.5 } // 人在橋上
    else if (on) best = { x: from.x, z: above ? b.z1 + r : b.z0 - r }
    else best = { x, z: above ? Math.min(from.z, b.z0 - r - 0.15) : Math.max(from.z, b.z1 + r + 0.15) }
  }
  return best || to
}
/** 掉進裂谷：算擊殺，沒有屍體 */
export function fall(g, e) {
  if (e.dead) return
  e.dead = true; dropWarns(g, e.id); g.kills++; g.combo++; g.comboT = 2.5; if (e.loot) stealBack(g, e)
  if (e.elite) dropPlate(g, e); emit(g, 'fall', e.x, e.z, { id: e.id, kind: e.kind })
}
/** 直接搬動敵人（火浪推、拖屍鉤、灰燼冠）用這個：被弄到谷邊站不住就掉下去，回傳 false＝掉了。菁英與頭目不會掉 */
export function shove(g, e, dx, dz) {
  e.x += dx; e.z += dz
  if (!e.elite && !isBoss(e) && inPit(g, e.x, e.z, 0.02 - e.r)) { fall(g, e); return false }
  confine(g, e, e.r); return true
}

// ── 機關（鐘、棺、燈）──
export const BELL = { r: 3.5, stun: 1.2, cd: 6 }
export const LIGHTNING = { bolt: 1, rod: 1, wallbolt: 1, web: 1, storm: 1, beam: 1, orb: 1, tree: 1, ward: 1, recoil: 1, burst: 1 } // 棺不怕雷
const TICKS = { rain: 1, wall: 1, burn: 1, web: 1, storm: 1, orb: 1, wave: 1, ember: 1, volley: 1, hound: 1, phalanx: 1 } // 本來就一跳一跳的傷害
/** 招式打到機關：形狀是圓 {x,z,r} 或線 {x0,z0,x1,z1,w}（w＝半寬，跟 SKILLS.dash.w 同義）。
 *  可以每一步都呼叫：同一來源 0.2 秒內只算一次（持續傷害照跳數算）。回傳打中幾個。 */
export function hitProps(g, s, source, dmg = 0) {
  if (g.inks.length && FIRE[source]) burnInks(g, s)
  if (g.shades.length) popShades(g, s)
  if (g.bells.length) ringAgain(g, s, source)
  const P = g.arena.props; if (!P || !P.length) return 0
  let n = 0
  for (const p of P) {
    if (p.dead || p.kind === 'lamp') continue
    if ((s.r != null ? hyp(p.x - s.x, p.z - s.z) - s.r : segDist(p.x, p.z, s.x0, s.z0, s.x1, s.z1) - (s.w || 0)) > p.r) continue
    if (p.kind === 'shelf') { if (touchShelf(g, p, s, source)) n++; continue }
    if (p.kind === 'bell') {
      if (p.cd > 0) continue
      p.cd = BELL.cd; p.t = 0; n++; emit(g, 'bellHit', p.x, p.z, { id: p.id })
      for (const e of g.enemies) if (alive(e) && !isBoss(e) && dist(e, p) <= BELL.r + e.r) { e.stun = Math.max(e.stun, BELL.stun); if (e.act !== 'stun') { e.act = 'stun'; e.actT = 0; e.actDur = e.stun; e.leap = null; dropWarns(g, e.id) } }
      continue
    }
    const k = p.lock || (p.lock = {}); if (!TICKS[source] && k[source] > g.t) continue
    k[source] = g.t + 0.2
    if (LIGHTNING[source]) { if (!(p.blockT > g.t)) { p.blockT = g.t + 0.25; emit(g, 'block', p.x, p.z, { id: p.id }) } continue }
    n++; p.hp -= Math.round(dmg); p.t = 0; emit(g, 'coffinHit', p.x, p.z, { id: p.id })
    if (p.hp <= 0) { p.hp = 0; p.dead = true; emit(g, 'coffinBreak', p.x, p.z, { id: p.id }); freeze(g, 0.06); if (g.omen) coffinGift(g, p) }
  }
  return n
}
/** 鏈雷可以當跳躍節點的機關（鐘；冷卻中也能導電）。物件有 prop:true，打中請呼叫 hitProps，不要 damage() */
export const boltProps = (g) => [...(g.arena.props || []).filter((p) => p.kind === 'bell' && !p.dead), ...g.shades.filter((s) => !s.dead)]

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

export const fighting = (g) => g.phase === 'wave' || g.phase === 'relic' || g.phase === 'door' || g.phase === 'boss' || g.phase === 'finale'

/** dot：一跳一跳的傷害，不擊退、不給受傷無敵 */
export function hurtPlayer(g, dmg, by, x, z, dot) {
  const p = g.player
  if (p.inv > 0 && fighting(g)) dodged(g, dot)
  if (p.inv > 0 || !fighting(g)) return false
  if (shielded(g, x, z)) return false // 頂盾正面
  if (p.pall > 0) { breakPall(g); return false } // 蒙喪布擋下
  if (guarded(g)) return false // 灰燼殼、雷甲擋下
  if (g.phase === 'finale' && !sworn(g, 'tide')) dmg = Math.min(dmg * 0.3, Math.max(0, p.hp - 1))
  if (!dot && dmg > 0 && has(g, 'vigil')) dmg = shareHit(g, dmg, x, z) // 守靈圈：亡僕替你挨一半
  dmg = Math.round(dmg)
  p.hp = Math.max(0, p.hp - dmg)
  if (!dot) {
    p.inv = RULES.hurtInv; p.hurtT = 0.25
    const d = hyp(p.x - x, p.z - z) || 1
    p.kx = ((p.x - x) / d) * 5; p.kz = ((p.z - z) / d) * 5
  }
  emit(g, 'hurt', p.x, p.z, { dmg, hp: p.hp }); if (!dot) freeze(g, 0.06)
  if (p.hp > 0) { if (dmg > 0) spite(g) }
  else if (!rise(g)) {
    g.phase = 'dead'; g.phaseT = 0; g.phaseDur = 3; p.act = 'dead'; p.actT = 0; p.actDur = 1.4; g.deadBy = by
    p.vx = p.vz = 0
    emit(g, 'dead', p.x, p.z, { by })
  }
  return true
}

/** 盾正面吃到鏈雷會彈回來：一發魂彈朝主角飛（看準再放就不會） */
export const RIPOSTE = { v: 11, dmg: 26, cd: 0.5 }
function riposte(g, e) {
  if (g.t < (e.ripT || 0)) return
  const p = g.player, a = angTo(e, p); e.ripT = g.t + RIPOSTE.cd
  g.shots.push({ id: id(g), x: e.x + Math.sin(a) * 0.8, z: e.z + Math.cos(a) * 0.8, px: e.x, pz: e.z, y: 1.1, vx: Math.sin(a) * RIPOSTE.v, vz: Math.cos(a) * RIPOSTE.v, t: 0, dmg: RIPOSTE.dmg, by: 'shield' })
  emit(g, 'shoot', e.x, e.z, { id: e.id })
}
const BLOCKED = { bolt: 1, thrall: 1, rod: 1, choir: 1, vigil: 1, recoil: 1, volley: 1, hound: 1 }
const DOT = { rain: 1, burn: 1, wall: 1, web: 1, thrall: 1, ember: 1 }
/** 回傳造成的傷害；-1＝被擋。o: {source,sx,sz,push,power} */
export function damage(g, e, dmg, o) {
  if (e.dead || e.act === 'kneel') return 0
  const sx = o.sx ?? g.player.x, sz = o.sz ?? g.player.z, src = o.source
  dmg = hit3(g, e, dmg, src, o); if (!(dmg > 0)) return 0
  let dx = e.x - sx, dz = e.z - sz; const d = hyp(dx, dz) || 1; dx /= d; dz /= d
  if (e.dome > 0) {
    if (SLASH[src] || src === 'toll') {
      e.dome = 0; e.stun = 3.6; e.act = 'stun'; e.actT = 0; e.actDur = 3.6; dropWarns(g, e.id)
      emit(g, 'domeBreak', e.x, e.z); freeze(g, 0.12)
    } else { if (!(e.blockT > 0)) { emit(g, 'block', e.x, e.z, { id: e.id }); e.blockT = 0.25 } return -1 }
  }
  if (e.copying > 0 && SLASH[src]) { // 舉筆抄錄時被斬中：打斷
    e.copying = 0; e.copyOf = null; e.stun = MOVES.copy.stun; e.act = 'stun'; e.actT = 0; e.actDur = e.stun; e.move = null
    emit(g, 'copyBreak', e.x, e.z); freeze(g, 0.12)
  }
  if (e.shieldUp) {
    if (src === 'dash' || src === 'bulwark' || src === 'toll' || src === 'edict' || src === 'loop' || src === 'stele') {
      e.shieldUp = false; e.downT = SHIELD_BACK; e.stun = 1.5; e.act = 'stun'; e.actT = 0; e.actDur = 1.5; dropWarns(g, e.id)
      emit(g, 'shieldBreak', e.x, e.z, { id: e.id }); freeze(g, 0.06); if (src === 'dash' || src === 'bulwark') return 0
    } else if (BLOCKED[src] && !o.over && !(e.frozen > 0) && Math.abs(wrap(Math.atan2(-dx, -dz) - e.a)) <= (70 * Math.PI) / 180) {
      if (!(e.blockT > 0)) { emit(g, 'block', e.x, e.z, { id: e.id }); e.blockT = 0.2 }
      if (src === 'bolt' && hyp(sx - g.player.x, sz - g.player.z) < 1) riposte(g, e) // 只算直接射中的，跳過去的不算
      return -1
    }
  }
  const dot = DOT[src] || o.dot
  if (e.frozen > 0 && !dot) { e.frozen = 0; dmg = dmg * 1.5 + 14; emit(g, 'shatter', e.x, e.z, { id: e.id }) } // 冰碎
  const crit = e.stun > 0 && !dot && !(o.noCrit)
  if (crit) dmg *= 1.5
  if (e.kind === 'shield' && (src === 'dash' || src === 'inferno') && streakOf(g) < CORE.chain.shield) dmg *= SHIELD_DASH
  const mate = e.link && linkOf(g, e)
  if (mate) { dmg = Math.max(1, dmg * 0.35); wound(g, mate, Math.round(dmg), dx, dz, src, o, dot, crit) } // 綁線：兩人各吃三成五
  dmg = Math.round(dmg)
  wound(g, e, dmg, dx, dz, src, o, dot, crit)
  if (e.sigil > 0) popSigil(g, e, src)
  if (LIGHTNING[src] && wet(g, e)) conduct(g, e)
  return dmg
}
function wound(g, e, dmg, dx, dz, src, o, dot, crit) {
  e.hp -= dmg; e.flash = 1
  emit(g, 'hit', e.x, e.z, { id: e.id, kind: e.kind, dmg, source: src, crit })
  const K = KINDS[e.kind], push = (o.push ?? (dot ? 0 : 3)) * K.power * (e.elite ? 0.4 : 1)
  e.kx += dx * push; e.kz += dz * push
  if (e.hp <= 0) {
    if (isBoss(e)) { e.hp = 0; e.fall = true; return }
    kill(g, e, dx, dz, o.power ?? 1, src)
  } else if (!dot && K.power >= 0.9 && !e.elite && e.act !== 'attack' && e.act !== 'stun') {
    e.act = 'hurt'; e.actT = 0; e.actDur = 0.25; dropWarns(g, e.id)
  }
}
export function kill(g, e, dx, dz, power, source) {
  if (e.dead) return
  e.dead = true; dropWarns(g, e.id)
  g.corpses.push({ id: e.id, kind: e.kind, x: e.x, z: e.z, a: e.a, t: 0, dur: isBoss(e) ? 9 : 6, power, dx, dz, scale: e.scale, elite: e.elite }); if (g.omen === 'bones') markBones(g, e); else if (g.oath) markGrave(g, e)
  if (e.kind === 'inkling' && !e.child) { g.inks.push({ id: id(g), x: e.x, z: e.z, r: 1.1, t: 0, dur: 8 }); if (g.inks.length > 30) g.inks.shift() }
  dropCoal(g, e, source); feed(g, e); coreKill(g, e, source); g.kills++; g.combo++; g.comboT = 2.5
  emit(g, 'die', e.x, e.z, { id: e.id, kind: e.kind, elite: e.elite, dx, dz, power, source })
  if (e.loot) stealBack(g, e)
  if (e.elite) { freeze(g, 0.1); dropPlate(g, e) }
}
export function multi(g, n, source, x, z) { if (n >= 4) { emit(g, 'multi', x, z, { n, source }); if (source !== 'toll') freeze(g, 0.05) /* 喪鐘只在敲下去的那一下頓 */ } }

export function areaHit(g, x, z, r, dmg, o) {
  let n = 0
  for (const e of g.enemies) if (!e.dead && dist(e, { x, z }) <= r + e.r) { if (damage(g, e, dmg, { sx: x, sz: z, ...o }) > 0) n++ }
  return n
}
export const alive = (e) => !e.dead && e.act !== 'kneel'
export { STEP }
