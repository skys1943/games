import { newGame, playMap } from './bot.mjs'; import { nextMap } from '../src/sim.js'; import { power } from '../src/loot.js';
const N = +process.argv[2] || 4, L = +process.argv[3] || 6;
for (let l = 0; l < 1; l++) { const rows = Array.from({ length: L }, () => []);
  for (let s = 1; s <= N; s++) { const G = newGame(s * 77); for (let i = 0; i < L; i++) { const r = playMap(G); r.p = power(G.st, G.level); rows[i].push(r); nextMap(G); G.ev.length = 0; } }
  const av = (a, f) => (a.reduce((x, r) => x + f(r), 0) / a.length).toFixed(1);
  rows.forEach((a, i) => console.log(`圖${i + 1} 秒${av(a, r => r.time)} 死${av(a, r => r.deaths)} 怪${av(a, r => r.total)} 普/魔/稀 ${[0, 1, 2].map(k => av(a, r => r.got[k])).join('/')} 攻${av(a, r => r.p.atk)} 生存${av(a, r => r.p.def)} 完成${a.filter(r => r.ok).length}/${N}`)); }
