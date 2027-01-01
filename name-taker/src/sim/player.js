// 主角五招與裝備；新裝備的場上物件在 gear.js
import { SKILLS, RULES, STEP, COMBOS, RELICS } from './data.js'
import { cast, isSealed, isBoss, LOS, hyp, dist, clamp, angTo, wrap, emit, id, has, combo, freeze, segDist, segCross, inPoly, confine, damage, multi, areaHit, alive, rnd, fighting, steer, hitProps, boltProps } from './core.js'
import { GEAR, initGear, stepGear, rollStart, rollTrail, castBeam, leaveOrb, afterSlash, castWave, rainEnd, boom, giantSlam, castLeash, stepLeap } from './gear.js'
import { castEdict, cutLinks, stepHostileRain, blocked, wet, onInk, nearPick } from './tomb2.js'
import { castSeize, throwBlades, stepMirrorRain } from './tomb3.js'
import { GEAR2, nail, burstNail, tollNodes, keepBell, buryBoth } from './gear2.js'
import { boltShots, wardHits, carve, chorus, initGear3 } from './gear3.js'
import { castStele, pressStele, hasStele, steleNodes } from './stele.js'
import { GEAR4, queueRecoil, dropCoffin, orbit, zapThrall, rolling, boneBlast } from './gear4.js'
import { initBoons, fewer, slashed, rolled } from './boons.js'
import { tornOf, startTorn, stepTornDash, castVolley, castBrand, raiseTorn, raiseAgain, againReady, stepForm, TEAR } from './torn.js'
import { CORE, core, boltOf, soloBurst, soloMore, coreRain, growRain, pow, thrallCap, leadTarget, enrage, splash, streakOf, slashEnd, coreRollStart, coreRolling, rollLen, rollInv, raiseN } from './cores.js'

const slot = (n = null) => ({ t: 0, dur: SKILLS[n || 'toll'].cd, id: n, again: 0 })
export function makePlayer(g, names, relics, boons, start) {
  const S = SKILLS
  g.player = {
    x: 0, z: 3, px: 0, pz: 3, a: Math.PI, vx: 0, vz: 0, hp: RULES.hp, hpMax: RULES.hp, act: 'idle', actT: 0, actDur: 0, inv: 0,
    tx: 0, tz: -2, relics: [], combos: [], names: [...names], kx: 0, kz: 0, hurtT: 0, sealed: null, stolen: null, robbed: null, blade: null, log: [], write: null, core: null, streak: 0, streakT: 0, embers: 0,
    cd: {
      bolt: { n: S.bolt.charges, max: S.bolt.charges, t: 0, dur: S.bolt.cd },
      dash: { t: 0, dur: S.dash.cd, again: 0 }, rain: { t: 0, dur: S.rain.cd }, raise: { t: 0, dur: S.raise.cd, again: 0 },
      name: slot(names[0]), name2: slot(names[1]),
      roll: { n: RULES.rollN, max: RULES.rollN, t: 0, dur: RULES.rollCd },
    },
    buf: { bolt: 0, dash: 0, rain: 0, raise: 0, name: 0, name2: 0, roll: 0, use: 0 }, held: {}, boltGap: 0, dash: null, roll: null, home: null, far: null, back: 0, charge: 0, pall: 0,
    torn: [], whole: [], rust: null, mute: [], volley: null, y: 0, // 菁英的名（torn.js）
  }
  initBoons(g.player, boons, start); initGear(g); initGear3(g)
  for (const r of relics) gainRelic(g, r, true)
}
export function gainRelic(g, r, quiet) {
  const p = g.player
  if (!RELICS[r] || p.relics.includes(r)) return
  p.relics.push(r)
  if (!quiet) emit(g, 'relic', p.x, p.z, { id: r })
  for (const c of Object.values(COMBOS)) if (!p.combos.includes(c.id) && c.parts.every((q) => p.relics.includes(q))) {
    p.combos.push(c.id); if (!quiet && combo(g, c.id)) emit(g, 'combo', p.x, p.z, { id: c.id })
  }
}

const KEYS = ['bolt', 'dash', 'rain', 'raise', 'name', 'name2', 'roll', 'use']
export function readInput(g, cmd) {
  const p = g.player, picking = cmd.name2 && nearPick(g) // F：附近有東西可拿就只當 use
  for (const k of KEYS) {
    if (cmd[k] && !(picking && k === 'name2')) {
      const c = p.cd[k], fresh = !p.held[k]
      if (fresh && c && fighting(g)) {
        const empty = isSealed(p, k) || (k === 'name2' && !c.id) ? isSealed(p, k) : c.max ? c.n <= 0 && !(k === 'bolt' && p.free) && !(c.again > 0) && c.t > RULES.buffer : k === 'name' || k === 'name2' ? !c.id || (c.t > RULES.buffer && !(c.again > 0)) : c.t > RULES.buffer && !((k === 'dash' || k === 'raise') && c.again > 0)
        if (fresh && !(c.id === 'stele' && pressStele(g, k)) && empty) emit(g, 'noCd', p.x, p.z, { skill: k })
      }
      p.buf[k] = RULES.buffer
    }
  }
  for (const k of KEYS) p.held[k] = !!cmd[k]
}
/** 按鍵緩衝倒數；演出中不能動也要倒數，不然會留到演出後才放出來 */
const age = (p) => { for (const k of KEYS) p.buf[k] = p.buf[k] > STEP ? p.buf[k] - STEP : 0 }
export const ageBuffer = (p) => { age(p); p.charge = 0 }
export const setAct = (p, act, dur) => { p.act = act; p.actT = 0; p.actDur = dur }
export const limitAim = (p, range) => {
  const dx = p.tx - p.x, dz = p.tz - p.z, d = hyp(dx, dz), k = d > range ? range / d : 1
  return { x: p.x + dx * k, z: p.z + dz * k }
}

export function stepPlayer(g, cmd) {
  const p = g.player, cd = p.cd
  let mx = +cmd.mx || 0, mz = +cmd.mz || 0; const ml = hyp(mx, mz); if (ml > 1) { mx /= ml; mz /= ml }
  if (Number.isFinite(cmd.tx) && Number.isFinite(cmd.tz)) { p.tx = cmd.tx; p.tz = cmd.tz }
  for (const k of ['dash', 'rain', 'raise', 'name', 'name2']) if (!cd[k].max && !(k === 'rain' && p.core === 'chain')) cd[k].t = Math.max(0, cd[k].t - STEP)
  for (const k of cd.dash.max ? ['bolt', 'roll', 'dash'] : ['bolt', 'roll']) { const c = cd[k]; if (c.n < c.max) { c.t -= STEP; if (c.t <= 0) { c.n++; c.t = c.n < c.max ? c.t + c.dur : 0 } } }
  cd.dash.again = Math.max(0, cd.dash.again - STEP); cd.raise.again = g.thralls.some((t) => !t.dead) ? Math.max(0, cd.raise.again - STEP) : 0
  p.inv = Math.max(0, p.inv - STEP); p.boltGap = Math.max(0, p.boltGap - STEP); p.hurtT = Math.max(0, p.hurtT - STEP); p.spiteT = Math.max(0, p.spiteT - STEP)
  p.actT += STEP

  let landed = false
  if (p.dash) stepDash(g)
  else if (p.roll) {
    const r = p.roll, v = rollLen(g) / RULES.rollDur
    p.vx = r.dx * v; p.vz = r.dz * v; p.x += p.vx * STEP; p.z += p.vz * STEP; rollTrail(g); rolling(g); coreRolling(g, r)
    if (p.actT >= RULES.rollDur - 1e-6) { p.roll = null; setAct(p, 'idle', 0); landed = true }
  } else {
    const busy = p.charge > 0 ? 0.6 : p.volley ? TEAR.volley.walk : p.act === 'rain' || p.act === 'raise' || p.act === 'name' ? 0.45 : p.act === 'bolt' ? 0.85 : 1
    const drag = wet(g, p) ? 0.75 : onInk(g, p) ? 0.7 : 1
    const k = Math.min(1, STEP * 18)
    p.vx += (mx * RULES.speed * busy * drag - p.vx) * k; p.vz += (mz * RULES.speed * busy * drag - p.vz) * k
    if (hyp(p.vx, p.vz) < 0.05) p.vx = p.vz = 0
    p.x += p.vx * STEP; p.z += p.vz * STEP
  }
  p.x += p.kx * STEP; p.z += p.kz * STEP; p.kx *= 0.86; p.kz *= 0.86
  if (p.dash?.kind !== 'pounce') confine(g, p, 0.45); if (landed) rolled(g) // 撲咬在空中，越過柱子

  // 出招（翻滾與斬行可以打斷其他動作）
  if (!p.dash && !p.roll) {
    const b = p.buf
    if (p.sealed) { b[p.sealed.skill] = 0; if (p.sealed.skill === 'bolt') p.charge = 0 }
    if (p.stolen) { b[p.stolen.skill] = 0; if (p.stolen.skill === 'bolt') p.charge = 0 }
    if (p.robbed) b[p.robbed.slot] = 0
    if (b.roll > 0 && cd.roll.n > 0) {
      const l = hyp(mx, mz), a = l > 0.1 ? Math.atan2(mx, mz) : p.a
      cd.roll.n--; if (cd.roll.n === cd.roll.max - 1) cd.roll.t = cd.roll.dur
      p.roll = { dx: Math.sin(a), dz: Math.cos(a) }; p.a = a; p.inv = Math.max(p.inv, rollInv(g)); b.roll = 0
      setAct(p, 'roll', RULES.rollDur); emit(g, 'roll', p.x, p.z); rollStart(g); coreRollStart(g)
    } else if (b.dash > 0 && has(g, 'hilt') && cd.dash.again > 0 && p.home) { b.dash = 0; cd.dash.again = 0; startDash(g, p.home, true) }
    else if (b.dash > 0 && (cd.dash.max ? cd.dash.n > 0 : cd.dash.t <= 0)) { b.dash = 0; if (!cd.dash.max || cd.dash.n-- === cd.dash.max) cd.dash.t = cd.dash.dur; startDash(g, null, false) }
    else if (p.act !== 'name' && p.act !== 'rain' && p.act !== 'raise') {
      if (tryName(g, 'name') || tryName(g, 'name2')) { /* 已出招 */ }
      else if (b.rain > 0 && cd.rain.t <= 0) { b.rain = 0; cd.rain.t = cd.rain.dur; p.embers = 0; castRain(g) }
      else if (b.raise > 0 && againReady(g)) { b.raise = 0; raiseAgain(g) }
      else if (b.raise > 0 && cd.raise.again > 0 && !tornOf(g, 'raise') && cd.raise.again <= GEAR.leash.win - GEAR.leash.wait) { b.raise = 0; castLeash(g, limitAim(p, GEAR.leash.range)) }
      else if (b.raise > 0 && cd.raise.t <= 0) { b.raise = 0; cd.raise.t = cd.raise.dur; castRaise(g) }
      else if (p.charge > 0 || ((has(g, 'beam') || p.core === 'solo') && b.bolt > 0 && (cd.bolt.n >= cd.bolt.max || (p.free && p.core === 'solo')) && p.boltGap <= 0)) chargeBolt(g)
      else if (b.bolt > 0 && (cd.bolt.n > 0 || p.free) && p.boltGap <= 0) { b.bolt = 0; castBolt(g) }
    }
  }
  if (!p.dash && !p.roll) {
    if (p.act !== 'idle' && p.act !== 'run' && p.actT >= p.actDur) setAct(p, 'idle', 0)
    const mv = hyp(p.vx, p.vz) > 0.6
    if (p.act === 'idle' || p.act === 'run' || p.act === 'hurt') {
      if (p.hurtT > 0.2 && p.act !== 'hurt') setAct(p, 'hurt', 0.22)
      else if (p.act !== 'hurt') { const w = mv ? 'run' : 'idle'; if (p.act !== w) setAct(p, w, 0) }
      if (mv) p.a = wrap(p.a + wrap(Math.atan2(p.vx, p.vz) - p.a) * 0.3)
    } else p.a = angTo(p, { x: p.tx, z: p.tz })
  }
  age(p)
}

/** 兩格名：按下時出那個名的招；落款寫到一半再按就提早引爆 */
function tryName(g, k) {
  const p = g.player, c = p.cd[k]
  if (!(p.buf[k] > 0) || !c.id) return false
  if (c.id === 'stele' && hasStele(g, k)) { p.buf[k] = 0; return false } // 碑還站著：這一下由 pressStele 處理
  if (c.again > 0) { p.buf[k] = 0; if (c.id === 'seize') throwBlades(g); else if (p.write) p.write.end = true; return true }
  if (c.t > 0) return false
  p.buf[k] = 0; c.t = c.dur; cast(g, k, { id: c.id })
  if (c.id === 'edict') { setAct(p, 'name', SKILLS.edict.act); castEdict(g, k) } else if (c.id === 'seize') { setAct(p, 'name', SKILLS.seize.act); castSeize(g, k) } else if (c.id === 'stele') { setAct(p, 'name', SKILLS.stele.act); castStele(g, k) } else castToll(g)
  return true
}

// ── 斬行 ──
function startDash(g, home, back) {
  const p = g.player, S = SKILLS.dash, torn = tornOf(g, 'dash'); if (torn) return startTorn(g, torn, home, back)
  let a = Math.hypot(p.tx - p.x, p.tz - p.z) > 0.05 ? angTo(p, { x: p.tx, z: p.tz }) : p.a, len = S.len + streakOf(g) * CORE.chain.len
  if (back) { len = Math.max(0.5, dist(p, home)); if (dist(p, home) > 0.05) a = angTo(p, home) }
  p.dash = { x0: p.x, z0: p.z, dx: Math.sin(a), dz: Math.cos(a), len, t: 0, back, hit: new Set(), n: 0, thr: new Set(), wall: null, up: streakOf(g) }
  p.back = 0; p.a = a; p.inv = Math.max(p.inv, S.act + 0.14); setAct(p, 'dash', S.act)
  cast(g, 'dash'); emit(g, 'dashStart', p.x, p.z)
  if (has(g, 'boots')) { p.dash.wall = { id: id(g), x1: p.x, z1: p.z, x2: p.x, z2: p.z, t: 0, dur: 4, charged: 0 }; g.walls.push(p.dash.wall) }
}
export function slash(g, ax, az, bx, bz, hit, refund, noCrit, dmg, wide = 0) {
  const S = SKILLS.dash; let n = 0, met = false
  if (g.links.length) cutLinks(g, ax, az, bx, bz)
  for (const e of g.enemies) if (alive(e) && !hit.has(e.id) && segDist(e.x, e.z, ax, az, bx, bz) <= S.w + wide + e.r * 0.8) {
    hit.add(e.id); const up = e.shieldUp
    if (damage(g, e, dmg ?? (noCrit ? S.backDmg : S.dmg), { source: 'dash', sx: ax, sz: az, push: 4, power: 2, noCrit }) > 0) n++; else if (!up || e.shieldUp) continue
    met = true; if (has(g, 'sigil')) carve(g, e)
    if (e.dead && refund) { const D = g.player, k = Math.min(S.refund, S.refundMax - (D.back || 0)); if (k > 0) { D.back = (D.back || 0) + k; D.cd.dash.t = Math.max(0, D.cd.dash.t - k) } }
  }
  if (met) slashed(g.player)
  return n
}
function stepDash(g) {
  const p = g.player, d = p.dash, S = SKILLS.dash, ox = p.x, oz = p.z
  if (d.kind) { const end = stepTornDash(g); swapThralls(g, d, ox, oz); if (end) dashEnded(g, d); return }
  d.t = Math.min(S.act, d.t + STEP); if (S.act - d.t < 1e-6) d.t = S.act
  const v = d.len / S.act
  p.vx = d.dx * v; p.vz = d.dz * v
  p.x = d.x0 + d.dx * d.len * (d.t / S.act); p.z = d.z0 + d.dz * d.len * (d.t / S.act)
  p.x = clamp(p.x, -g.arena.hw + 0.45, g.arena.hw - 0.45); p.z = clamp(p.z, -g.arena.hh + 0.45, g.arena.hh - 0.45)
  if (d.wall) { d.wall.x2 = p.x; d.wall.z2 = p.z }
  const dmg = (d.back ? S.backDmg : S.dmg) * (1 + d.up * CORE.chain.dmg) * pow(g, 'chain'), wide = d.up * CORE.chain.w
  d.n += slash(g, ox, oz, p.x, p.z, d.hit, !d.back, d.back, dmg, wide); if (hitProps(g, { x0: ox, z0: oz, x1: p.x, z1: p.z, w: S.w + wide }, 'dash', dmg)) d.thing = true
  swapThralls(g, d, ox, oz); if (d.t >= S.act) dashEnded(g, d)
}
/** 換位：穿過的亡僕跟著斬一次 */
function swapThralls(g, d, ox, oz) {
  const p = g.player, S = SKILLS.dash
  if (combo(g, 'hilt+rod')) for (const t of g.thralls) if (!d.thr.has(t.id) && !t.dead && segDist(t.x, t.z, ox, oz, p.x, p.z) < 1.4) {
    d.thr.add(t.id)
    const x0 = t.x, z0 = t.z; t.x += d.dx * S.len; t.z += d.dz * S.len; confine(g, t, 0.4)
    t.a = Math.atan2(d.dx, d.dz); t.leap = null; t.act = 'attack'; t.actT = 0; t.actDur = 0.3; t.cool = 0.4; t.bit = true
    emit(g, 'dashStart', x0, z0, { thrall: t.id }); d.n += slash(g, x0, z0, t.x, t.z, new Set(), true)
    emit(g, 'dashEnd', t.x, t.z, { x0, z0, back: false, thrall: t.id }); if (t.giant) giantSlam(g, t)
  }
}
/** 斬行（或撕來的兩種）結束：共用的收尾 */
export function dashEnded(g, d) {
  const p = g.player; p.dash = null; p.vx *= 0.15; p.vz *= 0.15; setAct(p, 'idle', 0); confine(g, p, 0.45)
  if (!d.kind) emit(g, 'dashEnd', p.x, p.z, { x0: d.x0, z0: d.z0, back: d.back })
  if (!d.back) { p.home = { x: d.x0, z: d.z0 }; if (has(g, 'hilt')) p.cd.dash.again = 1.2; p.far = { x: p.x, z: p.z } }
  slashEnd(g, d.hit.size > 0 || d.thing, d.back)
  afterSlash(g, { x0: d.x0, z0: d.z0, x1: p.x, z1: p.z, a: Math.atan2(d.dx, d.dz), ...(d.kind ? { kind: d.kind } : null) }, d.hit, d.back, false)
  if (combo(g, 'cloak+boots') && (g.rains.some((r) => !r.small && !r.hostile) || g.waves.length || g.pulses.length)) {
    emit(g, 'fireball', p.x, p.z, { r: 3 }); hitProps(g, { x: p.x, z: p.z, r: 3 }, 'fireball', 45); multi(g, areaHit(g, p.x, p.z, 3, 45, { source: 'fireball', push: 6, power: 3 }), 'fireball', p.x, p.z)
  }
  if (d.back && combo(g, 'boots+hilt')) inferno(g, p.far || { x: d.x0, z: d.z0 }, { x: d.x0, z: d.z0 }, { x: p.x, z: p.z })
  multi(g, d.n, d.kind || 'dash', p.x, p.z)
}
function inferno(g, a, b, c) { // 起點、遠端、回斬出發點圍成的一片，最窄也有 3 公尺
  const ax = c.x - a.x, az = c.z - a.z, l = hyp(ax, az) || 1, nx = -az / l, nz = ax / l
  const s = (b.x - c.x) * nx + (b.z - c.z) * nz, hi = Math.max(1.5, s + 0.8), lo = Math.min(-1.5, s - 0.8)
  const ux = ax / l, uz = az / l
  const P = (q, k, n) => ({ x: q.x + ux * k + nx * n, z: q.z + uz * k + nz * n })
  const pts = [P(a, -0.8, lo), P(c, 0.8, lo), P(c, 0.8, hi), P(a, -0.8, hi)]
  emit(g, 'inferno', (a.x + c.x) / 2, (a.z + c.z) / 2, { pts }); let n = 0
  for (const e of g.enemies) if (alive(e) && inPoly(e.x, e.z, pts)) { if (damage(g, e, 30, { source: 'inferno', push: 2, power: 2 }) > 0) n++; e.burn = 2 }
  hitProps(g, { x0: a.x, z0: a.z, x1: c.x, z1: c.z, w: 1.5 }, 'inferno', 30); multi(g, n, 'inferno', c.x, c.z)
}

// ── 鏈雷 ──
const node = (o, y = 1) => ({ x: o.x, z: o.z, y })
/** 吞雷管、獨雷：按住蓄力。吞雷管沒蓄滿就放開＝普通鏈雷；獨雷蓄多久就多重 */
function chargeBolt(g) {
  const p = g.player, was = p.charge, solo = p.core === 'solo'
  p.buf.bolt = 0
  if (p.held.bolt) { p.charge = Math.min(1, was + STEP / (solo ? CORE.solo.hold : GEAR.beam.hold)); if (p.charge > 0.999) p.charge = 1; setAct(p, 'bolt', SKILLS.bolt.act); return }
  p.charge = 0; if (solo) { castBolt(g, was < CORE.solo.tap ? 0 : was); if (was >= 1 && has(g, 'beam')) castBeam(g, true) } else if (was >= 1) castBeam(g); else castBolt(g)
}
function castBolt(g, power = 0) {
  if (tornOf(g, 'bolt')) return castBrand(g)
  const p = g.player, S = boltOf(g, power), c = p.cd.bolt, lead = core(g, 'lead')
  if (p.free) p.free = 0; else { c.n--; if (c.n === c.max - 1) c.t = c.dur }
  p.boltGap = S.gap; p.a = angTo(p, { x: p.tx, z: p.tz }); setAct(p, 'bolt', S.act)
  cast(g, 'bolt')
  const rod = has(g, 'rod'), fork = has(g, 'fork'), ice = combo(g, 'fork+frost'), aim = { x: p.tx, z: p.tz }
  const cand = [...g.enemies.filter(alive), ...(rod || lead ? g.thralls.filter((t) => !t.dead) : []), ...boltProps(g), ...tollNodes(g), ...steleNodes(g)], thunder = combo(g, 'rod+tongue')
  const pinned = new Set(has(g, 'nail') ? g.enemies.filter((e) => e.nail > 0).map((e) => e.id) : []) // 上一發釘住的：必經、不算次數，還多跳一個
  const start = { x: p.x + Math.sin(p.a) * 0.6, z: p.z + Math.cos(p.a) * 0.6, y: 1.35 }
  let best = null, bs = 1e9
  for (const e of cand) {
    const d = dist(e, p); if (d > S.range || blocked(g, p, e)) continue
    const da = dist(e, aim), off = Math.abs(wrap(angTo(p, e) - p.a))
    const s = da < 2 ? da + (e.prop ? 0.6 : 0) : off < 0.4 ? 4 + d + off * 6 + (e.prop ? 20 : 0) : 1e9
    if (s < bs) { bs = s; best = e }
  }
  if (!best) {
    const end = { ...LOS(g, p.x, p.z, p.x + Math.sin(p.a) * S.range, p.z + Math.cos(p.a) * S.range), y: 1 }
    emit(g, 'bolt', p.x, p.z, { pts: [start, end], source: 'player' }); touchWalls(g, [start, end]); boltShots(g, [start, end]); hitProps(g, { x0: start.x, z0: start.z, x1: end.x, z1: end.z, w: 0.1 }, 'bolt', S.dmg); return
  }
  const seen = new Set(), thr = new Set(), rung = new Set(); let tips = [], mul = lead ? CORE.lead.bolt : 1, met = [], n = 0, last = best, first = true
  const strike = (from, e) => {
    last = { x: e.x, z: e.z }
    if (e.prop) { thr.add(e.id); hitProps(g, { x: e.x, z: e.z, r: 0.1 }, 'bolt', S.dmg); return true }
    if (e.kind) { seen.add(e.id); const r = damage(g, e, S.dmg * mul, { source: 'bolt', sx: from.x, sz: from.z, power: 1.2 }); if (r > 0) n++; if (r >= 0) met.push({ id: e.id, x: e.x, z: e.z }); if (pinned.has(e.id)) burstNail(g, e); if (r >= 0 && first) nail(g, e); first = false; return r >= 0 }
    thr.add(e.id); if (rod && !rung.has(e.id)) zapThrall(g, e, rung); if (lead) enrage(g, e); return true
  }
  const near = (from, k) => {
    const out = cand.filter((e) => alive(e) && !e.gone && (thunder || !e.toll) && !seen.has(e.id) && !thr.has(e.id) && dist(e, from) <= (pinned.has(e.id) ? GEAR2.nail.reach : S.jumpR) + (e.r || 0.4) * 0.5 && !blocked(g, from, e))
    out.sort((a, b) => pinned.has(b.id) - pinned.has(a.id) || dist(a, from) - dist(b, from)); return out.slice(0, k)
  }
  const run = (start, fp, best) => { if (!fork) {
    const pts = [start]; let from = fp, e = best, left = S.jumps
    while (e && left > 0) { pts.push(node(e)); if (!strike(from, e) || (e.toll && !thunder)) break; if (pinned.has(e.id)) left++; else if (e.kind && !e.prop) left--; from = { x: e.x, z: e.z }; e = near(from, 1)[0] }
    emit(g, 'bolt', best.x, best.z, { pts, source: 'player' }); touchWalls(g, pts); boltShots(g, pts)
  } else {
    let front = [{ from: start, fp, e: best, left: core(g, 'solo') ? Math.min(S.jumps, CORE.solo.fork) : S.jumps, up: {} }]
    while (front.length) {
      const next = []
      for (const f of front) {
        if (seen.has(f.e.id) || thr.has(f.e.id)) continue
        const free = f.e.prop || pinned.has(f.e.id) || (ice && f.e.frozen > 0), left = f.left - (free ? 0 : 1) + (pinned.has(f.e.id) ? 1 : 0) // 霜導：凍住的不算跳躍次數
        const pts = [f.from, node(f.e)]; emit(g, 'bolt', f.e.x, f.e.z, { pts, source: 'player' }); touchWalls(g, pts); boltShots(g, pts)
        f.up.kid = true; const me = { x: f.e.x, z: f.e.z, kid: false }; tips.push(me) // 沒有下一段的就是盡頭
        if (!strike(f.fp, f.e) || left <= 0 || (f.e.toll && !thunder)) continue
        const at = node(f.e); for (const e of near(at, 2)) next.push({ from: at, fp: at, e, left, up: me })
      }
      front = next
    }
  } }
  run(start, p, best); soloBurst(g, met, power)
  for (let i = soloMore(g, power); i > 0; i--) { // 獨雷三級：另外兩道
    const e = g.enemies.filter((o) => alive(o) && !seen.has(o.id) && dist(o, p) <= S.range && !blocked(g, p, o)).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (!e) break
    mul = CORE.solo.moreMul; met = []; run(start, p, e); soloBurst(g, met, power, mul)
  }
  if (has(g, 'orb')) leaveOrb(g, last)
  if (n && has(g, 'recoil')) { tips = combo(g, 'fork+recoil') ? tips.filter((q) => !q.kid) : [last]; queueRecoil(g, tips) }
  wardHits(g, n); multi(g, n, 'bolt', best.x, best.z)
}
export function thrallZap(g, t) {
  const R = t.giant ? 3 + t.scale * 0.6 : 2.8; let n = 0
  if (combo(g, 'giant+rod') && t.giant) { t.leap = null; t.act = 'attack'; t.actT = GEAR.giant.hit; t.actDur = GEAR.giant.act; t.bit = true; t.cool = GEAR.giant.cool; giantSlam(g, t) } // 雷屍
  for (const e of g.enemies) if (alive(e) && dist(e, t) <= R + e.r) {
    emit(g, 'bolt', t.x, t.z, { pts: [node(t), node(e)], source: 'rod' })
    if (damage(g, e, 18, { source: 'rod', sx: t.x, sz: t.z, power: 1.4 }) > 0) n++
  }
  hitProps(g, { x: t.x, z: t.z, r: R }, 'rod', 18)
  if (!n) emit(g, 'bolt', t.x, t.z, { pts: [node(t, 0.2), node(t, 2.2)], source: 'rod' })
  multi(g, n, 'rod', t.x, t.z)
  if (combo(g, 'choir+rod')) chorus(g) // 齊誦
  if (combo(g, 'mask+rod')) { // 巨屍補回來時小一號
    const old = { x: t.x, z: t.z, t: t.t, giant: t.giant, scale: t.scale }, form = t.form && { form: t.form, face: t.face, a: t.a, dur: t.dur, march: 0, mirror: t.mirror, bites: new Map(), hp: TEAR[t.form === 'hound' ? 'hounds' : 'phalanx'].hp * SKILLS.raise.hp || 1e9 }; endThrall(g, t)
    if (form) { const o = addThrall(g, old.x, old.z); Object.assign(o, form); o.t = Math.min(old.t, form.dur - 1.5); return }
    addThrall(g, old.x, old.z, old.giant ? Math.max(GEAR.giant.scale, old.scale - GEAR.giant.grow) : 0).t = Math.min(old.t, SKILLS.raise.life - 1.5)
  }
}
export function touchWalls(g, pts) {
  if (!combo(g, 'boots+fork')) return
  for (const w of g.walls) {
    if (w.charged > 0) continue
    for (let i = 1; i < pts.length; i++) if (segCross(pts[i - 1], pts[i], { x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 })) {
      w.charged = 1; let n = 0
      emit(g, 'bolt', (w.x1 + w.x2) / 2, (w.z1 + w.z2) / 2, { pts: [{ x: w.x1, z: w.z1, y: 0.6 }, { x: w.x2, z: w.z2, y: 0.6 }], source: 'wall' })
      for (const e of g.enemies) if (alive(e) && segDist(e.x, e.z, w.x1, w.z1, w.x2, w.z2) <= 1.7 + e.r) if (damage(g, e, 24, { source: 'wallbolt', sx: (w.x1 + w.x2) / 2, sz: (w.z1 + w.z2) / 2 }) > 0) n++
      multi(g, n, 'wall', w.x1, w.z1); break
    }
  }
}

// ── 火雨 ──
function castRain(g) {
  if (tornOf(g, 'rain')) return castVolley(g)
  const p = g.player, S = SKILLS.rain, walk = core(g, 'walk'), f = walk || has(g, 'cloak'), at = f ? p : limitAim(p, S.range)
  setAct(p, 'rain', S.act); cast(g, 'rain')
  const box = has(g, 'coffin')
  if (box) { const w = has(g, 'wave') && !f, a = angTo(p, { x: p.tx, z: p.tz }), k = GEAR4.coffin.ahead; dropCoffin(g, w ? p.x + Math.sin(a) * k : at.x, w ? p.z + Math.cos(a) * k : at.z, f) }
  if (walk) coreRain(g, box ? GEAR4.coffin.less : 0) // 走火：一律跟著自己，傾火壺的浪另外加
  if (has(g, 'wave')) return castWave(g)
  if (walk) return
  addRain(g, at.x, at.z, S.r, (f ? 6 : S.dur) - (box ? GEAR4.coffin.less : 0), f, false)
}
export function addRain(g, x, z, r, dur, follow, small) {
  const o = { id: id(g), x, z, px: x, pz: z, r, t: 0, dur, follow, small, tk: 0, zap: 0 }
  g.rains.push(o); if (g.rains.length > 18) g.rains.splice(Math.max(0, g.rains.findIndex((r) => r.small)), 1)
  emit(g, 'rainStart', x, z, { id: o.id }); return o
}
export function stepFields(g) {
  const p = g.player, S = SKILLS.rain
  for (const r of g.rains) {
    r.t += STEP; if (r.hostile) { stepHostileRain(g, r); continue }
    if (r.mirror) { stepMirrorRain(g, r); continue }
    if (r.follow) { r.x = p.x; r.z = p.z }
    const delay = r.small ? 0 : S.delay
    if (r.t < delay) continue
    const dmg = r.small ? 5 : r.core ? growRain(g, r) : S.dmg, src = r.ember ? 'ember' : 'rain'
    r.tk -= STEP; r.zap -= STEP
    if (r.tk <= 0) {
      r.tk += S.tick
      for (const e of g.enemies) if (alive(e) && dist(e, r) <= r.r + e.r * 0.5) { e.burn = 0.8; damage(g, e, dmg, { source: src, sx: r.x, sz: r.z }) }
      hitProps(g, r, src, dmg)
    }
    if (r.zap <= 0 && combo(g, 'cloak+rod')) {
      const c = g.enemies.filter((e) => alive(e) && dist(e, r) <= r.r + 1); r.zap = 0.5
      if (c.length) { const e = c[Math.floor(rnd(g) * c.length)]; emit(g, 'bolt', e.x, e.z, { pts: [{ x: e.x + 0.4, z: e.z, y: 7 }, node(e, 0.3)], source: 'rain' }); damage(g, e, 20, { source: 'storm', sx: r.x, sz: r.z, power: 1.4 }) }
    }
  }
  if (g.rains.length) { for (const r of g.rains) if (r.t >= r.dur && !r.small && !r.hostile) rainEnd(g, r.x, r.z); g.rains = g.rains.filter((r) => r.t < r.dur) }
  for (const w of g.walls) {
    w.t += STEP; w.charged = Math.max(0, w.charged - STEP); w.tk = (w.tk || 0) - STEP
    if (w.tk <= 0) { w.tk = 0.4; hitProps(g, { x0: w.x1, z0: w.z1, x1: w.x2, z1: w.z2, w: 0.7 }, 'wall', 4); for (const e of g.enemies) if (alive(e) && segDist(e.x, e.z, w.x1, w.z1, w.x2, w.z2) <= 0.7 + e.r) { e.burn = Math.max(e.burn, 0.6); damage(g, e, 2, { source: 'wall', sx: w.x1, sz: w.z1 }) } }
  }
  if (g.walls.length) g.walls = g.walls.filter((w) => w.t < w.dur)
  stepGear(g)
}

// ── 起屍 ──
function castRaise(g) {
  const torn = tornOf(g, 'raise'); if (torn) return raiseTorn(g, torn)
  const p = g.player, S = SKILLS.raise, at = limitAim(p, S.range)
  setAct(p, 'raise', S.act); cast(g, 'raise')
  const near = g.corpses.filter((c) => !isBoss(c) && !c.used && c.t < c.dur - 0.5 && dist(c, at) < 4).sort((a, b) => dist(a, at) - dist(b, at)).slice(0, has(g, 'giant') ? GEAR.giant.corpses : S.max - S.n)
  const less = fewer(p), n = raiseN(g) + near.length
  if (has(g, 'leash')) p.cd.raise.again = GEAR.leash.win
  emit(g, 'raise', at.x, at.z, { n })
  if (has(g, 'giant')) {
    for (const c of near) c.used = true
    addThrall(g, at.x, at.z, GEAR.giant.scale + GEAR.giant.grow * (near.length - less))
    const G = g.thralls.filter((t) => t.giant && !t.dead); if (G.length > GEAR.giant.max) endThrall(g, G[0]); if (!core(g, 'lead')) return
  }
  const some = has(g, 'giant') ? CORE.lead.more : n // 領屍＋縫屍線：巨屍之外，多的兩具照樣爬出來
  for (let i = 0; i < some; i++) {
    const c = has(g, 'giant') ? null : near[i]; if (c) c.used = true
    const a = (i / some) * 6.283 + 0.6
    addThrall(g, c ? c.x : at.x + Math.sin(a) * 1.3, c ? c.z : at.z + Math.cos(a) * 1.3)
  }
  while (g.thralls.filter((t) => !t.dead).length > thrallCap(g)) endThrall(g, g.thralls.find((t) => !t.dead))
}
export function addThrall(g, x, z, big = 0) { // big＞0：巨屍的大小
  const t = { id: id(g), x, z, px: x, pz: z, a: g.player.a, act: 'spawn', actT: 0, actDur: 0.45, t: 0, dur: SKILLS.raise.life, hp: SKILLS.raise.hp * (big ? big * 2.4 : 1), cool: 0, giant: big > 0, scale: big || 1, leap: null }
  confine(g, t, 0.4); t.px = t.x; t.pz = t.z; g.thralls.push(t); return t
}
export function endThrall(g, t) {
  if (t.dead) return
  t.dead = true; emit(g, 'thrallDie', t.x, t.z, { id: t.id })
  if (t.mirror || !has(g, 'mask')) return
  const too = buryBoth(g, t), R = t.form === 'hound' ? [TEAR.hounds.boom, TEAR.hounds.boomDmg] : t.giant ? [2.4 + t.scale * 0.5, 20 + t.scale * 14] : []; boom(g, t.x, t.z, ...R); boneBlast(g, t, R[0] || GEAR.boom.r); if (too) boom(g, too.x, too.z, ...R)
}
export function stepThralls(g) {
  const S = SKILLS.raise, lead = core(g, 'lead'), L = CORE.lead
  for (const t of g.thralls) {
    if (t.dead) continue
    t.t += STEP; t.actT += STEP; t.cool -= STEP
    if (t.hp <= 0 || t.t >= t.dur) { endThrall(g, t); continue }
    if (t.form) { if (t.act !== 'spawn' || t.actT >= t.actDur) stepForm(g, t); continue }
    if (t.leap) { if (t.orbit) t.orbit = false; stepLeap(g, t); continue }
    if (t.act === 'spawn' && t.actT < t.actDur) continue
    if (has(g, 'vigil')) { orbit(g, t); continue } // 守靈圈：繞著主角轉
    if (has(g, 'choir')) { const want = t.act === 'attack' && t.actT < t.actDur ? 'attack' : 'idle'; if (t.act !== want) { t.act = want; t.actT = 0; t.actDur = 0 } confine(g, t, 0.4); continue } // 啞唱班：站在原地，魂彈由 gear3.js 放
    let e = null, bd = 9
    if (lead) { e = leadTarget(g, t); if (e) bd = dist(e, t) - e.r } else for (const o of g.enemies) if (alive(o)) { const d = dist(o, t) - o.r; if (d < bd) { bd = d; e = o } }
    const mad = t.rage > 0 ? 0.5 : 1 // 發狂：咬得快一倍
    if (t.act === 'attack' && t.actT < t.actDur && t.giant) { if (!t.bit && t.actT > GEAR.giant.hit) { t.bit = true; giantSlam(g, t) } continue }
    if (t.act === 'attack' && t.actT < t.actDur) { if (!t.bit && t.actT > 0.2 * mad) { t.bit = true; const o = g.enemies.find((q) => q.id === t.target); if (o && alive(o) && dist(o, t) < o.r + 1.6) { damage(g, o, lead ? L.bite * pow(g, 'lead') : S.dmg, { source: 'thrall', sx: t.x, sz: t.z, mirror: t.mirror }); if (lead) splash(g, t, o) } } continue }
    let want = 'idle'
    if (e) {
      t.a = angTo(t, e)
      if (bd < (t.giant ? 0.6 + t.scale * 0.5 : 1.1)) { if (t.cool <= 0) { t.act = 'attack'; t.actT = 0; t.actDur = t.giant ? GEAR.giant.act : 0.45 * mad; t.cool = (t.giant ? GEAR.giant.cool : 0.75) * mad; t.bit = false; t.target = e.id; continue } }
      else { want = 'walk'; const to = steer(g, t, e, 0.4), v = (t.giant ? 3.8 : lead ? L.v : 4.6) * (mad < 1 ? L.rageV : 1); t.a = angTo(t, to); t.x += Math.sin(t.a) * v * STEP; t.z += Math.cos(t.a) * v * STEP }
    } else if (dist(t, g.player) > 3) { want = 'walk'; t.a = angTo(t, steer(g, t, g.player, 0.4)); t.x += Math.sin(t.a) * 4 * STEP; t.z += Math.cos(t.a) * 4 * STEP }
    for (const o of g.thralls) if (o !== t && !o.dead) { const d = dist(o, t); if (d < 0.8 && d > 1e-4) { t.x += ((t.x - o.x) / d) * 0.02; t.z += ((t.z - o.z) / d) * 0.02 } }
    confine(g, t, 0.4)
    if (t.act !== want) { t.act = want; t.actT = 0; t.actDur = 0 }
  }
  if (g.thralls.length) g.thralls = g.thralls.filter((t) => !t.dead)
  if (g.web.length) g.web = []
  if (combo(g, 'fork+rod') && (g.thralls.length > 1 || g.thralls[0]?.giant)) {
    const T = g.thralls.filter((t) => t.act !== 'spawn'); if (T.length === 1 && T[0].giant) T.push(g.player) // 只有一具巨屍時，網牽在他和你之間
    const m = T.length
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (i === j || (m === 2 && i === 1)) continue; const a = T[i], b = T[j]; if (dist(a, b) < 9) g.web.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z }) }
    g.webT = (g.webT || 0) - STEP
    if (g.webT <= 0) {
      g.webT = 0.35; for (const w of g.web) hitProps(g, { x0: w.x1, z0: w.z1, x1: w.x2, z1: w.z2, w: 0.5 }, 'web', 9)
      for (const e of g.enemies) if (alive(e) && g.web.some((w) => segDist(e.x, e.z, w.x1, w.z1, w.x2, w.z2) < 0.5 + e.r)) damage(g, e, 9, { source: 'web' })
    }
  }
}

// ── 喪鐘 ──
function castToll(g) {
  const p = g.player, S = SKILLS.toll
  setAct(p, 'name', S.act); p.inv = Math.max(p.inv, 0.5)
  emit(g, 'tollDrop', p.x, p.z, { hostile: false })
  const b = { id: id(g), x: p.x, z: p.z, t: 0, dur: S.delay + S.gap * 3 + 0.3, hostile: false, big: true, n: 0 }; g.bells.push(b)
  if (has(g, 'tongue')) keepBell(b)
  if (has(g, 'pall')) p.pall = GEAR2.pall.dur
}
export function stepToll(g, b) {
  const S = SKILLS.toll
  while (b.n < 3 && b.t >= S.delay + S.gap * b.n - 1e-6) {
    b.n++
    emit(g, 'toll', b.x, b.z, { n: b.n, hostile: false }); hitProps(g, { x: b.x, z: b.z, r: S.r[b.n - 1] }, 'toll', S.dmg); freeze(g, 0.05)
    g.rings.push({ id: id(g), x: b.x, z: b.z, r: 0.3, rMax: S.r[b.n - 1], w: 0.8, v: S.r[b.n - 1] / 0.25, hostile: false, hit: new Set(), n: b.n, c: 0, mirror: b.mirror })
  }
}
