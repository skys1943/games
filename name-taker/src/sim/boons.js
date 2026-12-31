// 場外養成帶進場的東西：強化（血量、翻滾、未亡）與起手（掘墓人、執刑人、縱火者、記仇的人）。規格 docs/growth.md
// 名稱與價錢在 src/meta.js；兩者都沒帶時，這裡什麼都不做
import { RULES, SKILLS } from './data.js'
import { isBoss, dist, angTo, emit, areaHit, alive, dropWarns, freeze, multi } from './core.js'
import { addRain, addThrall } from './player.js'

export const START = {
  digger: { n: 2, roll: -1 },
  headsman: { bolt: -1 },
  arson: { r: 1.6, dur: 1.4, hp: -20 },
  grudge: { r: 3.2, dmg: 24, cd: 3, raise: -1 },
}
export const REVIVE = { inv: 1.6, r: 5, stun: 0.8, push: 15 }
export const startOf = (id) => (Object.hasOwn(START, id ?? '') ? id : null)

/** 主角剛做好時套上去 */
export function initBoons(p, boons, start) {
  const s = START[(p.start = startOf(start))], c = p.cd
  p.hp = p.hpMax = RULES.hp + (boons.hp || 0) + (s?.hp || 0)
  c.roll.n = c.roll.max = RULES.rollN + (boons.roll || 0) + (s?.roll || 0)
  c.bolt.n = c.bolt.max = SKILLS.bolt.charges + (s?.bolt || 0)
  p.revive = boons.revive || 0 // 倒下時留多少血，0＝沒有或用掉了
  p.revived = false // 這一場用掉了沒
  p.free = 0 // 執刑人：下一發鏈雷免費
  p.spiteT = 0 // 記仇的人：還要幾秒才能再放
}
/** 起屍的基本數與上限少幾具 */
export const fewer = (p) => (p.start === 'grudge' ? -START.grudge.raise : 0)

/** 開打：掘墓人腳邊爬出亡僕 */
export function fightStart(g) {
  const p = g.player; if (p.start !== 'digger') return
  for (let i = 0; i < START.digger.n; i++) addThrall(g, p.x + (i ? -1.1 : 1.1), p.z - 0.4)
}
export function slashed(p) { if (p.start === 'headsman') p.free = 1 }
export function rolled(g) { const p = g.player, A = START.arson; if (p.start === 'arson') addRain(g, p.x, p.z, A.r, A.dur, false, true) }

/** 記仇的人：扣血之後（還活著）放一圈雷 */
export function spite(g) {
  const p = g.player, S = START.grudge; if (p.start !== 'grudge' || p.spiteT > 0) return
  p.spiteT = S.cd; emit(g, 'spite', p.x, p.z, { r: S.r })
  multi(g, areaHit(g, p.x, p.z, S.r, S.dmg, { source: 'spite', push: 5, power: 1.6 }), 'spite', p.x, p.z)
}
/** 未亡：該倒下的那一下改成站起來。回傳 true＝沒死 */
export function rise(g) {
  const p = g.player, R = REVIVE; if (!(p.revive > 0)) return false
  p.hp = Math.min(p.hpMax, p.revive); p.revive = 0; p.revived = true; p.inv = R.inv
  for (const s of g.shots) s.gone = true
  g.shots = []
  for (const e of g.enemies) {
    if (!alive(e) || isBoss(e) || dist(e, p) > R.r + e.r) continue
    const a = angTo(p, e), k = R.push * (e.elite ? 0.4 : 1)
    e.leap = null; e.y = 0; e.move = null; dropWarns(g, e.id); e.kx = Math.sin(a) * k; e.kz = Math.cos(a) * k
    e.stun = Math.max(e.stun, R.stun); e.act = 'stun'; e.actT = 0; e.actDur = e.stun
  }
  emit(g, 'revive', p.x, p.z, { hp: p.hp }); freeze(g, 0.12)
  return true
}
