// 第二批裝備 8 件與共鳴 8 種：node --test test/gear2.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, RELICS, COMBOS, SKILLS } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall } from '../src/sim/player.js'
import { damage, dist, hurtPlayer } from '../src/sim/core.js'
import { pickLoot, skillOf } from '../src/sim/rooms.js'
import { GEAR2 } from '../src/sim/gear2.js'
import { normalize } from '../src/save.js'
import { makeBot } from './bot.mjs'

const NEW = ['tongue', 'pall', 'loop', 'margin', 'nail', 'moon', 'coal', 'bind'], NAMES = ['toll', 'edict']
const go = (g, n, cmd) => { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz } : cmd); ev.push(...drain(g)) } return ev }
const of = (ev, t) => ev.filter((e) => e.type === t), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s)
const put = (g, x, z) => { const p = g.player; p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = 0 }
function room(relics = []) { const g = createGame({ seed: 5, relics, names: NAMES }); g.batchIn = 1e9; step(g, {}); g.arena.pillars = []; put(g, 0, 0); g.queue = []; drain(g); return g }
const hold = (e) => { e.act = 'spawn'; e.actT = 0; e.actDur = 1e9 }
/** 站著不動的靶子 */
function dummy(g, kind, x, z, { hp = 9999, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; hold(e); drain(g); return e }
const zap = (x, z = 0) => ({ bolt: true, tx: x, tz: z }), DASH = { dash: true, tx: 9, tz: 0 }
const thrall = (g, x, z) => { const t = addThrall(g, x, z); t.act = 'idle'; t.cool = 1e9; return t }
/** 落款走方形一圈：邊長 L，回到起點就按 */
function lap(g, L = 5, back = true) {
  const ev = go(g, 1, { name2: true }), n = Math.round((L / 6) * 60)
  for (const [mx, mz] of [[1, 0], [0, 1], [-1, 0], [0, -1]].slice(0, back ? 4 : 2)) ev.push(...go(g, n, () => ({ mx, mz })))
  ev.push(...go(g, 1, { name2: true }), ...go(g, 20)); return ev
}

test('資料：新的 8 件都在，名字與部位不重複', () => {
  for (const r of NEW) assert.ok(RELICS[r]?.name && RELICS[r].slot && SKILLS[RELICS[r].skill], r)
  for (const k of ['name', 'slot']) assert.equal(new Set(Object.values(RELICS).map((r) => r[k])).size, Object.keys(RELICS).length, k)
  assert.equal(new Set(Object.values(COMBOS).map((c) => c.name)).size, Object.keys(COMBOS).length)
})
test('掉落：沒有那個名就不掉改名字的裝備；門的獎賞抽得到新的四件；舊存檔照讀', () => {
  const seen = (names, k, tomb = 2) => { const s = new Set(); for (let seed = 1; seed < 200; seed++) { const g = createGame({ seed, names }); g.tomb = tomb; for (const r of pickLoot(g, k)) s.add(r) } return s }
  const a = seen([], 'any'), b = seen(['toll'], 'any'), c = seen(NAMES, 'any')
  for (const r of ['tongue', 'pall']) assert.deepEqual([a.has(r), b.has(r), c.has(r)], [false, true, true], r)
  for (const r of ['loop', 'margin']) assert.deepEqual([a.has(r), b.has(r), c.has(r)], [false, false, true], r)
  for (const r of ['nail', 'moon', 'coal', 'bind']) assert.ok(seen([], skillOf(r)).has(r), r)
  for (const r of seen(NAMES, 'any', 1)) assert.ok(!RELICS[r].tomb, `${r} 只在浸書墓以後掉`)
  const old = normalize({ v: 1, names: ['toll'], seen: { relics: { fork: 2 }, combos: {} }, last: ['fork', 'rod'] }); assert.equal(old.seen.relics.fork, 2); createGame({ seed: 1, names: old.names, last: old.last.flat() })
})

test('鐘舌：鐘留在原地，招打到就再響一圈，最多三次；沒打到不響、六秒後消失', () => {
  const g = room(['tongue']); go(g, 1, { name: true }); go(g, 100); assert.equal(g.bells.length, 1); put(g, -5, 0); const e = dummy(g, 'ghoul', 0, 4)
  let ev = go(g, 40, zap(0)); assert.equal(of(ev, 'bellAgain').length, 1); assert.equal(9999 - e.hp, SKILLS.toll.dmg); assert.equal(g.bells.length, 1)
  ev = go(g, 60, DASH); assert.equal(of(ev, 'bellAgain').length, 1, '斬過去也會響')
  put(g, -5, 0); ev = go(g, 60, zap(0)); assert.equal(of(ev, 'bellAgain').length, 1); assert.equal(g.bells.length, 0, '三次用完就收')
  const h = room(['tongue']); go(h, 1, { name: true }); ev = go(h, 60 * 8); assert.equal(of(ev, 'bellAgain').length, 0); assert.equal(h.bells.length, 0)
  const n = room(); go(n, 1, { name: true }); go(n, 130); assert.equal(n.bells.length, 0)
})
test('蒙喪布：敲鐘後罩四秒，擋下一次傷害並震開四公尺內的敵人', () => {
  const g = room(['pall']); go(g, 1, { name: true }); go(g, 75); assert.ok(g.player.pall > 2.5 && g.player.pall < 3.5); g.player.inv = 0; g.rings = []; const a = dummy(g, 'ghoul', 2, 0), b = dummy(g, 'ghoul', 0, 9)
  assert.equal(hurtPlayer(g, 30, 'x', 1, 0), false); const ev = [...drain(g), ...go(g, 30)]; assert.equal(g.player.hp, 100); assert.equal(of(ev, 'pallBreak')[0].r, 4); assert.ok(a.x > 3.2, `${a.x}`); assert.ok(Math.abs(b.z - 9) < 0.1); assert.equal(g.player.pall, 0)
  g.player.inv = 0; assert.equal(hurtPlayer(g, 30, 'x', 1, 0), true); assert.equal(g.player.hp, 70, '只擋一次')
  const h = room(['pall']); go(h, 1, { name: true }); go(h, 270); assert.equal(h.player.pall, 0)
})
test('圈赦筆：繞回起點就封口，圈裡的一起吃加倍傷害；沒繞回來就照平常一字一字炸', () => {
  const run = (relics, back) => { const g = room(relics); put(g, -2.5, -2.5); const e = dummy(g, 'shield', 0, 0), out = dummy(g, 'shield', 8, 8); return { e, out, ev: lap(g, 5, back) } }
  const a = run(['loop'], true); assert.equal(of(a.ev, 'loopBoom').length, 1); assert.ok(of(a.ev, 'loopBoom')[0].pts.length >= 10); assert.equal(src(a.ev, 'loop').length, 1); assert.ok(9999 - a.e.hp >= SKILLS.edict.dmg * SKILLS.edict.each * 2); assert.equal(a.out.hp, 9999); assert.equal(of(a.ev, 'shieldBreak').length, 1)
  for (const [r, back] of [[['loop'], false], [[], true]]) { const b = run(r, back); assert.equal(of(b.ev, 'loopBoom').length, 0); assert.ok(9999 - b.e.hp < 9999 - a.e.hp) }
  const g = room(['loop']); assert.equal(of([...go(g, 1, { name2: true }), ...go(g, 3), ...go(g, 1, { name2: true })], 'loopBoom').length, 0, '站著按不算圈')
})
test('眉批：敵人踩到字，字自己就炸；沒有這件就要等', () => {
  const run = (r) => { const g = room(r); go(g, 1, { name2: true }); go(g, 60, () => ({ mx: 1 })); const e = dummy(g, 'ghoul', 0.9, 0); e.stun = 9; return { g, e, ev: go(g, 6, () => ({ mx: 1 })) } }
  const a = run(['margin']); assert.ok(of(a.ev, 'glyphBoom').length >= 1); assert.ok(a.e.hp < 9999); assert.ok(a.g.glyphs.length > 0 && a.g.player.write, '其他的字還在，還能繼續寫'); assert.equal(of(run([]).ev, 'glyphBoom').length, 0)
})
test('穿喉釘：第一個目標被釘在原地；下一發必經他，而且不算次數', () => {
  const g = room(['nail']), e = spawn(g, 'crawler', 5, 0); e.act = 'walk'; e.hp = 9999; const ev = go(g, 1, zap(5)); assert.equal(of(ev, 'nail')[0].id, e.id); const x = e.x; go(g, 80); assert.ok(Math.abs(e.x - x) < 0.01); go(g, 60); assert.ok(e.x < x - 0.5, '1.5 秒後放開')
  // 四隻排成一線；第一隻與後面隔 7.5 公尺，平常跳不到
  const chain = (r) => { const h = room(r), E = [[4, -4], [4, 3.5], [4, 6], [4, 8.5]].map(([a, b]) => dummy(h, 'ghoul', a, b)); go(h, 25, zap(4, 3.5)); for (const [i, q] of E.entries()) { q.hp = 9999; q.x = 4; q.z = [-4, 3.5, 6, 8.5][i]; q.kx = q.kz = 0 } go(h, 1, zap(4, -4)); return E.map((q) => q.hp < 9999) }
  assert.deepEqual(chain(['nail']), [true, true, true, true]); assert.deepEqual(chain([]), [true, false, false, false], '沒釘住就跳不到那麼遠')
})
test('缺月刃：斬行終點往前甩一道寬 3.5 的刀氣，飛 8 公尺，一人只中一次', () => {
  const run = (r) => { const g = room(r); put(g, -8, 0); const E = [[2, 1.4], [5.5, -1.4], [2, 3.5], [9, 0]].map(([x, z]) => dummy(g, 'ghoul', x, z)), ev = go(g, 60, DASH); return { g, E, ev } }
  const { g, E, ev } = run(['moon']); assert.equal(of(ev, 'moon').length, 1); assert.ok(Math.abs(of(ev, 'moon')[0].a - Math.PI / 2) < 0.01); assert.deepEqual(E.map((e) => 9999 - e.hp), [GEAR2.moon.dmg, GEAR2.moon.dmg, 0, 0]); assert.equal(g.moons.length, 0); assert.equal(of(run([]).ev, 'moon').length, 0)
})
test('火種袋：燒死的掉火種，踩到就起一小團火雨；雷劈死的不掉', () => {
  const g = room(['coal']); damage(g, dummy(g, 'crawler', 3, 0, { hp: 1 }), 9, { source: 'rain' }); assert.equal(g.coals.length, 1); damage(g, dummy(g, 'crawler', 3, 3, { hp: 1 }), 9, { source: 'bolt' }); assert.equal(g.coals.length, 1)
  go(g, 20); assert.equal(g.rains.length, 0); const f = dummy(g, 'ghoul', 4.2, 0), ev = go(g, 60, () => ({ mx: g.player.x < 3 ? 1 : 0 })); assert.equal(of(ev, 'coal').length, 1); assert.equal(g.coals.length, 0); assert.ok(src(ev, 'rain').length >= 1 && f.hp < 9999)
  const h = room(['coal']); for (let i = 0; i < 20; i++) damage(h, dummy(h, 'crawler', -10 + i, 6, { hp: 1 }), 9, { source: 'wave' }); assert.equal(h.coals.length, GEAR2.coal.max); go(h, 60 * 9 + 5); assert.equal(h.coals.length, 0)
})
test('同命線：亡僕綁住最近的敵人，亡僕受的傷他受三倍；兩個亡僕先綁不同人', () => {
  const g = room(['bind']), t = thrall(g, 4, 0); thrall(g, 4, 3); dummy(g, 'shield', 5.5, 0); dummy(g, 'shield', 7, 1); go(g, 2); assert.equal(g.binds.length, 2); assert.notEqual(g.binds[0].e, g.binds[1].e)
  const e = g.binds.find((q) => q.th === t).e, hp = e.hp; t.hp -= 10; const ev = go(g, 1); assert.equal(hp - e.hp, 30); assert.equal(of(ev, 'bindHurt')[0].id, e.id); assert.equal(of(go(g, 5), 'bindHurt').length, 0)
  g.enemies = []; go(g, 1); assert.equal(g.binds.length, 0)
})

const CASE = {
  'boots+moon': (r) => { const g = room(r); put(g, -8, 0); go(g, 50, DASH); return g.walls.some((w) => w.x1 > -1.7 && w.x2 - w.x1 > 7) },
  'echo+moon': (r) => { const g = room(r); put(g, -8, 0); return of(go(g, 80, DASH), 'moon').length === 2 },
  'frost+nail': (r) => { const g = room(r), e = dummy(g, 'ghoul', 5, 0), ev = go(g, 1, zap(5)); return e.frozen > 0 && of(ev, 'nail').length === 1 },
  'coal+orb': (r) => { const g = room(r); damage(g, dummy(g, 'crawler', 6, 0, { hp: 1 }), 9, { source: 'rain' }); g.enemies = []; const f = dummy(g, 'shield', 6, 4), ev = go(g, 110); return of(ev, 'coal').length === 1 && f.hp < 9999 },
  'bind+mask': (r) => { const g = room(r), t = thrall(g, 3, 0), e = dummy(g, 'shield', 9, 0); go(g, 2); t.hp = 0; const ev = go(g, 40); return of(ev, 'blast').length === 2 && of(ev, 'blast').some((q) => dist(q, e) < 1) && src(ev, 'blast').length === 1 },
  'rod+tongue': (r) => { const g = room(r); go(g, 1, { name: true }); go(g, 100); put(g, -8, 0); const E = [[-3.5, 0], [3.5, 0], [0, 4]].map(([x, z]) => dummy(g, 'ghoul', x, z)), ev = go(g, 1, zap(-3.5)); return of(ev, 'bellAgain').length === 1 && src(ev, 'rod').length === 3 && src(ev, 'bolt').some((h) => h.id === E[1].id || h.id === E[2].id) },
  'decoy+margin': (r) => { const g = room(r); go(g, 20, { roll: true, mx: 1 }); const n = g.glyphs.length; dummy(g, 'ghoul', 0, 1.6); const ev = go(g, 130); return n === 8 && of(ev, 'glyphBoom').length === 8 && src(ev, 'edict').length >= 1 },
  'boots+loop': (r) => { const g = room(r); put(g, -2.5, -2.5); lap(g); dummy(g, 'shield', 0, 0); if (g.walls.length < 4) return false; const ev = go(g, 120); return src(ev, 'rain').length >= 3 && (go(g, 180), g.walls.length === 0) },
}
const LATER = ['recoil', 'seam', 'coffin', 'vigil', 'ram', 'grave', 'domino', 'ledger'] // 第四批的共鳴在 gear4.test.mjs
test('共鳴的測試涵蓋全部 8 種新的', () => assert.deepEqual(Object.keys(CASE).sort(), Object.keys(COMBOS).filter((c) => COMBOS[c].parts.some((r) => NEW.includes(r)) && !COMBOS[c].parts.some((r) => LATER.includes(r))).sort()))
for (const id in CASE) test(`共鳴 ${id} ${COMBOS[id].name}：兩件都有才觸發`, () => { assert.equal(CASE[id](COMBOS[id].parts), true); for (const r of COMBOS[id].parts) assert.ok(!CASE[id]([r]), `只有 ${r} 不該觸發`) })

const OBJ = { moons: 'id x z a w t dur', coals: 'id x z t dur', binds: 'id x1 z1 x2 z2' }
const EV = { loopBoom: 'pts', bellAgain: 'id', pallBreak: 'r', nail: 'id', moon: 'a', coal: '', bindHurt: 'id' }
test('契約：機器人帶著全部新裝備打，物件與事件都出現、欄位齊全、數量有上限；同種子可重播', () => {
  const so = new Set(), se = new Set(), all = [...NEW, 'boots', 'echo', 'frost', 'orb', 'mask', 'rod', 'decoy']
  const play = (s, at, relics) => {
    const g = createGame({ seed: s, at, relics, names: NAMES }), b = makeBot(['mix', 'thunder', 'fire', 'thrall'][s % 4], s); let h = 0
    for (let i = 0; i < 3600 && g.phase !== 'dead' && g.phase !== 'win'; i++) {
      if (g.phase === 'wave' || g.phase === 'boss') g.player.hp = 100
      step(g, b(g)); assert.ok(Number.isFinite(g.player.x + g.player.z + g.player.hp + g.player.pall))
      for (const q in OBJ) for (const x of g[q]) { so.add(q); for (const f of OBJ[q].split(' ')) assert.ok(Number.isFinite(x[f]), `${q}.${f}`) }
      for (const [L, n] of [['moons', 6], ['coals', 12], ['binds', 9], ['rains', 18], ['glyphs', 44], ['walls', 18]]) assert.ok(g[L].length <= n, `${L} ${g[L].length}`)
      for (const e of g.enemies) assert.ok(Number.isFinite(e.x + e.z + e.hp), e.kind)
      for (const e of drain(g)) { h = (Math.imul(h, 31) + Math.round((e.x + e.z) * 1000)) | 0; if (EV[e.type] !== undefined) { se.add(e.type); for (const f of ['x', 'z', ...EV[e.type].split(' ')]) if (f) assert.notEqual(e[f], undefined, `${e.type}.${f}`) } }
    }
    return h
  }
  for (const [s, at] of [[1, 6], [2, 7], [3, 8], [4, 'boss2'], [5, 'finale2'], [6, 2], [7, 'boss'], [8, 4]]) play(s, at, s % 2 ? NEW : all)
  assert.deepEqual(Object.keys(EV).filter((e) => !se.has(e)), []); assert.deepEqual(Object.keys(OBJ).filter((e) => !so.has(e)), []); assert.equal(play(3, 7, all), play(3, 7, all))
})
test('同場六十隻、新裝備全帶、亂放招時每步仍然快', () => {
  const g = room([...NEW, 'boots', 'echo', 'orb', 'mask', 'rod', 'decoy', 'frost']); g.player.hpMax = g.player.hp = 1e9; const N = 900; let ms = 0
  for (let i = 0; i < N; i++) {
    while (g.enemies.length < 60) { const k = g.nid; spawn(g, ['crawler', 'inkling', 'ghoul', 'shield', 'binder'][k % 5], (k % 12) * 2 - 11, (k % 7) * 3 - 9) }
    const cd = g.player.cd; for (const k of ['dash', 'rain', 'raise', 'name', 'name2']) cd[k].t = Math.min(cd[k].t, 1)
    const c = { mx: Math.sin(i / 25), mz: Math.cos(i / 25), tx: Math.sin(i / 9) * 8, tz: Math.cos(i / 9) * 8, bolt: i % 9 === 0, dash: i % 40 === 0, rain: i % 50 === 5, raise: i % 60 === 9, name: i % 70 === 3, name2: i % 150 < 2 }
    const t = performance.now(); step(g, c); ms += performance.now() - t; drain(g)
  }
  assert.ok(ms / N < 2, `${(ms / N).toFixed(2)} 毫秒`)
})
test('換房：刀氣、火種、同命線、鐘罩都不帶走', () => {
  const g = room(NEW); damage(g, dummy(g, 'crawler', 6, 6, { hp: 1 }), 9, { source: 'rain' }); g.player.pall = 3; thrall(g, 3, 0); dummy(g, 'shield', 4, 0); go(g, 2); go(g, 24, DASH); assert.ok(g.moons.length && g.coals.length && g.binds.length)
  g.phase = 'enter'; g.phaseT = 0; g.phaseDur = 0.9; g.next = { room: 'pit', reward: null }; go(g, 40); assert.deepEqual([g.moons.length, g.coals.length, g.binds.length, g.player.pall], [0, 0, 0, 0])
})

test('穿喉釘：下一發打中釘住的人，釘子炸開波及旁邊沒被雷跳到的人', () => {
  const run = (pin) => { const g = room(['nail']); put(g, -5, 0); const a = dummy(g, 'ghoul', 0, 0), far = dummy(g, 'ghoul', 1.6, 0); g.arena.props = []; if (pin) { a.nail = 1; a.nailX = a.x; a.nailZ = a.z } go(g, 1, zap(0)); return [9999 - a.hp, 9999 - far.hp] }
  const [a0, b0] = run(false), [a1, b1] = run(true); assert.equal(a1 - a0, GEAR2.nail.dmg); assert.ok(b1 >= b0 + GEAR2.nail.dmg - 1, `${b0}→${b1}`)
})
