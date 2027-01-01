// 刻碑買來的招〈立碑〉：node --test test/stele.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, SKILLS, MOVES } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall } from '../src/sim/player.js'
import { dist, inPit } from '../src/sim/core.js'
import { makeBot } from './bot.mjs'

const S = SKILLS.stele, STAY = () => ({})
const go = (g, n, cmd) => { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz, tx: cmd?.tx, tz: cmd?.tz } : cmd); ev.push(...drain(g)) } return ev }
const of = (ev, t) => ev.filter((e) => e.type === t), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s)
function room(more = {}) { const g = createGame({ seed: 5, names: ['stele'], ...more }); g.batchIn = 1e9; step(g, {}); g.arena.pillars = []; const p = g.player; p.x = p.px = p.z = p.pz = 0; g.queue = []; drain(g); return g }
function dummy(g, kind, x, z, { hp = 9999, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; drain(g); return e }
const cast = (x, z = 0) => ({ name: true, tx: x, tz: z })

test('第一下：在準心立起（最遠九公尺），震開兩公尺內的小怪；站六秒自己碎掉，不造成傷害', () => {
  const g = room(), e = dummy(g, 'ghoul', 5, 1.5), far = dummy(g, 'ghoul', 5, 4), ev = go(g, 30, cast(5))
  assert.equal(g.steles.length, 1); assert.deepEqual([g.steles[0].x, g.steles[0].z, g.steles[0].act, g.steles[0].hostile], [5, 0, 'stand', false]); assert.equal(of(ev, 'steleRise')[0].r, S.push)
  assert.equal(9999 - e.hp, S.riseDmg); assert.ok(e.z > 2.2, `${e.z}`); assert.equal(far.hp, 9999)
  const v = go(g, 380, STAY); assert.equal(of(v, 'steleEnd').length, 1); assert.equal(of(v, 'hit').length, 0); assert.equal(g.steles.length, 0); assert.ok(g.player.cd.name.t > 0)
  const h = room(); go(h, 1, cast(14)); assert.ok(Math.abs(h.steles[0].x - S.range) < 1e-6)
})
test('不落在坑裡、牆裡、機關裡', () => {
  for (const r of ['pit', 'crypt', 'bells', 'hold']) { const g = createGame({ seed: 5, names: ['stele'], at: 2, room: r }); for (const [x, z] of [[-9, -4], [0, -5.4], [-6, 3.8], [14.9, 10.9], [0, 0], [11.5, 0]]) { g.player.x = x * 0.8; g.player.z = z; g.player.cd.name.t = 0; g.steles = []; g.player.act = 'idle'; g.player.buf.name = 0; step(g, {}); g.player.held = {}; step(g, { name: true, tx: x, tz: z }); const s = g.steles[0]; if (!s) continue; assert.ok(!inPit(g, s.x, s.z), r); assert.ok(Math.abs(s.x) <= 14.1 + 1e-6 && Math.abs(s.z) <= 10.1 + 1e-6); for (const q of [...g.arena.pillars, ...g.arena.props]) assert.ok(dist(q, s) > q.r, `${r} ${x} ${z}`) } }
})
test('站著的碑擋掉碰到的魂彈', () => {
  const g = room(); go(g, 30, cast(4)); g.shots.push({ id: 1, x: 8, z: 0, px: 8, pz: 0, y: 1, vx: -6, vz: 0, t: 0, dmg: 14 }, { id: 2, x: 8, z: 1.5, px: 8, pz: 1.5, y: 1, vx: -6, vz: 0, t: 0, dmg: 14 })
  const ev = go(g, 50, STAY); assert.equal(of(ev, 'steleBlock').length, 1); assert.equal(g.shots.length, 1); assert.equal(g.player.hp, 100)
})
test('敵人走不過去，但繞得過來，正面撞上也不會黏住；主角與亡僕不被擋', () => {
  for (const kind of ['crawler', 'ghoul', 'shield']) { const g = room(); go(g, 30, cast(4)); const e = spawn(g, kind, 9, 0); e.act = 'walk'; e.sp = 1; let near = 9; for (let i = 0; i < 230; i++) { g.player.inv = 1; step(g, {}); if (g.steles.length) near = Math.min(near, dist(e, g.steles[0])) } assert.ok(near >= S.r + e.r - 0.1, `${kind} 穿過去了 ${near}`); assert.ok(dist(e, g.player) < 3.5, `${kind} 卡住 ${e.x}`) }
  const g = room(); go(g, 30, cast(2)); go(g, 60, () => ({ mx: 1 })); assert.ok(g.player.x > 4); const t = addThrall(g, 2, 0); go(g, 20, STAY); assert.ok(Math.abs(t.x - 2) < 0.1)
})
test('第二下：朝準心倒下，砸中一長條：破盾、推開、暈；頭目不暈；留下碎石讓小怪變慢', () => {
  const g = room(), p = g.player; go(g, 40, cast(3)); assert.ok(p.cd.name.again > 0); const sh = dummy(g, 'shield', 7, 0), side = dummy(g, 'ghoul', 7, 3), k = dummy(g, 'scribe', 9, 1)
  const ev = go(g, 30, cast(9)); assert.equal(of(ev, 'steleFall').length, 1); assert.ok(Math.abs(of(ev, 'steleFall')[0].a - Math.PI / 2) < 1e-6)
  const m = of(ev, 'steleSlam')[0]; assert.deepEqual([m.n, m.w, m.hostile, m.x0, Math.round(m.x1)], [2, S.w, false, 3, 10]); assert.equal(9999 - sh.hp, S.dmg); assert.equal(of(ev, 'shieldBreak').length, 1); assert.ok(sh.stun > 0); assert.equal(k.stun, 0); assert.equal(side.hp, 9999); assert.equal(of(ev, 'noCd').length, 0)
  assert.equal(g.steles.length, 0); assert.equal(g.rubble.length, 1); assert.equal(p.cd.name.again, 0); assert.ok(p.cd.name.t > 10)
  const pace = (on) => { const h = room(); if (on) h.rubble.push({ id: 1, x0: 0, z0: 0, x1: 12, z1: 0, w: 2, t: 0, dur: 9 }); const e = spawn(h, 'crawler', 12, 0); e.act = 'walk'; e.sp = 1; go(h, 30, STAY); return 12 - e.x }; assert.ok(Math.abs(pace(true) / pace(false) - S.slow) < 0.02)
})
test('按著不放不會自己倒；急著連按兩下會記住，一站穩就倒', () => {
  const g = room(); let ev = go(g, 120, () => cast(4)); assert.equal(of(ev, 'steleFall').length, 0)
  const h = room(); ev = go(h, 60, (_, i) => (i === 0 || i === 8 ? cast(4) : { tx: 9, tz: 0 })); assert.equal(of(ev, 'steleSlam').length, 1); assert.equal(of(ev, 'noCd').length, 0)
  const f = room(); ev = go(f, 30, cast(4)); ev = go(f, 30, { name: true, tx: f.steles[0].x, tz: 0 }); assert.ok(Math.abs(of(ev, 'steleFall')[0].a - Math.PI / 2) < 1e-6, '準心在碑上就往前倒')
})
test('鏈雷把碑當成一跳，不扣跳躍次數，同一發一次；倒下的碑砸得破棺、推得倒書架', () => {
  const g = room(); go(g, 30, cast(6)); const L = [9, 11, 13].map((x) => dummy(g, 'ghoul', x, 0)); g.player.cd.bolt.n = 3; const ev = go(g, 1, { bolt: true, tx: 6, tz: 0 }); assert.ok(L.every((e) => e.hp < 9999), '碑之後還能打三個'); assert.equal(of(ev, 'bolt')[0].pts.filter((q) => q.x === 6).length, 1)
  const c = createGame({ seed: 5, at: 2, room: 'crypt', names: ['stele'] }); c.batchIn = 1e9; const q = c.arena.props[4]; c.player.x = q.x; c.player.z = q.z + 5; go(c, 40, { name: true, tx: q.x, tz: q.z + 3 }); go(c, 30, { name: true, tx: q.x, tz: q.z }); assert.ok(q.dead)
  const s = createGame({ seed: 5, at: 7, room: 'shelves', names: ['stele'] }); s.batchIn = 1e9; const b = s.arena.props[5]; s.player.x = b.x; s.player.z = b.z + 5; go(s, 40, { name: true, tx: b.x, tz: b.z + 3 }); go(s, 30, { name: true, tx: b.x, tz: b.z }); assert.ok(b.dead)
})
test('鏡廊：倒影也立一塊、一起倒，打得到蒙面的', () => {
  const g = createGame({ seed: 5, at: 9, names: ['stele'] }); g.batchIn = 1e9; g.player.x = -3; g.player.z = 0; const e = dummy(g, 'ghoul', 8, 0, { veiled: true }); go(g, 40, cast(-5)); assert.equal(g.steles.length, 2); const ev = go(g, 30, cast(-9)); assert.equal(of(ev, 'steleSlam').length, 2); assert.ok(e.hp < 9999)
})
test('換房收掉；被除名時不能再按；屍潮頂掉那一格也不出錯', () => {
  const g = room(); go(g, 40, cast(4)); g.player.sealed = { skill: 'name', t: 0, dur: 8, hp0: 1, need: 1 }; assert.equal(of(go(g, 30, cast(9)), 'steleFall').length, 0)
  const h = room(); go(h, 40, cast(4)); h.phase = 'door'; h.doors = [{ id: 1, x: 0, z: 0, room: 'pit', reward: 'any', near: 1 }]; h.player.x = h.player.z = 0; go(h, 90, STAY); assert.equal(h.steles.length, 0); assert.equal(h.player.cd.name.again, 0)
  const f = createGame({ seed: 2, at: 'finale', names: ['stele', 'edict'] }), b = makeBot('mix', 2); for (let i = 0; i < 3000; i++) step(f, b(f)); assert.ok(Number.isFinite(f.player.x))
})
const rest = (g) => { if (g.boss.act !== 'idle' && g.boss.act !== 'walk') g.boss.gap = 9; else if (!g.boss.q.length) g.boss.gap = 9 } // 只看這一招
function duel(z = 8) { const g = createGame({ seed: 4, at: 'boss3', names: ['stele', 'toll'] }); for (let i = 0; i < 400 && g.phase !== 'boss'; i++) step(g, {}); const e = g.boss; e.q = ['held']; e.held = 'stele'; e.heldHp = e.hp; g.player.robbed = { slot: 'name', id: 'stele' }; e.x = 0; e.z = 0; g.player.x = 0; g.player.z = z; e.act = 'idle'; e.gap = 0; drain(g); return g }
test('無名王撕走立碑：碑立在你面前、朝你倒下；站著會被砸，走得開；斬他就搶回來、碑也碎掉', () => {
  const g = duel(), ev = go(g, 90, (q) => { rest(q); return {} }); assert.equal(of(ev, 'steleRise')[0].hostile, true); assert.equal(of(ev, 'steleFall')[0].hostile, true); assert.equal(of(ev, 'steleSlam')[0].hostile, true); assert.equal(of(ev, 'hurt')[0].dmg, MOVES.held.stele)
  const d = duel(), dv = go(d, 90, (q) => { rest(q); return q.warns.some((w) => w.dur - w.t < 0.3) ? { mx: 1, roll: true } : {} }); assert.equal(of(dv, 'steleSlam').length, 1); assert.equal(of(dv, 'hurt').length, 0)
  const s = duel(5); go(s, 20, STAY); assert.equal(s.steles.length, 1); const sv = go(s, 40, { dash: true, tx: 0, tz: 0 }); assert.equal(of(sv, 'takeBack').length, 1); assert.equal(of(sv, 'steleSlam').length, 0); assert.equal(s.steles.length, 0); assert.equal(s.player.robbed, null)
})
test('帶著立碑，各種機器人在每一位王面前打一分鐘不出錯，同種子結果一致', () => {
  for (const at of ['boss', 'boss2', 'boss3', 8, 10]) for (const names of [['stele'], ['toll', 'stele']]) {
    const one = () => { const g = createGame({ seed: 7, at, names }), b = makeBot('mix', 7); for (let i = 0; i < 3600; i++) step(g, b(g)); return [g.t, g.kills, g.player.x, g.player.hp, g.rs] }
    const a = one(); assert.ok(a.every(Number.isFinite)); assert.deepEqual(one(), a, `${at}`)
  }
})
