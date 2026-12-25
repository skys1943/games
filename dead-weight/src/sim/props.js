// 場景裡會動的東西：籠子、吊死的人、火盆、井、火溝、門。
import { chainLength } from './chain.js'
import { damageEnemy, hurtPlayer, killEnemy, removeWarns } from './combat.js'
import { dropLoose, makeCorpse } from './corpses.js'
import { spawnEnemy } from './enemies.js'
import { avoidHazards, emit, hazardEdge, segDist } from './util.js'

const FALL = { player: 15, elite: 0.3, trench: 0.35, trenchPlayer: 8, trenchEvery: 1.6 }

/**
 * 一招碰到可破壞的東西：每招每件只算一下。
 * area＝砸地或爆炸的範圍 {ax,az,bx,bz,w,r}；沒給就用鏈上屍體這一步掃過的位置。
 */
export function hitProps(g, strike, area = null) {
  const done = strike ? (strike.props ??= new Set()) : new Set()
  for (const p of g.arena.props) {
    if (!(p.hp > 0) || p.state !== 'whole' || done.has(p) || !touches(g, p.x, p.z, p.r, area)) continue
    done.add(p)
    p.hp--
    g.freeze = Math.max(g.freeze, 0.03)
    if (p.hp <= 0) breakProp(g, p)
  }
  if (g.phase !== 'exit' || !strike) return
  for (const d of g.stage.doors) {
    if (d.open || done.has(d) || g.leaving) continue
    if (![-0.5, 0, 0.5].some((k) => touches(g, d.x + d.w * k * 0.8, d.z + 0.3, 0.75, area))) continue
    done.add(d)
    d.hp--
    g.freeze = Math.max(g.freeze, 0.06)
    emit(g, 'doorHit', d.x, d.z, { id: d.id, hp: d.hp })
    if (d.hp > 0) continue
    d.open = true
    g.leaving = { to: d.to, reward: d.reward, t: 0.9 }
    emit(g, 'door', d.x, d.z, { id: d.id, to: d.to })
  }
}

function touches(g, x, z, r, area) {
  if (area) {
    if (area.r && Math.hypot(x - area.bx, z - area.bz) < area.r + r) return true
    return area.w > 0 && segDist(x, z, area.ax, area.az, area.bx, area.bz).d < area.w + r
  }
  if (g.corpses.some((c) => !c.flying && segDist(x, z, c.px, c.pz, c.x, c.z).d < r + 0.55)) return true
  // 只剩鉤子時，鏈身也撞得動
  return !g.corpses.length && g.chain.nodes.some((n) => Math.hypot(n.x - x, n.z - z) < r + 0.3 && chainLength(g) > 0)
}

function breakProp(g, p) {
  p.state = 'broken'
  emit(g, p.kind === 'gibbet' ? 'cutdown' : 'smash', p.x, p.z, { kind: p.kind, body: p.body ?? null })
  if (p.live) {
    const w = g.stage?.waves.at(-1)
    const e = spawnEnemy(g, p.body, { relic: p.relic, fromEdge: true, at: { x: p.x, z: p.z, d: 0 }, hpMul: w?.hp ?? 1, dmgMul: w?.dmg ?? 1 })
    Object.assign(e, { act: 'rise', actDur: 1 })
  } else if (p.body) dropLoose(g, makeCorpse(g, p.body, { x: p.x, z: p.z }), 30)
}

/** 屍體甩過火盆就著火五秒 */
export function updateBraziers(g) {
  for (const p of g.arena.props) {
    if (p.kind !== 'brazier' || p.state === 'broken') continue
    for (const c of g.corpses) {
      if (segDist(p.x, p.z, c.px, c.pz, c.x, c.z).d > p.heat) continue
      if (c.burning <= 0) emit(g, 'ignite', c.x, c.z, { id: c.id })
      c.burning = 5
    }
  }
}

/** 被打進坑裡的敵人；自己走進去的玩家 */
export function updateHazards(g, dt) {
  for (const e of g.enemies) e.trenchT = Math.max(0, (e.trenchT ?? 0) - dt)
  for (const h of g.arena.hazards) {
    for (const e of g.enemies.slice()) {
      if (e.held || e.act === 'spawn' || e.act === 'rise' || hazardEdge(h, e.x, e.z).d > -0.15) continue
      if (h.kind === 'firetrench') burnInTrench(g, e)
      else fallIn(g, h, e)
    }
    const p = g.player
    if (p.act === 'yank' || (p.act === 'special' && p.plan.dash) || p.act === 'dead' || hazardEdge(h, p.x, p.z).d > -0.2) continue
    if (h.kind === 'firetrench') {
      hurtPlayer(g, FALL.trenchPlayer, 'trench', p.x + Math.sin(p.a), p.z + Math.cos(p.a), { sx: h.x, sz: h.z, move: 'trench' })
      continue
    }
    emit(g, 'fall', p.x, p.z, { who: 'player' })
    p.inv = 0
    const ahead = { x: p.x + Math.sin(p.a), z: p.z + Math.cos(p.a) }
    hurtPlayer(g, FALL.player, 'pit', ahead.x, ahead.z, { sx: h.x, sz: h.z, move: 'pit' })
    avoidHazards(g, p, 0.8)
    p.vx = p.vz = 0
    p.inv = Math.max(p.inv, 1)
  }
}

function burnInTrench(g, e) {
  e.burn = Math.max(e.burn, 3)
  if (e.trenchT > 0) return
  e.trenchT = FALL.trenchEvery
  emit(g, 'ignite', e.x, e.z, { id: e.id })
  damageEnemy(g, e, e.hpMax * FALL.trench * (e.big ? 0.4 : 1), { source: 'fire', raw: true })
}

/** 井：一般人直接沒了（不能掛），菁英扣三成血再爬出來 */
function fallIn(g, h, e) {
  emit(g, 'fall', e.x, e.z, { who: 'enemy', id: e.id, kind: e.kind })
  if (e.big && e.hp > e.hpMax * FALL.elite) {
    e.hp -= Math.round(e.hpMax * FALL.elite)
    avoidHazards(g, e, e.r + 0.4)
    removeWarns(g, e.id)
    Object.assign(e, { act: 'rise', actT: 0, actDur: 1.2, y: -1.7, stun: 0, down: 0, vx: 0, vz: 0 })
    return
  }
  e.fell = true
  killEnemy(g, e, 0)
}
