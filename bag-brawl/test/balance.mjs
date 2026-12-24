// 節奏模擬：node test/balance.mjs 總分鐘 每幾秒整理一次
import { createSim, newGame, step, HZ } from '../src/sim.js';
import { tidy, spend, show } from './bot.mjs';
import { parallel } from './parallel.mjs';
const mins = +(process.argv[2] || 120), every = +(process.argv[3] || 60);
const res = await parallel(import.meta.url, [[1, 1], [1, 2], [1, 3], [0, 1]], ([on, seed]) => {
  const s = createSim(newGame(), seed), marks = []; let next = 5, drops = 0, fails = 0;
  for (let i = 0; i < mins * 60 * HZ; i++) {
    step(s); for (const e of s.events) { if (e.type === 'kill') drops += e.drops.length; if (e.type === 'defeat') fails++; } s.events.length = 0;
    if (on && i % (every * HZ) === 0) { tidy(s, 250, s.rnd); spend(s); }
    while (s.g.best >= next) { marks.push(`${next}層@${(i / HZ / 60).toFixed(1)}分`); next += 5; }
  }
  return `${on ? '會整理' : '完全不整理'} 種子${seed}：${marks.join(' ')}｜最高 ${s.g.best}，掉落 ${drops}，敗 ${fails}，傷害 ${Math.round(s.st.dps)} 血 ${Math.round(s.st.hp)} 減傷 ${s.st.dr.toFixed(2)} 格擋 ${s.st.block.toFixed(2)}${on ? '\n' + show(s.g) : ''}`;
});
if (res) console.log(res.join('\n'));
