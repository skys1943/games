// 玩家：輸入緩衝、移動、四個動作。
import { FLOW, PLAYER, WHIRL } from './data.js'
import { chainLength, previewYank, startMove, endMove, tailMove } from './chain.js'
import { finishStrike, newStrike, slamImpact, strikeChain } from './combat.js'
import { detach, grabAlong } from './corpses.js'
import { throwCorpse } from './hazards.js'
import { angleOf, clamp, collideWorld, emit, hasGear, turnTo, wrap } from './util.js'

export function createPlayer(gear, gears = null) {
  return {
    x: 0, z: 2, a: Math.PI, vx: 0, vz: 0, hp: PLAYER.hp, hpMax: PLAYER.hp,
    act: 'idle', actT: 0, actDur: 0, side: 1, inv: 0, yankCd: 0, yankCdMax: PLAYER.yankCd, yankReady: false, tail: null,
    flow: 0, flowT: null, tired: 0, // tired 已停用，固定 0
    gear: gear.slice(), gears, swapT: 0, tailId: null, leech: 0, cap: PLAYER.baseCap, weight: 0, dir: Math.PI,
    // 以下是規則內部用
    streak: 0, streakT: 0, power: 1, win: null, flowNext: false, spoil: false, held: false, heldT: 0, charge: 0, gapT: 0, step: 0, comboT: 0, strike: null, plan: null, aim: Math.PI, moveDir: Math.PI, full: false,
    buf: { swing: 0, yank: 0, hurl: 0, use: 0 },
  }
}

/** 停頓時也會呼叫，所以停頓中按的鍵不會被吃掉 */
export function readInput(g, cmd) {
  const p = g.player
  for (const key of ['yank', 'hurl', 'use']) if (cmd[key]) p.buf[key] = PLAYER.buffer
  const press = cmd.swing && !p.held
  p.held = !!cmd.swing
  if (!press) return
  p.heldT = 0
  if (p.win && !p.spoil) p.flowNext = true
  else if (p.act === 'sweep' || p.act === 'slam') {
    // 按太早：這一下吃掉、順勢作廢，還要多花一點時間收招。亂連點永遠比看準慢
    if (!p.spoil) p.actDur += FLOW.spoil
    p.spoil = true
  } else p.buf.swing = PLAYER.buffer
}

/** 收招窗：掃、砸的尾段，或滿扯落地後 */
function updateFlow(g, dt) {
  const p = g.player
  if (p.win && (p.win.t -= dt) <= 0) p.win = null
  if (!p.opened) {
    if ((p.act === 'sweep' || p.act === 'slam') && !p.spoil && p.actT >= Math.max(p.actDur - FLOW.early, p.act === 'slam' ? p.plan.windup + p.plan.backTime + 0.02 : 0)) openWindow(p, FLOW.len)
    else if (p.act === 'yank' && p.full && p.actT >= FLOW.yankAt) openWindow(p, FLOW.yankLen)
  }
  p.flowT = p.win && !p.spoil ? p.win.t / p.win.len : null
  p.gapT = p.act === 'idle' || p.act === 'run' ? p.gapT + dt : 0
  if (p.gapT > FLOW.gap) p.flow = 0
  p.heldT = p.held ? p.heldT + dt : 0
}

function openWindow(p, len) { p.win = { t: len, len }; p.opened = true }

const setAct = (p, act, dur) => {
  p.act = act
  p.actT = 0
  p.actDur = dur
  p.charge = 0
  if (act === 'idle') return // 窗口會延續到收招之後一點點
  p.win = null
  p.flowT = null
  p.opened = p.spoil = p.flowNext = false
}

/** 順勢快兩成 */
const pace = (p) => (p.flow > 0 ? FLOW.speed : 1)

export function moveSlow(p) { return 1 - Math.min(PLAYER.slowMax, p.weight * PLAYER.slowPerWeight) }

export function sweepTiming(g) {
  const tail = tailMove(g)
  const slow = hasGear(g, 'long') ? 1.15 : 1
  const w = g.player.weight
  const windup = clamp(0.07 + 0.013 * w, 0.08, 0.16) * slow * (tail.windup ?? 1) * pace(g.player)
  const dur = (0.34 + 0.035 * w) * slow * (tail.time ?? 1) * pace(g.player)
  return { windup, dur, active: dur - windup - 0.05 }
}

export function slamTiming(g) {
  const slow = hasGear(g, 'long') ? 1.15 : 1
  const w = Math.min(g.player.weight, 10), k = pace(g.player)
  const windup = (0.24 + 0.018 * w) * slow * k
  const backTime = hasGear(g, 'twin') ? 0.24 : 0
  return { windup, backTime, dur: windup + backTime + (0.2 + 0.012 * w) * k }
}

/** 連招左右交替；第一下，或轉身後交替會繞太遠時，從鏈子所在的那一側出手 */
function pickSide(g, arc) {
  const p = g.player
  const tail = g.chain.nodes.at(-1)
  const rel = wrap(angleOf(tail.x - p.x, tail.z - p.z) - p.dir)
  const near = rel >= 0 ? 1 : -1
  if (p.step === 0) return near
  const swing = Math.abs(wrap(rel + p.side * (arc / 2)))
  return swing > 1.6 ? near : -p.side
}

function raiseFlow(g) {
  const p = g.player
  p.flow = Math.min(3, p.flow + 1)
  emit(g, 'flow', p.x, p.z, { n: p.flow })
}

/** 按住不放：鏈子舉到頭頂轉起來，放開才打出去 */
function beginCharge(g) {
  const p = g.player
  finishStrike(g, p.strike)
  p.strike = null
  const tail = g.chain.nodes.at(-1)
  p.side = wrap(angleOf(tail.x - p.x, tail.z - p.z) - p.aim) >= 0 ? 1 : -1
  setAct(p, 'charge', 0)
  startMove(g, { type: 'whirl', side: p.side, dur: Infinity })
  emit(g, 'charge', p.x, p.z, {})
}

/** 放開：掄一整圈，從鏈子現在的位置接著轉，不倒退 */
function releaseCharge(g) {
  const p = g.player
  const power = p.charge
  const late = p.actT - WHIRL.full
  if (power >= 1 && late <= WHIRL.perfect) raiseFlow(g)
  else p.flow = 0
  const t = sweepTiming(g), len = chainLength(g)
  const windup = 0.05
  // 一整圈很長：鏈越長轉越久，尾端才不會快到看不見
  const active = Math.max(t.active * WHIRL.dur, len * 0.078)
  const tail = g.chain.nodes.at(-1)
  const from = angleOf(tail.x - p.x, tail.z - p.z)
  p.dir = p.aim
  p.a = p.aim
  setAct(p, 'sweep', windup + active + 0.06)
  p.plan = { windup, active, dur: p.actDur }
  p.strike = { ...newStrike('sweep'), mul: WHIRL.mul[0] + (WHIRL.mul[1] - WHIRL.mul[0]) * power, knock: WHIRL.knock, full: true }
  startMove(g, { type: 'sweep', a: from - p.side * Math.PI, side: p.side, arc: Math.PI * 2, windup, active, dur: p.actDur })
  emit(g, 'sweep', p.x, p.z, { side: p.side, a: p.dir, reach: len + (tailMove(g).tip ?? 0), weight: p.weight, tail: p.tail, full: true, power })
  p.step = 0
}

function beginSwing(g) {
  const p = g.player
  if (p.flowNext) raiseFlow(g)
  else p.flow = 0
  p.buf.swing = 0
  finishStrike(g, p.strike)
  p.dir = p.aim
  p.a = p.aim
  if (p.step === 2) {
    const t = slamTiming(g)
    setAct(p, 'slam', t.dur)
    p.plan = { ...t, struck: 0 }
    p.strike = newStrike('slam')
    const stretch = tailMove(g).thrust
    startMove(g, { type: stretch ? 'thrust' : 'slam', stretch, a: p.dir, windup: t.windup, back: t.backTime > 0, backTime: t.backTime, dur: t.dur })
    p.step = 0
    return
  }
  const arc = tailMove(g).arc ?? PLAYER.sweepArc
  p.side = pickSide(g, arc)
  const t = sweepTiming(g)
  setAct(p, 'sweep', t.dur)
  p.plan = t
  p.strike = newStrike('sweep')
  startMove(g, { type: 'sweep', a: p.dir, side: p.side, arc, ...t })
  emit(g, 'sweep', p.x, p.z, { side: p.side, a: p.dir, reach: chainLength(g) + (tailMove(g).tip ?? 0), weight: p.weight, tail: p.tail })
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
  p.yankCd = p.yankCdMax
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
  finishStrike(g, p.strike)
  p.strike = null
  endMove(g)
  p.dir = p.aim
  p.a = p.aim
  setAct(p, 'hurl', PLAYER.hurlTime)
  const c = detach(g, g.corpses.length - 1)
  // 最後一具永遠會被鏈子拉回來，手上不會真的空掉
  throwCorpse(g, c, p.dir, c.relic === 'soulsickle' || c.kind === 'butcher' || g.corpses.length === 0)
  emit(g, 'hurl', p.x, p.z, { kind: c.kind, relic: c.relic })
}

function tryStart(g, moving) {
  const p = g.player
  const free = p.act === 'idle' || p.act === 'run'
  if (p.act === 'charge') {
    p.charge = clamp(p.actT / WHIRL.full, 0, 1)
    if (!p.held) return releaseCharge(g)
  }
  // 砸地砸下去之後，收招走完四成就能扯；其他動作走完六成
  const hitAt = p.act === 'slam' ? p.plan.windup + p.plan.backTime : 0
  const late = p.act === 'slam'
    ? p.actT > hitAt + (p.actDur - hitAt) * 0.4
    : ['sweep', 'hurl', 'stagger'].includes(p.act) && p.actT > p.actDur * 0.6
  const chainBusy = g.chain.move?.type === 'yank' && g.chain.move.t < g.chain.move.dur * 0.8
  if (p.buf.yank > 0 && p.yankCd <= 0 && (free || late || p.act === 'hurt' || p.act === 'charge')) beginYank(g, moving)
  else if ((free || p.act === 'charge' || (late && (p.act === 'sweep' || p.act === 'slam'))) && !chainBusy && p.buf.hurl > 0) beginHurl(g)
  else if (!chainBusy && (free ? p.buf.swing > 0 || p.flowNext : flowReady(p))) beginSwing(g)
  else if (!chainBusy && free && p.held && p.heldT >= WHIRL.hold) beginCharge(g)
}

/** 順勢可以截掉收招：掃等弧線走完，砸等落地，扯等衝刺結束 */
function flowReady(p) {
  if (!p.flowNext) return false
  if (p.act === 'sweep') return p.actT >= p.actDur - 0.05
  return p.act === 'slam' || (p.act === 'yank' && p.actT >= PLAYER.yankTime)
}

export function updatePlayer(g, cmd, dt) {
  const p = g.player
  p.swapT = Math.max(0, p.swapT - dt)
  for (const key of ['swing', 'yank', 'hurl', 'use']) {
    // 砸地和踉蹌比較久：這時按的扯會記住，等能取消就立刻出
    if (key === 'yank' && (p.act === 'slam' || p.act === 'stagger')) continue
    p.buf[key] = Math.max(0, p.buf[key] - dt)
  }
  p.inv = Math.max(0, p.inv - dt)
  p.yankCd = Math.max(0, p.yankCd - dt)
  if (g.phase === 'dead') p.held = false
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

  updateFlow(g, dt)
  p.yankReady = p.yankCd <= 0 && g.chain.taut >= PLAYER.fullTaut && g.corpses.length > 0
  tryStart(g, moving)

  const fromX = p.x, fromZ = p.z
  if (p.act === 'yank' && p.actT < PLAYER.yankTime) {
    const v = PLAYER.yankDist / PLAYER.yankTime
    p.vx = Math.sin(p.dir) * v
    p.vz = Math.cos(p.dir) * v
  } else {
    const control = { charge: WHIRL.move, sweep: 0.6, slam: 0.28, hurl: 0.6, stagger: 0.15, hurt: 0.5, yank: 0.8, dead: 0 }[p.act] ?? 1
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
