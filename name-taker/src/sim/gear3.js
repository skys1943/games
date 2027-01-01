// 大家都有的應對（雷打散魂彈、火燒捲軸與墨潮），以及第三批裝備：歸雷環、灰燼殼、刻名刀、餓火、啞唱班、閃骨、掌中口、歸刃索與共鳴
// 掌中口與歸刃索的刀刃在 tomb3.js（跟「奪」放一起），這裡只有數值與小函式
import { SKILLS, STEP } from './data.js'
import { dist, angTo, emit, id, has, combo, freeze, segDist, damage, multi, areaHit, alive, hitProps } from './core.js'
import { addRain } from './player.js'
import { GEAR, implode } from './gear.js'
import { blocked } from './tomb2.js'
import { fillDash } from './cores.js'

export const COUNTER = { on: true, bolt: 0.9, orbV: 5.4, orb: 18 } // bolt：離鏈雷折線多近的魂彈會被打掉。orbV、orb：魂彈現在打得掉，所以咒祭放得比 KINDS 寫的快一點、痛一點，不然一般人太容易走到喪鐘王。on 只給測試關掉，用來對照加入之前的結果
export const GEAR3 = {
  ward: { hits: 5, r: 3.2, dmg: 30, rest: 8, inv: 0.6 },
  shell: { more: 1, dmg: 45, inv: 0.6, wave: 2, small: { n: 4, at: 2.2, r: 1.5, dur: 2.5 } },
  sigil: { dur: 6, r: 2.4, dmg: 46, spread: 4, again: 4 },
  hunger: { r: 0.35, dur: 0.4, max: 1.7 },
  choir: { every: 1, v: 13, len: 11, dmg: 20, r: 0.35, gap: 0.15 },
  flash: { slow: 1, half: 0.5, rest: 4 },
  maw: { at: 2 },
  return: { orbit: 3, max: 12 },
}

// ── 大家都有：雷打散魂彈，火燒掉魂彈、捲軸，火裡踩得到乾地 ──
/** 魂彈打掉就不再算；剛彈出來（t＝0）的不算，不然盾彈回來的那顆會被同一發雷打掉 */
function popShots(g, src, near) {
  if (!COUNTER.on) return
  let n = 0
  for (const s of g.shots) if (!s.gone && s.t > 0 && near(s)) { s.gone = true; n++; emit(g, 'shotBurst', s.x, s.z, { n, src }) }
  if (n) g.shots = g.shots.filter((s) => !s.gone)
}
export function boltShots(g, pts) {
  if (g.shots.length) popShots(g, 'bolt', (s) => { for (let i = 1; i < pts.length; i++) if (segDist(s.x, s.z, pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z) <= COUNTER.bolt) return true; return false })
}
/** 自己的、已經落火的火雨 */
export const lit = (r) => !r.hostile && r.t >= (r.delay ?? (r.small ? 0 : SKILLS.rain.delay))
const waveLine = (w) => { const hx = (Math.cos(w.a) * w.w) / 2, hz = (-Math.sin(w.a) * w.w) / 2; return [w.x - hx, w.z - hz, w.x + hx, w.z + hz] }
function rainShots(g) {
  if (!g.shots.length) return
  const R = g.rains.filter(lit)
  if (R.length || g.waves.length) popShots(g, 'rain', (s) => R.some((r) => dist(r, s) <= r.r) || g.waves.some((w) => segDist(s.x, s.z, ...waveLine(w)) < 0.9))
}
/** 捲軸掃過火：燒出跟火一樣寬的洞；跟著走的火會把洞越拖越寬 */
export function burnScroll(g, s) {
  if (!COUNTER.on) return
  const hole = (key, z, w) => {
    const L = s.holes || (s.holes = []), o = L.find((q) => q.key === key)
    if (!o) { L.push({ key, z, w }); emit(g, 'scrollBurn', s.x, z, { id: s.id, z, w }); return }
    const lo = Math.min(o.z - o.w / 2, z - w / 2), hi = Math.max(o.z + o.w / 2, z + w / 2); o.z = (lo + hi) / 2; o.w = hi - lo
  }
  for (const r of g.rains) if (lit(r) && Math.abs(r.x - s.x) < r.r) hole(r.id, r.z, r.r * 2)
  for (const w of g.waves) if (!w.ring && Math.abs(w.x - s.x) < 0.6 + Math.abs(Math.cos(w.a)) * w.w / 2) hole(w.id, w.z, 2 + Math.abs(Math.sin(w.a)) * w.w)
}
export const inHole = (s, z) => !!s.holes && s.holes.some((h) => Math.abs(z - h.z) <= h.w / 2 - 0.15)
/** 站在自己的火裡，墨潮淹不到 */
export const dry = (g, o) => COUNTER.on && g.rains.some((r) => lit(r) && dist(r, o) <= r.r)

// ── 挨打前的掛鉤（core 的 hurtPlayer 呼叫）──
/** 無敵擋下的那一刻：閃骨 */
export function dodged(g, dot) {
  const p = g.player, F = GEAR3.flash; if (dot || !p.roll || !(p.flashT <= 0) || !has(g, 'flash')) return
  p.flashT = F.rest; g.slowT = F.slow; p.cd.bolt.n = p.cd.bolt.max; p.cd.bolt.t = 0; fillDash(p)
  emit(g, 'flash', p.x, p.z); freeze(g, 0.05)
  if (combo(g, 'flash+ward') && !p.ward) wardUp(g) // 迅雷
}
/** 灰燼殼、雷甲：擋下就回傳 true */
export const guarded = (g) => (has(g, 'shell') && breakShell(g)) || (g.player.ward > 0 && breakWard(g))

function wardUp(g) { const p = g.player; p.ward = 1; p.wardN = 0; emit(g, 'wardUp', p.x, p.z) }
/** 鏈雷打中幾個 */
export function wardHits(g, n) {
  const p = g.player; if (!n || p.ward || p.wardT > 0 || !has(g, 'ward')) return
  p.wardN = Math.min(GEAR3.ward.hits, p.wardN + n); if (p.wardN >= GEAR3.ward.hits) wardUp(g)
}
function breakWard(g) {
  const p = g.player, W = GEAR3.ward; p.ward = 0; p.wardN = 0; p.wardT = W.rest; p.inv = Math.max(p.inv, W.inv)
  g.shots = g.shots.filter((s) => dist(s, p) >= W.r || !(s.gone = true))
  emit(g, 'wardBreak', p.x, p.z, { r: W.r }); freeze(g, 0.08); hitProps(g, { x: p.x, z: p.z, r: W.r }, 'ward', W.dmg)
  multi(g, areaHit(g, p.x, p.z, W.r, W.dmg, { source: 'ward', push: 6, power: 1.6 }), 'ward', p.x, p.z); return true
}
function breakShell(g) {
  const p = g.player, S = GEAR3.shell, r = g.rains.find((q) => !q.small && !q.mirror && lit(q) && dist(q, p) <= q.r)
  const w = r ? null : g.waves.find((q) => segDist(p.x, p.z, ...waveLine(q)) <= S.wave); if (!r && !w) return false // 火浪沒有圈：離浪頭兩公尺內
  const x = r ? r.x : p.x, z = r ? r.z : p.z, R = (r ? r.r : SKILLS.rain.r) + S.more
  if (r) g.rains = g.rains.filter((q) => q !== r); else { for (const q of g.waves) if (q.grp === w.grp) q.gone = true; g.waves = g.waves.filter((q) => !q.gone) }
  p.inv = Math.max(p.inv, S.inv); emit(g, 'shellBreak', x, z, { r: R }); freeze(g, 0.08)
  if (has(g, 'crown') && g.implodes.length < GEAR.crown.max) implode(g, x, z, Math.max(GEAR.crown.r, R), R, S.dmg, 'shell') // 灰燼冠：先吸再炸
  else shellBlast(g, x, z, R, S.dmg)
  if (combo(g, 'cloak+shell')) for (let i = 0; i < S.small.n; i++) { const a = (i / S.small.n) * 6.283 + 0.785; addRain(g, x + Math.sin(a) * S.small.at, z + Math.cos(a) * S.small.at, S.small.r, S.small.dur, false, true) } // 火甲
  return true
}
export function shellBlast(g, x, z, r, dmg) { hitProps(g, { x, z, r }, 'shell', dmg); multi(g, areaHit(g, x, z, r, dmg, { source: 'shell', push: 7, power: 3 }), 'shell', x, z) }

// ── 刻名刀 ──
const SPARK = { bolt: 1, recoil: 1, coffin: 1, beam: 1, tree: 1, rain: 1, wave: 1, storm: 1, burst: 1, ember: 1, volley: 1, brand: 1 }
export function carve(g, e, s = GEAR3.sigil.dur) { if (!alive(e)) return; if (!(e.sigil > 0)) emit(g, 'sigil', e.x, e.z, { id: e.id }); e.sigil = s }
/** 傷害算完後呼叫：刻著名字的被雷或火打到就引爆 */
export function popSigil(g, e, src) {
  const S = GEAR3.sigil; if (!SPARK[src]) return
  e.sigil = 0; e.sigilAt = g.t + S.again; emit(g, 'sigilBoom', e.x, e.z, { id: e.id, r: S.r })
  if (combo(g, 'fork+sigil')) for (const o of g.enemies) if (o !== e && alive(o) && !(o.sigil > 0) && !(o.sigilAt > g.t) && dist(o, e) <= S.spread + o.r) carve(g, o) // 連名：剛炸過的 4 秒內不再被傳染，免得一直燒一直炸
  hitProps(g, { x: e.x, z: e.z, r: S.r }, 'sigil', S.dmg); multi(g, areaHit(g, e.x, e.z, S.r, S.dmg, { source: 'sigil', push: 4, power: 2 }), 'sigil', e.x, e.z)
}

// ── 餓火 ──
export function feed(g, e) {
  const H = GEAR3.hunger; if (!has(g, 'hunger')) return
  for (const r of g.rains) if (!r.small && !r.mirror && lit(r) && dist(r, e) <= r.r + e.r * 0.5) {
    const top = (r.r0 ??= r.r) * H.max; if (r.r >= top) continue
    r.r = Math.min(top, r.r + H.r); r.dur += H.dur; emit(g, 'hungerGrow', r.x, r.z, { r: r.r })
  }
  for (const w of g.waves) if (segDist(e.x, e.z, ...waveLine(w)) < 1.4 + e.r) { // 火浪：推得更遠、更寬
    const top = (w.len0 ??= w.len) * H.max; if (w.len >= top) continue
    w.len = Math.min(top, w.len + 1); w.dur = w.len / GEAR.wave.v; if (!w.ring) w.w += H.r * 2; emit(g, 'hungerGrow', w.x, w.z, { r: w.w / 2 }); break
  }
}

// ── 啞唱班 ──
/** 全班朝準心放一輪 */
export function chorus(g) {
  const p = g.player, C = GEAR3.choir, T = g.thralls.filter((t) => !t.dead && t.hp > 0 && t.act !== 'spawn' && !t.leap); if (!T.length || g.chorusT > 0) return
  g.chorusT = C.gap; let x = 0, z = 0
  for (const t of T) {
    const to = { x: t.mirror ? -p.tx : p.tx, z: p.tz }, a = t.orbit ? angTo({ x: t.mirror ? -p.x : p.x, z: p.z }, t) : dist(t, to) > 0.5 ? angTo(t, to) : p.a; t.a = a // orbit：繞唱，往圈外放
    t.act = 'attack'; t.actT = 0; t.actDur = 0.45; t.bit = true; x += t.x / T.length; z += t.z / T.length
    g.chants.push({ id: id(g), x: t.x, z: t.z, px: t.x, pz: t.z, vx: Math.sin(a) * C.v, vz: Math.cos(a) * C.v, t: 0, dur: C.len / C.v, dmg: C.dmg * (t.giant ? t.scale * 1.6 : 1), big: t.giant, mirror: t.mirror })
  }
  emit(g, 'chant', x, z, { n: T.length })
}
function stepChoir(g) {
  if (g.chorusT > 0) g.chorusT = Math.max(0, g.chorusT - STEP)
  if (has(g, 'choir')) {
    g.chantT = Math.max(0, g.chantT - STEP)
    if (g.chantT <= 0 && g.thralls.some((t) => !t.dead && t.act !== 'spawn') && (g.enemies.some(alive) || g.arena.props.some((q) => q.kind === 'coffin' && !q.dead))) { chorus(g); g.chantT = GEAR3.choir.every * (g.thralls.some((t) => t.rage > 0) ? 0.5 : 1) }
  }
  if (!g.chants.length) return
  for (const c of g.chants) {
    c.t += STEP; c.px = c.x; c.pz = c.z; c.x += c.vx * STEP; c.z += c.vz * STEP; const r = GEAR3.choir.r * (c.big ? 1.8 : 1)
    if (c.t >= c.dur || Math.abs(c.x) > g.arena.hw || Math.abs(c.z) > g.arena.hh || g.arena.pillars.some((q) => dist(q, c) < q.r) || blocked(g, { x: c.px, z: c.pz }, c)) { c.gone = true; continue }
    const e = g.enemies.find((o) => alive(o) && segDist(o.x, o.z, c.px, c.pz, c.x, c.z) <= r + o.r)
    if (e) { c.gone = true; damage(g, e, c.dmg, { source: 'choir', sx: c.x - c.vx * 0.1, sz: c.z - c.vz * 0.1, push: 2, power: 1.2, mirror: c.mirror }); continue }
    if (hitProps(g, { x0: c.px, z0: c.pz, x1: c.x, z1: c.z, w: r * 0.5 }, 'choir', c.dmg)) c.gone = true
  }
  g.chants = g.chants.filter((c) => !c.gone)
}

export function initGear3(g) { const p = g.player; p.ward = 0; p.wardN = 0; p.wardT = 0; p.flashT = 0 }
export function stepGear3(g) {
  const p = g.player; rainShots(g)
  if (p.wardT > 0) p.wardT = Math.max(0, p.wardT - STEP)
  if (p.flashT > 0) p.flashT = Math.max(0, p.flashT - STEP)
  if (g.slowT > 0) g.slowT = Math.max(0, g.slowT - STEP)
  for (const e of g.enemies) if (e.sigil > 0) e.sigil = Math.max(0, e.sigil - STEP)
  stepChoir(g)
}
