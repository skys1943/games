import assert from 'node:assert/strict'
import test from 'node:test'
import { KINDS, createGame, drain, step } from '../src/sim/index.js'
import { attach, makeCorpse } from '../src/sim/corpses.js'
import { hurtPlayer } from '../src/sim/combat.js'
import { chainLength } from '../src/sim/chain.js'
import { makeEnemy } from '../src/sim/enemies.js'

const DOWN = { ax: 0, az: 1 }
const of = (events, type) => events.filter((e) => e.type === type)
function run(g, n, cmd = {}) {
  const events = []
  for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(i, g) : cmd); events.push(...drain(g)) }
  return events
}
function arena(tail, extra = ['bone']) {
  const g = createGame({ mode: 'waves', empty: true })
  g.arena.props = []
  g.player.z = -4
  for (const k of [...extra, tail]) attach(g, makeCorpse(g, k, { x: 0, z: -7 }), { silent: true, tail: true })
  run(g, 40, DOWN)
  return g
}
function put(g, kind, dx, dz, hp = 1e7) {
  const e = makeEnemy(g, kind, g.player.x + dx, g.player.z + dz)
  Object.assign(e, { speed: 0, cd: 1e9, hp, hpMax: hp, a: Math.atan2(-dx, -dz) })
  g.enemies.push(e)
  return e
}
/** 直接進入蓄力（略過一開始那一掃） */
function charge(g, steps, cmd = DOWN) {
  g.player.held = true
  g.player.heldT = 1
  return run(g, steps, { ...cmd, swing: true })
}
const lost = (e) => e.hpMax - e.hp

test('七種尾端各有絕招與說明；放開發 special，欄位齊全', () => {
  for (const kind of Object.keys(KINDS)) {
    assert.ok(KINDS[kind].hold && [...KINDS[kind].hold].length <= 12, kind)
    const g = arena(kind)
    assert.equal(of(charge(g, 40), 'charge')[0].kind, kind)
    assert.equal(g.player.act, 'charge')
    const s = of(run(g, 30, DOWN), 'special')[0]
    for (const k of ['kind', 'a', 'reach', 'r', 'power', 'x', 'z', 'tx', 'tz']) assert.ok(k in s, `${kind} ${k}`)
    assert.equal(s.kind, kind)
    assert.ok(s.power > 0.6 && s.power < 1)
  }
})

test('滿蓄一瞬放開算順勢，每一種都一樣', () => {
  for (const kind of Object.keys(KINDS)) {
    for (const [steps, want] of [[51, 1], [75, 0]]) {
      const g = arena(kind)
      charge(g, steps)
      assert.equal(of(run(g, 2, DOWN), 'flow').length, want, `${kind} ${steps}`)
    }
  }
})

test('骨兵：掄圓碰到正面的盾一樣會被彈回，想破盾要換人', () => {
  const g = arena('bone')
  charge(g, 60)
  const e = put(g, 'shield', 0, 3.4)
  const ev = run(g, 40, DOWN)
  assert.equal(of(ev, 'block').length, 1)
  assert.equal(lost(e), 0)
})

test('槍兵：人衝出 4～7 公尺，直線貫穿，破盾', () => {
  const g = arena('spear')
  const z = g.player.z
  charge(g, 60)
  const line = [3, 6, 9].map((d) => put(g, 'shield', 0, d)), side = put(g, 'bone', 3.2, 6)
  const ev = run(g, 40, DOWN)
  const went = g.player.z - z
  assert.ok(went > 5.5 && went < 7.8, `衝了 ${went}`)
  for (const e of line) assert.ok(lost(e) > 0 && !e.shield)
  assert.equal(of(ev, 'shieldBreak').length, 3)
  assert.equal(lost(side), 0)
  const s = arena('spear')
  const from = s.player.z
  charge(s, 3)
  run(s, 40, DOWN)
  assert.ok(s.player.z - from > 3.5 && s.player.z - from < 5.2)
})

test('盾兵：蓄力時正面全擋、背後擋不了；擋越多拍越痛', () => {
  const swat = (blocks) => {
    const g = arena('shield')
    charge(g, 30)
    for (let i = 0; i < blocks; i++) {
      g.player.inv = 0
      assert.equal(hurtPlayer(g, 15, 'bone', g.player.x, g.player.z + 2, { heavy: true }), false)
    }
    assert.equal(of(drain(g), 'guard').length, blocks)
    assert.deepEqual([g.player.hp, g.player.act], [100, 'charge'])
    const e = put(g, 'bone', 0, 3)
    const z = e.z
    run(g, 40, DOWN)
    assert.ok(e.z - z > 2, '要拍飛')
    return lost(e)
  }
  assert.ok(swat(3) > swat(0) * 1.8)
  const g = arena('shield')
  g.corpses.at(-1).shield = false
  charge(g, 30)
  g.player.inv = 0
  hurtPlayer(g, 15, 'bone', g.player.x, g.player.z - 2)
  assert.equal(g.player.hp, 85)
})

test('盾兵：真的箭從正面射來也擋得住', () => {
  const g = arena('shield')
  charge(g, 20)
  g.shots.push({ id: 999, kind: 'arrow', x: g.player.x, y: 1, z: g.player.z + 4, a: Math.PI, t: 0, dur: 2, speed: 13, dmg: 11 })
  const ev = run(g, 30, { ...DOWN, swing: true })
  assert.equal(of(ev, 'guard').length, 1)
  assert.equal(g.player.hp, 100)
})

test('弓手：箭雨落在瞄準點，距離隨蓄力或 ar；釘住敵人', () => {
  const drop = (steps, ar) => {
    const g = arena('archer')
    charge(g, steps, { ...DOWN, ar })
    const s = of(run(g, 1, { ...DOWN, ar }), 'special')[0]
    return { g, d: s.tz - g.player.z }
  }
  assert.ok(drop(60).d > 9 && drop(4).d < 5.5)
  const { g, d } = drop(60, 0.5)
  assert.ok(Math.abs(d - 7) < 0.3)
  const e = put(g, 'bone', 0, 7), out = put(g, 'bone', 5, 7)
  const ev = run(g, 60, DOWN)
  assert.ok(of(ev, 'hit').filter((h) => h.id === e.id).length >= 4)
  assert.ok(e.pinned > 0 && lost(out) === 0)
})

test('脹屍：先把人吸過來再震飛，留大毒池', () => {
  const g = arena('bloat')
  charge(g, 60, { ...DOWN, ar: 0 })
  const list = [-3, 3].map((x) => put(g, 'bone', x, 4))
  run(g, 20, { ...DOWN, ar: 0 })
  for (const e of list) assert.ok(Math.abs(e.x) < 1.8, `還在 ${e.x}`)
  const ev = run(g, 40, DOWN)
  assert.equal(of(ev, 'slam').length, 1)
  for (const e of list) assert.ok(lost(e) > 0 && Math.abs(e.x) > 0.8)
  assert.ok(g.zones.some((z) => z.kind === 'poison' && z.r > 3))
})

test('火祭：蓄力時燒身邊的人、耗耐久、最多 2.5 秒自動放開；放開火環擴散', () => {
  const g = arena('fire')
  g.corpses.at(-1).hp = g.corpses.at(-1).hpMax = 500
  const e = put(g, 'bone', 0, 2)
  charge(g, 60)
  assert.ok(lost(e) > 0 && e.burn > 0 && g.corpses.at(-1).hp < 499)
  const ev = run(g, 160, { ...DOWN, swing: true })
  assert.equal(of(ev, 'special').length, 1)
  const f = arena('fire')
  charge(f, 60)
  const near = put(f, 'bone', 0, 3.2), far = put(f, 'bone', 0, 4.9)
  let a = 0, b = 0
  run(f, 40, (i) => { if (!a && lost(near)) a = i; if (!b && lost(far)) b = i; return DOWN })
  assert.ok(a > 0 && b > a, '遠的要晚一點燒到')
})

test('砍鏈人：全場震，血少的處決', () => {
  const g = arena('butcher')
  charge(g, 60)
  const far = put(g, 'bone', 10, 12), weak = put(g, 'bone', -10, 10)
  weak.hp = weak.hpMax * 0.2
  run(g, 50, DOWN)
  assert.ok(lost(far) > 0 && !g.enemies.includes(weak))
})

test('絕招多耗尾端：打到 3 人以上，至少是普通掃一人的六倍；第一個不會壞', () => {
  for (const kind of ['bone', 'spear', 'shield', 'bloat']) {
    const g = arena(kind)
    charge(g, 60, { ...DOWN, ar: 0 })
    const c = g.corpses.at(-1)
    c.hp = c.hpMax = 100
    for (let i = 0; i < 4; i++) put(g, 'bone', (i - 1.5) * 0.9, 3.6)
    run(g, 50, { ...DOWN, ar: 0 })
    assert.ok(100 - c.hp >= 6, `${kind} 只耗 ${100 - c.hp}`)
  }
  const solo = createGame({ mode: 'waves', empty: true })
  charge(solo, 60)
  run(solo, 60, DOWN)
  assert.equal(solo.corpses[0].hp, 999)
})

test('絕招途中：節點不暴衝；用扯可以取消；尾端碎掉也不會壞', () => {
  for (const kind of Object.keys(KINDS)) {
    const g = arena(kind, ['bone', 'bone'])
    let prev = null, worst = 0
    for (let i = 0; i < 600; i++) {
      step(g, { mx: Math.sin(i / 40), mz: Math.cos(i / 40), ax: Math.sin(i / 60), az: Math.cos(i / 60), swing: i % 130 < 100, yank: i % 170 === 169 })
      drain(g)
      const now = g.chain.nodes.map((n) => [n.x, n.z])
      if (prev) now.forEach((n, k) => { if (prev[k]) worst = Math.max(worst, Math.hypot(n[0] - prev[k][0], n[1] - prev[k][1])) })
      prev = now
    }
    assert.ok(worst < 2.7, `${kind} ${worst}`)
    assert.ok(Number.isFinite(g.player.x) && chainLength(g) > 0)
  }
  const g = arena('fire')
  g.corpses.at(-1).hp = 0.1
  put(g, 'bone', 0, 2)
  charge(g, 60)
  run(g, 90, DOWN)
  assert.notEqual(g.player.tail, 'fire')
})
