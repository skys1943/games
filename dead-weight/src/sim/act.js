// 第一幕的流程：場景 → 波次 → 清完掉裝備 → 撞門 → 下一處 → 砍鏈人 → 撞開大門。
import { layChain, refreshStats } from './chain.js'
import { applyCap } from './corpses.js'
import { rollDrops } from './loot.js'
import { difficultyOf } from './meta.js'
import { buildStage } from './stages.js'
import { avoidHazards, collideWorld, emit, nextId, rand } from './util.js'
import { feedWave, queueWave, startBoss, startLap, updateLap, waveDone } from './waves.js'

const HEAL = 25, BREATH = 2, BOSS_WAIT = 6, NEAR = 1.7

/** 進到某一處；鏈上的人全部跟著走 */
export function enterStage(g, id, reward = null) {
  const s = buildStage(id, () => rand(g), g.difficulty)
  for (const o of g.thrown) if (g.corpses.length < g.player.cap) g.corpses.push(o.corpse) // 還在飛的也帶走
  Object.assign(g, {
    stage: { ...s, reward, cleared: false },
    arena: { hw: s.hw, hh: s.hh, props: s.props, hazards: s.hazards, theme: s.theme },
    enemies: [], loose: [], thrown: [], shots: [], zones: [], warns: [], drops: [], near: null, preview: null,
    phase: 'play', wave: 0, waveMax: s.waves.length, spawn: null, nextT: 1.6, leaving: null, looted: false,
  })
  g.stage.waveIndex = 0
  g.stage.waveCount = s.waves.length
  const last = s.waves.at(-1)
  g.minion = { bone: { hpMul: last.thin, dmgMul: last.dmg }, other: { hpMul: last.hp, dmgMul: last.dmg } }
  g.lapHp = last.thin
  const p = g.player
  Object.assign(p, { x: s.spawn.x, z: s.spawn.z, a: s.spawn.a, vx: 0, vz: 0, act: 'idle', actT: 0, actDur: 0, strike: null, step: 0, inv: 1 })
  applyCap(g)
  if (Math.abs(s.spawn.x) > s.hw * 0.6) layChain(g, Math.sign(s.spawn.x), 0)
  else layChain(g, 0, 1)
  emit(g, 'stage', p.x, p.z, { id: s.id, name: s.name, index: s.index })
}

export function dropGear(g, gear, x, z) {
  const at = { x, z }
  avoidHazards(g, at, 0.9)
  collideWorld(g, at, 0.9)
  g.drops.push({ id: nextId(g), x: at.x, z: at.z, gear })
  emit(g, 'drop', at.x, at.z, { tier: gear.tier })
}

const roll = (g, opts) => rollDrops(() => rand(g), { level: g.stage.level, owned: g.player.gears, luck: difficultyOf(g.difficulty).luck, ...opts })

/** 菁英身上必掉一件 */
export function eliteDrop(g, e) {
  if (g.stage && !g.lapOn) dropGear(g, roll(g, { count: 1, elite: true })[0], e.x, e.z)
}

/** 三件一字排開在你前方（靠場中央那一側） */
function dropLoot(g) {
  g.looted = true
  const p = g.player
  const d = Math.hypot(p.x, p.z) || 1
  const cx = p.x - (p.x / d) * 3, cz = p.z - (p.z / d) * 3
  roll(g, { count: 3, slot: g.stage.reward }).forEach((gear, i) => dropGear(g, gear, cx + (i - 1) * 2.3, cz))
}

function findNear(g) {
  const p = g.player
  let best = NEAR
  g.near = null
  for (const d of g.drops) {
    const r = Math.hypot(d.x - p.x, d.z - p.z)
    if (r < best) { best = r; g.near = d }
  }
}

/** 換上腳邊那件，舊的留在原地 */
export function useNear(g) {
  const d = g.near, p = g.player
  if (!d) return false
  const old = p.gears.find((o) => o.slot === d.gear.slot)
  p.gears = p.gears.filter((o) => o !== old).concat(d.gear)
  g.drops = g.drops.filter((o) => o !== d)
  if (old) g.drops.push({ id: nextId(g), x: d.x, z: d.z, gear: old })
  refreshStats(g)
  applyCap(g)
  emit(g, 'equip', p.x, p.z, { gear: d.gear })
  findNear(g)
  return true
}

export function updateAct(g, dt) {
  findNear(g)
  if (g.player.buf.use > 0 && g.phase !== 'dead') {
    g.player.buf.use = 0
    useNear(g)
  }
  if (g.phase === 'dead' || g.phase === 'win' || g.empty) return
  if (g.leaving) {
    g.leaving.t -= dt
    if (g.leaving.t > 0) return
    if (g.leaving.to) return enterStage(g, g.leaving.to, g.leaving.reward)
    g.phase = 'win'
    emit(g, 'win', g.player.x, g.player.z, {})
    return
  }
  if (g.phase === 'exit') return
  if (g.phase === 'victoryLap') {
    if (updateLap(g, dt)) openExit(g)
    return
  }
  if (g.bossDown) return startLap(g)
  if (g.boss) return
  if (g.nextT > 0) {
    g.nextT -= dt
    if (g.nextT > 0) return
    if (g.wave >= g.waveMax) return startBoss(g, { hpMul: g.stage.boss.hp, dmgMul: g.stage.boss.dmg })
    g.wave++
    g.stage.waveIndex = g.wave
    const w = g.stage.waves[g.wave - 1]
    g.spawn = queueWave(g, w, w.elite)
    emit(g, 'wave', g.player.x, g.player.z, { n: g.wave, max: g.waveMax })
    return
  }
  const w = g.stage.waves[g.wave - 1]
  feedWave(g, g.spawn, w, dt)
  if (!waveDone(g, g.spawn)) return
  if (g.wave < g.waveMax) { g.nextT = BREATH; return }
  emit(g, 'clear', g.player.x, g.player.z, { n: g.wave, stage: true }) // 整處清完才發，波與波之間不發
  g.player.hp = Math.min(g.player.hpMax, g.player.hp + HEAL)
  dropLoot(g)
  if (g.stage.boss) g.nextT = BOSS_WAIT // 頭目進場前，留時間挑裝備
  else openExit(g)
}

function openExit(g) {
  g.phase = 'exit'
  g.stage.cleared = true
  g.shots = g.shots.filter((s) => s.mine)
  g.zones = g.zones.filter((z) => !z.foe)
}
