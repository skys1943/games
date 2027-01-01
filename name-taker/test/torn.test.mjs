// 菁英的名可以撕（docs/torn.md）：node --test test/torn.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, TORN, TORN_CAP, OWNERS, CORES, RELICS, SKILLS, COMBOS, tearOptions, tornOf } from '../src/sim/index.js'
import { TEAR, eliteOf, gainTorn, loseTorn, dropPlate } from '../src/sim/torn.js'
import { CORE, gainCore } from '../src/sim/cores.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall } from '../src/sim/player.js'
import { dist, hyp, inPit, kill, fall, damage, hurtPlayer, has, combo } from '../src/sim/core.js'
import { makeDoors, pickLoot, skillOf, ELITES } from '../src/sim/rooms.js'
import { makeBot, tearChoice } from './bot.mjs'

const IDS = Object.keys(TORN), KIND = Object.keys(ELITES), of = (ev, t) => ev.filter((e) => e.type === t), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s)
const go = (g, n, cmd = {}) => { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : cmd); ev.push(...drain(g)) } return ev }
const tap = (g, k, at, n = 1) => { const c = { tx: at.x, tz: at.z }, ev = go(g, 1, { ...c, [k]: true }); ev.push(...go(g, n - 1, c)); return ev }
/** 空場 */
function room(torn, o = {}) { const g = createGame({ seed: 5, core: 'none', room: 'hall', at: 1, torn: [].concat(torn || []), ...o }); g.batchIn = 1e9; if (!o.keep) g.arena.pillars = []; const p = g.player; p.x = p.px = p.z = p.pz = 0; drain(g); return g }
function dummy(g, kind, x, z, o = {}) { const e = spawn(g, kind, x, z, o); e.hp = e.hpMax = o.hp ?? 9999; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; e.shieldUp = !!o.up; if (o.a != null) e.a = o.a; drain(g); return e }
const lost = (e) => e.hpMax - e.hp, key = (t) => TORN[t].skill
const wipe = (g) => { g.enemies = []; g.queue = []; g.batch = 99; g.batchIn = 0; return go(g, 3) }
/** 打完有菁英的一間，名牌亮著、身邊沒有掉落物 */
function plated(kind, o = {}) { const g = room(o.torn, o); dropPlate(g, { x: 2, z: 2, kind, elite: true }); g.reward = 'any'; wipe(g); g.drops = []; return g }
const ask = (g) => { const q = g.plates[0], p = g.player; p.x = p.px = q.x; p.z = p.pz = q.z; return go(g, 60) }

// ── 誰守這間 ──
test('菁英照種子與間數排：不抽亂數，兩扇門不同人，走哪一扇都是三種輪完才重複；墓誌〈守門〉每間都有', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const g = createGame({ seed }), rs = g.rs, seen = []
    for (const n of [3, 5, 8]) { const a = eliteOf(g, 0, n), b = eliteOf(g, 1, n); assert.notEqual(a, b); assert.ok(KIND.includes(a) && KIND.includes(b)); const pick = (seed >> (n % 3)) & 1 && seen.length < 2 ? b : a; seen.push(pick); g.met.push(pick) }
    assert.equal(new Set(seen).size, 3, `種子 ${seed}：${seen}`); assert.notEqual(eliteOf(g, 0, 11), eliteOf(g, 1, 11)); assert.equal(g.rs, rs)
  }
  assert.equal(new Set(Array.from({ length: 40 }, (_, s) => eliteOf(createGame({ seed: s + 1 }), 0, 3))).size, 3, '不同種子會先遇到不同人')
  const g = createGame({ seed: 3, at: 2 }); const D = makeDoors(g); assert.ok(D.every((d) => d.elite && OWNERS[d.boss])); assert.notEqual(D[0].boss, D[1].boss); g.wave = 1; assert.ok(makeDoors(g).every((d) => d.boss === null)); g.wave = 5; assert.equal(makeDoors(g)[0].boss, null)
  const o = createGame({ seed: 3, oath: 2 }); assert.ok(makeDoors(o).every((d) => d.boss)); assert.ok(Object.keys(OWNERS).every((k) => KIND.includes(k)))
})
test('門上寫誰，進去就是誰', () => {
  for (const k of [0, 1]) {
    const g = createGame({ seed: 9, at: 2, core: 'none' }); g.phase = 'door'; g.doors = makeDoors(g); const d = g.doors[k], who = d.boss; g.player.x = d.x; g.player.z = d.z + 0.3; go(g, 90); assert.equal(g.wave, 3); assert.equal(g.room.who, who)
    let e = null; g.player.hp = g.player.hpMax = 1e7; go(g, 60 * 60, () => { e ||= g.enemies.find((q) => q.elite); return {} }); assert.equal(e?.kind, who); assert.deepEqual(g.met, [who])
  }
})
test('沒撕名：前兩間跟改之前逐步相同', () => {
  // 雜湊由 2c0b923（改之前）的 src 與 test/bot.mjs 算出來：每一步的亂數、編號、主角、敵人與事件，到第二間清完為止
  const WANT = { 1: 67784764, 2: 4255064317, 3: 3622209569, 4: 2478520915, 5: 4259158850, 6: 983768004 }
  const tuned = CORE.chain.pow; CORE.chain.pow = [0.75, 0.55, 0.55] // 雜湊是連斬加強之前算的（種子 4 選到連斬），換回當時的數值再比
  for (const [s, want] of Object.entries(WANT)) {
    const g = createGame({ seed: +s }), b = makeBot('mix', +s); let h = 2166136261; const mix = (v) => { h = Math.imul(h ^ (Math.round(v * 1e4) | 0), 16777619) >>> 0 }
    for (let i = 0; i < 60 * 400 && g.wave < 3 && g.phase !== 'dead'; i++) { step(g, b(g)); const p = g.player; for (const v of [g.rs, g.nid, p.x, p.z, p.hp]) mix(v); for (const e of g.enemies) { mix(e.x); mix(e.z); mix(e.hp) } for (const e of drain(g)) { mix(e.type.length); mix(e.x); mix(e.dmg || 0) } }
    assert.equal(h, want, `種子 ${s}`)
  }
  CORE.chain.pow = tuned
})

// ── 名牌與撕 ──
test('菁英死了掉名牌：被殺與掉谷都算，落在站得住的地方；一間只留最後一塊；普通敵人不掉', () => {
  const g = room(); kill(g, dummy(g, 'caster', 3, 3, { elite: true }), 0, 1, 1, 'bolt'); let ev = drain(g); assert.equal(of(ev, 'plateDrop')[0].kind, 'caster'); assert.equal(g.plates[0].ready, false)
  kill(g, dummy(g, 'shield', 3, 3), 0, 1, 1, 'bolt'); assert.equal(g.plates[0].kind, 'caster'); kill(g, dummy(g, 'ghoul', -3, 3, { elite: true }), 0, 1, 1, 'bolt'); assert.deepEqual(g.plates.map((q) => q.kind), ['ghoul'])
  const h = room(null, { room: 'pit' }), e = dummy(h, 'shield', 6, 6, { elite: true }), P = h.arena.pits[0]; e.x = (P.x0 + P.x1) / 2; e.z = (P.z0 + P.z1) / 2; fall(h, e); ev = drain(h); assert.equal(of(ev, 'plateDrop').length, 1); const q = h.plates[0]; assert.ok(!inPit(h, q.x, q.z), '不在谷裡')
  const r = room(); dropPlate(r, { x: 1, z: 0, kind: 'ghoul' }); r.batchIn = 1e9; ask(r); assert.equal(r.tear, null, '還沒清完，只能看')
})
test('清完：名牌亮起，離每件掉落 2.6 公尺以上、站得住；拿裝備不影響它，進門就沒了；核心沒選完先不亮', () => {
  for (const id of ['hall', 'pit', 'bells', 'hold', 'crypt', 'shelves', 'flood', 'mirror', 'crumble']) for (let s = 1; s <= 4; s++) {
    const g = createGame({ seed: s, at: 5, room: id, core: 'none' }); g.room.goal = 0; for (const q of g.arena.props) if (q.kind === 'coffin') q.dead = true; g.batchIn = 0; g.batch = 99; g.queue = []; g.reward = 'any'; dropPlate(g, { x: 0, z: 0, kind: 'ghoul' }); drain(g); g.room.sent = true
    const ev = go(g, 4); assert.equal(g.phase, 'relic', id); assert.equal(of(ev, 'plateReady').length, 1, id); const q = g.plates[0]; assert.ok(q.ready && g.drops.length === 3); assert.ok(g.drops.every((d) => dist(d, q) >= TEAR.plate.gap - 1e-9), id); assert.ok(!inPit(g, q.x, q.z, -0.4))
  }
  const g = plated('ghoul', {}); g.drops = [{ id: 1, relic: 'fork', x: 0, z: 0, t: 1, near: 0 }]; g.player.x = g.player.z = 0; g.plates[0].x = 6; go(g, 60); assert.deepEqual(g.player.relics, ['fork']); assert.equal(g.plates.length, 1)
  go(g, 60); assert.equal(g.phase, 'door'); const d = g.doors[0]; g.player.x = d.x; g.player.z = d.z; go(g, 120); assert.equal(g.plates.length, 0)
  const c = createGame({ seed: 3, oath: 2 }); dropPlate(c, { x: 0, z: 0, kind: 'caster' }); wipe(c); assert.ok(c.drops.every((o) => o.core)); go(c, 30); assert.equal(c.plates[0].ready, false)
})
test('站 0.9 秒或按 use 就問；畫面整個停住；先不撕要走開再靠近才再問', () => {
  const g = plated('caster'), q = g.plates[0], p = g.player; let ev = ask(g); assert.equal(of(ev, 'tearAsk')[0].kind, 'caster'); assert.equal(g.tear.kind, 'caster'); const t = g.t; go(g, 30, { mx: 1 }); assert.equal(g.t, t)
  go(g, 1, { tear: 'back' }); assert.equal(g.tear, null); go(g, 120); assert.equal(g.tear, null, '站著不動不再問'); p.x = p.px = q.x + (q.x > 0 ? -3 : 3); go(g, 3); ask(g); assert.ok(g.tear); go(g, 1, { tear: 'back' })
  const h = plated('ghoul'); h.player.x = h.plates[0].x + 1.7; h.player.z = h.plates[0].z; go(h, 2); assert.equal(h.tear, null); go(h, 1, { name2: true, use: true }); assert.ok(h.tear, 'F 也可以'); go(h, 1, { tear: 'back' })
  const k = plated('ghoul'); k.player.x = k.plates[0].x + 1.7; k.player.z = k.plates[0].z; k.drops = [{ id: 1, relic: 'fork', x: k.player.x + 0.9, z: k.player.z, t: 1, near: 0 }]; go(k, 1, { use: true }); assert.equal(k.tear, null); assert.deepEqual(k.player.relics, ['fork'], '挑最近的')
})
test('撕：得到名、冷卻補滿、回 8 血；同一招自動換掉；滿兩個要丟一個，不給或給錯就不動', () => {
  const g = plated('caster'), p = g.player; p.hp = 50; p.cd.rain.t = 3; ask(g); let ev = go(g, 1, { tear: { id: 'pounce' } }); assert.ok(g.tear, '不是他的名'); ev = go(g, 1, { tear: { id: 'volley' } }); assert.deepEqual(p.torn, ['volley']); assert.equal(of(ev, 'torn')[0].id, 'volley'); assert.equal(p.cd.rain.t, 0); assert.equal(p.hp, 58); assert.equal(g.plates.length, 0); assert.equal(tornOf(g, 'rain'), 'volley'); assert.equal(tornOf(g, 'dash'), null)
  const a = plated('ghoul', { torn: ['bulwark', 'volley'] }); ask(a); assert.deepEqual(tearOptions(a, 'ghoul').map((o) => [o.id, o.ok, o.replaces]), [['pounce', true, 'bulwark'], ['hounds', true, null]]); ev = go(a, 1, { tear: { id: 'pounce' } }); assert.deepEqual(a.player.torn, ['volley', 'pounce']); assert.deepEqual(of(ev, 'dropTorn').map((e) => e.id), ['bulwark'])
  const b = plated('ghoul', { torn: ['bulwark', 'volley'] }); ask(b); for (const drop of [undefined, null, 'brand', 'x']) { go(b, 1, { tear: { id: 'hounds', drop } }); assert.ok(b.tear); assert.deepEqual(b.player.torn, ['bulwark', 'volley']) }
  ev = go(b, 1, { tear: { id: 'hounds', drop: 'bulwark' } }); assert.deepEqual(b.player.torn, ['volley', 'hounds']); assert.ok(ev.findIndex((e) => e.type === 'dropTorn') < ev.findIndex((e) => e.type === 'torn'))
  const c = plated('caster', { torn: ['volley'] }); assert.deepEqual(tearOptions(c, 'caster').map((o) => o.why), ['have', null]); ask(c); go(c, 1, { tear: { id: 'volley' } }); assert.ok(c.tear); assert.equal(TORN_CAP, 2)
  assert.deepEqual(createGame({ torn: ['pounce', 'bulwark', 'nope', 'brand', 'volley'] }).player.torn, ['pounce', 'brand'])
})
test('核心的主力招撕不得，每種核心每個菁英至少一項不是 core；後來才選核心就讓出那一招', () => {
  for (const c of Object.keys(CORES)) for (const k of KIND) { const g = room(null, { core: c }), L = tearOptions(g, k); assert.equal(L.length, 2); assert.ok(L.some((o) => o.why !== 'core')); for (const o of L) { assert.equal(o.why === 'core', TORN[o.id].skill === CORES[c].skill); if (o.why) { assert.equal(gainTorn(g, o.id), false); assert.deepEqual(g.player.torn, []) } } }
  const g = room(['brand', 'hounds']); gainCore(g, 'lead'); assert.deepEqual(g.player.torn, ['brand']); assert.equal(g.player.cd.raise.dur, 8)
  const h = plated('caster', { core: 'solo' }); ask(h); go(h, 1, { tear: { id: 'brand' } }); assert.ok(h.tear); go(h, 1, { tear: { id: 'volley' } }); assert.deepEqual(h.player.torn, ['volley'])
})

// ── 睡著的裝備 ──
test('睡著：has 與共鳴都不算、不再掉、留下的狀態收掉；丟掉名就醒', () => {
  const g = room(null, { relics: ['giant', 'vigil', 'fork', 'rod'] }); assert.ok(has(g, 'vigil') && combo(g, 'fork+rod')); const t = addThrall(g, 2, 2); t.orbit = true
  assert.deepEqual(tearOptions(g, 'ghoul')[1].mute, ['giant', 'vigil']); gainTorn(g, 'hounds'); assert.ok(!has(g, 'giant') && !has(g, 'vigil') && has(g, 'fork')); assert.equal(t.orbit, false); assert.ok(combo(g, 'fork+rod')); assert.ok(!combo(g, 'rod+vigil')); assert.ok(g.player.relics.includes('giant'))
  gainTorn(g, 'brand'); assert.ok(!combo(g, 'fork+rod')); loseTorn(g, 'hounds'); loseTorn(g, 'brand'); assert.ok(has(g, 'vigil') && combo(g, 'rod+vigil') && combo(g, 'fork+rod'))
  const all = Object.keys(RELICS); for (const id of IDS) for (let s = 1; s <= 25; s++) { const q = createGame({ seed: s, at: 9, core: 'none', torn: [id], gear: all }); for (const r of pickLoot(q, key(id))) assert.ok(!TORN[id].mute.includes(r), `${id} 掉了 ${r}`) }
  for (const T of Object.values(TORN)) { const own = Object.keys(RELICS).filter((r) => skillOf(r) === T.skill); assert.ok(T.mute.every((r) => own.includes(r))); assert.ok(own.length - T.mute.length >= own.length / 3 - 1e-9, `${T.id} 剩太少`) }
})
test('沒列進睡著的裝備，在新打法下真的有作用；列進去的真的沒作用', () => {
  const play = (id, r) => {
    const g = room(id, { relics: r ? [r] : [] }), k = key(id), p = g.player, at = { x: 5, z: 0 }; for (const [x, z] of [[4.4, 0], [5, 0.8], [5.4, -0.6], [6, 0.2]]) dummy(g, 'ghoul', x, z, { hp: 400 }); dummy(g, 'crawler', 5, 0, { hp: 1 }); addThrall(g, 5.8, 1).t = -5; const ev = tap(g, k, at, 55)
    ev.push(...tap(g, k, { x: 7, z: 2 }, 45)); p.cd[k].t = 0; if (p.cd[k].n != null) p.cd[k].n = 3; ev.push(...tap(g, k, { x: 2, z: -3 }, 40)); if (key(id) === 'dash') { p.cd.dash.t = 0; ev.push(...tap(g, 'dash', { x: p.x, z: p.z + 6 }, 30)); p.cd.dash.t = 0; p.cd.dash.again = 0; ev.push(...tap(g, 'dash', { x: p.x + 3, z: p.z - 6 }, 30), ...tap(g, 'bolt', { x: 5, z: 0 }, 30)) }
    for (const t of g.thralls) t.hp = Math.min(t.hp, 5); if (id === 'volley') { p.x = p.px = 5; p.z = p.pz = 0 } ev.push(...go(g, 400)); return JSON.stringify([ev.filter((e) => e.type !== 'relic').map((e) => [e.type, e.source, e.dmg]), g.enemies.map((e) => Math.round(e.hp))])
  }
  for (const id of IDS) { const base = play(id); for (const r of Object.keys(RELICS).filter((q) => skillOf(q) === key(id))) { const same = play(id, r) === base; assert.equal(same, TORN[id].mute.includes(r), `${id}＋${r}${same ? '沒作用' : '有作用'}`) } }
})

// ── 六種打法 ──
/** 對著 (4,0) 的敵人用一次 */
function use(g, id, at = { x: 4, z: 0 }) { const ev = tap(g, key(id), at, id === 'hounds' ? 150 : id === 'phalanx' ? 60 : 90); if (id === 'phalanx') ev.push(...tap(g, 'raise', { x: 9, z: 0 }, 60)); return ev }
test('每一種都打得到人，也打得到舉盾的盾屍；照原本的招送 cast，不送原招的事件', () => {
  const S = { volley: 'volley', brand: 'brand', pounce: 'pounce', hounds: 'hound', bulwark: 'bulwark', phalanx: 'phalanx' }
  for (const id of IDS) for (const kind of ['crawler', 'shield']) for (const face of kind === 'shield' && id !== 'volley' ? [-Math.PI / 2, Math.PI / 2] : [Math.PI / 2]) {
    const g = room(id), e = dummy(g, kind, 4, 0, { up: kind === 'shield', a: face }), ev = use(g, id); assert.ok(src(ev, S[id]).length, `${id} 打 ${kind}`); assert.ok(lost(e) > 0); assert.equal(of(ev, 'cast')[0].skill, key(id))
    for (const t of ['dashStart', 'dashEnd', 'rainStart', 'bolt']) assert.equal(of(ev, t).length, 0, `${id} ${t}`); if (key(id) === 'raise') assert.ok(of(ev, 'raise').length)
  }
})
test('唸彈：九顆、跟著準心轉、可以走、翻滾打斷、跟敵方魂彈抵銷、盾正面擋得住、打棺與柱子', () => {
  const g = room('volley'), V = TEAR.volley; const ev = go(g, 60, (_, i) => ({ rain: !i, tx: i < 20 ? 9 : 0, tz: i < 20 ? 0 : 9, mx: 1 })); const S = of(ev, 'volleyShot'); assert.equal(S.length, V.n); assert.ok(Math.abs(S[0].a - Math.PI / 2) < 0.2); assert.ok(Math.abs(S.at(-1).a) < 1); assert.ok(g.player.x > 2.5)
  const h = room('volley'); tap(h, 'rain', { x: 9, z: 0 }, 10); assert.ok(h.player.volley.n > 0); go(h, 1, { roll: true, mx: 1 }); const n = h.hexes.length; go(h, 30); assert.equal(h.player.volley, null); assert.ok(n < V.n)
  const s = room('volley'); s.shots.push({ id: 9, x: 5, z: 0, px: 5, pz: 0, y: 1, vx: -3, vz: 0, t: 1, dmg: 14 }); assert.ok(of(tap(s, 'rain', { x: 9, z: 0 }, 60), 'shotBurst').length); assert.equal(s.shots.length, 0)
  const k = room('volley'), e = dummy(k, 'shield', 4, 0, { up: true, a: -Math.PI / 2 }); assert.ok(of(tap(k, 'rain', e, 90), 'block').length); assert.equal(lost(e), 0)
  const c = room('volley', { at: 2, room: 'crypt' }), q = c.arena.props[1]; c.player.x = q.x; c.player.z = 0; tap(c, 'rain', q, 90); assert.ok(q.hp < q.hpMax)
  const w = room('volley', { keep: true }); assert.ok(of(tap(w, 'rain', w.arena.pillars[3], 90), 'volleyBoom').length, '打到柱子就炸')
})
test('咒圈：兩公尺內吸過去，半秒後才炸，走開就躲掉；把人往圈心拉；次數跟鏈雷一樣', () => {
  const g = room('brand'), a = dummy(g, 'crawler', 6, 1), b = dummy(g, 'crawler', 7.5, 1); const ev = tap(g, 'bolt', { x: 5.2, z: 0 }, 25); const q = of(ev, 'brandMark')[0]; assert.ok(hyp(q.x - 6, q.z - 1) < 0.1); assert.equal(lost(a), 0); assert.equal(g.player.cd.bolt.n, 2); assert.equal(g.brands.length, 1); go(g, 12); assert.ok(lost(a) > 0 && lost(b) > 0); go(g, 20); assert.ok(b.x < 7.3)
  const h = room('brand'), e = dummy(h, 'crawler', 5, 0); tap(h, 'bolt', e, 10); e.x = 9; go(h, 40); assert.equal(lost(e), 0)
})
test('撲咬：落在準心、最近兩公尺、空中無敵、越過人、咬死退冷卻、小怪暈住', () => {
  const P = TEAR.pounce, g = room('pounce'), mid = dummy(g, 'ghoul', 2.5, 0), e = dummy(g, 'ghoul', 6, 0.5); mid.z = 0; go(g, 1, { dash: true, tx: 6.5, tz: 0 }); go(g, 8, { tx: 0, tz: 9 }); assert.ok(g.player.y > 0.5); assert.ok(g.player.inv > 0); assert.equal(hurtPlayer(g, 20, 'x', 0, 0), false); go(g, 20); assert.ok(hyp(g.player.x - 6.5, g.player.z) < 0.3); assert.equal(g.player.y, 0); assert.equal(lost(mid), 0); assert.ok(lost(e) > 0 && e.stun > 0)
  const h = room('pounce'); tap(h, 'dash', { x: 0.3, z: 0 }, 30); assert.ok(Math.abs(h.player.x - P.min) < 0.2); const k = room('pounce'); tap(k, 'dash', { x: 14, z: 0 }, 30); assert.ok(Math.abs(k.player.x - P.max) < 0.2)
  const r = room('pounce'); for (let i = 0; i < 4; i++) dummy(r, 'crawler', 4 + i * 0.3, 0, { hp: 5 }); tap(r, 'dash', { x: 4, z: 0 }, 25); const r2 = room('pounce'); tap(r2, 'dash', { x: 4, z: 0 }, 25); assert.ok(Math.abs(r2.player.cd.dash.t - r.player.cd.dash.t - P.refundMax) < 0.15, '最多退一秒')
})
test('撲咬不會落進谷裡、柱子裡、牆外：斷橋、崩階、懸鐘、書牆每個落點都試', () => {
  for (const id of ['pit', 'crumble', 'bells', 'shelves', 'hall', 'crypt']) {
    const g = room('pounce', { at: 9, room: id, keep: true }), p = g.player; g.player.hp = g.player.hpMax = 1e9; const A = g.arena; if (id === 'crumble') { g.tileT = 0; go(g, 120) }
    for (let i = 0; i < 260; i++) {
      p.cd.dash.t = 0; p.cd.dash.again = 0; const a = i * 2.4, l = 2 + ((i * 7) % 11) * 0.55; go(g, 24, (_, j) => ({ dash: !j, tx: p.x + Math.sin(a) * (j ? 1 : l), tz: p.z + Math.cos(a) * (j ? 1 : l) })); g.phase = 'wave'; g.enemies = []; g.batchIn = 1e9
      assert.equal(p.dash, null); assert.ok(!inPit(g, p.x, p.z), `${id} 第 ${i} 下落在谷裡`); assert.ok(Math.abs(p.x) <= A.hw - 0.4 && Math.abs(p.z) <= A.hh - 0.4); assert.ok([...A.pillars, ...A.props].every((q) => q.dead || dist(q, p) >= q.r + 0.3), `${id} 卡在柱子裡`)
    }
  }
})
test('頂盾：整排推著走，正面免傷、背後會痛、撞碎魂彈；夾在牆上多吃一份；推進裂谷；撞開盾', () => {
  const B = TEAR.bulwark, g = room('bulwark'), E = [-0.8, 0, 0.8].map((z) => dummy(g, 'crawler', 2, z)); let ev = tap(g, 'dash', { x: 9, z: 0 }, 10); assert.ok(hurtPlayer(g, 20, 'x', g.player.x + 2, 0) === false); assert.ok(hurtPlayer(g, 5, 'x', g.player.x - 2, 0)); g.player.inv = 0; g.freeze = 0; g.player.kx = 0
  ev.push(...go(g, 30)); assert.ok(E.every((e) => e.x > 6.5), E.map((e) => e.x).join()); assert.equal(Math.max(...of(ev, 'bulwarkPush').map((e) => e.n)), 3); assert.deepEqual(E.map((e) => lost(e)), [B.dmg, B.dmg, B.dmg]); assert.equal(of(ev, 'bulwarkBash')[0].wall, false)
  const w = room('bulwark'), e = dummy(w, 'crawler', 12, 0); w.player.x = w.player.px = 9; ev = tap(w, 'dash', { x: 14.9, z: 0 }, 40); assert.equal(of(ev, 'bulwarkBash')[0].wall, true); assert.equal(lost(e), B.dmg + B.wall)
  const s = room('bulwark'); s.shots.push({ id: 9, x: 4, z: 0, px: 4, pz: 0, y: 1, vx: -5, vz: 0, t: 1, dmg: 14 }); tap(s, 'dash', { x: 9, z: 0 }, 20); assert.equal(s.shots.length, 0); assert.equal(s.player.hp, 100)
  const u = room('bulwark'), sh = dummy(u, 'shield', 3, 0, { up: true, a: -Math.PI / 2 }); ev = tap(u, 'dash', sh, 40); assert.ok(of(ev, 'shieldBreak').length); assert.ok(!sh.shieldUp && lost(sh) > 0)
  const t = room('bulwark', { room: 'pit' }); t.player.x = t.player.px = 6; const f = dummy(t, 'ghoul', 6, -1.5); ev = tap(t, 'dash', { x: 6, z: -9 }, 40); assert.ok(f.dead); assert.equal(of(ev, 'fall').length, 1); assert.ok(!inPit(t, t.player.x, t.player.z))
  const c = room('bulwark', { keep: true }), q = c.arena.pillars[3]; c.player.x = 4; c.player.z = q.z; tap(c, 'dash', q, 40); assert.ok(c.player.x < q.x - q.r, '柱子擋得住')
})
test('屍犬：四到六隻、敵人不理、不擋彈；再按一次全部撲一次；六秒後離開', () => {
  const g = room('hounds'), H = TEAR.hounds, far = dummy(g, 'shield', 12, 9); tap(g, 'raise', { x: 3, z: 0 }, 40); const L = g.thralls; assert.equal(L.length, H.n); assert.ok(L.every((t) => t.form === 'hound')); far.act = 'walk'; assert.ok(g.player.cd.raise.again > 0); for (const t of L) { t.x = 3; t.z = 0 }
  g.enemies = []; g.shots.push({ id: 9, x: 6, z: 0, px: 6, pz: 0, y: 1, vx: -8, vz: 0, t: 1, dmg: 14 }); go(g, 60); assert.ok(g.player.hp < 100, '不替你擋')
  const ev = tap(g, 'raise', { x: -6, z: 0 }, 40); assert.equal(of(ev, 'houndLeap').length, H.n); assert.equal(of(ev, 'houndBite').length, H.n); assert.equal(g.player.cd.raise.again, 0); go(g, 360); assert.equal(g.thralls.length, 0)
  const h = room('hounds'); for (let i = 0; i < 5; i++) kill(h, dummy(h, 'crawler', 3, i * 0.2), 0, 1, 1, 'x'); h.enemies = []; tap(h, 'raise', { x: 3, z: 0 }); assert.equal(h.thralls.length, H.max); assert.equal(h.player.cd.raise.dur, H.cd); loseTorn(h, 'hounds'); assert.equal(h.player.cd.raise.dur, SKILLS.raise.cd); assert.ok(h.thralls.every((t) => t.dead))
})
test('屍盾：橫排三具擋路擋彈，碰到會痛；再按一次整排推進五公尺，推下谷', () => {
  const g = room('phalanx'), F = TEAR.phalanx; let ev = tap(g, 'raise', { x: 3, z: 0 }, 40); const L = g.thralls; assert.equal(of(ev, 'phalanx')[0].ids.length, F.n); assert.equal(L.length, F.n); assert.ok(L.every((t) => Math.abs(t.x - 3) < 0.1 && t.hp === SKILLS.raise.hp * F.hp)); assert.ok(Math.abs(L[0].z - L[1].z) > 1)
  const e = dummy(g, 'crawler', 3.9, 0); g.shots.push({ id: 9, x: 6, z: 0.4, px: 6, pz: 0.4, y: 1, vx: -8, vz: 0, t: 1, dmg: 14 }); go(g, 75); assert.ok(e.x > 4.1); assert.equal(lost(e), F.dmg * 3); assert.equal(g.player.hp, 100); assert.equal(g.shots.length, 0)
  const was = lost(e); ev = tap(g, 'raise', { x: 12, z: 0 }, 40); assert.equal(of(ev, 'phalanxMarch').length, 1); assert.ok(L.every((t) => Math.abs(t.x - 3 - F.len) < 0.3)); assert.ok(e.x > 8); assert.ok(lost(e) - was >= F.march)
  const h = room('phalanx', { room: 'pit' }); h.player.x = h.player.px = 6; tap(h, 'raise', { x: 6, z: -1 }, 40); const f = dummy(h, 'ghoul', 6, -1.9); tap(h, 'raise', { x: 6, z: -9 }, 40); assert.ok(f.dead, '推下谷'); assert.ok(h.thralls.every((t) => !inPit(h, t.x, t.z)))
})

// ── 王與特殊敵人：撲咬落地、頂盾撞到都算斬行 ──
test('破鐘罩、打斷抄錄、搶回名、打散假身、打裂無面像、切線、推倒書架', () => {
  for (const id of ['pounce', 'bulwark']) {
    const hit = (g) => { const b = g.boss, p = g.player; b.x = 0; b.z = -4; p.x = p.px = 0; p.z = p.pz = 0.5; return tap(g, 'dash', b, 45) }
    const a = createGame({ seed: 1, at: 'boss', torn: [id] }); go(a, 160); a.boss.dome = 1; a.boss.act = 'windup'; a.boss.move = 'dome'; a.boss.actT = 0; a.boss.actDur = 9; assert.equal(of(hit(a), 'domeBreak').length, 1, `${id} 鐘罩`)
    const b = createGame({ seed: 1, at: 'boss2', torn: [id] }); go(b, 160); b.boss.copying = 1; b.boss.act = 'windup'; b.boss.move = 'copy'; b.boss.copyOf = 'bolt'; b.boss.actT = 0; b.boss.actDur = 9; assert.equal(of(hit(b), 'copyBreak').length, 1, `${id} 抄錄`)
    const c = createGame({ seed: 1, at: 'boss3', torn: [id] }); go(c, 160); c.player.robbed = { slot: 'name', id: 'toll' }; c.boss.held = 'toll'; c.boss.act = 'windup'; c.boss.move = 'held'; c.boss.actT = 0; c.boss.actDur = 9; assert.equal(of(hit(c), 'takeBack').length, 1, `${id} 搶名`); assert.equal(c.player.robbed, null)
    const g = room(id, { at: 9 }); g.shades.push({ id: 77, x: 4, z: 0, r: 0.9, t: 0, dur: 9, actT: 0, hp: 1, dead: false }); assert.equal(of(tap(g, 'dash', { x: 4, z: 0 }, 40), 'shadeBreak').length, 1, `${id} 假身`)
    const s = room(id, { at: 9 }), e = dummy(s, 'statue', 4, 0); e.stone = 1; assert.ok(of(tap(s, 'dash', e, 40), 'crackStone').length, `${id} 無面像`); assert.ok(lost(e) >= 90)
    const l = room(id, { at: 7 }), u = dummy(l, 'shield', 3.5, -3), v = dummy(l, 'shield', 3.5, 3); u.link = v.id; v.link = u.id; const by = dummy(l, 'binder', 9, 9); l.links.push({ id: 5, a: u.id, b: v.id, by: by.id, x1: 3.5, z1: -3, x2: 3.5, z2: 3, x: 0, z: 0, t: 0, dur: 12 }); assert.equal(of(tap(l, 'dash', { x: 4, z: 0 }, 40), 'linkCut').length, 1, `${id} 切線`)
    const k = room(id, { at: 7, room: 'shelves', keep: true }), q = k.arena.props[5]; k.player.x = k.player.px = q.x; k.player.z = k.player.pz = 0; assert.equal(of(tap(k, 'dash', q, 40), 'shelfFall').length, 1, `${id} 書架`)
  }
})

// ── 鏡廊 ──
test('鏡廊：六種的倒影都傷得到蒙面的人；本尊打不傷', () => {
  for (const id of IDS) {
    const g = room(id, { at: 9, room: 'mirror' }), p = g.player; p.x = p.px = -9; go(g, 2); const e = dummy(g, 'ghoul', 6, 0, { veiled: true }), near = dummy(g, 'ghoul', -6, 0, { veiled: true }); g.player.hp = 1e6
    const ev = tap(g, key(id), { x: -6, z: 0 }, 60); if (key(id) === 'raise') ev.push(...tap(g, 'raise', { x: -3, z: 0 }, 60)); assert.ok(lost(e) > 0, `${id} 倒影沒打到`); assert.ok(of(ev, 'mirrorCast').length); if (key(id) !== 'raise') assert.equal(lost(near), 0, id)
  }
})

// ── 長跑 ──
test('六種名×六種核心×隨機八件裝備：不當機、沒有 NaN、不卡在谷裡', () => {
  const cs = Object.keys(CORES), all = Object.keys(RELICS), AT = [3, 5, 6, 8, 9, 10, 11, 'boss', 'boss2', 'boss3']; let n = 0
  for (const [i, t] of IDS.entries()) for (const [j, c] of cs.entries()) {
    if (TORN[t].skill === CORES[c].skill) continue; let x = i * 37 + j * 11 + 1; const r = (m) => (x = (x * 48271) % 2147483647) % m, relics = []; while (relics.length < 8) { const q = all[r(all.length)]; if (!relics.includes(q)) relics.push(q) }
    const other = IDS.filter((o) => TORN[o].skill !== TORN[t].skill && TORN[o].skill !== CORES[c].skill)[r(2)], at = AT[n++ % AT.length], g = createGame({ seed: x % 9999, at, core: c, torn: [t, other], relics, gear: all, oath: n % 9, room: at === 10 ? 'mirror' : undefined }), b = makeBot('mix', n), tag = `${t}+${other} ${c} ${relics} ${at}`; g.player.hp = g.player.hpMax = 1500
    for (let k = 0; k < 60 * 60 && g.phase !== 'dead' && g.phase !== 'win'; k++) {
      const cmd = b(g); if (k % 40 === 0 && !g.tear && !g.swap) cmd[['bolt', 'dash', 'rain', 'raise'][r(4)]] = true; try { step(g, cmd) } catch (e) { e.message += ` ${tag}`; throw e } drain(g); const p = g.player
      assert.ok(Number.isFinite(p.x + p.z + p.hp + p.y + p.vx + p.cd.raise.t), tag); for (const L of [g.enemies, g.thralls, g.hexes, g.brands]) for (const o of L) assert.ok(Number.isFinite(o.x + o.z + (o.hp ?? 0)), tag); assert.ok(g.hexes.length < 40 && g.brands.length < 20 && g.thralls.length < 40, tag)
      if (!p.dash && !p.roll && !g.tiles.length) assert.ok(!inPit(g, p.x, p.z), tag)
    }
  }
})
test('機器人：預設挑得動、滿了丟舊的、none 從不撕、指定只拿那個；整場會撕到名', () => {
  const g = plated('ghoul', { torn: ['brand', 'bulwark'] }); ask(g); assert.equal(tearChoice(g, 'none'), 'back'); assert.equal(tearChoice(g, 'volley'), 'back'); assert.deepEqual(tearChoice(g, 'hounds'), { id: 'hounds', drop: 'brand' }); const c = tearChoice(g); assert.ok(tearOptions(g, 'ghoul').some((o) => o.ok && o.id === c.id))
  const torn = (seed, want) => { const q = createGame({ seed }), b = makeBot('mix', seed, 0.22, { torn: want }), out = []; for (let i = 0; i < 60 * 900 && q.phase !== 'dead' && q.phase !== 'win'; i++) { step(q, b(q)); for (const e of drain(q)) if (e.type === 'torn') out.push(e.id) } return out }
  assert.ok([1, 2, 3].map((s) => torn(s, null).length).reduce((a, b) => a + b) >= 3); assert.equal(torn(1, 'none').length, 0)
})
