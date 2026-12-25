// 新裝備與新共鳴：node --test test/gear.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, RELICS, COMBOS, SKILLS } from '../src/sim/index.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall } from '../src/sim/player.js'
import { damage, kill, dist } from '../src/sim/core.js'
import { GEAR, chill } from '../src/sim/gear.js'

function go(g, n, cmd) {
  const ev = []
  for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : i ? { mx: cmd?.mx, mz: cmd?.mz } : cmd); ev.push(...drain(g)) }
  return ev
}
const of = (ev, type) => ev.filter((e) => e.type === type), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s)
function room(relics = []) {
  const g = createGame({ seed: 5, relics }); g.batchIn = 1e9; step(g, {}); g.arena.pillars = []
  g.player.x = g.player.px = g.player.z = g.player.pz = 0; g.queue = []; drain(g); return g
}
/** 靶子；not 'spawn' 的 live 會自己動 */
function dummy(g, kind, x, z, { hp = 9999, face, ...o } = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; if (face != null) e.a = face; drain(g); return e }
const ready = (g, x, z, big) => { const t = addThrall(g, x, z, big); t.act = 'idle'; t.cool = 1e9; return t }
const hold = (n, tx, tz = 0) => (g, i) => ({ bolt: i < n, tx, tz })
const DASH = { dash: true, tx: 9, tz: 0 }, LEFT = -Math.PI / 2

test('每件裝備都標了改哪一招；說明 25 字內', () => {
  assert.equal(Object.keys(RELICS).length, 16); assert.equal(Object.keys(COMBOS).length, 20)
  for (const r of Object.values(RELICS)) { assert.ok(['bolt', 'dash', 'rain', 'raise', 'roll'].includes(r.skill), r.id); assert.ok(r.name && r.slot && [...r.desc].length <= 25, r.id) }
  for (const c of Object.values(COMBOS)) for (const q of c.parts) assert.ok(RELICS[q], c.id)
})

test('遊魂珠：最後一個目標身上留雷球，持續電附近，時間到消失', () => {
  const g = room(['orb']); dummy(g, 'crawler', 4, 0); const e = dummy(g, 'crawler', 7, 0), by = dummy(g, 'shield', 8, 1.5, { face: LEFT })
  by.x = 9.5; by.z = 2 // 雷跳不到最後，球電得到
  const ev = go(g, 1, { bolt: true, tx: 4, tz: 0 }); assert.equal(of(ev, 'orb').length, 1); assert.ok(g.orbs[0].x > e.x - 0.1)
  const v = go(g, 160); assert.ok(src(v, 'orb').length >= 4); assert.equal(g.orbs.length, 0)
  const n = room(); dummy(n, 'crawler', 4, 0); go(n, 1, { bolt: true, tx: 4, tz: 0 }); assert.equal(n.orbs.length, 0)
})

test('吞雷管：按住蓄滿放開射雷柱，貫穿整排、推開舉盾的；沒蓄滿或不足三格是普通鏈雷', () => {
  const g = room(['beam']), E = [3, 5, 7, 9, 11].map((x) => dummy(g, 'crawler', x, 0)), s = dummy(g, 'shield', 13, 0, { face: LEFT })
  const ev = go(g, 40, hold(30, 9)); assert.equal(of(ev, 'beam').length, 1); assert.equal(of(ev, 'cast').length, 1); assert.equal(g.player.charge, 0); assert.equal(g.player.cd.bolt.n, 0)
  assert.ok(E.every((e) => e.hp === 9999 - GEAR.beam.dmg)); assert.ok(s.x > 13.2 && s.hp < 9999 && s.hp > 9999 - GEAR.beam.dmg)
  const h = room(['beam']); dummy(h, 'crawler', 4, 0); const tap = go(h, 20, hold(6, 4)); assert.equal(of(tap, 'beam').length, 0); assert.equal(of(tap, 'bolt').length, 1); assert.equal(h.player.cd.bolt.n, 2)
  const low = go(h, 40, hold(35, 4)); assert.equal(of(low, 'beam').length, 0); assert.ok(of(low, 'bolt').length >= 1)
  const q = room(['beam']); go(q, 20, hold(99, 4)); assert.ok(q.player.charge > 0.5 && q.player.charge < 1)
})

test('遲來的影：0.8 秒後照原路再斬一次', () => {
  const g = room(['echo']); go(g, 20, DASH); assert.equal(g.echoes.length, 1); const e = dummy(g, 'crawler', 3, 0); g.player.z = 6
  const v = go(g, 50); const o = of(v, 'echoDash'); assert.equal(o.length, 1); assert.ok(Math.abs(o[0].x1 - 6.5) < 0.2); assert.equal(e.hp, 9999 - GEAR.echo.dmg); assert.equal(g.echoes.length, 0)
})

test('拖屍鉤：斬過的小怪堆到終點，菁英拖不動；斬回時拖回來', () => {
  const g = room(['hook', 'hilt']), E = [1.5, 3, 4.5].map((x) => dummy(g, 'crawler', x, 0)), big = dummy(g, 'ghoul', 2.5, 0, { elite: true, hp: 9999 })
  const v = go(g, 32, DASH); assert.equal(of(v, 'hook')[0].n, 3); for (const e of E) assert.ok(dist(e, { x: 8, z: 0 }) < 1.6, `x ${e.x}`); assert.ok(big.x < 4)
  go(g, 40, { dash: true }); const moved = E.filter((e) => e.x < 2); assert.ok(moved.length === 0 || moved.length === 3) // 終點前方的沒被斬到就不動
  const h = room(['hook', 'hilt']); go(h, 20, DASH); const f = dummy(h, 'crawler', 3, 0); const w = go(h, 40, { dash: true }); assert.equal(of(w, 'hook').length, 1); assert.ok(f.x < 0.5, `x ${f.x}`)
})

test('傾火壺：火浪往準心推 11 公尺，推著小怪走，不留火雨', () => {
  const g = room(['wave']); g.player.x = -6; const e = dummy(g, 'ghoul', -2, 1.5), off = dummy(g, 'ghoul', -2, 5), boss = dummy(g, 'ghoul', 0, 0, { elite: true, hp: 9999 })
  const v = go(g, 110, { rain: true, tx: 9, tz: 0 }); assert.equal(of(v, 'wave2').length, 1); assert.equal(g.rains.length + g.waves.length, 0)
  assert.ok(e.x > 3, `x ${e.x}`); assert.equal(off.hp, 9999); assert.ok(boss.hp <= 9999 - GEAR.wave.big && boss.x < 1)
})

test('傾火壺＋隨行火袍：火浪以自己為中心往外成環，連三圈', () => {
  const g = room(['wave', 'cloak']), E = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => dummy(g, 'ghoul', Math.sin(i * 0.785) * 2.5, Math.cos(i * 0.785) * 2.5))
  go(g, 70, { rain: true }); assert.ok(E.every((e) => e.hp < 9999 && dist(e, g.player) > 4), '每個方向都被推開')
  assert.equal(of(go(g, 180), 'wave2').length, 2)
})

test('灰燼冠：火雨結束把人吸到中心再爆', () => {
  const g = room(['crown']); go(g, 1, { rain: true, tx: 6, tz: 0 }); const e = dummy(g, 'ghoul', 6, 4.5)
  const v = go(g, 238); assert.equal(e.hp, 9999); const w = go(g, 30); v.push(...w)
  assert.equal(of(w, 'implode').length, 1); assert.equal(src(w, 'implode').length, 1); assert.ok(e.z < 3)
})

test('縫屍線：只有一具巨屍，屍體越多越大，砸地打一片；最多兩具', () => {
  const size = (n) => { const g = room(['giant']); for (let i = 0; i < n; i++) kill(g, dummy(g, 'crawler', 4 + i * 0.3, 1), 0, 1, 1, 'x'); g.enemies = []; go(g, 1, { raise: true, tx: 5, tz: 0 }); assert.equal(g.thralls.length, 1); assert.ok(g.thralls[0].giant); return g.thralls[0].scale }
  assert.ok(size(0) < size(3)); assert.ok(size(3) < size(6))
  const g = room(['giant']); const E = [-1, 0, 1].map((z) => dummy(g, 'shield', 7, z, { face: LEFT })); const v = go(g, 120, { raise: true, tx: 5, tz: 0 })
  assert.ok(of(v, 'giantSlam').length >= 1); assert.ok(E.every((e) => e.hp < 9999))
  for (let i = 0; i < 4; i++) { g.player.cd.raise.t = 0; go(g, 30, { raise: true, tx: 5, tz: 0 }) } assert.equal(g.thralls.length, 2)
})

test('牽魂索：再按一次，亡僕撲向準心撞飛敵人；一次起屍只能撲一次', () => {
  const g = room(['leash']); go(g, 40, { raise: true, tx: 2, tz: 0 }); assert.ok(g.player.cd.raise.again > 0); const e = dummy(g, 'ghoul', 6, 0)
  const v = go(g, 30, { raise: true, tx: 9, tz: 0 }); assert.equal(of(v, 'leash')[0].n, 2); assert.ok(src(v, 'leash').length >= 1); assert.ok(e.x > 6.4); assert.ok(g.thralls.every((t) => t.x > 6))
  assert.equal(of(go(g, 30, { raise: true, tx: 0, tz: 0 }), 'leash').length, 0)
  const n = room(); go(n, 40, { raise: true, tx: 2, tz: 0 }); assert.equal(of(go(n, 5, { raise: true }), 'leash').length, 0)
})

test('霜骨踝：翻滾沿路結霜，踩到凍住不動 1.2 秒，挨打碎裂多受傷；不會被凍到死', () => {
  const g = room(['frost']); go(g, 20, { roll: true, mx: 1 }); assert.ok(g.frosts.length >= 3); g.player.x = -6
  const e = spawn(g, 'ghoul', 2, 0); e.act = 'walk'; e.hp = 9999; const v = go(g, 2); assert.equal(of(v, 'freeze').length, 1); const x = e.x; go(g, 60); assert.ok(Math.abs(e.x - x) < 0.01); assert.ok(e.frozen > 0)
  const hp = e.hp, w = (damage(g, e, 32, { source: 'bolt' }), drain(g)); assert.equal(of(w, 'shatter').length, 1); assert.equal(hp - e.hp, 62); assert.equal(e.frozen, 0)
  chill(g, e); assert.equal(e.frozen, 0, '剛化開不會馬上又結'); const s = dummy(g, 'shield', 5, 5, { face: LEFT }); chill(g, s); assert.ok(damage(g, s, 20, { source: 'bolt', sx: 0, sz: 5 }) > 0, '凍住的盾擋不了')
})

test('蛻下的皮：翻滾原地留假人兩秒，敵人與咒祭都改打它', () => {
  const run = (relics) => { const g = room(relics); g.player.cd.roll.n = 2; go(g, 20, { roll: true, mx: 1 }); g.player.x = 4; const e = spawn(g, 'ghoul', 0, -4); e.act = 'walk'; e.cool = 0; const c = spawn(g, 'caster', -3, 5); c.act = 'walk'; c.cool = 0; g.player.hp = 100; return { g, e, v: go(g, 60) } }
  const a = run(['decoy']); assert.equal(a.g.decoys.length, 1); assert.ok(dist(a.e, { x: 0, z: 0 }) < 3.5); assert.equal(of(a.v, 'hurt').length, 0)
  assert.equal(of(go(a.g, 60), 'decoyEnd').length, 1); assert.equal(a.g.decoys.length, 0); assert.equal(run([]).g.decoys.length, 0)
})

const CASE = {
  'beam+fork': (r) => { const g = room(r); dummy(g, 'crawler', 5, 0); dummy(g, 'crawler', 6, 3); dummy(g, 'crawler', 6, -3); return src(go(g, 40, hold(30, 9)), 'tree').length === 2 },
  'orb+rod': (r) => { const g = room(r), t = ready(g, 6, 2); dummy(g, 'crawler', 5, 0); go(g, 1, { bolt: true, tx: 5, tz: 0 }); go(g, 5); t.x = 3; t.z = 5; go(g, 40); return g.orbs.length === 1 && g.orbs[0].on === t.id && dist(g.orbs[0], t) < 1 },
  'boots+echo': (r) => { const g = room(r); go(g, 20, DASH); const n = g.walls.length; go(g, 50); return g.walls.length === n + 2 && n === 1 },
  'crown+hook': (r) => { const g = room(r); go(g, 1, { rain: true, tx: 0, tz: 5 }); go(g, 40); if (!g.rains.length) return false; go(g, 20, DASH); return dist(g.rains[0], g.player) < 0.5 },
  'frost+hook': (r) => { const g = room(r), e = dummy(g, 'crawler', 3, 0), v = go(g, 40, DASH); return of(v, 'freeze').length === 1 && e.frozen > 0 && e.x > 6 },
  'orb+wave': (r) => { const g = room(r); dummy(g, 'ghoul', 3, 0); const v = go(g, 90, { rain: true, tx: 9, tz: 0 }); return src(v, 'storm').length >= 2 },
  'crown+mask': (r) => { const g = room(r), t = ready(g, 5, 0), e = dummy(g, 'ghoul', 5, 4.2); t.hp = 0; const v = go(g, 40); return of(v, 'implode').length === 1 && src(v, 'blast').length === 1 && e.z < 4.2 },
  'giant+rod': (r) => { const g = room(r); ready(g, 5, 0, r.includes('giant') ? 2 : 0); dummy(g, 'shield', 5, 2.5, { face: 0 }); const v = go(g, 1, { bolt: true, tx: 5, tz: 0 }); return of(v, 'giantSlam').length === 1 && src(v, 'rod').length === 1 },
  'boots+giant': (r) => { const g = room(r); dummy(g, 'shield', 7, 0); go(g, 110, { raise: true, tx: 5, tz: 0 }); return g.rains.some((q) => q.small) },
  'leash+mask': (r) => { const g = room(r); go(g, 40, { raise: true, tx: 2, tz: 0 }); const v = go(g, 30, { raise: true, tx: 9, tz: 0 }); return of(v, 'blast').length === 2 && of(v, 'blast').every((b) => b.x > 7) },
  'fork+frost': (r) => { const g = room(r), E = [3, 6, 9, 12].map((x) => dummy(g, 'crawler', x, 0)); chill(g, E[0]); chill(g, E[1]); go(g, 1, { bolt: true, tx: 3, tz: 0 }); return E.every((e) => e.hp < 9999) },
  'decoy+mask': (r) => { const g = room(r); go(g, 20, { roll: true, mx: 1 }); const e = dummy(g, 'crawler', 0, 2), v = go(g, 130); return of(v, 'blast').length === 1 && e.hp < 9999 },
}
for (const id in CASE) test(`共鳴 ${id} ${COMBOS[id].name}：兩件都有才觸發`, () => {
  assert.equal(CASE[id](COMBOS[id].parts), true); for (const r of COMBOS[id].parts) assert.ok(!CASE[id]([r]), `只有 ${r} 不該觸發`)
})
test('連環殉＋縫屍線：引爆後補回來的還是巨屍，但小一號', () => {
  const g = room(['mask', 'rod', 'giant']); ready(g, 5, 0, 2.5); const v = go(g, 1, { bolt: true, tx: 5, tz: 0 })
  assert.equal(of(v, 'blast').length, 1); assert.equal(g.thralls.length, 1); assert.ok(g.thralls[0].giant && g.thralls[0].scale < 2.5)
})

function rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
/** 隨機裝備＋亂按，每步檢查數字與數量上限 */
function fuzz(seed) {
  const r = rng(seed * 977), ids = Object.keys(RELICS), relics = []
  for (let n = 2 + Math.floor(r() * 5); n > 0; n--) relics.push(ids[Math.floor(r() * ids.length)])
  const g = createGame({ seed, relics, names: r() < 0.3 ? ['toll'] : [], at: [1, 2, 3, 'boss', 'finale'][seed % 5] }); let h = 0, cmd = {}, held = 0
  for (let i = 0; i < 60 * 25; i++) {
    if (held-- <= 0) { held = 5 + r() * 40; const a = r() * 6.28, q = r() * 12; cmd = { mx: Math.sin(a), mz: Math.cos(a), tx: g.player.x + Math.sin(q) * q, tz: g.player.z + Math.cos(q) * q, bolt: r() < 0.5 } }
    const c = { ...cmd }; for (const k of ['dash', 'rain', 'raise', 'roll', 'name']) c[k] = r() < 0.04
    if (g.phase !== 'dead' && g.phase !== 'win') g.player.hp = Math.max(g.player.hp, 60)
    step(g, c)
    for (const e of drain(g)) for (const k in e) if (typeof e[k] === 'number') { if (!Number.isFinite(e[k])) assert.fail(`${relics} ${e.type}.${k}`); h = (Math.imul(h, 31) + Math.round(e[k] * 1000)) | 0 }
    for (const [L, max] of [['enemies', 90], ['thralls', 9], ['orbs', 4], ['waves', 18], ['echoes', 4], ['frosts', 20], ['decoys', 2], ['implodes', 14], ['rains', 18], ['walls', 16], ['drags', 90]]) {
      assert.ok(g[L].length <= max, `${relics} ${L} ${g[L].length}`)
      if (i % 5 === 0) for (const o of g[L]) for (const k in o) if (typeof o[k] === 'number' && !Number.isFinite(o[k])) assert.fail(`${relics} ${L}.${k}`)
    }
    assert.ok(Number.isFinite(g.player.x + g.player.z + g.player.a + g.player.hp + g.player.charge), `${relics}`)
  }
  return h
}
test('120 組隨機裝備×隨機輸入：不拋錯、沒有 NaN、數量有上限；同種子可重播', () => {
  for (let s = 1; s <= 120; s++) { const h = fuzz(s); if (s % 20 === 0) assert.equal(fuzz(s), h, `種子 ${s} 重播不一樣`) }
})
