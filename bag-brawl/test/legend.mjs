// 傳說強度：每次只給一件傳說，由機器人擺好後，看關掉效果戰力剩多少
import { createSim, newGame, makeItem, refresh, compute, TYPES } from '../src/sim.js';
import { tidy } from './bot.mjs';
import { parallel } from './parallel.mjs';
const val = c => Math.log(c.dps) + 0.6 * Math.log(c.ehp);
const res = await parallel(import.meta.url, [2, 5].flatMap(size => Object.keys(TYPES).map(t => ({ size, t }))), ({ size, t }) => { let d = 0; const N = 5; for (let k = 1; k <= N; k++) { const s = createSim(newGame(), k), g = s.g; g.bag = []; g.stash = []; g.size = size; g.best = size * 10; for (const q of Object.keys(TYPES)) for (let i = 0; i < 4; i++) g.stash.push(makeItem(g, q, g.best, q === t && !i ? 3 : 1, s.rnd)); refresh(s); tidy(s, 3000, s.rnd); d += val(compute(g)) - val(compute({ ...g, plain: true })); } return [size, t, Math.exp(d / N)]; });
if (res) for (const z of [2, 5]) console.log(`大小${z}：` + res.filter(r => r[0] === z).sort((a, b) => b[2] - a[2]).map(r => `${TYPES[r[1]].name} ×${r[2].toFixed(2)}`).join('　'));
