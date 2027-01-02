// 墓相：破過三座墓之後，每座墓帶一條規則（名稱與文案在 data.js 的 OMENS）。規格 docs/omen.md
// g.omen＝這座墓的那一條，null＝沒有：這裡全部不跑，也不抽亂數、不領編號。照影的倒影在 tomb3.js、熄燈多掉一件在 rooms.js、落鐘沿用 oath.js
import { OMENS, STEP } from './data.js'
import { sworn } from '../oath.js'
import { hyp, dist, emit, id, rnd, isBoss, inWarn, addWarn, hurtPlayer, damage, multi, alive } from './core.js'
import { addThrall, endThrall } from './player.js'
import { thrallCap } from './cores.js'
import { eliteOf } from './torn.js'
import { BATCHES, COFFIN, CRYPT, DOOR, ELITES, LETTER, clearSpot } from './rooms.js'
import { OATH, dropKnell } from './oath.js'

/** 全部數值。改之前先跑 dev/omens.mjs */
export const OMEN = {
  bones: { dur: 1.1, r: 2.6, foe: 45, king: 15, dmg: 12, max: 10 },
  knell: { first: 6, every: 9, r: 2.4, foe: 40, bell: 0.8 },
  shade: { n: 2, max: 4 }, // max：場上最多幾個蒙面的，再多就不混
  dark: { v: 1.15, loot: 1 },
  coffin: { first: 3, gap: 3.5, every: 7, cap: 40, king: 14, n: 2, heal: 4, at1: ['cc', 'cg'] }, // king：王的房間場上超過幾隻就不爬；at1：第一間爬的
  guard: { at: 0.6 },
}
export const omen = (g, k) => g.omen === k

// ── 這座墓是哪一條 ──
/** 下一座墓可以走的幾條，先後照種子排，走過的不給，上一場走過的（g.lately）排最後。不抽亂數 */
export function nextOmens(g, tomb) {
  if (!g.omenOn) return []
  const h = (k) => { let t = Math.imul((g.seed | 0) ^ 0x6a09e667, 0x9E3779B1) ^ Math.imul(tomb * 16 + k + 1, 0x85EBCA6B); t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d); t = Math.imul(t ^ (t >>> 12), 0x297a2d39); return (t ^ (t >>> 15)) >>> 0 }
  return Object.keys(OMENS).map((o, k) => [h(k), o]).filter(([, o]) => !g.omens.includes(o)).sort((a, b) => g.lately.includes(a[1]) - g.lately.includes(b[1]) || a[0] - b[0]).map(([, o]) => o)
}
export function enterOmen(g, o) { g.omen = o; g.omens.push(o) }
/** 開場：'roll' 用種子挑，給 id 就是那條，其他當作沒有 */
export function startOmen(g, want, tomb) {
  const given = Object.hasOwn(OMENS, want ?? ''); if (!given && want !== 'roll') return
  g.omenOn = true; enterOmen(g, given ? want : nextOmens(g, tomb)[0])
}
/** 每間房的計時：t＝打了幾秒、call＝該叫守靈的那位進來了 */
export const newOmen = () => ({ t: 0, knellAt: OMEN.knell.first, sent: false, call: false })
const fight = (g) => g.phase === 'wave' || g.phase === 'boss' || g.phase === 'finale'

// ── 爆骨 ──
/** 大一點的敵人死了（core 的 kill 呼叫） */
export function markBones(g, e) {
  const B = OMEN.bones; if (!fight(g) || e.hunter || !OATH.grave.kinds.includes(e.kind) || g.warns.filter((w) => w.bones && !w.gone).length >= B.max) return
  addWarn(g, { x: e.x, z: e.z, r: B.r, dur: B.dur, bones: true, corpse: e.id, boom: { dmg: B.dmg, by: 'bones', move: 'bones' } })
}
/** 炸：敵我都傷（foes 的 stepHazards 呼叫） */
export function burstBones(g, w) {
  const B = OMEN.bones, p = g.player; let n = 0; w.gone = true; emit(g, 'boneBlast', w.x, w.z, { r: w.r })
  for (const e of [...g.enemies]) if (alive(e) && dist(e, w) <= w.r + e.r && damage(g, e, isBoss(e) ? B.king : B.foe, { source: 'bones', sx: w.x, sz: w.z, push: 4, power: 2 }) > 0) n++
  multi(g, n, 'bones', w.x, w.z); if (inWarn(w, p.x, p.z, 0.3)) hurtPlayer(g, B.dmg, 'bones', w.x, w.z)
}
/** 屍體被起屍用掉，或這間打完了：不炸了 */
function calmBones(g, all) { for (const w of g.warns) if (w.bones && !w.gone && (all || !g.corpses.some((c) => c.id === w.corpse && !c.used))) { w.gone = true; emit(g, 'graveCalm', w.x, w.z, { id: w.corpse }) } }

// ── 喪鐘 ──
/** 鐘落地，底下的敵人也被砸 */
export function crush(g, w) { const K = OMEN.knell; let n = 0; for (const e of [...g.enemies]) if (alive(e) && dist(e, w) <= K.r + e.r && damage(g, e, K.foe, { source: 'knell', sx: w.x, sz: w.z, push: 5, power: 2 }) > 0) n++; multi(g, n, 'knell', w.x, w.z) }

// ── 照影、熄燈 ──
/** 這一批混哪幾個蒙面的 */
export function shadeBatch(g) { const S = OMEN.shade, n = Math.min(S.n, S.max - g.enemies.filter((e) => e.veiled && !e.hunter).length - g.queue.filter((q) => q.veiled && !q.hunter).length); return Array.from({ length: Math.max(0, n) }, (_, i) => ({ side: i % 2 ? 2 : 1, kind: (g.batch + i) % 2 ? 'caster' : 'shield' })) }
/** 敵人走多快 */
export const pace = (g) => (g.omen === 'dark' ? OMEN.dark.v : 1)

// ── 多掛的鐘與石棺 ──
const PAIRS = [[6, 0], [7.5, -1], [9, 5.5], [6, 7.5], [9.5, 0], [4.5, 1], [9, -5.5], [7, -7.2], [10.5, 3], [6, 4.5]]
/** 左右對稱的兩處：站得住，不擋門（連門前那條路）、入口、橋與書堆 */
export function hangSpots(g, r) {
  const A = g.arena, ok = (x, z) => clearSpot(g, x, z, r + 1.1) && hyp(Math.abs(x) - DOOR.x, z - DOOR.z) > 4 && !(z < -2 && Math.abs(Math.abs(x) - DOOR.x) < r + 1.3) && hyp(x, z - 8.6) > 4 && hyp(x, z - 3) > 3 && A.mounds.every((m) => hyp(m.x - x, m.z - z) > m.r + r + 0.3) && A.bridges.every((b) => hyp(b.x - x, (b.z0 + b.z1) / 2 - z) > 4.4)
  const L = PAIRS.filter(([x, z]) => ok(x, z) && ok(-x, z)); if (!L.length) return []
  const [x, z] = L[((Math.imul((g.seed | 0) + g.wave * 7 + 3, 2654435761) >>> 9) % Math.min(3, L.length))]; return [{ x: -x, z }, { x, z }]
}
/** 換房間：場地做好之後掛上去 */
export function hangProps(g, room) {
  const kind = omen(g, 'knell') && room !== 'bells' ? 'bell' : omen(g, 'coffin') && room !== 'crypt' ? 'coffin' : null; if (!kind) return
  const r = kind === 'bell' ? OMEN.knell.bell : COFFIN.r, hp = kind === 'bell' ? 1 : g.tomb >= 2 ? COFFIN.hp2 : COFFIN.hp, C = OMEN.coffin
  hangSpots(g, r).forEach(({ x, z }, i) => g.arena.props.push({ id: id(g), kind, prop: true, x, z, r, hp, hpMax: hp, t: 0, cd: 0, dead: false, hung: true, ...(kind === 'coffin' ? { crawl: C.first + i * C.gap } : null) }))
}
/** 這間該來的都出完了 */
const sentAll = (g) => (g.room.id === 'hold' ? g.room.goal <= 0 : g.batch >= BATCHES[g.wave - 1].length)
/** 石棺爬出一組：場上太多、或這間的都出完了就不爬，不打破也能過關 */
function crawl(g) {
  const C = OMEN.coffin, king = g.phase === 'boss', i = g.wave - 1
  if (g.phase === 'finale' || (g.phase === 'wave' && sentAll(g))) return
  for (const q of g.arena.props) if (q.hung && !q.dead && q.kind === 'coffin' && g.omenS.t >= q.crawl) {
    if (g.enemies.length + g.queue.length >= (king ? C.king : C.cap)) continue
    q.crawl = g.omenS.t + C.every; const T = i ? CRYPT.at[i] || CRYPT.at[i + 1] : C.at1, s = T[Math.floor(rnd(g) * T.length)], a = Math.atan2(g.player.x - q.x, g.player.z - q.z)
    for (let k = 0; k < s.length; k++) { const b = a + (k - (s.length - 1) / 2) * 0.8; g.queue.push({ t: k * 0.12, kind: LETTER[s[k]], x: q.x + Math.sin(b) * 1.7, z: q.z + Math.cos(b) * 1.7 }) }
  }
}
/** 打破一具：爬出兩個亡僕幫你，回一點血（core 的 hitProps 呼叫） */
export function coffinGift(g, q) {
  if (!omen(g, 'coffin')) return
  const C = OMEN.coffin, p = g.player, n = Math.min(C.heal, p.hpMax - p.hp)
  for (let i = 0; i < C.n; i++) { const t = addThrall(g, q.x + (i ? 1.1 : -1.1), q.z + 0.4); emit(g, 'risen', t.x, t.z, { id: t.id }) }
  const L = g.thralls.filter((t) => !t.dead && !t.mirror), over = L.length - Math.max(thrallCap(g), 9); for (let i = 0; i < over; i++) endThrall(g, L[i])
  if (n > 0 && g.phase !== 'dead') { p.hp += n; emit(g, 'heal', p.x, p.z, { n }) }
}

// ── 守靈 ──
/** 王掉到六成血，一位菁英進來 */
export function sendGuard(g, at) { const kind = eliteOf(g); g.room.who = kind; g.met.push(kind); g.queue.push({ t: 0.4, kind, x: at.x, z: at.z, elite: true, name: ELITES[kind] }) }

/** 每一步（主角動完、敵人動之前） */
export function stepOmen(g) {
  const S = g.omenS, K = OMEN.knell
  if (!fight(g)) { if (g.phase !== 'dead' && omen(g, 'bones')) calmBones(g, true); return }
  S.t += STEP
  if (omen(g, 'bones')) calmBones(g, false)
  else if (omen(g, 'knell')) { if (S.t >= S.knellAt && !sworn(g, 'knell')) { S.knellAt += K.every; dropKnell(g, true) } }
  else if (omen(g, 'coffin')) crawl(g)
  else if (omen(g, 'guard') && g.phase === 'boss' && !S.sent && g.boss.hp > 0 && g.boss.hp <= g.boss.hpMax * OMEN.guard.at) S.sent = S.call = true
  if (g.phase !== 'wave') for (const q of g.arena.props) { q.t += STEP; q.cd = Math.max(0, q.cd - STEP) } // 王的房間也有鐘與棺：計時照走
}
