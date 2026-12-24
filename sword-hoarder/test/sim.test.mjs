import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, newGame, step, stats, merge, slim, buy, melt, offline, choose, relic, RELICS, CHEST, soulsFor, hpOf, TYPES, MERGE, TIER_W, MILESTONES, BOSS_TIME, HZ } from '../src/sim.js';

const run = (s, sec) => { for (let i = 0; i < sec * HZ; i++) step(s); return s; };
const pad = (a, v) => [...a, ...TYPES.slice(a.length).map(v)];
const game = o => { const g = Object.assign(newGame(), o); g.bag = pad(g.bag, () => []); g.peak = pad(g.peak, () => 0); return g; };

test('一開始只有一把木劍，放著就會自己打怪、賺錢、撿武器、過關', () => {
  const s = run(createSim(newGame(), 3), 60);
  assert.ok(s.g.gold > 0); assert.ok(s.g.total > 0); assert.ok(s.g.stage > 1);
});

test('同樣種子結果完全相同', () => {
  assert.deepEqual(run(createSim(newGame(), 9), 90).g, run(createSim(newGame(), 9), 90).g);
});

test('合成：10 把變 1 把高階，變輕但總傷害略降，數量加成不倒退', () => {
  const s = createSim(game({ bag: [[25], [], [], []], peak: [25, 0, 0, 0] }));
  const a = stats(s.g);
  assert.equal(merge(s, 0), true);
  assert.deepEqual(s.g.bag[0], [15, 1]);
  assert.ok(s.st.weight < a.weight); assert.ok(s.st.pow[0] < a.pow[0]);
  assert.equal(s.g.peak[0], 25);
  assert.equal(slim(s, 0), 0, '沒超重就不合成');
  const f = createSim(game({ bag: [[1000], [], [], []], peak: [1000, 0, 0, 0], up: { str: 7 } }));
  assert.ok(f.st.slow < 1);
  assert.ok(slim(f, 0) > 0); assert.equal(f.st.slow, 1);
  assert.ok(f.st.weight + MERGE - TIER_W > f.st.cap, '一減到不超重就停，少合一次就會超重');
  const h = createSim(game({ bag: [[3000], [], [], []] }));
  slim(h, 0); assert.deepEqual(h.g.bag[0], [0, 300], '嚴重超重時，一次也只合一階');
});

test('超重會變慢，練力氣可以救回來', () => {
  const s = createSim(game({ bag: [[100], [], [], []], gold: 1e9 }));
  assert.ok(Math.abs(s.st.slow - 0.25) < 1e-9);
  for (let i = 0; i < 4; i++) buy(s, 'str');
  assert.equal(s.st.slow, 1);
});

test('錢不夠不能買，買了會扣錢', () => {
  const s = createSim(game({ gold: 12 }));
  assert.equal(buy(s, 'str'), false); assert.equal(buy(s, 'dmg'), true); assert.equal(s.g.gold, 2);
});

test('打不過王會退回前一關，變強後自動再挑戰', () => {
  const s = createSim(game({ stage: 10, best: 10 }));
  run(s, BOSS_TIME + 1);
  assert.equal(s.g.stage, 9); assert.equal(s.g.failed, 10);
  run(s, 20); assert.equal(s.g.stage, 9, '還沒變強就留在原地練');
  s.g.up.dmg = 60; buy(s, 'dmg'); s.st = stats(s.g);
  let seen = false; for (let i = 0; i < 10 * HZ && !seen; i++) { step(s); seen = s.g.stage >= 10; }
  assert.ok(seen);
});

test('打贏王會爆出至少 8 把武器並進下一關', () => {
  const s = createSim(game({ stage: 10, best: 10, bag: [[5000], [], [], []], up: { str: 30, dmg: 20 } }));
  const before = s.g.total; run(s, 8);
  assert.ok(s.g.stage > 10); assert.ok(s.g.total - before >= 8);
});

test('熔煉：清空武器與升級，傳家寶永久加成', () => {
  const s = createSim(game({ best: 19 }));
  assert.equal(melt(s), 0);
  s.g.best = 25; s.g.up.dmg = 9; s.g.bag[1] = [50];
  const n = melt(s);
  assert.equal(n, soulsFor(25)); assert.ok(n > 0);
  assert.deepEqual([s.g.stage, s.g.up, s.g.bag[1], s.g.souls, s.g.melts], [1, {}, [], n, 1]);
  assert.ok(s.st.pow[0] > TYPES[0].dps);
});

test('傳家寶會自己橫掃全場，點數越多越痛', () => {
  assert.equal(stats(game({})).heir, 0);
  assert.ok(stats(game({ souls: 20 })).heir > stats(game({ souls: 10 })).heir * 2);
  const s = createSim(game({ souls: 10, bag: [[], [], [], []] })); run(s, 30);
  assert.ok(s.g.stage > 1, '身上沒有武器，光靠傳家寶也能過關');
});

test('數量里程碑讓該種武器變強', () => {
  const p = n => stats(game({ bag: [[1], [], [], []], peak: [n, 0, 0, 0] })).pow[0];
  assert.ok(Math.abs(p(MILESTONES[0]) / p(1) - 1.5) < 1e-9);
});

test('離線收益有上限，而且不會比掛著還多', () => {
  const g = () => game({ stage: 9, best: 10, failed: 10, failPow: 1e99, bag: [[10], [5], [5], [5]], peak: [10, 5, 5, 5], up: { dmg: 4, str: 3 } });
  const on = createSim(g(), 2); run(on, 600);
  const off = offline(createSim(g()), 600);
  assert.ok(off.gold > 0 && off.gold < on.earned, `離線 ${off.gold}，在線 ${on.earned}`);
  assert.equal(offline(createSim(g()), 1e9).sec, 8 * 3600);
});

test('存檔可以經過 JSON 來回', () => {
  const g = run(createSim(newGame(), 5), 120).g;
  assert.deepEqual(stats(JSON.parse(JSON.stringify(g))), stats(g));
  assert.ok(hpOf(30) > hpOf(20));
});

test('打倒王得到三選一奇物，選了才生效；熔煉後清空奇物但保留刻印', () => {
  const s = createSim(game({ stage: 10, best: 10, bag: [[5000], [], [], []], up: { str: 30, dmg: 20 } })); run(s, 8);
  const p = s.g.picks[0]; assert.equal(new Set(p.opts).size, 3); assert.equal(p.perm, false);
  assert.equal(choose(s, 0).id, p.opts[0]); assert.equal(relic(s.g, p.opts[0]), 1);
  s.g.picks = []; s.g.best = 25; melt(s);
  assert.deepEqual(s.g.relics, {}); assert.equal(s.g.picks[0].perm, true);
  const id = s.g.picks[0].opts[1]; choose(s, 1); s.g.best = 25; melt(s); assert.equal(s.g.perma[id], 1);
  assert.equal(choose(createSim(newGame()), 0), null);
});

test('每一種奇物都能單獨與全部疊加運作，數值不會壞掉', () => {
  const all = Object.fromEntries(RELICS.map(r => [r.id, 2]));
  for (const relics of [...RELICS.map(r => ({ [r.id]: 1 })), all]) {
    const s = createSim(game({ relics, stage: 26, best: 26, top: 26, bag: TYPES.map(() => [400]), peak: TYPES.map(() => 400), up: { dmg: 45, str: 10 } }), 4); run(s, 40);
    assert.ok(Number.isFinite(s.g.gold) && s.g.gold > 0, JSON.stringify(relics)); assert.ok(s.st.total > 0 && Number.isFinite(s.st.total));
  }
});

test('新武器到指定關卡才會掉，解鎖後永久可掉', () => {
  const a = run(createSim(newGame(), 2), 60); assert.ok(a.g.top < 15 && !a.g.bag[6].length);
  const b = run(createSim(game({ top: 30 }), 2), 240); assert.ok(b.g.bag.slice(4).some(x => x.length));
});

test('每一種武器單獨使用都打得到怪', () => {
  TYPES.forEach((T, t) => {
    const s = createSim(game({ bag: TYPES.map((_, i) => (i === t ? [10] : [])), up: { str: 5 } }), 3); run(s, 40); assert.ok(s.g.stage > 1, T.name);
  });
});

test('寶箱怪會出現，打倒有大量掉落，打不死會逃走', () => {
  const s = createSim(game({ stage: 5, best: 5 }), 3); let seen = false, gone = false;
  for (let i = 0; i < 60 * HZ; i++) { step(s); for (const e of s.events) { seen ||= e.type === 'chest'; gone ||= e.type === 'chestGone'; } }
  assert.ok(seen && gone);
  const r = createSim(game({ stage: 5, best: 5, bag: [[], [3000], [], []], up: { str: 20 } }), 3); let drops = 0;
  for (let i = 0; i < 60 * HZ && !drops; i++) { step(r); for (const e of r.events) if (e.type === 'kill' && e.m.kind === CHEST) drops = e.drops.length; }
  assert.equal(drops, 6);
});

test('舊存檔可以讀，並補發以前熔煉的刻印', () => {
  const old = { stage: 12, best: 12, top: 41, kills: 3, gold: 50, up: { dmg: 3 }, souls: 10, melts: 1, time: 0, total: 900, bag: [[40], [30], [], [5]], peak: [40, 30, 0, 5], failed: 0 };
  const s = createSim(Object.assign(newGame(), old)); assert.equal(s.g.bag.length, TYPES.length); assert.equal(s.g.picks.length, 1);
  const again = createSim(JSON.parse(JSON.stringify(s.g))); assert.equal(again.g.picks.length, 1, '重讀不會重複補發'); run(again, 30);
});
