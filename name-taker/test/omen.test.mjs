// 墓相與整張撕下（docs/omen.md）：node --test test/omen.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, OMENS, TORN, CORES, RELICS, ROOMS, grudgeOf } from '../src/sim/index.js'
import { OMEN, nextOmens, omen, sendGuard } from '../src/sim/omen.js'
import { OATH } from '../src/sim/oath.js'
import { TEAR, gainTorn, loseTorn, dropPlate, stat } from '../src/sim/torn.js'
import { gainCore } from '../src/sim/cores.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall } from '../src/sim/player.js'
import { dist, hyp, kill, hitProps, inPit } from '../src/sim/core.js'
import { tombDoor, makeDoors, pickLoot, lootSpots, clearSpot, DOOR, LAMP } from '../src/sim/rooms.js'
import { makeBot, tearChoice } from './bot.mjs'

const SIGNS = Object.keys(OMENS), IDS = Object.keys(TORN), FIELD = ['hall', 'pit', 'bells', 'hold', 'crypt', 'flood', 'shelves', 'mirror', 'crumble']
const of = (ev, t) => ev.filter((e) => e.type === t), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s), lost = (e) => e.hpMax - e.hp
const go = (g, n, cmd = {}) => { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : cmd); ev.push(...drain(g)) } return ev }
const tap = (g, k, at, n = 1) => { const c = { tx: at.x, tz: at.z }; return [...go(g, 1, { ...c, [k]: true }), ...go(g, n - 1, c)] }
const put = (g, x, z) => { const p = g.player; p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = p.kx = p.kz = 0 }
/** 空房，不會自己來敵人 */
function room(o = {}) { const g = createGame({ seed: 5, at: 2, room: 'hall', core: 'none', ...o }); g.batchIn = 1e9; if (!o.keep) g.arena.pillars = []; put(g, 0, 0); drain(g); return g }
function dummy(g, kind, x, z, o = {}) { const e = spawn(g, kind, x, z, o); if (o.hp !== 0) e.hp = e.hpMax = o.hp ?? 9999; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; e.shieldUp = !!o.up; drain(g); return e }
/** 王站著不出手 */
function court(at, o = {}) { const g = createGame({ seed: 3, at, core: 'none', ...o }); for (let i = 0; i < 400 && g.phase !== 'boss'; i++) step(g, {}); g.boss.stun = 1e9; g.player.hp = g.player.hpMax = 1e6; drain(g); return g }
const whole = (ids, o = {}) => room({ torn: [].concat(ids), wholes: [].concat(ids), ...o })

// ── 墓相：哪一條 ──
test('不給墓相：g.omen 是 null、一扇墓門，亂給的 id 當作沒有', () => {
  for (const o of [undefined, null, 'nope', 'toString']) { const g = createGame({ seed: 4, omen: o }); assert.equal(g.omen, null); assert.deepEqual(g.omens, []); assert.equal(of(drain(g), 'omen').length, 0); const D = tombDoor(g); assert.equal(D.length, 1); assert.equal('omen' in D[0], false); assert.equal(D[0].x, DOOR.x) }
})
test('roll：同種子同一條、不抽亂數、不同種子六條都會遇到；開場在 room 之後送一次', () => {
  const seen = new Set(); for (let seed = 1; seed <= 60; seed++) { const a = createGame({ seed, omen: 'roll' }), b = createGame({ seed, omen: 'roll' }); assert.equal(a.omen, b.omen); assert.deepEqual(a.omens, [a.omen]); seen.add(a.omen); const rs = a.rs; nextOmens(a, 2); tombDoor(a); assert.equal(a.rs, rs) }
  assert.equal(seen.size, 6)
  for (const at of [1, 6, 9]) { const t = drain(createGame({ seed: 8, at, omen: 'dark' })).map((e) => e.type); assert.equal(t.filter((q) => q === 'omen').length, 1); assert.ok(t.indexOf('omen') > t.indexOf('room')) }
  for (const at of ['boss', 'finale2', 'boss3']) assert.equal(of(drain(createGame({ at, omen: 'knell' })), 'omen')[0].id, 'knell')
})
test('墓門兩扇：墓相、房型、菁英都不同，走過的不再出現；走進去就換成那條', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = createGame({ seed, omen: 'roll', core: 'none' })
    for (const [n, want] of [[5, ['flood', 'shelves']], [8, ['mirror', 'crumble']]]) {
      g.wave = n; g.phase = 'door'; g.doors = tombDoor(g); const D = g.doors; assert.deepEqual(D.map((d) => d.room), want); assert.notEqual(D[0].omen, D[1].omen)
      for (const d of D) { assert.ok(SIGNS.includes(d.omen) && !g.omens.includes(d.omen)); assert.equal(d.elite, d.omen === 'guard'); assert.equal(!!d.boss, d.elite) }
      const d = D[seed % 2]; drain(g); put(g, d.x, d.z + 0.3); const ev = go(g, 90); assert.equal(g.omen, d.omen); assert.equal(g.omens.at(-1), d.omen); assert.equal(g.room.id, d.room); assert.equal(of(ev, 'omen').length, 1); assert.ok(ev.findIndex((e) => e.type === 'omen') > ev.findIndex((e) => e.type === 'room')); assert.equal(g.room.elite, d.omen === 'guard'); g.enemies = []; g.queue = []; g.player.hp = 100
    }
    assert.equal(new Set(g.omens).size, 3)
  }
  for (let seed = 1; seed <= 40; seed++) { const g = createGame({ seed, at: 6, room: 'shelves', omen: 'dark' }); assert.ok(makeDoors(g).every((d) => d.room !== 'shelves'), '剛打完書牆，下一間不會又是書牆') }
})

// ── 爆骨 ──
test('爆骨：大的死後 1.1 秒炸，敵人 45、王 15、主角 12；爬屍不炸；起屍叫走就不炸', () => {
  const g = room({ omen: 'bones' }), a = dummy(g, 'ghoul', 6, 0, { hp: 1 }), b = dummy(g, 'statue', 7.5, 0); put(g, 5, 0); const hp = g.player.hp
  kill(g, dummy(g, 'crawler', -6, 0), 0, 1, 1, 'bolt'); assert.equal(g.warns.length, 0); kill(g, a, 0, 1, 1, 'bolt'); drain(g); assert.equal(g.warns.length, 1); assert.ok(g.warns[0].bones)
  let ev = go(g, 60); assert.equal(of(ev, 'boneBlast').length, 0); ev = go(g, 10); assert.equal(of(ev, 'boneBlast')[0].r, OMEN.bones.r); assert.equal(lost(b), 45); assert.equal(src(ev, 'bones').length, 1); assert.equal(hp - g.player.hp, 12)
  const k = court('boss', { omen: 'bones' }); k.boss.stun = 0; k.boss.act = 'spawn'; k.boss.actT = -1e9; const B = k.boss.hp; kill(k, dummy(k, 'shield', k.boss.x + 1.5, k.boss.z), 0, 1, 1, 'bolt'); put(k, 12, 9); go(k, 75); assert.equal(B - k.boss.hp, 15)
  const r = room({ omen: 'bones' }); kill(r, dummy(r, 'ghoul', 3, 0), 0, 1, 1, 'bolt'); r.corpses[0].used = true; ev = go(r, 90); assert.equal(of(ev, 'boneBlast').length, 0); assert.equal(of(ev, 'graveCalm').length, 1)
})
test('爆骨：會連鎖、同時最多十個；跟墓誌〈不瞑〉只炸一次；清完就不炸', () => {
  const g = room({ omen: 'bones', oath: 1 }); put(g, -12, 9); g.player.sealed = null; for (let i = 0; i < 4; i++) { const e = dummy(g, 'ghoul', i * 2.5, 0, { hp: 30 }); if (!i) kill(g, e, 0, 1, 1, 'bolt') }
  assert.equal(g.warns.filter((w) => w.grave).length, 0); const ev = go(g, 300); assert.equal(of(ev, 'boneBlast').length, 4); assert.equal(g.kills, 4)
  const h = room({ omen: 'bones' }); for (let i = 0; i < 14; i++) kill(h, dummy(h, 'ghoul', i - 7, 5), 0, 1, 1, 'bolt'); assert.equal(h.warns.length, 10)
  h.batch = 99; h.batchIn = 0; go(h, 3); assert.equal(h.phase, 'relic'); assert.equal(of(go(h, 90), 'boneBlast').length, 0)
})
// ── 喪鐘 ──
test('喪鐘：每 9 秒一口，底下的敵人吃 40；墓誌也有落鐘時只照墓誌的落，一樣砸人', () => {
  const g = room({ omen: 'knell' }), e = dummy(g, 'statue', 0.5, 0); g.player.hp = g.player.hpMax = 1e6; let ev = go(g, 60 * 26); assert.equal(of(ev, 'tollDrop').length, 3); assert.equal(lost(e), 120); assert.ok(of(ev, 'hurt').every((h) => h.dmg === OATH.knell.dmg))
  const o = room({ omen: 'knell', oath: 4 }), q = dummy(o, 'statue', 0.5, 0); o.player.hp = o.player.hpMax = 1e6; o.oathS.sent = true; ev = go(o, 60 * 19 + 30); assert.equal(of(ev, 'tollDrop').length, 3); assert.equal(lost(q), 120)
  const n = room({ oath: 4 }), m = dummy(n, 'statue', 0.5, 0); n.oathS.sent = true; go(n, 60 * 8); assert.equal(lost(m), 0, '沒有墓相：不砸敵人')
})
test('喪鐘多兩口鐘、開棺多兩具棺：站得住，不擋門、入口、橋、書堆；懸鐘、棺列不加；掉落四件也排得下', () => {
  for (const [sign, kind, skip] of [['knell', 'bell', 'bells'], ['coffin', 'coffin', 'crypt']]) for (const id of Object.keys(ROOMS)) for (let seed = 1; seed <= 12; seed++) {
    const king = id.startsWith('boss'), g = createGame({ seed, at: king ? id : 2 + (seed % 9), room: king ? undefined : id, omen: sign }), L = g.arena.props.filter((q) => q.hung), A = g.arena; assert.equal(L.length, id === skip ? 0 : 2, id)
    for (const q of L) {
      assert.equal(q.kind, kind); assert.ok(!inPit(g, q.x, q.z, -q.r)); assert.ok(q.z > -2 || Math.abs(Math.abs(q.x) - DOOR.x) > q.r + 1, `${id} 擋在門前`); assert.ok(hyp(Math.abs(q.x) - DOOR.x, q.z - DOOR.z) > DOOR.r + 2 && hyp(q.x, q.z - 8.6) > 3)
      for (const o of [...A.pillars, ...A.props]) if (o !== q) assert.ok(dist(o, q) > o.r + q.r + 0.9, `${id} 擠在一起`); for (const b of A.bridges) assert.ok(Math.abs(b.x - q.x) > b.w / 2 + 0.9 || Math.abs((b.z0 + b.z1) / 2 - q.z) > 3)
    }
    if (!king) for (const at of [{ x: 0, z: 0 }, { x: 9, z: -7 }, { x: -10, z: 8 }]) for (const s of lootSpots(g, at, 4)) assert.ok(clearSpot(g, s.x, s.z), `${id} 四件`)
  }
  const g = court('boss', { omen: 'knell' }), b = g.arena.props[0]; hitProps(g, { x: b.x, z: b.z, r: 1 }, 'dash', 10); assert.equal(of(drain(g), 'bellHit').length, 1); go(g, 60 * 7); assert.equal(b.cd, 0, '王的房間裡鐘也會冷卻')
})
// ── 照影 ──
test('照影：每種房型都有倒影，每批混兩個蒙面的、場上最多四個；王的房間只有倒影', () => {
  for (const id of FIELD) { const g = createGame({ seed: 2, at: 2, room: id, omen: 'shade', core: 'none' }); assert.ok(g.mirror, id); let n = 0, top = 0; g.player.hp = g.player.hpMax = 1e7; go(g, 60 * 30, () => { top = Math.max(top, g.enemies.filter((e) => e.veiled).length); n ||= top; return {} }); assert.ok(n && top <= 4, `${id} ${top}`) }
  const b = court('boss', { omen: 'shade' }); assert.ok(b.mirror); b.boss.stun = 0; go(b, 60 * 20); assert.ok(!b.enemies.some((e) => e.veiled)); assert.equal(room({ omen: 'dark' }).mirror, null)
  const g = room({ omen: 'shade' }), e = dummy(g, 'ghoul', -4, 0, { veiled: true }); put(g, 4, 2); tap(g, 'bolt', { x: 4, z: 0 }, 5); assert.ok(lost(e) > 0, '倒影打得傷')
})
// ── 熄燈 ──
test('熄燈：敵人快一成半，燈滅了取大的；每次掉落多一件，開場與核心不變', () => {
  const run = (o, dark) => { const g = room({ keep: true, ...o }); g.arena.pillars = []; if (dark) g.room.dark = true; const e = spawn(g, 'crawler', -14, 0); e.sp = 1; e.x = e.px = -14; put(g, 12, 0); go(g, 34); const x = e.x; go(g, 30); return e.x - x }
  const a = run({}), b = run({ omen: 'dark' }), c = run({}, true), d = run({ omen: 'dark' }, true); assert.ok(Math.abs(b / a - 1.15) < 0.01, `${b / a}`); assert.ok(Math.abs(c / a - LAMP.dark) < 0.01); assert.ok(Math.abs(d / c - 1) < 1e-6)
  for (const core of ['none', 'solo']) for (const [r, n] of [['any', 4], ['bolt', 3], ['heal', 2]]) { const g = createGame({ seed: 6, at: 3, core, omen: 'dark' }); assert.equal(pickLoot(g, r).length, n); assert.equal(pickLoot(createGame({ seed: 6, at: 3, core: 'none' }), r).length, n - 1) }
  const g = createGame({ seed: 6, omen: 'dark', boons: { pick: 1 } }); go(g, 2); assert.equal(g.drops.length, 3); const h = room({ omen: 'dark', core: null }); h.reward = 'any'; h.batch = 99; h.batchIn = 0; go(h, 5); assert.ok(h.drops.length === 3 && h.drops[0].core)
})
// ── 開棺 ──
test('開棺：波次還沒完時爬出人，出完就不爬，不打破也能過關；太多人就停', () => {
  const g = room({ omen: 'coffin' }); g.batchIn = 1e9; go(g, 60 * 8); assert.ok(g.enemies.length >= 2); g.enemies = []; g.queue = []; g.batch = 99; const n = g.nid; go(g, 60 * 20); assert.equal(g.enemies.length, 0); assert.equal(g.nid, n); g.batchIn = 0; go(g, 3); assert.equal(g.phase, 'relic'); assert.ok(g.arena.props.every((q) => !q.dead))
  const h = room({ omen: 'coffin' }); for (let i = 0; i < OMEN.coffin.cap; i++) dummy(h, 'crawler', 0, -8); go(h, 60 * 12); assert.equal(h.enemies.length, OMEN.coffin.cap)
  const k = court('boss2', { omen: 'coffin' }); go(k, 60 * 9); assert.ok(k.enemies.length > 1); const f = createGame({ seed: 3, at: 'finale', omen: 'coffin' }); assert.equal(f.arena.props.length, 2)
})
test('打破石棺：爬出兩具亡僕、回 4 血，棺列房的也算；沒有這條墓相就沒有', () => {
  for (const [o, want] of [[{ omen: 'coffin' }, 2], [{ omen: 'coffin', room: 'crypt' }, 2], [{ omen: 'dark', room: 'crypt' }, 0]]) { const g = room(o), q = g.arena.props[0]; g.player.hp = 50; hitProps(g, { x: q.x, z: q.z, r: 1 }, 'rain', 999); assert.ok(q.dead); assert.equal(g.thralls.length, want); assert.equal(g.player.hp, 50 + want * 2); assert.ok(g.thralls.every((t) => dist(t, q) < 2.5)) }
})
// ── 守靈 ──
test('守靈：每間都有菁英；王六成血以下進來一位，名牌到門開時可以撕；第三座墓那位不掉牌', () => {
  const g = createGame({ seed: 3, at: 2, omen: 'guard' }); assert.ok(g.room.elite); assert.ok(makeDoors(g).every((d) => d.elite && d.boss))
  for (const at of ['boss', 'boss2', 'boss3']) {
    const b = court(at, { omen: 'guard' }), n = b.met.length; go(b, 30); assert.equal(b.enemies.length, 1); b.boss.hp = b.boss.hpMax * 0.59; go(b, 40); const e = b.enemies.find((q) => q.elite); assert.ok(e, at); assert.equal(b.met.length, n + 1); go(b, 60); assert.equal(b.enemies.filter((q) => q.elite).length, 1)
    b.boss.hp = 0; b.boss.fall = true; go(b, 3); assert.equal(b.phase, 'take'); assert.equal(b.plates.length, at === 'boss3' ? 0 : 1); if (at === 'boss3') continue
    assert.equal(b.plates[0].ready, false); b.phase = 'finale'; b.boss = null; b.enemies = []; b.finaleLeft = 0; go(b, 70); assert.equal(b.phase, 'door'); assert.ok(b.plates[0].ready); put(b, b.plates[0].x, b.plates[0].z); go(b, 60); assert.equal(b.tear?.kind, e.kind)
  }
  const b = court('boss', { omen: 'guard' }); sendGuard(b, { x: 5, z: 0 }); b.boss.hp = 0; b.boss.fall = true; go(b, 60); assert.ok(!b.enemies.some((e) => e.elite), '王倒下時還在路上的就不來了')
})

// ── 整張撕下 ──
test('整張撕：g.whole 為真才有效；事件多帶 whole；帶進場與丟掉都同步', () => {
  for (const [on, want] of [[true, ['brand']], [false, []]]) { const g = room({ whole: on }); dropPlate(g, { x: 0, z: 0, kind: TORN.brand.kind }); g.batch = 99; g.batchIn = 0; go(g, 3); g.drops = []; put(g, g.plates[0].x, g.plates[0].z); go(g, 60); assert.ok(g.tear); const ev = go(g, 1, { tear: { id: 'brand', drop: null, whole: true } }); assert.deepEqual(g.player.torn, ['brand']); assert.deepEqual(g.player.whole, want); assert.equal(!!of(ev, 'torn')[0].whole, on) }
  const g = room({ torn: ['volley', 'hounds'], wholes: ['hounds', 'brand'] }); assert.deepEqual(g.player.whole, ['hounds']); assert.deepEqual(grudgeOf(g), [TORN.hounds.kind]); loseTorn(g, 'hounds'); assert.deepEqual(g.player.whole, []); assert.deepEqual(grudgeOf(g), []); assert.equal(of(drain(g), 'dropTorn').length, 1)
  const t = whole(['brand']); gainCore(t, 'solo'); assert.deepEqual(t.player.whole, [], '主力招變成核心的：名走，怨也走')
  const b = room({ whole: true }); b.tear = { kind: 'ghoul', plate: {} }; assert.equal(tearChoice(b, null, true).whole, true); assert.equal('whole' in tearChoice(b), false)
})
test('同一位兩個名都整張撕，怨只算一份；丟一個還在，兩個都丟才走', () => {
  for (const kind of ['ghoul', 'shield', 'caster']) { const L = IDS.filter((t) => TORN[t].kind === kind), g = room(); if (L.length < 2 || TORN[L[0]].skill === TORN[L[1]].skill) continue; for (const t of L) gainTorn(g, t, true, true); assert.deepEqual(grudgeOf(g), [kind]); const m = g.player.cd.roll.max; loseTorn(g, L[0]); assert.deepEqual(grudgeOf(g), [kind]); assert.equal(g.player.cd.roll.max, m); loseTorn(g, L[1]); assert.deepEqual(grudgeOf(g), []); assert.equal(g.player.cd.roll.max, 2) }
})
const HUNGRY = IDS.find((t) => TORN[t].kind === 'ghoul'), RUSTY = IDS.find((t) => TORN[t].kind === 'shield'), HAUNTED = IDS.find((t) => TORN[t].kind === 'caster')
test('餓：每秒 0.8、不低於 25、殺一個補 0.5；不算受傷；只在打的時候；丟掉就停', () => {
  const g = whole(HUNGRY); let ev = go(g, 601); assert.equal(g.player.hp, 92); assert.equal(of(ev, 'hurt').length, 0); assert.equal(of(ev, 'grudgeHunger').length, 1); assert.ok(Number.isInteger(g.player.hp))
  for (let i = 0; i < 12; i++) kill(g, dummy(g, 'crawler', 9, 9), 0, 1, 1, 'bolt'); go(g, 1); assert.equal(g.player.hp, 97); g.player.hp = 26; go(g, 300); assert.equal(g.player.hp, 25); g.player.hp = 5; go(g, 120); assert.equal(g.player.hp, 5, '比 25 低也不會被補上來')
  g.player.hp = g.player.hpMax; for (let i = 0; i < 10; i++) kill(g, dummy(g, 'crawler', 9, 9), 0, 1, 1, 'bolt'); go(g, 1); assert.equal(g.player.hp, g.player.hpMax)
  g.player.hp = 60; g.phase = 'door'; go(g, 120); assert.equal(g.player.hp, 60); g.phase = 'wave'; loseTorn(g, HUNGRY); go(g, 120); assert.equal(g.player.hp, 60)
})
test('不退：翻滾次數不變、回得慢三成五；跟掘墓人、強化、滾骨先後拿都算得回來', () => {
  for (const o of [{}, { start: 'digger' }, { boons: { roll: 1 } }, { start: 'digger', boons: { roll: 1 } }]) for (const core of [null, 'before', 'after']) {
    const base = room(o), g = room(o); if (core) gainCore(base, 'tumble'); if (core === 'before') gainCore(g, 'tumble'); gainTorn(g, RUSTY, true, true); if (core === 'after') gainCore(g, 'tumble')
    const a = base.player.cd.roll, c = g.player.cd.roll; assert.equal(c.max, a.max); assert.ok(Math.abs(c.dur - a.dur * 1.35) < 1e-9); assert.ok(c.n <= c.max)
    go(g, 1, { roll: true, mx: 1 }); go(g, 60); assert.ok(c.n < c.max); go(g, 60 * 7); assert.equal(c.n, c.max); loseTorn(g, RUSTY); assert.equal(c.max, a.max); assert.equal(c.dur, a.dur); go(g, 60 * 7); assert.equal(c.n, a.max)
  }
})
test('念：每 6.5 秒從最遠的牆邊三顆魂彈，先亮 0.9 秒；死因是 grudge；打完就停', () => {
  const g = whole(HAUNTED); put(g, 10, 2); let ev = go(g, 60 * 6.5 + 1); const c = of(ev, 'grudgeCast'); assert.equal(c.length, 1); assert.ok(c[0].x < -14 && c[0].dur === 0.9); assert.equal(g.shots.length, 0); ev = go(g, 56); assert.equal(g.shots.length, 3); assert.ok(g.shots.every((s) => s.by === 'grudge')); g.player.hp = 1; ev = go(g, 60 * 6); assert.equal(g.deadBy, 'grudge')
  const h = whole(HAUNTED); ev = go(h, 60 * 25); assert.equal(of(ev, 'grudgeCast').length, 3); h.phase = 'door'; h.shots = []; assert.equal(of(go(h, 60 * 20), 'grudgeCast').length, 0)
})
test('唸彈整張：16 顆、1.1 秒、左右兩排', () => {
  const g = whole('volley'), ev = tap(g, 'rain', { x: 0, z: -9 }, 70), S = of(ev, 'volleyShot'); assert.equal(S.length, 16); assert.equal(S.filter((s) => s.x > 0.3).length, 8); assert.equal(S.filter((s) => s.x < -0.3).length, 8); assert.equal(of(tap(room({ torn: ['volley'] }), 'rain', { x: 0, z: -9 }, 70), 'volleyShot').length, 9)
})
test('咒圈整張：旁邊人最多的兩處再炸、七成、不再連鎖；沒人就左右各一圈', () => {
  const g = whole('brand'), a = dummy(g, 'statue', 0, -6), b = dummy(g, 'statue', 5, -6), ev = tap(g, 'bolt', a, 120), B = of(ev, 'brandBoom'); assert.equal(B.length, 3); assert.equal(B.filter((e) => e.whole).length, 2); assert.ok(B.some((e) => e.whole && Math.abs(e.x - b.x) < 1)); assert.equal(lost(b), Math.round(TEAR.brand.dmg * 0.7)); assert.equal(g.brands.length, 0)
  const e = whole('brand'), L = of(tap(e, 'bolt', { x: 0, z: -6 }, 90), 'brandBoom').filter((q) => q.whole).map((q) => Math.round(q.x * 10) / 10).sort(); assert.deepEqual(L, [-2.5, 2.5])
})
test('撲咬整張：落地後外圈六成、往外推，中間打過的不重複', () => {
  const g = whole('pounce'), a = dummy(g, 'statue', 0, -5), b = dummy(g, 'statue', 4, -5), ev = tap(g, 'dash', { x: 0, z: -5 }, 60); assert.equal(of(ev, 'pounceWave')[0].r, 4.6); assert.equal(lost(a), TEAR.pounce.dmg); assert.equal(lost(b), Math.round(TEAR.pounce.dmg * 0.6)); assert.ok(b.x > 4.1); assert.equal(g.gales.length, 0)
  assert.equal(of(tap(room({ torn: ['pounce'] }), 'dash', { x: 0, z: -5 }, 60), 'pounceWave').length, 0)
})
test('屍犬整張 7 隻、上限 9、撲 2 公尺；屍盾整張前後兩排、上限 10', () => {
  for (const [k, n, max] of [['hounds', 7, 9], ['phalanx', 6, 10]]) { const g = whole(k); tap(g, 'raise', { x: 0, z: -3 }, 3); assert.equal(g.thralls.length, n); const h = whole(k); for (let i = 0; i < 9; i++) kill(h, dummy(h, 'crawler', i * 0.3 - 1, -3), 0, 1, 1, 'bolt'); tap(h, 'raise', { x: 0, z: -3 }, 3); assert.equal(h.thralls.length, max)
    if (k === 'phalanx') { const z = g.thralls.map((t) => Math.round(t.z * 10) / 10); assert.equal(new Set(z).size, 2); const z0 = g.thralls.map((t) => t.z); go(g, 40, { tx: 0, tz: -9 }); tap(g, 'raise', { x: 0, z: -9 }, 30); assert.ok(g.thralls.every((t, i) => t.z < z0[i] - 3), '兩排一起走') } else { go(g, 40); assert.ok(of(tap(g, 'raise', { x: 0, z: -9 }, 40), 'houndBite').every((e) => e.r === 2)) } }
})
test('頂盾整張：衝 10 公尺、砸開 3.6', () => { const g = whole('bulwark'); put(g, -9, 0); const ev = tap(g, 'dash', { x: 9, z: 0 }, 60); assert.ok(Math.abs(g.player.x - 1) < 0.5, `${g.player.x}`); assert.equal(of(ev, 'bulwarkBash')[0].r, 3.6); assert.equal(stat(g, 'bulwark').dmg, TEAR.bulwark.dmg) })

// ── 放在一起跑 ──
/** 檢查每個數字都正常 */
const sane = (g, why) => { const p = g.player; for (const v of [p.x, p.z, p.hp, p.cd.roll.t]) assert.ok(Number.isFinite(v), why); for (const e of g.enemies) assert.ok(Number.isFinite(e.x + e.z + e.hp), why) }
/** 打不死的機器人打完這間（或這位王與屍潮）：回傳幾秒 */
function clears(o, why, max = 240) {
  const g = createGame({ names: ['toll', 'edict'], ...o }), b = makeBot('mix', o.seed, 0.22, { torn: 'none' }), wave = g.wave, deep = ['door', 'win']
  for (let i = 0; i < max * 60; i++) { g.player.hp = g.player.hpMax; step(g, b(g)); for (const e of drain(g)) if (e.type === 'hit') assert.ok(Number.isFinite(e.dmg), why); if (i % 60 === 0) sane(g, why); if (g.wave > wave || g.phase === 'relic' || deep.includes(g.phase)) return g.t; if (g.phase === 'dead') { g.phase = 'wave'; g.player.hp = g.player.hpMax; return g.t } }
  assert.fail(`${why}：${max} 秒還沒過，${g.phase}，剩 ${g.enemies.map((e) => e.kind + (e.veiled ? '蒙' : '')).join()}`)
}
const KIT = ['fork', 'hilt', 'crown', 'mask']
test('六條墓相 × 九種房型、三位王連屍潮：都打得完', () => {
  SIGNS.forEach((sign, i) => { FIELD.forEach((id, j) => clears({ seed: i * 20 + j + 1, at: [2, 7, 9][(i + j) % 3], room: id, omen: sign, relics: KIT, core: 'none' }, `${sign} ${id}`)); ['boss', 'boss2', 'boss3'].forEach((at, j) => clears({ seed: i * 9 + j + 1, at, omen: sign, relics: [...KIT, 'rod', 'boots'], core: 'none' }, `${sign} ${at}`, 420)) })
})
test('墓相、第八層墓誌、六種核心、六種整張撕、起手抽樣：不當機', () => {
  const C = Object.keys(CORES), R = Object.keys(RELICS), S = ['digger', 'headsman', 'arson', 'grudge', null]
  for (let i = 0; i < 36; i++) {
    const a = IDS[i % 6], b = IDS[(i * 5 + 1 + Math.floor(i / 6)) % 6], o = { seed: 300 + i, at: [2, 7, 10, 'boss', 'boss2', 'boss3'][(i + Math.floor(i / 6)) % 6], omen: SIGNS[(i + Math.floor(i / 6) * 2) % 6], oath: i % 3 ? 8 : 0, core: C[(i * 7 + 3) % C.length], torn: [a, b], wholes: [a, b], whole: true, start: S[i % 5], names: ['toll', i % 2 ? 'stele' : 'edict'], relics: Array.from({ length: 6 }, (_, k) => R[(i * 11 + k * 17) % R.length]) }, why = JSON.stringify(o)
    const g = createGame(o), bot = makeBot('mix', i, 0.22, { whole: true }); try { for (let t = 0; t < 60 * 30; t++) { g.player.hp = Math.max(g.player.hp, 50); step(g, bot(g)); drain(g); if (t % 60 === 0) sane(g, why) } } catch (e) { e.message = `${why}：${e.message}`; throw e }
  }
})
test('同種子同輸入完全一樣；從頭打，三座墓三條不同的墓相', () => {
  const play = (n) => { const g = createGame({ seed: 12, omen: 'roll', whole: true }), b = makeBot('mix', 12, 0.22, { whole: true }); for (let i = 0; i < n && g.phase !== 'win'; i++) { g.player.hp = g.player.hpMax; step(g, b(g)); drain(g) } return g }, k = (g) => JSON.stringify([g.rs, g.nid, g.t, g.player.x, g.player.whole, g.omens])
  assert.equal(k(play(6000)), k(play(6000))); const g = play(60 * 1200); assert.equal(g.phase, 'win', `${g.wave} ${g.phase}`); assert.equal(new Set(g.omens).size, 3); assert.equal(g.omens.length, 3); assert.ok(omen(g, g.omens[2]))
})

test('上一場走過的墓相，這場走得開就不給', () => {
  const past = ['bones', 'knell', 'shade']
  for (let seed = 1; seed <= 40; seed++) assert.ok(!past.includes(createGame({ seed, omen: 'roll', lately: past }).omen))
})
