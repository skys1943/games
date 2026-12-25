// 飛行物、地面效果、預警的更新。
import { DAMAGE, PLAYER } from './data.js'
import { addZone, burstAt, corpseBurst } from './burst.js'
import { addStreak, chainPower, damageEnemy, growth, hurtPlayer, shieldBlocks } from './combat.js'
import { updateRain } from './special.js'
import { attach, dropLoose } from './corpses.js'
import { angleOf, clamp, emit, lerp, nextId, segDist, wrap, TAU } from './util.js'

// ── 擲出的屍體 ─────────────────────────────

export function throwCorpse(g, c, a, returning) {
  const p = g.player
  // 瞄準方向上若有敵人就落在他腳下，否則落在固定距離
  let range = PLAYER.hurlRange, best = Infinity
  for (const e of g.enemies) {
    const d = Math.hypot(e.x - p.x, e.z - p.z)
    const off = Math.abs(wrap(angleOf(e.x - p.x, e.z - p.z) - a))
    if (d > PLAYER.hurlMax || d < 1.5 || off > 0.3) continue
    const score = off * 8 + d * 0.2
    if (score < best) { best = score; range = d }
  }
  const tx = clamp(p.x + Math.sin(a) * range, -g.arena.hw + 0.5, g.arena.hw - 0.5)
  const tz = clamp(p.z + Math.cos(a) * range, -g.arena.hh + 0.5, g.arena.hh - 0.5)
  g.thrown.push({
    id: c.id, kind: c.kind, relic: c.relic, x: c.x, y: c.y, z: c.z, a, roll: c.roll,
    corpse: c, returning, back: false, t: 0, dur: clamp(0.2 + 0.024 * range, 0.24, PLAYER.hurlFlight), sx: c.x, sy: c.y, sz: c.z, tx, tz, hit: new Set(),
    power: chainPower(g, c) / (0.55 + 0.45 * c.weight), weak: returning && c.relic !== 'soulsickle',
  })
}

export function updateThrown(g, dt) {
  for (let i = g.thrown.length - 1; i >= 0; i--) {
    const o = g.thrown[i]
    const ox = o.x, oz = o.z
    o.t += dt
    const u = clamp(o.t / o.dur, 0, 1)
    const tx = o.back ? g.player.x : o.tx, tz = o.back ? g.player.z : o.tz
    // 從身後的位置先經過玩家再飛出去，弧線才像甩出去的
    o.x = lerp(o.sx, tx, u)
    o.z = lerp(o.sz, tz, u)
    o.y = lerp(o.sy, 0.3, u) + Math.sin(Math.PI * u) * (o.back ? 0.8 : 2.2)
    o.roll += dt * 14
    if (o.kind === 'spear' || o.relic === 'soulsickle') pierce(g, o, ox, oz)
    if (u < 1) continue
    if (o.back) {
      g.thrown.splice(i, 1)
      Object.assign(o.corpse, { x: o.x, y: o.y, z: o.z })
      if (g.corpses.length < g.player.cap) attach(g, o.corpse)
      else dropLoose(g, o.corpse)
      continue
    }
    const before = g.combo
    if (o.weak) {
      emit(g, 'burst', o.x, o.z, { kind: 'bone', relic: null, r: 1.8 })
      burstAt(g, o.x, o.z, 1.8, 26 * o.power, { knock: 7 })
    } else corpseBurst(g, o.corpse, o.x, o.z, o.power * (o.corpse.relic ? 1.3 : 1))
    if (g.combo > before) addStreak(g, 1)
    if (o.returning) Object.assign(o, { back: true, t: 0, dur: 0.45, sx: o.x, sy: 0.3, sz: o.z, hit: new Set() })
    else g.thrown.splice(i, 1)
  }
}

function pierce(g, o, ox, oz) {
  for (const e of g.enemies.slice()) {
    if (o.hit.has(e.id) || segDist(e.x, e.z, ox, oz, o.x, o.z).d > 0.6 + e.r) continue
    o.hit.add(e.id)
    damageEnemy(g, e, 24 * o.power, { source: 'burst', kx: Math.sin(o.a) * 6, kz: Math.cos(o.a) * 6, stun: 0.5 })
  }
}

// ── 敵人的飛行物 ─────────────────────────────

export function shootArrow(g, e, a) {
  g.shots.push({ id: nextId(g), kind: 'arrow', x: e.x + Math.sin(a) * 0.5, y: 1.1, z: e.z + Math.cos(a) * 0.5, a, t: 0, dur: 1.6, speed: 13, dmg: 11 * e.dmgMul })
  emit(g, 'shoot', e.x, e.z, { kind: 'arrow' })
}

/** 弓手屍體灑出的箭：只打敵人 */
export function shootMine(g, x, z, a, dmg) {
  g.shots.push({ id: nextId(g), kind: 'arrow', mine: true, x, y: 0.9, z, a, t: 0, dur: 0.55, speed: 24, dmg })
  if (g.shots.length > 80) g.shots.shift()
}

function mineHit(g, s, ox, oz) {
  const e = g.enemies.find((o) => o.y > -0.8 && segDist(o.x, o.z, ox, oz, s.x, s.z).d < o.r + 0.2)
  if (!e) return false
  if (shieldBlocks(g, e)) emit(g, 'block', e.x, e.z, { id: e.id })
  else damageEnemy(g, e, s.dmg, { source: 'sweep', kx: Math.sin(s.a) * 5, kz: Math.cos(s.a) * 5, stun: 0.35 })
  return true
}

export function shootPot(g, e, tx, tz) {
  g.shots.push({ id: nextId(g), kind: 'pot', x: e.x, y: 1.4, z: e.z, a: angleOf(tx - e.x, tz - e.z), t: 0, dur: 0.9, sx: e.x, sz: e.z, tx, tz, dmg: 14 * e.dmgMul })
  addWarn(g, null, { shot: g.lastId, shape: 'circle', x: tx, z: tz, r: 1.7, dur: 0.9 })
  emit(g, 'shoot', e.x, e.z, { kind: 'pot' })
}

export function shootAxe(g, e, a) {
  g.shots.push({ id: nextId(g), kind: 'axe', owner: e.id, x: e.x, y: 1.0, z: e.z, a, dir: a, t: 0, dur: 1.7, sx: e.x, sz: e.z, dmg: 24 * e.dmgMul })
  emit(g, 'shoot', e.x, e.z, { kind: 'axe' })
}

/** 盾屍當尾端：掃到飛來的箭會打回去，掃到斧頭會打落，頭目當場失衡 */
function batted(g, s) {
  const p = g.player
  if (s.mine || p.tail !== 'shield' || g.chain.move?.type !== 'sweep' || g.chain.speed < 15) return false
  const reach = s.kind === 'axe' ? 1.5 : 0.9
  if (!g.corpses.some((c) => segDist(s.x, s.z, c.px, c.pz, c.x, c.z).d < reach)) return false
  emit(g, 'deflect', s.x, s.z, { id: s.id, kind: s.kind })
  return true
}

function batBack(g, s) {
  if (s.kind === 'arrow') {
    Object.assign(s, { mine: true, a: s.a + Math.PI, speed: 24, t: 0, dur: 0.8, dmg: 26 * chainPower(g, g.corpses.at(-1)) })
    return true
  }
  const boss = s.kind === 'axe' && g.enemies.find((e) => e.id === s.owner)
  if (boss) boss.disarmed = true
  if (s.kind === 'pot') g.warns = g.warns.filter((w) => w.shot !== s.id)
  return false
}

export function updateShots(g, dt) {
  const p = g.player
  g.shots = g.shots.filter((s) => {
    const ox = s.x, oz = s.z
    if ((s.kind !== 'pot' || s.t > s.dur * 0.6) && batted(g, s)) return batBack(g, s)
    s.t += dt
    if (s.kind === 'arrow') {
      s.x += Math.sin(s.a) * s.speed * dt
      s.z += Math.cos(s.a) * s.speed * dt
      if (s.mine) { if (mineHit(g, s, ox, oz)) return false } else if (segDist(p.x, p.z, ox, oz, s.x, s.z).d < PLAYER.r + 0.18 && p.inv <= 0) { hurtPlayer(g, s.dmg, 'archer', ox, oz, { move: 'shoot' }); return false }
      if (g.arena.props.some((o) => o.state !== 'broken' && o.kind !== 'gibbet' && Math.hypot(o.x - s.x, o.z - s.z) < o.r)) return false
      return s.t < s.dur && Math.abs(s.x) < g.arena.hw && Math.abs(s.z) < g.arena.hh
    }
    if (s.kind === 'pot') {
      const u = s.t / s.dur
      s.x = lerp(s.sx, s.tx, u)
      s.z = lerp(s.sz, s.tz, u)
      s.y = lerp(1.4, 0.1, u) + Math.sin(Math.PI * u) * 3
      if (u < 1) return true
      emit(g, 'burst', s.tx, s.tz, { kind: 'pot', relic: null, r: 1.7 })
      if (Math.hypot(p.x - s.tx, p.z - s.tz) < 1.7 + PLAYER.r * 0.5) hurtPlayer(g, s.dmg, 'fire', s.tx, s.tz, { move: 'throw' })
      addZone(g, 'fire', s.tx, s.tz, 1.4, 2.2, true)
      return false
    }
    // 斧頭：飛出去畫一個長橢圓再回到主人手上
    const u = s.t / s.dur
    const boss = g.enemies.find((e) => e.id === s.owner)
    if (!boss) return false
    const out = Math.sin(Math.PI * u) * 9.5, side = Math.sin(TAU * u) * 3
    s.x = lerp(s.sx, boss.x, u) + Math.sin(s.dir) * out + Math.cos(s.dir) * side
    s.z = lerp(s.sz, boss.z, u) + Math.cos(s.dir) * out - Math.sin(s.dir) * side
    s.a += dt * 16
    if (segDist(p.x, p.z, ox, oz, s.x, s.z).d < 1.0 + PLAYER.r) hurtPlayer(g, s.dmg, 'butcher', s.x, s.z, { move: 'axe' })
    return u < 1
  })
}

// ── 地面效果與預警 ─────────────────────────────

export function updateZones(g, dt) {
  const p = g.player
  g.zones = g.zones.filter((z) => {
    z.t += dt
    if (z.kind === 'arrows') updateRain(g, z)
    else if (z.foe) {
      if (Math.hypot(p.x - z.x, p.z - z.z) < z.r) hurtPlayer(g, 5, z.kind === 'fire' ? 'fire' : 'bloat', p.x + Math.sin(p.a), p.z + Math.cos(p.a), { sx: z.x, sz: z.z, move: z.kind })
    } else {
      for (const e of g.enemies) {
        if (Math.hypot(e.x - z.x, e.z - z.z) > z.r + e.r * 0.5) continue
        if (z.kind === 'fire') e.burn = Math.max(e.burn, 0.8)
        else e.poison = Math.max(e.poison, 1)
      }
    }
    return z.t < z.dur
  })
  // 脹屍一路滴毒
  const c = g.corpses.at(-1)
  if (c?.kind === 'bloat') {
    c.drip += c.speed * dt
    if (c.drip >= 1.6 && c.y < 0.9) {
      c.drip = 0
      addZone(g, 'poison', c.x, c.z, 0.8, 2.5)
    }
  }
}

export function updateStatus(g, dt) {
  for (const e of g.enemies.slice()) {
    e.tick += dt
    if (e.tick >= 0.5) {
      e.tick -= 0.5
      if (e.burn > 0) damageEnemy(g, e, (DAMAGE.burn / 2) * growth(g), { source: 'fire', quiet: true })
      if (e.poison > 0 && e.hp > 0) damageEnemy(g, e, (DAMAGE.poison / 2) * growth(g), { source: 'poison', quiet: true })
    }
    e.burn = Math.max(0, e.burn - dt)
    e.poison = Math.max(0, e.poison - dt)
    e.flash = Math.max(0, e.flash - dt)
    e.pinned = Math.max(0, e.pinned - dt)
  }
}

export function addWarn(g, owner, w) {
  const warn = { id: nextId(g), owner, a: 0, r: 0, arc: 0, len: 0, w: 0, t: 0, ...w }
  g.warns.push(warn)
  return warn
}

export function updateWarns(g, dt) {
  g.warns = g.warns.filter((w) => { w.t += dt; return w.t < w.dur })
}
