import assert from 'node:assert/strict'
import test from 'node:test'
import { KINDS, RELICS } from '../src/sim/data.js'
import { SLOTS } from '../src/sim/loot.js'
import { PROP_GAP, STAGES, buildStage, killsOf, nextDoors, routeOf } from '../src/sim/stages.js'
import { rand, segDist } from '../src/sim/util.js'

const rng = (seed) => { const g = { rngState: seed * 7919 }; return () => rand(g) }
const IDS = Object.keys(STAGES)
/** 所有場景 × 三重難度 × 多個種子 */
function* builds(seeds = 40) {
  for (const id of IDS) for (const d of [1, 2, 3]) for (let s = 1; s <= seeds; s++) yield buildStage(id, rng(s), d)
}
const hazardDist = (h, x, z) => {
  if (h.kind === 'pit') return Math.hypot(h.x - x, h.z - z) - h.r
  const dx = (Math.sin(h.a) * h.len) / 2, dz = (Math.cos(h.a) * h.len) / 2
  return segDist(x, z, h.x - dx, h.z - dz, h.x + dx, h.z + dz).d - h.w / 2
}

test('同種子重現；改回傳的物件不會弄髒資料', () => {
  for (const id of IDS) {
    const a = buildStage(id, rng(4), 2)
    const copy = structuredClone(a)
    a.props[0].x = 99
    a.waves[0].groups[0].bone = 99
    if (a.hazards[0]) a.hazards[0].x = 99
    a.doors[0].open = true
    assert.deepEqual(buildStage(id, rng(4), 2), copy)
  }
  assert.throws(() => buildStage('nowhere', rng(1)))
})

test('場景物件不重疊、彼此至少 2.6 公尺、都在場內', () => {
  for (const s of builds()) {
    s.props.forEach((p, i) => {
      assert.ok(Math.abs(p.x) + p.r <= s.hw && Math.abs(p.z) + p.r <= s.hh, `${s.id} ${p.kind} 出界`)
      for (const o of s.props.slice(i + 1)) {
        const gap = Math.hypot(p.x - o.x, p.z - o.z) - p.r - o.r
        assert.ok(gap >= PROP_GAP - 1e-9, `${s.id} ${p.kind}(${p.x},${p.z}) 與 ${o.kind}(${o.x},${o.z}) 只有 ${gap.toFixed(2)}`)
      }
      for (const h of s.hazards) assert.ok(hazardDist(h, p.x, p.z) - p.r >= 1.5, `${s.id} ${p.kind} 太靠近 ${h.kind}`)
    })
  }
})

test('出生點與門前淨空；門在牆上、互不重疊', () => {
  for (const s of builds()) {
    const clear = (x, z, d, what) => {
      for (const p of s.props) assert.ok(Math.hypot(p.x - x, p.z - z) - p.r >= d, `${s.id} ${p.kind} 擋到${what}`)
      for (const h of s.hazards) assert.ok(hazardDist(h, x, z) >= d, `${s.id} ${h.kind} 擋到${what}`)
    }
    clear(s.spawn.x, s.spawn.z, 2.5, '出生點')
    assert.ok(Math.abs(s.spawn.x) < s.hw - 1 && Math.abs(s.spawn.z) < s.hh - 1)
    for (const d of s.doors) {
      assert.ok(Math.abs(d.z) === s.hh && Math.abs(d.x) + d.w / 2 < s.hw)
      for (const z of [0, 1.5, 3]) clear(d.x, d.z + z, d.w / 2, `門前 ${z} 公尺`)
      assert.ok(Math.hypot(d.x - s.spawn.x, d.z - s.spawn.z) > 6, '一進場就貼著門')
      for (const o of s.doors) if (o !== d) assert.ok(Math.abs(o.x - d.x) >= d.w + PROP_GAP)
    }
  }
})

test('路線與門：三選一去三個不同地方，獎勵不同，最後一扇通往結束', () => {
  const orders = new Set()
  for (let s = 1; s <= 60; s++) {
    const doors = nextDoors('cage', rng(s))
    assert.deepEqual(doors.map((d) => d.to).sort(), ['firepit', 'gallows', 'well'])
    assert.equal(new Set(doors.map((d) => d.reward)).size, 3)
    for (const d of doors) {
      assert.ok(d.reward in SLOTS)
      assert.doesNotMatch(d.label + d.desc, /undefined|null/)
      // 門上寫的菁英真的在裡面
      assert.ok(d.desc.includes(RELICS[STAGES[d.to].relic].name))
      assert.ok(buildStage(d.to, rng(s), 1).waves.some((w) => w.elite === STAGES[d.to].relic))
    }
    orders.add(doors.map((d) => d.to).join())
  }
  assert.ok(orders.size > 3)
  for (const m of ['gallows', 'firepit', 'well']) assert.deepEqual(nextDoors(m, rng(1)).map((d) => d.to), ['block'])
  const end = buildStage('block', rng(1), 1)
  assert.deepEqual([end.last, end.doors[0].to, end.boss.kind], [true, null, 'butcher'])
})

test('一趟總擊殺 230～290，三條路差不多；波次格式能直接用', () => {
  for (const mid of ['gallows', 'firepit', 'well']) for (let s = 1; s <= 20; s++) {
    const n = killsOf(routeOf(mid).map((id) => buildStage(id, rng(s), 1)))
    assert.ok(n >= 230 && n <= 290, `${mid} ${n}`)
  }
  for (const s of builds(10)) for (const w of s.waves) {
    for (const k of ['max', 'gap', 'hp', 'thin', 'dmg', 'count']) assert.ok(w[k] > 0 && Number.isFinite(w[k]), `${s.id} ${k}`)
    assert.ok(w.elite === null || w.elite in RELICS)
    for (const kind of w.groups.flatMap(Object.keys)) assert.ok(kind === 'squad' || kind in KINDS, kind)
  }
})

test('每處考驗不同的事', () => {
  const share = (id, kinds) => {
    let n = 0, all = 0
    for (const w of buildStage(id, rng(1), 1).waves) for (const g of w.groups) for (const [k, c] of Object.entries(g)) { all += c; if (kinds.includes(k)) n += c }
    return n / all
  }
  const others = (id) => ['gallows', 'firepit', 'well'].filter((o) => o !== id)
  for (const [id, kinds] of [['gallows', ['archer']], ['firepit', ['fire']], ['well', ['shield', 'bloat', 'squad']]]) for (const o of others(id)) assert.ok(share(id, kinds) > share(o, kinds) * 1.5, `${id} vs ${o}`)
  const ash = buildStage('ash', rng(1), 1)
  assert.ok(ash.waves.slice(0, 2).every((w) => !w.elite && w.groups.every((g) => Object.keys(g).every((k) => ['bone', 'spear'].includes(k)))))
  // 第三波只有一隊一盾兩槍，先在這裡學會破盾
  assert.equal(ash.waves[2].groups.reduce((n, g) => n + (g.squad || 0), 0), 1)
  assert.ok(ash.waves[2].groups.every((g) => !g.shield))
  assert.equal(ash.props.filter((p) => p.kind === 'gibbet').length, 2)
  assert.ok(buildStage('gallows', rng(1), 1).props.filter((p) => p.kind === 'gibbet').length >= 10)
  assert.equal(buildStage('firepit', rng(1), 1).props.filter((p) => p.kind === 'brazier').length, 4)
  assert.ok(buildStage('firepit', rng(1), 1).hazards.some((h) => h.kind === 'firetrench'))
  assert.ok(buildStage('well', rng(1), 1).hazards.some((h) => h.kind === 'pit'))
  assert.ok(buildStage('cage', rng(1), 1).hh < 9)
})

test('籠子：都有人，偶爾一個是活菁英；同一處菁英不重複', () => {
  let live = 0
  for (let s = 1; s <= 200; s++) {
    const g = buildStage('cage', rng(s), 1)
    const alive = g.props.filter((p) => p.live)
    live += alive.length
    assert.ok(alive.length <= 1)
    for (const p of g.props.filter((o) => o.kind === 'cage' || o.kind === 'gibbet')) assert.ok(p.body in KINDS)
    if (alive[0]) assert.equal(alive[0].body, RELICS[alive[0].relic].kind)
  }
  assert.ok(live > 40 && live < 110, `${live}/200`)
  for (const s of builds()) {
    const all = [...s.waves.map((w) => w.elite), ...s.props.map((p) => p.relic)].filter(Boolean)
    assert.equal(new Set(all).size, all.length)
  }
})

test('難度越高：血、傷害、等級、菁英都增加，等級不超過 10', () => {
  for (const id of IDS) {
    const [a, b, c] = [1, 2, 3].map((d) => buildStage(id, rng(9), d))
    for (const [x, y] of [[a, b], [b, c]]) {
      assert.ok(y.level > x.level)
      x.waves.forEach((w, i) => assert.ok(y.waves[i].hp > w.hp && y.waves[i].thin > w.thin && y.waves[i].dmg > w.dmg && y.waves[i].max > w.max))
      assert.ok(y.waves.filter((w) => w.elite).length >= x.waves.filter((w) => w.elite).length)
    }
    assert.ok(c.level <= 10)
  }
})
