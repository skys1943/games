// 刻碑買來的招〈立碑〉：立起石碑擋彈擋路，再按一次朝準心倒下；無名王撕走後也會用。不碰畫面
import { SKILLS, STEP, MOVES } from './data.js'
import { has, isBoss, hyp, dist, clamp, angTo, emit, id, freeze, segDist, damage, multi, alive, confine, dropWarns, hitProps, inPit, addWarn, isSealed } from './core.js'
import { strike } from './foes.js'
import { MIRROR } from './tomb3.js'
import { clearSpot } from './rooms.js'
import { GEAR4, owe, payBack, burnFall } from './gear4.js'
import { CORE, core, wardenStone, linkMax, fanOf, pow } from './cores.js'

const READY = 0.3 // 站起來幾秒後才推得倒
const ready = (g) => (core(g, 'warden') ? CORE.warden.ready : READY)
const setAct = (s, act, dur) => { s.act = act; s.actT = 0; s.actDur = dur }
const mine = (g, slot) => g.steles.find((s) => !s.hostile && !s.mirror && s.act !== 'fall' && (!slot || s.slot === slot))
function put(g, x, z, a, more) {
  const S = SKILLS.stele, o = { x, z }; confine(g, o, S.r); confine(g, o, S.r)
  const s = { id: id(g), x: o.x, z: o.z, px: o.x, pz: o.z, a, t: 0, dur: S.rise + S.stand, act: 'rise', actT: 0, actDur: S.rise, len: S.len, w: S.w, hostile: false, owed: 0, link: 1, pow: pow(g, 'warden'), ...(more.hostile ? null : wardenStone(g)), ...more }
  g.steles.push(s); emit(g, 'steleRise', s.x, s.z, { id: s.id, r: S.push, hostile: s.hostile, link: s.link }); return s
}
function end(g, s) { if (s.gone) return; s.gone = true; emit(g, 'steleEnd', s.x, s.z, { id: s.id }) }
export const hasStele = (g, slot) => !!mine(g, slot)
export function dropStele(g, slot) { for (const s of g.steles) if (!s.hostile && s.act !== 'fall' && (!slot || s.slot === slot)) end(g, s); g.steles = g.steles.filter((s) => !s.gone) }

// ── 主角 ──
export function castStele(g, slot) {
  const S = SKILLS.stele, p = g.player, dx = p.tx - p.x, dz = p.tz - p.z, d = hyp(dx, dz), k = d > S.range ? S.range / d : 1, a = d > 0.05 ? Math.atan2(dx, dz) : p.a
  dropStele(g); p.a = a; up(g, put(g, p.x + dx * k, p.z + dz * k, a, { slot }))
  if (g.mirror) up(g, put(g, -p.x - dx * k, p.z + dz * k, -a, { slot, mirror: true })) // 倒影也立一塊
}
/** 倒影與第二、三座骨牌打得輕 */
const soft = (s) => (s.mirror ? MIRROR : 1) * (s.link > 1 ? GEAR4.domino.mul : 1) * (s.side ? CORE.warden.side : 1) * s.pow
function up(g, s) {
  const S = SKILLS.stele; let n = 0
  for (const e of g.enemies) if (alive(e) && !isBoss(e) && dist(e, s) <= S.push + e.r) if (damage(g, e, S.riseDmg * soft(s), { source: 'steleRise', sx: s.x, sz: s.z, push: 9, power: 1.6, mirror: s.mirror }) > 0) n++
  hitProps(g, { x: s.x, z: s.z, r: S.r }, 'steleRise', S.riseDmg); multi(g, n, 'steleRise', s.x, s.z)
}
/** 立著的時候再按一次（要重新按下才算，按著不放不會誤觸）；回傳 true＝這一下是給碑的 */
export function pressStele(g, k) {
  if (g.player.cd[k].id !== 'stele' || isSealed(g.player, k)) return false
  const s = mine(g, k); if (!s) return false
  s.want = true; return true
}
function topple(g, s, to) {
  const p = g.player, me = s.mirror ? { x: -p.x, z: p.z } : p
  s.a = dist(s, to) > 0.3 ? angTo(s, to) : dist(s, me) > 0.05 ? angTo(me, s) : s.a
  setAct(s, 'fall', SKILLS.stele.fall); emit(g, 'steleFall', s.x, s.z, { id: s.id, a: s.a, len: s.len, w: s.w, hostile: s.hostile })
  const F = s.hostile ? null : fanOf(g); if (F) for (const k of [-1, 1]) { const o = { ...s, id: id(g), a: s.a + k * F.fan, side: true, want: false }; g.steles.push(o); emit(g, 'steleFall', o.x, o.z, { id: o.id, a: o.a, len: o.len, w: o.w, hostile: false, side: true }) } // 守碑：一次倒三座
}
const tip = (s) => ({ x: s.x + Math.sin(s.a) * s.len, z: s.z + Math.cos(s.a) * s.len })
function debris(g, s, n) {
  const q = tip(s); s.gone = true
  emit(g, 'steleSlam', s.x, s.z, { id: s.id, x0: s.x, z0: s.z, x1: q.x, z1: q.z, w: s.w, n, hostile: s.hostile })
  g.rubble.push({ id: id(g), x0: s.x, z0: s.z, x1: q.x, z1: q.z, w: s.w, t: 0, dur: SKILLS.stele.rubble, hostile: s.hostile }); freeze(g, 0.11)
}
function slam(g, s) {
  const S = SKILLS.stele, q = tip(s), k = soft(s); let n = 0
  for (const e of g.enemies) {
    if (!alive(e) || segDist(e.x, e.z, s.x, s.z, q.x, q.z) > s.w + e.r * 0.7) continue
    const f = clamp((e.x - s.x) * Math.sin(s.a) + (e.z - s.z) * Math.cos(s.a), 0, s.len), cx = s.x + Math.sin(s.a) * (f - 0.6), cz = s.z + Math.cos(s.a) * (f - 0.6)
    if (damage(g, e, S.dmg * k, { source: 'stele', sx: cx, sz: cz, push: 9, power: 3, noCrit: true, mirror: s.mirror }) > 0) n++
    if (alive(e) && !isBoss(e) && !(e.veiled && !s.mirror) && e.stun < S.stun) { e.leap = null; e.y = 0; e.move = null; dropWarns(g, e.id); e.stun = S.stun; setAct(e, 'stun', S.stun) }
  }
  hitProps(g, { x0: s.x, z0: s.z, x1: q.x, z1: q.z, w: s.w }, 'stele', S.dmg * k); debris(g, s, n); multi(g, n, 'stele', (s.x + q.x) / 2, (s.z + q.z) / 2)
  if (s.mirror || s.side) return
  burnFall(g, s, q); if (has(g, 'ledger')) payBack(g, s, q); if (linkMax(g, has(g, 'domino'))) nextStele(g, s)
}
/** 骨牌座：盡頭再立一座；落在坑裡、牆裡就往回縮，沒地方就不立 */
function nextStele(g, s) {
  const S = SKILLS.stele, D = GEAR4.domino, p = g.player; if (s.link >= linkMax(g, has(g, 'domino')) || p.cd[s.slot]?.id !== 'stele' || isSealed(p, s.slot)) return
  for (let d = s.len; d >= D.back; d -= 0.5) { const x = s.x + Math.sin(s.a) * d, z = s.z + Math.cos(s.a) * d; if (clearSpot(g, x, z, S.r)) { up(g, put(g, x, z, s.a, { slot: s.slot, link: s.link + 1, owed: s.owed })); return } }
}

// ── 擋彈、擋路、導雷、碎石 ──
/** 魂彈碰到自己的碑就沒了（foes 的 stepHazards 呼叫） */
export function stopShot(g, o) {
  for (const s of g.steles) if (!s.hostile && !s.gone && s.act !== 'fall' && dist(s, o) < SKILLS.stele.r + 0.15) { emit(g, 'steleBlock', o.x, o.z, { id: s.id }); owe(g, s); return true }
  return false
}
/** 敵人走不過去：推到碑外，再往靠近主角的那一側滑一點，正面撞上也不會黏住 */
export function stepAround(g, e) {
  for (const s of g.steles) {
    if (s.hostile || s.gone || s.act === 'fall') continue
    const dx = e.x - s.x, dz = e.z - s.z, d = hyp(dx, dz), m = SKILLS.stele.r + e.r; if (d >= m) continue
    const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, p = g.player, c = nx * (p.z - s.z) - nz * (p.x - s.x), side = Math.abs(c) < 0.3 ? (e.id % 2 ? 1 : -1) : Math.sign(c)
    e.x = s.x + nx * m - nz * side * 0.05; e.z = s.z + nz * m + nx * side * 0.05; confine(g, e, e.r)
  }
}
/** 鏈雷的節點：打到不扣跳躍次數，同一發一次 */
export const steleNodes = (g) => g.steles.filter((s) => !s.hostile && !s.gone && s.act === 'stand').map((s) => ({ id: s.id, x: s.x, z: s.z, r: SKILLS.stele.r, prop: true, stele: true, dead: false }))
/** 踩在碎石上的小怪走多快 */
export function rubbleSlow(g, e) { for (const q of g.rubble) if (segDist(e.x, e.z, q.x0, q.z0, q.x1, q.z1) <= q.w + e.r * 0.5) return SKILLS.stele.slow; return 1 }

// ── 無名王撕走之後：立在你面前，朝你倒下 ──
export function foeStele(g, e, dur, a0) {
  const p = g.player, a = angTo(p, e), d = clamp(dist(p, e) * 0.6, 3, 5), s = put(g, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, a0, { hostile: true, owner: e.id, dur })
  s.a = angTo(s, p); s.warn = addWarn(g, { shape: 'line', x: s.x, z: s.z, a: s.a, len: s.len, w: s.w * 2, dur, owner: e.id }); return s
}
export const foeStone = (g, e) => g.steles.find((s) => s.hostile && !s.gone && s.owner === e.id)
/** 預告期間跟著你轉，最後 lock 秒鎖死；最後 0.25 秒開始倒 */
export function aimFoeStele(g, e, to, lock) {
  const s = foeStone(g, e); if (!s) return
  const left = e.actDur - e.actT
  if (left > lock) { const q = angTo(s, to) - s.a; s.a += clamp(Math.atan2(Math.sin(q), Math.cos(q)), -2.4 * STEP, 2.4 * STEP); s.warn.a = s.a }
  if (left <= SKILLS.stele.fall && s.act !== 'fall') { setAct(s, 'fall', SKILLS.stele.fall); emit(g, 'steleFall', s.x, s.z, { id: s.id, a: s.a, len: s.len, w: s.w, hostile: true }) }
}
export function foeSlam(g, e, hard) {
  const s = foeStone(g, e); if (!s) return
  const hit = strike(g, s.warn, MOVES.held.stele * hard, 'held'); s.warn.gone = true; debris(g, s, hit ? 1 : 0)
}

export function stepSteles(g) {
  const p = g.player, S = SKILLS.stele
  for (const s of g.steles) {
    s.t += STEP; s.actT += STEP; if (s.gone) continue
    if (s.act === 'rise' && s.actT >= s.actDur - 1e-6) setAct(s, 'stand', s.hostile ? s.dur : S.stand)
    if (s.hostile) { if (s.warn.gone || !g.enemies.some((e) => e.id === s.owner && e.act === 'windup')) end(g, s); continue }
    if (s.act === 'fall') { if (s.actT >= s.actDur - 1e-6) slam(g, s); continue }
    if (inPit(g, s.x, s.z) || s.t >= s.dur - 1e-6) { end(g, s); continue }
    if (s.mirror) { const o = mine(g); if (!o) { const k = g.steles.find((q) => !q.hostile && !q.mirror && q.act === 'fall'); if (k) topple(g, s, { x: -p.tx, z: p.tz }); else end(g, s) } continue }
    if (s.want && s.act === 'stand' && s.actT >= ready(g)) topple(g, s, { x: p.tx, z: p.tz })
  }
  if (g.steles.length) g.steles = g.steles.filter((s) => !s.gone)
  for (const k of ['name', 'name2']) if (p.cd[k].id === 'stele') { const s = mine(g, k); p.cd[k].again = s && s.act === 'stand' && s.actT >= ready(g) && !isSealed(p, k) ? Math.max(STEP, s.dur - s.t) : 0 }
  if (g.rubble.length) { for (const q of g.rubble) q.t += STEP; g.rubble = g.rubble.filter((q) => q.t < q.dur) }
}
