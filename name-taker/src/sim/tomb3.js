// 無面墓的規則：崩階、鏡廊倒影、無面像、拾名鬼，以及奪來的「奪」。不碰畫面。無名王在 nameless.js
import { SKILLS, MOVES, STEP, isBoss, SHIELD_BACK } from './data.js'
import { hyp, dist, clamp, angTo, wrap, turn, emit, id, rnd, segDist, damage, alive, multi, hitProps, hurtPlayer, airborne, dropWarns, areaHit, inPit, kill, addWarn, freeze, steer, has, combo } from './core.js'
import { strike } from './foes.js'
import { addThrall } from './player.js'
import { GEAR3 } from './gear3.js'
import { rubbleSlow } from './stele.js'
import { CORE, fillDash } from './cores.js'
import { SLASH, tornOf, mirrorTorn } from './torn.js'
import { omen, pace } from './omen.js'

export const CRUMBLE = { nx: 6, nz: 4, every: 5, first: 3, crack: 1.4, down: 7, rise: 0.8, fall: 15, inv: 0.8 }
export const MIRROR = 0.6
export const STATUE = { cone: (40 * Math.PI) / 180, look: 14, hard: 0.25, crack: 90, stun: 1.5, r: 1.9 }
export const THIEF = { dur: 8, rest: 5, reach: 1.9, grab: 1.15 }
const setAct = (e, act, dur) => { e.act = act; e.actT = 0; e.actDur = dur }

/** 換房間：這座墓的東西全部重來 */
const UNDEAD = { rod: 1, implode: 1, thrall: 1, blast: 1, bind: 1, giant: 1, vigil: 1, hound: 1, phalanx: 1 }
export function reset3(g, room) {
  const p = g.player
  g.tiles = []; g.blades = []; g.shades = []; g.tileT = CRUMBLE.first; g.twins = null
  g.mirror = room === 'mirror' || omen(g, 'shade') ? { x: 0, z: 0, a: 0, act: 'idle', actT: 0, actDur: 0 } : null
  p.stolen = p.robbed = null; g.stealT = 0
}

// ── 崩階 ──
const TW = 30 / CRUMBLE.nx, TH = 22 / CRUMBLE.nz, NT = CRUMBLE.nx * CRUMBLE.nz
const rectOf = (k) => { const c = k % CRUMBLE.nx, r = Math.floor(k / CRUMBLE.nx); return { x0: -15 + c * TW, z0: -11 + r * TH, x1: -15 + (c + 1) * TW, z1: -11 + (r + 1) * TH } }
export const tileAt = (x, z) => clamp(Math.floor((x + 15) / TW), 0, CRUMBLE.nx - 1) + CRUMBLE.nx * clamp(Math.floor((z + 11) / TH), 0, CRUMBLE.nz - 1)
/** 剩下的實地全部連在一起嗎（bad：不能站的塊） */
function joined(bad) {
  let from = -1, n = 0; for (let k = 0; k < NT; k++) if (!bad.has(k)) { n++; if (from < 0) from = k }
  const seen = new Set([from]), q = [from]
  while (q.length) { const k = q.pop(), c = k % CRUMBLE.nx; for (const o of [c > 0 ? k - 1 : -1, c < CRUMBLE.nx - 1 ? k + 1 : -1, k - CRUMBLE.nx, k + CRUMBLE.nx]) if (o >= 0 && o < NT && !bad.has(o) && !seen.has(o)) { seen.add(o); q.push(o) } }
  return seen.size === n
}
/** 挑三四塊裂開：至少留一半，剩下的連成一片，所以永遠走得到實地 */
function crackTiles(g) {
  const bad = new Set(g.tiles.map((t) => t.k)), held = new Set(g.arena.props.filter((q) => !q.dead).map((q) => tileAt(q.x, q.z))) /* 墓相掛的鐘與棺：腳下那塊不塌 */, want = 3 + (rnd(g) < 0.5 ? 1 : 0); let n = 0
  const here = tileAt(g.player.x, g.player.z), order = rnd(g) < 0.6 ? [here] : []
  for (let i = 0; i < 30; i++) order.push(Math.floor(rnd(g) * NT))
  for (const k of order) {
    if (n >= want || bad.size >= NT / 2) break
    if (bad.has(k) || held.has(k)) continue
    bad.add(k); if (!joined(bad)) { bad.delete(k); continue }
    const t = { id: id(g), k, ...rectOf(k), state: 'crack', t: 0, dur: CRUMBLE.crack }; g.tiles.push(t); n++; emit(g, 'tileCrack', (t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2, { id: t.id })
  }
}
const setPits = (g) => { g.arena.pits = g.tiles.filter((t) => t.state !== 'crack' && !t.safe).map(({ x0, z0, x1, z1 }) => ({ x0, z0, x1, z1 })) }
/** 最近的實地（離邊 r） */
export function nearSolid(g, o, r) {
  const bad = new Set(g.tiles.filter((t) => t.state !== 'crack' && !t.safe).map((t) => t.k)); let best = null, bd = 1e9
  for (let k = 0; k < NT; k++) { if (bad.has(k)) continue; const q = rectOf(k), x = clamp(o.x, q.x0 + r, q.x1 - r), z = clamp(o.z, q.z0 + r, q.z1 - r), d = hyp(x - o.x, z - o.z); if (d < bd) { bd = d; best = { x, z } } }
  return best || { x: o.x, z: o.z }
}
function stepTiles(g) {
  if (g.room.id !== 'crumble') return
  const p = g.player, on = g.phase === 'wave'; let dirty = false
  if (on) { g.tileT -= STEP; if (g.tileT <= 0) { g.tileT += CRUMBLE.every; crackTiles(g) } }
  for (const t of g.tiles) {
    t.t += STEP
    if (!on && !t.safe) { t.safe = dirty = true; if (t.state === 'crack') t.t = t.dur = 0; else if (t.state === 'down') { t.state = 'rise'; t.t = 0; t.dur = CRUMBLE.rise; emit(g, 'tileRise', (t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2, { id: t.id }) } } // 清光：全部升回來
    if (t.t < t.dur - 1e-6) continue
    dirty = true; const x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2
    if (t.state === 'crack' && !t.safe) { t.state = 'down'; t.t = 0; t.dur = CRUMBLE.down; emit(g, 'tileDown', x, z, { id: t.id }) }
    else if (t.state === 'down') { t.state = 'rise'; t.t = 0; t.dur = CRUMBLE.rise; emit(g, 'tileRise', x, z, { id: t.id }) } else t.gone = true
  }
  if (!dirty) return
  g.tiles = g.tiles.filter((t) => !t.gone); setPits(g)
  if (on && inPit(g, p.x, p.z) && !airborne(g, p)) {
    const s = nearSolid(g, p, 1), x = p.x, z = p.z; p.inv = 0; emit(g, 'fallHurt', x, z); hurtPlayer(g, CRUMBLE.fall, 'fall', x, z, true)
    p.x = p.px = s.x; p.z = p.pz = s.z; p.vx = p.vz = p.kx = p.kz = 0; p.inv = CRUMBLE.inv
  }
}
/** 地板有洞時怎麼走：正前方是洞就往旁邊繞 */
export function steerTiles(g, from, to) {
  if (!g.arena.pits.length) return to
  const a = angTo(from, to), d = dist(from, to), L = Math.min(1.8, d), side = (from.id || 0) % 2 ? 1 : -1
  const free = (q, l) => !inPit(g, from.x + Math.sin(q) * l * 0.5, from.z + Math.cos(q) * l * 0.5, -0.4) && !inPit(g, from.x + Math.sin(q) * l, from.z + Math.cos(q) * l, -0.4)
  if (free(a, L)) return to
  for (const k of [0.5, 1, 1.5, 2, 2.6]) for (const s of [side, -side]) if (free(a + k * s, 1.8)) return { x: from.x + Math.sin(a + k * s) * 2, z: from.z + Math.cos(a + k * s) * 2 }
  return to
}

// ── 鏡廊：倒影 ──
const BLADE_R = 1.8
/** 你出招，倒影同時出（core 的 cast 呼叫） */
export function mirrorCast(g, skill, more) {
  const p = g.player, m = g.mirror, x = -p.x, z = p.z, d = hyp(p.tx - p.x, p.tz - p.z), a = d > 0.05 ? -angTo(p, { x: p.tx, z: p.tz }) : -p.a
  const aim = (R) => { const k = Math.min(R, d); return { x: x + Math.sin(a) * k, z: z + Math.cos(a) * k } }
  if (skill === 'raise' && p.cd.raise.t < p.cd.raise.dur - 1e-6) return // 牽魂索不算
  const torn = tornOf(g, skill)
  if (torn) mirrorTorn(g, torn, aim)
  else if (skill === 'bolt') mirrorBolt(g, x, z, a)
  else if (skill === 'dash') m.hit = new Set()
  else if (skill === 'rain') { const S = SKILLS.rain, q = aim(S.range), r = { id: id(g), x: q.x, z: q.z, px: q.x, pz: q.z, r: S.r, t: 0, dur: S.dur, delay: S.delay, follow: false, small: true, mirror: true, tk: 0, zap: 0 }; g.rains.push(r); emit(g, 'rainStart', r.x, r.z, { id: r.id, mirror: true }) }
  else if (skill === 'raise') { const q = aim(SKILLS.raise.range); addThrall(g, q.x, q.z).mirror = true }
  else if (more?.id === 'toll') { const S = SKILLS.toll; g.bells.push({ id: id(g), x, z, t: 0, dur: S.delay + S.gap * 3 + 0.3, hostile: false, big: true, n: 0, mirror: true }); emit(g, 'tollDrop', x, z, { hostile: false, mirror: true }) }
  // 落款的倒影跟著真的字走（stepTwins）；奪在 castSeize 一起做
  emit(g, 'mirrorCast', x, z, { skill })
}
function mirrorBolt(g, x, z, a) {
  const S = SKILLS.bolt, L = g.enemies.filter(alive), seen = new Set(), at = { x, z }, pts = [{ x: x + Math.sin(a) * 0.6, z: z + Math.cos(a) * 0.6, y: 1.35 }]
  const aim = { x: -g.player.tx, z: g.player.tz }; let best = null, bs = 1e9, n = 0
  for (const e of L) { const d = dist(e, at); if (d > S.range) continue; const da = dist(e, aim), off = Math.abs(wrap(angTo(at, e) - a)), s = da < 2 ? da : off < 0.4 ? 4 + d + off * 6 : 1e9; if (s < bs) { bs = s; best = e } }
  if (!best) pts.push({ x: x + Math.sin(a) * S.range, z: z + Math.cos(a) * S.range, y: 1 })
  let from = at
  for (let i = 0; best && i < S.jumps; i++) {
    seen.add(best.id); pts.push({ x: best.x, z: best.z, y: 1 }); const r = damage(g, best, S.dmg * MIRROR, { source: 'bolt', sx: from.x, sz: from.z, power: 1.2, mirror: true }); if (r < 0) break; if (r > 0) n++
    from = { x: best.x, z: best.z }; let b = null, bd = 1e9; for (const e of L) if (alive(e) && !seen.has(e.id)) { const d = dist(e, from); if (d <= S.jumpR + e.r * 0.5 && d < bd) { bd = d; b = e } } best = b
  }
  emit(g, 'bolt', x, z, { pts, source: 'mirror' }); multi(g, n, 'bolt', x, z)
}
export function stepMirrorRain(g, r) {
  const S = SKILLS.rain; if (r.t < r.delay || (r.tk -= STEP) > 0) return
  r.tk += S.tick; for (const e of g.enemies) if (alive(e) && dist(e, r) <= r.r + e.r * 0.5) damage(g, e, S.dmg * MIRROR, { source: 'rain', sx: r.x, sz: r.z, mirror: true })
}
/** 倒影那邊的字：跟真的字同時炸 */
function stepTwins(g) {
  if (!g.glyphs.length) { g.twins = null; return }
  const T = g.twins || (g.twins = new Map())
  for (const k of g.glyphs) if (!k.mirror && !T.has(k)) {
    const w = k.w.twin || (k.w.twin = { n: -1, hit: new Map(), mul: MIRROR }), t = { id: id(g), x: -k.x, z: k.z, t: 0, n: k.n, boomT: null, mirror: true, w }; T.set(k, t); g.glyphs.push(t)
  }
  const live = new Set(g.glyphs), S = SKILLS.edict; let any = false
  for (const [k, t] of T) {
    if (!live.has(t)) { if (!live.has(k)) T.delete(k); continue }
    if (live.has(k)) continue
    t.gone = any = true; T.delete(k); emit(g, 'glyphBoom', t.x, t.z, { r: S.r, hostile: false, n: t.n, mirror: true })
    for (const e of g.enemies) if (alive(e) && dist(e, t) <= S.r + e.r) { const n = t.w.hit.get(e.id) || 0; if (n < S.each) { t.w.hit.set(e.id, n + 1); damage(g, e, S.dmg * MIRROR, { source: 'edict', sx: t.x, sz: t.z, push: 3, power: 2, mirror: true }) } }
  }
  if (any) g.glyphs = g.glyphs.filter((k) => !k.gone)
}
function stepMirror(g) {
  const m = g.mirror, p = g.player; if (!m) return
  if (m.hit) {
    const S = SKILLS.dash; for (const e of g.enemies) if (alive(e) && !m.hit.has(e.id) && segDist(e.x, e.z, -p.px, p.pz, -p.x, p.z) <= S.w + e.r * 0.8) { m.hit.add(e.id); damage(g, e, S.dmg * MIRROR, { source: 'dash', sx: -p.px, sz: p.pz, push: 4, power: 2, mirror: true }) }
  }
  if (p.act !== 'dash') m.hit = null
  m.x = -p.x; m.z = p.z; m.a = -p.a; m.act = p.act; m.actT = p.actT; m.actDur = p.actDur; stepTwins(g)
}

// ── 傷害掛鉤（core 的 damage 最前面呼叫）：蒙面、石像、奪、搶回名字 ──
export function hit3(g, e, dmg, src, o) {
  if (e.veiled && !o.mirror) { if (!(e.blockT > 0) && src !== 'burn') { e.blockT = 0.25; emit(g, 'veilBlock', e.x, e.z, { id: e.id }) } return 0 }
  if (e.stone >= 0.5) {
    if (!SLASH[src]) return Math.max(1, dmg * STATUE.hard)
    e.stone = 0; e.cracked = true; e.move = null; dropWarns(g, e.id); e.stun = STATUE.stun; setAct(e, 'stun', e.stun); o.noCrit = true; emit(g, 'crackStone', e.x, e.z, { id: e.id }); freeze(g, 0.06)
    return STATUE.crack * (o.mirror ? MIRROR : 1)
  }
  if (src === 'seize' && e.shieldUp) { e.shieldUp = false; e.downT = SHIELD_BACK; e.stun = 1.5; setAct(e, 'stun', 1.5); dropWarns(g, e.id); o.noCrit = true; emit(g, 'shieldBreak', e.x, e.z, { id: e.id }) }
  if (e.held) { if (SLASH[src]) { takeBack(g, e); o.noCrit = true } else return Math.max(1, dmg * MOVES.held.guard) } // 他拿你的名擋著，斬行才搶得回來
  if (e.kind === 'nameless' && (SLASH[src] || src === 'inferno')) return dmg * 0.4 // 斬行是他的本行，砍不深
  if (e.kind === 'nameless' && UNDEAD[src]) return dmg * (g.player.core === 'lead' ? CORE.lead.king : 0.4) // 死人也怕被他撕名：亡僕那一套打他打折
  return dmg
}
/** 名字搶回來：冷卻歸零，他暈住 */
export function takeBack(g, e, stun = 2.5) {
  const p = g.player, q = p.robbed; if (!e.held) return
  const was = e.held; e.held = null; e.writeT = 0; e.sinceSeize = 0; if (q) { p.cd[q.slot].t = 0; p.robbed = null }
  if (stun) { stun /= 1 + (e.rage || 0); e.stun = stun; /* 拖太久，他也醒得快 */ setAct(e, 'stun', stun); e.move = null; e.rush = 0; dropWarns(g, e.id); freeze(g, 0.12) }
  emit(g, 'takeBack', e.x, e.z, { id: was })
}

// ── 無面像與拾名鬼 ──
export function init3(e) { if (e.kind === 'statue') { e.stone = 0; e.cracked = false } else if (e.kind === 'thief') { e.loot = false; e.cool = 0.5 } }
/** 主角正看著他嗎：準心方向左右 40 度、14 公尺內 */
export function watched(g, e) {
  const p = g.player, a = hyp(p.tx - p.x, p.tz - p.z) > 0.05 ? angTo(p, { x: p.tx, z: p.tz }) : p.a
  return dist(p, e) <= STATUE.look && Math.abs(wrap(angTo(p, e) - a)) <= STATUE.cone
}
const go = (g, e, to, v) => { const w = steer(g, e, to, e.r), a = angTo(e, w); v *= pace(g); if (g.rubble.length) v *= rubbleSlow(g, e); e.x += Math.sin(a) * v * STEP; e.z += Math.cos(a) * v * STEP; if (e.act !== 'walk') setAct(e, 'walk', 0) }
export function step3(g, e, K, T, free) {
  if (e.act === 'spawn') { if (e.actT >= e.actDur) setAct(e, 'walk', 0); return }
  if (e.kind === 'statue') stepStatue(g, e, K, T, free); else stepThief(g, e, K)
}
function stepStatue(g, e, K, T, free) {
  const was = e.stone >= 0.5, see = watched(g, e); e.stone = clamp(e.stone + (see ? STEP / 0.18 : -STEP / 0.3), 0, 1)
  const now = e.stone >= 0.5; if (now !== was) emit(g, 'stone', e.x, e.z, { id: e.id, on: now })
  if (now) { if (e.act !== 'idle') { dropWarns(g, e.id); e.move = null; setAct(e, 'idle', 0); e.cool = Math.max(e.cool, 0.35) } return }
  if (e.act === 'windup') {
    if (e.actT < e.actDur) return
    strike(g, e.w, K.dmg, 'statue'); e.w.gone = true; emit(g, 'land', e.w.x, e.w.z, { move: 'smash', r: STATUE.r }); setAct(e, 'attack', 0.25); return
  }
  if (e.act === 'attack') { if (e.actT >= e.actDur) { e.move = null; setAct(e, 'recover', K.recover); e.cool = K.recover + 0.4 } return }
  if (e.act === 'recover' || e.act === 'hurt') { if (e.actT >= e.actDur) setAct(e, 'walk', 0); return }
  const d = dist(e, T); e.a = turn(e.a, angTo(e, T), K.turn * STEP)
  if (d > 1.6) go(g, e, T, K.speed * (g.phase === 'finale' ? 1 : e.sp)); else if (e.act !== 'idle') setAct(e, 'idle', 0)
  if (g.phase !== 'dead' && free && e.cool <= 0 && d < K.range) {
    e.a = angTo(e, T); e.move = 'smash'; setAct(e, 'windup', K.windup); emit(g, 'warn', e.x, e.z, { move: 'smash', id: e.id })
    e.w = addWarn(g, { shape: 'circle', x: e.x + Math.sin(e.a) * 1.4, z: e.z + Math.cos(e.a) * 1.4, r: STATUE.r, dur: K.windup, owner: e.id })
  }
}
/** 偷哪一招：最快能用的那招；好幾招都能用就隨機 */
function pickSkill(g) {
  const p = g.player, c = p.cd, L = ['bolt', 'dash', 'rain', 'raise', 'name', 'name2'].filter((k) => !(k.startsWith('name') && (!c[k].id || c[k].again > 0 || p.robbed?.slot === k)) && p.sealed?.skill !== k)
  const left = (k) => (c[k].n > 0 ? 0 : c[k].t), m = Math.min(...L.map(left)), M = L.filter((k) => left(k) <= m + 1e-6)
  return M[Math.floor(rnd(g) * M.length)]
}
function stepThief(g, e, K) {
  const p = g.player, d = dist(e, p)
  if (e.act === 'windup') {
    if (e.actT < e.actDur * 0.5) e.a = turn(e.a, angTo(e, p), 6 * STEP)
    if (e.actT >= e.actDur) { setAct(e, 'steal', 0.25); e.move = 'steal' } return
  }
  if (e.act === 'steal') {
    e.x += Math.sin(e.a) * 9 * STEP; e.z += Math.cos(e.a) * 9 * STEP
    if (!e.loot && !p.stolen && dist(e, p) < THIEF.grab && p.inv <= 0 && g.phase !== 'dead') {
      const skill = pickSkill(g); p.stolen = { skill, t: 0, dur: THIEF.dur, by: e.id }; p.buf[skill] = 0; e.loot = true; emit(g, 'steal', e.x, e.z, { id: e.id, skill })
    }
    if (e.actT >= e.actDur) { e.move = null; setAct(e, 'recover', e.loot ? 0.2 : 0.7); e.cool = 1.6 } return
  }
  if (e.act === 'recover' || e.act === 'hurt') { if (e.actT >= e.actDur) setAct(e, 'walk', 0); return }
  if (!e.loot && !p.stolen && g.stealT <= 0) { // 沒贓物：摸過來
    e.a = turn(e.a, angTo(e, p), K.turn * STEP); if (d > 1.4) go(g, e, p, K.speed)
    if (d < THIEF.reach && e.cool <= 0 && g.phase !== 'dead') { e.a = angTo(e, p); e.move = 'steal'; setAct(e, 'windup', K.windup); emit(g, 'warn', e.x, e.z, { move: 'steal', id: e.id }) }
    return
  }
  // 抱著贓物逃，或在旁邊等機會：挑離主角遠又不撞牆的方向
  const far = e.loot ? 9 : 6
  if (d > far + 1.5) { e.a = turn(e.a, angTo(e, p), K.turn * STEP); if (e.act !== 'idle') setAct(e, 'idle', 0); return }
  if ((e.runT = (e.runT || 0) - STEP) <= 0) {
    e.runT = 0.25; let best = -1e9
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283, x = e.x + Math.sin(a) * 3, z = e.z + Math.cos(a) * 3, A = g.arena, out = Math.max(0, Math.abs(x) - A.hw + 1.2) + Math.max(0, Math.abs(z) - A.hh + 1.2)
      const s = Math.min(far, hyp(x - p.x, z - p.z)) - out * 4 - (inPit(g, x, z, -0.4) || inPit(g, (x + e.x) / 2, (z + e.z) / 2, -0.4) ? 20 : 0) + Math.cos(a - (e.runA ?? a)) * 0.8
      if (s > best) { best = s; e.nextA = a }
    }
    e.runA = e.nextA
  }
  e.a = turn(e.a, e.runA, K.turn * STEP); e.x += Math.sin(e.runA) * K.speed * pace(g) * STEP; e.z += Math.cos(e.runA) * K.speed * pace(g) * STEP; if (e.act !== 'walk') setAct(e, 'walk', 0)
}
/** 拾名鬼死了（被殺或掉下去）：拿回來，全部冷卻歸零 */
export function stealBack(g, e) {
  const p = g.player, s = p.stolen; e.loot = false; if (!s) return
  p.stolen = null; g.stealT = THIEF.rest; for (const k of ['dash', 'rain', 'raise', 'name', 'name2']) p.cd[k].t = 0; fillDash(p)
  for (const k of ['bolt', 'roll']) { p.cd[k].n = p.cd[k].max; p.cd[k].t = 0 }
  emit(g, 'stealBack', e.x, e.z, { id: e.id, skill: s.skill })
}
function stepStolen(g) {
  g.stealT = Math.max(0, g.stealT - STEP); const s = g.player.stolen; if (!s) return
  s.t += STEP; if (s.t < s.dur && g.phase === 'wave') return
  g.player.stolen = null; g.stealT = THIEF.rest; for (const e of g.enemies) if (e.loot) e.loot = false
}

// ── 奪來的名：奪 ──
export function castSeize(g, slot) {
  const p = g.player, S = SKILLS.seize, a = angTo(p, { x: p.tx, z: p.tz }); p.a = a
  const n = grab(g, p.x, p.z, a, false); p.cd[slot].again = S.dur; p.blade = { slot, t: 0 }
  addBlades(g, Math.max(S.min, n), p.x, p.z, a, false); emit(g, 'seizeCast', p.x, p.z, { n, a })
  if (g.mirror) addBlades(g, Math.max(S.min, grab(g, -p.x, p.z, -a, true)), -p.x, p.z, -a, true)
}
function grab(g, x, z, a, mirror) {
  const S = SKILLS.seize, maw = has(g, 'maw'), pulled = [], at = { x, z }, L = g.enemies.filter((e) => alive(e) && dist(e, at) <= S.r + e.r && (maw || dist(e, at) < 1 || Math.abs(wrap(angTo(at, e) - a)) <= S.arc / 2 + 0.05)).sort((p, q) => dist(p, at) - dist(q, at)); let n = 0
  for (const e of L) {
    if (n >= S.max) { if (!maw) break; pulled.push(e); continue }
    if (e.veiled && !mirror) { damage(g, e, 1, { source: 'seize' }); continue }
    n++
    if (e.elite || isBoss(e) || e.kind === 'shield') damage(g, e, S.dmg * (mirror ? MIRROR : 1), { source: 'seize', sx: x, sz: z, push: maw ? 0 : 3, power: 2, mirror }), pulled.push(e)
    else { const d = dist(e, at) || 1; kill(g, e, (x - e.x) / d, (z - e.z) / d, 1.4, 'seize') }
  }
  if (maw) { // 掌中口：沒死的全扯到面前
    let k = 0; const M = GEAR3.maw.at, cx = x + Math.sin(a) * M, cz = z + Math.cos(a) * M
    for (const e of pulled) if (alive(e) && !isBoss(e)) { const q = k * 2.4, r = k ? 0.35 + 0.2 * Math.sqrt(k) : 0; k++; e.leap = null; e.kx = e.kz = 0; g.drags = g.drags.filter((d) => d.e !== e); g.drags.push({ e, x: cx + Math.sin(q) * r, z: cz + Math.cos(q) * r, t: 0 }) }
    emit(g, 'mawPull', x, z, { n: k })
  }
  hitProps(g, maw ? { x, z, r: S.r - 0.5 } : { x: x + Math.sin(a) * 3.5, z: z + Math.cos(a) * 3.5, r: 3 }, 'seize', S.dmg); multi(g, n, 'seize', x, z); return n
}
function addBlades(g, n, x, z, a, mirror, dur = SKILLS.seize.dur) {
  for (let i = 0; i < n; i++) { const q = a + (i / n) * 6.283; g.blades.push({ id: id(g), x: x + Math.sin(q) * BLADE_R, z: z + Math.cos(q) * BLADE_R, a: q, t: 0, dur, state: 'orbit', vx: 0, vz: 0, mirror, hit: new Map() }) }
}
/** 再按一次：全部朝準心射出 */
export function throwBlades(g) {
  const p = g.player, S = SKILLS.seize, b = p.blade; if (!b) return
  p.blade = null; p.cd[b.slot].again = 0; let n = 0; const d = Math.max(5, hyp(p.tx - p.x, p.tz - p.z)), a = angTo(p, { x: p.tx, z: p.tz })
  for (const k of g.blades) if (k.state === 'orbit') {
    const s = k.mirror ? -1 : 1, q = angTo(k, { x: s * (p.x + Math.sin(a) * d), z: p.z + Math.cos(a) * d })
    k.state = 'fly'; k.t = 0; k.dur = S.fly; k.a = q; k.vx = Math.sin(q) * S.v; k.vz = Math.cos(q) * S.v; k.hit = new Map(); if (!k.mirror) n++
  }
  emit(g, 'bladeFly', p.x, p.z, { n, a })
}
export function dropBlades(g) { g.blades = g.blades.filter((k) => k.state !== 'orbit'); const b = g.player.blade; if (b) { g.player.cd[b.slot].again = 0; g.player.blade = null } }
function stepBlades(g) {
  const p = g.player, S = SKILLS.seize, b = p.blade
  if (b) { b.t += STEP; p.cd[b.slot].again = Math.max(0, S.dur - b.t); if (b.t >= S.dur - 1e-6) throwBlades(g) }
  if (!g.blades.length) return
  const loop = has(g, 'return'), R = GEAR3.return; let turned = 0
  const leave = (k) => { if (!loop || k.state === 'back') { k.gone = true; return } k.state = 'back'; k.t = 0; k.hit = new Map(); if (!k.mirror) turned++ } // 歸刃索：飛到底就折回來
  for (const k of [...g.blades]) {
    k.t += STEP; const back = k.state === 'back', fly = back || k.state === 'fly', ox = k.x, oz = k.z
    if (back) {
      const to = { x: k.mirror ? -p.x : p.x, z: p.z }, q = angTo(k, to); k.a = q; k.vx = Math.sin(q) * S.v; k.vz = Math.cos(q) * S.v; k.x += k.vx * STEP; k.z += k.vz * STEP
      if (dist(k, to) < BLADE_R || k.t > 3) { k.state = 'orbit'; k.stay = R.orbit; k.a = angTo(to, k); k.hit = new Map(); continue }
    } else if (fly) { k.x += k.vx * STEP; k.z += k.vz * STEP; if (k.t >= k.dur || Math.abs(k.x) > g.arena.hw || Math.abs(k.z) > g.arena.hh) leave(k) }
    else { if (k.stay != null && (k.stay -= STEP) <= 0) { k.gone = true; continue } k.a = wrap(k.a + 5.5 * STEP); k.x = (k.mirror ? -p.x : p.x) + Math.sin(k.a) * BLADE_R; k.z = p.z + Math.cos(k.a) * BLADE_R }
    if (g.shades.length) hitProps(g, { x0: ox, z0: oz, x1: k.x, z1: k.z, w: 0.4 }, 'blade', 1)
    for (const e of g.enemies) {
      if (!alive(e) || k.hit.get(e.id) > g.t || (fly ? segDist(e.x, e.z, ox, oz, k.x, k.z) : dist(e, k)) > e.r + 0.45) continue
      k.hit.set(e.id, fly ? 1e9 : g.t + 0.5); const r = damage(g, e, (fly ? S.blade : S.orbit) * (k.mirror ? MIRROR : 1), { source: 'blade', sx: ox, sz: oz, push: fly ? 4 : 1, power: fly ? 2 : 1, mirror: k.mirror }); if (r > 0) emit(g, 'bladeHit', k.x, k.z, { id: e.id })
      if (back && r > 0 && combo(g, 'maw+return') && g.blades.length < R.max) { addBlades(g, 1, k.mirror ? -p.x : p.x, p.z, k.a, k.mirror); g.blades.at(-1).stay = R.orbit } // 收割
      if (fly && !back && (e.elite || isBoss(e) || e.shieldUp)) { leave(k); break }
    }
    if (fly && g.arena.props.length) hitProps(g, { x0: ox, z0: oz, x1: k.x, z1: k.z, w: 0.3 }, 'blade', S.blade)
  }
  if (turned) emit(g, 'bladeBack', p.x, p.z, { n: turned })
  g.blades = g.blades.filter((k) => !k.gone)
}

/** 任何招碰到假身就散（core 的 hitProps 呼叫） */
export function popShades(g, s) {
  for (const k of g.shades) if (!k.dead && (s.r != null ? hyp(k.x - s.x, k.z - s.z) - s.r : segDist(k.x, k.z, s.x0, s.z0, s.x1, s.z1) - (s.w || 0)) <= k.r) { k.hp = 0; k.dead = true; dropWarns(g, k.id); emit(g, 'shadeBreak', k.x, k.z, { id: k.id }) }
}
export function stepTomb3(g) { stepTiles(g); stepMirror(g); stepStolen(g); stepBlades(g); if (g.shades.length) { for (const k of g.shades) { k.t += STEP; k.actT += STEP } g.shades = g.shades.filter((k) => !k.dead && k.t < k.dur) } }
