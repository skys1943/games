// 模擬玩家連打四隻王，每輪結束買目前最便宜的升級。模擬玩家不會刻意救人。
import { createSim, step, getStage, UPGRADES, costOf, shardsFor } from '../src/sim.js';
import { makeBot, rng } from './bot.mjs';
for (const skill of [0.5, 0.7, 0.85, 0.95]) {
  const rounds = [[], [], [], []];
  for (let seed = 1; seed <= 9; seed++) {
    const r = rng(seed * 977), up = {}; let shards = 0;
    for (let st = 0; st < 4; st++) {
      const recs = []; let s;
      do {
        s = createSim(recs, { stage: getStage(st), up }); const bot = makeBot(r, skill);
        while (!s.over) step(s, bot(s));
        recs.push(s.player.rec); shards += shardsFor(s, 0);
        for (;;) {
          const u = UPGRADES.filter(x => (up[x.id] || 0) < x.max).sort((a, b) => costOf(a, up[a.id] || 0) - costOf(b, up[b.id] || 0))[0];
          const c = costOf(u, up[u.id] || 0); if (c > shards) break;
          shards -= c; up[u.id] = (up[u.id] || 0) + 1;
        }
      } while (!s.won && recs.length < 100);
      rounds[st].push(s.won ? recs.length : 999);
    }
  }
  console.log(`技術 ${skill}：` + rounds.map((a, i) => { a.sort((x, y) => x - y); return `${getStage(i).name} ${a[4]} 輪（${a[0]}～${a[8]}）`; }).join('，'));
}
