// 墓誌：破關後的難度，每一層多一條規則（名稱與文案在 src/oath.js）。數值集中在 OATH；沒帶墓誌時（g.oath＝0）這裡全都不跑，也不抽亂數
// 守門在 rooms.js 的 isElite，無赦在 core.js 的 hurtPlayer，其餘六條在這裡。改數值之前先跑 dev/oath.mjs。規格 docs/oath.md
import { sworn } from '../oath.js'
import { MOVES, STEP } from './data.js'
import { dist, hyp, emit, id, rnd, addWarn, inWarn, hurtPlayer, kill } from './core.js'
export { sworn }

// 量測結果：這幾個數值壓的是慢 0.1 秒的熟手；閃躲準到一格不差的快手，數值再重也壓不下來
export const OATH = {
  grave: { dur: 1.1, r: 1.8, dmg: 12, max: 8, kinds: ['ghoul', 'shield', 'caster', 'binder', 'statue', 'thief'] },
  knell: { first: 6, every: 6, dur: 1.2, dmg: 16 },
  veil: { at: 5, kind: 'ghoul' },
  strike: { dur: 10, skills: ['bolt', 'dash', 'rain', 'raise'] },
  echo: { every: 11, warn: 1.2, dmg: 14, v: 7.6, w: 0.7 },
}

/** 每間房的計時：t＝這間打了幾秒（只算 wave、boss）、echo＝牆邊正在亮的預警、last＝上次封了哪一招（跨房間留著） */
export const newOath = (last = null) => ({ t: 0, knellAt: OATH.knell.first, echoAt: OATH.echo.every, sent: false, echo: null, last })

// ── 不瞑 ──
/** 大一點的敵人死了：屍體亮一圈再炸（core 的 kill 呼叫） */
export function markGrave(g, e) {
  const G = OATH.grave
  if (!sworn(g, 'grave') || (g.phase !== 'wave' && g.phase !== 'boss') || e.hunter || !G.kinds.includes(e.kind)) return
  if (g.warns.reduce((n, w) => n + (w.grave && !w.gone ? 1 : 0), 0) >= G.max) return
  addWarn(g, { x: e.x, z: e.z, r: G.r, dur: G.dur, grave: true, corpse: e.id, boom: { dmg: G.dmg, by: 'grave', move: 'grave' } })
}
/** 只炸主角：燈、敵人、亡僕都不受影響（foes 的 stepHazards 呼叫） */
export function burst(g, w) { const p = g.player; if (inWarn(w, p.x, p.z, 0.3)) hurtPlayer(g, w.boom.dmg, w.boom.by, w.x, w.z) }
/** 屍體被起屍用掉，或這間打完了：圈就消失 */
function calmGraves(g, all) {
  for (const w of g.warns) {
    if (!w.grave || w.gone || (!all && g.corpses.some((c) => c.id === w.corpse && !c.used))) continue
    w.gone = true; emit(g, 'graveCalm', w.x, w.z, { id: w.corpse })
  }
}

// ── 回彈 ──
/** 敵方魂彈撞到牆、柱、書架：第一次彈開，回傳 true＝還活著 */
export function bounce(g, s) {
  if (!sworn(g, 'bounce') || s.bounced) return false
  const A = g.arena, W = A.hw + 0.5, H = A.hh + 0.5; s.bounced = true
  if (Math.abs(s.x) > W) { s.x = Math.sign(s.x) * W; s.vx = -Math.sign(s.x) * Math.abs(s.vx) }
  if (Math.abs(s.z) > H) { s.z = Math.sign(s.z) * H; s.vz = -Math.sign(s.z) * Math.abs(s.vz) }
  for (const q of [...A.pillars, ...A.props.filter((o) => o.kind === 'shelf' && !o.dead)]) {
    const d = dist(q, s); if (d >= q.r) continue
    const v = hyp(s.vx, s.vz) || 1, nx = d > 1e-6 ? (s.x - q.x) / d : -s.vx / v, nz = d > 1e-6 ? (s.z - q.z) / d : -s.vz / v, k = s.vx * nx + s.vz * nz
    if (k < 0) { s.vx -= 2 * k * nx; s.vz -= 2 * k * nz }
    s.x = q.x + nx * (q.r + 0.02); s.z = q.z + nz * (q.r + 0.02)
  }
  emit(g, 'shotBounce', s.x, s.z); return true
}

// ── 落鐘 ──
export function dropKnell(g, crush) { // crush：〈喪鐘〉的鐘連敵人一起砸
  const p = g.player, K = OATH.knell, x = p.x, z = p.z
  addWarn(g, { x, z, r: MOVES.bells.r, dur: K.dur, boom: { dmg: K.dmg, by: 'knell', move: 'bells' }, ...(crush ? { crush: true } : null) })
  g.bells.push({ id: id(g), x, z, t: 0, dur: K.dur + 0.8, hostile: true, big: false, land: K.dur, by: 'knell' })
  emit(g, 'tollDrop', x, z, { hostile: true, by: 'knell' })
}

// ── 蒙面 ──
/** 場上與排隊中的蒙面追兵有幾個；看「還剩幾個敵人」的地方都要扣掉他 */
export const hunters = (g) => (g.oath ? g.enemies.filter((e) => e.hunter).length + g.queue.filter((q) => q.hunter).length : 0)
/** 其他人清光、也沒有要來的了：他自己倒下 */
export function dropHunters(g) {
  if (!hunters(g) || g.enemies.some((e) => !e.hunter) || g.queue.some((q) => !q.hunter)) return
  g.queue = []
  for (const e of g.enemies) kill(g, e, 0, 1, 0.6, 'veil')
  g.enemies = []
}

// ── 除名 ──
/** 一間開打：封住一招，不跟上一次同一招 */
export function strikeOut(g) {
  if (!sworn(g, 'strike')) return
  const p = g.player, S = OATH.strike, L = S.skills.filter((k) => k !== g.oathS.last), skill = L[Math.floor(rnd(g) * L.length)]
  g.oathS.last = skill; p.sealed = { skill, t: 0, dur: S.dur, hp0: 0, need: 1, oath: true }; emit(g, 'erase', p.x, p.z, { skill })
}

// ── 餘響 ──
/** 王自己在放音波，或墨潮正在漲 */
function ringing(g) {
  const b = g.boss; if (g.tide || g.rings.some((r) => r.hostile)) return true
  return (b.act === 'windup' || b.act === 'attack') && (b.move === 'rings' || (b.move === 'mine' && (b.copied === 'name' || b.copied === 'name2')) || (b.move === 'held' && b.held === 'toll'))
}
function stepEcho(g) {
  const S = g.oathS, E = OATH.echo, p = g.player, A = g.arena
  if (!S.echo) {
    if (S.t < S.echoAt || ringing(g)) return
    const far = [[0, -A.hh, p.z + A.hh], [0, A.hh, A.hh - p.z], [-A.hw, 0, p.x + A.hw], [A.hw, 0, A.hw - p.x]].sort((a, b) => b[2] - a[2])[0]
    S.echo = { x: far[0], z: far[1], t: 0, dur: E.warn }; S.echoAt = S.t + E.every; emit(g, 'oathEcho', far[0], far[1], { dur: E.warn }); return
  }
  const o = S.echo; if (ringing(g)) { S.echo = null; S.echoAt = S.t; return } // 王搶先放了：等他放完重新預警
  o.t += STEP; if (o.t < o.dur - 1e-6) return
  S.echo = null; emit(g, 'toll', o.x, o.z, { n: 1, hostile: true, by: 'echo' })
  g.rings.push({ id: id(g), x: o.x, z: o.z, r: 0.3, rMax: hyp(2 * A.hw, 2 * A.hh), w: E.w, v: E.v, hostile: true, dmg: E.dmg, by: 'echo', hit: new Set() })
}

/** 每一步（主角動完、敵人動之前） */
export function stepOath(g) {
  const S = g.oathS, on = g.phase === 'wave' || g.phase === 'boss'
  if (!on) { S.echo = null; if (g.phase !== 'dead') calmGraves(g, true); return }
  S.t += STEP; calmGraves(g, false)
  if (sworn(g, 'knell') && S.t >= S.knellAt) { S.knellAt += OATH.knell.every; dropKnell(g, g.omen === 'knell') }
  if (sworn(g, 'echo') && g.phase === 'boss') stepEcho(g)
}
