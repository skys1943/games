// 範圍傷害與地面效果。
import { damageEnemy } from './combat.js'
import { hitProps } from './props.js'
import { angleOf, emit, nextId } from './util.js'

export function burstAt(g, x, z, r, dmg, { source = 'burst', knock = 8, down = 0, burn = 0, stun = 0.4 } = {}) {
  const hits = g.enemies.filter((e) => Math.hypot(e.x - x, e.z - z) < r + e.r)
  let total = 0
  for (const e of hits) {
    const a = angleOf(e.x - x, e.z - z)
    total += damageEnemy(g, e, dmg, { source, kx: Math.sin(a) * knock, kz: Math.cos(a) * knock, down, stun, burn, n: hits.length })
  }
  g.bestHit = Math.max(g.bestHit, Math.round(total))
  if (hits.length >= 3) emit(g, 'multi', x, z, { n: hits.length, dmg: Math.round(total), source })
  return hits.length
}

/** foe＝true 時傷玩家，否則傷敵人 */
export function addZone(g, kind, x, z, r, dur, foe = false) {
  g.zones.push({ id: nextId(g), kind, x, z, r, t: 0, dur, foe })
  if (g.zones.length > 90) g.zones.shift()
}

/** 夠重或會爆的屍體砸中正在舉斧的頭目，可以打斷他 */
function joltBoss(g, x, z, r) {
  for (const e of g.enemies) {
    if (e.kind === 'butcher' && e.act === 'windup' && Math.hypot(e.x - x, e.z - z) < r + e.r) e.jolted = true
  }
}

export function breakShields(g, x, z, r) {
  for (const e of g.enemies) {
    if (!e.shield || Math.hypot(e.x - x, e.z - z) > r + e.r) continue
    e.shield = false
    emit(g, 'shieldBreak', e.x, e.z, { id: e.id })
  }
}

/** 箭袋炸開：追著遠程敵人射，最多 4 個 */
function quiver(g, x, z, dmg) {
  const far = g.enemies.filter((e) => (e.kind === 'archer' || e.kind === 'fire') && Math.hypot(e.x - x, e.z - z) < 12)
  for (const e of far.slice(0, 4)) {
    const a = angleOf(e.x - x, e.z - z)
    damageEnemy(g, e, dmg, { source: 'burst', kx: Math.sin(a) * 6, kz: Math.cos(a) * 6, down: 0.8 })
  }
}

/** 擲出的屍體落地時，依種類有不同效果 */
export function corpseBurst(g, c, x, z, mul = 1) {
  const spec = {
    bone: { r: 2.0, dmg: 46, down: 0.8 },
    spear: { r: 1.6, dmg: 52, down: 0.6 },
    shield: { jolt: true, r: 2.4, dmg: 44, down: 1.5, knock: 12 },
    archer: { r: 2.7, dmg: 40 },
    bloat: { jolt: true, r: 2.6, dmg: 34, down: 0.6 },
    fire: { jolt: true, r: 3.3, dmg: 72, down: 0.8, knock: 11, burn: 3 },
    butcher: { r: 5, dmg: 160, down: 1.5, knock: 14 },
  }[c.kind]
  spec.r *= g.stats?.blast ?? 1
  hitProps(g, null, { ax: x, az: z, bx: x, bz: z, w: 0, r: spec.r })
  emit(g, 'burst', x, z, { kind: c.kind, relic: c.relic, r: spec.r })
  if (c.kind === 'fire' || c.kind === 'butcher') breakShields(g, x, z, spec.r)
  burstAt(g, x, z, spec.r, spec.dmg * mul, { knock: spec.knock ?? 8, down: spec.down ?? 0, burn: spec.burn ?? 0 })
  // 每種屍體各解一種麻煩：毒雲拖住人群、火祭炸開盾牌、箭袋回敬遠處的弓手與火祭
  if (spec.jolt) joltBoss(g, x, z, spec.r)
  if (c.kind === 'bloat') addZone(g, 'poison', x, z, 3.6 * (g.stats?.blast ?? 1), 6)
  if (c.kind === 'archer') quiver(g, x, z, 46 * mul)
  if (c.kind === 'fire') addZone(g, 'fire', x, z, 2.2, 1.6)
}
