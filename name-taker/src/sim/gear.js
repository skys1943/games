// 新裝備的場上物件：雷球、火浪、影子、霜、假人、拖鉤、內爆；以及吞雷管、縫屍線、牽魂索的招式
import { SKILLS, STEP } from './data.js'
import { cast, isBoss, LOS, dist, clamp, angTo, wrap, emit, id, has, combo, freeze, segDist, confine, damage, multi, areaHit, alive, rnd, dropWarns, inPit, shove, hitProps } from './core.js'
import { slash, touchWalls, addRain, endThrall } from './player.js'
import { nail, throwMoon, decoyScript, decoyScriptEnd } from './gear2.js'
import { boltShots, wardHits, shellBlast } from './gear3.js'
import { queueRecoil, cutSeam, zapThrall, dragged } from './gear4.js'
import { coreMoon, echoMul, enrage, core } from './cores.js'
import { echoPounce, turnHexes } from './torn.js'

export const GEAR = {
  orb: { r: 2.7, dur: 2.5, durOn: 5, tick: 0.5, dmg: 8, hits: 3, max: 4 },
  beam: { hold: 0.45, len: 16, w: 0.9, dmg: 115, guard: 0.4, push: 13, tree: 24 },
  echo: { delay: 0.8, dmg: 20, max: 4 },
  hook: { ahead: 1.5, stun: 0.9, dur: 0.3 },
  wave: { len: 11, w: 5, v: 7, first: 8, big: 45, dmg: 7, tick: 0.2, prop: 24, ringLen: 6.3, ringN: 6, pulses: 3, gap: 1.5, max: 18, zap: 16 },
  crown: { r: 5, dur: 0.35, blast: 3.2, dmg: 48, max: 12 },
  giant: { corpses: 6, scale: 1.5, grow: 0.22, max: 2, cool: 1.5, act: 0.75, hit: 0.4 },
  leash: { win: 6.5, wait: 0.4, range: 14, dur: 0.38, dmg: 18, push: 11 },
  frost: { r: 1.25, dur: 2.5, step: 1.2, ice: 1.2, max: 20 },
  decoy: { dur: 2, gap: 5, r: 2.4, dmg: 18 },
  boom: { r: 2.8, dmg: 26, pull: 4.6 },
}
const LISTS = ['orbs', 'waves', 'echoes', 'frosts', 'decoys', 'implodes', 'drags', 'pulses']
export function initGear(g) { for (const k of LISTS) g[k] = []; g.player.charge = 0; g.gearRoom = g.room }
const push = (list, o, max) => { list.push(o); while (list.length > max) list.shift(); return o }

// ── 狀態 ──
/** 打斷敵人正在做的事 */
function cancel(g, e) { e.leap = null; e.y = 0; e.move = null; dropWarns(g, e.id) }
function daze(g, e, s) { if (isBoss(e)) return; cancel(g, e); if (s > e.stun) { e.stun = s; e.act = 'stun'; e.actT = 0; e.actDur = s } }
/** 結冰：停住不動，下一下重擊會碎裂。頭目只會結霜（挨打仍會碎裂），不會停；剛化開的 2 秒內不再結 */
export function chill(g, e, force) {
  if (!alive(e) || e.frozen > 0 || (!force && g.t < (e.iceT || 0))) return
  const boss = isBoss(e), s = GEAR.frost.ice * (e.elite ? 0.6 : 1)
  e.frozen = s; e.iceT = g.t + s + (boss ? 4 : 2)
  if (!boss && e.act !== 'spawn' && e.act !== 'stun') { if (e.act === 'windup' || e.act === 'attack') cancel(g, e); e.act = 'idle'; e.actT = 0; e.actDur = 0; e.cool = Math.max(e.cool, 0.4) }
  emit(g, 'freeze', e.x, e.z, { id: e.id })
}

// ── 爆炸 ──
/** 殉葬面具的爆炸；有葬火就先吸再炸 */
export function boom(g, x, z, r = GEAR.boom.r, dmg = GEAR.boom.dmg) {
  if (combo(g, 'crown+mask') && g.implodes.length < GEAR.crown.max) return implode(g, x, z, r + GEAR.boom.pull - GEAR.boom.r, r, dmg, 'blast')
  blast(g, x, z, r, dmg)
}
function blast(g, x, z, r, dmg) {
  emit(g, 'blast', x, z, { r }); hitProps(g, { x, z, r }, 'blast', dmg)
  multi(g, areaHit(g, x, z, r, dmg, { source: 'blast', push: 6, power: 2.4 }), 'blast', x, z)
  if (combo(g, 'cloak+mask')) addRain(g, x, z, 1.7, 2.6, false, true)
}
export function implode(g, x, z, r, out, dmg, source) {
  g.implodes.push({ id: id(g), x, z, r, out, dmg, source, t: 0, dur: GEAR.crown.dur }); emit(g, 'implode', x, z, { r })
}
export function rainEnd(g, x, z, r = GEAR.crown.r) { // 灰燼冠
  if (has(g, 'crown') && g.implodes.length < GEAR.crown.max) implode(g, x, z, r, GEAR.crown.blast, GEAR.crown.dmg, 'implode')
}

// ── 鏈雷 ──
export function leaveOrb(g, at) {
  const O = GEAR.orb, o = push(g.orbs, { id: id(g), x: at.x, z: at.z, px: at.x, pz: at.z, r: O.r, t: 0, dur: O.dur, on: null, tk: 0.25 }, O.max)
  emit(g, 'orb', o.x, o.z, { id: o.id })
}
export function castBeam(g, quiet) { // quiet：獨雷蓄滿，鏈雷已經算過出招
  const p = g.player, B = GEAR.beam, S = SKILLS.bolt, c = p.cd.bolt
  c.n = 0; c.t = c.dur; p.boltGap = S.gap
  p.a = angTo(p, { x: p.tx, z: p.tz }); p.act = 'bolt'; p.actT = 0; p.actDur = S.act + 0.1
  const dx = Math.sin(p.a), dz = Math.cos(p.a), x0 = p.x + dx * 0.6, z0 = p.z + dz * 0.6, end = LOS(g, x0, z0, x0 + dx * B.len, z0 + dz * B.len), x1 = end.x, z1 = end.z
  if (!quiet) cast(g, 'bolt'); emit(g, 'beam', p.x, p.z, { x0, z0, x1, z1, w: B.w * 2 })
  p.kx -= dx * 4; p.kz -= dz * 4
  const on = (o, r) => segDist(o.x, o.z, x0, z0, x1, z1) <= B.w + r
  const line = g.enemies.filter((e) => alive(e) && on(e, e.r)).sort((a, b) => dist(a, p) - dist(b, p)), hit = new Set(line.map((e) => e.id)), tips = line.slice(-1); let n = 0
  for (const e of line) {
    const guard = e.shieldUp && !(e.frozen > 0) && Math.abs(wrap(angTo(e, p) - e.a)) <= 1.22
    if (damage(g, e, guard ? B.dmg * B.guard : B.dmg, { source: 'beam', sx: e.x - dx, sz: e.z - dz, push: B.push, power: 3 }) > 0) n++
    if (e === line[0]) nail(g, e)
  }
  if (combo(g, 'beam+fork')) for (const e of line) {
    const out = g.enemies.filter((o) => alive(o) && !hit.has(o.id) && dist(o, e) <= S.jumpR + o.r * 0.5).sort((a, b) => dist(a, e) - dist(b, e)).slice(0, 2)
    for (const o of out) {
      hit.add(o.id); tips.push(o); emit(g, 'bolt', o.x, o.z, { pts: [{ x: e.x, z: e.z, y: 1.1 }, { x: o.x, z: o.z, y: 1 }], source: 'player' })
      if (damage(g, o, B.tree, { source: 'tree', sx: e.x, sz: e.z, power: 1.4 }) > 0) n++
    }
  }
  const rung = new Set(); if (has(g, 'rod')) for (const t of [...g.thralls]) if (!t.dead && on(t, 0.5)) zapThrall(g, t, rung)
  if (core(g, 'lead')) for (const t of g.thralls) if (!t.dead && on(t, 0.5)) enrage(g, t)
  if (n && has(g, 'recoil')) queueRecoil(g, combo(g, 'fork+recoil') ? tips : tips.slice(0, 1))
  hitProps(g, { x0, z0, x1, z1, w: B.w }, 'beam', B.dmg); touchWalls(g, [{ x: x0, z: z0 }, { x: x1, z: z1 }]); boltShots(g, [{ x: x0, z: z0 }, { x: x1, z: z1 }]); wardHits(g, n)
  if (has(g, 'orb') && line.length) leaveOrb(g, line[line.length - 1])
  freeze(g, 0.05); multi(g, n, 'beam', p.x, p.z)
}

// ── 斬行 ──
/** 斬完的收尾：拖人、留影子、移火雨。seg 是這一刀的線段 */
export function afterSlash(g, seg, hit, back, isEcho) {
  if (has(g, 'hook') && hit.size) dragAll(g, seg, hit)
  if (has(g, 'moon') && (!isEcho || combo(g, 'echo+moon'))) throwMoon(g, seg.x1, seg.z1, seg.a)
  coreMoon(g, seg, isEcho)
  if (has(g, 'seam') && (!isEcho || combo(g, 'echo+seam'))) cutSeam(g, seg)
  if (isEcho) return
  const mul = back ? 0 : echoMul(g); if (mul) push(g.echoes, { id: id(g), x: seg.x0, z: seg.z0, ...seg, t: 0, dur: GEAR.echo.delay, back, mul }, GEAR.echo.max)
  if (combo(g, 'crown+hook')) {
    turnHexes(g, seg.x1, seg.z1)
    for (const r of g.rains) if (!r.small && !r.hostile) { r.x = r.px = seg.x1; r.z = r.pz = seg.z1 }
    for (const w of g.waves) {
      if (!w.grp.ring) w.a = seg.a
      const d = w.grp.ring ? 0 : w.t * GEAR.wave.v
      w.x0 = seg.x1 - Math.sin(w.a) * d; w.z0 = seg.z1 - Math.cos(w.a) * d; w.grp.x = seg.x1; w.grp.z = seg.z1
    }
  }
}
function dragAll(g, seg, hit) {
  const H = GEAR.hook, cx = seg.x1 + Math.sin(seg.a) * H.ahead, cz = seg.z1 + Math.cos(seg.a) * H.ahead; let n = 0
  for (const e of g.enemies) if (hit.has(e.id) && alive(e) && !e.elite && !isBoss(e)) {
    const q = n * 2.4, k = n ? 0.35 + 0.2 * Math.sqrt(n) : 0; n++; dragged(g, e)
    daze(g, e, H.stun); e.kx = e.kz = 0; g.drags = g.drags.filter((d) => d.e !== e)
    g.drags.push({ e, x: cx + Math.sin(q) * k, z: cz + Math.cos(q) * k, t: 0, ice: combo(g, 'frost+hook') })
  }
  if (n) emit(g, 'hook', cx, cz, { n })
}
function stepEchoes(g) {
  for (const s of g.echoes) {
    s.t += STEP; if (s.t < s.dur) continue
    const hit = new Set(), dmg = GEAR.echo.dmg * s.mul, n = s.kind === 'pounce' ? echoPounce(g, s, hit) : slash(g, s.x0, s.z0, s.x1, s.z1, hit, false, false, dmg)
    emit(g, 'echoDash', s.x0, s.z0, { x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1 }); if (s.kind !== 'pounce') hitProps(g, { x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, w: SKILLS.dash.w }, 'dash', dmg)
    if (combo(g, 'boots+echo')) for (const k of [-1.3, 1.3]) {
      const ox = Math.cos(s.a) * k, oz = -Math.sin(s.a) * k
      push(g.walls, { id: id(g), x1: s.x0 + ox, z1: s.z0 + oz, x2: s.x1 + ox, z2: s.z1 + oz, t: 0, dur: 4, charged: 0 }, 14)
    }
    afterSlash(g, s, hit, false, true); multi(g, n, 'dash', s.x1, s.z1)
  }
  if (g.echoes.length) g.echoes = g.echoes.filter((s) => s.t < s.dur)
}
function stepDrags(g) {
  for (const d of g.drags) {
    const e = d.e; d.t += STEP
    if (!alive(e)) { d.t = 9; continue }
    const k = d.t >= GEAR.hook.dur ? 1 : 0.22
    if (!shove(g, e, (d.x - e.x) * k, (d.z - e.z) * k)) { d.t = 9; continue }
    if (k === 1 && d.ice) chill(g, e, true)
  }
  if (g.drags.length) g.drags = g.drags.filter((d) => d.t < GEAR.hook.dur)
}

// ── 火雨 ──
export function castWave(g) {
  const W = GEAR.wave, p = g.player
  if (has(g, 'cloak')) { g.pulses = Array.from({ length: W.pulses }, (_, i) => ({ t: i * W.gap, last: i === W.pulses - 1 })); return }
  addWaves(g, p.x, p.z, angTo(p, { x: p.tx, z: p.tz }), false, true)
}
function addWaves(g, x, z, a, ring, last) { // ring：六段圍成一圈往外推
  const W = GEAR.wave, n = ring ? W.ringN : 1, len = ring ? W.ringLen : W.len, grp = { x, z, ring, last, n, hit: new Map() }
  for (let i = 0; i < n; i++) {
    const q = wrap(a + (i / n) * 6.283185), w = { id: id(g), x, z, px: x, pz: z, x0: x, z0: z, a: q, w: ring ? 0.8 : W.w, len, t: 0, dur: len / W.v, tk: 0, zap: 0.1 + i * 0.15, ring, grp }
    push(g.waves, w, W.max); if (!i) emit(g, 'wave2', x, z, { id: w.id, a: q })
  }
}
function stepWaves(g) {
  const W = GEAR.wave, A = g.arena, p = g.player
  for (const q of g.pulses) { q.t -= STEP; if (q.t <= 0) addWaves(g, p.x, p.z, p.a, true, q.last) }
  if (g.pulses.length) g.pulses = g.pulses.filter((q) => q.t > 0)
  const zaps = combo(g, 'orb+wave') || combo(g, 'cloak+rod')
  for (const w of g.waves) {
    if (w.gone) continue // 被灰燼殼炸掉了
    const s = Math.sin(w.a), c = Math.cos(w.a), d = Math.min(w.len, (w.t += STEP) * W.v)
    w.px = w.x; w.pz = w.z; w.x = w.x0 + s * d; w.z = w.z0 + c * d; if (w.ring) w.w = 0.8 + d * 1.155
    w.tk -= STEP; const tick = w.tk <= 0; if (tick) w.tk += W.tick
    for (const e of g.enemies) {
      if (!alive(e)) continue
      const dx = e.x - w.x, dz = e.z - w.z, f = dx * s + dz * c
      if (f < -1.2 - e.r || f > 0.5 + e.r || Math.abs(dx * c - dz * s) > w.w / 2 + e.r * 0.5) continue
      const heavy = e.elite || isBoss(e), at = w.grp.hit.get(e.id)
      if (at === undefined || g.t >= at) {
        w.grp.hit.set(e.id, g.t + W.tick - 1e-6); e.burn = Math.max(e.burn, 2)
        damage(g, e, at !== undefined ? W.dmg : heavy ? W.big * (w.ring ? 0.6 : 1) : W.first, { source: 'wave', sx: e.x - s, sz: e.z - c, push: 0, dot: at !== undefined, power: 1.6 }); if (e.dead) continue
      }
      if (!heavy && e.kind !== 'shield' && e.act !== 'stun') { cancel(g, e); e.act = 'hurt'; e.actT = 0; e.actDur = 0.3 } // 被推著走，站不穩
      if (!heavy) shove(g, e, s * W.v * (e.kind === 'shield' ? 0.6 : 0.95) * STEP, c * W.v * (e.kind === 'shield' ? 0.6 : 0.95) * STEP)
    }
    const hx = (c * w.w) / 2, hz = (-s * w.w) / 2
    if (tick) hitProps(g, { x0: w.x - hx, z0: w.z - hz, x1: w.x + hx, z1: w.z + hz, w: 0.6 }, 'wave', W.prop * (w.ring ? 0.6 : 1))
    if (zaps && (w.zap -= STEP) <= 0) {
      w.zap = w.ring ? 0.7 : 0.22
      const near = g.enemies.filter((e) => alive(e) && segDist(e.x, e.z, w.x - hx, w.z - hz, w.x + hx, w.z + hz) <= 2.6 + e.r)
      const k = (rnd(g) - 0.5) * w.w, e = near.length ? near[Math.floor(rnd(g) * near.length)] : { x: w.x + c * k, z: w.z - s * k }
      emit(g, 'bolt', e.x, e.z, { pts: [{ x: e.x + 0.4, z: e.z, y: 7 }, { x: e.x, z: e.z, y: 0.3 }], source: 'rain' })
      if (near.length) damage(g, e, W.zap, { source: 'storm', sx: w.x, sz: w.z, power: 1.4 })
    }
    if (w.t >= w.dur - 1e-6 || Math.abs(w.x) > A.hw || Math.abs(w.z) > A.hh) {
      w.gone = true; if (--w.grp.n > 0 || !w.grp.last) continue
      if (w.ring) rainEnd(g, w.grp.x, w.grp.z, W.ringLen + 0.7); else rainEnd(g, clamp(w.x, -A.hw + 1, A.hw - 1), clamp(w.z, -A.hh + 1, A.hh - 1))
    }
  }
  if (g.waves.length) g.waves = g.waves.filter((w) => !w.gone)
}
function stepImplodes(g) {
  for (const m of g.implodes) {
    m.t += STEP
    for (const e of g.enemies) {
      if (!alive(e) || isBoss(e)) continue
      const d = dist(e, m); if (d > m.r + e.r || d < 0.6) continue
      const k = Math.min(1, STEP * 10) * (e.elite ? 0.35 : 1); shove(g, e, (m.x - e.x) * k, (m.z - e.z) * k)
    }
    if (m.t < m.dur) continue
    if (m.source === 'shell') { shellBlast(g, m.x, m.z, m.out, m.dmg); continue }
    if (m.source === 'blast') { blast(g, m.x, m.z, m.out, m.dmg); continue }
    emit(g, 'fireball', m.x, m.z, { r: m.out }); hitProps(g, { x: m.x, z: m.z, r: m.out }, 'implode', m.dmg)
    multi(g, areaHit(g, m.x, m.z, m.out, m.dmg, { source: 'implode', push: 7, power: 3 }), 'implode', m.x, m.z)
  }
  if (g.implodes.length) g.implodes = g.implodes.filter((m) => m.t < m.dur)
}

// ── 起屍 ──
export function giantSlam(g, t) {
  const r = 1.5 + t.scale * 0.7, dmg = Math.round(14 + t.scale * 12)
  emit(g, 'giantSlam', t.x, t.z, { r }); hitProps(g, { x: t.x, z: t.z, r }, 'giant', dmg)
  multi(g, areaHit(g, t.x, t.z, r, dmg, { source: 'giant', push: 5, power: 2.4 }), 'giant', t.x, t.z)
  if (combo(g, 'boots+giant')) addRain(g, t.x, t.z, r, 2.2, false, true)
}
export function castLeash(g, at) {
  const p = g.player, L = GEAR.leash, T = g.thralls.filter((t) => !t.dead)
  p.cd.raise.again = 0; p.act = 'raise'; p.actT = 0; p.actDur = 0.22
  T.forEach((t, i) => {
    const q = i * 2.4, k = T.length > 1 ? 0.8 : 0, to = { x: at.x + Math.sin(q) * k, z: at.z + Math.cos(q) * k }; confine(g, to, 0.4)
    t.leap = { x0: t.x, z0: t.z, x1: to.x, z1: to.z, t: 0, hit: new Set() }; t.a = dist(t, to) > 0.05 ? angTo(t, to) : p.a; t.act = 'attack'; t.actT = 0; t.actDur = L.dur
  })
  emit(g, 'leash', p.x, p.z, { n: T.length, tx: at.x, tz: at.z })
}
/** 撲擊中的亡僕走一步 */
export function stepLeap(g, t) {
  const L = GEAR.leash, l = t.leap, ox = t.x, oz = t.z, w = t.giant ? 0.8 + t.scale * 0.4 : 0.9, dmg = t.giant ? L.dmg * t.scale : L.dmg
  l.t = Math.min(L.dur, l.t + STEP); const k = l.t / L.dur
  t.x = l.x0 + (l.x1 - l.x0) * k; t.z = l.z0 + (l.z1 - l.z0) * k; let n = 0
  for (const e of g.enemies) if (alive(e) && !l.hit.has(e.id) && segDist(e.x, e.z, ox, oz, t.x, t.z) <= w + e.r) {
    l.hit.add(e.id); if (damage(g, e, dmg, { source: 'leash', sx: ox - Math.sin(t.a), sz: oz - Math.cos(t.a), push: L.push, power: 2.4 }) > 0) n++
  }
  hitProps(g, { x0: ox, z0: oz, x1: t.x, z1: t.z, w }, 'leash', dmg); l.n = (l.n || 0) + n
  if (l.t < L.dur - 1e-6) return
  t.leap = null; t.act = 'idle'; t.actT = 0; t.actDur = 0; t.cool = 0.1; confine(g, t, 0.4); multi(g, l.n, 'leash', t.x, t.z)
  if (t.giant) giantSlam(g, t)
  if (combo(g, 'leash+mask')) endThrall(g, t)
}

// ── 翻滾 ──
export function rollStart(g) {
  const p = g.player, D = GEAR.decoy
  if (has(g, 'decoy') && g.t >= (p.skinT || 0)) { p.skinT = g.t + D.gap; const o = { id: id(g), x: p.x, z: p.z, px: p.x, pz: p.z, a: p.a, t: 0, dur: D.dur, decoy: true }; g.decoys.push(o); emit(g, 'decoy', o.x, o.z, { id: o.id }); decoyScript(g, o) }
  p.ice = null; rollTrail(g)
}
export function rollTrail(g) {
  const p = g.player, F = GEAR.frost
  if (!has(g, 'frost') || (p.ice && dist(p.ice, p) < F.step)) return
  p.ice = { x: p.x, z: p.z }
  if (!inPit(g, p.x, p.z)) push(g.frosts, { id: id(g), x: p.x, z: p.z, r: F.r, t: 0, dur: F.dur }, F.max)
}
function dropDecoy(g, o) { const D = GEAR.decoy; emit(g, 'decoyEnd', o.x, o.z, { id: o.id }); decoyScriptEnd(g, o); if (combo(g, 'decoy+mask')) boom(g, o.x, o.z, D.r, D.dmg) }

export function stepGear(g) {
  if (g.gearRoom !== g.room) { initGear(g); return } // 換房：場上的東西不帶走
  for (const e of g.enemies) if (e.frozen > 0) e.frozen = Math.max(0, e.frozen - STEP)
  stepEchoes(g); stepDrags(g); stepWaves(g); stepImplodes(g)
  for (const f of g.frosts) { f.t += STEP; for (const e of g.enemies) if (alive(e) && dist(e, f) <= f.r + e.r * 0.6) chill(g, e) }
  if (g.frosts.length) g.frosts = g.frosts.filter((f) => f.t < f.dur)
  for (const o of g.decoys) { o.t += STEP; for (const s of g.shots) if (!s.gone && dist(s, o) < 0.6) s.gone = true }
  for (const o of g.decoys) if (o.t >= o.dur) dropDecoy(g, o)
  if (g.decoys.length) g.decoys = g.decoys.filter((o) => o.t < o.dur)
  const O = GEAR.orb, follow = combo(g, 'orb+rod')
  for (const o of g.orbs) {
    o.px = o.x; o.pz = o.z; o.t += STEP; o.tk -= STEP
    if (follow) {
      let t = g.thralls.find((q) => q.id === o.on && !q.dead)
      if (!t) { t = g.thralls.filter((q) => !q.dead && dist(q, o) < 10).sort((a, b) => dist(a, o) - dist(b, o))[0]; o.on = t ? t.id : null; if (t) o.dur = O.durOn }
      if (t) { o.x += (t.x - o.x) * 0.2; o.z += (t.z - o.z) * 0.2 }
    }
    if (o.tk > 0) continue
    o.tk += O.tick
    const near = g.enemies.filter((e) => alive(e) && dist(e, o) <= o.r + e.r).sort((a, b) => dist(a, o) - dist(b, o)).slice(0, O.hits)
    for (const e of near) { emit(g, 'bolt', o.x, o.z, { pts: [{ x: o.x, z: o.z, y: 1 }, { x: e.x, z: e.z, y: 0.9 }], source: 'orb' }); damage(g, e, O.dmg, { source: 'orb', sx: o.x, sz: o.z, push: 0, dot: true }) }
    hitProps(g, { x: o.x, z: o.z, r: o.r * 0.6 }, 'orb', O.dmg)
  }
  if (g.orbs.length) g.orbs = g.orbs.filter((o) => o.t < o.dur)
}
