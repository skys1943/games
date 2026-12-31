// 擋住人的柱子與書架變淡：主角、活著的敵人或預警在它後面時，整根淡到剩底座。只改畫面，碰撞照舊。
import * as THREE from 'three';

export const SPOTS = 12;
/** 每個遮擋物一格：x、z、涵蓋半徑、變淡程度 0..1。給 stage-mats.js 的 VEIL 材質讀 */
export const OCC = { value: Array.from({ length: SPOTS }, () => new THREE.Vector4(1e4, 1e4, 0, 0)) };
const SHELF = { r: 1.15, h: 2.9, span: 1.4 }, HOLD = 0.25, NEAR = 14;

/** 從鏡頭 C 看 (x,y,z)，視線有沒有被圓柱 o（x,z,r,h）擋住 */
export function hidden(C, x, y, z, o) {
  const dx = x - C.x, dz = z - C.z, L2 = dx * dx + dz * dz; if (L2 < 1e-6) return false;
  const u = ((o.x - C.x) * dx + (o.z - C.z) * dz) / L2; if (u <= 0 || u >= 1) return false; // 在鏡頭後面，或在人的後面
  if (Math.hypot(C.x + dx * u - o.x, C.z + dz * u - o.z) > o.r) return false;
  return C.y + (y - C.y) * Math.min(1, u + o.r / Math.sqrt(L2)) < o.h; // 視線往下走，出口那側最低
}

export function createVeil() {
  let list = [], from = null, props = null;
  return {
    /** tall：這間房的柱子 {x,z,r,h,span}；每格在鏡頭更新之後呼叫 */
    update(g, C, dt, tall, off) {
      if (tall !== from || g.arena.props !== props) {
        from = tall; props = g.arena.props;
        list = [...tall, ...(props || []).filter((p) => p.kind === 'shelf').map((p) => ({ x: p.x, z: p.z, ...SHELF, prop: p }))].slice(0, SPOTS).map((o) => ({ ...o, k: 0, hold: 0 }));
        OCC.value.forEach((v, i) => { const o = list[i]; if (o) v.set(o.x, o.z, o.span, 0); else v.set(1e4, 1e4, 0, 0); });
      }
      const p = g.player;
      for (const [i, o] of list.entries()) {
        const hit = !off && !o.prop?.dead && (hidden(C, p.x, 1, p.z, o) || hidden(C, p.x, 0.1, p.z, o)
          || g.enemies.some((e) => !e.dead && Math.abs(e.x - p.x) < NEAR && Math.abs(e.z - p.z) < NEAR && hidden(C, e.x, 1, e.z, o))
          || g.warns.some((w) => hidden(C, w.x, 0.05, w.z, o)));
        o.hold = hit ? HOLD : Math.max(0, o.hold - dt); // 剛離開先等一下，不會一閃一閃
        o.k += ((o.hold > 0 ? 1 : 0) - o.k) * (1 - Math.exp(-dt * (o.hold > 0 ? 11 : 4)));
        OCC.value[i].w = o.k < 0.004 ? 0 : o.k;
      }
    },
  };
}
