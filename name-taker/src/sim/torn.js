// 菁英的名：名牌、撕、六種改招與倒影。規格 docs/torn.md，名稱與說明在 data.js 的 TORN。身上沒有名時不抽亂數、不領編號
import { TORN, TORN_CAP, CORES, SKILLS, KINDS, STEP } from './data.js'
import { id, emit, cast, dist, hyp, clamp, angTo, has, combo, isBoss, alive, areaHit, damage, hitProps, multi, freeze, segDist, confine, shove, inPit, dropWarns, steer } from './core.js'
import { addThrall, endThrall, dashEnded, limitAim, setAct } from './player.js'
import { ELITES, DOOR, clearSpot, isBossRoom } from './rooms.js'
import { MIRROR } from './tomb3.js'
import { cutLinks } from './tomb2.js'
import { rainEnd, leaveOrb } from './gear.js'
import { nail, burstNail } from './gear2.js'
import { carve, wardHits } from './gear3.js'
import { dropCoffin, queueRecoil, zapThrall } from './gear4.js'
import { slashed } from './boons.js'
import { COUNTER } from './gear3.js'
import { CORE, core, enrage, thrallCap, shedRelic, fillDash, raiseN } from './cores.js'

/** 全部數值 */
export const TEAR = {
  plate: { gap: 2.6, r: 1.4, hold: 0.9, use: 2, away: 2, heal: 8 },
  volley: { n: 9, dur: 0.75, walk: 0.8, v: 13, len: 13, r: 1.6, dmg: 21, hit: 0.3, meet: 0.75, sway: 0.05, box: 2 },
  brand: { range: 12, snap: 2, wait: 0.45, r: 2.2, dmg: 47, pull: 5 },
  pounce: { min: 2, max: 7.5, dur: 0.32, r: 2.6, dmg: 42, back: 20, stun: 0.7, safe: 0.18, up: 1.6, push: 2, refund: 0.5, refundMax: 1, echo: 20 },
  hounds: { n: 4, max: 6, life: 5, cd: 8, v: 9, seek: 14, reach: 0.9, dmg: 8, act: 0.3, bit: 0.14, cool: 0.6, wait: 0.4, range: 14, leap: 0.35, r: 1.4, land: 14, boom: 2, boomDmg: 12, mirror: 2 },
  bulwark: { len: 7, dur: 0.42, half: 1.3, front: 1.3, r: 2.4, at: 1.1, dmg: 40, back: 20, wall: 40, stun: 1.1, safe: 0.3, push: 5, shot: 1.5 },
  phalanx: { n: 3, max: 5, life: 8, gap: 1.3, hp: 3, r: 0.75, tick: 0.6, dmg: 8, wait: 0.45, len: 5, v: 11, march: 25, push: 5, shot: 0.35, mirror: 3 },
  // 整張撕下：蓋過上面同名的數值（stat 取用）
  whole: {
    volley: { n: 16, dur: 1.1, side: 0.5 }, // side：兩排離中線多遠
    brand: { wait2: 0.25, near: 6, off: 2.5, n2: 2, mul2: 0.7 },
    pounce: { wait2: 0.18, r2: 4.6, mul2: 0.6, push2: 7 },
    hounds: { n: 7, max: 9, r: 2, mirror: 4 },
    bulwark: { len: 10, dur: 0.52, r: 3.6 },
    phalanx: { n: 6, max: 10, rows: 2, rowGap: 1.1, mirror: 6 },
  },
  grudge: {
    ghoul: { lose: 0.8, king: 0.5, low: 25, eat: 0.5 },
    shield: { roll: 0, slow: 1.35 },
    caster: { every: 6.5, warn: 0.9, n: 3, fan: 0.26, in: 0.6 },
  },
}
/** 都算「斬行」的：破鐘罩、打斷抄錄、搶回名、撞開假身、打裂無面像 */
export const SLASH = { dash: 1, pounce: 1, bulwark: 1 }

// ── 身上的名 ──
/** 這一招現在換成哪個名；沒有＝null */
export const tornOf = (g, skill) => { for (const t of g.player.torn) if (TORN[t].skill === skill) return t; return null }
/** 這個名是不是整張撕下的 */
export const isWhole = (g, t) => g.player.whole.includes(t)
/** 這一招現在的數值：整張撕的蓋上去 */
export const stat = (g, k) => (isWhole(g, k) ? { ...TEAR[k], ...TEAR.whole[k] } : TEAR[k])
/** 現在纏著的是哪幾位（去重） */
export const grudgeOf = (g) => [...new Set(g.player.whole.map((t) => TORN[t].kind))]
const mainOf = (g) => CORES[g.player.core]?.skill
/** 醒著的裝備 */
export const awake = (g, r) => !g.player.mute.includes(r)
/** 重算睡著的裝備；剛睡著的把留在場上的東西收掉 */
function remute(g) { const p = g.player, was = p.mute; p.mute = [...new Set(p.torn.flatMap((t) => TORN[t].mute))]; for (const r of p.mute) if (!was.includes(r) && p.relics.includes(r)) shedRelic(g, r) }
/** 丟掉一個名：那招剩在場上的收掉，裝備醒來 */
export function loseTorn(g, t) {
  const p = g.player; if (!p.torn.includes(t)) return
  p.torn = p.torn.filter((q) => q !== t); if (isWhole(g, t)) { p.whole = p.whole.filter((q) => q !== t); regrudge(g) } emit(g, 'dropTorn', p.x, p.z, { id: t }); shed(g, TORN[t].skill); remute(g)
}
function shed(g, skill) {
  const p = g.player
  if (skill === 'rain') { p.volley = null; g.hexes = [] } else if (skill === 'bolt') { g.brands = []; p.charge = 0 } else if (skill === 'dash') { p.cd.dash.again = 0; g.gales = [] }
  else { p.cd.raise.again = 0; for (const o of g.thralls) if (o.form) endThrall(g, o) }
  if (skill === 'raise') setRaise(g)
}
const setRaise = (g) => { const p = g.player; p.cd.raise.dur = tornOf(g, 'raise') === 'hounds' ? TEAR.hounds.cd : p.core === 'lead' ? CORE.lead.cd : SKILLS.raise.cd }
/** quiet：帶進場的；whole：整張撕下 */
export function gainTorn(g, t, quiet, whole) {
  const p = g.player, T = Object.hasOwn(TORN, t ?? '') ? TORN[t] : null; if (!T || T.skill === mainOf(g) || p.torn.includes(t) || p.torn.length >= TORN_CAP || tornOf(g, T.skill)) return false
  shed(g, T.skill); p.torn = [...p.torn, t]; if (whole) { p.whole = [...p.whole, t]; regrudge(g) } remute(g); setRaise(g)
  const c = p.cd[T.skill]; if (T.skill === 'dash') { fillDash(p); c.again = 0 } else { c.t = 0; if (c.max) c.n = c.max; if ('again' in c) c.again = 0 }
  if (!quiet) emit(g, 'torn', p.x, p.z, { id: t, ...(whole ? { whole: true } : null) }); return true
}
/** 拿到流派核心：主力招不能是撕來的 */
export function coreTorn(g) { const t = tornOf(g, mainOf(g)); if (t) loseTorn(g, t); setRaise(g) }
/** 那個菁英的兩種刻法（不改狀態） */
export function tearOptions(g, kind) {
  const p = g.player
  return Object.values(TORN).filter((T) => T.kind === kind).map((T) => {
    const why = T.skill === mainOf(g) ? 'core' : p.torn.includes(T.id) ? 'have' : null
    return { id: T.id, ok: !why, why, replaces: why ? null : tornOf(g, T.skill), mute: p.relics.filter((r) => T.mute.includes(r)) }
  })
}

// ── 誰守這間 ──
const PERM = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
/** 第 n 間的菁英：先排這一輪還沒遇到的；slot 0／1＝左右門。只看種子與間數，不抽亂數 */
export function eliteOf(g, slot = 0, n = g.wave) {
  const L = Object.keys(ELITES), h = (Math.imul((g.seed | 0) ^ 0x5bd1e995, 0x9E3779B1) ^ Math.imul(n, 0x85EBCA6B)) >>> 0, order = PERM[(h >>> 7) % 6].map((i) => L[i]), turn = g.met.slice(g.met.length - (g.met.length % 3))
  return [...order.filter((k) => !turn.includes(k)), ...turn][slot % 3]
}

// ── 名牌 ──
/** 菁英死了（kill 與 fall 呼叫） */
export function dropPlate(g, e) {
  const king = isBossRoom(g.room.id); if (king && g.tomb === 3) return // 守靈在最後一位王那裡叫來的：沒有下一間，不掉牌
  const o = { x: e.x, z: e.z }; for (let i = 0; i < 3; i++) confine(g, o, 0.6)
  g.plates = [{ id: `plate${g.wave}${king ? 'k' : ''}`, kind: e.kind, x: o.x, z: o.z, t: 0, near: 0, ready: false }]; emit(g, 'plateDrop', o.x, o.z, { kind: e.kind })
}
/** 清完了：移到戰利品那一列下方 */
function readyPlate(g, q) {
  const D = g.drops, p = g.player, at = D.length ? { x: D.reduce((s, d) => s + d.x, 0) / D.length, z: D[0].z + 3 } : { x: p.x, z: p.z + 2.2 }; let best = null, bd = 1e9
  for (let x = -13; x <= 13; x += 0.5) for (let z = -7; z <= 9.5; z += 0.5) {
    const d = hyp(x - at.x, z - at.z) + (D.length && z < D[0].z ? 3 : 0) + Math.max(0, z - 5) * 3 /* 太靠南會被招式列壓住 */; if (d >= bd || !clearSpot(g, x, z) || D.some((o) => hyp(o.x - x, o.z - z) < TEAR.plate.gap)) continue
    bd = d; best = { x, z }
  }
  if (best) { q.x = best.x; q.z = best.z } q.ready = true; q.t = q.near = 0; emit(g, 'plateReady', q.x, q.z, { kind: q.kind })
}
/** 每一步（撿掉落物與開門之前） */
export function stepPlates(g) {
  const p = g.player, P = TEAR.plate, on = g.phase === 'relic' || g.phase === 'door'; let ask = null
  for (const q of g.plates) {
    q.t += STEP; if (!on) continue
    if (!q.ready) { if (!g.lootAt && !g.drops.some((d) => d.core)) readyPlate(g, q); continue } // 核心先選，才知道哪一招撕不得
    const d = dist(p, q); if (q.snub) { q.near = 0; if (d > P.away) q.snub = false; else if (!(p.buf.use > 0)) continue }
    if (!q.snub) q.near = d < P.r ? Math.min(1, q.near + STEP / P.hold) : Math.max(0, q.near - STEP * 3)
    if (q.near >= 1) ask = q
    else if (p.buf.use > 0 && d < P.use && !g.drops.some((o) => dist(o, p) < Math.min(2, d)) && !(g.phase === 'door' && g.doors.some((o) => dist(o, p) < Math.min(DOOR.r + 0.6, d)))) ask = q
  }
  if (ask) { ask.near = 0; p.buf.use = 0; p.charge = 0; g.tear = { plate: ask, kind: ask.kind }; emit(g, 'tearAsk', ask.x, ask.z, { kind: ask.kind }) }
}
/** 整個停住等玩家選 */
export function stepTear(g, cmd) {
  const c = cmd.tear, p = g.player, { plate, kind } = g.tear; if (!c) return
  if (c === 'back') plate.snub = true; else {
    const o = tearOptions(g, kind).find((q) => q.id === c.id); if (!o?.ok) return
    const out = o.replaces || (p.torn.length >= TORN_CAP ? c.drop : null); if (p.torn.length >= TORN_CAP && !p.torn.includes(out)) return
    if (out) loseTorn(g, out); gainTorn(g, o.id, false, !!(c.whole && g.whole)); p.hp = Math.min(p.hpMax, p.hp + TEAR.plate.heal); g.plates = g.plates.filter((q) => q !== plate)
  }
  g.tear = null; for (const k in p.buf) p.buf[k] = 0
}

// ── 唸彈 ──
export function castVolley(g) {
  const p = g.player, V = stat(g, 'volley'), box = has(g, 'coffin'); setAct(p, 'rain', V.dur); cast(g, 'rain')
  if (box) { const at = limitAim(p, SKILLS.rain.range); dropCoffin(g, at.x, at.z, false) }
  p.volley = { n: 0, t: 0, max: V.n - (box ? V.box : 0) }
}
function spit(g, s, last) {
  const p = g.player, V = stat(g, 'volley'), k = p.volley.n % 2 ? 1 : -1, a = s * (angTo(p, { x: p.tx, z: p.tz }) + (V.side ? 0 : k > 0 ? V.sway : -V.sway)), w = (V.side || 0) * k * s, x = s * p.x + Math.sin(a) * 0.6 + Math.cos(a) * w, z = p.z + Math.cos(a) * 0.6 - Math.sin(a) * w
  const h = { id: id(g), x, z, px: x, pz: z, a, t: 0, ...(s < 0 ? { mirror: true } : null), ...(last ? { last } : null) }; g.hexes.push(h); emit(g, 'volleyShot', x, z, { id: h.id, a, ...(s < 0 ? { mirror: true } : null) })
}
function stepVolley(g) {
  const p = g.player, v = p.volley, V = stat(g, 'volley'); if (!v) return
  if (p.act !== 'rain' || p.dash || p.roll) { p.volley = null; return } // 翻滾、斬行、挨打都會打斷
  while (p.volley && v.t >= (v.n * V.dur) / V.n - 1e-6) { spit(g, 1, v.n === v.max - 1); if (g.mirror) spit(g, -1, false); if (++v.n >= v.max) p.volley = null }
  v.t += STEP
}
function hexBoom(g, h) {
  const V = TEAR.volley; h.gone = true; emit(g, 'volleyBoom', h.x, h.z, { r: V.r, ...(h.mirror ? { mirror: true } : null) })
  if (!h.mirror) hitProps(g, { x: h.x, z: h.z, r: V.r }, 'volley', V.dmg)
  areaHit(g, h.x, h.z, V.r, V.dmg * (h.mirror ? MIRROR : 1), { source: 'volley', sx: h.px - Math.sin(h.a) * 0.5, sz: h.pz - Math.cos(h.a) * 0.5, push: 1.5, power: 1.5, mirror: h.mirror }) // 從飛來的方向算，盾正面擋得住
}
function stepHexes(g) {
  const V = TEAR.volley, A = g.arena; let pop = false
  for (const h of g.hexes) {
    h.t += STEP; h.px = h.x; h.pz = h.z; h.x += Math.sin(h.a) * V.v * STEP; h.z += Math.cos(h.a) * V.v * STEP
    const s = g.shots.find((o) => !o.gone && segDist(o.x, o.z, h.px, h.pz, h.x, h.z) < V.meet); if (s) { s.gone = pop = h.gone = true; emit(g, 'shotBurst', s.x, s.z, { n: 1, src: 'volley' }) }
    else if (g.enemies.some((e) => alive(e) && segDist(e.x, e.z, h.px, h.pz, h.x, h.z) <= V.hit + e.r) || g.shades.some((k) => !k.dead && dist(k, h) <= k.r + V.hit) || A.pillars.some((q) => dist(q, h) < q.r) || A.props.some((q) => !q.dead && q.kind !== 'lamp' && dist(q, h) < q.r + V.hit)) hexBoom(g, h)
    else if (h.t * V.v >= V.len || Math.abs(h.x) > A.hw || Math.abs(h.z) > A.hh) h.gone = true
    if (h.gone && h.last) rainEnd(g, clamp(h.x, -A.hw + 1, A.hw - 1), clamp(h.z, -A.hh + 1, A.hh - 1)) // 灰燼冠：最後一顆落下的地方
  }
  if (pop) g.shots = g.shots.filter((s) => !s.gone); g.hexes = g.hexes.filter((h) => !h.gone)
}
/** 聚殮：斬行之後，飛在半空的魂彈全部轉向終點 */
export function turnHexes(g, x, z) { for (const h of g.hexes) if (!h.mirror) h.a = angTo(h, { x, z }) }

// ── 咒圈 ──
export function castBrand(g) {
  const p = g.player, B = TEAR.brand, S = SKILLS.bolt, c = p.cd.bolt
  if (p.free) p.free = 0; else { c.n--; if (c.n === c.max - 1) c.t = c.dur }
  p.boltGap = S.gap; p.a = angTo(p, { x: p.tx, z: p.tz }); setAct(p, 'bolt', S.act); cast(g, 'bolt')
  const pets = has(g, 'rod') || core(g, 'lead') ? g.thralls.filter((t) => !t.dead && !t.mirror) : []; mark(g, limitAim(p, B.range), [...g.enemies.filter((e) => alive(e) && !e.veiled), ...pets], null)
}
function mark(g, at, L, mirror) {
  const B = TEAR.brand, A = g.arena; let b = null, bd = B.snap; for (const e of L) { const d = dist(e, at) - (e.nail > 0 ? 1 : 0); if (d < bd) { bd = d; b = e } }
  const q = { id: id(g), x: clamp((b || at).x, -A.hw, A.hw), z: clamp((b || at).z, -A.hh, A.hh), r: B.r, t: 0, dur: B.wait, ...mirror }; g.brands.push(q); emit(g, 'brandMark', q.x, q.z, { id: q.id, r: q.r, dur: q.dur, ...mirror })
}
/** 整張撕：旁邊人最多的兩處再炸；沒人就左右各一圈 */
function againBrand(g, q, m) {
  const W = TEAR.whole.brand, A = g.arena, me = m ? { x: -g.player.x, z: g.player.z } : g.player, a = dist(me, q) > 0.05 ? angTo(me, q) : 0, at = []
  const L = g.enemies.filter((e) => alive(e) && (m || !e.veiled) && dist(e, q) <= W.near && dist(e, q) > q.r * 0.7).map((e) => ({ x: e.x, z: e.z, n: g.enemies.filter((o) => alive(o) && dist(o, e) <= q.r + o.r).length, d: dist(e, q) })).sort((x, y) => y.n - x.n || x.d - y.d)
  for (const o of L) if (at.length < W.n2 && at.every((k) => dist(k, o) > q.r)) at.push(o)
  const S = [-1, 1].map((s) => ({ x: q.x + Math.cos(a) * W.off * s, z: q.z - Math.sin(a) * W.off * s })); if (at[0]) S.sort((x, y) => dist(y, at[0]) - dist(x, at[0]))
  for (const o of S) { if (at.length < W.n2 && at.every((k) => dist(k, o) > q.r)) at.push(o) }
  for (const o of at) g.brands.push({ id: id(g), x: clamp(o.x, -A.hw, A.hw), z: clamp(o.z, -A.hh, A.hh), r: q.r, t: 0, dur: W.wait2, mul: W.mul2, whole: true, ...m })
}
function stepBrands(g) {
  const B = TEAR.brand
  for (const q of g.brands) {
    q.t += STEP; if (q.t < q.dur - 1e-6) continue
    q.gone = true; const m = q.mirror ? { mirror: true } : null, lead = core(g, 'lead'), mul = (m ? MIRROR : 1) * (lead ? CORE.lead.bolt : 1) * (q.mul || 1); emit(g, 'brandBoom', q.x, q.z, { r: q.r, ...(q.whole ? { whole: true } : null), ...m })
    if (!q.whole && isWhole(g, 'brand')) againBrand(g, q, m)
    if (!m) hitProps(g, { x: q.x, z: q.z, r: q.r }, 'brand', B.dmg * (q.mul || 1))
    const L = g.enemies.filter((e) => alive(e) && dist(e, q) <= q.r + e.r).sort((a, b) => dist(a, q) - dist(b, q)), pinned = m || q.whole ? [] : L.filter((e) => e.nail > 0); let n = 0
    for (const e of L) if (damage(g, e, B.dmg * mul, { source: 'brand', sx: q.x, sz: q.z, push: -Math.min(B.pull, dist(e, q) * 4), power: 1.8, mirror: q.mirror }) > 0) n++
    for (const s of g.shots) if (dist(s, q) <= q.r) { s.gone = true; emit(g, 'shotBurst', s.x, s.z, { n: 1, src: 'brand' }) }
    g.shots = g.shots.filter((s) => !s.gone); multi(g, n, 'brand', q.x, q.z); if (m || q.whole) continue
    for (const e of pinned) burstNail(g, e); const first = L.find(alive); if (first) nail(g, first)
    if (has(g, 'rod')) { const rung = new Set(); for (const t of [...g.thralls]) if (!t.dead && dist(t, q) <= q.r + 0.4 && !rung.has(t.id)) zapThrall(g, t, rung) }
    if (lead) for (const t of g.thralls) if (!t.dead && dist(t, q) <= q.r + 0.4) enrage(g, t)
    if (L.length && has(g, 'orb')) leaveOrb(g, q); if (n && has(g, 'recoil')) queueRecoil(g, [{ x: q.x, z: q.z }]); wardHits(g, n)
  }
  g.brands = g.brands.filter((q) => !q.gone)
}

// ── 撲咬與頂盾：都走 p.dash，用 kind 分 ──
const light = (e) => !isBoss(e) && !e.elite
function cancel(g, e) { e.leap = null; e.y = 0; e.move = null; dropWarns(g, e.id) }
function daze(g, e, s) { if (isBoss(e) || !alive(e) || e.stun >= s) return; cancel(g, e); e.stun = s; setAct(e, 'stun', s) }
/** 撲咬落在哪：谷、柱、機關上就移到最近站得住的地方 */
function landing(g, x, z) {
  const p = g.player, A = g.arena, o = { x: clamp(x, -A.hw + 0.5, A.hw - 0.5), z: clamp(z, -A.hh + 0.5, A.hh - 0.5) }; for (let i = 0; i < 4; i++) confine(g, o, 0.46)
  return inPit(g, o.x, o.z) ? { x: p.x, z: p.z } : o
}
export function startTorn(g, kind, home, back) {
  const p = g.player, T = stat(g, kind), far = hyp(p.tx - p.x, p.tz - p.z); let a = far > 0.05 ? angTo(p, { x: p.tx, z: p.tz }) : p.a
  if (back && dist(p, home) > 0.05) a = angTo(p, home)
  const d = { kind, x0: p.x, z0: p.z, dx: Math.sin(a), dz: Math.cos(a), t: 0, dur: T.dur, back, hit: new Set(), n: 0, thr: new Set(), wall: null, up: 0 }; p.a = a; p.back = 0; p.dash = d
  if (kind === 'pounce') {
    const l = back ? dist(p, home) : clamp(far, T.min, T.max), to = back ? landing(g, home.x, home.z) : landing(g, p.x + d.dx * l, p.z + d.dz * l); d.x1 = to.x; d.z1 = to.z; d.len = dist(p, to); p.inv = Math.max(p.inv, T.dur + T.safe)
  } else { d.len = back ? Math.max(0.5, dist(p, home)) : T.len; d.held = [new Set(), new Set()]; d.most = 0; if (back) d.dur = Math.max(0.1, (T.dur * d.len) / T.len) }
  setAct(p, 'dash', d.dur); cast(g, 'dash')
  if (kind === 'pounce') emit(g, 'pounceStart', p.x, p.z, { x1: d.x1, z1: d.z1, dur: d.dur }); else emit(g, 'bulwarkStart', p.x, p.z, { a })
  if (has(g, 'boots')) { d.wall = { id: id(g), x1: p.x, z1: p.z, x2: p.x, z2: p.z, t: 0, dur: 4, charged: 0 }; g.walls.push(d.wall) }
}
/** 這一步走完了就回傳 true（player.js 接著做斬行共用的收尾） */
export function stepTornDash(g) {
  const p = g.player, d = p.dash, ox = p.x, oz = p.z; d.t = Math.min(d.dur, d.t + STEP); if (d.dur - d.t < 1e-6) d.t = d.dur
  const k = d.t / d.dur; let over = k >= 1
  if (d.kind === 'pounce') {
    p.x = d.x0 + (d.x1 - d.x0) * k; p.z = d.z0 + (d.z1 - d.z0) * k; p.y = over ? 0 : Math.sin(k * Math.PI) * TEAR.pounce.up; p.vx = (p.x - ox) / STEP; p.vz = (p.z - oz) / STEP
    if (over) { d.n = land(g, p.x, p.z, d.dx, d.dz, d.hit, d.back ? TEAR.pounce.back : TEAR.pounce.dmg, 1, !d.back); if (g.mirror) land(g, -p.x, p.z, -d.dx, d.dz, new Set(), TEAR.pounce.dmg * MIRROR, -1) }
  } else {
    const v = d.len / d.dur, A = g.arena, L = A.hw - 0.45, H = A.hh - 0.45, nx = ox + d.dx * v * STEP, nz = oz + d.dz * v * STEP; p.vx = d.dx * v; p.vz = d.dz * v
    const wall = Math.abs(nx) > L || Math.abs(nz) > H || solid(g, nx, nz, 0.45, d); if (!wall) { p.x = nx; p.z = nz } else { p.x = clamp(nx, -L, L); p.z = clamp(nz, -H, H); if (solid(g, p.x, p.z, 0.45, d)) { p.x = ox; p.z = oz } }
    hitProps(g, { x0: ox, z0: oz, x1: p.x, z1: p.z, w: 0.6 }, 'bulwark', d.back ? TEAR.bulwark.back : TEAR.bulwark.dmg); const stuck = ram(g, 1); if (g.mirror) ram(g, -1)
    if (d.held[0].size > d.most) { d.most = d.held[0].size; emit(g, 'bulwarkPush', p.x + d.dx, p.z + d.dz, { n: d.most }) }
    if (wall || stuck) over = true
    if (over) { d.n = bash(g, 1, wall || stuck === 2); if (g.mirror) bash(g, -1, wall) }
  }
  if (d.wall) { d.wall.x2 = p.x; d.wall.z2 = p.z }
  return over
}
/** 前面是柱子或機關嗎（面朝它才算；貼著背後的不算） */
function solid(g, x, z, r, d, s = 1) { for (const L of [g.arena.pillars, g.arena.props]) for (const q of L) if ((!q.dead || q.kind === 'lamp') && hyp(q.x - x, q.z - z) < q.r + r && (q.x - x) * s * d.dx + (q.z - z) * d.dz > 0) return true; return false }
/** 撲咬落地 */
function land(g, x, z, dx, dz, hit, dmg, s, refund) {
  const p = g.player, T = TEAR.pounce, m = s < 0 ? { mirror: true } : null; let n = 0, met = false
  if (g.links.length && !m) { const d = p.dash; cutLinks(g, d.x0, d.z0, x, z); cutLinks(g, x - T.r, z, x + T.r, z); cutLinks(g, x, z - T.r, x, z + T.r) }
  for (const e of g.enemies) if (alive(e) && dist(e, { x, z }) <= T.r + e.r) {
    hit.add(e.id); if (!(damage(g, e, dmg, { source: 'pounce', sx: x, sz: z, push: T.push, power: 2.2, ...m }) > 0)) continue
    n++; met = true; if (!m && has(g, 'sigil')) carve(g, e); if (light(e)) daze(g, e, T.stun)
    if (e.dead && refund) { const k = Math.min(T.refund, T.refundMax - p.back); if (k > 0) { p.back += k; p.cd.dash.t = Math.max(0, p.cd.dash.t - k) } }
  }
  emit(g, 'pounceLand', x, z, { r: T.r, ...m }); if (isWhole(g, 'pounce')) { const W = TEAR.whole.pounce; g.gales.push({ x, z, t: 0, dur: W.wait2, r: W.r2, dmg: dmg * W.mul2, hit: new Set(hit), ...m }) } if (m) return n
  hitProps(g, { x0: x - dx * 0.6, z0: z - dz * 0.6, x1: x, z1: z, w: T.r }, 'pounce', dmg); freeze(g, 0.04); if (met) slashed(p); return n
}
/** 整張撕的撲咬：落地之後再往外掀一圈，中間打過的不再算 */
function stepGales(g) {
  const W = TEAR.whole.pounce
  for (const q of g.gales) {
    q.t += STEP; if (q.t < q.dur - 1e-6) continue
    q.gone = true; const m = q.mirror ? { mirror: true } : null; let n = 0; emit(g, 'pounceWave', q.x, q.z, { r: q.r, ...m })
    for (const e of g.enemies) if (alive(e) && !q.hit.has(e.id) && dist(e, q) <= q.r + e.r && damage(g, e, q.dmg, { source: 'pounce', sx: q.x, sz: q.z, push: W.push2, power: 2.2, ...m }) > 0) n++
    if (!m) hitProps(g, { x: q.x, z: q.z, r: q.r }, 'pounce', q.dmg); multi(g, n, 'pounce', q.x, q.z)
  }
  g.gales = g.gales.filter((q) => !q.gone)
}
/** 遲來的影：影子照樣撲下來 */
export function echoPounce(g, s, hit) {
  const T = TEAR.pounce, dmg = T.echo * s.mul; let n = 0
  for (const e of g.enemies) if (alive(e) && hyp(e.x - s.x1, e.z - s.z1) <= T.r + e.r) { hit.add(e.id); if (damage(g, e, dmg, { source: 'pounce', sx: s.x1, sz: s.z1, push: T.push, power: 2 }) > 0) { n++; if (has(g, 'sigil')) carve(g, e) } }
  hitProps(g, { x0: s.x1 - Math.sin(s.a) * 0.6, z0: s.z1 - Math.cos(s.a) * 0.6, x1: s.x1, z1: s.z1, w: T.r }, 'pounce', dmg); return n
}
/** 頂盾的每一步：前面的人推著走。回傳 1＝頂到王、2＝推到牆、0＝還能走 */
function ram(g, s) {
  const p = g.player, d = p.dash, T = TEAR.bulwark, x = s * p.x, z = p.z, dx = s * d.dx, dz = d.dz, v = d.len / d.dur, held = d.held[s > 0 ? 0 : 1], m = s < 0; let stop = 0
  if (!m) { if (g.links.length) cutLinks(g, p.px, p.pz, x + dx * 0.6, z + dz * 0.6); for (const o of g.shots) { const f = (o.x - x) * dx + (o.z - z) * dz; if (f > -0.2 && dist(o, p) < T.shot) { o.gone = true; emit(g, 'shotBurst', o.x, o.z, { n: 1, src: 'bulwark' }) } } }
  for (const e of g.enemies) {
    if (!alive(e) || (e.veiled && !m)) continue
    const ex = e.x - x, ez = e.z - z, f = ex * dx + ez * dz, l = Math.abs(ex * dz - ez * dx); if (f < -0.3 || f > T.front + e.r || l > T.half + e.r * 0.5) continue
    if (isBoss(e)) { stop ||= 1; continue }
    if (e.shieldUp || e.stone >= 0.5) damage(g, e, 1, { source: 'bulwark', sx: x, sz: z, push: 0, noCrit: true, mirror: m || undefined })
    if (!alive(e)) continue
    held.add(e.id); if (e.act !== 'stun' && e.act !== 'spawn') { cancel(g, e); setAct(e, 'hurt', 0.3) }
    const want = T.front * 0.8 + e.r - f, go = Math.max(0, Math.min(want, v * STEP * 1.6)); if (go <= 0) continue
    const bx = e.x, bz = e.z; if (!shove(g, e, dx * go, dz * go)) continue
    e.pinT = (e.x - bx) * dx + (e.z - bz) * dz < go * 0.3 ? g.t : 0; if (e.pinT && f < e.r + 0.55) stop = 2
  }
  return stop
}
/** 砸開 */
function bash(g, s, wall) {
  const p = g.player, d = p.dash, T = stat(g, 'bulwark'), m = s < 0 ? { mirror: true } : null, dx = s * d.dx, dz = d.dz, x = s * p.x + dx * T.at, z = p.z + dz * T.at, A = g.arena, base = d.back ? T.back : T.dmg; let n = 0, met = false
  const pressed = (e) => e.pinT >= g.t - 0.05 || (wall && (Math.abs(e.x) > A.hw - e.r - 0.9 || Math.abs(e.z) > A.hh - e.r - 0.9 || [...A.pillars, ...A.props].some((q) => (!q.dead || q.kind === 'lamp') && dist(q, e) < q.r + e.r + 0.9)))
  for (const e of g.enemies) if (alive(e) && dist(e, { x, z }) <= T.r + e.r) {
    const sq = !isBoss(e) && pressed(e); if (!m) d.hit.add(e.id)
    if (damage(g, e, (base + (sq ? T.wall : 0)) * (m ? MIRROR : 1), { source: 'bulwark', sx: x - dx * 2, sz: z - dz * 2, push: sq ? 0 : T.push, power: 2.4, noCrit: true, ...m }) > 0) { n++; met = true; if (!m && has(g, 'sigil')) carve(g, e) }
    if (!e.veiled || m) daze(g, e, T.stun)
  }
  emit(g, 'bulwarkBash', x, z, { r: T.r, wall: !!wall, ...m }); if (m) return n
  p.inv = Math.max(p.inv, T.safe) // 砸開後站穩的那一下
  hitProps(g, { x0: p.x, z0: p.z, x1: p.x + dx * 1.6, z1: p.z + dz * 1.6, w: 1.2 }, 'bulwark', base); freeze(g, wall ? 0.08 : 0.04); if (met) slashed(p); return n
}
/** 頂盾衝著的時候，正面來的打不痛（core 的 hurtPlayer 呼叫） */
export function shielded(g, x, z) { const p = g.player, d = p.dash, ex = x - p.x, ez = z - p.z; if (!d || d.kind !== 'bulwark' || (hyp(ex, ez) > 0.3 && ex * d.dx + ez * d.dz < 0)) return false; emit(g, 'bulwarkBlock', p.x, p.z); return true }

// ── 屍犬與屍盾 ──
export function raiseTorn(g, kind) {
  const p = g.player, S = SKILLS.raise, T = stat(g, kind), at = limitAim(p, S.range); setAct(p, 'raise', S.act); cast(g, 'raise')
  const less = S.n - raiseN(g), L = g.corpses.filter((c) => !isBoss(c) && !c.used && c.t < c.dur - 0.5 && dist(c, at) < 4).sort((a, b) => dist(a, at) - dist(b, at)).slice(0, T.max - T.n), n = T.n + L.length - less
  for (const c of L) c.used = true
  emit(g, 'raise', at.x, at.z, { n }); const ids = rise(g, kind, at, n, L, false); if (kind === 'phalanx') emit(g, 'phalanx', at.x, at.z, { ids })
  p.cd.raise.again = T.life
  while (g.thralls.filter((t) => !t.dead && !t.mirror).length > Math.max(thrallCap(g), isWhole(g, kind) ? T.max : 0)) endThrall(g, g.thralls.find((t) => !t.dead && !t.mirror))
}
function rise(g, kind, at, n, L, mirror) {
  const p = g.player, T = stat(g, kind), rows = T.rows || 1, per = Math.ceil(n / rows), me = { x: mirror ? -p.x : p.x, z: p.z }, a = dist(me, at) > 0.05 ? angTo(me, at) : (mirror ? -1 : 1) * p.a, ids = []
  for (let i = 0; i < n; i++) {
    const c = kind === 'hounds' ? L[i] : null, q = (i / n) * 6.283 + 0.6, row = Math.floor(i / per), m = Math.min(per, n - row * per), k = (i % per - (m - 1) / 2) * TEAR.phalanx.gap, b = row * (T.rowGap || 0)
    const t = addThrall(g, c ? c.x : kind === 'hounds' ? at.x + Math.sin(q) * 1.2 : at.x + Math.cos(a) * k - Math.sin(a) * b, c ? c.z : kind === 'hounds' ? at.z + Math.cos(q) * 1.2 : at.z - Math.sin(a) * k - Math.cos(a) * b)
    t.a = a; t.dur = T.life; t.act = 'spawn'; t.march = 0; if (mirror) t.mirror = true
    if (kind === 'hounds') { t.form = 'hound'; t.hp = 1e9 } else { t.form = 'phalanx'; t.hp = SKILLS.raise.hp * T.hp; t.face = a; t.bites = new Map() }
    ids.push(t.id)
  }
  return ids
}
/** 再按一次現在有用嗎 */
export const againReady = (g) => { const k = tornOf(g, 'raise'); return !!k && g.player.cd.raise.again > 0 && g.player.cd.raise.again <= TEAR[k].life - TEAR[k].wait }
export function raiseAgain(g) {
  const p = g.player, k = tornOf(g, 'raise'), T = g.thralls.filter((t) => t.form && !t.dead); setAct(p, 'raise', 0.22)
  if (k === 'hounds') { const H = TEAR.hounds
    for (const m of [false, true]) { const L = T.filter((t) => t.form === 'hound' && !t.mirror === !m), at = limitAim(p, H.range), A = { x: m ? -at.x : at.x, z: at.z }; L.forEach((t, i) => leapTo(g, t, A, i, L.length)) }
    if (has(g, 'leash')) emit(g, 'leash', p.x, p.z, { n: T.length, tx: p.tx, tz: p.tz })
  } else for (const m of [false, true]) {
    const L = T.filter((t) => t.form === 'phalanx' && !t.mirror === !m), F = TEAR.phalanx; if (!L.length) continue
    const c = { x: L.reduce((s, t) => s + t.x, 0) / L.length, z: L.reduce((s, t) => s + t.z, 0) / L.length }, to = { x: m ? -p.tx : p.tx, z: p.tz }, a = dist(c, to) > 0.8 ? angTo(c, to) : L[0].face, hit = new Set()
    for (const t of L) { t.march = F.len / F.v; t.face = t.a = a; t.ran = hit; setAct(t, 'attack', t.march) } emit(g, 'phalanxMarch', c.x, c.z, { a, ...(m ? { mirror: true } : null) })
  }
  p.cd.raise.again = 0
}
function leapTo(g, t, at, i, n) {
  const q = i * 2.4, k = n > 1 ? 0.9 : 0, to = { x: at.x + Math.sin(q) * k, z: at.z + Math.cos(q) * k }; for (let j = 0; j < 3; j++) confine(g, to, 0.4)
  t.leap = { x0: t.x, z0: t.z, x1: to.x, z1: to.z, t: 0, hit: new Set() }; if (dist(t, to) > 0.05) t.a = angTo(t, to); setAct(t, 'attack', TEAR.hounds.leap); emit(g, 'houndLeap', t.x, t.z, { id: t.id, x1: to.x, z1: to.z, ...(t.mirror ? { mirror: true } : null) })
}
/** 屍犬、屍盾的每一步（stepThralls 呼叫，代替亡僕平常的走法） */
export function stepForm(g, t) { if (t.form === 'hound') stepHound(g, t); else stepShieldman(g, t) }
function stepHound(g, t) {
  const H = stat(g, 'hounds'), p = g.player, mul = t.mirror ? MIRROR : 1; t.hp = 1e9
  if (t.leap) {
    const l = t.leap, ox = t.x, oz = t.z; l.t = Math.min(H.leap, l.t + STEP); const k = l.t / H.leap; t.x = l.x0 + (l.x1 - l.x0) * k; t.z = l.z0 + (l.z1 - l.z0) * k
    if (has(g, 'leash')) for (const e of g.enemies) if (alive(e) && !l.hit.has(e.id) && segDist(e.x, e.z, ox, oz, t.x, t.z) <= 0.9 + e.r) { l.hit.add(e.id); damage(g, e, H.dmg * mul, { source: 'hound', sx: ox - Math.sin(t.a), sz: oz - Math.cos(t.a), push: 11, power: 2, over: true, mirror: t.mirror }) } // 牽魂索：沿路撞飛
    if (k < 1 - 1e-6) return
    t.leap = null; setAct(t, 'idle', 0); t.cool = 0.15; confine(g, t, 0.4); emit(g, 'houndBite', t.x, t.z, { id: t.id, r: H.r, ...(t.mirror ? { mirror: true } : null) })
    if (!t.mirror) hitProps(g, { x: t.x, z: t.z, r: H.r }, 'hound', H.land); areaHit(g, t.x, t.z, H.r, H.land * mul, { source: 'hound', push: 3, power: 1.8, over: true, mirror: t.mirror })
    if (combo(g, 'leash+mask')) endThrall(g, t); return
  }
  if (t.act === 'attack' && t.actT < t.actDur) {
    if (!t.bit && t.actT > H.bit) { t.bit = true; const o = g.enemies.find((q) => q.id === t.target); if (o && alive(o) && dist(o, t) < o.r + 1.5) damage(g, o, H.dmg * mul, { source: 'hound', sx: t.x, sz: t.z, push: 1, dot: true /* 普通咬不打斷敵人，撲的那一下才會 */, mirror: t.mirror }) } return
  }
  const ax = t.mirror ? -p.tx : p.tx, az = p.tz; let e = null, bs = 1e9
  for (const o of g.enemies) if (alive(o) && !(o.veiled && !t.mirror)) { const d = dist(o, t); if (d > H.seek) continue; const s = hyp(o.x - ax, o.z - az) + d * 0.3; if (s < bs) { bs = s; e = o } }
  let want = 'idle'; const go = (to, v) => { want = 'walk'; const w = steer(g, t, to, 0.4); t.a = angTo(t, w); t.x += Math.sin(t.a) * v * STEP; t.z += Math.cos(t.a) * v * STEP }
  if (e) { const d = dist(e, t) - e.r; if (d < H.reach) { t.a = angTo(t, e); if (t.cool <= 0) { setAct(t, 'attack', H.act); t.cool = H.cool; t.bit = false; t.target = e.id; return } } else go(e, H.v) } else { const q = { x: t.mirror ? -p.x : p.x, z: p.z }; if (dist(t, q) > 3) go(q, 6) }
  for (const o of g.thralls) if (o !== t && !o.dead) { const d = dist(o, t); if (d < 0.8 && d > 1e-4) { t.x += ((t.x - o.x) / d) * 0.03; t.z += ((t.z - o.z) / d) * 0.03 } }
  confine(g, t, 0.4); if (t.act !== want) setAct(t, want, 0)
}
function stepShieldman(g, t) {
  const F = TEAR.phalanx, mul = t.mirror ? MIRROR : 1, dx = Math.sin(t.face), dz = Math.cos(t.face), on = t.march > 0
  for (const s of g.shots) if (!s.gone && dist(s, t) < 0.85) { s.gone = true; t.hp -= s.dmg * F.shot; emit(g, 'vigilBlock', s.x, s.z, { id: t.id }) }
  if (on) { t.march = Math.max(0, t.march - STEP); t.x += dx * F.v * STEP; t.z += dz * F.v * STEP; confine(g, t, 0.4); t.a = t.face; if (!t.mirror) hitProps(g, { x: t.x, z: t.z, r: 0.9 }, 'phalanx', F.march) } else { confine(g, t, 0.4); if (!(t.act === 'attack' && t.actT < t.actDur) && t.act !== 'idle') { setAct(t, 'idle', 0); t.a = t.face } }
  for (const e of g.enemies) {
    if (!alive(e) || (e.veiled && !t.mirror)) continue
    const ex = e.x - t.x, ez = e.z - t.z, q = hyp(ex, ez), R = F.r + e.r + (on ? 0.35 : 0); if (q > R + 0.1) continue
    const from = { source: 'phalanx', sx: t.x - dx, sz: t.z - dz, mirror: t.mirror }
    if (on && !t.ran.has(e.id)) { t.ran.add(e.id); damage(g, e, F.march * mul, { ...from, push: F.push, power: 2 }); if (alive(e) && !isBoss(e) && e.act !== 'stun' && e.act !== 'spawn') { cancel(g, e); setAct(e, 'hurt', 0.35) } }
    else if (!(t.bites.get(e.id) > g.t)) { t.bites.set(e.id, g.t + F.tick - 1e-6); damage(g, e, F.dmg * mul, { ...from, push: 0, dot: true }) }
    if (!alive(e) || isBoss(e) || q >= R) continue
    if (on) shove(g, e, dx * F.v * STEP * 1.1, dz * F.v * STEP * 1.1); else { const k = (R - q) / (q || 1); e.x += (q > 1e-6 ? ex : dx) * k; e.z += (q > 1e-6 ? ez : dz) * k; confine(g, e, e.r) } // 擋路：推開，不推下谷
  }
}

// ── 倒影 ──
/** 倒影出同一招（tomb3.js 的 mirrorCast 呼叫；x、z、a 是倒影的）。撲咬與頂盾在 stepTornDash 一起做，唸彈在 stepVolley */
export function mirrorTorn(g, kind, aim) {
  const M = { mirror: true }
  if (kind === 'brand') mark(g, aim(TEAR.brand.range), g.enemies.filter(alive), M)
  else if (kind === 'hounds' || kind === 'phalanx') rise(g, kind, aim(SKILLS.raise.range), stat(g, kind).mirror, [], true)
}

// ── 整張撕下的怨 ──
/** 〈不退〉：翻滾少一格、回得慢。改之前的數字記在 p.rust，丟掉名就還原 */
export function unrust(g) { const p = g.player, c = p.cd.roll, R = p.rust; if (!R) return; p.rust = null; c.max += R.cut; c.dur = R.dur }
export function rust(g) {
  const p = g.player, c = p.cd.roll, G = TEAR.grudge.shield; if (p.rust || !grudgeOf(g).includes('shield')) return
  p.rust = { cut: Math.min(G.roll, c.max - 1), dur: c.dur }; c.max -= p.rust.cut; c.dur *= G.slow; if (c.n >= c.max) { c.n = c.max; c.t = 0 }
}
function regrudge(g) { if (!grudgeOf(g).includes('shield')) unrust(g); else rust(g) }
function stepGrudge(g) {
  const p = g.player; if (g.phase !== 'wave' && g.phase !== 'boss' && g.phase !== 'finale') { g.grudge = null; return }
  const L = grudgeOf(g), S = g.grudge || (g.grudge = { kills: g.kills, debt: 0, hungry: false, at: TEAR.grudge.caster.every, cast: null })
  if (L.includes('ghoul')) { // 血一直用整數：攢滿一點才扣或補
    const G = TEAR.grudge.ghoul; S.debt -= (g.kills - S.kills) * G.eat
    if (p.hp > G.low) { S.debt += G.lose * (g.phase === 'boss' ? G.king : 1) * STEP; if (!S.hungry) { S.hungry = true; emit(g, 'grudgeHunger', p.x, p.z) } } else S.debt = Math.min(0, S.debt)
    while (S.debt >= 1) { S.debt--; if (p.hp > G.low) p.hp = Math.max(G.low, p.hp - 1) }
    while (S.debt <= -1) { S.debt++; if (p.hp < p.hpMax) p.hp = Math.min(p.hpMax, p.hp + 1) }
  }
  S.kills = g.kills; if (L.includes('caster')) chantGrudge(g, S)
}
function chantGrudge(g, S) {
  const G = TEAR.grudge.caster, p = g.player, A = g.arena, W = A.hw - G.in, H = A.hh - G.in
  if (!S.cast) {
    if ((S.at -= STEP) > 1e-6) return
    const far = [[p.x, -H, p.z + H], [p.x, H, H - p.z], [-W, p.z, p.x + W], [W, p.z, W - p.x]].sort((a, b) => b[2] - a[2])[0]
    S.at = G.every - G.warn; S.cast = { x: clamp(far[0], -W, W), z: clamp(far[1], -H, H), t: 0, dur: G.warn }; emit(g, 'grudgeCast', S.cast.x, S.cast.z, { dur: G.warn }); return
  }
  const c = S.cast; c.t += STEP; if (c.t < c.dur - 1e-6) return
  S.cast = null; const a = angTo(c, p), V = COUNTER.on ? COUNTER.orbV : KINDS.caster.orbV, dmg = COUNTER.on ? COUNTER.orb : KINDS.caster.dmg
  for (let i = 0; i < G.n; i++) { const q = a + (i - (G.n - 1) / 2) * G.fan; g.shots.push({ id: id(g), x: c.x, z: c.z, px: c.x, pz: c.z, y: 1.1, vx: Math.sin(q) * V, vz: Math.cos(q) * V, t: 0, dmg, by: 'grudge' }) }
  emit(g, 'shoot', c.x, c.z, { by: 'grudge' })
}

export function stepTorn(g) {
  const p = g.player; if (!p.dash && p.y) p.y = 0
  if (!p.torn.length) return
  if (p.whole.length) stepGrudge(g); if (g.gales.length) stepGales(g)
  if (p.volley) stepVolley(g); if (g.hexes.length) stepHexes(g); if (g.brands.length) stepBrands(g)
  if (p.cd.raise.again > 0 && tornOf(g, 'raise') && !g.thralls.some((t) => t.form && !t.dead && !t.mirror)) p.cd.raise.again = 0
}
