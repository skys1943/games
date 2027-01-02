// 機器人：共用走位（躲預警、保持距離、撿裝備），差別只在用哪些招
import { createGame, step, drain, SKILLS, COMBOS, KINDS, CORES, isBoss } from '../src/sim/index.js'
import { steer, inPit } from '../src/sim/core.js'
import { skillOf, pickLoot } from '../src/sim/rooms.js'
import { wet, blocked } from '../src/sim/tomb2.js'
import { crossAt } from '../src/sim/gear4.js'
import { CORE, rollLen } from '../src/sim/cores.js'
import { TEAR, stat, tornOf, tearOptions, againReady } from '../src/sim/torn.js'

// ── 菁英的名 ──
/** 撕哪一個：不指定就用種子在可以選的裡面挑；滿了丟比較舊的。want＝'none' 從不撕、某個 id 只拿那個 */
export function tearChoice(g, want = null, whole = false) { // whole：能整張撕就整張撕
  const L = want === 'none' ? [] : tearOptions(g, g.tear.kind).filter((o) => o.ok && (!want || o.id === want)); if (!L.length) return 'back'
  const o = L[(Math.imul((g.seed | 0) + g.wave * 31, 2654435761) >>> 8) % L.length]; return { id: o.id, drop: o.replaces ? null : g.player.torn[0] ?? null, ...(whole && g.whole ? { whole: true } : null) }
}
/** 還想去撕的名牌 */
function goalPlate(g, m) { const q = g.plates[0]; return q && q.ready && !q.snub && m.brk && m.torn !== 'none' && tearOptions(g, q.kind).some((o) => o.ok && (!m.torn || o.id === m.torn)) ? q : null }
/** 換過的招怎麼用；回傳 true＝這一步用來出招了 */
function playTorn(g, m, E, cd, boss, nd, near, act) {
  const p = g.player, d = (e) => hyp(e.x - p.x, e.z - p.z), A = g.arena, w = (e) => (isBoss(e) ? 4 : e.elite ? 1.5 : 1), sum = (x, z, r) => { let n = 0; for (const e of E) if (hyp(e.x - x, e.z - z) < r + e.r) n += w(e); return n }, calm = !boss || boss.stun > 0 || boss.since < 9
  const raise = tornOf(g, 'raise'), dash = tornOf(g, 'dash')
  if (raise) {
    if (againReady(g)) {
      const T = g.thralls.filter((t) => t.form && !t.mirror && !t.dead), c = { x: T.reduce((s, t) => s + t.x, 0) / T.length, z: T.reduce((s, t) => s + t.z, 0) / T.length }, left = cd.raise.again
      if (raise === 'hounds') { let b = null, bn = boss ? 3 : 2.5; for (const e of E) if (d(e) < 13) { const n = sum(e.x, e.z, 2); if (n > bn) { bn = n; b = e } } if (b) { act('raise', b); return true } }
      else { let b = null, bn = left < 2 ? 0.5 : 3.5; for (const e of E) { const q = hyp(e.x - c.x, e.z - c.z); if (q < 1 || q > 7) continue; let n = 0; const ux = (e.x - c.x) / q, uz = (e.z - c.z) / q; for (const o of E) if (segDist(o.x, o.z, c.x, c.z, c.x + ux * 5, c.z + uz * 5) < T.length * 0.65 + o.r) n += w(o); if (n > bn) { bn = n; b = e } } if (b) { act('raise', b); return true } }
    } else if (cd.raise.t <= 0 && !(cd.raise.again > 0) && nd < (raise === 'hounds' ? 10 : 6.5)) {
      const c = cluster(E.filter((e) => d(e) < 11), 3).e || near, q = raise === 'hounds' ? c : { x: p.x + ((c.x - p.x) / (d(c) || 1)) * Math.min(2.4, d(c) * 0.6), z: p.z + ((c.z - p.z) / (d(c) || 1)) * Math.min(2.4, d(c) * 0.6) }; act('raise', q); return true
    }
  }
  if (dash && cd.dash.t <= 0 && !p.write && !boss && g.room.t > 90 && E.length < 3 && nd < 6.5 && near.shieldUp) { act('dash', near); return true } // 拖太久、只剩拿盾的：鏈雷打不動正面，直接撞上去
  if (dash === 'pounce' && cd.dash.t <= 0 && !p.write) {
    const P = TEAR.pounce, crowd = E.filter((e) => d(e) < 2.2).length
    if (crowd >= 4 || (p.hp < 35 && crowd >= 2)) { let b = null, bn = 1e9; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, x = p.x + Math.sin(a) * P.max, z = p.z + Math.cos(a) * P.max; if (Math.abs(x) > A.hw - 1 || Math.abs(z) > A.hh - 1 || inPit(g, x, z, -0.5)) continue; const n = sum(x, z, 3.5) + g.warns.filter((q) => inShape(q, x, z, 0.5)).length * 3; if (n < bn) { bn = n; b = { x, z } } } if (b) { act('dash', b); return true } }
    let b = null, bn = boss ? 3.9 : 3.4; if (calm) for (const e of E) { const q = d(e); if (q < P.min || q > P.max + 1 || inPit(g, e.x, e.z, -0.5) || g.warns.some((o) => o.dur - o.t > 0.2 && inShape(o, e.x, e.z, 0.4))) continue; let n = 0; for (const o of E) if (hyp(o.x - e.x, o.z - e.z) < P.r + o.r) n += isBoss(o) ? 4 : o.hp <= P.dmg ? 1.2 : 0.8; if (n > bn) { bn = n; b = e } }
    if (b) { act('dash', b); return true }
  } else if (dash === 'bulwark' && cd.dash.t <= 0 && !p.write && calm) {
    const B = stat(g, 'bulwark'); let b = null, bn = boss ? 3.9 : 2.9
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283, ux = Math.sin(a), uz = Math.cos(a), x = p.x + ux * B.len, z = p.z + uz * B.len; let n = 0
      for (const e of E) { const f = (e.x - p.x) * ux + (e.z - p.z) * uz; if (f > -0.3 && f < B.len + 1.5 && Math.abs((e.x - p.x) * uz - (e.z - p.z) * ux) < B.half + e.r * 0.5) n += isBoss(e) ? 4 : e.shieldUp ? 1.8 : 1; else if (d(e) < 2) n -= 0.4 }
      if (Math.abs(x) > A.hw || Math.abs(z) > A.hh || inPit(g, x, z) || inPit(g, (x + p.x) / 2, (z + p.z) / 2) || A.pillars.some((q) => segDist(q.x, q.z, p.x, p.z, x, z) < q.r + 0.4)) n *= 1.4
      if (n > bn) { bn = n; b = { x, z } }
    }
    if (b) { act('dash', b); return true }
  }
  if (tornOf(g, 'rain') && cd.rain.t <= 0) { const T = E.filter((e) => d(e) < 11 && !(e.dome > 0)), c = cluster(T, 2.5); if (c.n >= 3 || (boss && d(boss) < 10 && !(boss.dome > 0)) || (c.n && E.length < 4)) { act('rain', boss && !(boss.dome > 0) ? boss : c.e); return true } }
  if (tornOf(g, 'bolt') && (cd.bolt.n > 0 || (p.free && !p.sealed && !p.stolen && !p.robbed))) {
    let b = null, bn = E.length < 5 ? 0.5 : cd.bolt.n > 2 || p.free ? 1.5 : cd.bolt.n > 1 ? 2.4 : 3.4
    for (const e of E) { if (d(e) > 12 || e.dome > 0) continue; let n = 0; for (const o of E) if (hyp(o.x - e.x, o.z - e.z) < 2 + o.r * 0.5) n += isBoss(o) ? 3.5 : o.stun > 0 || o.act === 'windup' || o.act === 'recover' ? 1.3 : o.kind === 'shield' || o.kind === 'caster' ? 1.2 : 0.7; if (n > bn) { bn = n; b = e } }
    if (b) { act('bolt', b, 0.3); return true }
  }
  return false
}

// ── 流派核心 ──
/** 存好幾刀的斬行：還有刀就當作好了。沒有這種冷卻時原樣回傳 */
const stock = (cd) => (cd.dash.max ? { ...cd, dash: { ...cd.dash, t: cd.dash.n > 0 ? 0 : cd.dash.t } } : cd)
/** 哪種打法愛哪種核心；mix 隨便選 */
const LOVE = { thunder: 'solo', fire: 'walk', thrall: 'lead', bolt: 'solo', dash: 'chain', rain: 'walk', raise: 'lead', stele: 'warden' }
const pickCore = (kind, list, r) => (list.includes(LOVE[kind]) ? LOVE[kind] : list[Math.floor(r() * list.length)])
const pairsOf = (own, q) => Object.values(COMBOS).filter((c) => c.parts.includes(q) && c.parts.some((k) => k !== q && own.includes(k))).length
/** 裝備滿了：換掉對核心最沒用的那件，都比新的好就拿血或殘字 */
export function swapChoice(g) {
  const p = g.player, L = p.relics, main = CORES[p.core]?.skill, val = (q, own) => (skillOf(q) === main ? 4 : 0) + pairsOf(own, q) * 3
  const worst = L.reduce((a, b) => (val(b, L) < val(a, L) ? b : a)); if (val(g.swap.relic, L.filter((q) => q !== worst)) > val(worst, L)) return worst
  return p.hp < p.hpMax * 0.6 ? 'heal' : 'ink'
}
/** 滾骨：留一次保命，往人多的地方滾；起點的殘影也算 */
function rollBones(g, E) {
  const p = g.player, C = CORE.tumble, len = rollLen(g); if (p.cd.roll.n < (g.scrolls.length || g.tide || g.boss?.kind === 'scribe' || (g.boss && p.hp < 45) ? 3 : 2)) return null
  const here = E.filter((e) => hyp(e.x - p.x, e.z - p.z) < C.r + 0.6).length * 0.5; let best = null, bn = 1.4
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283, x = p.x + Math.sin(a) * len, z = p.z + Math.cos(a) * len; let n = here
    if (Math.abs(x) > g.arena.hw - 0.6 || Math.abs(z) > g.arena.hh - 0.6 || inPit(g, x, z, -0.5) || g.warns.some((w) => inShape(w, x, z, 0.5))) continue
    for (const e of E) { if (segDist(e.x, e.z, p.x, p.z, x, z) < C.reach + e.r) n += isBoss(e) ? 2.5 : 1; if (hyp(e.x - x, e.z - z) < 1.7) n -= e.act === 'windup' ? 1 : 0.4 }
    if (n > bn) { bn = n; best = { mx: Math.sin(a), mz: Math.cos(a) } }
  }
  return best
}
/** 每種核心的主力招；回傳 true＝這一步已經決定出什麼 */
function playCore(g, m, cmd, E, cd, boss, nd, act) {
  const p = g.player, c = p.core, d = (e) => hyp(e.x - p.x, e.z - p.z), near = E.reduce((a, b) => (d(a) < d(b) ? a : b))
  if (c === 'solo') {
    if (cd.bolt.n > 0 && nd < 11.5 && !wet(g, p) && E.some((e) => d(e) < 11.5 && !front(e, p) && !blocked(g, p, e))) { m.load = true; cmd.bolt = true; return true }
  } else if (c === 'walk') {
    if (cd.rain.t <= 0 && nd < 9) { act('rain', near); return true }
  } else if (c === 'lead') {
    const q = cluster(E, 3); aim(cmd, boss && boss.act !== 'spawn' ? boss : q.e)
    if (cd.raise.t <= 0 && nd < 13) { const k = g.corpses.find((o) => !o.used && d(o) < 9); act('raise', k || { x: (p.x + near.x) / 2, z: (p.z + near.z) / 2 }); return true }
    if (cd.bolt.n > 0 && !wet(g, p) && m.think <= 0) { // 打亡僕：還沒發狂、咬得到人的
      let t = null, bn = 1; for (const o of g.thralls) if (!o.dead && o.act !== 'spawn' && !(o.rage > 0.4) && d(o) < 11 && !blocked(g, p, o)) { const n = g.thralls.filter((u) => !u.dead && !(u.rage > 0.4) && hyp(u.x - o.x, u.z - o.z) < 3).length + (E.some((e) => hyp(e.x - o.x, e.z - o.z) < 5) ? 0.5 : -1); if (n > bn) { bn = n; t = o } }
      if (t) { act('bolt', t, 0.3); return true }
    }
  } else if (c === 'chain') {
    if (cd.dash.t <= 0 && m.think <= 0) {
      const len = SKILLS.dash.len + p.streak * CORE.chain.len, l = dashLine(g, E, p, len), soon = p.streak && p.streakT < 0.7
      if (l.at && !(boss && boss.dome > 0) && (l.n >= (cd.dash.n > 1 ? 1 : 1.6) || soon || boss)) { act('dash', l.at, boss ? 0.45 : 0.18); return true }
    }
  } else if (c === 'tumble') {
    if (!cmd.roll && !p.write) { const q = rollBones(g, E); if (q) { Object.assign(cmd, q); cmd.roll = true; return true } }
  }
  return false
}

// ── 第三座墓 ──
const other = (p, e) => ({ x: -e.x, z: e.z, p }) // 倒影要打 e，準心就對著他的鏡像
/** 會搶名、會看倒影、會處理石像與拾名鬼；回傳 true＝這一步已經決定出什麼 */
function tomb3(g, m, cmd, E, cd, boss, act) {
  const p = g.player, d = (o) => hyp(o.x - p.x, o.z - p.z)
  if (p.blade && p.blade.t > 0.45) { // 名刃：對著一團或頭目射出去
    const T = boss || cluster(E.filter((e) => d(e) < 13), 2.2).e; if (T && (boss ? d(T) < 12 : p.blade.t > 1)) { aim(cmd, T); cmd[p.blade.slot] = true; return true }
  }
  for (const k of ['name', 'name2']) if (cd[k].id === 'seize' && !(cd[k].again > 0) && cd[k].t <= 0) {
    if (boss && d(boss) < 6) { aim(cmd, boss); cmd[k] = true; return true }
    for (const e of E) { const a = Math.atan2(e.x - p.x, e.z - p.z); if (d(e) < 6.5 && E.filter((o) => d(o) < 7 && Math.abs(wrap(Math.atan2(o.x - p.x, o.z - p.z) - a)) < 0.75).length >= 5) { aim(cmd, e); cmd[k] = true; return true } }
  }
  if (boss && boss.held && m.kind !== 'meek' && d(boss) < 7.2 && cd.dash.t <= 0) { aim(cmd, boss); cmd.dash = true; return true }
  if (m.kind !== 'plain' && g.mirror) { // 蒙面的：對著另一邊出招
    const v = g.enemies.filter((e) => e.veiled), M = { x: -p.x, z: p.z }; let t = null, bd = 12
    for (const e of v) { const q = hyp(e.x - M.x, e.z - M.z); if (q < bd) { bd = q; t = e } }
    if (t && m.think <= 0) {
      if (cd.dash.t <= 0 && bd < 6.8) { act('dash', other(p, t)); return true }
      if (cd.rain.t <= 0 && bd < 11 && t.kind === 'shield') { act('rain', other(p, t)); return true }
      if (cd.bolt.n > 0 && !(t.shieldUp && Math.abs(wrap(Math.atan2(M.x - t.x, M.z - t.z) - t.a)) < 1.25)) { act('bolt', other(p, t), 0.3); return true }
    }
  }
  const stone = E.filter((e) => e.kind === 'statue' && !(e.stun > 0) && d(e) < 8).sort((a, b) => d(a) - d(b))[0], loot = E.find((e) => e.loot)
  if (loot && m.think <= 0 && d(loot) < 12) { if (cd.bolt.n > 0) { act('bolt', loot, 0.3); return true } if (cd.dash.t <= 0 && d(loot) < 7) { act('dash', loot); return true } }
  if (stone && m.think <= 0) {
    if (stone.stone >= 0.5 && cd.dash.t <= 0 && d(stone) < 7) { act('dash', stone); return true }
    if (stone.act === 'windup' || (d(stone) < 5 && stone.stone < 0.5)) { act('look', stone, 0.1); return true } // 轉頭看他
  }
  return false
}

const hyp = (x, z) => Math.sqrt(x * x + z * z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const segDist = (px, pz, x1, z1, x2, z2) => { const dx = x2 - x1, dz = z2 - z1, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / l)) : 0; return hyp(px - x1 - dx * t, pz - z1 - dz * t) }
const inShape = (w, x, z, m) => {
  const dx = x - w.x, dz = z - w.z, d = hyp(dx, dz)
  if (w.shape === 'circle') return d < w.r + m
  if (w.shape === 'cone') return d < w.r + m && (d < 1.2 || Math.abs(wrap(Math.atan2(dx, dz) - w.a)) < w.arc / 2 + m * 0.2)
  return segDist(x, z, w.x, w.z, w.x + Math.sin(w.a) * w.len, w.z + Math.cos(w.a) * w.len) < w.w / 2 + m
}
function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const ups = (g) => g.enemies.filter((e) => e.act !== 'kneel')
const PREF = { bolt: ['fork', 'rod', 'orb', 'beam', 'nail'], dash: ['hilt', 'echo', 'boots', 'hook', 'moon'], rain: ['wave', 'crown', 'cloak', 'coal'], stele: [], raise: ['mask', 'giant', 'leash', 'rod', 'bind'], mash: [], mix: [],
  thunder: ['fork', 'rod', 'beam', 'orb', 'tongue', 'frost', 'nail', 'wave'], fire: ['cloak', 'boots', 'moon', 'wave', 'crown', 'loop', 'coal', 'hilt', 'echo'], thrall: ['mask', 'giant', 'rod', 'bind', 'leash', 'pall', 'decoy', 'margin', 'crown'] }
/** 立碑：第一下立在人堆靠主角這側，第二下朝一條線上最多人的方向倒。回傳 true＝這一步用來按了 */
function useStele(g, m, cmd, k, E, c, boss, solo) {
  const p = g.player, S = { ...SKILLS.stele, ...(p.core === 'warden' ? { len: CORE.warden.len } : null) }, keen = p.core === 'warden', s = g.steles.find((o) => !o.hostile && !o.mirror)
  if (c.again > 0 && s) {
    if (m.fell === s.id) return false
    let b = null, bn = 0
    for (const e of E) {
      const d = hyp(e.x - s.x, e.z - s.z); if (d > S.len + 1 || d < 0.2) continue
      const ux = (e.x - s.x) / d, uz = (e.z - s.z) / d; let n = 0
      for (const o of E) if (segDist(o.x, o.z, s.x, s.z, s.x + ux * S.len, s.z + uz * S.len) < S.w + o.r * 0.5) n += isBoss(o) ? 4 : o.shieldUp || o.elite ? 1.5 : 1
      if (n > bn) { bn = n; b = e }
    }
    if (!b || (bn < (s.link > 1 ? 2 : keen ? 2.5 : 4) && c.again > (keen ? 4.5 : 1))) return false // 骨牌的第二、三座：有兩個就接著推
    m.fell = s.id; aim(cmd, b); cmd[k] = true; return true
  }
  if (c.again > 0 || c.t > 0 || s) return false
  const q = boss && boss.act !== 'spawn' ? { e: boss, n: 9 } : cluster(E, 3), d = q.e ? hyp(q.e.x - p.x, q.e.z - p.z) : 99
  if (!q.e || q.n < (solo || keen ? 2 : 4) || d > 11) return false
  const f = Math.min(1, Math.max(0.35, (d - 2) / (d || 1))); aim(cmd, { x: p.x + (q.e.x - p.x) * f, z: p.z + (q.e.z - p.z) * f }); cmd[k] = true; return true
}
/** 縫裂刀：挑一個會跟舊裂痕交叉的方向，交點附近人越多越好；回傳 {at, n} */
function crossLine(g, E, from) {
  let best = null, bn = 0
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 6.283, x1 = from.x + Math.sin(a) * 6.5, z1 = from.z + Math.cos(a) * 6.5; let n = 0
    for (const s of g.seams) { const q = crossAt({ x0: from.x, z0: from.z, x1, z1 }, s); if (q) for (const e of E) if (hyp(e.x - q.x, e.z - q.z) < 2.6 + e.r) n += isBoss(e) ? 3 : 1 }
    if (n > bn) { bn = n; best = { x: x1, z: z1 } }
  }
  return { at: best, n: bn }
}
/** 撞棺肩、踏骨靴：留一次翻滾保命，另一次往人堆或敵人旁邊的屍體滾。回傳方向 */
function rollInto(g, E, own) {
  const p = g.player; if (p.cd.roll.n < 2 || p.hp < 30) return null
  let best = null, bn = own('grave') ? 1.9 : 3.9 // 只撞人的話，要撞得到三個才值得
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283, x = p.x + Math.sin(a) * 4, z = p.z + Math.cos(a) * 4; let n = 0
    if (Math.abs(x) > g.arena.hw - 0.6 || Math.abs(z) > g.arena.hh - 0.6 || inPit(g, x, z, -0.5) || g.warns.some((w) => inShape(w, x, z, 0.5))) continue
    if (own('ram')) for (const e of E) if (segDist(e.x, e.z, p.x, p.z, x, z) < 0.8 + e.r) n += isBoss(e) ? 0.5 : e.shieldUp || e.elite ? 0.3 : 1
    if (own('grave')) { let k = 0; for (const c of g.corpses) if (k < 4 && !c.used && segDist(c.x, c.z, p.x, p.z, x, z) < 0.9) { k++; for (const e of E) if (hyp(e.x - c.x, e.z - c.z) < 2.4 + e.r) n += isBoss(e) ? 1.5 : 0.5 } }
    for (const e of E) if (hyp(e.x - x, e.z - z) < 1.6) n -= 0.6 // 滾完站在人堆裡很痛
    if (n > bn) { bn = n; best = { mx: Math.sin(a), mz: Math.cos(a) } }
  }
  return best
}
/** 直接從後面開始打時，照平常的掉落與喜好給 n 件裝備 */
export function kit(seed, kind = 'mix', n = 5) {
  const g = createGame({ seed: seed * 31 + 5 }), r = rng(seed * 101 + 3), own = g.player.relics
  for (let i = 0; i < n; i++) { g.wave = i + 1; g.tomb = i < 5 ? 1 : i < 8 ? 2 : 3; if (i === 5) g.player.names.push('toll'); if (i === 8) g.player.names.push('edict'); const L = pickLoot(g, null); if (L.length) own.push(pickRelic(kind, own, L, r)) }
  return [...own]
}
/** 門的喜好：打法想要的那一招優先，血少時想補血 */
const WANT = { thunder: { bolt: 5, raise: 2 }, fire: { rain: 5, dash: 4 }, thrall: { raise: 5, bolt: 2 }, bolt: { bolt: 5 }, dash: { dash: 5 }, rain: { rain: 5 }, raise: { raise: 5 } }
/** 只用一招的。stele 進場要帶 names: ['stele']（run 會自己帶） */
export const SOLO = ['bolt', 'dash', 'rain', 'raise', 'mash', 'stele'], STYLES = ['thunder', 'fire', 'thrall']

/** 撿哪件（想好就不改）：打法喜好＋能湊幾個共鳴＋一點隨興 */
export function pickRelic(kind, own, list, r, core = null) {
  const pref = PREF[kind] || []
  const val = (q) => (pref.includes(q) ? 9 - pref.indexOf(q) : 0) + (core && skillOf(q) === CORES[core].skill ? 4 : 0) + Object.values(COMBOS).filter((c) => c.parts.includes(q) && c.parts.some((k) => own.includes(k))).length * 3 + r() * 5
  return list.map((q) => [val(q), q]).sort((a, b) => b[0] - a[0])[0][1]
}
export function pickDoor(kind, hp, doors, r) {
  const val = (d) => (d.reward === 'heal' ? (hp < 45 ? 9 : hp < 70 ? 3 : 0) : d.reward === 'any' ? 3 : (WANT[kind] || {})[d.reward] || 1) + r() * 3
  return doors.map((d) => [val(d), d]).sort((a, b) => b[0] - a[0])[0][1]
}
function goalDrop(g, m) {
  if (!g.drops.length) return null
  const key = g.drops[0].id; if (m.dropKey !== key) { m.dropKey = key; m.drop = g.drops[0].core ? pickCore(m.kind, g.drops.map((d) => d.core), m.r) : pickRelic(m.kind, g.player.relics, g.drops.map((d) => d.relic), m.r, g.player.core) }
  return g.drops.find((d) => (d.relic || d.core) === m.drop) || g.drops[0]
}
function goalDoor(g, m) {
  const key = g.doors[0].id; if (m.doorKey !== key) { m.doorKey = key; m.door = pickDoor(m.kind, g.player.hp, g.doors, m.r).id }
  return g.doors.find((d) => d.id === m.door)
}
/** 沒有危險時直直走過去（會繞橋） */
function walkTo(g, o, out, near) {
  const p = g.player; if (hyp(o.x - p.x, o.z - p.z) < near) return out
  const w = steer(g, p, o, 0.45); let dx = w.x - p.x, dz = w.z - p.z, d = hyp(dx, dz) || 1; dx /= d; dz /= d
  for (const q of [...g.arena.pillars, ...g.arena.props]) { if (q.dead && q.kind !== 'lamp') continue; const ox = q.x - p.x, oz = q.z - p.z, l = hyp(ox, oz), f = ox * dx + oz * dz; if (l < q.r + 1.6 && f > 0) { const s = ox * dz - oz * dx > 0 ? -1 : 1; dx += s * dz * 1.2; dz -= s * dx * 1.2; d = hyp(dx, dz) || 1; dx /= d; dz /= d } }
  out.mx = dx; out.mz = dz; return out
}

/** 走位：試 12 個方向，挑最不危險的；react＝看到預警後幾秒才反應 */
function move(g, m, react, keep) {
  const p = g.player, E = ups(g), A = g.arena, drop = goalDrop(g, m), out = { mx: 0, mz: 0, roll: false }
  const safe = !E.length
  if (g.phase === 'take') { const d = hyp(g.boss.x - p.x, g.boss.z - p.z); if (d > g.boss.r + 1.4) { out.mx = (g.boss.x - p.x) / d; out.mz = (g.boss.z - p.z) / d } return out }
  if (!g.drops.length && (g.phase === 'relic' || g.phase === 'door')) { const q = goalPlate(g, m); if (q) return walkTo(g, q, out, 0.4) }
  if (g.phase === 'door') return walkTo(g, goalDoor(g, m), out, 0.2)
  if (g.phase === 'enter') return out
  const W = g.warns.filter((w) => w.t > react), boss = g.boss
  if (drop && safe) return walkTo(g, drop, out, 0.5)
  const go = (m.n = (m.n || 0) + 1) % 3 === 0
  let best = 1e9, bx = 0, bz = 0
  const tide = g.tide && g.tide.t > react, close = (L) => L.reduce((a, b) => (hyp(a.x - p.x, a.z - p.z) < hyp(b.x - p.x, b.z - p.z) ? a : b))
  // 還沒掃到我的捲軸
  const wall = g.scrolls.find((s) => s.t > react && (p.x - s.x) * s.dir > -0.3 && (p.x - s.x) * s.dir < 15)
  const nearE = go ? E.filter((e) => Math.abs(e.x - p.x) < 6.2 && Math.abs(e.z - p.z) < 6.2).map((e) => { const wind = e.act === 'windup' && e.actT > react && KINDS[e.kind].bite, K = e.kind; return { x: e.x, z: e.z, wind, big: isBoss(e), near: e.stun > 0 ? 0 : KINDS[K].bite ? 2.6 : K === 'shield' ? 3.2 : 2.8 } }) : null
  const cost = (x, z, t) => {
    let c = 0
    for (const w of W) { const left = w.dur - w.t; if (inShape(w, x, z, 0.6)) c += left < t + 0.35 ? 60 : 22 }
    for (const e of nearE) {
      const dx = e.x - x, dz = e.z - z, d2 = dx * dx + dz * dz; if (d2 > 10.3) continue
      const d = Math.sqrt(d2)
      if (e.big) { c += d < 3 ? 6 : 0; continue }
      if (e.wind && d < 2) c += 25
      if (d < e.near) c += (e.near - d) * 7
    }
    for (const s of g.shots) { const d = segDist(x, z, s.x, s.z, s.x + s.vx * 0.55, s.z + s.vz * 0.55); if (d < 1) c += 18 * (1.2 - d) }
    const wx = A.hw - Math.abs(x), wz = A.hh - Math.abs(z); if (wx < 2.5) c += (2.5 - wx) * 4; if (wz < 2.5) c += (2.5 - wz) * 4
    for (const q of A.pillars) { const d = hyp(q.x - x, q.z - z); if (d < 1.6) c += 6 }
    for (const q of A.props) if (!q.dead || q.kind === 'lamp') { const d = hyp(q.x - x, q.z - z); if (d < q.r + 0.7) c += 6 }
    if (A.pits.length && inPit(g, x, z, -0.4)) c += 9
    for (const r of g.rains) if (r.hostile && r.t > react && hyp(r.x - x, r.z - z) < r.r + 0.5) c += 16
    for (const k of g.inks) if (hyp(k.x - x, k.z - z) < k.r) c += 1.2
    for (const t of g.tiles) if (t.state === 'crack' && t.t > react && x > t.x0 - 0.3 && x < t.x1 + 0.3 && z > t.z0 - 0.3 && z < t.z1 + 0.3) c += 12
    for (const k of g.coals) if (hyp(k.x - x, k.z - z) < 1) { c -= 4; break } // 火種順路就踩
    if (tide) { let q = 99; for (const k of g.tide.pages) q = Math.min(q, hyp(k.x - x, k.z - z) - k.r + 0.3); if (q > 0) c += 8 + q * 6 }
    return c
  }
  let goal = null; const still = p.core === 'walk' && m.brk && E.length && g.rains.some((r) => r.core) ? 3.2 : 0
  if (drop && (safe || (g.phase === 'relic'))) goal = drop
  else if (E.length) { const n = E.reduce((a, b) => (hyp(a.x - p.x, a.z - p.z) < hyp(b.x - p.x, b.z - p.z) ? a : b)), d = hyp(n.x - p.x, n.z - p.z); const w = keep; goal = { x: n.x + ((p.x - n.x) / (d || 1)) * w, z: n.z + ((p.z - n.z) / (d || 1)) * w } }
  else goal = { x: 0, z: 1 }
  const lamp = A.props.find((q) => q.kind === 'lamp' && !q.dead), cof = coffin(g)
  if (lamp && E.length) { const L = E.filter((e) => hyp(e.x - lamp.x, e.z - lamp.z) < 6); const n = L[0] || lamp, d = hyp(p.x - n.x, p.z - n.z) || 1; goal = { x: n.x + ((p.x - n.x) / d) * 4, z: n.z + ((p.z - n.z) / d) * 4 } }
  if (cof && E.length < 22) { const d = hyp(p.x - cof.x, p.z - cof.z) || 1; goal = { x: cof.x + ((p.x - cof.x) / d) * 3.4, z: cof.z + ((p.z - cof.z) / d) * 3.4 } }
  let pull = 1
  if (g.water && g.phase === 'wave' && (g.water.deep || g.water.rising)) goal = close(A.mounds)
  if (g.mirror && m.brk && m.kind !== 'plain') { const v = E.filter((e) => e.veiled); if (v.length && E.length - v.length < 6) { const t = v.reduce((a, b) => (hyp(a.x + p.x, a.z - p.z) < hyp(b.x + p.x, b.z - p.z) ? a : b)); goal = { x: -t.x * 0.75, z: t.z * 0.75 }; pull = 1.5 } } // 站到能讓倒影打到他的地方
  if (g.player.stolen && m.brk) { const t = E.find((e) => e.loot); if (t) { const d = hyp(t.x - p.x, t.z - p.z) || 1; if (d > 6) { goal = { x: t.x + ((p.x - t.x) / d) * 5, z: t.z + ((p.z - t.z) / d) * 5 }; pull = 1.5 } } }
  if (boss && boss.held && m.kind !== 'meek') { const d = hyp(boss.x - p.x, boss.z - p.z) || 1; goal = { x: boss.x + ((p.x - boss.x) / d) * 4, z: boss.z + ((p.z - boss.z) / d) * 4 } }
  if (boss && boss.copying > 0.2 && m.brk) { const d = hyp(boss.x - p.x, boss.z - p.z) || 1; goal = { x: boss.x + ((p.x - boss.x) / d) * 3.5, z: boss.z + ((p.z - boss.z) / d) * 3.5 } }
  if (tide) { goal = close(g.tide.pages); pull = hyp(goal.x - p.x, goal.z - p.z) < 1 ? 1 : 4 }
  if (wall && Math.abs(p.z - wall.gapZ) > 1.1) { goal = { x: p.x, z: wall.gapZ }; pull = 5 }
  goal = steer(g, p, goal, 0.45)
  for (let i = 0; go && i <= 14; i++) {
    const a = (i / 14) * 6.283, k = i === 14 ? 0 : 1, mx = Math.sin(a) * k, mz = Math.cos(a) * k
    let c = cost(p.x + mx * 1.3, p.z + mz * 1.3, 0.22) + cost(p.x + mx * 2.8, p.z + mz * 2.8, 0.45) * 0.6
    c += hyp(goal.x - p.x - mx * 1.3, goal.z - p.z - mz * 1.3) * (drop && goal === drop ? 4 : pull) - (mx * (m.lx || 0) + mz * (m.lz || 0)) * 0.7
    if (still && !k) c -= still // 走火：不危險就站著
    if (c < best) { best = c; bx = mx; bz = mz }
  }
  if (goal === drop && drop && hyp(drop.x - p.x, drop.z - p.z) < 0.5) bx = bz = 0
  if (!go) { bx = m.lx || 0; bz = m.lz || 0 }
  m.lx = bx; m.lz = bz; out.mx = bx; out.mz = bz
  // 走不掉才翻滾
  let danger = false
  for (const w of W) if (w.dur - w.t < 0.17 && inShape(w, p.x, p.z, 0.3)) danger = true
  for (const e of E) { const d = hyp(e.x - p.x, e.z - p.z); if (KINDS[e.kind].bite && e.act === 'windup' && e.actT > Math.max(react, 0.3) && d < 1.7) danger = true; if (e.kind === 'ghoul' && e.act === 'attack' && d < 1.8) danger = true }
  for (const s of g.shots) { const d = hyp(s.x - p.x, s.z - p.z); if (d < 1.3 && (s.vx * (p.x - s.x) + s.vz * (p.z - s.z)) > 0) danger = true }
  for (const r of g.rings) if (r.hostile && !r.done) { const gap = hyp(r.x - p.x, r.z - p.z) - r.r; if (gap > 0 && gap < 1.15) { danger = true; const d = hyp(r.x - p.x, r.z - p.z) || 1; out.mx = (r.x - p.x) / d; out.mz = (r.z - p.z) / d } }
  if (wall && g.scrolls.some((s) => s === wall && s.t > s.wait) && Math.abs(p.x - wall.x) < 1.1 && Math.abs(p.z - wall.gapZ) > 1.5) { danger = true; out.mx = -wall.dir; out.mz = 0 }
  if (tide && !g.tide.on && !(danger && W.some((w) => inShape(w, p.x, p.z, 0.3)))) { const q = close(g.tide.pages), d = hyp(q.x - p.x, q.z - p.z); if (d > q.r + (g.tide.dur - 3.5 - g.tide.t) * 5) { danger = true; out.mx = (q.x - p.x) / d; out.mz = (q.z - p.z) / d } } // 走路來不及就滾過去
  if (danger && p.inv < 0.05 && p.cd.roll.n > 0 && m.slip > (m.miss || 0)) out.roll = true
  if (!danger) m.slip = m.r()
  if (boss) out.boss = boss
  return out
}
const coffin = (g) => { const p = g.player; let b = null, bd = 1e9; for (const q of g.arena.props) if (q.kind === 'coffin' && !q.dead) { const d = hyp(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = q } } return b }
const front = (e, p) => e.shieldUp && Math.abs(wrap(Math.atan2(p.x - e.x, p.z - e.z) - e.a)) < 1.25
function cluster(E, r) { let b = null, n = 0; for (const e of E) { let k = 0; for (const o of E) if (hyp(o.x - e.x, o.z - e.z) < r) k++; if (k > n) { n = k; b = e } } return { e: b, n } }
function dashLine(g, E, from, len = 6.5) { // 哪個方向一刀砍最多
  let best = null, bn = 0
  for (const e of E) {
    const d = hyp(e.x - from.x, e.z - from.z); if (d > len + 0.1 || d < 0.1) continue
    const ux = (e.x - from.x) / d, uz = (e.z - from.z) / d; let n = 0
    for (const o of E) if (segDist(o.x, o.z, from.x, from.z, from.x + ux * len, from.z + uz * len) < 1.3) n += o.shieldUp ? 2.5 : o.hp <= 30 ? 1.1 : 0.8
    if (n > bn) { bn = n; best = { x: from.x + ux * len, z: from.z + uz * len, e } }
  }
  return { at: best, n: bn }
}
const aim = (c, o) => { c.tx = o.x; c.tz = o.z }

/** 各種核心想離敵人多遠：[小怪, 頭目] */
const KEEP = { walk: [3.6, 3.8], chain: [4.2, 4.2], tumble: [3.8, 4.2], lead: [5.6, 6] }
/** react＝看到預警後幾秒才動：0.22 是快手，0.45 接近一般人 */
export function makeBot(kind, seed = 1, react = 0.22, { torn = null, whole = false } = {}) { // whole：能整張撕就整張撕；torn：見 tearChoice
  const r = rng(seed * 7919 + 13), m = { kind, r, slip: 1, miss: 0, think: 0, torn }
  const solo = SOLO.includes(kind) || kind === 'roll', smart = !solo
  m.miss = 0.1; m.brk = !solo && kind !== 'mono' && kind !== 'stubborn' // mono 只用鏈雷；stubborn 什麼都會，就是不打斷抄錄
  return (g) => {
    const p = g.player, cmd = { mx: 0, mz: 0, tx: p.tx, tz: p.tz }; if (g.swap) { cmd.swap = swapChoice(g); return cmd } if (g.tear) { cmd.tear = m.brk ? tearChoice(g, torn, whole) : 'back'; return cmd }
    const CD = stock(p.cd)
    const E = ups(g).filter((e) => !e.hunter && (!e.veiled || kind === 'plain' || solo)), boss = g.boss && g.boss.act !== 'kneel' ? g.boss : null // hunter：墓誌的蒙面追兵，打不傷，誰都不打他
    const keep = p.write ? 2.6 : kind === 'dash' ? 4 : kind === 'raise' ? 7 : smart && p.relics.includes('vigil') && g.thralls.length > 1 ? boss ? 5 : 3.2 : smart && KEEP[p.core] ? KEEP[p.core][boss ? 1 : 0] : boss ? 5 : 4.8
    const mv = move(g, m, react, keep); cmd.mx = mv.mx; cmd.mz = mv.mz; cmd.roll = mv.roll
    if (g.phase === 'take' || g.phase === 'door' || g.phase === 'enter') return cmd
    const cof = coffin(g), cd0 = hyp((cof?.x ?? 99) - p.x, (cof?.z ?? 99) - p.z)
    if (!E.length && g.mirror && smart && kind !== 'plain' && g.enemies.length && !p.dash && !p.roll) { m.think -= 1 / 60; tomb3(g, m, cmd, E, CD, null, (k, at, wait = 0.22) => { aim(cmd, at); cmd[k] = true; m.think = wait }); return cmd }
    if (!E.length && cof && !p.dash && !p.roll) { if (CD.rain.t <= 0 && cd0 < 8 && kind !== 'dash') { aim(cmd, cof); cmd.rain = true } else if (CD.dash.t <= 0 && cd0 < 6) { aim(cmd, cof); cmd.dash = true } return cmd }
    if (m.hold > 0) { m.hold--; const n = E.filter((e) => !(e.dome > 0)).sort((a, b) => hyp(a.x - p.x, a.z - p.z) - hyp(b.x - p.x, b.z - p.z))[0]; if (n) aim(cmd, n); cmd.bolt = m.hold > 0 && p.cd.bolt.n > 0; return cmd }
    if (m.load) { // 獨雷：按住蓄到滿；被貼身或封住就提早放
      const near = E.reduce((a, b) => (a && hyp(a.x - p.x, a.z - p.z) < hyp(b.x - p.x, b.z - p.z) ? a : b), null), no = !near || [p.sealed, p.stolen].some((q) => q?.skill === 'bolt') || p.cd.bolt.n <= 0 || boss?.dome > 0 || boss?.copying > 0
      if (no) { m.load = false; return cmd }
      const T = E.filter((e) => !front(e, p) && !(e.dome > 0) && !blocked(g, p, e) && hyp(e.x - p.x, e.z - p.z) < 11.5), val = (e) => (isBoss(e) ? 8 : 0) + E.filter((o) => hyp(o.x - e.x, o.z - e.z) < 4.5).length - hyp(e.x - p.x, e.z - p.z) * 0.3, t = T.length ? T.reduce((a, b) => (val(b) > val(a) ? b : a)) : near
      aim(cmd, t); const hurry = p.charge > 0.25 && E.some((e) => e.act === 'windup' && hyp(e.x - p.x, e.z - p.z) < 2)
      if (p.charge >= 1 || hurry || !T.length) m.load = false; else cmd.bolt = true
      return cmd
    }
    if (kind === 'roll') { if (E.length && p.cd.roll.n > 0 && !p.roll) { const n = E.reduce((a, b) => (hyp(a.x - p.x, a.z - p.z) < hyp(b.x - p.x, b.z - p.z) ? a : b)); if (hyp(n.x - p.x, n.z - p.z) < 5) cmd.roll = true } return cmd } // 只會翻滾（配縱火者）
    if (p.volley && E.length) { const T = E.filter((e) => !(e.dome > 0) && hyp(e.x - p.x, e.z - p.z) < 12); if (T.length) { const open = T.filter((e) => !front(e, p)), c = boss && open.includes(boss) ? boss : cluster(open.length ? open : T, 2.5).e; aim(cmd, c) } return cmd } // 唸彈：邊吐邊跟著人堆轉
    if (!E.length || p.dash || p.roll || ((m.k = (m.k || 0) + 1) & 1 && kind !== 'mash')) return cmd
    const stay = g.tide && g.tide.t > 0.8 && !(boss && boss.copying > 0.2)
    let cd = stay ? { ...CD, dash: { t: 9, again: 0 }, ...(p.sealed && p.sealed.skill !== 'dash' ? { [p.sealed.skill]: { n: 0, max: 3, t: 9, again: 0 } } : null) } : p.sealed ? { ...CD, [p.sealed.skill]: { n: 0, max: 3, t: 9, again: 0 } } : CD, near = E.reduce((a, b) => (hyp(a.x - p.x, a.z - p.z) < hyp(b.x - p.x, b.z - p.z) ? a : b)), nd = hyp(near.x - p.x, near.z - p.z)
    if (kind === 'mash') { aim(cmd, near); const k = ['bolt', 'dash', 'rain', 'raise', 'name'][Math.floor(r() * 5)]; cmd.roll = r() < 0.03; if (r() < 0.12) cmd[k] = true; return cmd }
    if (kind === 'bolt' || kind === 'mono') { const c = E.filter((e) => !front(e, p) && !blocked(g, p, e) && hyp(e.x - p.x, e.z - p.z) < 12); const t = c.sort((a, b) => hyp(a.x - p.x, a.z - p.z) - hyp(b.x - p.x, b.z - p.z))[0]; aim(cmd, t || near); if (t && cd.bolt.n > 0) cmd.bolt = true; return cmd }
    if (kind === 'dash') { const l = dashLine(g, E, p); if (cd.dash.again > 0) { cmd.dash = cd.dash.again < 0.9 } else if (l.at && cd.dash.t <= 0 && (l.n > 1 || nd < 5)) { aim(cmd, l.at); cmd.dash = true } return cmd }
    if (kind === 'rain') { const c = cluster(E, 3); if (cd.rain.t <= 0 && c.e) { aim(cmd, { x: c.e.x + (p.x - c.e.x) * 0.25, z: c.e.z + (p.z - c.e.z) * 0.25 }); cmd.rain = true } return cmd }
    if (kind === 'raise') { if (cd.raise.t <= 0 && nd < 9) { aim(cmd, { x: (p.x + near.x) / 2, z: (p.z + near.z) / 2 }); cmd.raise = true } return cmd }

    if (kind === 'stele') { aim(cmd, near); for (const k of ['name', 'name2']) if (cd[k].id === 'stele') useStele(g, m, cmd, k, E, cd[k], boss, true); return cmd }

    // ── 會玩的：依場合 ──
    aim(cmd, near); const own = (q) => p.relics.includes(q)
    for (const k of ['stolen', 'robbed']) { const q = p[k]?.skill || p[k]?.slot; if (q) cd = { ...cd, [q]: { n: 0, max: 3, t: 9, again: 0, id: null } } }
    if ((g.tomb === 3 || g.omen === 'shade') && tomb3(g, m, cmd, E, cd, boss, (k, at, wait = 0.22) => { aim(cmd, at); cmd[k] = true; m.think = wait + r() * 0.12 })) { m.think -= 1 / 60; return cmd }
    if (kind === 'meek' && boss && boss.held) cd = { ...cd, dash: { t: 9, again: 0 } } // 不搶
    if (boss && boss.copying > 0.2 && m.brk) { // 舉筆：斬過去打斷
      const d = hyp(boss.x - p.x, boss.z - p.z)
      if (d < 7 && (cd.dash.t <= 0 || cd.dash.again > 0)) { aim(cmd, boss); cmd.dash = true }
      if (cd.dash.t < 0.8) return cmd
    }
    for (const k of ['name', 'name2']) if (cd[k].id === 'edict') {
      const c = cd[k], hits = (q) => E.filter((e) => hyp(e.x - q.x, e.z - q.z) < 1.9 + e.r).length
      if (c.again > 0 && own('loop')) { // 圈赦筆：繞一圈回到起點再按
        const s = p.write.pts[0], d = hyp(s.x - p.x, s.z - p.z); if (p.write.n >= 10 && d < 1.7) { cmd[k] = true; return cmd }
        if (!cmd.roll) { const o = m.ring, a = Math.atan2(p.x - o.x, p.z - o.z), q = hyp(p.x - o.x, p.z - o.z) - 2.7, x = Math.cos(a) - Math.sin(a) * q, z = -Math.sin(a) - Math.cos(a) * q, l = hyp(x, z) || 1; cmd.mx = x / l; cmd.mz = z / l }
      } else if (c.again > 0) { if (g.glyphs.length > 5 && g.glyphs.reduce((a, q) => a + (hits(q) ? 1 : 0), 0) >= 4) { cmd[k] = true; return cmd } }
      else if (c.t <= 0 && (E.filter((e) => hyp(e.x - p.x, e.z - p.z) < 7).length >= 5 || (boss && nd < 6))) { const d = nd || 1; m.ring = { x: p.x + ((near.x - p.x) / d) * 2.7, z: p.z + ((near.z - p.z) / d) * 2.7 }; cmd[k] = true; return cmd }
    }
    if (cd.name.id === 'toll' && cd.name.t <= 0 && (E.filter((e) => hyp(e.x - p.x, e.z - p.z) < 6).length >= 5 || (boss && (boss.dome > 0 || boss.stun > 0 || g.tomb >= 2) && hyp(boss.x - p.x, boss.z - p.z) < 6) || (g.phase === 'finale' && nd < 3))) { cmd.name = true; return cmd }
    for (const k of ['name', 'name2']) if (cd[k].id === 'stele' && !(boss && boss.held) && useStele(g, m, cmd, k, E, cd[k], boss, false)) return cmd
    if (p.core) { // 王的名也可能在 F 格
      if (cd.name2.id === 'toll' && cd.name2.t <= 0 && (E.filter((e) => hyp(e.x - p.x, e.z - p.z) < 6).length >= 5 || (boss && hyp(boss.x - p.x, boss.z - p.z) < 6))) { cmd.name2 = true; return cmd }
      const keep = m.think; m.think -= 1 / 60; if (!(boss && boss.dome > 0.5) && playCore(g, m, cmd, E, cd, boss, nd, (k, at, wait = 0.22) => { aim(cmd, at); cmd[k] = true; m.think = wait + r() * 0.12 })) return cmd
      m.think = keep
    }
    if (boss && boss.dome > 0.5) {
      const d = hyp(boss.x - p.x, boss.z - p.z)
      if (boss.actT > 0.45 && d < 7 && (cd.dash.t <= 0 || cd.dash.again > 0)) { aim(cmd, boss); cmd.dash = true; return cmd }
      if (d > 5.5) { cmd.mx = (boss.x - p.x) / d; cmd.mz = (boss.z - p.z) / d }
    }
    if ((own('ram') || own('grave')) && !cmd.roll && !p.write) { const q = rollInto(g, E, own); if (q) { Object.assign(cmd, q); cmd.roll = true; return cmd } }
    m.think -= 1 / 60; if (m.think > 0) return cmd
    const act = (k, at, wait = 0.22) => { aim(cmd, at); cmd[k] = true; m.think = wait + r() * 0.12; return cmd }
    const c = cluster(E, 3), close = E.filter((e) => hyp(e.x - p.x, e.z - p.z) < 4.5).length
    const sh = E.find((e) => e.shieldUp && hyp(e.x - p.x, e.z - p.z) < 6)
    if (cd.dash.again > 0 && cd.dash.again < 0.95) { const back = E.filter((e) => segDist(e.x, e.z, p.x, p.z, p.home.x, p.home.z) < 1.6).length; if (back >= 1 || own('boots')) return act('dash', near) }
    if (cof && kind !== 'mash') { // 棺先拆：斬得到就斬，不然落火
      if (cd.dash.t <= 0 && cd0 < 6) return act('dash', cof)
      if (cd.rain.t <= 0 && cd0 < 9) return act('rain', cof)
    }
    if (p.torn.length) { // 換過的招自己一套用法，用完就當作沒有，底下照舊打其他招
      if (playTorn(g, m, E, cd, boss, nd, near, act)) return cmd
      const off = { n: 0, max: 3, t: 9, again: 0 }; cd = { ...cd }; for (const k of ['bolt', 'dash', 'rain', 'raise']) if (tornOf(g, k)) cd[k] = off
    }
    { const bell = g.arena.props.find((q) => q.kind === 'bell' && q.cd <= 0 && hyp(q.x - p.x, q.z - p.z) < 11 && E.filter((e) => !e.stun && hyp(e.x - q.x, e.z - q.z) < 3.5).length >= 4); if (bell && cd.bolt.n > 0) return act('bolt', bell) }
    if (cd.dash.t <= 0) {
      const cut = g.links.find((q) => hyp((q.x1 + q.x2) / 2 - p.x, (q.z1 + q.z2) / 2 - p.z) < 5); if (cut) return act('dash', { x: (cut.x1 + cut.x2) / 2, z: (cut.z1 + cut.z2) / 2 })
      for (const q of g.arena.props) if (q.kind === 'shelf' && !q.dead) { // 書架後面站了三個以上就推倒
        const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz); if (d > 5.5 || d < 1.6) continue
        if (E.filter((e) => segDist(e.x, e.z, q.x, q.z, q.x + (dx / d) * 4, q.z + (dz / d) * 4) < 1.2 + e.r).length >= 3) return act('dash', q)
      }
    }
    if (cd.bolt.n > 0 && !wet(g, p)) { const b = g.bells.find((q) => q.stay && q.left > 0 && q.t > q.next && hyp(q.x - p.x, q.z - p.z) < 11 && (E.filter((e) => hyp(e.x - q.x, e.z - q.z) < 5).length >= 3 || (boss && hyp(boss.x - q.x, boss.z - q.z) < 6))); if (b) return act('bolt', b) } // 對留著的鐘補招
    if (own('leash') && cd.raise.again > 0 && cd.raise.again < 5.6 && c.n >= 3 && hyp(c.e.x - p.x, c.e.z - p.z) < 13) return act('raise', c.e)
    if (own('beam') && !wet(g, p) && cd.bolt.n === cd.bolt.max && nd < 11 && nd > 2.5 && (boss || E.length >= 6)) { m.hold = 32; return cmd }
    // 打自己的亡僕
    if (own('rod') && cd.bolt.n > 0 && !wet(g, p)) { const t = g.thralls.find((q) => q.act !== 'spawn' && hyp(q.x - p.x, q.z - p.z) < 11 && E.filter((e) => hyp(e.x - q.x, e.z - q.z) < 2.8 + e.r).length >= (kind === 'thrall' ? 1 : 2)); if (t) return act('bolt', t) }
    if (cd.rain.t <= 0 && c.n >= (kind === 'fire' ? 2 : 4)) { const q = own('cloak') ? (nd < 4 ? p : null) : c.e; if (q) return act('rain', { x: q.x + (p.x - q.x) * 0.2, z: q.z + (p.z - q.z) * 0.2 }) }
    if (cd.rain.t <= 0 && boss && (boss.act === 'stun' || boss.act === 'windup' || kind === 'fire') && boss.dome <= 0 && hyp(boss.x - p.x, boss.z - p.z) < (own('cloak') ? 3.6 : 11)) return act('rain', boss)
    if (cd.raise.t <= 0 && (close >= (kind === 'thrall' ? 1 : 3) || boss || (kind === 'thrall' && nd < 8))) { const corpse = g.corpses.find((q) => hyp(q.x - p.x, q.z - p.z) < 6); return act('raise', corpse && close < 4 ? corpse : { x: (p.x + near.x) / 2, z: (p.z + near.z) / 2 }) }
    if (cd.dash.t <= 0) {
      if (own('seam') && g.seams.length) { const q = crossLine(g, E, p); if (q.n >= 2) return act('dash', q.at) }
      if (sh) return act('dash', sh)
      const l = dashLine(g, E, p), raining = own('cloak') && own('boots') && g.rains.length
      if (l.at && (!boss || boss.stun > 0 || boss.since < 9) && l.n >= (raining || own('boots') ? 1 : boss ? 0.8 : 1.6)) return act('dash', l.at)
    }
    if ((cd.bolt.n > 0 || (p.free && !tornOf(g, 'bolt') && !p.sealed && !p.stolen && !p.robbed)) && !wet(g, p)) { // 站在水裡不放雷
      const T = E.filter((e) => hyp(e.x - p.x, e.z - p.z) < 12 && !front(e, p) && !blocked(g, p, e) && !(e.dome > 0))
      const val = (e) => (e.stun > 0 ? 6 : 0) - (e.stone >= 0.5 ? 6 : 0) + (e.kind === 'caster' ? 5 : 0) + (e.kind === 'ghoul' ? 2 : 0) + E.filter((o) => o !== e && hyp(o.x - e.x, o.z - e.z) < 4.5).length - hyp(e.x - p.x, e.z - p.z) * 0.3
      T.sort((a, b) => val(b) - val(a))
      // 省著用：留一發給咒祭或暈住的敵人
      if (T[0] && (cd.bolt.n > 1 || p.free || val(T[0]) > 3 || nd < 2.4)) { const n = 0.35; return act('bolt', { x: T[0].x + (r() - 0.5) * n, z: T[0].z + (r() - 0.5) * n }, 0.3) }
    }
    return cmd
  }
}

const R3 = { seized: 1, takeBack: 1, crackStone: 1, steal: 1, stealBack: 1, fallHurt: 1, veilBlock: 1, shadeBreak: 1, seizeCast: 1 }
const COMBAT = { wave: 1, boss: 1, finale: 1 }
/** 跑一場，回傳量測 */
export function run(kind, seed, { names = kind === 'stele' ? ['stele'] : [], last = [], limit = 1500, stop = null, react = 0.22, tear = null, whole = false, ...opt } = {}) { // tear：撕哪個名，見 tearChoice（opt 的 torn 是帶進場的）
  const g = createGame({ seed, names, last, whole, ...opt }), bot = makeBot(kind, seed, react, { torn: tear, whole }), casts = {}, log = [], R = { kind, seed, first: null, relic: null, boss: null, bossLen: null, waves: 0, dmg: {}, combat: 0, hp: [], relics: [], kills: {}, solo10: 0, win10: 0, domeBreak: 0, domeBurst: 0, rooms: [], fall: 0, bell: 0, lampOut: 0, coffin: 0, king: false, tomb2: null, copyBreak: 0, copied: 0, shock: 0, shelf: 0, split: 0, cut: 0 }
  // king＝打贏喪鐘王；tomb2＝第二座：{t0 進去的時間, clear 清完到第幾間, bossT 王戰開始, bossLen, kneel}
  let bt = 0
  for (let i = 0; i < limit * 60; i++) {
    step(g, bot(g))
    for (const e of drain(g)) {
      if (e.type === 'cast') { casts[e.skill] = (casts[e.skill] || 0) + 1; log.push([g.t, e.skill]) }
      else if (e.type === 'spawn') { if (R.first === null) R.first = g.t }
      else if (e.type === 'warn') { if (R.contact == null) R.contact = g.t }
      else if (e.type === 'relic') { R.relic ??= g.t }
      else if (e.type === 'drop') { R.drop ??= g.t }
      else if (e.type === 'wave') R.rooms.push({ id: g.room.id, n: e.n, elite: g.room.elite, t0: g.t, t: null })
      else if (e.type === 'tomb') { if (R.tomb2) R.tomb2.end = g.t; R[e.n === 3 ? 'tomb3' : 'tomb2'] = { t0: g.t, clear: e.n === 3 ? 8 : 5, boss: false, bossLen: null, kneel: false } }
      else if (e.type === 'hurt' && g.boss) { const q = g.boss.move + (g.boss.held ? '+' : ''); (R.hurtBy ||= {})[q] = (R.hurtBy[q] || 0) + e.dmg }
      else if (R3[e.type]) R[e.type] = (R[e.type] || 0) + 1
      else if (e.type === 'copyBreak' || e.type === 'copied' || e.type === 'shock') R[e.type]++
      else if (e.type === 'shelfFall') R.shelf++
      else if (e.type === 'split') R.split++
      else if (e.type === 'linkCut') R.cut++
      else if (e.type === 'clear') { R.waves = e.n; if (R.tomb3) R.tomb3.clear = e.n; else if (R.tomb2) R.tomb2.clear = e.n; R.hp.push(g.player.hp); const q = R.rooms.at(-1); q.t = g.t - q.t0 }
      else if (e.type === 'fall') R.fall++
      else if (e.type === 'bellHit') R.bell++
      else if (e.type === 'lampOut') R.lampOut++
      else if (e.type === 'coffinBreak') R.coffin++
      else if (e.type === 'boss') { bt = g.t; if (g.tomb === 3) R.tomb3.boss = true; else if (g.tomb === 2) R.tomb2.boss = true; else R.boss = g.t }
      else if (e.type === 'bossKneel') { if (g.tomb === 3) { R.tomb3.bossLen = g.t - bt; R.tomb3.kneel = true } else if (g.tomb === 2) { R.tomb2.bossLen = g.t - bt; R.tomb2.kneel = true } else { R.king = true; R.kingT = g.t; R.bossLen = g.t - bt } R.hp.push(g.player.hp) }
      else if (e.type === 'hurt' && g.tomb >= 2) R.took = (R.took || 0) + e.dmg
      else if (e.type === 'dead') R.by = e.by
      else if (e.type === 'die') R.kills[e.source] = (R.kills[e.source] || 0) + 1
      else if (e.type === 'hit') R.dmg[e.source] = (R.dmg[e.source] || 0) + e.dmg
      else if (e.type === 'domeBreak' || e.type === 'domeBurst') R[e.type]++
    }
    if (COMBAT[g.phase] && g.enemies.length) R.combat++
    if (i % 30 === 0 && g.t > 10 && COMBAT[g.phase]) { let s = null, one = true, n = 0; for (let j = log.length - 1; j >= 0 && log[j][0] > g.t - 10; j--) { n++; if (s === null) s = log[j][1]; else if (s !== log[j][1]) { one = false; break } } R.win10++; if (one && n > 0) R.solo10++ }
    if (g.phase === 'win' || g.phase === 'dead' || (stop && (stop === g.phase || (stop === 'tomb3' && R.tomb3)))) break
  }
  return { ...R, bossHp: g.boss ? g.boss.hp / g.boss.hpMax : null, end: g.phase, t: g.t, wave: g.wave, casts, relics: [...g.player.relics], combos: [...g.player.combos], killsN: g.kills, room: R.waves >= 1, win: g.phase === 'win', timeout: g.phase !== 'win' && g.phase !== 'dead' }
}
export { SKILLS, skillOf }
