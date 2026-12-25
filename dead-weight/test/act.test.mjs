import assert from 'node:assert/strict'
import test from 'node:test'
import { KINDS, createGame, drain, step } from '../src/sim/index.js'
import { attach, makeCorpse } from '../src/sim/corpses.js'
import { hurtPlayer, killEnemy } from '../src/sim/combat.js'
import { chainLength } from '../src/sim/chain.js'
import { makeEnemy } from '../src/sim/enemies.js'
import { dropGear, enterStage } from '../src/sim/act.js'
import { hazardEdge } from '../src/sim/util.js'
import { usable } from '../src/sim/meta.js'
import { actPilot, BOTS, playAct } from './bot.mjs'

const DOWN = { ax: 0, az: 1 }, UP = { ax: 0, az: -1 }
const of = (events, type) => events.filter((e) => e.type === type)
function run(g, n, cmd = {}) {
  const events = []
  for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(i, g) : cmd); events.push(...drain(g)) }
  return events
}
const tap = (key, extra = DOWN) => (i) => ({ ...extra, [key]: i === 0 })
const gearOf = (slot, affixes = [], relic = null) => ({ id: `${slot}-${relic}-${affixes.map((a) => a.id + a.v)}`, name: '測', slot, tier: relic ? 'relic' : 'old', relic, affixes, level: 1 })
/** 在某一處的空場子裡測，不自動出怪 */
function at(stage, { kinds = [], ...opts } = {}) {
  const g = createGame({ stage, empty: true, ...opts })
  for (const k of kinds) attach(g, makeCorpse(g, k, { x: g.player.x, z: g.player.z + 1 }), { silent: true })
  run(g, 40)
  return g
}
function put(g, kind, x, z, opts = {}) {
  const e = makeEnemy(g, kind, x, z, opts)
  Object.assign(e, { speed: 0, cd: 1e9, hp: opts.hp ?? 1e7, hpMax: opts.hp ?? 1e7 })
  g.enemies.push(e)
  return e
}
/** 讓玩家站到某處，鏈子跟上 */
function place(g, x, z) {
  Object.assign(g.player, { x, z, vx: 0, vz: 0 })
  run(g, 60)
}

test('預設是第一幕；場景、門、場地欄位齊全', () => {
  const g = createGame({ seed: 2 })
  assert.equal(g.mode, 'act1')
  for (const k of ['id', 'index', 'name', 'level', 'doors', 'cleared']) assert.ok(k in g.stage, k)
  for (const k of ['id', 'x', 'z', 'a', 'to', 'label', 'desc', 'hp', 'open']) assert.ok(k in g.stage.doors[0], k)
  assert.equal(g.stage.id, 'ash')
  assert.equal(of(drain(g), 'stage')[0].name, '白灰原')
  assert.deepEqual([g.drops, g.near, g.player.gears], [[], null, []])
  assert.equal(createGame({ mode: 'waves' }).stage, null)
})

test('整趟流程：清場→三件裝備→撞門→下一處，鏈上的人全帶走，最後撞開大門才贏', () => {
  const g = createGame({ seed: 3 })
  const seen = [], pilot = actPilot(BOTS.smart())
  let carried = null
  for (let i = 0; i < 60 * 900 && g.phase !== 'win'; i++) {
    g.player.hp = 100
    const before = { id: g.stage.id, bodies: g.corpses.map((c) => c.id) }
    step(g, pilot(g))
    if (g.phase === 'play' && g.t % 0.5 < 0.02) for (const e of g.enemies.slice()) if (e.act !== 'spawn') killEnemy(g, e)
    const events = drain(g)
    seen.push(...events)
    if (g.stage.id !== before.id) carried = [before.bodies, g.corpses.map((c) => c.id)]
    if (carried) { assert.deepEqual(carried[1], carried[0]); carried = null }
  }
  assert.equal(g.phase, 'win')
  assert.deepEqual(of(seen, 'stage').map((e) => e.index), [0, 1, 2, 3])
  assert.equal(of(seen, 'door').length, 4)
  assert.ok(of(seen, 'doorHit').length >= 12) // 長鏈可能順便擦到隔壁那扇
  assert.ok(of(seen, 'drop').length >= 12 + 2)
  assert.equal(of(seen, 'bossFall').length, 1)
  assert.ok(seen.findIndex((e) => e.type === 'win') > seen.findLastIndex((e) => e.type === 'door'))
  assert.ok(g.corpses.some((c) => c.kind === 'butcher'))
})

test('門：清完才撞得動；每招只算一下；三扇只能開一扇', () => {
  const g = at('cage', { kinds: ['bone', 'bone'] })
  const [a, b] = g.stage.doors
  place(g, a.x, -g.arena.hh + 3)
  run(g, 60, tap('swing', UP))
  assert.equal(a.hp, 3)
  g.phase = 'exit'
  g.empty = false
  for (let i = 0; i < 3; i++) {
    run(g, 45, tap('swing', UP))
    assert.equal(a.hp, 2 - i)
  }
  assert.ok(a.open)
  b.hp = 1
  g.player.x = b.x
  run(g, 5, tap('swing', UP))
  assert.equal(b.open, false)
  run(g, 60)
  assert.equal(g.stage.id, a.to)
  assert.equal(g.stage.reward, a.reward)
  assert.ok(g.player.z > 0, '從門的對側進場')
})

test('滿扯也撞得開門', () => {
  const g = at('ash', { kinds: ['bone', 'bone'] })
  const d = g.stage.doors[0]
  g.phase = 'exit'
  place(g, d.x, -g.arena.hh + 6)
  g.chain.nodes.forEach((n, i) => { n.x = g.player.x; n.z = g.player.z + i * 0.34 })
  run(g, 2)
  run(g, 30, tap('yank', UP))
  assert.equal(d.hp, 2)
})

test('換裝：站近按互動換上，舊的留在原地，可以反悔；效果立刻生效', () => {
  const g = at('ash')
  const one = gearOf('chain', [{ id: 'reach', v: 1 }]), two = gearOf('chain', [{ id: 'sweep', v: 0.5 }], 'long')
  dropGear(g, one, g.player.x + 0.5, g.player.z)
  run(g, 1)
  assert.equal(g.near.gear, one)
  const len = chainLength(g)
  assert.equal(of(run(g, 2, tap('use')), 'equip')[0].gear, one)
  assert.ok(Math.abs(chainLength(g) - len - 1) < 1e-9)
  dropGear(g, two, g.player.x + 0.5, g.player.z)
  run(g, 2, tap('use'))
  assert.deepEqual(g.player.gears, [two])
  assert.deepEqual([g.player.gear, g.player.cap], [['long'], 6])
  assert.ok(Math.abs(chainLength(g) - len) < 1e-9)
  run(g, 1)
  assert.equal(g.near.gear, one)
  run(g, 2, tap('use'))
  assert.deepEqual(g.player.gears, [one])
  assert.equal(g.player.cap, 4)
})

test('詞綴：掃、尾端、菁英、耐久、扯冷卻、回血都真的有用', () => {
  const hit = (gears, opts = {}) => {
    const g = at('ash', { kinds: ['bone', 'bone'], gears })
    g.arena.props = []
    g.player.swapT = opts.swap ? 4 : 0
    const e = put(g, 'bone', g.player.x, g.player.z + 4.3, { relic: opts.relic })
    e.shield = false
    const dmg = of(run(g, 40, tap('swing')), 'hit').find((h) => h.source === 'sweep').dmg
    return { dmg, hp: g.corpses.at(-1).hpMax - g.corpses.at(-1).hp }
  }
  const base = hit([]), near = (a, b) => assert.ok(Math.abs(a / base.dmg - b) < 0.05, `${a / base.dmg} vs ${b}`)
  near(hit([gearOf('chain', [{ id: 'sweep', v: 1 }])]).dmg, 2)
  near(hit([gearOf('chain', [{ id: 'tail', v: 1 }])]).dmg, 2)
  near(hit([gearOf('chain', [{ id: 'slam', v: 1 }])]).dmg, 1)
  near(hit([gearOf('hook', [{ id: 'kin', v: 1, kind: 'bone' }])]).dmg, 2)
  near(hit([gearOf('hook', [{ id: 'swap', v: 1 }])], { swap: true }).dmg, 2)
  near(hit([gearOf('hook', [{ id: 'elite', v: 1 }])]).dmg, 1)
  near(hit([gearOf('hook', [{ id: 'elite', v: 1 }])], { relic: 'guillotine' }).dmg, 2)
  assert.ok(hit([gearOf('chain', [{ id: 'wear', v: 1 }])]).hp < base.hp * 0.6)
  const g = at('ash', { gears: [gearOf('hook', [{ id: 'yankCd', v: 0.2 }, { id: 'leech', v: 0.5 }])] })
  assert.ok(Math.abs(g.player.yankCdMax - 0.68) < 1e-9)
  g.player.hp = 50
  for (let i = 0; i < 4; i++) killEnemy(g, put(g, 'bone', 5, 5))
  assert.equal(g.player.hp, 52)
})

test('絞架：掃斷繩子，死人掉下來可以掛；籠子要兩下，活菁英會站起來', () => {
  const g = at('ash')
  const p = g.arena.props.find((o) => o.kind === 'gibbet')
  place(g, p.x, p.z - 2.2)
  const ev = run(g, 60, tap('swing'))
  assert.equal(of(ev, 'cutdown').length, 1)
  assert.equal(p.state, 'broken')
  run(g, 60)
  assert.equal(g.player.tail, p.body)
  const c = at('cage', { kinds: ['bone', 'bone'] })
  const box = c.arena.props.find((o) => o.kind === 'cage' && o.z > 0)
  Object.assign(box, { live: true, relic: 'guillotine', body: 'bone' })
  place(c, box.x, box.z - 2.8)
  run(c, 50, tap('swing'))
  assert.deepEqual([box.hp, box.state], [1, 'whole'])
  const two = run(c, 50, tap('swing'))
  assert.equal(of(two, 'smash').length, 1)
  assert.equal(c.enemies[0].relic, 'guillotine')
  killEnemy(c, c.enemies[0])
  assert.equal(c.drops.length, 1)
  assert.notEqual(c.drops[0].gear.tier, 'old')
})

test('火盆：屍體甩過會燒 5 秒，掃到點燃、傷害 1.5 倍', () => {
  const g = at('firepit', { kinds: ['bone', 'bone'] })
  const b = g.arena.props.find((o) => o.kind === 'brazier')
  place(g, b.x + 3.4, b.z)
  const ev = run(g, 40, tap('swing', { ax: -1, az: 0 }))
  assert.ok(of(ev, 'ignite').length > 0)
  assert.ok(g.corpses.some((c) => c.burning > 4))
  const dmg = (burning) => {
    const f = at('ash', { kinds: ['bone', 'bone'] })
    f.arena.props = []
    for (const c of f.corpses) c.burning = burning
    const e = put(f, 'bone', f.player.x, f.player.z + 4.3)
    return { dmg: of(run(f, 30, tap('swing')), 'hit')[0].dmg, burn: e.burn }
  }
  assert.ok(Math.abs(dmg(5).dmg / dmg(0).dmg - 1.5) < 0.05)
  assert.ok(dmg(5).burn > 0 && dmg(0).burn === 0)
})

test('井：打進去直接死、不能掛；菁英扣三成爬回來；玩家扣 15 回井邊', () => {
  const g = at('well')
  const pit = g.arena.hazards[0]
  const e = put(g, 'shield', pit.x, pit.z)
  const n = g.corpses.length
  let ev = run(g, 2)
  assert.equal(of(ev, 'fall')[0].who, 'enemy')
  assert.ok(!g.enemies.includes(e))
  assert.deepEqual([g.corpses.length, g.loose.length, g.kills], [n, 0, 1])
  const big = put(g, 'bone', pit.x + 0.3, pit.z, { relic: 'guillotine' })
  run(g, 2)
  assert.ok(Math.abs(big.hp / big.hpMax - 0.7) < 0.01)
  assert.ok(hazardEdge(pit, big.x, big.z).d > 0)
  g.enemies = []
  g.player.x = pit.x + 0.5
  g.player.z = pit.z
  ev = run(g, 1)
  assert.equal(of(ev, 'fall')[0].who, 'player')
  assert.equal(g.player.hp, 85)
  assert.ok(hazardEdge(pit, g.player.x, g.player.z).d > 0.5)
})

test('走路的敵人會繞開井與火溝，不會自己掉進去', () => {
  for (const id of ['well', 'firepit']) {
    const g = at(id)
    const h = g.arena.hazards[0]
    place(g, h.x, h.z + 5)
    const list = [-1, 0, 1].map((k) => { const e = makeEnemy(g, 'bone', h.x + k, h.z - 5); g.enemies.push(e); return e })
    let close = 99
    const ev = run(g, 60 * 12, () => { g.player.hp = 100; for (const e of list) close = Math.min(close, Math.hypot(e.x - g.player.x, e.z - g.player.z)); return DOWN })
    assert.equal(of(ev, 'fall').length + of(ev, 'ignite').length, 0, id)
    assert.ok(close < 2.5, `${id} 繞不過來，最近 ${close}`)
  }
})

test('火溝：打進去會著火重傷，屍體仍可以掛', () => {
  const g = at('firepit')
  const h = g.arena.hazards[0]
  const e = put(g, 'bone', h.x, h.z, { hp: 1000 })
  const ev = run(g, 2)
  assert.ok(of(ev, 'ignite').length === 1 && e.hp <= 650 && e.burn > 0)
})

test('墓窖：代替「第一個」掛著，詞綴有效；砍鏈人第一重不能帶', () => {
  const crypt = { kind: 'spear', relic: 'emberspear', name: '葛燼', weight: 2, level: 4, trips: 1, affixes: [{ id: 'sweep', v: 0.5 }] }
  for (const key of ['buried', 'crypt']) {
    const g = createGame({ [key]: crypt })
    assert.deepEqual([g.corpses[0].kind, g.corpses[0].relic, g.corpses[0].forever, g.stats.sweep], ['spear', 'emberspear', true, 1.5])
  }
  const boss = { ...crypt, kind: 'butcher', relic: null, name: '砍鏈人' }
  assert.equal(usable(boss, 1), null)
  assert.equal(createGame({ buried: boss }).corpses[0].name, '第一個')
  assert.equal(createGame({ buried: boss, difficulty: 2 }).corpses[0].kind, 'butcher')
})

test('越後面掛上的死人越能打', () => {
  const g = createGame({ stage: 'block', empty: true })
  assert.equal(g.corpses[0].grade, 1)
  assert.ok(makeCorpse(g, 'bone').grade > makeCorpse(createGame({}), 'bone').grade * 2)
})

test('致命那招寫在 dead 事件；換場清掉場上的東西', () => {
  const g = at('ash')
  put(g, 'bone', 3, 3)
  dropGear(g, gearOf('hook'), 1, 1)
  enterStage(g, 'well')
  assert.deepEqual([g.enemies.length, g.drops.length, g.loose.length, g.stage.index], [0, 0, 0, 2])
  g.player.inv = 0
  hurtPlayer(g, 999, 'spear', 0, 0, { move: 'thrust' })
  const dead = of(drain(g), 'dead')[0]
  assert.deepEqual([dead.by, dead.move], ['spear', 'thrust'])
})

test('同種子整趟重現；三重難度都沒有壞數字', () => {
  const a = playAct('smart', { seed: 5, limit: 120 }), b = playAct('smart', { seed: 5, limit: 120 })
  assert.deepEqual([a.t, a.kills, a.g.player.x, a.g.rngState], [b.t, b.kills, b.g.player.x, b.g.rngState])
  for (let difficulty = 1; difficulty <= 3; difficulty++) for (const stage of ['ash', 'cage', 'gallows', 'firepit', 'well', 'block']) {
    const g = createGame({ seed: difficulty, difficulty, stage })
    const bot = actPilot(BOTS.circle())
    for (let i = 0; i < 2400; i++) {
      if (g.phase !== 'dead') g.player.hp = 100
      step(g, bot(g))
      drain(g)
      if (i % 7) continue
      const list = [g.player, ...g.chain.nodes, ...g.corpses, ...g.enemies, ...g.loose, ...g.drops, ...g.shots, ...g.zones]
      for (const o of list) assert.ok(Number.isFinite(o.x + o.z + (o.y ?? 0) + (o.hp ?? 0)), stage)
      assert.ok(Math.abs(g.player.x) < g.arena.hw && Math.abs(g.player.z) < g.arena.hh)
    }
  }
  assert.ok(Object.keys(KINDS).length)
})
