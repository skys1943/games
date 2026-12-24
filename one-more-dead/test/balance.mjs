// 平衡檢查：固定種子跑各種玩家，不達 docs/relics.md 的驗收門檻就 exit 1。
// 用法：node test/balance.mjs [每種玩家局數] [每件遺物局數]；最多用 3 條執行緒。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { MOONS, RELICS, RELIC_ORDER, RELIC_START, TYPES, act, canFlag, createRun, finalOdds, killGain, mainType, moonOf, preview, total } from '../src/sim.js';

const RUNS = Math.max(1000, Number(process.argv[2]) || 1000);
const RELIC_RUNS = Math.max(300, Number(process.argv[3]) || 300);
const THREADS = Math.min(3, Number(process.env.THREADS) || 3);
const SEED = process.env.SEED || 'balance'; // 換一組種子重驗用
const DIG = { type: 'dig' };
const over = (s) => s.phase === 'won' || s.phase === 'lost';
const fights = (s) => (s.phase === 'choose' ? [0, 1, 2] : [undefined]).map((index) => ({ type: 'fight', index }));
const flags = (s) => TYPES.filter((t) => canFlag(s, t));
const bannered = (s) => fights(s).flatMap((a) => flags(s).map((banner) => ({ ...a, banner })));
const bestBy = (list, score) => {
  let best = null, top = -Infinity;
  for (const x of list) { const v = score(x); if (v > top || best === null) { top = v; best = x; } }
  return best;
};
const legal = (s) => [...fights(s), ...bannered(s), ...(s.phase === 'choose' ? [DIG] : [])];
const anyOf = (list, rnd) => list[Math.floor(rnd() * list.length)];

const randomly = (s, rnd) => anyOf(legal(s).filter((a) => preview(s, a).ok), rnd);

/** 只看「戰後 N」最大的；卡住才換旗，再不行才挖墳。 */
const greedy = (s) => {
  for (const list of [fights(s), bannered(s)]) {
    const won = list.map((a) => ({ a, p: preview(s, a) })).filter((x) => x.p.win);
    if (won.length) return bestBy(won, (x) => x.p.after).a;
  }
  return s.phase === 'choose' ? DIG : fights(s)[0];
};

/** 獵月：之後每場先鋒都會帶走國王最多的那種兵，所以把國王餵成單一兵種反而好。 */
function hunted(s) {
  const m = moonOf(s);
  const king = { ...s.king };
  if (m.hunt) for (const night of m.vanguardNights) if (night >= s.night) king[mainType(king)] *= 1 - m.vanguardShare;
  return king;
}
/** 局面好壞：我方兵力對國王，越接近決戰越在意國王現在的樣子。只用畫面上看得到的資訊。 */
function leaf(real) {
  const s = real.phase === 'final' || over(real) ? real : { ...real, king: hunted(real) };
  if (s.phase === 'lost') return -50;
  if (s.phase === 'won') return 50 + Math.log(total(s.army));
  const mine = total(s.army);
  const flagged = flags(s);
  const free = s.relics.includes('banners');
  let plain = finalOdds(s).effective;
  if (free) plain = Math.min(plain, ...flagged.map((t) => finalOdds(s, t).effective * 1.2)); // 隨時能換旗
  if (s.phase === 'final') return 3 * Math.log(mine / Math.max(1, Math.min(plain, ...flagged.map((t) => finalOdds(s, t).effective))));
  const w = s.night / 10;
  const crowd = total(s.king) + total(s.back) * 0.5;
  // 初月：養在場上的群是之後的口糧
  const kept = moonOf(s).keep ? [...s.groups, ...s.held].filter((g) => g.kept).reduce((n, g) => n + killGain(g), 0) : 0;
  return 0.3 * Math.log(1 + kept / mine) + Math.log(mine) - w * Math.log(Math.max(1, plain * (1 - w) + crowd * w)) + (s.bannerUsed && !free ? 0 : 0.35) + 0.12 * s.digsLeft;
}
/** 走得通的行動與結果；打不贏的先鋒與決戰也算（避不開）。 */
const outcomes = (s, list) => {
  const out = [];
  for (const a of list) { const { state, event } = act(s, a); if (event) out.push({ a, t: state }); }
  return out;
};
/** 試走今晚與明晚（明晚的敵群有預告），不看後天的敵群。view 是這個玩家以為的規則；能不能打不受影響。 */
const look = (view) => (real) => {
  const s = view(real);
  return bestBy(outcomes(s, legal(s)), ({ t }) => {
    if (over(t) || t.phase === 'final') return leaf(t);
    const ready = t.offer ? { ...t, offer: null } : t;
    let top = -50;
    for (const x of outcomes(ready, legal(ready))) top = Math.max(top, leaf(x.t));
    return top;
  }).a;
};
const aware = look((s) => s);
// 不懂該月規則的人：先鋒哪夜來、決戰幾倍都寫在畫面上，但以為放走的都投靠國王、先鋒是各兵種四成、沒有連斬
const COUNT = MOONS.length;
const HABIT = MOONS.map((m) => ({ ...moonOf({ rules: 2, moon: 1 }), vanguardNights: m.vanguardNights, finalMult: m.finalMult }));
const habit = look((s) => ({ ...s, moon: s.moon + COUNT }));

// 會挑的人：單件好壞＋和手上的湊不湊得起來
const WORTH = { furnace: 4, solo: 4.5, spite: 5, pact: 4, coffin: 5, crown: 4, nail: 4.5, oath: 4, banners: 3, shovel: 3.5, tricolor: 3.5, knife: 4.5 };
const PAIRS = [
  ['furnace', 'solo', 3], ['spite', 'pact', 2], ['crown', 'nail', 2], ['coffin', 'knife', 1.5],
  ['furnace', 'tricolor', -3], ['solo', 'tricolor', -3], ['banners', 'tricolor', 1], ['solo', 'banners', 2],
];
const smartRelic = (s) => bestBy(s.offer, (id) => WORTH[id]
  + PAIRS.reduce((n, [a, b, v]) => n + ((a === id && s.relics.includes(b)) || (b === id && s.relics.includes(a)) ? v : 0), 0));

const PLAYERS = {
  亂選: { move: randomly }, 戰後最大: { move: greedy }, 舊習慣: { move: habit }, 懂: { move: aware, relic: smartRelic },
};
const without = (s, id) => ({ ...s, relics: s.relics.filter((x) => x !== id), digsLeft: id === 'shovel' ? 0 : s.digsLeft });
const quantile = (list, q) => list[Math.min(list.length - 1, Math.floor(list.length * q))] ?? 0;

/** 跑 runs 局；first 強制第一件遺物。回傳可跨執行緒傳遞的統計。 */
function measure({ player, moon, runs, first = null, pool = RELIC_ORDER }) {
  const { move, relic } = PLAYERS[player];
  const r = { player, moon, runs, first, wins: 0, nights: 0, changed: 0, dug: 0, notTop: 0, pairs: {} };
  const armies = [];
  for (let i = 0; i < runs; i++) {
    let s = createRun({ seed: `${SEED}-${i}`, moon, pool });
    let x = i * 7919 + 17;
    const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647;
    while (!over(s)) {
      if (s.offer) {
        if (first && !s.relics.length) s = { ...s, offer: [first] };
        s = act(s, { type: 'relic', id: relic ? relic(s) : anyOf(s.offer, rnd) }).state;
      }
      const a = move(s, rnd);
      // 「改選」要多推演一次，指定遺物的局只取一半來量
      if (s.phase === 'choose' && player === '懂' && (first ? i % 2 === 0 && s.relics.includes(first) : true)) {
        const same = (b) => a.type === b.type && a.index === b.index;
        r.nights++;
        // 有指定遺物時比「沒有這件會怎麼選」，沒有時比「照舊習慣會怎麼選」
        r.changed += !same(first ? aware(without(s, first)) : habit(s));
        r.dug += a.type === 'dig';
        if (!first) r.notTop += !same(greedy(s));
      }
      const next = act(s, a);
      if (!next.event) throw new Error(`${player}走了不合法的一步：${JSON.stringify(a)}`);
      s = next.state;
    }
    const won = s.phase === 'won';
    if (won) { r.wins++; armies.push(total(s.army)); }
    s.relics.forEach((p, k) => s.relics.slice(k + 1).forEach((q) => {
      const key = [p, q].sort((m, n) => RELIC_ORDER.indexOf(m) - RELIC_ORDER.indexOf(n)).join('+');
      const c = (r.pairs[key] ??= [0, 0]);
      c[0] += won; c[1]++;
    }));
  }
  armies.sort((a, b) => a - b);
  return { ...r, rate: r.wins / runs, median: quantile(armies, 0.5), top: quantile(armies, 0.9) };
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;
function report(results, moons) {
  const bad = [];
  const need = (ok, text) => { if (!ok) bad.push(text); };
  for (const id of moons) {
    const here = results.filter((r) => r.moon === id);
    const { 亂選: rand, 戰後最大: top, 舊習慣: old, 懂: smart } = Object.fromEntries(here.filter((r) => !r.first && !r.small).map((r) => [r.player, r]));
    const name = `血月 ${id}`;
    console.log(`\n${name} ${MOONS[id - 1].name}（決戰 ×${MOONS[id - 1].finalMult}）：`
      + [rand, top, old, smart].map((r) => `${r.player} ${pct(r.rate)}`).join('，')
      + `\n  懂：與舊習慣不同的夜 ${pct(smart.changed / smart.nights)}，沒選戰後最大 ${pct(smart.notTop / smart.nights)}，挖墳 ${pct(smart.dug / smart.nights)}，`
      + `獲勝兵力中位 ${smart.median}、前 10% ${smart.top}（${(smart.top / smart.median).toFixed(1)} 倍）`);
    console.log(`  只有初始 8 件時，懂 ${pct(here.find((r) => r.small).rate)}`);
    need(smart.rate >= 0.6 && smart.rate <= 0.85, `${name} 懂 ${pct(smart.rate)}，應 60～85%`);
    need(top.rate <= 0.5, `${name} 戰後最大 ${pct(top.rate)}，應 ≤50%`);
    need(rand.rate < 0.12, `${name} 亂選 ${pct(rand.rate)}，應 <12%`);
    if (id > 1) {
      need(smart.rate - old.rate >= 0.1, `${name} 懂只比舊習慣高 ${pct(smart.rate - old.rate)}，應 ≥10 個百分點`);
      need(smart.changed / smart.nights >= 0.15, `${name} 懂只有 ${pct(smart.changed / smart.nights)} 的夜改選，應 ≥15%`);
    }
    need(smart.top >= smart.median * 3, `${name} 獲勝兵力前 10% 只有中位數的 ${(smart.top / smart.median).toFixed(1)} 倍，應 ≥3`);

    const forced = here.filter((r) => r.first);
    const mean = forced.reduce((n, r) => n + r.rate, 0) / forced.length;
    console.log(`  第一件遺物（平均 ${pct(mean)}；勝率／改選的夜）：` + forced.map((r) => `${RELICS[r.first].name} ${pct(r.rate)}／${pct(r.changed / r.nights)}`).join('，'));
    for (const r of forced) {
      need(Math.abs(r.rate - mean) <= 0.15, `${name} 先拿${RELICS[r.first].name} ${pct(r.rate)}，與平均 ${pct(mean)} 差超過 15 點`);
      need(r.changed / r.nights >= 0.1, `${name} ${RELICS[r.first].name}只改變 ${pct(r.changed / r.nights)} 的夜，應 ≥10%`);
    }
    const pairs = {};
    for (const r of here) if (r.player === '懂') for (const [k, [w, n]] of Object.entries(r.pairs)) { const c = (pairs[k] ??= [0, 0]); c[0] += w; c[1] += n; }
    const ranked = Object.entries(pairs).filter(([, [, n]]) => n >= 100)
      .map(([k, [w, n]]) => ({ k: k.split('+').map((x) => RELICS[x].name).join('＋'), rate: w / n, n })).sort((a, b) => b.rate - a.rate);
    console.log(`  組合（${ranked.length} 對有 100 局以上）最強：${ranked.slice(0, 5).map((x) => `${x.k} ${pct(x.rate)}（${x.n} 局）`).join('，')}；最弱 ${ranked.at(-1)?.k} ${pct(ranked.at(-1)?.rate)}`);
    const wild = ranked.filter((x) => x.rate > 0.95);
    need(!wild.length, `${name} 有 ${wild.length} 對組合超過 95%：${wild.map((x) => `${x.k} ${pct(x.rate)}（${x.n} 局）`).join('，')}`);
  }
  console.log(bad.length ? `\n不達標：\n- ${bad.join('\n- ')}` : '\n全部達標');
  process.exitCode = bad.length ? 1 : 0;
}

if (!isMainThread && workerData?.balance) {
  MOONS.push(...HABIT); // 只在這條執行緒裡：血月 6～10 是「舊習慣眼中的血月 1～5」
  parentPort.on('message', (job) => parentPort.postMessage({ ...measure(job), small: job.small }));
  parentPort.postMessage(null);
} else if (process.argv[1]?.endsWith('balance.mjs')) {
  const began = Date.now();
  const moons = process.env.MOON ? process.env.MOON.split(',').map(Number) : MOONS.map((m) => m.id); // 只調某幾輪時用 MOON=2,5
  const jobs = moons.flatMap((moon) => [
    ...RELIC_ORDER.map((first) => ({ player: '懂', moon, runs: RELIC_RUNS, first })),
    ...Object.keys(PLAYERS).map((player) => ({ player, moon, runs: RUNS })),
    { player: '懂', moon, runs: RELIC_RUNS, pool: RELIC_ORDER.slice(0, RELIC_START), small: true },
  ]);
  const results = [];
  await Promise.all(Array.from({ length: THREADS }, () => new Promise((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { balance: true } });
    w.on('error', fail);
    w.on('message', (r) => {
      if (r) results.push(r);
      const job = jobs.shift();
      if (job) w.postMessage(job); else { w.terminate(); done(); }
    });
  })));
  report(results.sort((a, b) => RELIC_ORDER.indexOf(a.first) - RELIC_ORDER.indexOf(b.first)), moons);
  console.log(`共 ${((Date.now() - began) / 1000).toFixed(0)} 秒`);
}
