// 波次、頭目登場、三選一、勝利後的二十秒。
import { GEAR, PLAYER, RELICS } from './data.js'
import { applyCap } from './corpses.js'
import { makeEnemy, spawnEnemy, spawnSquad } from './enemies.js'
import { emit, rand, shuffle } from './util.js'

/**
 * groups 依序進場、組內洗牌：新敵人先單獨露面，再成群出現。
 * max＝同場上限、gap＝進場間隔、hp＝血量倍率（跟著玩家的成長走）、thin＝骨兵改用的倍率（人多血薄）
 */
export const WAVES = [
  { groups: [{ bone: 10 }], max: 5, gap: 0.8, hp: 1 },
  { groups: [{ bone: 4 }, { bone: 3, spear: 2 }, { squad: 1 }, { bone: 4, spear: 2 }, { squad: 1 }], max: 7, gap: 0.65, hp: 1.8, dmg: 1.05, elite: true },
  { groups: [{ bone: 5, spear: 1 }, { shield: 1 }, { bone: 6, spear: 3 }, { bone: 3, shield: 2, archer: 1 }, { bone: 3, spear: 2, shield: 1, archer: 2 }], max: 9, gap: 0.6, hp: 3.4, thin: 2.1, dmg: 1.05, elite: true },
  { groups: [{ bone: 7, archer: 2 }, { bloat: 1 }, { bone: 12, spear: 3, shield: 3, squad: 2, archer: 5, bloat: 3, fire: 2 }], max: 16, gap: 0.35, hp: 7, thin: 3, dmg: 1.6, pack: 5, elite: true },
  { groups: [{ bone: 18 }, { bone: 36, spear: 4, shield: 4, squad: 3, archer: 7, bloat: 4, fire: 6 }], max: 28, gap: 0.18, hp: 13, thin: 4, dmg: 2, pack: 6 },
]
const LAP_TIME = 20

export function startWave(g, n) {
  g.wave = n
  const w = WAVES[n - 1]
  g.spawn = queueWave(g, w, w.elite ? g.relicOrder[(n - 2) % g.relicOrder.length] : null)
  emit(g, 'wave', g.player.x, g.player.z, { n, max: g.waveMax })
}

/** 把波次排成進場隊伍 */
export function queueWave(g, w, elite) {
  const queue = w.groups.flatMap((group) => shuffle(g, Object.entries(group).flatMap(([kind, n]) => Array(n).fill(kind))))
  return { queue, t: 0.6, elite, half: Math.floor(queue.length / 2) }
}

/** 依間隔與同場上限放人進場 */
export function feedWave(g, s, w, dt) {
  s.t -= dt
  if (s.elite && s.queue.length <= s.half) {
    spawnEnemy(g, RELICS[s.elite].kind, { relic: s.elite, fromEdge: true, hpMul: w.hp, dmgMul: w.dmg || 1 })
    s.elite = null
  }
  if (s.queue.length && s.t <= 0 && g.enemies.length < w.max) {
    const kind = s.queue.shift()
    const opts = { hpMul: kind === 'bone' ? w.thin || w.hp : w.hp, dmgMul: w.dmg || 1 }
    if (kind === 'squad') { spawnSquad(g, opts); s.t = w.gap * 3; return }
    const first = spawnEnemy(g, kind, opts)
    // 後期骨兵成群湧入，讓長鏈一次掃到一整排
    for (let i = 1; i < (w.pack || 1) && kind === 'bone' && first.act === 'spawn' && s.queue[0] === 'bone'; i++) {
      s.queue.shift()
      const side = Math.abs(first.x) > g.arena.hw ? { x: 0, z: 1 } : { x: 1, z: 0 }
      const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.95
      spawnEnemy(g, 'bone', { ...opts, fromEdge: true, at: { x: first.x + side.x * k, z: first.z + side.z * k } })
    }
    s.t = w.gap
  }
}

export const waveDone = (g, s) => !s.queue.length && !s.elite && !g.enemies.length && !g.loose.some((l) => l.rise)

export function startBoss(g, { hpMul = 1, dmgMul = 1 } = {}) {
  g.spawn = null
  const e = makeEnemy(g, 'butcher', 0, -g.arena.hh - 1.5, { hpMul, dmgMul })
  Object.assign(e, { act: 'spawn', actDur: 2, a: 0 })
  g.enemies.push(e)
  g.boss = e.id
  emit(g, 'boss', e.x, e.z, { name: e.name })
}

export function updateWaves(g, dt) {
  if (g.phase === 'dead' || g.phase === 'win') return
  if (g.phase === 'victoryLap') {
    if (!updateLap(g, dt)) return
    g.phase = 'win'
    emit(g, 'win', g.player.x, g.player.z, {})
    return
  }
  if (g.bossDown) {
    startLap(g)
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
  const s = g.spawn
  feedWave(g, s, WAVES[g.wave - 1], dt)
  if (waveDone(g, s)) {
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

export function startLap(g) {
  g.bossDown = false
  g.boss = null
  g.phase = 'victoryLap'
  g.lapOn = true
  g.lap = { t: LAP_TIME, gap: 0.6 }
  g.shots = []
  g.warns = []
  g.zones = g.zones.filter((z) => !z.foe)
  g.player.hp = Math.max(g.player.hp, 40)
  emit(g, 'bossFall', g.player.x, g.player.z, {})
}

/** 回傳 true＝二十秒到了 */
export function updateLap(g, dt) {
  const lap = g.lap
  lap.t -= dt
  lap.gap -= dt
  if (lap.t <= 0) return true
  if (lap.gap <= 0 && lap.t > 2 && g.enemies.length < 32) {
    lap.gap = 0.13
    const kinds = ['bone', 'bone', 'bone', 'spear', 'shield', 'bloat']
    spawnEnemy(g, kinds[Math.floor(rand(g) * kinds.length)], { hpMul: g.lapHp ?? 2.5, speedMul: 1.3 })
  }
  return false
}
