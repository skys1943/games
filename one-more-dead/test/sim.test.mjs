import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOONS, RULES, TRAITS, TYPES, act, apportion, createRun, finalOdds, killGain, mainType, multiplier, passGain, preview, summary, total,
} from '../src/sim.js';
import { KEY, defaults, load, save } from '../src/save.js';

const army = (spear, horse, bow) => ({ spear, horse, bow });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} 應等於 ${b}`);
const over = (s) => s.phase === 'won' || s.phase === 'lost';
function lcg(x) { return () => (x = (x * 48271) % 2147483647) / 2147483647; }

function actions(s) {
  const base = s.phase === 'choose' ? [0, 1, 2].map((index) => ({ type: 'fight', index })) : [{ type: 'fight' }];
  return [...base, ...base.flatMap((a) => TYPES.map((banner) => ({ ...a, banner }))), { type: 'dig' }]
    .filter((a) => preview(s, a).ok);
}
/** 偏向會贏的走法，讓測試走得到後面的夜。 */
function pick(s, rnd) {
  const all = actions(s);
  const wins = all.filter((a) => a.type === 'fight' && !a.banner && preview(s, a).win);
  const from = wins.length && rnd() < 0.85 ? wins : all;
  return from[Math.floor(rnd() * from.length)];
}
/** 走到指定階段的真實狀態。 */
function reach(phase, moon = 1) {
  for (let i = 1; i < 500; i++) {
    let s = createRun({ seed: `reach-${i}`, moon });
    const rnd = lcg(i);
    while (!over(s) && s.phase !== phase) s = act(s, pick(s, rnd)).state;
    if (s.phase === phase) return s;
  }
  throw new Error(`走不到 ${phase}`);
}
const fightState = (mine, groups, extra = {}) => ({
  ...createRun({ seed: 1 }), army: mine, king: army(10, 10, 10),
  groups: groups.map(([type, n], i) => ({ type, size: ['small', 'mid', 'big'][i], n })), ...extra,
});

test('相剋：槍剋騎、騎剋弓、弓剋槍；血月 2 顛倒', () => {
  for (const [a, b] of [['spear', 'horse'], ['horse', 'bow'], ['bow', 'spear']]) {
    assert.equal(multiplier(a, b, 1), RULES.strong);
    assert.equal(multiplier(b, a, 1), RULES.weak);
    assert.equal(multiplier(a, b, 2), RULES.weak);
    assert.equal(multiplier(b, a, 2), RULES.strong);
    assert.equal(multiplier(a, a, 2), 1);
  }
  assert.ok(RULES.strong < 1 && RULES.weak > 1);
});

test('主力是人數最多的兵種，同數依槍、騎、弓', () => {
  assert.equal(mainType(army(5, 5, 5)), 'spear');
  assert.equal(mainType(army(4, 5, 5)), 'horse');
  assert.equal(mainType(army(4, 5, 6)), 'bow');
});

test('開局：10 槍、國王約 11 人、第 1 夜至少兩群打得贏', () => {
  for (const { id } of MOONS) for (let seed = 0; seed < 300; seed++) {
    const s = createRun({ seed, moon: id });
    assert.deepEqual(s.army, army(10, 0, 0));
    assert.equal(total(s.king), 11);
    assert.equal(s.phase, 'choose');
    assert.deepEqual(s.groups.map((g) => g.type).sort(), [...TYPES].sort());
    assert.deepEqual(s.groups.map((g) => g.size).sort(), ['big', 'mid', 'small']);
    assert.ok([0, 1, 2].filter((index) => preview(s, { type: 'fight', index }).ok).length >= 2);
  }
});

test('戰後公式：√(我²－有效²)，敵人變成我的，沒選的歸國王', () => {
  const s = fightState(army(50, 0, 0), [['spear', 30], ['horse', 20], ['bow', 7]]);
  const { state, event } = act(s, { type: 'fight', index: 0 });
  assert.deepEqual(state.army, army(40 + 30, 0, 0));
  assert.deepEqual(state.king, army(10, 30, 17));
  assert.deepEqual(event.lost, army(10, 0, 0));
  assert.deepEqual(event.gained, army(30, 0, 0));
  assert.deepEqual(event.passed, [{ type: 'horse', n: 20, met: 20, trait: null }, { type: 'bow', n: 7, met: 7, trait: null }]);
  const p = preview(s, { type: 'fight', index: 1 });
  near(p.effective, 20 * RULES.strong);
  assert.equal(p.survivors, Math.floor(Math.sqrt(2500 - p.effective ** 2)));
  assert.equal(p.kingGain, 37);
});

test('整數分攤：總和不差 1、不超過原有人數', () => {
  assert.deepEqual(apportion(army(1, 1, 1), 2), army(1, 1, 0));
  assert.deepEqual(apportion(army(0, 0, 0), 5), army(0, 0, 0));
  const rnd = lcg(7);
  for (let i = 0; i < 5000; i++) {
    const a = army(...[0, 0, 0].map(() => Math.floor(rnd() * 400)));
    const n = Math.floor(rnd() * (total(a) + 1));
    const out = apportion(a, n);
    assert.equal(total(out), n);
    for (const t of TYPES) assert.ok(out[t] >= 0 && out[t] <= a[t]);
  }
});

test('打不贏不可選，剛好相等也不行；不合法行動不改狀態', () => {
  const s = fightState(army(30, 0, 0), [['spear', 30], ['horse', 20], ['bow', 29]]);
  for (const index of [0, 2]) {
    const p = preview(s, { type: 'fight', index });
    assert.equal(p.ok, false);
    assert.equal(p.win, false);
    assert.ok(p.reason);
    assert.ok(p.effective >= 30);
  }
  for (const bad of [{ type: 'fight', index: 0 }, { type: 'fight', index: 9 }, { type: 'fight' }, { type: 'x' }, null]) {
    const r = act(s, bad);
    assert.equal(r.event, null);
    assert.deepEqual(r.state, s);
  }
});

test('挖墳：+10% 加在主力、至少 +1，三群全歸國王', () => {
  const groups = [['spear', 500], ['horse', 600], ['bow', 700]];
  const { state, event } = act(fightState(army(10, 60, 30), groups), { type: 'dig' });
  assert.deepEqual(state.army, army(10, 70, 30));
  assert.deepEqual(state.king, army(510, 610, 710));
  assert.equal(event.kind, 'dig');
  assert.equal(event.passed.length, 3);
  assert.deepEqual(act(fightState(army(3, 0, 0), groups), { type: 'dig' }).state.army, army(4, 0, 0));
});

test('挖墳：不換旗還有打得贏的就不能挖；只有換旗才贏時可以挖', () => {
  const some = fightState(army(60, 40, 0), [['spear', 500], ['horse', 500], ['bow', 20]]);
  const p = preview(some, { type: 'dig' });
  assert.equal(p.ok, false);
  assert.equal(p.reason, '還有打得贏的敵人');
  assert.equal(act(some, { type: 'dig' }).event, null);
  const flagOnly = fightState(army(60, 40, 0), [['spear', 500], ['horse', 500], ['bow', 90]]);
  assert.equal(preview(flagOnly, { type: 'fight', index: 2 }).ok, false);
  assert.equal(preview(flagOnly, { type: 'fight', index: 2, banner: 'horse' }).ok, true);
  assert.equal(preview(flagOnly, { type: 'dig' }).ok, true);
});

test('先鋒：國王各兵種四成，避不開，打贏後國王扣掉、我方得到', () => {
  const s = reach('vanguard');
  assert.equal(s.night, 4);
  assert.deepEqual(s.groups, []);
  assert.equal(total(s.foe), Math.round(total(s.king) * RULES.vanguardShare));
  for (const t of TYPES) assert.ok(Math.abs(s.foe[t] - s.king[t] * RULES.vanguardShare) <= 1);
  assert.equal(preview(s, { type: 'dig' }).ok, false);

  const strong = { ...s, army: army(9999, 0, 0) };
  const won = act(strong, { type: 'fight' });
  assert.equal(won.event.kind, 'vanguard');
  assert.equal(won.state.night, 5);
  for (const t of TYPES) {
    assert.equal(won.state.king[t], s.king[t] - s.foe[t]);
    assert.equal(won.event.gained[t], s.foe[t]);
  }

  const weak = { ...s, army: army(1, 0, 0) };
  assert.equal(preview(weak, { type: 'fight' }).ok, true);
  const lost = act(weak, { type: 'fight' });
  assert.equal(lost.state.phase, 'lost');
  assert.deepEqual(lost.state.king, s.king);
});

test('第 4、7 夜是先鋒，第 10 夜是決戰，前一夜有預告', () => {
  let s = { ...createRun({ seed: 3 }), army: army(1e6, 0, 0) };
  const phases = [], nexts = [];
  while (!over(s)) {
    phases.push(s.phase);
    nexts.push(s.next?.kind ?? null);
    s = act(s, { type: 'fight', index: 0 }).state;
  }
  const c = 'choose', v = 'vanguard', g = 'groups';
  assert.deepEqual(phases, [c, c, c, v, c, c, v, c, c, 'final']);
  assert.deepEqual(nexts, [g, g, v, g, g, v, g, g, 'final', null]);
  assert.equal(s.phase, 'won');
  assert.equal(s.night, 10);
});

test('明晚預告就是明晚真的來的三群；有霧時大小與人數都是 null，先鋒預告照常', () => {
  for (const { id, fog } of MOONS) {
    const s = createRun({ seed: 'fog', moon: id });
    const later = act(s, pick(s, () => 0)).state;
    assert.equal(later.night, 2);
    assert.deepEqual(s.next.groups, later.groups.map((g) => (fog ? { ...g, size: null, n: null, trait: null } : g)));
    const third = act(later, pick(later, () => 0)).state;
    assert.equal(third.next.kind, 'vanguard');
    assert.equal(total(third.next.foe), Math.round(total(third.king) * RULES.vanguardShare));
  }
});

test('換旗：以指定兵種為主力，戰後舊的全滅、新加入的保留，一局一次', () => {
  const s = fightState(army(60, 40, 0), [['horse', 20], ['bow', 30], ['spear', 90]]);
  const flag = { type: 'fight', index: 1, banner: 'horse' };
  const p = preview(s, flag);
  near(p.effective, 30 * RULES.strong);
  const { state, event } = act(s, flag);
  assert.equal(event.mainUsed, 'horse');
  assert.equal(state.army.horse, 0);
  assert.equal(state.army.bow, 30);
  assert.equal(event.lost.horse, 40);
  assert.deepEqual(state.army, p.armyAfter);
  assert.equal(state.bannerUsed, true);
  assert.equal(state.history[0].banner, 'horse');

  assert.equal(act(s, { type: 'fight', index: 0, banner: 'horse' }).state.army.horse, 20);
  assert.equal(preview(s, { ...flag, banner: 'spear' }).ok, false, '已是主力');
  assert.equal(preview(s, { ...flag, banner: 'bow' }).ok, false, '手上沒有');
  const mixed = { ...state, army: army(500, 400, 0), groups: s.groups, phase: 'choose' };
  assert.equal(preview(mixed, flag).ok, false, '用過了');
  assert.equal(preview(mixed, { type: 'fight', index: 1 }).ok, true);
});

test('先鋒與決戰也能換旗', () => {
  for (const phase of ['vanguard', 'final']) {
    const s = { ...reach(phase), army: army(60000, 40000, 0), bannerUsed: false };
    const { state, event } = act(s, { type: 'fight', banner: 'horse' });
    assert.equal(event.mainUsed, 'horse');
    assert.equal(state.army.horse, s.foe.horse);
  }
});

test('決戰：對上國王全軍並套用決戰倍率，finalOdds 與實際一致', () => {
  for (const { id, finalMult } of MOONS) {
    const s = reach('final', id);
    assert.deepEqual(s.foe, s.king);
    assert.equal(s.next, null);
    const main = mainType(s.army);
    const effective = TYPES.reduce((n, t) => n + s.king[t] * multiplier(main, t, id), 0) * finalMult;
    const odds = finalOdds(s);
    near(odds.effective, effective);
    const { state, event } = act(s, { type: 'fight' });
    assert.equal(event.kind, 'final');
    assert.equal(state.phase, odds.win ? 'won' : 'lost');

    const enough = { ...s, army: army(Math.floor(s.king.horse * 2 + total(s.king) * 2), 0, 0) };
    const won = act(enough, { type: 'fight' }).state;
    assert.equal(won.phase, 'won');
    assert.equal(total(won.king), 0);
  }
});

test('徵兵：國王每夜多出固定比例', () => {
  for (const { id, levy } of MOONS) {
    const s = createRun({ seed: 5, moon: id });
    const { state, event } = act(s, pick(s, () => 0));
    const base = total(s.king) + event.passed.reduce((n, g) => n + g.n, 0);
    assert.equal(total(state.king), base + Math.round(base * levy));
  }
});

test('同種子同結果，不同種子不同', () => {
  const play = (seed) => {
    let s = createRun({ seed, moon: 5 });
    const rnd = lcg(9);
    while (!over(s)) s = act(s, pick(s, rnd)).state;
    return s;
  };
  assert.deepEqual(play('a'), play('a'));
  assert.notDeepEqual(createRun({ seed: 'a' }).groups, createRun({ seed: 'b' }).groups);
});

test('長跑：不改動輸入、JSON 來回可繼續、無負數或 NaN、preview 與 act 一致、最多 10 夜結束', () => {
  const freeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  const numbers = (o, where) => {
    if (typeof o === 'number') assert.ok(Number.isFinite(o) && o >= 0, `${where} 出現 ${o}`);
    else if (o && typeof o === 'object') for (const k in o) numbers(o[k], `${where}.${k}`);
  };
  const ends = { won: 0, lost: 0 };
  for (const { id } of MOONS) for (let i = 1; i <= 400; i++) {
    let s = createRun({ seed: i, moon: id });
    const rnd = lcg(i);
    let steps = 0;
    while (!over(s)) {
      freeze(s);
      const a = pick(s, rnd);
      const before = JSON.stringify(s);
      const p = preview(s, a);
      const { state, event } = act(s, a);
      assert.equal(JSON.stringify(s), before);
      assert.deepEqual(act(JSON.parse(before), a).state, state);
      assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
      assert.deepEqual(state.army, p.armyAfter);
      assert.deepEqual(state.king, p.kingAfter);
      const { flagWin, ...odds } = p.finalAfter;
      assert.deepEqual(odds, finalOdds(state));
      if (state.phase === 'final') {
        const real = TYPES.some((banner) => { const q = preview(state, { type: 'fight', banner }); return q.ok && q.win; });
        assert.equal(flagWin, real);
      }
      assert.equal(p.after, p.survivors + p.gained);
      for (const t of TYPES) {
        assert.equal(event.armyAfter[t], event.armyBefore[t] - event.lost[t] + event.gained[t]);
        assert.ok(Number.isInteger(state.army[t]) && Number.isInteger(state.king[t]));
      }
      numbers(state, 'state');
      numbers(event, 'event');
      numbers(summary(state), 'summary');
      s = state;
      assert.ok(++steps <= 10);
    }
    ends[s.phase]++;
    assert.equal(s.history.length, s.night);
    if (s.phase === 'won') assert.equal(s.night, 10);
    else assert.ok([4, 7, 10].includes(s.night));
    assert.equal(preview(s, { type: 'dig' }).ok, false);
  }
  assert.ok(ends.won > 0 && ends.lost > 0, JSON.stringify(ends));
});

test('summary：列出佔國王最多的前三筆，先鋒帶走的要扣掉', () => {
  const s = {
    ...createRun({ seed: 1 }), phase: 'lost', night: 10, king: army(0, 0, 200),
    history: [
      { night: 3, kind: 'dig', win: true, before: 1, after: 2, gained: 1, passed: [{ type: 'spear', n: 50 }] },
      { night: 7, kind: 'vanguard', win: true, before: 1, after: 2, gained: 1, passed: [] },
      { night: 8, kind: 'fight', win: true, before: 1, after: 2, gained: 1, passed: [{ type: 'bow', n: 100 }, { type: 'horse', n: 10 }] },
      { night: 9, kind: 'fight', win: true, before: 1, after: 2, gained: 1, passed: [{ type: 'bow', n: 4 }] },
      { night: 10, kind: 'final', win: false, before: 1, after: 0, gained: 0, passed: [] },
    ],
  };
  const r = summary(s);
  assert.deepEqual(r.kingShare, [
    { night: 8, type: 'bow', n: 100, pct: 50 }, { night: 3, type: 'spear', n: 50, pct: 15 }, { night: 8, type: 'horse', n: 10, pct: 5 },
  ]);
  assert.equal(r.result, 'lost');
  assert.ok(r.tip.length > 5);
});

test('特性：第 2 夜起每個一般夜恰一群，大小符合限制，三種都會出現', () => {
  const seen = {};
  for (let seed = 1; seed <= 200; seed++) {
    let s = { ...createRun({ seed }), army: army(1e6, 0, 0) };
    while (!over(s)) {
      const marked = s.groups.filter((g) => g.trait !== null);
      assert.equal(marked.length, s.phase === 'choose' && s.night >= 2 ? 1 : 0);
      for (const g of marked) {
        assert.ok(g.trait in TRAITS);
        assert.ok(g.trait === 'rebel' ? g.size === 'big' : g.size !== 'big');
        seen[g.trait] = (seen[g.trait] || 0) + 1;
      }
      s = act(s, { type: 'fight', index: 0 }).state;
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), Object.keys(TRAITS).sort());
});

test('特性結算：雙魂收編加倍但戰力不變，死忠投靠三倍，叛軍不投靠', () => {
  const s = fightState(army(100, 0, 0), [['spear', 30], ['horse', 20], ['bow', 40]]);
  s.groups[0].trait = 'twin'; s.groups[1].trait = 'loyal'; s.groups[2].trait = 'rebel';
  assert.deepEqual(s.groups.map(killGain), [30 * RULES.twinGain, 20, 40]);
  assert.deepEqual(s.groups.map(passGain), [30, 20 * RULES.loyalPass, 0]);
  const a = { type: 'fight', index: 0 };
  const p = preview(s, a);
  const { state, event } = act(s, a);
  assert.equal(p.effective, 30);
  assert.equal(p.gained, 30 * RULES.twinGain);
  assert.equal(p.kingGain, 20 * RULES.loyalPass);
  assert.deepEqual(event.foe, army(30, 0, 0));
  assert.deepEqual(event.gained, army(30 * RULES.twinGain, 0, 0));
  assert.deepEqual(state.king, army(10, 10 + 20 * RULES.loyalPass, 10));
  assert.deepEqual(event.passed, [
    { type: 'horse', n: 20 * RULES.loyalPass, met: 20, trait: 'loyal' }, { type: 'bow', n: 0, met: 40, trait: 'rebel' },
  ]);
  assert.deepEqual(state.history[0].passed, event.passed);
  assert.ok(!summary(state).kingShare.some((x) => x.type === 'bow'), '叛軍沒投靠，不列入');
});

test('特性名稱與說明夠短', () => {
  for (const { name, desc } of Object.values(TRAITS)) assert.ok(name.length <= 2 && desc.length > 0 && desc.length <= 10);
  assert.equal(RULES.twinGain, 2, '說明寫「多兩個」');
  assert.equal(RULES.loyalPass, 3, '說明寫「多三個」');
});

const finalState = (mine, king, extra = {}) => ({
  ...createRun({ seed: 1 }), night: 10, phase: 'final', groups: [], next: null, army: mine, king, foe: king, ...extra,
});
const lose = (s, action = { type: 'fight' }) => {
  const end = act(s, action).state;
  assert.equal(end.phase, 'lost');
  return summary(end).tip;
};

test('結算提示：換旗真的能贏才說換旗，而且說對兵種', () => {
  // 主力槍打弓被剋；換騎能贏
  assert.equal(lose(finalState(army(60, 40, 0), army(0, 0, 90))), '決戰換旗成騎兵就能贏。');
  // 換旗也贏不了、沒有別的兵、已經換過旗：都不提換旗
  assert.doesNotMatch(lose(finalState(army(60, 40, 0), army(0, 0, 900))), /換旗/);
  assert.doesNotMatch(lose(finalState(army(100, 0, 0), army(0, 0, 90))), /換旗/);
  assert.doesNotMatch(lose(finalState(army(60, 40, 0), army(0, 0, 90), { bannerUsed: true })), /換旗/);
  assert.doesNotMatch(lose(finalState(army(60, 0, 40), army(0, 0, 200)), { type: 'fight', banner: 'bow' }), /換旗/);
});

test('結算提示：威脅最大的兵種算進相剋，差幾人算得對', () => {
  const history = [
    { night: 6, kind: 'fight', type: 'horse', win: true, before: 9, after: 9, gained: 1, passed: [{ type: 'spear', n: 80, met: 80, trait: null }] },
    { night: 8, kind: 'fight', type: 'horse', win: true, before: 9, after: 9, gained: 1, passed: [{ type: 'bow', n: 50, met: 50, trait: null }] },
  ];
  const tip = lose(finalState(army(100, 0, 0), army(80, 0, 120), { bannerUsed: true, history }));
  // 80×1＋120×1.5＝260，要 261 人才贏
  assert.equal(tip, '決戰還差 161 人。對你威脅最大的是弓兵，他們剋你的槍兵。');
  const big = lose(finalState(army(100, 0, 0), army(80, 0, 120), { moon: 4, bannerUsed: true, history }));
  assert.match(big, /還差 16\.1萬 人/);
  // 騎兵人最多，但被槍剋；弓 920×1.5 > 騎 2220÷2
  assert.match(lose(finalState(army(500, 0, 0), army(0, 2220, 920))), /威脅最大的是弓兵，他們剋你的槍兵/);
  // 血月 2 顛倒：同一批人換成騎兵威脅最大
  assert.match(lose(finalState(army(500, 0, 0), army(0, 2220, 920), { moon: 2 })), /威脅最大的是騎兵，他們剋你的槍兵/);
  assert.match(lose(finalState(army(500, 0, 0), army(900, 10, 10))), /威脅最大的是槍兵。$/);
  assert.match(lose(finalState(army(500, 0, 0), army(0, 2220, 0))), /威脅最大的是騎兵，你剋他們，但人還是太多/);
});

test('結算提示：隨機打到輸，提到換旗的都驗算過', () => {
  let hinted = 0;
  for (let i = 1; i <= 600; i++) {
    let s = createRun({ seed: `tip-${i}`, moon: (i % 5) + 1 });
    const rnd = lcg(i);
    let prev;
    while (!over(s)) { prev = s; s = act(s, pick(s, rnd)).state; }
    if (s.phase !== 'lost') continue;
    const flags = prev.bannerUsed || s.bannerUsed ? [] : TYPES.filter((banner) => {
      const p = preview(prev, { type: 'fight', banner });
      return p.ok && p.win;
    });
    const { tip } = summary(s);
    const named = { 槍兵: 'spear', 騎兵: 'horse', 弓兵: 'bow' }[tip.match(/換旗成(..)/)?.[1]];
    assert.equal(/換旗/.test(tip), flags.length > 0, tip);
    if (flags.length) { hinted++; assert.ok(flags.includes(named)); }
    assert.doesNotMatch(tip, /NaN|undefined|差 0|差 -/);
  }
  assert.ok(hinted > 0);
});

/** 測試自己的窮舉：從 s 開始有沒有任何走法能贏。 */
function winnable(s) {
  if (over(s)) return s.phase === 'won';
  return actions(s).filter((a) => preview(s, a).win).some((a) => winnable(act(s, a).state));
}

test('關鍵一夜：重播得回當夜，說能贏就真的能贏，而且夠快', () => {
  let found = 0, sure = 0, lost = 0, slowest = 0;
  for (let i = 1; i <= 500; i++) {
    let s = createRun({ seed: `turn-${i}`, moon: (i % 5) + 1 });
    const rnd = lcg(i), states = [];
    while (!over(s)) { states.push(s); s = act(s, pick(s, rnd)).state; }
    const before = JSON.stringify(s);
    const t0 = performance.now();
    const { turning } = summary(s);
    slowest = Math.max(slowest, performance.now() - t0);
    assert.equal(JSON.stringify(s), before);
    assert.deepEqual(summary(JSON.parse(before)).turning, turning);
    if (s.phase === 'won') { assert.equal(turning, null); continue; }
    lost++;
    if (!turning) continue;
    found++;
    const at = states[turning.night - 1];
    const { type, n, trait } = at.groups[turning.index];
    assert.deepEqual(turning.better, { type, n, trait });
    if (turning.chose) assert.notEqual(turning.chose.type, type);
    assert.ok(turning.text.startsWith(`第 ${turning.night} 夜改打 `));
    const after = act(at, { type: 'fight', index: turning.index }).state;
    if (turning.night >= 8) assert.ok(winnable(after), turning.text);
    if (!turning.text.includes('就能贏')) continue;
    // 「就能贏」：之後照玩家原本的選擇走，只多做句子裡說的換旗
    sure++;
    const named = { 槍兵: 'spear', 騎兵: 'horse', 弓兵: 'bow' }[turning.text.match(/換旗成(..)/)?.[1]];
    const flagNight = turning.text.includes('決戰換旗') ? 10 : Number(turning.text.match(/第 (\d+) 夜換旗/)?.[1]);
    let x = after;
    while (!over(x)) {
      const h = s.history[x.night - 1];
      const a = h.kind === 'dig' ? { type: 'dig' } : { type: 'fight' };
      if (h.kind === 'fight') a.index = x.groups.findIndex((g) => g.type === h.type);
      if (named && x.night === flagNight) a.banner = named;
      const r = act(x, a);
      assert.ok(r.event, `${turning.text}（第 ${x.night} 夜走不下去）`);
      x = r.state;
    }
    assert.equal(x.phase, 'won', turning.text);
  }
  assert.ok(lost > 0 && found > 0 && sure > 0, `${lost}/${found}/${sure}`);
  assert.ok(slowest < 50, `最慢 ${slowest.toFixed(1)}ms`);
  console.log(`輸 ${lost} 局，找到關鍵一夜 ${found}，其中說「就能贏」${sure}，最慢 ${slowest.toFixed(1)}ms`);
});

test('關鍵一夜：紀錄對不上就回 null，不亂說', () => {
  const end = act(finalState(army(60, 0, 0), army(0, 0, 90)), { type: 'fight' }).state;
  assert.equal(summary(end).turning, null);
  assert.equal(summary(createRun({ seed: 1 })).turning, null);
});

const box = (value) => ({ value, getItem() { return this.value; }, setItem(k, v) { assert.equal(k, KEY); this.value = v; } });

test('存檔來回：每個階段都讀得回來而且能繼續', () => {
  const states = ['choose', 'vanguard', 'final', 'won', 'lost'].flatMap((p) => [1, 3, 5].map((m) => reach(p, m)));
  for (const run of states) {
    const data = { ...defaults(), unlocked: 5, best: { 1: 900, 3: 40 }, wins: 2, runs: 7, raised: 1234, muted: true, run };
    const st = box(null);
    assert.equal(save(st, data), true);
    const back = load(st);
    assert.deepEqual(back, data);
    if (!over(run)) assert.deepEqual(act(back.run, pick(run, lcg(3))), act(run, pick(run, lcg(3))));
  }
});

test('舊存檔沒有特性：當成 null 讀進來，可以繼續', () => {
  let run = act(createRun({ seed: 4 }), pick(createRun({ seed: 4 }), () => 0)).state;
  const old = JSON.parse(JSON.stringify(run, (k, v) => (k === 'trait' || k === 'met' ? undefined : v)));
  const back = load(box(JSON.stringify({ ...defaults(), run: old }))).run;
  assert.ok([...back.groups, ...(back.next.groups ?? [])].every((g) => g.trait === null));
  for (const p of back.history[0].passed) { assert.equal(p.trait, null); assert.equal(p.met, p.n); }
  assert.ok(act(back, pick(back, () => 0)).event);
  const odd = { ...run, groups: run.groups.map((g) => ({ ...g, trait: 'toString' })) };
  assert.ok(load(box(JSON.stringify({ ...defaults(), run: odd }))).run.groups.every((g) => g.trait === null));
});

test('壞存檔不丟例外；只有那一局壞掉時保留其他進度', () => {
  for (const bad of [null, undefined, '', '{', 'null', '3', '[]', '"x"', '{}', '{"v":2,"unlocked":5}']) {
    assert.deepEqual(load(box(bad)), defaults());
  }
  const throws = { getItem() { throw new Error('no'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(load(throws), defaults());
  assert.deepEqual(load(null), defaults());
  assert.equal(save(throws, defaults()), false);

  const good = createRun({ seed: 1 });
  const broken = [
    {}, 5, [], { ...good, v: 9 }, { ...good, army: null }, { ...good, army: army(-1, 0, 0) }, { ...good, king: army(1.5, 0, 0) },
    { ...good, groups: [] }, { ...good, phase: 'final' }, { ...good, night: 11 }, { ...good, moon: 6 }, { ...good, next: {} },
    { ...good, history: [null] }, { ...good, phase: 'lost', groups: [], next: null },
  ];
  for (const run of broken) {
    const d = load(box(JSON.stringify({ ...defaults(), unlocked: 3, wins: 4, run })));
    assert.equal(d.run, null, JSON.stringify(run));
    assert.equal(d.unlocked, 3);
    assert.equal(d.wins, 4);
  }
  const odd = load(box(JSON.stringify({ v: 1, unlocked: 99, best: { 1: 'x', 9: 3, 2: 8 }, wins: -2, runs: null, muted: 'yes' })));
  assert.deepEqual(odd, { ...defaults(), best: { 2: 8 } });
});
