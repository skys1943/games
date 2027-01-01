// 第三座墓：node --test test/tomb3.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, ROOMS, SKILLS, KINDS, MOVES, TOMBS, isBoss } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { damage, dist, kill, angTo, inPit } from '../src/sim/core.js'
import { makeDoors } from '../src/sim/rooms.js'
import { CRUMBLE, STATUE } from '../src/sim/tomb3.js'
import { makeBot, run } from './bot.mjs'

const of = (ev, t) => ev.filter((e) => e.type === t)
function go(g, n, cmd) { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz } : cmd); ev.push(...drain(g)) } return ev }
const until = (g, ok, cmd, max = 1200) => { const ev = []; for (let i = 0; i < max && !ok(g); i++) ev.push(...go(g, 1, cmd)); assert.ok(ok(g), `${max} 步內沒等到（phase ${g.phase}）`); return ev }
const put = (g, x, z) => { const p = g.player; p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = 0 }
function room(id, o) { const g = createGame({ seed: 5, at: 9, room: id, ...o }); g.batchIn = 1e9; g.tileT = 1e9; drain(g); return g }
function dummy(g, kind, x, z, { hp = 9999, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; e.shieldUp = !!o.shield; drain(g); return e }
const dmgTo = (ev, id) => of(ev, 'hit').filter((h) => h.id === id).map((h) => h.dmg)
/** 讓王只用這一招 */
function faceMove(move, d, { phase = 1, held = null, names } = {}) {
  const g = createGame({ seed: 3, at: 'boss3', names }); until(g, (q) => q.phase === 'boss'); const b = g.boss, p = g.player
  b.phase = phase; b.hp = phase === 1 ? b.hpMax : b.hpMax * (phase === 2 ? 0.6 : 0.3); b.x = 0; b.z = -4; b.a = 0; b.act = 'walk'; b.q = [move]; b.gap = 0; b.sinceSeize = -99
  if (held) { b.held = held; b.heldHp = b.hp; p.robbed = { slot: 'name', id: held } } put(g, 0, -4 + d); p.inv = 0; p.hp = p.hpMax = 1000; drain(g); return g
}
const once = (g) => { const b = g.boss; if (b.last && (b.act === 'walk' || b.act === 'idle' || b.act === 'recover') && !b.next && !b.blank) { b.gap = 9; b.q = [] } b.sinceSeize = -99; return {} }

test('起點：9／10／11／boss3／finale3；名最多帶兩個；TOMBS 是 3', () => {
  assert.equal(TOMBS, 3)
  for (const [at, id, wave] of [[9, 'mirror', 9], [10, 'crumble', 10], [11, 'pit', 11], ['boss3', 'boss3', 11], ['finale3', 'boss3', 11]]) {
    const g = createGame({ at, seed: 2 }), ev = drain(g); assert.deepEqual([g.tomb, g.room.id, g.wave, g.waveMax], [3, id, wave, 11], String(at)); assert.deepEqual(of(ev, 'tomb').map((e) => e.n), [3])
    assert.equal(g.player.cd.name.id, at === 'finale3' ? 'seize' : 'toll'); assert.equal(g.player.cd.name2.id, 'edict'); assert.equal(g.room.elite, at === 11)
  }
  assert.equal(createGame({ at: 'boss3' }).boss.kind, 'nameless'); assert.equal(createGame({ at: 'boss3' }).boss.scale, 1.7); assert.ok(isBoss({ kind: 'nameless' }))
  assert.deepEqual(createGame({ names: ['seize', 'edict', 'toll'] }).player.names, ['seize', 'edict']); assert.deepEqual(createGame({ at: 9, names: ['seize'] }).player.names, ['seize'])
})
test('第二座屍潮清光：一扇鏡廊門、不送 win；第三座清光才 win，名換回原本帶的', () => {
  const g = createGame({ seed: 2, at: 'finale2' }); g.finaleLeft = 0; g.queue = []; let ev = until(g, (q) => q.phase === 'door'); assert.equal(of(ev, 'win').length, 0); assert.deepEqual(g.doors.map((d) => [d.room, d.tomb]), [['mirror', 3]]); assert.deepEqual(g.taken, ['edict'])
  put(g, g.doors[0].x, g.doors[0].z + 0.5); ev = until(g, (q) => q.phase === 'wave'); assert.deepEqual([g.tomb, g.wave, g.room.id], [3, 9, 'mirror']); assert.ok(g.mirror); assert.equal(of(ev, 'tomb')[0].n, 3)
  const h = createGame({ seed: 2, at: 'finale3' }); assert.deepEqual(h.player.names, ['seize', 'edict']); assert.deepEqual(h.taken, ['seize']); h.finaleLeft = 0; h.queue = []; ev = until(h, (q) => q.phase === 'win'); assert.equal(of(ev, 'win').length, 1); assert.deepEqual(h.player.names, ['toll', 'edict']); assert.equal(h.player.cd.name.id, 'toll')
})
test('門：第 10 間必有崩階、第 11 間菁英、之後是無名王', () => {
  const ok = ['crumble', 'mirror', 'bells', 'hold', 'crypt', 'pit']
  for (let seed = 1; seed < 60; seed++) {
    const a = makeDoors(createGame({ seed, at: 9 })); assert.equal(a.length, 2); assert.ok(a.some((d) => d.room === 'crumble')); assert.notEqual(a[0].room, a[1].room); assert.ok(a.every((d) => ok.includes(d.room) && !d.elite))
    assert.ok(makeDoors(createGame({ seed, at: 10 })).every((d) => ok.includes(d.room) && d.elite)); assert.deepEqual(makeDoors(createGame({ seed, at: 11 })).map((d) => d.room), ['boss3'])
  }
})

test('倒影：五招都在對面、方向相反、傷害六成', () => {
  const g = room('mirror'); put(g, -5, 2); const e = dummy(g, 'binder', 5, -2); g.player.tx = -5; let ev = go(g, 1, { bolt: true, tx: -5, tz: -2 })
  assert.deepEqual([g.mirror.x, g.mirror.z], [5, 2]); assert.deepEqual(of(ev, 'mirrorCast').map((q) => [q.skill, q.x]), [['bolt', 5]]); assert.deepEqual(dmgTo(ev, e.id), [Math.round(42 * 0.6)]); assert.ok(of(ev, 'bolt').some((q) => q.source === 'mirror'))
  ev = go(g, 30, { dash: true, tx: -5, tz: -9 }); assert.deepEqual(dmgTo(ev, e.id), [18]); assert.equal(of(ev, 'mirrorCast')[0].skill, 'dash')
  put(g, -5, 2); ev = go(g, 60, { rain: true, tx: -5, tz: -2 }); assert.ok(dmgTo(ev, e.id).length >= 1 && dmgTo(ev, e.id).every((d) => d === 4)); assert.equal(g.rains.filter((r) => r.mirror).length, 1)
  ev = go(g, 2, { raise: true, tx: -5, tz: 6 }); assert.equal(g.thralls.filter((t) => t.mirror).length, 1); assert.ok(g.thralls.find((t) => t.mirror).x > 3)
  g.rains = []; g.thralls = []; go(g, 40); put(g, -5, 0); ev = go(g, 110, { name: true }); assert.deepEqual(dmgTo(ev, e.id).filter((d) => d === 24).length, 3); assert.equal(room('pit').mirror, null)
})
test('倒影：落款對面也有字，跟著炸；奪也有一份名刃', () => {
  const g = room('mirror'); put(g, -6, 0); const e = dummy(g, 'ghoul', 4, 0, { veiled: true }); go(g, 1, { name2: true }); go(g, 50, () => ({ mx: 1 })); const n = g.glyphs.length; assert.ok(n >= 6 && n % 2 === 0); assert.ok(g.glyphs.filter((k) => k.mirror).every((k) => k.x > 0))
  const ev = go(g, 40, { name2: true }); assert.equal(of(ev, 'glyphBoom').length, n); assert.ok(dmgTo(ev, e.id).length >= 1 && dmgTo(ev, e.id).every((d) => d === 27)); assert.equal(g.glyphs.length, 0)
  const h = room('mirror', { names: ['seize'] }); put(h, -5, 0); go(h, 1, { name: true, tx: -5, tz: -5 }); assert.equal(h.blades.filter((k) => k.mirror).length, 3); assert.ok(h.blades.filter((k) => k.mirror).every((k) => k.x > 0))
})
test('蒙面：自己打送 veilBlock、傷害 0；倒影才打得傷；第三批起兩側各一名', () => {
  const g = room('mirror'); put(g, -5, 2); const v = dummy(g, 'caster', 5, -2, { veiled: true }), w = dummy(g, 'caster', -5, -2, { veiled: true }); const ev = go(g, 1, { bolt: true, tx: -5, tz: -2 })
  assert.deepEqual([9999 - v.hp, 9999 - w.hp], [25, 0]); assert.equal(of(ev, 'veilBlock')[0].id, w.id); damage(g, w, 500, { source: 'toll' }); assert.equal(w.hp, 9999)
  const h = createGame({ seed: 4, at: 9 }), side = [], X = { l: 0, r: 0 }; let b = 0
  for (let i = 0; i < 3600; i++) { h.player.inv = 1; go(h, 1); for (const e of h.enemies) if (!e.seen) { e.seen = 1; X[e.x < 0 ? 'l' : 'r']++; if (e.veiled) { side.push([h.batch, e.kind, e.x > 0]); b = Math.max(b, h.batch) } } if (i % 200 === 199) for (const e of [...h.enemies]) kill(h, e, 0, 1, 1, 'x') }
  assert.ok(side.length >= 4 && side.every((s) => s[0] >= 3 && ['shield', 'caster'].includes(s[1]))); assert.ok(side.some((s) => s[2]) && side.some((s) => !s[2])); assert.ok(Math.abs(X.l - X.r) < (X.l + X.r) * 0.25, JSON.stringify(X))
})

test('崩階：先裂 1.4 秒再塌、七秒後升回；永遠留一半以上而且連成一片', () => {
  for (let seed = 1; seed < 6; seed++) {
    const g = createGame({ seed, at: 10 }), n = {}; let top = 0; const born = new Map()
    for (let i = 0; i < 60 * 60; i++) {
      g.player.inv = 1; g.player.hp = 100; const x = Math.sin(i / 200) * 12, z = Math.cos(i / 130) * 8; if (!inPit(g, x, z)) put(g, x, z)
      for (const e of go(g, 1)) { n[e.type] = (n[e.type] || 0) + 1; if (e.type === 'tileCrack') born.set(e.id, g.t); if (e.type === 'tileDown') assert.ok(Math.abs(g.t - born.get(e.id) - CRUMBLE.crack) < 0.05) }
      top = Math.max(top, g.tiles.length); assert.ok(g.tiles.length <= 12); if (i % 300 === 299) for (const e of [...g.enemies]) if (g.batch < 3) kill(g, e, 0, 1, 1, 'x')
      for (const t of g.tiles) { assert.ok(['crack', 'down', 'rise'].includes(t.state)); assert.ok(Math.abs(t.x1 - t.x0 - 5) < 1e-9 && Math.abs(t.z1 - t.z0 - 5.5) < 1e-9) }
      if (g.phase !== 'wave') break
    }
    assert.ok(n.tileCrack >= 20 && n.tileDown && n.tileRise && n.fall > 0, JSON.stringify(n)); assert.ok(top >= 6)
  }
})
test('崩階：站在塌的塊上掉下去扣 15、回到實地、無敵；走開就沒事；清光全部升回', () => {
  const f = (leave) => { const g = room('crumble'); put(g, 2.5, 2); g.tileT = 0; let t = null; for (let s = 0; s < 40 && !t; s++) { g.tiles = []; g.arena.pits = []; g.tileT = 0; go(g, 1); t = g.tiles.find((q) => q.x0 < 2.5 && q.x1 > 2.5 && q.z0 < 2 && q.z1 > 2) } assert.ok(t); g.tileT = 1e9
    const ev = []; for (let i = 0; i < 100; i++) { if (leave && t.state === 'crack' && i === 60) { const s = [[2.5, -8], [2.5, 8], [-12, 2], [12, 2], [-7, -8]].find(([x, z]) => !g.tiles.some((q) => q.x0 <= x && q.x1 >= x && q.z0 <= z && q.z1 >= z)); put(g, ...s) } ev.push(...go(g, 1)) } return { g, ev } }
  const a = f(false); assert.equal(of(a.ev, 'fallHurt').length, 1); assert.equal(of(a.ev, 'hurt')[0].dmg, 15); assert.equal(a.g.player.hp, 85); assert.ok(!inPit(a.g, a.g.player.x, a.g.player.z)); assert.equal(of(f(true).ev, 'fallHurt').length, 0)
  a.g.phase = 'relic'; a.g.lootAt = null; a.g.drops = [{ id: 1, relic: 'fork', x: 14, z: 10, t: 0, near: 0 }]; go(a.g, 1); assert.equal(a.g.arena.pits.length, 0); go(a.g, 60); assert.equal(a.g.tiles.length, 0)
})

test('無面像：看著就變石頭、不動、只吃 25%；轉過頭就衝過來重擊 24', () => {
  const g = room('hall'); put(g, 0, 6); const e = spawn(g, 'statue', 0, -4); go(g, 40, () => ({ tx: 0, tz: 0 })); const z = e.z; let ev = go(g, 90, () => ({ tx: 0, tz: 0 }))
  assert.equal(e.stone, 1); assert.equal(e.z, z); assert.equal(of(ev, 'hurt').length, 0); const hp = e.hp; damage(g, e, 40, { source: 'bolt' }); assert.equal(hp - e.hp, 10)
  ev = go(g, 200, () => ({ tx: 0, tz: 20 })); assert.equal(of(ev, 'stone')[0].on, false); const w = of(ev, 'warn')[0]; assert.equal(w.move, 'smash'); assert.equal(of(ev, 'hurt')[0].dmg, 24)
  const h = room('hall'); put(h, 0, 6); const q = spawn(h, 'statue', 0, -4); until(h, () => q.act === 'windup', () => ({ tx: 0, tz: 20 })); assert.equal(q.actDur, 0.6); ev = go(h, 60, () => ({ tx: q.x, tz: q.z })); assert.equal(of(ev, 'hurt').length, 0, '出手前回頭看住就打不出來')
})
test('無面像：斬行穿過石頭 90 傷害並暈 1.5 秒；亡僕能引開', () => {
  const g = room('hall'); put(g, 0, 2); const e = spawn(g, 'statue', 0, -2); go(g, 60, () => ({ tx: 0, tz: -2 })); const ev = go(g, 14, { dash: true, tx: 0, tz: -2 }); assert.equal(of(ev, 'crackStone')[0].id, e.id); assert.deepEqual(dmgTo(ev, e.id), [STATUE.crack]); assert.ok(e.cracked && e.stun > 1.2 && e.act === 'stun')
  const h = room('hall'); put(h, 8, 8); const q = spawn(h, 'statue', -4, -4); q.act = 'walk'; h.thralls.push({ id: 99, x: -8, z: -6, px: 0, pz: 0, a: 0, act: 'spawn', actT: 0, actDur: 99, t: 0, dur: 99, hp: 1e6, cool: 9 }); go(h, 60, () => ({ tx: 14, tz: 10 })); assert.ok(q.x < -5)
})
test('拾名鬼：碰到就偷一招、封住 8 秒、逃走；殺了全部冷卻歸零；一次只有一隻得手', () => {
  const g = room('hall'), p = g.player; put(g, 0, 4); const e = spawn(g, 'thief', 0, 0), b = spawn(g, 'thief', 4, 0); p.cd.bolt.n = 0; p.cd.bolt.t = 9; for (const k of ['rain', 'raise', 'name', 'name2']) p.cd[k].t = 7; b.hp = 9999
  let ev = until(g, () => p.stolen, undefined, 400); const s = of(ev, 'steal'); assert.equal(s.length, 1); assert.equal(s[0].skill, 'dash', '偷冷卻最短的'); assert.deepEqual([p.stolen.skill, p.stolen.dur, p.stolen.by], ['dash', 8, s[0].id]); assert.equal(p.hp, 100)
  const t = g.enemies.find((q) => q.loot); assert.equal(g.enemies.filter((q) => q.loot).length, 1); ev = go(g, 90, { dash: true, tx: 0, tz: 0 }); assert.equal(of(ev, 'noCd')[0].skill, 'dash'); assert.equal(of(ev, 'cast').length, 0); assert.ok(dist(t, p) > 4, '抱著就跑'); assert.equal(of(ev, 'steal').length, 0)
  kill(g, t, 0, 1, 1, 'x'); ev = drain(g); assert.equal(of(ev, 'stealBack')[0].skill, 'dash'); assert.equal(p.stolen, null); assert.equal(p.cd.bolt.n, 3); assert.ok(['dash', 'rain', 'raise', 'name', 'name2'].every((k) => p.cd[k].t === 0)); assert.equal(of(go(g, 290), 'steal').length, 0, '五秒內不再偷')
  const h = room('hall'); put(h, 0, 4); spawn(h, 'thief', 0, 0); until(h, () => h.player.stolen, undefined, 400); go(h, 60 * 8 + 2); assert.equal(h.player.stolen, null, '八秒自己還'); assert.ok(h.enemies.every((q) => !q.loot))
})

test('斬行（王）：0.6 秒預警、長 9 寬 1.6；第幾段就連幾次；站著中、翻滾躲得掉', () => {
  for (const phase of [1, 2, 3]) { const g = faceMove('lunge', 6, { phase }); go(g, 1); const w = g.warns[0]; assert.deepEqual([w.shape, w.len, w.w, w.dur], ['line', 9, 1.6, 0.6]); const ev = go(g, 200, once); assert.equal(of(ev, 'land').filter((e) => e.move === 'lunge').length, phase); assert.equal(of(ev, 'hurt')[0].dmg, 24) }
  const g = faceMove('lunge', 6), ev = go(g, 80, (q) => { once(q); const w = q.warns[0]; return { mx: 1, roll: !!w && w.dur - w.t < 0.1 } }); assert.equal(of(ev, 'hurt').length, 0)
})
test('四斬：三下 17／17／28，第三下慢 0.35 秒', () => {
  const g = faceMove('flurry', 2.4), ev = [], durs = []; for (let i = 0; i < 180; i++) { const n = g.warns.length; g.player.inv = 0; put(g, 0, -1.6); ev.push(...go(g, 1, once)); if (g.warns.length > n) durs.push(+g.warns.at(-1).dur.toFixed(2)) }
  assert.deepEqual(durs, [0.4, 0.4, 0.75]); assert.deepEqual(of(ev, 'hurt').map((e) => e.dmg), [17, 17, 28])
})
test('奪（王）：1.1 秒扇形；抓到扣 10 撕走一格名、不能用、接著拿來打你；兩格都空改扣 26；躲得掉', () => {
  const g = faceMove('seize', 4), p = g.player; go(g, 1); const w = g.warns[0]; assert.deepEqual([w.shape, w.r, +w.arc.toFixed(2), w.dur], ['cone', 7, 1.75, 1.1]); let ev = until(g, () => p.robbed, once, 90); assert.equal(of(ev, 'hurt')[0].dmg, 10); const s = of(ev, 'seized')[0]
  assert.ok(['name', 'name2'].includes(p.robbed.slot)); assert.equal(p.cd[p.robbed.slot].id, s.id); assert.equal(g.boss.held, s.id); ev = go(g, 90, (q, i) => ({ [p.robbed?.slot]: i === 20 })); assert.equal(of(ev, 'cast').length, 0); assert.equal(of(ev, 'noCd').length, 1); assert.equal(of(ev, 'held')[0].id, s.id)
  const h = faceMove('seize', 4); h.player.cd.name.id = h.player.cd.name2.id = null; ev = go(h, 90, once); assert.equal(of(ev, 'hurt')[0].dmg, 26); assert.equal(h.player.robbed, null)
  const k = faceMove('seize', 4); ev = go(k, 90, (q) => { once(q); const v = q.warns[0]; return { mx: 1, roll: !!v && v.dur - v.t < 0.1 } }); assert.equal(of(ev, 'hurt').length, 0); assert.equal(k.player.robbed, null)
})
test('你的名：三塊名三種打法', () => {
  const f = (id) => { const g = faceMove('held', 6, { held: id }), ev = []; let blades = 0; for (let i = 0; i < 300; i++) { ev.push(...go(g, 1, once)); blades = Math.max(blades, g.shots.filter((s) => s.blade).length) } assert.ok(of(ev, 'hurt').length, id); return { ev, blades } }
  assert.equal(of(f('toll').ev, 'toll').filter((e) => e.hostile).length, 3); const e = f('edict').ev; assert.ok(of(e, 'glyph').length >= 8 && of(e, 'glyph').every((q) => q.hostile)); assert.equal(of(e, 'glyphBoom').length, of(e, 'glyph').length); assert.equal(f('seize').blades, 6)
})
test('搶回來：斬行一刀，或打掉 7% 血；名回來、冷卻歸零、他暈 2.5 秒', () => {
  { const g = faceMove('lunge', 4, { held: 'toll' }); g.boss.q = []; g.boss.gap = 9; g.player.cd.name.t = 12; const ev = go(g, 14, { dash: true, tx: 0, tz: -9 }); assert.equal(of(ev, 'takeBack')[0].id, 'toll'); assert.equal(g.player.robbed, null); assert.equal(g.player.cd.name.t, 0); assert.equal(g.boss.held, null); assert.ok(g.boss.act === 'stun' && g.boss.stun > 2.2) }
  { const g = faceMove('lunge', 9, { held: 'edict' }), b = g.boss; b.q = []; b.gap = 9; const h = b.hp; damage(g, b, 100, { source: 'bolt' }); assert.equal(h - b.hp, 100 * MOVES.held.guard, '他拿名擋著'); b.hp = h - b.hpMax * 0.071; const ev = go(g, 1); assert.equal(of(ev, 'takeBack').length, 1) }
  { const g = faceMove('lunge', 9, { held: 'toll' }); g.boss.hp = 1; damage(g, g.boss, 99, { source: 'bolt' }); const ev = go(g, 20); assert.equal(g.phase, 'take'); assert.equal(of(ev, 'takeBack').length, 1); assert.equal(g.player.robbed, null) }
})
test('倒影（王）：兩個假身一起斬；任何招碰到就散', () => {
  const g = faceMove('banner', 6); until(g, () => g.shades.length === 2, once, 90); go(g, 14, once); assert.equal(g.warns.filter((w) => w.shape === 'line').length, 3); const [a, b] = g.shades; for (const f of ['id', 'x', 'z', 'a', 't', 'dur', 'act', 'hp']) assert.notEqual(a[f], undefined)
  let ev = go(g, 1, { bolt: true, tx: a.x, tz: a.z }); assert.ok(of(ev, 'shadeBreak').some((e) => e.id === a.id)); assert.ok(!g.warns.some((w) => w.owner === a.id)); if (g.shades.includes(b)) { ev = go(g, 12, { dash: true, tx: b.x, tz: b.z }); assert.ok(of(ev, 'shadeBreak').some((e) => e.id === b.id)) }
  const h = faceMove('banner', 6); ev = go(h, 260, once); assert.ok(of(ev, 'hurt').length); assert.equal(h.shades.length, 0)
})
test('抹面：暗六秒左右，繞到背後斬；換段來六隻爬屍', () => {
  const g = faceMove('blank', 6, { phase: 2 }); let behind = 0, n = 0; const ev = []; for (let i = 0; i < 600; i++) { const was = g.boss.act; ev.push(...go(g, 1, (q) => { once(q); return { tx: q.player.x, tz: q.player.z - 5 } })); if (g.boss.blank && g.boss.act === 'windup' && was !== 'windup') { n++; if (Math.abs(angTo(g.player, g.boss)) < 1.2) behind++ } }
  assert.deepEqual(of(ev, 'blank').map((e) => e.on), [true, false]); assert.ok(n >= 3 && behind >= n - 1, `${behind}/${n}`); assert.ok(of(ev, 'hurt').length)
  const h = faceMove('lunge', 9); h.boss.q = []; h.boss.gap = 9; h.boss.hp = h.boss.hpMax * 0.6; const v = go(h, 1); assert.equal(of(v, 'spawn').filter((e) => e.kind === 'crawler').length, 6); assert.equal(of(v, 'bossPhase')[0].n, 2)
})
test('第一輪固定斬行、四斬、奪、倒影', () => {
  const g = createGame({ seed: 8, at: 'boss3' }), m = []; g.player.hpMax = g.player.hp = 1e6; for (let i = 0; i < 60 * 40 && m.length < 4; i++) { g.player.inv = 1; m.push(...of(go(g, 1), 'bossMove').map((e) => e.move)) } assert.deepEqual(m, ['lunge', 'flurry', 'seize', 'banner'])
})

test('奪（奪來的）：扇形撕最多八個小怪，盾屍破盾吃 120；至少三片；繞身碰到 12、射出 65', () => {
  const g = room('hall', { names: ['seize'] }), p = g.player; put(g, 0, 6); const C = Array.from({ length: 10 }, (_, i) => dummy(g, 'crawler', (i % 5) - 2, 2 - Math.floor(i / 5) * 1.5, { hp: 16 })), back = dummy(g, 'crawler', 0, 9)
  let ev = go(g, 1, { name: true, tx: 0, tz: 0 }); assert.equal(of(ev, 'seizeCast')[0].n, 8); assert.equal(C.filter((e) => e.dead).length, 8); assert.equal(back.dead, false); assert.equal(g.blades.length, 8); assert.ok(p.cd.name.again > 5.9); for (const f of ['id', 'x', 'z', 'a', 't', 'dur', 'state', 'vx', 'vz']) assert.notEqual(g.blades[0][f], undefined)
  for (const e of g.enemies) e.dead = true; const s = dummy(g, 'ghoul', 1.8, 6), far = dummy(g, 'ghoul', 0, -6); ev = go(g, 60); assert.ok(dmgTo(ev, s.id).length && dmgTo(ev, s.id).every((d) => d === 12)); assert.ok(g.blades.every((k) => k.state === 'orbit' && Math.abs(dist(k, p) - 1.8) < 0.01))
  ev = go(g, 50, { name: true, tx: 0, tz: -6 }); assert.equal(of(ev, 'bladeFly')[0].n, 8); assert.ok(dmgTo(ev, far.id).filter((d) => d === 65).length >= 6); assert.equal(p.cd.name.again, 0); assert.equal(g.blades.length, 0)
  const h = room('hall', { names: ['seize'] }); put(h, 0, 6); const q = dummy(h, 'shield', 0, 2, { shield: true }); ev = go(h, 1, { name: true, tx: 0, tz: 0 }); assert.equal(of(ev, 'shieldBreak').length, 1); assert.deepEqual(dmgTo(ev, q.id), [120]); assert.equal(h.blades.length, 3); ev = go(h, 60 * 7); assert.equal(of(ev, 'bladeFly').length, 1, '六秒到自己射出'); assert.equal(h.player.cd.name.dur, 12)
})

test('同種子可重播；六十隻同場仍然快', () => {
  const sig = (s, at) => { const g = createGame({ seed: s, at }), b = makeBot('mix', s), ev = []; for (let i = 0; i < 5000 && g.phase !== 'dead'; i++) { step(g, b(g)); ev.push(...drain(g)) } return JSON.stringify([ev, g.player.x, g.t]) }
  for (const at of [9, 10, 'boss3']) assert.equal(sig(4, at), sig(4, at)); assert.notEqual(sig(4, 9), sig(5, 9))
  for (const id of ['mirror', 'crumble']) {
    const g = room(id); g.tileT = 1; g.player.hpMax = g.player.hp = 1e9; for (let i = 0; i < 60; i++) spawn(g, ['crawler', 'statue', 'ghoul', 'shield', 'thief'][i % 5], (i % 12) * 2 - 11, Math.floor(i / 12) * 3 - 7); drain(g)
    go(g, 60); const t = performance.now(); for (let i = 0; i < 600; i++) { step(g, { mx: Math.sin(i / 40), mz: Math.cos(i / 40), tx: 0, tz: 0, rain: i % 100 === 0, name2: i % 60 === 0 }); drain(g) } const ms = (performance.now() - t) / 600; assert.ok(ms < 2, `${id} ${ms.toFixed(2)} 毫秒`)
  }
})

const OBJ = { tiles: 'id x0 z0 x1 z1 state t dur', blades: 'id x z a t dur state vx vz', shades: 'id x z a t dur act hp' }
const EV = { tomb: 'n', mirrorCast: 'skill', veilBlock: 'id', tileCrack: 'id', tileDown: 'id', tileRise: 'id', fallHurt: '', crackStone: 'id', stone: 'id on', steal: 'id skill', stealBack: 'id skill', seized: 'id', takeBack: 'id', held: 'id', shades: '', shadeBreak: 'id', blank: 'on', seizeCast: 'n', bladeFly: 'n', bladeHit: 'id' }
test('契約：第三座的物件與事件都真的出現而且欄位齊全', () => {
  const so = new Set(), se = new Set()
  for (const [k, s, o] of [['mix', 1, { at: 9 }], ['mix', 2, { at: 10 }], ['fire', 5, { at: 9, names: ['seize'] }], ['mix', 7, { at: 10, names: ['seize', 'toll'] }], ['meek', 3, { at: 'boss3' }], ['mix', 4, { at: 'boss3' }], ['mix', 5, { at: 'finale3' }], ['mash', 6, { at: 10 }], ['mash', 7, { at: 9 }], ['mash', 8, { at: 11 }]]) {
    const g = createGame({ seed: s, ...o }), b = makeBot(k, s)
    for (let i = 0; i < 9000 && g.phase !== 'dead' && g.phase !== 'win'; i++) {
      if (g.phase === 'wave' || g.phase === 'boss') g.player.hp = 100; step(g, b(g)); const p = g.player; assert.ok(Number.isFinite(p.x + p.z + p.hp)); assert.notEqual(g.mirror, undefined); assert.notEqual(p.stolen, undefined); assert.notEqual(p.robbed, undefined)
      if (g.mirror) for (const f of ['x', 'z', 'a', 'act', 'actT', 'actDur']) assert.notEqual(g.mirror[f], undefined)
      for (const q in OBJ) for (const x of g[q]) { so.add(q); for (const f of OBJ[q].split(' ')) assert.notEqual(x[f], undefined, `${q}.${f}`) }
      for (const e of drain(g)) if (EV[e.type] !== undefined) { se.add(e.type); for (const f of ['x', 'z', ...EV[e.type].split(' ')]) if (f) assert.notEqual(e[f], undefined, `${e.type}.${f}`) }
    }
  }
  assert.deepEqual(Object.keys(EV).filter((e) => !se.has(e)), []); assert.deepEqual(Object.keys(OBJ).filter((e) => !so.has(e)), [])
  for (const m of ['lunge', 'flurry', 'seize', 'held', 'banner', 'blank']) assert.ok(MOVES[m].name && MOVES[m].desc && MOVES[m].who === 'nameless'); for (const k of ['statue', 'thief', 'nameless']) assert.ok(KINDS[k].name && KINDS[k].desc); for (const r of ['mirror', 'crumble', 'boss3']) assert.ok(ROOMS[r].name); assert.equal(SKILLS.seize.cd, 12)
})
test('從第二座屍潮一路打到結算', () => {
  let r = null
  for (let s = 1; s <= 8 && !r; s++) { const q = run('mix', s, { at: 'finale2', core: 'none', relics: ['fork', 'boots', 'mask', 'rod', 'cloak', 'orb', 'giant', 'echo'] }); assert.equal(q.timeout, false); if (q.win) r = q }
  assert.ok(r); assert.deepEqual(r.rooms.map((q) => q.n), [9, 10, 11]); assert.ok(r.tomb3.kneel)
})
