// 〈奪名者〉規則入口：固定 1/60 秒，同種子同輸入結果一致
import { STEP, WAVES, MAX_ALIVE, RELICS, comboOf, RULES, KINDS } from './data.js'
import { rnd, id, dist, emit, freeze, kill, clamp, hyp, angTo } from './core.js'
import { makePlayer, readInput, ageBuffer, stepPlayer, stepFields, stepThralls, gainRelic } from './player.js'
import { spawn, stepEnemies, stepHazards } from './foes.js'
import { initBoss } from './boss.js'
export { RELICS, COMBOS, SKILLS, KINDS, MOVES } from './data.js'
export { STEP }

export function createGame({ seed = 1, names = [], relics = [], at } = {}) {
  const g = {
    t: 0, freeze: 0, phase: 'wave', phaseT: 0, phaseDur: 0, wave: 1, waveMax: 3, kills: 0, combo: 0, comboT: 0, rs: (seed * 2654435761) | 0, nid: 0, seed,
    arena: { hw: 15, hh: 11, pillars: [{ x: -8, z: -4.5, r: 0.9 }, { x: 8, z: -4.5, r: 0.9 }, { x: -8, z: 4.5, r: 0.9 }, { x: 8, z: 4.5, r: 0.9 }], braziers: [{ x: -13.6, z: -9.6 }, { x: 13.6, z: -9.6 }, { x: -4.5, z: -10.2 }, { x: 4.5, z: -10.2 }, { x: -13.6, z: 9.4 }, { x: 13.6, z: 9.4 }] },
    enemies: [], boss: null, thralls: [], corpses: [], rains: [], walls: [], rings: [], bells: [], shots: [], warns: [], drops: [], web: [], events: [],
    batch: 0, batchT: 0, batchIn: 0.6, shown: [], lootAt: null, looted: false, queue: [],
  }
  makePlayer(g, names, relics); g.shown = [...relics]
  if (at === 'boss') startBoss(g)
  else if (at === 'finale') { ownName(g); startFinale(g) }
  else startWave(g, clamp(+at || 1, 1, 3))
  return g
}
export function drain(g) { const e = g.events; g.events = []; return e }

function startWave(g, n) { g.wave = n; g.phase = 'wave'; g.phaseT = 0; g.phaseDur = 0; g.batch = 0; g.batchT = 0; g.batchIn = 0.7; g.looted = false; emit(g, 'wave', 0, 0, { n, max: g.waveMax }) }
function startBoss(g) {
  g.phase = 'bossIntro'; g.phaseT = 0; g.phaseDur = 2.4
  const e = spawn(g, 'bellking', 0, -6, { dur: 2.2, name: KINDS.bellking.name }); initBoss(e); g.boss = e; emit(g, 'boss', e.x, e.z)
}
function ownName(g) { const p = g.player, c = p.cd.name; c.id = 'toll'; c.t = 0; c.dur = RULES.finaleCd; if (!p.names.includes('toll')) p.names.push('toll') }
function startFinale(g) {
  g.phase = 'finale'; g.phaseT = 0; g.phaseDur = 0; g.finaleLeft = RULES.finaleN; g.batchIn = 0.4; emit(g, 'finale', 0, 0)
}

/** 掉哪兩件：沒出現過的六件裡，盡量讓兩件都能跟身上的湊共鳴；第一次則挑「拿哪件都接得下去」的 */
export function pickPair(g) {
  const own = g.player.relics, left = Object.keys(RELICS).filter((r) => !g.shown.includes(r)), all = []
  const fit = (r, o) => o.some((q) => comboOf(q, r))
  for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) {
    const a = left[i], b = left[j], rest = left.filter((r) => r !== a && r !== b)
    let s = own.length ? (fit(a, own) + fit(b, own)) * 100 : 0
    for (const t of [a, b]) s += Math.min(2, rest.filter((r) => fit(r, [...own, t])).length) * (own.length ? 1 : 100)
    all.push({ s, p: [a, b] })
  }
  if (!all.length) return left
  const top = Math.max(...all.map((o) => o.s)), best = all.filter((o) => o.s === top), p = best[Math.floor(rnd(g) * best.length)].p
  return rnd(g) < 0.5 ? p : [p[1], p[0]]
}
function dropLoot(g) {
  const at = g.lootAt; g.lootAt = null; g.looted = true
  const cx = clamp(at.x, -g.arena.hw + 3.5, g.arena.hw - 3.5), cz = clamp(at.z, -g.arena.hh + 2.5, g.arena.hh - 2.5)
  pickPair(g).forEach((r, i) => {
    g.shown.push(r); const d = { id: id(g), relic: r, x: cx + (i ? 1.8 : -1.8), z: cz, t: 0, near: 0 }
    for (const q of g.arena.pillars) if (dist(q, d) < q.r + 0.9) d.z += d.z > q.z ? 1.8 : -1.8
    g.drops.push(d); emit(g, 'drop', d.x, d.z, { relic: r })
  })
}
function stepDrops(g) {
  const p = g.player; let take = null
  for (const d of g.drops) {
    d.t += STEP; const q = dist(p, d)
    if (d.t > 0.4 && q < 1.15) { d.near = Math.min(1, d.near + STEP / 0.5); if (d.near >= 1) take = d } else d.near = Math.max(0, d.near - STEP * 3)
  }
  if (!take && p.buf.use > 0) { const c = g.drops.filter((d) => dist(p, d) < 2).sort((a, b) => dist(p, a) - dist(p, b))[0]; if (c) { take = c; p.buf.use = 0 } }
  if (!take) return
  g.drops = []; gainRelic(g, take.relic); p.hp = Math.min(p.hpMax, p.hp + RULES.relicHeal[g.wave - 1])
}

function spot(g, side) { // 場邊，離主角至少 7 公尺
  const A = g.arena, p = g.player
  for (let i = 0; i < 12; i++) {
    const s = side ?? Math.floor(rnd(g) * 4), k = rnd(g) * 2 - 1
    const o = s === 0 ? { x: k * A.hw * 0.85, z: -A.hh + 1.2 } : s === 1 ? { x: A.hw - 1.2, z: k * A.hh * 0.8 } : s === 2 ? { x: -A.hw + 1.2, z: k * A.hh * 0.8 } : { x: k * A.hw * 0.85, z: A.hh - 1.2 }
    if (dist(o, p) > 7) return o; side = undefined
  }
  return { x: p.x > 0 ? -A.hw + 1.5 : A.hw - 1.5, z: 0 }
}
function sendBatch(g, B, W) {
  for (const kind in B.at) {
    const n = B.at[kind], groups = kind === 'crawler' ? 2 : n
    const S = Array.from({ length: groups }, () => spot(g))
    for (let i = 0; i < n; i++) { const s = S[i % groups], a = rnd(g) * 6.28, r = kind === 'crawler' ? 0.5 + rnd(g) * 1.6 : 0.3; g.queue.push({ t: i * 0.05, kind, x: s.x + Math.sin(a) * r, z: s.z + Math.cos(a) * r }) }
  }
  if (B.elite) { const s = spot(g, 0); g.queue.push({ t: 0.4, kind: B.elite, x: s.x, z: s.z, elite: true, name: W.elite }) }
}
function director(g) {
  if (g.queue.length) for (const q of g.queue) { q.t -= STEP; if (q.t <= 0) spawn(g, q.kind, q.x, q.z, { elite: q.elite, name: q.name }) }
  if (g.queue.length) g.queue = g.queue.filter((q) => q.t > 0)
  const p = g.player
  if (g.lootAt) dropLoot(g)
  if (g.phase === 'wave') {
    const W = WAVES[g.wave - 1]; g.batchIn -= STEP; g.batchT += STEP
    const prev = W.batches[g.batch - 1], n = g.enemies.length + g.queue.length
    if (g.batch < W.batches.length) {
      if (!prev ? g.batchIn <= 0 : (n <= prev.next && g.batchT > 1.2) || g.batchT > prev.wait) { if (n < MAX_ALIVE - 15) { sendBatch(g, W.batches[g.batch++], W); g.batchT = 0 } }
    } else if (!g.looted) { if (g.batchT > W.every && n < MAX_ALIVE - 20) { sendBatch(g, { at: W.more }, W); g.batchT = 0 }
    } else if (!n) { g.phase = 'relic'; g.phaseT = 0; emit(g, 'clear', p.x, p.z, { n: g.wave }) }
  } else if (g.phase === 'relic') {
    if (g.drops.length) g.phaseT = 0
    else if (g.phaseT > 0.7) { if (g.wave < g.waveMax) startWave(g, g.wave + 1); else startBoss(g) }
  } else if (g.phase === 'bossIntro') { if (g.phaseT >= g.phaseDur) { g.phase = 'boss'; g.phaseT = 0 } }
  else if (g.phase === 'boss') {
    if (g.boss.fall) {
      const b = g.boss; b.fall = false; b.act = 'kneel'; b.actT = 0; b.actDur = 1.2; b.move = null; b.stun = 0; b.dome = 0; b.burn = 0
      for (const e of g.enemies) if (e !== b) { const d = dist(e, b) || 1; kill(g, e, (e.x - b.x) / d, (e.z - b.z) / d, 1.5, 'kneel') }
      g.enemies = [b]; g.warns = []; g.shots = []; g.rings = g.rings.filter((r) => !r.hostile); g.bells = g.bells.filter((q) => !q.hostile)
      g.phase = 'take'; g.phaseT = 0; g.takeT = 0; freeze(g, 0.12); emit(g, 'bossKneel', b.x, b.z)
    }
  } else if (g.phase === 'take') {
    const b = g.boss, near = dist(p, b) < b.r + 1.9
    g.takeT = near ? g.takeT + STEP : 0
    if (g.phaseT > 0.8 && near && (g.takeT > 0.8 || p.buf.use > 0)) {
      g.phase = 'taking'; g.phaseT = 0; g.phaseDur = 2; p.dash = p.roll = null; p.act = 'take'; p.actT = 0; p.actDur = 2; p.vx = p.vz = 0; p.a = angTo(p, b); emit(g, 'take', b.x, b.z, { id: 'toll' })
    }
  } else if (g.phase === 'taking') {
    if (g.phaseT >= g.phaseDur) {
      const b = g.boss; emit(g, 'taken', p.x, p.z, { id: 'toll' }); kill(g, b, 0, -1, 0.4, 'take'); g.enemies = []; g.boss = null
      p.act = 'idle'; p.actT = 0; p.actDur = 0; p.hp = p.hpMax; ownName(g); for (const k of ['dash', 'rain', 'raise']) p.cd[k].t = 0
      p.cd.bolt.n = p.cd.bolt.max; p.cd.bolt.t = 0; p.cd.roll.n = p.cd.roll.max; p.cd.roll.t = 0; startFinale(g)
    }
  } else if (g.phase === 'finale') {
    g.batchIn -= STEP
    if (g.finaleLeft > 0 && g.batchIn <= 0) {
      g.batchIn = 1.7
      for (let i = 0; i < 12 && g.finaleLeft > 0; i++) { g.finaleLeft--; const s = spot(g, i % 4); g.queue.push({ t: i * 0.03, kind: i % 5 === 4 ? 'ghoul' : 'crawler', x: s.x, z: s.z }) }
    }
    if (g.finaleLeft <= 0 && !g.enemies.length && !g.queue.length) { g.winT = (g.winT || 0) + STEP; if (g.winT > 0.9) { g.phase = 'win'; g.phaseT = 0; g.phaseDur = 0; emit(g, 'win', p.x, p.z) } }
  }
}

const mark = (L) => { for (let i = 0; i < L.length; i++) { L[i].px = L[i].x; L[i].pz = L[i].z } }
const NONE = { mx: 0, mz: 0 }
export function step(g, cmd = NONE) {
  if (g.phase !== 'dead') readInput(g, cmd)
  if (g.freeze > 0) { g.freeze = Math.max(0, g.freeze - STEP); return g }
  g.t += STEP; g.phaseT += STEP
  const p = g.player
  mark(g.enemies); mark(g.thralls); mark(g.shots); mark(g.rains)
  p.px = p.x; p.pz = p.z
  if (g.phase === 'taking' || g.phase === 'dead') { p.actT += STEP; ageBuffer(p); if (g.phase === 'dead') { p.vx = p.vz = 0 } }
  else stepPlayer(g, cmd)
  stepFields(g); stepThralls(g); stepEnemies(g); stepHazards(g)
  for (const c of g.corpses) c.t += STEP
  if (g.corpses.some((c) => c.t >= c.dur)) g.corpses = g.corpses.filter((c) => c.t < c.dur)
  if (g.comboT > 0) { g.comboT = Math.max(0, g.comboT - STEP); if (!g.comboT) g.combo = 0 }
  if (g.phase !== 'dead') { director(g); if (g.drops.length) stepDrops(g) }
  return g
}
export { hyp }
