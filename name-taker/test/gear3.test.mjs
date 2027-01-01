// 大家都有的應對（雷打魂彈、火燒捲軸與墨潮）、第三批裝備 8 件與共鳴 5 種、鎖與保證掉落：node --test test/gear3.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, RELICS, COMBOS, SKILLS } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { addRain, addThrall } from '../src/sim/player.js'
import { dist, hurtPlayer, kill } from '../src/sim/core.js'
import { pickLoot, NOT_OPENING } from '../src/sim/rooms.js'
import { LOTS } from '../src/meta.js'
import { makeBot } from './bot.mjs'

const NEW = ['ward', 'shell', 'sigil', 'hunger', 'choir', 'flash', 'maw', 'return'], STAY = () => ({}), LATER = ['recoil', 'seam', 'coffin', 'vigil', 'ram', 'grave', 'domino', 'ledger'] // 第四批在 gear4.test.mjs
const go = (g, n, cmd) => { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz, tx: cmd?.tx, tz: cmd?.tz } : cmd); ev.push(...drain(g)) } return ev }
const of = (ev, t) => ev.filter((e) => e.type === t), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s)
function room(relics = [], names = ['seize'], more = {}) { const g = createGame({ seed: 5, relics, names, ...more }); g.batchIn = 1e9; step(g, {}); g.arena.pillars = []; const p = g.player; p.x = p.px = p.z = p.pz = 0; p.vx = p.vz = 0; g.queue = []; drain(g); return g }
function dummy(g, kind, x, z, { hp = 9999, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; drain(g); return e }
/** 沒舉盾的盾屍：挨打不會醒來亂跑 */
const bare = (g, x, z) => { const e = dummy(g, 'shield', x, z); e.shieldUp = false; return e }
const shot = (g, x, z, vx = 0, vz = 0) => { const s = { id: 9000 + g.shots.length, x, z, px: x, pz: z, y: 1, vx, vz, t: 0.1, dmg: 14 }; g.shots.push(s); return s }
const thrall = (g, x, z) => { const t = addThrall(g, x, z); t.act = 'idle'; return t }
const fire = (g, x, z, r = 3, dur = 4) => { const o = addRain(g, x, z, r, dur, false, false); o.t = 1; return o }
const zap = (x, z = 0) => ({ bolt: true, tx: x, tz: z })

// ── 大家都有 ──
test('鏈雷：折線旁 0.9 公尺內的魂彈打散，遠的留著；盾彈回來的那顆不會被同一發打掉', () => {
  const g = room(); dummy(g, 'ghoul', 8, 0); shot(g, 4, 0.8); shot(g, 4, -1.4)
  const ev = go(g, 1, zap(8)); assert.deepEqual(of(ev, 'shotBurst').map((e) => e.src), ['bolt']); assert.equal(g.shots.length, 1); assert.equal(g.shots[0].z, -1.4)
  const h = room(), s = dummy(h, 'shield', 5, 0); s.a = -Math.PI / 2; go(h, 1, zap(5)); assert.equal(h.shots.length, 1, '彈回來的還在')
})
test('火雨：落火之後燒掉圈裡的魂彈，還沒落火的不算；火浪也燒', () => {
  const g = room(); addRain(g, 5, 0, 3, 4, false, false); const a = shot(g, 5, 2); go(g, 5, STAY); assert.ok(g.shots.includes(a))
  const ev = go(g, 40, STAY); assert.equal(of(ev, 'shotBurst')[0].src, 'rain'); assert.equal(g.shots.length, 0)
  const w = room(['wave']); shot(w, 4, 1); assert.equal(of(go(w, 60, { rain: true, tx: 9, tz: 0 }), 'shotBurst').length, 1)
})
test('捲軸：掃過自己的火就燒出洞，從洞穿過去不受傷；火外面照樣受傷', () => {
  const run = (rainZ) => { const g = room(); g.scrolls.push({ id: 7, x: -6, px: -6, z: 0, dir: 1, v: 4.6, gapZ: 9, gapW: 3.6, t: 0, wait: 0, dur: 4 }); if (rainZ != null) fire(g, -1, rainZ, 3, 9); return { g, ev: go(g, 150, STAY) } }
  const a = run(0); assert.equal(a.g.player.hp, 100); assert.deepEqual(of(a.ev, 'scrollBurn').map((e) => [e.id, e.z, e.w]), [[7, 0, 6]]); assert.deepEqual([a.g.scrolls[0].holes[0].z, a.g.scrolls[0].holes[0].w], [0, 6])
  assert.ok(run(-7).g.player.hp < 100); assert.ok(run(null).g.player.hp < 100)
})
test('墨潮：站在自己的火裡不扣血，只通知一次；出了火照樣扣', () => {
  const run = (burn) => { const g = room(); g.tide = { t: 0, dur: 3, on: true, pages: [{ x: 12, z: 0, r: 1 }], tk: 0 }; if (burn) fire(g, 1, 0, 3, 9); return { g, ev: go(g, 120, STAY) } }
  const a = run(true); assert.equal(a.g.player.hp, 100); assert.equal(of(a.ev, 'tideDry').length, 1)
  const b = run(false); assert.ok(b.g.player.hp < 100); assert.equal(of(b.ev, 'tideDry').length, 0)
})

// ── 鎖 ──
test('資料：八件都鎖著，名字、部位、說明合規；每一件都有地方刻；共鳴五種', () => {
  assert.deepEqual(Object.keys(RELICS).filter((r) => RELICS[r].lock && !LATER.includes(r)), NEW); assert.deepEqual(Object.values(LOTS).flatMap((o) => o.gear).filter((r) => !LATER.includes(r)).sort(), [...NEW].sort())
  for (const r of NEW) assert.ok(SKILLS[RELICS[r].skill] || RELICS[r].skill === 'roll', r)
  assert.equal(Object.values(COMBOS).filter((c) => c.parts.some((q) => NEW.includes(q)) && !c.parts.some((q) => LATER.includes(q))).length, 5)
})
test('掉落：沒刻開完全不掉；刻開了才掉；掌中口與歸刃索還要身上有〈奪〉；直接帶進場的不受限', () => {
  const seen = (gear, names) => { const s = new Set(); for (let seed = 1; seed < 250; seed++) { const g = createGame({ seed, gear, names }); g.tomb = 3; for (const r of pickLoot(g, 'any')) s.add(r) } return NEW.filter((r) => s.has(r)) }
  assert.deepEqual(seen([], ['seize']), []); assert.deepEqual(seen(NEW, ['toll']), NEW.slice(0, 6)); assert.deepEqual(seen(NEW, ['seize']), NEW); assert.deepEqual(seen(['ward'], []), ['ward'])
  assert.ok(room(NEW).player.relics.length === 8)
})
test('新刻的：第一次掉落就保證有一件，一次最多保證一件；出現過就不再保證；名不合的不算', () => {
  for (let seed = 1; seed < 60; seed++) for (const k of ['any', 'heal', 'dash']) {
    const g = createGame({ seed, gear: NEW, fresh: ['ward', 'maw'], last: ['ward'] }), L = pickLoot(g, k); assert.ok(L.includes('ward'), `${seed} ${k}`); assert.ok(!L.includes('maw')) // 沒有〈奪〉
  }
  let again = 0; for (let seed = 1; seed < 60; seed++) { const g = createGame({ seed, gear: ['ward'], fresh: ['ward'] }); pickLoot(g, 'any'); if (pickLoot(g, 'dash').includes('ward')) again++ } assert.equal(again, 0)
  for (let seed = 1; seed < 60; seed++) { const g = createGame({ seed, gear: NEW, fresh: NEW, boons: { pick: true } }); assert.ok(g.drops.some((d) => NEW.includes(d.relic) && !NOT_OPENING.includes(d.relic))) } // 陪葬品也保證
})

// ── 裝備 ──
test('歸雷環：打中五次穿上雷甲，擋下一次並放一圈雷，8 秒內不再累積', () => {
  const g = room(['ward']), p = g.player; bare(g, 4, 0); bare(g, 6, 1); bare(g, 8, 0); const near = bare(g, 0, 2)
  let ev = go(g, 1, zap(4)); assert.equal(p.wardN, 3); ev = go(g, 30, zap(4)); assert.equal(of(ev, 'wardUp').length, 0); ev = go(g, 1, zap(4)); assert.equal(of(ev, 'wardUp').length + p.ward, 2)
  shot(g, 1, -2); near.hp = 9999; assert.equal(hurtPlayer(g, 30, 'x', 1, 0), false); ev = drain(g)
  assert.equal(p.hp, 100); assert.equal(of(ev, 'wardBreak')[0].r, 3.2); assert.equal(9999 - near.hp, 30); assert.equal(g.shots.length, 0); assert.equal(p.ward, 0)
  go(g, 130, STAY); go(g, 1, zap(4)); assert.equal(p.wardN, 0, '還在休息'); go(g, 400, STAY); go(g, 1, zap(4)); assert.ok(p.wardN > 0)
  p.inv = 0; assert.equal(hurtPlayer(g, 30, 'x', 1, 0), true)
})
test('歸雷環：對頭目也算次數', () => { const g = room(['ward']); dummy(g, 'bellking', 5, 0); for (let i = 0; i < 5; i++) { g.player.cd.bolt.n = 3; go(g, 20, zap(5)) } assert.equal(g.player.ward, 1) })
test('灰燼殼：站在自己的大火雨裡挨打不受傷，火立刻炸開並結束；小火、沒落火、站在外面都不算', () => {
  const g = room(['shell']); fire(g, 1, 0); const e = dummy(g, 'shield', 1, 3.5); assert.equal(hurtPlayer(g, 30, 'x', 1, 0), false)
  const ev = drain(g); assert.equal(g.player.hp, 100); assert.equal(of(ev, 'shellBreak')[0].r, 4); assert.equal(src(ev, 'shell').length, 1); assert.equal(9999 - e.hp, 45); assert.equal(g.rains.length, 0); assert.ok(g.player.inv > 0)
  for (const f of [(g) => { fire(g, 1, 0).small = true }, (g) => addRain(g, 1, 0, 3, 4, false, false), (g) => fire(g, 5, 0)]) { const h = room(['shell']); f(h); assert.equal(hurtPlayer(h, 30, 'x', 1, 0), true) }
})
test('灰燼殼：有灰燼冠就先吸再炸；火浪離浪頭兩公尺內也算；火甲留下四團小火', () => {
  const g = room(['shell', 'crown']), e = dummy(g, 'ghoul', 4.6, 0); fire(g, 0, 0); assert.equal(hurtPlayer(g, 30, 'x', 1, 0), false); drain(g); assert.equal(g.implodes.length, 1)
  const ev = go(g, 30, STAY); assert.ok(e.x < 3); assert.equal(src(ev, 'shell').length, 1)
  const w = room(['shell', 'wave']); go(w, 8, { rain: true, tx: 9, tz: 0 }); assert.equal(w.waves.length, 1); w.player.inv = 0; assert.equal(hurtPlayer(w, 30, 'x', 1, 0), false); assert.equal(w.waves.length, 0)
  const far = room(['shell', 'wave']); go(far, 40, { rain: true, tx: 9, tz: 0 }); far.player.inv = 0; assert.equal(hurtPlayer(far, 30, 'x', 1, 0), true)
  const c = room(['shell', 'cloak']); go(c, 50, { rain: true, tx: 9, tz: 0 }); c.player.inv = 0; assert.equal(hurtPlayer(c, 30, 'x', 1, 0), false); assert.equal(c.rains.filter((r) => r.small).length, 4)
})
test('刻名刀：斬過的刻上名，雷或火打到就引爆；六秒後失效；連名傳給身邊的人，不會沒完沒了', () => {
  const g = room(['sigil']), e = dummy(g, 'ghoul', 3, 0), by = dummy(g, 'ghoul', 3, 2); let ev = go(g, 20, { dash: true, tx: 9, tz: 0 }); assert.equal(of(ev, 'sigil').length, 1); assert.ok(e.sigil > 5); assert.equal(by.sigil, 0)
  ev = go(g, 1, zap(3)); assert.equal(of(ev, 'sigilBoom').length, 1); assert.deepEqual([of(ev, 'sigilBoom')[0].id, of(ev, 'sigilBoom')[0].r], [e.id, 2.4]); assert.equal(src(ev, 'sigil').length, 2); assert.equal(e.sigil, 0)
  const o = room(['sigil']), q = dummy(o, 'ghoul', 3, 0); go(o, 380, { dash: true, tx: 9, tz: 0 }); assert.equal(q.sigil, 0)
  const f = room(['sigil']), k = dummy(f, 'ghoul', 3, 0); k.sigil = 6; fire(f, 3, 0); assert.ok(of(go(f, 30, STAY), 'sigilBoom').length)
  const c = room(['sigil', 'fork']), L = [0, 1.5, 3].map((z) => dummy(c, 'shield', 5, z)); L[0].sigil = 6; fire(c, 5, 1, 4, 3); const n = of(go(c, 180, STAY), 'sigilBoom').length; assert.equal(n, 3, '每個人四秒內只炸一次')
})
test('餓火：火雨裡每死一個就變大變久，最多 1.7 倍', () => {
  const g = room(['hunger']), r = fire(g, 5, 0); const e = dummy(g, 'crawler', 5, 1); kill(g, e, 0, 1, 1, 'x'); assert.ok(Math.abs(r.r - 3.35) < 1e-9 && Math.abs(r.dur - 4.4) < 1e-9); assert.equal(of(drain(g), 'hungerGrow')[0].r, r.r)
  for (let i = 0; i < 30; i++) kill(g, dummy(g, 'crawler', 5, 1), 0, 1, 1, 'x'); assert.ok(Math.abs(r.r - 5.1) < 1e-9); assert.ok(r.dur < 7.3)
  kill(g, dummy(g, 'crawler', -9, 0), 0, 1, 1, 'x'); const n = room(), q = fire(n, 5, 0); kill(n, dummy(n, 'crawler', 5, 1), 0, 1, 1, 'x'); assert.equal(q.r, 3)
})
test('啞唱班：亡僕站在原地，每秒朝準心放一輪，正面的盾擋得住；齊誦：雷打中一個就全班再放', () => {
  const g = room(['choir']), e = bare(g, 7, 0), T = [thrall(g, 0, 1), thrall(g, 0, -1)]; g.player.tx = 7
  const ev = go(g, 125, () => ({ tx: 7, tz: 0 })); assert.ok(T.every((t) => Math.abs(t.x) < 0.1)); assert.equal(of(ev, 'chant').length, 3); assert.ok(src(ev, 'choir').length >= 4); assert.equal(src(ev, 'choir')[0].dmg, 20); assert.ok(e.hp < 9999)
  const s = room(['choir']), sh = dummy(s, 'shield', 5, 0); sh.a = -Math.PI / 2; thrall(s, 0, 0); assert.ok(of(go(s, 60, () => ({ tx: 5, tz: 0 })), 'block').length); assert.equal(sh.hp, 9999)
  const c = room(['choir', 'rod']); dummy(c, 'ghoul', 9, 5); thrall(c, 3, 0); thrall(c, 3, 3); go(c, 20, () => ({ tx: 3, tz: 0 })); assert.equal(of(go(c, 1, zap(3)), 'chant')[0].n, 2)
})
test('閃骨：翻滾中真的躲過一次，鏈雷補滿、斬行歸零、敵人慢一半；四秒一次；迅雷直接穿雷甲', () => {
  const g = room(['flash', 'ward']), p = g.player, e = spawn(g, 'crawler', 12, 0); e.act = 'walk'; e.sp = 1; p.cd.bolt.n = 0; p.cd.bolt.t = 2; p.cd.dash.t = 2; p.inv = 1
  hurtPlayer(g, 9, 'x', 1, 0); assert.equal(of(drain(g), 'flash').length, 0, '沒在翻滾不算'); go(g, 3, { roll: true, mz: 1 }); hurtPlayer(g, 9, 'x', 1, 0)
  assert.equal(of(drain(g), 'flash').length, 1); assert.deepEqual([p.cd.bolt.n, p.cd.dash.t, g.slowT, p.ward], [3, 0, 1, 1])
  go(g, 6, STAY); const x0 = e.x, z0 = e.z; go(g, 30, STAY); const slow = Math.hypot(e.x - x0, e.z - z0); go(g, 40, STAY); const x1 = e.x, z1 = e.z; go(g, 30, STAY); const full = Math.hypot(e.x - x1, e.z - z1); assert.ok(Math.abs(slow / full - 0.5) < 0.1, `${slow} ${full}`)
  hurtPlayer(g, 9, 'x', 1, 0); p.cd.roll.n = 2; go(g, 3, { roll: true, mz: 1 }); drain(g); hurtPlayer(g, 9, 'x', 1, 0); assert.equal(of(drain(g), 'flash').length, 0)
})
test('掌中口：整圈都抓，沒死的小怪扯到面前；頭目不動', () => {
  const g = room(['maw']); dummy(g, 'crawler', -5, 0); const s = dummy(g, 'shield', -4, 1), k = dummy(g, 'scribe', 0, -6), x = k.x, z = k.z, ev = go(g, 25, { name: true, tx: 6, tz: 0 })
  assert.equal(of(ev, 'mawPull')[0].n, 1); assert.equal(of(ev, 'die').length, 1); assert.ok(dist(s, { x: 2, z: 0 }) < 0.8, `${s.x} ${s.z}`); assert.deepEqual([k.x, k.z], [x, z])
  const n = room(), q = dummy(n, 'shield', -4, 1); go(n, 25, { name: true, tx: 6, tz: 0 }); assert.equal(q.hp, 9999)
})
test('歸刃索：名刃飛到底折回來，回程再打一次，繞三秒就散；收割多留刀刃、最多 12 片', () => {
  const g = room(['return']), e = dummy(g, 'shield', 9, 0); e.shieldUp = false; go(g, 30, { name: true, tx: 9, tz: 0 }); let ev = go(g, 1, { name: true, tx: 9, tz: 0 }); ev.push(...go(g, 90, { tx: 9, tz: 0 }))
  assert.equal(of(ev, 'bladeBack').reduce((a, o) => a + o.n, 0), 3); assert.ok(g.blades.length === 3 && g.blades.every((k) => k.state === 'orbit')); assert.ok(src(ev, 'blade').length > 3); go(g, 190, STAY); assert.equal(g.blades.length, 0)
  const c = room(['return', 'maw']); for (let i = 0; i < 6; i++) dummy(c, 'ghoul', 8 + i * 0.4, 0); go(c, 30, { name: true, tx: 9, tz: 0 }); go(c, 1, { name: true, tx: 9, tz: 0 }); let most = 0; for (let i = 0; i < 90; i++) { step(c, {}); most = Math.max(most, c.blades.length) } assert.ok(most > 3 && most <= 12, `${most}`)
  const n = room(); go(n, 30, { name: true, tx: 9, tz: 0 }); go(n, 60, { name: true, tx: 9, tz: 0 }); assert.equal(n.blades.length, 0)
})
test('全部裝備都帶著，機器人在三座墓各打一分鐘不出錯，同種子結果一致', () => {
  const relics = Object.keys(RELICS)
  for (const [at, R] of [[1, NEW], ['boss', relics], [6, relics], ['boss2', NEW], [9, relics], ['boss3', NEW]]) {
    const one = () => { const g = createGame({ seed: 3, at, relics: R, names: ['seize', 'toll'] }), b = makeBot('mix', 3); for (let i = 0; i < 3600; i++) step(g, b(g)); assert.ok(g.enemies.every((e) => Number.isFinite(e.x + e.z + e.hp))); return [g.t, g.kills, g.player.x, g.player.hp, g.rs] }
    const a = one(); assert.ok(a.every(Number.isFinite)); assert.deepEqual(one(), a, `${at}`)
  }
})
