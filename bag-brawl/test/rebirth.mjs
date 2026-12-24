// 轉生節奏：node test/rebirth.mjs 總分鐘。卡關 12 分鐘就轉生，印出每一輪的速度
import { createSim, newGame, step, rebirth, chooseTalent, keepLimit, shapesFor, HZ, TALENTS, SHAPES } from '../src/sim.js';
import { tidy, spend } from './bot.mjs';
import { parallel } from './parallel.mjs';
const mins = +(process.argv[2] || 360);
const res = await parallel(import.meta.url, [1, 2, 3, 4, 5, 6], seed => {
  const s = createSim(newGame(), seed), out = []; let start = 0, best = 0, since = 0, t50 = 0;
  for (let i = 0; i < mins * 60 * HZ; i++) {
    step(s); s.events.length = 0; const t = i / HZ / 60, g = s.g; if (i % (60 * HZ) === 0) { tidy(s, 200, s.rnd); spend(s); }
    if (g.best > best) { best = g.best; since = t; if (best >= 50 && !t50) t50 = t; }
    if (best >= 50 && t - since > 12) {
      out.push(`${SHAPES[g.shape].name} 到50層 ${(t50 - start).toFixed(0)}分 最高${best}(${(since - start).toFixed(0)}分)`); const keep = [...g.bag, ...g.stash].sort((a, b) => b.rar - a.rar || b.xp - a.xp).slice(0, keepLimit(g)).map(x => x.id), sh = shapesFor(g.perm.n + 1);
      rebirth(s, keep, sh[(s.rnd() * sh.length) | 0]); while (g.perm.picks.length) chooseTalent(s, 0); start = since = t; best = t50 = 0;
    }
  }
  return `種子${seed}：${out.join(' → ')}｜進行中 ${s.g.best} 層｜` + Object.entries(s.g.perm.tal).map(([k, v]) => TALENTS[k].name + v).join(' ');
});
if (res) console.log(res.join('\n'));
