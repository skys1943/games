// 觸控點一下與手把沒推右桿時，替玩家挑目標。只有規則，不碰 DOM。
import { TORN } from '../sim/data.js';

const FIND = { bolt: 12, dash: 8, rain: 9, raise: 7, name: 8, name2: 8, leash: 13, brand: 11, pounce: 7.5 };
const SPREAD = { rain: 3, name: 4.5, name2: 4.5, leash: 2.5, brand: 2, pounce: 2.4 };

export const clampTo = (arena, at) => (arena
  ? { x: Math.max(-arena.hw, Math.min(arena.hw, at.x)), z: Math.max(-arena.hh, Math.min(arena.hh, at.z)) }
  : at);

/** 立著的書架擋住雷。 */
const hidden = (g, p, e) => (g.arena?.props ?? []).some((o) => {
  if (o.kind !== 'shelf' || o.dead) return false;
  const dx = e.x - p.x;
  const dz = e.z - p.z;
  const t = Math.max(0, Math.min(1, ((o.x - p.x) * dx + (o.z - p.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x + dx * t - o.x, p.z + dz * t - o.z) < (o.r ?? 1.1);
});

export function autoAim(g, skill, move) {
  const p = g.player;
  // 菁英的名換了打法，要瞄的東西也不同：咒圈與撲咬挑最密的一群，屍犬撲最密的一群
  const torn = p.cd && (p.torn ?? []).find((id) => TORN[id]?.skill === skill);
  if (torn === 'brand' || torn === 'pounce') {
    const shut = torn === 'pounce' && (g.boss?.dome > 0 || g.boss?.copying > 0 || g.enemies.some((e) => e.kind === 'nameless' && e.held)); // 王要先斬
    if (!shut && !p.stolen) return autoAim({ ...g, player: { ...p, torn: [], cd: null } }, torn, move);
  }
  // 牽魂索再按：把亡僕丟進最密的一群
  if (skill === 'raise' && p.cd?.raise?.again > 0) return autoAim({ ...g, player: { ...p, cd: null } }, 'leash', move);
  const near = g.enemies
    .filter((e) => e.act !== 'spawn' && e.hp > 0)
    .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.z - p.z) }))
    .sort((a, b) => a.d - b.d);
  const inside = near.filter((o) => o.d <= FIND[skill]);
  // 棺列：斬行與火雨打得破石棺，附近沒有一大群時就先打棺
  const box = skill === 'dash' || skill === 'rain'
    ? (g.arena?.props ?? []).filter((o) => o.kind === 'coffin' && !o.dead).map((o) => ({ o, d: Math.hypot(o.x - p.x, o.z - p.z) })).filter((o) => o.d <= FIND[skill] - 1).sort((a, b) => a.d - b.d)[0]
    : null;
  if (box && (skill === 'dash' ? !inside.some((o) => o.d < 2.5) : inside.length < 6)) return { x: box.o.x, z: box.o.z };
  const ahead = move ?? { x: Math.sin(p.a), z: Math.cos(p.a) };
  const front = (r) => ({ x: p.x + ahead.x * r, z: p.z + ahead.z * r });
  // 奪來的名刃還在繞：甩向最密的一群，看得遠一點
  if ((skill === 'name' || skill === 'name2') && p.cd?.[skill]?.id === 'seize' && p.cd[skill].again > 0) return autoAim({ ...g, player: { ...p, cd: null } }, 'leash', move);
  // 立碑：第一下立在自己和敵人中間，擋得住也砸得到；第二下朝碑旁邊最密的一群倒
  const stele = (skill === 'name' || skill === 'name2') && p.cd?.[skill]?.id === 'stele';
  if (stele && p.cd[skill].again > 0) {
    const s = (g.steles ?? []).find((o) => !o.hostile && o.act !== 'fall');
    return autoAim({ ...g, player: { ...p, ...(s ? { x: s.x, z: s.z } : null), cd: null } }, 'leash', move);
  }
  if (stele && inside.length) {
    const { e, d } = inside[0];
    const k = Math.min(0.7, Math.max(1.8, Math.min(3.4, d * 0.6)) / Math.max(d, 0.1));
    return { x: p.x + (e.x - p.x) * k, z: p.z + (e.z - p.z) * k };
  }
  if (!inside.length) return skill === 'bolt' && near.length ? { x: near[0].e.x, z: near[0].e.z } : front(skill === 'dash' ? 6.5 : 4);

  if (skill in SPREAD) {
    let best = null;
    for (const { e, d } of inside) {
      const around = near.filter((o) => Math.hypot(o.e.x - e.x, o.e.z - e.z) <= SPREAD[skill]);
      const score = around.length - d * 0.05;
      if (best && score <= best.score) continue;
      best = { score, x: around.reduce((s, o) => s + o.e.x, 0) / around.length, z: around.reduce((s, o) => s + o.e.z, 0) / around.length };
    }
    return { x: best.x, z: best.z };
  }
  // 斬行破得了盾與鐘罩、打得斷抄錄，附近有的話先斬它
  const guard = skill === 'dash' && inside.find((o) => (o.e.kind === 'statue' ? o.e.stone > 0.5 : o.e.kind === 'nameless' ? !!o.e.held : o.e === g.boss || o.e.kind === 'bellking' ? g.boss?.dome > 0 || g.boss?.copying > 0 : o.e.kind === 'shield' && o.e.shieldUp && !(o.e.stun > 0)));
  // 雷打在舉著的盾上會彈回自己，有別人可打就先打別人
  const bare = skill === 'bolt' && inside.find((o) => !(o.e.kind === 'shield' && o.e.shieldUp && !(o.e.stun > 0)) && !hidden(g, p, o.e)
    && !o.e.veiled && !(o.e.kind === 'statue' && o.d > 4.5)); // 蒙面的只有倒影打得傷；石像盯著打沒用，逼近了才看住他
  // 帶著贓物的拾名鬼最優先
  const loot = (skill === 'bolt' || skill === 'dash') && p.stolen && inside.find((o) => o.e.id === p.stolen.by);
  const { e, d } = guard || loot || bare || inside[0];
  if (skill === 'raise') {
    // 亡僕放在自己和敵人中間，才擋得住
    const k = Math.min(0.6, 2.5 / Math.max(d, 0.1));
    return { x: p.x + (e.x - p.x) * k, z: p.z + (e.z - p.z) * k };
  }
  return { x: e.x, z: e.z };
}
