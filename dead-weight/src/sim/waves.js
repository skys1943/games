// 波次、頭目登場、三選一、勝利後的二十秒。
import { ARENA, GEAR, PLAYER, RELICS } from './data.js'
import { applyCap } from './corpses.js'
import { makeEnemy, spawnEnemy } from './enemies.js'
import { emit, rand, shuffle } from './util.js'

/**
 * groups 依序進場、組內洗牌：新敵人先單獨露面，再成群出現。
 * max＝同場上限、gap＝進場間隔、hp＝血量倍率（跟著玩家的成長走）、thin＝骨兵改用的倍率（人多血薄）
 */
export const WAVES = [
  { groups: [{ bone: 10 }], max: 5, gap: 0.8, hp: 1 },
  { groups: [{ bone: 5 }, { bone: 8, spear: 7 }], max: 7, gap: 0.7, hp: 1.6, elite: true },
  { groups: [{ bone: 5, spear: 1 }, { shield: 1 }, { bone: 6, spear: 3 }, { bone: 3, shield: 2, archer: 1 }, { bone: 3, spear: 2, shield: 1, archer: 2 }], max: 8, gap: 0.65, hp: 3, thin: 2, elite: true },
  { groups: [{ bone: 7, archer: 2 }, { bloat: 1 }, { bone: 12, spear: 5, shield: 4, archer: 5, bloat: 3, fire: 2 }], max: 14, gap: 0.4, hp: 5, thin: 2, dmg: 1.2, pack: 4, elite: true },
  { groups: [{ bone: 16 }, { bone: 30, spear: 6, shield: 6, archer: 7, bloat: 4, fire: 6 }], max: 24, gap: 0.2, hp: 8, thin: 2.6, dmg: 1.45, pack: 5 },
]
const LAP_TIME = 20

export function startWave(g, n) {
  g.wave = n
  const w = WAVES[n - 1]
  const queue = w.groups.flatMap((group) => shuffle(g, Object.entries(group).flatMap(([kind, n]) => Array(n).fill(kind))))
  g.spawn = { queue, t: 0.6, elite: w.elite ? g.relicOrder[(n - 2) % g.relicOrder.length] : null, half: Math.floor(queue.length / 2), cleared: false }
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
    spawnEnemy(g, RELICS[s.elite].kind, { relic: s.elite, fromEdge: true, hpMul: w.hp, dmgMul: w.dmg || 1 })
    s.elite = null
  }
  if (s.queue.length && s.t <= 0 && g.enemies.length < w.max) {
    const kind = s.queue.shift()
    const opts = { hpMul: kind === 'bone' ? w.thin || w.hp : w.hp, dmgMul: w.dmg || 1 }
    const first = spawnEnemy(g, kind, opts)
    // 後期骨兵成群湧入，讓長鏈一次掃到一整排
    for (let i = 1; i < (w.pack || 1) && kind === 'bone' && first.act === 'spawn' && s.queue[0] === 'bone'; i++) {
      s.queue.shift()
      const side = Math.abs(first.x) > ARENA.hw ? { x: 0, z: 1 } : { x: 1, z: 0 }
      const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.95
      spawnEnemy(g, 'bone', { ...opts, fromEdge: true, at: { x: first.x + side.x * k, z: first.z + side.z * k } })
    }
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
  if (lap.gap <= 0 && lap.t > 2 && g.enemies.length < 32) {
    lap.gap = 0.13
    const kinds = ['bone', 'bone', 'bone', 'spear', 'shield', 'bloat']
    spawnEnemy(g, kinds[Math.floor(rand(g) * kinds.length)], { hpMul: 2.5, speedMul: 1.3 })
  }
}
