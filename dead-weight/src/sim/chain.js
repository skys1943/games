// 鏈子：平常是貼地拖行的繩子；出招時改走算好的軌跡，結束後把速度交還給繩子。
import { CHAIN, PLAYER, TAIL } from './data.js'
import { SWAP_TIME, statsOf } from './loot.js'
import { clamp, collideWorld, hasGear, lerp, segDist, smooth, wrap, TAU } from './util.js'

const MAX_ROPE_SPEED = 13
const ROPE_DRAG = 7
const MAX_MOVE_SPEED = 135 // 鏈子打結時起手會繞太快，封頂後下一步再追上

/** 第 i 個節點離手的距離 */
export const nodeDist = (i, base = CHAIN.base) =>
  i <= CHAIN.baseSegs
    ? (i * base) / CHAIN.baseSegs
    : base + ((i - CHAIN.baseSegs) * CHAIN.per) / CHAIN.perSegs
export const chainLength = (g) => g.chain.base + CHAIN.per * g.corpses.length
const nodeCount = (n) => CHAIN.baseSegs + 1 + CHAIN.perSegs * n
const restY = (s) => lerp(CHAIN.handY, CHAIN.groundY, smooth(s / 1.3))

export function createChain(player) {
  const nodes = []
  for (let i = 0; i < nodeCount(0); i++) {
    const s = nodeDist(i)
    nodes.push({ x: player.x, y: restY(s), z: player.z - s, vx: 0, vz: 0 })
  }
  return { nodes, base: CHAIN.base, taut: 1, speed: 0, move: null }
}

/** 尾端那具的招式設定；空鏈回傳空物件 */
export const tailMove = (g) => TAIL[g.player.tail] || {}

/** 身上裝備加上墓窖帶出來的死人，合併成一份數值；名器的固定效果放進 player.gear 給 hasGear 用 */
export function refreshStats(g) {
  const p = g.player
  if (!p.gears) return
  g.stats = statsOf([...p.gears, ...g.corpses.map((c) => c.buried)])
  p.gear = g.stats.relics
  p.yankCdMax = PLAYER.yankCd * g.stats.yankCd
  g.chain.base = CHAIN.base + g.stats.reach
}

/** 重算總重、上限與尾端 */
export function refreshLoad(g) {
  const p = g.player
  p.cap = hasGear(g, 'coffin') ? 1 : PLAYER.baseCap + (hasGear(g, 'long') ? 2 : 0)
  const k = hasGear(g, 'light') ? 0.5 : 1
  refreshStats(g)
  const last = g.corpses.at(-1)
  if (last && last.id !== p.tailId) p.swapT = SWAP_TIME
  p.tailId = last?.id
  p.tail = last?.kind ?? null
  p.weight = g.corpses.reduce((sum, c) => sum + c.weight * k, 0)
}

/** 屍體增減後調整節點數；屍體原地滑到新位置，不瞬移 */
export function resizeChain(g) {
  const { nodes, move } = g.chain
  const want = nodeCount(g.corpses.length)
  while (nodes.length > want) nodes.pop()
  while (nodes.length < want) {
    const i = nodes.length
    const a = nodes[i - 1], b = nodes[i - 2]
    const d = Math.hypot(a.x - b.x, a.z - b.z) || 1
    const seg = nodeDist(i, g.chain.base) - nodeDist(i - 1, g.chain.base)
    nodes.push({ x: a.x + ((a.x - b.x) / d) * seg, z: a.z + ((a.z - b.z) / d) * seg, y: a.y, vx: a.vx, vz: a.vz })
    if (move) {
      const s = move.start[i - 1]
      const extra = nodeDist(i, g.chain.base) - nodeDist(i - 1, g.chain.base)
      move.start.push({ ...s, r: s.r + extra, dx: s.dx + Math.sin(s.ang) * extra, dz: s.dz + Math.cos(s.ang) * extra })
      // 出招途中長出來的節點直接落在軌跡上，鏈尾才不會折一下
      const q = POSES[move.type](move, i, nodeDist(i, g.chain.base), chainLength(g))
      Object.assign(nodes[i], { x: g.player.x + q.x, y: q.y, z: g.player.z + q.z })
    }
  }
  for (let i = 0; i < g.corpses.length; i++) {
    const c = g.corpses[i], at = corpseAnchor(g, i)
    c.ox = c.x - at.x
    c.oy = c.y - at.y
    c.oz = c.z - at.z
    c.slide = c.slideDur = 0.22
    c.px = c.x
    c.pz = c.z
  }
  refreshLoad(g)
}

function corpseAnchor(g, i) {
  const k = CHAIN.baseSegs + CHAIN.perSegs * i + 1
  const a = g.chain.nodes[k], b = g.chain.nodes[k + 1]
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, a: Math.atan2(b.x - a.x, b.z - a.z) }
}

/** 開始一段軌跡。opts: {type,a,side,windup,active,dur} */
export function startMove(g, opts) {
  const { nodes } = g.chain
  const hand = g.player
  const start = nodes.map((n) => {
    const dx = n.x - hand.x, dz = n.z - hand.z
    return { dx, dz, y: n.y, r: Math.hypot(dx, dz), ang: Math.atan2(dx, dz) }
  })
  if (opts.type === 'sweep') {
    // 用「掃向」座標：+半弧是起點，−半弧是終點。沿鏈展開角度，避免相鄰節點往不同邊繞。
    const half = opts.arc / 2
    const last = start.length - 1
    let rel = opts.side * wrap(start[last].ang - opts.a)
    if (rel < half - Math.PI) rel += TAU
    start[last].rel = rel
    for (let i = last - 1; i >= 0; i--) {
      const raw = opts.side * wrap(start[i].ang - opts.a)
      start[i].rel = start[i + 1].rel + wrap(raw - start[i + 1].rel)
    }
  }
  g.chain.move = { ...opts, t: 0, start }
}

/** 換場：鏈子整條擺在玩家身後，碰到牆就沿牆轉彎 */
export function layChain(g, dx, dz) {
  const p = g.player, { nodes } = g.chain
  g.chain.move = null
  const room = dx ? g.arena.hw - 0.5 - Math.abs(p.x) : g.arena.hh - 0.5 - Math.abs(p.z)
  nodes.forEach((n, i) => {
    const s = nodeDist(i, g.chain.base), out = Math.min(s, room), side = s - out
    Object.assign(n, { x: p.x + dx * out + dz * side, z: p.z + dz * out + dx * side, y: restY(s), vx: 0, vz: 0 })
  })
  g.corpses.forEach((c, i) => {
    const at = corpseAnchor(g, i)
    Object.assign(c, { x: at.x, y: at.y, z: at.z, px: at.x, pz: at.z, slide: 0, slideDur: 0, flying: false, vx: 0, vz: 0, speed: 0 })
  })
}

export function endMove(g) { g.chain.move = null }

/** 盾牌彈回：鏈子往反方向反彈 */
export function bounceChain(g) {
  endMove(g)
  for (const n of g.chain.nodes) { n.vx = clamp(n.vx * -0.5, -8, 8); n.vz = clamp(n.vz * -0.5, -8, 8) }
}

function poseSweep(m, i, s, len) {
  const st = m.start[i], half = m.arc / 2
  const lagMax = m.active * 0.24
  const lag = (s / len) * lagMax
  const cock = smooth(m.t / m.windup)
  // 揮出和起手後段重疊，鏈子繞過側面時不會停頓；結束時間不變
  const from = m.windup * 0.55
  const v = smooth((m.t - from - lag) / (m.windup + m.active - from - lagMax))
  const rel = lerp(st.rel, half, cock) - m.arc * v
  const ang = m.a + m.side * rel
  const r = lerp(st.r, s, smooth(m.t / (m.windup * 1.5)))
  return { x: Math.sin(ang) * r, z: Math.cos(ang) * r, y: lerp(st.y, lerp(CHAIN.handY, 0.65, s / len), cock) }
}

/** 由目前方向舉過頭頂，再落到 aim 方向的地面 */
function overhead(st, a, s, q) {
  const e = Math.PI * q
  const ang = q < 0.5 ? st.ang : a
  const r = lerp(st.r, s, smooth(q * 2.2)) * Math.abs(Math.cos(e))
  return { x: Math.sin(ang) * r, z: Math.cos(ang) * r, y: lerp(st.y, restY(s), smooth(q * 2)) + Math.sin(e) * s * 0.72 }
}

function poseSlam(m, i, s, len) {
  const lagMax = m.windup * 0.2
  if (m.back && m.t > m.windup) {
    const q = clamp((m.t - m.windup - (s / len) * lagMax) / (m.backTime - lagMax), 0, 1)
    return overhead({ ang: m.a, r: s, y: restY(s) }, m.a + Math.PI, s, q)
  }
  const q = clamp((m.t - (s / len) * lagMax) / (m.windup - lagMax), 0, 1)
  return overhead(m.start[i], m.a, s, Math.pow(q, 1.35))
}

/** 槍兵長刺：先收到身前，再筆直刺出去；刺到底時鏈子繃長，收招時縮回原長 */
function poseThrust(m, i, s) {
  const st = m.start[i]
  const q = clamp(m.t / m.windup, 0, 1)
  const back = 1 - smooth(q / 0.7)
  const out = smooth((q - 0.3) / 0.7)
  const relax = smooth((m.t - m.windup - m.backTime) / (m.dur - m.windup - m.backTime))
  if (m.back && m.t > m.windup) return poseSlam(m, i, s * lerp(m.stretch, 1, smooth((m.t - m.windup) / m.backTime)), s)
  const r = s * out * lerp(m.stretch, 1, relax)
  return {
    x: st.dx * back + Math.sin(m.a) * r, z: st.dz * back + Math.cos(m.a) * r,
    y: lerp(lerp(st.y, 0.95, smooth(q)), restY(s), relax),
  }
}

function poseYank(m, i, s, len) {
  const st = m.start[i]
  const lagMax = m.dur * 0.12
  const u = clamp((m.t - (s / len) * lagMax) / (m.dur - lagMax), 0, 1)
  const back = 1 - smooth(u / 0.62)
  const ahead = smooth((u - 0.3) / 0.7) * s
  return {
    x: st.dx * back + Math.sin(m.a) * ahead,
    z: st.dz * back + Math.cos(m.a) * ahead,
    y: lerp(st.y, restY(s), smooth(u)) + Math.sin(Math.PI * u) * 0.55 * Math.min(1, s),
  }
}

/** 掄圓蓄力：鏈子收短一點，舉到頭頂越轉越快 */
function poseWhirl(m, i, s, len) {
  const st = m.start[i], tail = m.start.at(-1)
  const goal = tail.ang + m.side * 0.12 * (len - s) // 尾端拖在後面
  const spin = m.t < 0.8 ? 5 * m.t + 6.5 * m.t * m.t : 8.16 + 15.4 * (m.t - 0.8)
  const ang = goal + wrap(st.ang - goal) * (1 - smooth(m.t / 0.3)) - m.side * spin
  const r = lerp(st.r, s * 0.72, smooth(m.t / 0.35))
  return { x: Math.sin(ang) * r, z: Math.cos(ang) * r, y: lerp(st.y, lerp(1.5, 2.3, Math.min(1, s / 2)), smooth(m.t / 0.3)) }
}

/** 舉盾：尾端那具撐在身前，其餘的鏈子收在手邊 */
function poseGuard(m, i, s, len) {
  const st = m.start[i], k = smooth(m.t / 0.16)
  const r = 1.35 * (s / len), side = Math.sin((s / len) * Math.PI * 3) * 0.55 * (1 - s / len)
  const x = Math.sin(m.a) * r + Math.cos(m.a) * side, z = Math.cos(m.a) * r - Math.sin(m.a) * side
  return { x: lerp(st.dx, x, k), z: lerp(st.dz, z, k), y: lerp(st.y, 1.05, k) }
}

/** 衝刺長刺：很快刺出並停在前方，衝完才縮回 */
function poseLance(m, i, s) {
  const st = m.start[i], q = smooth(m.t / m.windup)
  const relax = smooth((m.t - m.until) / (m.dur - m.until))
  const r = s * q * lerp(m.stretch, 1, relax)
  return { x: st.dx * (1 - q) + Math.sin(m.a) * r, z: st.dz * (1 - q) + Math.cos(m.a) * r, y: lerp(lerp(st.y, 0.95, q), restY(s), relax) }
}

const POSES = { guard: poseGuard, lance: poseLance, whirl: poseWhirl, sweep: poseSweep, slam: poseSlam, thrust: poseThrust, yank: poseYank }

export function updateChain(g, dt) {
  const { nodes, move } = g.chain
  const p = g.player
  const old = nodes.map((n) => ({ x: n.x, z: n.z }))
  nodes[0].x = p.x
  nodes[0].z = p.z
  nodes[0].y = CHAIN.handY
  if (move) followMove(g, move, dt)
  else followRope(g, old, dt)
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].vx = (nodes[i].x - old[i].x) / dt
    nodes[i].vz = (nodes[i].z - old[i].z) / dt
  }
  const tail = nodes[nodes.length - 1]
  g.chain.speed = Math.hypot(tail.vx, tail.vz)
  g.chain.taut = clamp(Math.hypot(tail.x - p.x, tail.z - p.z) / chainLength(g), 0, 1)
  placeCorpses(g, dt)
}

function followMove(g, move, dt) {
  const { nodes } = g.chain
  const len = chainLength(g)
  move.t += dt
  const max = MAX_MOVE_SPEED * dt
  for (let i = 1; i < nodes.length; i++) {
    const q = POSES[move.type](move, i, nodeDist(i, g.chain.base), len)
    const dx = g.player.x + q.x - nodes[i].x, dz = g.player.z + q.z - nodes[i].z
    const k = Math.min(1, max / Math.max(1e-6, Math.hypot(dx, dz)))
    nodes[i].x += dx * k
    nodes[i].z += dz * k
    nodes[i].y = q.y
  }
  if (move.t >= move.dur) endMove(g)
}

function followRope(g, old, dt) {
  const { nodes } = g.chain
  const keep = Math.exp(-ROPE_DRAG * dt)
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i]
    const sp = Math.hypot(n.vx, n.vz)
    // 地面摩擦：慢到一定程度就完全停住，不會微抖
    const k = sp < 0.25 ? 0 : keep * Math.min(1, MAX_ROPE_SPEED / sp)
    n.x += n.vx * k * dt
    n.z += n.vz * k * dt
    n.y += (restY(nodeDist(i, g.chain.base)) - n.y) * (1 - Math.exp(-11 * dt))
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], n = nodes[i]
      const seg = nodeDist(i, g.chain.base) - nodeDist(i - 1, g.chain.base)
      const dx = n.x - a.x, dz = n.z - a.z, d = Math.hypot(dx, dz)
      if (d > seg) { n.x = a.x + (dx / d) * seg; n.z = a.z + (dz / d) * seg }
      collideWorld(g, n, 0.22, 0.2)
    }
  }
  // 出招結束後若卡在外圍，單步位移仍有上限
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i], dx = n.x - old[i].x, dz = n.z - old[i].z, d = Math.hypot(dx, dz)
    if (d > 0.5) { n.x = old[i].x + (dx / d) * 0.5; n.z = old[i].z + (dz / d) * 0.5 }
  }
}

function placeCorpses(g, dt) {
  for (let i = 0; i < g.corpses.length; i++) {
    const c = g.corpses[i], at = corpseAnchor(g, i)
    c.slide = Math.max(0, c.slide - dt)
    const k = c.slideDur > 0 ? smooth(c.slide / c.slideDur) : 0
    c.px = c.x
    c.pz = c.z
    c.x = at.x + c.ox * k
    c.y = at.y + c.oy * k + Math.sin(Math.PI * k) * 0.5 * (c.flying ? 1 : 0)
    c.z = at.z + c.oz * k
    if (k === 0) c.flying = false
    c.vx = (c.x - c.px) / dt
    c.vz = (c.z - c.pz) / dt
    c.speed = Math.hypot(c.vx, c.vz)
    c.a = at.a
    c.roll = (c.roll + c.speed * dt * (g.chain.move ? 0.9 : 0.25)) % TAU
    c.fresh = Math.max(0, c.fresh - dt)
    c.burning = Math.max(0, c.burning - dt)
  }
}

/** 斬擊線碰到鏈子的第一個節點；沒有就回傳 -1 */
export function chainCrossing(g, ax, az, bx, bz, halfWidth) {
  const { nodes } = g.chain
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i].y < 1.6 && segDist(nodes[i].x, nodes[i].z, ax, az, bx, bz).d < halfWidth) return i
  }
  return -1
}

/** 滿扯預覽：把最尾端屍體的路線先算一遍 */
export function previewYank(g, dir) {
  const { nodes } = g.chain
  const i = nodes.length - 2, n = nodes[i], p = g.player
  const len = chainLength(g), s = nodeDist(i, g.chain.base), dur = PLAYER.yankChain
  const start = []
  start[i] = { dx: n.x - p.x, dz: n.z - p.z, y: n.y }
  const points = []
  for (let k = 0; k <= 10; k++) {
    const t = (dur * k) / 10
    const run = Math.min(1, t / PLAYER.yankTime) * PLAYER.yankDist
    const q = poseYank({ start, dur, a: dir, t }, i, s, len)
    points.push({ x: p.x + Math.sin(dir) * run + q.x, z: p.z + Math.cos(dir) * run + q.z })
  }
  return { points, w: CHAIN.bodyR * 2 }
}
