// 墓誌：node --test test/oath.test.mjs。規格 docs/oath.md
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { kill, fall, damage, dist, hurtPlayer } from '../src/sim/core.js'
import { makeDoors, tombDoor } from '../src/sim/rooms.js'
import { OATH, newOath } from '../src/sim/oath.js'
import { OATHS, OATH_MAX, LAYER, emptyOath, oathRate, openOf, pickOath, rulesOf, sworn, winOath } from '../src/oath.js'
import { KEY, createSave, normalize } from '../src/save.js'
import { EARN, createTally } from '../src/meta.js'
import { makeBot } from './bot.mjs'

const of = (ev, t) => ev.filter((e) => e.type === t)
function go(g, n, cmd = {}) { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g) : cmd); ev.push(...drain(g)) } return ev }
function until(g, ok, max = 1200, cmd = {}) { const ev = []; for (let i = 0; i < max && !ok(g); i++) ev.push(...go(g, 1, cmd)); assert.ok(ok(g), `${max} 步內沒等到（phase ${g.phase}）`); return ev }
const put = (g, x, z) => { const p = g.player; p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = p.kx = p.kz = 0 }
/** 一間空房，不會自己來敵人 */
function room(oath, id = 'hall', o = {}) { const g = createGame({ seed: 5, at: 2, room: id, oath, ...o }); g.batchIn = 1e9; g.player.sealed = null; drain(g); return g }
function dummy(g, kind, x, z, o = {}) { const e = spawn(g, kind, x, z, o); e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; drain(g); return e }
const graves = (g) => g.warns.filter((w) => w.grave && !w.gone)
/** 王站在原地不出手，主角打不死 */
function court(oath, at = 'boss') { const g = createGame({ seed: 3, at, oath }); until(g, (q) => q.phase === 'boss'); g.boss.stun = 1e9; g.player.hp = g.player.hpMax = 1e6; drain(g); return g }

// ── 累加與 oath: 0 ──
test('層數：壞值擋掉，第 n 層就是前 n 條都有', () => {
  for (const [v, n] of [[undefined, 0], [-3, 0], ['x', 0], [NaN, 0], [2.9, 2], [99, 8]]) assert.equal(createGame({ oath: v }).oath, n, String(v))
  for (let n = 0; n <= OATH_MAX; n++) { const g = createGame({ oath: n }); assert.deepEqual(OATHS.filter((o) => sworn(g, o.id)).map((o) => o.id), rulesOf(n).map((o) => o.id)); assert.equal(rulesOf(n).length, n) }
})
test('沒帶墓誌：跟沒給 oath 完全一樣，八條規則的東西一樣都沒出現', () => {
  const snap = (g) => JSON.stringify(g, (k, v) => (v instanceof Set || v instanceof Map ? [...v].length : v))
  for (const at of [1, 3, 9, 'boss', 'finale']) {
    const a = createGame({ seed: 21, at }), b = createGame({ seed: 21, at, oath: 0 }), x = makeBot('mix', 4), y = makeBot('mix', 4), idle = JSON.stringify(newOath()); drain(a); drain(b)
    for (let i = 0; i < 2400; i++) {
      const p = go(a, 1, x), q = go(b, 1, y); assert.deepEqual(p, q); for (const e of q) assert.ok(!['graveCalm', 'shotBounce', 'oathEcho'].includes(e.type))
      assert.ok(!b.warns.some((w) => w.grave) && !b.enemies.some((e) => e.hunter) && !b.shots.some((s) => s.bounced) && !b.player.sealed?.oath)
    }
    assert.equal(snap(a), snap(b)); assert.equal(JSON.stringify(b.oathS), idle)
  }
})
test('同種子同輸入，帶第 8 層也一模一樣', () => {
  const play = () => { const g = createGame({ seed: 8, oath: 8 }), b = makeBot('fire', 8); go(g, 3600, b); return [g.rs, g.nid, g.player.hp, g.player.x, g.kills] }
  assert.deepEqual(play(), play())
})

// ── 1 不瞑 ──
test('不瞑：啃骨鬼、盾屍、咒祭、裝訂僧、無面像、拾名鬼的屍體會炸；爬屍、墨童不會，掉谷的不會', () => {
  for (const kind of ['ghoul', 'shield', 'caster', 'binder', 'statue', 'thief', 'crawler', 'inkling']) {
    const g = room(1), e = dummy(g, kind, 5, 0); kill(g, e, 0, 1, 1, 'bolt'); assert.equal(graves(g).length, ['crawler', 'inkling'].includes(kind) ? 0 : 1, kind)
  }
  const g = room(1), e = dummy(g, 'ghoul', 5, 0); fall(g, e); assert.equal(graves(g).length, 0)
  const o = room(0), q = dummy(o, 'ghoul', 5, 0); kill(o, q, 0, 1, 1, 'bolt'); assert.equal(o.warns.length, 0)
})
test('不瞑：亮滿 1.1 秒才炸，站在圈裡扣 12，走開沒事；不傷敵人與燈', () => {
  for (const near of [true, false]) {
    const g = room(1, 'hold'), L = g.arena.props[0], e = dummy(g, 'ghoul', L.x + 1.4, L.z), other = dummy(g, 'shield', L.x + 2.2, L.z + 0.5), p = g.player, hp = p.hp, lamp = L.hp
    kill(g, e, 0, 1, 1, 'bolt'); const w = graves(g)[0]; assert.ok(w.dur >= 1); put(g, near ? w.x + 1 : w.x + 5, w.z)
    let ev = go(g, Math.round(w.dur * 60) - 2); assert.equal(p.hp, hp); ev = go(g, 4)
    assert.equal(hp - p.hp, near ? 12 : 0); assert.equal(of(ev, 'land').filter((k) => k.move === 'grave').length, 1); assert.equal(L.hp, lamp); assert.equal(other.hp, other.hpMax)
  }
  const g = room(1), e = dummy(g, 'ghoul', 0, 0); g.player.hp = 5; put(g, 0, 0); kill(g, e, 0, 1, 1, 'bolt'); go(g, 80); assert.equal(g.deadBy, 'grave')
})
test('不瞑：屍體被〈起屍〉用掉，圈立刻消失；同時最多八個；打完這間就全部收掉', () => {
  const g = room(1), e = dummy(g, 'ghoul', 3, 0), far = dummy(g, 'ghoul', -9, 0); put(g, 0, 0); kill(g, e, 0, 1, 1, 'bolt'); kill(g, far, 0, 1, 1, 'bolt'); dummy(g, 'shield', 13, -9)
  const ev = go(g, 2, { raise: true, tx: 3, tz: 0 }); assert.deepEqual(of(ev, 'graveCalm').map((q) => q.id), [e.id]); assert.deepEqual(graves(g).map((w) => w.corpse), [far.id])
  const m = room(1); for (let i = 0; i < 12; i++) kill(m, dummy(m, 'ghoul', i - 6, -5), 0, 1, 1, 'bolt'); assert.equal(graves(m).length, 8)
  m.phase = 'relic'; const done = go(m, 1); assert.equal(graves(m).length, 0); assert.equal(of(done, 'graveCalm').length, 8)
})

// ── 2 守門 ──
test('守門：十一間都有菁英，門上也掛牌子；頭目房沒有。沒帶時只有原本四間', () => {
  for (let n = 1; n <= 11; n++) { assert.equal(createGame({ at: n, oath: 2 }).room.elite, true, `第 ${n} 間`); assert.equal(createGame({ at: n, oath: 1 }).room.elite, [3, 5, 8, 11].includes(n)) }
  assert.equal(createGame({ at: 'boss', oath: 8 }).room.elite, false)
  const g = createGame({ at: 1, oath: 2 }); assert.ok(makeDoors(g).every((d) => d.elite)); g.wave = 5; assert.ok(makeDoors(g).every((d) => !d.elite)); assert.ok(tombDoor(g)[0].elite)
  const o = createGame({ at: 1 }); assert.ok(makeDoors(o).every((d) => !d.elite)); o.wave = 5; assert.equal(tombDoor(o)[0].elite, false)
})
test('守門：第一間照舊看盾屍，盾屍還站著就一直來，只剩菁英就不來；第三間起看菁英', () => {
  for (const [at, kind, elite, more] of [[1, 'shield', false, true], [1, 'caster', true, false], [3, 'caster', true, true], [3, 'shield', false, false]]) {
    const g = createGame({ seed: 4, at, room: 'hall', oath: 2 }); g.batch = 5; g.batchT = 0; g.batchIn = 0; g.room.sent = true; g.player.hp = g.player.hpMax = 1e6; g.player.sealed = null
    dummy(g, kind, 12, -9, { elite }); go(g, 420); assert.equal(g.enemies.length > 3, more, `第 ${at} 間 ${kind}`)
  }
  const g = createGame({ seed: 4, at: 1, oath: 2 }); let named = false; g.player.hp = g.player.hpMax = 1e6; go(g, 2400, () => { named ||= g.enemies.some((e) => e.elite && e.name); for (const e of g.enemies) if (!e.elite) damage(g, e, 1e4, { source: 'toll' }); return {} }); assert.ok(named, '第一間的菁英有來')
})

// ── 3 回彈 ──
const shot = (g, x, z, vx, vz) => { const s = { id: 9e5, x, z, px: x, pz: z, y: 1, vx, vz, t: 0, dmg: 14 }; g.shots.push(s); return s }
test('回彈：撞牆彈回來一次，再撞就消失；第 2 層還不會', () => {
  const g = room(3), s = shot(g, 14, 5, 6, 0); put(g, -5, -8); let ev = go(g, 30); assert.equal(of(ev, 'shotBounce').length, 1); assert.ok(s.bounced && s.vx === -6 && g.shots.includes(s))
  s.x = 15; s.vx = 6; ev = go(g, 30); assert.equal(g.shots.length, 0); assert.equal(of(ev, 'shotBounce').length, 0)
  const o = room(2); put(o, -5, -8); shot(o, 14, 5, 6, 0); go(o, 30); assert.equal(o.shots.length, 0)
})
test('回彈：石柱與書架照角度彈開；自己的碑照舊直接擋掉；彈回來的打得到人', () => {
  for (const id of ['hall', 'shelves']) {
    const g = room(3, id), q = id === 'hall' ? g.arena.pillars[0] : g.arena.props[0]; put(g, 12, 8); const s = shot(g, q.x - q.r - 1, q.z + 0.3, 6, 0), ev = go(g, 20)
    assert.equal(of(ev, 'shotBounce').length, 1, id); assert.ok(s.vx < 0 && s.vz > 0 && Math.abs(Math.hypot(s.vx, s.vz) - 6) < 1e-6); assert.ok(dist(s, q) > q.r)
  }
  const g = room(3); put(g, 0, 0); g.steles.push({ id: 8e5, x: 4, z: 0, px: 4, pz: 0, a: 0, t: 0, dur: 9, act: 'stand', actT: 0, actDur: 9, len: 7, w: 1.3, hostile: false, slot: 'name' }); shot(g, 6, 0, -6, 0); const ev = go(g, 40); assert.equal(of(ev, 'steleBlock').length, 1); assert.equal(of(ev, 'shotBounce').length, 0); assert.equal(g.shots.length, 0)
  const h = room(3), hp = h.player.hp; put(h, 12, 5); shot(h, 13, 5, 6, 0); go(h, 90); assert.equal(h.player.hp, hp - 14)
})

// ── 4 落鐘 ──
test('落鐘：第 6 秒起每 6 秒在腳下落一口，亮滿 1.2 秒扣 16，走開沒事；頭目房也有', () => {
  const g = room(4), p = g.player; p.hp = p.hpMax = 1000; dummy(g, 'shield', 13, -9); put(g, 2, 3); let ev = go(g, 358); assert.equal(g.bells.length, 0); ev = go(g, 4)
  const t = of(ev, 'tollDrop'); assert.equal(t.length, 1); assert.ok(t[0].hostile); const w = g.warns[0]; assert.deepEqual([w.x, w.z, w.dur], [2, 3, 1.2]); assert.equal(g.bells[0].by, 'knell')
  go(g, 74); assert.equal(p.hp, 1000 - OATH.knell.dmg); go(g, 30); put(g, -8, 3); go(g, 260); const b = g.warns[0]; assert.ok(b && Math.abs(b.x + 8) < 0.01); put(g, 8, -3); go(g, 80); assert.equal(p.hp, 1000 - OATH.knell.dmg)
  const k = court(4); ev = go(k, 380); assert.equal(of(ev, 'tollDrop').length, 1); const o = court(3); assert.equal(of(go(o, 380), 'tollDrop').length, 0)
  const r = room(4); r.player.hp = 3; dummy(r, 'shield', 13, -9); go(r, 440); assert.equal(r.deadBy, 'knell')
})

// ── 5 蒙面 ──
test('蒙面：第 5 秒來一隻打不傷的啃骨鬼；其他人清光他就倒，房間照常過關', () => {
  const g = room(5); g.player.hp = g.player.hpMax = 1e6; const last = dummy(g, 'shield', 13, -9); g.batchIn = 1e9; go(g, 760)
  const v = g.enemies.filter((e) => e.hunter); assert.equal(v.length, 1); assert.ok(v[0].veiled && v[0].kind === 'ghoul' && !v[0].elite); damage(g, v[0], 500, { source: 'bolt' }); assert.equal(v[0].hp, v[0].hpMax)
  go(g, 900); assert.equal(g.enemies.filter((e) => e.hunter).length, 1, '一間只來一個')
  kill(g, last, 0, 1, 1, 'bolt'); drain(g); g.enemies = g.enemies.filter((e) => !e.dead); g.batch = 99; g.batchIn = 0; const ev = until(g, (q) => q.phase !== 'wave', 5)
  const d = of(ev, 'die'); assert.deepEqual([d.length, d[0].source], [1, 'veil']); assert.equal(of(ev, 'clear').length, 1); go(g, 10); assert.equal(graves(g).length, 0)
  const o = room(4); dummy(o, 'shield', 13, -9); o.player.hp = o.player.hpMax = 1e6; go(o, 800); assert.ok(!o.enemies.some((e) => e.hunter))
})
test('蒙面：還有人要來就不會倒；不算進「剩幾個才來下一批」；守燈時只追主角；不會被線綁住', () => {
  const g = room(5); g.batch = 1; g.player.hp = g.player.hpMax = 1e6; go(g, 760); assert.ok(g.enemies.some((e) => e.hunter)); assert.equal(g.phase, 'wave')
  const c = createGame({ seed: 7, at: 2, room: 'hall', oath: 5 }); c.batch = 1; c.batchIn = 0; c.batchT = 1.3; c.oathS.sent = true; for (let i = 0; i < 6; i++) dummy(c, 'crawler', i, -5); dummy(c, 'ghoul', 9, -5, { veiled: true, hunter: true }); go(c, 1); assert.equal(c.batch, 2)
  const h = room(5, 'hold'); h.player.hp = h.player.hpMax = 1e6; put(h, 12, 8); const e = spawn(h, 'ghoul', -12, -8, { veiled: true, hunter: true }); go(h, 420); const L = h.arena.props[0]; assert.equal(L.hp, L.hpMax); assert.ok(dist(e, h.player) < 7)
  const b = room(5, 'hall'); const m = spawn(b, 'binder', 8, 0), a = dummy(b, 'ghoul', 9, 1, { veiled: true, hunter: true }), s = dummy(b, 'shield', 7, 1); a.act = s.act = 'walk'; b.player.hp = 1e6; go(b, 200); assert.ok(!a.link && !s.link); assert.ok(!m.dead)
})
test('蒙面：鏡廊的倒影打得傷他', () => {
  const g = room(5, 'mirror', { at: 9 }), e = dummy(g, 'ghoul', -4, 0, { veiled: true, hunter: true }); put(g, 6, 3); go(g, 8, { bolt: true, tx: 4, tz: 0 }); assert.ok(e.hp < e.hpMax || e.dead)
})
/** 神力清場：每隔一陣子殺掉所有打得傷的（含棺），看房間過不過得了 */
function sweep(at, id, seed, slow) {
  const g = createGame({ seed, at, room: id, oath: 5 }); let veil = false
  for (let i = 0; i < 90 * 60 && g.phase === 'wave'; i++) {
    g.player.hp = g.player.hpMax; if (i % 600 === 0) put(g, i % 1200 ? 6 : -6, 7)
    step(g, {}); veil ||= g.enemies.some((e) => e.hunter)
    if (g.room.t > slow && i % 30 === 0) { for (const e of g.enemies) if (!e.veiled) damage(g, e, 1e5, { source: 'toll' }); else if (!e.hunter) kill(g, e, 0, 1, 1, 'bolt'); if (g.room.t > slow + 6) for (const q of g.arena.props) if (q.kind === 'coffin') q.dead = true }
    drain(g)
  }
  return { phase: g.phase, veil, t: g.room.t }
}
for (const [id, at] of [['hall', 1], ['pit', 2], ['bells', 4], ['hold', 3], ['crypt', 4], ['flood', 6], ['shelves', 7], ['mirror', 9], ['crumble', 10]]) test(`蒙面不卡房：${id}，他在場或還沒來就清光，都過得了關`, () => {
  for (const seed of [1, 2]) { const r = sweep(at, id, seed, 14); assert.equal(r.phase, 'relic', `種子 ${seed}：${JSON.stringify(r)}`); assert.ok(r.veil, '他有來') }
  const r = sweep(at, id, 3, 0); assert.equal(r.phase, 'relic', JSON.stringify(r))
})
test('蒙面掉進裂谷：算死了，不會再來，房間照常過', () => {
  const g = room(5, 'crumble', { at: 10 }); g.player.hp = g.player.hpMax = 1e6; const last = dummy(g, 'shield', 13, -9); go(g, 760); const v = g.enemies.find((e) => e.hunter); fall(g, v); g.enemies = g.enemies.filter((e) => !e.dead); go(g, 300); assert.ok(!g.enemies.some((e) => e.hunter))
  last.dead = true; g.enemies = []; g.batch = 99; g.batchIn = 0; until(g, (q) => q.phase === 'relic', 5)
})

// ── 6 除名 ──
test('除名：開打就封一招十秒，那招按了沒用，時間到自己解開；頭目房不封', () => {
  const g = createGame({ seed: 6, at: 2, room: 'hall', oath: 6 }); g.batchIn = 1e9; const ev = drain(g), s = g.player.sealed; assert.ok(OATH.strike.skills.includes(s.skill)); assert.deepEqual(of(ev, 'erase').map((e) => e.skill), [s.skill]); dummy(g, 'shield', 13, -9)
  assert.equal(of(go(g, 590, (q) => ({ [s.skill]: q.nid >= 0 && Math.floor(q.t * 10) % 2 === 0, tx: 0, tz: 0 })), 'cast').length, 0); const end = go(g, 20); assert.deepEqual(of(end, 'unseal').map((e) => e.skill), [s.skill]); assert.equal(g.player.sealed, null)
  assert.ok(of(go(g, 30, (q) => ({ [s.skill]: Math.floor(q.t * 10) % 2 === 0, tx: 0, tz: 0 })), 'cast').length > 0)
  assert.equal(createGame({ at: 2, oath: 5 }).player.sealed, null); assert.equal(court(8).player.sealed, null)
})
test('除名：同一招不連續兩間；四招都輪得到', () => {
  const seen = new Set(); for (let seed = 1; seed <= 12; seed++) {
    const g = createGame({ seed, at: 1, oath: 6 }); let was = g.player.sealed.skill; seen.add(was)
    for (let n = 2; n <= 5; n++) { g.enemies = []; g.queue = []; g.phase = 'door'; g.doors = makeDoors(g); put(g, g.doors[0].x, g.doors[0].z + 0.5); until(g, (q) => q.phase === 'wave', 300); assert.notEqual(g.player.sealed.skill, was); was = g.player.sealed.skill }
  } assert.equal(seen.size, 4)
})

// ── 7 餘響 ──
test('餘響：頭目戰第 11 秒起，從最遠那面牆的中央放一圈；先亮 1.2 秒，掃得到全場', () => {
  const g = court(7), p = g.player; put(g, 9, 0); let ev = go(g, 655, () => { put(g, 9, 0); return {} }); assert.equal(of(ev, 'oathEcho').length, 0); ev = go(g, 10); const e = of(ev, 'oathEcho'); assert.deepEqual([e.length, e[0].x, e[0].z, e[0].dur], [1, -15, 0, 1.2]); assert.equal(g.rings.length, 0)
  go(g, 72); assert.equal(g.rings.length, 1); const r = g.rings[0]; assert.deepEqual([r.x, r.by, r.hostile, r.dmg], [-15, 'echo', true, OATH.echo.dmg]); p.hp = 1000; p.inv = 0; put(g, 14, 10); go(g, 300, () => { put(g, 14, 10); return {} }); assert.ok(1000 - p.hp >= OATH.echo.dmg, '對角也掃得到')
  assert.equal(of(go(court(6), 900), 'oathEcho').length, 0)
})
test('餘響：迎著翻滾穿得過', () => {
  const g = court(7); g.boss.x = 0; g.boss.z = 9; put(g, 5, -5); g.rings = [{ id: 1, x: -15, z: -5, r: 17, rMax: 37, w: OATH.echo.w, v: OATH.echo.v, hostile: true, dmg: OATH.echo.dmg, by: 'echo', hit: new Set() }]; g.oathS.knellAt = 1e9; const hp = g.player.hp
  go(g, 1); let rolled = false; go(g, 90, (q) => { const gap = q.player.x + 15 - q.rings[0]?.r; const roll = !rolled && gap < 1.3; if (roll) rolled = true; return { mx: -1, mz: 0, roll } }); assert.ok(rolled); assert.equal(g.player.hp, hp)
})
test('餘響：王在放音波或墨潮還在就延後；亮到一半王先放了，就等他放完重新預警', () => {
  const g = court(7); g.boss.stun = 0; g.boss.act = 'windup'; g.boss.actDur = 1e9; g.boss.actT = 0; g.boss.move = 'rings'; g.oathS.t = 20; assert.equal(of(go(g, 60), 'oathEcho').length, 0)
  g.boss.move = 'slam'; g.boss.act = 'recover'; g.boss.w = null; g.boss.actT = 0; assert.equal(of(go(g, 2), 'oathEcho').length, 1); g.boss.act = 'windup'; g.boss.move = 'rings'; g.boss.actT = 0; go(g, 120); assert.ok(!g.rings.some((r) => r.by === 'echo')); g.boss.act = 'recover'; g.boss.actT = 0; assert.equal(of(go(g, 2), 'oathEcho').length, 1)
  const s = court(7, 'boss2'); s.oathS.t = 20; s.tide = { t: 0, dur: 2, on: false, pages: [{ x: 0, z: 0, r: 30 }], tk: 0 }; assert.equal(of(go(s, 60), 'oathEcho').length, 0); assert.equal(of(go(s, 90), 'oathEcho').length, 1)
})

// ── 8 無赦 ──
test('無赦：屍潮的傷害照算、會倒下；第 7 層還是打不死；未亡照樣有用', () => {
  for (const [oath, hp] of [[7, 1], [8, 0]]) { const g = createGame({ at: 'finale', oath }); g.player.hp = 10; hurtPlayer(g, 20, 'crawler', 0, 0); assert.equal(g.player.hp, oath === 7 ? 4 : hp); g.player.inv = 0; hurtPlayer(g, 20, 'crawler', 0, 0); g.player.inv = 0; assert.equal(g.phase, oath === 7 ? 'finale' : 'dead'); assert.deepEqual(g.taken, ['toll']) }
  const g = createGame({ at: 'finale', oath: 8, boons: { revive: 20 } }); g.player.hp = 5; hurtPlayer(g, 20, 'crawler', 0, 0); assert.deepEqual([g.phase, g.player.hp], ['finale', 20])
})
test('第 8 層整場跑下去：每條規則都發生過，不出錯', () => {
  const seen = new Set()
  for (const at of [1, 4, 7, 9, 'boss', 'boss3', 'finale']) {
    const g = createGame({ seed: 11, at, oath: 8 }), bot = makeBot('mix', 11)
    for (let i = 0; i < 50 * 60; i++) { g.player.hp = Math.max(g.player.hp, 60); step(g, bot(g)); for (const e of drain(g)) seen.add(e.type === 'land' && e.move === 'grave' ? 'grave' : e.type === 'die' && e.source === 'veil' ? 'veil' : e.type); if (g.bells.some((b) => b.by === 'knell')) seen.add('knell'); for (const k of [g.player.hp, g.player.x, g.player.z]) assert.ok(Number.isFinite(k)) }
  }
  for (const k of ['grave', 'shotBounce', 'knell', 'veil', 'erase', 'unseal', 'oathEcho']) assert.ok(seen.has(k), k)
})

// ── 純函式、存檔、殘字 ──
test('選層：只能選到破過的下一層；點現在這層就退一層；破了記最快', () => {
  let o = emptyOath(); assert.equal(pickOath(o, 1), o); assert.equal(openOf(o), 0); let r = winOath(o, 0, 900); assert.deepEqual([r.first, r.oath.free, r.oath.best], [0, true, {}]); o = pickOath(r.oath, 1); assert.equal(o.on, 1); assert.equal(pickOath(o, 2).on, 1)
  r = winOath(o, 1, 800); assert.deepEqual([r.first, r.oath.done, r.oath.best], [1, 1, { 1: 800 }]); r = winOath(r.oath, 1, 700); assert.deepEqual([r.first, r.oath.best[1]], [0, 700]); assert.equal(winOath(r.oath, 1, 750).oath.best[1], 700)
  o = pickOath(r.oath, 2); assert.equal(o.on, 2); assert.equal(pickOath(o, 2).on, 1); assert.equal(pickOath({ ...o, on: 1 }, 1).on, 0); assert.equal(openOf({ free: true, done: 8 }), 8); assert.deepEqual(Object.values(LAYER), [1, 2, 3, 4, 5, 6, 7, 8])
})
const box = (raw) => { const m = new Map(raw ? [[KEY, typeof raw === 'string' ? raw : JSON.stringify(raw)]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m } }
test('存檔：壞值擋掉；舊存檔破過三座墓的直接開第一層', () => {
  const at = (raw) => normalize({ v: 4, ...raw }).oath
  assert.deepEqual(at({}), emptyOath()); assert.equal(at({ best: { time: 900 } }).free, true); assert.equal(at({ names: ['toll', 'seize'] }).free, true); assert.equal(at({ names: ['toll', 'edict'] }).free, false)
  assert.equal(normalize({ v: 2, best: { time: 900 } }).oath.free, false, '第 2 版的 time 是兩座墓') ; assert.equal(at({ best: { time: 900 }, oath: 'x' }).free, true)
  assert.deepEqual(at({ oath: { free: true, done: 2, on: 8, best: { 1: 500, 2: -4, 3: 'x', 9: 5, 0: 3, foo: 1 } } }), { free: true, done: 2, on: 3, best: { 1: 500 } })
  assert.deepEqual(at({ oath: { free: 'yes', done: -3, on: 4, best: [] } }), emptyOath()); assert.deepEqual(at({ oath: { free: true, done: 99, on: 99, best: null } }), { free: true, done: 8, on: 8, best: {} }); assert.deepEqual(at({ oath: { free: true, done: NaN, on: 1.7 } }), { free: true, done: 0, on: 1, best: {} })
})
test('存檔：swear 寫得進去；finish 回傳不變、另外記 carved；接存點的不記秒數；存點記得層數', () => {
  const b = box(), s = createSave(b); assert.equal(s.swear(1), 0); assert.equal(s.carved, 0); s.finish({ win: true, time: 900 }); assert.deepEqual([s.carved, s.data.oath.free, s.data.oath.done], [0, true, 0]); assert.equal(s.swear(1), 1); assert.equal(createSave(b).data.oath.on, 1)
  s.finish({ wave: 4, oath: 1 }); assert.deepEqual([s.carved, s.data.oath.done], [0, 0]); assert.deepEqual(s.finish({ win: true, time: 950, oath: 1, timed: false }), []); assert.deepEqual([s.carved, s.data.oath.done, s.data.oath.best], [1, 1, {}])
  assert.deepEqual(s.finish({ win: true, time: 800, oath: 1 }), ['time']); assert.deepEqual([s.carved, s.data.oath.best[1], s.data.best.time], [0, 800, 800]); assert.equal(s.swear(2), 2); assert.equal(s.swear(2), 1)
  s.pitch({ tomb: 2, relics: [], names: ['toll'], taken: ['toll'], t: 300, kills: 5, oath: 3 }); assert.equal(createSave(b).data.camp.oath, 3); s.finish({ win: true, time: 999 }); s.pitch({ tomb: 2, relics: [], names: [], taken: [], t: 1, kills: 0, oath: 0 }); assert.ok(!('oath' in s.data.camp)); s.pitch({ tomb: 2, relics: [], names: [], taken: [], t: 1, kills: 0, oath: 'x' }); assert.ok(!('oath' in s.data.camp))
  assert.equal(createSave(b).data.oath.best[1], 800); assert.equal(s.data.v, 4)
})
test('殘字倍率：分幾次拿，總和都是 floor(total × rate)；sum.total 不含倍率', () => {
  for (let n = 0; n <= 8; n++) {
    const t = createTally(oathRate(n)); let got = 0
    for (let i = 0; i < 300; i++) { t.event({ type: i % 41 ? 'die' : 'clear' }); if (i % 45 === 0) t.event({ type: 'room' }); if (i % 7 === 0) got += t.take() }
    t.event({ type: 'taken', id: 'seize' }); got += t.take(); assert.equal(got, Math.floor((t.sum.total * (100 + 15 * n)) / 100), `第 ${n} 層`); assert.equal(t.sum.bonus, got - t.sum.total); assert.equal(t.take(), 0); assert.ok(Number.isInteger(got))
  }
  const t = createTally(1.15); for (let i = 0; i < 4; i++) { t.event({ type: 'room' }); for (let k = 0; k < 25; k++) t.event({ type: 'die' }) } assert.equal(t.sum.total, 100 * EARN.kill); assert.equal(t.take(), 115)
})
