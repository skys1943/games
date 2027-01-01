// 第四批裝備：回燈索、縫裂刀、墜棺、守靈圈、撞棺肩、踏骨靴、骨牌座、記恨碑，以及它們的共鳴。規格 docs/gear4.md
// 骨牌的接續寫在 stele.js（跟碑放一起），這裡只有數值與小函式。沒帶這八件時全部不跑，也不抽亂數、不領編號
import { SKILLS, STEP } from './data.js'
import { LOS, isBoss, hyp, dist, clamp, angTo, wrap, emit, id, rnd, has, combo, freeze, segDist, damage, multi, areaHit, alive, dropWarns, inPit, shove, hitProps } from './core.js'
import { addRain, addThrall, endThrall, thrallZap, touchWalls } from './player.js'
import { GEAR, chill } from './gear.js'
import { GEAR2 } from './gear2.js'
import { boltShots } from './gear3.js'
import { blocked } from './tomb2.js'
import { CORE, core, thrallCap } from './cores.js'

export const GEAR4 = {
  recoil: { wait: 0.12, w: 0.8, dmg: 24, max: 6, each: 2, near: 1.5, owe: 3 },
  seam: { dur: 5, max: 4, r: 2.6, dmg: 34, fire: 1.8, burn: 4 },
  coffin: { r: 2, dmg: 36, stun: 0.5, less: 2, ahead: 2.5, pull: 5, pullT: 0.35, life: 5 },
  vigil: { r: 2.2, big: 0.5, spin: 3.5, join: 9, fix: 2.5, reach: 0.45, dmg: 20, push: 4, gap: 0.5, block: 0.8, hurt: 0.3, share: 0.5 },
  ram: { reach: 0.8, v: 16, len: 6, dmg: 15, big: 30, crash: 50, wide: 0.3, self: 15, down: 0.8, push: 9, heavy: 6, heap: 2.5, mark: 3, mul: 2 },
  grave: { reach: 0.9, r: 2, dmg: 22, max: 4, wait: 0.08, gap: 0.05, near: 3, coal: 0.5 },
  domino: { max: 3, mul: 0.75, back: 2, burn: 4 },
  ledger: { max: 8, free: 2, dmg: 30, len: 11, v: 20, r: 0.35, fan: 0.16 },
}
const P2 = Math.PI * 2
const small = (e) => !e.elite && !isBoss(e) && e.kind !== 'shield' && !(e.stone >= 0.5) && !e.veiled && !(e.nail > 0)
function cancel(g, e) { e.leap = null; e.y = 0; e.move = null; dropWarns(g, e.id) }

// ── 回燈索 ──
/** 鏈雷打中人之後：每個盡頭各排一道回程。ends 是節點座標 */
export function queueRecoil(g, ends) {
  const R = GEAR4.recoil, grp = { hit: new Map(), owed: new Set() }
  for (const q of ends.slice(0, R.max)) g.recoils.push({ id: id(g), x0: q.x, z0: q.z, t: 0, dur: R.wait, grp })
}
function stepRecoils(g) {
  const R = GEAR4.recoil, p = g.player
  for (const q of g.recoils) {
    q.t += STEP; if (q.t < q.dur - 1e-6) continue
    q.gone = true; const to = LOS(g, q.x0, q.z0, p.x, p.z), a = angTo({ x: q.x0, z: q.z0 }, p), line = [{ x: q.x0, z: q.z0 }, to]; let n = 0 // 書架一樣擋得住
    const L = g.enemies.filter((e) => alive(e) && (q.grp.hit.get(e.id) || 0) < R.each && segDist(e.x, e.z, q.x0, q.z0, to.x, to.z) <= R.w + e.r)
    for (const e of L) { q.grp.hit.set(e.id, (q.grp.hit.get(e.id) || 0) + 1); if (damage(g, e, R.dmg, { source: 'recoil', sx: e.x - Math.sin(a), sz: e.z - Math.cos(a), push: 2, power: 1.3 }) > 0) n++ }
    emit(g, 'recoil', to.x, to.z, { x0: q.x0, z0: q.z0, x1: to.x, z1: to.z, n })
    hitProps(g, { x0: q.x0, z0: q.z0, x1: to.x, z1: to.z, w: 0.1 }, 'recoil', R.dmg); touchWalls(g, line); boltShots(g, line); multi(g, n, 'recoil', to.x, to.z)
    if (combo(g, 'ledger+recoil')) for (const s of g.steles) if (!s.hostile && !s.mirror && !s.gone && s.act !== 'fall' && !q.grp.owed.has(s.id) && segDist(s.x, s.z, q.x0, q.z0, to.x, to.z) <= R.near) { q.grp.owed.add(s.id); owe(g, s, R.owe) } // 催債
  }
  g.recoils = g.recoils.filter((q) => !q.gone)
}

// ── 縫裂刀 ──
/** 兩條線段真的相交就回傳交點；幾乎同向（回身斬、影子）與只碰到端點的不算 */
export function crossAt(a, b) {
  const ax = a.x1 - a.x0, az = a.z1 - a.z0, bx = b.x1 - b.x0, bz = b.z1 - b.z0, c = ax * bz - az * bx, l = hyp(ax, az) * hyp(bx, bz)
  if (l < 1e-6 || Math.abs(c) < l * 0.08) return null
  const dx = b.x0 - a.x0, dz = b.z0 - a.z0, t = (dx * bz - dz * bx) / c, u = (dx * az - dz * ax) / c, m = 1e-3
  return t > m && t < 1 - m && u > m && u < 1 - m ? { x: a.x0 + ax * t, z: a.z0 + az * t } : null
}
export function cutSeam(g, { x0, z0, x1, z1 }) {
  const S = GEAR4.seam, cut = { id: 0, x0, z0, x1, z1, t: 0, dur: S.dur }, a = Math.atan2(x1 - x0, z1 - z0); let any = false
  if (hyp(x1 - x0, z1 - z0) < 0.3) return
  for (const s of g.seams) {
    const q = crossAt(cut, s); if (!q) continue
    s.gone = any = true; emit(g, 'seamBoom', q.x, q.z, { r: S.r, a: Math.atan2(s.x1 - s.x0, s.z1 - s.z0), b: a })
    hitProps(g, { x: q.x, z: q.z, r: S.r }, 'seam', S.dmg); multi(g, areaHit(g, q.x, q.z, S.r, S.dmg, { source: 'seam', push: 6, power: 2.6 }), 'seam', q.x, q.z)
    if (combo(g, 'boots+seam')) addRain(g, q.x, q.z, S.fire, S.burn, false, true) // 焦十字
  }
  if (any) { freeze(g, 0.06); g.seams = g.seams.filter((s) => !s.gone) }
  cut.id = id(g); g.seams.push(cut); while (g.seams.length > S.max) g.seams.shift(); emit(g, 'seamCut', x0, z0, { x0, z0, x1, z1 })
}

// ── 墜棺 ──
export function dropCoffin(g, x, z, follow) {
  const C = GEAR4.coffin, c = { id: id(g), x, z, r: C.r, t: 0, dur: SKILLS.rain.delay, follow, pulled: false }
  g.coffins.push(c); emit(g, 'coffinDrop', x, z, { id: c.id, r: c.r, dur: c.dur })
}
function stepCoffins(g) {
  const C = GEAR4.coffin, p = g.player
  for (const c of g.coffins) {
    c.t += STEP; if (c.follow) { c.x = p.x; c.z = p.z }
    if (c.t >= c.dur - C.pullT && combo(g, 'coffin+crown')) { // 重葬
      if (!c.pulled) { c.pulled = true; emit(g, 'implode', c.x, c.z, { r: C.pull }) }
      for (const e of g.enemies) { if (!alive(e) || isBoss(e)) continue; const d = dist(e, c); if (d > C.pull + e.r || d < 0.6) continue; const k = Math.min(1, STEP * 10) * (e.elite ? 0.35 : 1); shove(g, e, (c.x - e.x) * k, (c.z - e.z) * k) }
    }
    if (c.t < c.dur - 1e-6) continue
    c.gone = true; let n = 0
    for (const e of g.enemies) if (alive(e) && dist(e, c) <= c.r + e.r) {
      if (damage(g, e, C.dmg, { source: 'coffin', sx: c.x, sz: c.z, push: 4, power: 2.8 }) > 0) n++
      if (alive(e) && !e.elite && !isBoss(e) && !e.veiled && e.stun < C.stun) { cancel(g, e); e.stun = C.stun; e.act = 'stun'; e.actT = 0; e.actDur = C.stun }
    }
    emit(g, 'coffinSlam', c.x, c.z, { id: c.id, r: c.r, n }); freeze(g, 0.09)
    hitProps(g, { x: c.x, z: c.z, r: c.r }, 'coffin', C.dmg); multi(g, n, 'coffin', c.x, c.z)
    if (combo(g, 'coffin+mask')) { addThrall(g, c.x, c.z).t = SKILLS.raise.life - C.life; while (g.thralls.filter((t) => !t.dead).length > thrallCap(g)) endThrall(g, g.thralls.find((t) => !t.dead)) } // 棺裡有人：燒過的，只撐五秒
  }
  g.coffins = g.coffins.filter((c) => !c.gone)
}

// ── 守靈圈 ──
const ringR = (t) => GEAR4.vigil.r + (t.giant ? t.scale * GEAR4.vigil.big : 0)
/** 還沒繞圈的先走過來，繞上了就跟著主角一起動；倒影叫來的繞倒影 */
export function orbit(g, t) {
  const V = GEAR4.vigil, L = CORE.lead, p = g.player, s = t.mirror ? -1 : 1; let R = ringR(t), on = g.thralls.filter((o) => !o.dead && !o.leap && o.act !== 'spawn' && !o.mirror === !t.mirror)
  if (core(g, 'lead')) { const out = on.indexOf(t) >= L.inner; on = out ? on.slice(L.inner) : on.slice(0, L.inner); if (out) R += L.outerR - V.r } // 領屍：人多就繞兩圈
  if (g.vigilT !== g.t) { g.vigilT = g.t; g.vigilA = ((g.vigilA || 0) + V.spin * STEP) % P2 }
  const near = dist(t, { x: s * p.px, z: p.pz }) < R + 1.2, cx = s * (near ? p.px : p.x), cz = near ? p.pz : p.z, d = hyp(t.x - cx, t.z - cz), a0 = d > 1e-4 ? Math.atan2(t.x - cx, t.z - cz) : g.vigilA
  const want = s * (g.vigilA + (on.indexOf(t) / Math.max(1, on.length)) * P2), v = near ? V.spin : (V.spin * R) / d, fix = near ? clamp(wrap(want - (a0 + s * v * STEP)), -V.fix * STEP, V.fix * STEP) : 0
  const a = a0 + s * v * STEP + fix, r = d + clamp(R - d, -V.join * STEP, V.join * STEP)
  t.orbit = true; t.x = clamp(s * p.x + Math.sin(a) * r, -g.arena.hw + 0.4, g.arena.hw - 0.4); t.z = clamp(p.z + Math.cos(a) * r, -g.arena.hh + 0.4, g.arena.hh - 0.4)
  t.a = wrap(a + (s * Math.PI) / 2); if (!(t.act === 'attack' && t.actT < t.actDur) && t.act !== 'walk') { t.act = 'walk'; t.actT = 0; t.actDur = 0 }
  const wide = t.giant ? t.scale * 0.3 : 0
  for (const q of g.shots) if (!q.gone && dist(q, t) < V.block + wide) { q.gone = true; t.hp -= q.dmg * V.hurt; emit(g, 'vigilBlock', q.x, q.z, { id: t.id }) }
  const B = t.bites || (t.bites = new Map())
  for (const e of g.enemies) if (alive(e) && dist(e, t) <= V.reach + wide + e.r && !(B.get(e.id) > g.t)) {
    B.set(e.id, g.t + V.gap * (t.rage > 0 ? 0.5 : 1) - 1e-6); if (damage(g, e, V.dmg * (t.giant ? t.scale : 1), { source: 'vigil', sx: s * p.x, sz: p.z, push: V.push, mirror: t.mirror }) > 0) emit(g, 'vigilBite', (e.x + t.x) / 2, (e.z + t.z) / 2, { id: t.id, on: e.id })
  }
}
/** 替你挨：有守靈的亡僕時，重擊只受一半，離出手的最近的那具碎掉（巨屍扣血）。回傳剩下的傷害 */
export function shareHit(g, dmg, x, z) {
  const T = g.thralls.filter((t) => t.orbit && !t.dead && !t.leap && !t.mirror && t.hp > 0); if (!T.length) return dmg
  const t = T.reduce((a, b) => (dist(b, { x, z }) < dist(a, { x, z }) ? b : a)); t.hp = t.giant ? t.hp - dmg : 0; emit(g, 'vigilBlock', t.x, t.z, { id: t.id }); return dmg * GEAR4.vigil.share
}
/** 雷環：打中一個守靈的，整圈各放一次；done 是這一次施放已經放過的 */
export function zapThrall(g, t, done) {
  if (!t.orbit || !combo(g, 'rod+vigil')) { thrallZap(g, t); return }
  for (const o of g.thralls.filter((q) => q.orbit && !q.dead)) if (!o.dead && !done.has(o.id)) { done.add(o.id); thrallZap(g, o) }
}

// ── 翻滾：撞棺肩、踏骨靴 ──
/** 翻滾的每一步（主角剛動完） */
export function rolling(g) { const r = g.player.roll; if (has(g, 'ram')) ramStep(g, r); if (has(g, 'grave')) boneStep(g, r) }
function ramStep(g, r) {
  const M = GEAR4.ram, p = g.player, hit = r.ram || (r.ram = new Set()), crash = r.crash || (r.crash = new Set()), heap = combo(g, 'hook+ram')
  const a = Math.atan2(r.dx, r.dz), go = (e) => {
    hit.add(e.id); const light = small(e), hard = heap && e.dragT > g.t; emit(g, 'ram', e.x, e.z, { id: e.id, a })
    const dealt = damage(g, e, (light ? M.dmg : M.big) * (hard ? M.mul : 1), { source: 'ram', sx: e.x - r.dx, sz: e.z - r.dz, push: light ? 0 : M.heavy, power: 1.8 }); if (!alive(e)) return
    if (light) { cancel(g, e); e.fly = M.len / M.v; e.kx = e.kz = 0; e.flyBy = { dx: r.dx, dz: r.dz, hit: crash, mul: hard ? M.mul : 1 }; const s = e.fly + M.down; if (e.act !== 'spawn' && s > e.stun) { e.stun = s; e.act = 'stun'; e.actT = 0; e.actDur = s } e.cool = Math.max(e.cool, 0.6) }
    if (dealt > 0 && combo(g, 'frost+ram')) chill(g, e)
  }
  for (const e of g.enemies) {
    if (!alive(e) || hit.has(e.id) || segDist(e.x, e.z, p.px, p.pz, p.x, p.z) > M.reach + e.r) continue
    const pile = heap && e.dragT > g.t ? g.enemies.filter((o) => o !== e && alive(o) && o.dragT > g.t && !hit.has(o.id) && dist(o, e) <= M.heap + o.r) : []; go(e); for (const o of pile) go(o) // 串骨：一撞整堆飛
  }
}
/** 拖屍鉤拖過的人記三秒（gear.js 的 dragAll 呼叫） */
export const dragged = (g, e) => { if (combo(g, 'hook+ram')) e.dragT = g.t + GEAR4.ram.mark }
function stepFly(g) {
  const M = GEAR4.ram
  for (const e of g.enemies) {
    if (!(e.fly > 0)) continue
    if (!alive(e) || e.nail > 0) { e.fly = 0; continue }
    e.fly = Math.max(0, e.fly - STEP); const f = e.flyBy, ox = e.x, oz = e.z; if (!shove(g, e, f.dx * M.v * STEP, f.dz * M.v * STEP)) { e.fly = 0; continue }
    for (const o of g.enemies) {
      if (!alive(e)) break
      if (o === e || !alive(o) || o.fly > 0 || f.hit.has(o.id) || segDist(o.x, o.z, ox, oz, e.x, e.z) > e.r + o.r + M.wide) continue
      f.hit.add(o.id); emit(g, 'ramHit', o.x, o.z, { id: o.id, by: e.id })
      const dealt = damage(g, o, M.crash * f.mul, { source: 'ram', sx: o.x - f.dx, sz: o.z - f.dz, push: M.push, power: 2.2 }); if (dealt > 0) { freeze(g, 0.04); if (combo(g, 'frost+ram')) chill(g, o) }
      if (!f.hurt) { f.hurt = true; damage(g, e, M.self * f.mul, { source: 'ram', sx: e.x - f.dx, sz: e.z - f.dz, push: 0, power: 2, noCrit: true }) } // 撞上去的自己也痛，一次飛行算一次
    }
  }
}
function spike(g, c, k) { const G = GEAR4.grave; c.used = true; g.spikes.push({ id: c.id, x: c.x, z: c.z, r: G.r, t: 0, dur: G.wait + k * G.gap }) }
function boneStep(g, r) {
  const G = GEAR4.grave, p = g.player; r.bones ||= 0
  for (const c of g.corpses) { if (r.bones >= G.max) break; if (c.used || segDist(c.x, c.z, p.px, p.pz, p.x, p.z) > G.reach) continue; spike(g, c, r.bones++) }
}
/** 群葬：亡僕爆炸半徑內的屍體也噴 */
export function boneBlast(g, t, r) { if (combo(g, 'grave+mask')) g.corpses.filter((c) => !c.used && dist(c, t) <= r).sort((a, b) => dist(a, t) - dist(b, t)).slice(0, GEAR4.grave.near).forEach((c, i) => spike(g, c, i)) }
function stepSpikes(g) {
  const G = GEAR4.grave
  for (const s of g.spikes) {
    s.t += STEP; if (s.t < s.dur - 1e-6) continue
    s.gone = true; emit(g, 'boneBurst', s.x, s.z, { id: s.id, r: s.r }); hitProps(g, { x: s.x, z: s.z, r: s.r }, 'bone', G.dmg)
    multi(g, areaHit(g, s.x, s.z, s.r, G.dmg, { source: 'bone', push: 5, power: 1.8 }), 'bone', s.x, s.z)
    if (combo(g, 'coal+grave') && rnd(g) < G.coal && !inPit(g, s.x, s.z)) { g.coals.push({ id: id(g), x: s.x, z: s.z, px: s.x, pz: s.z, t: 0, dur: GEAR2.coal.dur }); while (g.coals.length > GEAR2.coal.max) g.coals.shift() } // 燐骨
  }
  g.spikes = g.spikes.filter((s) => !s.gone)
}

// ── 記恨碑、骨牌座（stele.js 呼叫）──
export function owe(g, s, n = 1) { if (!has(g, 'ledger') || s.hostile || s.mirror) return; s.owed = Math.min(GEAR4.ledger.max, (s.owed || 0) + n); emit(g, 'debtMark', s.x, s.z, { id: s.id, owed: s.owed }) }
/** 碑砸下的那一刻：把帳全部還回去 */
export function payBack(g, s, q) {
  const L = GEAR4.ledger, A = g.arena, n = (s.owed || 0) + L.free, x = clamp(q.x, -A.hw + 0.5, A.hw - 0.5), z = clamp(q.z, -A.hh + 0.5, A.hh - 0.5); emit(g, 'debtFire', x, z, { id: s.id, a: s.a, n })
  for (let i = 0; i < n; i++) { const a = s.a + (i - (n - 1) / 2) * L.fan; g.debts.push({ id: id(g), x, z, px: x, pz: z, vx: Math.sin(a) * L.v, vz: Math.cos(a) * L.v, t: 0, dur: L.len / L.v }) }
}
function stepDebts(g) {
  const L = GEAR4.ledger, A = g.arena
  for (const c of g.debts) {
    c.t += STEP; c.px = c.x; c.pz = c.z; c.x += c.vx * STEP; c.z += c.vz * STEP
    const e = g.enemies.filter((o) => alive(o) && segDist(o.x, o.z, c.px, c.pz, c.x, c.z) <= L.r + o.r).sort((a, b) => hyp(a.x - c.px, a.z - c.pz) - hyp(b.x - c.px, b.z - c.pz))[0]
    if (e) { c.gone = true; emit(g, 'debtHit', c.x, c.z); damage(g, e, L.dmg, { source: 'debt', sx: c.px - c.vx * 0.05, sz: c.pz - c.vz * 0.05, push: 4, power: 1.6 }); continue }
    if (c.t >= c.dur - 1e-6 || Math.abs(c.x) > A.hw || Math.abs(c.z) > A.hh || A.pillars.some((q) => dist(q, c) < q.r) || blocked(g, { x: c.px, z: c.pz }, c) || hitProps(g, { x0: c.px, z0: c.pz, x1: c.x, z1: c.z, w: 0.2 }, 'debt', L.dmg)) c.gone = true
  }
  g.debts = g.debts.filter((c) => !c.gone)
}
/** 燒碑：沿倒下那一條燒一道火牆 */
export function burnFall(g, s, q) { if (combo(g, 'boots+domino')) { g.walls.push({ id: id(g), x1: s.x, z1: s.z, x2: q.x, z2: q.z, t: 0, dur: GEAR4.domino.burn, charged: 0 }); while (g.walls.length > 14) g.walls.shift() } }

export function stepGear4(g) {
  if (g.recoils.length) stepRecoils(g)
  if (g.seams.length) { for (const s of g.seams) s.t += STEP; g.seams = g.seams.filter((s) => s.t < s.dur) }
  if (g.coffins.length) stepCoffins(g)
  if (has(g, 'ram')) stepFly(g)
  if (g.spikes.length) stepSpikes(g)
  if (g.debts.length) stepDebts(g)
}
