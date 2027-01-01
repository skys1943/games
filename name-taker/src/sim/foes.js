// 小怪、魂彈、預警、音波
import { KINDS, RULES, STEP, ELITE_HP } from './data.js'
import { isBoss, hyp, dist, clamp, angTo, wrap, turn, emit, id, rnd, confine, damage, inWarn, addWarn, hurtPlayer, alive, multi, segDist, inPit, fall, steer } from './core.js'
import { LAMP } from './rooms.js'
import { stepBoss } from './boss.js'
import { stepToll } from './player.js'
import { stepScribe } from './scribe.js'
import { bindTwo } from './tomb2.js'
import { init3, step3 } from './tomb3.js'
import { stepNameless } from './nameless.js'
import { COUNTER } from './gear3.js'
import { stopShot, stepAround, rubbleSlow } from './stele.js'
import { bounce, burst } from './oath.js'
import { burstBones, crush, pace } from './omen.js'

export function spawn(g, kind, x, z, o = {}) {
  const K = KINDS[kind], hp = o.elite ? ELITE_HP[kind] : o.hp ?? K.hp
  const e = { id: id(g), kind, x, z, px: x, pz: z, y: 0, sigil: 0, a: angTo({ x, z }, g.player), hp, hpMax: hp, r: K.r * (o.elite ? 1.4 : 1), act: 'spawn', actT: 0, actDur: o.dur ?? 0.55,
    move: null, stun: 0, burn: 0, frozen: 0, flash: 0, shieldUp: kind === 'shield', elite: !!o.elite, name: o.name || null, scale: isBoss({ kind }) ? K.scale || 2.6 : o.elite ? 1.45 : o.child ? 0.8 : 1, child: !!o.child, link: 0,
    kx: 0, kz: 0, cool: 0.3 + rnd(g) * 0.8, side: rnd(g) < 0.5 ? -1 : 1, sp: 0.9 + rnd(g) * 0.2, blockT: 0, bt: 0, dead: false, fall: false, downT: 0, n: 0, w: null, leap: null, aim: null, winT: 0,
    phase: 0, dome: 0, gap: 0, last: null, since: 0, q: null, ringN: 0 }
  if (K.t3) init3(e); if (o.veiled) e.veiled = true; if (o.hunter) e.hunter = true // hunter：墓誌的蒙面追兵
  confine(g, e, e.r); e.px = e.x; e.pz = e.z; g.enemies.push(e); emit(g, 'spawn', e.x, e.z, { id: e.id, kind }); return e
}
const FAR = { caster: 1, binder: 1 } // 站遠的
export const lampOf = (g) => (g.arena.props || []).find((p) => p.kind === 'lamp' && !p.dead) || null
/** 引開：假人優先，再來是 6 公尺內的亡僕；守燈時離主角遠的都往燈走 */
export function targetOf(g, e, R = 6) {
  let best = null, bd = 8
  for (const t of g.decoys) { const d = dist(t, e); if (d < bd) { bd = d; best = t } }
  if (best) return best
  bd = R
  for (const t of g.thralls) if (!t.dead && t.form !== 'hound') { const d = dist(t, e); if (d < bd) { bd = d; best = t } }
  if (best) return best
  if (!FAR[e.kind] && !e.hunter && dist(e, g.player) > 3.2) { const L = lampOf(g); if (L) return L }
  return g.player
}
/** 敵人打到燈 */
export function hurtLamp(g, dmg) {
  const L = lampOf(g); if (!L || g.phase !== 'wave') return
  L.hp = Math.max(0, L.hp - Math.round(dmg)); L.t = 0; emit(g, 'lampHit', L.x, L.z, { hp: L.hp })
  if (L.hp <= 0) { L.dead = true; g.room.dark = true; emit(g, 'lampOut', L.x, L.z) }
}
/** 敵人一擊：打在形狀內的主角、亡僕與燈 */
export function strike(g, w, dmg, by) {
  const p = g.player, L = lampOf(g)
  for (const t of g.thralls) if (!t.dead && inWarn(w, t.x, t.z, 0.35)) t.hp -= dmg * THRALL_HURT
  if (L && inWarn(w, L.x, L.z, L.r)) hurtLamp(g, dmg)
  return inWarn(w, p.x, p.z, 0.3) && hurtPlayer(g, dmg, by, w.x, w.z)
}
const THRALL_HURT = 2.1 // 敵人打亡僕的倍率
const setAct = (e, act, dur) => { e.act = act; e.actT = 0; e.actDur = dur }

const X = new Float64Array(512), Z = new Float64Array(512) // 暫存，每步重填
export function stepEnemies(g) {
  let melee = 0, ranged = 0
  for (const e of g.enemies) if (e.act === 'windup' || e.act === 'attack') { if (FAR[e.kind]) ranged++; else if (!isBoss(e)) melee++ }
  const live = g.enemies, meleeMax = RULES.melee + Math.floor(live.length / 12)
  const nl = live.length
  for (let i = 0; i < nl; i++) { X[i] = live[i].x; Z[i] = live[i].z }
  for (const e of live) {
    if (e.dead) continue
    e.flash = Math.max(0, e.flash - STEP * 7); e.blockT -= STEP; e.actT += STEP; e.cool -= STEP
    if (e.burn > 0) { e.burn = Math.max(0, e.burn - STEP); e.bt -= STEP; if (e.bt <= 0) { e.bt = 0.5; damage(g, e, 3, { source: 'burn' }); if (e.dead) continue } }
    e.x += e.kx * STEP; e.z += e.kz * STEP; e.kx *= 0.88; e.kz *= 0.88
    if (isBoss(e)) { if (e.kind === 'nameless') stepNameless(g, e); else if (e.kind === 'scribe') stepScribe(g, e); else stepBoss(g, e); confine(g, e, e.r); if (g.steles.length) stepAround(g, e); continue }
    const K = KINDS[e.kind]
    if (!e.elite && inPit(g, e.x, e.z, hyp(e.kx, e.kz) > 0.5 ? 0.08 - e.r : 0) && !(e.leap && e.act === 'attack')) { fall(g, e); continue } // 自己走不會進谷；在谷上就是被打下去的
    if (e.downT > 0) { e.downT -= STEP; if (e.downT <= 0) e.shieldUp = true }
    if (e.stun > 0) { e.y = 0; e.stun = Math.max(0, e.stun - STEP); if (e.act !== 'stun') setAct(e, 'stun', e.stun); if (e.stun <= 0) { setAct(e, 'walk', 0); e.cool = 0.4 } confine(g, e, e.r); continue }
    if ((e.frozen > 0 || e.nail > 0) && e.act !== 'spawn') { e.y = 0; confine(g, e, e.r); continue } // 凍住（gear.js）或被釘住（gear2.js）：不動也不出手
    const T = targetOf(g, e), d = dist(e, T), want = angTo(e, T), way = steer(g, e, T, e.r), round = way !== T
    if (K.t3) step3(g, e, K, T, melee < meleeMax)
    else if (e.act === 'spawn' || e.act === 'hurt' || e.act === 'recover') { if (e.act !== 'spawn') e.a = turn(e.a, want, K.turn * 0.5 * STEP); if (e.actT >= e.actDur) setAct(e, 'walk', 0) }
    else if (e.act === 'windup') windup(g, e, K, T)
    else if (e.act === 'attack') attack(g, e, K)
    else {
      e.a = turn(e.a, want, K.turn * STEP)
      let vx = 0, vz = 0; const calm = g.phase === 'dead'
      const reach = K.range * (e.elite && e.kind !== 'ghoul' && !FAR[e.kind] ? 1.25 : 1)
      if (FAR[e.kind]) {
        if (e.kind === 'binder') bindTwo(g, e)
        const k = d < 6 ? -1 : d > 9.5 ? 1 : 0
        // 有谷的房間，追過來時不橫移，免得勾在橋角
        const to = k > 0 && round ? angTo(e, way) : want
        const s = to !== want || (k > 0 && g.arena.bridges.length) ? 0 : e.side * 0.5; vx = Math.sin(to) * k + Math.cos(want) * s; vz = Math.cos(to) * k - Math.sin(want) * s
        for (const r of g.rains) if (!r.hostile) { const q = dist(e, r); if (q < r.r + 1) { vx += ((e.x - r.x) / (q || 1)) * 2; vz += ((e.z - r.z) / (q || 1)) * 2 } }
        if (Math.abs(e.x) > g.arena.hw - 1.5 || Math.abs(e.z) > g.arena.hh - 1.5) { if (rnd(g) < 0.02) e.side *= -1 }
        if (!calm && e.cool <= 0 && d < reach + 3 && ranged < RULES.ranged) { ranged++; begin(g, e, K, T); continue }
      } else {
        const near = e.kind === 'ghoul' ? 3.2 : reach * 0.8
        if (round) { const to = angTo(e, way); vx = Math.sin(to); vz = Math.cos(to) }
        else if (d > near) { vx = Math.sin(want); vz = Math.cos(want) }
        if (!round && e.kind === 'ghoul' && d < 6.5 && d > 2) { vx = vx * 0.45 + Math.cos(want) * e.side * 0.75; vz = vz * 0.45 - Math.sin(want) * e.side * 0.75 }
        if (!calm && e.cool <= 0 && d < reach + (T.hpMax ? 0 : 0.2) && Math.abs(wrap(want - e.a)) < 0.5 && melee < meleeMax) { melee++; begin(g, e, K, T); continue }
      }
      const l = hyp(vx, vz); if (l > 0.01) { const s = ((g.rubble.length ? rubbleSlow(g, e) : 1) * K.speed * e.sp * Math.max(pace(g), g.phase === 'finale' ? 1.15 : g.room.dark ? LAMP.dark : 1)) / Math.max(1, l); e.x += vx * s * STEP; e.z += vz * s * STEP }
      const w = l > 0.1 ? 'walk' : 'idle'; if (e.act !== w) setAct(e, w, 0)
    }
    if (e.dead) continue
    const ex = e.x, ez = e.z, er = e.r
    for (let i = 0; i < nl; i++) {
      const dx = ex - X[i], dz = ez - Z[i]; if (dx > 2.2 || dx < -2.2 || dz > 2.2 || dz < -2.2) continue
      const o = live[i]; if (o === e || o.dead) continue
      const m = (er + o.r) * 0.95
      if (dx < m && dx > -m && dz < m && dz > -m) { const q = hyp(dx, dz); if (q < m) { const k = (m - q) * (isBoss(o) ? 0.5 : 0.18) / (q || 1); e.x += (q ? dx : 0.1) * k; e.z += (q ? dz : 0.07) * k } }
    }
    confine(g, e, e.r); if (g.steles.length) stepAround(g, e)
  }
  if (g.enemies.some((e) => e.dead)) g.enemies = g.enemies.filter((e) => !e.dead)
}

function begin(g, e, K, T) {
  e.y = 0; const big = e.elite ? 1.35 : 1
  let dur = K.windup, mv = 'bite'
  e.aim = { x: T.x, z: T.z }
  if (K.bite) { e.a = angTo(e, T) }
  else if (e.kind === 'binder') { mv = 'hookline'; e.a = angTo(e, T); e.w = addWarn(g, { shape: 'line', x: e.x, z: e.z, a: e.a, len: 9 * big, w: big, dur, owner: e.id }) }
  else if (e.kind === 'ghoul') { mv = 'leap'; e.a = angTo(e, T); if (e.elite) dur = K.elite; e.w = addWarn(g, { shape: 'line', x: e.x, z: e.z, a: e.a, len: 5.6 * big, w: 1.1 * big, dur, owner: e.id }) }
  else if (e.kind === 'shield') { mv = 'smash'; e.w = addWarn(g, { shape: 'circle', x: e.x + Math.sin(e.a) * 1.5 * big, z: e.z + Math.cos(e.a) * 1.5 * big, r: 2 * big, dur, owner: e.id }) }
  else {
    e.n = (e.n || 0) + 1; mv = (e.n + e.id) % 2 ? 'orbs' : 'curse'
    if (mv === 'curse') {
      const p = T.decoy ? T : g.player, N = e.elite ? 3 : 1; dur = K.curse
      for (let i = 0; i < N; i++) { const a = rnd(g) * 6.28, q = i ? 3.2 : 0; addWarn(g, { shape: 'circle', x: p.x + Math.sin(a) * q, z: p.z + Math.cos(a) * q, r: 2, dur, boom: { dmg: 15, by: 'caster', move: 'curse' }, owner: e.id }) }
    }
  }
  e.move = mv; setAct(e, 'windup', dur); emit(g, 'warn', e.x, e.z, { move: mv, id: e.id })
}
function windup(g, e, K, T) {
  // 前半段會跟著你轉，後半段鎖死方向，看得到也躲得掉
  if ((e.kind === 'ghoul' || K.bite || e.kind === 'binder') && e.actT < e.actDur * 0.5) {
    const lead = e.kind === 'ghoul' ? 0.3 : 0.15
    e.a = turn(e.a, angTo(e, { x: T.x + (T.vx || 0) * lead, z: T.z + (T.vz || 0) * lead }), 5 * STEP); if (e.w) e.w.a = e.a
  }
  if (e.kind === 'caster') e.a = turn(e.a, angTo(e, T.decoy ? T : g.player), K.turn * STEP)
  if (e.actT < e.actDur) return
  const dmg = K.dmg * (e.elite ? 1.25 : 1)
  if (e.kind === 'binder') {
    const w = e.w, p = g.player; w.gone = true; emit(g, 'land', e.x, e.z, { move: 'hookline', r: 0.6 })
    if (strike(g, w, dmg, 'binder')) { const q = angTo(p, e), v = Math.min(3, dist(p, e) - 1.2) * 8.4; p.kx = Math.sin(q) * v; p.kz = Math.cos(q) * v } // 拉近三公尺
    setAct(e, 'attack', 0.3)
  }
  else if (K.bite) { e.leap = { len: 2.2, hit: false }; setAct(e, 'attack', 0.22) }
  else if (e.kind === 'ghoul') { if (e.w) e.w.gone = true; e.leap = { x: e.x, z: e.z, len: 5.6 * (e.elite ? 1.35 : 1), hit: false }; setAct(e, 'attack', 0.32) }
  else if (e.kind === 'shield') { const w = e.w; strike(g, w, dmg, 'shield'); w.gone = true; emit(g, 'land', w.x, w.z, { move: 'smash', r: w.r }); setAct(e, 'attack', 0.25) }
  else {
    if (e.move === 'orbs') {
      const n = e.elite ? 5 : 3, a = angTo(e, T.decoy ? T : g.player), V = COUNTER.on ? COUNTER.orbV : K.orbV, hurt = COUNTER.on ? COUNTER.orb * (e.elite ? 1.25 : 1) : dmg
      for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * 0.26; g.shots.push({ id: id(g), x: e.x + Math.sin(q) * 0.6, z: e.z + Math.cos(q) * 0.6, px: e.x, pz: e.z, y: 1.1, vx: Math.sin(q) * V, vz: Math.cos(q) * V, t: 0, dmg: hurt }) }
      emit(g, 'shoot', e.x, e.z, { id: e.id })
    }
    setAct(e, 'attack', 0.25)
  }
}
function attack(g, e, K) {
  if (e.leap) {
    const L = e.leap, k = clamp(e.actT / e.actDur, 0, 1), ox = e.x, oz = e.z
    e.x += (Math.sin(e.a) * L.len * STEP) / e.actDur; e.z += (Math.cos(e.a) * L.len * STEP) / e.actDur; e.y = Math.sin(k * Math.PI) * (e.kind === 'ghoul' ? 0.8 : 0.25)
    const p = g.player
    if (!L.hit && segDist(p.x, p.z, ox, oz, e.x, e.z) < (e.kind === 'ghoul' ? 0.9 : 0.75) * (e.elite ? 1.3 : 1) && hurtPlayer(g, K.dmg * (e.elite ? 1.25 : 1), e.kind, ox, oz)) L.hit = true
    const lamp = lampOf(g); if (lamp && !L.lamp && segDist(lamp.x, lamp.z, ox, oz, e.x, e.z) < lamp.r + e.r + 0.25) { L.lamp = true; hurtLamp(g, K.dmg) }
    for (const t of g.thralls) if (!t.dead && !(t.lh === e.id && t.lt > g.t - 0.5) && dist(t, e) < 0.9) { t.lh = e.id; t.lt = g.t; t.hp -= K.dmg * THRALL_HURT }
  }
  if (e.actT >= e.actDur) {
    if (e.leap) { if (e.kind === 'ghoul') emit(g, 'land', e.x, e.z, { move: 'leap', r: 0.8 }); e.leap = null }
    e.y = 0; e.move = null; setAct(e, 'recover', K.recover); e.cool = K.recover + 0.3 + rnd(g) * (K.bite ? 0.7 : 1.4)
  }
}

export function stepHazards(g) {
  const p = g.player, dt = g.slowT > 0 ? STEP * 0.5 : STEP // 閃骨：敵人的東西也慢一半
  for (const w of g.warns) {
    if (w.gone) continue
    w.t += dt
    if (w.t >= w.dur) { if (w.bones) burstBones(g, w); else if (w.boom) { if (w.crush) crush(g, w); if (w.grave) burst(g, w); else strike(g, w, w.boom.dmg, w.boom.by); if (w.glyph) emit(g, 'glyphBoom', w.x, w.z, { r: w.r, hostile: true, n: w.n }); else emit(g, 'land', w.x, w.z, { move: w.boom.move, r: w.r }); w.gone = true } else if (w.t > w.dur + 0.1) w.gone = true }
  }
  if (g.warns.length) g.warns = g.warns.filter((w) => !w.gone)
  for (const s of g.shots) {
    s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt
    if (s.t <= 6 && (Math.abs(s.x) > g.arena.hw + 0.5 || Math.abs(s.z) > g.arena.hh + 0.5 || g.arena.pillars.some((q) => dist(q, s) < q.r) || g.arena.props.some((q) => q.kind === 'shelf' && !q.dead && dist(q, s) < q.r))) { if (!bounce(g, s)) s.gone = true; continue }
    if (s.t > 6 || (g.steles.length && stopShot(g, s))) { s.gone = true; continue }
    const t = g.thralls.find((o) => !o.dead && o.form !== 'hound' && dist(o, s) < 0.6); if (t) { t.hp -= s.dmg; s.gone = true; continue }
    if (dist(p, s) < 0.6 && hurtPlayer(g, s.dmg, s.by || 'caster', s.x - s.vx, s.z - s.vz)) s.gone = true
  }
  if (g.shots.length) g.shots = g.shots.filter((s) => !s.gone)
  for (const r of g.rings) {
    r.r = Math.min(r.rMax, r.r + r.v * (r.hostile ? dt : STEP))
    if (r.hostile) {
      const d = dist(p, r)
      if (!r.done && Math.abs(d - r.r) < r.w / 2 + 0.15) { if (hurtPlayer(g, r.dmg, r.by || 'rings', r.x, r.z)) r.done = true }
      for (const t of g.thralls) if (!r.hit.has(t.id) && Math.abs(dist(t, r) - r.r) < 0.5) { r.hit.add(t.id); t.hp -= 12 }
    } else for (const e of g.enemies) if (alive(e) && !r.hit.has(e.id) && dist(e, r) <= r.r + e.r) {
      const held = g.freeze; r.hit.add(e.id)
      if (damage(g, e, r.mirror ? 24 : 40, { source: 'toll', sx: r.x, sz: r.z, push: 9, power: 3, mirror: r.mirror }) > 0) r.c++
      if (!isBoss(e)) g.freeze = held // 音波掃到誰都不再另外頓，只在敲下去的那一下頓
    }
    if (r.r >= r.rMax) { r.gone = true; if (!r.hostile) multi(g, r.c, 'toll', r.x, r.z) }
  }
  if (g.rings.length) g.rings = g.rings.filter((r) => !r.gone)
  for (const b of g.bells) { b.t += b.hostile ? dt : STEP; if (!b.hostile) stepToll(g, b) }
  if (g.bells.length) g.bells = g.bells.filter((b) => b.t < b.dur)
}
