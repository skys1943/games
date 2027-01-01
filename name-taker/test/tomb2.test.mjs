// 第二座墓：node --test test/tomb2.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, ROOMS, RELICS, SKILLS, KINDS, MOVES, isBoss } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { damage, dist, kill, hitProps } from '../src/sim/core.js'
import { pickLoot, makeDoors, clearSpot } from '../src/sim/rooms.js'
import { WATER, SHELF, bindTwo, wet, castEdict } from '../src/sim/tomb2.js'
import { mostUsed } from '../src/sim/scribe.js'
import { makeBot, run } from './bot.mjs'

const of = (ev, t) => ev.filter((e) => e.type === t)
function go(g, n, cmd) { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz } : cmd); ev.push(...drain(g)) } return ev }
const until = (g, ok, cmd, max = 1200) => { const ev = []; for (let i = 0; i < max && !ok(g); i++) ev.push(...go(g, 1, cmd)); assert.ok(ok(g), `${max} 步內沒等到（phase ${g.phase}）`); return ev }
const put = (g, x, z) => { const p = g.player; p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = 0 }
/** 不出怪的空場 */
function room(id, o) { const g = createGame({ seed: 5, at: 6, room: id, core: 'none', ...o }); g.batchIn = 1e9; drain(g); return g }
function dummy(g, kind, x, z, { hp = 9999, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; e.shieldUp = !!o.shield; drain(g); return e }
const deep = (g) => { g.water.deep = true; g.water.level = 1; g.water.next = 4; g.water.rising = false }
function boss(o) { const g = createGame({ seed: 3, at: 'boss2', ...o }); until(g, (q) => q.phase === 'boss'); return g }
/** 讓王只用這一招 */
function faceMove(move, d, { phase = 1, copied = null } = {}) { const g = boss(), b = g.boss; b.phase = phase; b.hp = phase === 1 ? b.hpMax : b.hpMax * (phase === 2 ? 0.6 : 0.3); b.copied = copied; b.x = 0; b.z = -4; b.a = 0; b.act = 'walk'; b.q = [move]; b.gap = 0; put(g, 0, -4 + d); g.player.inv = 0; drain(g); return g }
const once = (g) => { const b = g.boss; if (b && b.last && b.act !== 'windup' && b.act !== 'attack') { b.gap = 9; b.q = [] } return {} }
const dmgTo = (ev, id, s) => of(ev, 'hit').filter((h) => h.id === id && (!s || h.source === s)).map((h) => h.dmg)

test('測試用起點：6／7／8／boss2／finale2 都能開，第二座自動有喪鐘；boss／finale 仍是第一座', () => {
  for (const [at, id, wave] of [[6, 'flood', 6], [7, 'shelves', 7], [8, 'crypt', 8], ['boss2', 'boss2', 8], ['finale2', 'boss2', 8]]) {
    const g = createGame({ at, seed: 2 }), ev = drain(g); assert.deepEqual([g.tomb, g.room.id, g.wave, g.waveMax, g.player.cd.name.id], [2, id, wave, 8, 'toll'], String(at)); assert.equal(of(ev, 'tomb')[0].n, 2)
    assert.equal(g.player.cd.name2.id, at === 'finale2' ? 'edict' : null); assert.equal(g.room.elite, at === 8); go(g, 200)
  }
  for (const [at, wave] of [['boss', 5], ['finale', 5], [5, 5]]) { const g = createGame({ at }); assert.deepEqual([g.tomb, g.wave, g.waveMax], [1, wave, 5]) }
  assert.equal(createGame({ at: 'boss2' }).boss.kind, 'scribe'); assert.equal(createGame({ at: 'boss' }).boss.kind, 'bellking'); assert.ok(isBoss({ kind: 'scribe' }) && isBoss({ kind: 'bellking' }) && !isBoss({ kind: 'binder' }))
  assert.deepEqual(createGame({ names: ['toll', 'edict'] }).player.cd.name2.id, 'edict')
})

test('整條流程：第一座屍潮清光→一扇漲水門→三間→抄經王→撕落款→屍潮→下一扇門', () => {
  let r = null
  for (let s = 1; s <= 12 && !r; s++) {
    const g = createGame({ seed: s, at: 'finale' }), bot = makeBot('mix', s), ev = [], phases = []
    for (let i = 0; i < 700 * 60 && g.tomb < 3 && g.phase !== 'dead'; i++) { if (phases.at(-1) !== g.phase) phases.push(g.phase); if (g.phase === 'wave') g.player.hp = 100; if (g.phase === 'boss') g.player.hp = Math.max(g.player.hp, 60); step(g, bot(g)); ev.push(...drain(g)); if (phases.length === 2 && g.phase === 'door' && phases.at(-1) !== 'door') assert.equal(g.tomb, 1) }
    if (g.tomb === 3) r = { g, ev, phases }
  }
  assert.ok(r); const { g, ev, phases } = r
  assert.deepEqual(phases, ['finale', 'door', 'enter', ...Array(3).fill(['wave', 'relic', 'door', 'enter']).flat(), 'bossIntro', 'boss', 'take', 'taking', 'finale', 'door', 'enter'])
  assert.deepEqual(of(ev, 'enter').map((e) => e.room)[0], 'flood'); assert.deepEqual(of(ev, 'enter').slice(-2).map((e) => e.room), ['boss2', 'mirror']); assert.deepEqual(of(ev, 'wave').map((e) => e.n), [6, 7, 8]); assert.ok(of(ev, 'wave').every((e) => e.max === 8))
  const i = ev.findIndex((e) => e.type === 'tomb'); assert.deepEqual(of(ev, 'tomb').map((e) => e.n), [2, 3]); assert.equal(ev[i + 1].type, 'room')
  assert.equal(of(ev, 'win').length, 0); assert.equal(of(ev, 'finale').length, 2); assert.deepEqual(of(ev, 'take').map((e) => e.id), ['edict']); assert.deepEqual(of(ev, 'taken').map((e) => e.id), ['edict'])
  assert.deepEqual(g.player.names, ['toll', 'edict']); assert.equal(g.player.cd.name2.id, 'edict')
})

test('第一座屍潮清光：不送 win，只有一扇門，冷卻恢復正常', () => {
  const g = createGame({ seed: 2, at: 'finale' }); g.finaleLeft = 0; g.queue = []; const ev = until(g, (q) => q.phase === 'door')
  assert.equal(of(ev, 'win').length, 0); assert.equal(g.doors.length, 1); assert.equal(g.doors[0].room, 'flood'); assert.ok(g.doors[0].z < -10); assert.equal(g.tomb, 1); assert.equal(g.player.cd.name.dur, SKILLS.toll.cd)
})

test('第 7、8 間的門：只從第二座的房型選、第 7 間必有書牆；第 8 間後是抄經王', () => {
  for (let seed = 1; seed < 80; seed++) {
    const g = createGame({ seed, at: 6 }), a = makeDoors(g); assert.equal(a.length, 2); assert.ok(a.some((d) => d.room === 'shelves')); assert.notEqual(a[0].room, a[1].room); assert.ok(a.every((d) => ['shelves', 'hold', 'crypt', 'pit'].includes(d.room) && !d.elite))
    const h = createGame({ seed, at: 7 }), b = makeDoors(h); assert.ok(b.every((d) => ['hold', 'crypt', 'pit', 'flood'].includes(d.room) && d.elite)); assert.deepEqual(makeDoors(createGame({ seed, at: 8 })).map((d) => d.room), ['boss2'])
    assert.ok(makeDoors(createGame({ seed, at: 3 })).every((d) => !['flood', 'shelves', 'boss2'].includes(d.room)))
  }
})

test('掉落：改名字的裝備要有那個名才掉；沒貨也不會當', () => {
  RELICS.zz1 = { id: 'zz1', skill: 'toll', name: '測', slot: '測', desc: '測' }; RELICS.zz2 = { id: 'zz2', skill: 'edict', name: '測', slot: '測', desc: '測' }
  try {
    const seen = (names) => { const s = new Set(); for (let seed = 1; seed < 150; seed++) for (const r of pickLoot(createGame({ seed, names }), 'any')) s.add(r); return [s.has('zz1'), s.has('zz2')] }
    assert.deepEqual(seen([]), [false, false]); assert.deepEqual(seen(['toll']), [true, false]); assert.deepEqual(seen(['toll', 'edict']), [true, true])
  } finally { delete RELICS.zz1; delete RELICS.zz2 }
  const g = room('flood'); g.player.relics = Object.keys(RELICS); assert.deepEqual(pickLoot(g, 'any'), []); g.reward = 'any'; g.batch = 99; g.batchIn = 0; g.queue = []; g.enemies = []; until(g, (q) => q.phase === 'door', undefined, 120); assert.equal(g.doors.length, 2)
})

test('漲水：退七秒、升一秒半、深五秒；深水走得慢，書堆上不算在水裡', () => {
  const g = room('flood'); assert.equal(g.arena.mounds.length, 4); assert.equal(g.water.deep, false); for (const m of g.arena.mounds) assert.equal(m.r, 1.8)
  let ev = go(g, 60 * 7 + 2); assert.ok(g.water.rising); assert.equal(of(ev, 'water')[0].rising, true); ev = go(g, 45); assert.ok(g.water.level > 0.4 && g.water.level < 0.6); go(g, 46); assert.ok(g.water.deep); assert.equal(g.water.level, 1)
  ev = go(g, 60 * 5); assert.equal(g.water.deep, false); assert.equal(of(ev, 'water')[0].rising, false)
  const walk = (d) => { const h = room('flood'); put(h, 0, 0); if (d) deep(h); go(h, 60, () => ({ mx: 1 })); return h.player.x }; const k = walk(true) / walk(false); assert.ok(k > 0.7 && k < 0.8, `${k}`)
  const h = room('flood'); deep(h); put(h, 0, 0); assert.equal(wet(h, h.player), true); put(h, h.arena.mounds[0].x, h.arena.mounds[0].z); assert.equal(wet(h, h.player), false); assert.equal(room('pit').water, null)
})

test('導電：雷打中水裡的敵人，七公尺內水裡的都被電；自己在水裡也被電，站書堆就不會；0.6 秒一次', () => {
  const f = (onMound, isDeep = true) => {
    const g = room('flood'), m = g.arena.mounds[2]; if (isDeep) deep(g); put(g, onMound ? m.x : m.x + 3.4, m.z)
    const E = [[0, 4.4], [0, -1.5], [2, 9], [6.5, 4.4], [9.5, 8.5]].map(([x, z]) => dummy(g, 'crawler', x, z)), ev = go(g, 1, { bolt: true, tx: 0, tz: 4.4 }); return { g, E, ev, s: of(ev, 'shock') }
  }
  const a = f(true); assert.equal(a.s.length, 1); assert.equal(a.s[0].self, false); assert.equal(a.s[0].pts.length, 2); assert.equal(of(a.ev, 'hurt').length, 0)
  assert.deepEqual(a.E.map((e) => dmgTo(a.ev, e.id, 'shock')), [[], [WATER.shock], [WATER.shock], [], []], '書堆上的與太遠的電不到')
  const b = f(false); assert.equal(b.s[0].self, true); assert.equal(of(b.ev, 'hurt')[0].dmg, 12)
  const c = f(false, false); assert.equal(c.s.length, 0)
  damage(a.g, a.E[0], 5, { source: 'bolt' }); assert.equal(of(drain(a.g), 'shock').length, 0); go(a.g, 45); damage(a.g, a.E[0], 5, { source: 'bolt' }); assert.equal(of(drain(a.g), 'shock').length, 1)
  damage(a.g, a.E[0], 5, { source: 'rain' }); assert.equal(of(drain(a.g), 'shock').length, 0, '火不導電')
})

test('書架：八座，立著擋鏈雷也擋魂彈；倒下後打得到', () => {
  const g = room('shelves'), S = g.arena.props; assert.equal(S.length, 8); for (const p of S) { assert.equal(p.kind, 'shelf'); assert.equal(p.r, 1.1); assert.ok('a' in p && 'burn' in p && 'fallA' in p) } for (const x of [-5, 5]) assert.ok(clearSpot(g, x, -9.8, 0.5))
  const q = S[2]; put(g, q.x, q.z + 3); const e = dummy(g, 'crawler', q.x, q.z - 3); go(g, 1, { bolt: true, tx: e.x, tz: e.z }); assert.equal(e.hp, 9999)
  g.shots.push({ id: 1, x: q.x, z: q.z - 3, px: q.x, pz: q.z - 3, y: 1, vx: 0, vz: 6, t: 0, dmg: 9 }); const ev = go(g, 60); assert.equal(of(ev, 'hurt').length, 0); assert.equal(g.shots.length, 0)
  q.dead = true; go(g, 20); go(g, 1, { bolt: true, tx: e.x, tz: e.z }); assert.ok(e.hp < 9999)
})

test('書架被斬：往斬的方向倒，壓傷並壓暈；自己在斬行中不會被砸', () => {
  const g = room('shelves'), q = g.arena.props[2]; put(g, q.x, q.z + 3); const e = dummy(g, 'ghoul', q.x + 0.6, q.z - 3.4), side = dummy(g, 'ghoul', q.x + 3, q.z - 2)
  const ev = go(g, 10, { dash: true, tx: q.x, tz: q.z - 9 }), s = of(ev, 'shelfFall'); assert.equal(s.length, 1); assert.equal(s[0].fire, false); assert.equal(s[0].len, 4); assert.ok(Math.cos(s[0].a) < -0.99)
  assert.equal(q.dead, true); assert.ok(Math.abs(q.fallA) > 3.1); assert.deepEqual(dmgTo(ev, e.id, 'shelf'), [SHELF.dmg]); assert.ok(e.stun > 1); assert.equal(dmgTo(ev, side.id, 'shelf').length, 0); assert.equal(of(ev, 'hurt').length, 0)
})

test('書架被燒：0.6 秒後往最近的敵人倒；站在下面自己也會被砸', () => {
  const g = room('shelves'), q = g.arena.props[1]; const e = dummy(g, 'ghoul', q.x + 3, q.z); put(g, q.x + 2, q.z + 0.4)
  hitProps(g, { x: q.x, z: q.z, r: 1 }, 'rain', 7); assert.ok(q.burn > 0); let ev = go(g, 30); assert.equal(of(ev, 'shelfFall').length, 0); ev = go(g, 8)
  const s = of(ev, 'shelfFall'); assert.equal(s.length, 1); assert.equal(s[0].fire, true); assert.ok(Math.abs(s[0].a - Math.PI / 2) < 0.05); assert.equal(dmgTo(ev, e.id, 'shelf').length, 1); assert.equal(of(ev, 'hurt')[0].dmg, SHELF.self)
  const h = room('shelves'), t = h.arena.props[0]; hitProps(h, { x: t.x, z: t.z, r: 1 }, 'bolt', 40); go(h, 60); assert.equal(t.dead, false, '雷燒不倒')
})

test('墨童：死後留墨，別的墨童踩到就多一隻；child 不留墨也不再分裂；火燒得掉', () => {
  const g = room('pit'), a = dummy(g, 'inkling', 0, 0); kill(g, a, 0, 1, 1, 'x'); g.enemies = []; assert.equal(g.inks.length, 1); assert.deepEqual([g.inks[0].r, g.inks[0].dur], [1.1, 8])
  put(g, 0, 9); go(g, 35); const b = dummy(g, 'inkling', 0.3, 0); b.act = 'idle'; const ev = go(g, 2); assert.equal(of(ev, 'split').length, 1); assert.equal(g.inks.length, 0); assert.equal(g.enemies.length, 2)
  const c = g.enemies.find((e) => e.child); assert.equal(c.scale, 0.8); kill(g, c, 0, 1, 1, 'x'); assert.equal(g.inks.length, 0, 'child 不留墨')
  const h = room('pit'); h.inks.push({ id: 1, x: 0, z: 0, r: 1.1, t: 1, dur: 8 }); const k = dummy(h, 'inkling', 0, 0, { child: true }); k.act = 'idle'; put(h, 0, 9); assert.equal(of(go(h, 3), 'split').length, 0)
  hitProps(h, { x: 1, z: 0, r: 1 }, 'rain', 7); assert.equal(h.inks.length, 0); assert.equal(of(drain(h), 'inkBurn').length, 1)
  const walk = (ink) => { const q = room('pit'); put(q, 0, 0); if (ink) for (let i = 0; i < 6; i++) q.inks.push({ id: i, x: i, z: 0, r: 1.1, t: 0, dur: 8 }); go(q, 40, () => ({ mx: 1 })); return q.player.x }; const r = walk(true) / walk(false); assert.ok(r > 0.62 && r < 0.78, `${r}`)
})

test('裝訂線：兩人各吃三成五；斬行切過就斷並暈住；裝訂僧死了線也斷', () => {
  const set = () => { const g = room('flood'), m = dummy(g, 'binder', 0, -6), a = dummy(g, 'shield', -3, -2), b = dummy(g, 'ghoul', 3, -2), c = dummy(g, 'crawler', 0, -4, { hp: 10 }); g.t = 5; m.linkAt = 0; for (const e of [a, b, c]) e.act = 'idle'; bindTwo(g, m); for (const e of [a, b, c]) e.act = 'spawn'; return { g, m, a, b, c, ev: drain(g) } }
  { const { g, a, b, c, ev } = set(); assert.equal(of(ev, 'link').length, 1); const k = g.links[0]; assert.deepEqual([k.a, k.b].sort(), [a.id, b.id].sort()); assert.equal(k.dur, 12)
    damage(g, a, 100, { source: 'fireball' }); assert.deepEqual([9999 - a.hp, 9999 - b.hp, c.hp], [35, 35, 10])
    put(g, 0, 2); const v = go(g, 15, { dash: true, tx: 0, tz: -9 }); assert.equal(of(v, 'linkCut').length, 1); assert.equal(g.links.length, 0); assert.ok(a.stun > 1 && b.stun > 1); const h = b.hp; damage(g, b, 100, { source: 'fireball', noCrit: true }); assert.equal(h - b.hp, 100) }
  { const { g, m, a } = set(); kill(g, m, 0, 1, 1, 'x'); go(g, 2); assert.equal(g.links.length, 0); assert.equal(a.stun, 0); assert.equal(a.link, 0) }
})
test('裝訂僧的鉤線：0.8 秒預警，打中扣 12 並拉近三公尺；躲得掉', () => {
  const f = (move) => { const g = room('flood'); put(g, 0, 4); const e = spawn(g, 'binder', 0, -2); e.act = 'idle'; e.cool = 0; e.a = 0; const w = until(g, (q) => q.warns.length, undefined, 60); assert.equal(of(w, 'warn')[0].move, 'hookline'); assert.deepEqual([g.warns[0].shape, g.warns[0].len, g.warns[0].w, g.warns[0].dur], ['line', 9, 1, 0.8]); const z = g.player.z, ev = go(g, 90, () => ({ mx: move })); return [of(ev, 'hurt'), z - g.player.z] }
  const [h, d] = f(0); assert.equal(h[0].dmg, 12); assert.ok(d > 2.4 && d < 3.4, `${d}`); assert.equal(f(1)[0].length, 0)
})
test('第二座墓的每種房間都有墨童與裝訂僧，場上不超過上限', () => {
  for (const id of ['flood', 'shelves', 'hold', 'crypt', 'pit']) { const g = createGame({ seed: 4, at: 7, room: id }), kinds = new Set(); let top = 0; for (let i = 0; i < 40 * 60; i++) { g.player.inv = 1; g.player.hp = 100; for (const e of of(go(g, 1), 'spawn')) kinds.add(e.kind); top = Math.max(top, g.enemies.length); if (i % 300 === 299) for (const e of [...g.enemies]) kill(g, e, 0, 1, 1, 'x') } assert.ok(kinds.has('inkling') && kinds.has('binder'), `${id} ${[...kinds]}`); assert.ok(top <= 64, `${top}`) }
})

test('抄錄：抄最近十秒放最多次的招；換招後抄的就不同；抄成立刻用', () => {
  for (const k of ['bolt', 'rain', 'dash']) {
    const g = faceMove('copy', 6); g.player.log = [['dash', 0.2], ['rain', 0.3], ['bolt', 0.4], [k, 0.5], ['rain', 60], ['rain', 61], ['rain', 62], ['rain', 63]].map(([skill, ago]) => ({ skill, t: g.t - ago })).reverse()
    go(g, 2); assert.equal(g.boss.move, 'copy'); assert.equal(g.boss.copyOf, k); assert.ok(g.boss.copying > 0 && g.boss.copying < 0.1)
    const ev = go(g, 60 * 2, once); assert.equal(of(ev, 'copied')[0].skill, k); assert.equal(g.boss.copied, k); assert.equal(of(ev, 'mine')[0].skill, k); assert.equal(g.boss.copying, 0)
  }
  const g = boss(); g.player.log = []; go(g, 1, { rain: true }); assert.equal(mostUsed(g), 'rain', '真的出招會記進去'); go(g, 60 * 11, (q) => { q.boss.gap = 9; return {} }); assert.equal(mostUsed(g), 'bolt', '超過十秒就不算')
})
test('抄錄：斬行打斷就暈住、抄不到；別的招打不斷', () => {
  const g = faceMove('copy', 5); go(g, 40); const ev = go(g, 25, { dash: true, tx: g.boss.x, tz: g.boss.z }); assert.equal(of(ev, 'copyBreak').length, 1); assert.equal(g.boss.act, 'stun'); assert.ok(g.boss.stun > 3); assert.equal(g.boss.copying, 0); assert.equal(of(go(g, 150), 'copied').length, 0); assert.equal(g.boss.copied, null)
  const h = faceMove('copy', 5); go(h, 30); const v = go(h, 100, (q) => ({ bolt: true, tx: q.boss.x, tz: q.boss.z })); assert.equal(of(v, 'copyBreak').length, 0); assert.equal(of(v, 'copied').length, 1)
})
test('你的招：五招各有各的打法，站著會中', () => {
  const f = (s, n = 260) => { const g = faceMove('mine', 5, { copied: s }), ev = []; let rains = 0; for (let i = 0; i < n; i++) { ev.push(...go(g, 1, once)); rains = Math.max(rains, g.rains.filter((r) => r.hostile).length) } return { g, ev, rains } }
  { const { ev } = f('bolt'); const b = of(ev, 'bolt'); assert.equal(b.length, 3); assert.ok(b.every((e) => e.pts.length === 4 && e.source === 'scribe')); assert.ok(of(ev, 'hurt').length) }
  { const { ev } = f('dash'); assert.equal(of(ev, 'land').filter((e) => e.move === 'mine').length, 2); assert.ok(of(ev, 'hurt').length) }
  { const { ev, rains } = f('rain', 330); assert.equal(rains, 3); assert.ok(of(ev, 'hurt').length >= 4); assert.ok(of(ev, 'hurt').every((e) => e.dmg === 6)) }
  { const { ev } = f('raise'); assert.equal(of(ev, 'spawn').filter((e) => e.kind === 'inkling').length, 6) }
  for (const s of ['name', 'name2']) { const { ev } = f(s); assert.equal(of(ev, 'toll').filter((e) => e.hostile).length, 3); assert.ok(of(ev, 'hurt').length) }
})
test('四筆：三道直線，站著會中，側走躲得掉', () => {
  const f = (cmd) => { const g = faceMove('quill', 5); go(g, 1); assert.deepEqual(g.warns.map((w) => [w.shape, w.len, w.w, w.dur]), Array(3).fill(['line', 8, 1.4, 0.8])); return of(go(g, 90, (q, i) => { once(q); return cmd(q, i) }), 'hurt') }
  assert.equal(f(() => ({}))[0].dmg, 22); assert.equal(f((g, i) => (i < 45 ? { mz: 1 } : {})).length, 0)
})
test('落款（王）：走過的路每 1.1 公尺一字，往前走沒事，折回來會被炸', () => {
  const f = (back) => { const g = faceMove('inscribe', 9); g.boss.z = -9; put(g, -10, 6); return go(g, 60 * 7, (q, i) => { once(q); q.boss.x = 12; q.boss.z = -9; return back ? { mx: i < 100 ? 1 : i < 160 ? -1 : 0 } : { mx: i < 200 ? 1 : 0, mz: i < 200 || i > 330 ? 0 : -1 } }) }
  const a = f(false), n = of(a, 'glyph').length; assert.ok(n >= 12 && n < 26, `${n}`); assert.ok(of(a, 'glyph').every((e) => e.hostile)); assert.equal(of(a, 'glyphBoom').filter((e) => e.r === 1.1).length, n); assert.equal(of(a, 'hurt').length, 0); assert.ok(of(f(true), 'hurt').some((e) => e.dmg === 18))
})
test('捲軸牆：左右各一道，缺口 3.6；站著被掃到，走到缺口或翻滾穿得過', () => {
  const f = (cmd) => { const g = faceMove('scrolls', 8); put(g, -8, 0); go(g, 1); assert.equal(g.scrolls.length, 2); assert.deepEqual(g.scrolls.map((s) => s.dir).sort(), [-1, 1]); const s = g.scrolls.find((q) => q.dir === 1); s.gapZ = 5; const ev = go(g, 330, (q) => { once(q); q.boss.x = 10; q.boss.z = -9; return cmd(q, s) }); assert.equal(g.scrolls.length, 0); return of(ev, 'hurt') }
  assert.equal(f(() => ({}))[0].dmg, MOVES.scrolls.dmg); assert.equal(f((g, s) => ({ mz: g.player.z < s.gapZ - 0.2 ? 1 : 0 })).length, 0); assert.equal(f((g, s) => ({ roll: g.player.x - s.x < 1 && g.player.x > s.x, mx: g.player.x - s.x < 1 && g.player.x > s.x ? -1 : 0 })).length, 0)
})
test('墨潮：1.8 秒預告、四張紙頁，一張在五公尺內；紙頁上沒事，不在就一直扣', () => {
  for (const safe of [true, false]) {
    const g = faceMove('tide', 8); go(g, 1); assert.equal(g.tide.on, false); assert.equal(g.tide.pages.length, 4); const q = g.tide.pages.reduce((a, b) => (dist(a, g.player) < dist(b, g.player) ? a : b)); assert.ok(dist(q, g.player) < 5)
    let ev = go(g, 100, once); assert.equal(of(ev, 'hurt').length, 0); if (safe) put(g, q.x, q.z); else put(g, 14, 10); ev = go(g, 240, once); assert.equal(of(ev, 'tide')[0].on, true); assert.equal(g.tide, null)
    const h = of(ev, 'hurt'); if (safe) assert.equal(h.length, 0); else { assert.ok(h.length >= 6 && h.length <= 7); assert.ok(h.every((e) => e.dmg === MOVES.tide.dmg)) }
  }
})

test('除名：封住最常用的招，按了送 noCd；打滿 6% 解開，沒打八秒後解開', () => {
  const seal = () => { const g = faceMove('erase', 6, { phase: 2 }); g.player.log = [{ t: g.t, skill: 'bolt' }]; const ev = until(g, (q) => q.player.sealed, once, 120); assert.equal(of(ev, 'erase')[0].skill, 'bolt'); assert.equal(g.boss.seal, 1); g.boss.act = 'stun'; g.boss.stun = 99; return g }
  { const g = seal(); const ev = go(g, 5, { bolt: true, tx: 0, tz: -4 }); assert.equal(of(ev, 'cast').length, 0); assert.equal(of(ev, 'noCd')[0].skill, 'bolt'); assert.equal(of(go(g, 5, { rain: true }), 'cast')[0].skill, 'rain')
    damage(g, g.boss, g.boss.hpMax * 0.02, { source: 'x', noCrit: true }); go(g, 1); assert.ok(g.boss.seal > 0.6 && g.boss.seal < 0.7); damage(g, g.boss, g.boss.hpMax * 0.045, { source: 'x', noCrit: true }); const v = go(g, 1); assert.equal(of(v, 'unseal')[0].skill, 'bolt'); assert.equal(g.player.sealed, null); go(g, 30); assert.equal(of(go(g, 3, { bolt: true, tx: 0, tz: -4 }), 'cast')[0].skill, 'bolt') }
  { const g = seal(); go(g, 60 * 7); assert.ok(g.player.sealed); assert.equal(of(go(g, 70), 'unseal').length, 1) }
  { const g = seal(); g.boss.hp = 1; damage(g, g.boss, 9, { source: 'x' }); go(g, 20); assert.equal(g.phase, 'take'); assert.equal(g.player.sealed, null) }
})

const edict = () => { const g = room('pit', { names: ['toll', 'edict'] }); put(g, -6, 0); return g }
test('落款（奪來的）：走路留字，再按一次從第一個字依序炸，同一人最多吃四字，破盾', () => {
  const g = edict(), s = dummy(g, 'shield', -3, 0, { shield: true }); s.shieldUp = true; let ev = go(g, 1, { name2: true }); assert.deepEqual([of(ev, 'cast')[0].skill, of(ev, 'cast')[0].id], ['name2', 'edict']); assert.ok(g.player.cd.name2.again > 4.9)
  ev = go(g, 60, () => ({ mx: 1 })); const n = g.glyphs.length; assert.ok(n >= 5 && n <= 8, `${n}`); assert.ok(g.glyphs.every((k) => k.boomT === null)); for (let i = 1; i < n; i++) assert.ok(Math.abs(dist(g.glyphs[i], g.glyphs[i - 1]) - SKILLS.edict.step) < 0.02)
  assert.equal(of(ev, 'glyphBoom').length, 0); ev = go(g, 1, { name2: true }); assert.equal(of(ev, 'edictEnd')[0].n, n); assert.equal(g.player.cd.name2.again, 0); assert.ok(g.player.cd.name2.t > SKILLS.edict.cd - 2)
  ev.push(...go(g, 30)); assert.deepEqual(of(ev, 'glyphBoom').map((e) => e.n), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(dmgTo(ev, s.id, 'edict').length, 4); assert.equal(of(ev, 'shieldBreak').length, 1); assert.equal(g.glyphs.length, 0)
})
test('落款（奪來的）：五秒到自己炸；最多 28 字；冷卻 13 秒', () => {
  const g = edict(); go(g, 1, { name2: true }); let ev = go(g, 60 * 5 + 2); assert.equal(of(ev, 'edictEnd').length, 1); assert.equal(g.player.cd.name2.dur, 13)
  const h = edict(); castEdict(h, 'name2'); drain(h); for (let i = 0; i < 60; i++) { put(h, i % 2 ? -6 : 6, 0); go(h, 1) } assert.equal(h.glyphs.length, 28)
})
test('F 鍵：附近有裝備、門時只當 use；沒有就放第二個名；沒有第二個名就不出聲', () => {
  const F = { use: true, name2: true }
  { const g = edict(); g.phase = 'relic'; g.drops = [{ id: 1, relic: 'fork', x: -6, z: 1.7, t: 1, near: 0 }]; const ev = go(g, 3, F); assert.equal(of(ev, 'relic').length, 1); assert.equal(of(ev, 'cast').length, 0) }
  { const g = edict(); g.phase = 'relic'; g.drops = [{ id: 1, relic: 'fork', x: -6, z: 2.4, t: 1, near: 0 }]; const ev = go(g, 3, F); assert.equal(of(ev, 'relic').length, 0); assert.equal(of(ev, 'cast')[0].skill, 'name2') }
  { const g = edict(); g.phase = 'door'; g.doors = [{ id: 1, x: -6, z: 1.8, room: 'hold', reward: 'any', elite: false, near: 0 }]; const ev = go(g, 3, F); assert.equal(of(ev, 'enter').length, 1); assert.equal(of(ev, 'cast').length, 0) }
  { const g = room('pit'); put(g, -6, 0); const ev = go(g, 3, F); assert.equal(ev.length, 0) }
  { const g = edict(); const ev = go(g, 110, { name: true }); assert.equal(of(ev, 'cast')[0].id, 'toll'); assert.equal(of(ev, 'toll').length, 3) }
})

test('第二座：同種子可重播；五種打法都不會卡住；同場六十隻時每步仍然快', () => {
  const sig = (s) => { const g = createGame({ seed: s, at: 6 }), b = makeBot('mix', s), ev = []; for (let i = 0; i < 6000 && g.phase !== 'dead'; i++) { step(g, b(g)); ev.push(...drain(g)) } return JSON.stringify([ev, g.player.x, g.t]) }
  assert.equal(sig(4), sig(4)); assert.notEqual(sig(4), sig(5))
  for (const k of ['mix', 'fire']) { const r = run(k, 3, { at: 6, relics: ['fork', 'boots', 'mask'] }); assert.equal(r.timeout, false); assert.ok(r.tomb2) }
  const g = room('flood'); g.player.hpMax = g.player.hp = 1e9; for (let i = 0; i < 60; i++) spawn(g, ['inkling', 'inkling', 'ghoul', 'shield', 'binder'][i % 5], (i % 12) * 2 - 11, Math.floor(i / 12) * 3 - 7); drain(g)
  go(g, 120); const t = performance.now(); for (let i = 0; i < 600; i++) { step(g, { mx: Math.sin(i / 40), mz: Math.cos(i / 40) }); drain(g) } const ms = (performance.now() - t) / 600; assert.ok(ms < 2, `${ms.toFixed(2)} 毫秒`)
})

const OBJ = { inks: 'id x z r t dur', links: 'id a b x1 z1 x2 z2 t dur', glyphs: 'id x z t n boomT', scrolls: 'id x dir v gapZ gapW t dur' }
const EV = { tomb: 'n', water: 'rising', shock: 'pts self', shelfFall: 'id a len fire', split: 'id', inkBurn: '', link: 'id', linkCut: 'id', copied: 'skill', copyBreak: '', mine: 'skill', scrolls: '', tide: 'on', erase: 'skill', unseal: 'skill', glyph: 'n hostile', glyphBoom: 'r hostile n', edictEnd: 'n' }
test('契約：第二座的物件與事件都真的出現而且欄位齊全', () => {
  const so = new Set(), se = new Set()
  for (const [k, s, o] of [['mix', 1, { at: 6 }], ['mix', 2, { at: 7 }], ['stubborn', 3, { at: 'boss2' }], ['mix', 4, { at: 'boss2' }], ['mix', 5, { at: 'finale2' }], ['mash', 6, { at: 6 }]]) {
    const g = createGame({ seed: s, ...o }), b = makeBot(k, s)
    for (let i = 0; i < 9000 && g.phase !== 'dead' && g.phase !== 'win'; i++) {
      if (g.phase === 'wave' || g.phase === 'boss') g.player.hp = 100; step(g, b(g)); assert.ok(Number.isFinite(g.player.x + g.player.z + g.player.hp)); assert.notEqual(g.water, undefined); assert.notEqual(g.tide, undefined)
      for (const q in OBJ) for (const x of g[q]) { so.add(q); for (const f of OBJ[q].split(' ')) assert.notEqual(x[f], undefined, `${q}.${f}`) }
      for (const e of drain(g)) if (EV[e.type] !== undefined) { se.add(e.type); for (const f of ['x', 'z', ...EV[e.type].split(' ')]) if (f) assert.notEqual(e[f], undefined, `${e.type}.${f}`) }
    }
  }
  assert.deepEqual(Object.keys(EV).filter((e) => !se.has(e)), []); assert.deepEqual(Object.keys(OBJ).filter((e) => !so.has(e)), [])
  for (const m of ['quill', 'inscribe', 'copy', 'mine', 'scrolls', 'tide', 'erase']) assert.ok(MOVES[m].name && MOVES[m].desc); for (const k of ['inkling', 'binder', 'scribe']) assert.ok(KINDS[k].name && KINDS[k].desc); for (const r of ['flood', 'shelves', 'boss2']) assert.ok(ROOMS[r].name)
})
