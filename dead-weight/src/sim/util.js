export const TAU = Math.PI * 2
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
/** 角度差收進 (-π, π] */
export const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI }
export const angleOf = (x, z) => Math.atan2(x, z)
export const turnTo = (a, target, max) => a + clamp(wrap(target - a), -max, max)
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

/** 點 p 到線段 ab 的距離與比例 */
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 > 1e-9 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t }
}

/** mulberry32；狀態放在 g.rngState，同種子可完整重現 */
export function rand(g) {
  g.rngState = (g.rngState + 0x6d2b79f5) | 0
  let t = g.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const randRange = (g, a, b) => a + (b - a) * rand(g)
export function shuffle(g, list) {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(g) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export const emit = (g, type, x, z, extra) => { g.events.push({ type, x, z, ...extra }) }
export const nextId = (g) => ++g.lastId
export const hasGear = (g, id) => g.player.gear.includes(id)

/** 點離坑洞邊緣多遠（負數＝在裡面），以及離開的方向 */
export function hazardEdge(h, x, z) {
  let ax = h.x, az = h.z, edge = h.r
  if (h.kind === 'firetrench') {
    const dx = (Math.sin(h.a) * h.len) / 2, dz = (Math.cos(h.a) * h.len) / 2
    const { t } = segDist(x, z, h.x - dx, h.z - dz, h.x + dx, h.z + dz)
    ax = h.x - dx + dx * 2 * t
    az = h.z - dz + dz * 2 * t
    edge = h.w / 2
  }
  const ox = x - ax, oz = z - az, d = Math.hypot(ox, oz)
  return { d: d - edge, nx: d > 1e-6 ? ox / d : 0, nz: d > 1e-6 ? oz / d : 1 }
}

/** 推到坑洞外面（走路的敵人、地上的屍體用；被打飛的人不推，才掉得進去） */
export function avoidHazards(g, o, r, maxPush = Infinity) {
  for (const h of g.arena.hazards) {
    const e = hazardEdge(h, o.x, o.z)
    if (e.d >= r) continue
    const k = Math.min(r - e.d, maxPush)
    o.x += e.nx * k
    o.z += e.nz * k
  }
}

/** 把圓推出場邊與場景物件；回傳是否碰到東西 */
export function collideWorld(g, o, r, maxPush = Infinity) {
  let hit = false
  for (const p of g.arena.props) {
    if (p.state === 'broken') continue
    const dx = o.x - p.x, dz = o.z - p.z
    const min = p.r + r, d = Math.hypot(dx, dz)
    if (d >= min) continue
    const push = Math.min(min - d, maxPush)
    o.x += (d > 1e-6 ? dx / d : 1) * push
    o.z += (d > 1e-6 ? dz / d : 0) * push
    hit = true
  }
  const lx = g.arena.hw - r, lz = g.arena.hh - r
  const cx = clamp(o.x, -lx, lx), cz = clamp(o.z, -lz, lz)
  if (cx !== o.x || cz !== o.z) {
    o.x += clamp(cx - o.x, -maxPush, maxPush)
    o.z += clamp(cz - o.z, -maxPush, maxPush)
    hit = true
  }
  return hit
}
