import { LEAD, inZone, ringRadius, HZ } from '../src/sim.js';
// 模擬普通玩家：會打王、拆塔，但每招有機率反應失敗
export function makeBot(rand, skill) {
  const fail = Array.from({ length: 30 }, () => rand() > skill), side = rand() < 0.5 ? 0 : 1;
  const wantPylon = Math.floor(rand() * 4);
  return s => {
    const p = s.player, t = s.tick, inp = {};
    const py = s.pylons[wantPylon];
    const up = s.bosses.filter(b => b.downAt < 0), b = up[side % (up.length || 1)] || s.bosses[0];
    let tx = b.x, tz = b.z, r = b.r;
    if (s.stage.pylons && py && py.hp > 0 && t > 7 * HZ) { tx = py.x; tz = py.z; r = 1; }
    const d = Math.hypot(tx - p.x, tz - p.z);
    inp.aim = Math.atan2(tz - p.z, tx - p.x);
    if (d > r + 1.6) { inp.mx = Math.cos(inp.aim); inp.mz = Math.sin(inp.aim); } else inp.attack = true;
    s.stage.attacks.forEach((a, i) => {
      if (fail[i]) return;
      if (a.type === 'ring') {
        const dist = Math.hypot(p.x - a.ox, p.z - a.oz), gap = dist - ringRadius(a, t);
        if (t >= a.tick && gap > 0 && gap < 1.6) inp.dodge = true;
      } else if (t > a.tick - LEAD * 0.7 && t <= a.tick && inZone(a, p.x, p.z)) {
        const out = Math.atan2(p.z - a.oz, p.x - a.ox);
        inp.attack = false; inp.mx = Math.cos(out); inp.mz = Math.sin(out);
        if (a.tick - t < 10) { if (!s.cd.shield) inp.shield = true; else inp.dodge = true; }
      }
    });
    return inp;
  };
}
export const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
