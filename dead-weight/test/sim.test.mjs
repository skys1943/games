import assert from 'node:assert/strict'
import test from 'node:test'
import { GEAR, KINDS, RELICS, chooseGear, createGame, drain, step } from '../src/sim/index.js'
import { attach, makeCorpse } from '../src/sim/corpses.js'
import { attackers, makeEnemy, spawnEnemy } from '../src/sim/enemies.js'
import { killEnemy, hurtPlayer } from '../src/sim/combat.js'
import { chainLength, nodeDist } from '../src/sim/chain.js'
import { equip } from '../src/sim/waves.js'
import { sweepTiming } from '../src/sim/player.js'
import { BOTS, playRun } from './bot.mjs'

const DOWN = { ax: 0, az: 1 } // 瞄準 +z（往鏡頭）
/** 空場地；鏈上除了「第一個」再掛 kinds */
function arena(kinds = [], opts = {}) {
  const g = createGame({ mode: 'waves', empty: true, ...opts })
  for (const k of kinds) {
    const [kind, relic] = Array.isArray(k) ? k : [k, null]
    attach(g, makeCorpse(g, kind, { relic, x: 0, z: g.player.z - 3 }), { silent: true })
  }
  run(g, 30)
  drain(g)
  return g
}
function run(g, n, cmd = {}) {
  const events = []
  for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(i, g) : cmd); events.push(...drain(g)) }
  return events
}
/** 只按一下的指令 */
const tap = (key, extra = DOWN) => (i) => ({ ...extra, [key]: i === 0 })
/** 放一個不會動、不會出手的敵人 */
function dummy(g, kind, dx, dz, opts = {}) {
  const e = makeEnemy(g, kind, g.player.x + dx, g.player.z + dz, opts)
  e.speed = 0
  e.cd = 1e9
  if (opts.hp) e.hp = e.hpMax = opts.hp
  if (opts.a !== undefined) e.a = opts.a
  g.enemies.push(e)
  return e
}
const of = (events, type) => events.filter((e) => e.type === type)
const slamNow = (g) => { g.player.step = 2; g.player.comboT = 1; return run(g, 50, tap('swing')) }

test('合約欄位齊全', () => {
  const g = createGame({ mode: 'waves',  seed: 3 })
  for (const k of ['t', 'freeze', 'phase', 'wave', 'waveMax', 'kills', 'bestHit', 'combo', 'offer', 'arena', 'player', 'chain', 'corpses', 'loose', 'thrown', 'enemies', 'shots', 'zones', 'warns', 'preview', 'events']) assert.ok(k in g, k)
  for (const k of 'x z a vx vz hp hpMax act actT actDur side inv yankCd yankCdMax yankReady gear cap weight dir'.split(' ')) assert.ok(k in g.player, k)
  for (const k of 'id kind relic name x y z a roll hp hpMax weight vx vz speed shield fresh'.split(' ')) assert.ok(k in g.corpses[0], k)
  const e = spawnEnemy(g, 'bone')
  for (const k of 'id kind relic name x z y a vx vz hp hpMax act actT actDur move stun down burn poison big flash'.split(' ')) assert.ok(k in e, k)
  assert.equal(g.corpses[0].name, '第一個')
  assert.equal(Object.keys(GEAR).length, 9)
  assert.equal(Object.keys(RELICS).length, 3)
  assert.equal(Object.keys(KINDS).length, 7)
})

test('鏈長＝1.7＋每具 1.05，起始上限 4', () => {
  const g = arena(['bone', 'bone', 'bone'])
  assert.equal(g.player.cap, 4)
  assert.ok(Math.abs(chainLength(g) - (1.7 + 1.05 * 4)) < 1e-9)
  assert.ok(Math.abs(nodeDist(g.chain.nodes.length - 1) - chainLength(g)) < 1e-9)
})

test('拖行：鏈子不超長、不穿柱子、貼地，停下後完全不抖', () => {
  const g = arena(['bone', 'bloat', 'bone'])
  g.player.x = -6 // 測試直接換位置，先讓鏈子跟上
  run(g, 60)
  for (let i = 0; i < 900; i++) {
    const a = i / 45
    step(g, { mx: Math.sin(a * 0.7), mz: Math.cos(a), ...DOWN })
    const { nodes } = g.chain
    for (let k = 1; k < nodes.length; k++) {
      const seg = nodeDist(k) - nodeDist(k - 1)
      const d = Math.hypot(nodes[k].x - nodes[k - 1].x, nodes[k].z - nodes[k - 1].z)
      assert.ok(d < seg * 1.6, `第 ${k} 節拉長到 ${d}`)
      for (const p of g.arena.props) assert.ok(Math.hypot(nodes[k].x - p.x, nodes[k].z - p.z) > p.r - 0.01, '穿進柱子')
    }
    if (i > 60) assert.ok(nodes.at(-1).y < 0.4, '尾端貼地')
  }
  run(g, 90)
  const before = g.chain.nodes.map((n) => [n.x, n.z])
  run(g, 60)
  g.chain.nodes.forEach((n, i) => assert.ok(Math.hypot(n.x - before[i][0], n.z - before[i][1]) < 1e-3, '靜止還在抖'))
})

test('慢慢拖行只推人不傷人', () => {
  const g = arena(['bone', 'bone'])
  const e = dummy(g, 'bone', 0, -3)
  const events = run(g, 200, { mz: 1, ...DOWN }).concat(run(g, 200, { mx: 1, ...DOWN }))
  assert.equal(of(events, 'hit').length, 0)
  assert.equal(e.hp, e.hpMax)
})

test('所有招式：節點與屍體都不瞬移、不暴衝', () => {
  for (const gear of [[], ['long'], ['twin']]) {
    const g = arena(['bone', 'shield', 'bloat'], { gear })
    let worst = 0, worstCorpse = 0, prev = null
    for (let i = 0; i < 1500; i++) {
      const cmd = { mx: Math.sin(i / 50), mz: Math.cos(i / 70), ax: Math.sin(i / 33), az: Math.cos(i / 33), swing: i % 400 > 60, yank: i % 97 === 0 }
      step(g, cmd)
      const now = g.chain.nodes.map((n) => [n.x, n.y, n.z])
      if (prev) now.forEach((n, k) => { worst = Math.max(worst, Math.hypot(n[0] - prev[k][0], n[1] - prev[k][1], n[2] - prev[k][2])) })
      prev = now
      for (const c of g.corpses) worstCorpse = Math.max(worstCorpse, c.speed / 60)
    }
    assert.ok(worst < 2.4, `單步最大位移 ${worst}`)
    assert.ok(worstCorpse < 2.4, `屍體單步 ${worstCorpse}`)
  }
})

test('掃：時間隨重量變長，左右交替，第三下是砸地', () => {
  const g = arena()
  assert.ok(Math.abs(sweepTiming(g).dur - (0.34 + 0.035) * 0.76) < 1e-9) // 骨兵當尾端：快約四分之一
  const events = run(g, 150, (i, s) => ({ swing: s.player.act !== 'sweep' && s.player.act !== 'slam' && !s.player.held, ...DOWN }))
  const seq = events.filter((e) => e.type === 'sweep' || e.type === 'slam')
  assert.deepEqual(seq.slice(0, 4).map((e) => e.type), ['sweep', 'sweep', 'slam', 'sweep'])
  assert.equal(seq[0].side, -seq[1].side)
  const heavy = arena(['bloat', 'bloat'])
  assert.ok(sweepTiming(heavy).dur > sweepTiming(g).dur + 0.1)
})

test('掃：弧內每個距離都打得到，每招每人只中一次', () => {
  for (const kinds of [[], ['bone', 'bone', 'bone']]) {
    const g = arena(kinds)
    const reach = chainLength(g)
    const list = []
    for (let r = 1; r < reach; r += 0.4) for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) list.push(dummy(g, 'bone', Math.sin(a) * r, Math.cos(a) * r, { hp: 1e5 }))
    for (const e of list) e.held = null
    g.enemies = list
    // 分開單獨測，避免互相推擠改變位置
    let missed = 0
    for (const e of list) {
      const one = arena(kinds)
      const d = dummy(one, 'bone', e.x - g.player.x, e.z - g.player.z, { hp: 1e5 })
      const hits = of(run(one, 45, tap('swing')), 'hit').filter((h) => h.id === d.id)
      if (hits.length !== 1) missed++
    }
    assert.equal(missed, 0, `${list.length} 個位置漏了 ${missed} 個`)
  }
})

test('掃：不在鏈子路線上的背後、鏈長以外都打不到', () => {
  const g = arena(['bone'])
  g.player.step = 1 // 第二下：鏈子已在側面，不會再從背後繞過來
  g.player.comboT = 1
  g.player.side = 1
  g.chain.nodes.forEach((n, i) => { n.x = g.player.x - nodeDist(i); n.z = g.player.z })
  const back = dummy(g, 'bone', 0, -1.8, { hp: 1e5 }), far = dummy(g, 'bone', 0, 6, { hp: 1e5 })
  const ids = of(run(g, 45, tap('swing')), 'hit').map((h) => h.id)
  assert.ok(!ids.includes(back.id))
  assert.ok(!ids.includes(far.id))
})

test('越重越痛、鏈尾比鏈頭痛、掃的時候仍可移動', () => {
  const dmg = (kinds, dz) => {
    const g = arena(kinds)
    dummy(g, 'bone', 0, dz, { hp: 1e5 })
    return of(run(g, 45, tap('swing')), 'hit')[0].dmg
  }
  assert.ok(dmg(['bone', 'bloat'], 4.2) > dmg(['bone', 'bone'], 4.2) * 1.2)
  assert.ok(dmg(['bone', 'bone', 'bone'], 5.3) > dmg(['bone', 'bone', 'bone'], 2.2))
  const g = arena()
  const x = g.player.x
  run(g, 20, (i) => ({ mx: 1, ...DOWN, swing: i === 0 }))
  assert.ok(g.player.x - x > 0.6)
})

test('命中停頓：1 人 0.04、3 人 0.08、5 人 0.12，並發出 multi', () => {
  for (const [n, want] of [[1, 0.04], [3, 0.08], [5, 0.12]]) {
    const g = arena(['bone', 'bone'])
    for (let i = 0; i < n; i++) dummy(g, 'bone', (i - (n - 1) / 2) * 1.05, 2.6, { hp: 1e5 })
    let frozen = 0
    const events = run(g, 60, (i, s) => { if (s.freeze > 0) frozen++; return { ...DOWN, swing: i === 0 } })
    assert.ok(Math.abs(frozen / 60 - want) < 0.035, `${n} 人停了 ${frozen} 步`)
    assert.equal(of(events, 'multi').length, n >= 3 ? 1 : 0)
    if (n >= 3) assert.equal(of(events, 'multi')[0].n, n)
  }
})

test('輸入緩衝：收招前與停頓中按的鍵都不會被吃掉', () => {
  const g = arena()
  const dur = Math.round(sweepTiming(g).dur * 60)
  run(g, dur - 5, tap('swing'))
  const events = run(g, 12, tap('swing'))
  assert.equal(of(events, 'sweep').length, 1)
  const f = arena()
  f.freeze = 0.1
  const yanks = of(run(f, 12, tap('yank')), 'yank')
  assert.equal(yanks.length, 1)
})

test('收招後段可以用扯取消', () => {
  const g = arena()
  const dur = Math.round(sweepTiming(g).dur * 60)
  run(g, Math.ceil(dur * 0.65), tap('swing'))
  assert.equal(g.player.act, 'sweep')
  run(g, 1, tap('yank'))
  assert.equal(g.player.act, 'yank')
})

test('連招途中轉身：從鏈子近的那側出手，不會暴衝', () => {
  const g = arena(['bone', 'bone', 'bone'])
  const dur = Math.round(sweepTiming(g).dur * 60)
  run(g, dur + 1, tap('swing'))
  let worst = 0, prev = null
  run(g, 40, (i, s) => {
    const n = s.chain.nodes.at(-1)
    if (prev) worst = Math.max(worst, Math.hypot(n.x - prev[0], n.z - prev[1]))
    prev = [n.x, n.z]
    return { ax: 0, az: -1, swing: i === 0 }
  })
  assert.ok(worst > 0.5 && worst < 2.4, `單步 ${worst}`)
})

test('甩出場外的屍體會滑回場內，撿得到', () => {
  const g = arena(['bone', 'bone', 'bone'])
  killEnemy(g, dummy(g, 'spear', 0, g.arena.hh - g.player.z + 2))
  assert.equal(g.loose.length, 1)
  run(g, 60)
  assert.ok(Math.abs(g.loose[0].z) < g.arena.hh)
})

test('擊退、擊倒，撞到別人也會倒', () => {
  const g = arena(['bloat', 'bloat'])
  const a = dummy(g, 'bone', 0, 4.6, { hp: 1e5 })
  const others = [-1, 1].map((s) => dummy(g, 'bone', s * 1.3, 5.6, { hp: 1e5 }))
  const from = [a.x, a.z]
  const events = run(g, 60, tap('swing'))
  assert.ok(Math.hypot(a.x - from[0], a.z - from[1]) > 0.8, '擊退太小')
  assert.ok(of(events, 'hit').some((h) => h.source === 'crush') || others.every((o) => o.hp < o.hpMax))
  const s = arena(['bone'])
  const e = dummy(s, 'bone', 0, 2.5, { hp: 1e5 })
  s.player.step = 2
  s.player.comboT = 1
  run(s, 26, tap('swing'))
  assert.equal(e.act, 'down')
})

test('砸地：直線範圍、兩側打不到、可破盾', () => {
  const g = arena(['bone', 'bone'])
  const mid = dummy(g, 'shield', 0, 3.5, { hp: 1e5, a: Math.PI }), side = dummy(g, 'bone', 2.5, 3, { hp: 1e5 })
  const events = slamNow(g)
  assert.equal(of(events, 'slam').length, 1)
  assert.equal(of(events, 'shieldBreak')[0].id, mid.id)
  assert.equal(mid.shield, false)
  assert.equal(side.hp, side.hpMax)
  assert.ok(mid.hp < mid.hpMax)
})

test('盾兵正面擋掃，你會踉蹌；繞到背後就打得到', () => {
  const g = arena(['bone'])
  const e = dummy(g, 'shield', 0, 2.4, { hp: 1e5, a: Math.PI })
  const events = run(g, 24, tap('swing'))
  assert.equal(of(events, 'block').length, 1)
  assert.equal(e.hp, e.hpMax)
  assert.equal(g.player.act, 'stagger')
  const b = arena(['bone'])
  const f = dummy(b, 'shield', 0, 2.4, { hp: 1e5, a: 0 })
  f.a = 0
  assert.equal(of(run(b, 24, tap('swing')), 'block').length, 0)
  assert.ok(f.hp < f.hpMax)
})

test('滿扯：衝 4.4 公尺、無敵、無視盾、從背後打 2 倍、把人帶到前面', () => {
  const g = arena(['bone', 'bone'])
  const e = dummy(g, 'shield', 0, -2.6, { hp: 1e5, a: 0 })
  g.player.inv = 0
  assert.ok(g.player.yankReady)
  assert.ok(g.preview && g.preview.points.length >= 5)
  const z = g.player.z
  const first = run(g, 1, tap('yank', { mz: 1, ...DOWN }))
  assert.equal(of(first, 'yank')[0].full, true)
  assert.ok(g.player.inv > 0.2)
  assert.equal(hurtPlayer(g, 10, 'bone', 0, 0), false)
  const events = first.concat(run(g, 45, DOWN))
  assert.ok(Math.abs(g.player.z - z - 4.4) < 0.7, `衝了 ${g.player.z - z}`)
  const hit = of(events, 'hit').find((h) => h.id === e.id)
  assert.equal(hit.source, 'yank')
  assert.ok(hit.crit)
  assert.equal(of(events, 'block').length, 0)
  assert.ok(e.z > g.player.z, '沒有被帶到前面')
  assert.ok(g.chain.nodes.at(-1).z > g.player.z + 2, '鏈子要甩到前方')
})

test('鏈子沒展開是空扯：只有衝刺；冷卻 0.85 秒', () => {
  const g = arena(['bone', 'bone'])
  g.chain.nodes.forEach((n, i) => { n.x = g.player.x + (i % 2) * 0.2; n.z = g.player.z - 0.3; n.vx = n.vz = 0 })
  run(g, 1)
  const e = dummy(g, 'bone', 1.2, 2, { hp: 1e5 })
  const events = run(g, 20, tap('yank'))
  assert.equal(of(events, 'yank')[0].full, false)
  assert.equal(e.hp, e.hpMax)
  assert.equal(of(run(g, 10, tap('yank')), 'yank').length, 0)
  run(g, 30)
  assert.equal(of(run(g, 5, tap('yank')), 'yank').length, 1)
})

test('有空位自動鉤上死人；滿了留在地上 12 秒', () => {
  const g = arena()
  killEnemy(g, dummy(g, 'spear', 0, 3))
  assert.equal(g.corpses.length, 2)
  assert.equal(g.corpses[1].kind, 'spear')
  assert.equal(of(drain(g), 'hook').length, 1)
  const f = arena(['bone', 'bone', 'bone'])
  killEnemy(f, dummy(f, 'spear', 0, 5))
  assert.equal(f.corpses.length, 4)
  assert.equal(f.loose.length, 1)
  run(f, 11 * 60)
  assert.equal(f.loose.length, 1)
  run(f, 80)
  assert.equal(f.loose.length, 0)
})

test('扯過地上的死人：他成為新尾端，最破的那具碎掉，「第一個」不會被換掉', () => {
  const g = arena(['bone', 'archer', 'bone'])
  g.corpses[2].hp = 1
  const worst = g.corpses[2].id
  killEnemy(g, dummy(g, 'bloat', 0, 2.4))
  const events = run(g, 30, tap('yank'))
  assert.equal(of(events, 'swap').length, 1)
  assert.equal(g.corpses.length, 4)
  assert.equal(g.corpses.at(-1).kind, 'bloat')
  assert.ok(!g.corpses.some((c) => c.id === worst))
  assert.equal(of(events, 'crumble')[0].id, worst)
  assert.equal(g.player.tail, 'bloat')
  assert.equal(g.corpses[0].name, '第一個')
})

test('屍體會被打裂，見底就碎掉並傷到旁邊；第一個砸不碎', () => {
  const g = arena(['fire'])
  const c = g.corpses[1]
  c.hp = 1
  const e = dummy(g, 'bone', 0, 3.2, { hp: 1e5 })
  const events = run(g, 40, tap('swing'))
  assert.equal(of(events, 'crumble')[0].id, c.id)
  assert.equal(g.corpses.length, 1)
  assert.ok(of(events, 'hit').some((h) => h.id === e.id && h.source === 'crush'))
  const f = arena()
  dummy(f, 'bone', 0, 2.3, { hp: 1e7 }).weight = 1e9
  run(f, 60 * 60, { swing: true, ...DOWN })
  assert.equal(f.corpses.length, 1)
})

test('槍兵在鏈尾多刺 1.4 公尺', () => {
  const at = (tail) => {
    const g = arena(['bone', tail])
    dummy(g, 'bone', 0, 6.0, { hp: 1e5 })
    return of(run(g, 45, tap('swing')), 'hit').length
  }
  assert.equal(at('bone'), 0)
  assert.equal(at('spear'), 1)
})

// ── 尾端那個人，決定你的招 ──

const sweepHit = (kinds, kind, dz, opts = {}) => {
  const g = arena(kinds)
  const e = dummy(g, kind, 0, dz, { hp: 1e6, ...opts })
  const events = run(g, 60, tap('swing'))
  return { g, e, events }
}

test('尾端：掛上、擲掉、換屍都會立刻改變 tail，中間的人不影響招式', () => {
  const g = arena(['fire', 'spear'])
  assert.equal(g.player.tail, 'spear')
  run(g, 5, tap('hurl'))
  assert.equal(g.player.tail, 'fire')
  killEnemy(g, dummy(g, 'archer', 0, 3))
  assert.equal(g.player.tail, 'archer')
  for (const k of Object.values(KINDS)) assert.ok(k.move && [...k.move].length <= 12, k.id)
  const f = arena(['fire', 'spear'])
  const e = dummy(f, 'bone', 0, 3.2, { hp: 1e6 })
  run(f, 40, tap('swing'))
  assert.equal(e.burn, 0)
})

test('尾端骨兵：同重量下掃得比別人快約四分之一', () => {
  const bone = sweepTiming(arena(['bone'])), spear = sweepTiming(arena(['spear']))
  assert.ok(bone.dur < spear.dur * 0.8 && bone.windup < spear.windup * 0.8)
})

test('尾端槍兵：砸地變成 1.6 倍長刺，貫穿、破盾、很窄', () => {
  const g = arena(['bone', 'spear'])
  const len = chainLength(g) * 1.6
  const line = [2, 4, 6, len - 0.3].map((z) => dummy(g, 'shield', 0, z, { hp: 1e6, a: Math.PI }))
  const side = dummy(g, 'bone', 1.4, 4, { hp: 1e6 })
  const events = slamNow(g)
  const slam = of(events, 'slam')[0]
  assert.equal(slam.tail, 'spear')
  assert.ok(Math.abs(slam.len - len) < 1e-9)
  for (const e of line) assert.ok(!e.shield && e.hp < e.hpMax)
  assert.equal(side.hp, side.hpMax)
  // 刺完要縮回原長，不留拉長的鏈子
  const tail = g.chain.nodes.at(-1)
  assert.ok(Math.hypot(tail.x - g.player.x, tail.z - g.player.z) < chainLength(g) + 0.1)
})

test('尾端盾兵：不會被盾彈回，拍飛約 3 倍遠，撞場邊受重傷倒地', () => {
  const blocked = sweepHit(['bone', 'shield'], 'shield', 3.6, { a: Math.PI })
  assert.equal(of(blocked.events, 'block').length, 0)
  assert.ok(blocked.e.hp < blocked.e.hpMax)
  const far = (kinds) => { const { g, e } = sweepHit(kinds, 'bone', 3.6); return Math.hypot(e.x - g.player.x, e.z - g.player.z - 3.6) }
  assert.ok(far(['bone', 'shield']) > far(['bone', 'bone']) * 2)
  const g = arena(['bone', 'shield'])
  g.player.z = g.arena.hh - 4.6
  run(g, 40)
  const e = dummy(g, 'bone', 0, 3.4, { hp: 1e6 })
  const events = run(g, 60, tap('swing'))
  assert.ok(of(events, 'hit').some((h) => h.id === e.id && h.source === 'wall'))
})

test('尾端弓手：掃一次灑出 5～7 支自己的箭，打遠處敵人、不傷自己', () => {
  const g = arena(['bone', 'archer'])
  const far = [-0.75, -0.25, 0.25, 0.75].map((a) => dummy(g, 'bone', Math.sin(a) * 8.5, Math.cos(a) * 8.5, { hp: 1e6 }))
  const seen = new Set()
  run(g, 60, (i, s) => { for (const o of s.shots) if (o.mine) seen.add(o.id); return { ...DOWN, swing: i === 0 } })
  assert.ok(seen.size >= 5 && seen.size <= 7, `${seen.size} 支`)
  assert.ok(far.some((e) => e.hp < e.hpMax))
  assert.equal(g.player.hp, 100)
})

test('尾端脹屍：掃得慢但很痛，砸地半徑 3 公尺加毒池', () => {
  assert.ok(sweepTiming(arena(['bloat'])).dur > sweepTiming(arena(['spear'])).dur * 1.35)
  const g = arena(['bone', 'bloat'])
  const e = dummy(g, 'bone', 2.8, chainLength(g), { hp: 1e6 })
  const events = slamNow(g)
  assert.equal(of(events, 'slam')[0].r, 3)
  assert.ok(e.hp < e.hpMax)
  assert.ok(g.zones.some((z) => z.kind === 'poison' && z.r === 3 && !z.foe))
})

test('尾端火祭：掃過全部點燃，砸地爆炸 2.6 公尺、多耗耐久', () => {
  const s = sweepHit(['bone', 'fire'], 'bone', 2.3)
  assert.ok(s.e.burn > 0)
  const g = arena(['bone', 'fire'])
  const hp = g.corpses.at(-1).hp
  const e = dummy(g, 'bone', 2.3, chainLength(g), { hp: 1e6 })
  const events = slamNow(g)
  assert.equal(of(events, 'burst')[0].r, 2.6)
  assert.ok(e.hp < e.hpMax && g.corpses.at(-1).hp <= hp - 2)
})

test('尾端砍鏈人：掃 300 度，砸地全場都震到', () => {
  const g = arena(['bone', 'butcher'])
  const a = (130 * Math.PI) / 180
  const e = dummy(g, 'bone', -Math.sin(a) * 3.8, Math.cos(a) * 3.8, { hp: 1e6 }), f = dummy(g, 'bone', Math.sin(a) * 3.8, Math.cos(a) * 3.8, { hp: 1e6 })
  run(g, 90, tap('swing'))
  assert.ok(e.hp < e.hpMax && f.hp < f.hpMax)
  const q = arena(['bone', 'butcher'])
  const far = dummy(q, 'bone', 12, 5, { hp: 1e6 })
  slamNow(q)
  assert.ok(far.hp < far.hpMax)
  assert.equal(far.act, 'down')
})

test('砸下去之後就能用扯取消；砸地途中按的扯不會被吃掉', () => {
  const g = arena(['bone'])
  g.player.step = 2
  g.player.comboT = 1
  run(g, 4, tap('swing'))
  assert.equal(g.player.act, 'slam')
  const events = run(g, 26, tap('yank'))
  assert.equal(of(events, 'slam').length, 1)
  assert.equal(of(events, 'yank').length, 1)
  assert.ok(events.findIndex((e) => e.type === 'yank') > events.findIndex((e) => e.type === 'slam'))
})

test('連續不落空越打越痛，落空會掉', () => {
  const g = arena(['bone'])
  const e = dummy(g, 'bone', 0, 3.2, { hp: 1e7 })
  const pin = (i) => { e.x = g.player.x; e.z = g.player.z + 3.2; e.stun = 0; return { swing: i % 8 < 3, ...DOWN } }
  const hits = of(run(g, 400, pin), 'hit').filter((h) => h.source === 'sweep')
  assert.ok(hits.at(-1).dmg > hits[0].dmg * 1.8)
  const streak = g.player.streak
  g.enemies = []
  run(g, 60, { swing: true, ...DOWN })
  assert.ok(g.player.streak < streak)
})

test('順勢：收招窗內重新按下，下一招更快更痛，最多三層', () => {
  const g = arena(['spear'])
  const e = dummy(g, 'bone', 0, 3.2, { hp: 1e7 })
  let last = false
  const events = run(g, 260, (i, s) => {
    e.x = s.player.x; e.z = s.player.z + 3.2; e.stun = 0
    last = !last && (s.player.flowT !== null || (s.player.act === 'idle' && i < 5))
    return { ...DOWN, swing: last }
  })
  const flows = of(events, 'flow').map((f) => f.n)
  assert.deepEqual(flows.slice(0, 5), [1, 2, 3, 3, 3])
  assert.equal(g.player.tired, 0)
  const base = sweepTiming(arena(['spear'])).dur
  assert.ok(Math.abs(sweepTiming(g).dur / base - 0.8) < 1e-9)
  g.player.inv = 0
  hurtPlayer(g, 5, 'bone', 0, 0)
  assert.equal(g.player.flow, 0)
})

test('順勢：按太早或按住都不算；空窗超過 0.5 秒歸零', () => {
  const early = arena(['spear'])
  const ev = run(early, 40, (i) => ({ ...DOWN, swing: i === 0 || i === 6 || i === 17 }))
  assert.equal(of(ev, 'flow').length, 0)
  const hold = arena(['spear'])
  assert.equal(of(run(hold, 200, { ...DOWN, swing: true }), 'flow').length, 0)
  const gap = arena()
  gap.player.flow = 2
  gap.player.gapT = 0
  run(gap, 28)
  assert.equal(gap.player.flow, 2)
  run(gap, 5)
  assert.equal(gap.player.flow, 0)
})

test('滿扯落地後按掃也算順勢，扯不會洗掉層數', () => {
  const g = arena(['spear'])
  g.player.flow = 1
  g.player.gapT = 0
  const ev = run(g, 40, (i, s) => ({ ...DOWN, yank: i === 0, swing: s.player.flowT !== null && i % 2 === 0 }))
  assert.equal(of(ev, 'yank')[0].full, true)
  assert.equal(of(ev, 'flow')[0].n, 2)
})

test('按一下只掃一下；按住不放只會轉、不出招', () => {
  const g = arena(['spear'])
  const e = dummy(g, 'bone', 0, 3.2, { hp: 1e7 })
  const ev = run(g, 400, () => { e.x = g.player.x; e.z = g.player.z + 3.2; e.stun = 0; return { ...DOWN, swing: true } })
  assert.equal(of(ev, 'sweep').length, 1)
  assert.equal(of(ev, 'slam').length, 0)
  assert.equal(of(ev, 'charge').length, 1)
  assert.equal(of(ev, 'hit').length, 1)
  assert.deepEqual([g.player.act, g.player.charge, g.player.tired], ['charge', 1, 0])
})

test('亂連點：太早按會被吃掉，節奏明顯比順勢慢', () => {
  const count = (cmd) => { const g = arena(['spear']); return of(run(g, 600, (i, s) => ({ ...DOWN, swing: cmd(i, s) })), 'sweep').length }
  let last = false
  const flow = count((i, s) => (last = !last && (s.player.flowT !== null || s.player.act === 'idle')))
  const mash = count((i) => i % 9 < 4)
  assert.ok(flow > mash * 1.4, `順勢 ${flow} 下、亂點 ${mash} 下`)
})

test('掄圓：放開打一整圈，前後左右都中一次；蓄越久越痛；剛滿放開算順勢', () => {
  const go = (steps) => {
    const g = arena(['bone', 'spear'])
    run(g, 40, tap('swing')) // 先掃完一下
    g.player.heldT = 1
    g.player.held = true
    run(g, 1, { ...DOWN, swing: true })
    assert.equal(g.player.act, 'charge')
    const ring = [0, 1.57, 3.14, 4.71].map((a) => dummy(g, 'bone', Math.sin(a) * 3.2, Math.cos(a) * 3.2, { hp: 1e7 }))
    const slow = run(g, steps, () => { ring.forEach((e, i) => { e.x = g.player.x + Math.sin(i * 1.57) * 3.2; e.z = g.player.z + Math.cos(i * 1.57) * 3.2 }); return { ...DOWN, swing: true } })
    assert.equal(of(slow, 'hit').length, 0)
    const ev = run(g, 60, DOWN)
    assert.equal(of(ev, 'sweep')[0].full, true)
    for (const e of ring) assert.equal(of(ev, 'hit').filter((h) => h.id === e.id && h.source === 'sweep').length, 1)
    return { dmg: of(ev, 'hit').filter((h) => h.source === 'sweep').reduce((s, h) => s + h.dmg, 0), flow: of(ev, 'flow').length }
  }
  const short = go(5), perfect = go(50), late = go(80)
  assert.ok(late.dmg > short.dmg * 1.3, `${late.dmg} vs ${short.dmg}`)
  assert.deepEqual([short.flow, perfect.flow, late.flow], [0, 1, 0])
})

test('掄圓：移動變慢、被打會斷、可以改成扯', () => {
  const g = arena(['spear'])
  g.player.held = true
  g.player.heldT = 1
  run(g, 20, { ...DOWN, swing: true, mx: 1 })
  assert.equal(g.player.act, 'charge')
  assert.ok(Math.abs(g.player.vx) < 5.4 * 0.56)
  g.player.inv = 0
  hurtPlayer(g, 5, 'bone', 0, 0)
  assert.deepEqual([g.player.act, g.player.charge, g.chain.move], ['hurt', 0, null])
  run(g, 30, { ...DOWN, swing: true })
  assert.equal(g.player.act, 'charge')
  const ev = run(g, 3, (i) => ({ ...DOWN, swing: true, yank: i === 0 }))
  assert.equal(of(ev, 'yank').length, 1)
})

test('掄圓也套用尾端效果：弓手灑箭、火祭點燃', () => {
  const g = arena(['bone', 'archer'])
  g.player.held = true
  g.player.heldT = 1
  run(g, 50, { ...DOWN, swing: true })
  const ids = new Set(), angles = []
  run(g, 60, (i, s) => { for (const o of s.shots) if (!ids.has(o.id)) { ids.add(o.id); angles.push(i) } return DOWN })
  assert.ok(ids.size >= 5 && ids.size <= 7, `${ids.size}`)
  assert.ok(angles.at(-1) - angles[0] > 8, '箭要沿路灑出，不是同時射')
})

test('普通骨兵會滑到特殊尾端前面；特殊的人才會換掉尾端', () => {
  const g = arena(['shield'])
  killEnemy(g, dummy(g, 'bone', 0, 3))
  assert.deepEqual(g.corpses.map((c) => c.kind), ['bone', 'bone', 'shield'])
  assert.equal(g.player.tail, 'shield')
  killEnemy(g, dummy(g, 'fire', 0, 3))
  assert.equal(g.player.tail, 'fire')
  killEnemy(g, dummy(g, 'bone', 0, 2.4)) // 滿了，留在地上
  run(g, 30, tap('yank'))
  assert.equal(g.player.tail, 'bone') // 扯著換人照舊：他就是新尾端
})

test('最高一擊記的是同一招合計', () => {
  const g = arena(['bone', 'bone'])
  for (let i = 0; i < 4; i++) dummy(g, 'bone', (i - 1.5) * 1.05, 2.8, { hp: 1e6 })
  const ev = run(g, 60, tap('swing'))
  const total = of(ev, 'hit').filter((h) => h.source === 'sweep').reduce((s, h) => s + h.dmg, 0)
  assert.equal(g.bestHit, total)
})

test('第二波有一面盾護著兩名槍兵的小隊', () => {
  const g = createGame({ mode: 'waves',  seed: 4, wave: 2 })
  let squad = null
  for (let i = 0; i < 6000 && !squad; i++) {
    g.player.hp = 100
    step(g, DOWN)
    const guards = g.enemies.filter((e) => e.guard)
    if (guards.length === 2) squad = guards
    else for (const e of g.enemies.slice()) if (e.kind !== 'shield') killEnemy(g, e)
  }
  assert.ok(squad)
  assert.equal(squad[0].guard, squad[1].guard)
  const s = g.enemies.find((e) => e.id === squad[0].guard)
  g.enemies = [s, ...squad]
  run(g, 100, () => { g.player.hp = 100; return DOWN })
  for (const e of squad) assert.ok(Math.hypot(e.x - g.player.x, e.z - g.player.z) > Math.hypot(s.x - g.player.x, s.z - g.player.z) - 0.2, '槍兵要在盾後')
})

test('瞄鏈縱劈：預警標記 chain；離開就砍空卡斧；尾端盾屍替鏈子擋下', () => {
  const setup = (kinds) => {
    const { g, e } = bossFight(kinds)
    g.player.x = -5
    g.player.z = 3
    g.chain.nodes.forEach((n, i) => { n.x = -5 + nodeDist(i); n.z = 3; n.vx = n.vz = 0 })
    Object.assign(e, { x: -1.5, z: -1.5, a: 0, cd: 0, chainT: 0 })
    return { g, e }
  }
  const stay = setup(['bone', 'spear', 'bone'])
  let ev = run(stay.g, 90, DOWN)
  const w = of(ev, 'warn')[0]
  assert.ok(w.chain && w.move === 'chop')
  assert.equal(of(ev, 'cut').length, 1)
  // 收鏈的兩種辦法：扯、出招把鏈子甩離那條線
  for (const key of ['yank', 'swing']) {
    const move = setup(['bone', 'spear', 'bone'])
    ev = run(move.g, 76, (i) => ({ ax: -1, az: 0, mx: key === 'yank' ? -1 : 0, [key]: i === 54 }))
    assert.equal(of(ev, 'cut').length, 0, key)
    assert.equal(move.e.act, 'stuck', key)
  }
  const guard = setup(['bone', 'bone', 'shield'])
  ev = run(guard.g, 75, DOWN)
  assert.equal(of(ev, 'cut').length, 0)
  assert.equal(of(ev, 'saved').length, 1)
  assert.equal(guard.e.act, 'stuck')
})

test('尾端盾兵：掃到飛來的箭會打回去，打落飛斧讓頭目失衡', () => {
  const g = arena(['bone', 'shield'])
  const s = { id: 9001, kind: 'arrow', x: 0, y: 1, z: g.player.z + 5.2, a: Math.PI, t: 0, dur: 5, speed: 6, dmg: 11 }
  g.shots.push(s)
  assert.equal(of(run(g, 40, tap('swing')), 'deflect').length, 1)
  assert.ok(s.mine)
  assert.equal(g.player.hp, 100)
  const { g: b, e } = bossFight(['bone', 'shield'])
  Object.assign(e, { x: 0, z: b.player.z + 8, a: Math.PI, act: 'attack', actT: 0.8, actDur: 1.7, move: 'axe', cd: 1e9 })
  b.shots.push({ id: 9002, kind: 'axe', owner: e.id, x: 0, y: 1, z: b.player.z + 2, a: 0, dir: Math.PI, t: 0.35, dur: 1.7, sx: 0, sz: b.player.z + 8, dmg: 24 })
  b.player.inv = 1
  const ev = run(b, 40, tap('swing'))
  assert.equal(of(ev, 'deflect')[0].kind, 'axe')
  assert.equal(e.act, 'stuck')
  assert.equal(b.shots.length, 0)
})

test('擲重屍或火祭砸中舉斧的頭目會打斷他', () => {
  const { g, e } = bossFight(['bone', 'fire'])
  Object.assign(e, { x: 0, z: g.player.z + 6, cd: 0, chainT: 1e9 })
  const events = run(g, 60, (i, s) => ({ ...DOWN, hurl: e.act === 'windup' && s.corpses.length === 3 }))
  assert.equal(of(events, 'interrupt').length, 1)
  assert.equal(e.act, 'stuck')
})

test('盾屍從背後擋一次，之後掉盾；正面不擋', () => {
  const g = arena(['shield'])
  g.player.a = 0
  g.player.inv = 0
  hurtPlayer(g, 10, 'archer', g.player.x, g.player.z - 3)
  assert.equal(of(drain(g), 'saved').length, 1)
  assert.equal(g.player.hp, 100)
  assert.equal(g.corpses[1].shield, false)
  g.player.inv = 0
  hurtPlayer(g, 10, 'archer', g.player.x, g.player.z - 3)
  assert.equal(g.player.hp, 90)
  const hurt = of(drain(g), 'hurt')[0]
  assert.deepEqual([hurt.sx, hurt.sz], [g.player.x, g.player.z - 3])
  const f = arena(['shield'])
  f.player.a = 0
  f.player.inv = 0
  hurtPlayer(f, 10, 'archer', f.player.x, f.player.z + 3)
  assert.equal(f.player.hp, 90)
})

test('脹屍沿路滴毒，毒只傷敵人；火祭掃到會點燃', () => {
  const g = arena(['bloat'])
  run(g, 120, { mx: 1, ...DOWN })
  const drops = g.zones.filter((z) => z.kind === 'poison')
  assert.ok(drops.length > 0 && drops.every((z) => !z.foe))
  assert.equal(g.player.hp, 100)
  const e = makeEnemy(g, 'bone', drops.at(-1).x, drops.at(-1).z)
  e.speed = 0
  e.cd = 1e9
  e.hp = e.hpMax = 1e5
  g.enemies.push(e)
  assert.ok(of(run(g, 60), 'hit').some((h) => h.source === 'poison'))
  const f = arena(['fire'])
  const t = dummy(f, 'bone', 0, 3.2, { hp: 1e5 })
  const events = run(f, 80, tap('swing'))
  assert.ok(t.burn > 0)
  assert.ok(of(events, 'hit').some((h) => h.source === 'fire'))
})

test('擲：尾端那具扔出去就沒了，各種屍體效果不同', () => {
  const burst = (kind) => {
    const g = arena(['bone', kind])
    const e = dummy(g, 'bone', 0, 7, { hp: 1e5 })
    const events = run(g, 50, tap('hurl'))
    assert.equal(g.corpses.length, 2, kind)
    assert.equal(of(events, 'hurl')[0].kind, kind)
    assert.equal(of(events, 'burst')[0].kind, kind)
    assert.ok(e.hp < e.hpMax, kind)
    return { g, r: of(events, 'burst')[0].r, e }
  }
  assert.ok(burst('fire').r > burst('bone').r)
  assert.ok(burst('fire').e.burn > 0)
  assert.ok(burst('bloat').g.zones.some((z) => z.kind === 'poison' && z.r > 3))
  for (const k of ['spear', 'shield', 'archer']) burst(k)
})

test('只剩最後一具時，擲出去會自己被拉回來', () => {
  const g = arena()
  run(g, 10, tap('hurl'))
  assert.equal(g.corpses.length, 0)
  run(g, 10, { swing: true, ...DOWN })
  run(g, 90)
  assert.equal(g.corpses.length, 1)
  assert.equal(g.corpses[0].name, '第一個')
})

test('名器：斷頭閘擴大砸地尾端並處決 20% 以下', () => {
  const g = arena([['bone', 'guillotine']])
  const wide = dummy(g, 'bone', 2.2, chainLength(g), { hp: 1e5 })
  const weak = dummy(g, 'bone', 0, 2.6, { hp: 1e5 })
  weak.hp = 1.9e4
  const events = slamNow(g)
  assert.ok(wide.hp < wide.hpMax)
  assert.ok(!g.enemies.includes(weak))
  assert.ok(of(events, 'die').some((d) => d.id === weak.id))
})

test('名器：燃燼長槍掃過留下 2 秒火牆', () => {
  const g = arena([['spear', 'emberspear']])
  run(g, 24, tap('swing'))
  const fire = g.zones.filter((z) => z.kind === 'fire')
  assert.ok(fire.length >= 4, `只有 ${fire.length} 處`)
  assert.ok(fire.every((z) => z.dur === 2 && !z.foe))
  run(g, 130)
  assert.equal(g.zones.length, 0)
})

test('名器：回魂鐮擲出去會飛回來接上鏈', () => {
  const g = arena(['bone', ['bone', 'soulsickle']])
  const id = g.corpses.at(-1).id
  dummy(g, 'bone', 0, 6, { hp: 1e5 })
  run(g, 30, tap('hurl'))
  assert.equal(g.corpses.length, 2)
  const events = run(g, 60)
  assert.equal(g.corpses.at(-1).id, id)
  assert.equal(of(events, 'hook').length, 1)
})

test('菁英：血 4 倍、有名字，死後名器跟著屍體、耐久 3 倍', () => {
  const g = arena()
  const e = spawnEnemy(g, 'spear', { relic: 'emberspear', fromEdge: true })
  assert.equal(e.hpMax, KINDS.spear.hp * 4)
  assert.equal(of(drain(g), 'elite')[0].name, RELICS.emberspear.holder)
  e.x = g.player.x
  e.z = g.player.z + 3
  killEnemy(g, e)
  const c = g.corpses.at(-1)
  assert.equal(c.relic, 'emberspear')
  assert.equal(c.name, RELICS.emberspear.holder)
  assert.equal(c.hpMax, KINDS.spear.wear * 3)
  assert.equal(c.weight, KINDS.spear.weight + 1)
})

test('裝備：倒刺鏈會鉤住活人一起甩約 1.2 秒', () => {
  let caught = 0
  for (let seed = 1; seed <= 20; seed++) {
    const g = arena(['bone'], { gear: ['barbs'], seed })
    const e = dummy(g, 'bone', 0, 2.6, { hp: 1e5 })
    let steps = 0
    run(g, 120, (i) => { if (e.held) steps++; return { ...DOWN, swing: i === 0 } })
    if (steps) { caught++; assert.ok(Math.abs(steps / 60 - 1.2) < 0.1) }
  }
  assert.ok(caught > 3 && caught < 18, `20 次鉤住 ${caught} 次`)
})

test('裝備：燒紅鏈鏈身傷人並點燃', () => {
  const total = (gear) => {
    const g = arena([], { gear })
    const e = dummy(g, 'bone', 0, 1.0, { hp: 1e5 })
    run(g, 24, tap('swing'))
    return { lost: e.hpMax - e.hp, burn: e.burn }
  }
  assert.ok(total(['redhot']).lost > total([]).lost)
  assert.ok(total(['redhot']).burn > 0)
  assert.equal(total([]).burn, 0)
})

test('裝備：長鏈上限加 2、掃得更慢', () => {
  const g = arena([], { gear: ['long'] })
  assert.equal(g.player.cap, 6)
  assert.ok(sweepTiming(g).dur > sweepTiming(arena()).dur)
})

test('裝備：收屍鉤讓新屍體 3 秒內傷害 2 倍', () => {
  const g = arena([], { gear: ['freshhook'] })
  killEnemy(g, dummy(g, 'bone', 0, 3))
  assert.ok(g.corpses[1].fresh > 2.9)
  const hit = (fresh) => {
    const f = arena(['bone'])
    f.corpses[1].fresh = fresh
    dummy(f, 'bone', 0, 3.4, { hp: 1e5 })
    return of(run(f, 40, tap('swing')), 'hit')[0].dmg
  }
  assert.ok(Math.abs(hit(3) / hit(0) - 2) < 0.1)
  run(g, 200)
  assert.equal(g.corpses[1].fresh, 0)
})

test('裝備：回手鉤滿扯中 3 人就立刻冷卻完', () => {
  const go = (gear, n) => {
    const g = arena(['bone', 'bone'], { gear })
    for (let i = 0; i < n; i++) dummy(g, 'bone', 0, -1.4 - i * 1.0, { hp: 1e5 })
    run(g, 30, tap('yank'))
    return g.player.yankCd
  }
  assert.equal(go(['rebound'], 3), 0)
  assert.ok(go(['rebound'], 1) > 0)
  assert.ok(go([], 3) > 0)
})

test('裝備：貪鉤滿了也掛，擠碎最前面那具', () => {
  const g = arena(['archer', 'bone', 'bone'], { gear: ['greedy'] })
  const first = g.corpses[1].id
  killEnemy(g, dummy(g, 'spear', 0, 4))
  assert.equal(g.corpses.length, 4)
  assert.equal(g.corpses.at(-1).kind, 'spear')
  assert.equal(of(drain(g), 'crumble')[0].id, first)
  assert.equal(g.corpses[0].name, '第一個')
})

test('裝備：空棺只掛 1 具、傷害 4 倍、耐久無限，仍可扯著換人', () => {
  const g = arena(['bone', 'bloat'])
  equip(g, 'coffin')
  assert.equal(g.player.cap, 1)
  assert.equal(g.corpses.length, 1)
  assert.equal(g.corpses[0].kind, 'bloat')
  const dmg = (gear) => {
    const f = arena([], { gear })
    dummy(f, 'bone', 0, 2.4, { hp: 1e5 })
    return of(run(f, 40, tap('swing')), 'hit')[0].dmg
  }
  assert.ok(Math.abs(dmg(['coffin']) / dmg([]) - 4) < 0.4)
  g.loose = []
  killEnemy(g, dummy(g, 'fire', 0, 2.4))
  run(g, 30, tap('yank'))
  assert.equal(g.corpses[0].kind, 'fire')
  dummy(g, 'bone', 0, 2.4, { hp: 1e7 }).weight = 1e9
  run(g, 1200, { swing: true, ...DOWN })
  assert.equal(g.corpses.length, 1)
})

test('裝備：雙頭枷前後各砸一次', () => {
  const g = arena(['bone'], { gear: ['twin'] })
  const front = dummy(g, 'bone', 0, 2.6, { hp: 1e5 }), back = dummy(g, 'bone', 0, -2.6, { hp: 1e5 })
  const events = slamNow(g)
  assert.equal(of(events, 'slam').length, 2)
  assert.ok(front.hp < front.hpMax && back.hp < back.hpMax)
})

test('裝備：輕骨枷重量減半、碎得快、碎裂範圍加倍', () => {
  const g = arena(['bone', 'bone'], { gear: ['light'] })
  assert.equal(g.player.weight, 1.5)
  const c = g.corpses[1]
  c.hp = 1.5
  const e = dummy(g, 'bone', 0, 3.2, { hp: 1e5 }), far = dummy(g, 'bone', 0, 6.3, { hp: 1e5 })
  const events = run(g, 40, tap('swing'))
  assert.ok(of(events, 'crumble').some((x) => x.id === c.id) && e.hp < e.hpMax)
  assert.ok(far.hp < far.hpMax, '加倍範圍應該掃到遠處')
})

test('敵人從場邊或地裡出現，離玩家夠遠', () => {
  const g = arena()
  for (let i = 0; i < 200; i++) {
    const e = spawnEnemy(g, 'bone')
    assert.ok(e.act === 'spawn' || e.act === 'rise')
    assert.ok(Math.hypot(e.x - g.player.x, e.z - g.player.z) > 5)
    g.enemies.pop()
  }
})

test('同時最多 3 人出手，敵人彼此不重疊', () => {
  const g = arena()
  for (let i = 0; i < 14; i++) spawnEnemy(g, i % 3 ? 'bone' : 'spear', { fromEdge: true })
  let most = 0, overlap = 0
  for (let i = 0; i < 1500; i++) {
    g.player.hp = 100
    step(g, { mx: Math.sin(i / 80), mz: Math.cos(i / 80), ...DOWN })
    most = Math.max(most, attackers(g))
    for (const a of g.enemies) for (const b of g.enemies) if (a.id < b.id) overlap = Math.max(overlap, a.r + b.r - Math.hypot(a.x - b.x, a.z - b.z))
  }
  assert.equal(most, 3)
  assert.ok(overlap < 0.25, `最深重疊 ${overlap}`)
})

test('每種敵人都會預警再出手，站著不動會受傷', () => {
  for (const kind of ['bone', 'spear', 'shield', 'archer', 'bloat', 'fire']) {
    const g = arena()
    const e = makeEnemy(g, kind, g.player.x + 5, g.player.z)
    g.enemies.push(e)
    const events = run(g, 600, () => { g.player.hp = 100; return DOWN })
    const warn = events.findIndex((x) => x.type === 'warn'), hurt = events.findIndex((x) => x.type === 'hurt')
    assert.ok(warn >= 0 && hurt > warn, kind)
  }
})

function bossFight(kinds = ['bone', 'shield', 'spear']) {
  const g = arena(kinds)
  const e = makeEnemy(g, 'butcher', 0, 0)
  g.enemies.push(e)
  g.boss = e.id
  e.minionT = 1e9
  return { g, e }
}

test('砍鏈人：縱劈砍斷鏈子，2 秒後那些屍體站起來', () => {
  const { g, e } = bossFight()
  Object.assign(g.player, { x: 0, z: 2 })
  // 鏈子橫在頭目前方，玩家在線外
  g.player.x = -5
  g.chain.nodes.forEach((n, i) => { n.x = -5 + nodeDist(i); n.z = 2; n.vx = n.vz = 0 })
  run(g, 1)
  Object.assign(e, { x: -1.6, z: -2, a: 0, act: 'windup', actT: 0.84, actDur: 0.85, move: 'chop', cd: 9, warn: { shape: 'line', x: -1.6, z: -2, a: 0, len: 7.5, w: 1.6 } })
  const before = g.corpses.length
  let events = run(g, 3)
  const cut = of(events, 'cut')[0]
  assert.ok(cut, '沒有砍斷')
  assert.equal(g.corpses.length, before - cut.n)
  assert.ok(g.corpses.length >= 1)
  assert.equal(e.act === 'attack' || e.act === 'stuck', true)
  events = run(g, 15)
  assert.equal(e.act, 'recover') // 砍中就不會卡斧；砍空才會，見「瞄鏈縱劈」
  e.cd = 1e9
  events = run(g, 125)
  assert.equal(of(events, 'rise').length, cut.n)
  assert.ok(of(events, 'rise').every((x) => x.cut))
})

test('砍鏈人：滿扯能拉倒，半血進第二階段並會丟斧', () => {
  const { g, e } = bossFight()
  Object.assign(e, { x: 0, z: g.player.z - 2.8, cd: 1e9, speed: 0 })
  run(g, 1)
  const ev = run(g, 25, tap('yank'))
  assert.ok(of(ev, 'hit').some((h) => h.id === e.id))
  assert.equal(e.act, 'down')
  e.hp = e.hpMax / 2 - 1
  e.cd = 0
  const events = run(g, 400, () => { g.player.hp = 100; return DOWN })
  assert.equal(of(events, 'bossPhase').length, 1)
  assert.ok(of(events, 'shoot').some((s) => s.kind === 'axe'))
})

test('頭目倒下：掛上鏈、二十秒狂甩、死不了，然後勝利', () => {
  const g = createGame({ mode: 'waves',  seed: 5, bossOnly: true })
  run(g, 200, () => { g.player.hp = 100; return DOWN })
  const boss = g.enemies.find((e) => e.kind === 'butcher')
  assert.ok(boss)
  killEnemy(g, boss)
  const events = run(g, 5)
  assert.equal(of(events, 'bossFall').length, 1)
  assert.equal(g.phase, 'victoryLap')
  assert.ok(g.corpses.some((c) => c.kind === 'butcher'))
  const lap = run(g, 60 * 30, (i) => ({ swing: i % 9 < 4, ...DOWN }))
  assert.equal(of(lap, 'win').length, 1)
  assert.equal(g.phase, 'win')
  assert.ok(g.player.hp > 0)
  assert.ok(of(lap, 'die').length > 15, `只殺了 ${of(lap, 'die').length}`)
})

test('第 2、4 波後三選一：三格各一件，選了就換上', () => {
  for (const wave of [2, 4]) {
    const g = createGame({ mode: 'waves',  seed: 9, wave })
    for (let i = 0; i < 9000 && g.phase === 'play'; i++) {
      step(g, DOWN)
      g.player.hp = 100
      for (const e of g.enemies.slice()) killEnemy(g, e)
    }
    assert.equal(g.phase, 'choose')
    assert.equal(g.wave, wave)
    assert.deepEqual(g.offer.map((id) => GEAR[id].slot), ['chain', 'hook', 'shackle'])
    const t = g.t
    step(g, DOWN)
    assert.equal(g.t, t)
    const id = g.offer[1]
    assert.equal(chooseGear(g, 7), false)
    assert.equal(chooseGear(g, 1), true)
    assert.deepEqual(g.player.gear, [id])
    assert.equal(g.phase, 'play')
  }
})

test('死了進入 dead，之後不再受傷也不能動作', () => {
  const g = arena()
  g.player.inv = 0
  hurtPlayer(g, 999, 'bone', 0, 0)
  assert.equal(g.phase, 'dead')
  assert.equal(of(drain(g), 'dead')[0].by, 'bone')
  const events = run(g, 60, { swing: true, yank: true, ...DOWN })
  assert.equal(events.filter((e) => ['sweep', 'yank', 'hurt'].includes(e.type)).length, 0)
})

test('同種子同操作完全重現；不同種子不同', () => {
  const trace = (seed) => {
    const g = createGame({ mode: 'waves',  seed })
    const bot = BOTS.smart()
    const log = []
    for (let i = 0; i < 4000; i++) {
      if (g.phase === 'choose') chooseGear(g, 0)
      step(g, bot(g))
      log.push(...drain(g))
    }
    return JSON.stringify([log, g.player, g.chain.nodes, g.enemies])
  }
  assert.equal(trace(7), trace(7))
  assert.notEqual(trace(7), trace(8))
})

test('長跑：亂按 12 局，沒有 NaN、位置不出界、清單不會爆量', () => {
  const ids = Object.keys(GEAR)
  for (let seed = 1; seed <= 12; seed++) {
    const g = createGame({ mode: 'waves',  seed, gear: [ids[seed % 9]], bossOnly: seed % 4 === 0 })
    let r = seed
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
    let cmd = DOWN
    for (let i = 0; i < 7000; i++) {
      if (g.phase === 'choose') chooseGear(g, seed % 3)
      if (i % 11 === 0) { const a = rnd() * 6.28, b = rnd() * 6.28; cmd = { mx: Math.sin(a), mz: Math.cos(a), ax: Math.sin(b), az: Math.cos(b), swing: rnd() < 0.6, yank: rnd() < 0.3, hurl: rnd() < 0.1 } }
      step(g, cmd)
      if (g.phase === 'play') g.player.hp = 100
      drain(g)
      if (i % 5) continue
      const all = [g.player, ...g.chain.nodes, ...g.corpses, ...g.enemies, ...g.loose, ...g.thrown, ...g.shots, ...g.zones, ...g.warns]
      for (const o of all) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.z) && Number.isFinite(o.y ?? 0) && Number.isFinite(o.a ?? 0), `第 ${i} 步出現壞數字`)
      assert.ok(Number.isFinite(g.player.hp) && g.enemies.every((e) => Number.isFinite(e.hp)))
      assert.ok(Math.abs(g.player.x) < g.arena.hw && Math.abs(g.player.z) < g.arena.hh)
      assert.ok(g.enemies.length < 40 && g.zones.length <= 90 && g.loose.length <= 16)
      assert.equal(new Set(all.filter((o) => o.id).map((o) => o.id)).size, all.filter((o) => o.id).length, 'id 重複')
    }
  }
})

test('會玩的機器人能打完整局', () => {
  const wins = [1, 2, 3, 4, 5].map((seed) => playRun('smart', { seed })).filter((o) => o.win)
  assert.ok(wins.length >= 3, `5 局只贏 ${wins.length}`)
})
