// 玩家：輸入緩衝、移動、四個動作。
import { PLAYER } from './data.js'
import { chainLength, previewYank, startMove, endMove } from './chain.js'
import { finishStrike, newStrike, slamImpact, strikeChain } from './combat.js'
import { detach, grabAlong } from './corpses.js'
import { throwCorpse } from './hazards.js'
import { angleOf, clamp, collideWorld, emit, hasGear, turnTo, wrap } from './util.js'

export function createPlayer(gear) {
  return {
    x: 0, z: 2, a: Math.PI, vx: 0, vz: 0, hp: PLAYER.hp, hpMax: PLAYER.hp,
    act: 'idle', actT: 0, actDur: 0, side: 1, inv: 0, yankCd: 0, yankCdMax: PLAYER.yankCd, yankReady: false,
    gear: gear.slice(), cap: PLAYER.baseCap, weight: 0, dir: Math.PI,
    // 以下是規則內部用
    streak: 0, streakT: 0, power: 1, step: 0, comboT: 0, strike: null, plan: null, aim: Math.PI, moveDir: Math.PI, full: false,
    buf: { swing: 0, yank: 0, hurl: 0 },
  }
}

/** 停頓時也會呼叫，所以停頓中按的鍵不會被吃掉 */
export function readInput(g, cmd) {
  const { buf } = g.player
  for (const key of ['swing', 'yank', 'hurl']) if (cmd[key]) buf[key] = PLAYER.buffer
}

const setAct = (p, act, dur) => { p.act = act; p.actT = 0; p.actDur = dur }

export function moveSlow(p) { return 1 - Math.min(PLAYER.slowMax, p.weight * PLAYER.slowPerWeight) }

export function sweepTiming(g) {
  const slow = hasGear(g, 'long') ? 1.15 : 1
  const w = g.player.weight
  const windup = clamp(0.07 + 0.013 * w, 0.08, 0.16) * slow
  const dur = (0.34 + 0.035 * w) * slow
  return { windup, dur, active: dur - windup - 0.05 }
}

export function slamTiming(g) {
  const slow = hasGear(g, 'long') ? 1.15 : 1
  const w = Math.min(g.player.weight, 10)
  const windup = (0.24 + 0.018 * w) * slow
  const backTime = hasGear(g, 'twin') ? 0.24 : 0
  return { windup, backTime, dur: windup + backTime + 0.2 + 0.012 * w }
}

/** 連招左右交替；第一下，或轉身後交替會繞太遠時，從鏈子所在的那一側出手 */
function pickSide(g) {
  const p = g.player
  const tail = g.chain.nodes.at(-1)
  const rel = wrap(angleOf(tail.x - p.x, tail.z - p.z) - p.dir)
  const near = rel >= 0 ? 1 : -1
  if (p.step === 0) return near
  const swing = Math.abs(wrap(rel + p.side * (PLAYER.sweepArc / 2)))
  return swing > 1.6 ? near : -p.side
}

function beginSwing(g) {
  const p = g.player
  p.buf.swing = 0
  finishStrike(g, p.strike)
  p.dir = p.aim
  p.a = p.aim
  if (p.step === 2) {
    const t = slamTiming(g)
    setAct(p, 'slam', t.dur)
    p.plan = { ...t, struck: 0 }
    p.strike = newStrike('slam')
    startMove(g, { type: 'slam', a: p.dir, windup: t.windup, back: t.backTime > 0, backTime: t.backTime, dur: t.dur })
    p.step = 0
    return
  }
  p.side = pickSide(g)
  const t = sweepTiming(g)
  setAct(p, 'sweep', t.dur)
  p.plan = t
  p.strike = newStrike('sweep')
  startMove(g, { type: 'sweep', a: p.dir, side: p.side, ...t })
  emit(g, 'sweep', p.x, p.z, { side: p.side, a: p.dir, reach: chainLength(g), weight: p.weight })
  p.step++
}

function beginYank(g, moving) {
  const p = g.player
  finishStrike(g, p.strike)
  p.strike = null
  p.buf.yank = 0
  p.dir = moving ? p.moveDir : p.aim
  p.a = p.dir
  p.full = p.yankReady
  p.inv = Math.max(p.inv, PLAYER.yankInv)
  p.yankCd = PLAYER.yankCd
  setAct(p, 'yank', PLAYER.yankTime + 0.06)
  g.grabbed.clear()
  if (p.full) {
    p.strike = newStrike('yank')
    startMove(g, { type: 'yank', a: p.dir, dur: PLAYER.yankChain })
  } else endMove(g)
  p.step = 0
  emit(g, 'yank', p.x, p.z, { full: p.full, a: p.dir, weight: p.weight })
}

function beginHurl(g) {
  const p = g.player
  p.buf.hurl = 0
  if (!g.corpses.length) return
  p.dir = p.aim
  p.a = p.aim
  setAct(p, 'hurl', PLAYER.hurlTime)
  const c = detach(g, g.corpses.length - 1)
  // 最後一具永遠會被鏈子拉回來，手上不會真的空掉
  throwCorpse(g, c, p.dir, c.relic === 'soulsickle' || g.corpses.length === 0)
  emit(g, 'hurl', p.x, p.z, { kind: c.kind, relic: c.relic })
}

function tryStart(g, moving) {
  const p = g.player
  const free = p.act === 'idle' || p.act === 'run'
  const late = (p.act === 'sweep' || p.act === 'slam' || p.act === 'hurl') && p.actT > p.actDur * 0.6
  const chainBusy = g.chain.move?.type === 'yank' && g.chain.move.t < g.chain.move.dur * 0.8
  if (p.buf.yank > 0 && p.yankCd <= 0 && (free || late || p.act === 'hurt')) beginYank(g, moving)
  else if (free && !chainBusy && p.buf.hurl > 0) beginHurl(g)
  else if (free && !chainBusy && p.buf.swing > 0) beginSwing(g)
}

export function updatePlayer(g, cmd, dt) {
  const p = g.player
  for (const key of ['swing', 'yank', 'hurl']) p.buf[key] = Math.max(0, p.buf[key] - dt)
  p.inv = Math.max(0, p.inv - dt)
  p.yankCd = Math.max(0, p.yankCd - dt)
  if (cmd.ax || cmd.az) p.aim = angleOf(cmd.ax, cmd.az)
  let mx = cmd.mx || 0, mz = cmd.mz || 0
  const ml = Math.hypot(mx, mz)
  if (ml > 1) { mx /= ml; mz /= ml }
  const moving = ml > 0.1
  if (moving) p.moveDir = angleOf(mx, mz)

  p.actT += dt
  if (p.actDur > 0 && p.actT >= p.actDur && p.act !== 'dead') {
    if (p.act === 'sweep' || p.act === 'slam') { finishStrike(g, p.strike); p.strike = null; p.comboT = PLAYER.comboWindow }
    setAct(p, 'idle', 0)
  }
  if (p.comboT > 0 && p.act !== 'sweep') { p.comboT -= dt; if (p.comboT <= 0) p.step = 0 }

  p.yankReady = p.yankCd <= 0 && g.chain.taut >= PLAYER.fullTaut && g.corpses.length > 0
  tryStart(g, moving)

  const fromX = p.x, fromZ = p.z
  if (p.act === 'yank' && p.actT < PLAYER.yankTime) {
    const v = PLAYER.yankDist / PLAYER.yankTime
    p.vx = Math.sin(p.dir) * v
    p.vz = Math.cos(p.dir) * v
  } else {
    const control = { sweep: 0.6, slam: 0.28, hurl: 0.6, stagger: 0.15, hurt: 0.5, yank: 0.8, dead: 0 }[p.act] ?? 1
    const sp = PLAYER.speed * moveSlow(p) * control
    const tx = mx * sp, tz = mz * sp
    const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz)
    const max = PLAYER.accel * dt * (p.act === 'hurt' ? 0.6 : 1)
    const k = d > max ? max / d : 1
    // 衝刺剛結束時多煞一點，不會滑出去
    const over = Math.hypot(p.vx, p.vz) > PLAYER.speed * 1.5 ? 8 : 1
    p.vx += dx * Math.min(1, k * over)
    p.vz += dz * Math.min(1, k * over)
  }
  p.x += p.vx * dt
  p.z += p.vz * dt
  collideWorld(g, p, PLAYER.r)

  if (p.act === 'yank') grabAlong(g, fromX, fromZ, p.x, p.z)
  if (p.act === 'idle' || p.act === 'run') {
    p.act = moving ? 'run' : 'idle'
    p.a = turnTo(p.a, moving ? p.moveDir : p.aim, 16 * dt)
  }
}

/** 鏈子更新後才判定，用的是這一步真正的位置 */
export function updateStrike(g) {
  const p = g.player, m = g.chain.move
  if (!p.strike) return
  if (p.strike.type === 'slam') {
    if (p.plan.struck === 0 && p.actT >= p.plan.windup) { p.plan.struck = 1; slamImpact(g, p.strike, p.dir) }
    if (p.strike && p.plan.struck === 1 && p.plan.backTime && p.actT >= p.plan.windup + p.plan.backTime) {
      p.plan.struck = 2
      slamImpact(g, p.strike, p.dir + Math.PI)
    }
    return
  }
  if (p.strike.type === 'sweep') {
    // 起手時鏈子從背後甩過來也打人：看起來碰到就一定算
    if (m && (m.t > m.windup * 0.7 || g.chain.speed > 20)) strikeChain(g, p.strike)
    return
  }
  strikeChain(g, p.strike)
  if (hasGear(g, 'rebound') && p.strike.n >= 3 && !p.strike.rebound) {
    p.strike.rebound = true
    p.yankCd = 0
  }
  if (g.chain.move?.type !== 'yank') {
    finishStrike(g, p.strike)
    p.strike = null
  }
}

export function updatePreview(g) {
  const p = g.player
  const moving = Math.hypot(p.vx, p.vz) > 1
  g.preview = p.yankReady && p.act !== 'dead' && p.act !== 'yank' ? previewYank(g, moving ? p.moveDir : p.aim) : null
}
