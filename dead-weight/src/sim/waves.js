// 波次、頭目登場、三選一、勝利後的二十秒。
import { ARENA, GEAR, PLAYER, RELICS } from './data.js'
import { applyCap } from './corpses.js'
import { makeEnemy, spawnEnemy } from './enemies.js'
import { emit, rand, shuffle } from './util.js'

/** 每波：依序進場的名單、同場上限、進場間隔、血量倍率 */
export const WAVES = [
  { list: { bone: 12 }, max: 5, gap: 0.8 },
  { list: { bone: 13, spear: 8 }, max: 7, gap: 0.75, elite: true },
  { list: { bone: 11, spear: 6, shield: 6, archer: 5 }, max: 8, gap: 0.7, elite: true },
  { list: { bone: 10, spear: 7, shield: 6, archer: 6, bloat: 5 }, max: 10, gap: 0.6, hp: 1.2, elite: true },
  { list: { bone: 13, spear: 8, shield: 7, archer: 6, bloat: 5, fire: 7 }, max: 12, gap: 0.5, hp: 1.35 },
]
const LAP_TIME = 20

export function startWave(g, n) {
  g.wave = n
  const w = WAVES[n - 1]
  const queue = shuffle(g, Object.entries(w.list).flatMap(([kind, count]) => Array(count).fill(kind)))
  // 第一個進場的一定是骨兵，新敵人不會打頭陣
  queue.sort((a, b) => (a === 'bone' ? 0 : 1) - (b === 'bone' ? 0 : 1) || 0)
  const lead = queue.splice(0, 2)
  g.spawn = { queue: lead.concat(shuffle(g, queue)), t: 0.6, elite: w.elite ? g.relicOrder[(n - 2) % g.relicOrder.length] : null, half: Math.floor(queue.length / 2), cleared: false }
  emit(g, 'wave', g.player.x, g.player.z, { n, max: g.waveMax })
}

function startBoss(g) {
  g.spawn = null
  const e = makeEnemy(g, 'butcher', 0, -ARENA.hh - 1.5)
  Object.assign(e, { act: 'spawn', actDur: 2, a: 0 })
  g.enemies.push(e)
  g.boss = e.id
  emit(g, 'boss', e.x, e.z, { name: e.name })
}

export function updateWaves(g, dt) {
  if (g.phase === 'dead' || g.phase === 'win') return
  if (g.phase === 'victoryLap') return updateLap(g, dt)
  if (g.bossDown) {
    g.bossDown = false
    g.boss = null
    g.phase = 'victoryLap'
    g.lap = { t: LAP_TIME, gap: 0.6 }
    g.shots = []
    g.warns = []
    g.zones = g.zones.filter((z) => !z.foe)
    g.player.hp = Math.max(g.player.hp, 40)
    emit(g, 'bossFall', g.player.x, g.player.z, {})
    return
  }
  if (g.boss) return
  if (g.nextT > 0) {
    g.nextT -= dt
    if (g.nextT > 0) return
    if (g.wantOffer) return makeOffer(g)
    if (g.wave >= g.waveMax || g.bossOnly) startBoss(g)
    else startWave(g, g.wave + 1)
    return
  }
  const s = g.spawn, w = WAVES[g.wave - 1]
  s.t -= dt
  if (s.elite && s.queue.length <= s.half) {
    spawnEnemy(g, RELICS[s.elite].kind, { relic: s.elite, fromEdge: true })
    s.elite = null
  }
  if (s.queue.length && s.t <= 0 && g.enemies.length < w.max) {
    spawnEnemy(g, s.queue.shift(), { hpMul: w.hp || 1 })
    s.t = w.gap
  }
  if (!s.queue.length && !s.elite && !g.enemies.length && !g.loose.some((l) => l.rise)) {
    emit(g, 'clear', g.player.x, g.player.z, { n: g.wave })
    g.player.hp = Math.min(g.player.hpMax, g.player.hp + PLAYER.waveHeal)
    g.wantOffer = g.wave === 2 || g.wave === 4
    g.nextT = 1.4
  }
}

/** 三格各抽一件，優先還沒有的 */
function makeOffer(g) {
  const own = g.player.gear
  g.offer = ['chain', 'hook', 'shackle'].map((slot) => {
    const pool = Object.values(GEAR).filter((x) => x.slot === slot && !own.includes(x.id))
    return pool[Math.floor(rand(g) * pool.length)].id
  })
  g.phase = 'choose'
  g.wantOffer = false
  emit(g, 'offer', g.player.x, g.player.z, {})
}

export function chooseGear(g, index) {
  if (g.phase !== 'choose') return false
  const id = g.offer?.[index]
  if (!id) return false
  equip(g, id)
  g.offer = null
  g.phase = 'play'
  g.nextT = 0.8
  emit(g, 'gear', g.player.x, g.player.z, { id })
  return true
}

export function equip(g, id) {
  const { slot } = GEAR[id]
  g.player.gear = g.player.gear.filter((o) => GEAR[o].slot !== slot).concat(id)
  applyCap(g)
}

function updateLap(g, dt) {
  const lap = g.lap
  lap.t -= dt
  lap.gap -= dt
  if (lap.t <= 0) {
    g.phase = 'win'
    emit(g, 'win', g.player.x, g.player.z, {})
    return
  }
  if (lap.gap <= 0 && lap.t > 2 && g.enemies.length < 22) {
    lap.gap = 0.22
    const kinds = ['bone', 'bone', 'bone', 'spear', 'shield', 'bloat']
    spawnEnemy(g, kinds[Math.floor(rand(g) * kinds.length)], { hpMul: 0.7, speedMul: 1.3 })
  }
}
