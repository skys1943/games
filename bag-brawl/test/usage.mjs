// 平衡檢查：同一批裝備（每種 4 件）交給機器人擺，看各種裝備的佔格率與「禁用後戰力剩多少」
import { createSim, newGame, makeItem, refresh, cellsOf, TYPES } from '../src/sim.js';
import { tidy } from './bot.mjs';
import { parallel } from './parallel.mjs';
const N = 6, types = Object.keys(TYPES), sizes = [1, 3, 6];
const run = (seed, size, ban) => { const s = createSim(newGame(), seed); s.g.bag = []; s.g.stash = []; s.g.size = size; s.g.best = 1 + size * 10; for (const t of types) for (let i = 0; i < 4; i++) s.g.stash.push(makeItem(s.g, t, s.g.best, 1, s.rnd)); refresh(s); tidy(s, 5000, s.rnd, ban); return s; };
const jobs = sizes.flatMap(size => [null, ...types].map(ban => ({ size, ban })));
const res = await parallel(import.meta.url, jobs, ({ size, ban }) => { const use = {}; let pow = 0; for (let i = 1; i <= N; i++) { const s = run(i, size, ban ? [ban] : []); pow += Math.log(s.st.dps) + 0.6 * Math.log(s.st.ehp); for (const it of s.g.bag) use[it.type] = (use[it.type] || 0) + cellsOf(it).length; } return { use, pow }; });
if (res) for (const size of sizes) {
  const at = ban => res[jobs.findIndex(j => j.size === size && j.ban === ban)], { use, pow } = at(null), all = Object.values(use).reduce((a, b) => a + b);
  console.log(`大小${size}：` + types.map(t => `${TYPES[t].name} ${Math.round((use[t] || 0) / all * 100)}%(禁用剩${Math.round(Math.exp((at(t).pow - pow) / N) * 100)}%)`).join('　'));
}
