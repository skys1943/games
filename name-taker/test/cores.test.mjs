// 流派核心與裝備上限（docs/build.md）：node --test test/cores.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, drain, CORES, CAP, SALVAGE, RELICS, COMBOS, SKILLS, coreLv, previewSwap } from '../src/sim/index.js'
import { CORE, pickCores, gainCore } from '../src/sim/cores.js'
import { spawn } from '../src/sim/foes.js'
import { addThrall } from '../src/sim/player.js'
import { dist, kill, hurtPlayer } from '../src/sim/core.js'
import { pickLoot, skillOf } from '../src/sim/rooms.js'
import { RULES } from '../src/sim/data.js'
import { makeBot, swapChoice } from './bot.mjs'

const IDS = Object.keys(CORES), of = (ev, t) => ev.filter((e) => e.type === t), src = (ev, s) => of(ev, 'hit').filter((h) => h.source === s)
/** cmd：物件＝每一步都這樣按；函式＝(g,i)=>cmd */
const go = (g, n, cmd = {}) => { const ev = []; for (let i = 0; i < n; i++) { step(g, typeof cmd === 'function' ? cmd(g, i) : cmd); ev.push(...drain(g)) } return ev }
const tap = (g, cmd, n = 1) => { const ev = go(g, 1, cmd); const { tx, tz } = cmd; ev.push(...go(g, n - 1, { tx, tz })); return ev }
/** 空場；lv＝第幾級 */
function room(core, { lv = 1, ...o } = {}) { const g = createGame({ seed: 5, core, room: 'hall', at: [1, 6, 9][lv - 1], names: [], ...o }); g.batchIn = 1e9; g.arena.pillars = []; g.water = null; const p = g.player; p.x = p.px = p.z = p.pz = 0; drain(g); assert.equal(coreLv(g), lv); return g }
function dummy(g, kind, x, z, hp = 9999) { const e = spawn(g, kind, x, z); e.hp = e.hpMax = hp; e.act = 'spawn'; e.actT = 0; e.actDur = 1e9; e.shieldUp = false; drain(g); return e }
const wipe = (g) => { g.enemies = []; g.queue = []; g.batch = 99; g.batchIn = 0; return go(g, 3) }
const grab = (g, k = 0) => { const d = g.drops[k]; g.player.x = d.x; g.player.z = d.z; return go(g, 110) }

// ── 沒有核心：跟改之前一樣 ──
test("core: 'none'：同種子結果跟加入核心之前逐步相同（裝備上限之前）", () => {
  // 期望值由 7e16ffe（加入之前）的 src 與 test/bot.mjs 算出來：每一步的亂數、編號、主角、敵人與事件，撿到第 8 件為止
  const WANT = ['3971343570:3:307:2:wave', '2545815748:3:333:3:wave', '2966013081:8:386:7:boss', '1921873064:11:397:7:door', '1338315067:11:12:5:boss', '3460120885:8:210:5:boss', '2550226764:8:0:4:boss', '1927642460:11:272:7:boss']
  const CASES = [['mix', 1, {}], ['thunder', 2, { boons: { pick: true, hp: 20, roll: 1, revive: 40 } }], ['fire', 3, { at: 6, relics: ['cloak', 'boots', 'moon', 'echo'] }], ['thrall', 4, { at: 9, relics: ['mask', 'vigil', 'rod', 'giant'] }], ['mix', 5, { at: 'boss3', relics: ['beam', 'recoil', 'wave', 'shell', 'ward'], oath: 5 }], ['mix', 6, { at: 8, room: 'mirror', start: 'headsman', names: ['stele'], relics: ['domino', 'ledger', 'seam', 'hook'] }], ['mix', 7, { at: 'boss2', relics: ['ram', 'grave', 'choir', 'bind'], start: 'grudge' }], ['thrall', 8, { at: 10, relics: ['hunger', 'coffin', 'crown', 'leash', 'flash'], names: ['seize', 'stele'] }]]
  const WHO = { 2: 'ghoul', 3: 'shield', 4: 'caster', 6: 'shield', 8: 'caster' } // 菁英改成照間數排（docs/torn.md），只有派誰來不同：換回當時那位、收掉名牌，其餘要一模一樣
  CASES.forEach(([kind, seed, o], k) => {
    const g = createGame({ seed, ...o, core: 'none' }), bot = makeBot(kind, seed, 0.22, { torn: 'none' }); let h = 2166136261; const mix = (v) => { h = Math.imul(h ^ (Math.round(v * 1e4) | 0), 16777619) >>> 0 }
    for (let i = 0; i < 7200 && g.player.relics.length < 8 && g.phase !== 'dead' && g.phase !== 'win'; i++) { g.room.who = WHO[seed]; g.plates = []; step(g, bot(g)); const p = g.player; mix(g.rs); mix(g.nid); mix(p.x); mix(p.z); mix(p.hp); for (const e of g.enemies) { mix(e.x); mix(e.z); mix(e.hp) } for (const e of drain(g).filter((q) => !q.type.startsWith('plate'))) { mix(e.type.length); mix(e.x); mix(e.dmg || 0) } }
    assert.equal(`${h}:${g.wave}:${g.kills}:${g.player.relics.length}:${g.phase}`, WANT[k], `${kind} ${seed}`)
  })
})

// ── 發核心 ──
test('清完第一間掉三個不同的核心；撿了就有、照回血，其他兩個消失；下一間照常掉裝備', () => {
  const g = createGame({ seed: 7 }); drain(g); g.player.hp = 30; const ev = wipe(g); assert.equal(g.drops.length, 3); assert.equal(new Set(g.drops.map((d) => d.core)).size, 3); assert.ok(g.drops.every((d) => CORES[d.core] && d.relic === undefined && d.near === 0))
  assert.deepEqual(of(ev, 'drop').map((e) => e.core), g.drops.map((d) => d.core)); const want = g.drops[1].core, got = grab(g, 1)
  assert.deepEqual(of(got, 'core').map((e) => e.id), [want]); assert.equal(g.player.core, want); assert.equal(g.drops.length, 0); assert.equal(g.player.hp, 30 + RULES.relicHeal[0]); assert.equal(g.phase, 'door')
  g.phase = 'wave'; g.doors = []; wipe(g); assert.ok(g.drops.length && g.drops.every((d) => d.relic))
  assert.equal(gainCore(g, 'solo'), false, '一場一個，不能換')
})
test("舊存點沒有核心的：接著打的第一間之後補發；'none' 不發；給 id 開場就有；回血門先回血；陪葬品照舊給裝備", () => {
  const a = createGame({ seed: 2, at: 6, relics: ['fork'] }); wipe(a); assert.ok(a.drops.every((d) => d.core)); const b = createGame({ seed: 2, core: 'none' }); wipe(b); assert.ok(b.drops.every((d) => d.relic))
  for (const c of IDS) { const g = createGame({ seed: 2, core: c }); assert.equal(g.player.core, c); assert.equal(of(drain(g), 'core').length, 0) }
  const h = createGame({ seed: 2 }); h.reward = 'heal'; h.player.hp = 10; wipe(h); assert.equal(h.player.hp, 45); assert.equal(h.drops.length, 3)
  const o = createGame({ seed: 2, boons: { pick: true } }); go(o, 2); assert.ok(o.opening && o.drops.every((d) => d.relic)); for (const at of ['boss', 'finale2']) { const g = createGame({ seed: 2, at }); go(g, 30); assert.equal(g.player.core, null); assert.equal(g.drops.length, 0) }
})
test('三選一：最近選過的少出現，沒選過的多出現', () => {
  const rate = (o, c) => { let n = 0; for (let s = 1; s <= 400; s++) if (pickCores(createGame({ seed: s, ...o })).includes(c)) n++; return n / 400 }
  const base = rate({}, 'solo'); assert.ok(base > 0.42 && base < 0.58, `${base}`); assert.ok(rate({ last: ['solo', 'fork', 'solo'] }, 'solo') < base - 0.15); assert.ok(rate({ unseen: { cores: ['solo'] } }, 'solo') > base + 0.15)
})
test('走進第二、三座墓時長一級；直接從第三座開始就是 3 級', () => {
  for (const [at, lv] of [['finale', 2], ['finale2', 3]]) { const g = createGame({ seed: 3, at, core: 'solo' }); g.finaleLeft = 0; g.enemies = []; g.queue = []; go(g, 120); assert.equal(g.phase, 'door'); g.player.x = g.doors[0].x; g.player.z = g.doors[0].z; const ev = go(g, 90); assert.equal(g.player.core, 'solo'); assert.deepEqual(of(ev, 'coreGrow').map((e) => [e.id, e.lv]), [['solo', lv]]); assert.equal(coreLv(g), lv) }
  assert.equal(coreLv(createGame({ at: 9, core: 'walk' })), 3)
})
test('掉落跟著核心走：至少一件給主力招、至少一件不是；只掉一件時五成五；守碑掉骨牌座與記恨碑', () => {
  for (const c of IDS) for (const reward of [null, 'any', 'dash', 'rain']) for (let s = 1; s < 40; s++) { const g = createGame({ seed: s, core: c, relics: ['fork', 'hook'] }), L = pickLoot(g, reward), k = L.filter((r) => skillOf(r) === CORES[c].skill).length; assert.equal(new Set(L).size, L.length); assert.equal(L.length, reward === 'any' ? 3 : 2); assert.ok(k >= 1 && k < L.length, `${c} ${reward} ${L}`) }
  let n = 0; for (let s = 1; s <= 400; s++) if (skillOf(pickLoot(createGame({ seed: s, core: 'walk' }), 'heal')[0]) === 'rain') n++; assert.ok(n > 190 && n < 250, `${n}`)
  const g = createGame({ seed: 1, core: 'warden', relics: ['domino', 'ledger', 'boots'] }); for (let i = 0; i < 20; i++) { const L = pickLoot(g, null); assert.ok(L.some((r) => Object.values(COMBOS).some((q) => q.parts.includes(r) && q.parts.some((x) => x !== r && g.player.relics.includes(x)))), `${L}`) }
})

// ── 獨雷 ──
test('獨雷：只有一發；輕點跟一般鏈雷一樣，按住越久越重、跳越多，打中的人身上再炸一圈；蓄力走得慢', () => {
  const shot = (hold, lv = 1, o) => { const g = room('solo', { lv, ...o }), E = Array.from({ length: 10 }, (_, i) => dummy(g, 'ghoul', 3 + i * 1.5, 0)), ev = go(g, hold, { bolt: true, tx: 3, tz: 0 }); ev.push(...go(g, 60, { tx: 3, tz: 0 })); return { g, E, ev } }
  const a = shot(2); assert.equal(a.g.player.cd.bolt.max, CORE.solo.charges); assert.deepEqual(src(a.ev, 'bolt').map((h) => h.dmg), [42, 42, 42]); assert.equal(src(a.ev, 'burst').length, 0)
  const b = shot(60); assert.equal(src(b.ev, 'bolt').length, CORE.solo.jumps[1]); assert.ok(src(b.ev, 'bolt').every((h) => h.dmg === Math.round(CORE.solo.dmg[1] * CORE.solo.pow[0]))); assert.equal(of(b.ev, 'coreBurst').length, CORE.solo.jumps[1]); assert.ok(src(b.ev, 'burst').length > 8); assert.equal(of(b.ev, 'skyBolt').length, 0)
  const m = shot(30), k = of(m.ev, 'coreBurst')[0].k; assert.ok(k > 0.3 && k < 0.7); assert.ok(src(m.ev, 'bolt')[0].dmg > 42 && src(m.ev, 'bolt')[0].dmg < CORE.solo.dmg[1] * CORE.solo.pow[0])
  const g = room('solo'); go(g, 30, { bolt: true, tx: 9, tz: 0, mx: 1 }); assert.ok(Math.abs(g.player.vx - RULES.speed * 0.6) < 0.1)
  { const one = room('solo'), x = dummy(one, 'ghoul', 3, 0), ev = go(one, 60, { bolt: true, tx: 3, tz: 0 }); ev.push(...go(one, 5, { tx: 3, tz: 0 })); assert.equal(src(ev, 'burst').length, 0, '不含本人'); assert.ok(x.hp < 9999) }
  const two = shot(60, 2); assert.equal(of(two.ev, 'skyBolt').length, CORE.solo.jumps[1])
  const far = room('solo', { lv: 3 }); for (const [x, z] of [[4, 0], [-8, 0], [0, 9]]) dummy(far, 'ghoul', x, z); const ev = go(far, 60, { bolt: true, tx: 4, tz: 0 }); ev.push(...go(far, 3, { tx: 4, tz: 0 })); assert.deepEqual(src(ev, 'bolt').map((h) => h.dmg).sort((x, y) => y - x), [1, CORE.solo.moreMul, CORE.solo.moreMul].map((k) => Math.round(CORE.solo.dmg[1] * CORE.solo.pow[2] * k)))
  const beam = shot(60, 1, { relics: ['beam'] }); assert.equal(of(beam.ev, 'beam').length, 1); assert.ok(src(beam.ev, 'bolt').length >= 8); assert.equal(beam.g.player.cd.bolt.n, 0); assert.ok(beam.g.player.cd.bolt.t > 0)
  const s = room('solo'); go(s, 40, { bolt: true, tx: 9, tz: 0 }); s.player.sealed = { skill: 'bolt', t: 0, dur: 5, hp0: 0, need: 1, oath: true }; go(s, 2, { bolt: true }); assert.equal(s.player.charge, 0); assert.equal(s.player.cd.bolt.n, 1)
})

// ── 走火 ──
test('走火：火跟著走，站著變大、走動變小、翻滾不扣；再放續時間不歸零，同時一團；斬行冷卻多兩秒', () => {
  const C = CORE.walk, g = room('walk'), p = g.player; tap(g, { rain: true, tx: 8, tz: 0 }, 35); const r = g.rains[0]; assert.ok(r.core && r.follow); assert.ok(r.r < C.r + 0.3); go(g, 130); assert.equal(r.r, C.max)
  go(g, 60, { mx: 1 }); const was = r.r; assert.ok(was < C.max && was > C.max - 0.7); assert.ok(Math.abs(r.x - p.x) < 0.11); go(g, 1, { roll: true, mx: 1 }); const at = r.r; go(g, 15, { mx: 1 }); assert.equal(r.r, at)
  p.cd.rain.t = 0; const t0 = r.t; tap(g, { rain: true }, 5); assert.equal(g.rains.filter((q) => q.core).length, 1); assert.equal(g.rains[0], r); assert.ok(r.dur > t0 + C.dur - 0.1); assert.ok(r.r >= at - 0.2)
  tap(g, { dash: true, tx: 9, tz: 0 }); assert.ok(p.cd.dash.t > SKILLS.dash.cd + C.dash - 0.1)
  const h = room('walk'), e = dummy(h, 'ghoul', 1, 0); const ev = [...tap(h, { rain: true }, 240)], D = src(ev, 'rain').map((q) => q.dmg); assert.ok(D[0] < D.at(-1)); assert.equal(D.at(-1), Math.round(C.dmg[1] * C.pow[0])); assert.ok(e.hp < 9999)
  const c = room('walk', { relics: ['cloak'] }); tap(c, { rain: true }, 34); assert.ok(c.rains[0].r >= C.r + C.cloak); const big = c.rains[0].r; go(c, 60, { mx: 1 }); assert.ok(c.rains[0].r >= big)
})
test('走火二級：燒死的留小火，最多八團；三級：最大時往外噴火圈', () => {
  const C = CORE.walk, g = room('walk', { lv: 2 }); for (let i = 0; i < 12; i++) dummy(g, 'crawler', Math.sin(i) * 2, Math.cos(i) * 2, 5); const ev = tap(g, { rain: true }, 60); assert.equal(of(ev, 'ember').length, C.ember.max); assert.equal(g.rains.filter((r) => r.ember).length, C.ember.max); dummy(g, 'ghoul', 2, 0); assert.ok(src(go(g, 40), 'ember').length > 0)
  const n = (lv) => { const h = room('walk', { lv }), e = dummy(h, 'crawler', 6.5, 0); const v = tap(h, { rain: true }, 60 * 5); return [of(v, 'fireRing').length, e.x > 6.5] }; assert.deepEqual(n(2), [0, false]); const [k, pushed] = n(3); assert.ok(k >= 1 && k <= 3, `${k}`); assert.ok(pushed)
})

// ── 領屍 ──
test('領屍：多爬兩具、往準心撲；鏈雷打亡僕就發狂，打敵人剩一半；二級會爬起來；上限 10／10／14', () => {
  const C = CORE.lead, g = room('lead'), p = g.player; tap(g, { raise: true, tx: 2, tz: 0 }, 5); assert.equal(g.thralls.length, SKILLS.raise.n + C.more); assert.ok(p.cd.raise.t < C.cd)
  const near = dummy(g, 'ghoul', -3, 0), want = dummy(g, 'ghoul', 9, 0); go(g, 150, { tx: 9, tz: 0 }); assert.equal(near.hp, 9999); assert.ok(want.hp < 9999)
  const a = tap(g, { bolt: true, tx: g.thralls[0].x, tz: g.thralls[0].z }, 2); assert.ok(of(a, 'rage').length >= 1 && of(a, 'rage')[0].n >= 1); assert.ok(g.thralls.some((t) => t.rage > 0))
  const h = room('lead'); dummy(h, 'ghoul', 3, 0); assert.equal(src(tap(h, { bolt: true, tx: 3, tz: 0 }, 3), 'bolt')[0].dmg, Math.round(42 * C.bolt))
  for (const lv of [1, 2, 3]) { const q = room('lead', { lv }); for (let i = 0; i < 5; i++) { q.player.cd.raise.t = 0; tap(q, { raise: true, tx: i, tz: 2 }, 30) } assert.equal(q.thralls.length, C.cap[lv - 1]) }
  const risen = (lv) => { const q = room('lead', { lv }); let n = 0; for (let i = 0; i < 400; i++) { q.thralls = []; kill(q, dummy(q, 'crawler', 3, 0), 1, 0, 1, 'thrall'); n += of(drain(q), 'risen').length } return n }; assert.equal(risen(1), 0); assert.ok(Math.abs(risen(2) / 400 - C.rise) < 0.07)
  const s = room('lead', { lv: 3 }), t = addThrall(s, 2, 0); dummy(s, 'ghoul', 3, 0); dummy(s, 'ghoul', 3, 1.2); t.rage = 9; const ev = go(s, 90, { tx: 3, tz: 0 }); assert.ok(src(ev, 'thrall').some((q) => q.dmg === C.splash.dmg)); assert.ok(src(ev, 'thrall').some((q) => q.dmg === Math.round(C.bite * C.pow[2])))
  const v = room('lead', { relics: ['vigil'] }); for (let i = 0; i < 8; i++) addThrall(v, 1, i * 0.2); go(v, 240); const D = v.thralls.map((q) => dist(q, v.player)).sort((x, y) => x - y); assert.ok(D[0] < 2.5 && D[7] > 3.3, `${D}`)
})

// ── 連斬 ──
test('連斬：存三刀；連著斬中一刀比一刀長、重，斬空或逾時歸零；兩層以上盾屍不打折', () => {
  const C = CORE.chain, g = room('chain'), p = g.player; assert.equal(p.cd.dash.n, C.n); const cut = () => { p.x = p.px = -6; p.z = 0; const ev = tap(g, { dash: true, tx: 9, tz: 0 }, 16), d = of(ev, 'dashEnd')[0]; return [src(ev, 'dash')[0]?.dmg, Math.round((d.x - d.x0) * 10) / 10] }
  dummy(g, 'caster', -2, 0); const seen = []; for (let i = 0; i < 3; i++) seen.push(cut()); assert.deepEqual(seen, [0, 1, 2].map((k) => [Math.round(30 * C.pow[0] * (1 + k * C.dmg)), Math.round((6.5 + k * C.len) * 10) / 10])); assert.equal(p.streak, 3); assert.equal(p.cd.dash.n, 0); assert.equal(of(tap(g, { dash: true, tx: 9, tz: 0 }, 5), 'dashStart').length, 0)
  go(g, Math.ceil(C.win * 60) + 2); assert.equal(p.streak, 0); go(g, 60 * 9); assert.equal(p.cd.dash.n, C.n)
  assert.equal(p.cd.dash.dur, C.cd[0]); p.streak = 3; p.streakT = 1; p.x = -6; p.z = 8; tap(g, { dash: true, tx: 9, tz: 8 }, 16); assert.equal(p.streak, 0, '斬空')
  const sh = (k) => { const h = room('chain'), e = dummy(h, 'shield', 3, 0); h.player.streak = k; h.player.streakT = 1; return src(tap(h, { dash: true, tx: 9, tz: 0 }, 16), 'dash')[0].dmg }; assert.equal(sh(0), Math.round(9 * C.pow[0])); assert.equal(sh(2), Math.round(30 * C.pow[0] * (1 + 2 * C.dmg)))
})
test('連斬：火雨不會自己好，斬死五個才有；二級滿層甩刀氣；三級每刀留影子，帶遲來的影傷害更高', () => {
  const C = CORE.chain, g = room('chain'), p = g.player; tap(g, { rain: true, tx: 9, tz: 9 }, 2); assert.equal(p.embers, 0); go(g, 60 * 9); assert.ok(p.cd.rain.t > 0)
  for (let i = 0; i < C.embers; i++) { assert.equal(p.embers, i); kill(g, dummy(g, 'crawler', 3, 0), 1, 0, 1, i ? 'dash' : 'moon') } kill(g, dummy(g, 'crawler', 3, 0), 1, 0, 1, 'bolt'); go(g, 1); assert.equal(p.cd.rain.t, 0); assert.equal(p.embers, C.embers)
  const cut = (lv, o, streak = 5) => { const h = room('chain', { lv, ...o }); dummy(h, 'shield', 3, 0); h.player.streak = streak; h.player.streakT = 1; return tap(h, { dash: true, tx: 9, tz: 0 }, 90) }
  assert.equal(of(cut(1), 'moon').length, 0); assert.equal(of(cut(2), 'moon').length, 1); assert.equal(of(cut(2, {}, 1), 'moon').length, 0); assert.equal(of(cut(2, { relics: ['moon'] }), 'moon').length, 1)
  const two = cut(2), three = cut(3), both = cut(3, { relics: ['echo'] }); assert.equal(of(two, 'echoDash').length, 0); assert.equal(of(three, 'echoDash').length, 1); assert.equal(of(both, 'echoDash').length, 1); assert.equal(src(both, 'dash')[1].dmg, Math.round(src(three, 'dash')[1].dmg * C.echoBoth / C.echo))
  p.cd.dash.n = 0; p.cd.dash.t = 2; g.player.roll = { dx: 1, dz: 0 }; g.player.inv = 1; p.relics.push('flash'); hurtPlayer(g, 5, 'x', 0, 0); assert.equal(p.cd.dash.n, C.n, '閃骨補滿三刀')
})

// ── 滾骨 ──
test('滾骨：多一次、好得快；撞傷沿路每人一次；殘影炸開；躲得掉的時間少一半', () => {
  const C = CORE.tumble, g = room('tumble'), p = g.player; assert.equal(p.cd.roll.max, RULES.rollN + C.more); const e = dummy(g, 'ghoul', 2, 0), ev = tap(g, { roll: true, mx: 1 }, 1); assert.ok(Math.abs(p.inv - C.inv) < 1e-6); ev.push(...go(g, 20)); assert.deepEqual(src(ev, 'roll').map((h) => h.dmg), [Math.round(C.dmg * C.pow[0])]); assert.deepEqual(of(ev, 'rollHit').map((h) => h.id), [e.id]); assert.equal(g.afters.length, 1)
  e.x = 1; e.kx = 0; ev.length = 0; ev.push(...go(g, 30)); assert.equal(of(ev, 'afterBurst').length, 1); assert.equal(of(ev, 'afterBurst')[0].r, C.r); assert.deepEqual(src(ev, 'after').map((h) => h.dmg), [Math.round(C.after * C.pow[0])]); assert.equal(g.afters.length, 0); go(g, 60); assert.equal(p.cd.roll.n, p.cd.roll.max)
  const two = of(tap(room('tumble', { lv: 2 }), { roll: true, mx: 1 }, 90), 'afterBurst'); assert.deepEqual(two.map((q) => q.r), Array(C.times[1]).fill(C.r2))
  const back = (lv) => { const h = room('tumble', { lv }); for (const x of [1, 2, 3]) dummy(h, 'crawler', x, 0, 5); tap(h, { roll: true, mx: 1 }, 40); return [h.player.cd.roll.n, h.player.x] }; const [n2, x2] = back(2), [n3, x3] = back(3); assert.deepEqual([n2, n3], [2, 3]); assert.ok(x3 - x2 > 0.9 * C.len && x3 - x2 < 1.5 * C.len)
  const m = room('tumble'); for (let i = 0; i < 9; i++) { m.player.cd.roll.n = 3; tap(m, { roll: true, mx: i % 2 ? 1 : -1 }, 1); m.player.roll = null; m.player.act = 'idle' } assert.equal(m.afters.length, C.max)
})

// ── 守碑 ──
test('守碑：馬上有立碑，在 R；原本的名移到 F；王的名只進 F、新的頂掉舊的；屍潮過後冷卻照守碑算', () => {
  const C = CORE.warden, names = (L) => createGame({ seed: 1, core: 'warden', names: L }).player.names; assert.deepEqual(names([]), ['stele']); assert.deepEqual(names(['toll', 'edict']), ['stele', 'toll']); assert.deepEqual(names(['edict', 'stele']), ['stele', 'edict'])
  const g = createGame({ seed: 1, at: 'finale2', core: 'warden', names: ['toll'] }), p = g.player; assert.deepEqual(p.names, ['stele', 'edict']); assert.equal(p.cd.name.id, 'stele'); assert.equal(p.cd.name2.id, 'edict'); g.finaleLeft = 0; g.enemies = []; g.queue = []; go(g, 120); assert.equal(g.phase, 'door'); assert.deepEqual(p.names, ['stele', 'edict']); assert.equal(p.cd.name.dur, C.cd[1])
  const w = room('none', { names: ['edict', 'toll'] }); go(w, 1, { name: true }); go(w, 30, { mx: 1 }); assert.ok(w.player.write); gainCore(w, 'warden'); assert.equal(w.player.write, null); assert.equal(w.glyphs.length, 0); assert.deepEqual(w.player.names, ['stele', 'edict'])
})
test('守碑：碑更長、更快能推；二級盡頭再立一座，配骨牌座最多四座；三級一次倒三座', () => {
  const C = CORE.warden; const fell = (lv, o) => { const g = room('warden', { lv, ...o }); g.player.x = -13; tap(g, { name: true, tx: -12, tz: 0 }, 25); const ev = []; for (let i = 0; i < 400; i++) ev.push(...go(g, 1, { tx: 14, tz: 0, name: i % 3 === 0 && g.steles.some((s) => s.act === 'stand') })); return [of(ev, 'steleSlam'), g] }
  const [a] = fell(1); assert.equal(a.length, 1); assert.ok(Math.abs(a[0].x1 - a[0].x0 - C.len) < 1e-6); assert.equal(fell(2)[0].length, 2); assert.equal(fell(2, { relics: ['domino'] })[0].length, 4); assert.equal(fell(1, { relics: ['domino'] })[0].length, 3)
  const [c] = fell(3); assert.equal(c.length, 3 * C.link[2]); assert.equal(new Set(c.slice(0, 3).map((q) => Math.round(q.z1))).size, 3)
  const g = room('warden', { lv: 3 }), e = dummy(g, 'scribe', 5, 3.2), m = dummy(g, 'scribe', 8, 0); tap(g, { name: true, tx: 1, tz: 0 }, 40); const ev = tap(g, { name: true, tx: 9, tz: 0 }, 30), d = (q) => src(ev, 'stele').filter((h) => h.id === q.id).map((h) => h.dmg); assert.deepEqual(d(m), [Math.round(SKILLS.stele.dmg * C.pow[2])]); assert.deepEqual(d(e), [Math.round(SKILLS.stele.dmg * C.pow[2] * C.side)])
  assert.ok(room('warden').player.cd.name.dur === C.cd[0])
})
test('起手減一次的跟核心同帶，最少留一', () => { assert.equal(createGame({ core: 'solo', start: 'headsman' }).player.cd.bolt.max, 1); assert.equal(createGame({ core: 'tumble', start: 'digger' }).player.cd.roll.max, 2) })

// ── 裝備上限 ──
const EIGHT = ['fork', 'rod', 'mask', 'boots', 'hilt', 'ward', 'coal', 'orb']
function asked(more = {}) { const g = createGame({ seed: 9, core: 'none', relics: EIGHT, ...more }); drain(g); g.player.hp = 20; wipe(g); g.drops[0].relic = 'cloak'; const ev = []; g.player.x = g.drops[0].x; g.player.z = g.drops[0].z; for (let i = 0; i < 80 && !g.swap; i++) ev.push(...go(g, 1)); assert.equal(g.swap?.relic, 'cloak'); assert.equal(of(ev, 'swapAsk').length, 1); return g }
test('滿八件：撿了先問，整個停住；換掉一件：斷掉的共鳴拿掉、湊成的送出', () => {
  assert.equal(CAP, 8); const g = asked(), p = g.player, t = g.t, cd = JSON.stringify(p.cd); go(g, 50, { mx: 1, bolt: true, swap: null }); go(g, 1, { swap: 'giant' }); assert.ok(g.swap, '沒帶的不能丟'); assert.equal(g.t, t); assert.equal(JSON.stringify(p.cd), cd)
  assert.deepEqual(previewSwap(g, 'mask'), { lose: ['mask+rod'], gain: ['cloak+boots', 'cloak+rod'] }); assert.equal(p.relics.length, 8)
  const ev = go(g, 1, { swap: 'mask' }); assert.deepEqual(ev.map((e) => [e.type, e.id]), [['dropRelic', 'mask'], ['unpair', 'mask+rod'], ['relic', 'cloak'], ['combo', 'cloak+boots'], ['combo', 'cloak+rod']]); assert.equal(g.swap, null); assert.equal(g.drops.length, 0); assert.equal(p.relics.length, 8); assert.ok(!p.combos.includes('mask+rod') && p.combos.includes('fork+rod')); assert.equal(new Set(p.combos).size, p.combos.length); go(g, 40); assert.equal(g.phase, 'door')
})
test('換血、換殘字、先不拿', () => {
  const a = asked(), hp = a.player.hp, ev = go(a, 1, { swap: 'heal' }); assert.deepEqual(of(ev, 'salvage').map((e) => [e.kind, e.n]), [['heal', SALVAGE.heal]]); assert.equal(a.player.hp, hp + SALVAGE.heal + RULES.relicHeal[0]); assert.deepEqual(a.player.relics, EIGHT); assert.equal(a.drops.length, 0)
  const b = asked(); assert.deepEqual(of(go(b, 1, { swap: 'ink' }), 'salvage').map((e) => [e.kind, e.n]), [['ink', SALVAGE.ink]]); assert.equal(b.drops.length, 0)
  const c = asked(), n = c.drops.length, d = c.swap.drop; assert.equal(of(go(c, 1, { swap: 'back' }), 'salvage').length, 0); assert.equal(c.swap, null); assert.equal(c.drops.length, n); go(c, 120); assert.equal(c.swap, null, '沒走開、沒按撿，不再問'); go(c, 1, { use: true }); assert.ok(c.swap, '自己按撿就再問'); go(c, 1, { swap: 'back' }); go(c, 120); assert.equal(c.swap, null); c.player.z += 4; c.player.x = 0; go(c, 3); c.player.x = d.x; c.player.z = d.z; go(c, 60); assert.ok(c.swap)
})
test('丟掉的裝備不留狀態', () => {
  const lose = (r, set) => { const L = [r, ...EIGHT.filter((q) => q !== r)].slice(0, 8), g = asked({ relics: L }); set(g.player, g); go(g, 1, { swap: r }); assert.ok(!g.player.relics.includes(r)); return g }
  assert.equal(lose('hilt', (p) => { p.cd.dash.again = 1; p.home = { x: 0, z: 0 } }).player.cd.dash.again, 0); { const p = lose('ward', (q) => { q.ward = 1; q.wardN = 5 }).player; assert.deepEqual([p.ward, p.wardN], [0, 0]) }
  assert.equal(lose('echo', (p, g) => { g.echoes = [{ t: 0, dur: 1, mul: 1 }] }).echoes.length, 0); assert.equal(lose('leash', (p) => { p.cd.raise.again = 3 }).player.cd.raise.again, 0); assert.equal(lose('pall', (p) => { p.pall = 3 }).player.pall, 0); assert.equal(lose('beam', (p) => { p.charge = 0.5 }).player.charge, 0); assert.equal(lose('bind', (p, g) => { g.binds = [{}] }).binds.length, 0); assert.equal(lose('coal', (p, g) => { g.coals = [{}] }).coals.length, 0)
  for (const c of IDS) for (const r of Object.keys(RELICS).filter((q) => q !== 'cloak')) { const g = asked({ core: c, relics: [r, ...[...EIGHT, 'frost'].filter((q) => q !== r)].slice(0, 8) }), p = g.player, was = [p.cd.bolt.max, p.cd.roll.max, p.cd.dash.max, p.cd.dash.dur, p.cd.raise.dur]; go(g, 1, { swap: r }); assert.deepEqual([p.cd.bolt.max, p.cd.roll.max, p.cd.dash.max, p.cd.dash.dur, p.cd.raise.dur], was); go(g, 30, { bolt: true, dash: true, rain: true, raise: true }) }
})
test('舊存點超過八件：全部留著，再撿一樣要換一件', () => {
  const L = [...EIGHT, 'giant', 'frost', 'decoy'], g = asked({ relics: L }); assert.deepEqual(g.player.relics, L); go(g, 1, { swap: 'giant' }); assert.equal(g.player.relics.length, 11); assert.ok(g.player.relics.includes('cloak'))
})
test('機器人滿了會選：換掉對核心最沒用的，或拿血與殘字', () => {
  for (const c of IDS) { const g = asked({ core: c }), k = swapChoice(g); assert.ok(k === 'heal' || k === 'ink' || g.player.relics.includes(k)); if (g.player.relics.includes(k)) assert.notEqual(skillOf(k), CORES[c].skill); go(g, 1, makeBot('mix', 1)); assert.equal(g.swap, null) }
})

// ── 不當機 ──
const bad = (o, path = '', d = 0) => { if (typeof o === 'number') return Number.isNaN(o) ? path : null; if (!o || typeof o !== 'object' || d > 3) return null; for (const k in o) { const r = bad(o[k], `${path}.${k}`, d + 1); if (r) return r } return null }
test('六種核心 × 隨機八件 × 三座墓與三位王：不當機、沒有 NaN', () => {
  let s = 77; const r = (n) => { s = (s * 16807) % 2147483647; return s % n }, all = Object.keys(RELICS)
  for (const c of IDS) for (const at of [2, 7, 10, 9, 'boss', 'boss2', 'boss3', 'finale3']) {
    const relics = []; while (relics.length < 8) { const q = all[r(all.length)]; if (!relics.includes(q)) relics.push(q) }
    const g = createGame({ seed: r(9999), at, core: c, relics, oath: at === 'boss3' ? 5 : 0, start: ['headsman', 'digger', 'arson', 'grudge', null][r(5)] }), bot = makeBot(r(4) ? 'mix' : 'mash', r(999)), tag = `${c} ${at} ${relics}`
    for (let i = 0; i < 60 * 40 && g.phase !== 'win' && g.phase !== 'dead'; i++) { g.player.hp = Math.max(g.player.hp, 60); step(g, bot(g)); drain(g); const p = g.player; assert.ok(Number.isFinite(p.x + p.z + p.hp + g.rs), tag); if (i % 120 === 0) assert.equal(bad({ ...g, room: null }), null, tag); assert.ok(p.cd.bolt.n >= 0 && p.cd.bolt.n <= p.cd.bolt.max && p.cd.roll.n >= 0 && p.cd.roll.n <= p.cd.roll.max && !(p.cd.dash.n < 0), tag) }
  }
})
test('不給核心從頭打：機器人會選核心、會換裝備，不卡住', () => {
  let picked = 0; for (let seed = 1; seed <= 4; seed++) { const g = createGame({ seed }), bot = makeBot('mix', seed); let n = 0; for (let i = 0; i < 60 * 1500 && g.phase !== 'win' && g.phase !== 'dead'; i++) { step(g, bot(g)); n = g.swap ? n + 1 : 0; assert.ok(n < 5); drain(g) } assert.ok(g.phase === 'win' || g.phase === 'dead'); assert.ok(g.player.relics.length <= CAP); if (g.player.core) picked++ } assert.ok(picked >= 3)
})
