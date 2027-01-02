import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlanner, styleOf, SOURCE, newHold, startHold, stepHold, tossOf, tossAt, tossTime, slide, LAG, FULL } from '../src/view/hit-plan.js'
import { createGame, step, drain } from '../src/sim/index.js'

const P = { x: 0, z: 0, a: 0 }, dt = 1 / 60
const hit = (id, source, o = {}) => ({ type: 'hit', id, kind: 'crawler', x: id * 0.5, z: -2, dmg: 30, source, crit: false, ...o })
const plan = (ev, p = P, t = 1) => createPlanner().plan(ev, p, t)

test('四招的長相與停頓各不相同；輕重分得出來', () => {
  const S = ['bolt', 'dash', 'rain', 'thrall'].map(styleOf); assert.equal(new Set(S.map((s) => s.style)).size, 4)
  assert.ok(styleOf('dash').hold > styleOf('bolt').hold); assert.equal(styleOf('rain').hold, 0); assert.ok(styleOf('fireball').hold >= 0.06)
  assert.ok(!styleOf('thrall').heavy && styleOf('blast').heavy && styleOf('dash').heavy && !styleOf('bolt').heavy)
  for (const k in SOURCE) assert.ok(SOURCE[k].hold <= 0.1, k)
})
test('流派核心的四種來源：天雷與小火不停頓，撞骨與殘影算重擊', () => {
  assert.equal(styleOf('burst').style, 'bolt'); assert.equal(styleOf('burst').hold, 0); assert.equal(styleOf('ember').hold, 0); assert.ok(styleOf('roll').heavy && styleOf('after').heavy && styleOf('roll').hold > 0)
  const o = plan(Array.from({ length: 20 }, (_, i) => hit(i, 'burst'))); assert.equal(o.hits.filter((h) => h.full).length, FULL); assert.equal(o.merged.length, 1)
})
test('菁英的名六種來源：撲咬與頂盾是重擊、停最久、會頂鏡頭；唸彈與屍犬輕', () => {
  for (const s of ['volley', 'brand', 'pounce', 'hound', 'bulwark', 'phalanx']) assert.ok(SOURCE[s], s)
  for (const s of ['pounce', 'bulwark']) assert.ok(styleOf(s).heavy && styleOf(s).push && styleOf(s).hold > styleOf('bolt').hold, s)
  for (const s of ['volley', 'hound']) assert.ok(!styleOf(s).heavy && styleOf(s).hold <= 0.03, s)
  const o = plan(Array.from({ length: 20 }, (_, i) => hit(i, 'volley'))); assert.equal(o.hits.filter((h) => h.full).length, FULL); assert.equal(o.merged.length, 1)
})
test('墓相的兩種來源：爆骨會連鎖，算重擊但停得短；喪鐘砸人算重擊', () => {
  assert.ok(SOURCE.bones && SOURCE.knell); assert.ok(styleOf('bones').heavy && styleOf('bones').hold <= 0.03); assert.ok(styleOf('knell').heavy && styleOf('knell').hold > styleOf('bones').hold)
})
test('同一格十人：最多三個完整、只有一個合併、數字最多六個完整大小', () => {
  for (const s of ['bolt', 'dash', 'rain', 'toll', 'blast']) {
    const o = plan([...Array.from({ length: 10 }, (_, i) => hit(i, s)), { type: 'multi', n: 10, source: s, x: 0, z: 0 }])
    assert.equal(o.hits.length, 10); assert.equal(o.hits.filter((h) => h.full).length, FULL); assert.equal(o.merged.length, 1); assert.equal(o.merged[0].n, 10); assert.equal(o.hits.filter((h) => h.num === 1).length, 6)
  }
  assert.equal(plan([1, 2, 3].map((i) => hit(i, 'bolt'))).merged.length, 0)
})
test('完整命中挑最重的，一樣重挑離主角近的；王一定完整', () => {
  const o = plan([hit(9, 'bolt'), hit(1, 'bolt'), hit(8, 'bolt', { dmg: 80 }), hit(2, 'bolt'), hit(7, 'bolt'), hit(20, 'bolt', { kind: 'bellking', dmg: 1 })])
  assert.deepEqual(o.hits.filter((h) => h.full).map((h) => h.id).sort((a, b) => a - b), [1, 2, 8, 20])
})
test('斬行分散在好幾格打中：名額跨格共用，最後只合併一次', () => {
  const q = createPlanner(); let full = 0, merged = 0
  for (let i = 0; i < 10; i++) { const ev = [hit(i, 'dash')]; if (i === 9) ev.push({ type: 'multi', n: 10, source: 'dash', x: 0, z: 0 }); const o = q.plan(ev, P, 1 + i * dt); full += o.hits.filter((h) => h.full).length; merged += o.merged.length; if (i === 9) assert.equal(o.merged[0].pts.length, 10) }
  assert.equal(full, FULL); assert.equal(merged, 1)
  assert.equal(q.plan([hit(1, 'dash')], P, 3).hits[0].full, true)
})
test('方向：斬行照衝的方向，其他從主角往敵人；破盾算斬行，喪鐘破的不算', () => {
  const a = plan([hit(1, 'dash'), { type: 'dashEnd', x: 5, z: 0, x0: 0, z0: 0 }]).hits[0]; assert.ok(Math.abs(a.dx - 1) < 1e-9 && Math.abs(a.dz) < 1e-9)
  const m = plan([hit(1, 'dash')], { x: 0, z: 0, a: 0, dash: { dx: 0, dz: -1 } }); assert.equal(m.hits[0].dz, -1); assert.deepEqual(m.push, { x: 0, z: -1, k: 1 })
  const b = plan([hit(4, 'bolt', { x: 3, z: 0 })]); assert.equal(b.hits[0].dx, 1); assert.equal(b.push, null); assert.equal(b.calm, true)
  const sb = { type: 'shieldBreak', id: 5, x: 1, z: 0 }; assert.equal(plan([sb]).hits[0].style, 'dash'); assert.equal(plan([sb, hit(5, 'toll')]).hits.find((h) => h.type === 'shieldBreak').style, 'name')
})
test('停頓：凍住時顯示位置落後不超過 0.35 公尺，解除後 0.06 秒內追上', () => {
  for (const v of [3, 12, 40]) {
    const s = newHold(); let x = 0, most = 0, frozen = 0, free = 0; assert.ok(startHold(s, 0.08, 0, 0, 'walk'))
    for (let i = 0; i < 30; i++) { x += v * dt; const f = stepHold(s, dt, 'walk', x, 0); most = Math.max(most, Math.abs(s.ox)); if (f) frozen++; else { free += dt; if (free > 0.06 + 2 * dt) assert.equal(s.ox, 0) } }
    assert.ok(most <= LAG + 1e-9); assert.ok(frozen * dt > 0.05 && frozen * dt <= 0.09, `凍了 ${frozen} 格`)
  }
})
test('停頓：預警、出手中與頭目不凍；凍到一半開始預警就放開；連打不會一直凍', () => {
  for (const a of ['windup', 'attack']) assert.equal(startHold(newHold(), 0.08, 0, 0, a), false)
  assert.equal(startHold(newHold(), 0.08, 0, 0, 'walk', true), false); assert.equal(startHold(newHold(), 0, 0, 0, 'walk'), false)
  const s = newHold(); startHold(s, 0.08, 0, 0, 'walk'); assert.equal(stepHold(s, dt, 'walk', 0, 0), true); assert.equal(stepHold(s, dt, 'windup', 0, 0), false)
  const q = newHold(); let ice = 0; for (let i = 0; i < 60; i++) { startHold(q, 0.08, 0, 0, 'hurt'); if (stepHold(q, dt, 'hurt', 0, 0)) ice++ } assert.ok(ice / 60 < 0.27, `一秒凍了 ${ice} 格`)
})
test('屍體：重擊殺拋得更高、翻一圈、彈一下；停下的位置照原式；火雨不拋', () => {
  const a = tossOf(2, 'dash'), b = tossOf(1.2, 'bolt'), c = tossOf(1, 'rain'); assert.ok(a.h > b.h * 2 && a.turn === 1 && a.b > 0); assert.equal(b.turn, 0); assert.ok(c.h < 0.1)
  for (const o of [a, b, c]) { assert.ok(Math.abs(tossAt(o, 0).y) < 1e-9 && Math.abs(tossAt(o, o.T).y) < 1e-9 && tossAt(o, 3).y === 0); assert.equal(tossAt(o, 3).turn % 1, 0) }
  for (const pw of [1, 2, 3, 5]) { const o = tossOf(pw, 'dash'); for (let t = 0; t < 2; t += dt) assert.ok(slide(t, pw) - slide(tossTime(t, o.stop), pw) <= LAG, `power ${pw}`); assert.equal(tossTime(1, o.stop), 1) }
  assert.ok(Math.abs(slide(9, 2) - 2.2) < 1e-6)
})
test('真的規則層：斬行穿過十人，規劃不改規則狀態', () => {
  const g = createGame({ seed: 5 }); step(g, { mx: 0, mz: 0, tx: 5, tz: 0 }); drain(g); g.enemies.length = 0; Object.assign(g.player, { x: -4, z: 0, px: -4, pz: 0 })
  for (let i = 0; i < 10; i++) g.enemies.push({ id: 900 + i, kind: 'crawler', x: -2.8 + i * 0.5, z: i % 2 ? 0.4 : -0.4, px: 0, pz: 0, y: 0, a: 0, hp: 900, hpMax: 900, r: 0.45, act: 'walk', actT: 0, actDur: 0, stun: 0, burn: 0, flash: 0, scale: 1, kx: 0, kz: 0, cool: 9, side: 1, sp: 1, blockT: 0, bt: 0 })
  const q = createPlanner(); let hits = 0, full = 0, merged = 0
  for (let i = 0; i < 40; i++) { step(g, { mx: 0, mz: 0, tx: 5, tz: 0, dash: i === 1 }); const ev = drain(g), was = JSON.stringify([ev, g.player.x, g.enemies.map((e) => e.hp)]), o = q.plan(ev, g.player, i * dt); assert.equal(JSON.stringify([ev, g.player.x, g.enemies.map((e) => e.hp)]), was); hits += o.hits.length; full += o.hits.filter((h) => h.full).length; merged += o.merged.length }
  assert.ok(hits >= 8); assert.equal(full, FULL); assert.equal(merged, 1)
})
