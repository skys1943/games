// 小兵與菁英的行為。頭目在 boss.js。
import { DAMAGE, KINDS, MAX_ATTACKERS, PLAYER, RELICS, WALL } from './data.js'
import { addZone } from './burst.js'
import { damageEnemy, chainPower, growth, hurtPlayer, isBoss, removeWarns } from './combat.js'
import { addWarn, shootArrow, shootPot } from './hazards.js'
import { angleOf, avoidHazards, clamp, collideWorld, hazardEdge, dist, emit, nextId, rand, randRange, segDist, turnTo, wrap } from './util.js'
import { updateBoss } from './boss.js'

const DEG = Math.PI / 180

/** 每種敵人的出手方式。range＝開始出手的距離，keep＝平常想站的距離 */
export const ATTACKS = {
  bone: { move: 'slash', range: 1.75, keep: 1.3, windup: 0.55, attack: 0.16, recover: 0.6, cd: [0.7, 1.5], dmg: 11, warn: { shape: 'cone', r: 2.1, arc: 110 * DEG }, lunge: 3 },
  spear: { move: 'thrust', range: 3.7, keep: 3.0, windup: 0.75, attack: 0.18, recover: 0.65, cd: [1.0, 2.0], dmg: 14, warn: { shape: 'line', len: 4.4, w: 0.9 }, lunge: 5 },
  shield: { move: 'bash', range: 2.2, keep: 1.7, windup: 0.75, attack: 0.24, recover: 0.8, cd: [1.1, 2.0], dmg: 13, warn: { shape: 'line', len: 3.0, w: 1.4 }, lunge: 7, heavy: true },
  archer: { move: 'shoot', range: 10.5, keep: 8.2, windup: 0.75, attack: 0.12, recover: 0.5, cd: [1.0, 1.9], dmg: 11, warn: { shape: 'line', len: 9, w: 0.35 } },
  bloat: { move: 'vomit', range: 2.6, keep: 1.8, windup: 0.8, attack: 0.3, recover: 0.9, cd: [1.6, 2.6], dmg: 12, warn: { shape: 'cone', r: 3.2, arc: 70 * DEG } },
  fire: { move: 'throw', range: 10, keep: 7.6, windup: 0.5, attack: 0.12, recover: 0.6, cd: [1.3, 2.3], dmg: 14, warn: null },
}
/** 菁英沿用同種動作，但範圍大、會用名器 */
const ELITE_ATTACKS = {
  guillotine: { ...ATTACKS.bone, move: 'guillotine', range: 2.6, windup: 0.75, recover: 0.9, dmg: 20, warn: { shape: 'circle', r: 2.1, ahead: 1.7 }, lunge: 0, heavy: true },
  emberspear: { ...ATTACKS.spear, move: 'emberthrust', range: 4.6, windup: 0.85, dmg: 17, warn: { shape: 'line', len: 6, w: 1.1 }, lunge: 6 },
  soulsickle: { ...ATTACKS.bone, move: 'reap', range: 2.6, windup: 0.65, dmg: 17, warn: { shape: 'cone', r: 3.1, arc: 200 * DEG }, lunge: 4 },
}
export const attackOf = (e) => (e.relic && ELITE_ATTACKS[e.relic]) || ATTACKS[e.kind]

export function makeEnemy(g, kind, x, z, opts = {}) {
  const k = KINDS[kind]
  const relic = opts.relic || null
  const big = !!relic || kind === 'butcher'
  const hp = Math.round(k.hp * (relic ? 4 : 1) * (opts.hpMul || 1))
  return {
    id: opts.id ?? nextId(g), kind, relic, name: opts.name || (relic ? RELICS[relic].holder : k.name),
    x, z, y: 0, a: angleOf(g.player.x - x, g.player.z - z), vx: 0, vz: 0, hp, hpMax: hp,
    act: 'walk', actT: 0, actDur: 0, move: null, stun: 0, down: 0, burn: 0, poison: 0, big, flash: 0,
    r: k.r * (relic ? 1.3 : 1), weight: k.weight + (relic ? 1 : 0), speed: k.speed * (opts.speedMul || 1),
    shield: kind === 'shield' && opts.shield !== false, cd: randRange(g, 0.4, 1.2), orbit: rand(g) < 0.5 ? -1 : 1,
    dmgMul: opts.dmgMul || 1, guard: null, launched: 0, pinned: 0, held: null, tick: rand(g) * 0.5, warn: null, struck: false, thrown: 0,
  }
}

/** 從場邊走進來，或在離玩家夠遠的地方從地裡爬出 */
export function spawnEnemy(g, kind, opts = {}) {
  const { hw, hh } = g.arena
  const p = g.player
  let e
  if (!opts.fromEdge && rand(g) < 0.35) {
    let x = 0, z = 0, ok = false
    for (let i = 0; i < 12; i++) {
      x = randRange(g, -hw + 2, hw - 2)
      z = randRange(g, -hh + 2, hh - 2)
      const clear = g.arena.props.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 1.2) && g.arena.hazards.every((h) => hazardEdge(h, x, z).d > 1)
      ok = clear
      if (clear && Math.hypot(x - p.x, z - p.z) > 5.5) break
    }
    if (ok && Math.hypot(x - p.x, z - p.z) > 5.5) {
      e = makeEnemy(g, kind, x, z, opts)
      Object.assign(e, { act: 'rise', actDur: 1.1, y: -1.7 })
      emit(g, 'rise', x, z, { id: e.id, kind, cut: false })
    }
  }
  if (!e) {
    let best = opts.at || null
    for (let i = 0; i < 6 && !opts.at; i++) {
      const t = rand(g)
      const at = [
        { x: -hw - 1.2, z: (t * 2 - 1) * (hh - 2) },
        { x: hw + 1.2, z: (t * 2 - 1) * (hh - 2) },
        { x: (t * 2 - 1) * (hw - 2), z: -hh - 1.2 },
      ][Math.floor(rand(g) * 3)]
      at.d = Math.min(dist(at, p), 9) + rand(g)
      if (!best || at.d > best.d) best = at
    }
    e = makeEnemy(g, kind, best.x, best.z, opts)
    Object.assign(e, { act: 'spawn', actDur: 1.6 })
    const inX = clamp(best.x, -hw + 1.4, hw - 1.4), inZ = clamp(best.z, -hh + 1.4, hh - 1.4)
    e.a = angleOf(inX - best.x, inZ - best.z)
    e.entry = { x: inX, z: inZ }
  }
  g.enemies.push(e)
  if (e.relic) emit(g, 'elite', e.x, e.z, { name: e.name, relic: e.relic })
  return e
}

/** 被砍斷的屍體站起來 */
export function riseFromLoose(g, l) {
  const e = makeEnemy(g, l.kind, l.x, l.z, { id: l.id, relic: l.relic, name: l.name, hpMul: 0.5, shield: l.shield })
  Object.assign(e, { act: 'rise', actDur: 0.9 })
  g.enemies.push(e)
  emit(g, 'rise', l.x, l.z, { id: e.id, kind: e.kind, cut: true })
}

export const attackers = (g) => g.enemies.filter((e) => !isBoss(e) && (e.act === 'windup' || e.act === 'attack')).length

function setAct(e, act, dur) { e.act = act; e.actT = 0; e.actDur = dur }

function steer(e, tx, tz, accel, dt) {
  const dx = tx - e.vx, dz = tz - e.vz, d = Math.hypot(dx, dz)
  const k = d > accel * dt ? (accel * dt) / d : 1
  e.vx += dx * k
  e.vz += dz * k
}

export function updateEnemies(g, dt) {
  for (const e of g.enemies.slice()) {
    if (!g.enemies.includes(e)) continue
    e.actT += dt
    e.cd -= dt
    if (isBoss(e)) updateBoss(g, e, dt)
    else if (e.held) updateHeld(g, e, dt)
    else if (e.stun > 0) updateStunned(g, e, dt)
    else think(g, e, dt)
    if (!e.held) { e.x += e.vx * dt; e.z += e.vz * dt }
    if (e.act !== 'spawn' && !e.held) {
      if (e.stun <= 0 && e.act !== 'rise') avoidHazards(g, e, e.r + 0.15, 0.3)
      const speed = Math.hypot(e.vx, e.vz)
      const bumped = collideWorld(g, e, e.r, e.launched > 0 ? 0.6 : 0.3)
      if (bumped && e.launched > 0 && speed > WALL.speed) crash(g, e)
    }
    e.launched = Math.max(0, e.launched - dt)
  }
  separate(g)
}

function updateHeld(g, e, dt) {
  const c = g.corpses.find((o) => o.id === e.held.corpse)
  e.held.t -= dt
  e.down = Math.max(e.down, 0.2)
  if (c) {
    const nx = c.x + e.held.ox, nz = c.z + e.held.oz
    e.vx = (nx - e.x) / dt
    e.vz = (nz - e.z) / dt
    e.x = nx
    e.z = nz
    e.y = Math.max(0, c.y - 0.6) // 跟著屍體離地
  }
  if (c && e.held.t > 0) return
  const sp = Math.hypot(e.vx, e.vz), k = sp > 7 ? 7 / sp : 1
  e.vx *= k
  e.vz *= k
  const yank = e.held.yank
  e.held = null
  e.down = yank ? 0.9 : 0.5
  e.stun = e.down
  setAct(e, 'down', e.down)
}

function updateStunned(g, e, dt) {
  e.stun -= dt
  e.down = Math.max(0, e.down - dt)
  const speed = Math.hypot(e.vx, e.vz)
  if (speed > 4.5) bowl(g, e, speed)
  const k = Math.exp(-5.5 * dt)
  e.vx *= k
  e.vz *= k
  if (e.y < 0) e.y = Math.min(0, e.y + dt * 3)
  else if (e.y > 0) e.y = Math.max(0, e.y - dt * 9)
  if (e.stun <= 0) { e.stun = 0; e.down = 0; e.y = Math.min(0, e.y); e.move = null; setAct(e, 'walk', 0); e.cd = Math.max(e.cd, 0.25) }
}

/** 被拍飛後撞上東西：重傷倒地 */
function crash(g, e) {
  e.launched = 0
  e.vx *= -0.2
  e.vz *= -0.2
  damageEnemy(g, e, WALL.dmg * chainPower(g, null) * 2, { source: 'wall', kx: e.vx, kz: e.vz, down: 1.3 })
}

/** 被打飛的人撞倒其他人 */
function bowl(g, e, speed) {
  for (const o of g.enemies.slice()) {
    if (o === e || o.stun > 0 || o.held || isBoss(o) || o.act === 'spawn' || o.y < -0.5) continue
    if (dist(e, o) > e.r + o.r + 0.12) continue
    damageEnemy(g, o, DAMAGE.crush * growth(g), { source: 'crush', kx: e.vx * 0.55, kz: e.vz * 0.55, down: speed > 6.5 ? 0.7 : 0, stun: 0.4 })
    if (e.launched > 0) return crash(g, e)
    e.vx *= 0.7
    e.vz *= 0.7
  }
}

function think(g, e, dt) {
  const p = g.player
  const at = attackOf(e)
  const d = dist(e, p)
  const face = angleOf(p.x - e.x, p.z - e.z)
  if (e.act === 'hurt' || e.act === 'down') setAct(e, 'walk', 0)
  if (e.act === 'rise') {
    e.y = Math.min(0, -1.7 * (1 - e.actT / e.actDur))
    steer(e, 0, 0, 60, dt)
    if (e.actT >= e.actDur) { e.y = 0; setAct(e, 'walk', 0) }
    return
  }
  if (e.act === 'spawn') {
    const a = angleOf(e.entry.x - e.x, e.entry.z - e.z)
    steer(e, Math.sin(a) * e.speed, Math.cos(a) * e.speed, 30, dt)
    if (dist(e, e.entry) < 0.3 || (Math.abs(e.x) < g.arena.hw - e.r && Math.abs(e.z) < g.arena.hh - e.r)) setAct(e, 'walk', 0)
    return
  }
  if (e.act === 'windup') return windup(g, e, at, face, dt)
  if (e.act === 'attack') return attack(g, e, at, dt)
  if (e.act === 'recover') {
    steer(e, 0, 0, 40, dt)
    if (e.actT >= e.actDur) { e.move = null; e.cd = randRange(g, ...at.cd); setAct(e, 'walk', 0) }
    return
  }
  walk(g, e, at, d, face, dt)
}

function walk(g, e, at, d, face, dt) {
  const p = g.player
  e.a = turnTo(e.a, face, (e.kind === 'shield' ? 2.2 : 7) * dt)
  // 槍兵看準你收招的空檔
  const opening = e.kind === 'spear' && (p.act === 'sweep' || p.act === 'slam') && p.actT > p.actDur * 0.4
  const ready = e.cd <= 0 || (opening && e.cd < 0.8)
  const facing = Math.abs(wrap(face - e.a)) < 0.5
  const calm = g.phase === 'dead' || e.pinned > 0
  if (!calm && ready && facing && d < at.range && attackers(g) < MAX_ATTACKERS) return startAttack(g, e, at, face)
  const waiting = calm || (attackers(g) >= MAX_ATTACKERS && !ready) || e.cd > 0.9
  // 這一波只剩三個人時，全部主動靠過來，不用到處找
  const last = g.enemies.length <= 3 && !g.spawn?.queue.length && !g.spawn?.elite
  const keep = last ? Math.min(at.keep, 4.5) : waiting ? Math.max(at.keep, 3.4 + (e.id % 4) * 0.5) : at.keep
  let sp = e.speed
  if (e.guard) return hideBehind(g, e, at, dt)
  if (e.poison > 0) sp *= 0.55 // 毒雲拖住腳步
  if (e.pinned > 0) sp *= 0.25 // 被箭雨釘住
  let inward = 0
  // 你一直跑，近戰就分兩翼包抄，不排成一直線追
  if (at.range < 5 && d > 4 && g.enemies.length >= 4) face += e.orbit * Math.min(0.75, (d - 4) * 0.18)
  if (d > keep + 0.3) inward = 1
  else if (d < keep - 0.6) inward = -0.75
  const side = Math.abs(inward) < 0.5 ? 0.45 : 0.18
  if (d > 7) sp *= 1.15
  if (last && d > 3) sp *= 1.75 // 最後幾個會拼命追，不會拖著不結束
  let vx = Math.sin(face) * inward + Math.cos(face) * e.orbit * side
  let vz = Math.cos(face) * inward - Math.sin(face) * e.orbit * side
  // 繞開柱子
  for (const o of g.arena.props) {
    if (o.state === 'broken') continue
    const dx = e.x - o.x, dz = e.z - o.z, od = Math.hypot(dx, dz), near = o.r + e.r + 0.8
    if (od >= near || od < 1e-4) continue
    const k = (near - od) / near
    vx += (dx / od) * k * 1.6 - (dz / od) * k * e.orbit * 1.4
    vz += (dz / od) * k * 1.6 + (dx / od) * k * e.orbit * 1.4
  }
  for (const h of g.arena.hazards) {
    const { d: hd, nx, nz } = hazardEdge(h, e.x, e.z), near = e.r + 1.2
    if (hd >= near) continue
    const k = (near - hd) / near
    vx += nx * k * 1.4 + nz * k * e.orbit * 2.4
    vz += nz * k * 1.4 - nx * k * e.orbit * 2.4
  }
  // 貼到場邊就換方向繞
  if (Math.abs(e.x) > g.arena.hw - 1 || Math.abs(e.z) > g.arena.hh - 1) { if (rand(g) < 0.02) e.orbit = -e.orbit }
  steer(e, vx * sp, vz * sp, 18, dt)
}

/** 躲在盾兵背後走；盾沒了就各自行動 */
function hideBehind(g, e, at, dt) {
  const p = g.player, s = g.enemies.find((o) => o.id === e.guard)
  if (!s || !s.shield) { e.guard = null; return }
  const a = angleOf(s.x - p.x, s.z - p.z)
  const tx = s.x + Math.sin(a) * 1.35 + Math.cos(a) * 0.65 * e.orbit
  const tz = s.z + Math.cos(a) * 1.35 - Math.sin(a) * 0.65 * e.orbit
  const d = Math.hypot(tx - e.x, tz - e.z)
  const sp = Math.min(e.speed * 1.3, d * 5)
  steer(e, ((tx - e.x) / (d || 1)) * sp, ((tz - e.z) / (d || 1)) * sp, 25, dt)
}

/** 小隊：一面盾護著兩名槍兵，從同一側進場 */
export function spawnSquad(g, opts) {
  const s = spawnEnemy(g, 'shield', { ...opts, fromEdge: true })
  const wide = Math.abs(s.x) > g.arena.hw
  for (const k of [-1, 1]) {
    const e = spawnEnemy(g, 'spear', { ...opts, fromEdge: true, at: { x: s.x + (wide ? 0 : k), z: s.z + (wide ? k : 0) } })
    e.guard = s.id
    e.orbit = k
  }
}

function startAttack(g, e, at, face) {
  e.move = at.move
  e.struck = false
  setAct(e, 'windup', at.windup)
  e.a = face
  if (at.warn) {
    const { ahead = 0, ...shape } = at.warn
    e.warn = addWarn(g, e.id, { ...shape, dur: at.windup })
    e.warn.ahead = ahead
    placeWarn(e)
  }
  emit(g, 'warn', e.x, e.z, { kind: e.kind, move: at.move })
}

function placeWarn(e) {
  const w = e.warn
  if (!w) return
  w.a = e.a
  w.x = e.x + Math.sin(e.a) * (w.ahead || 0)
  w.z = e.z + Math.cos(e.a) * (w.ahead || 0)
}

/** 預判玩家去向的角度 */
function leadAngle(g, e, time) {
  const p = g.player
  return angleOf(p.x + p.vx * time - e.x, p.z + p.vz * time - e.z)
}

function windup(g, e, at, face, dt) {
  steer(e, 0, 0, 40, dt)
  // 前段還會跟著你轉，後段方向鎖死，那時才閃得掉
  if (e.actT < at.windup * 0.6) {
    const target = e.kind === 'archer' ? leadAngle(g, e, dist(e, g.player) / 13) : leadAngle(g, e, 0.12)
    e.a = turnTo(e.a, target, 6 * dt)
    placeWarn(e)
  }
  if (e.actT < e.actDur) return
  removeWarns(g, e.id)
  setAct(e, 'attack', at.attack)
  if (at.lunge) { e.vx = Math.sin(e.a) * at.lunge; e.vz = Math.cos(e.a) * at.lunge }
  if (e.kind === 'archer') shootArrow(g, e, e.a)
  else if (e.kind === 'fire') {
    const p = g.player
    shootPot(g, e, clamp(p.x + p.vx * 0.55, -g.arena.hw + 1, g.arena.hw - 1), clamp(p.z + p.vz * 0.55, -g.arena.hh + 1, g.arena.hh - 1))
  } else {
    if (e.relic === 'guillotine') emit(g, 'burst', e.warn.x, e.warn.z, { kind: 'guillotine', relic: 'guillotine', r: e.warn.r })
    if (e.kind === 'bloat') addZone(g, 'poison', e.x + Math.sin(e.a) * 1.9, e.z + Math.cos(e.a) * 1.9, 1.3, 2.6, true)
    if (e.relic === 'emberspear') for (let i = 1; i <= 4; i++) addZone(g, 'fire', e.x + Math.sin(e.a) * i * 1.4, e.z + Math.cos(e.a) * i * 1.4, 0.7, 1.6, true)
  }
}

function attack(g, e, at, dt) {
  const p = g.player
  if (at.warn && e.kind !== 'archer' && !e.struck && inShape(e.warn, p.x, p.z, PLAYER.r * 0.6)) {
    e.struck = true
    hurtPlayer(g, at.dmg * e.dmgMul, e.kind, e.x, e.z, { heavy: !!at.heavy, move: at.move })
  }
  if (e.actT < e.actDur) return
  steer(e, 0, 0, 200, dt)
  setAct(e, 'recover', at.recover)
}

/** 點是否在預警形狀裡 */
export function inShape(w, x, z, pad = 0) {
  if (!w) return false
  const d = Math.hypot(x - w.x, z - w.z)
  if (w.shape === 'circle') return d < w.r + pad
  if (w.shape === 'cone') return d < w.r + pad && (d < 0.6 || Math.abs(wrap(angleOf(x - w.x, z - w.z) - w.a)) < w.arc / 2 + pad / Math.max(d, 0.5))
  return segDist(x, z, w.x, w.z, w.x + Math.sin(w.a) * w.len, w.z + Math.cos(w.a) * w.len).d < w.w / 2 + pad
}

/** 彼此推開；也會被拖行的屍體與玩家推開 */
function separate(g) {
  const list = g.enemies.filter((e) => !e.held)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]
        const min = a.r + b.r + 0.12
        let dx = b.x - a.x, dz = b.z - a.z
        const d2 = dx * dx + dz * dz
        if (d2 >= min * min) continue
        let d = Math.sqrt(d2)
        if (d < 1e-4) { dx = Math.sin(a.id); dz = Math.cos(a.id); d = 1 }
        const over = Math.min(min - d, 0.25)
        const wa = isBoss(a) ? 0 : isBoss(b) ? 1 : b.weight / (a.weight + b.weight)
        a.x -= (dx / d) * over * wa
        a.z -= (dz / d) * over * wa
        b.x += (dx / d) * over * (1 - wa)
        b.z += (dz / d) * over * (1 - wa)
      }
    }
  }
  const p = g.player
  const dashing = p.act === 'yank'
  for (const e of list) {
    if (!dashing) shove(e, p.x, p.z, PLAYER.r + e.r, isBoss(e) ? 0 : 1, p)
    if (g.chain.move || isBoss(e) || e.y < -0.5) continue
    for (const c of g.corpses) shove(e, c.x, c.z, 0.4 + e.r, 0.25)
  }
  for (const e of list) if (e.act !== 'spawn') collideWorld(g, e, e.r, 0.3)
  collideWorld(g, p, PLAYER.r)
}

function shove(e, x, z, min, share, other) {
  const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz)
  if (d >= min || d < 1e-5) return
  const over = Math.min(min - d, 0.2)
  e.x += (dx / d) * over * share
  e.z += (dz / d) * over * share
  if (other && share < 1) { other.x -= (dx / d) * over * (1 - share); other.z -= (dz / d) * over * (1 - share) }
}
