// 第四批裝備 8 件與共鳴 14 種：node --test test/gear4.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, RELICS, COMBOS, SKILLS } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall, endThrall } from '../src/sim/player.js'
import { dist, inPit, hurtPlayer } from '../src/sim/core.js'
import { GEAR4, crossAt } from '../src/sim/gear4.js'
import { makeBot } from './bot.mjs'

const NEW = ['recoil', 'seam', 'coffin', 'vigil', 'ram', 'grave', 'domino', 'ledger'], STAY = () => ({})
const go = (g, n, cmd) => { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz, tx: cmd?.tx, tz: cmd?.tz } : cmd); ev.push(...drain(g)) } return ev }
const of = (ev, t) => ev.filter((e) => e.type === t), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s)
function room(relics = [], names = ['stele'], more = {}) { const g = createGame({ seed: 5, relics, names, ...more }); g.batchIn = 1e9; step(g, {}); if (!more.room) g.arena.pillars = []; const p = g.player; p.x = p.px = p.z = p.pz = 0; p.vx = p.vz = 0; g.queue = []; drain(g); return g }
function dummy(g, kind, x, z, { hp = 9999, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; drain(g); return e }
const thrall = (g, x, z, big) => { const t = addThrall(g, x, z, big); t.act = 'idle'; return t }
const shot = (g, x, z, vx = 0, vz = 0) => { const s = { id: 9000 + g.shots.length, x, z, px: x, pz: z, y: 1, vx, vz, t: 0.1, dmg: 14 }; g.shots.push(s); return s }
const body = (g, x, z, more) => { const c = { id: 7000 + g.corpses.length, kind: 'ghoul', x, z, a: 0, t: 0, dur: 6, power: 1, dx: 0, dz: 1, scale: 1, elite: false, ...more }; g.corpses.push(c); return c }
const at = (g, x, z) => { const p = g.player; p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = p.kx = p.kz = 0; p.cd.dash.t = 0; p.cd.roll.n = 2 }
const zap = (x, z = 0) => ({ bolt: true, tx: x, tz: z }), cut = (x, z = 0) => ({ dash: true, tx: x, tz: z }), name = (x, z = 0) => ({ name: true, tx: x, tz: z }), roll = (mx = 1, mz = 0) => ({ roll: true, mx, mz })
const lost = (e) => 9999 - e.hp

test('資料：八件都在，共鳴十四種；兩件都有才算湊成', () => {
  for (const r of NEW) assert.ok(SKILLS[RELICS[r].skill] || RELICS[r].skill === 'roll', r)
  const L = Object.values(COMBOS).filter((c) => c.parts.some((q) => NEW.includes(q))); assert.equal(L.length, 14)
  for (const c of L) { assert.ok(room(c.parts).player.combos.includes(c.id)); for (const q of c.parts) assert.ok(!room([q]).player.combos.includes(c.id)) }
})

// ── 回燈索 ──
test('回燈索：0.12 秒後從最後一個節點拉回主角當下的位置，走位換一條線；沿路的再挨一次，也打散魂彈', () => {
  const g = room(['recoil']), a = dummy(g, 'ghoul', 4, 0), b = dummy(g, 'ghoul', 8, 0), side = dummy(g, 'ghoul', 4, 4.5); go(g, 1, zap(4)); assert.equal(g.recoils.length, 1); assert.deepEqual([g.recoils[0].x0, g.recoils[0].dur], [8, 0.12]); assert.equal(lost(side), 0)
  at(g, 0, 9); shot(g, 6, 2.25); const ev = go(g, 20, STAY), r = of(ev, 'recoil'); assert.equal(r.length, 1); assert.deepEqual([r[0].x0, r[0].z0, r[0].x1, r[0].z1, r[0].n], [8, 0, 0, 9, 2])
  assert.equal(lost(side), 24); assert.equal(lost(b), 42 + 24); assert.equal(lost(a), 42, '主角走開了，第一個不在回程上'); assert.equal(g.shots.length, 0); assert.equal(g.recoils.length, 0)
})
test('回燈索：沒打中人就沒有回程；沒帶也沒有；雷柱也有；回程碰火牆讓它放電', () => {
  const g = room(['recoil']); go(g, 1, zap(4)); assert.equal(g.recoils.length, 0); const n = room(); dummy(n, 'ghoul', 4, 0); go(n, 1, zap(4)); assert.equal(n.recoils.length, 0)
  const b = room(['recoil', 'beam']); dummy(b, 'ghoul', 4, 0); dummy(b, 'ghoul', 9, 0); go(b, 32, (_, i) => ({ bolt: i < 30, tx: 9, tz: 0 })); assert.equal(b.recoils[0].x0, 9)
  const w = room(['recoil', 'boots', 'fork']); dummy(w, 'ghoul', 4, 0); go(w, 1, zap(4)); w.walls.push({ id: 1, x1: 2, z1: 1, x2: 2, z2: 5, t: 0, dur: 4, charged: 0 }); at(w, 0, 6); const near = dummy(w, 'ghoul', 2, -0.5); go(w, 15, STAY); assert.ok(w.walls[0].charged > 0); assert.ok(near)
})
test('雷歸：每個分岔盡頭各一道，同一人最多挨兩次；沒有岔舌戒只有一道', () => {
  const run = (L) => { const g = room(L), e = [dummy(g, 'bellking', 3, 0), dummy(g, 'ghoul', 6, 2.5), dummy(g, 'ghoul', 6, -2.5), dummy(g, 'ghoul', 9, 4), dummy(g, 'ghoul', 9, -4), dummy(g, 'ghoul', 9.5, 1), dummy(g, 'ghoul', 9.5, -1)], ev = go(g, 20, zap(3)); return { n: of(ev, 'recoil').length, king: src(ev, 'recoil').filter((h) => h.id === e[0].id).length } }
  const f = run(['recoil', 'fork']); assert.ok(f.n >= 3, `${f.n}`); assert.equal(f.king, 2); assert.equal(run(['recoil']).n, 1)
})
test('催債：回程離碑 1.5 公尺內多記三筆，一次施放一座碑一次；缺一件就不記', () => {
  for (const [L, want] of [[['recoil', 'ledger'], 3], [['recoil'], 0], [['ledger'], 0]]) { const g = room(L); go(g, 40, name(3, 1)); dummy(g, 'ghoul', 7, 1); go(g, 20, zap(7, 1)); assert.equal(g.steles[0].owed, want, `${L}`) }
})

// ── 縫裂刀 ──
test('交叉：真的相交才算；平行、端點相接、靠近都不算', () => {
  const S = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 }); assert.deepEqual(crossAt(S(-2, 0, 2, 0), S(0, -2, 0, 2)), { x: 0, z: 0 })
  for (const b of [S(-2, 0.1, 2, 0.1), S(2, 0, 2, 4), S(0, 0.05, 0, 3), S(2, 0, -2, 0), S(2, 0.05, -2, 0)]) assert.equal(crossAt(S(-2, 0, 2, 0), b), null)
})
test('縫裂刀：斬完留五秒裂痕；下一刀交叉就在交點炸開；第一刀跟自己不算；過期不炸', () => {
  const g = room(['seam']), e = dummy(g, 'ghoul', 3, 2.2), far = dummy(g, 'ghoul', 3, -4.5); let ev = go(g, 20, cut(9)); assert.equal(of(ev, 'seamCut').length, 1); assert.equal(of(ev, 'seamBoom').length, 0); assert.equal(g.seams.length, 1); assert.equal(g.seams[0].dur, 5)
  at(g, 3, -3); ev = go(g, 20, cut(3, 9)); const b = of(ev, 'seamBoom'); assert.equal(b.length, 1); assert.ok(Math.abs(b[0].x - 3) < 1e-6 && Math.abs(b[0].z) < 1e-6 && b[0].r === 2.6); assert.ok(Math.abs(b[0].a - Math.PI / 2) < 1e-6 && Math.abs(b[0].b) < 1e-6)
  assert.equal(src(ev, 'seam').length, 1); assert.equal(src(ev, 'seam')[0].id, e.id); assert.equal(src(ev, 'seam')[0].dmg, GEAR4.seam.dmg); assert.ok(far); assert.equal(g.seams.length, 1, '舊的那道消失')
  const o = room(['seam']); go(o, 330, cut(9)); assert.equal(o.seams.length, 0); at(o, 3, -3); assert.equal(of(go(o, 20, cut(3, 9)), 'seamBoom').length, 0)
  const n = room(); go(n, 20, cut(9)); assert.equal(n.seams.length, 0)
})
test('縫裂刀：一刀引爆多道；最多留四道；回身斬原路重疊不算，但也留一道', () => {
  const g = room(['seam']); for (const z of [-2, 0, 2]) { at(g, 0, z); go(g, 20, cut(9, z)) } at(g, 3, -3); assert.equal(of(go(g, 20, cut(3, 9)), 'seamBoom').length, 3)
  const m = room(['seam']); for (let i = 0; i < 6; i++) { at(m, 0, i - 3); go(m, 20, cut(9, i - 3)) } assert.equal(m.seams.length, 4)
  const h = room(['seam', 'hilt']); go(h, 20, cut(9)); const ev = go(h, 20, { dash: true, tx: -9, tz: 0 }); assert.equal(of(ev, 'dashEnd')[0].back, true); assert.equal(of(ev, 'seamBoom').length, 0); assert.equal(h.seams.length, 2)
})
test('焦十字：交點留一團小火；自縫：影子也留裂痕、也能引爆，跟本尊同路不算', () => {
  const g = room(['seam', 'boots']); go(g, 20, cut(9)); at(g, 3, -3); go(g, 20, cut(3, 9)); assert.deepEqual(g.rains.map((r) => [r.r, r.dur, r.small]), [[1.8, 4, true]])
  const s = room(['seam', 'echo']), ev = go(s, 90, cut(9)); assert.equal(of(ev, 'echoDash').length, 1); assert.equal(of(ev, 'seamBoom').length, 0); assert.equal(s.seams.length, 2)
  const e = room(['seam', 'echo']); go(e, 20, cut(9)); at(e, 3, -3); go(e, 15, cut(3, 9)); assert.equal(of(go(e, 30, STAY), 'seamBoom').length, 1, '第一刀的影子斬過第二道')
  const n = room(['seam', 'moon']); go(n, 90, cut(9)); assert.equal(n.seams.length, 1)
})

// ── 墜棺 ──
test('墜棺：一施放就有落點，落火那刻砸下、暈小怪，不破盾，頭目不暈；火燒得短', () => {
  const g = room(['coffin']), e = dummy(g, 'ghoul', 5, 1), s = dummy(g, 'shield', 5, -1), k = dummy(g, 'bellking', 7, 0); let ev = go(g, 1, { rain: true, tx: 5, tz: 0 }); const d = of(ev, 'coffinDrop')[0]; assert.deepEqual([d.x, d.z, d.r, d.dur], [5, 0, GEAR4.coffin.r, 0.5]); assert.equal(g.rains[0].dur, 4 - GEAR4.coffin.less)
  ev = go(g, 27, STAY); assert.equal(of(ev, 'coffinSlam').length, 0); ev = go(g, 15, STAY); assert.equal(of(ev, 'coffinSlam')[0].n, 3); assert.equal(src(ev, 'coffin')[0].dmg, GEAR4.coffin.dmg); assert.ok(e.stun > 0.2); assert.ok(s.shieldUp); assert.equal(k.stun, 0); assert.equal(g.coffins.length, 0)
  const n = room(); go(n, 1, { rain: true, tx: 5, tz: 0 }); assert.equal(n.coffins.length, 0); assert.equal(n.rains[0].dur, 4)
})
test('墜棺：隨行火袍砸在主角身邊，傾火壺砸在前面兩公尺半', () => {
  const g = room(['coffin', 'cloak']); let ev = go(g, 40, () => ({ rain: true, mx: 1, tx: 9, tz: 0 })); const s = of(ev, 'coffinSlam')[0]; assert.ok(s.x > 1.5, `${s.x}`); assert.equal(g.rains[0].dur, 6 - GEAR4.coffin.less)
  const w = room(['coffin', 'wave']); ev = go(w, 40, { rain: true, tx: 9, tz: 0 }); assert.ok(Math.abs(of(ev, 'coffinSlam')[0].x - 2.5) < 1e-6); assert.equal(of(ev, 'wave2').length, 1)
})
test('重葬：落下前先吸；棺裡有人：爬出一具，受上限管；缺一件都沒有', () => {
  const pull = (L) => { const g = room(L), e = dummy(g, 'ghoul', 9, 0), k = dummy(g, 'bellking', 2, 0); go(g, 29, { rain: true, tx: 5, tz: 0 }); assert.equal(k.x, 2); return e.x }; assert.ok(pull(['coffin', 'crown']) < 7); assert.equal(pull(['coffin']), 9)
  const g = room(['coffin', 'mask']); for (let i = 0; i < 8; i++) thrall(g, -10, i - 4); go(g, 40, { rain: true, tx: 5, tz: 0 }); assert.equal(g.thralls.length, 8); assert.ok(g.thralls.some((t) => Math.abs(t.x - 5) < 0.5))
  const n = room(['coffin']); go(n, 40, { rain: true, tx: 5, tz: 0 }); assert.equal(n.thralls.length, 0)
})

// ── 守靈圈 ──
test('守靈圈：平滑走到圈上、平均分布、跟著主角轉，翻滾斬行都不瞬移', () => {
  const g = room(['vigil']), T = [thrall(g, 6, 0), thrall(g, 6, 1), thrall(g, -3, 4)], p = g.player; for (const t of T) t.dur = 99
  for (let i = 0; i < 400; i++) {
    const was = T.map((t) => [t.x - p.x, t.z - p.z]), px = p.x, pz = p.z; step(g, { mx: Math.sin(i / 40), mz: Math.cos(i / 40), roll: i % 90 === 50, dash: i % 200 === 120, tx: 5, tz: 5 })
    T.forEach((t, k) => { const rel = Math.hypot(t.x - p.x - was[k][0], t.z - p.z - was[k][1]), me = Math.hypot(p.x - px, p.z - pz); assert.ok(rel < 0.35 + me, `${i} ${rel}`) })
  }
  p.x = p.px = 0; for (let i = 0; i < 120; i++) step(g, {}); for (const t of T) { assert.ok(Math.abs(dist(t, p) - 2.2) < 0.05); assert.equal(t.orbit, true); assert.equal(t.act, 'walk') }
  const a = T.map((t) => Math.atan2(t.x - p.x, t.z - p.z)).sort((x, y) => x - y); for (const d of [a[1] - a[0], a[2] - a[1], a[0] + 2 * Math.PI - a[2]]) assert.ok(Math.abs(d - 2.0944) < 0.1, `${d}`)
  const a0 = Math.atan2(T[0].x - p.x, T[0].z - p.z); for (let i = 0; i < 30; i++) step(g, {}); let d = Math.atan2(T[0].x - p.x, T[0].z - p.z) - a0; d = Math.atan2(Math.sin(d), Math.cos(d)); assert.ok(Math.abs(d - 1.75) < 0.05, `每秒約 200 度 ${d}`)
})
test('守靈圈：擋魂彈、咬人半秒一次、時間到照樣倒下；沒帶就追人', () => {
  const g = room(['vigil']); for (let i = 0; i < 4; i++) thrall(g, [2.2, 0, -2.2, 0][i], [0, 2.2, 0, -2.2][i]); g.player.inv = 0; const e = dummy(g, 'bellking', 0, 3.5); let ev = go(g, 60, STAY); const bites = of(ev, 'vigilBite'); assert.ok(bites.length >= 2); assert.equal(src(ev, 'vigil')[0].dmg, GEAR4.vigil.dmg)
  for (const t of g.thralls) assert.ok(src(ev, 'vigil').length <= g.thralls.length * 3); assert.equal(e.x, 0)
  g.enemies = []; const hp = g.thralls.reduce((a, t) => a + t.hp, 0); g.thralls.forEach((t) => shot(g, t.x, t.z)); ev = go(g, 2, STAY); assert.ok(of(ev, 'vigilBlock').length >= 4); assert.equal(g.shots.length, 0); assert.ok(g.thralls.reduce((a, t) => a + t.hp, 0) < hp)
  go(g, 600, STAY); assert.equal(g.thralls.length, 0)
  const n = room(), t = thrall(n, 1, 0); dummy(n, 'ghoul', 8, 0); go(n, 60, STAY); assert.ok(t.x > 3); assert.ok(!t.orbit)
})
test('守靈圈：重擊只受一半，近的那具碎掉；沒有亡僕或沒帶就照痛；巨屍扣血不碎', () => {
  const hit = (L, n, big = 0) => { const g = room(L); for (let i = 0; i < n; i++) thrall(g, [2.2, -2.2][i], 0, big); go(g, 5, STAY); g.player.inv = 0; const hp = g.player.hp; hurtPlayer(g, 30, 'ghoul', 9, 0); go(g, 10, STAY); return [hp - g.player.hp, g.thralls.filter((t) => !t.dead).length] }
  assert.deepEqual(hit(['vigil'], 2), [15, 1]); assert.deepEqual(hit(['vigil'], 0), [30, 0]); assert.deepEqual(hit([], 2), [30, 2]); assert.deepEqual(hit(['vigil', 'giant'], 1, 2), [15, 1])
})
test('守靈圈：巨屍繞大一點；撲出去的撲完再回來繞；鏡廊的倒影繞倒影', () => {
  const g = room(['vigil', 'giant', 'leash']), t = thrall(g, 3, 0, 2); go(g, 90, STAY); assert.ok(Math.abs(dist(t, g.player) - 3.2) < 0.05)
  g.player.cd.raise.again = 3; go(g, 12, { raise: true, tx: 10, tz: 0 }); assert.equal(t.orbit, false); assert.ok(t.leap); go(g, 13, STAY); assert.ok(dist(t, g.player) > 7); go(g, 120, STAY); assert.equal(t.orbit, true); assert.ok(dist(t, g.player) < 3.4)
  const m = room(['vigil'], [], { at: 9, room: 'mirror' }); m.player.x = m.player.px = 5; const q = thrall(m, -5, 3); q.mirror = true; go(m, 60, STAY); assert.ok(Math.abs(dist(q, { x: -5, z: 0 }) - 2.2) < 0.05)
})
test('雷環：鏈雷打中一個，整圈各放一次；連環殉同帶也只各一次、不會沒完；繞唱：魂彈往外散', () => {
  const zaps = (L) => { const g = room(L); for (let i = 0; i < 4; i++) thrall(g, [2.2, 0, -2.2, 0][i], [0, 2.2, 0, -2.2][i]); go(g, 5, STAY); const ev = go(g, 1, zap(g.thralls[0].x, g.thralls[0].z)); return { g, n: of(ev, 'bolt').filter((e) => e.source === 'rod').length, die: of(ev, 'thrallDie').length } }
  assert.equal(zaps(['rod', 'vigil']).n, 4); const all = zaps(['rod', 'vigil', 'mask']); assert.equal(all.n, 4); assert.equal(all.die, 4); assert.equal(all.g.thralls.filter((t) => !t.dead).length, 4)
  const g = room(['choir', 'vigil']); for (let i = 0; i < 3; i++) thrall(g, i - 1, 2); go(g, 90, STAY); g.chants = []; g.chantT = 0; dummy(g, 'ghoul', 13, 9); go(g, 1, { tx: 13, tz: 9 }); assert.equal(g.chants.length, 3)
  for (const c of g.chants) assert.ok((c.x * c.vx + c.z * c.vz) / Math.hypot(c.x, c.z) > 12, '往外'); assert.ok(g.thralls.every((t) => t.orbit))
})

// ── 撞棺肩 ──
test('撞棺肩：小怪被撞飛六公尺，撞到的人更痛並被推、自己也痛一次；同一次翻滾一人一次；盾屍菁英只推一點，頭目不動', () => {
  const g = room(['ram']), e = dummy(g, 'ghoul', 2, 0), o = dummy(g, 'ghoul', 6, 0), k = dummy(g, 'bellking', 1, -2.4); let fly = 0; const ev = go(g, 60, (g, i) => { fly = Math.max(fly, e.fly || 0); return i ? {} : roll() })
  assert.equal(of(ev, 'ram').filter((q) => q.id === e.id).length, 1); assert.equal(lost(e), GEAR4.ram.dmg + GEAR4.ram.self); assert.ok(e.x > 6.5 && e.x < 9, `${e.x}`); assert.ok(fly > 0); assert.equal(e.fly, 0)
  assert.deepEqual(of(ev, 'ramHit').map((q) => [q.id, q.by]), [[o.id, e.id]]); assert.equal(lost(o), GEAR4.ram.crash); assert.ok(o.x > 6.3); assert.equal(k.x, 1)
  const h = room(['ram']), s = dummy(h, 'shield', 2, 0), q2 = dummy(h, 'ghoul', 2, 1, { elite: true }); go(h, 60, roll()); for (const x of [s, q2]) { assert.equal(lost(x), GEAR4.ram.big); assert.ok(x.x > 2.05 && x.x < 3.2, `${x.x}`) }
  const n = room(), q = dummy(n, 'ghoul', 2, 0); go(n, 60, roll()); assert.equal(lost(q), 0)
})
test('撞棺肩：可以撞進坑裡', () => {
  const g = room(['ram'], [], { room: 'pit' }); at(g, 9, 0); const e = dummy(g, 'ghoul', 9, 1.6), ev = go(g, 40, roll(0, 1)); assert.equal(of(ev, 'fall').length, 1); assert.ok(e.dead)
})
test('冰撞：被撞的與被撞到的都結冰；串骨：拖過的一撞整堆飛、傷害加倍；缺一件就沒有', () => {
  for (const [L, n] of [[['ram', 'frost'], 2], [['ram'], 0]]) { const g = room(L); dummy(g, 'ghoul', 2, 0); dummy(g, 'ghoul', 7.5, 0); const ev = go(g, 40, roll()); assert.equal(of(ev, 'ramHit').length, 1); assert.ok(of(ev, 'freeze').length >= n); if (!n) assert.equal(of(ev, 'freeze').length, 0) }
  const heap = (L) => { const g = room(L), E = [2, 3, 4, 5].map((x) => dummy(g, 'ghoul', x, 0)), o = dummy(g, 'ghoul', 13, 0); go(g, 80, cut(9)); at(g, E[0].x - 2, E[0].z); const ev = go(g, 40, roll()); return { ram: of(ev, 'ram').length, dmg: src(ev, 'ram').map((h) => h.dmg), o } }
  const M = GEAR4.ram, a = heap(['ram', 'hook']); assert.equal(a.ram, 4); assert.ok(a.dmg.includes(M.dmg * 2) && a.dmg.includes(M.crash * 2), `${a.dmg}`); assert.ok(heap(['ram', 'echo']).dmg.every((d) => [M.dmg, M.crash, M.self, M.crash * 1.5].includes(d)))
})

// ── 踏骨靴 ──
test('踏骨靴：碾過的屍體噴骨刺、用掉；最多四具，一具比一具晚；用過的不算；頭目屍體也算', () => {
  const g = room(['grave']), L = [body(g, 1, 0, { kind: 'bellking' }), body(g, 2, 0), body(g, 2.5, 0, { used: true }), body(g, 3, 0), body(g, 3.2, 0.3), body(g, 3.5, 0), body(g, 2, 3)], e = dummy(g, 'ghoul', 2, 2); const ev = go(g, 60, roll()), b = of(ev, 'boneBurst')
  assert.equal(b.length, 4); assert.equal(b[0].r, GEAR4.grave.r); assert.deepEqual(L.map((c) => !!c.used), [true, true, true, true, true, false, false]); assert.ok(lost(e) >= 22); assert.equal(src(ev, 'bone')[0].dmg, GEAR4.grave.dmg)
  const n = room(); body(n, 2, 0); assert.equal(of(go(n, 60, roll()), 'boneBurst').length, 0)
})
test('群葬：亡僕爆炸時旁邊的屍體也噴，最多三具；燐骨：約一半掉火種；缺一件就沒有', () => {
  for (const [L, n] of [[['grave', 'mask'], 3], [['mask'], 0], [['grave'], 0]]) { const g = room(L), t = thrall(g, 5, 0); for (let i = 0; i < 5; i++) body(g, 4 + i * 0.4, 1); body(g, 5, 6); endThrall(g, t); assert.equal(of(go(g, 30, STAY), 'boneBurst').length, n, `${L}`) }
  const coals = (L) => { const g = room(L); let n = 0; for (let k = 0; k < 30; k++) { at(g, 0, 0); g.corpses = []; g.coals = []; for (let i = 0; i < 4; i++) body(g, 1 + i * 0.5, 0.5); go(g, 40, roll()); n += g.coals.length } return n }
  const n = coals(['grave', 'coal']); assert.ok(n > 25 && n < 95, `${n}`); assert.equal(coals(['grave']), 0)
})

// ── 骨牌座、記恨碑 ──
test('骨牌座：砸完在盡頭再立一座，同一個鍵接著推，最多三座；後兩座輕一點；下一次施放清掉剩的', () => {
  const g = room(['domino']); at(g, -14, 0); let ev = go(g, 30, name(-12)); assert.deepEqual(of(ev, 'steleRise').map((e) => e.link), [1]); const k = dummy(g, 'bellking', 0, 3.5), hits = []
  for (const want of [2, 3, null]) { const s = g.steles[0], x = s.x; if (want === 3) { k.x = 0; k.z = 0 } ev = go(g, 40, name(14)); assert.deepEqual(of(ev, 'steleRise').map((e) => e.link), want ? [want] : []); if (want) { assert.ok(Math.abs(g.steles[0].x - x - 7) < 0.1, `${g.steles[0].x}`); go(g, 10, STAY) } hits.push(...src(ev, 'stele').map((h) => h.dmg)) }
  assert.ok(hits.includes(98), `${hits}`); assert.equal(g.steles.length, 0)
  const c = room(['domino']); go(c, 30, name(3)); go(c, 40, name(14)); assert.equal(c.steles[0].link, 2); const old = c.steles[0].id; c.steles[0].t = 0; c.player.cd.name.t = 0; c.steles[0].slot = 'name2'; go(c, 2, name(0, 5)); assert.ok(!c.steles.some((s) => s.id === old)); assert.equal(c.steles[0].link, 1)
  const n = room(); go(n, 30, name(3)); go(n, 40, name(14)); assert.equal(n.steles.length, 0)
})
test('骨牌座：盡頭在牆裡或坑裡就往回縮；沒地方就不立；被封住時不接；鏡廊倒影不接', () => {
  const g = room(['domino']); go(g, 30, name(9)); go(g, 40, name(14)); const s = g.steles[0]; assert.ok(s.link === 2 && s.x > 11 && s.x <= 14.1, `${s.x}`)
  const w = room(['domino']); at(w, 8, 0); go(w, 30, name(13.5)); go(w, 40, name(15)); assert.equal(w.steles.length, 0)
  const p = room(['domino'], ['stele'], { room: 'pit' }); at(p, 9, 0); go(p, 30, name(9, -1.5)); go(p, 40, name(9, 9)); for (const q of p.steles) assert.ok(!inPit(p, q.x, q.z, -0.5))
  const r = room(['domino']); go(r, 30, name(3)); go(r, 20, name(14)); r.player.robbed = { slot: 'name' }; go(r, 20, STAY); assert.equal(r.steles.length, 0)
  const m = room(['domino'], ['stele'], { at: 9, room: 'mirror' }); m.arena.pillars = []; at(m, 3, 0); go(m, 30, name(5)); assert.equal(m.steles.length, 2); go(m, 40, name(14)); assert.deepEqual(m.steles.map((q) => [!!q.mirror, q.link]), [[false, 2]])
})
test('記恨碑：擋一發記一筆，最多八筆；砸中時往倒下的方向射出筆數加二發，每發打到第一個人就停', () => {
  const g = room(['ledger']); go(g, 30, name(3)); for (let i = 0; i < 10; i++) shot(g, 3, 0); let ev = go(g, 1, STAY); assert.equal(g.steles[0].owed, 8); assert.equal(of(ev, 'debtMark').at(-1).owed, 8)
  const e = dummy(g, 'ghoul', 13, 0), back = dummy(g, 'ghoul', 14.3, 0); ev = go(g, 60, name(14)); const f = of(ev, 'debtFire')[0]; assert.equal(f.n, 10); assert.ok(Math.abs(f.a - Math.PI / 2) < 1e-6); const n = src(ev, 'debt').filter((h) => h.id === e.id); assert.ok(n.length >= 1); assert.equal(n[0].dmg, 30); assert.equal(of(ev, 'debtHit').length, src(ev, 'debt').length); assert.ok(back); assert.equal(g.debts.length, 0)
  const z = room(['ledger']); go(z, 30, name(3)); assert.equal(of(go(z, 40, name(14)), 'debtFire')[0].n, 2); const o = room(); go(o, 30, name(3)); shot(o, 3, 0); ev = go(o, 40, name(14)); assert.equal(of(ev, 'debtFire').length + of(ev, 'debtMark').length, 0)
})
test('燒碑：倒下那條燒成火牆；碑林：帳帶到下一座不清零；缺一件就沒有', () => {
  for (const [L, n] of [[['domino', 'boots'], 1], [['domino'], 0], [['boots'], 0]]) { const g = room(L); go(g, 30, name(3)); go(g, 30, name(14)); assert.equal(g.walls.length, n); if (n) assert.ok(Math.abs(g.walls[0].x1 - 3) < 1e-6 && Math.abs(g.walls[0].x2 - 10) < 1e-6 && g.walls[0].dur === 4) }
  const g = room(['domino', 'ledger']); go(g, 30, name(-5)); for (let i = 0; i < 4; i++) shot(g, -5, 0); go(g, 1, STAY); let ev = go(g, 40, name(14)); assert.equal(of(ev, 'debtFire')[0].n, 6); assert.equal(g.steles[0].owed, 4); go(g, 10, STAY); shot(g, g.steles[0].x, 0); go(g, 1, STAY); ev = go(g, 40, name(14)); assert.equal(of(ev, 'debtFire')[0].n, 7)
})
test('立著的碑被王的名頂掉：新拿到的名馬上能用，不會卡在「再按一次」', () => {
  const g = createGame({ seed: 5, at: 'boss2', names: ['stele', 'toll'] }), p = g.player, cd = p.cd.name; for (let i = 0; i < 200; i++) step(g, {})
  p.hpMax = p.hp = 9999; step(g, name(0, 3)); g.boss.hp = 0; g.boss.fall = true; let on = false
  for (let i = 0; i < 1200 && g.phase !== 'finale'; i++) { const b = g.boss, s = g.steles.find((q) => !q.hostile); if (s) s.t = 0.5; if (b) { const d = dist(p, b) || 1; step(g, { mx: (b.x - p.x) / d, mz: (b.z - p.z) / d, use: i % 9 === 0 }) } else step(g, {}); on ||= cd.again > 0 }
  assert.ok(on); assert.equal(g.phase, 'finale'); assert.equal(cd.id, 'edict'); for (let i = 0; i < 20 && !p.write; i++) step(g, { name: i % 2 === 0 }); assert.ok(p.write, '落款寫得出來')
})

// ── 整體 ──
const play = (o, kind, seed, n) => { const g = createGame(o), b = makeBot(kind, seed), seen = new Set(); for (let i = 0; i < n; i++) { step(g, b(g)); for (const e of drain(g)) seen.add(e.type) } assert.ok([...g.enemies, ...g.thralls, g.player].every((e) => Number.isFinite(e.x + e.z + e.hp))); return { sum: [g.t, g.kills, g.player.x, g.player.hp, g.rs, g.nid], seen } }
test('全部裝備一起帶，三座墓與三位王各打一分鐘不出錯，同種子結果一致；新事件都出現過', () => {
  const relics = Object.keys(RELICS), seen = new Set()
  for (const [where, R, kind] of [[1, NEW, 'mix'], ['boss', relics, 'thrall'], [6, relics, 'fire'], ['boss2', relics, 'mix'], [9, relics, 'thunder'], [10, relics, 'thrall'], ['boss3', relics, 'mix'], ['boss3', NEW, 'thrall']]) {
    const o = () => ({ seed: 3, at: where, relics: R, names: ['stele', 'toll'], boons: { hp: 400 }, ...(where === 9 ? { room: 'mirror' } : null) }), a = play(o(), kind, 3, 3600); for (const t of a.seen) seen.add(t); assert.ok(a.sum.every(Number.isFinite)); assert.deepEqual(play(o(), kind, 3, 3600).sum, a.sum, `${where}`)
  }
  for (const t of ['recoil', 'seamCut', 'seamBoom', 'coffinDrop', 'coffinSlam', 'vigilBlock', 'vigilBite', 'ram', 'ramHit', 'boneBurst', 'debtMark', 'debtFire', 'debtHit']) assert.ok(seen.has(t), t)
})
test('隨便哪兩件都能一起帶', () => {
  const L = Object.keys(RELICS); let k = 0
  for (const a of NEW) for (const b of L) if (a !== b && (!NEW.includes(b) || a < b)) play({ seed: ++k, at: [1, 'boss', 6, 'boss2', 9, 'boss3'][k % 6], relics: [a, b], names: [['stele', 'toll'], ['edict', 'stele'], ['stele', 'seize']][k % 3], boons: { hp: 300 } }, ['mix', 'thrall', 'fire', 'thunder'][k % 4], k, 400)
})
test('沒帶這八件：新的陣列一直是空的，也沒有新事件', () => {
  const old = Object.keys(RELICS).filter((r) => !NEW.includes(r)); for (const [where, kind] of [[1, 'mix'], ['boss2', 'thrall'], [9, 'fire']]) {
    const g = createGame({ seed: 4, at: where, relics: old, names: ['stele', 'toll'], boons: { hp: 300 } }), b = makeBot(kind, 4)
    for (let i = 0; i < 1800; i++) { step(g, b(g)); if (g.player.relics.some((r) => NEW.includes(r))) break; for (const k of ['recoils', 'seams', 'coffins', 'spikes', 'debts']) assert.equal(g[k].length, 0); assert.ok(!g.thralls.some((t) => t.orbit) && !g.enemies.some((e) => e.fly)); for (const e of drain(g)) assert.ok(!/^(recoil|seam|coffin(Drop|Slam)|vigil|ram|bone|debt)/.test(e.type), e.type) }
  }
})
test('換房間：場上的新東西全部清掉', () => {
  const g = room(NEW); g.phase = 'enter'; g.phaseDur = 0.9; g.phaseT = 0; g.next = { room: 'bells', reward: 'dash' }; for (const k of ['recoils', 'seams', 'coffins', 'spikes', 'debts']) g[k].push({ id: 1, x: 0, z: 0, x0: 0, z0: 0, x1: 1, z1: 1, vx: 0, vz: 0, t: 0, dur: 1e9, r: 1, grp: { hit: new Map(), owed: new Set() } })
  go(g, 40, STAY); for (const k of ['recoils', 'seams', 'coffins', 'spikes', 'debts']) assert.equal(g[k].length, 0, k)
})
