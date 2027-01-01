// 喪鐘王
import { MOVES, STEP, KINDS } from './data.js'
import { dist, angTo, turn, wrap, emit, id, rnd, hurtPlayer, addWarn, dropWarns, clamp } from './core.js'
import { targetOf, strike, spawn } from './foes.js'
import { pace } from './omen.js'

const TEMPO = [1, 0.85, 0.72]
const setAct = (e, act, dur) => { e.act = act; e.actT = 0; e.actDur = dur }
/** 帶著五件裝備來打，血量照實測調（KINDS 的是基準） */
const BOSS_HP = 1.3
export function initBoss(e) { e.hp = e.hpMax = Math.round(KINDS.bellking.hp * BOSS_HP); e.phase = 1; e.dome = 0; e.gap = 0.5; e.last = null; e.since = 0; e.q = ['slam', 'sweep', 'rings', 'dome'] }

function pick(g, e) {
  if (e.q.length) return e.q.shift()
  const d = dist(e, targetOf(g, e)), adds = g.enemies.length - 1
  const W = { slam: d < 7 ? 3 : 1.5, sweep: d < 5.5 ? 3 : 0.3, rings: 2, bells: d > 5 ? 3 : 1.7, dome: e.since > 16 ? 9 : 0, knock: adds < 3 ? 1.6 : 0 }
  if (e.last) W[e.last] = 0
  let s = 0; for (const k in W) s += W[k]
  let r = rnd(g) * s; for (const k in W) { r -= W[k]; if (r < 0) return k } return 'slam'
}

export function stepBoss(g, e) {
  if (e.act === 'kneel') return
  const tempo = TEMPO[e.phase - 1], T = targetOf(g, e)
  const ph = e.hp <= e.hpMax / 3 ? 3 : e.hp <= (e.hpMax * 2) / 3 ? 2 : 1
  if (ph > e.phase) { e.phase = ph; emit(g, 'bossPhase', e.x, e.z, { n: ph }); e.q = ph === 2 ? ['knock', 'dome', 'bells'] : ['bells', 'dome', 'knock'] }
  if (e.stun > 0) { e.stun = Math.max(0, e.stun - STEP); if (e.act !== 'stun') setAct(e, 'stun', e.stun); if (e.stun <= 0) { setAct(e, 'walk', 0); e.move = null; e.gap = 0.3 } return }
  e.since += STEP
  if (e.act === 'spawn') { if (e.actT >= e.actDur && g.phase === 'boss') setAct(e, 'walk', 0); return }
  if (e.act === 'walk' || e.act === 'idle') {
    e.a = turn(e.a, angTo(e, T), KINDS.bellking.turn * STEP); const d = dist(e, T)
    if (d > 3) { const s = KINDS.bellking.speed * (e.phase === 3 ? 1.35 : 1.1) * pace(g); e.x += Math.sin(e.a) * s * STEP; e.z += Math.cos(e.a) * s * STEP; if (e.act !== 'walk') setAct(e, 'walk', 0) } else if (e.act !== 'idle') setAct(e, 'idle', 0)
    e.gap -= STEP; if (e.gap > 0 || g.phase !== 'boss') return
    e.n++; const m = pick(g, e); begin(g, e, m, e.n % 3 ? T : g.player, tempo); return // 每三招有一招不理亡僕，直接找你
  }
  if (e.act === 'windup') {
    if (e.move === 'dome') { e.dome = clamp(e.actT / 0.35, 0.01, 1) }
    else if (e.actT < e.actDur * 0.4 && e.move === 'rings') e.a = turn(e.a, angTo(e, T), STEP * 2)
    if (e.actT >= e.actDur) land(g, e, tempo)
    return
  }
  if (e.act === 'attack') {
    if (e.move === 'rings') while (e.ringN < 3 && e.actT >= e.ringN * 0.62 * tempo) ring(g, e)
    if (e.actT >= e.actDur) setAct(e, 'recover', KINDS.bellking.recover * tempo + (e.move === 'slam' && e.phase === 1 ? 0.3 : 0))
    return
  }
  if (e.actT >= e.actDur) { setAct(e, 'walk', 0); e.move = null; e.gap = [0.75, 0.5, 0.3][e.phase - 1] }
}
function begin(g, e, m, T, tempo) {
  const M = MOVES[m]; e.move = m; e.last = m
  setAct(e, 'windup', m === 'dome' ? M.windup : Math.max(0.6, M.windup * tempo)); emit(g, 'bossMove', e.x, e.z, { move: m }); emit(g, 'warn', e.x, e.z, { move: m, id: e.id })
  const a = angTo(e, T)
  if (m === 'slam') { const d = Math.min(5, dist(e, T)); e.a = a; e.w = addWarn(g, { shape: 'circle', x: e.x + Math.sin(a) * d, z: e.z + Math.cos(a) * d, r: M.r, dur: e.actDur, owner: e.id }) }
  else if (m === 'sweep') { e.a = a; e.w = addWarn(g, { shape: 'cone', x: e.x, z: e.z, a, r: M.r, arc: M.arc, dur: e.actDur, owner: e.id }) }
  else if (m === 'bells') {
    const n = 4 + e.phase * 2, p = g.player
    for (let i = 0; i < n; i++) {
      const q = rnd(g) * 6.283, r = i % 3 === 0 ? 0 : 2.5 + rnd(g) * 5, lead = i / 3
      const x = clamp(p.x + p.vx * lead * 0.25 + Math.sin(q) * r, -g.arena.hw + 1, g.arena.hw - 1), z = clamp(p.z + p.vz * lead * 0.25 + Math.cos(q) * r, -g.arena.hh + 1, g.arena.hh - 1)
      const dur = 0.95 * Math.max(0.8, tempo) + i * 0.16
      addWarn(g, { shape: 'circle', x, z, r: M.r, dur, boom: { dmg: M.dmg, by: 'bells', move: 'bells' } })
      g.bells.push({ id: id(g), x, z, t: 0, dur: dur + 0.8, hostile: true, big: false, land: dur })
    }
    emit(g, 'tollDrop', e.x, e.z, { hostile: true })
  } else if (m === 'dome') { e.dome = 0.01; e.since = 0; for (const s of g.warns) if (s.owner === e.id) s.gone = true }
}
function ring(g, e) {
  e.ringN++; emit(g, 'toll', e.x, e.z, { n: e.ringN, hostile: true })
  g.rings.push({ id: id(g), x: e.x, z: e.z, r: 1.2, rMax: 15, w: 0.7, v: 7 + e.phase * 0.6, hostile: true, dmg: MOVES.rings.dmg, hit: new Set() })
}
function land(g, e, tempo) {
  const m = e.move, M = MOVES[m]; setAct(e, 'attack', 0.35)
  if (m === 'slam' || m === 'sweep') { strike(g, e.w, M.dmg, m); e.w.gone = true; emit(g, 'land', e.w.x, e.w.z, { move: m, r: M.r }) }
  else if (m === 'rings') { e.ringN = 0; ring(g, e); e.actDur = 0.62 * 2 * tempo + 0.25 }
  else if (m === 'dome') { e.dome = 0; emit(g, 'domeBurst', e.x, e.z); for (const t of g.thralls) t.hp = 0; g.player.inv = 0; hurtPlayer(g, M.dmg, 'dome', e.x, e.z) }
  else if (m === 'knock') {
    const n = 4 + e.phase * 2; emit(g, 'land', e.x, e.z, { move: m, r: 2 })
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd(g); spawn(g, 'crawler', e.x + Math.sin(a) * (3.5 + rnd(g) * 2), e.z + Math.cos(a) * (3.5 + rnd(g) * 2)) }
  }
}
export { dropWarns, wrap }
