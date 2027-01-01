// 規則測試：node --test test/sim.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, RELICS, COMBOS, SKILLS, KINDS, MOVES } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall, addRain } from '../src/sim/player.js'
import { damage, kill, inWarn, dist } from '../src/sim/core.js'
import { RULES, SHIELD_DASH, CAP } from '../src/sim/data.js'
import { makeBot } from './bot.mjs'

/** 走 n 步並收集事件；cmd 可以是物件（只在第一步按鍵）或 (g,i)=>cmd */
function go(g, n, cmd) {
  const ev = []
  for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz } : cmd); ev.push(...drain(g)) }
  return ev
}
const until = (g, ok, cmd, max = 1200) => { const ev = []; for (let i = 0; i < max && !ok(g); i++) ev.push(...go(g, 1, cmd)); assert.ok(ok(g), `${max} 步內沒等到（phase ${g.phase}）`); return ev }
const of = (ev, type) => ev.filter((e) => e.type === type)
/** 空場：不出怪 */
function room(o) { const g = createGame({ seed: 5, core: 'none', ...o }); g.batchIn = 1e9; g.player.x = g.player.px = 0; g.player.z = g.player.pz = 0; drain(g); return g }
/** 站著不動的靶子；face＝面向角度 */
function dummy(g, kind, x, z, { hp = 9999, face, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; if (face != null) e.a = face; drain(g); return e }
const ready = (g, x, z) => { const t = addThrall(g, x, z); t.act = 'idle'; t.cool = 1e9; return t }
function bossRoom(o) { const g = createGame({ seed: 3, at: 'boss', ...o }); until(g, (q) => q.phase === 'boss'); return g }
function play(kind, seed, opt = {}, tick) {
  const g = createGame({ seed, ...opt }), bot = makeBot(kind, seed), ev = [], phases = []
  for (let i = 0; i < 1200 * 60 && g.phase !== 'win' && g.phase !== 'dead'; i++) { if (phases.at(-1) !== g.phase) phases.push(g.phase); step(g, bot(g)); tick?.(g); ev.push(...drain(g)) }
  phases.push(g.phase); return { g, ev, phases }
}
const LEFT = -Math.PI / 2, UP = Math.PI

test('同種子同輸入，整場一模一樣；不同種子不一樣', () => {
  const sig = (s) => { const { g, ev } = play('mix', s); return JSON.stringify([ev, g.t, g.player, g.kills]) }
  assert.equal(sig(4), sig(4)); assert.notEqual(sig(4), sig(5))
})

test('整局流程：三座墓、三位王，一路打到結算', () => {
  let won = null
  for (let s = 1; s <= 12 && !won; s++) { const r = play('mix', s, { core: 'none' }); if (r.g.phase === 'win') won = r }
  assert.ok(won, '十二場至少要贏一場')
  const { g, ev, phases } = won
  assert.deepEqual(phases, [...Array(5).fill(['wave', 'relic', 'door', 'enter']).flat(), 'bossIntro', 'boss', 'take', 'taking', 'finale', ...Array(2).fill(['door', 'enter', ...Array(3).fill(['wave', 'relic', 'door', 'enter']).flat(), 'bossIntro', 'boss', 'take', 'taking', 'finale']).flat(), 'win'])
  assert.deepEqual(of(ev, 'wave').map((e) => e.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); assert.deepEqual(of(ev, 'clear').map((e) => e.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  const first = ev.slice(0, ev.findIndex((e) => e.type === 'boss')), drops = of(first, 'drop').map((e) => e.relic); assert.ok(drops.length >= 6); assert.equal(new Set(drops).size, drops.length, '掉過的不重複')
  assert.equal(g.player.relics.length, CAP); assert.equal(new Set(g.player.relics).size, CAP); assert.equal(of(ev, 'doors').length, 13); assert.equal(of(first, 'enter').at(-1).room, 'boss'); assert.equal(of(ev, 'enter').at(-1).room, 'boss3')
  const seq = ev.map((e) => e.type).filter((t) => ['boss', 'bossKneel', 'take', 'taken', 'finale', 'win'].includes(t))
  assert.deepEqual(seq, ['boss', 'bossKneel', 'take', 'taken', 'finale', 'boss', 'bossKneel', 'take', 'taken', 'finale', 'boss', 'bossKneel', 'take', 'taken', 'finale', 'win'])
  assert.deepEqual(of(ev, 'bossPhase').map((e) => e.n), [2, 3, 2, 3, 2, 3])
  assert.equal(g.player.cd.name.id, 'toll'); assert.equal(g.player.cd.name2.id, 'edict'); assert.deepEqual(g.player.names, ['toll', 'edict']); assert.deepEqual(g.taken, ['toll', 'edict', 'seize'])
})

test('裝備二選一：走過去站著撿、按 use 撿，另一件消失', () => {
  for (const way of ['walk', 'use']) {
    const g = room(); g.player.hp = 50; g.lootAt = { x: 0, z: 0 }; go(g, 1)
    assert.equal(g.drops.length, 2); const [a, b] = g.drops; g.player.x = a.x; g.player.z = a.z + (way === 'use' ? 1.6 : 0)
    if (way === 'use') { go(g, 60); assert.equal(g.drops.length, 2, '站太遠不會自己撿') }
    const ev = way === 'use' ? go(g, 1, { use: true }) : until(g, (q) => !q.drops.length, undefined, 70)
    assert.deepEqual(of(ev, 'relic').map((e) => e.id), [a.relic]); assert.deepEqual(g.player.relics, [a.relic])
    assert.ok(!g.player.relics.includes(b.relic)); assert.equal(g.drops.length, 0); assert.equal(g.player.hp, 50 + RULES.relicHeal[0])
  }
})

test('撕名：站近一會兒會撕，按 use 立刻撕，離太遠不會', () => {
  for (const way of ['walk', 'use', 'far']) {
    const g = bossRoom(); g.boss.hp = 1; damage(g, g.boss, 5, { source: 'bolt' }); const ev = go(g, 60)
    assert.equal(g.phase, 'take'); assert.equal(of(ev, 'bossKneel').length, 1); assert.equal(g.boss.act, 'kneel')
    assert.equal(damage(g, g.boss, 50, { source: 'dash' }), 0, '跪著不再挨打')
    if (way === 'far') { g.player.x = 10; g.player.z = 8; go(g, 200, { use: true }); assert.equal(g.phase, 'take'); continue }
    g.player.x = g.boss.x; g.player.z = g.boss.z + 2.5
    if (way === 'use') { go(g, 1, { use: true }); assert.equal(g.phase, 'taking') } else until(g, (q) => q.phase === 'taking', undefined, 60)
    const e2 = until(g, (q) => q.phase === 'finale'); assert.equal(of(e2, 'taken')[0].id, 'toll'); assert.equal(g.boss, null); assert.equal(g.player.hp, g.player.hpMax)
  }
})

test('撕名演出中亂按的鍵，不會留到屍潮才放出來', () => {
  const g = bossRoom(); g.boss.hp = 1; damage(g, g.boss, 5, { source: 'bolt' }); go(g, 60)
  g.player.x = g.boss.x; g.player.z = g.boss.z + 2.5; go(g, 1, { use: true }); assert.equal(g.phase, 'taking')
  go(g, 1, { name: true, dash: true, rain: true }); until(g, (q) => q.phase === 'finale')
  assert.equal(of(go(g, 20), 'cast').length, 0)
})

test('屍潮：喪鐘清得掉、不會死人；前兩座清完開門，第三座清完就贏', () => {
  { const q = createGame({ seed: 2, at: 'finale3' }); q.player.hp = 3; const v = until(q, (k) => k.phase === 'win', (k) => ({ tx: k.enemies[0]?.x, tz: k.enemies[0]?.z, name: k.enemies.length > 8, name2: k.enemies.length > 4, bolt: true, dash: true, rain: true }), 60 * 60); assert.equal(of(v, 'dead').length, 0); assert.equal(of(v, 'win').length, 1) }
  const g = createGame({ seed: 2, at: 'finale' }); g.player.hp = 3
  const ev = until(g, (q) => q.phase === 'door', (q) => ({ tx: q.enemies[0]?.x, tz: q.enemies[0]?.z, name: q.enemies.length > 8, bolt: true, dash: true, rain: true }), 60 * 60)
  assert.ok(of(ev, 'die').filter((e) => e.source === 'toll').length >= RULES.finaleN * 0.4)
  assert.equal(of(ev, 'spawn').length, RULES.finaleN); assert.equal(of(ev, 'dead').length + of(ev, 'win').length, 0)
  const g2 = createGame({ seed: 2, at: 'finale' }); go(g2, 60 * 25); assert.equal(g2.phase, 'finale'); assert.ok(g2.player.hp >= 1, '站著不動也只剩一口氣')
})

test('鏈雷：跳三個；距離外不跳；盾正面擋、背面擋不住', () => {
  const g = room(), E = [4, 7, 10, 13].map((x) => dummy(g, 'crawler', x, 0))
  const ev = go(g, 1, { bolt: true, tx: 4, tz: 0 })
  assert.deepEqual(E.map((e) => 9999 - e.hp), [...Array(3).fill(SKILLS.bolt.dmg), 0]); assert.equal(of(ev, 'bolt').length, 1); assert.equal(of(ev, 'bolt')[0].pts.length, 4)
  const h = room(); dummy(h, 'crawler', 4, 0); const far = dummy(h, 'crawler', 10, 0); go(h, 1, { bolt: true, tx: 4, tz: 0 }); assert.equal(far.hp, 9999)
  for (const [face, blocked] of [[LEFT, true], [LEFT + 1.1, true], [LEFT + 1.4, false], [-LEFT, false]]) {
    const q = room(), s = dummy(q, 'shield', 5, 0, { face }), b = dummy(q, 'crawler', 8, 0), v = go(q, 1, { bolt: true, tx: 5, tz: 0 })
    assert.equal(s.hp < 9999, !blocked); assert.equal(of(v, 'block').length, blocked ? 1 : 0); assert.equal(b.hp < 9999, !blocked, '被擋就不再往後跳')
  }
})

test('鏈雷：三發充能，用完要等', () => {
  const g = room(), ev = go(g, 100, () => ({ bolt: true, tx: 5, tz: 0 }))
  assert.equal(of(ev, 'cast').length, 3); go(g, Math.ceil(SKILLS.bolt.cd * 60)); assert.ok(g.player.cd.bolt.n >= 1)
})

test('斬行：衝 6.5 公尺穿過敵人、途中無敵、破盾不扣血、暈住加傷、盾會再舉起', () => {
  const g = room(), s = dummy(g, 'shield', 3, 0, { face: LEFT }), c = dummy(g, 'crawler', 4.6, 0)
  const ev = go(g, 1, { dash: true, tx: 9, tz: 0 }); assert.ok(g.player.inv > 0)
  ev.push(...go(g, 25)); assert.ok(Math.abs(g.player.x - SKILLS.dash.len) < 0.3, `x ${g.player.x}`)
  assert.equal(of(ev, 'shieldBreak').length, 1); assert.equal(s.shieldUp, false); assert.equal(s.hp, 9999); assert.ok(s.stun > 0); assert.equal(c.hp, 9999 - SKILLS.dash.dmg)
  assert.equal(of(ev, 'dashStart').length, 1); assert.equal(of(ev, 'dashEnd')[0].back, false)
  g.player.x = 0; s.a = LEFT; const v = go(g, 1, { bolt: true, tx: s.x, tz: s.z }); assert.equal(of(v, 'hit').find((e) => e.id === s.id).crit, true); assert.equal(s.hp, 9999 - Math.round(SKILLS.bolt.dmg * 1.5))
  go(g, 170); assert.equal(s.shieldUp, true)
})

test('斬行打盾屍只有三成傷害，換別招才收得掉', () => {
  const g = room(), s = dummy(g, 'shield', 3, 0); s.shieldUp = false; s.downT = 9
  go(g, 20, { dash: true, tx: 9, tz: 0 }); assert.equal(s.hp, 9999 - Math.round(SKILLS.dash.dmg * SHIELD_DASH))
  g.player.x = 0; g.player.z = 0; go(g, 1, { bolt: true, tx: 3, tz: 0 }); assert.equal(s.hp, 9999 - Math.round(SKILLS.dash.dmg * SHIELD_DASH) - SKILLS.bolt.dmg)
})

test('斬行：殺人退冷卻，有上限', () => {
  const left = (n) => { const g = room(); for (let i = 0; i < n; i++) dummy(g, 'crawler', 2 + i * 0.8, 0, { hp: 1 }); go(g, 30, { dash: true, tx: 9, tz: 0 }); return g.player.cd.dash.t }
  const a = left(0); assert.ok(Math.abs(a - left(1) - SKILLS.dash.refund) < 0.1); assert.ok(Math.abs(a - left(5) - SKILLS.dash.refundMax) < 0.15)
})

test('火雨：延遲半秒、燒四秒、無視盾、不超過射程', () => {
  const g = room(), s = dummy(g, 'shield', 6, 0, { face: LEFT }), ev = go(g, 25, { rain: true, tx: 6, tz: 0 })
  assert.equal(of(ev, 'rainStart').length, 1); assert.equal(s.hp, 9999, '半秒內還沒落火')
  const v = go(g, 40); assert.ok(of(v, 'hit').some((e) => e.source === 'rain')); assert.equal(of(v, 'block').length, 0); assert.ok(s.shieldUp)
  go(g, 190); assert.equal(g.rains.length, 0)
  const h = room(); go(h, 1, { rain: true, tx: 99, tz: 0 }); assert.ok(h.rains[0].x <= SKILLS.rain.range + 0.01)
})

test('起屍：兩具；旁邊有屍體就多，最多四具，用過的屍體不再算', () => {
  for (const [corpses, want] of [[0, 2], [1, 3], [5, 4]]) {
    const g = room(); for (let i = 0; i < corpses; i++) kill(g, dummy(g, 'crawler', 5 + i * 0.4, 0), 0, 1, 1, 'x')
    g.enemies = []; const ev = go(g, 1, { raise: true, tx: 5, tz: 0 }); assert.equal(of(ev, 'raise')[0].n, want); assert.equal(g.thralls.length, want)
    if (corpses === 1) { g.player.cd.raise.t = 0; go(g, 30); assert.equal(of(go(g, 1, { raise: true, tx: 5, tz: 0 }), 'raise')[0].n, 2) }
  }
})

test('起屍：敵人去打亡僕，不打主角；亡僕會咬人、會死', () => {
  const hurt = (raise) => { const g = room(); g.player.z = 6; for (let i = 0; i < 3; i++) { const e = spawn(g, 'ghoul', i - 1, -3); e.hp = 9999 } return go(g, 200, { raise, tx: 0, tz: 0 }) }
  const a = hurt(false), b = hurt(true)
  assert.ok(of(a, 'hurt').length > of(b, 'hurt').length, '有亡僕時主角少挨打'); assert.ok(of(b, 'hit').some((e) => e.source === 'thrall')); assert.ok(of(b, 'thrallDie').length > 0)
  const g = room(); const t = addThrall(g, 0, 0); go(g, SKILLS.raise.life * 60 + 5); assert.ok(!g.thralls.includes(t), '時間到會倒')
})

test('喪鐘：響三圈、一圈比一圈大、震碎所有盾；沒名字放不出來', () => {
  const g = room({ names: ['toll'] }), S = [[2, 0], [-4, 0], [0, 6]].map(([x, z]) => dummy(g, 'shield', x, z)), far = dummy(g, 'crawler', 9, 0)
  const ev = go(g, 110, { name: true }); assert.deepEqual(of(ev, 'toll').map((e) => e.n), [1, 2, 3])
  assert.equal(of(ev, 'shieldBreak').length, 3); assert.equal(far.hp, 9999)
  const n = S.map((e) => of(ev, 'hit').filter((h) => h.id === e.id && h.source === 'toll').length); assert.deepEqual(n, [3, 2, 1]); assert.equal(of(ev, 'tollDrop')[0].hostile, false)
  { // 頓格只有敲下去的三下：音波掃到多少人、破幾面盾都不再另外停
    const q = room({ names: ['toll'] }); for (let i = 0; i < 8; i++) dummy(q, i % 2 ? 'shield' : 'ghoul', Math.sin(i) * 2, Math.cos(i) * 2)
    let stops = 0, was = 0; const all = go(q, 110, (_, i) => { if (q.freeze > was) stops++; was = q.freeze; return i ? {} : { name: true } })
    assert.equal(stops, 3); assert.ok(of(all, 'multi').length && of(all, 'shieldBreak').length)
  }
  const h = room(), v = go(h, 60, { name: true }); assert.equal(of(v, 'toll').length, 0); assert.equal(of(v, 'noCd')[0].skill, 'name')
})

test('六件裝備：各自改了招式的形狀', () => {
  { // 岔舌戒：一變二，二變四
    const f = (relics) => { const g = room({ relics }), E = [[4, 0], [6, 2], [6, -2], [9, 3], [9, 1.2], [9, -1.2], [9, -3]].map(([x, z]) => dummy(g, 'crawler', x, z)); const ev = go(g, 1, { bolt: true, tx: 4, tz: 0 }); return [E.filter((e) => e.hp < 9999).length, of(ev, 'bolt').length] }
    assert.deepEqual(f([]), [3, 1]); assert.deepEqual(f(['fork']), [7, 7])
  }
  { // 火袍：火雨跟人、燒更久
    const g = room({ relics: ['cloak'] }); go(g, 1, { rain: true, tx: 9, tz: 0 }); go(g, 60, { mx: 1 }); const r = g.rains[0]
    assert.ok(g.player.x > 3); assert.ok(dist(r, g.player) < 0.2); assert.ok(r.follow && r.dur > SKILLS.rain.dur)
  }
  { // 長靴：火牆四秒
    const g = room({ relics: ['boots'] }), e = dummy(g, 'crawler', 3, 1.05); go(g, 20, { dash: true, tx: 9, tz: 0 }); const w = g.walls[0]
    assert.ok(Math.abs(w.x2 - w.x1 - 6.5) < 0.2); const hp = e.hp; const v = go(g, 60); assert.ok(e.hp < hp); assert.ok(of(v, 'hit').some((h) => h.source === 'wall')); go(g, 180); assert.equal(g.walls.length, 0)
    const h = room(); go(h, 20, { dash: true, tx: 9, tz: 0 }); assert.equal(h.walls.length, 0)
  }
  { // 引雷釘：打亡僕放一圈雷，亡僕不受傷
    const f = (relics) => { const g = room({ relics }), t = ready(g, 5, 0), e = dummy(g, 'shield', 5, 2, { face: 0 }), ev = go(g, 1, { bolt: true, tx: 5, tz: 0 }); return { t, rod: of(ev, 'hit').filter((h) => h.source === 'rod').length, e } }
    const a = f(['rod']); assert.equal(a.rod, 1); assert.equal(a.t.hp, SKILLS.raise.hp); assert.equal(f([]).rod, 0)
  }
  { // 回身斬柄：1.2 秒內再按，斬回起點；過期不行；沒裝備不行
    const g = room({ relics: ['hilt'] }), e = dummy(g, 'crawler', 3, 0); go(g, 30, { dash: true, tx: 9, tz: 0 }); assert.ok(g.player.cd.dash.again > 0 && g.player.cd.dash.t > 0)
    const v = go(g, 30, { dash: true, tx: 14, tz: 5 }); assert.equal(of(v, 'dashEnd')[0].back, true); assert.ok(dist(g.player, { x: 0, z: 0 }) < 0.4); assert.equal(e.hp, 9999 - SKILLS.dash.dmg - SKILLS.dash.backDmg)
    const late = room({ relics: ['hilt'] }); go(late, 90, { dash: true, tx: 9, tz: 0 }); assert.equal(of(go(late, 5, { dash: true }), 'cast').length, 0)
    const none = room(); go(none, 30, { dash: true, tx: 9, tz: 0 }); assert.equal(of(go(none, 5, { dash: true }), 'cast').length, 0)
  }
  { // 面具：打倒或到期都會炸
    for (const way of ['hp', 'time']) { const g = room({ relics: ['mask'] }), t = ready(g, 5, 0), e = dummy(g, 'crawler', 7, 0); if (way === 'hp') t.hp = 0; else t.t = t.dur; const ev = go(g, 2); assert.equal(of(ev, 'blast').length, 1); assert.ok(of(ev, 'hit').some((h) => h.id === e.id && h.source === 'blast')) }
    const g = room(), t = ready(g, 5, 0); t.hp = 0; assert.equal(of(go(g, 2), 'blast').length, 0)
  }
})

const src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s).length
const COMBO_CASE = {
  'boots+fork': (relics) => { const g = room({ relics }); go(g, 30, { dash: true, tx: 9, tz: 0 }); const e = dummy(g, 'crawler', 1, 1.8); g.player.x = 3; g.player.z = 4; const ev = go(g, 1, { bolt: true, tx: 3, tz: -9 }); return of(ev, 'bolt').some((b) => b.source === 'wall') && g.walls[0]?.charged > 0 && e.hp < 9999 },
  'boots+hilt': (relics) => { const g = room({ relics }); go(g, 30, { dash: true, tx: 9, tz: 0 }); const e = dummy(g, 'crawler', 3, 1.45); g.player.z = 3; const ev = go(g, 30, { dash: true }); const o = of(ev, 'inferno'); return o.length === 1 && o[0].pts.length >= 3 && src(ev, 'inferno') === 1 && e.burn > 0 },
  'cloak+boots': (relics) => { const g = room({ relics }); go(g, 30, { rain: true }); const e = dummy(g, 'crawler', 8.8, 0), ev = go(g, 20, { dash: true, tx: 9, tz: 0 }); return of(ev, 'fireball').length === 1 && Math.abs(of(ev, 'fireball')[0].x - 6.5) < 0.2 && src(ev, 'fireball') === 1 && e.hp < 9999 },
  'fork+rod': (relics) => { const g = room({ relics }); ready(g, 3, -2); ready(g, 3, 2); dummy(g, 'crawler', 3, 0.2); const ev = go(g, 40); return g.web.length === 1 && src(ev, 'web') >= 1 },
  'cloak+mask': (relics) => { const g = room({ relics }), t = ready(g, 5, 0); t.hp = 0; const ev = go(g, 2); return of(ev, 'blast').length === 1 && g.rains.length === 1 && g.rains[0].small && dist(g.rains[0], t) < 0.1 },
  'hilt+rod': (relics) => { const g = room({ relics }), t = ready(g, 3, 0), e = dummy(g, 'crawler', 8, 0), ev = go(g, 20, { dash: true, tx: 9, tz: 0 }); return of(ev, 'dashStart').some((d) => d.thrall === t.id) && t.x > 7 && src(ev, 'dash') >= 1 && e.hp < 9999 },
  'mask+rod': (relics) => { const g = room({ relics }), t = ready(g, 5, 0); t.t = 3; const ev = go(g, 1, { bolt: true, tx: 5, tz: 0 }); return of(ev, 'blast').length === 1 && g.thralls.length === 1 && g.thralls[0].id !== t.id && g.thralls[0].t >= 3 },
  'cloak+rod': (relics) => { const g = room({ relics }); dummy(g, 'crawler', 1.5, 0); const ev = go(g, 150, { rain: true }); return of(ev, 'bolt').filter((b) => b.source === 'rain').length >= 3 && src(ev, 'storm') >= 3 },
}
for (const c of Object.values(COMBOS).filter((q) => COMBO_CASE[q.id])) test(`共鳴 ${c.id} ${c.name}：兩件都有才觸發`, () => {
  assert.equal(COMBO_CASE[c.id](c.parts), true); for (const r of c.parts) assert.ok(!COMBO_CASE[c.id]([r]), `只有 ${r} 不該觸發`)
})
test('共鳴：撿到第二件時送出 combo，順序不拘', () => {
  for (const c of Object.values(COMBOS)) for (const [a, b] of [c.parts, [...c.parts].reverse()]) {
    const g = room({ relics: [a] }); g.drops.push({ id: 900, relic: b, x: 0, z: 0, t: 0, near: 0 }); const ev = go(g, 1, { use: true })
    assert.deepEqual(of(ev, 'combo').map((e) => e.id), [c.id]); assert.deepEqual(g.player.combos, [c.id])
  }
})

/** 讓王立刻用指定的招，人在他前方 d 公尺 */
function faceMove(move, d, phase = 1) { const g = bossRoom(), b = g.boss; b.phase = phase; b.x = 0; b.z = -4; b.a = 0; b.q = [move]; b.gap = 0; g.player.x = 0; g.player.z = -4 + d; g.player.inv = 0; drain(g); return g }
/** 看得懂預警的人：往沒有圈的方向走，音波到面前就穿過去 */
function dodge(g) {
  const p = g.player, c = { mx: 0, mz: 0, tx: g.boss.x, tz: g.boss.z }, danger = (x, z) => g.warns.reduce((s, w) => s + (inWarn(w, x, z, 0.5) ? 1 / (0.1 + w.dur - w.t) : 0), 0)
  let best = danger(p.x, p.z)
  if (best) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, x = p.x + Math.sin(a) * 3, z = p.z + Math.cos(a) * 3, s = danger(x, z) + danger(p.x + Math.sin(a), p.z + Math.cos(a)) * 0.2 + (Math.abs(x) > 14 || Math.abs(z) > 10 ? 9 : 0); if (s < best - 1e-6) { best = s; c.mx = Math.sin(a); c.mz = Math.cos(a) } }
  if (g.warns.some((w) => w.dur - w.t < 0.15 && inWarn(w, p.x, p.z, 0.3)) && p.inv <= 0) c.roll = true
  for (const r of g.rings) { const gap = dist(p, r) - r.r; if (gap > 0 && gap < 1 && p.inv <= 0) { if (p.cd.roll.n) { c.roll = true; c.mx = (r.x - p.x) / dist(p, r); c.mz = (r.z - p.z) / dist(p, r) } else c.dash = true } }
  if (g.boss.dome > 0.5) c.dash = true
  return c
}
const HIT = { slam: 3, sweep: 4, rings: 5, bells: 6, dome: 4 }
for (const m of Object.keys(HIT)) test(`頭目 ${MOVES[m].name}：站著會中，看預警躲得掉`, () => {
  for (const ph of [1, 3]) {
    const n = m === 'dome' ? 300 : m === 'rings' ? 200 : 180, only = (g, f) => { if (g.boss.last && g.boss.act !== 'windup' && g.boss.act !== 'attack') g.boss.gap = 9; return f ? f(g) : {} } // 只看這一招
    const a = faceMove(m, HIT[m], ph), av = go(a, n, (g) => only(g)); assert.equal(of(av, 'bossMove')[0].move, m); assert.ok(of(av, 'warn').some((w) => w.move === m)); assert.ok(of(av, 'hurt').length >= 1, `第 ${ph} 段站著沒被打到`)
    const b = faceMove(m, HIT[m], ph), bv = go(b, n, (g) => only(g, dodge)); assert.deepEqual(of(bv, 'hurt'), [], `第 ${ph} 段躲不掉`)
  }
})
test('頭目 叩墓：叫出爬屍，站著會被咬，跑得掉', () => {
  const a = faceMove('knock', 4), av = go(a, 240, (g) => { if (g.boss.last) g.boss.gap = 9; return {} }); assert.ok(of(av, 'spawn').filter((e) => e.kind === 'crawler').length >= 4); assert.ok(of(av, 'land').some((e) => e.move === 'knock')); assert.ok(of(av, 'hurt').length)
  const b = faceMove('knock', 8), bv = go(b, 240, (g, i) => { if (g.boss.last) g.boss.gap = 9; const p = g.player, q = Math.atan2(p.x, p.z) + 0.6 + (Math.hypot(p.x, p.z) > 8 ? 1.3 : 0); return { mx: Math.sin(q + 0.6), mz: Math.cos(q + 0.6) } }); assert.deepEqual(of(bv, 'hurt'), [])
})

test('鐘罩：其他招打不破；斬行或喪鐘打破就大暈；沒破就全場重傷', () => {
  const setup = (o) => { const g = faceMove('dome', 4); if (o) { g.player.cd.name.id = 'toll' } go(g, 40); assert.equal(g.boss.move, 'dome'); assert.equal(g.boss.dome, 1); return g }
  { const g = setup(), hp = g.boss.hp, ev = go(g, 60, { bolt: true, rain: true, tx: g.boss.x, tz: g.boss.z }); assert.equal(g.boss.hp, hp); assert.ok(of(ev, 'block').length); assert.ok(g.boss.dome > 0) }
  for (const key of ['dash', 'name']) { const g = setup(key === 'name'), ev = go(g, 60, { [key]: true, tx: g.boss.x, tz: g.boss.z }); assert.equal(of(ev, 'domeBreak').length, 1, key); assert.equal(g.boss.dome, 0); assert.equal(g.boss.act, 'stun'); assert.ok(g.boss.stun > 2); const e2 = go(g, 120); assert.equal(of(e2, 'domeBurst').length, 0) }
  { const g = setup(); g.player.x = 14; g.player.z = 10; addThrall(g, 12, 9); g.boss.gap = 9; const ev = go(g, 230, () => ({ roll: true })); assert.equal(of(ev, 'domeBurst').length, 1); assert.equal(of(ev, 'hurt')[0].dmg, MOVES.dome.dmg, '躲到角落、翻滾也沒用'); assert.equal(g.thralls.length, 0) }
})

test('死亡：血歸零就停在 dead，不再受控、不再挨打', () => {
  const g = createGame({ seed: 1 }), ev = until(g, (q) => q.phase === 'dead', undefined, 60 * 60), d = of(ev, 'dead'); assert.equal(d.length, 1); assert.ok(KINDS[d[0].by])
  assert.equal(g.player.act, 'dead'); assert.equal(g.player.hp, 0); const { x, z } = g.player
  const v = go(g, 200, () => ({ mx: 1, dash: true, bolt: true, roll: true })); assert.deepEqual([g.player.x, g.player.z], [x, z]); assert.equal(of(v, 'hurt').length + of(v, 'cast').length, 0); assert.equal(g.phase, 'dead')
})

test('輸入緩衝：冷卻差一點點先按也會出招；差太多就提示沒冷卻', () => {
  const f = (left) => { const g = room(); g.player.cd.dash.t = left; return go(g, 40, { dash: true, tx: 9, tz: 0 }) }
  const a = f(0.12); assert.equal(of(a, 'cast').length, 1); assert.equal(of(a, 'noCd').length, 0)
  const b = f(0.5); assert.equal(of(b, 'cast').length, 0); assert.equal(of(b, 'noCd').length, 1)
  const g = room(); g.freeze = 0.1; assert.equal(of(go(g, 20, { roll: true, mx: 1 }), 'roll').length, 1, '停頓時按的鍵不會漏')
  const h = room(); go(h, 5, { dash: true, tx: 9, tz: 0 }); assert.equal(of(go(h, 25, { rain: true }), 'cast').filter((e) => e.skill === 'rain').length, 1, '衝刺途中按火雨，落地就放')
})

test('翻滾：無敵、四公尺、兩次', () => {
  const g = room(); go(g, 1, { roll: true, mx: 1 }); assert.ok(g.player.inv > 0); go(g, 17); assert.ok(Math.abs(g.player.x - RULES.rollLen) < 0.4, `x ${g.player.x}`)
  go(g, 1, { roll: true }); go(g, 20); assert.equal(g.player.cd.roll.n, 0); assert.equal(of(go(g, 3, { roll: true }), 'roll').length, 0)
})

test('屍體過了時間就離開，前面有更久的也不會卡住', () => {
  const g = room(); g.corpses.push({ id: 1, kind: 'bellking', x: 0, z: 0, t: 0, dur: 9 }, { id: 2, kind: 'crawler', x: 0, z: 0, t: 0, dur: 6 }); go(g, 6 * 60 + 5); assert.deepEqual(g.corpses.map((c) => c.id), [1])
})

const FIELDS = {
  enemies: 'id kind x z px pz y a hp hpMax act actT actDur move stun burn flash shieldUp elite name scale', thralls: 'id x z px pz a act actT actDur t dur', corpses: 'id kind x z a t dur power dx dz', rains: 'id x z r t dur follow small',
  walls: 'id x1 z1 x2 z2 t dur charged', rings: 'id x z r rMax w hostile', bells: 'id x z t dur hostile big', shots: 'id x z px pz y vx vz', warns: 'id shape x z a r arc len w t dur', drops: 'id relic x z t near', web: 'x1 z1 x2 z2', doors: 'id x z room elite near',
}
const EVENTS = {
  cast: 'skill', noCd: 'skill', bolt: 'pts source', dashStart: '', dashEnd: 'x0 z0 back', rainStart: 'id', fireball: 'r', inferno: 'pts', raise: 'n', thrallDie: '', blast: 'r', tollDrop: 'hostile', toll: 'n hostile',
  hit: 'id kind dmg source crit', multi: 'n source', block: 'id', shieldBreak: 'id', die: 'id kind elite dx dz power source', spawn: 'id kind', hurt: 'dmg hp', roll: '', shoot: '', warn: 'move', land: 'move r',
  wave: 'n max', clear: 'n', drop: 'relic', relic: 'id', combo: 'id', boss: '', bossMove: 'move', bossPhase: 'n', domeBreak: '', domeBurst: '', bossKneel: '', take: 'id', taken: 'id', finale: '', win: '', dead: 'by',
  room: 'room', doors: '', enter: 'room', clear: 'n', bellHit: 'id', coffinHit: 'id', coffinBreak: 'id', lampHit: 'hp', lampOut: '', fall: 'id kind', heal: 'n',
}
/** 新裝備的事件與物件在 gear.test.mjs 驗、第二批裝備在 gear2.test.mjs、第三批與大家都有的應對在 gear3.test.mjs、菁英的名在 torn.test.mjs、立碑在 stele.test.mjs、第二座墓的在 tomb2、tomb3.test.mjs 驗，這裡只要求出現時不算錯 */
const GEAR_EVENTS = new Set('plateDrop plateReady tearAsk torn dropTorn volleyShot volleyBoom brandMark brandBoom pounceStart pounceLand houndLeap houndBite bulwarkStart bulwarkPush bulwarkBash bulwarkBlock phalanx phalanxMarch vigilBlock swapAsk dropRelic unpair salvage freeze shatter orb beam echoDash hook wave2 implode giantSlam leash decoy decoyEnd tomb water shock shelfFall split inkBurn link linkCut copied copyBreak mine scrolls tide erase unseal glyph glyphBoom edictEnd loopBoom bellAgain pallBreak nail moon coal bindHurt mirrorCast veilBlock tileCrack tileDown tileRise fallHurt crackStone stone steal stealBack seized takeBack held shades shadeBreak blank seizeCast bladeFly bladeHit shotBurst scrollBurn tideDry wardUp wardBreak shellBreak sigil sigilBoom hungerGrow chant flash mawPull bladeBack steleRise steleBlock steleFall steleSlam steleEnd'.split(' '))
test('契約：g 的欄位、每一種物件與事件都真的出現而且欄位齊全', () => {
  const seenO = new Set(), seenE = new Set(), ACTS = new Set(['idle', 'run', 'bolt', 'dash', 'rain', 'raise', 'name', 'roll', 'hurt', 'take', 'dead']), EACT = new Set(['spawn', 'walk', 'idle', 'windup', 'attack', 'recover', 'hurt', 'stun', 'kneel', 'steal'])
  const G = 't freeze phase phaseT phaseDur wave waveMax kills combo comboT arena player boss'.split(' '), P = 'x z px pz a hp hpMax act actT actDur inv tx tz vx vz relics combos cd'.split(' ')
  const watch = (g, ev) => {
    for (const k of G) assert.notEqual(g[k], undefined, k); for (const k of P) assert.notEqual(g.player[k], undefined, `player.${k}`)
    assert.ok(ACTS.has(g.player.act), g.player.act)
    for (const k in FIELDS) for (const o of g[k]) { if (seenO.has(k) && k !== 'enemies') continue; seenO.add(k); for (const f of FIELDS[k].split(' ')) assert.notEqual(o[f], undefined, `${k}.${f}`); if (k === 'enemies') { assert.ok(EACT.has(o.act), o.act); assert.ok(Number.isFinite(o.x + o.z + o.a + o.hp)) } }
    for (const e of ev) { if (GEAR_EVENTS.has(e.type)) continue; assert.ok(e.type in EVENTS, `契約沒有的事件 ${e.type}`); seenE.add(e.type); for (const f of ['x', 'z', ...EVENTS[e.type].split(' ')]) if (f) assert.notEqual(e[f], undefined, `${e.type}.${f}`) }
  }
  const drive = (o, bot, max = 1200 * 60) => { const g = createGame({ core: 'none', ...o }); for (let i = 0; i < max && g.phase !== 'win' && g.phase !== 'dead'; i++) { step(g, bot(g)); watch(g, drain(g)) } return g }
  const g = createGame({}); for (const k of ['bolt', 'roll']) for (const f of ['n', 'max', 't', 'dur']) assert.ok(f in g.player.cd[k])
  for (const k of ['dash', 'rain', 'raise', 'name']) for (const f of ['t', 'dur']) assert.ok(f in g.player.cd[k]); assert.ok('again' in g.player.cd.dash); assert.equal(g.player.cd.name.id, null)
  assert.deepEqual([g.arena.hw, g.arena.hh], [15, 11])
  for (const [k, s, r] of [['mix', 1, []], ['fire', 2, ['cloak', 'boots', 'hilt']], ['thrall', 3, ['mask', 'rod', 'fork']], ['mash', 4, []]]) drive({ seed: s, relics: r }, makeBot(k, s))
  drive({ seed: 1, at: 'boss' }, () => ({})); { const h = faceMove('dome', 9); h.player.hp = 100; for (let i = 0; i < 300; i++) { h.boss.gap = 9; step(h, {}); watch(h, drain(h)) } }
  for (let s = 1; s <= 12 && !seenE.has('win'); s++) drive({ seed: s }, makeBot('mix', s))
  for (const id of ['pit', 'bells', 'hold', 'crypt']) drive({ seed: 6, at: 2, room: id }, makeBot('mix', 6), 60 * 60); drive({ seed: 6, at: 2, room: 'hold' }, () => ({}), 40 * 60)
  { const h = createGame({ seed: 1, core: 'none' }); h.reward = 'heal'; h.player.hp = 20; h.batch = 99; h.batchIn = 0; h.queue = []; for (let i = 0; i < 5; i++) { step(h, {}); watch(h, drain(h)) } }
  { const h = createGame({ seed: 6, at: 2, room: 'hold' }); h.arena.props[0].hp = 5; for (let i = 0; i < 900 && !seenE.has('lampOut'); i++) { h.player.x = 13; h.player.z = 9; h.player.inv = 1; step(h, {}); watch(h, drain(h)) } }
  assert.deepEqual(Object.keys(EVENTS).filter((e) => !seenE.has(e)), [], '沒送出過的事件'); assert.deepEqual(Object.keys(FIELDS).filter((e) => !seenO.has(e)), [], '沒出現過的物件')
  for (const T of [RELICS, COMBOS, SKILLS, KINDS, MOVES]) for (const o of Object.values(T)) assert.ok(o.name && o.desc)
})
