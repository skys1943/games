// 局外：墓窖、難度重數、圖錄。全部是純函式，不改傳入的物件，不碰儲存。
//
// ── 存檔升級建議（src/save.js，目前 VERSION = 1，KEY = 'dead-weight-v1'）────────
// KEY 不要換（換了等於清空進度），VERSION 改 2，defaults() 多一個 meta 區塊，其餘欄位不動：
//   {
//     v: 2, settings, tutorial, best, seen: {kinds, relics, gear},   ← 與 v1 完全相同
//     meta: {
//       heat: 1,        // 上次選的難度重數 1～3
//       heatMax: 1,     // 已開放到第幾重
//       crypt: null | {kind, relic, name, weight, level, trips, affixes: [{id, v, kind?}]},
//     },
//   }
// normalize(raw) 加一行：out.meta = normalizeMeta(raw)。raw 是整份舊存檔：
//   v1 沒有 meta，best.wins > 0 的人直接開到第二重；看不懂的墓窖內容當成空的，不影響其他欄位。
// 圖錄沿用 seen（id → 次數），gear 記名器的 relic id，跟 v1 的九件 id 相同，所以舊紀錄直接有效。
// 舊程式讀到 v2 會先備份原檔到 BAD_KEY 再照 v1 讀，寫回時會丟掉 meta；這點與現有行為一致。
import { GEAR, KINDS, RELICS } from './data.js'
import { AFFIXES, MAX_LEVEL, affixRange, rollAffixes } from './loot.js'

const isObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o)
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k)
const int = (v, fallback, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback)

// ── 難度重數 ─────────────────────────────

/** hp／dmg＝敵人倍率，crowd＝同場上限多幾人，level＝場景等級加多少，luck＝掉落運氣，elites＝多幾波有菁英 */
export const DIFFICULTY = [
  { n: 1, name: '第一重', desc: '白灰還是乾的。', hp: 1, dmg: 1, crowd: 0, level: 0, luck: 0, elites: 0 },
  { n: 2, name: '第二重', desc: '敵人更硬更兇，多一個菁英，掉落更好。', hp: 1.6, dmg: 1.12, crowd: 2, level: 1, luck: 0.5, elites: 1 },
  { n: 3, name: '第三重', desc: '每一處都有菁英。掉落最好。', hp: 2.6, dmg: 1.22, crowd: 4, level: 2, luck: 1, elites: 3 },
]
export const MAX_HEAT = DIFFICULTY.length
export const difficultyOf = (n) => DIFFICULTY[int(n, 1, 1, MAX_HEAT) - 1]

// ── 墓窖 ─────────────────────────────

/** 鏈上哪些可以留下：「第一個」不行，他本來就會在 */
export const buriable = (corpses) => corpses.filter((c) => has(KINDS, c.kind) && (!c.forever || c.buried))

/**
 * 把鏈上一具存起來。第一次入窖時擲詞綴（名器與頭目兩條，其他一條）；
 * 已經有詞綴的（上一趟從墓窖帶出來的）原樣留著，不能靠反覆存取重擲。
 */
export function bury(rand, corpse, { level = 1 } = {}) {
  const { kind } = corpse
  const relic = has(RELICS, corpse.relic) ? corpse.relic : null
  const lv = int(corpse.buried?.level ?? level, 1, 1, MAX_LEVEL)
  const old = corpse.buried?.affixes
  return {
    kind, relic, name: corpse.name || KINDS[kind].name, weight: KINDS[kind].weight + (relic ? 1 : 0), level: lv,
    trips: (corpse.buried?.trips ?? 0) + 1,
    affixes: old ? old.map((a) => ({ ...a })) : rollAffixes(rand, {
      level: lv, count: relic || kind === 'butcher' ? 2 : 1, avoid: kind === 'butcher' ? ['kin'] : [], kind,
    }),
  }
}

/**
 * 開場代替「第一個」：makeCorpse(g, o.kind, o)。沿用「第一個」砸不碎的規則。
 * makeCorpse 不會帶 buried，要自己補：Object.assign(c, {buried: o.buried})。
 * 掛著時把 buried 一起放進 statsOf([...gears, c.buried])。
 */
export function openCrypt(crypt) {
  if (!crypt) return null
  return { kind: crypt.kind, relic: crypt.relic, name: crypt.name, forever: true, hp: 999, hpMax: 999, shield: crypt.kind === 'shield', buried: crypt }
}

/** 這一重能不能帶他出場：砍鏈人要第二重以上。不能就回傳 null（改用「第一個」） */
export const usable = (crypt, difficulty = 1) => (crypt && !(crypt.kind === 'butcher' && difficultyOf(difficulty).n < 2) ? crypt : null)

/** 存檔裡的墓窖：種類不認得就當空的，數值壓回合理範圍 */
export function normalizeCrypt(raw) {
  if (!isObject(raw) || !has(KINDS, raw.kind)) return null
  const relic = has(RELICS, raw.relic) ? raw.relic : null
  const level = int(raw.level, 1, 1, MAX_LEVEL)
  const affixes = []
  for (const a of Array.isArray(raw.affixes) ? raw.affixes : []) {
    if (!isObject(a) || !has(AFFIXES, a.id) || !Number.isFinite(a.v) || affixes.some((o) => o.id === a.id) || affixes.length >= 2) continue
    if (a.id === 'kin' && !AFFIXES.kin.kinds.includes(a.kind)) continue
    const [lo, hi] = affixRange(a.id, level)
    const out = { id: a.id, v: Math.min(hi, Math.max(lo, a.v)) }
    if (a.id === 'kin') out.kind = a.kind
    affixes.push(out)
  }
  return {
    kind: raw.kind, relic, name: typeof raw.name === 'string' && raw.name ? raw.name.slice(0, 24) : KINDS[raw.kind].name,
    weight: KINDS[raw.kind].weight + (relic ? 1 : 0), level, trips: int(raw.trips, 1, 1, 9999), affixes,
  }
}

// ── 局外進度 ─────────────────────────────

export const newMeta = () => ({ heat: 1, heatMax: 1, crypt: null })

/** 收整份存檔（v1 或 v2 都可以），回傳乾淨的 meta 區塊 */
export function normalizeMeta(save) {
  const m = isObject(save?.meta) ? save.meta : {}
  const heatMax = int(m.heatMax, save?.best?.wins > 0 ? 2 : 1, 1, MAX_HEAT)
  return { heat: int(m.heat, 1, 1, heatMax), heatMax, crypt: normalizeCrypt(m.crypt) }
}

/** 一趟結束。crypt 沒給＝維持原本那具。opened＝新開放的重數，沒有就是 null */
export function finishRun(meta, { win = false, heat = meta.heat, crypt } = {}) {
  const heatMax = win ? Math.max(meta.heatMax, Math.min(MAX_HEAT, heat + 1)) : meta.heatMax
  return {
    meta: { ...meta, heatMax, crypt: crypt === undefined ? meta.crypt : crypt },
    opened: heatMax > meta.heatMax ? heatMax : null,
  }
}

// ── 圖錄 ─────────────────────────────

const BOOK = { kinds: KINDS, relics: RELICS, gear: GEAR }
export const newSeen = () => ({ kinds: {}, relics: {}, gear: {} })

/** 加一筆，回傳 {seen, first}；不認得的 id 原樣退回 */
export function addSeen(seen, group, id, n = 1) {
  if (!has(BOOK, group) || !has(BOOK[group], id) || !(n > 0)) return { seen, first: false }
  const count = seen[group]?.[id] || 0
  return { seen: { ...seen, [group]: { ...seen[group], [id]: count + n } }, first: count === 0 }
}

/** 把一趟的累計併進總圖錄；news＝這趟第一次見到的 */
export function mergeSeen(seen, run) {
  const news = []
  for (const group in BOOK) {
    for (const [id, n] of Object.entries(run?.[group] || {})) {
      const r = addSeen(seen, group, id, n)
      seen = r.seen
      if (r.first) news.push({ group, id, name: BOOK[group][id].name })
    }
  }
  return { seen, news }
}

/** 圖錄畫面：沒見過的 name、desc 是 null（只畫剪影） */
export function bookOf(seen) {
  const pages = {}
  let known = 0, total = 0
  for (const group in BOOK) {
    pages[group] = Object.values(BOOK[group]).map((o) => {
      const count = seen?.[group]?.[o.id] || 0
      total++
      if (count) known++
      return { id: o.id, known: count > 0, count, name: count ? o.name : null, desc: count ? o.desc : null }
    })
  }
  return { pages, known, total }
}
