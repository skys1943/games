// 場外養成的規則測試：node --test test/meta.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createGame, step, drain } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { hurtPlayer, dist } from '../src/sim/core.js'
import { RULES, SKILLS } from '../src/sim/data.js'
import { NOT_OPENING } from '../src/sim/rooms.js'
import { START, REVIVE } from '../src/sim/boons.js'
import { COUNTER } from '../src/sim/gear3.js'
import { EARN, ITEMS, STARTS, UPGRADES, artsOf, boonsOf, buy, createTally, emptyMeta, gearOf, maxOf, needOf, nextGoal, priceOf, wear } from '../src/meta.js'
import { makeBot } from './bot.mjs'

const go = (g, n, cmd = {}) => { const ev = []; for (let i = 0; i < n; i++) { step(g, i ? { mx: cmd.mx, mz: cmd.mz } : cmd); ev.push(...drain(g)) } return ev }
const of = (ev, type) => ev.filter((e) => e.type === type)
/** 空場：不出怪 */
function room(o) { const g = createGame({ seed: 5, ...o }); g.batchIn = 1e9; g.player.x = g.player.px = 0; g.player.z = g.player.pz = 0; drain(g); return g }
function dummy(g, kind, x, z, hp = 9999) { const e = spawn(g, kind, x, z); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actDur = 1e9; drain(g); return e }

test('什麼新東西都沒帶時，同種子結果跟加入場外養成之前完全一樣（只差大家都有的雷打魂彈、火燒捲軸與墨潮）', (t) => {
  COUNTER.on = false; t.after(() => { COUNTER.on = true }) // 關掉大家都有的那三條再比，其餘一個位元都不能變
  // 雜湊由 e3acdec（加入之前）的 src 與 test/bot.mjs 算出來：每步的事件，加上每半秒的亂數、編號、主角與敵人
  // 2027-01-01 喪鐘改成只在敲下去時頓：敲過喪鐘的四場（6、7、9、11）重算，其餘八場沒變
  // 菁英改成照間數排（docs/torn.md），只有派誰來不同：換回當時那位、收掉名牌，其餘要一模一樣
  const K = ['toll', 'edict'], WHO = { 5: 'shield', 7: 'caster' }
  for (const [kind, seed, opt, want] of [
    ['mix', 1, {}, 'a6be561a3149'], ['thunder', 2, { last: ['fork', 'rod'] }, 'ef8ca1d60553'], ['bolt', 3, { at: 1 }, '33f32b434135'],
    ['fire', 4, { room: 'crypt' }, '29c19525c3cf'], ['thrall', 5, { at: 3, room: 'crypt', relics: ['mask', 'giant'] }, 'b8629744f964'],
    ['mix', 6, { at: 'boss', names: ['toll'], relics: ['beam', 'hilt', 'rod'] }, 'afadcdc18394'], ['mix', 7, { at: 7, relics: ['decoy', 'pall', 'frost'] }, '66e6d04d3c88'],
    ['mix', 8, { at: 'boss2' }, '44d27c8cb95c'], ['mix', 9, { at: 9, names: K }, '0870d42136bb'], ['mix', 10, { at: 'boss3', names: K }, '6bc343e46eec'],
    ['mix', 11, { at: 'finale2' }, '3e421de66a4c'], ['mash', 12, {}, 'f544577003df'],
  ]) for (const more of [{}, { boons: { hp: 0, roll: 0, pick: false, revive: 0 }, start: null, gear: [], fresh: [] }]) {
    const g = createGame({ seed, core: 'none', ...opt, ...more }), b = makeBot(kind, seed, 0.22, { torn: 'none' }), h = createHash('sha1')
    for (let i = 0; i < 90 * 60; i++) { if (WHO[seed]) g.room.who = WHO[seed]; g.plates = []; step(g, b(g)); h.update(JSON.stringify(drain(g).filter((e) => !e.type.startsWith('plate')))); if (i % 30 === 0) h.update(JSON.stringify([g.rs, g.nid, g.phase, g.player.x, g.player.z, g.player.hp, g.player.cd, g.enemies.map((e) => [e.kind, e.x, e.z, e.hp])])) }
    assert.equal(h.digest('hex').slice(0, 12), want, `${kind} ${seed}`)
  }
})

test('厚棺、碎步：血量上限與翻滾次數；不認得的起手當成沒帶', () => {
  const p = createGame({ boons: { hp: 9, roll: 1 }, start: 'nobody' }).player
  assert.deepEqual([p.hp, p.hpMax, p.cd.roll.n, p.cd.roll.max, p.start], [RULES.hp + 9, RULES.hp + 9, RULES.rollN + 1, RULES.rollN + 1, null])
  assert.equal(createGame({ start: '__proto__' }).player.start, null)
})

test('陪葬品：先選一件才開打，不開門，敵人在撿之前不出現', () => {
  for (let seed = 1; seed < 30; seed++) {
    const g = createGame({ seed, boons: { pick: true } })
    assert.equal(g.phase, 'relic'); assert.equal(g.opening, true); assert.equal(g.drops.length, 3)
    assert.ok(g.drops.every((d) => !NOT_OPENING.includes(d.relic)))
    assert.ok(g.drops.every((d) => d.z < g.player.z)) // 在前方
    assert.equal(of(drain(g), 'wave').length, 0)
    if (seed > 3) continue
    const ev = go(g, 300)
    assert.equal(g.enemies.length + of(ev, 'spawn').length + of(ev, 'doors').length, 0); assert.equal(g.phase, 'relic')
    const d = g.drops[1]; g.player.x = d.x; g.player.z = d.z
    const got = go(g, 60)
    assert.deepEqual(g.player.relics, [d.relic]); assert.equal(g.opening, false); assert.equal(g.phase, 'wave'); assert.ok(g.t < 1) // 挑選不計時
    assert.equal(of(got, 'wave').length, 1); assert.equal(of(got, 'doors').length, 0)
    assert.ok(of(go(g, 120), 'spawn').length > 0)
  }
  for (const at of [2, 'boss', 'finale']) assert.ok(!createGame({ at, boons: { pick: true } }).opening) // 只有第一間
})

test('未亡：每場一次，留血站起來、推開並暈住小怪、清掉魂彈；頭目不暈', () => {
  const g = room({ boons: { revive: 20 } }), p = g.player
  const near = dummy(g, 'crawler', 2, 0), far = dummy(g, 'crawler', 9, 0), king = dummy(g, 'bellking', 0, 4)
  g.shots.push({ id: 999, x: 6, z: 6, px: 6, pz: 6, vx: 0, vz: 0, t: 0, dmg: 5 })
  hurtPlayer(g, 500, 'test', 1, 0)
  const ev = drain(g)
  assert.deepEqual([p.hp, p.revive, p.revived, g.phase, p.inv, g.shots.length], [20, 0, true, 'wave', REVIVE.inv, 0])
  assert.equal(of(ev, 'revive')[0].hp, 20); assert.equal(of(ev, 'dead').length, 0)
  assert.equal(near.stun, REVIVE.stun); assert.ok(near.kx > 0); assert.equal(far.stun, 0); assert.equal(king.stun, 0)
  assert.equal(hurtPlayer(g, 5, 'test', 1, 0), false) // 無敵
  p.inv = 0; hurtPlayer(g, 500, 'test', 1, 0)
  assert.equal(g.phase, 'dead')
})

test('掘墓人：每次開打腳邊兩具亡僕，翻滾少一次', () => {
  const g = createGame({ start: 'digger' })
  assert.equal(g.thralls.length, 2); assert.equal(g.player.cd.roll.max, RULES.rollN - 1)
  assert.ok(g.thralls.every((t) => dist(t, g.player) < 2))
  assert.equal(createGame({ start: 'digger', boons: { pick: true } }).thralls.length, 0) // 選裝備時先不出
  const b = createGame({ start: 'digger', at: 'boss' })
  assert.equal(b.thralls.length, 0)
  for (let i = 0; i < 400 && b.phase !== 'boss'; i++) step(b, {})
  assert.equal(b.thralls.length, 2)
  // 走門進下一間
  const d = createGame({ start: 'digger' }); d.thralls = []; d.phase = 'door'; d.doors = [{ id: 1, x: 0, z: 0, room: 'pit', reward: 'any', near: 1 }]; d.player.x = d.player.z = 0
  for (let i = 0; i < 120 && !(d.phase === 'wave' && d.wave === 2); i++) step(d, {})
  assert.equal(d.wave, 2); assert.equal(d.thralls.length, 2)
})

test('執刑人：斬到敵人（撞開盾也算）後，下一發鏈雷免費，最多存一發', () => {
  for (const kind of ['crawler', 'shield']) {
    const g = room({ start: 'headsman' }), p = g.player, c = p.cd.bolt
    assert.equal(c.max, SKILLS.bolt.charges - 1)
    const e = dummy(g, kind, 0, 3); e.a = Math.PI
    go(g, 30, { dash: true, tx: 0, tz: 6 }); assert.equal(p.free, 1, kind)
    go(g, 30, { bolt: true, tx: 0, tz: 3 }); assert.equal(p.free, 0); assert.equal(c.n, c.max)
    go(g, 1, { bolt: true, tx: 0, tz: 3 }); assert.equal(c.n, c.max - 1)
  }
  const g = room({ start: 'headsman' }), p = g.player
  go(g, 30, { dash: true, tx: 0, tz: 6 }); assert.equal(p.free, 0) // 斬空
  p.free = 1; p.cd.bolt.n = 0; p.cd.bolt.t = 9
  const ev = go(g, 5, { bolt: true, tx: 0, tz: 3 }); assert.equal(of(ev, 'bolt').length, 1); assert.equal(of(ev, 'noCd').length, 0); assert.equal(p.cd.bolt.n, 0) // 打光了也放得出來
})

test('執刑人配吞雷管：兩發就算全滿', () => {
  const g = room({ start: 'headsman', relics: ['beam'] })
  for (let i = 0; i < 40; i++) step(g, { bolt: true, tx: 0, tz: 5 })
  assert.equal(g.player.charge, 1)
  step(g, {}); assert.equal(of(drain(g), 'beam').length, 1)
})

test('縱火者：翻滾停下的地方留一小團火，血量上限少 20', () => {
  const g = room({ start: 'arson' }), p = g.player
  assert.equal(p.hpMax, RULES.hp - 20)
  go(g, 5, { roll: true, mx: 1 }); assert.equal(g.rains.length, 0)
  go(g, 14); assert.equal(g.rains.length, 1)
  const r = g.rains[0]; assert.ok(r.small && r.r === START.arson.r && r.dur === START.arson.dur && Math.abs(r.x - RULES.rollLen) < 0.5)
  const n = room({}); go(n, 40, { roll: true, mx: 1 }); assert.equal(n.rains.length, 0)
})

test('記仇的人：扣血時放雷，三秒冷卻；被打死那一下不放；起屍少一具', () => {
  const g = room({ start: 'grudge' }), p = g.player, near = dummy(g, 'crawler', 2, 0), far = dummy(g, 'crawler', 5, 0)
  hurtPlayer(g, 5, 'test', 1, 0)
  assert.equal(of(drain(g), 'spite')[0].r, START.grudge.r); assert.equal(near.hp, 9999 - START.grudge.dmg); assert.equal(far.hp, 9999)
  p.inv = 0; hurtPlayer(g, 5, 'test', 1, 0); assert.equal(of(drain(g), 'spite').length, 0)
  p.inv = 0; p.spiteT = 0; p.pall = 1; hurtPlayer(g, 5, 'test', 1, 0); assert.equal(of(drain(g), 'spite').length, 0) // 擋下就不算
  p.inv = 0; hurtPlayer(g, 500, 'test', 1, 0); assert.equal(g.phase, 'dead'); assert.equal(of(drain(g), 'spite').length, 0)
  for (const [start, bare, most] of [[null, 2, 4], ['grudge', 1, 3]]) {
    const a = room({ start }); go(a, 1, { raise: true, tx: 0, tz: 3 }); assert.equal(a.thralls.length, bare)
    const b = room({ start }); for (let i = 0; i < 6; i++) b.corpses.push({ id: 100 + i, kind: 'crawler', x: i * 0.3, z: 3, a: 0, t: 0, dur: 6 })
    go(b, 1, { raise: true, tx: 0, tz: 3 }); assert.equal(b.thralls.length, most)
  }
})

test('帶著四種起手加刻滿，機器人各打一分鐘不會出錯，同種子結果一致', () => {
  const full = boonsOf({ owned: Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, maxOf(id)])) })
  for (const start of Object.keys(STARTS)) {
    const one = () => { const g = createGame({ seed: 8, boons: full, start }), b = makeBot('mix', 8); for (let i = 0; i < 3600; i++) step(g, b(g)); return [g.t, g.kills, g.player.x, g.player.hp, g.rs] }
    const a = one(); assert.ok(a.every(Number.isFinite)); assert.deepEqual(one(), a)
  }
})

test('刻滿之後，只按斬行仍清不完第一間（完整量測看 dev/income.mjs solo）', () => {
  const full = { hp: UPGRADES.hp.step * maxOf('hp'), roll: 1, pick: true, revive: UPGRADES.revive.hp }
  for (const start of [null, 'arson', 'grudge']) for (let seed = 1; seed <= 3; seed++) {
    const g = createGame({ seed, boons: full, start }), b = makeBot('dash', seed); let clear = false
    for (let i = 0; i < 120 * 60 && g.phase !== 'dead' && !clear; i++) { step(g, b(g)); clear = of(drain(g), 'clear').length > 0 }
    assert.equal(clear, false, `${start} ${seed}`)
  }
})

test('買東西：扣錢、有上限、買不起回 null；起手買了就帶上，再按放下', () => {
  let m = { ...emptyMeta(), coins: priceOf(emptyMeta(), 'hp') }
  assert.equal(buy(m, 'revive'), null)
  m = buy(m, 'hp'); assert.equal(m.coins, 0); assert.equal(boonsOf(m).hp, UPGRADES.hp.step)
  m = { ...m, coins: 1e6 }
  for (const id in ITEMS) while (!needOf(id) && priceOf(m, id) !== null) m = buy(m, id)
  assert.equal(nextGoal(m), null) // 〈掌與索〉還沒撕過名，不算進「下一個」
  assert.equal(buy(m, 'grasp'), null); assert.equal(nextGoal(m, ['seize']).id, 'grasp'); assert.deepEqual(gearOf(m), ['ward', 'shell', 'sigil', 'hunger', 'choir', 'flash', 'recoil', 'seam', 'coffin', 'vigil', 'ram', 'grave'])
  m = buy(m, 'grasp', ['seize']); assert.equal(buy(m, 'hp'), null); assert.equal(nextGoal(m, ['seize']), null)
  assert.equal(gearOf(m).length, 14); assert.deepEqual(artsOf(m), ['stele']); assert.deepEqual([gearOf(emptyMeta()), artsOf(emptyMeta())], [[], []])
  assert.deepEqual(boonsOf(m), { hp: UPGRADES.hp.step * maxOf('hp'), roll: 1, pick: true, revive: UPGRADES.revive.hp })
  assert.equal(m.start, 'grudge'); assert.equal(wear(m, 'grudge').start, null); assert.equal(wear(m, 'arson').start, 'arson')
})

test('一場的收入：同一間擊殺有上限，領過的不再領', () => {
  const t = createTally(), ev = (type, more) => t.event({ type, ...more })
  ev('room'); for (let i = 0; i < EARN.killCap + 9; i++) ev(i % 2 ? 'die' : 'fall')
  assert.equal(t.take(), EARN.killCap); assert.equal(t.take(), 0)
  ev('clear'); ev('room'); ev('die'); ev('taken', { id: 'toll' })
  assert.equal(t.take(), EARN.clear + 1 + EARN.king.toll)
  assert.deepEqual(t.sum, { kills: EARN.killCap + 1, clears: EARN.clear, kings: EARN.king.toll, total: EARN.killCap + 1 + EARN.clear + EARN.king.toll, bonus: 0, salvage: 0 })
})

test('裝備滿了換成殘字：算進這一場賺的，換血不算', () => {
  const t = createTally();
  t.event({ type: 'salvage', kind: 'heal', n: 12 });
  assert.equal(t.take(), 0);
  t.event({ type: 'salvage', kind: 'ink', n: 15 });
  assert.equal(t.sum.salvage, 15);
  assert.equal(t.take(), 15);
});
