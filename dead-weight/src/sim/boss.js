// 頭目：砍鏈人。
import { PLAYER } from './data.js'
import { chainCrossing } from './chain.js'
import { cutChain } from './corpses.js'
import { hurtPlayer, removeWarns } from './combat.js'
import { addWarn, shootAxe } from './hazards.js'
import { inShape, spawnEnemy } from './enemies.js'
import { angleOf, collideWorld, dist, emit, rand, turnTo } from './util.js'

const CHAIN_WINDUP = 1.05 // 瞄鏈子時舉得比較久，讓你來得及收鏈
const DEG = Math.PI / 180
const MOVES = {
  cleave: { windup: 0.78, attack: 0.2, recover: 0.7, dmg: 26, warn: { shape: 'cone', r: 4.0, arc: 160 * DEG } },
  chop: { windup: 0.92, attack: 0.14, recover: 0.7, dmg: 34, warn: { shape: 'line', len: 7.5, w: 1.6 } },
  charge: { windup: 0.85, attack: 0.75, recover: 0.6, dmg: 26, warn: { shape: 'line', len: 10.5, w: 2.2 } },
  axe: { windup: 0.9, attack: 1.7, recover: 0.5, dmg: 24, warn: { shape: 'line', len: 9.5, w: 2.4 } },
}
const CHAIN_CHOP = [6, 8] // 每隔幾秒瞄一次鏈子
const STUCK = 1.6, TOPPLE = 1.6, TOPPLE_CD = 6

function setAct(e, act, dur) { e.act = act; e.actT = 0; e.actDur = dur }

export function updateBoss(g, e, dt) {
  const p = g.player
  e.toppleCd = Math.max(0, (e.toppleCd || 0) - dt)
  e.minionT = (e.minionT ?? 5) - dt
  e.chainT = (e.chainT ?? 3) - dt
  if (!e.phase) e.phase = 1
  if (e.phase === 1 && e.hp <= e.hpMax / 2) {
    e.phase = 2
    e.nextMove = 'axe'
    emit(g, 'bossPhase', e.x, e.z, { n: 2 })
  }
  // 殘兵持續進場，讓你有新的屍體可以掛
  if (e.minionT <= 0 && g.phase === 'play') {
    e.minionT = e.phase === 2 ? 9 : 10
    const list = e.phase === 2 ? ['bone', 'bone', 'fire', 'bloat'] : ['bone', 'bone', 'shield', 'fire']
    if (g.enemies.length < 6) for (const k of list) spawnEnemy(g, k, { fromEdge: rand(g) < 0.5, ...(g.minion ? (k === 'bone' ? g.minion.bone : g.minion.other) : { hpMul: k === 'bone' ? 4 : 8, dmgMul: 1.8 }) })
  }
  if (e.disarmed) {
    e.disarmed = false
    if (e.act === 'attack') setAct(e, 'stuck', STUCK)
  }
  e.joltCd = Math.max(0, (e.joltCd || 0) - dt)
  if (e.jolted) {
    e.jolted = false
    if (e.act === 'windup' && e.joltCd <= 0) {
      e.joltCd = 2.5
      removeWarns(g, e.id)
      setAct(e, 'stuck', 1.2)
      emit(g, 'interrupt', e.x, e.z, { id: e.id })
      return
    }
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
    if (Math.abs(e.x) < g.arena.hw - 2 && Math.abs(e.z) < g.arena.hh - 2) setAct(e, 'walk', 0)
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
  // 鏈上有人可砍、而且搆得到，就改瞄鏈子
  const mark = e.chainT <= 0 && !e.nextMove ? chainMark(g, e) : null
  const move = mark ? 'chop' : e.nextMove || pickMove(g, e, d)
  e.nextMove = null
  if (!move) return
  const m = MOVES[move]
  const fast = e.phase === 2 ? 0.85 : 1
  e.move = move
  e.struck = false
  e.vx = 0
  e.vz = 0
  const slow = mark ? CHAIN_WINDUP : m.windup * fast
  e.aimChain = !!mark
  if (mark) e.chainT = CHAIN_CHOP[0] + rand(g) * (CHAIN_CHOP[1] - CHAIN_CHOP[0])
  e.a = mark ? angleOf(mark.x - e.x, mark.z - e.z) : face
  setAct(e, 'windup', slow)
  e.warn = addWarn(g, e.id, { ...m.warn, x: e.x, z: e.z, a: e.a, dur: slow, chain: !!mark })
  emit(g, 'warn', e.x, e.z, { kind: 'butcher', move, chain: !!mark })
}

/** 瞄「第一個」後面那一節，砍中就會有人脫鏈；搆不到回傳 null */
function chainMark(g, e) {
  if (g.corpses.length < 2) return null
  const { nodes } = g.chain
  const mid = nodes[Math.min(nodes.length - 2, 10)]
  const d = Math.hypot(mid.x - e.x, mid.z - e.z)
  return d < MOVES.chop.warn.len - 0.6 && d > 0.8 ? mid : null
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
    const mark = e.aimChain && g.corpses.length > 1 ? g.chain.nodes[Math.min(g.chain.nodes.length - 2, 10)] : { x: p.x + p.vx * lead, z: p.z + p.vz * lead }
    e.a = turnTo(e.a, angleOf(mark.x - e.x, mark.z - e.z), 3.2 * dt)
    Object.assign(e.warn, { a: e.a, x: e.x, z: e.z })
  }
  if (e.actT < e.actDur) return
  removeWarns(g, e.id)
  e.last = e.move
  setAct(e, 'attack', m.attack)
  if (e.move === 'cleave' && inShape(e.warn, p.x, p.z, 0.2)) hurtPlayer(g, m.dmg * e.dmgMul, 'butcher', e.x, e.z, { heavy: true, move: e.move })
  if (e.move === 'chop') chop(g, e, m)
  if (e.move === 'axe') shootAxe(g, e, e.a)
}

function chop(g, e, m) {
  const p = g.player
  e.struck = inShape(e.warn, p.x, p.z, 0.2)
  if (e.struck) hurtPlayer(g, m.dmg * e.dmgMul, 'butcher', e.x, e.z, { heavy: true, move: e.move })
  const bx = e.x + Math.sin(e.a) * m.warn.len, bz = e.z + Math.cos(e.a) * m.warn.len
  const node = chainCrossing(g, e.x, e.z, bx, bz, m.warn.w / 2)
  // 扯的時候鏈子繃緊在飛，砍不到；看準時機可以保住鏈
  if (node < 0 || g.chain.move?.type === 'yank') return
  // 尾端是盾屍時，會替整條鏈吃下這一斧：掉盾、鏈子不斷，斧頭照樣卡住
  const guard = g.corpses.at(-1)?.shield ? g.corpses.at(-1) : null
  if (guard) {
    guard.shield = false
    emit(g, 'saved', guard.x, guard.z, { id: guard.id })
  } else if (cutChain(g, node) > 0) e.struck = true
}

function attack(g, e, dt) {
  const p = g.player, m = MOVES[e.move]
  if (e.move === 'charge') {
    e.vx = Math.sin(e.a) * 14
    e.vz = Math.cos(e.a) * 14
    if (!e.struck && dist(e, p) < e.r + PLAYER.r + 0.35) {
      e.struck = true
      hurtPlayer(g, m.dmg * e.dmgMul, 'butcher', e.x, e.z, { heavy: true, move: e.move })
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
