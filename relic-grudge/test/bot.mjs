// 自動玩家：找最近的怪打、躲預警圈、撿裝備並換上更好的。用來估算節奏。
import { newGame, step, idle, revive, refresh, DT } from '../src/sim.js';
import { compare, equipItem } from '../src/loot.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function playMap(G, limit = 900) {
  const t0 = G.mapTime, d0 = G.deaths, got = [0, 0, 0]; let tick = 0, tgt = null, c = idle(), stuck = 0;
  while (!G.portal && G.mapTime - t0 < limit) {
    if (G.p.st === 'dead' && G.p.t > 1) revive(G);
    if (tick++ % 9 === 0) { // 約每 0.15 秒反應一次
      const p = G.p, live = G.mobs.filter(m => m.st !== 'dead'); c = idle();
      if (!tgt || tgt.st === 'dead' || tick % 90 < 9) tgt = live.sort((a, b) => D(a, p) - D(b, p))[0];
      const near = live.filter(m => D(m, p) < 3).length, danger = G.tele.find(t => D(t, p) < t.r + 0.5 && t.t > 0.3);
      if (danger) { const l = D(p, danger) || 1; c.mv = { x: (p.x - danger.x) / l || 1, z: (p.z - danger.z) / l }; c.dodge = danger.T - danger.t < 0.35; }
      else if (tgt) { c.tgt = tgt.id; if (near >= 3 || p.st === 'spin' && near) c.sk[0] = true; else if (tgt.st !== 'sleep' && D(tgt, p) < 9 && p.mana > 20) { c.sk[1] = true; c.tgt = 0; } }
      if (p.life < G.st.life * 0.45) c.pot[0] = true; if (p.mana < 12) c.pot[1] = true;
      const dr = G.drops.filter(d => D(d, p) < 12)[0]; if (dr && !live.some(m => m.st !== 'sleep' && D(m, p) < 9)) { c = idle(); c.pick = dr.id; if (++stuck > 60) { G.drops.splice(G.drops.indexOf(dr), 1); stuck = 0; } } else stuck = 0;
    }
    step(G, c, DT); c.pot = [false, false]; c.dodge = false;
    for (const e of G.ev) if (e.t === 'pick') { got[e.item.rarity]++; const k = compare(G.hero.equip, e.item, G.level); if (k.atk * 1.2 + k.def > 0.01) { equipItem(G.hero, e.item.id); refresh(G); } G.hero.bag.length = 0; }
    G.ev.length = 0;
  }
  return { ok: !!G.portal, time: G.mapTime - t0, deaths: G.deaths - d0, kills: G.kills, total: G.total, got };
}
export { newGame };
