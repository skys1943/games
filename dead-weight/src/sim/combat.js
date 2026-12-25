// 傷害結算：鏈子打人、敵人受傷與死亡、玩家受傷。
import { CHAIN, DAMAGE, FLOW, GROWTH, PLAYER, SPECIAL } from './data.js'
import { bounceChain, chainLength, nodeDist, tailMove } from './chain.js'
import { claimBody, crumbleBroken, wearCorpse } from './corpses.js'
import { tally } from './special.js'
import { damageMul } from './loot.js'
import { hitProps } from './props.js'
import { addZone, breakShields } from './burst.js'
import { shootMine } from './hazards.js'
import { angleOf, clamp, emit, hasGear, rand, segDist, wrap } from './util.js'

export const isBoss = (e) => e.kind === 'butcher'

export function removeWarns(g, owner) {
  if (g.warns.some((w) => w.owner === owner)) g.warns = g.warns.filter((w) => w.owner !== owner)
}

/** 裝備倍率：每一下傷害都從這裡乘 */
function gearMul(g, e, source, isTail) {
  const p = g.player
  const mul = damageMul(g.stats, { source, isTail, tail: p.tail, corpses: g.corpses.length, flow: p.flow, big: e.big, swapped: p.swapT > 0 })
  return source === 'fire' ? mul * g.stats.burn : mul
}

/** 回傳實際傷害 */
export function damageEnemy(g, e, dmg, opts = {}) {
  if (e.hp <= 0) return 0
  const { source = 'sweep', kx = 0, kz = 0, down = 0, stun = 0, burn = 0, crit = false, n = 1, quiet = false, raw = false, isTail = false } = opts
  if (g.stats && !raw) dmg *= gearMul(g, e, source, isTail)
  if (isBoss(e)) dmg *= e.act === 'stuck' || e.act === 'down' ? DAMAGE.stuckMul : 1
  dmg = Math.max(1, Math.round(dmg))
  e.hp -= dmg
  if (burn > 0) e.burn = Math.max(e.burn, burn)
  if (!quiet) e.flash = 0.12
  g.bestHit = Math.max(g.bestHit, dmg)
  if (source !== 'poison' && source !== 'fire') { g.combo++; g.comboT = 2.5 }
  emit(g, 'hit', e.x, e.z, { id: e.id, kind: e.kind, dmg, crit, source, n })
  if (e.hp <= 0) killEnemy(g, e, Math.hypot(kx, kz))
  else if (!isBoss(e)) push(g, e, kx, kz, down, stun)
  return dmg
}

function push(g, e, kx, kz, down, stun) {
  const m = 1 / Math.sqrt(e.weight)
  if (kx || kz) { e.vx = kx * m; e.vz = kz * m }
  if (e.big && !down) return // 菁英不會被掃斷招
  if (down > 0) { e.down = Math.max(e.down, down * (e.big ? 0.6 : 1)); e.stun = Math.max(e.stun, e.down) } else if (stun > 0) e.stun = Math.max(e.stun, stun)
  if (e.stun > 0) {
    removeWarns(g, e.id)
    e.act = e.down > 0 ? 'down' : 'hurt'
    e.actT = 0
    e.actDur = e.stun
  }
}

export function killEnemy(g, e, power = 0) {
  const i = g.enemies.indexOf(e)
  if (i < 0) return
  g.enemies.splice(i, 1)
  removeWarns(g, e.id)
  g.kills++
  if (g.stats?.leech && g.phase !== 'dead') {
    // 小數先存著，湊滿一點才回
    g.player.leech += g.stats.leech
    const heal = Math.floor(g.player.leech)
    g.player.leech -= heal
    g.player.hp = Math.min(g.player.hpMax, g.player.hp + heal)
  }
  emit(g, 'die', e.x, e.z, { id: e.id, kind: e.kind, relic: e.relic, a: angleOf(e.vx, e.vz), power, fell: !!e.fell })
  if (e.relic && g.onElite) g.onElite(g, e)
  if (!e.fell) claimBody(g, e)
  if (isBoss(e)) g.bossDown = true
}

// ── 鏈子的攻擊判定 ─────────────────────────────

/** 每一招一張名單：同一招每人只中一次 */
export function newStrike(type) { return { type, hit: new Set(), n: 0, dmg: 0, blocked: false, trail: 0 } }

function countHit(g, strike, dmg) {
  strike.n++
  strike.dmg += dmg
  if (strike.n === 1 || strike.n === 3 || strike.n === 5) g.freeze = Math.min(0.12, g.freeze + 0.04)
}

/** 連續不落空：打中加、落空扣四成、太久沒打中慢慢掉 */
export function addStreak(g, n) {
  const p = g.player
  if (n > 0) {
    p.streak = Math.min(g.stage ? GROWTH.streakAct : GROWTH.streakMax, p.streak + 1 + (n >= 3 ? 1 : 0) + (n >= 5 ? 1 : 0))
    p.streakT = GROWTH.hold
  } else p.streak = Math.floor(p.streak * 0.6)
}

export function updateStreak(g, dt) {
  const p = g.player
  p.streakT -= dt
  if (p.streakT <= 0 && p.streak > 0) { p.streak--; p.streakT = 0.25 }
  p.power = growth(g)
}

/** 連擊、殺人數與順勢的倍率，所有傷害都吃 */
export const growth = (g) => (1 + GROWTH.perStreak * g.player.streak) * (1 + g.perKill * g.kills) * FLOW.mul[g.player.flow]

export function finishStrike(g, strike) {
  if (!strike || strike.done || (strike.keep && !strike.rain)) {
    if (strike?.keep) strike.rain = true // 第一次是動作結束，第二次才是雨停
    return
  }
  strike.done = true
  g.bestHit = Math.max(g.bestHit, Math.round(strike.dmg)) // 同一招合計，和畫面大字一致
  addStreak(g, strike.n)
  if (strike.n >= 3) emit(g, 'multi', g.player.x, g.player.z, { n: strike.n, dmg: Math.round(strike.dmg), source: strike.type })
}

/** 基礎 × 重量 × 具數 × 裝備 */
export function chainPower(g, c) {
  const weight = c ? 0.55 + 0.45 * c.weight : 0.45
  const crowd = 1 + 0.1 * Math.max(0, g.corpses.length - 1)
  const load = 1 + GROWTH.perWeight * Math.max(0, g.corpses.reduce((s, o) => s + o.weight, 0) - 1)
  return growth(g) * load * weight * crowd * (c?.grade ?? 1) * (hasGear(g, 'coffin') ? 4 : 1) * (c && c.fresh > 0 ? 2 : 1)
}

/** 盾兵正面 120° 會擋；出招和倒地時沒有防備 */
export function shieldBlocks(g, e) {
  if (!e.shield || e.stun > 0 || e.act === 'attack' || e.act === 'recover' || e.act === 'spawn') return false
  return Math.abs(wrap(angleOf(g.player.x - e.x, g.player.z - e.z) - e.a)) < Math.PI / 3
}

export function executes(g, e) {
  return !isBoss(e) && e.hp > 0 && e.hp <= e.hpMax * 0.2
}

/** 上一步到這一步的掃掠判定，用在掃與滿扯 */
export function strikeChain(g, strike) {
  const p = g.player, { nodes } = g.chain
  const yank = strike.type === 'yank'
  const tail = yank ? {} : tailMove(g)
  const redhot = hasGear(g, 'redhot')
  for (const e of g.enemies.slice()) {
    if (strike.hit.has(e.id) || e.hp <= 0 || e.y < -0.8) continue
    const body = touchingCorpse(g, e)
    let dmg = 0, dirX = 0, dirZ = 0
    if (body) {
      const speed = yank ? clamp(body.c.speed / 24, 0.9, 1.3) : clamp(body.c.speed / 48, 0.65, 1.7)
      dmg = (yank ? DAMAGE.yank * DAMAGE.yankMul : DAMAGE.sweep) * chainPower(g, body.c) * speed * (body.c.burning > 0 ? 1.5 : 1)
      const v = body.c.speed || 1
      dirX = body.c.vx / v
      dirZ = body.c.vz / v
    } else if (touchingChain(g, e, redhot ? Infinity : g.chain.base)) {
      dmg = DAMAGE.sweep * chainPower(g, null) * DAMAGE.inner * (redhot ? 1.8 : 1) * (yank ? 2 : 1)
      const mid = nodes[4]
      const v = Math.hypot(mid.vx, mid.vz) || 1
      dirX = mid.vx / v
      dirZ = mid.vz / v
    } else continue
    strike.hit.add(e.id)
    if (yank && e.shield) {
      e.shield = false
      emit(g, 'shieldBreak', e.x, e.z, { id: e.id })
    }
    if (!yank && !strike.special && !tail.noBounce && shieldBlocks(g, e)) {
      emit(g, 'block', e.x, e.z, { id: e.id })
      strike.blocked = true
      continue
    }
    const out = angleOf(e.x - p.x, e.z - p.z)
    const knock = (yank ? 6 : 8.5) * (body ? clamp(0.75 + 0.25 * body.c.weight, 0.9, 1.6) : 0.7) * (tail.knock ?? 1) * (strike.knock ?? 1)
    const heavy = body && body.c.weight >= 2 && !yank
    const burn = redhot || tail.ignite || body?.c.burning > 0 ? 2.5 : 0
    const alive = damageEnemy(g, e, dmg * (tail.dmg ?? 1) * (strike.mul ?? 1), {
      source: strike.type, burn, isTail: body?.i === g.corpses.length - 1, crit: yank || (body && body.c.fresh > 0), n: strike.n + 1,
      kx: (dirX * 0.65 + Math.sin(out) * 0.5) * knock, kz: (dirZ * 0.65 + Math.cos(out) * 0.5) * knock,
      stun: 0.42, down: yank ? 0.9 : heavy || strike.mul ? 0.7 : 0,
    })
    countHit(g, strike, alive)
    if (strike.special) tally(g, 'bone', DAMAGE.sweep * strike.mul * (body ? clamp(body.c.speed / 48, 0.65, 1.7) : 1), true)
    if (tail.knock && !isBoss(e)) { e.launched = 0.6; if (e.big) { e.stun = 0.5; e.act = 'hurt'; e.actT = 0; e.actDur = 0.5; removeWarns(g, e.id) } }
    if (body) wearCorpse(g, body.c)
    if (e.hp <= 0) continue
    if (yank && !isBoss(e) && body) hold(e, body.c, 0.3, true)
    else if (!yank && body && hasGear(g, 'barbs') && !e.big && rand(g) < 0.45) hold(e, body.c, 1.2, false)
    if (yank && isBoss(e)) e.toppled = true
  }
  if (strike.type === 'sweep') { leaveTrail(g, strike); if (tail.arrows) scatterArrows(g, strike, tail.arrows) }
  hitProps(g, strike)
  crumbleBroken(g)
  if (strike.blocked) staggerPlayer(g)
}

/** 被屍體帶著走：保留相對位置，所以不會瞬移 */
function hold(e, c, dur, yank) {
  e.held = { corpse: c.id, ox: e.x - c.x, oz: e.z - c.z, t: dur, yank }
  e.stun = Math.max(e.stun, dur + 0.25)
}

function touchingCorpse(g, e) {
  const last = g.corpses.length - 1
  for (let i = last; i >= 0; i--) {
    const c = g.corpses[i]
    if (c.flying) continue
    const reach = CHAIN.bodyR + e.r + (c.kind === 'butcher' ? 0.8 : 0)
    if (segDist(e.x, e.z, c.px, c.pz, c.x, c.z).d < reach) return nearestRing(g, e, i)
    if (c.kind === 'spear' && i === last) {
      // 槍尖沿鏈子方向多伸 1.4 公尺；用上一步到這一步的槍尖位置掃掠
      const tx = Math.sin(c.a), tz = Math.cos(c.a)
      for (const len of [0.7, 1.4]) {
        const ox = tx * len, oz = tz * len
        if (segDist(e.x, e.z, c.px + ox, c.pz + oz, c.x + ox, c.z + oz).d < 0.4 + e.r) return { c, i }
      }
    }
  }
  return null
}

/** 內圈會比尾端早一點掃到人；傷害算在離他最近的那一具頭上 */
function nearestRing(g, e, i) {
  const p = g.player, c = g.corpses[i], next = g.corpses[i + 1]
  const gap = (o) => Math.abs(Math.hypot(o.x - p.x, o.z - p.z) - Math.hypot(e.x - p.x, e.z - p.z))
  return next && !next.flying && gap(next) < gap(c) ? { c: next, i: i + 1 } : { c, i }
}

function touchingChain(g, e, limit) {
  const { nodes } = g.chain
  for (let i = 1; i < nodes.length; i++) {
    if (nodeDist(i, g.chain.base) > limit) break
    const n = nodes[i]
    const px = n.x - n.vx / 60, pz = n.z - n.vz / 60
    if (segDist(e.x, e.z, px, pz, n.x, n.z).d < 0.3 + e.r) return true
  }
  return false
}

/** 弓手當尾端：沿弧線每隔一段往外射一支 */
function scatterArrows(g, strike, count) {
  const p = g.player, m = g.chain.move, c = g.corpses.at(-1)
  if (!m || m.type !== 'sweep') return
  if (m.t < m.windup) return
  // 由 +半弧 掃到 −半弧；逐步累加角度，掄一整圈時才不會在正後方跳號
  const now = m.side * wrap(angleOf(c.x - p.x, c.z - p.z) - m.a)
  strike.rel = strike.rel === undefined ? (m.arc > 6 ? m.arc / 2 : now) : strike.rel + wrap(now - strike.lastRel)
  strike.lastRel = now
  strike.arrows ??= 0
  const { rel } = strike
  while (strike.arrows < count) {
    const at = m.arc / 2 - (m.arc * (strike.arrows + 0.5)) / count
    if (rel > at) return
    const a = m.a + m.side * at
    shootMine(g, p.x + Math.sin(a) * chainLength(g) * 0.8, p.z + Math.cos(a) * chainLength(g) * 0.8, a, DAMAGE.sweep * 0.8 * chainPower(g, c))
    strike.arrows++
  }
}

/** 燃燼長槍：弧線留火 */
function leaveTrail(g, strike) {
  for (const c of g.corpses) {
    if (c.relic !== 'emberspear') continue
    strike.trail += Math.hypot(c.x - c.px, c.z - c.pz)
    if (strike.trail < 0.9) continue
    strike.trail = 0
    addZone(g, 'fire', c.x, c.z, 0.85, 2)
  }
}

/** 砸地：前方長條，加上尾端那具與名器給的圓形範圍 */
export function slamImpact(g, strike, a) {
  const p = g.player, tail = tailMove(g)
  const len = chainLength(g) * (tail.thrust ?? 1)
  const w = tail.slamW ?? DAMAGE.slamHalfWidth
  const bx = p.x + Math.sin(a) * len, bz = p.z + Math.cos(a) * len
  const blade = g.corpses.find((c) => c.relic === 'guillotine')
  const r = Math.max(tail.slamR ?? 0, blade ? 2.4 : 0) * (blade && tail.slamR ? 1.35 : 1)
  emit(g, 'slam', bx, bz, { a, len, w: w * 2, weight: p.weight, tail: p.tail, r })
  if (r) breakShields(g, bx, bz, r)
  for (const e of g.enemies.slice()) {
    if (strike.hit.has(e.id) || e.y < -0.8 || e.hp <= 0) continue
    const { d, t } = segDist(e.x, e.z, p.x, p.z, bx, bz)
    const direct = d < w + e.r || (r > 0 && Math.hypot(e.x - bx, e.z - bz) < r + e.r)
    if (!direct && !tail.quake) continue
    strike.hit.add(e.id)
    const i = clamp(Math.floor(((t * len) / (tail.thrust ?? 1) - g.chain.base) / CHAIN.per), 0, g.corpses.length - 1)
    const c = g.corpses[i] || null
    if (direct && e.shield) {
      e.shield = false
      emit(g, 'shieldBreak', e.x, e.z, { id: e.id })
    }
    const dmg = DAMAGE.slam * chainPower(g, c) * (0.7 + 0.5 * t) * (tail.slamMul ?? 1) * (direct ? 1 : tail.quake)
    const out = angleOf(e.x - p.x, e.z - p.z)
    const kill = blade && direct && executes(g, e)
    const done = damageEnemy(g, e, kill ? e.hp : dmg, {
      source: 'slam', raw: kill, isTail: i === g.corpses.length - 1, crit: !!kill, n: strike.n + 1, kx: Math.sin(out) * 6, kz: Math.cos(out) * 6, down: direct ? 1.1 : 0.6,
      burn: hasGear(g, 'redhot') || tail.ignite ? 2.5 : 0,
    })
    countHit(g, strike, done)
    if (c && direct) wearCorpse(g, c, 1.5)
    if (blade && direct && executes(g, e)) damageEnemy(g, e, e.hp, { source: 'slam', crit: true, raw: true })
  }
  hitProps(g, strike, { ax: p.x, az: p.z, bx, bz, w, r })
  const last = g.corpses.at(-1)
  if (tail.slamPool) addZone(g, 'poison', bx, bz, r, 4)
  if (tail.slamWear) {
    emit(g, 'burst', bx, bz, { kind: 'fire', relic: null, r })
    wearCorpse(g, last, tail.slamWear)
  }
  crumbleBroken(g)
}

// ── 玩家受傷 ─────────────────────────────

function staggerPlayer(g) {
  const p = g.player
  bounceChain(g)
  finishStrike(g, p.strike)
  p.strike = null
  p.act = 'stagger'
  p.actT = 0
  p.actDur = 0.42
  p.step = 0
}

/** x,z＝攻擊來源，用來判斷是不是從背後來 */
export function hurtPlayer(g, dmg, by, x, z, { heavy = false, sx = x, sz = z, move = null } = {}) {
  const p = g.player
  if (p.inv > 0 || p.hp <= 0 || g.phase === 'dead' || g.phase === 'win') return false
  // 舉著盾屍蓄力：正面 140° 全擋
  if (p.act === 'charge' && p.special === 'shield' && Math.abs(wrap(angleOf(x - p.x, z - p.z) - p.a)) < SPECIAL.shield.arc / 2) {
    p.blocked += dmg
    p.inv = 0.12
    p.vx -= Math.sin(p.a) * 3
    p.vz -= Math.cos(p.a) * 3
    emit(g, 'guard', p.x + Math.sin(p.a), p.z + Math.cos(p.a), { dmg: Math.round(dmg), total: Math.round(p.blocked) })
    return false
  }
  const behind = Math.abs(wrap(angleOf(x - p.x, z - p.z) - p.a)) > Math.PI / 3
  const last = g.corpses.at(-1)
  const guard = behind && last?.shield ? last : null
  if (guard) {
    guard.shield = false
    p.inv = PLAYER.hurtInv
    emit(g, 'saved', p.x, p.z, { id: guard.id })
    return false
  }
  dmg = Math.round(dmg)
  if (g.lapOn) dmg = Math.min(2, p.hp - 1)
  if (dmg <= 0) return false
  p.hp = Math.max(0, p.hp - dmg)
  p.inv = PLAYER.hurtInv
  p.streak = Math.floor(p.streak * 0.7)
  p.flow = 0
  emit(g, 'hurt', p.x, p.z, { dmg, hp: p.hp, sx, sz })
  if (p.hp <= 0) {
    p.act = 'dead'
    p.actT = 0
    p.actDur = 1
    p.strike = null
    g.phase = 'dead'
    g.preview = null
    emit(g, 'dead', p.x, p.z, { by, move })
    return true
  }
  const a = angleOf(p.x - x, p.z - z)
  p.vx += Math.sin(a) * (heavy ? 13 : 4)
  p.vz += Math.cos(a) * (heavy ? 13 : 4)
  // 小傷不打斷出招，操作不會黏住；重擊才會
  if (heavy || p.act === 'idle' || p.act === 'run' || p.act === 'charge') {
    p.charge = 0
    p.aura = null
    if (heavy || p.act === 'charge') { bounceChain(g); finishStrike(g, p.strike); p.strike = null }
    p.act = 'hurt'
    p.actT = 0
    p.actDur = heavy ? 0.4 : 0.16
  }
  return true
}
