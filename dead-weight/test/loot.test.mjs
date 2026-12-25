import assert from 'node:assert/strict'
import test from 'node:test'
import { GEAR, KINDS } from '../src/sim/data.js'
import { AFFIXES, MAX_CD_CUT, SLOTS, TIERS, affixRange, compare, damageMul, describe, gearPower, rollAffixes, rollDrops, rollGear, statsOf } from '../src/sim/loot.js'
import { rand } from '../src/sim/util.js'
import { addSeen, bookOf, bury, buriable, difficultyOf, finishRun, mergeSeen, newMeta, newSeen, normalizeCrypt, normalizeMeta, openCrypt } from '../src/sim/meta.js'
import { defaults } from '../src/save.js'

const rng = (seed) => { const g = { rngState: seed * 7919 }; return () => rand(g) }
const BAD = /undefined|null|NaN|\[object/

test('同種子掉落完全相同，不同種子不同', () => {
  const roll = (s) => rollDrops(rng(s), { level: 4, count: 3 })
  assert.deepEqual(roll(5), roll(5))
  assert.notDeepEqual(roll(5), roll(6))
})

test('各級詞綴數正確、同件不重複、數值在範圍內、格子對', () => {
  for (const tier in TIERS) for (const slot in SLOTS) for (let s = 1; s <= 150; s++) {
    const level = 1 + (s % 10)
    const g = rollGear(rng(s), { level, slot, tier, luck: s % 3 })
    assert.equal(g.affixes.length, { old: 1, bloody: 2, relic: 2 }[tier])
    assert.equal(new Set(g.affixes.map((a) => a.id)).size, g.affixes.length)
    assert.equal(g.slot, slot)
    assert.equal(!!g.relic, tier === 'relic')
    if (g.relic) assert.equal(GEAR[g.relic].slot, slot)
    for (const a of g.affixes) {
      const [lo, hi] = affixRange(a.id, level, tier)
      assert.ok(a.v >= lo && a.v <= hi, `${a.id} ${a.v} 不在 ${lo}～${hi}`)
      assert.ok(AFFIXES[a.id].slots.includes(slot))
      assert.equal('kind' in a, a.id === 'kin')
    }
  }
})

test('數值範圍隨等級嚴格成長；亂數 0 與接近 1 也不會壞', () => {
  assert.ok(Object.keys(AFFIXES).length >= 14)
  for (const id in AFFIXES) for (const tier in TIERS) for (let lv = 1; lv <= 10; lv++) {
    const [lo, hi] = affixRange(id, lv, tier)
    assert.ok(lo > 0 && lo < hi, `${id} ${tier} ${lv}`)
    if (lv === 1) continue
    const [pl, ph] = affixRange(id, lv - 1, tier)
    assert.ok(lo > pl && hi > ph, `${id} ${tier} 等級 ${lv} 沒有比較大`)
  }
  assert.ok(affixRange('sweep', 10, 'old')[1] >= 1.75, '後段一件要能到 +180% 左右')
  for (const v of [0, 1 - 2 ** -32]) for (const tier in TIERS) assert.doesNotMatch(JSON.stringify(rollGear(() => v, { tier, level: 10 })), /NaN/)
})

test('運氣讓數值變高、讓名器變多', () => {
  const total = (luck) => {
    let v = 0, relics = 0
    for (let s = 1; s <= 800; s++) {
      relics += !!rollGear(rng(s), { level: 5, luck }).relic
      const [a] = rollAffixes(rng(s), { level: 5, luck })
      v += a.v / affixRange(a.id, 5)[1]
    }
    return [v, relics]
  }
  const [a, ar] = total(0), [b, br] = total(2)
  assert.ok(b > a && br > ar)
})

test('掉三件：三格各一、主詞綴與名器不重複、不全是舊的、不出已有名器', () => {
  for (let s = 1; s <= 600; s++) {
    const r = rng(s), owned = ['barbs', 'rebound', 'twin'].map((relic) => ({ ...rollGear(r, { level: 2, slot: GEAR[relic].slot, tier: 'relic' }), relic }))
    const d = rollDrops(r, { level: 3, count: 3, owned })
    assert.deepEqual(d.map((g) => g.slot).sort(), ['chain', 'hook', 'shackle'])
    assert.equal(new Set(d.map((g) => g.affixes[0].id)).size, 3)
    assert.equal(new Set(d.map((g) => g.id)).size, 3)
    const relics = d.map((g) => g.relic).filter(Boolean)
    assert.equal(new Set(relics).size, relics.length)
    assert.ok(!relics.some((id) => ['barbs', 'rebound', 'twin'].includes(id)))
    assert.ok(d.some((g) => g.tier !== 'old'))
  }
})

test('一次掉很多件也不會重複名器；名器抽完就降級', () => {
  for (let s = 1; s <= 100; s++) {
    const relics = rollDrops(rng(s), { level: 10, count: 14, elite: true, luck: 3 }).map((g) => g.relic).filter(Boolean)
    assert.equal(new Set(relics).size, relics.length)
  }
  const all = Object.keys(GEAR)
  assert.equal(rollGear(rng(1), { tier: 'relic', slot: 'hook', avoidRelics: all }).tier, 'bloody')
  assert.deepEqual(rollDrops(rng(1), { count: 0 }), [])
})

test('門上承諾的格子一定在；菁英掉的至少染血；大多數批次有一件比身上的強', () => {
  let better = 0
  for (let s = 1; s <= 400; s++) {
    const r = rng(s)
    assert.ok(rollDrops(r, { level: 3, count: 3, slot: 'hook' }).some((g) => g.slot === 'hook'))
    assert.equal(rollDrops(r, { level: 3, count: 1, slot: 'shackle' })[0].slot, 'shackle')
    assert.notEqual(rollDrops(r, { level: 1, count: 1, elite: true })[0].tier, 'old')
    const owned = rollDrops(r, { level: 2, count: 3 })
    if (rollDrops(r, { level: 3, count: 3, owned }).some((g) => gearPower(g) > gearPower(owned.find((o) => o.slot === g.slot)))) better++
  }
  assert.ok(better / 400 >= 0.97, `只有 ${better}/400`)
})

test('statsOf 合併正確，沒裝備時不改變任何傷害', () => {
  const none = statsOf([])
  assert.equal(damageMul(none, { source: 'sweep', isTail: true, tail: 'spear', corpses: 5, flow: 3, big: true, swapped: true }), 1)
  assert.deepEqual(statsOf([null, undefined]), none)
  const gears = [
    { relic: 'barbs', affixes: [{ id: 'sweep', v: 0.2 }, { id: 'crowd', v: 0.1 }] },
    { relic: null, affixes: [{ id: 'sweep', v: 0.3 }, { id: 'kin', v: 0.5, kind: 'spear' }] },
    { relic: null, affixes: [{ id: 'yankCd', v: 0.4 }, { id: 'yankCd', v: 0.4 }, { id: 'leech', v: 0.5 }, { id: 'reach', v: 0.4 }] },
  ]
  const s = statsOf(gears)
  assert.equal(s.sweep, 1.5)
  assert.equal(s.kin.spear, 1.5)
  assert.equal(s.kin.bone, 1)
  assert.equal(s.yankCd, 1 - MAX_CD_CUT)
  assert.deepEqual([s.leech, s.reach, s.relics], [0.5, 0.4, ['barbs']])
  assert.ok(Math.abs(damageMul(s, { source: 'sweep', tail: 'spear', corpses: 3 }) - 1.5 * 1.5 * 1.2) < 1e-9)
  assert.ok(Math.abs(damageMul(s, { source: 'slam', tail: 'bone', corpses: 1 }) - 1) < 1e-9)
})

test('每種詞綴都真的會改變 statsOf', () => {
  const none = JSON.stringify(statsOf([]))
  for (const id in AFFIXES) assert.notEqual(JSON.stringify(statsOf([{ affixes: [{ id, v: 0.2, kind: 'bone' }] }])), none, id)
})

test('describe 與 compare 沒有 undefined，名字是「某人的 某物」', () => {
  for (let s = 1; s <= 900; s++) {
    const r = rng(s), slot = Object.keys(SLOTS)[s % 3]
    const a = rollGear(r, { level: 1 + (s % 10), slot }), b = rollGear(r, { level: 1 + (s % 10), slot })
    const d = describe(a)
    assert.match(a.name, /^\S+的 \S+$/)
    assert.equal(d.lines.length, a.affixes.length)
    assert.equal(!!d.fixed, !!a.relic)
    assert.doesNotMatch([d.name, d.tierName, d.slotName, d.fixed || '', ...d.lines].join(), BAD)
    for (const c of [compare(a, b), compare(null, b)]) for (const row of c.rows) {
      assert.doesNotMatch([row.label, row.fromText, row.toText].join(), BAD)
      assert.equal(row.better, row.diff > 0)
    }
  }
})

test('compare：換成更高的是變好，少掉的詞綴與固定效果都會列出', () => {
  const a = { slot: 'chain', relic: 'barbs', affixes: [{ id: 'sweep', v: 0.2 }, { id: 'wear', v: 0.3 }] }
  const b = { slot: 'chain', relic: null, affixes: [{ id: 'sweep', v: 0.5 }] }
  const c = compare(a, b)
  assert.deepEqual(c.rows.map((r) => [r.id, r.diff]), [['sweep', 0.3], ['wear', -0.3]])
  assert.deepEqual([c.lose, c.gain, c.sameSlot], ['倒刺鏈', null, true])
  assert.equal(compare(a, a).rows.every((r) => !r.better && r.diff === 0), true)
})

// ── 局外 ─────────────────────────────

test('墓窖：存進去、讀回來、開場掛上，反覆存取不重擲', () => {
  const crypt = bury(rng(3), { kind: 'bone', relic: 'guillotine', name: '監斬官 烏剌' }, { level: 4 })
  assert.equal(crypt.weight, KINDS.bone.weight + 1)
  assert.equal(crypt.affixes.length, 2)
  assert.deepEqual(normalizeCrypt(JSON.parse(JSON.stringify(crypt))), crypt)
  const c = openCrypt(crypt)
  assert.equal(c.forever, true)
  assert.equal(buriable([c, { kind: 'bone', forever: true }, { kind: 'spear' }]).length, 2)
  const again = bury(rng(99), c, { level: 10 })
  assert.deepEqual(again.affixes, crypt.affixes)
  assert.equal(again.trips, 2)
  assert.notEqual(JSON.stringify(statsOf([c.buried])), JSON.stringify(statsOf([])))
  assert.equal(openCrypt(null), null)
  for (const kind in KINDS) for (let s = 1; s < 40; s++) {
    const b = bury(rng(s), { kind }, { level: 5 })
    assert.deepEqual(normalizeCrypt(b), b)
    for (const a of b.affixes) assert.doesNotMatch(AFFIXES[a.id].text(a.v, a.kind), BAD)
  }
})

test('壞掉或被改過的墓窖不會讓遊戲當掉', () => {
  for (const raw of [null, 3, [], {}, { kind: '__proto__' }, { kind: 'toString' }, { kind: 'nobody' }]) assert.equal(normalizeCrypt(raw), null)
  const c = normalizeCrypt({ kind: 'bone', relic: 'x', name: 5, level: 999, affixes: [{ id: 'sweep', v: 1e9 }, { id: 'constructor', v: 1 }, { id: 'kin', v: 1, kind: 'x' }, null] })
  assert.deepEqual([c.relic, c.name, c.level, c.affixes.length], [null, '骨兵', 10, 1])
  assert.ok(c.affixes[0].v <= affixRange('sweep', 10)[1])
})

test('難度：越高越兇、掉越好；贏了只開下一重；舊存檔贏過的直接有第二重', () => {
  for (const k of ['hp', 'dmg', 'level', 'luck', 'crowd']) assert.ok(difficultyOf(1)[k] < difficultyOf(2)[k] && difficultyOf(2)[k] < difficultyOf(3)[k], k)
  assert.equal(difficultyOf(99).n, 3)
  assert.equal(difficultyOf(undefined).n, 1)
  const m = newMeta()
  const won = finishRun(m, { win: true, heat: 1 })
  assert.deepEqual([won.opened, won.meta.heatMax, m.heatMax], [2, 2, 1])
  assert.equal(finishRun(won.meta, { win: true, heat: 1 }).opened, null)
  assert.equal(finishRun({ ...m, heatMax: 3 }, { win: true, heat: 3 }).opened, null)
  assert.equal(finishRun(m, { win: false }).opened, null)
  assert.deepEqual(normalizeMeta(defaults()), newMeta())
  assert.equal(normalizeMeta({ ...defaults(), meta: undefined, best: { wins: 2 } }).heatMax, 2)
  assert.deepEqual(normalizeMeta(null), newMeta())
  assert.equal(normalizeMeta({ meta: { heat: 3, heatMax: 1 } }).heat, 1)
})

test('圖錄：累計、第一次、沒見過的只有剪影，原物件不變', () => {
  const seen = newSeen()
  const one = addSeen(seen, 'kinds', 'bone')
  assert.equal(one.first, true)
  assert.deepEqual(seen, newSeen())
  assert.equal(addSeen(one.seen, 'kinds', 'bone').first, false)
  assert.equal(addSeen(seen, 'kinds', '__proto__').first, false)
  const { seen: all, news } = mergeSeen(one.seen, { kinds: { bone: 4, spear: 1 }, gear: { barbs: 1, nope: 1 } })
  assert.equal(all.kinds.bone, 5)
  assert.deepEqual(news.map((n) => n.name), ['槍兵', '倒刺鏈'])
  const book = bookOf(all)
  assert.deepEqual([book.known, book.total], [3, Object.keys(KINDS).length + 3 + 9])
  assert.equal(book.pages.kinds.find((o) => o.id === 'fire').name, null)
  assert.equal(bookOf(defaults().seen).known, 0)
})
