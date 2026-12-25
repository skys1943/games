// 觸控點一下與手把沒推右桿時，替玩家挑目標。只有規則，不碰 DOM。
const FIND = { bolt: 12, dash: 8, rain: 9, raise: 7, name: 8 };
const SPREAD = { rain: 3, name: 4.5 };

export const clampTo = (arena, at) => (arena
  ? { x: Math.max(-arena.hw, Math.min(arena.hw, at.x)), z: Math.max(-arena.hh, Math.min(arena.hh, at.z)) }
  : at);

export function autoAim(g, skill, move) {
  const p = g.player;
  const near = g.enemies
    .filter((e) => e.act !== 'spawn' && e.hp > 0)
    .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.z - p.z) }))
    .sort((a, b) => a.d - b.d);
  const inside = near.filter((o) => o.d <= FIND[skill]);
  const ahead = move ?? { x: Math.sin(p.a), z: Math.cos(p.a) };
  const front = (r) => ({ x: p.x + ahead.x * r, z: p.z + ahead.z * r });
  if (!inside.length) return skill === 'bolt' && near.length ? { x: near[0].e.x, z: near[0].e.z } : front(skill === 'dash' ? 6.5 : 4);

  if (skill === 'rain' || skill === 'name') {
    let best = null;
    for (const { e, d } of inside) {
      const around = near.filter((o) => Math.hypot(o.e.x - e.x, o.e.z - e.z) <= SPREAD[skill]);
      const score = around.length - d * 0.05;
      if (best && score <= best.score) continue;
      best = { score, x: around.reduce((s, o) => s + o.e.x, 0) / around.length, z: around.reduce((s, o) => s + o.e.z, 0) / around.length };
    }
    return { x: best.x, z: best.z };
  }
  // 斬行破得了盾與鐘罩，附近有的話先斬它
  const guard = skill === 'dash' && inside.find((o) => (o.e.kind === 'bellking' ? g.boss?.dome > 0 : o.e.kind === 'shield' && o.e.shieldUp && !(o.e.stun > 0)));
  const { e, d } = guard || inside[0];
  if (skill === 'raise') {
    // 亡僕放在自己和敵人中間，才擋得住
    const k = Math.min(0.6, 2.5 / Math.max(d, 0.1));
    return { x: p.x + (e.x - p.x) * k, z: p.z + (e.z - p.z) * k };
  }
  return { x: e.x, z: e.z };
}
