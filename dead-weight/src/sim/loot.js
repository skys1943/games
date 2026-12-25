// 打寶：三格裝備、三級、詞綴、掉落、合併數值與說明。純函式；rand 由外面傳（0～1）。
//
// gear 物件＝{id, name, slot, tier, relic, affixes:[{id, v, kind?}], level}
//   id 只用來辨識這一件；relic 是名器在 data.js GEAR 的 id（其他級別為 null）。
//   原本 hasGear(g,'barbs') 的判斷，改看 statsOf(gears).relics.includes('barbs')。
// v 的單位：比例的詞綴 0.25＝25%，鏈長是公尺，擊殺回血是點數。
import { GEAR, KINDS } from './data.js'

export const SLOTS = { chain: '鏈', hook: '鉤', shackle: '枷' }
const SLOT_IDS = Object.keys(SLOTS)
export const MAX_LEVEL = 10

/** 舊的只會一件事但做得最好；名器有固定效果，所以隨機數值低一點。三種都可能是對的選擇 */
export const TIERS = {
  old: { id: 'old', name: '舊的', rank: 0, affixes: 1, mul: 1.3 },
  bloody: { id: 'bloody', name: '染血的', rank: 1, affixes: 2, mul: 1 },
  relic: { id: 'relic', name: '名器', rank: 2, affixes: 2, mul: 0.85 },
}
const TIER_IDS = Object.keys(TIERS)

const pct = (v) => `${Math.round(v * 100)}%`
const num = (v) => String(+v.toFixed(2))

/**
 * lo／hi＝[等級 1, 等級 10]，中間直線成長。of＝名字裡的死者，看名字就猜得到長處。
 * text 收 (數值, kind)；fmt 給比較介面用。
 */
export const AFFIXES = {
  sweep: { label: '掃的傷害', lo: [0.12, 0.8], hi: [0.22, 1.38], slots: ['chain', 'hook'], text: (v) => `掃的傷害 +${pct(v)}`, of: ['割麥人', '掃墓人'] },
  slam: { label: '砸地傷害', lo: [0.14, 0.85], hi: [0.25, 1.38], slots: ['shackle', 'chain'], text: (v) => `砸地傷害 +${pct(v)}`, of: ['打樁工', '墜樓者'] },
  yank: { label: '滿扯傷害', lo: [0.14, 0.85], hi: [0.25, 1.38], slots: ['hook', 'shackle'], text: (v) => `滿扯傷害 +${pct(v)}`, of: ['縴夫', '拖刑犯'] },
  tail: { label: '尾端傷害', lo: [0.13, 0.8], hi: [0.24, 1.3], slots: ['hook', 'chain'], text: (v) => `尾端那具的傷害 +${pct(v)}`, of: ['排最後的人', '斷尾匠'] },
  crowd: { label: '每多一具的傷害', lo: [0.04, 0.2], hi: [0.07, 0.34], slots: ['chain', 'shackle'], text: (v) => `鏈上每多一具，傷害再 +${pct(v)}`, of: ['同坑者', '收屍隊'] },
  blast: { label: '擲的爆炸範圍', lo: [0.1, 0.4], hi: [0.18, 0.62], slots: ['hook', 'shackle'], text: (v) => `擲出去的爆炸範圍 +${pct(v)}`, of: ['採石工', '脹死者'] },
  wear: { label: '屍體耐久', lo: [0.2, 1], hi: [0.35, 1.6], slots: ['chain', 'shackle'], text: (v) => `鏈上屍體的耐久 +${pct(v)}`, of: ['醃屍匠', '入殮婦'] },
  reach: { label: '鏈長', lo: [0.3, 1.1], hi: [0.5, 1.7], slots: ['chain'], fmt: (v) => `${num(v)} 公尺`, text: (v) => `鏈長 +${num(v)} 公尺`, of: ['溺死者', '井底人'] },
  elite: { label: '對菁英與頭目傷害', lo: [0.15, 0.85], hi: [0.28, 1.38], slots: ['hook', 'shackle'], text: (v) => `對菁英與頭目的傷害 +${pct(v)}`, of: ['弒主者', '劊子手'] },
  burn: { label: '點燃傷害', lo: [0.3, 1.8], hi: [0.5, 2.8], slots: ['chain', 'hook'], weight: 0.6, text: (v) => `點燃傷害 +${pct(v)}`, of: ['火刑犯', '燒炭人'] },
  leech: { label: '擊殺回血', lo: [0.3, 1.2], hi: [0.5, 2], step: 0.05, slots: ['hook', 'shackle'], weight: 0.8, fmt: (v) => `${num(v)} 點`, text: (v) => `每殺一人回 ${num(v)} 點血`, of: ['放血匠', '餓死者'] },
  yankCd: { label: '扯的冷卻縮短', lo: [0.06, 0.18], hi: [0.1, 0.28], slots: ['shackle', 'hook'], text: (v) => `扯的冷卻縮短 ${pct(v)}`, of: ['逃犯', '跛腳馬伕'] },
  // 以下三種跟「尾端那個人決定你的招」與順勢有關
  kin: { label: '當尾端時的傷害', lo: [0.24, 1.2], hi: [0.4, 1.9], slots: ['hook', 'chain'], kinds: ['bone', 'spear', 'shield', 'archer', 'bloat', 'fire'], text: (v, kind) => `${KINDS[kind].name}當尾端時，傷害 +${pct(v)}`, of: ['認屍人', '點名官'] },
  flow: { label: '每層順勢的傷害', lo: [0.05, 0.25], hi: [0.09, 0.42], slots: ['shackle', 'chain'], text: (v) => `每層順勢，傷害再 +${pct(v)}`, of: ['敲更人', '搖櫓人'] },
  swap: { label: '換尾端後的傷害', lo: [0.18, 1], hi: [0.32, 1.6], slots: ['hook', 'shackle'], text: (v) => `尾端換人後 ${SWAP_TIME} 秒內，傷害 +${pct(v)}`, of: ['盜墓人', '頂罪者'] },
}
export const SWAP_TIME = 4
export const MAX_CD_CUT = 0.55

/** 沒有固定效果的底材 */
const BASES = {
  chain: ['井繩鏈', '吊橋鏈', '犬鏈', '錨鏈'],
  hook: ['肉鋪鉤', '撈屍鉤', '船鉤', '倒吊鉤'],
  shackle: ['囚腳枷', '木枷', '棺釘枷', '石枷'],
}

const pick = (rand, list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))]
const clampLevel = (n) => Math.min(MAX_LEVEL, Math.max(1, Number.isFinite(n) ? n : 1))
const snap = (v, step) => +(Math.round(v / step + 1e-7) * step).toFixed(4)

/** 這個等級與級別擲得出的範圍 [最低, 最高] */
export function affixRange(id, level, tier = 'bloody') {
  const a = AFFIXES[id], t = (clampLevel(level) - 1) / (MAX_LEVEL - 1), { mul } = TIERS[tier]
  return [a.lo, a.hi].map(([from, to]) => snap((from + (to - from) * t) * mul, a.step ?? 0.01))
}

/** 擲 count 條不重複的詞綴。luck 讓數值偏高；avoid＝不要的詞綴 id；kind＝指定 kin 的種類 */
export function rollAffixes(rand, { level = 1, tier = 'bloody', slot = null, count = TIERS[tier].affixes, luck = 0, avoid = [], kind = null } = {}) {
  const out = []
  for (let i = 0; i < count; i++) {
    const free = Object.keys(AFFIXES).filter((id) => (!slot || AFFIXES[id].slots.includes(slot)) && !out.some((o) => o.id === id))
    const wanted = free.filter((id) => !avoid.includes(id))
    const pool = wanted.length ? wanted : free
    let at = rand() * pool.reduce((s, id) => s + (AFFIXES[id].weight ?? 1), 0)
    const id = pool.find((o) => (at -= AFFIXES[o].weight ?? 1) < 0) ?? pool.at(-1)
    const [lo, hi] = affixRange(id, level, tier)
    const v = snap(lo + (hi - lo) * (1 - (1 - rand()) ** (1 + Math.max(0, luck))), AFFIXES[id].step ?? 0.01)
    const affix = { id, v }
    if (AFFIXES[id].kinds) affix.kind = kind || pick(rand, AFFIXES[id].kinds)
    out.push(affix)
  }
  return out
}

function rollTier(rand, level, luck, elite) {
  const relic = (elite ? 0.4 : 0.14) + 0.03 * level + 0.08 * luck
  const bloody = elite ? 1 : 0.42 + 0.02 * level + 0.08 * luck
  const n = rand()
  return n < relic ? 'relic' : n < relic + bloody ? 'bloody' : 'old'
}

/**
 * 做一件裝備。沒給 slot／tier 就隨機。
 * avoidRelics＝不要再出的名器；那一格的名器都避開了，就降成染血的。avoidAffixes＝盡量不要的詞綴。
 */
export function rollGear(rand, { level = 1, slot, tier, luck = 0, elite = false, avoidRelics = [], avoidAffixes = [] } = {}) {
  level = Math.round(clampLevel(level))
  slot ??= pick(rand, SLOT_IDS)
  tier ??= rollTier(rand, level, luck, elite)
  let relic = null
  if (tier === 'relic') {
    const pool = Object.values(GEAR).filter((o) => o.slot === slot && !avoidRelics.includes(o.id))
    if (pool.length) relic = pick(rand, pool).id
    else tier = 'bloody'
  }
  const affixes = rollAffixes(rand, { level, tier, slot, luck, avoid: avoidAffixes })
  const name = `${pick(rand, AFFIXES[affixes[0].id].of)}的 ${relic ? GEAR[relic].name : pick(rand, BASES[slot])}`
  const id = `${slot}-${Math.floor(rand() * 2 ** 32).toString(36)}${Math.floor(rand() * 2 ** 32).toString(36)}`
  return { id, name, slot, tier, relic, affixes, level }
}

/** 粗略強度，只用來避免整批都是垃圾與給介面排序；實際好壞看打法 */
export function gearPower(gear) {
  if (!gear) return 0
  return (gear.relic ? 0.5 : 0) + gear.affixes.reduce((s, a) => s + a.v / affixRange(a.id, MAX_LEVEL)[1], 0)
}

/**
 * 一次掉落。三件時一定是鏈、鉤、枷各一，主詞綴互不相同，不出身上已有的名器，至少一件染血以上，
 * 而且至少一件盡量比身上同一格的強（重擲四次取最好）。
 * owned＝身上的 gear 陣列；slot＝門上承諾的那一格，必定在裡面。菁英另外掉的那件用 {count: 1, elite: true}。
 */
export function rollDrops(rand, { level = 1, count = 3, elite = false, owned = [], slot = null, luck = 0 } = {}) {
  const slots = []
  while (slots.length < count) {
    const bag = SLOT_IDS.slice()
    if (!slots.length && slot) slots.push(...bag.splice(bag.indexOf(slot), 1))
    while (bag.length && slots.length < count) slots.push(...bag.splice(Math.floor(rand() * bag.length), 1))
  }
  const worn = owned.filter(Boolean)
  const drops = []
  const roll = (i, extra = {}) => {
    const others = drops.filter((o, j) => j !== i)
    return rollGear(rand, {
      level, slot: slots[i], luck, elite, ...extra,
      avoidRelics: [...worn, ...others].map((o) => o.relic).filter(Boolean),
      avoidAffixes: others.map((o) => o.affixes[0].id),
    })
  }
  for (let i = 0; i < count; i++) drops.push(roll(i))
  if (count > 1 && drops.every((o) => o.tier === 'old')) drops[0] = roll(0, { tier: 'bloody' })

  const gain = (o) => gearPower(o) - gearPower(worn.find((w) => w.slot === o.slot))
  if (count > 0 && drops.every((o) => gain(o) <= 0)) {
    // 從差距最小的那一格救起
    const at = drops.reduce((best, o, i) => (gain(o) > gain(drops[best]) ? i : best), 0)
    for (let i = 0; i < 4 && gain(drops[at]) <= 0; i++) {
      const next = roll(at, { luck: luck + 2, tier: i > 1 ? 'relic' : 'bloody' })
      if (gain(next) > gain(drops[at])) drops[at] = next
    }
  }
  return drops
}

/**
 * 合併成一份數值。也接受任何帶 affixes 的東西（墓窖帶出來的死人）。
 * 倍率（沒裝備＝1）：sweep slam yank tail blast wear elite burn swap yankCd kin[種類]
 * 加值（沒裝備＝0）：crowd（每多一具）、reach（公尺）、leech（每殺一人）、flow（每層順勢）
 * relics＝身上名器的固定效果 id。
 */
export function statsOf(gears = []) {
  const s = {
    sweep: 1, slam: 1, yank: 1, tail: 1, crowd: 0, blast: 1, wear: 1, reach: 0, elite: 1, burn: 1, leech: 0, yankCd: 1, flow: 0, swap: 1,
    kin: Object.fromEntries(Object.keys(KINDS).map((k) => [k, 1])), relics: [],
  }
  let cut = 0
  for (const gear of gears) {
    if (!gear) continue
    if (gear.relic && GEAR[gear.relic] && !s.relics.includes(gear.relic)) s.relics.push(gear.relic)
    for (const a of gear.affixes || []) {
      if (a.id === 'kin') s.kin[a.kind] += a.v
      else if (a.id === 'yankCd') cut += a.v
      else if (a.id in AFFIXES) s[a.id] += a.v
    }
  }
  s.yankCd = 1 - Math.min(MAX_CD_CUT, cut)
  return s
}

/**
 * 這一下的裝備倍率，直接乘在原本傷害上。不同詞綴相乘，所以湊得起來會滾大。
 * source: 'sweep'|'slam'|'yank'|其他；isTail＝打到人的是尾端那具；tail＝尾端是誰；
 * corpses＝鏈上幾具；flow＝順勢層數；big＝菁英或頭目；swapped＝剛換尾端
 */
export function damageMul(stats, { source, isTail = false, tail = null, corpses = 1, flow = 0, big = false, swapped = false } = {}) {
  const move = source === 'sweep' || source === 'slam' || source === 'yank' ? stats[source] : 1
  return move * (isTail ? stats.tail : 1) * (stats.kin[tail] ?? 1) * (1 + stats.crowd * Math.max(0, corpses - 1)) *
    (1 + stats.flow * flow) * (big ? stats.elite : 1) * (swapped ? stats.swap : 1)
}

/** 介面用說明。fixed＝名器固定效果（沒有就是 null）；lines＝各條詞綴 */
export function describe(gear) {
  return {
    name: gear.name, tierName: TIERS[gear.tier].name, slotName: SLOTS[gear.slot], level: gear.level,
    fixed: gear.relic ? `${GEAR[gear.relic].name}：${GEAR[gear.relic].desc}` : null,
    lines: gear.affixes.map((a) => AFFIXES[a.id].text(a.v, a.kind)),
  }
}

/**
 * a＝身上的（可為 null），b＝地上的。rows 每列 {id, kind, label, from, to, diff, better, fromText, toText}，變好的排前面。
 * lose／gain＝會失去、得到的名器固定效果名稱（沒有就是 null）。
 */
export function compare(a, b) {
  const rows = []
  const key = (o) => `${o.id}/${o.kind ?? ''}`
  const from = new Map((a?.affixes || []).map((o) => [key(o), o]))
  const to = new Map((b?.affixes || []).map((o) => [key(o), o]))
  for (const k of new Set([...to.keys(), ...from.keys()])) {
    const { id, kind = null } = to.get(k) || from.get(k)
    const old = from.get(k)?.v ?? 0, now = to.get(k)?.v ?? 0, def = AFFIXES[id]
    const fmt = def.fmt || pct
    const label = kind ? `${KINDS[kind].name}${def.label}` : def.label
    rows.push({ id, kind, label, from: old, to: now, diff: +(now - old).toFixed(4), better: now > old, fromText: fmt(old), toText: fmt(now) })
  }
  rows.sort((x, y) => (y.diff > 0) - (x.diff > 0))
  const fixed = (o) => (o?.relic && GEAR[o.relic].name) || null
  const same = fixed(a) === fixed(b)
  return { sameSlot: !a || !b || a.slot === b.slot, rows, lose: same ? null : fixed(a), gain: same ? null : fixed(b) }
}
