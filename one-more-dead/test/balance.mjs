// 平衡檢查：固定種子跑各策略，不達 docs/spec.md 的驗收門檻就 exit 1。用法：node test/balance.mjs [每種局數]
import { MOONS, RULES, SIZES, TYPES, TRAITS, act, createRun, killGain, mainType, multiplier, preview, total } from '../src/sim.js';

const RUNS = Math.max(1000, Number(process.argv[2]) || 2000);
const DIG = { type: 'dig' };
const fights = (s) => (s.phase === 'choose' ? [0, 1, 2] : [undefined]).map((index) => ({ type: 'fight', index }));
const flags = (s) => (s.bannerUsed ? [] : TYPES.filter((t) => s.army[t] > 0 && t !== mainType(s.army)));
const bannered = (s) => fights(s).flatMap((a) => flags(s).map((banner) => ({ ...a, banner })));
const winning = (s, actions) => actions.filter((a) => { const p = preview(s, a); return p.ok && p.win; });
const bestBy = (list, score) => list.reduce((b, x) => (score(x) > score(b) ? x : b));

const randomly = (s, rnd) => {
  const all = [...fights(s), ...bannered(s), DIG].filter((a) => preview(s, a).ok);
  return all[Math.floor(rnd() * all.length)];
};

const biggest = (s) => {
  const size = (a) => (a.index === undefined ? preview(s, a).after : s.groups[a.index].n);
  const plain = winning(s, fights(s));
  if (plain.length) return bestBy(plain, size);
  const flag = winning(s, bannered(s));
  if (flag.length) return bestBy(flag, size);
  return s.phase === 'choose' ? DIG : fights(s)[0];
};

const FLAG_WORTH = 0.35;
// 會看的：只用畫面上看得到的資訊（戰後兵力、明晚預告、國王陣容），往前看一步，不偷看亂數。
const effective = (foe, main, moon) => TYPES.reduce((n, t) => n + foe[t] * multiplier(main, t, moon), 0);
// 有霧時看不到大小與人數，三群都當成平均大小
const GUESS = SIZES.flatMap((k) => RULES.sizes[k]).reduce((a, b) => a + b) / 6;
function outlook(s, p, flagLeft) {
  const { after, mainAfter: main, kingAfter: king } = p;
  const finalMult = MOONS[s.moon - 1].finalMult;
  let next = after;
  if (s.next?.kind === 'groups') {
    const base = RULES.base * RULES.growth ** s.night;
    next = Math.max(after * 1.1, ...s.next.groups.map((g) => {
      const n = g.n ?? GUESS * base;
      const e = n * multiplier(main, g.type, s.moon);
      return after > e ? Math.sqrt(after ** 2 - e ** 2) + killGain({ n, trait: g.trait }) : 0;
    }));
  } else if (s.next) {
    const last = s.next.kind === 'final';
    const e = effective(king, main, s.moon) * (last ? finalMult : RULES.vanguardShare);
    next = after > e ? Math.sqrt(after ** 2 - e ** 2) + total(king) * RULES.vanguardShare : after * 0.1;
    if (last) {
      // 明晚決戰：算算手上哪種兵當主力最好，旗還在就能換
      const mains = flagLeft ? TYPES.filter((t) => p.armyAfter[t] > 0) : [main];
      return after / Math.max(1, Math.min(...mains.map((t) => effective(king, t, s.moon) * finalMult)));
    }
  }
  // 越接近決戰，越在意國王剩多少、主力剋不剋得動他
  const w = s.night / 10;
  return Math.log(next) - w * Math.log(effective(king, main, s.moon) * (1 - w) + total(king) * w);
}
const careful = (s) => {
  if (s.phase === 'final') return bestBy([...fights(s), ...bannered(s)], (a) => preview(s, a).after);
  const plain = winning(s, [...fights(s), ...(s.phase === 'choose' ? [DIG] : [])]);
  const flag = winning(s, bannered(s));
  if (!plain.length && !flag.length) return fights(s)[0];
  // 換旗留給決戰，除非現在用明顯划算（FLAG_WORTH 是留著它的價值）
  return bestBy([...plain, ...flag], (a) => outlook(s, preview(s, a), !s.bannerUsed && !a.banner) - (a.banner && s.night < 9 ? FLAG_WORTH : 0));
};

// 只比單一數字的兩種玩家；卡住時的處理和「只選最大」相同
const byScore = (score) => (s) => {
  const plain = winning(s, fights(s));
  return plain.length ? bestBy(plain, (a) => score(preview(s, a))) : biggest(s);
};
const greedyAfter = byScore((p) => p.after);
const greedyKing = byScore((p) => p.after - p.kingGain);

export const STRATEGIES = { 亂選: randomly, 只選最大: biggest, 戰後最大: greedyAfter, greedyKing, 會看的: careful };

export function measure(name, moon, runs = RUNS) {
  const r = { wins: 0, armies: [], sizes: { small: 0, mid: 0, big: 0, dig: 0 }, banners: 0, stuck: 0, nights: 0, stuckRuns: 0, vanguardLoss: 0, early: 0, notTop: 0, traits: Object.fromEntries(Object.keys(TRAITS).map((t) => [t, { seen: 0, picked: 0 }])) };
  for (let i = 0; i < runs; i++) {
    let s = createRun({ seed: `balance-${i}`, moon });
    let x = i * 7919 + 17;
    const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647;
    let streak = 0, worst = 0;
    while (s.phase !== 'won' && s.phase !== 'lost') {
      if (s.phase === 'choose') {
        const stuck = !winning(s, fights(s)).length;
        r.nights++;
        r.stuck += stuck;
        streak = stuck ? streak + 1 : 0;
        worst = Math.max(worst, streak);
      }
      const a = STRATEGIES[name](s, rnd);
      if (s.phase === 'choose') {
        const plain = winning(s, fights(s));
        const after = (x) => preview(s, { type: 'fight', index: x.index }).after;
        if (plain.length && a.type === 'fight') r.notTop += !plain.some((x) => x.index === a.index) || after(a) < Math.max(...plain.map(after));
        s.groups.forEach((g, i) => { if (g.trait) { r.traits[g.trait].seen++; r.traits[g.trait].picked += a.index === i; } });
      }
      if (s.phase === 'choose') r.sizes[a.type === 'dig' ? 'dig' : s.groups[a.index].size]++;
      const vanguard = s.phase === 'vanguard';
      s = act(s, a).state;
      if (vanguard && s.phase === 'lost') r.vanguardLoss++;
    }
    if (s.phase === 'won') { r.wins++; r.armies.push(total(s.army)); }
    r.early += s.phase === 'lost' && s.night <= 2;
    r.banners += s.bannerUsed;
    r.stuckRuns += worst >= 2;
  }
  r.armies.sort((a, b) => a - b);
  return { ...r, runs, rate: r.wins / runs, median: r.armies[r.armies.length >> 1] ?? 0 };
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;
if (process.argv[1]?.endsWith('balance.mjs')) {
  const bad = [];
  const need = (ok, text) => { if (!ok) bad.push(text); };
  for (const { id, name } of MOONS) {
    console.log(`\n血月 ${id} ${name}（每策略 ${RUNS} 局）`);
    const res = {};
    for (const key of Object.keys(STRATEGIES)) {
      const r = (res[key] = measure(key, id));
      const picks = [...SIZES, 'dig'].map((k) => pct(r.sizes[k] / r.nights)).join('/');
      console.log(`  ${key}：勝率 ${pct(r.rate)}，獲勝兵力中位 ${r.median}，小/中/大/挖墳 ${picks}，用換旗 ${pct(r.banners / RUNS)}，`
        + `三群都打不過的夜 ${pct(r.stuck / r.nights)}，連續兩夜以上的局 ${pct(r.stuckRuns / RUNS)}，敗在先鋒 ${pct(r.vanguardLoss / RUNS)}，沒選戰後最大 ${pct(r.notTop / r.nights)}，`
        + `特性群被選 ${Object.entries(r.traits).map(([t, x]) => `${TRAITS[t].name} ${pct(x.picked / x.seen)}`).join('/')}`);
    }
    const [rand, big, smart] = ['亂選', '只選最大', '會看的'].map((k) => res[k]);
    if (id === 1) {
      console.log(`  前兩夜就輸：${Object.keys(res).map((k) => `${k} ${pct(res[k].early / RUNS)}`).join('，')}`);
      for (const k in res) need(res[k].early === 0, `血月 1 ${k}有 ${pct(res[k].early / RUNS)} 前兩夜就輸，應為 0`);
      need(rand.rate < 0.1, `血月 1 亂選 ${pct(rand.rate)}，應 <10%`);
      need(big.rate >= 0.15 && big.rate <= 0.35, `血月 1 只選最大 ${pct(big.rate)}，應 15～35%`);
      need(smart.rate >= 0.6 && smart.rate <= 0.8, `血月 1 會看的 ${pct(smart.rate)}，應 60～80%`);
      need(smart.rate - big.rate >= 0.2, `血月 1 會看的只比選最大高 ${pct(smart.rate - big.rate)}，應 ≥20 個百分點`);
    } else {
      need(smart.rate >= 0.45, `血月 ${id} 會看的 ${pct(smart.rate)}，應 ≥45%`);
    }
    need(smart.notTop / smart.nights >= 0.25, `血月 ${id} 會看的只有 ${pct(smart.notTop / smart.nights)} 的夜沒選戰後最大，應 ≥25%`);
    for (const [t, x] of Object.entries(smart.traits)) {
      const share = x.picked / x.seen;
      need(share >= 0.1 && share <= 0.85, `血月 ${id} 會看的選${TRAITS[t].name} ${pct(share)}，應 10～85%`);
    }
    for (const k of SIZES) need(smart.sizes[k] / smart.nights <= 0.7, `血月 ${id} 會看的有 ${pct(smart.sizes[k] / smart.nights)} 選 ${k}，是假選擇`);
    need(smart.stuckRuns / RUNS <= 0.05, `血月 ${id} 會看的有 ${pct(smart.stuckRuns / RUNS)} 的局連續兩夜以上三群都打不過，應 ≤5%`);
  }
  console.log(bad.length ? `\n不達標：\n- ${bad.join('\n- ')}` : '\n全部達標');
  process.exitCode = bad.length ? 1 : 0;
}
