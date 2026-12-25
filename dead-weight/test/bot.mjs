// 平衡機器人與單元測試共用的駕駛。每個工廠回傳 (g) => cmd。
import { damageMul, statsOf } from '../src/sim/loot.js'
import { hazardEdge } from '../src/sim/util.js'
import { STEP, chooseGear, createGame, drain, step } from '../src/sim/index.js'

const unit = (x, z) => { const d = Math.hypot(x, z) || 1; return [x / d, z / d] }
const toward = (p, e) => unit(e.x - p.x, e.z - p.z)
const range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const angle = (x, z) => Math.atan2(x, z)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function nearest(g) {
  let best = null, bd = Infinity
  for (const e of g.enemies) {
    const d = range(e, g.player)
    if (d < bd) { bd = d; best = e }
  }
  return { e: best, d: bd }
}

/** 機器人自己的固定亂數，和規則的亂數分開 */
function dice(seed = 1) { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647 }

/** 連點：每 0.15 秒按一下，不看時機 */
const mash = (want, tick) => want && tick % 9 < 4

/** 看著收招窗重新按下，rate 是按準的機率；沒按準就等收完再按 */
function timedSwing(rate) {
  const roll = dice(77)
  let wait = -1, last = false
  return (g, want) => {
    const p = g.player
    let press = false
    if (last || !want) press = false
    else if (p.act === 'sweep' || p.act === 'slam' || p.flowT !== null) {
      if (p.flowT === null) wait = -1
      else {
        if (wait === -1) wait = roll() < rate ? 1 + Math.floor(roll() * 4) : 99
        if (wait-- === 0) press = true
      }
    } else if (p.act !== 'yank') press = true
    last = press
    return press
  }
}

/** 朝最近的人連點掃；站著不走位、不扯 */
export function spam() {
  let tick = 0
  return (g) => {
    const { e } = nearest(g)
    const [ax, az] = e ? toward(g.player, e) : [0, 1]
    return { mx: 0, mz: 0, ax, az, swing: mash(!!e, tick++), yank: false, hurl: false }
  }
}

/** 一直繞圈加掃；circle 用連點，holdcircle 按住不放 */
export function circle({ hold = false, whirl = false } = {}) {
  let tick = 0
  return (g) => {
    const { e } = nearest(g)
    const [ax, az] = e ? toward(g.player, e) : [0, 1]
    const p = g.player
    const [ox, oz] = unit(p.x, p.z)
    const pull = (Math.hypot(p.x, p.z) - 5.5) * 0.5
    const [mx, mz] = unit(-oz - ox * pull, ox - oz * pull)
    return { mx, mz, ax, az, swing: whirl ? tick++ % 80 < 75 : hold ? !!e : mash(!!e && range(e, p) < 7, tick++), yank: false, hurl: false }
  }
}

export const holdcircle = () => circle({ hold: true })

/** 繞圈，按住 1.25 秒就放開，不管有沒有人、滿了沒 */
export const whirlcircle = () => circle({ whirl: true })

function inWarn(w, x, z, pad) {
  const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz)
  if (w.shape === 'circle') return d < w.r + pad
  if (w.shape === 'cone') return d < w.r + pad && Math.abs(wrap(angle(dx, dz) - w.a)) < w.arc / 2 + pad / Math.max(0.6, d)
  const along = dx * Math.sin(w.a) + dz * Math.cos(w.a), off = Math.abs(dx * Math.cos(w.a) - dz * Math.sin(w.a))
  return along > -pad && along < w.len + pad && off < w.w / 2 + pad
}

/** 某個位置有多危險；0＝安全 */
function danger(g, x, z) {
  let v = 0
  for (const w of g.warns) if (w.t > 0.2 && inWarn(w, x, z, 0.5)) v += 3 + (w.t / w.dur) * 3
  for (const o of g.zones) if (o.foe && Math.hypot(o.x - x, o.z - z) < o.r + 0.4) v += 3
  for (const s of g.shots) {
    if (s.kind === 'pot') continue
    const dx = x - s.x, dz = z - s.z
    if (s.kind === 'axe') { if (Math.hypot(dx, dz) < 2.6) v += 5; continue }
    const along = dx * Math.sin(s.a) + dz * Math.cos(s.a)
    if (along > 0 && along < 6 && Math.abs(dx * Math.cos(s.a) - dz * Math.sin(s.a)) < 0.8) v += 4
  }
  const lx = g.arena.hw - 1.2, lz = g.arena.hh - 1.2
  if (Math.abs(x) > lx || Math.abs(z) > lz) v += 1.5
  for (const o of g.arena.props) if (o.state !== 'broken' && Math.hypot(o.x - x, o.z - z) < o.r + 0.6) v += 2
  for (const h of g.arena.hazards) { const { d } = hazardEdge(h, x, z); if (d < 0.7) v += d < 0 ? 12 : 4 }
  return v
}

/** 往 (dx,dz) 走之後，鏈子還有多少節留在斬擊線上 */
function chainRisk(g, w, dx, dz) {
  if (w.t < 0.25) return 0
  let v = 0
  g.chain.nodes.forEach((n, i) => { if (i > 4 && inWarn(w, n.x + dx * 0.8, n.z + dz * 0.8, 0.2)) v += 0.5 })
  return Math.min(v, 3)
}

/** 眼前這個局面，尾端掛誰的招最好用 */
function tailNeed(g, kind) {
  const p = g.player
  const boss = g.enemies.some((e) => e.kind === 'butcher')
  const shields = g.enemies.filter((e) => e.shield && range(e, p) < 8).length
  const ranged = g.enemies.filter((e) => (e.kind === 'archer' || e.kind === 'fire') && range(e, p) > 5).length
  const crowd = g.enemies.filter((e) => range(e, p) < 6).length
  if (boss) return { bone: 1.1, spear: 0.9, shield: 2.2, archer: 0.9, bloat: 1.2, fire: 1.5 }[kind] || 0
  return {
    bone: 0.6, spear: 0.8 + shields * 0.4 + ranged * 0.15, shield: 1 + shields * 0.5 + ranged * 0.25 + crowd * 0.08,
    archer: 0.3 + ranged * 0.5 + crowd * 0.12, bloat: crowd * 0.22, fire: 0.3 + crowd * 0.2,
  }[kind] || 0
}

/** 該不該把尾端擲出去、擲誰：炸得值，或是底下那具更合用 */
function hurlTarget(g) {
  const p = g.player, tail = g.corpses.at(-1), next = g.corpses.at(-2)
  if (tail.kind === 'butcher' || (tail.relic && tail.relic !== 'soulsickle')) return null
  if (tail.kind === 'shield' && tail.hp > 3) return null // 盾留著：拍人、打回飛箭
  const near = (o, r) => g.enemies.filter((e) => range(e, o) < r).length
  const reveal = tailNeed(g, next.kind) - tailNeed(g, tail.kind)
  const worn = tail.hp < tail.hpMax * 0.35 ? 0.8 : 0
  let best = null, score = 0
  for (const o of g.enemies) {
    const d = range(o, p)
    if (d < 2.5 || d > 10) continue
    let v = { fire: near(o, 3.3) * 0.45, bloat: near(o, 3.4) * 0.4, archer: g.enemies.filter((e) => e.kind === 'archer' || e.kind === 'fire').length * 0.6 }[tail.kind] ?? near(o, 2) * 0.3
    if ((o.kind === 'archer' || o.kind === 'fire') && d > 5.5) v += 0.7
    if (v > score) { score = v; best = o }
  }
  return score + worn + reveal >= 1.7 ? best : null
}

/** 扯這個方向能不能順路換到更合用的尾端 */
function swapValue(g, x, z, a) {
  const now = tailNeed(g, g.player.tail)
  let v = 0
  for (const l of g.loose) {
    const dx = l.x - x, dz = l.z - z
    const along = dx * Math.sin(a) + dz * Math.cos(a)
    if (along < 0 || along > 4.4 || Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) > 1.1) continue
    v = Math.max(v, (l.relic ? 2 : 0) + (l.rise ? 1.5 : 0) + (tailNeed(g, l.kind) - now) * 1.5)
  }
  return v
}

/** 看盾用扯、看預警躲、弓手用擲；預警出現 0.2 秒後才看得到，不是完美玩家 */
export function smart(opts = {}) {
  const think = smartMoves(opts), timed = timedSwing(0.7), hold = specialUser(opts.special ?? 0.7)
  return (g) => {
    const cmd = think(g)
    const want = !!cmd.swing
    if (hold(g, cmd)) return cmd
    cmd.swing = timed(g, want)
    return cmd
  }
}

/** 這個方向的直線上有幾人 */
const onLine = (g, a, len, w) => g.enemies.filter((e) => {
  const dx = e.x - g.player.x, dz = e.z - g.player.z
  const along = dx * Math.sin(a) + dz * Math.cos(a)
  return along > 0 && along < len && Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < w + e.r
}).length

/** 尾端是誰，就看他的絕招現在能打到幾人；回傳 {n, a, ar} */
function specialAim(g) {
  const p = g.player, kind = p.tail ?? 'bone', len = 1.7 + 1.05 * g.corpses.length
  const near = (x, z, r) => g.enemies.filter((e) => Math.hypot(e.x - x, e.z - z) < r + e.r).length
  let best = { n: 0, a: p.aim, ar: 1 }
  const boss = g.enemies.find((e) => e.kind === 'butcher')
  if (kind === 'bone') best.n = g.enemies.some((e) => e.shield && range(e, p) < len + 1) ? 0 : near(p.x, p.z, len) // 骨兵掄圓會被盾彈回
  else if (kind === 'butcher') best.n = near(p.x, p.z, 30)
  else if (kind === 'fire') best.n = near(p.x, p.z, 4.6)
  else for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    if (kind === 'spear') {
      if (danger(g, p.x + Math.sin(a) * 6.5, p.z + Math.cos(a) * 6.5) > 2) continue
      const n = onLine(g, a, 7 + len, 0.75)
      if (n > best.n) best = { n, a, ar: 1 }
    } else if (kind === 'shield') {
      const n = g.enemies.filter((e) => range(e, p) < 6 && Math.abs(wrap(angle(e.x - p.x, e.z - p.z) - a)) < 1.2).length
      if (n > best.n) best = { n, a, ar: 1 }
    } else for (const ar of [0, 0.3, 0.6, 1]) {
      const d = kind === 'bloat' ? Math.min(len, 4 + ar * 6) : 4 + ar * 6
      const n = near(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, kind === 'bloat' ? 4 : 2.6)
      if (n > best.n) best = { n, a, ar }
    }
  }
  if (boss && range(boss, p) < 6) best.n += boss.act === 'stuck' || boss.act === 'down' ? 3 : 0.5
  return best
}

/** 人夠多就按住蓄力；rate＝看準滿蓄那一瞬放開的機率。危險時交給走位去扯開 */
function specialUser(rate) {
  const roll = dice(41)
  let on = 0, wait = 0, cool = 0
  return (g, cmd) => {
    const p = g.player
    cool--
    if (!on) {
      if (cool > 0 || cmd.yank || cmd.hurl || p.act === 'yank' || !g.enemies.length) return false
      const boss = g.enemies.find((e) => e.kind === 'butcher')
      if (boss && !['stuck', 'down'].includes(boss.act)) return false // 頭目站著時不敢原地蓄力
      const { n } = specialAim(g)
      if (n < 3) { cool = 12; return false }
      on = 1
      wait = roll() < rate ? 2 + Math.floor(roll() * 8) : 16 + Math.floor(roll() * 12)
      p.botStart = g.t
    }
    if (cmd.yank || p.act === 'hurt' || p.act === 'stagger' || g.t - p.botStart > 3) { on = 0; cool = 90; return false }
    const aim = specialAim(g)
    cmd.ax = Math.sin(aim.a)
    cmd.az = Math.cos(aim.a)
    cmd.ar = aim.ar
    cmd.hurl = false
    cmd.swing = true
    if (p.act === 'charge' && p.charge >= 1 && --wait <= 0) {
      cmd.swing = false
      on = 0
      cool = 100
    }
    return true
  }
}

function smartMoves({ react = 11, picky = true } = {}) {
  let hold = 0, plan = { mx: 0, mz: 0 }, tick = 0
  return (g) => {
    const p = g.player, { e, d } = nearest(g)
    tick++
    if (!e) {
      const rest = g.arena.hazards.length ? { x: 0, z: 5.5 } : { x: 0, z: 0 } // 場中有坑就在旁邊等
      const [mx, mz] = range(p, rest) > 2 ? walkTo(g, rest, 1) : [0, 0]
      return { mx, mz, ax: 0, az: 1 }
    }
    let target = e
    // 認得尾端是誰的人，會照他的招站位
    const extra = picky ? { spear: 1.4, archer: 3 }[p.tail] || 0 : 0
    const reach = 1.7 + 1.05 * g.corpses.length + extra
    const boss = g.enemies.find((o) => o.kind === 'butcher')
    if (boss && d > 3) target = boss
    let [ax, az] = toward(p, target)
    const td = range(p, target)
    const cmd = { mx: 0, mz: 0, ax, az, swing: false, yank: false, hurl: false }
    // 走位：每隔幾步挑一個方向，兼顧安全與距離
    if (--hold <= 0) {
      hold = react
      const want = boss && target === boss ? (boss.act === 'stuck' || boss.act === 'down' ? 2.6 : Math.max(4.4, (reach - extra) * 0.85)) : Math.max(2.1, reach * 0.62)
      let best = Infinity
      for (let i = -1; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, k = i < 0 ? 0 : 1
        const x = p.x + Math.sin(a) * 1.7 * k, z = p.z + Math.cos(a) * 1.7 * k
        let v = danger(g, x, z) + danger(g, p.x + Math.sin(a) * 0.8 * k, p.z + Math.cos(a) * 0.8 * k) * 0.6
        v += Math.abs(Math.hypot(x - target.x, z - target.z) - want) * 0.5
        for (const o of g.enemies) v += Math.max(0, 1.9 - Math.hypot(o.x - x, o.z - z)) * 0.9
        for (const w of g.warns) if (w.chain) v += chainRisk(g, w, x - p.x, z - p.z)
        v += Math.hypot(x, z) * 0.03
        if (v < best) { best = v; plan = { mx: Math.sin(a) * k, mz: Math.cos(a) * k } }
      }
    }
    cmd.mx = plan.mx
    cmd.mz = plan.mz
    const here = danger(g, p.x, p.z)
    const late = g.warns.some((w) => w.t > w.dur * 0.68 && inWarn(w, p.x, p.z, 0.25))
    // 盾屍當尾端：飛來的東西用掃打回去
    if (picky && p.tail === 'shield') {
      const s = g.shots.find((o) => !o.mine && o.kind !== 'pot' && range(o, p) < (o.kind === 'axe' ? 6.5 : 5))
      if (s) { [cmd.ax, cmd.az] = toward(p, s); cmd.swing = true; return cmd }
    }
    if (tick % 4) { cmd.swing = td < reach + 0.6 && here < 3; return cmd }
    // 躲不掉才用扯閃
    if (p.yankCd <= 0 && late) {
      let best = Infinity
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        const v = danger(g, p.x + Math.sin(a) * 4.4, p.z + Math.cos(a) * 4.4) + danger(g, p.x + Math.sin(a) * 2.2, p.z + Math.cos(a) * 2.2) * 0.3
        if (v < best) { best = v; cmd.mx = Math.sin(a); cmd.mz = Math.cos(a) }
      }
      cmd.yank = true
      return cmd
    }
    const frontShield = target.shield && td < reach + 1
    if (p.yankReady && here < 3) {
      // 滿扯會打到幾個人？盾兵與頭目加分
      let best = 0, dir = 0
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        const ex = p.x + Math.sin(a) * 4.4, ez = p.z + Math.cos(a) * 4.4
        if (danger(g, ex, ez) > 2 || Math.abs(ex) > g.arena.hw - 1 || Math.abs(ez) > g.arena.hh - 1) continue
        let v = 0
        for (const o of g.enemies) {
          const dx = o.x - p.x, dz = o.z - p.z
          const along = dx * Math.sin(a) + dz * Math.cos(a), off = Math.abs(dx * Math.cos(a) - dz * Math.sin(a))
          if (off < 0.9 && along > -1 && along < 4 + reach) v += o.shield ? 2.5 : o.kind === 'butcher' ? 2.5 : 1
        }
        if (picky) v += swapValue(g, p.x, p.z, a)
        if (v > best) { best = v; dir = a }
      }
      if (best >= 2.5) {
        cmd.mx = Math.sin(dir)
        cmd.mz = Math.cos(dir)
        cmd.yank = true
        return cmd
      }
    }
    const keep = g.corpses.at(-1)?.kind === 'shield' // 留著打落飛斧
    const heavy = !keep && ['fire', 'bloat', 'shield'].includes(g.corpses.at(-1)?.kind)
    if (picky && boss && heavy && boss.act === 'windup' && boss.actT > 0.18 && range(boss, p) < 9.5 && g.corpses.length >= 2) {
      ;[cmd.ax, cmd.az] = toward(p, boss)
      cmd.hurl = true
      return cmd
    }
    const throwAt = picky && !(boss && (heavy || keep)) && here < 3 && g.corpses.length >= 3 ? hurlTarget(g) : null
    if (throwAt) {
      ;[cmd.ax, cmd.az] = toward(p, throwAt)
      cmd.hurl = true
      return cmd
    }
    cmd.swing = td < reach + 0.6 && here < 3 && !(frontShield && !(picky && p.tail === 'shield') && p.step !== 2 && p.yankCd < 0.3)
    return cmd
  }
}

/** 會走位但不管鏈上是誰：從不擲、從不為了換屍改走位 */
export const lazy = () => smart({ picky: false })

/** 一直逃離人群，滿扯好了就往人堆扯回來；不掃不擲 */
export function kite() {
  return (g) => {
    const p = g.player
    let fx = -p.x * 0.05, fz = -p.z * 0.07
    for (const e of g.enemies) {
      const d = Math.max(0.5, range(e, p))
      fx += (p.x - e.x) / d ** 2.5
      fz += (p.z - e.z) / d ** 2.5
    }
    const [mx, mz] = unit(fx, fz)
    const cmd = { mx, mz, ax: mx, az: mz, swing: false, yank: false, hurl: false }
    const { e, d } = nearest(g)
    if (!e || !p.yankReady || d > 6) return cmd
    ;[cmd.mx, cmd.mz] = toward(p, e)
    cmd.yank = true
    return cmd
  }
}

export const BOTS = { spam, circle, holdcircle, whirlcircle, kite, lazy, smart }

/** 往某點走，繞開柱子與坑洞 */
function walkTo(g, to, stop = 0.4) {
  const p = g.player, d0 = range(to, p)
  if (d0 < stop) return [0, 0]
  let best = Infinity, dir = [0, 0]
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a)
    let v = Math.hypot(p.x + sx * 1.5 - to.x, p.z + sz * 1.5 - to.z)
    for (const k of [0.6, 1.5, 2.6]) {
      if (k > d0 + 0.5) continue
      const x = p.x + sx * k, z = p.z + sz * k
      for (const o of g.arena.props) if (o.state !== 'broken' && Math.hypot(o.x - x, o.z - z) < o.r + 0.55) v += 3
      for (const h of g.arena.hazards) if (hazardEdge(h, x, z).d < 0.5) v += 6
    }
    if (v < best) { best = v; dir = [sx, sz] }
  }
  return dir
}

/** 一套裝備大概多強：常用三招的平均倍率，生存類詞綴算一點分 */
export function kitValue(gears) {
  const s = statsOf(gears)
  const hit = (source, w, isTail) => w * damageMul(s, { source, isTail, tail: 'shield', corpses: 4, flow: 1, big: false })
  return hit('sweep', 0.35, true) + hit('sweep', 0.15, false) + hit('slam', 0.25, true) + hit('yank', 0.25, true) + s.leech * 0.15 + (s.elite - 1) * 0.3 + s.reach * 0.1 + (1 - s.yankCd) * 0.5 + s.relics.length * 0.15
}
const gainOf = (gears, gear) => kitValue(gears.filter((o) => o.slot !== gear.slot).concat(gear)) - kitValue(gears)

/** 第一幕的共同行為：清完場就挑比較強的裝備，然後走去撞門。所有機器人都會，差別只在打法 */
export function actPilot(fight) {
  let tick = 0, stuck = 0
  const skip = new Set()
  return (g) => {
    tick++
    const p = g.player
    const calm = !g.enemies.length && (g.phase === 'exit' || g.drops.length > 0)
    if (!calm) return fight(g)
    const cmd = { mx: 0, mz: 0, ax: 0, az: -1, swing: false, yank: false, hurl: false, use: false }
    const want = g.drops.filter((d) => !skip.has(d.id) && gainOf(p.gears, d.gear) > 0.05)
      .sort((a, b) => gainOf(p.gears, b.gear) - gainOf(p.gears, a.gear))[0]
    if (want) {
      ;[cmd.mx, cmd.mz] = walkTo(g, want, 0.5)
      cmd.use = g.near === want && tick % 10 === 0
      if (++stuck > 900) { skip.add(want.id); stuck = 0 }
      if (cmd.use) stuck = 0
      return cmd
    }
    stuck = 0
    if (g.phase !== 'exit') return cmd
    const door = g.stage.doors.find((d) => !d.open)
    if (!door) return cmd
    const at = { x: door.x, z: door.z + 2.6 }
    ;[cmd.mx, cmd.mz] = walkTo(g, at, 0.5)
    ;[cmd.ax, cmd.az] = toward(p, door)
    cmd.swing = range(at, p) < 1.2 && tick % 24 < 3
    return cmd
  }
}

/** 跑完整趟第一幕 */
export function playAct(botName, { seed = 1, limit = 1500, ...opts } = {}) {
  const g = createGame({ seed, mode: 'act1', ...opts })
  const bot = actPilot(BOTS[botName]())
  const out = { win: false, phase: '', stages: {}, route: [], lost: 0, by: null, move: null, big: 0, gears: 0, falls: 0 }
  let cur = null
  for (let i = 0; i < limit / STEP; i++) {
    step(g, bot(g))
    if (g.stage.id !== cur?.id) { cur = { id: g.stage.id, at: g.t, t: 0, peak: 0, lost: 0, hits: 0, dmg: 0 }; out.stages[cur.id] = cur; out.route.push(cur.id) }
    cur.t = g.t - cur.at
    cur.kit ??= kitValue(g.player.gears)
    if (g.boss) cur.kitBoss ??= kitValue(g.player.gears)
    for (const e of drain(g)) {
      if (e.type === 'hit' && !g.lapOn) { cur.peak = Math.max(cur.peak, e.dmg); if (['sweep', 'slam', 'yank'].includes(e.source)) { cur.hits++; cur.dmg += e.dmg } }
      if (e.type === 'hurt') { cur.lost += e.dmg; out.lost += e.dmg }
      if (e.type === 'multi' && e.n >= 5) out.big++
      if (e.type === 'dead') { out.by = e.by; out.move = e.move; out.died = g.stage.id + (g.boss ? '頭目' : g.wave) }
      if (e.type === 'equip') out.gears++
      if (e.type === 'fall' && e.who === 'enemy') out.falls++
      if (e.type === 'boss') cur.bossAt = g.t
      if (e.type === 'bossFall') { cur.bossT = g.t - cur.bossAt; out.boss = true }
    }
    if (g.phase === 'dead' || g.phase === 'win') break
  }
  return Object.assign(out, { win: g.phase === 'win', phase: g.phase, t: g.t, kills: g.kills, stats: g.stats, g })
}

/** 跑完一局，回傳統計 */
export function playRun(botName, { seed = 1, limit = 600, ...opts } = {}) {
  const g = createGame({ seed, mode: 'waves', ...opts })
  const bot = BOTS[botName]()
  const out = { win: false, lost3: 0, deadWave: 0, by: null, kills: 0, t: 0, hurt: {}, cleared: 0, big: 0, chops: 0, cuts: 0, flow: 0, flow3: 0, peak: {} }
  const maxSteps = limit / STEP
  for (let i = 0; i < maxSteps; i++) {
    if (g.phase === 'choose') chooseGear(g, seed % 3)
    step(g, bot(g))
    for (const e of drain(g)) {
      if (e.type === 'hurt') {
        if (!g.boss && g.wave <= 3) out.lost3 += e.dmg
        out.lost = (out.lost || 0) + e.dmg
      }
      if (e.type === 'multi' && e.n >= 5) out.big++
      if (e.type === 'warn' && e.chain) out.chops++
      if (e.type === 'flow') { out.flow++; if (e.n === 3) out.flow3++ }
      if (e.type === 'cut') out.cuts++
      if (e.type === 'hit' && g.phase === 'play') { const k = g.boss ? '頭目' : g.wave; out.peak[k] = Math.max(out.peak[k] || 0, e.dmg) }
      if (e.type === 'dead') out.by = e.by
      if (e.type === 'clear') out.cleared = e.n
      if (e.type === 'bossFall') { out.win = true; out.bossT = g.t - out.bossAt }
      if (e.type === 'boss') out.bossAt = g.t
    }
    if (g.phase === 'dead' || g.phase === 'win') break
  }
  Object.assign(out, { t: g.t, kills: g.kills, wave: g.wave, atBoss: !!g.boss, phase: g.phase, hp: g.player.hp, bestHit: g.bestHit })
  return out
}
