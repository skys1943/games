// 屍體：掛上鏈、換屍、碎裂、脫鏈、地上的屍體。
import { CHAIN, DAMAGE, GRADE, KINDS } from './data.js'
import { chainLength, refreshLoad, resizeChain } from './chain.js'
import { avoidHazards, collideWorld, dist, emit, hasGear, nextId, segDist } from './util.js'
import { growth } from './combat.js'
import { burstAt } from './burst.js'

const HOOK_FREEZE = 0.03

export function makeCorpse(g, kind, opts = {}) {
  const k = KINDS[kind]
  const relic = opts.relic || null
  const wear = k.wear * (relic ? 3 : 1)
  return {
    id: opts.id ?? nextId(g), kind, relic, name: opts.name || k.name,
    x: opts.x ?? 0, y: opts.y ?? 0.2, z: opts.z ?? 0, a: opts.a ?? 0, roll: 0,
    hp: opts.hp ?? wear, hpMax: opts.hpMax ?? wear, weight: k.weight + (relic ? 1 : 0),
    vx: 0, vz: 0, speed: 0, shield: opts.shield ?? kind === 'shield', fresh: 0,
    forever: !!opts.forever, ox: 0, oy: 0, oz: 0, slide: 0, slideDur: 0, px: 0, pz: 0, drip: 0, flying: false, burning: opts.burning ?? 0, buried: opts.buried ?? null, grade: opts.grade ?? (opts.forever ? 1 : GRADE[g.stage?.index ?? 0]),
  }
}

/** 有自己招式的人：不是普通骨兵 */
const special = (c) => c.kind !== 'bone' || !!c.relic || !!c.buried

/**
 * 掛上鏈。silent＝開局配置，不發事件。
 * 普通骨兵會滑到特殊的人前面，你挑的招才留得住；tail＝硬要當尾端（扯著換人時）
 */
export function attach(g, corpse, { silent = false, tail = false } = {}) {
  // 勝利後砍鏈人固定當尾端，讓你一路甩著他
  const last = g.corpses.at(-1)
  const slip = last && ((g.lapOn && last.kind === 'butcher') || (!tail && !special(corpse) && special(last)))
  if (slip) g.corpses.splice(-1, 0, corpse)
  else g.corpses.push(corpse)
  corpse.flying = true
  if (hasGear(g, 'freshhook') && !silent) corpse.fresh = 3
  resizeChain(g)
  if (silent) {
    corpse.slide = 0
    corpse.flying = false
    return
  }
  emit(g, 'hook', corpse.x, corpse.z, { id: corpse.id, kind: corpse.kind, relic: corpse.relic, name: corpse.name })
  g.freeze = Math.max(g.freeze, HOOK_FREEZE)
}

export const unbreakable = (g, c) => c.forever || c.kind === 'butcher' || hasGear(g, 'coffin')

/** 移除鏈上一具並調整鏈長 */
export function detach(g, index) {
  const [c] = g.corpses.splice(index, 1)
  resizeChain(g)
  return c
}

export function wearCorpse(g, c, amount = 1) {
  if (unbreakable(g, c)) return
  c.hp -= (amount * (hasGear(g, 'light') ? 1.7 : 1)) / (g.stats?.wear ?? 1)
}

/** 出招判定都算完才拆掉見底的屍體，避免判定途中鏈子變短 */
export function crumbleBroken(g) {
  for (let i = g.corpses.length - 1; i >= 0; i--) {
    const c = g.corpses[i]
    if (c.hp > 0 || unbreakable(g, c)) continue
    detach(g, i)
    crumble(g, c, 1)
  }
}

export function crumble(g, c, power) {
  emit(g, 'crumble', c.x, c.z, { id: c.id, kind: c.kind })
  const r = DAMAGE.crumbleR * (hasGear(g, 'light') ? 2 : 1)
  burstAt(g, c.x, c.z, r, DAMAGE.crumble * power * growth(g), { source: 'crush', knock: 5 })
}

export function dropLoose(g, c, dur = DAMAGE.looseTime, extra = {}) {
  g.loose.push({ id: c.id, kind: c.kind, relic: c.relic, name: c.name, x: c.x, y: 0, z: c.z, a: c.a || 0, t: 0, dur, hp: c.hp, hpMax: c.hpMax, shield: c.shield, buried: c.buried, grade: c.grade, forever: c.forever, rise: false, ...extra })
  if (g.loose.length > 16) g.loose.shift()
}

const fromLoose = (g, l) => makeCorpse(g, l.kind, l)

/** 還能掛幾具；正在飛回來的那具要先留位子 */
export const freeSlots = (g) => g.player.cap - g.corpses.length - g.thrown.filter((o) => o.returning).length

/** 剛死的敵人怎麼處理：鉤上、擠碎最前面、留在地上 */
export function claimBody(g, e) {
  const p = g.player
  const c = makeCorpse(g, e.kind, { id: e.id, relic: e.relic, name: e.name, x: e.x, y: e.y + 0.4, z: e.z, a: e.a, shield: e.kind === 'shield' })
  const near = dist(p, e) < Math.max(DAMAGE.hookRange, chainLength(g) + 1)
  if (e.kind === 'butcher') {
    if (g.corpses.length >= p.cap) dropLoose(g, detach(g, weakestIndex(g)))
    attach(g, c)
    return 'hook'
  }
  if (near && freeSlots(g) > 0) {
    attach(g, c)
    return 'hook'
  }
  if (near && hasGear(g, 'greedy')) {
    const first = g.corpses.findIndex((o) => !o.forever && o.kind !== 'butcher')
    if (first >= 0) {
      const old = detach(g, first)
      attach(g, c)
      crumble(g, old, 1.6)
      return 'hook'
    }
  }
  dropLoose(g, c, e.relic ? 40 : DAMAGE.looseTime)
  return 'loose'
}

/** 最破的那具；「第一個」只有在他是唯一一具時才能換掉（空棺） */
export function weakestIndex(g) {
  let best = -1, worst = Infinity
  const plain = g.corpses.some((c) => !c.relic && !c.forever && c.kind !== 'butcher')
  g.corpses.forEach((c, i) => {
    if (c.kind === 'butcher' || (c.forever && g.corpses.length > 1)) return
    if (plain && c.relic) return // 還有普通屍體時，不會拿名器去換
    const v = c.hp / c.hpMax
    if (v < worst) { worst = v; best = i }
  })
  return best
}

/** 扯過地上的屍體：有空位就鉤上，滿了就接成新尾端，最破的那具碎掉 */
export function grabAlong(g, ax, az, bx, bz) {
  const p = g.player
  for (let i = g.loose.length - 1; i >= 0; i--) {
    const l = g.loose[i]
    if (segDist(l.x, l.z, ax, az, bx, bz).d > 1.25 || g.grabbed.has(l.id)) continue
    if (freeSlots(g) > 0) {
      g.loose.splice(i, 1)
      attach(g, fromLoose(g, l))
      continue
    }
    const w = weakestIndex(g)
    if (w < 0) continue
    g.loose.splice(i, 1)
    const old = detach(g, w)
    g.grabbed.add(l.id)
    attach(g, fromLoose(g, l), { tail: true }) // 他成為新的尾端
    crumble(g, old, 1)
    emit(g, 'swap', l.x, l.z, { id: l.id, kind: l.kind })
    return // 一次扯最多換一具，不會連續換亂
  }
}

export function updateLoose(g, dt, onRise) {
  for (let i = g.loose.length - 1; i >= 0; i--) {
    const l = g.loose[i]
    l.t += dt
    avoidHazards(g, l, 0.5, 0.15)
    collideWorld(g, l, 0.6, 0.15) // 甩出場外的屍體滑回場內，才撿得到
    if (l.t >= l.dur) {
      g.loose.splice(i, 1)
      if (l.rise) onRise(g, l)
      continue
    }
    if (!l.rise && l.t > 0.35 && freeSlots(g) > 0 && dist(l, g.player) < 2.6 && g.phase !== 'dead') {
      g.loose.splice(i, 1)
      attach(g, fromLoose(g, l))
    }
  }
}

/** 斧頭劈在第 node 個節點：斷點之後的屍體脫鏈，2 秒後站起來 */
export function cutChain(g, node) {
  const from = g.corpses.findIndex((c, i) => CHAIN.baseSegs + CHAIN.perSegs * i + 2 >= node && !c.forever)
  if (from < 0 || hasGear(g, 'coffin')) return 0
  const cut = g.corpses.splice(from)
  resizeChain(g)
  for (const c of cut) dropLoose(g, c, 2, { rise: true })
  emit(g, 'cut', cut[0].x, cut[0].z, { index: from, n: cut.length })
  return cut.length
}

/** 換裝後套用上限；空棺只留最好的那一具 */
export function applyCap(g) {
  refreshLoad(g)
  const p = g.player
  if (hasGear(g, 'coffin') && g.corpses.length > 1) {
    const score = (c) => (c.relic ? 10 : 0) + c.weight + c.hp / c.hpMax
    const best = g.corpses.reduce((a, b) => (score(b) > score(a) ? b : a))
    for (const c of g.corpses) if (c !== best) dropLoose(g, c)
    g.corpses = [best]
  }
  while (g.corpses.length > p.cap) dropLoose(g, g.corpses.pop())
  resizeChain(g)
}
