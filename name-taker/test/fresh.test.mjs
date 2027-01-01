// 掉落優先給沒撿過的（docs/gear4.md「掉落」）
import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, RELICS, COMBOS } from '../src/sim/index.js'
import { CORES } from '../src/sim/data.js'
import { pickLoot } from '../src/sim/rooms.js'
import { createSave } from '../src/save.js'

const all = Object.keys(RELICS), lock = all.filter((r) => RELICS[r].lock), base = all.filter((r) => !RELICS[r].lock && !RELICS[r].tomb && RELICS[r].skill !== 'stele')
const game = (seed, o = {}) => createGame({ seed, ...o })

test('不給 unseen 就跟沒有這回事一樣', () => {
  for (let seed = 1; seed < 60; seed++) assert.deepEqual(pickLoot(game(seed), 'any'), pickLoot(game(seed, { unseen: { relics: [], combos: [] } }), 'any'))
})
test('每場第一次掉落一定有一件從來沒撿過的', () => {
  for (const reward of [null, 'any', 'bolt', 'heal']) for (let seed = 1; seed < 80; seed++) assert.ok(pickLoot(game(seed, { unseen: { relics: ['mask'], combos: [] } }), reward).includes('mask'))
})
test('沒撿過的還沒刻開、或帶不到那一招，就不會掉', () => {
  for (let seed = 1; seed < 80; seed++) assert.ok(!pickLoot(game(seed, { unseen: { relics: ['recoil', 'domino', 'margin'], combos: [] } }), 'any').some((r) => ['recoil', 'domino', 'margin'].includes(r)))
  const hit = (o, r) => Array.from({ length: 80 }, (_, i) => pickLoot(game(i + 1, { unseen: { relics: [r], combos: [] }, ...o }), 'any').includes(r)).every(Boolean)
  assert.ok(hit({ gear: ['recoil'] }, 'recoil')); assert.ok(hit({ names: ['stele'] }, 'domino'))
})
test('身上兩件以上，撿了就湊成沒見過的共鳴的保證一件；只有一件時不保證', () => {
  const o = { relics: ['fork', 'hook'], unseen: { relics: [], combos: ['crown+hook'] } }
  for (const reward of [null, 'any', 'bolt']) for (let seed = 1; seed < 80; seed++) assert.ok(pickLoot(game(seed, o), reward).includes('crown'), `${reward} ${seed}`)
  assert.ok(Array.from({ length: 80 }, (_, i) => pickLoot(game(i + 1, { ...o, relics: ['hook'] }), 'bolt').includes('crown')).some((x) => !x))
})
test('門上寫改哪一招，至少一件是那一招', () => {
  for (let seed = 1; seed < 80; seed++) { const g = game(seed, { relics: ['fork', 'hook'], unseen: { relics: base, combos: Object.keys(COMBOS) } }); assert.ok(pickLoot(g, 'raise').some((r) => RELICS[r].skill === 'raise')) }
})
test('存檔：撿過、湊過的就不算沒見過；全新存檔是全部', () => {
  const box = new Map(), s = createSave({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) })
  assert.deepEqual(s.unseen(), { relics: all, combos: Object.keys(COMBOS), cores: Object.keys(CORES) }); s.see('relics', 'fork'); s.see('combos', 'fork+rod')
  assert.ok(!s.unseen().relics.includes('fork')); assert.ok(!s.unseen().combos.includes('fork+rod')); assert.ok(lock.every((r) => s.unseen().relics.includes(r)))
})
