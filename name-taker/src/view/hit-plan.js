// 命中與擊殺的規劃：純函式，不碰 three 與 DOM。
// 把這一格的命中分成完整／小／合併，決定份量、停頓秒數、方向；另有停頓與屍體飛行的算法。
// style 決定長相；hold 為停頓秒數；heavy 為重擊；push 為鏡頭往出手方向頂的份量
const BOLT = { style: 'bolt', hold: 0.03 }, DASH = { style: 'dash', hold: 0.08, heavy: 1, push: 1 }, RAIN = { style: 'rain', hold: 0 }, FIRE = { style: 'fire', hold: 0.07, heavy: 1 }
const CLAW = { style: 'claw', hold: 0.03 }, BONE = { style: 'bone', hold: 0.07, heavy: 1 }, NAME = { style: 'name', hold: 0.05, heavy: 1 }, ELSE = { style: 'plain', hold: 0.03 }
export const SOURCE = {
  bolt: BOLT, rod: BOLT, storm: BOLT, wallbolt: BOLT, beam: BOLT, tree: BOLT, orb: BOLT, spite: BOLT, nail: BOLT, shock: BOLT, web: { style: 'bolt', hold: 0 },
  ward: BOLT, shell: FIRE, sigil: NAME, choir: CLAW, steleRise: NAME, stele: { style: 'name', hold: 0.1, heavy: 1, push: 1 }, // 立碑砸下：停得最久
  dash: DASH, moon: DASH, echo: DASH, rain: RAIN, wall: RAIN, burn: RAIN, wave: RAIN, implode: RAIN, coal: RAIN, fireball: FIRE, inferno: FIRE,
  recoil: BOLT, seam: FIRE, coffin: { ...FIRE, hold: 0.1 }, vigil: CLAW, ram: { ...NAME, hold: 0.06 }, bone: { ...NAME, hold: 0.04 }, debt: { ...NAME, hold: 0.03 }, // 第四批
  burst: { ...BOLT, hold: 0 }, ember: RAIN, roll: { ...NAME, hold: 0.05 }, after: { ...NAME, hold: 0.04 }, // 流派核心
  volley: { ...NAME, hold: 0.02, heavy: 0 }, brand: { ...NAME, hold: 0.06 }, pounce: { ...NAME, hold: 0.09, push: 1 }, hound: CLAW, bulwark: { ...NAME, hold: 0.07, push: 1 }, phalanx: { ...NAME, hold: 0.05 }, // 菁英的名
  knell: { ...NAME, hold: 0.05 }, bones: { ...BONE, hold: 0.03 }, // 墓相〈爆骨〉：會連鎖，停短一點
  thrall: CLAW, leash: CLAW, bind: CLAW, blast: BONE, giant: BONE, toll: NAME, edict: NAME, loop: NAME, margin: NAME, seize: NAME, blade: NAME,
}
export const styleOf = (source) => SOURCE[source] || ELSE
export const isBossKind = (k) => k === 'bellking' || k === 'scribe' || k === 'nameless'
export const FULL = 3, NUMS = 6, MANY = 4, WINDOW = 0.25 // 斬行是邊衝邊打，十個人分散在 0.2 秒裡，所以名額用時間窗算

const norm = (x, z, fx = 0, fz = 1) => { const l = Math.hypot(x, z); return l > 1e-4 ? [x / l, z / l] : [fx, fz] }

/** 每個畫面一個。plan(events, player, now) → { hits, kills, merged, push, calm } */
export function createPlanner() {
  let seen = [], nums = [] // seen：時間窗內的命中 {style,t,x,z,full}
  return {
    clear() { seen = []; nums = [] },
    plan(events, player, now) {
      const out = { hits: [], kills: [], merged: [], push: null, calm: false }
      if (!events.some((e) => e.type === 'hit' || e.type === 'die' || e.type === 'multi' || e.type === 'shieldBreak')) return out
      seen = seen.filter((s) => now - s.t < WINDOW && s.t <= now); nums = nums.filter((t) => now - t < 0.12 && t <= now)
      const p = player, d = p.dash; let sx = Math.sin(p.a), sz = Math.cos(p.a)
      if (d && Number.isFinite(d.dx)) [sx, sz] = [d.dx, d.dz]
      for (const e of events) if (e.type === 'dashEnd' && !e.thrall) [sx, sz] = norm(e.x - e.x0, e.z - e.z0, sx, sz)
      const dirOf = (e, s) => (s.style === 'dash' ? [sx, sz] : e.type === 'die' && (e.dx || e.dz) ? norm(e.dx, e.dz) : norm(e.x - p.x, e.z - p.z, sx, sz))
      const near = (e) => Math.hypot(e.x - p.x, e.z - p.z), left = {}
      const room = (k) => (left[k] ??= FULL - seen.filter((s) => s.key === k && s.full).length)
      const dead = new Set(events.filter((e) => e.type === 'die').map((e) => e.id))
      const list = events.filter((e) => e.type === 'hit' || e.type === 'shieldBreak').map((e) => {
        // 破盾沒寫是誰打的：斬行破盾當下不扣血，所以同一人同格另有命中＝別招破的
        const s = styleOf(e.type === 'shieldBreak' ? events.find((q) => q.type === 'hit' && q.id === e.id)?.source || 'dash' : e.source), [dx, dz] = dirOf(e, s)
        return { ...e, style: s.style, heavy: !!s.heavy, hold: s.hold, push: s.push || 0, dx, dz, dmg: e.dmg || 0, boss: isBossKind(e.kind), dead: dead.has(e.id), full: false, num: 0, near: near(e) }
      })
      // 王一定完整；其餘最重的先，一樣重就離主角近的先
      list.sort((a, b) => b.boss - a.boss || b.dmg - a.dmg || a.near - b.near)
      for (const h of list) {
        if (h.boss) h.full = !out.hits.some((o) => o.id === h.id && o.full)
        else if (room(h.style) > 0) { h.full = true; left[h.style]-- }
        if (h.type === 'hit') { h.num = nums.length < NUMS ? 1 : 0.6; if (h.num === 1) nums.push(now) }
        out.hits.push(h); seen.push({ key: h.style, style: h.style, t: now, x: h.x, z: h.z, full: h.full && !h.boss })
      }
      const kills = events.filter((e) => e.type === 'die').map((e) => { const s = styleOf(e.source), [dx, dz] = dirOf(e, s); return { ...e, style: s.style, heavy: !!s.heavy, dx, dz, fx: e.dx || 0, fz: e.dz || 0, near: near(e), full: false } })
      kills.sort((a, b) => !!b.elite - !!a.elite || a.near - b.near)
      for (const k of kills) { const q = 'die ' + k.style; if (room(q) > 0) { k.full = true; left[q]-- } out.kills.push(k); seen.push({ key: q, t: now, full: k.full }) }
      // 四人以上：同一種只給一個合併效果
      const by = {}, count = {}
      for (const e of events) if (e.type === 'multi' && e.n >= MANY) { const s = styleOf(e.source).style; if (!(by[s]?.n >= e.n)) by[s] = { n: e.n, source: e.source } }
      for (const h of list) if (h.type === 'hit') (count[h.style] ||= []).push(h)
      for (const s in count) if (count[s].length >= MANY && !(by[s]?.n >= count[s].length)) by[s] = { n: count[s].length, source: count[s][0].source }
      for (const s in by) {
        const P = seen.filter((q) => q.style === s); if (!P.length) continue
        let x = 0, z = 0, r = 0; for (const q of P) { x += q.x / P.length; z += q.z / P.length } for (const q of P) r = Math.max(r, Math.hypot(q.x - x, q.z - z))
        out.merged.push({ style: s, ...by[s], x, z, r: Math.min(6, r + 0.8), pts: P.map((q) => ({ x: q.x, z: q.z })), dx: sx, dz: sz })
      }
      const lead = list.find((h) => h.push && h.full && !h.boss) || list.find((h) => h.push && h.full); if (lead) out.push = { x: lead.dx, z: lead.dz, k: lead.push }
      out.calm = list.length > 0 && !list.some((h) => h.heavy) // 輕招只停人，不動鏡頭
      return out
    },
  }
}

// ── 停頓：只管畫面。s 記在每個人身上
export const LAG = 0.35, CATCH = 0.06, AGAIN = 0.25
export const newHold = () => ({ t: 0, cool: 0, back: 0, x: 0, z: 0, ox: 0, oz: 0 })
const BUSY = { windup: 1, attack: 1 }
/** 開始停頓；不該停就回傳 false。x、z 為目前顯示的位置 */
export function startHold(s, sec, x, z, act, boss = false) {
  if (!(sec > 0) || boss || BUSY[act] || s.t > 0 || s.cool > 0) return false
  s.t = sec; s.x = x; s.z = z; s.back = 0; return true
}
/** 每格一次。回傳這格姿勢要不要凍住；顯示位置＝規則位置＋s.ox、s.oz */
export function stepHold(s, dt, act, x, z) {
  if (s.t > 0) {
    let ox = s.x - x, oz = s.z - z; const l = Math.hypot(ox, oz); if (l > LAG) { ox *= LAG / l; oz *= LAG / l }
    s.ox = s.bx = ox; s.oz = s.bz = oz; s.t -= dt
    if (s.t > 1e-6 && !BUSY[act]) return true
    s.t = 0; s.cool = AGAIN; s.back = CATCH; return false
  }
  s.cool = Math.max(0, s.cool - dt)
  if (s.back > 0) { s.back = Math.max(0, s.back - dt); const k = s.back / CATCH; s.ox = s.bx * k; s.oz = s.bz * k } else s.ox = s.oz = 0
  return false
}

// ── 屍體：水平終點沿用原式（起屍要用），只管高度、翻滾、落地彈跳
export const slide = (t, power) => power * 1.1 * (1 - Math.exp(-4.5 * t))
const FLY = { dash: 1, fire: 1, bone: 1, name: 1 }
/** 飛多高、第一次落地與彈完的時間、翻幾圈 */
export function tossOf(power, style) {
  if (style === 'rain') return { h: 0.04, T: 0.4, b: 0, T2: 0.4, turn: 0, stop: 0 }
  if (!FLY[style] || power < 1.5) return { h: 0.12 + power * 0.16, T: (0.62 + power * 0.08) * 0.72, b: 0, T2: (0.62 + power * 0.08) * 0.72, turn: 0, stop: 0 }
  const h = Math.min(1.7, 0.5 + power * 0.3), T = 2 * Math.sqrt((2 * h) / 17)
  return { h, T, b: h * 0.15, T2: T * 1.39, turn: 1, stop: Math.min(0.045, 0.3 / (power * 5)) }
}
export function tossAt(o, t) {
  if (t < o.T) { const f = t / o.T; return { y: 4 * f * (1 - f) * o.h, turn: o.turn * f * f * (3 - 2 * f), f } }
  const f = o.b > 0 && t < o.T2 ? (t - o.T) / (o.T2 - o.T) : 1
  return { y: 4 * f * (1 - f) * o.b, turn: o.turn, f: 1 }
}
/** 重擊殺先定住一瞬再飛出去，0.06 秒內追回原本的時間 */
export const tossTime = (t, stop) => (stop <= 0 || t >= stop + CATCH ? t : t <= stop ? 0 : ((t - stop) * (stop + CATCH)) / CATCH)
