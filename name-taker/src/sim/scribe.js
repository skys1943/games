// 抄經王：抄你最常用的招、寫字、捲軸、墨潮、除名
import { MOVES, STEP, KINDS } from './data.js'
import { dist, angTo, turn, emit, id, rnd, clamp, hyp, addWarn } from './core.js'
import { targetOf, strike, spawn } from './foes.js'
import { clearSpot } from './rooms.js'
import { pace } from './omen.js'

const TEMPO = [1, 0.88, 0.78], GAP = [0.7, 0.5, 0.35], RINGS = 3
const setAct = (e, act, dur) => { e.act = act; e.actT = 0; e.actDur = dur }
export function initScribe(e) {
  e.phase = 1; e.gap = 0.5; e.last = null; e.since = 0; e.q = ['quill', 'copy', 'inscribe', 'scrolls']
  e.copying = 0; e.copyOf = null; e.copied = null; e.seal = 0; e.writeT = 0; e.sinceSeal = 9; e.hops = 0; e.ws = []; e.lines = null
}
/** 主角最近十秒放最多次的招；一樣多就算最後放的那個 */
export function mostUsed(g, or = 'bolt') {
  const n = {}, L = g.player.log; let best = null
  for (const c of L) if (c.t > g.t - MOVES.copy.look) n[c.skill] = (n[c.skill] || 0) + 1
  for (let i = L.length - 1; i >= 0 && L[i].t > g.t - MOVES.copy.look; i--) if (!best || n[L[i].skill] > n[best]) best = L[i].skill
  return best || or
}
function usable(g, e, m) {
  const sealed = !!g.player.sealed
  return m === 'copy' ? !sealed : m === 'mine' ? !!e.copied : m === 'erase' ? e.phase > 1 && !sealed : m === 'scrolls' ? !g.tide && !g.scrolls.length : m === 'tide' ? !g.tide && !g.scrolls.length : m === 'inscribe' ? !(e.writeT > 0) : true
}
function pick(g, e) {
  while (e.q.length) { const m = e.q.shift(); if (usable(g, e, m)) return m }
  const d = dist(e, g.player)
  const W = { quill: d < 8 ? 3 : 1, inscribe: 2, copy: e.since > 11 ? 5 : 0, mine: 5, scrolls: 1.7, tide: 1.7, erase: e.sinceSeal > 20 ? 3 : 0 }
  let s = 0; for (const k in W) { if (k === e.last || !usable(g, e, k)) W[k] = 0; s += W[k] }
  let r = rnd(g) * s; for (const k in W) { r -= W[k]; if (r < 0) return k } return 'quill'
}

/** 落款：四秒內在主角走過的路上留字，過一會兒炸 */
function write(g, e) {
  const M = MOVES.inscribe, p = g.player
  e.writeT -= STEP
  const put = (x, z) => { e.wx = x; e.wz = z; e.wn++; addWarn(g, { shape: 'circle', x, z, r: M.r, dur: M.fuse, glyph: true, n: e.wn, boom: { dmg: M.dmg, by: 'inscribe', move: 'inscribe' } }); emit(g, 'glyph', x, z, { n: e.wn, hostile: true }) }
  if (e.wx == null) { put(p.x, p.z); return }
  for (let d = hyp(p.x - e.wx, p.z - e.wz); d >= M.step; d = hyp(p.x - e.wx, p.z - e.wz)) put(e.wx + ((p.x - e.wx) / d) * M.step, e.wz + ((p.z - e.wz) / d) * M.step)
}

export function stepScribe(g, e) {
  if (e.act === 'kneel') return
  const tempo = TEMPO[e.phase - 1], p = g.player
  const ph = e.hp <= e.hpMax / 3 ? 3 : e.hp <= (e.hpMax * 2) / 3 ? 2 : 1
  if (ph > e.phase) { e.phase = ph; emit(g, 'bossPhase', e.x, e.z, { n: ph }); e.q = ph === 2 ? ['tide', 'erase', 'mine'] : ['copy', 'scrolls', 'erase'] }
  if (e.writeT > 0 && g.phase === 'boss') write(g, e)
  if (e.stun > 0) { e.stun = Math.max(0, e.stun - STEP); if (e.act !== 'stun') setAct(e, 'stun', e.stun); if (e.stun <= 0) { setAct(e, 'walk', 0); e.move = null; e.gap = 0.3 } return }
  e.since += STEP; e.sinceSeal += STEP
  if (e.act === 'spawn') { if (e.actT >= e.actDur && g.phase === 'boss') setAct(e, 'walk', 0); return }
  if (e.act === 'walk' || e.act === 'idle') {
    const T = targetOf(g, e), d = dist(e, T); e.a = turn(e.a, angTo(e, T), KINDS.scribe.turn * STEP)
    if (d > 4) { const s = KINDS.scribe.speed * (e.phase === 3 ? 1.3 : 1.1) * pace(g); e.x += Math.sin(e.a) * s * STEP; e.z += Math.cos(e.a) * s * STEP; if (e.act !== 'walk') setAct(e, 'walk', 0) } else if (e.act !== 'idle') setAct(e, 'idle', 0)
    e.gap -= STEP; if (e.gap > 0 || g.phase !== 'boss') return
    e.n++; begin(g, e, pick(g, e), tempo); return
  }
  if (e.act === 'windup') {
    if (e.move === 'copy') { e.copying = clamp(e.actT / e.actDur, 0.01, 1); e.a = turn(e.a, angTo(e, p), STEP * 2) }
    if (e.actT >= e.actDur) land(g, e, tempo)
    return
  }
  if (e.act === 'attack') {
    if (e.rush) { const k = Math.min(STEP, Math.max(0, e.actDur - e.actT + STEP)); e.x += Math.sin(e.a) * (e.rush / e.actDur) * k; e.z += Math.cos(e.a) * (e.rush / e.actDur) * k }
    if (e.ringN) while (e.ringN < RINGS && e.actT >= e.ringN * 0.62 * tempo) ring(g, e)
    if (e.actT < e.actDur) return
    e.ringN = 0
    if (e.rush) { e.rush = 0; if (e.hops < 2) { aimRush(g, e, 0.6 * tempo); return } }
    setAct(e, 'recover', KINDS.scribe.recover * tempo); return
  }
  if (e.actT >= e.actDur) { setAct(e, 'walk', 0); e.move = null; e.gap = GAP[e.phase - 1] }
}

function begin(g, e, m, tempo) {
  const M = MOVES[m], p = g.player; e.move = m; e.last = m; e.ws = []; e.lines = null
  setAct(e, 'windup', m === 'copy' ? M.windup : Math.max(0.6, M.windup * tempo))
  emit(g, 'bossMove', e.x, e.z, { move: m }); emit(g, 'warn', e.x, e.z, { move: m, id: e.id })
  if (m !== 'copy') e.a = angTo(e, e.n % 3 && m === 'quill' ? targetOf(g, e) : p)
  if (m === 'quill') { e.actDur = M.windup; for (const k of [-1, 0, 1]) e.ws.push(line(g, e, e.x, e.z, e.a + k * M.fan, M.len, M.w)) } // 四筆的預警固定 0.8 秒
  else if (m === 'copy') { e.copyOf = mostUsed(g); e.copying = 0.01; e.since = 0 }
  else if (m === 'scrolls') {
    const H = g.arena.hh - 2.4, W = g.arena.hw
    for (const dir of [1, -1]) { const x = -dir * W; g.scrolls.push({ id: id(g), x, px: x, z: 0, dir, v: M.v, gapZ: clamp(p.z + (rnd(g) - 0.5) * 9, -H, H), gapW: M.gapW, t: 0, wait: e.actDur, dur: e.actDur + W / M.v }) }
    emit(g, 'scrolls', e.x, e.z)
  } else if (m === 'tide') {
    const pages = [], ok = (x, z) => clearSpot(g, x, z, 1) && pages.every((q) => hyp(q.x - x, q.z - z) > 5.5)
    for (let i = 0; i < 4; i++) for (let k = 0; k < 40; k++) {
      const a = rnd(g) * 6.283, d = 2.5 + rnd(g) * 2.3, x = i ? (rnd(g) - 0.5) * 24 : p.x + Math.sin(a) * d, z = i ? (rnd(g) - 0.5) * 16 : p.z + Math.cos(a) * d
      if (ok(x, z)) { pages.push({ x, z, r: M.r }); break }
      if (k === 39) pages.push({ x: clamp(p.x, -12, 12) * (i ? -1 : 0.8), z: clamp(p.z, -8, 8) * (i > 1 ? -0.8 : 0.8), r: M.r })
    }
    g.tide = { t: 0, dur: M.warn + M.on, on: false, pages, tk: 0 }; emit(g, 'tide', e.x, e.z, { on: false })
  } else if (m === 'mine') startMine(g, e, tempo)
}
const line = (g, e, x, z, a, len, w) => addWarn(g, { shape: 'line', x, z, a, len, w, dur: e.actDur, owner: e.id })
function aimRush(g, e, dur) {
  setAct(e, 'windup', Math.max(0.5, dur)); e.a = angTo(e, g.player); e.ws = [line(g, e, e.x, e.z, e.a, 12, 2.4)]
}
function startMine(g, e, tempo) {
  const p = g.player, s = e.copied; emit(g, 'mine', e.x, e.z, { skill: s })
  if (s === 'dash') { e.hops = 0; aimRush(g, e, 0.75 * tempo) }
  else if (s === 'rain') {
    setAct(e, 'windup', 0.5)
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) + rnd(g), d = i ? 3.8 : 0, x = clamp(p.x + Math.sin(a) * d, -13, 13), z = clamp(p.z + Math.cos(a) * d, -9, 9), delay = 0.9
      g.rains.push({ id: id(g), x, z, px: x, pz: z, r: 2.6, t: 0, dur: delay + 3.5, delay, follow: false, small: false, hostile: true, tk: 0, zap: 0 }); addWarn(g, { shape: 'circle', x, z, r: 2.6, dur: delay }); emit(g, 'rainStart', x, z, { id: g.rains.at(-1).id, hostile: true })
    }
  } else if (s === 'bolt') { // 三道折線
    e.lines = []; setAct(e, 'windup', Math.max(0.75, 0.95 * tempo))
    for (const k of [-1, 0, 1]) {
      let x = e.x, z = e.z; const pts = [{ x, z, y: 2.4 }], base = e.a + k * 0.55, bend = rnd(g) < 0.5 ? -0.4 : 0.4
      for (let i = 0; i < 3; i++) { const a = base + (!i ? 0 : i % 2 ? bend : -bend), len = 4.8; e.ws.push(line(g, e, x, z, a, len, 1.5)); x += Math.sin(a) * len; z += Math.cos(a) * len; pts.push({ x, z, y: 1 }) }
      e.lines.push(pts)
    }
  } else setAct(e, 'windup', 0.9 * tempo)
}
function ring(g, e) {
  e.ringN++; emit(g, 'toll', e.x, e.z, { n: e.ringN, hostile: true })
  g.rings.push({ id: id(g), x: e.x, z: e.z, r: 1.2, rMax: 15, w: 0.7, v: 7 + e.phase * 0.5, hostile: true, dmg: MOVES.rings.dmg, by: 'mine', hit: new Set() })
}
function land(g, e, tempo) {
  const m = e.move, M = MOVES[m]; setAct(e, 'attack', 0.3)
  if (m === 'quill') { hitAll(g, e, M.dmg, 'quill'); emit(g, 'land', e.x, e.z, { move: m, r: M.len }) }
  else if (m === 'inscribe') { e.writeT = M.dur; e.wx = null; e.wn = 0; e.actDur = 0.15 }
  else if (m === 'copy') { const s = e.copyOf; e.copied = s; e.copying = 0; e.copyOf = null; emit(g, 'copied', e.x, e.z, { skill: s }); e.q.unshift('mine'); begin(g, e, 'mine', tempo) }
  else if (m === 'erase') {
    const s = mostUsed(g, e.copied || 'bolt'), p = g.player; p.sealed = { skill: s, t: 0, dur: M.dur, hp0: e.hp, need: e.hpMax * M.need }
    e.seal = 1; e.sinceSeal = 0; emit(g, 'erase', p.x, p.z, { skill: s })
  } else if (m === 'mine') {
    const s = e.copied
    if (s === 'bolt') { hitAll(g, e, M.dmg, 'mine'); for (const pts of e.lines) emit(g, 'bolt', e.x, e.z, { pts, source: 'scribe' }) }
    else if (s === 'dash') { hitAll(g, e, M.dmg, 'mine'); e.hops++; e.rush = 12; e.actDur = 0.28; emit(g, 'land', e.x, e.z, { move: m, r: 1.2 }) }
    else if (s === 'raise') { const n = g.enemies.length > 12 ? 3 : 6; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; spawn(g, 'inkling', e.x + Math.sin(a) * 3, e.z + Math.cos(a) * 3) } emit(g, 'land', e.x, e.z, { move: m, r: 3 }) }
    else if (s === 'name' || s === 'name2') { e.ringN = 0; ring(g, e); e.actDur = 0.62 * 2 * tempo + 0.25 }
  }
}
function hitAll(g, e, dmg, by) { for (const w of e.ws) { strike(g, w, dmg, by); w.gone = true } e.ws = [] }
