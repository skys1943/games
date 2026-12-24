// 模擬玩家：每隔幾秒看一次，買得起就買最划算的；卡王一陣子就熔煉。印出抵達各關的時間。
import { createSim, newGame, step, buy, merge, melt, stats, lv, costOf, UPGRADES, totalWeapons, soulsFor, choose, HZ } from '../src/sim.js';
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function shop(s) {
  for (let n = 0; n < 60; n++) {
    const now = s.st, over = now.weight > now.cap;
    if (now.weight > now.cap * 2) for (let t = 0; t < g7; t++) merge(s, t);
    const list = UPGRADES.filter(u => lv(s.g, u.id) < u.max && costOf(u, lv(s.g, u.id)) <= s.g.gold).map(u => {
      const g = structuredClone(s.g); g.up[u.id] = lv(g, u.id) + 1;
      const b = stats(g), gain = b.bossDps / now.bossDps - 1 + (b.drop * b.multi * b.rate / (now.drop * now.multi * now.rate) - 1) * 0.5 + (b.gold / now.gold - 1) * 0.4 + (u.id === 'str' && over ? 0.3 : 0) + (u.id === 'auto' ? 0.2 : 0);
      return { u, v: gain / costOf(u, lv(s.g, u.id)) };
    }).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    if (!list.length) return; buy(s, list[0].u.id);
  }
}
const g7 = 7;
const every = +(process.argv[2] || 5), limit = +(process.argv[3] || 60) * 60;
for (const seed of [1, 2, 3]) {
  const s = createSim(newGame(), seed); let mark = 0, start = 0, stuck = 0, last = 0; const out = [];
  for (let i = 0; i < limit * HZ; i++) {
    step(s); const g = s.g, t = i / HZ;
    if (i % (every * HZ) === 0) { while (g.picks.length) choose(s, i % 3); shop(s); }
    if (g.best > last) { last = g.best; stuck = t; }
    if (g.best >= mark + 10) { mark += 10; out.push(`${mark}關@${mmss(t - start)}（${totalWeapons(g)}把）`); }
    if (g.best >= 20 && t - stuck > 150) { const n = soulsFor(g.best), b = g.best; melt(s); out.push(`\n   熔煉@${mmss(t)} 到過${b}關 +${n}（共${s.g.souls}）`); mark = 0; last = 0; start = stuck = t; }
  }
  console.log(`種子${seed}：` + out.join(' '), `｜結束 ${s.g.best} 關 ${totalWeapons(s.g)} 把`);
}
