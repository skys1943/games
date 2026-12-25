// 平衡機器人與單元測試共用的駕駛。每個工廠回傳 (g) => cmd。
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

/** 朝最近的人亂按掃；站著不走位、不扯 */
export function spam() {
  return (g) => {
    const { e } = nearest(g)
    const [ax, az] = e ? toward(g.player, e) : [0, 1]
    return { mx: 0, mz: 0, ax, az, swing: !!e, yank: false, hurl: false }
  }
}

/** 一直繞圈加掃 */
export function circle() {
  return (g) => {
    const { e } = nearest(g)
    const [ax, az] = e ? toward(g.player, e) : [0, 1]
    const p = g.player
    const [ox, oz] = unit(p.x, p.z)
    const pull = (Math.hypot(p.x, p.z) - 5.5) * 0.5
    const [mx, mz] = unit(-oz - ox * pull, ox - oz * pull)
    return { mx, mz, ax, az, swing: !!e && range(e, p) < 7, yank: false, hurl: false }
  }
}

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
  for (const o of g.arena.props) if (Math.hypot(o.x - x, o.z - z) < o.r + 0.6) v += 2
  return v
}

/** 往 (dx,dz) 走之後，鏈子還有多少節留在斬擊線上 */
function chainRisk(g, w, dx, dz) {
  if (w.t < 0.25) return 0
  let v = 0
  g.chain.nodes.forEach((n, i) => { if (i > 4 && inWarn(w, n.x + dx * 0.8, n.z + dz * 0.8, 0.2)) v += 0.5 })
  return Math.min(v, 3)
}

/** 鏈尾這具最適合砸誰；不划算就回傳 null */
function hurlTarget(g) {
  const p = g.player, tail = g.corpses.at(-1)
  if (tail.kind === 'butcher' || (tail.relic && tail.relic !== 'soulsickle')) return null
  const reach = 1.7 + 1.05 * g.corpses.length
  const near = (o, r) => g.enemies.filter((e) => range(e, o) < r).length
  let best = null, score = 0
  for (const o of g.enemies) {
    const d = range(o, p)
    if (d < 2.5 || d > 10) continue
    const ranged = o.kind === 'archer' || o.kind === 'fire'
    let v = ranged && d > reach ? 1.5 : 0
    if (tail.kind === 'fire') v += near(o, 3.3) * 0.5 + (o.shield ? 1 : 0)
    else if (tail.kind === 'bloat') v += near(o, 3.4) * 0.45
    else if (tail.kind === 'archer') v += g.enemies.filter((e) => e.kind === 'archer' || e.kind === 'fire').length * 0.8
    else if (tail.kind === 'spear') v -= 0.6 // 留在鏈尾比較有用
    else v += near(o, 2) * 0.35
    if (tail.hp < tail.hpMax * 0.35) v += 0.5
    if (v > score) { score = v; best = o }
  }
  return score >= 1.4 ? best : null
}

/** 扯這個方向能不能順路換到更好的屍體 */
function swapValue(g, x, z, a) {
  const worst = Math.min(...g.corpses.filter((c) => !c.forever).map((c) => c.hp / c.hpMax), 1)
  let v = 0
  for (const l of g.loose) {
    const dx = l.x - x, dz = l.z - z
    const along = dx * Math.sin(a) + dz * Math.cos(a)
    if (along < 0 || along > 4.4 || Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) > 1.1) continue
    v = Math.max(v, (l.relic ? 2 : 0) + (l.rise ? 1.5 : 0) + (1 - worst) + ({ spear: 0.7, fire: 0.6, bloat: 0.7, shield: g.boss ? 1.2 : 0.5 }[l.kind] || 0))
  }
  return v
}

/** 看盾用扯、看預警躲、弓手用擲；預警出現 0.2 秒後才看得到，不是完美玩家 */
export function smart({ react = 11, picky = true } = {}) {
  let hold = 0, plan = { mx: 0, mz: 0 }, tick = 0
  return (g) => {
    const p = g.player, { e, d } = nearest(g)
    tick++
    if (!e) {
      const [mx, mz] = Math.hypot(p.x, p.z) > 2 ? toward(p, { x: 0, z: 0 }) : [0, 0]
      return { mx, mz, ax: 0, az: 1 }
    }
    let target = e
    const reach = 1.7 + 1.05 * g.corpses.length
    const boss = g.enemies.find((o) => o.kind === 'butcher')
    if (boss && d > 3) target = boss
    let [ax, az] = toward(p, target)
    const td = range(p, target)
    const cmd = { mx: 0, mz: 0, ax, az, swing: false, yank: false, hurl: false }
    // 走位：每隔幾步挑一個方向，兼顧安全與距離
    if (--hold <= 0) {
      hold = react
      const want = boss && target === boss ? (boss.act === 'stuck' || boss.act === 'down' ? 2.6 : Math.max(4.4, reach * 0.85)) : Math.max(2.1, reach * 0.62)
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
    const heavy = ['fire', 'bloat', 'shield'].includes(g.corpses.at(-1)?.kind)
    if (picky && boss && heavy && boss.act === 'windup' && boss.actT > 0.2 && range(boss, p) < 9.5 && g.corpses.length >= 2) {
      ;[cmd.ax, cmd.az] = toward(p, boss)
      cmd.hurl = true
      return cmd
    }
    const throwAt = picky && !(boss && heavy) && here < 3 && g.corpses.length >= 3 ? hurlTarget(g) : null
    if (throwAt) {
      ;[cmd.ax, cmd.az] = toward(p, throwAt)
      cmd.hurl = true
      return cmd
    }
    cmd.swing = td < reach + 0.6 && here < 3 && !(frontShield && p.step !== 2 && p.yankCd < 0.3)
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

export const BOTS = { spam, circle, kite, lazy, smart }

/** 跑完一局，回傳統計 */
export function playRun(botName, { seed = 1, limit = 600, ...opts } = {}) {
  const g = createGame({ seed, ...opts })
  const bot = BOTS[botName]()
  const out = { win: false, lost3: 0, deadWave: 0, by: null, kills: 0, t: 0, hurt: {}, cleared: 0, big: 0, chops: 0, cuts: 0, peak: {} }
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
