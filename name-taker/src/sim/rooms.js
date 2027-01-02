// 房間：房型、場地、波次、門與獎賞、掉落。規則資料與純函式，不碰畫面
import { RELICS, COMBOS, CORES } from './data.js'
import { rnd, id, dist, hyp, inPit } from './core.js'
import { sworn } from '../oath.js'
import { CORE } from './cores.js'
import { eliteOf, awake } from './torn.js'
import { omen, nextOmens, OMEN } from './omen.js'

/** 第一座到第 5 間、第二座到第 8 間；之後各有一位王 */
export const ROOM_MAX = 5, ROOM_MAX2 = 8, ROOM_MAX3 = 11
export const isBossRoom = (r) => r === 'boss' || r === 'boss2' || r === 'boss3'
export const ROOMS = {
  hall: { id: 'hall', name: '前廊', desc: '四根石柱，沒有花樣。把爬出來的都打回去。' },
  pit: { id: 'pit', name: '斷橋', desc: '兩道裂谷，走不過去。斬行與翻滾飛得過，把敵人打下去就死。' },
  bells: { id: 'bells', name: '懸鐘', desc: '任何招打到鐘，鐘就響，震暈旁邊的敵人。雷會經過鐘再跳。' },
  hold: { id: 'hold', name: '守燈', desc: '守住中央的燈三十五秒。燈滅了，黑暗裡的東西會變快。' },
  crypt: { id: 'crypt', name: '棺列', desc: '六具石棺一直爬出敵人，打破才停。斬行與火雨打得破，鏈雷打不動。' },
  boss: { id: 'boss', name: '沉鐘', desc: '喪鐘王在裡面。' },
  flood: { id: 'flood', name: '漲水', desc: '水一直漲退。雷會順著水電到所有人，你站在水裡也一樣。' },
  shelves: { id: 'shelves', name: '書牆', desc: '書架擋得住雷。斬行推得倒，火燒得倒，會壓死下面的人。' },
  boss2: { id: 'boss2', name: '抄經', desc: '抄經王在裡面，他會抄你最常用的招。' },
  mirror: { id: 'mirror', name: '鏡廊', desc: '你出招，對面的倒影也出招。蒙面的人只有倒影打得傷。' },
  crumble: { id: 'crumble', name: '崩階', desc: '地板先裂後塌。看到裂縫就換塊地站，敵人會掉下去。' },
  boss3: { id: 'boss3', name: '無面', desc: '無名王在裡面，他會撕走你的名。' },
}
export const REWARDS = {
  bolt: { id: 'bolt', name: '雷', desc: '掉兩件改變鏈雷的裝備，選一件。' },
  dash: { id: 'dash', name: '斬', desc: '掉兩件改變斬行的裝備，選一件。' },
  rain: { id: 'rain', name: '火', desc: '掉兩件改變火雨的裝備，選一件。' },
  raise: { id: 'raise', name: '屍', desc: '掉兩件改變起屍的裝備，選一件。' },
  roll: { id: 'roll', name: '影', desc: '掉兩件改變翻滾的裝備，選一件。' },
  heal: { id: 'heal', name: '血', desc: '回復 35 點血，並掉一件裝備。' },
  any: { id: 'any', name: '名', desc: '任意三件裝備，選一件。' },
}
export const HEAL = 35
export const DOOR = { x: 5, z: -10.2, r: 1.4, hold: 0.35 }
export const LAMP = { hp: 950, time: 35, dark: 1.3 }
export const COFFIN = { hp: 130, r: 0.9, hp2: 300 } // hp2：第二座墓的棺比較硬

// ── 場地：大小都一樣，柱、谷、機關不同 ──
const P = (...L) => L.map(([x, z, r = 0.9]) => ({ x, z, r }))
const pitRow = (z0, z1, bx, w) => ({ z0, z1, x: bx, w })
const LAYOUT = {
  hall: { pillars: P([-8, -4.5], [8, -4.5], [-8, 4.5], [8, 4.5]) },
  boss: { pillars: P([-8, -4.5], [8, -4.5], [-8, 4.5], [8, 4.5]) },
  pit: { pillars: P([-11.5, 0], [11.5, 0]), rows: [pitRow(-5.2, -2.8, -2.5, 3.6), pitRow(2.8, 5.2, 2.5, 3.6)] },
  bells: { pillars: P([-12, 0], [12, 0]), props: [['bell', -6, -4.2, 0.8], ['bell', 6, -4.2, 0.8], ['bell', -6, 3.8, 0.8], ['bell', 6, 3.8, 0.8]] },
  hold: { pillars: P([-10, -6], [10, -6], [-10, 6], [10, 6]), props: [['lamp', 0, 0, 0.8, LAMP.hp]] },
  crypt: { pillars: P([-12, 0], [12, 0]), props: [-6, 0, 6].flatMap((x) => [['coffin', x, -5.4, COFFIN.r, COFFIN.hp], ['coffin', x, 3.6, COFFIN.r, COFFIN.hp]]) },
  flood: { pillars: P([-12, 0], [12, 0]), mounds: P([-6.5, -4.6, 1.8], [6.5, -4.6, 1.8], [-6.5, 4.4, 1.8], [6.5, 4.4, 1.8]) },
  shelves: { pillars: P([-12, 0], [12, 0]), props: [[-8.4, -4.6, 0.2], [-3, -3.4, 0], [3, -4.6, -0.15], [8.4, -3.4, 0], [-8.4, 2.8, 0], [-3, 4, -0.2], [3, 2.8, 0], [8.4, 4, 0.15]].map(([x, z, a]) => ['shelf', x, z, 1.1, 1, a]) },
  mirror: { pillars: P([-12, 0], [12, 0]) },
  crumble: { pillars: [] },
  boss3: { pillars: P([-12, -8], [12, -8], [-12, 8], [12, 8]) },
  boss2: { pillars: P([-10, -6], [10, -6], [-10, 6], [10, 6]) },
}
export function makeArena(g, room) {
  const L = LAYOUT[room], hw = 15, hh = 11, pits = [], bridges = L.rows || []
  for (const b of bridges) pits.push({ x0: -hw, z0: b.z0, x1: b.x - b.w / 2, z1: b.z1 }, { x0: b.x + b.w / 2, z0: b.z0, x1: hw, z1: b.z1 })
  const hard = room === 'crypt' && g.tomb >= 2
  return {
    hw, hh, pillars: L.pillars.map((p) => ({ ...p })), pits, bridges: bridges.map((b) => ({ ...b })),
    props: (L.props || []).map(([kind, x, z, r, hp = 1, a]) => ({ id: id(g), kind, prop: true, x, z, r, hp: hard ? COFFIN.hp2 : hp, hpMax: hard ? COFFIN.hp2 : hp, t: 0, cd: 0, dead: false, ...(kind === 'shelf' ? { a, burn: 0, fallA: null } : null) })),
    mounds: (L.mounds || []).map((p) => ({ ...p })),
    braziers: [[-13.6, -9.6], [13.6, -9.6], [-8.6, -10.2], [8.6, -10.2], [-13.6, 9.4], [13.6, 9.4]].map(([x, z]) => ({ x, z })),
  }
}

// ── 波次：第幾間決定混哪些敵人。場上剩 next 隻以下就來下一批；過了 wait 秒也會來（清不完就越積越多）──
const B = (crawler, ghoul, shield, caster, next, wait) => ({ at: { crawler, ghoul, shield, caster }, next, wait })
const B2 = (inkling, ghoul, shield, caster, binder, next, wait) => ({ at: { crawler: 3, inkling, ghoul, shield, caster, binder }, next, wait })
const B3 = (crawler, ghoul, shield, caster, binder, statue, thief, next, wait) => ({ at: { crawler, ghoul, shield, caster, binder, statue, thief }, next, wait })
export const BATCHES = [
  [B(9, 0, 0, 0, 3, 6.5), B(9, 2, 0, 0, 4, 6.5), B(12, 3, 0, 0, 6, 6), B(12, 6, 1, 0, 8, 5), B(13, 7, 7, 0, 0, 99)],
  [B(10, 0, 5, 1, 6, 5.5), B(4, 6, 5, 1, 7, 6), B(11, 3, 5, 1, 7, 6), B(6, 7, 6, 2, 0, 99)],
  [B(8, 0, 5, 2, 7, 6), B(4, 5, 5, 3, 7, 6.4), B(10, 4, 4, 2, 7, 6.4), B(8, 3, 5, 4, 0, 99)],
  [B(14, 3, 2, 2, 8, 5.7), B(6, 6, 5, 3, 8, 6.3), B(16, 5, 3, 3, 9, 6.3), B(8, 6, 5, 2, 9, 6.3), B(12, 5, 5, 2, 0, 99)],
  [B(15, 4, 2, 3, 8, 5.7), B(8, 7, 5, 3, 9, 6.3), B(16, 5, 4, 3, 9, 6.3), B(14, 6, 5, 3, 0, 99)],
  // 浸書墓：墨童取代大部分爬屍，每波一兩名裝訂僧
  [B2(11, 2, 4, 1, 1, 8, 6.5), B2(10, 6, 5, 2, 1, 9, 7), B2(13, 5, 5, 3, 1, 10, 7), B2(11, 7, 6, 2, 2, 10, 7), B2(14, 7, 6, 3, 1, 0, 99)],
  [B2(12, 3, 5, 2, 1, 8, 6.5), B2(10, 7, 6, 2, 1, 9, 7), B2(14, 5, 6, 3, 2, 10, 7), B2(11, 8, 6, 3, 1, 10, 7), B2(14, 7, 7, 3, 2, 0, 99)],
  [B2(13, 4, 5, 2, 1, 9, 6.5), B2(10, 8, 6, 3, 1, 10, 7), B2(14, 6, 6, 3, 2, 10, 7), B2(12, 8, 7, 3, 1, 10, 7), B2(14, 8, 7, 3, 2, 0, 99)],
  // 無面墓：爬屍當底，每波兩三尊無面像、一隻拾名鬼
  [B3(13, 3, 5, 2, 0, 2, 0, 11, 5.5), B3(12, 6, 5, 3, 1, 2, 1, 12, 6), B3(14, 6, 5, 3, 0, 2, 1, 12, 6), B3(13, 7, 6, 3, 1, 3, 1, 0, 99)],
  [B3(14, 4, 6, 2, 1, 2, 1, 12, 5.5), B3(12, 7, 6, 3, 1, 3, 1, 13, 6), B3(15, 6, 6, 4, 1, 3, 1, 13, 6), B3(13, 8, 7, 3, 1, 3, 1, 13, 6), B3(15, 7, 7, 4, 1, 3, 1, 0, 99)],
  [B3(15, 5, 6, 3, 1, 3, 1, 12, 5.5), B3(13, 8, 6, 4, 1, 3, 1, 13, 6), B3(16, 7, 7, 4, 1, 3, 1, 13, 6), B3(15, 8, 7, 4, 1, 3, 1, 13, 6), B3(16, 8, 8, 4, 2, 3, 1, 0, 99)],
]
/** 收尾還沒清完時，每隔幾秒再爬出來的一小批（第一間靠它擋住只用一招的人：預告加長後單招斬行、火雨會過關，所以要湧得夠快） */
export const MORE = [{ every: 3, at: { crawler: 9, ghoul: 4 } }, null, { every: 6.5, at: { crawler: 7, ghoul: 2 } }, null, { every: 6.5, at: { crawler: 8, ghoul: 2, caster: 1 } }, null, null, { every: 6.5, at: { inkling: 7, ghoul: 2 } }, null, null, { every: 6.5, at: { crawler: 8, ghoul: 2 } }]
/** 陪葬品與未亡都刻了之後，第一間收尾湧得更快：不然單招斬行、火雨撐得過去。會撞盾收盾的人碰不太到。改之前先跑 dev/income.mjs solo */
export const MORE_BOON = { every: 2.5, at: { crawler: 5, ghoul: 7 }, late: 24, lateAt: { crawler: 9, ghoul: 4, shield: 2 } }
export const HOLD = { every: 4.4, at: [null, { crawler: 8, ghoul: 3, shield: 3, caster: 1 }, { crawler: 8, ghoul: 2, shield: 3, caster: 2 }, { crawler: 11, ghoul: 3, shield: 1, caster: 1 }, { crawler: 12, ghoul: 3, shield: 2, caster: 1 }, null, { inkling: 11, ghoul: 4, shield: 3, caster: 1, binder: 1 }, { inkling: 12, ghoul: 5, shield: 3, caster: 2, binder: 1 }, ...[1, 1, 2].map((s, i) => ({ crawler: 11 + i, ghoul: 4, shield: 3, caster: 2, statue: s, thief: i % 2 }))] }
/** 棺列：每具棺 every 秒爬出一組；過了 rush 秒還沒拆的棺爬得快一倍多 */
export const CRYPT = { every: 5.4, cap: 46, rush: 22, first: { crawler: 8, shield: 4 }, at: [null, ['ccc', 'gc', 's', 'sc'], ['ccc', 'gc', 's', 'sk'], ['cccc', 'gg', 'sc', 'sk'], ['cccc', 'ggc', 'sc', 'sk'], null, ['iiiii', 'ggi', 'sb', 'ssk'], ['iiiii', 'ggi', 'ssb', 'sgk'], ['ccccc', 'ggc', 'ssm', 'sk'], ['ccccc', 'ggcc', 'ssm', 'skt'], ['ccccc', 'gggc', 'ssm', 'skkt']] }
export const LETTER = { c: 'crawler', g: 'ghoul', s: 'shield', k: 'caster', i: 'inkling', b: 'binder', m: 'statue', t: 'thief' }
export const ELITES = { ghoul: '啃名者 莫葛', shield: '不退的 赫敦', caster: '念名人 奧榭' }
/** 給 g 就連墓誌的〈守門〉、墓相的〈守靈〉一起算：每一間都有。sign：那一間是哪條墓相 */
export const isElite = (n, g, sign = g?.omen) => n === 3 || n === 5 || n === 8 || n === 11 || sign === 'guard' || (!!g && sworn(g, 'gate'))

// ── 裝備掉落 ──
const SKILL0 = { fork: 'bolt', rod: 'bolt', boots: 'dash', hilt: 'dash', cloak: 'rain', mask: 'raise' }
export const skillOf = (r) => RELICS[r].skill || SKILL0[r]
const fits = (g, r) => Object.values(COMBOS).some((c) => c.parts.includes(r) && c.parts.some((q) => q !== r && g.player.relics.includes(q) && awake(g, q)))
function draw(g, list, weight) {
  let s = 0; for (const o of list) s += weight(o)
  let r = rnd(g) * s; for (const o of list) { r -= weight(o); if (r < 0) return o } return list[list.length - 1]
}
/** 陪葬品（開場那三件）不給的：帶著這幾件，只按斬行或只按火雨就清得完第一間。後面照常會掉 */
export const NOT_OPENING = ['boots', 'echo', 'crown', 'wave', 'frost', 'decoy', 'hunger', 'shell', 'flash', 'seam', 'coffin', 'grave', 'ram', 'domino']
/** 還沒在這場出現過的；全看過了才回頭拿沒撿的 */
const owned = (g, r) => { const s = skillOf(r); return awake(g, r) && (!RELICS[r].lock || g.gear.includes(r)) && (RELICS[r].tomb || 1) <= g.tomb && ((s !== 'toll' && s !== 'edict' && s !== 'seize' && s !== 'stele') || g.player.names.includes(s)) } // 每座墓有自己的裝備，往下走才掉；改名字的裝備，有那個名才掉
const pool = (g) => { const all = Object.keys(RELICS).filter((r) => !g.player.relics.includes(r) && owned(g, r) && !(g.opening && NOT_OPENING.includes(r))), fresh = all.filter((r) => !g.shown.includes(r)); return fresh.length ? fresh : all }
/** 沒撿過的裝備、沒湊過的共鳴優先：weight＝沒撿過的權重倍數、from＝身上有幾件之後開始保證沒見過的共鳴。改之前先跑 dev/fresh.mjs */
export const UNSEEN = { weight: 3, from: 2 }
/** 撿了這件，馬上湊成一種這個存檔從沒見過的共鳴 */
const opens = (g, r) => g.unseen.combos.some((c) => { const P = COMBOS[c]?.parts; return !!P && P.includes(r) && P.some((q) => q !== r && g.player.relics.includes(q) && awake(g, q)) })
/** 這次掉幾件：〈熄燈〉多一件，開場的陪葬品不算 */
const lootN = (g, reward) => (reward === 'heal' ? 1 : reward === 'any' ? 3 : 2) + (!g.opening && omen(g, 'dark') ? OMEN.dark.loot : 0)
/** last 可以帶最近幾場（同一件可重複），每出現一次權重再減半 */
/** 這次掉哪幾件：獎賞指定哪一招就先從那一招挑，不夠才補任意；至少一件能跟身上的湊共鳴（有得湊時） */
export function pickLoot(g, reward = null) {
  if (g.player.core && !g.opening) return coreLoot(g, reward)
  const U = g.unseen, never = (r) => U.relics.includes(r), n = lootN(g, reward), w = (r) => 0.5 ** g.last.filter((q) => q === r).length * (never(r) ? UNSEEN.weight : 1), out = []
  const all = pool(g); let left = [...all]
  const take = (L) => { const r = draw(g, L, w); out.push(r); left = left.filter((q) => q !== r) }
  const themed = () => left.filter((r) => skillOf(r) === reward), fit = (L) => L.filter((r) => fits(g, r))
  const fresh = left.filter((r) => !g.last.includes(r)), open = !g.player.relics.length // 每場第一次掉的，盡量兩件都是最近沒帶過的：開局就跟上次不一樣
  const want = left.filter((r) => g.fresh.includes(r) && !g.shown.includes(r)) // 刻開了還沒撿過的：保證出現一件，出現過就不再保證
  const virgin = open ? left.filter(never) : [] // 每場第一次掉的，保證有一件是這個存檔從來沒撿過的
  const first = want.length ? want : virgin.length ? virgin : open && fresh.length ? fresh : [fit(themed()), fit(left), themed(), left].find((L) => L.length); if (first) take(first)
  if (U.combos.length && g.player.relics.length >= UNSEEN.from && out.length < n && !out.some((r) => opens(g, r))) { // 湊得出沒見過的共鳴就保證一件，門上寫的那招優先
    const L = left.filter((r) => opens(g, r)), T = L.filter((r) => skillOf(r) === reward); if (L.length) take(T.length ? T : L)
  }
  while (out.length < n && left.length) {
    const L = themed(), M = L.length ? L : left, news = M.filter((r) => !g.last.includes(r))
    take((!open && out.some((r) => !g.last.includes(r))) || !news.length ? M : news) // 盡量有一件是最近沒帶過的
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd(g) * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  for (const r of out) if (!g.shown.includes(r)) g.shown.push(r)
  return out
}
/** 有核心時：至少一件給主力招、至少一件不是；剩下的照門上寫的。各自裡面還是先給刻開沒撿過的、沒見過的共鳴、湊得出共鳴的 */
function coreLoot(g, reward) {
  const p = g.player, U = g.unseen, main = CORES[p.core].skill, n = lootN(g, reward), out = []
  const w = (r) => 0.5 ** g.last.filter((q) => q === r).length * (U.relics.includes(r) ? UNSEEN.weight : 1)
  let left = pool(g); const more = Object.keys(RELICS).filter((r) => !p.relics.includes(r) && !left.includes(r) && owned(g, r)) // more：這場出現過、沒撿的
  const own = (L) => L.filter((r) => skillOf(r) === main), pair = (L) => (main === 'stele' ? L.filter((r) => fits(g, r)) : [])
  const open = !p.relics.length // 第一件裝備盡量是從沒撿過的、最近沒帶過的
  const take = (L) => { const T = [L.filter((r) => g.fresh.includes(r) && !g.shown.includes(r)), open ? L.filter((r) => U.relics.includes(r)) : [], open ? L.filter((r) => !g.last.includes(r)) : [], p.relics.length >= UNSEEN.from ? L.filter((r) => opens(g, r)) : [], L.filter((r) => fits(g, r)), L].find((q) => q.length), r = draw(g, T, w); out.push(r); left = left.filter((q) => q !== r) }
  const M = [own(left), own(more), pair(left), pair(more)].find((L) => L.length) || [], rest = () => { const L = left.filter((r) => !M.includes(r)), T = L.filter((r) => skillOf(r) === reward); return T.length ? T : L }
  if (M.length && (n > 1 || rnd(g) < CORE.pick.heal)) take(M)
  if (out.length < n && rest().length) take(rest())
  while (out.length < n && left.length) { const T = left.filter((r) => skillOf(r) === reward); take(T.length ? T : left) }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd(g) * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  for (const r of out) if (!g.shown.includes(r)) g.shown.push(r)
  return out
}
/** 門：兩扇的房型與獎賞都不同；沒去過的房型優先；獎賞只提供還有貨的 */
export function makeDoors(g) {
  const n = g.wave + 1, door = (x, room, reward) => { const elite = !isBossRoom(room) && isElite(n, g); return { id: id(g), x, z: DOOR.z, room, reward, elite, boss: elite ? eliteOf(g, x > 0 ? 1 : 0, n) : null, near: 0 } }
  if (g.wave === ROOM_MAX) return [door(DOOR.x, 'boss', null)]
  if (g.wave === ROOM_MAX2) return [door(DOOR.x, 'boss2', null)]
  if (g.wave >= ROOM_MAX3) return [door(DOOR.x, 'boss3', null)]
  const left = pool(g), kinds = ['bolt', 'dash', 'rain', 'raise', 'roll'].filter((k) => left.some((r) => skillOf(r) === k))
  if (!g.room.dark) kinds.push('heal'); if (left.length >= 3) kinds.push('any')
  if (!kinds.length) kinds.push('any')
  const w = (k) => (k === 'heal' ? (g.player.hp < 50 ? 2 : g.player.hp > 90 ? 0.4 : 1) : k !== 'any' && !left.some((r) => skillOf(r) === k && !g.last.includes(r)) ? 0.3 : 1)
  const list = g.wave > ROOM_MAX2 ? ['crumble', 'mirror', 'bells', 'hold', 'crypt', 'pit'] : g.wave > ROOM_MAX ? ['shelves', 'hold', 'crypt', 'pit', 'flood'] : ['hall', 'pit', 'bells', 'hold', 'crypt']
  const rooms = list.filter((r) => r !== g.room.id), rw = (r) => (g.path.includes(r) ? 0.12 : 1)
  let r1 = draw(g, rooms, rw), r2 = draw(g, rooms.filter((r) => r !== r1), rw)
  if (n === 7 && g.room.id !== 'shelves' && r1 !== 'shelves' && r2 !== 'shelves') { if (rnd(g) < 0.5) r1 = 'shelves'; else r2 = 'shelves' } // 第 7 間必有書牆
  if (n === 10 && g.room.id !== 'crumble' && r1 !== 'crumble' && r2 !== 'crumble') { if (rnd(g) < 0.5) r1 = 'crumble'; else r2 = 'crumble' } // 第 10 間必有崩階
  const k1 = draw(g, kinds, w), rest = kinds.filter((k) => k !== k1), k2 = rest.length ? draw(g, rest, w) : k1
  return [door(-DOOR.x, r1, k1), door(DOOR.x, r2, k2)]
}

/** 一座打完，北牆開門通往下一座墓；有墓相時兩扇，各是一條不同的墓相 */
export function tombDoor(g) {
  const n = g.wave + 1, door = (x, room, slot, sign) => { const elite = isElite(n, g, sign); return { boss: elite ? eliteOf(g, slot, n) : null, id: id(g), x, z: DOOR.z, room, tomb: g.tomb + 1, reward: 'any', elite, near: 0, ...(sign ? { omen: sign } : null) } }
  const [a, b] = nextOmens(g, g.tomb + 1), R = g.tomb === 1 ? ['flood', 'shelves'] : ['mirror', 'crumble']
  return a ? [door(-DOOR.x, R[0], 0, a), door(DOOR.x, R[1], 1, b)] : [door(DOOR.x, R[0], 0, null)]
}

/** 站得住的地方（不在谷、柱、機關上，也不貼牆） */
export function clearSpot(g, x, z, m = 0.9) {
  const A = g.arena
  return Math.abs(x) < A.hw - m && Math.abs(z) < A.hh - m && !inPit(g, x, z, -m) && ![...A.pillars, ...A.props].some((p) => (!p.dead || p.kind === 'lamp') && hyp(p.x - x, p.z - z) < p.r + m)
}
/** n 件排成一列，找離 at 最近而且每一件都站得住的地方 */
export function lootSpots(g, at, n) {
  const gap = 3.2, off = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap); let best = { x: 0, z: 0 }, bd = 1e9
  for (let x = -12; x <= 12; x += 1) for (let z = -7.5; z <= 9; z += 0.75) { const d = dist({ x, z }, at); if (d < bd && off.every((o) => clearSpot(g, x + o, z))) { bd = d; best = { x, z } } }
  return off.map((o) => ({ x: best.x + o, z: best.z }))
}
