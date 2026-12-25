// 第一幕〈白灰刑場〉的場景資料。純函式；rand 由外面傳（0～1）。
//
// buildStage 回傳：
//   {id, index, name, sub, tip, theme, level, hw, hh, spawn:{x,z,a}, props, hazards, waves, boss, doors, last}
// props  {kind, x, z, r, a}；可破壞的另有 hp（要打幾下，不是血量）、hpMax、state（'whole' → 'broken'）
//   cage 另有 body（裡面是誰）、live（true＝掉出來是活菁英）、relic
//   gibbet 另有 body（吊著誰，掃斷 → loose）
//   brazier 是實心的火盆，state 'lit'，heat＝屍體甩過多近會著火（公尺，從中心算）
// hazards 沿用 m1.md：pit {x,z,r}、firetrench {x,z,w,len,a}（沿 a 方向長 len）。敵人走路要會繞開。
// waves  與 waves.js 的 WAVES 同格式，差別：elite 直接是名器 id（或 null）；hp、thin、dmg 已乘上難度與 LOOT_HP；
//   boss.hp 是 makeEnemy 的 hpMul，同樣乘過。count＝這波人數（squad 算 3 人，菁英也算）
// doors  {id, x, z, a, w, to, label, desc, reward, hp, hpMax, open}；hp＝要撞幾下；
//   reward＝這扇門後必掉的那一格，走進去後清場時傳給 rollDrops 的 slot。
//   to＝下一處 id；最後一處是 null（撞開就贏）。boss 那處要等頭目死了才能撞
import { RELICS } from './data.js'
import { SLOTS } from './loot.js'
import { difficultyOf } from './meta.js'

const HALF = Math.PI / 2
/** 撞門要幾下；門框半寬；物件邊到邊最少留多少，鏈子才甩得開 */
export const DOOR = { hits: 3, w: 3 }
export const PROP_GAP = 2.6
/** 預留給裝備的血量：模擬 3000 趟、每次挑最有用的一件，到各處時的平均傷害倍率。沒接裝備前可除掉它來測 */
export const LOOT_HP = [0.75, 1.05, 2.3, 5]
/** 各處掉落的等級 */
const LEVELS = [1, 4, 6, 8]
const SQUAD = 3

const pillar = (x, z) => ({ kind: 'pillar', x, z, r: 0.75, a: 0 })
const stump = (x, z, a = 0) => ({ kind: 'stump', x, z, r: 0.55, a })
const gallows = (x, z) => ({ kind: 'gallows', x, z, r: 1.1, a: 0 })
const cage = (x, z, a = 0) => ({ kind: 'cage', x, z, r: 0.95, a, hp: 2, state: 'whole' })
const gibbet = (x, z, body = null) => ({ kind: 'gibbet', x, z, r: 0.35, a: 0, hp: 1, state: 'whole', body })
const brazier = (x, z) => ({ kind: 'brazier', x, z, r: 0.7, a: 0, state: 'lit', heat: 1.7 })

/** bodies＝籠子與絞架上可能是誰；重複寫代表機率高 */
export const STAGES = {
  ash: {
    id: 'ash', index: 0, name: '白灰原', sub: '灰不是雪，是燒剩的人。', tip: '認識骨兵與槍兵；掃斷吊繩，死人就是你的', theme: 'ash', hw: 17, hh: 12, spawn: { x: 0, z: 4 },
    gates: [{ x: 9 }], next: ['cage'], mirror: true,
    props: [gallows(0, -7.6), pillar(-10, -5), pillar(-9.5, 6), pillar(10.5, 6.2), stump(4.6, -8.6, 0.6), gibbet(-5.6, -1.6, 'bone'), gibbet(6, -2.4, 'spear')],
    hazards: [], bodies: ['bone', 'spear'],
    waves: [
      { groups: [{ bone: 10 }], max: 5, gap: 0.8, hp: 1 },
      { groups: [{ bone: 5 }, { bone: 4, spear: 2 }, { bone: 5, spear: 4 }], max: 7, gap: 0.65, hp: 1.6 },
      { groups: [{ bone: 5, spear: 1 }, { squad: 1 }, { bone: 5, spear: 1 }], max: 8, gap: 0.55, hp: 2, pack: 3 },
    ],
  },
  // 窄：敵人被兩側的牆擠成一排，直線的砸地與槍兵長刺最好用
  cage: {
    id: 'cage', index: 1, name: '籠巷', sub: '每個籠子都還有人。大多不動了。', tip: '巷子窄，人會擠成一排；砸地和長刺一次貫穿', theme: 'cage', hw: 24, hh: 8, spawn: { x: -20, z: 0 },
    gates: [{ x: 8 }, { x: 14 }, { x: 20 }], next: ['gallows', 'firepit', 'well'], pickOne: true,
    props: [
      cage(-17, -4.2, 0.2), cage(-11.5, -4.2, -0.1), cage(-6, -4.2, 0.1), cage(-0.5, -4.2, -0.2),
      cage(-14.2, 4.2, 0.1), cage(-8.7, 4.2, -0.2), cage(-3.2, 4.2, 0), cage(2.3, 4.2, 0.2), cage(7.8, 4.2, -0.1), cage(13.3, 4.2, 0.1), cage(18.8, 4.2, 0),
    ],
    hazards: [], bodies: ['spear', 'spear', 'bone', 'bone', 'shield', 'archer', 'bloat'], liveChance: 0.35,
    waves: [
      { groups: [{ bone: 5 }, { shield: 1, spear: 1, bone: 3 }], max: 6, gap: 0.65, hp: 4, thin: 3.4, pack: 3 },
      { groups: [{ bone: 5, spear: 1 }, { squad: 1, bone: 3 }], max: 8, gap: 0.6, hp: 6, thin: 4.8, pack: 3 },
      { groups: [{ bone: 7, archer: 1 }, { shield: 1, bone: 3 }], max: 9, gap: 0.55, hp: 7, thin: 5.2, pack: 4 },
      { groups: [{ bone: 5, shield: 1 }, { squad: 1, bone: 5, spear: 2 }], max: 10, gap: 0.5, hp: 8, thin: 5.8, pack: 4, elite: 'any' },
    ],
  },
  // 弓手多、場子大；吊著的人是現成的彈藥，擲光了再掃一排下來
  gallows: {
    id: 'gallows', index: 2, name: '絞架林', sub: '風一吹，整片林子都在點頭。', tip: '弓手站得遠；吊著的死人都能掃下來擲', theme: 'gallows', hw: 18, hh: 13, spawn: { x: 0, z: 9.5 },
    gates: [{ x: 9 }], next: ['block'], mirror: true, relic: 'soulsickle',
    props: [
      gibbet(-13, -7.5), gibbet(-7, -8.6), gibbet(-0.5, -7.6), gibbet(-10.5, -2.2), gibbet(-4, -3), gibbet(3.4, -2.4), gibbet(10.6, -3.4),
      gibbet(-13.2, 3.6), gibbet(-6.4, 3.4), gibbet(6.6, 3.2), gibbet(13.2, 3.4), stump(3.6, -9.6, 0.4), stump(-9.5, 9, 1.1),
    ],
    hazards: [], bodies: ['bone', 'bone', 'spear', 'archer', 'shield', 'bloat', 'fire'],
    risk: '弓手成群。滿場吊著的死人隨你拿。',
    waves: [
      { groups: [{ archer: 3, bone: 7 }, { archer: 3, bone: 8, spear: 1 }], max: 11, gap: 0.45, hp: 13, thin: 9, dmg: 1.2, pack: 3 },
      { groups: [{ archer: 4, bone: 9 }, { squad: 1, archer: 3, bone: 5 }], max: 13, gap: 0.4, hp: 16, thin: 10, dmg: 1.3, pack: 3 },
      { groups: [{ bone: 14, archer: 2 }, { spear: 3, archer: 3 }], max: 15, gap: 0.3, hp: 17, thin: 10, dmg: 1.35, pack: 6 },
      { groups: [{ archer: 5, bone: 10 }, { bone: 5, archer: 3, bloat: 2 }], max: 15, gap: 0.35, hp: 19, thin: 11, dmg: 1.4, pack: 5, elite: 'own' },
    ],
  },
  // 火溝橫在場中，四角火盆。把人甩過溝、把屍體甩過火盆
  firepit: {
    id: 'firepit', index: 2, name: '火坑場', sub: '燒了三年，柴一直有人補。', tip: '讓死人掃過火盆會著火；把活人甩進火溝', theme: 'firepit', hw: 17, hh: 12, spawn: { x: 0, z: 8 },
    gates: [{ x: 9 }], next: ['block'], mirror: true, relic: 'emberspear',
    props: [brazier(-6.6, 4), brazier(6.6, 4), brazier(-8.6, -6.6), brazier(4.4, -6.9), pillar(-13.6, 0), pillar(13.6, 0), gibbet(-2, -8.4)],
    hazards: [{ kind: 'firetrench', x: 0, z: -1.6, w: 1.8, len: 12, a: HALF }], bodies: ['bone', 'bloat'],
    risk: '火祭與火溝。火盆能點燃你的死人。',
    waves: [
      { groups: [{ bone: 12, spear: 2 }, { fire: 2, bone: 7 }], max: 12, gap: 0.4, hp: 13, thin: 9, dmg: 1.2, pack: 5 },
      { groups: [{ bone: 12, fire: 2 }, { spear: 4, bone: 6, fire: 1 }], max: 14, gap: 0.35, hp: 16, thin: 10, dmg: 1.3, pack: 5 },
      { groups: [{ bone: 14 }, { fire: 3, spear: 3, bone: 2 }], max: 16, gap: 0.3, hp: 17, thin: 10, dmg: 1.35, pack: 6 },
      { groups: [{ bone: 12, spear: 3 }, { bone: 6, fire: 2, bloat: 1 }], max: 16, gap: 0.3, hp: 19, thin: 11, dmg: 1.4, pack: 6, elite: 'own' },
    ],
  },
  // 又硬又重的敵人，用打的很久，拍進井裡一下就沒了
  well: {
    id: 'well', index: 2, name: '枯井', sub: '井裡沒有水聲，只有回話。', tip: '盾兵和脹屍很硬，拍進井裡就不用打；你自己也別掉下去', theme: 'well', hw: 16, hh: 12, spawn: { x: 0, z: 8 },
    gates: [{ x: 9 }], next: ['block'], mirror: true, relic: 'guillotine',
    props: [pillar(-11.6, -6), pillar(11.6, -5.2), stump(-9.6, 6.4, 0.3), stump(9.8, 6.6, 0.9), gibbet(-5.4, 3.6, 'shield'), gibbet(5.6, 3.4, 'shield'), gibbet(0, -8.2, 'shield')],
    hazards: [{ kind: 'pit', x: 0, z: -1.6, r: 2.7 }], bodies: ['shield'],
    risk: '盾兵與脹屍。掉進井裡的都不會回來。',
    waves: [
      { groups: [{ shield: 3, bone: 11 }, { shield: 2, bone: 4, spear: 2 }], max: 11, gap: 0.45, hp: 13, thin: 9, dmg: 1.05, pack: 4 },
      { groups: [{ bloat: 2, bone: 12 }, { squad: 2, bone: 4, shield: 1 }], max: 13, gap: 0.4, hp: 16, thin: 10, dmg: 1.15, pack: 4 },
      { groups: [{ bone: 14, shield: 2 }, { shield: 3, spear: 2, bloat: 1 }], max: 14, gap: 0.35, hp: 17, thin: 10, dmg: 1.2, pack: 6 },
      { groups: [{ shield: 4, bone: 9 }, { squad: 1, bloat: 3, bone: 5 }], max: 14, gap: 0.35, hp: 19, thin: 11, dmg: 1.3, pack: 5, elite: 'own' },
    ],
  },
  // 前兩波讓你把鏈子掛滿，再打砍鏈人；兩具吊著的是被砍斷後的補給
  block: {
    id: 'block', index: 3, name: '斬首台', sub: '他一次只砍一個。鏈子也算一個。', tip: '斧頭高舉就把鏈子收走；他劈空卡住時全力打', theme: 'block', hw: 17, hh: 12, spawn: { x: 0, z: 7 },
    gates: [{ x: 0 }], next: [null], boss: { kind: 'butcher', hp: 0.8, dmg: 0.55 }, mirror: true,
    props: [pillar(-11.8, -6.4), pillar(11.8, -6.4), gibbet(-9, 3.6, 'spear'), gibbet(9, 3.6, 'shield'), stump(-5.6, -9, 0.6), stump(12.6, 8.4, 0.2)],
    hazards: [], bodies: ['spear', 'shield'],
    risk: '砍鏈人在等你。',
    waves: [
      { groups: [{ bone: 10, spear: 2 }, { squad: 1, bone: 5, archer: 2 }], max: 15, gap: 0.3, hp: 15, thin: 6.5, dmg: 1.25, pack: 5 },
      { groups: [{ bone: 14, shield: 1 }, { spear: 3, archer: 2, fire: 1 }], max: 18, gap: 0.28, hp: 16.5, thin: 7, dmg: 1.3, pack: 6 },
      { groups: [{ bone: 18, fire: 1 }, { squad: 1, bone: 8, archer: 2, bloat: 1 }], max: 20, gap: 0.25, hp: 18, thin: 7.5, dmg: 1.35, pack: 6 },
    ],
  },
}
export const FIRST_STAGE = 'ash'

const pick = (rand, list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))]
const sizeOf = (w) => w.groups.reduce((s, o) => s + Object.entries(o).reduce((n, [k, c]) => n + c * (k === 'squad' ? SQUAD : 1), 0), 0)

/**
 * 清完 id 之後的門（還沒有座標）。三選一時左右順序與獎勵每趟不同，三扇的獎勵互不相同。
 * buildStage 已經放進 doors，通常不用另外呼叫。
 */
export function nextDoors(id, rand) {
  const { next } = STAGES[id]
  const bag = (list) => { const left = list.slice(); return () => left.splice(Math.min(left.length - 1, Math.floor(rand() * left.length)), 1)[0] }
  const place = bag(next), slots = bag(Object.keys(SLOTS))
  return next.map(() => {
    const to = place(), s = STAGES[to]
    if (!s) return { id: 'door-out', to: null, label: '刑場大門', desc: '用他把門撞開。', reward: null }
    const reward = s.next[0] === null ? null : slots()
    const loot = [s.relic && `菁英拿著${RELICS[s.relic].name}。`, reward && `必掉一件${SLOTS[reward]}。`].filter(Boolean).join('')
    return { id: `door-${to}`, to, label: s.name, desc: (s.risk || s.tip + '。') + loot, reward }
  })
}

/** 每次進場都建新的物件，改它不會動到 STAGES。difficulty＝1～3 */
export function buildStage(id, rand, difficulty = 1) {
  const s = STAGES[id]
  if (!s) throw new Error(`沒有這個場景：${id}`)
  const d = difficultyOf(difficulty)
  const flip = s.mirror && rand() < 0.5 ? -1 : 1 // 左右對調，重玩時不會每次一樣
  const mirror = (o) => ({ ...o, x: o.x * flip || 0, a: (o.a ?? 0) * flip || 0 })

  const props = s.props.map((o) => {
    const p = mirror(o)
    if (p.hp) p.hpMax = p.hp
    if ('body' in p || p.kind === 'cage') p.body ??= pick(rand, s.bodies)
    if (p.kind === 'cage') Object.assign(p, { live: false, relic: null })
    return p
  })

  // 一處裡的菁英不重複；難度高的多幾波有菁英，從最後一波往前加
  const relics = Object.keys(RELICS)
  const take = (want) => relics.splice(want ? relics.indexOf(want) : Math.min(relics.length - 1, Math.floor(rand() * relics.length)), 1)[0]
  const waves = s.waves.map((w) => ({ ...w, groups: w.groups.map((o) => ({ ...o })), elite: w.elite ? take(w.elite === 'own' ? s.relic : null) : null }))
  if (s.index > 0) {
    for (let i = waves.length - 1, more = d.elites; i >= 0 && more > 0 && relics.length; i--) {
      if (waves[i].elite) continue
      waves[i].elite = take()
      more--
    }
  }
  const budget = LOOT_HP[s.index]
  for (const w of waves) {
    w.count = sizeOf(w) + (w.elite ? 1 : 0)
    w.hp = +(w.hp * d.hp * budget).toFixed(2)
    w.thin = +((w.thin ?? w.hp / d.hp / budget) * d.hp * budget).toFixed(2)
    w.dmg = +((w.dmg ?? 1) * d.dmg).toFixed(2)
    w.max += d.crowd
  }
  if (s.liveChance && rand() < s.liveChance && relics.length) {
    // 第一個籠子就在腳邊，不放活的
    const c = pick(rand, props.filter((p) => p.kind === 'cage').slice(1))
    const relic = take()
    Object.assign(c, { live: true, relic, body: RELICS[relic].kind })
  }

  const doors = nextDoors(id, rand).map((o, i) => ({ ...o, x: s.gates[i].x * flip || 0, z: -s.hh, a: 0, w: DOOR.w, hp: DOOR.hits, hpMax: DOOR.hits, open: false }))
  return {
    id, index: s.index, name: s.name, sub: s.sub, tip: s.tip, theme: s.theme, hw: s.hw, hh: s.hh,
    level: LEVELS[s.index] + d.level, spawn: { x: s.spawn.x * flip || 0, z: s.spawn.z, a: Math.PI },
    props, hazards: s.hazards.map(mirror), waves,
    boss: s.boss ? { kind: s.boss.kind, hp: +(s.boss.hp * d.hp * budget).toFixed(2), dmg: +(s.boss.dmg * d.dmg).toFixed(2) } : null, doors, last: s.next[0] === null,
  }
}

/** 一條路線的總擊殺（含頭目與菁英，不含籠子裡的活菁英與勝利後那 20 秒） */
export function killsOf(stages) {
  return stages.reduce((s, o) => s + o.waves.reduce((n, w) => n + w.count, 0) + (o.boss ? 1 : 0), 0)
}

/** 走法：給一個中段選擇，回傳四處的 id */
export const routeOf = (middle) => ['ash', 'cage', middle, 'block']
