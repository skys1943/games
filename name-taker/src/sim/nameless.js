// 無名王：跟你一樣快的決鬥。斬行、四斬、奪你的名拿來打你、假身、抹面
import { MOVES, STEP, KINDS } from './data.js'
import { dist, angTo, turn, emit, id, rnd, clamp, hyp, addWarn, hurtPlayer, inWarn, confine } from './core.js'
import { strike, spawn } from './foes.js'
import { takeBack, dropBlades } from './tomb3.js'
import { dropStele, foeStele, aimFoeStele, foeSlam } from './stele.js'
import { pace } from './omen.js'

const TEMPO = [1, 0.92, 0.85], GAP = [0.7, 0.55, 0.4], RUSH = 0.2, LEAD = 0.35, LOCK = 0.27
/** 拖太久他就越打越狠：第 105 秒起每多 10 秒傷害加一倍、斬行多連一次（最多三次）、幾乎不停手 */
export const RAGE = [105, 10]
const setAct = (e, act, dur) => { e.act = act; e.actT = 0; e.actDur = dur }
export function initNameless(e) {
  e.phase = 1; e.gap = 0.6; e.last = null; e.q = ['lunge', 'flurry', 'seize', 'banner']; e.next = null; e.chase = 0
  e.held = null; e.heldHp = 0; e.step = 0; e.hops = 0; e.rush = 0; e.blank = false; e.blankT = 0; e.writeT = 0; e.sinceSeize = 0; e.sinceBlank = 0; e.w = null; e.age = 0; e.rage = 0
}
const usable = (e, m) => (m === 'seize' ? !e.held : m === 'held' ? !!e.held : m === 'blank' ? !e.blank : true)
function pick(g, e) {
  while (e.q.length) { const m = e.q.shift(); if (usable(e, m)) return m }
  const d = dist(e, g.player), W = { lunge: 3, flurry: d < 6 ? 3 : 1, seize: e.sinceSeize > 5 ? 8 : 0, held: 6, banner: 2, blank: e.phase > 1 && e.sinceBlank > 16 ? 3 : 0 }
  let s = 0; for (const k in W) { if ((k === e.last && k !== 'held') || !usable(e, k)) W[k] = 0; s += W[k] }
  let r = rnd(g) * s; for (const k in W) { r -= W[k]; if (r < 0) return k } return 'lunge'
}
/** 他會抓你的走向：預判你再走 LEAD 秒的位置 */
const ahead = (p, k = LEAD) => (p.roll || p.dash ? p : { x: p.x + p.vx * k, z: p.z + p.vz * k })
const line = (g, o, dur, M) => addWarn(g, { shape: 'line', x: o.x, z: o.z, a: o.a, len: M.len, w: M.w, dur, owner: o.id })
const blankOff = (g, e) => { if (!e.blank) return; e.blank = false; e.blankT = 0; e.sinceBlank = 0; emit(g, 'blank', e.x, e.z, { on: false }) }

export function stepNameless(g, e) {
  if (e.act === 'kneel') return
  const p = g.player, K = KINDS.nameless, tempo = TEMPO[e.phase - 1], ph = e.hp <= e.hpMax / 3 ? 3 : e.hp <= (e.hpMax * 2) / 3 ? 2 : 1
  if (ph > e.phase) {
    e.phase = ph; emit(g, 'bossPhase', e.x, e.z, { n: ph }); e.q = ph === 2 ? ['blank', 'seize', 'banner'] : ['banner', 'seize', 'blank']
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; spawn(g, 'crawler', e.x + Math.sin(a) * 3.5, e.z + Math.cos(a) * 3.5) }
  }
  if (e.held && e.hp <= e.heldHp - e.hpMax * MOVES.held.need) takeBack(g, e)
  if (e.stun > 0) {
    e.stun = Math.max(0, e.stun - STEP); if (e.act !== 'stun') setAct(e, 'stun', e.stun); e.rush = 0; e.next = null; blankOff(g, e); g.shades = []
    if (e.stun <= 0) { setAct(e, 'walk', 0); e.move = null; e.gap = 0.3 } return
  }
  if (g.phase === 'boss') { e.age += STEP; e.rage = clamp((e.age - RAGE[0]) / RAGE[1], 0, 12) }
  e.sinceSeize += STEP; e.sinceBlank += STEP
  if (e.act === 'spawn') { if (e.actT >= e.actDur && g.phase === 'boss') setAct(e, 'walk', 0); return }
  if (e.blank && (e.blankT -= STEP) <= 0 && e.act !== 'windup' && e.act !== 'attack') blankOff(g, e)
  if (e.act === 'walk' || e.act === 'idle') {
    const T = e.blank ? behind(g, p) : p, d = dist(e, T), v = e.blank ? 11 : e.next === 'flurry' ? 7.5 : K.speed * pace(g)
    e.a = turn(e.a, angTo(e, e.blank && d < 1 ? p : T), K.turn * STEP)
    if (d > (e.blank ? 0.4 : 2.6)) { const q = angTo(e, T); e.x += Math.sin(q) * v * STEP; e.z += Math.cos(q) * v * STEP; if (e.act !== 'walk') setAct(e, 'walk', 0) } else if (e.act !== 'idle') setAct(e, 'idle', 0)
    if (g.phase !== 'boss') return
    if (e.blank) { e.gap -= STEP; if (e.gap <= 0 && (d < 1 || e.gap < -0.8)) { e.move = 'blank'; aimLunge(g, e, MOVES.blank.lunge) } return }
    if (e.next) { e.chase -= STEP; if (d < 3.2 || e.chase <= 0) { const m = e.next; e.next = null; begin(g, e, m, tempo) } return }
    e.gap -= STEP; if (e.gap > 0) return
    const m = pick(g, e); e.last = m; if (m === 'flurry' && dist(e, p) > 3.2) { e.next = m; e.chase = 1.4; return } begin(g, e, m, tempo); return
  }
  if (e.act === 'windup') { // 出手前 LOCK 秒才鎖死方向：太早躲會被跟上，看準再閃
    if (e.w && e.actT < e.actDur - LOCK) { e.a = turn(e.a, angTo(e, ahead(p, 0.2)), (e.move === 'seize' ? 3 : 2.4) * STEP); e.w.a = e.a; if (e.move === 'seize' && dist(e, p) > 3) { const k = 5 * STEP; e.x += Math.sin(e.a) * k; e.z += Math.cos(e.a) * k; e.w.x = e.x; e.w.z = e.z } }
    if (e.move === 'held' && e.held === 'stele') { e.a = turn(e.a, angTo(e, p), 3 * STEP); aimFoeStele(g, e, ahead(p, 0.2), LOCK) }
    if (e.actT >= e.actDur) land(g, e, tempo); return
  }
  if (e.act === 'attack') {
    if (e.rush) { const k = (MOVES.lunge.len / RUSH) * STEP; e.x += Math.sin(e.a) * k; e.z += Math.cos(e.a) * k; for (const s of g.shades) if (s.act === 'attack') { s.x += Math.sin(s.a) * k; s.z += Math.cos(s.a) * k; confine(g, s, 0.6) } }
    if (e.move === 'held' && e.held === 'toll') while (e.ringN < 3 && e.actT >= e.ringN * 0.62 * tempo) ring(g, e)
    if (e.writeT > 0) write(g, e)
    if (e.actT < e.actDur) return
    after(g, e, tempo); return
  }
  if (e.actT >= e.actDur) { setAct(e, 'walk', 0); e.move = null; e.gap = e.blank ? 0.25 : GAP[e.phase - 1] * (1 - 0.8 * Math.min(1, e.rage)) }
}
/** 主角背後五公尺（出界就貼著牆） */
function behind(g, p) { const a = hyp(p.tx - p.x, p.tz - p.z) > 0.05 ? angTo(p, { x: p.tx, z: p.tz }) : p.a, A = g.arena; return { x: clamp(p.x - Math.sin(a) * 5, -A.hw + 1.2, A.hw - 1.2), z: clamp(p.z - Math.cos(a) * 5, -A.hh + 1.2, A.hh - 1.2) } }
function aimLunge(g, e, dur) {
  dur *= 1 - Math.min(0.4, 0.1 * Math.max(0, e.rage - 2)) // 第 125 秒起連預警都變短
  setAct(e, 'windup', dur); e.a = angTo(e, ahead(g.player)); e.w = line(g, e, dur, MOVES.lunge)
  for (const s of g.shades) { s.act = 'windup'; s.actT = 0; s.actDur = dur; s.a = angTo(s, ahead(g.player, 0.15)); line(g, s, dur, MOVES.lunge) }
}
function aimCut(g, e) {
  const M = MOVES.flurry, dur = M.windup + (e.step === 2 ? M.pause : 0); setAct(e, 'windup', dur); e.a = angTo(e, ahead(g.player, 0.2))
  e.w = addWarn(g, { shape: 'cone', x: e.x, z: e.z, a: e.a, r: M.r, arc: M.arc, dur, owner: e.id })
}
function begin(g, e, m, tempo) {
  const M = MOVES[m], p = g.player; e.move = m; e.a = angTo(e, p); e.hops = 0; e.step = 0; e.w = null
  emit(g, 'bossMove', e.x, e.z, { move: m }); emit(g, 'warn', e.x, e.z, { move: m, id: e.id })
  if (m === 'lunge') aimLunge(g, e, M.windup)
  else if (m === 'flurry') aimCut(g, e)
  else {
    setAct(e, 'windup', m === 'seize' ? M.windup : Math.max(0.6, M.windup * tempo))
    if (m === 'seize') { e.sinceSeize = 0; e.w = addWarn(g, { shape: 'cone', x: e.x, z: e.z, a: e.a, r: M.r, arc: M.arc, dur: e.actDur, owner: e.id }) }
    if (m === 'held') { emit(g, 'held', e.x, e.z, { id: e.held }); if (e.held === 'stele') foeStele(g, e, e.actDur, e.a) }
  }
}
/** 他的刀與手碰到亡僕，亡僕的名就斷了 */
const sever = (g, w) => { for (const t of g.thralls) if (inWarn(w, t.x, t.z, 0.3)) t.hp = 0 }
function land(g, e, tempo) {
  const m = e.move, M = MOVES[m], p = g.player, hard = 1 + e.rage
  if (m === 'lunge' || m === 'blank' && e.blank || m === 'banner' && e.step) { // 衝過去
    const L = g.warns.filter((w) => !w.gone && (w.owner === e.id || g.shades.some((s) => s.id === w.owner)))
    for (const w of L) { sever(g, w); strike(g, w, w.owner === e.id ? MOVES.lunge.dmg * hard : MOVES.banner.dmg * hard, m); w.gone = true }
    setAct(e, 'attack', RUSH); e.rush = 1; e.hops++; for (const s of g.shades) { s.act = 'attack'; s.actT = 0; s.actDur = RUSH } emit(g, 'land', e.x, e.z, { move: 'lunge', r: 1 }); return
  }
  setAct(e, 'attack', 0.18)
  if (m === 'flurry') { sever(g, e.w); strike(g, e.w, M.hits[e.step] * hard, m); e.w.gone = true; emit(g, 'land', e.x, e.z, { move: m, r: M.r, n: e.step }) }
  else if (m === 'seize') {
    const w = e.w, S = ['name', 'name2'].filter((k) => p.cd[k].id && p.robbed?.slot !== k), hit = inWarn(w, p.x, p.z, 0.3)
    sever(g, w)
    w.gone = true; setAct(e, 'attack', 0.3); emit(g, 'land', e.x, e.z, { move: m, r: M.r })
    if (hit && hurtPlayer(g, (S.length ? M.dmg : M.empty) * hard, 'seize', e.x, e.z) && S.length && p.hp > 0) rob(g, e, S[Math.floor(rnd(g) * S.length)])
  } else if (m === 'held') {
    if (e.held === 'toll') { e.ringN = 0; ring(g, e); e.actDur = 0.62 * 2 * tempo + 0.25 }
    else if (e.held === 'edict') { e.writeT = e.actDur = M.write; e.wx = null; e.wn = 0; e.spin = rnd(g) < 0.5 ? 1 : -1 }
    else if (e.held === 'stele') foeSlam(g, e, hard)
    else for (let i = 0; i < M.blades; i++) { const q = e.a + (i - M.blades / 2) * M.fan; /* 有一片正對著你 */ g.shots.push({ id: id(g), x: e.x + Math.sin(q) * 0.9, z: e.z + Math.cos(q) * 0.9, px: e.x, pz: e.z, y: 1.1, vx: Math.sin(q) * M.v, vz: Math.cos(q) * M.v, t: 0, dmg: M.dmg * hard, by: 'held', blade: true }) }
  } else if (m === 'banner') { e.step = 1; split(g, e) }
  else if (m === 'blank') { e.blank = true; e.blankT = M.dur; emit(g, 'blank', e.x, e.z, { on: true }) }
}
function rob(g, e, slot) {
  const p = g.player, c = p.cd[slot], q = c.id
  if (p.write?.slot === slot) p.write.end = true; if (p.blade?.slot === slot) dropBlades(g); if (q === 'stele') dropStele(g, slot)
  c.again = 0; p.buf[slot] = 0; p.robbed = { slot, id: q }; e.held = q; e.heldHp = e.hp; e.q.unshift('held'); emit(g, 'seized', p.x, p.z, { id: q })
}
/** 兩個假身：跟他一起把你圍成三角 */
function split(g, e) {
  const p = g.player, A = g.arena, a = angTo(p, e), d = clamp(dist(p, e), 5, 7)
  g.shades = [2.094, -2.094].map((k) => { const o = { id: id(g), x: p.x + Math.sin(a + k) * d, z: p.z + Math.cos(a + k) * d, a: 0, t: 0, dur: 6, act: 'idle', actT: 0, actDur: 0, hp: 1, r: 0.9, prop: true, shade: true }; o.x = clamp(o.x, -A.hw + 1, A.hw - 1); o.z = clamp(o.z, -A.hh + 1, A.hh - 1); return o })
  emit(g, 'shades', e.x, e.z)
}
function after(g, e, tempo) {
  const m = e.move; e.rush = 0; e.writeT = 0
  if (m === 'flurry' && e.step < 2) { const d = dist(e, g.player); e.step++; if (d > 1.6) { const a = angTo(e, g.player), k = Math.min(MOVES.flurry.stride, d - 1.6); e.x += Math.sin(a) * k; e.z += Math.cos(a) * k } aimCut(g, e); return }
  if (m === 'lunge' && e.hops < e.phase + Math.min(3, Math.floor(e.rage))) { aimLunge(g, e, MOVES.lunge.windup); return }
  if (m === 'banner') { if (!e.hops || (e.hops < (e.phase > 1 ? 2 : 1) && g.shades.length)) { aimLunge(g, e, MOVES.banner.lunge); return } g.shades = [] }
  if ((m === 'lunge' || m === 'flurry' || m === 'banner') && !e.held && e.sinceSeize > 3.5 && !e.q.length) { e.last = 'seize'; begin(g, e, 'seize', tempo); return } // 連招接奪：留一次翻滾給它
  setAct(e, 'recover', e.blank ? 0.35 : KINDS.nameless.recover * tempo * (m === 'seize' && !e.held ? 1.6 : 1)) // 沒抓到人，露出破綻
}
function ring(g, e) {
  e.ringN++; emit(g, 'toll', e.x, e.z, { n: e.ringN, hostile: true })
  g.rings.push({ id: id(g), x: e.x, z: e.z, r: 1.2, rMax: 15, w: 0.7, v: 7.5 + e.phase * 0.5, hostile: true, dmg: MOVES.held.ring * (1 + e.rage), by: 'held', hit: new Set() })
}
/** 用落款：繞著你越跑越近，跑過的路依序炸開，別留在圈裡 */
function write(g, e) {
  const M = MOVES.held, p = g.player; e.writeT -= STEP; if (e.writeT <= 0) return
  const a = angTo(p, e) + e.spin * 0.7, R = 0.6 + (3 * e.writeT) / M.write, x = p.x + Math.sin(a) * R, z = p.z + Math.cos(a) * R, q = angTo(e, { x, z }); e.a = q; e.x += Math.sin(q) * 9 * STEP; e.z += Math.cos(q) * 9 * STEP; confine(g, e, e.r)
  if (e.wx != null && hyp(e.x - e.wx, e.z - e.wz) < M.step) return
  e.wx = e.x; e.wz = e.z; e.wn++; addWarn(g, { shape: 'circle', x: e.x, z: e.z, r: M.r, dur: M.fuse, glyph: true, n: e.wn, boom: { dmg: M.glyph * (1 + e.rage), by: 'held', move: 'held' } }); emit(g, 'glyph', e.x, e.z, { n: e.wn, hostile: true })
}
/** 倒下：名字還給你，假身與黑暗一起散 */
export function clearNameless(g) { const b = g.boss; if (b.held) takeBack(g, b, 0); blankOff(g, b); g.shades = []; b.writeT = 0; b.rush = 0; b.next = null }
