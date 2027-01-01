// 房間與路線：node --test test/rooms.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, ROOMS, REWARDS, RELICS, COMBOS, SKILLS } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { dist, inPit, hitProps, boltProps, shove, confine, kill } from '../src/sim/core.js'
import { pickLoot, makeDoors, skillOf, lootSpots, clearSpot, LAMP } from '../src/sim/rooms.js'
import { makeBot } from './bot.mjs'
import { fiveRuns } from './balance.mjs'

const of = (ev, t) => ev.filter((e) => e.type === t)
function go(g, n, cmd) { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz } : cmd); ev.push(...drain(g)) } return ev }
const until = (g, ok, cmd, max = 1200) => { const ev = []; for (let i = 0; i < max && !ok(g); i++) ev.push(...go(g, 1, cmd)); assert.ok(ok(g), `${max} 步內沒等到（phase ${g.phase}）`); return ev }
/** 指定房型、不出怪的空場 */
function room(id, o) { const g = createGame({ seed: 5, at: 2, room: id, core: 'none', ...o }); g.batchIn = 1e9; drain(g); return g }
function dummy(g, kind, x, z, o = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = 9999; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; drain(g); return e }
const put = (g, x, z) => { const p = g.player; p.x = p.px = x; p.z = p.pz = z }
const TYPES = ['hall', 'pit', 'bells', 'hold', 'crypt']
/** 不打架，直接清掉這間 */
function wipe(g) { g.batchIn = 1e9; g.enemies = []; g.queue = []; g.batchIn = 0; g.batch = 99; g.room.sent = true; if (g.room.id === 'hold') g.room.goal = STEP2; for (const p of g.arena.props) if (p.kind === 'coffin') p.dead = true; return until(g, (q) => q.phase === 'relic', undefined, 30) }
const STEP2 = 1 / 60
function take(g, i = 0) { go(g, 1); const d = g.drops[i]; put(g, d.x, d.z); return until(g, (q) => q.phase === 'door', undefined, 200) }
function enter(g, i = 0) { const d = g.doors[i] || g.doors[0]; put(g, d.x, d.z); return until(g, (q) => q.phase !== 'door', undefined, 60) }

test('五種房型與獎賞都有名字說明；場地大小一樣、柱谷機關不同；機關欄位齊全', () => {
  for (const o of [...Object.values(ROOMS), ...Object.values(REWARDS)]) assert.ok(o.name && o.desc)
  assert.deepEqual(Object.keys(REWARDS), ['bolt', 'dash', 'rain', 'raise', 'roll', 'heal', 'any'])
  const seen = new Set()
  for (const id of TYPES) {
    const g = room(id), A = g.arena; assert.equal(g.room.id, id); assert.deepEqual([A.hw, A.hh], [15, 11]); seen.add(JSON.stringify([A.pillars, A.pits, A.props.map((p) => [p.kind, p.x, p.z])]))
    for (const p of A.props) for (const f of 'id kind x z r hp hpMax t cd dead'.split(' ')) assert.notEqual(p[f], undefined, f)
    assert.ok(clearSpot(g, g.player.x, g.player.z, 0.4), `${id} 入口被擋住`); for (const x of [-5, 5]) assert.ok(clearSpot(g, x, -9.8, 0.5), `${id} 門口被擋住`)
  }
  assert.equal(seen.size, 5)
  assert.equal(room('pit').arena.pits.length, 4); assert.equal(room('bells').arena.props.length, 4); assert.equal(room('crypt').room.goal, 6); assert.equal(room('hold').room.goal, 35)
})

test('一場的流程：清房、撿裝備、門才出現、五間、頭目；第 3、5 間有菁英；撿滿五件不重複', () => {
  for (const seed of [1, 2, 3, 4]) {
    const g = createGame({ seed, core: 'none' }), route = ['hall'], ev = [...drain(g)]; assert.equal(g.room.id, 'hall'); assert.equal(g.waveMax, 5)
    for (let n = 1; n <= 5; n++) {
      assert.equal(g.wave, n); assert.equal(g.room.elite, n === 3 || n === 5); const want = g.reward
      ev.push(...wipe(g)); assert.equal(g.doors.length, 0, '撿之前沒有門'); go(g, 1)
      assert.equal(g.drops.length, want === 'any' ? 3 : want === 'heal' ? 1 : 2)
      for (const d of g.drops) { assert.ok(clearSpot(g, d.x, d.z, 0.6)); for (const o of g.drops) if (o !== d) assert.ok(dist(o, d) > 2.5) }
      ev.push(...take(g)); assert.equal(g.player.relics.length, n); assert.equal(g.drops.length, 0)
      if (n < 5) {
        const [a, b] = g.doors; assert.equal(g.doors.length, 2); assert.deepEqual([a.x, b.x, a.z, b.z], [-5, 5, -10.2, -10.2])
        assert.notEqual(a.room, b.room); assert.notEqual(a.reward, b.reward); assert.notEqual(a.room, g.room.id); assert.equal(a.elite, n + 1 === 3 || n + 1 === 5)
        const to = { room: a.room, reward: a.reward }; ev.push(...enter(g)); assert.equal(g.phase, 'enter'); route.push(to.room)
        go(g, 20); assert.equal(g.wave, n, '前半還在舊房間'); const v = go(g, 10); assert.equal(of(v, 'room')[0].room, to.room); assert.equal(g.room.id, to.room); assert.equal(g.wave, n + 1); assert.equal(g.reward, to.reward)
        until(g, (q) => q.phase === 'wave', undefined, 60)
      } else { assert.equal(g.doors.length, 1); assert.equal(g.doors[0].room, 'boss'); enter(g); until(g, (q) => q.phase === 'bossIntro', undefined, 60); assert.equal(g.boss.kind, 'bellking') }
    }
    assert.equal(new Set(g.player.relics).size, 5); assert.equal(new Set(route).size > 2, true)
  }
})

test('門：站進去 0.35 秒或按 use；站外面不會走', () => {
  for (const way of ['walk', 'use', 'far']) {
    const g = createGame({ seed: 2 }); wipe(g); take(g); const d = g.doors[1]
    put(g, d.x, d.z + (way === 'walk' ? 1 : way === 'use' ? 1.8 : 3))
    if (way === 'far') { go(g, 100); assert.equal(g.phase, 'door'); continue }
    if (way === 'use') { go(g, 60); assert.equal(g.phase, 'door'); assert.equal(of(go(g, 1, { use: true }), 'enter')[0].room, d.room); continue }
    go(g, 12); assert.equal(g.phase, 'door'); go(g, 12); assert.equal(g.phase, 'enter')
  }
})

test('獎賞：指定那一招就掉那一招；補血回 35；只有還有貨的類別才會出現在門上', () => {
  for (const k of ['bolt', 'dash', 'rain', 'raise', 'roll']) for (let seed = 1; seed < 20; seed++) { const g = createGame({ seed }); assert.ok(pickLoot(g, k).filter((r) => skillOf(r) === k).length >= 1) }
  const g = createGame({ seed: 1 }); g.reward = 'heal'; g.player.hp = 40; const ev = wipe(g); assert.equal(of(ev, 'heal')[0].n, 35); assert.equal(g.player.hp, 75)
  for (let seed = 1; seed < 60; seed++) { const h = createGame({ seed }); h.shown = Object.keys(RELICS).filter((r) => skillOf(r) !== 'rain'); for (const d of makeDoors(h)) assert.ok(['rain', 'heal', 'any'].includes(d.reward), d.reward) }
  for (let seed = 1; seed < 60; seed++) { const h = createGame({ seed }); h.player.hp = 10; h.room.dark = true; assert.ok(makeDoors(h).every((d) => d.reward !== 'heal'), '燈滅了就沒有補血') }
})

test('掉落：同一場不重複、能湊共鳴時至少一件湊得起來、帶過的比較少出現', () => {
  const pairs = Object.values(COMBOS).map((c) => c.parts)
  for (let seed = 1; seed <= 150; seed++) {
    const g = createGame({ seed }), seen = []
    for (const k of [null, 'bolt', 'any', 'dash', 'rain']) {
      const own = g.player.relics, left = Object.keys(RELICS).filter((r) => !seen.includes(r) && !RELICS[r].tomb && !RELICS[r].lock && RELICS[r].skill !== 'stele'), fit = (r) => pairs.some((p) => p.includes(r) && p.some((q) => q !== r && own.includes(q))), can = left.some(fit)
      const L = pickLoot(g, k); for (const r of L) assert.ok(!seen.includes(r)); if (can) assert.ok(L.some(fit)); seen.push(...L); own.push(L[seed % L.length])
    }
  }
  const first = (last) => { let n = 0; for (let seed = 1; seed <= 400; seed++) if (pickLoot(createGame({ seed, last })).includes('fork')) n++; return n }
  assert.ok(first(['fork']) < first([]) * 0.7)
  { const g = createGame({ seed: 1 }); g.tomb = 2; const all = Object.keys(RELICS).filter((r) => !RELICS[r].lock && RELICS[r].skill !== 'stele'); g.shown = all; g.player.relics = all.slice(0, -1); assert.equal(pickLoot(g, 'any').length, 1, '貨不夠也不會壞') }
})

test('連打五場：組合重複不到一半，第五場 95% 以上還有新東西', () => {
  const F = Array.from({ length: 200 }, (_, i) => fiveRuns(i + 1)); assert.ok(Math.max(...F.map((o) => o.set)) <= 0.5); assert.ok(F.filter((o) => o.fresh).length >= 190)
})

test('斷橋：走路過不去，翻滾與斬行飛得過；停在谷上會推到岸邊', () => {
  const at = () => { const g = room('pit'); put(g, -6, 5.9); return g }
  { const g = at(); go(g, 120, () => ({ mz: -1 })); assert.ok(g.player.z > 5.2, `z ${g.player.z}`) }
  { const g = at(); go(g, 40, { roll: true, mz: -1 }); assert.ok(g.player.z < 2.8, `z ${g.player.z}`) }
  { const g = at(); go(g, 40, { dash: true, tx: -6, tz: -9 }); assert.ok(g.player.z < 2.8) }
  { const g = at(); g.player.z = 8.2; go(g, 30, { roll: true, mz: -1 }); const p = g.player; assert.ok(!inPit(g, p.x, p.z, -0.4), `停在 ${p.z}`); assert.ok(p.z > 5.2) }
  { const g = room('pit'); put(g, 2.5, 7); go(g, 100, () => ({ mz: -1 })); assert.ok(g.player.z < 2.8, '橋走得過去') }
})

test('斷橋：敵人會繞橋追過來，自己走不會掉；小怪被打下去就死、沒有屍體；菁英不會掉', () => {
  for (const kind of ['crawler', 'ghoul', 'shield', 'caster']) {
    const g = room('pit'); put(g, -9, 9); g.player.hp = 1e9; const E = [-12, 0, 12].map((x) => spawn(g, kind, x, -9)); let near = new Set(), ev = []
    for (let i = 0; i < 1500; i++) { g.player.inv = 1; ev.push(...go(g, 1)); for (const e of E) { if (dist(e, g.player) < 10.6 && e.z > -2) near.add(e.id) } }
    assert.equal(of(ev, 'fall').length, 0, `${kind} 自己掉下去`); assert.equal(near.size, 3, `${kind} 有人過不來`)
  }
  { const g = room('pit'), e = dummy(g, 'crawler', -6, 5.8); put(g, -6, 8.5); const k = g.kills; const ev = go(g, 40, (q, i) => (i ? {} : { dash: true, tx: -6, tz: 5 })); assert.equal(of(ev, 'fall').length, 1); assert.equal(of(ev, 'fall')[0].id, e.id); assert.equal(g.kills, k + 1); assert.equal(g.corpses.length, 0); assert.ok(!g.enemies.includes(e)) }
  { const g = room('pit'), e = dummy(g, 'ghoul', -6, 0), b = dummy(g, 'shield', 6, 0, { elite: true }); assert.equal(shove(g, e, 0, 4), false); drain(g); assert.equal(shove(g, b, 0, 4), true); assert.ok(!inPit(g, b.x, b.z)); const v = go(g, 2); assert.equal(of(v, 'fall').length, 0); assert.deepEqual(g.enemies, [b]) }
})

test('懸鐘：任何招都敲得響，震暈 3.5 公尺內 1.2 秒，冷卻 6 秒', () => {
  const g = room('bells'), b = g.arena.props[0], a = dummy(g, 'ghoul', b.x + 2.5, b.z), far = dummy(g, 'ghoul', b.x + 6, b.z)
  assert.equal(hitProps(g, { x: b.x, z: b.z, r: 1 }, 'rain', 7), 1); assert.equal(of(drain(g), 'bellHit')[0].id, b.id); assert.ok(Math.abs(a.stun - 1.2) < 1e-9); assert.equal(far.stun, 0)
  assert.equal(hitProps(g, { x: b.x, z: b.z, r: 1 }, 'dash', 30), 0); go(g, 340); assert.equal(hitProps(g, { x: b.x, z: b.z, r: 1 }, 'dash', 30), 0); go(g, 80); assert.equal(hitProps(g, { x0: b.x - 5, z0: b.z, x1: b.x + 5, z1: b.z, w: 0.1 }, 'bolt', 30), 1)
  assert.equal(boltProps(g).length, 4)
  { const h = room('bells'), q = h.arena.props[2], e = dummy(h, 'crawler', q.x + 3.6, q.z); put(h, q.x - 6, q.z); const ev = go(h, 1, { bolt: true, tx: q.x, tz: q.z }); assert.equal(of(ev, 'bellHit').length, 1); assert.ok(e.hp < 9999, '雷經過鐘再跳') }
})

test('棺列：雷打不動，斬行與火雨打得破；全破之後不再爬，清光才過', () => {
  const g = room('crypt'), c = g.arena.props[0]; put(g, c.x - 3, c.z)
  let ev = go(g, 60, { bolt: true, tx: c.x, tz: c.z }); assert.equal(c.hp, c.hpMax); hitProps(g, { x: c.x, z: c.z, r: 1 }, 'bolt', 50); assert.equal(c.hp, c.hpMax); assert.equal(of(drain(g), 'coffinHit').length, 0)
  put(g, c.x - 3, c.z); ev = go(g, 20, { dash: true, tx: c.x, tz: c.z }); assert.equal(of(ev, 'coffinHit').length, 1, '一刀只算一次'); assert.equal(c.hp, c.hpMax - SKILLS.dash.dmg)
  const hp = c.hp; put(g, c.x - 4, c.z); go(g, 200, { rain: true, tx: c.x, tz: c.z }); assert.ok(c.hp < hp - 30)
  const h = createGame({ seed: 4, at: 2, room: 'crypt' }); drain(h); let n = 0
  for (let i = 0; i < 700; i++) { h.player.inv = 1; n += of(go(h, 1), 'spawn').length } assert.ok(n > 20, `只爬出 ${n}`)
  for (const p of h.arena.props) hitProps(h, { x: p.x, z: p.z, r: 0.5 }, 'dash', 999); assert.equal(of(drain(h), 'coffinBreak').length, 6)
  go(h, 40); assert.equal(h.room.goal, 0); assert.equal(h.phase, 'wave'); h.player.inv = 9; assert.equal(of(go(h, 300), 'spawn').length, 0); h.enemies = []; go(h, 2); assert.equal(h.phase, 'relic')
})

test('守燈：敵人往燈走、會打燈；撐滿 35 秒小怪燒盡；燈滅敵人加快且要清光', () => {
  const g = createGame({ seed: 4, at: 2, room: 'hold' }); drain(g); const lamp = g.arena.props[0]; lamp.hp = lamp.hpMax = 1e6; let ev = []
  for (let i = 0; i < 60 * (LAMP.time + 3) && g.phase === 'wave'; i++) { put(g, 12, 9); g.player.inv = 1; ev.push(...go(g, 1)) }
  assert.ok(of(ev, 'lampHit').length > 5); assert.equal(g.phase, 'relic'); assert.ok(of(ev, 'die').some((e) => e.source === 'lamp')); assert.ok(Math.abs(g.room.t - LAMP.time) < 2)
  const h = createGame({ seed: 4, at: 2, room: 'hold' }); ev = []
  for (let i = 0; i < 60 * (LAMP.time + 8); i++) { put(h, 13, 9.5); h.player.inv = 1; ev.push(...go(h, 1)) }
  assert.equal(of(ev, 'lampOut').length, 1); assert.equal(h.room.dark, true); assert.equal(h.phase, 'wave', '還有敵人就還沒過'); for (const e of [...h.enemies]) kill(h, e, 0, 1, 1, 'x'); go(h, 3); assert.equal(h.phase, 'relic')
})

test('前三間教到盾屍與咒祭；開場 0.7 秒就有敵人', () => {
  for (const id of ['hall', 'pit', 'bells', 'hold', 'crypt']) for (const seed of [1, 2]) {
    const kinds = new Set()
    for (const n of [1, 2, 3]) { const g = createGame({ seed, at: n, room: n === 1 ? 'hall' : id }); let first = null; for (let i = 0; i < 40 * 60; i++) { g.player.inv = 1; g.player.hp = 100; for (const e of of(go(g, 1), 'spawn')) { kinds.add(e.kind); first ??= g.t } if (i % 60 === 0) for (const e of [...g.enemies]) if (i % 240 === 0) kill(g, e, 0, 1, 1, 'x') } assert.ok(first <= 0.8, `${first}`) }
    assert.ok(kinds.has('shield') && kinds.has('caster'), `${id}：${[...kinds]}`)
  }
})

test('五種房型機器人都走得完、不卡住；同種子可重播', () => {
  for (const id of TYPES) for (const at of [2, 5]) {
    const f = (seed) => { const g = createGame({ seed, at, room: id }), b = makeBot('mix', seed), ev = []; for (let i = 0; i < 150 * 60 && g.phase !== 'dead' && g.phase !== 'enter'; i++) { step(g, b(g)); if (g.phase === 'wave') g.player.hp = Math.max(g.player.hp, 60); ev.push(...drain(g)) } return [g.phase, JSON.stringify([ev, g.player])] }
    const a = f(3); assert.equal(a[0], 'enter', `${id} 第 ${at} 間卡在 ${a[0]}`); if (at === 2) assert.equal(a[1], f(3)[1])
  }
})

test('盾屍正面直接吃鏈雷會彈回一發魂彈；打背面、或雷跳過去的不會', () => {
  const f = (face, first) => { const g = room('hall'); put(g, 0, 0); if (first) dummy(g, 'crawler', 3, 0); const s = dummy(g, 'shield', first ? 6 : 4, 0); s.a = face; go(g, 1, { bolt: true, tx: first ? 3 : 4, tz: 0 }); return g }
  const g = f(-Math.PI / 2); assert.equal(g.shots.length, 1); assert.ok(g.shots[0].vx < 0); const ev = go(g, 60); assert.equal(of(ev, 'hurt').length, 1)
  assert.equal(f(Math.PI / 2).shots.length, 0); assert.equal(f(-Math.PI / 2, true).shots.length, 0)
})

test('斷橋：站在橋頭角落的敵人不會卡住（種子 3047 的真實卡點）', () => {
  for (const kind of ['caster', 'crawler', 'shield', 'ghoul']) for (const [x, z, sx] of [[1.2957, 2.3455, -12.7], [3.7, 2.3455, 12.7], [-3.7, -2.3455, -12.7], [-1.3, -2.3455, 12.7]]) {
    const g = room('pit'); put(g, sx, z > 0 ? 1.8 : -1.8); const e = spawn(g, kind, x, z); e.x = x; e.z = z; const d0 = dist(e, g.player)
    let near = d0; /* 咒祭出招較久、走得慢，給到 520 格 */ for (let i = 0; i < 520; i++) { g.player.inv = 1; put(g, sx, z > 0 ? 1.8 : -1.8); go(g, 1); near = Math.min(near, dist(e, g.player)) } assert.ok(near < 10.6 || near < d0 - 2, `${kind} ${x},${z} 卡在 ${near.toFixed(1)} 公尺`)
  }
})

test('斷橋：火浪、拖屍鉤、灰燼冠、斬行擊退把小怪弄到谷邊就會掉；菁英不會', () => {
  const live = (g, kind, x, z, o) => { const e = dummy(g, kind, x, z, o); return e }
  const fell = (relics, cmd, spots, n = 260, o) => { const g = room('pit', { relics }); go(g, 1); put(g, -6, 9.5); const E = spots.map(([k, x, z]) => live(g, k, x, z, o)); const ev = go(g, n, (q, i) => { q.player.inv = 1; return cmd(q, i) }); return [of(ev, 'fall').length, E.length] }
  const row = ['crawler', 'ghoul', 'shield', 'caster', 'crawler'].map((k, i) => [k, -8 + i, 6.6])
  const wave = (q, i) => (i ? {} : { rain: true, tx: -6, tz: 0 })
  assert.deepEqual(fell(['wave'], wave, row), [5, 5], '火浪'); assert.equal(fell(['wave'], wave, [['ghoul', -6, 6.6]], 260, { elite: true })[0], 0)
  assert.ok(fell(['crown'], (q, i) => (i ? {} : { rain: true, tx: -6, tz: 4 }), [['ghoul', -7, 6.6], ['ghoul', -5, 6.6], ['crawler', -6, 6.8]], 330)[0] >= 3, '灰燼冠')
  // 鉤：飛越裂谷時拖著走，終點貼在谷邊的會掉
  { const g = room('pit', { relics: ['hook'] }); put(g, -6, 9.4); const E = [dummy(g, 'shield', -6, 7.6), dummy(g, 'ghoul', -6.4, 7.2)]; for (const e of E) e.shieldUp = false; const ev = go(g, 60, (q, i) => { q.player.inv = 1; return i ? {} : { dash: true, tx: -6, tz: -9 } }); assert.ok(of(ev, 'hook').length); assert.equal(of(ev, 'fall').length + E.filter((e) => g.enemies.includes(e) && !inPit(g, e.x, e.z, -0.3)).length, 2, '不是掉下去就是站在岸上') }
  for (const k of ['crawler', 'ghoul', 'caster']) assert.equal(fell([], (q, i) => (i ? {} : { dash: true, tx: -6, tz: 5 }), [[k, -6, 5.75]], 60)[0], 1, `斬行打 ${k}`)
})
