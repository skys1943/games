// 浸書墓的規則：漲水導電、書架、墨、裝訂線、捲軸牆、墨潮、除名，以及奪來的「落款」。不碰畫面
import { SKILLS, STEP, MOVES, MAX_ALIVE } from './data.js'
import { hyp, dist, clamp, angTo, emit, id, segDist, damage, alive, multi, hitProps, hurtPlayer, airborne, dropWarns, isBoss, has } from './core.js'
import { spawn } from './foes.js'
import { DOOR } from './rooms.js'
import { closeLoop, stepped } from './gear2.js'
import { burnScroll, inHole, dry } from './gear3.js'
import { SLASH } from './torn.js'

export const WATER = { low: 7, rise: 1.5, deep: 5, shock: 18, self: 12, r: 7, cd: 0.6 }
export const SHELF = { burn: 0.6, len: 4, w: 2.2, dmg: 80, stun: 1.5, self: 12 }
export const LINK = { every: 5, r: 7, dur: 12, stun: 1.5 }
export const FIRE = { rain: 1, wall: 1, wave: 1, fireball: 1, inferno: 1, implode: 1, shell: 1, coffin: 1, ember: 1 }
const CHILD_HP = 14

// ── 漲水 ──
export const newWater = () => ({ level: 0, deep: false, next: WATER.low, rising: false })
const onMound = (g, o) => { for (const m of g.arena.mounds) if (hyp(m.x - o.x, m.z - o.z) < m.r) return true; return false }
/** 站在深水裡嗎（書堆上、跳在空中不算） */
export const wet = (g, o) => !!g.water && g.water.deep && !(o === g.player ? airborne(g, o) : o.leap && o.act === 'attack') && !onMound(g, o)
function stepWater(g) {
  const w = g.water; if (!w) return
  if (g.phase !== 'wave' && !w.deep && !w.rising) { w.level = Math.max(0, w.level - STEP); w.next = WATER.low; return } // 打完就不再漲
  w.next = Math.max(0, w.next - STEP)
  if (w.rising) w.level = Math.min(1, w.level + STEP / WATER.rise); else if (!w.deep) w.level = Math.max(0, w.level - STEP)
  if (w.next > 1e-6) return
  if (w.rising) { w.rising = false; w.deep = true; w.level = 1; w.next = WATER.deep }
  else if (w.deep) { w.deep = false; w.next = WATER.low; emit(g, 'water', 0, 0, { rising: false }) }
  else { w.rising = true; w.next = WATER.rise; emit(g, 'water', 0, 0, { rising: true }) }
}
/** 雷打中水裡的敵人：導到附近所有水裡的敵人，自己也在水裡就一起被電 */
export function conduct(g, e) {
  if (g.t < g.shockT) return
  g.shockT = g.t + WATER.cd
  const pts = [], self = wet(g, g.player); let n = 0
  for (const o of g.enemies) if (o !== e && alive(o) && dist(o, e) <= WATER.r && wet(g, o)) { pts.push({ x: o.x, z: o.z }); if (damage(g, o, WATER.shock, { source: 'shock', sx: e.x, sz: e.z, push: 1, power: 1.2 }) > 0) n++ }
  emit(g, 'shock', e.x, e.z, { pts, self }); if (self) hurtPlayer(g, WATER.self, 'shock', e.x, e.z)
  multi(g, n, 'shock', e.x, e.z)
}

// ── 書架 ──
const standing = (p) => p.kind === 'shelf' && !p.dead
/** 兩點之間有立著的書架嗎 */
export function blocked(g, a, b) { for (const p of g.arena.props) if (standing(p) && segDist(p.x, p.z, a.x, a.z, b.x, b.z) < p.r * 0.85) return true; return false }
/** 直線走到第一座書架為止 */
export function LOS(g, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, l = hyp(dx, dz) || 1; let best = l
  for (const p of g.arena.props) if (standing(p)) { const f = ((p.x - x0) * dx + (p.z - z0) * dz) / l; if (f > 0 && f - p.r * 0.5 < best && segDist(p.x, p.z, x0, z0, x1, z1) < p.r * 0.85) best = Math.max(0.1, f - p.r * 0.5) }
  return { x: x0 + (dx / l) * best, z: z0 + (dz / l) * best }
}
/** 招式碰到書架（hitProps 呼叫）：火會點著，斬行與倒下的碑直接推倒 */
export function touchShelf(g, p, s, source) {
  if (FIRE[source]) { if (p.burn > 0) return false; p.burn = STEP; return true }
  if ((!SLASH[source] && source !== 'stele') || s.x0 == null || hyp(s.x1 - s.x0, s.z1 - s.z0) < 1e-4 || segDist(p.x, p.z, s.x0, s.z0, s.x1, s.z1) > p.r + (source === 'pounce' ? 0.9 : 0.3)) return false // 撲咬落在書架邊上就推得倒
  topple(g, p, Math.atan2(s.x1 - s.x0, s.z1 - s.z0), false); return true
}
function topple(g, p, a, fire) {
  p.dead = true; p.hp = 0; p.t = 0; p.fallA = a
  const s = Math.sin(a), c = Math.cos(a), hit = (o, r) => { const dx = o.x - p.x, dz = o.z - p.z, f = dx * s + dz * c; return f > -r && f < SHELF.len + r && Math.abs(dx * c - dz * s) < SHELF.w / 2 + r }
  emit(g, 'shelfFall', p.x, p.z, { id: p.id, a, len: SHELF.len, fire }); let n = 0
  for (const e of g.enemies) if (alive(e) && hit(e, e.r * 0.6)) { if (damage(g, e, SHELF.dmg, { source: 'shelf', sx: p.x, sz: p.z, push: 2, power: 2 }) > 0) n++; if (!e.dead) daze(g, e, SHELF.stun) }
  if (hit(g.player, 0.2)) hurtPlayer(g, SHELF.self, 'shelf', p.x, p.z)
  multi(g, n, 'shelf', p.x + s * 2, p.z + c * 2)
}
function daze(g, e, s) { if (isBoss(e)) return; e.leap = null; e.y = 0; e.move = null; dropWarns(g, e.id); if (s > e.stun) { e.stun = s; e.act = 'stun'; e.actT = 0; e.actDur = s } }
function stepShelves(g) {
  for (const p of g.arena.props) if (p.burn > 0 && standing(p)) {
    p.burn += STEP; if (p.burn < SHELF.burn) continue
    let a = p.a, bd = 9; for (const e of g.enemies) if (alive(e)) { const d = dist(e, p); if (d < bd) { bd = d; a = angTo(p, e) } }
    topple(g, p, a, true)
  }
}

// ── 墨童的墨 ──
export const onInk = (g, o) => { if (!g.inks.length || airborne(g, o)) return false; for (const k of g.inks) if (dist(k, o) < k.r) return true; return false }
export function burnInks(g, s) {
  let any = false
  for (const k of g.inks) if ((s.r != null ? hyp(k.x - s.x, k.z - s.z) - s.r : segDist(k.x, k.z, s.x0, s.z0, s.x1, s.z1) - (s.w || 0)) < k.r * 0.7) { k.t = k.dur; any = true; emit(g, 'inkBurn', k.x, k.z) }
  if (any) g.inks = g.inks.filter((k) => k.t < k.dur)
}
function stepInks(g) {
  if (!g.inks.length) return
  const live = g.enemies.length
  for (const k of g.inks) {
    k.t += STEP; if (k.t < 0.5 || k.t >= k.dur) continue
    for (let i = 0; i < live; i++) {
      const e = g.enemies[i]; if (e.kind !== 'inkling' || e.child || e.dead || e.act === 'spawn' || e.stun > 0 || dist(e, k) > k.r) continue
      if (g.enemies.length + g.queue.length >= MAX_ALIVE) break
      k.t = k.dur; const o = spawn(g, 'inkling', k.x, k.z, { child: true, hp: CHILD_HP, dur: 0.4 }); emit(g, 'split', k.x, k.z, { id: o.id }); break
    }
  }
  g.inks = g.inks.filter((k) => k.t < k.dur)
}

// ── 裝訂線 ──
const byId = (g, i) => { for (const e of g.enemies) if (e.id === i) return alive(e) ? e : null; return null }
export function linkOf(g, e) { return byId(g, e.link) }
/** 裝訂僧：每五秒把附近最耐打的兩個綁在一起 */
export function bindTwo(g, m) {
  if (m.linkAt == null) m.linkAt = g.t + 1.2
  if (g.t < m.linkAt) return
  m.linkAt = g.t + LINK.every
  let a = null, b = null
  for (const e of g.enemies) {
    if (e === m || e.link || e.kind === 'binder' || e.hunter || isBoss(e) || !alive(e) || e.act === 'spawn' || dist(e, m) > LINK.r) continue
    if (!a || e.hp > a.hp) { b = a; a = e } else if (!b || e.hp > b.hp) b = e
  }
  if (!b) { m.linkAt = g.t + 1; return }
  const k = { id: id(g), a: a.id, b: b.id, by: m.id, x1: a.x, z1: a.z, x2: b.x, z2: b.z, x: a.x, z: a.z, t: 0, dur: LINK.dur }
  a.link = b.id; b.link = a.id; g.links.push(k); emit(g, 'link', k.x, k.z, { id: k.id })
}
function unlink(g, k) { k.gone = true; for (const i of [k.a, k.b]) { const e = byId(g, i); if (e) e.link = 0 } }
/** 斬行切過線：線斷，兩人都暈 */
export function cutLinks(g, ax, az, bx, bz) {
  const cr = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px)
  for (const k of g.links) {
    if (k.gone) continue
    if (!(cr(ax, az, bx, bz, k.x1, k.z1) * cr(ax, az, bx, bz, k.x2, k.z2) <= 0 && cr(k.x1, k.z1, k.x2, k.z2, ax, az) * cr(k.x1, k.z1, k.x2, k.z2, bx, bz) <= 0) && segDist(bx, bz, k.x1, k.z1, k.x2, k.z2) > 0.35) continue
    const a = byId(g, k.a), b = byId(g, k.b); unlink(g, k); emit(g, 'linkCut', (k.x1 + k.x2) / 2, (k.z1 + k.z2) / 2, { id: k.id })
    for (const e of [a, b]) if (e) daze(g, e, LINK.stun)
  }
}
function stepLinks(g) {
  if (!g.links.length) return
  for (const k of g.links) {
    if (k.gone) continue
    const a = byId(g, k.a), b = byId(g, k.b); k.t += STEP
    if (!a || !b || !byId(g, k.by) || k.t >= k.dur) { unlink(g, k); continue }
    k.x = k.x1 = a.x; k.z = k.z1 = a.z; k.x2 = b.x; k.z2 = b.z
  }
  g.links = g.links.filter((k) => !k.gone)
}

// ── 抄經王的場上物件 ──
export function stepHostileRain(g, r) {
  if (r.t < r.delay) return
  r.tk -= STEP; if (r.tk > 0) return
  r.tk += 0.4; if (dist(r, g.player) < r.r && !airborne(g, g.player)) hurtPlayer(g, 6, 'mine', r.x, r.z, true)
}
function stepScrolls(g) {
  if (!g.scrolls.length) return
  const p = g.player
  for (const s of g.scrolls) {
    s.t += STEP; s.px = s.x; if (s.t < s.wait) continue
    s.x += s.dir * s.v * STEP; burnScroll(g, s)
    if (!s.done && Math.abs(p.x - s.x) < 0.55 && Math.abs(p.z - s.gapZ) > s.gapW / 2 - 0.15 && !inHole(s, p.z) && hurtPlayer(g, MOVES.scrolls.dmg, 'scrolls', s.x - s.dir, p.z)) s.done = true
  }
  g.scrolls = g.scrolls.filter((s) => s.t < s.dur)
}
function stepTide(g) {
  const T = g.tide, M = MOVES.tide, p = g.player; if (!T) return
  T.t += STEP
  if (!T.on && T.t >= M.warn) { T.on = true; T.tk = 0; emit(g, 'tide', p.x, p.z, { on: true }) }
  if (T.t >= T.dur) { g.tide = null; return }
  if (!T.on || (T.tk -= STEP) > 0) return
  T.tk += M.tick; if (airborne(g, p) || T.pages.some((q) => dist(q, p) < q.r + 0.1)) return
  if (dry(g, p)) { if (!T.dry) { T.dry = true; emit(g, 'tideDry', p.x, p.z) } } else hurtPlayer(g, M.dmg, 'tide', p.x, p.z - 1, true)
}
export function unseal(g) { const p = g.player, s = p.sealed; if (!s) return; p.sealed = null; if (g.boss) g.boss.seal = 0; emit(g, 'unseal', p.x, p.z, { skill: s.skill }) }
function stepSeal(g) {
  const p = g.player, s = p.sealed, b = g.boss; if (!s) return
  s.t += STEP; if (b) b.seal = clamp(1 - (s.hp0 - b.hp) / s.need, 0, 1)
  if (s.t >= s.dur || (!s.oath && (!b || b.seal <= 0))) unseal(g) // oath：墓誌的除名，只看時間
}
/** 頭目倒下：他留在場上的東西一起收掉 */
export function clearScribe(g) {
  const b = g.boss; g.tide = null; g.scrolls = []; g.links = []; g.inks = []; g.rains = g.rains.filter((r) => !r.hostile); unseal(g)
  if (b) { b.copying = 0; b.copyOf = null; b.writeT = 0; b.seal = 0 }
}

// ── 奪來的名：落款 ──
export function castEdict(g, slot) {
  const p = g.player; p.write = { slot, t: 0, x: p.x, z: p.z, n: 0, end: false, hit: new Map(), pts: [], mul: 1 }; p.cd[slot].again = SKILLS.edict.dur; addGlyph(g, p.x, p.z)
}
function addGlyph(g, x, z) {
  const w = g.player.write; w.x = x; w.z = z; if (w.n >= SKILLS.edict.max) return
  w.n++; w.pts.push({ x, z }); g.glyphs.push({ id: id(g), x, z, t: 0, n: w.n, boomT: null, w }); emit(g, 'glyph', x, z, { n: w.n, hostile: false })
}
function stepEdict(g) {
  const p = g.player, S = SKILLS.edict, w = p.write
  if (w) {
    w.t += STEP; for (let d = dist(w, p); d >= S.step; d = dist(w, p)) addGlyph(g, w.x + ((p.x - w.x) / d) * S.step, w.z + ((p.z - w.z) / d) * S.step)
    p.cd[w.slot].again = Math.max(0, S.dur - w.t)
    if (w.end || w.t >= S.dur - 1e-6) { p.write = null; p.cd[w.slot].again = 0; const shut = closeLoop(g, w); for (const k of g.glyphs) if (k.w === w) k.boomT = shut ? 0 : (k.n - 1) * S.gap; emit(g, 'edictEnd', p.x, p.z, { n: w.n }) }
  }
  if (!g.glyphs.length) return
  let any = false; const touchy = has(g, 'margin')
  for (const k of g.glyphs) {
    k.t += STEP; if (touchy && !k.mirror && k.boomT == null && stepped(g, k)) k.boomT = 0 // 眉批
    if (k.boomT == null || (k.boomT -= STEP) > 1e-6) continue
    k.gone = any = true; emit(g, 'glyphBoom', k.x, k.z, { r: S.r, hostile: false, n: k.n }); hitProps(g, { x: k.x, z: k.z, r: S.r }, 'edict', S.dmg)
    for (const e of g.enemies) if (alive(e) && dist(e, k) <= S.r + e.r) {
      const n = k.w.hit.get(e.id) || 0; if (n >= S.each) continue
      k.w.hit.set(e.id, n + 1); if (damage(g, e, S.dmg * (k.w.mul || 1), { source: 'edict', sx: k.x, sz: k.z, push: 3, power: 2 }) > 0) k.w.c = (k.w.c || 0) + 1
    }
    if (k.n === k.w.n) multi(g, k.w.c || 0, 'edict', k.x, k.z)
  }
  if (any) g.glyphs = g.glyphs.filter((k) => !k.gone)
}

/** F 鍵：附近有裝備、門或跪著的王，就只當 use */
export function nearPick(g) {
  const p = g.player
  if (g.drops.some((d) => dist(d, p) < 2) || (g.phase === 'door' && g.doors.some((d) => dist(d, p) < DOOR.r + 0.6))) return true
  if (g.plates.some((q) => q.ready && dist(q, p) < 2)) return true
  return g.phase === 'take' && !!g.boss && dist(g.boss, p) < g.boss.r + 1.9
}
export function stepTomb2(g) { stepWater(g); stepShelves(g); stepLinks(g); stepInks(g); stepScrolls(g); stepTide(g); stepSeal(g); stepEdict(g) }
