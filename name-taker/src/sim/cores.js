// 流派核心與裝備上限。規格 docs/build.md，名稱與說明在 data.js 的 CORES。沒有核心時這裡全部不跑，也不抽亂數、不領編號
import { CORES, CAP, SALVAGE, RELICS, COMBOS, SKILLS, RULES, STEP } from './data.js'
import { rnd, id, emit, dist, hyp, clamp, has, isBoss, alive, areaHit, damage, hitProps, multi, freeze, segDist, inPit } from './core.js'
import { addRain, addThrall, gainRelic } from './player.js'
import { dropBlades } from './tomb3.js'
import { throwMoon } from './gear2.js'
import { rainEnd } from './gear.js'
import { FIRE } from './tomb2.js'
import { GEAR4 } from './gear4.js'
import { fewer } from './boons.js'
import { coreTorn, awake, rust, unrust } from './torn.js'

/** 全部數值。[a, b]＝從 a 變到 b；pow＝第一、二、三座墓各打幾成：往下走每一級都多出新的炸法，單下的重量就少一點。連斬不可低於 0.55，不然第一刀砍不死爬屍 */
export const CORE = {
  pick: { n: 3, last: 0.5, unseen: 3, heal: 0.55 },
  solo: { pow: [1.05, 0.68, 0.7], charges: 1, cd: 1.8, hold: 0.75, tap: 0.15, dmg: [42, 100], jumps: [3, 8], jumpR: [4.5, 6], fork: 4, r: 1.7, burst: 16, skyAt: 0.9, skyWait: 0.25, skyR: 1.9, sky: 18, more: 2, moreMul: 0.7 },
  walk: { pow: [0.65, 0.65, 0.7], dash: 2, dur: 7, r: 2.6, max: 5, grow: 1.5, shrink: 0.5, cloak: 0.8, dmg: [5, 8], ember: { r: 1.4, dur: 2.5, max: 8 }, ring: { every: 1.2, r: 7, dmg: 14, push: 9 } },
  lead: { pow: [1, 0.68, 0.95], more: 2, cap: [10, 10, 14], cd: 8, bite: 10, v: 6.2, seek: 12, bolt: 0.5, rage: 3, rageR: 3, rageV: 1.5, rise: 0.35, life: 6, splash: { r: 1.5, dmg: 6 }, inner: 5, outerR: 3.6, king: 0.5 },
  chain: { pow: [0.9, 0.65, 0.6], n: 3, cd: [2.8, 2.8, 1.6], win: 2.2, max: 5, len: 0.6, dmg: 0.06, w: 0.08, shield: 2, moons: [1, 1, 6], fan: 0.4, moon: 0.25, flying: 24, echo: 1, echoBoth: 1.5, embers: 5 },
  tumble: { pow: [1.4, 1.4, 1.25], more: 1, cd: 1.1, inv: 0.19, reach: 0.8, dmg: 22, push: 9, wait: 0.6, r: 2.2, r2: 2.9, after: 16, times: [1, 2, 3], again: 0.35, max: 6, len: 1 },
  warden: { pow: [1.02, 0.6, 0.42], cd: [6, 6, 3], len: 8.5, ready: 0.15, link: [0, 2, 4], fan: (28 * Math.PI) / 180, side: 0.5 },
}
/** 現在這一級打幾成；沒有這種核心＝1 */
export const pow = (g, c) => (g.player.core === c ? CORE[c].pow[coreLv(g) - 1] : 1)
const lerp = ([a, b], k) => a + (b - a) * k
/** 現在幾級：第幾座墓就是幾級 */
export const coreLv = (g) => Math.min(3, g.tomb)
export const core = (g, c) => g.player.core === c
/** 是這種核心，而且到了這一級 */
const at = (g, c, n) => core(g, c) && coreLv(g) >= n

// ── 發核心 ──
export const coreDue = (g) => !g.player.core && !g.noCore
/** 六個抽三個：最近選過的少出現，從沒選過的多出現 */
export function pickCores(g) {
  const P = CORE.pick, w = (c) => P.last ** g.last.filter((q) => q === c).length * (g.unseen.cores.includes(c) ? P.unseen : 1), out = []; let left = Object.keys(CORES)
  while (out.length < P.n && left.length) { let r = rnd(g) * left.reduce((s, c) => s + w(c), 0), q = left[left.length - 1]; for (const c of left) { r -= w(c); if (r < 0) { q = c; break } } out.push(q); left = left.filter((c) => c !== q) }
  return out
}
export function gainCore(g, c, quiet) {
  const p = g.player, cd = p.cd; if (!Object.hasOwn(CORES, c ?? '') || p.core) return false
  p.core = c; p.charge = 0
  if (c === 'solo') { cd.bolt.max = Math.max(1, cd.bolt.max - SKILLS.bolt.charges + CORE.solo.charges); cd.bolt.n = cd.bolt.max; cd.bolt.t = 0; cd.bolt.dur = CORE.solo.cd }
  else if (c === 'walk') cd.dash.dur = SKILLS.dash.cd + CORE.walk.dash
  else if (c === 'lead') cd.raise.dur = CORE.lead.cd
  else if (c === 'chain') { Object.assign(cd.dash, { n: CORE.chain.n, max: CORE.chain.n, t: 0 }); coreGrown(g); cd.rain.t = 0; p.embers = CORE.chain.embers }
  else if (c === 'tumble') { unrust(g); cd.roll.max += CORE.tumble.more; cd.roll.n = cd.roll.max; cd.roll.t = 0; cd.roll.dur = CORE.tumble.cd; rust(g) }
  else if (c === 'warden') {
    const old = p.names.find((q) => q !== 'stele'), w = p.write; dropBlades(g)
    if (w) { p.write = null; g.glyphs = g.glyphs.filter((k) => k.w !== w) } // 寫到一半的落款收掉，不然換了格子就炸不掉
    p.names = old ? ['stele', old] : ['stele']; for (const s of g.steles) if (!s.hostile) s.slot = 'name'
    ;[cd.name, cd.name2].forEach((o, i) => { o.id = p.names[i] || null; o.again = 0; o.t = 0; o.dur = nameCd(g, o.id) })
  }
  coreTorn(g); if (!quiet) emit(g, 'core', p.x, p.z, { id: c }); return true
}
/** 這個名的冷卻：守碑的立碑快一半，越往下越快 */
export const nameCd = (g, q) => (q === 'stele' && core(g, 'warden') ? CORE.warden.cd[coreLv(g) - 1] : SKILLS[q || 'toll'].cd)
/** 換了一級：會隨等級變的冷卻重算 */
export function coreGrown(g) { const cd = g.player.cd; if (core(g, 'chain')) cd.dash.dur = CORE.chain.cd[coreLv(g) - 1]; else if (core(g, 'warden')) cd.name.dur = nameCd(g, cd.name.id) }

// ── 裝備上限 ──
const pairs = (L) => Object.values(COMBOS).filter((c) => c.parts.every((q) => L.includes(q))).map((c) => c.id)
/** 換掉 outId 會斷掉、會湊成哪些共鳴（不改狀態） */
export function previewSwap(g, outId) {
  const p = g.player, on = (r) => awake(g, r), now = pairs(p.relics.filter(on)), next = pairs([...p.relics.filter((r) => r !== outId), ...(g.swap ? [g.swap.relic] : [])].filter(on))
  return { lose: now.filter((c) => !next.includes(c)), gain: next.filter((c) => !now.includes(c)) }
}
export const full = (g) => g.player.relics.length >= CAP
export function askSwap(g, drop) { g.swap = { drop, relic: drop.relic }; g.player.charge = 0; emit(g, 'swapAsk', drop.x, drop.z, { relic: drop.relic }) }
/** 丟掉一件：共鳴斷開，它留下的狀態一起收掉 */
export function loseRelic(g, r) {
  const p = g.player; if (!p.relics.includes(r)) return
  p.relics = p.relics.filter((q) => q !== r); emit(g, 'dropRelic', p.x, p.z, { id: r })
  for (const c of p.combos.filter((c) => COMBOS[c]?.parts.includes(r))) { p.combos = p.combos.filter((q) => q !== c); emit(g, 'unpair', p.x, p.z, { id: c }) }
  shedRelic(g, r)
}
/** 丟掉、或被菁英的名弄睡著：留下的狀態收掉 */
export function shedRelic(g, r) {
  const p = g.player
  if (r === 'hilt') p.cd.dash.again = 0
  else if (r === 'leash') p.cd.raise.again = 0
  else if (r === 'beam') p.charge = 0
  else if (r === 'ward') { p.ward = p.wardN = p.wardT = 0 }
  else if (r === 'pall') p.pall = 0
  else if (r === 'echo') g.echoes = []
  else if (r === 'bind') g.binds = []
  else if (r === 'seam') g.seams = []
  else if (r === 'coal') g.coals = []
  else if (r === 'vigil') for (const t of g.thralls) { t.orbit = false; t.act = 'idle'; t.actT = t.actDur = 0 }
  else if (r === 'tongue') for (const b of g.bells) b.stay = false
  else if (r === 'decoy') p.skinT = 0
  for (const e of g.enemies) { if (r === 'ram') e.fly = 0; else if (r === 'sigil') e.sigil = 0; else if (r === 'nail') e.nail = 0 }
}
/** 停住等玩家選。回傳 true＝選好了，東西已經處理完，掉落物可以收掉 */
export function stepSwap(g, cmd) {
  const p = g.player, { drop, relic } = g.swap, c = cmd.swap; if (!c) return false
  if (c === 'back') drop.snub = true; else if (c === 'heal' || c === 'ink') {
    const n = c === 'heal' ? Math.min(SALVAGE.heal, p.hpMax - p.hp) : SALVAGE.ink; if (c === 'heal') p.hp += n
    emit(g, 'salvage', p.x, p.z, { kind: c, n })
  } else if (RELICS[c] && p.relics.includes(c)) { loseRelic(g, c); gainRelic(g, relic) } else return false
  g.swap = null; for (const k in p.buf) p.buf[k] = 0
  return c !== 'back'
}

// ── 獨雷 ──
/** 這一發鏈雷的數值；k＝蓄力 0～1 */
export function boltOf(g, k) {
  const S = SKILLS.bolt, C = CORE.solo; if (!core(g, 'solo')) return S
  return { ...S, dmg: lerp([C.dmg[0], C.dmg[1] * pow(g, 'solo')], k), jumps: Math.round(lerp(C.jumps, k)), jumpR: lerp(C.jumpR, k) }
}
/** 鏈雷打完：打中的每個人（L＝{x,z,id}）身上再炸一圈 */
export function soloBurst(g, L, k, mul = 1) {
  const C = CORE.solo; if (!(k > 0) || !L.length) return
  let n = 0
  for (const q of L) {
    emit(g, 'coreBurst', q.x, q.z, { r: C.r, k }); hitProps(g, { x: q.x, z: q.z, r: C.r }, 'burst', C.burst * k)
    for (const e of g.enemies) if (e.id !== q.id && alive(e) && dist(e, q) <= C.r + e.r && damage(g, e, C.burst * k * mul * pow(g, 'solo'), { source: 'burst', sx: q.x, sz: q.z, push: 2, power: 1.6 }) > 0) n++
    if (k >= C.skyAt && at(g, 'solo', 2)) g.skies.push({ id: id(g), x: q.x, z: q.z, r: C.skyR, t: 0, dur: C.skyWait })
  }
  multi(g, n, 'burst', L[0].x, L[0].z)
}
/** 3 級蓄滿：另外幾道從沒被打到的最近敵人起跳 */
export const soloMore = (g, k) => (k >= 1 && at(g, 'solo', 3) ? CORE.solo.more : 0)
function stepSkies(g) {
  const C = CORE.solo; let n = 0, q = null
  for (const s of g.skies) { s.t += STEP; if (s.t < s.dur - 1e-6) continue; s.gone = true; q = s; emit(g, 'skyBolt', s.x, s.z, { r: s.r }); hitProps(g, { x: s.x, z: s.z, r: s.r }, 'burst', C.sky); n += areaHit(g, s.x, s.z, s.r, C.sky, { source: 'burst', push: 2, power: 2 }) }
  if (q) { multi(g, n, 'burst', q.x, q.z); g.skies = g.skies.filter((s) => !s.gone) }
}

// ── 走火 ──
/** 腳下那團大火：已經有了就續時間、保留大小 */
export function coreRain(g, less) {
  const p = g.player, C = CORE.walk, o = g.rains.find((r) => r.core)
  if (o) { rainEnd(g, o.x, o.z); o.dur = o.t + C.dur - less; emit(g, 'rainStart', o.x, o.z, { id: o.id, again: true }); return o }
  const r = addRain(g, p.x, p.z, C.r + (has(g, 'cloak') ? C.cloak : 0), C.dur - less, true, false); r.core = true; r.r0 = C.max; r.ring = 0; return r
}
/** 每一步變大縮小；回傳這一跳的傷害 */
export function growRain(g, r) {
  const p = g.player, C = CORE.walk, lo = C.r + (has(g, 'cloak') ? C.cloak : 0)
  if (p.dash || p.roll) { /* 翻滾與斬行不扣 */ } else if (hyp(p.vx, p.vz) <= 0.6) { if (r.r < C.max) r.r = Math.min(C.max, r.r + C.grow * STEP) } else if (!has(g, 'cloak') && r.r > lo) r.r = Math.max(lo, r.r - C.shrink * STEP)
  if (r.r >= C.max - 1e-6 && at(g, 'walk', 3) && (r.ring += STEP) >= C.ring.every) {
    const R = C.ring; r.ring = 0; emit(g, 'fireRing', p.x, p.z, { r: R.r }); hitProps(g, { x: p.x, z: p.z, r: R.r }, 'ember', R.dmg)
    multi(g, areaHit(g, p.x, p.z, R.r, R.dmg, { source: 'ember', push: R.push, power: 2 }), 'ember', p.x, p.z)
  }
  return pow(g, 'walk') * lerp(C.dmg, clamp((r.r - C.r) / (C.max - C.r), 0, 1))
}

// ── 領屍 ──
const UNDEAD = { thrall: 1, giant: 1, vigil: 1, choir: 1, leash: 1, blast: 1, rod: 1, web: 1, bind: 1 }
export const thrallCap = (g) => (core(g, 'lead') ? CORE.lead.cap[coreLv(g) - 1] : 8)
/** 亡僕打哪一個：離準心最近的，差不多近就挑離自己近的 */
export function leadTarget(g, t) {
  const p = g.player, C = CORE.lead, x = t.mirror ? -p.tx : p.tx, z = p.tz; let b = null, bs = 1e9
  for (const e of g.enemies) if (alive(e)) { const d = dist(e, t); if (d > C.seek) continue; const s = hyp(e.x - x, e.z - z) + d * 0.3; if (s < bs) { bs = s; b = e } }
  return b
}
/** 鏈雷打到亡僕：他和身邊的一起發狂 */
export function enrage(g, t) { const C = CORE.lead; let n = 0; for (const o of g.thralls) if (!o.dead && dist(o, t) <= C.rageR) { if (!(o.rage > 0)) n++; o.rage = C.rage } if (n) emit(g, 'rage', t.x, t.z, { n }) }
/** 發狂的咬下去濺一圈 */
export function splash(g, t, o) {
  if (!(t.rage > 0) || !at(g, 'lead', 3)) return
  const C = CORE.lead.splash; for (const e of g.enemies) if (e !== o && alive(e) && dist(e, o) <= C.r + e.r) damage(g, e, C.dmg, { source: 'thrall', sx: o.x, sz: o.z, mirror: t.mirror })
}

// ── 連斬 ──
export const streakOf = (g) => (core(g, 'chain') ? g.player.streak : 0)
/** 一刀結束：斬中疊一層，斬空歸零（回身斬落空不算） */
export function slashEnd(g, met, back) {
  const p = g.player, C = CORE.chain; if (!core(g, 'chain')) return
  if (met) { p.streak = Math.min(C.max, p.streak + 1); p.streakT = C.win; emit(g, 'streak', p.x, p.z, { n: p.streak }) } else if (!back) p.streak = p.streakT = 0
}
/** 疊滿的刀氣（3 級連影子也甩）：沒帶缺月刃也甩；帶著就照缺月刃的 */
export function coreMoon(g, seg, isEcho) { if (at(g, 'chain', isEcho ? 3 : 2) && g.player.streak >= CORE.chain.max && !has(g, 'moon')) { const C = CORE.chain, n = C.moons[coreLv(g) - 1]; for (let i = 0; i < n; i++) throwMoon(g, seg.x1, seg.z1, seg.a + (i - (n - 1) / 2) * C.fan, C.flying).mul = C.moon } }
/** 每一刀留影子的傷害倍率；0＝沒有 */
export const echoMul = (g) => (at(g, 'chain', 3) ? (has(g, 'echo') ? CORE.chain.echoBoth : CORE.chain.echo) : has(g, 'echo') ? 1 : 0)

// ── 滾骨 ──
export function coreRollStart(g) {
  const p = g.player, C = CORE.tumble; if (!core(g, 'tumble')) return
  const lv = coreLv(g); g.afters.push({ id: id(g), x: p.x, z: p.z, a: p.a, t: 0, dur: C.wait, r: lv > 1 ? C.r2 : C.r, n: C.times[lv - 1] }); while (g.afters.length > C.max) g.afters.shift()
}
export const rollLen = (g) => RULES.rollLen + (at(g, 'tumble', 3) ? CORE.tumble.len : 0)
export const rollInv = (g) => (core(g, 'tumble') ? CORE.tumble.inv : RULES.rollDur + 0.06)
/** 翻滾的每一步：沿路撞人 */
export function coreRolling(g, r) {
  const p = g.player, C = CORE.tumble; if (!core(g, 'tumble')) return
  const hit = r.bump || (r.bump = new Set()); let n = 0
  for (const e of g.enemies) {
    if (!alive(e) || hit.has(e.id) || segDist(e.x, e.z, p.px, p.pz, p.x, p.z) > C.reach + e.r) continue
    hit.add(e.id); if (damage(g, e, C.dmg * pow(g, 'tumble'), { source: 'roll', sx: e.x - r.dx, sz: e.z - r.dz, push: C.push, power: 2 }) > 0) n++; emit(g, 'rollHit', e.x, e.z, { id: e.id })
    if (e.dead && !r.back && coreLv(g) >= 3 && p.cd.roll.n < p.cd.roll.max) { r.back = true; if (++p.cd.roll.n >= p.cd.roll.max) p.cd.roll.t = 0 }
  }
  if (n) freeze(g, 0.03); hitProps(g, { x0: p.px, z0: p.pz, x1: p.x, z1: p.z, w: C.reach }, 'roll', C.dmg)
}
function stepAfters(g) {
  const C = CORE.tumble
  for (const o of g.afters) {
    o.t += STEP; if (o.t < o.dur - 1e-6) continue
    emit(g, 'afterBurst', o.x, o.z, { id: o.id, r: o.r }); hitProps(g, { x: o.x, z: o.z, r: o.r }, 'after', C.after)
    multi(g, areaHit(g, o.x, o.z, o.r, C.after * pow(g, 'tumble'), { source: 'after', push: 4, power: 2.2 }), 'after', o.x, o.z); if (--o.n > 0) { o.t = 0; o.dur = C.again }
  }
  g.afters = g.afters.filter((o) => o.n > 0)
}

// ── 守碑 ──
export const wardenStone = (g) => (core(g, 'warden') ? { len: CORE.warden.len } : null)
/** 一座接一座最多幾座；0＝不接 */
export const linkMax = (g, domino) => { const n = core(g, 'warden') ? CORE.warden.link[coreLv(g) - 1] : 0, D = GEAR4.domino.max; return domino ? (n ? Math.min(D + 1, n + 2) : D) : n }
export const fanOf = (g) => (at(g, 'warden', 3) ? CORE.warden : null)

// ── 共用掛鉤 ──
const CUT = { dash: 1, moon: 1, inferno: 1, seam: 1, fireball: 1 }
/** 有人死了（core 的 kill 呼叫，屍體已經放好） */
export function coreKill(g, e, source) {
  const p = g.player; if (!p.core || isBoss(e)) return
  if (p.core === 'chain') { if (CUT[source] && p.embers < CORE.chain.embers) p.embers++ } else if (p.core === 'walk') {
    const C = CORE.walk.ember; if (coreLv(g) < 2 || !(FIRE[source] || source === 'burn') || inPit(g, e.x, e.z) || g.rains.filter((r) => r.ember).length >= C.max) return
    const o = addRain(g, e.x, e.z, C.r, C.dur, false, true); o.ember = true; emit(g, 'ember', e.x, e.z, { id: o.id })
  } else if (p.core === 'lead' && coreLv(g) >= 2 && UNDEAD[source] && !inPit(g, e.x, e.z) && g.thralls.filter((t) => !t.dead).length < thrallCap(g) && rnd(g) < CORE.lead.rise) {
    const c = g.corpses.at(-1); if (c?.id === e.id) c.used = true
    const t = addThrall(g, e.x, e.z); t.t = SKILLS.raise.life - CORE.lead.life; emit(g, 'risen', e.x, e.z, { id: t.id })
  }
}
export function stepCores(g) {
  const p = g.player; if (!p.core) return
  for (const t of g.thralls) if (t.rage > 0) t.rage = Math.max(0, t.rage - STEP)
  if (p.core === 'chain') {
    if (p.streakT > 0 && !p.dash) { p.streakT = Math.max(0, p.streakT - STEP); if (!p.streakT) p.streak = 0 }
    if (p.cd.rain.t <= 0) p.embers = CORE.chain.embers; else if (p.embers >= CORE.chain.embers) p.cd.rain.t = 0 // 火雨只靠斬死人回來
  }
  if (g.skies.length) stepSkies(g)
  if (g.afters.length) stepAfters(g)
}
/** 起屍幾具 */
export const raiseN = (g) => SKILLS.raise.n - fewer(g.player) + (core(g, 'lead') ? CORE.lead.more : 0)
/** 冷卻全滿（拿到名、搶回贓物、閃骨）：存好幾刀的也補滿 */
export const fillDash = (p) => { p.cd.dash.t = 0; if (p.cd.dash.max) p.cd.dash.n = p.cd.dash.max }
