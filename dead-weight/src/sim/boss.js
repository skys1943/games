// 頭目：砍鏈人。
import { ARENA, PLAYER } from './data.js'
import { chainCrossing } from './chain.js'
import { cutChain } from './corpses.js'
import { hurtPlayer, removeWarns } from './combat.js'
import { addWarn, shootAxe } from './hazards.js'
import { inShape, spawnEnemy } from './enemies.js'
import { angleOf, collideWorld, dist, emit, rand, turnTo } from './util.js'

const DEG = Math.PI / 180
const MOVES = {
  cleave: { windup: 0.7, attack: 0.2, recover: 0.7, dmg: 20, warn: { shape: 'cone', r: 4.0, arc: 160 * DEG } },
  chop: { windup: 0.85, attack: 0.14, recover: 0.7, dmg: 28, warn: { shape: 'line', len: 7.5, w: 1.6 } },
  charge: { windup: 0.7, attack: 0.75, recover: 0.6, dmg: 18, warn: { shape: 'line', len: 10.5, w: 2.2 } },
  axe: { windup: 0.75, attack: 1.7, recover: 0.5, dmg: 18, warn: { shape: 'line', len: 9.5, w: 2.4 } },
}
const STUCK = 1.6, TOPPLE = 1.6, TOPPLE_CD = 6

function setAct(e, act, dur) { e.act = act; e.actT = 0; e.actDur = dur }

export function updateBoss(g, e, dt) {
  const p = g.player
  e.toppleCd = Math.max(0, (e.toppleCd || 0) - dt)
  e.minionT = (e.minionT ?? 9) - dt
  if (!e.phase) e.phase = 1
  if (e.phase === 1 && e.hp <= e.hpMax / 2) {
    e.phase = 2
    e.nextMove = 'axe'
    emit(g, 'bossPhase', e.x, e.z, { n: 2 })
  }
  // 殘兵持續進場，讓你有新的屍體可以掛
  if (e.minionT <= 0 && g.phase === 'play') {
    e.minionT = e.phase === 2 ? 11 : 13
    const list = e.phase === 2 ? ['bone', 'fire', 'spear'] : ['bone', 'bone', 'spear']
    if (g.enemies.length < 6) for (const k of list) spawnEnemy(g, k, { fromEdge: rand(g) < 0.5 })
  }
  if (e.toppled) {
    e.toppled = false
    if (e.toppleCd <= 0 && e.act !== 'spawn') {
      removeWarns(g, e.id)
      e.toppleCd = TOPPLE_CD
      e.down = TOPPLE
      e.vx = Math.sin(p.dir) * 9
      e.vz = Math.cos(p.dir) * 9
      setAct(e, 'down', TOPPLE)
      return
    }
  }
  e.down = Math.max(0, e.down - dt)
  if (e.act === 'windup') return windup(g, e, dt)
  if (e.act === 'attack') return attack(g, e, dt)
  if (e.act === 'spawn') {
    const a = angleOf(-e.x, -e.z)
    e.vx = Math.sin(a) * e.speed
    e.vz = Math.cos(a) * e.speed
    if (Math.abs(e.x) < ARENA.hw - 2 && Math.abs(e.z) < ARENA.hh - 2) setAct(e, 'walk', 0)
    return
  }
  if (e.act === 'stuck' || e.act === 'recover' || e.act === 'down') {
    const k = Math.exp(-6 * dt)
    e.vx *= k
    e.vz *= k
    if (e.actT >= e.actDur) { e.move = null; e.cd = e.phase === 2 ? 0.35 : 0.65; setAct(e, 'walk', 0) }
    return
  }
  chase(g, e, dt)
}

function chase(g, e, dt) {
  const p = g.player, d = dist(e, p)
  const face = angleOf(p.x - e.x, p.z - e.z)
  e.a = turnTo(e.a, face, 3.6 * dt)
  const sp = d > 2.4 ? e.speed * (e.phase === 2 ? 1.25 : 1) : 0
  e.vx += (Math.sin(e.a) * sp - e.vx) * Math.min(1, 8 * dt)
  e.vz += (Math.cos(e.a) * sp - e.vz) * Math.min(1, 8 * dt)
  if (e.cd > 0 || g.phase === 'dead') return
  const move = e.nextMove || pickMove(g, e, d)
  e.nextMove = null
  if (!move) return
  const m = MOVES[move]
  const fast = e.phase === 2 ? 0.85 : 1
  e.move = move
  e.struck = false
  e.vx = 0
  e.vz = 0
  e.a = face
  setAct(e, 'windup', m.windup * fast)
  e.warn = addWarn(g, e.id, { ...m.warn, x: e.x, z: e.z, a: face, dur: m.windup * fast })
  emit(g, 'warn', e.x, e.z, { kind: 'butcher', move })
}

function pickMove(g, e, d) {
  const roll = rand(g)
  if (d < 3.6) return roll < 0.55 && e.last !== 'cleave' ? 'cleave' : 'chop'
  if (d < 6.5) return roll < 0.6 ? 'chop' : e.phase === 2 && roll < 0.8 ? 'axe' : 'charge'
  return e.phase === 2 && roll < 0.5 ? 'axe' : 'charge'
}

function windup(g, e, dt) {
  const p = g.player, m = MOVES[e.move]
  if (e.actT < e.actDur * 0.6) {
    const lead = 0.18
    e.a = turnTo(e.a, angleOf(p.x + p.vx * lead - e.x, p.z + p.vz * lead - e.z), 3.2 * dt)
    Object.assign(e.warn, { a: e.a, x: e.x, z: e.z })
  }
  if (e.actT < e.actDur) return
  removeWarns(g, e.id)
  e.last = e.move
  setAct(e, 'attack', m.attack)
  if (e.move === 'cleave' && inShape(e.warn, p.x, p.z, 0.2)) hurtPlayer(g, m.dmg, 'butcher', e.x, e.z, { heavy: true })
  if (e.move === 'chop') chop(g, e, m)
  if (e.move === 'axe') shootAxe(g, e, e.a)
}

function chop(g, e, m) {
  const p = g.player
  e.struck = inShape(e.warn, p.x, p.z, 0.2)
  if (e.struck) hurtPlayer(g, m.dmg, 'butcher', e.x, e.z, { heavy: true })
  const bx = e.x + Math.sin(e.a) * m.warn.len, bz = e.z + Math.cos(e.a) * m.warn.len
  const node = chainCrossing(g, e.x, e.z, bx, bz, m.warn.w / 2)
  // 扯的時候鏈子繃緊在飛，砍不到；看準時機可以保住鏈
  if (node > 0 && g.chain.move?.type !== 'yank') cutChain(g, node)
}

function attack(g, e, dt) {
  const p = g.player, m = MOVES[e.move]
  if (e.move === 'charge') {
    e.vx = Math.sin(e.a) * 14
    e.vz = Math.cos(e.a) * 14
    if (!e.struck && dist(e, p) < e.r + PLAYER.r + 0.35) {
      e.struck = true
      hurtPlayer(g, m.dmg, 'butcher', e.x, e.z, { heavy: true })
    }
    const probe = { x: e.x + e.vx * dt, z: e.z + e.vz * dt }
    if (collideWorld(g, probe, e.r)) {
      // 撞牆或撞柱子：自己暈一下
      e.vx = e.vz = 0
      setAct(e, 'stuck', 1.1)
      return
    }
  } else { e.vx *= 0.7; e.vz *= 0.7 }
  if (e.actT < e.actDur) return
  if (e.move === 'chop' && !e.struck) setAct(e, 'stuck', STUCK)
  else setAct(e, 'recover', m.recover)
}
