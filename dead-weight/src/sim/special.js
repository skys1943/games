// 絕招：按住蓄力、放開。招式由鏈尾那個人決定。
import { SPECIAL, WHIRL } from './data.js'
import { chainLength, startMove, tailMove } from './chain.js'
import { chainPower, damageEnemy, finishStrike, isBoss, newStrike } from './combat.js'
import { crumbleBroken, wearCorpse } from './corpses.js'
import { addZone, breakShields } from './burst.js'
import { hitProps } from './props.js'
import { angleOf, clamp, emit, lerp, segDist, turnTo, wrap } from './util.js'

/** 沒有屍體時當成骨兵 */
export const specialKind = (g) => (g.player.tail in SPECIAL ? g.player.tail : 'bone')

/** 瞄準點：ar 是 0～1 的距離，沒給就用蓄力量 */
export function updateAim(g, cmd) {
  const p = g.player
  const k = clamp(Number.isFinite(cmd.ar) ? cmd.ar : p.act === 'charge' ? p.charge : 0.5, 0, 1)
  const d = lerp(4, 10, k)
  p.aimX = clamp(p.x + Math.sin(p.aim) * d, 0.5 - g.arena.hw, g.arena.hw - 0.5)
  p.aimZ = clamp(p.z + Math.cos(p.aim) * d, 0.5 - g.arena.hh, g.arena.hh - 0.5)
}

export function beginCharge(g, setAct) {
  const p = g.player
  finishStrike(g, p.strike)
  p.strike = null
  const kind = specialKind(g)
  const tail = g.chain.nodes.at(-1)
  p.side = wrap(angleOf(tail.x - p.x, tail.z - p.z) - p.aim) >= 0 ? 1 : -1
  setAct(p, 'charge', 0)
  p.special = kind
  p.blocked = 0
  p.auraT = 0
  startMove(g, { type: kind === 'shield' ? 'guard' : 'whirl', side: p.side, a: p.aim, dur: Infinity })
  emit(g, 'charge', p.x, p.z, { kind })
}

/** 蓄力途中的效果。回傳 true＝撐不住了，自動放開 */
export function updateCharge(g, dt) {
  const p = g.player
  if (p.special === 'shield') {
    p.a = turnTo(p.a, p.aim, 12 * dt)
    if (g.chain.move) g.chain.move.a = p.a
  }
  if (p.special !== 'fire') return false
  // 火祭：邊走邊燒身邊一圈
  const S = SPECIAL.fire
  p.auraT -= dt
  if (p.auraT <= 0) {
    p.auraT += S.auraEvery
    const near = g.enemies.filter((e) => e.y > -0.8 && Math.hypot(e.x - p.x, e.z - p.z) < S.aura + e.r)
    const strike = (p.aura ??= { ...newStrike('sweep'), kind: 'fire' })
    for (const e of near) hit(g, strike, e, S.auraDmg, { burn: 1.5, stun: 0, repeat: true })
    if (near.length && g.corpses.length) wearCorpse(g, g.corpses.at(-1), S.auraWear)
    if (g.corpses.at(-1)?.hp <= 0) return true
  }
  return p.actT >= S.auraMax
}

/** 絕招的一下：基礎傷害 × 蓄力 × 鏈子的力量 */
function hit(g, strike, e, base, { repeat = false, kx = 0, kz = 0, ...opts } = {}) {
  if (!repeat && strike.hit.has(e.id)) return 0
  const first = !strike.hit.has(e.id)
  strike.hit.add(e.id)
  const dmg = damageEnemy(g, e, base * chainPower(g, g.corpses.at(-1)), { source: strike.type, isTail: true, n: strike.n + 1, kx, kz, ...opts })
  strike.dmg += dmg
  if (first) {
    strike.n++
    if (strike.n === 1 || strike.n === 3 || strike.n === 5) g.freeze = Math.min(0.12, g.freeze + 0.04)
  }
  tally(g, strike.kind, base, first)
  return dmg
}

/** 給平衡用的紀錄：每種絕招用幾次、打到幾人、基礎傷害合計（不含成長） */
export function tally(g, kind, base, first) {
  const o = (g.specials[kind] ??= { uses: 0, hits: 0, base: 0 })
  o.base += base
  if (first) o.hits++
}

export function releaseCharge(g, { setAct, raiseFlow, timing }) {
  const p = g.player, kind = p.special, power = p.charge
  const S = SPECIAL[kind]
  const perfect = power >= 1 && p.actT - WHIRL.full <= WHIRL.perfect
  if (perfect) raiseFlow(g)
  else p.flow = 0
  p.dir = p.aim
  p.a = p.aim
  p.step = 0
  const mul = lerp(S.mul[0], S.mul[1], power)
  const strike = { ...newStrike(S.source), kind, mul, special: true }
  const o = (g.specials[kind] ??= { uses: 0, hits: 0, base: 0 })
  o.uses++
  const len = chainLength(g)
  const shot = { kind, a: p.dir, reach: len, r: 0, power, tx: p.aimX, tz: p.aimZ }
  const blocked = p.blocked
  RELEASE[kind](g, { setAct, strike, power, mul, S, len, shot, timing, blocked })
  if (p.aura) { finishStrike(g, p.aura); p.aura = null }
  p.special = kind
  emit(g, 'special', p.x, p.z, shot)
  p.strike = strike
}

const RELEASE = {
  /** 掄一整圈，從鏈子現在的位置接著轉，不倒退 */
  bone(g, { setAct, strike, power, mul, S, len, shot, timing }) {
    const p = g.player
    const windup = 0.05
    const active = Math.max(timing.active * WHIRL.dur, len * 0.078) // 鏈越長轉越久，尾端才不會快到看不見
    const tail = g.chain.nodes.at(-1)
    const from = angleOf(tail.x - p.x, tail.z - p.z)
    setAct(p, 'sweep', windup + active + 0.06)
    p.plan = { windup, active, dur: p.actDur }
    Object.assign(strike, { mul, knock: S.knock, full: true })
    shot.r = len
    startMove(g, { type: 'sweep', a: from - p.side * Math.PI, side: p.side, arc: Math.PI * 2, windup, active, dur: p.actDur })
    emit(g, 'sweep', p.x, p.z, { side: p.side, a: p.dir, reach: len + (tailMove(g).tip ?? 0), weight: p.weight, tail: p.tail, full: true, power })
  },
  /** 人跟著長刺衝出去 */
  spear(g, { setAct, power, S, len, shot }) {
    const p = g.player
    const run = lerp(S.dash[0], S.dash[1], power)
    setAct(p, 'special', S.time + 0.2)
    p.plan = { windup: 0.06, dash: run / S.time, until: S.time }
    p.inv = Math.max(p.inv, S.time)
    shot.reach = run + len * S.stretch
    shot.tx = p.x + Math.sin(p.dir) * shot.reach
    shot.tz = p.z + Math.cos(p.dir) * shot.reach
    startMove(g, { type: 'lance', a: p.dir, stretch: S.stretch, windup: 0.12, until: S.time, dur: p.actDur })
  },
  /** 擋下越多，拍得越痛 */
  shield(g, { setAct, strike, power, mul, S, shot, blocked }) {
    const p = g.player
    const r = lerp(S.r[0], S.r[1], power)
    const bonus = 1 + Math.min(S.blockMax, blocked * S.blockMul)
    setAct(p, 'special', 0.34)
    p.plan = { windup: 0 }
    shot.r = shot.reach = r
    shot.blocked = blocked
    startMove(g, { type: 'sweep', a: p.dir, side: p.side, arc: Math.PI * 0.8, windup: 0.05, active: 0.22, dur: 0.34 })
    for (const e of g.enemies.slice()) {
      const a = angleOf(e.x - p.x, e.z - p.z), d = Math.hypot(e.x - p.x, e.z - p.z)
      if (e.y < -0.8 || d > r + e.r || (d > 1.2 && Math.abs(wrap(a - p.dir)) > S.arc / 2)) continue
      if (!isBoss(e)) e.launched = 0.6
      hit(g, strike, e, S.base * mul * bonus, { kx: Math.sin(a) * S.push, kz: Math.cos(a) * S.push, down: 0.8 })
    }
    for (const s of g.shots) {
      if (s.mine || s.kind !== 'arrow' || Math.hypot(s.x - p.x, s.z - p.z) > r) continue
      Object.assign(s, { mine: true, a: p.dir, speed: 24, t: 0, dur: 0.8, dmg: 20 * chainPower(g, g.corpses.at(-1)) })
    }
    hitProps(g, strike, { ax: p.x, az: p.z, bx: p.x + Math.sin(p.dir) * r, bz: p.z + Math.cos(p.dir) * r, w: 1.2, r: 0 })
    spend(g, strike)
  },
  /** 箭雨：落在瞄準點，釘住裡面的人 */
  archer(g, { setAct, strike, mul, S, shot }) {
    const p = g.player
    setAct(p, 'special', 0.34)
    p.plan = { windup: 0 }
    shot.r = S.r
    startMove(g, { type: 'sweep', a: p.dir, side: p.side, arc: Math.PI * 0.8, windup: 0.05, active: 0.22, dur: 0.34 })
    addZone(g, 'arrows', p.aimX, p.aimZ, S.r, S.time)
    Object.assign(g.zones.at(-1), { strike, base: S.base * mul, next: 0.16 })
    strike.keep = true // 雨停了才結算
    spend(g, strike, 3)
  },
  /** 拋高、吸人、砸下 */
  bloat(g, { setAct, S, len, shot, power }) {
    const p = g.player
    const reach = Math.min(len, Math.hypot(p.aimX - p.x, p.aimZ - p.z))
    setAct(p, 'special', S.windup + 0.28)
    p.plan = { windup: S.windup, x: p.x + Math.sin(p.dir) * reach, z: p.z + Math.cos(p.dir) * reach, r: lerp(S.r[0], S.r[1], power), struck: false }
    Object.assign(shot, { r: p.plan.r, tx: p.plan.x, tz: p.plan.z })
    startMove(g, { type: 'slam', a: p.dir, windup: S.windup, dur: p.actDur, backTime: 0 })
  },
  /** 火環往外擴散 */
  fire(g, { setAct, strike, power, mul, S, shot }) {
    const p = g.player
    const r = lerp(S.r[0], S.r[1], power)
    setAct(p, 'special', 0.4)
    p.plan = { windup: 0, ring: 0, r }
    shot.r = shot.reach = r
    startMove(g, { type: 'sweep', a: angleOf(g.chain.nodes.at(-1).x - p.x, g.chain.nodes.at(-1).z - p.z) - p.side * Math.PI, side: p.side, arc: Math.PI * 1.2, windup: 0.05, active: 0.28, dur: 0.4 })
    strike.mul = mul
  },
  /** 全場震，血少的直接處決 */
  butcher(g, { setAct, shot }) {
    const p = g.player
    setAct(p, 'special', 0.7)
    p.plan = { windup: 0.36, struck: false }
    shot.r = 99
    startMove(g, { type: 'slam', a: p.dir, windup: 0.36, dur: 0.7, backTime: 0 })
  },
}

/** 每次絕招多耗尾端的耐久，所以人會用掉 */
function spend(g, strike, n = strike.n) {
  const c = g.corpses.at(-1)
  if (!c || strike.spent) return
  strike.spent = true
  wearCorpse(g, c, SPECIAL.wear * clamp(n, 1, 3))
}

/** 每一步的判定；骨兵沿用一般掃的判定 */
export function updateSpecial(g, dt) {
  const p = g.player, strike = p.strike, S = SPECIAL[strike.kind], plan = p.plan
  if (strike.kind === 'spear') {
    // 槍尖一路掃過的直線
    const m = g.chain.move
    if (!m) return
    const tail = g.chain.nodes.at(-1)
    for (const e of g.enemies.slice()) {
      if (e.y < -0.8 || strike.hit.has(e.id) || segDist(e.x, e.z, p.x, p.z, tail.x, tail.z).d > S.w + e.r) continue
      if (m.t < 0.05) continue
      if (e.shield) { e.shield = false; emit(g, 'shieldBreak', e.x, e.z, { id: e.id }) }
      const out = p.dir + (wrap(angleOf(e.x - p.x, e.z - p.z) - p.dir) >= 0 ? 0.7 : -0.7)
      hit(g, strike, e, S.base * strike.mul, { kx: Math.sin(out) * 9, kz: Math.cos(out) * 9, down: 1 })
    }
    hitProps(g, strike, { ax: p.x, az: p.z, bx: tail.x, bz: tail.z, w: S.w, r: 0 })
  } else if (strike.kind === 'bloat') {
    if (plan.struck) return
    if (p.actT < plan.windup) {
      for (const e of g.enemies) {
        const dx = plan.x - e.x, dz = plan.z - e.z, d = Math.hypot(dx, dz)
        if (isBoss(e) || e.held || e.y < -0.5 || d > plan.r + 1 || d < 0.5) continue
        const v = Math.min(d / dt, S.pull * (e.big ? 0.5 : 1))
        e.x += (dx / d) * v * dt
        e.z += (dz / d) * v * dt
      }
      return
    }
    plan.struck = true
    breakShields(g, plan.x, plan.z, plan.r)
    emit(g, 'slam', plan.x, plan.z, { a: p.dir, len: Math.hypot(plan.x - p.x, plan.z - p.z), w: 2, weight: p.weight, tail: 'bloat', r: plan.r })
    blast(g, strike, plan.x, plan.z, plan.r, S.base * strike.mul, 11, 1.2)
    addZone(g, 'poison', plan.x, plan.z, plan.r * 0.85, 5)
    spend(g, strike)
  } else if (strike.kind === 'fire') {
    if (plan.ring >= plan.r) return
    plan.ring = Math.min(plan.r, plan.ring + S.ringSpeed * dt)
    blast(g, strike, p.x, p.z, plan.ring, S.base * strike.mul, 8, 0.5, 3)
    if (plan.ring >= plan.r) spend(g, strike)
  } else if (strike.kind === 'butcher') {
    if (plan.struck || p.actT < plan.windup) return
    plan.struck = true
    emit(g, 'slam', p.x + Math.sin(p.dir) * 3, p.z + Math.cos(p.dir) * 3, { a: p.dir, len: chainLength(g), w: 2, weight: p.weight, tail: 'butcher', r: 0 })
    for (const e of g.enemies.slice()) {
      if (e.y < -0.8) continue
      hit(g, strike, e, S.base * strike.mul, { down: 0.8 })
      if (e.hp > 0 && !isBoss(e) && e.hp < e.hpMax * S.execute) damageEnemy(g, e, e.hp, { source: 'slam', crit: true, raw: true })
    }
    hitProps(g, strike, { ax: p.x, az: p.z, bx: p.x + Math.sin(p.dir) * chainLength(g), bz: p.z + Math.cos(p.dir) * chainLength(g), w: 1, r: 0 })
    spend(g, strike)
  }
  crumbleBroken(g)
}

function blast(g, strike, x, z, r, base, knock, down, burn = 0) {
  for (const e of g.enemies.slice()) {
    if (e.y < -0.8 || Math.hypot(e.x - x, e.z - z) > r + e.r) continue
    const a = angleOf(e.x - x, e.z - z)
    hit(g, strike, e, base, { kx: Math.sin(a) * knock, kz: Math.cos(a) * knock, down, burn })
  }
  hitProps(g, strike, { ax: x, az: z, bx: x, bz: z, w: 0, r })
}

/** 絕招動作結束或被扯取消 */
export function endSpecial(g) {
  const { strike } = g.player
  if (!strike?.special) return
  if (strike.kind !== 'archer') spend(g, strike)
  crumbleBroken(g)
}

/** 箭雨：每 0.2 秒釘一次 */
export function updateRain(g, z) {
  if (z.t < z.next) return
  z.next += 0.2
  for (const e of g.enemies.slice()) {
    if (e.y < -0.8 || Math.hypot(e.x - z.x, e.z - z.z) > z.r + e.r * 0.5) continue
    e.pinned = 0.6
    hit(g, z.strike, e, z.base, { repeat: true, stun: 0 })
  }
  if (z.next > z.dur) finishStrike(g, z.strike)
}

