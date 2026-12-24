import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOONS, RELICS, RELIC_ORDER, RELIC_START, RULES, TRAITS, TYPES, act, apportion, canFlag, createRun, finalOdds, killGain, mainType, moonOf, multiplier,
  passGain, preview, relicDesc, rulesFor, summary, total, traitDesc,
} from '../src/sim.js';
import { KEY, defaults, load, save, settleRun } from '../src/save.js';

const army = (spear, horse, bow) => ({ spear, horse, bow });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} 應等於 ${b}`);
const over = (s) => s.phase === 'won' || s.phase === 'lost';
function lcg(x) { return () => (x = (x * 48271) % 2147483647) / 2147483647; }

/** 有遺物要挑就挑第一件，讓只關心戰鬥的測試走下去。 */
const ready = (s) => (s.offer ? act(s, { type: 'relic', id: s.offer[0] }).state : s);
/** 舊局：沒有 rules 欄。 */
const oldRun = (options) => createRun({ ...options, rules: 1 });

function actions(s) {
  if (s.offer) return s.offer.map((id) => ({ type: 'relic', id }));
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
function reach(phase, moon = 1, make = createRun) {
  for (let i = 1; i < 500; i++) {
    let s = make({ seed: `reach-${i}`, moon });
    const rnd = lcg(i);
    while (!over(s) && (s.phase !== phase || s.offer)) s = act(s, pick(s, rnd)).state;
    if (s.phase === phase) return s;
  }
  throw new Error(`走不到 ${phase}`);
}
/** 沒打的當晚就投靠國王（rules:2）的局面；初月「養肥再吃」用 keepState 另外測。 */
const fightState = (mine, groups, extra = {}) => ({
  ...createRun({ seed: 1, rules: 2 }), army: mine, king: army(10, 10, 10),
  groups: groups.map(([type, n], i) => ({ type, size: ['small', 'mid', 'big'][i], n })), ...extra,
});

test('相剋：槍剋騎、騎剋弓、弓剋槍；只有舊局的血月 2 顛倒', () => {
  for (const [a, b] of [['spear', 'horse'], ['horse', 'bow'], ['bow', 'spear']]) {
    assert.equal(multiplier(a, b), RULES.strong);
    assert.equal(multiplier(a, b, { rules: 2, moon: 2 }), RULES.strong);
    assert.equal(multiplier(b, a, { moon: 1 }), RULES.weak);
    assert.equal(multiplier(a, b, { moon: 2 }), RULES.weak);
    assert.equal(multiplier(b, a, { moon: 2 }), RULES.strong);
    assert.equal(multiplier(a, a, 2), 1);
  }
  assert.ok(RULES.strong < 1 && RULES.weak > 1);
});

test('主力是人數最多的兵種，同數依槍、騎、弓', () => {
  assert.equal(mainType(army(5, 5, 5)), 'spear');
  assert.equal(mainType(army(4, 5, 5)), 'horse');
  assert.equal(mainType(army(4, 5, 6)), 'bow');
});

test('開局：10 槍、國王人數照血月表、第 1 夜至少兩群打得贏', () => {
  for (const { id } of MOONS) for (let seed = 0; seed < 300; seed++) {
    const s = createRun({ seed, moon: id });
    assert.deepEqual(s.army, army(10, 0, 0));
    assert.deepEqual(s.king, MOONS[id - 1].startKing);
    if (id > 1) assert.equal(total(s.king), 11);
    assert.equal(s.rules, id === 1 ? 3 : 2);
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
    s = ready(act(s, { type: 'fight', index: 0 }).state);
  }
  const c = 'choose', v = 'vanguard', g = 'groups';
  assert.deepEqual(phases, [c, c, c, v, c, c, v, c, c, 'final']);
  assert.deepEqual(nexts, [g, g, v, g, g, v, g, g, 'final', null]);
  assert.equal(s.phase, 'won');
  assert.equal(s.night, 10);
});

test('明晚預告就是明晚真的來的三群；舊局有霧時大小與人數都是 null，先鋒預告照常', () => {
  for (const make of [createRun, oldRun]) for (const { id } of MOONS) {
    const s = make({ seed: 'fog', moon: id });
    const { fog, returns, vanguardNights } = moonOf(s);
    assert.equal(fog, make === oldRun && (id === 3 || id === 5));
    if (returns || vanguardNights[0] !== 4 || s.rules === 3) continue; // 歸月、獵月與初月的留守另外測
    const later = ready(act(s, pick(s, () => 0)).state);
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
  const mixed = { ...state, army: army(500, 400, 0), groups: s.groups, phase: 'choose', offer: null };
  assert.equal(preview(mixed, flag).ok, false, '用過了');
  assert.equal(preview(mixed, { type: 'fight', index: 1 }).ok, true);
});

test('先鋒與決戰也能換旗', () => {
  for (const phase of ['vanguard', 'final']) {
    const s = { ...reach(phase), army: army(60000, 40000, 0), bannerUsed: false, relics: [] };
    const { state, event } = act(s, { type: 'fight', banner: 'horse' });
    assert.equal(event.mainUsed, 'horse');
    assert.equal(state.army.horse, s.foe.horse);
  }
});

test('決戰：對上國王全軍並套用決戰倍率，finalOdds 與實際一致', () => {
  for (const make of [createRun, oldRun]) for (const { id } of MOONS) {
    const s = { ...reach('final', id, make), relics: [] };
    const { finalMult } = moonOf(s);
    assert.deepEqual(s.foe, s.king);
    assert.equal(s.next, null);
    const main = mainType(s.army);
    const effective = TYPES.reduce((n, t) => n + s.king[t] * multiplier(main, t, s), 0) * finalMult;
    const odds = finalOdds(s);
    near(odds.effective, effective);
    const { state, event } = act(s, { type: 'fight' });
    assert.equal(event.kind, 'final');
    assert.equal(state.phase, odds.win ? 'won' : 'lost');

    const enough = { ...s, army: army(Math.floor(total(s.king) * 2 * finalMult + 1), 0, 0) };
    const won = act(enough, { type: 'fight' }).state;
    assert.equal(won.phase, 'won');
    assert.equal(total(won.king), 0);
  }
});

test('舊局徵兵：國王每夜多出固定比例', () => {
  for (const { id } of MOONS) {
    const s = oldRun({ seed: 5, moon: id });
    const { levy } = moonOf(s);
    assert.equal(levy, id >= 4 ? 0.03 : 0);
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
  for (const make of [createRun, oldRun]) for (const { id } of MOONS) for (let i = 1; i <= 300; i++) {
    let s = make({ seed: i, moon: id, pool: RELIC_ORDER });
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
      if (a.type === 'relic') { s = state; steps++; continue; }
      for (const t of TYPES) {
        assert.equal(event.armyAfter[t], event.armyBefore[t] - event.lost[t] + event.gained[t]);
        assert.ok(Number.isInteger(state.army[t]) && Number.isInteger(state.king[t]));
      }
      numbers(state, 'state');
      numbers(event, 'event');
      numbers(summary(state), 'summary');
      s = state;
      assert.ok(++steps <= 14);
    }
    ends[s.phase]++;
    assert.equal(s.history.length, s.night);
    if (s.phase === 'won') assert.equal(s.night, 10);
    else assert.ok([...moonOf(s).vanguardNights, 10].includes(s.night));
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

test('特性：第 2 夜起每個一般夜新來的恰一群，大小符合限制，三種都會出現', () => {
  const seen = {};
  for (let seed = 1; seed <= 200; seed++) {
    let s = { ...createRun({ seed, moon: 4 }), army: army(1e6, 0, 0) };
    while (!over(s)) {
      const marked = s.groups.filter((g) => g.trait !== null);
      assert.equal(marked.length, s.phase === 'choose' && s.night >= 2 ? 1 : 0);
      for (const g of marked) {
        assert.ok(g.trait in TRAITS);
        assert.ok(g.trait === 'rebel' ? g.size === 'big' : g.size !== 'big');
        seen[g.trait] = (seen[g.trait] || 0) + 1;
      }
      s = ready(act(s, { type: 'fight', index: 0 }).state);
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
  ...oldRun({ seed: 1 }), night: 10, phase: 'final', groups: [], next: null, army: mine, king, foe: king, ...extra,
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
    let s = createRun({ seed: `tip-${i}`, moon: (i % 5) + 1, pool: RELIC_ORDER });
    const rnd = lcg(i);
    let prev;
    while (!over(s)) { prev = s; s = act(s, pick(s, rnd)).state; }
    if (s.phase !== 'lost') continue;
    const flags = s.bannerUsed && !s.relics.includes('banners') ? [] : TYPES.filter((banner) => {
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
    let s = createRun({ seed: `turn-${i}`, moon: (i % 5) + 1, pool: RELIC_ORDER });
    const rnd = lcg(i), states = [];
    while (!over(s)) { if (!s.offer) states.push(s); s = act(s, pick(s, rnd)).state; }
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
      if (x.offer) x = act(x, { type: 'relic', id: s.picks.find((p) => p.night === x.night).id }).state;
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
  const states = ['choose', 'vanguard', 'final', 'won', 'lost'].flatMap((p) => [1, 2, 3, 5].flatMap((m) => [reach(p, m), reach(p, m, oldRun)]));
  for (const run of states) {
    const data = { ...defaults(), unlocked: 5, best: { 1: 900, 3: 40 }, bestOld: { 2: 7 }, relicsOpen: 11, seen: { solo: 2 }, relicWins: { solo: 1 }, wins: 2, runs: 7, raised: 1234, muted: true, run };
    const st = box(null);
    assert.equal(save(st, data), true);
    const back = load(st);
    assert.deepEqual(back, data);
    if (!over(run)) assert.deepEqual(act(back.run, pick(run, lcg(3))), act(run, pick(run, lcg(3))));
  }
});

test('舊存檔沒有特性：當成 null 讀進來，可以繼續', () => {
  const run = act(oldRun({ seed: 4 }), pick(oldRun({ seed: 4 }), () => 0)).state;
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
  assert.deepEqual(odd, { ...defaults(), bestOld: { 2: 8 } }, '第一版的最佳移到舊制');
});

// ---- 第二版：遺物與新血月 ----

/** 帶著指定遺物、站在一般夜的狀態。 */
const withRelics = (relics, mine, groups, extra = {}) => ({
  ...fightState(mine, groups.map(([type, n]) => [type, n]), { night: 5, relics, digsLeft: relics.includes('shovel') ? RELICS.shovel.digs : 0, ...extra }),
});
const three = [['spear', 20], ['horse', 30], ['bow', 40]];
const texts = (p, kind) => p.boosts.filter((b) => b.kind === kind).map((b) => b.id);
const fight = (index, banner) => ({ type: 'fight', index, ...(banner ? { banner } : {}) });

test('遺物表：12 件，初始 8 件包含三套組合，說明裡的數字和規則一致', () => {
  assert.equal(RELIC_ORDER.length, 12);
  assert.deepEqual(RELIC_ORDER.slice(0, RELIC_START), ['furnace', 'solo', 'spite', 'pact', 'coffin', 'crown', 'nail', 'oath']);
  for (const [id, { name, desc, ...n }] of Object.entries(RELICS)) {
    assert.ok(name.length >= 2 && name.length <= 4 && desc.length <= 32, id);
    if (n.foe) assert.ok(desc.includes(`×${n.foe}`), id);
    if (n.gain) assert.ok(desc.includes(`×${n.gain}`), id);
  }
  assert.ok(RELICS.crown.desc.includes(`×${RELICS.crown.king}`));
  assert.ok(RELICS.shovel.desc.includes(`×${1 + RELICS.shovel.dig}`));
  assert.equal(RELICS.oath.king, 0.5);
  assert.equal(RELICS.pact.left, 0.7);
  assert.equal(RELICS.coffin.big, 0.5);
  assert.equal(RULES.soloShare, 0.8);
  assert.equal(RULES.tricolorShare, 0.15);
  assert.ok(RELICS.tricolor.desc.includes('15%'));
});

test('熔爐：收編全變成這一戰的主力，先鋒也算；換旗時變成旗手', () => {
  const s = withRelics(['furnace'], army(100, 60, 0), three);
  const n = Math.round(40 * RELICS.furnace.gain);
  assert.deepEqual(act(s, fight(2)).event.gained, army(n, 0, 0));
  const flag = act(s, fight(2, 'horse'));
  assert.deepEqual(flag.event.gained, army(0, n, 0));
  assert.equal(flag.state.army.horse, n, '舊旗手全滅，新加入的留下');
  assert.ok(texts(preview(s, fight(2)), 'gain').includes('furnace'));
  const v = { ...s, night: 4, phase: 'vanguard', groups: [], foe: army(5, 5, 5), army: army(500, 0, 0) };
  assert.deepEqual(act(v, { type: 'fight' }).event.gained, army(Math.round(15 * RELICS.furnace.gain), 0, 0));
});

test('獨旗：一種兵占八成以上才減敵戰力', () => {
  for (const [mine, on] of [[army(100, 0, 0), true], [army(80, 20, 0), true], [army(79, 21, 0), false]]) {
    const p = preview(withRelics(['solo'], mine, three), fight(0));
    near(p.effective, 20 * (on ? RELICS.solo.foe : 1));
    assert.deepEqual(texts(p, 'foe'), on ? ['solo'] : []);
  }
});

test('逆骨：只在敵群剋這一戰的主力時觸發', () => {
  const s = withRelics(['spite'], army(100, 0, 0), three);
  assert.equal(preview(s, fight(2)).gained, 40 * RELICS.spite.gain);
  assert.equal(preview(s, fight(0)).gained, 20);
  assert.equal(preview(s, fight(1)).gained, 30);
  assert.equal(preview({ ...s, army: army(60, 40, 0) }, fight(2, 'horse')).gained, 40, '換騎兵就不被弓剋');
});

test('血契：戰損超過三成才觸發', () => {
  const at = (n) => preview(withRelics(['pact'], army(100, 0, 0), [['spear', n], ['horse', 1], ['bow', 1]]), fight(0));
  assert.equal(at(71).survivors, 70);
  assert.equal(at(71).gained, 71, '剛好三成不算');
  assert.equal(at(73).gained, 73 * RELICS.pact.gain);
});

test('小棺：小群加倍、大群減半、中群不變', () => {
  const s = withRelics(['coffin'], army(100, 0, 0), [['spear', 21], ['horse', 30], ['bow', 41]]);
  assert.deepEqual([0, 1, 2].map((i) => preview(s, fight(i)).gained), [21 * RELICS.coffin.gain, 30, Math.round(41 * RELICS.coffin.big)]);
});

test('飢餓王冠：收編與投靠都放大，叛軍仍不投靠，國王扣的先鋒不放大', () => {
  const s = withRelics(['crown'], army(100, 0, 0), three);
  s.groups[2].trait = 'rebel';
  const { state, event } = act(s, fight(0));
  assert.equal(total(event.gained), 20 * RELICS.crown.gain);
  assert.deepEqual(state.king, army(10, 10 + 30 * RELICS.crown.king, 10));
  assert.deepEqual(texts(preview(s, fight(0)), 'king'), ['crown']);
  const v = { ...s, night: 4, phase: 'vanguard', groups: [], foe: army(4, 4, 4), army: army(500, 0, 0) };
  const won = act(v, { type: 'fight' });
  assert.equal(total(won.event.gained), 12, '先鋒不吃王冠');
  assert.deepEqual(won.state.king, army(6, 6, 6));
});

test('弒君釘：先鋒與決戰砍敵方最多的兵種，一般夜無效', () => {
  assert.equal(preview(withRelics(['nail'], army(100, 0, 0), three), fight(0)).effective, 20);
  for (const phase of ['vanguard', 'final']) {
    const foe = army(10, 20, 60);
    const s = withRelics(['nail'], army(500, 0, 0), three, { phase, night: phase === 'final' ? 10 : 4, groups: [], foe, king: foe });
    near(preview(s, { type: 'fight' }).effective, (10 + 20 * 0.5 + 60 * 1.5 * RELICS.nail.foe) * (phase === 'final' ? moonOf(s).finalMult : 1));
  }
});

test('同袍誓：打同兵種時放走的只有一半投靠；小刀：打最小的，最大的不投靠；兩件相乘', () => {
  const gain = (relics, i, banner) => {
    const s = withRelics(relics, army(100, 60, 0), three);
    const { state, event } = act(s, fight(i, banner));
    assert.deepEqual(event.passed.map((p) => p.n), preview(s, fight(i, banner)).passes.filter(Boolean).map((p) => p.n));
    return TYPES.map((t) => state.king[t] - s.king[t]);
  };
  assert.deepEqual(gain(['oath'], 0), [0, 15, 20]);
  assert.deepEqual(gain(['oath'], 1), [20, 0, 40]);
  assert.deepEqual(gain(['oath'], 1, 'horse'), [10, 0, 20], '看這一戰的主力');
  assert.deepEqual(gain(['knife'], 0), [0, 30, 0]);
  assert.deepEqual(gain(['knife'], 1), [20, 0, 40]);
  assert.deepEqual(gain(['oath', 'knife'], 0), [0, 15, 0]);
});

test('百面旗：不限次數，換旗那一戰敵戰力再降，旗手照樣全滅', () => {
  const s = withRelics(['banners'], army(60, 40, 0), three, { bannerUsed: true });
  assert.equal(canFlag(s, 'horse'), true);
  assert.equal(canFlag(s, 'spear'), false);
  assert.equal(canFlag(s, 'bow'), false);
  assert.equal(canFlag({ ...s, relics: [] }, 'horse'), false);
  assert.equal(canFlag({ ...s, relics: [], bannerUsed: false }, 'horse'), true);
  const p = preview(s, fight(2, 'horse'));
  near(p.effective, 40 * RULES.strong * RELICS.banners.foe);
  assert.equal(p.armyAfter.horse, 0);
  assert.equal(preview(s, fight(0)).effective, 20);
});

test('掘墓鏟：打得過也能挖，兩次用完回到舊規則', () => {
  let s = withRelics(['shovel'], army(100, 0, 0), three);
  for (let left = RELICS.shovel.digs; left > 0; left--) {
    assert.equal(s.digsLeft, left);
    const { state } = act(s, { type: 'dig' });
    assert.equal(state.army.spear, Math.round(100 * (1 + RELICS.shovel.dig)));
    s = { ...s, digsLeft: state.digsLeft };
  }
  assert.equal(preview(s, { type: 'dig' }).reason, '還有打得贏的敵人');
  const taken = act({ ...createRun({ seed: 1 }), offer: ['shovel'] }, { type: 'relic', id: 'shovel' }).state;
  assert.equal(taken.digsLeft, RELICS.shovel.digs);
});

test('三色冠：三種兵都占 15% 以上才減敵戰力；決戰算，先鋒不算', () => {
  near(preview(withRelics(['tricolor'], army(70, 15, 15), three), fight(0)).effective, 20 * RELICS.tricolor.foe);
  assert.equal(preview(withRelics(['tricolor'], army(71, 15, 14), three), fight(0)).effective, 20);
  for (const phase of ['vanguard', 'final']) {
    const foe = army(40, 0, 0);
    const s = withRelics(['tricolor'], army(700, 150, 150), three, { phase, night: phase === 'final' ? 10 : 4, groups: [], foe, king: foe });
    const p = preview(s, { type: 'fight' });
    near(p.effective, phase === 'final' ? 40 * RELICS.tricolor.foe * moonOf(s).finalMult : 40);
    assert.deepEqual(texts(p, 'foe'), phase === 'final' ? ['tricolor'] : []);
    if (phase === 'final') near(finalOdds(s).effective, p.effective);
  }
});

test('加成彼此相乘：逆骨＋血契＋王冠＋雙魂；預覽寫明每一項', () => {
  const s = withRelics(['spite', 'pact', 'crown'], army(100, 0, 0), [['spear', 1], ['horse', 1], ['bow', 60]]);
  s.groups[2].trait = 'twin';
  const p = preview(s, fight(2));
  const mult = RELICS.spite.gain * RELICS.pact.gain * RELICS.crown.gain * RULES.twinGain;
  assert.equal(p.gainBase, 60);
  assert.equal(p.gainMult, mult);
  assert.equal(p.gained, 60 * mult);
  assert.deepEqual(texts(p, 'gain'), ['twin', 'spite', 'pact', 'crown']);
  assert.ok(p.boosts.some((b) => b.text === `逆骨 ×${RELICS.spite.gain}`));
  const { event } = act(s, fight(2));
  for (const k of ['boosts', 'gainBase', 'gainMult']) assert.deepEqual(event[k], p[k]);
  // 敵戰力的減免也相乘
  near(preview(withRelics(['solo', 'nail'], army(500, 0, 0), three, { phase: 'vanguard', night: 4, groups: [], foe: army(40, 0, 0) }), { type: 'fight' }).effective,
    40 * RELICS.nail.foe * RELICS.solo.foe);
});

test('三選一：不重複、可重播、不影響敵群，沒挑之前什麼都不能做', () => {
  for (let seed = 1; seed <= 200; seed++) for (const moon of [1, 3]) {
    let s = { ...createRun({ seed, moon }), army: army(1e6, 0, 0) };
    const plain = [], nights = [];
    while (!over(s)) {
      if (s.offer) {
        nights.push(s.night);
        assert.equal(new Set(s.offer).size, 3);
        assert.ok(s.offer.every((id) => s.pool.includes(id) && !s.relics.includes(id)));
        for (const a of [fight(0), { type: 'fight' }, { type: 'dig' }]) {
          assert.equal(preview(s, a).reason, '先挑一件遺物');
          assert.equal(act(s, a).event, null);
        }
        assert.equal(act(s, { type: 'relic', id: 'nope' }).event, null);
        const id = s.offer[seed % 3];
        const next = act(s, { type: 'relic', id });
        assert.deepEqual(next.event, { kind: 'relic', id });
        assert.deepEqual(next.state.groups, s.groups);
        s = next.state;
        assert.equal(act(s, { type: 'relic', id }).event, null);
      }
      plain.push(s.groups);
      s = act(s, { type: 'fight', index: 0 }).state;
    }
    assert.deepEqual(nights, moon === 3 ? [2, 4, 7] : [2, 5, 8]);
    assert.equal(s.relics.length, nights.length);
    assert.deepEqual(s.picks.map((p) => p.id), s.relics);
    let again = { ...createRun({ seed, moon }), army: army(1e6, 0, 0) };
    for (const groups of plain) {
      if (again.offer) again = act(again, { type: 'relic', id: s.picks.find((p) => p.night === again.night).id }).state;
      assert.deepEqual(again.groups, groups);
      again = act(again, { type: 'fight', index: 0 }).state;
    }
    assert.deepEqual(again, s);
  }
});

test('只會抽到開放的遺物', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const s = createRun({ seed });
    const next = act(s, pick(s, () => 0)).state;
    assert.ok(next.offer.every((id) => RELIC_ORDER.indexOf(id) < RELIC_START));
  }
});

test('第 9 夜看到的決戰勝負，和實際決戰一致（含遺物與決戰倍率）', () => {
  const met = {};
  for (const { id } of MOONS) for (let i = 1; i <= 300; i++) {
    let s = createRun({ seed: `odds-${i}`, moon: id, pool: RELIC_ORDER });
    const rnd = lcg(i);
    let last = null;
    while (!over(s)) {
      const a = pick(s, rnd);
      if (s.phase === 'final' && !s.offer) {
        const odds = finalOdds(s);
        const real = preview(s, { type: 'fight' });
        near(odds.effective, real.effective);
        assert.equal(act(s, { type: 'fight' }).state.phase, odds.win ? 'won' : 'lost');
        if (last) { assert.equal(last.win, odds.win); assert.equal(last.effective, odds.effective); }
        for (const t of TYPES) if (canFlag(s, t)) near(finalOdds(s, t).effective, preview(s, { type: 'fight', banner: t }).effective);
        for (const b of real.boosts) met[b.id] = true;
      }
      last = s.offer ? last : preview(s, a).finalAfter;
      s = act(s, a).state;
    }
  }
  for (const id of ['nail', 'solo', 'tricolor']) assert.ok(met[id], `${id} 沒在決戰出現過`);
});

test('歸月：放走的人不投靠國王，明晚加倍併入同兵種；先鋒與決戰前夜照舊投靠', () => {
  for (const moon of [2, 5]) for (let i = 1; i <= 150; i++) {
    let s = createRun({ seed: i, moon, pool: RELIC_ORDER });
    const rnd = lcg(i);
    while (!over(s)) {
      const a = pick(s, rnd);
      if (s.phase !== 'choose' || a.type === 'relic') { s = act(s, a).state; continue; }
      const { event, state } = act(s, a);
      const { passes } = preview(s, a);
      if ([3, 6, 9].includes(s.night)) {
        assert.equal(total(event.back), 0);
        assert.ok(passes.every((p) => !p || p.back === 0));
        assert.equal(total(state.king) - total(s.king), event.passed.reduce((n, p) => n + p.n, 0));
      } else {
        assert.deepEqual(state.king, s.king);
        s.groups.forEach((g, k) => {
          const stays = a.type === 'fight' && k === a.index;
          const main = event.mainUsed;
          const oath = s.relics.includes('oath') && a.type === 'fight' && s.groups[a.index].type === main;
          const spared = s.relics.includes('knife') && a.type === 'fight' && s.groups[a.index].size === 'small' && g.size === 'big';
          const back = Math.round(g.n * ({ loyal: 3, rebel: 0 }[g.trait] ?? 2) * (spared ? 0.75 : 1) * (oath ? 0.5 : 1));
          if (stays) assert.equal(passes[k], null); else assert.deepEqual(passes[k], { n: 0, back });
          assert.equal(event.back[g.type], stays ? 0 : back);
        });
        assert.deepEqual(state.back, event.back);
        for (const g of state.groups) {
          const rolled = s.next.groups.find((x) => x.type === g.type);
          assert.equal(g.back, event.back[g.type]);
          assert.equal(g.n, rolled.n + g.back, '一個不多、一個不少');
          assert.equal(g.trait, rolled.trait);
        }
        const sorted = [...state.groups].sort((x, y) => x.n - y.n);
        assert.deepEqual(['small', 'mid', 'big'].map((z) => state.groups.find((g) => g.size === z).n), sorted.map((g) => g.n));
      }
      s = state;
    }
  }
});

test('歸月：特性與遺物也管回來的人，王冠不管；明晚是先鋒或決戰時照舊', () => {
  const at = (relics, night, moon = 2) => {
    const s = withRelics(relics, army(100, 0, 0), three, { moon, night });
    s.groups[1].trait = 'loyal';
    return s;
  };
  const go = (s, i) => { const p = preview(s, fight(i)); return [p.passes.map((x) => x && [x.n, x.back]), p.boosts.filter((b) => b.kind === 'king').map((b) => b.text)]; };
  assert.deepEqual(go(at([], 5), 0), [[null, [0, 90], [0, 80]], []]);
  assert.deepEqual(go(at(['oath'], 5), 0), [[null, [0, 45], [0, 40]], ['同袍誓 回來 ×0.5']]);
  assert.deepEqual(go(at(['knife'], 5), 0), [[null, [0, 90], [0, 60]], ['小刀 大群回來 ×0.75']]);
  assert.deepEqual(go(at(['oath', 'knife', 'crown'], 5), 0), [[null, [0, 45], [0, 30]], ['同袍誓 回來 ×0.5', '小刀 大群回來 ×0.75']]);
  const rebel = at([], 5);
  rebel.groups[2].trait = 'rebel';
  assert.deepEqual(go(rebel, 0)[0], [null, [0, 90], [0, 0]]);
  assert.equal(act(rebel, fight(0)).event.back.bow, 0);
  // 第 6 夜之後是先鋒、第 9 夜之後是決戰：照舊投靠國王
  for (const night of [6, 9]) {
    assert.deepEqual(go(at(['oath', 'knife', 'crown'], night), 0),
      [[null, [90 * 0.5 * RELICS.crown.king, 0], [0, 0]], ['同袍誓 國王 ×0.5', '小刀 大群不投靠', `飢餓王冠 國王 ×${RELICS.crown.king}`]]);
  }
  for (const id of Object.keys(TRAITS)) {
    for (const s of [at([], 6), at([], 9), at([], 5, 1), undefined]) assert.equal(traitDesc(id, s), TRAITS[id].desc);
  }
  assert.deepEqual(['twin', 'loyal', 'rebel'].map((id) => traitDesc(id, at([], 5))), [TRAITS.twin.desc, '放走一個，明晚回來三個', '放走也不會回來']);
});

test('每輪血月一局三件：第 10 夜沒有 offer，獵月第 9 夜先鋒打贏後直接決戰', () => {
  for (const { id } of MOONS) for (let seed = 1; seed <= 50; seed++) {
    let s = { ...createRun({ seed, moon: id }), army: army(1e6, 0, 0) };
    while (s.phase !== 'final') s = ready(act(s, { type: 'fight', index: 0 }).state);
    assert.equal(s.night, 10);
    assert.equal(s.offer, null);
    assert.equal(s.relics.length, 3);
    assert.ok(act(s, { type: 'fight' }).event);
  }
  const hunt = { ...createRun({ seed: 1, moon: 3 }), night: 9, phase: 'vanguard', groups: [], army: army(500, 0, 0), king: army(30, 20, 10), foe: army(18, 0, 0) };
  const next = act(hunt, { type: 'fight' }).state;
  assert.deepEqual([next.phase, next.offer], ['final', null]);
});

test('獵月：第 3、6、9 夜先鋒，只派國王最多的兵種的六成', () => {
  let s = { ...createRun({ seed: 8, moon: 3 }), army: army(1e6, 0, 0) };
  const nights = [];
  while (!over(s)) {
    s = ready(s);
    if (s.phase === 'vanguard') {
      nights.push(s.night);
      const top = mainType(s.king);
      assert.equal(s.foe[top], Math.round(s.king[top] * 0.6));
      assert.equal(total(s.foe), s.foe[top]);
      const { state } = act(s, { type: 'fight' });
      assert.equal(state.king[top], s.king[top] - s.foe[top]);
    }
    s = act(s, { type: 'fight', index: 0 }).state;
  }
  assert.deepEqual(nights, [3, 6, 9]);
});

test('連斬：連兩夜打同兵種才有，隔了先鋒或挖墳就斷；其他血月沒有', () => {
  for (const moon of [1, 4, 5]) {
    const s = withRelics([], army(200, 0, 0), three, { moon, night: 5 });
    const first = act(s, fight(1)).state;
    assert.equal(first.streak, 'horse');
    const i = first.groups.findIndex((g) => g.type === 'horse');
    const g = { ...first.groups[i], trait: null };
    const second = { ...first, groups: first.groups.map((x, k) => (k === i ? g : { ...x, trait: null })) };
    const p = preview(second, fight(i));
    assert.equal(p.gained, moon === 1 ? g.n : Math.round(g.n * 1.5));
    assert.equal(p.boosts.some((b) => b.id === 'streak'), moon !== 1);
    assert.equal(preview(second, fight((i + 1) % 3)).boosts.length, 0);
  }
  const v = withRelics([], army(500, 0, 0), three, { moon: 4, night: 4, phase: 'vanguard', groups: [], foe: army(1, 1, 1), streak: 'horse' });
  assert.equal(act(v, { type: 'fight' }).state.streak, null);
  assert.equal(act(withRelics([], army(1, 0, 0), three, { streak: 'bow' }), { type: 'dig' }).state.streak, null);
});

test('結算：新規則的提示含決戰倍率與遺物，列出遺物', () => {
  const s = { ...createRun({ seed: 1 }), night: 10, phase: 'final', groups: [], next: null, army: army(100, 0, 0), king: army(0, 0, 200), foe: army(0, 0, 200), relics: ['nail'] };
  const r = summary(act(s, { type: 'fight' }).state);
  const need = Math.floor(200 * 1.5 * RELICS.nail.foe * MOONS[0].finalMult) + 1;
  assert.match(r.tip, new RegExp(`還差 ${need - 100} 人`));
  assert.deepEqual(r.relics, ['nail']);
});

// 用改版前的 sim.js（commit 內的第一版）產生：第 5 夜的存檔、之後的打法、當時的結局
const OLD_SAVES = [
  '{"moon":1,"run":{"v":1,"seed":"old-1-1","rng":2421517060,"moon":1,"night":5,"phase":"choose","army":{"spear":21,"horse":35,"bow":12},"king":{"spear":23,"horse":3,"bow":17},"groups":[{"type":"spear","size":"small","n":20,"trait":null},{"type":"horse","size":"mid","n":26,"trait":"loyal"},{"type":"bow","size":"big","n":35,"trait":null}],"foe":null,"next":{"kind":"groups","groups":[{"type":"spear","size":"mid","n":34,"trait":"loyal"},{"type":"horse","size":"small","n":25,"trait":null},{"type":"bow","size":"big","n":51,"trait":null}]},"bannerUsed":false,"history":[{"night":1,"kind":"fight","type":"horse","win":true,"before":10,"after":17,"gained":8,"passed":[{"type":"spear","n":12,"met":12,"trait":null},{"type":"bow","n":5,"met":5,"trait":null}]},{"night":2,"kind":"fight","type":"horse","win":true,"before":17,"after":36,"gained":20,"passed":[{"type":"spear","n":14,"met":14,"trait":null},{"type":"bow","n":6,"met":6,"trait":null}]},{"night":3,"kind":"fight","type":"horse","win":true,"before":36,"after":50,"gained":21,"passed":[{"type":"spear","n":9,"met":9,"trait":"twin"},{"type":"bow","n":15,"met":15,"trait":null}]},{"night":4,"kind":"vanguard","win":true,"before":50,"after":68,"gained":29,"passed":[],"army":{"spear":6,"horse":44,"bow":0}}]},"acts":[[1,null],[0,null],[0,null],[2,null],[2,null],[0,"spear"]],"end":{"phase":"won","army":{"spear":84,"horse":118,"bow":127},"king":{"spear":0,"horse":0,"bow":0},"after":[88,105,130,183,245,329],"tip":"王城換了主人。下一輪血月，規則會變怪。","turning":null,"kingShare":[{"night":8,"type":"spear","n":58,"pct":23},{"night":9,"type":"horse","n":57,"pct":22},{"night":8,"type":"horse","n":36,"pct":14}]}}',
  '{"moon":2,"run":{"v":1,"seed":"old-2-1","rng":3806155113,"moon":2,"night":5,"phase":"choose","army":{"spear":18,"horse":5,"bow":8},"king":{"spear":27,"horse":5,"bow":8},"groups":[{"type":"spear","size":"big","n":34,"trait":"rebel"},{"type":"horse","size":"mid","n":23,"trait":null},{"type":"bow","size":"small","n":18,"trait":null}],"foe":null,"next":{"kind":"groups","groups":[{"type":"spear","size":"small","n":20,"trait":"twin"},{"type":"horse","size":"mid","n":36,"trait":null},{"type":"bow","size":"big","n":49,"trait":null}]},"bannerUsed":false,"history":[{"night":1,"kind":"fight","type":"bow","win":true,"before":10,"after":18,"gained":10,"passed":[{"type":"spear","n":8,"met":8,"trait":null},{"type":"horse","n":5,"met":5,"trait":null}]},{"night":2,"kind":"fight","type":"horse","win":true,"before":18,"after":25,"gained":8,"passed":[{"type":"spear","n":17,"met":17,"trait":null},{"type":"bow","n":10,"met":10,"trait":null}]},{"night":3,"kind":"fight","type":"bow","win":true,"before":25,"after":33,"gained":12,"passed":[{"type":"spear","n":15,"met":15,"trait":null},{"type":"horse","n":0,"met":20,"trait":"rebel"}]},{"night":4,"kind":"vanguard","win":true,"before":33,"after":31,"gained":26,"passed":[],"army":{"spear":7,"horse":7,"bow":19}}]},"acts":[[2,null],[1,null],[0,null],[1,null],[0,null],[0,null]],"end":{"phase":"lost","army":{"spear":0,"horse":0,"bow":0},"king":{"spear":106,"horse":77,"bow":162},"after":[47,79,109,151,264,0],"tip":"決戰還差 390 人。對你威脅最大的是騎兵，他們剋你的槍兵。","turning":{"night":8,"chose":{"type":"horse","n":63,"trait":"loyal"},"better":{"type":"spear","n":78,"trait":null},"index":0,"text":"第 8 夜改打 780 個槍兵，後面就還有贏的路。"},"kingShare":[{"night":9,"type":"bow","n":88,"pct":26},{"night":8,"type":"spear","n":78,"pct":23},{"night":9,"type":"horse","n":60,"pct":17}]}}',
  '{"moon":3,"run":{"v":1,"seed":"old-3-1","rng":1588435090,"moon":3,"night":5,"phase":"choose","army":{"spear":33,"horse":20,"bow":26},"king":{"spear":15,"horse":23,"bow":17},"groups":[{"type":"spear","size":"big","n":40,"trait":"rebel"},{"type":"horse","size":"mid","n":26,"trait":null},{"type":"bow","size":"small","n":18,"trait":null}],"foe":null,"next":{"kind":"groups","groups":[{"type":"spear","size":null,"n":null,"trait":null},{"type":"horse","size":null,"n":null,"trait":null},{"type":"bow","size":null,"n":null,"trait":null}]},"bannerUsed":false,"history":[{"night":1,"kind":"fight","type":"horse","win":true,"before":10,"after":17,"gained":9,"passed":[{"type":"spear","n":6,"met":6,"trait":null},{"type":"bow","n":11,"met":11,"trait":null}]},{"night":2,"kind":"fight","type":"bow","win":true,"before":17,"after":36,"gained":20,"passed":[{"type":"spear","n":15,"met":15,"trait":null},{"type":"horse","n":7,"met":7,"trait":null}]},{"night":3,"kind":"fight","type":"spear","win":true,"before":36,"after":55,"gained":21,"passed":[{"type":"horse","n":27,"met":9,"trait":"loyal"},{"type":"bow","n":14,"met":14,"trait":null}]},{"night":4,"kind":"vanguard","win":true,"before":55,"after":79,"gained":36,"passed":[],"army":{"spear":29,"horse":7,"bow":19}}]},"acts":[[1,null],[2,null],[0,null],[2,null],[0,null],[0,null]],"end":{"phase":"won","army":{"spear":192,"horse":219,"bow":145},"king":{"spear":0,"horse":0,"bow":0},"after":[103,152,200,250,372,556],"tip":"你連旗都沒換就贏了。下一輪血月，規則會變怪。","turning":null,"kingShare":[{"night":8,"type":"spear","n":79,"pct":21},{"night":9,"type":"horse","n":75,"pct":20},{"night":9,"type":"bow","n":62,"pct":16}]}}',
  '{"moon":4,"run":{"v":1,"seed":"old-4-2","rng":3490634759,"moon":4,"night":5,"phase":"choose","army":{"spear":23,"horse":20,"bow":37},"king":{"spear":22,"horse":12,"bow":18},"groups":[{"type":"spear","size":"small","n":16,"trait":null},{"type":"horse","size":"big","n":33,"trait":null},{"type":"bow","size":"mid","n":26,"trait":"loyal"}],"foe":null,"next":{"kind":"groups","groups":[{"type":"spear","size":"big","n":49,"trait":"rebel"},{"type":"horse","size":"mid","n":39,"trait":null},{"type":"bow","size":"small","n":25,"trait":null}]},"bannerUsed":false,"history":[{"night":1,"kind":"fight","type":"spear","win":true,"before":10,"after":14,"gained":8,"passed":[{"type":"horse","n":5,"met":5,"trait":null},{"type":"bow","n":11,"met":11,"trait":null}]},{"night":2,"kind":"fight","type":"horse","win":true,"before":14,"after":26,"gained":15,"passed":[{"type":"spear","n":9,"met":9,"trait":null},{"type":"bow","n":11,"met":11,"trait":"twin"}]},{"night":3,"kind":"fight","type":"bow","win":true,"before":26,"after":56,"gained":32,"passed":[{"type":"spear","n":22,"met":22,"trait":null},{"type":"horse","n":11,"met":11,"trait":null}]},{"night":4,"kind":"vanguard","win":true,"before":56,"after":80,"gained":34,"passed":[],"army":{"spear":10,"horse":14,"bow":32}}]},"acts":[[2,null],[1,null],[0,null],[1,null],[0,null],[0,null]],"end":{"phase":"lost","army":{"spear":0,"horse":0,"bow":0},"king":{"spear":72,"horse":168,"bow":169},"after":[101,121,162,275,328,0],"tip":"決戰還差 3.3萬 人。對你威脅最大的是騎兵。","turning":{"night":8,"chose":{"type":"horse","n":63,"trait":"twin"},"better":{"type":"bow","n":80,"trait":null},"index":2,"text":"第 8 夜改打 8萬 個弓兵，決戰換旗成槍兵，就能贏。"},"kingShare":[{"night":9,"type":"horse","n":132,"pct":32},{"night":8,"type":"bow","n":80,"pct":20},{"night":9,"type":"bow","n":53,"pct":13}]}}',
  '{"moon":5,"run":{"v":1,"seed":"old-5-1","rng":1001726744,"moon":5,"night":5,"phase":"choose","army":{"spear":24,"horse":33,"bow":12},"king":{"spear":19,"horse":7,"bow":17},"groups":[{"type":"spear","size":"mid","n":27,"trait":null},{"type":"horse","size":"big","n":38,"trait":null},{"type":"bow","size":"small","n":19,"trait":"twin"}],"foe":null,"next":{"kind":"groups","groups":[{"type":"spear","size":null,"n":null,"trait":null},{"type":"horse","size":null,"n":null,"trait":null},{"type":"bow","size":null,"n":null,"trait":null}]},"bannerUsed":false,"history":[{"night":1,"kind":"fight","type":"horse","win":true,"before":10,"after":16,"gained":7,"passed":[{"type":"spear","n":12,"met":12,"trait":null},{"type":"bow","n":5,"met":5,"trait":null}]},{"night":2,"kind":"fight","type":"spear","win":true,"before":16,"after":22,"gained":11,"passed":[{"type":"horse","n":7,"met":7,"trait":null},{"type":"bow","n":0,"met":15,"trait":"rebel"}]},{"night":3,"kind":"fight","type":"horse","win":true,"before":22,"after":50,"gained":30,"passed":[{"type":"spear","n":11,"met":11,"trait":null},{"type":"bow","n":20,"met":20,"trait":null}]},{"night":4,"kind":"vanguard","win":true,"before":50,"after":69,"gained":28,"passed":[],"army":{"spear":15,"horse":35,"bow":0}}]},"acts":[[1,null],[2,null],[0,null],[2,null],[1,null],[0,"bow"]],"end":{"phase":"won","army":{"spear":262,"horse":185,"bow":81},"king":{"spear":0,"horse":0,"bow":0},"after":[95,131,175,230,360,528],"tip":"王城換了主人。下一輪血月，規則會變怪。","turning":null,"kingShare":[{"night":9,"type":"spear","n":109,"pct":27},{"night":8,"type":"spear","n":80,"pct":20},{"night":9,"type":"bow","n":53,"pct":13}]}}',
].map((x) => JSON.parse(x));

test('舊版存檔：血月 1～5 中途讀入後照舊規則打完，每個數字都和第一版一樣', () => {
  assert.deepEqual(OLD_SAVES.map((x) => x.moon), [1, 2, 3, 4, 5]);
  for (const { moon, run, acts, end } of OLD_SAVES) {
    const data = load(box(JSON.stringify({ v: 1, unlocked: 5, best: { [moon]: 9 }, wins: 3, runs: 8, raised: 55, muted: true, run })));
    assert.deepEqual(data.run, run);
    assert.deepEqual([data.unlocked, data.wins, data.runs, data.raised, data.muted], [5, 3, 8, 55, true]);
    assert.deepEqual([data.best, data.bestOld], [{}, { [moon]: 9 }]);
    let s = data.run;
    for (const a of acts) {
      assert.ok(!('offer' in s));
      const action = a === 'dig' ? { type: 'dig' } : { type: 'fight', index: a[0], ...(a[1] ? { banner: a[1] } : {}) };
      assert.ok(preview(s, action).ok);
      s = act(s, action).state;
      assert.deepEqual(load(box(JSON.stringify({ ...data, run: s }))).run, s);
    }
    const { tip, turning, kingShare } = summary(s);
    assert.deepEqual({ phase: s.phase, army: s.army, king: s.king, after: s.history.slice(4).map((h) => h.after), tip, turning, kingShare }, end);
  }
});

// 用改版前的 sim.js 產生：rules:2 的初月第 5 夜存檔、之後的打法、當時的結局（一贏一輸）
const FIRST_MOON_SAVES = [
  '{"moon":1,"run":{"v":1,"rules":2,"seed":"g2-184","rng":2998571996,"moon":1,"night":5,"phase":"choose","army":{"spear":32,"horse":14,"bow":57},"king":{"spear":17,"horse":20,"bow":9},"groups":[{"type":"spear","size":"big","n":41,"trait":null},{"type":"horse","size":"small","n":15,"trait":"loyal"},{"type":"bow","size":"mid","n":26,"trait":null}],"foe":null,"next":{"kind":"groups","groups":[{"type":"spear","size":"mid","n":36,"trait":null},{"type":"horse","size":"big","n":53,"trait":null},{"type":"bow","size":"small","n":22,"trait":"twin"}]},"bannerUsed":false,"history":[{"night":1,"kind":"fight","type":"bow","win":true,"before":10,"after":11,"gained":5,"passed":[{"type":"spear","n":12,"met":12,"trait":null},{"type":"horse","n":9,"met":9,"trait":null}]},{"night":2,"kind":"fight","type":"spear","win":true,"before":11,"after":29,"gained":21,"passed":[{"type":"horse","n":0,"met":15,"trait":"rebel"},{"type":"bow","n":11,"met":11,"trait":null}],"mult":3},{"night":3,"kind":"fight","type":"bow","win":true,"before":29,"after":79,"gained":54,"passed":[{"type":"spear","n":13,"met":13,"trait":null},{"type":"horse","n":21,"met":21,"trait":null}],"mult":6},{"night":4,"kind":"vanguard","win":true,"before":79,"after":103,"gained":31,"passed":[],"army":{"spear":22,"horse":0,"bow":57},"foe":{"spear":12,"horse":14,"bow":5},"king":77}],"relics":["coffin"],"offer":["crown","shovel","tricolor"],"picks":[{"night":2,"id":"coffin"}],"pool":["furnace","solo","spite","pact","coffin","crown","nail","oath","banners","shovel","tricolor","knife"],"digsLeft":0,"streak":null,"back":{"spear":0,"horse":0,"bow":0}},"acts":[{"relic":"tricolor"},[0],[2],[null],{"relic":"nail"},[1],[2],[null,"spear"]],"end":{"phase":"won","army":{"spear":144,"horse":161,"bow":145},"king":{"spear":0,"horse":0,"bow":0},"after":[121,250,313,349,397,450],"tip":"王城換了主人。下一輪血月，規則會變怪。","turning":null,"kingShare":[{"night":9,"type":"spear","n":74,"pct":21},{"night":9,"type":"horse","n":62,"pct":17},{"night":8,"type":"bow","n":60,"pct":17}]}}',
  '{"moon":1,"run":{"v":1,"rules":2,"seed":"g2-10","rng":2589091252,"moon":1,"night":5,"phase":"choose","army":{"spear":46,"horse":10,"bow":30},"king":{"spear":16,"horse":16,"bow":23},"groups":[{"type":"spear","size":"small","n":20,"trait":"loyal"},{"type":"horse","size":"big","n":35,"trait":null},{"type":"bow","size":"mid","n":24,"trait":null}],"foe":null,"next":{"kind":"groups","groups":[{"type":"spear","size":"small","n":21,"trait":"loyal"},{"type":"horse","size":"big","n":56,"trait":null},{"type":"bow","size":"mid","n":37,"trait":null}]},"bannerUsed":true,"history":[{"night":1,"kind":"fight","type":"horse","win":true,"before":10,"after":17,"gained":9,"passed":[{"type":"spear","n":6,"met":6,"trait":null},{"type":"bow","n":13,"met":13,"trait":null}]},{"night":2,"kind":"fight","type":"bow","win":true,"before":17,"after":32,"gained":16,"passed":[{"type":"spear","n":16,"met":16,"trait":null},{"type":"horse","n":12,"met":12,"trait":null}],"mult":2},{"night":3,"kind":"fight","type":"spear","win":true,"before":32,"after":62,"gained":32,"passed":[{"type":"horse","n":10,"met":10,"trait":null},{"type":"bow","n":23,"met":23,"trait":null}],"mult":2},{"night":4,"kind":"vanguard","win":true,"before":62,"after":86,"gained":36,"passed":[],"banner":"horse","army":{"spear":40,"horse":7,"bow":15},"foe":{"spear":10,"horse":10,"bow":16},"king":91}],"relics":["banners"],"offer":["oath","tricolor","spite"],"picks":[{"night":2,"id":"banners"}],"pool":["furnace","solo","spite","pact","coffin","crown","nail","oath","banners","shovel","tricolor","knife"],"digsLeft":0,"streak":null,"back":{"spear":0,"horse":0,"bow":0}},"acts":[{"relic":"tricolor"},[1],[0],[null],{"relic":"pact"},[0,"bow"],[1],[null]],"end":{"phase":"lost","army":{"spear":0,"horse":0,"bow":0},"king":{"spear":102,"horse":124,"bow":358},"after":[119,139,193,176,329,0],"tip":"決戰還差 1131 人。對你威脅最大的是弓兵，你剋他們，但人還是太多。","turning":{"night":6,"chose":{"type":"spear","n":21,"trait":"loyal"},"better":{"type":"bow","n":37,"trait":null},"index":2,"text":"第 6 夜改打 37 個弓兵，後面就還有贏的路。"},"kingShare":[{"night":8,"type":"bow","n":186,"pct":32},{"night":9,"type":"bow","n":122,"pct":21},{"night":8,"type":"horse","n":81,"pct":14}]}}',
].map((x) => JSON.parse(x));

test('rules:2 的初月中途存檔：讀入後照舊規則打完，結局、提示、轉折和改版前一樣；最佳記在另一欄', () => {
  assert.deepEqual(FIRST_MOON_SAVES.map((x) => x.end.phase), ['won', 'lost']);
  for (const { run, acts, end } of FIRST_MOON_SAVES) {
    // 改版前的存檔沒有 best2：初月最佳移過去，其他血月與舊制照舊
    const { best2, ...before } = defaults();
    const kept = { unlocked: 5, wins: 7, runs: 20, raised: 999, relicsOpen: 11, seen: { solo: 4 }, relicWins: { solo: 2 } };
    const data = load(box(JSON.stringify({ ...before, ...kept, best: { 1: 5000, 3: 40 }, bestOld: { 1: 60 }, run })));
    assert.deepEqual(data, { ...defaults(), ...kept, best: { 3: 40 }, best2: { 1: 5000 }, bestOld: { 1: 60 }, run });
    assert.deepEqual(load(box(JSON.stringify(data))), data, '再存再讀不會搬第二次');
    let s = data.run;
    assert.equal(moonOf(s).keep, 0);
    for (const a of acts) {
      const action = a === 'dig' ? { type: 'dig' } : a.relic ? { type: 'relic', id: a.relic } : { type: 'fight', ...(a[0] === null ? {} : { index: a[0] }), ...(a[1] ? { banner: a[1] } : {}) };
      assert.ok(preview(s, action).ok);
      s = act(s, action).state;
      assert.ok(!('held' in s) && s.groups.every((g) => !('kept' in g)));
      assert.deepEqual(load(box(JSON.stringify({ ...data, run: s }))).run, s);
    }
    const { tip, turning, kingShare } = summary(s);
    assert.deepEqual({ phase: s.phase, army: s.army, king: s.king, after: s.history.slice(4).map((h) => h.after), tip, turning, kingShare }, end);
    const big = { ...s, army: end.phase === 'won' ? army(6000, 0, 0) : s.army };
    const done = settleRun(data, big).data;
    assert.deepEqual([done.best, done.best2, done.bestOld], [{ 3: 40 }, { 1: end.phase === 'won' ? 6000 : 5000 }, { 1: 60 }]);
    assert.equal(done.wins, 7 + (end.phase === 'won'));
  }
  // 新規則的初月從零開始記，不和舊的比；第一版的存檔整份仍在 bestOld
  const fresh = { ...createRun({ seed: 1 }), phase: 'won', army: army(80, 0, 0) };
  const d = settleRun({ ...defaults(), best2: { 1: 5000 } }, fresh).data;
  assert.deepEqual([d.best, d.best2], [{ 1: 80 }, { 1: 5000 }]);
  assert.deepEqual(load(box(JSON.stringify(d))), d);
  const first = load(box('{"v":1,"unlocked":2,"runs":3,"best":{"1":70,"2":80}}'));
  assert.deepEqual([first.best, first.best2, first.bestOld], [{}, {}, { 1: 70, 2: 80 }]);
});

test('新欄位壞掉：不丟例外，只丟掉那一局', () => {
  const s = createRun({ seed: 1 });
  const good = act(s, pick(s, () => 0)).state;
  assert.ok(load(box(JSON.stringify({ ...defaults(), run: good }))).run);
  const bad = [
    { rules: 2 }, { rules: 4 }, { rules: null }, { held: undefined }, { held: [{ type: 'spear', n: 3 }] }, { groups: good.groups.map((g) => ({ ...g, kept: 0 })) }, { relics: null }, { relics: ['x'] }, { relics: ['toString'] }, { relics: ['solo', 'solo'] }, { offer: [] }, { offer: 'solo' },
    { offer: ['solo', null] }, { offer: undefined }, { picks: {} }, { picks: [{ night: 2, id: 'solo' }] }, { pool: 3 }, { digsLeft: -1 }, { digsLeft: 9 },
    { streak: 'x' }, { back: null }, { back: { spear: 1 } }, { groups: good.groups.map((g) => ({ ...g, back: -1 })) },
    { history: good.history.map((h) => ({ ...h, foe: 1 })) },
  ];
  for (const x of bad) {
    const d = load(box(JSON.stringify({ ...defaults(), wins: 4, run: { ...good, ...x } })));
    assert.equal(d.run, null, JSON.stringify(x));
    assert.equal(d.wins, 4);
  }
  const d = load(box(JSON.stringify({ ...defaults(), bestOld: 5, best: { 1: 3 }, relicsOpen: 'x', seen: [1], relicWins: { solo: -1, x: 2, crown: 3 } })));
  assert.deepEqual([d.best, d.bestOld, d.relicsOpen, d.seen, d.relicWins], [{ 1: 3 }, {}, RELIC_START, {}, { crown: 3 }]);
  assert.equal(load(box(JSON.stringify({ ...defaults(), relicsOpen: 99 }))).relicsOpen, 12);
  assert.equal(load(box(JSON.stringify({ ...defaults(), relicsOpen: 2 }))).relicsOpen, 8);
});

test('結算一局：遺物每局多一件到 12、第一局後開到血月 4、贏過 2～4 開 5、舊局記在舊制', () => {
  const end = (phase, moon, extra = {}) => ({ ...createRun({ seed: 1, moon }), phase, army: phase === 'won' ? army(50, 0, 0) : army(0, 0, 0), relics: ['solo', 'nail'], ...extra });
  const frozen = Object.freeze(defaults());
  const one = settleRun(frozen, end('lost', 1));
  assert.deepEqual([one.data.unlocked, one.data.relicsOpen, one.relic, one.moons], [4, 9, 'banners', [2, 3, 4]]);
  assert.deepEqual([one.data.wins, one.data.best, one.data.seen, one.data.relicWins], [0, {}, { solo: 1, nail: 1 }, {}]);
  assert.equal(settleRun(one.data, end('won', 1)).data.unlocked, 4);
  assert.deepEqual(settleRun(one.data, end('lost', 3)).moons, []);
  const two = settleRun(one.data, end('won', 3));
  assert.deepEqual([two.data.unlocked, two.moons, two.data.wins, two.data.best, two.data.relicWins], [5, [5], 1, { 3: 50 }, { solo: 1, nail: 1 }]);
  let d = two.data;
  for (let i = 0; i < 5; i++) d = settleRun(d, end('lost', 1)).data;
  assert.deepEqual([d.relicsOpen, d.unlocked, settleRun(d, end('lost', 1)).relic], [12, 5, null]);
  const { relics, rules, ...old } = end('won', 2);
  assert.deepEqual([settleRun(d, old).data.best, settleRun(d, old).data.bestOld], [{ 3: 50 }, { 2: 50 }]);
  assert.equal(settleRun(d, createRun({ seed: 1 })).data, d, '還沒打完不結算');
  // 第一版玩過的人直接開到血月 4；只開過第一局的還不算
  assert.equal(load(box('{"v":1,"unlocked":2,"runs":3}')).unlocked, 4);
  assert.equal(load(box('{"v":1,"unlocked":1,"runs":1}')).unlocked, 1);
});

/** 初月的局面：沒打的留在原地長大。 */
const keepState = (mine, groups, extra = {}) => {
  const s = createRun({ seed: 1 });
  return { ...s, night: 5, army: mine, king: army(10, 10, 10), groups: groups.map(([type, n, trait = null], i) => ({ type, size: ['small', 'mid', 'big'][i], n, trait })), ...extra };
};
const keep = MOONS[0].keep;

test('養肥：只有初月的新局會留；長大後不超過我方戰後兵力就留，多一個就投靠', () => {
  assert.deepEqual(MOONS.map((m) => m.keep > 0), [true, false, false, false, false]);
  assert.deepEqual([1, 2, 3, 4, 5].map(rulesFor), [3, 2, 2, 2, 2]);
  assert.equal(moonOf({ rules: 2, moon: 1 }).keep, 0);
  // 打 20 個騎（被槍剋）後剩 floor(√(100²−10²))＝99，加 20 收編＝119：85×1.4＝119 剛好留，86×1.4＝120 就跑
  for (const [n, stays] of [[85, true], [86, false]]) {
    const s = keepState(army(100, 0, 0), [['spear', 40], ['horse', 20], ['bow', n]], { night: 1 });
    const p = preview(s, { type: 'fight', index: 1 });
    assert.equal(p.after, 119);
    assert.deepEqual(p.passes, [{ n: 0, back: 0, stay: 56 }, null, stays ? { n: 0, back: 0, stay: 119 } : { n, back: 0, stay: 0 }]);
    assert.equal(p.kingGain, stays ? 0 : n, '以今晚的人數投靠');
    const { state, event } = act(s, { type: 'fight', index: 1 });
    assert.deepEqual(state.king, army(10, 10, stays ? 10 : 10 + n));
    assert.deepEqual(event.passed.map((x) => [x.type, x.n, x.stay ?? 0]), [['spear', 0, 56], ['bow', stays ? 0 : n, stays ? 119 : 0]]);
    assert.deepEqual(state.groups.map((g) => g.type), TYPES, '三群兵種仍不重複');
    assert.deepEqual([state.groups[0].n, state.groups[0].kept], [56, 1]);
    assert.equal(state.groups[1].kept, undefined);
    assert.equal(state.groups[1].n, s.next.groups[1].n, '被打掉的位置補上預告的新群');
    assert.equal(state.groups[2].kept, stays ? 1 : undefined);
    assert.equal(state.groups[2].n, stays ? 119 : s.next.groups[2].n);
  }
});

test('養肥：特性跟著留下；跑掉時死忠三倍、叛軍不投靠；小群養大了還是小群', () => {
  const s = keepState(army(100, 0, 0), [['spear', 60, 'loyal'], ['horse', 20], ['bow', 50, 'twin']], { relics: ['coffin'] });
  const { state } = act(s, { type: 'fight', index: 1 });
  assert.deepEqual(state.groups.filter((g) => g.kept).map((g) => [g.type, g.n, g.trait]), [['spear', 84, 'loyal'], ['bow', 70, 'twin']]);
  assert.deepEqual([state.groups[0].size, state.groups[2].size], ['small', 'big'], '沿用剛來時的大小');
  assert.equal(preview({ ...state, army: army(900, 0, 0) }, { type: 'fight', index: 0 }).gained, 84 * RELICS.coffin.gain);
  const far = keepState(army(100, 0, 0), [['spear', 200, 'loyal'], ['horse', 20], ['bow', 300, 'rebel']]);
  const r = act(far, { type: 'fight', index: 1 });
  assert.deepEqual(r.event.passed.map((x) => x.n), [600, 0]);
  assert.ok(r.state.groups.every((g) => !g.kept));
});

test('養肥：先鋒夜留著的群不動，之後照預告回來；決戰前夜全部投靠；挖墳照同樣規則', () => {
  const eve = keepState(army(100, 0, 0), [['spear', 40], ['horse', 20], ['bow', 30]], { night: 6 });
  const v = act(eve, { type: 'fight', index: 1 }).state;
  assert.equal(v.phase, 'vanguard');
  assert.deepEqual([v.groups, v.held.map((g) => [g.type, g.n, g.kept])], [[], [['spear', 56, 1], ['bow', 42, 1]]]);
  assert.deepEqual(load(box(JSON.stringify({ ...defaults(), run: v }))).run, v);
  const after = act({ ...v, army: army(5000, 0, 0) }, { type: 'fight' }).state;
  assert.deepEqual(after.groups, v.next.groups);
  assert.deepEqual([after.groups[0].n, after.groups[2].n, after.held], [56, 42, []]);
  const last = act({ ...eve, night: 9 }, { type: 'fight', index: 1 });
  assert.deepEqual([last.state.king, last.state.held, last.state.foe], [army(50, 10, 40), [], army(50, 10, 40)]);
  // 三群都打不過：挖墳後有 110 人，72×1.4＝101 留、90×1.4＝126 跑
  const stuck = keepState(army(100, 0, 0), [['spear', 101], ['horse', 220], ['bow', 72]]);
  const d = act(stuck, { type: 'dig' });
  assert.deepEqual(d.event.passed.map((x) => [x.n, x.stay ?? 0]), [[101, 0], [220, 0], [0, 101]]);
  const cut = act({ ...stuck, night: 6 }, { type: 'dig' }).state;
  assert.deepEqual(cut.held.map((g) => g.n), [101]);
});

test('養肥：同一群可以連養，放著的群記得養了幾夜，被打時收編長大後的人數', () => {
  let s = keepState(army(1000, 0, 0), [['spear', 10], ['horse', 10], ['bow', 10, 'twin']]);
  s = act(s, { type: 'fight', index: 0 }).state;
  s = { ...s, night: 5 };
  s = act(s, { type: 'fight', index: 0 }).state;
  const twice = Math.round(Math.round(10 * keep) * keep);
  assert.deepEqual([s.groups[2].n, s.groups[2].kept], [twice, 2]);
  assert.equal(preview(s, { type: 'fight', index: 2 }).gained, twice * RULES.twinGain);
});

test('養肥的遺物：同袍誓讓沒打的都留下並長成 2 倍，小刀留住最大的；決戰前夜照舊；王冠只管跑掉的', () => {
  const groups = [['spear', 20], ['horse', 200], ['bow', 400]];
  const at = (relics, extra) => keepState(army(100, 0, 0), groups, { relics, ...extra });
  const go = (s) => preview(s, { type: 'fight', index: 0 });
  assert.deepEqual(go(at([])).passes.slice(1), [{ n: 200, back: 0, stay: 0 }, { n: 400, back: 0, stay: 0 }]);
  const o = go(at(['oath']));
  assert.deepEqual(o.passes.slice(1).map((x) => [x.n, x.stay]), [[0, 200 * RELICS.oath.keep], [0, 400 * RELICS.oath.keep]]);
  assert.deepEqual(texts(o, 'king'), ['oath']);
  const k = go(at(['knife']));
  assert.deepEqual(k.passes.slice(1).map((x) => [x.n, x.stay]), [[200, 0], [0, Math.round(400 * keep)]]);
  assert.deepEqual(texts(k, 'king'), ['knife']);
  // 比實際人數：小群養得比別人多，就不再是最小的
  const swap = keepState(army(100, 0, 0), [['spear', 60], ['horse', 20], ['bow', 400]], { relics: ['knife'] });
  assert.deepEqual([0, 1].map((index) => preview(swap, { type: 'fight', index }).passes[2].n), [400, 0]);
  assert.deepEqual(go(at(['oath', 'knife'], { night: 9 })).passes.slice(1).map((x) => x.n), [100, 0]);
  assert.deepEqual(go(at(['crown', 'knife'])).passes.slice(1).map((x) => x.n), [200 * RELICS.crown.king, 0]);
  const s = createRun({ seed: 1 });
  assert.ok(relicDesc('oath', s).includes(`${RELICS.oath.keep} 倍`) && relicDesc('knife', s) !== RELICS.knife.desc);
  assert.equal(relicDesc('oath', createRun({ seed: 1, moon: 2 })), RELICS.oath.desc);
  assert.equal(relicDesc('crown', s), RELICS.crown.desc);
});

test('說明不和實際矛盾：歸月的先鋒前夜、初月第 9 夜的同袍誓、第 8 夜的王冠', () => {
  assert.match(MOONS[1].desc, /明晚是先鋒或決戰時，照樣投靠國王/);
  const s = keepState(army(100, 0, 0), [['spear', 20], ['horse', 200], ['bow', 400]]);
  for (const x of [RELICS.oath.desc, relicDesc('oath', s), relicDesc('oath', { ...s, night: 9 })]) assert.match(x, /打跟主力同兵種的群/);
  assert.match(relicDesc('oath', s), /第 9 夜除外/);
  assert.match(relicDesc('oath', { ...s, night: 9 }), /今晚跑去國王的少一半/);
  assert.equal(relicDesc('crown', { ...s, night: 6 }), RELICS.crown.desc);
  for (const night of [8, 9]) assert.match(relicDesc('crown', { ...s, night }), new RegExp(`×${RELICS.crown.gain}，但第 9 夜沒打的一定投靠國王，而且 ×${RELICS.crown.king}`));
  assert.equal(relicDesc('crown', { ...createRun({ seed: 1, moon: 4 }), night: 8 }), RELICS.crown.desc);
});

test('養肥長跑：每群不是留就是跑；留的隔夜人數就是寫的數字；存檔每一步都讀得回來', () => {
  let stayed = 0, ran = 0;
  for (let i = 1; i <= 300; i++) {
    let s = createRun({ seed: `keep-${i}`, pool: RELIC_ORDER });
    const rnd = lcg(i);
    while (!over(s)) {
      assert.deepEqual(load(box(JSON.stringify({ ...defaults(), run: s }))).run, s);
      const a = pick(s, rnd), { passes } = preview(s, a), { state } = act(s, a);
      const fed = s.phase === 'choose' && !s.offer;
      const tomorrow = state.phase === 'choose' ? state.groups : state.held;
      for (const [j, x] of (fed ? passes : []).entries()) {
        if (!x) continue;
        assert.ok(!(x.n && x.stay) && x.back === 0);
        const g = tomorrow.find((y) => y.type === s.groups[j].type);
        if (x.stay) { stayed++; assert.deepEqual([g.n, g.kept, g.trait], [x.stay, (s.groups[j].kept ?? 0) + 1, s.groups[j].trait]); } else { ran++; assert.ok(!g?.kept); }
      }
      s = state;
    }
    assert.deepEqual(s.held, []);
  }
  assert.ok(stayed > 100 && ran > 100, `${stayed}/${ran}`);
});
