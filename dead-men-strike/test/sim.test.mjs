import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  COLS, ROWS, TYPES, TYPE_INFO, RULES, BONES, BONE_INFO, COMBOS, createRun as newRun, rulesOf, swings, reach, targets, chain, act, summary, canTurn,
} from '../src/sim.js';
import { KEY, fresh, load, replay, save } from '../src/save.js';

const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
// 前半是原版規則（rules:1）；骨頭與號令王的測試用 create（rules:2）；護駕（rules:3，預設）在最後，用 newRun
const create = (o) => newRun({ rules: 2, ...o });
const createRun = (o) => create({ rules: 1, ...o });
// 手排盤面：[編號, 兵種, 面向, 列, 欄, 自己人?]
const board = (list, extra = {}) => ({
  ...createRun({ seed: 1 }), turn: 3, preview: [], hint: null, king: null,
  units: list.map(([id, type, dir, row, col, mine = false]) => ({ id, type, dir, row, col, mine })), ...extra,
});
const cells = (list) => list.map((p) => `${p.row},${p.col}`).sort();
const unitOf = (s, id) => s.units.find((u) => u.id === id);
function freeze(o) {
  if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
  return o;
}
// 不管勝負、由外面的小亂數決定行動，跑到結束
function playOut(seed, choose, each = () => {}) {
  let s = createRun({ seed });
  while (s.phase === 'play') {
    const a = choose(s);
    const r = act(s, a);
    assert.ok(r.event, JSON.stringify(a));
    each(s, a, r);
    s = r.state;
  }
  return s;
}
const foes = (s) => s.units.filter((u) => !u.mine);
const longest = (s) => foes(s).reduce((m, u) => (chain(s, u.id).count > chain(s, m.id).count ? u : m));
const firstKill = (s) => ({ type: 'kill', id: foes(s)[0].id });
const bestKill = (s) => ({ type: 'kill', id: longest(s).id });

test('兵種表與棋盤大小', () => {
  assert.deepEqual([COLS, ROWS, TYPES], [5, 6, ['spear', 'bow', 'blade']]);
  for (const t of TYPES) assert.ok(TYPE_INFO[t].name && TYPE_INFO[t].desc);
});

test('槍：前方連續兩格並貫穿，不出棋盤', () => {
  const s = board([[1, 'spear', RIGHT, 2, 1], [2, 'blade', UP, 2, 2], [3, 'blade', UP, 2, 3], [4, 'blade', UP, 2, 4]]);
  assert.deepEqual(cells(reach(s, unitOf(s, 1))), ['2,2', '2,3']);
  assert.deepEqual(targets(s, unitOf(s, 1)), [2, 3]);
  assert.deepEqual(cells(reach(s, { type: 'spear', dir: UP, row: 1, col: 0 })), ['0,0']);
  assert.deepEqual(reach(s, { type: 'spear', dir: DOWN, row: 5, col: 0 }), []);
});

test('弓：直線上第一個活人，不限距離；沒人則整條', () => {
  const s = board([[1, 'bow', DOWN, 0, 0], [2, 'blade', UP, 3, 0], [3, 'blade', UP, 5, 0], [4, 'bow', LEFT, 5, 4]]);
  assert.deepEqual(cells(reach(s, unitOf(s, 1))), ['1,0', '2,0', '3,0']);
  assert.deepEqual(targets(s, unitOf(s, 1)), [2]);
  assert.deepEqual(targets(s, unitOf(s, 4)), [3]);
  assert.deepEqual(cells(reach(s, { type: 'bow', dir: DOWN, row: 2, col: 2 })), ['3,2', '4,2', '5,2']);
});

test('刀：四個面向都只砍左右手邊各一格', () => {
  const s = board([]);
  for (const dir of [UP, DOWN]) assert.deepEqual(cells(reach(s, { type: 'blade', dir, row: 2, col: 2 })), ['2,1', '2,3']);
  for (const dir of [LEFT, RIGHT]) assert.deepEqual(cells(reach(s, { type: 'blade', dir, row: 2, col: 2 })), ['1,2', '3,2']);
  assert.deepEqual(cells(reach(s, { type: 'blade', dir: UP, row: 2, col: 0 })), ['2,1']);
});

test('同波同時結算：兩人打同一人只算一次，編號依下、左排在後面', () => {
  // 1 的刀砍到 2、3；兩人都射向 4
  const s = board([
    [1, 'blade', UP, 2, 2], [2, 'bow', DOWN, 2, 1], [3, 'spear', DOWN, 2, 3],
    [4, 'spear', UP, 4, 1], [5, 'bow', LEFT, 4, 3],
  ]);
  const c = chain(s, 1);
  assert.deepEqual(c.waves.map((w) => w.map((x) => x.id)), [[1], [3, 2], [5, 4]]);
  assert.deepEqual(c.waves.flat().map((x) => x.order), [1, 2, 3, 4, 5]);
  assert.equal(c.count, 5);
  const both = board([[1, 'blade', UP, 2, 2], [2, 'spear', DOWN, 2, 1], [3, 'spear', DOWN, 2, 3], [4, 'blade', LEFT, 3, 1]]);
  both.units.push({ id: 5, type: 'bow', dir: RIGHT, row: 1, col: 1, mine: false });
  both.units[1].dir = RIGHT; // 2 掃 (2,2)(2,3)：3 已在同一波倒下，不重算
  assert.equal(chain(both, 1).count, 3);
  const twice = board([[1, 'blade', UP, 2, 2], [2, 'spear', DOWN, 2, 1], [3, 'bow', DOWN, 2, 3],
    [4, 'spear', RIGHT, 4, 1], [5, 'spear', LEFT, 4, 3]]);
  // 2 打到 4、3 打到 5；4 與 5 互指，兩人都已倒下
  assert.equal(chain(twice, 1).count, 5);
  const shared = board([[1, 'blade', UP, 2, 2], [2, 'spear', RIGHT, 2, 1], [3, 'spear', LEFT, 2, 3]]);
  assert.equal(chain(shared, 1).count, 3);
  const meet = board([[1, 'blade', LEFT, 2, 2], [2, 'spear', RIGHT, 1, 2], [3, 'bow', UP, 3, 2], [4, 'bow', UP, 1, 4]]);
  assert.deepEqual(chain(meet, 1).waves.map((w) => w.length), [1, 2, 1]);
});

test('同一波兩人打到同一個人，只站起來一次', () => {
  const s = board([[1, 'blade', UP, 2, 2], [2, 'spear', DOWN, 2, 1], [3, 'spear', DOWN, 2, 3],
    [4, 'bow', RIGHT, 3, 1], [5, 'bow', LEFT, 3, 3], [6, 'blade', UP, 3, 2]]);
  const c = chain(s, 1);
  assert.deepEqual(c.waves.map((w) => w.map((x) => x.id)), [[1], [3, 2], [5, 4], [6]]);
  assert.deepEqual(c.waves[2].map((x) => x.hits), [[6], [6]]);
  assert.equal(c.count, 6);
});

test('弓不被死人擋：前面的人倒下後射得到後面', () => {
  const s = board([[1, 'spear', RIGHT, 0, 0], [2, 'bow', RIGHT, 0, 1], [3, 'blade', LEFT, 0, 2], [4, 'blade', UP, 0, 4]]);
  // 槍同時刺倒 2、3；2 的箭穿過已倒下的 3 射中 4
  assert.deepEqual(targets(s, unitOf(s, 2)), [3]);
  const c = chain(s, 1);
  assert.deepEqual(c.waves[1].find((x) => x.id === 2).hits, [4]);
  assert.equal(c.count, 4);
});

test('己方亡靈：不能點殺也不能轉、弓先打到他、被打到會接鏈並計數', () => {
  const s = board([[1, 'bow', RIGHT, 2, 0], [9000, 'spear', DOWN, 2, 2, true], [3, 'blade', UP, 2, 4], [4, 'bow', UP, 4, 2]]);
  assert.equal(act(s, { type: 'kill', id: 9000 }).event, null);
  assert.equal(act(s, { type: 'turn', id: 9000 }).event, null);
  assert.deepEqual(targets(s, unitOf(s, 1)), [9000]);
  const { state, event } = act(s, { type: 'kill', id: 1 });
  assert.equal(event.count, 3);
  assert.equal(state.kills, 2, '自己人不算擊殺');
  assert.deepEqual(foes(state).map((u) => u.id), [3]);
});

const CHAIN5 = [[1, 'spear', RIGHT, 1, 0], [2, 'bow', DOWN, 1, 1], [3, 'spear', RIGHT, 3, 1], [4, 'bow', UP, 3, 2], [5, 'blade', UP, 3, 3]];
test('留魂：滿門檻才拿、取最後一波最下再最左、滿手不拿', () => {
  const run = (list, extra) => act(board(list, extra), { type: 'kill', id: 1 });
  const line = (n) => Array.from({ length: n }, (_, i) => [i + 1, 'bow', RIGHT, 0, i]);
  const keep = RULES.keepAt;
  try {
    RULES.keepAt = 5;
    assert.deepEqual(run(line(5)).event.kept, [{ id: 5, type: 'bow' }]);
    assert.equal(run(line(4)).event.kept.length, 0);
    const tie = run(CHAIN5); // 最後一波是 4 與 5，同列取左邊的 4
    assert.equal(tie.event.count, 5);
    assert.deepEqual(tie.event.kept, [{ id: 4, type: 'bow' }]);
    assert.deepEqual(tie.state.hand, [{ type: 'bow' }]);
    const full = Array.from({ length: RULES.handMax }, () => ({ type: 'blade' }));
    const r = run(line(5), { hand: full });
    assert.deepEqual(r.event.kept, []);
    assert.deepEqual(r.state.hand, full);
  } finally { RULES.keepAt = keep; }
});

test('放亡靈：免費、只能放空格、用掉手牌', () => {
  const s = board([[1, 'bow', UP, 2, 0]], { hand: [{ type: 'spear' }, { type: 'blade' }], king: { row: 0, col: 2, hp: 8, max: 8 } });
  const { state, event } = act(s, { type: 'place', hand: 1, row: 5, col: 4, dir: LEFT });
  assert.equal(event.kind, 'place');
  assert.equal(state.turn, s.turn);
  assert.deepEqual(state.hand, [{ type: 'spear' }]);
  const u = state.units.at(-1);
  assert.deepEqual([u.type, u.dir, u.row, u.col, u.mine], ['blade', LEFT, 5, 4, true]);
  for (const bad of [{ row: 2, col: 0 }, { row: 0, col: 2 }, { row: 6, col: 0 }, { row: 1.5, col: 0 }, { row: 3, col: 3, dir: 4 }, { row: 3, col: 3, hand: 2 }]) {
    const r = act(s, { type: 'place', hand: 0, dir: UP, ...bad });
    assert.equal(r.event, null);
    assert.equal(r.state, s);
  }
  const two = act(state, { type: 'place', hand: 0, row: 4, col: 4, dir: UP }).state;
  assert.equal(new Set(two.units.map((x) => x.id)).size, two.units.length, '編號不重複');
});

test('轉：順時針 90 度，之後全體前進、預告進場', () => {
  const s = board([[1, 'bow', LEFT, 2, 0], [2, 'bow', UP, 0, 3]], { preview: [{ id: 77, type: 'spear', dir: DOWN, col: 3 }] });
  const { state, event } = act(s, { type: 'turn', id: 1 });
  assert.equal(unitOf(state, 1).dir, UP);
  assert.deepEqual([unitOf(state, 1).row, unitOf(state, 2).row], [3, 1]);
  assert.deepEqual(unitOf(state, 77), { id: 77, type: 'spear', dir: DOWN, row: 0, col: 3, mine: false });
  assert.deepEqual([event.advanced, event.entered, event.leaked], [[1, 2], [77], []]);
  assert.equal(state.turn, s.turn + 1);
  assert.ok(state.preview.length > 0);
});

test('走出底線每人扣 1 命，自己人不扣；歸零就輸', () => {
  const list = [[1, 'bow', UP, 5, 0], [2, 'bow', UP, 5, 1], [9000, 'bow', UP, 5, 2, true], [4, 'bow', UP, 0, 4]];
  const a = act(board(list, { lives: 3 }), { type: 'turn', id: 4 });
  assert.deepEqual(a.event.leaked, [1, 2]);
  assert.deepEqual([a.event.livesBefore, a.event.livesAfter, a.state.lives, a.state.phase], [3, 1, 1, 'play']);
  assert.equal(unitOf(a.state, 9000), undefined);
  const b = act(board(list, { lives: 2 }), { type: 'turn', id: 4 });
  assert.deepEqual([b.state.lives, b.state.phase], [0, 'lost']);
  assert.equal(act(b.state, { type: 'turn', id: 4 }).event, null, '結束後不能再動');
});

const KING_LINE = [[1, 'bow', RIGHT, 3, 0], [2, 'bow', RIGHT, 3, 1], [3, 'bow', UP, 3, 2], [4, 'bow', UP, 3, 4]];
test('國王在場：每具扣 1 血，砍到他整串再多扣，扣的血保留、歸零就贏', () => {
  const at = (hp, col = 2) => act(board(KING_LINE, { king: { row: 1, col, hp, max: 99 } }), { type: 'kill', id: 1 });
  const full = 3 + RULES.kingBonus;
  const hit = at(full + 1);
  assert.deepEqual(hit.event.waves.flat().map((x) => x.king), [null, null, { hit: true }]);
  assert.deepEqual([hit.event.kingHit, hit.event.kingDmg, hit.event.kingDead, hit.state.phase], [true, full, false, 'play']);
  assert.deepEqual(hit.state.king, { row: 2, col: 2, hp: 1, max: 99 });
  assert.equal(hit.state.kingHp, 1, '兩處血量一致');
  assert.equal(act(hit.state, { type: 'turn', id: 4 }).state.king.hp, 1, '轉人不扣血');
  const miss = at(9, 0);
  assert.deepEqual([miss.event.kingHit, miss.event.kingDmg, miss.state.king.hp], [false, 3, 6]);
  for (const [hp, col] of [[full, 2], [2, 2], [3, 0]]) {
    const yes = at(hp, col);
    assert.deepEqual([yes.event.kingDead, yes.event.kingDmg, yes.state.phase, yes.state.king, yes.state.kingHp], [true, hp, 'won', null, 0]);
  }
});

test('國王進場前就先扣血，最少留 1 血；進場時帶著剩下的血', () => {
  const s = createRun({ seed: 1 });
  assert.deepEqual([s.kingHp, s.kingMax, s.king], [RULES.kingHp, RULES.kingHp, null]);
  const { state, event } = act(s, { type: 'kill', id: s.hint });
  assert.deepEqual([event.kingDmg, event.kingHit, state.kingHp], [event.count, false, RULES.kingHp - event.count]);
  const low = act({ ...s, kingHp: 3 }, { type: 'kill', id: s.hint });
  assert.deepEqual([low.event.kingDmg, low.event.kingDead, low.state.kingHp, low.state.phase], [2, false, 1, 'play']);
  const enter = act({ ...s, turn: RULES.kingTurn - 1, kingHp: 20 }, { type: 'turn', id: s.hint });
  assert.deepEqual([enter.state.king.hp, enter.state.king.max], [20, RULES.kingHp]);
});

test('一串裡多人砍到國王只加扣一次', () => {
  const list = [[1, 'blade', UP, 2, 2], [2, 'spear', DOWN, 2, 1], [3, 'spear', DOWN, 2, 3], [4, 'bow', RIGHT, 4, 1], [5, 'bow', LEFT, 4, 3]];
  const c = chain(board(list, { king: { row: 4, col: 2, hp: 50, max: 50 } }), 1);
  assert.deepEqual(c.waves[2].map((x) => x.king), [{ hit: true }, { hit: true }]);
  assert.equal(c.kingDmg, 5 + RULES.kingBonus);
});

test('槍穿過國王，後面的人也倒下', () => {
  const s = board([[1, 'spear', UP, 4, 2], [2, 'bow', UP, 2, 2]], { king: { row: 3, col: 2, hp: 9, max: 9 } });
  const c = chain(s, 1);
  const { swings: made, ...entry } = c.waves[0][0];
  assert.deepEqual(entry, { id: 1, hits: [2], king: { hit: true }, order: 1 });
  assert.deepEqual(made, swings(s, unitOf(s, 1)));
  assert.equal(c.count, 2);
});

test('國王擋弓箭、不能點殺也不能轉', () => {
  const s = board([[1, 'bow', UP, 4, 2], [2, 'bow', UP, 0, 2]], { king: { row: 2, col: 2, hp: 9, max: 9 } });
  assert.deepEqual(targets(s, unitOf(s, 1)), ['king']);
  assert.deepEqual(cells(reach(s, unitOf(s, 1))), ['2,2', '3,2']);
  assert.equal(chain(s, 1).count, 1);
  for (const type of ['kill', 'turn']) assert.equal(act(s, { type, id: 'king' }).event, null);
});

test('國王準時從列 0 中欄進場、每回合前進，走出底線就輸', () => {
  for (let seed = 1; seed <= 20; seed++) {
    let s = { ...createRun({ seed }), lives: 999 };
    while (s.phase === 'play') {
      const r = act(s, { type: 'turn', id: foes(s).at(-1).id });
      assert.equal(r.event.kingEntered, r.state.turn === RULES.kingTurn && r.state.phase === 'play');
      if (r.event.kingEntered) {
        assert.deepEqual(r.state.king, { row: 0, col: RULES.kingCol, hp: s.kingHp, max: RULES.kingHp });
        assert.ok(!r.state.units.some((u) => u.row === 0 && u.col === RULES.kingCol));
      } else if (r.state.king) assert.equal(r.state.king.row, s.king.row + 1);
      s = r.state;
    }
    assert.equal(s.phase, 'lost');
    assert.equal(s.turn, RULES.kingTurn + ROWS - 1);
    assert.ok(s.lives > 0);
  }
});

test('不合法的行動回原狀態與 null', () => {
  const s = createRun({ seed: 3 });
  for (const a of [null, {}, { type: 'kill' }, { type: 'kill', id: -5 }, { type: 'turn', id: 'x' }, { type: 'boom', id: s.units[0].id }, { type: 'place', hand: 0, row: 5, col: 0, dir: 0 }]) {
    const r = act(s, a);
    assert.equal(r.event, null);
    assert.equal(r.state, s);
  }
});

test('不改動輸入，同樣輸入得到同樣結果', () => {
  let s = createRun({ seed: 11 });
  let placed = 0;
  while (s.phase === 'play') {
    freeze(s);
    const copy = JSON.stringify(s);
    const free = [];
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) if (!s.units.some((u) => u.row === row && u.col === col) && !(s.king?.row === row && s.king.col === col)) free.push({ row, col });
    const a = s.hand.length ? { type: 'place', hand: 0, ...free[0], dir: 1 } : bestKill(s);
    if (a.type === 'place') placed++;
    foes(s).forEach((u) => { reach(s, u); targets(s, u); });
    const r = act(s, a);
    assert.equal(JSON.stringify(s), copy);
    assert.deepEqual(act(s, a), r);
    s = r.state;
  }
  assert.ok(placed > 0, '這個種子要走到放亡靈');
});

test('同種子來敵固定，與玩家行動無關', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const seen = (choose) => {
      const rows = {};
      playOut(seed, choose, (_, __, r) => { rows[r.state.turn] = r.state.preview; });
      return rows;
    };
    const a = seen(firstKill);
    const b = seen(bestKill);
    const c = seen((s) => ({ type: 'turn', id: foes(s).at(-1).id }));
    // 最後一回合沒有新預告，不比
    const shared = Math.min(...[a, b, c].map((x) => Math.max(...Object.keys(x).map(Number)))) - 1;
    assert.ok(shared >= 2);
    for (let t = 2; t <= shared; t++) {
      assert.deepEqual(a[t], b[t]);
      assert.deepEqual(a[t], c[t]);
    }
  }
  assert.notDeepEqual(createRun({ seed: 1 }).units, createRun({ seed: 2 }).units);
});

test('開局：每個種子都有一下能連 6 具以上，hint 就是最長那下，第 2 回合起沒有 hint', () => {
  for (let seed = 0; seed < 500; seed++) {
    const s = createRun({ seed });
    const top = Math.max(...s.units.map((u) => chain(s, u.id).count));
    assert.ok(top >= 6, `種子 ${seed} 只有 ${top}`);
    assert.equal(chain(s, s.hint).count, top);
    assert.equal(new Set([...s.units, ...s.preview].map((u) => u.id)).size, s.units.length + s.preview.length);
    assert.equal(act(s, { type: 'turn', id: s.units[0].id }).state.hint, null);
  }
});

test('狀態 JSON 來回後照樣能玩，結果相同', () => {
  for (let seed = 1; seed <= 10; seed++) {
    playOut(seed, bestKill, (s, a, r) => {
      const back = JSON.parse(JSON.stringify(s));
      assert.deepEqual(back, s);
      assert.deepEqual(act(back, a), r);
    });
  }
});

test('結算 miss 可用重播驗算，且是最近一次；勝局與進行中沒有 miss', () => {
  let misses = 0, clean = 0;
  const kinds = [0, 0, 0, 0];
  const { kingHp } = RULES;
  // 血少的國王才常出現「錯過砍死」，兩種血量都驗
  try { for (const hp of [kingHp, 25]) {
  RULES.kingHp = hp;
  for (let seed = 1; seed <= 200; seed++) {
    const end = playOut(seed, (s) => (seed % 3 === 0 ? bestKill(s) : seed % 3 === 1 ? firstKill(s) : { type: 'turn', id: foes(s)[0].id }));
    const sum = summary(end);
    assert.deepEqual([sum.result, sum.best, sum.kills, sum.turns], [end.phase, end.best, end.kills, end.turn]);
    assert.ok(sum.tip);
    if (end.phase !== 'lost') { assert.equal(sum.miss, null); continue; }
    let s = createRun({ seed });
    let want = null;
    for (const a of end.history) {
      const leaks = act(s, a).event.leaked.length;
      const all = foes(s).map((u) => ({ id: u.id, type: u.type, ...chain(s, u.id), after: act(s, { type: 'kill', id: u.id }) }))
        .filter((c) => c.kingDead || (c.after.state.phase !== 'lost' && c.after.event.leaked.length <= leaks));
      const did = a.type === 'kill' ? chain(s, a.id) : { count: Infinity, kingDmg: Infinity };
      const grade = (c) => (c.kingDead ? 3 : s.king && c.kingDmg >= did.kingDmg + 4 ? 2 : c.count >= did.count + 4 ? 1 : 0);
      const top = Math.max(0, ...all.map(grade));
      if (top) want = { turn: s.turn, top, did, ok: all.filter((c) => grade(c) === top) };
      s = act(s, a).state;
    }
    assert.deepEqual(s, end, '歷史可完整重播');
    // 沒有可惜的那一刀時，也要有一句用得上的話
    assert.equal(!!sum.note, !sum.miss);
    if (sum.note && end.hand.length) assert.ok(sum.note.includes(`${end.hand.length} 具亡靈沒放`));
    if (!want) { clean++; assert.equal(sum.miss, null); continue; }
    misses++;
    assert.doesNotMatch(sum.miss.text, /列|欄/);
    assert.ok(sum.miss.text.includes(TYPE_INFO[want.ok.find((c) => c.id === sum.miss.id).type]?.name ?? ''));
    assert.equal(sum.miss.turn, want.turn);
    const hit = want.ok.find((c) => c.id === sum.miss.id);
    assert.ok(hit);
    assert.equal(sum.miss.count, hit.count);
    assert.match(sum.miss.text, new RegExp(`第 ${want.turn} 回合.*連 ${hit.count} 具`));
    kinds[want.top]++;
    if (want.top === 3) assert.match(sum.miss.text, /國王當場倒下/);
    if (want.top === 2) {
      assert.match(sum.miss.text, new RegExp(`國王多掉 ${hit.kingDmg - want.did.kingDmg} 血`));
      assert.equal(hit.kingDmg, Math.max(...want.ok.map((c) => c.kingDmg)));
    }
  }
  } } finally { RULES.kingHp = kingHp; }
  assert.ok(misses > 5 && clean > 5, `miss ${misses}／無 ${clean}`);
  assert.ok(kinds[1] && kinds[2] && kinds[3], `三種可惜都要驗到：${kinds}`);
  assert.equal(summary(createRun({ seed: 5 })).miss, null);
});

test('結算 tip 的國王剩血與重播一致', () => {
  let walked = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let met = false, hits = 0;
    const end = playOut(seed, bestKill, (s, a, r) => {
      met ||= !!r.state.king;
      if (r.event.kingHit) hits++;
      assert.equal(r.state.kingHp, s.kingHp - (r.event.kingDmg || 0));
      if (r.state.king) assert.equal(r.state.king.hp, r.state.kingHp);
    });
    const { tip } = summary(end);
    if (end.phase === 'won') {
      const before = { ...end, history: end.history.slice(0, -1) };
      let s = createRun({ seed: end.seed });
      for (const a of before.history) s = act(s, a).state;
      const { kingHit } = act(s, end.history.at(-1)).event;
      assert.match(tip, kingHit ? /當場砍倒國王/ : /把國王的血燒乾/);
    }
    else if (end.lives > 0) {
      walked++;
      assert.match(tip, new RegExp(`帶著 ${end.kingHp} 血走掉了，${hits ? `你有 ${hits} 串` : '沒有一串'}`));
    } else assert.match(tip, met ? new RegExp(`還剩 ${end.kingHp} 血`) : /沒等到國王/);
  }
  assert.ok(walked > 0);
});

/* ==================== rules:2 撿骨頭 ==================== */
// 只看第一下的小盤面：第二個參數是骨頭
const boned = (list, bones, extra = {}) => ({ ...board(list, extra), rules: 2, bones });
const KIND = (list) => list.map((w) => [w.kind, w.dir, w.cells.map((c) => `${c.row},${c.col}`).join(' ')]);
const swing = (bones, type, dir, row, col, others = [], mine = false) => {
  const s = boned([[1, type, dir, row, col, mine], ...others], bones);
  return KIND(swings(s, unitOf(s, 1)));
};
const boneRun = (seed, choose = (s) => s.offer[0], pick = bestKill) => {
  const seen = [];
  let s = create({ seed });
  while (s.phase === 'play') {
    const a = s.offer ? { type: 'bone', id: choose(s) } : pick(s);
    const r = act(s, a);
    assert.ok(r.event, JSON.stringify(a));
    seen.push({ s, a, r });
    s = r.state;
  }
  return { end: s, seen };
};

test('rules:1 固定預期值：開局、一路殺最長的走法與結果和改版前相同', () => {
  // 期望值由改版前的 sim.js 產生
  const WANT = [
    [1, [13, 40, 12, 91], [6, 5, 3, 3], 'lost', 4, 39, 0, 17, 552741874],
    [2, [44, 32, 91, 102, 81, 122, 112, 130, 131, 154, 133, 171], [10, 4, 5, 3, 2, 5, 2, 3, 2, 3, 2, 2], 'lost', 12, 13, 0, 43, 3200390649],
    [3, [14, 83, 10, 91], [8, 3, 2, 3], 'lost', 4, 40, 0, 16, 1696107122],
    [7, [14, 10, 92, 93, 112], [8, 6, 2, 3, 2], 'lost', 5, 35, 0, 21, 2136119205],
    [42, [41, 82, 80, 91, 94, 120, 114, 140, 131], [13, 2, 2, 3, 2, 4, 3, 2, 2], 'lost', 9, 20, 0, 33, 1936719349],
    [1234, [22, 24, 93], [6, 4, 3], 'lost', 3, 43, 0, 13, 2760379802],
  ];
  for (const [seed, ids, counts, phase, turn, kingHp, lives, kills, rng] of WANT) {
    const got = [];
    const end = playOut(seed, bestKill, (_, a, r) => { got.push([a.id, r.event.count]); assert.equal(r.state.offer, null); });
    assert.deepEqual([got.map((x) => x[0]), got.map((x) => x[1]), end.phase, end.turn, end.kingHp, end.lives, end.kills, end.rng],
      [ids, counts, phase, turn, kingHp, lives, kills, rng], `種子 ${seed}`);
  }
  assert.deepEqual([RULES.kingHp, RULES.kingTurn, RULES.keepAt, RULES.handMax, RULES.lives, RULES.kingBonus], [56, 7, 5, 2, 3, 3]);
  assert.equal(rulesOf(createRun({ seed: 1 })), RULES);
});

test('骨頭表：六根都有名稱與說明；湊得出的組合鍵照 BONES 順序', () => {
  assert.equal(BONES.length, 6);
  for (const b of BONES) assert.ok(BONE_INFO[b].name && BONE_INFO[b].desc);
  const made = new Set();
  for (let seed = 0; seed < 400; seed++) {
    let s = create({ seed });
    s = act(s, bestKill(s)).state;
    const later = BONES.filter((b) => !s.offer.includes(b));
    for (const a of s.offer) for (const b of later) made.add(BONES.filter((x) => x === a || x === b).join('+'));
  }
  assert.deepEqual([...made].sort(), [...COMBOS].sort(), 'COMBOS 就是所有拿得到的組合');
});

test('回馬：揮空才轉身再打一次，只補一次；刀沒有回馬', () => {
  const R = ['recoil'];
  assert.deepEqual(swing(R, 'spear', RIGHT, 2, 2), [['main', RIGHT, '2,3 2,4'], ['recoil', LEFT, '2,1 2,0']]);
  assert.deepEqual(swing(R, 'spear', RIGHT, 2, 2, [[2, 'bow', UP, 2, 4]]), [['main', RIGHT, '2,3 2,4']]);
  assert.deepEqual(swing(R, 'bow', UP, 2, 2, [[2, 'bow', UP, 4, 2]]), [['main', UP, '1,2 0,2'], ['recoil', DOWN, '3,2 4,2']]);
  assert.deepEqual(swing(R, 'blade', UP, 2, 2), [['main', UP, '2,1 2,3']]);
  assert.deepEqual(swing(R, 'spear', UP, 0, 2), [['main', UP, ''], ['recoil', DOWN, '1,2 2,2']], '貼邊也算揮空');
  // 轉身後的那一下真的會打死人，連鎖接得下去
  const s = boned([[1, 'spear', RIGHT, 2, 2], [2, 'bow', UP, 2, 0], [3, 'spear', UP, 0, 0]], R);
  const c = chain(s, 1);
  assert.deepEqual(c.waves.map((w) => w.map((x) => [x.id, x.hits])), [[[1, [2]]], [[2, [3]]], [[3, []]]]);
  assert.equal(c.waves[2][0].swings.length, 2, '最後一具轉身也落空，就停');
  // 只打到國王不算揮空
  const k = boned([[1, 'spear', RIGHT, 2, 1], [2, 'bow', UP, 2, 0]], R, { king: { row: 2, col: 2, hp: 50, max: 50 } });
  assert.deepEqual(targets(k, unitOf(k, 1)), ['king']);
});

test('旋刀：左、前、右三格，邊上不出界；只管刀', () => {
  assert.deepEqual(swing(['whirl'], 'blade', UP, 2, 2), [['main', UP, '2,1 1,2 2,3']]);
  assert.deepEqual(swing(['whirl'], 'blade', RIGHT, 0, 0), [['main', RIGHT, '0,1 1,0']]);
  assert.deepEqual(swing(['whirl'], 'spear', UP, 2, 2), [['main', UP, '1,2 0,2']]);
});

test('鬼牆：左右相通、照原格數、格子照繞過去的順序；上下不通', () => {
  const W = ['wrap'];
  assert.deepEqual(swing(W, 'spear', RIGHT, 2, 3), [['main', RIGHT, '2,4 2,0']]);
  assert.deepEqual(swing(W, 'spear', LEFT, 2, 0), [['main', LEFT, '2,4 2,3']]);
  assert.deepEqual(swing(W, 'blade', UP, 2, 0), [['main', UP, '2,4 2,1']]);
  assert.deepEqual(swing(W, 'blade', LEFT, 5, 0), [['main', LEFT, '4,0']]);
  for (const type of ['spear', 'bow']) {
    assert.deepEqual(swing(W, type, UP, 0, 2), [['main', UP, '']]);
    assert.deepEqual(swing(W, type, DOWN, 5, 2), [['main', DOWN, '']]);
  }
  assert.deepEqual(swing(W, 'bow', DOWN, 3, 2), [['main', DOWN, '4,2 5,2']]);
});

test('鬼牆弓：最多繞一圈，不會射到自己；繞過去仍只中第一人', () => {
  for (let col = 0; col < COLS; col++) for (const dir of [LEFT, RIGHT]) {
    const [[, , path]] = swing(['wrap'], 'bow', dir, 3, col);
    const list = path.split(' ');
    assert.equal(list.length, COLS - 1);
    assert.ok(!list.includes(`3,${col}`));
    assert.equal(new Set(list).size, list.length);
  }
  const s = boned([[1, 'bow', RIGHT, 2, 3], [2, 'bow', UP, 2, 1], [3, 'bow', UP, 2, 2]], ['wrap']);
  assert.deepEqual(swings(s, unitOf(s, 1))[0].cells, [{ row: 2, col: 4 }, { row: 2, col: 0 }, { row: 2, col: 1 }]);
  assert.deepEqual(targets(s, unitOf(s, 1)), [2]);
});

test('長槍：貫穿整條直線；加鬼牆最多一圈、不打自己', () => {
  assert.deepEqual(swing(['long'], 'spear', DOWN, 1, 2), [['main', DOWN, '2,2 3,2 4,2 5,2']]);
  assert.deepEqual(swing(['long'], 'spear', LEFT, 1, 3, [[2, 'bow', UP, 1, 2]]), [['main', LEFT, '1,2 1,1 1,0']]);
  assert.deepEqual(swing(['long', 'wrap'], 'spear', RIGHT, 1, 3), [['main', RIGHT, '1,4 1,0 1,1 1,2']]);
  assert.deepEqual(swing(['long', 'wrap'], 'spear', UP, 1, 3), [['main', UP, '0,3']]);
  assert.deepEqual(swing(['long'], 'bow', DOWN, 4, 2), [['main', DOWN, '5,2']]);
});

test('背箭：前後兩箭各中第一個活人；加鬼牆射到同一人只算一次', () => {
  assert.deepEqual(swing(['twin'], 'bow', UP, 2, 2, [[2, 'bow', UP, 1, 2], [3, 'bow', UP, 4, 2], [4, 'bow', UP, 5, 2]]),
    [['main', UP, '1,2'], ['main', DOWN, '3,2 4,2']]);
  const s = boned([[1, 'bow', RIGHT, 2, 2], [2, 'spear', UP, 2, 4]], ['wrap', 'twin']);
  assert.deepEqual(KIND(swings(s, unitOf(s, 1))), [['main', RIGHT, '2,3 2,4'], ['main', LEFT, '2,1 2,0 2,4']]);
  assert.deepEqual(chain(s, 1).waves[0][0].hits, [2]);
  assert.equal(chain(s, 1).count, 2);
  assert.equal(reach(s, unitOf(s, 1)).length, 4, '聯集不重複');
});

test('屍爆：只有自己的亡靈，周圍八格（不穿鬼牆），國王在內算砍到', () => {
  assert.deepEqual(swing(['burst'], 'spear', UP, 2, 2), [['main', UP, '1,2 0,2']], '敵人沒有');
  assert.deepEqual(swing(['burst'], 'spear', UP, 2, 2, [], true), [['main', UP, '1,2 0,2'], ['burst', UP, '1,1 1,2 1,3 2,1 2,3 3,1 3,2 3,3']]);
  assert.deepEqual(swing(['burst', 'wrap'], 'spear', UP, 0, 0, [], true)[1], ['burst', UP, '0,1 1,0 1,1']);
  const s = boned([[1, 'spear', UP, 4, 1], [9000, 'spear', DOWN, 3, 1, true], [3, 'bow', LEFT, 4, 0], [4, 'bow', LEFT, 2, 0]], ['burst'],
    { king: { row: 2, col: 2, hp: 50, max: 50 } });
  const c = chain(s, 1);
  assert.deepEqual(c.waves[1][0].hits.sort(), [3, 4]);
  assert.deepEqual([c.count, c.kingHit, c.kingDmg], [4, true, 4 + rulesOf(s).kingBonus]);
});

test('疊加：屍爆、旋刀、背箭先生效，都落空才回馬', () => {
  assert.deepEqual(swing(['recoil', 'burst'], 'spear', UP, 3, 2, [[2, 'bow', UP, 4, 1]], true).map((w) => w[0]), ['main', 'burst'], '屍爆打到人就不算揮空');
  assert.deepEqual(swing(['recoil', 'burst'], 'spear', UP, 2, 2, [[2, 'bow', UP, 4, 2]], true).map((w) => w[0]), ['main', 'burst', 'recoil']);
  assert.deepEqual(swing(['recoil', 'wrap'], 'spear', RIGHT, 2, 3), [['main', RIGHT, '2,4 2,0'], ['recoil', LEFT, '2,2 2,1']]);
  assert.deepEqual(swing(['recoil', 'wrap'], 'bow', RIGHT, 0, 3, [[2, 'bow', UP, 1, 0]]), [['main', RIGHT, '0,4 0,0 0,1 0,2'], ['recoil', LEFT, '0,2 0,1 0,0 0,4']]);
  assert.deepEqual(swing(['recoil', 'long'], 'spear', UP, 1, 2), [['main', UP, '0,2'], ['recoil', DOWN, '2,2 3,2 4,2 5,2']]);
  assert.deepEqual(swing(['whirl', 'wrap'], 'blade', UP, 1, 4), [['main', UP, '1,3 0,4 1,0']]);
  assert.deepEqual(swing(['recoil', 'twin'], 'bow', UP, 2, 2).map((w) => w[0]), ['main', 'main'], '背箭已經射過後面');
});

test('任何骨頭組合：格子都在棋盤內、不含自己、同一下不重複；reach 是 swings 的聯集', () => {
  const sets = [[], ...BONES.map((b) => [b]), ...COMBOS.map((k) => k.split('+'))];
  for (const bones of sets) for (let seed = 1; seed <= 4; seed++) {
    const s = { ...create({ seed }), bones, king: { row: 4, col: 2, hp: 9, max: 9 } };
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) for (const type of TYPES) for (let dir = 0; dir < 4; dir++) {
      const u = { type, dir, row, col, mine: true };
      const list = swings(s, u);
      const all = new Set();
      for (const w of list) {
        const at = w.cells.map((c) => `${c.row},${c.col}`);
        assert.equal(new Set(at).size, at.length);
        for (const c of w.cells) assert.ok(c.row >= 0 && c.row < ROWS && c.col >= 0 && c.col < COLS && !(c.row === row && c.col === col));
        at.forEach((x) => all.add(x));
      }
      assert.deepEqual(cells(reach(s, u)), [...all].sort());
      assert.ok(list.filter((w) => w.kind === 'recoil').length <= 1);
    }
  }
});

test('撿骨時機：第一次殺完給三根、選完才能動、不耗回合；累計達 boneAt 給另外三根；共兩次', () => {
  let early = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const start = create({ seed });
    assert.deepEqual([start.rules, start.bones, start.offer, start.felled], [2, [], null, 0]);
    const turned = act(start, { type: 'turn', id: start.hint }).state;
    assert.equal(turned.offer, null, '轉不給骨頭');
    assert.ok(act(turned, { type: 'kill', id: foes(turned)[0].id }).state.offer, '殺一具也給');
    const { seen, end } = boneRun(seed);
    let felled = 0;
    const offers = [];
    for (const { s, a, r } of seen) {
      if (a.type === 'kill') felled += r.event.count;
      assert.equal(r.state.felled, felled);
      if (r.state.offer && r.state.offer !== s.offer) offers.push({ offer: r.state.offer, felled });
      if (!s.offer) {
        const due = r.state.phase === 'play' && a.type === 'kill' && (s.bones.length === 0 || (s.bones.length === 1 && felled >= rulesOf(s).boneAt));
        assert.equal(!!r.state.offer, due);
        assert.equal(act(s, { type: 'bone', id: 'recoil' }).event, null, '沒在選骨時不能撿');
        continue;
      }
      for (const bad of [{ type: 'kill', id: foes(s)[0]?.id }, { type: 'turn', id: foes(s)[0]?.id }, { type: 'place', hand: 0, row: 5, col: 0, dir: 0 },
        { type: 'bone', id: 'nope' }, { type: 'bone', id: BONES.find((b) => !s.offer.includes(b)) }]) {
        const no = act(s, bad);
        assert.deepEqual([no.event, no.state === s], [null, true]);
      }
      assert.deepEqual([r.event.kind, r.event.id], ['bone', a.id]);
      assert.deepEqual([r.state.turn, r.state.units, r.state.rng, r.state.bones], [s.turn, s.units, s.rng, [...s.bones, a.id]]);
    }
    assert.ok(offers.length <= 2 && end.bones.length <= 2);
    if (offers.length === 2) {
      early++;
      assert.deepEqual([...offers[0].offer, ...offers[1].offer].sort(), [...BONES].sort());
      assert.ok(offers[1].felled >= rulesOf(end).boneAt);
    }
    assert.equal(end.offer, null, '勝負已定就不給');
  }
  assert.ok(early > 20);
});

test('第一刀就倒滿 boneAt 具：選完第一根接著選第二根', () => {
  const R = rulesOf({ rules: 2 });
  const keep = R.boneAt;
  try {
    R.boneAt = 6;
    let s = create({ seed: 1 });
    s = act(s, { type: 'kill', id: s.hint }).state;
    const first = s.offer;
    s = act(s, { type: 'bone', id: first[0] }).state;
    assert.equal(s.offer.length, 3);
    assert.ok(s.offer.every((b) => !first.includes(b)));
    s = act(s, { type: 'bone', id: s.offer[2] }).state;
    assert.equal(s.offer, null);
  } finally { R.boneAt = keep; }
});

test('殺死國王或輸掉的那一刀不給骨頭', () => {
  const won = act(boned(KING_LINE, [], { king: { row: 1, col: 2, hp: 3, max: 9 } }), { type: 'kill', id: 1 });
  assert.deepEqual([won.state.phase, won.state.offer], ['won', null]);
  const lost = act(boned([[1, 'bow', UP, 0, 0], [2, 'bow', UP, 5, 4]], [], { lives: 1 }), { type: 'kill', id: 1 });
  assert.deepEqual([lost.state.phase, lost.state.offer], ['lost', null]);
});

test('骨頭供應與來敵都只看種子：打法、撿哪根都不影響', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const a = boneRun(seed), b = boneRun(seed, (s) => s.offer[2], firstKill);
    const plain = boneRun(seed, undefined, (s) => ({ type: s.turn > 2 ? 'turn' : 'kill', id: foes(s).at(-1).id }));
    const rows = ({ seen }) => Object.fromEntries(seen.filter((x) => x.r.state.phase === 'play').map((x) => [x.r.state.turn, x.r.state.preview]));
    const offers = ({ seen }) => seen.filter((x) => x.s.offer).map((x) => x.s.offer);
    for (const other of [b, plain]) {
      const [x, y] = [rows(a), rows(other)];
      for (const t of Object.keys(x)) if (y[t]) assert.deepEqual(x[t], y[t]);
      const [o, q] = [offers(a), offers(other)];
      for (let i = 0; i < Math.min(o.length, q.length); i++) assert.deepEqual(o[i], q[i]);
    }
    // 新舊規則的開局與來敵也相同
    assert.deepEqual(create({ seed }).units, createRun({ seed }).units);
    assert.deepEqual(create({ seed }).preview, createRun({ seed }).preview);
  }
});

test('留兩魂：一串 10 具留最後兩具，手上最多 2；原版仍只留一具', () => {
  // 上排四弓往右、轉下、下排往左：一條 10 具的長龍
  const list = [[1, 'bow', RIGHT, 0, 0], [2, 'bow', RIGHT, 0, 1], [3, 'bow', RIGHT, 0, 2], [4, 'bow', RIGHT, 0, 3], [5, 'bow', DOWN, 0, 4],
    [6, 'bow', LEFT, 2, 4], [7, 'bow', LEFT, 2, 3], [8, 'bow', LEFT, 2, 2], [9, 'spear', LEFT, 2, 1], [10, 'blade', UP, 2, 0]];
  const two = act(boned(list, ['long']), { type: 'kill', id: 1 });
  assert.equal(two.event.count, 10);
  assert.deepEqual(two.event.kept, [{ id: 9, type: 'spear' }, { id: 10, type: 'blade' }]);
  assert.deepEqual(two.state.hand, [{ type: 'spear' }, { type: 'blade' }]);
  const one = act(boned(list, ['long'], { hand: [{ type: 'bow' }] }), { type: 'kill', id: 1 });
  assert.deepEqual(one.event.kept, [{ id: 10, type: 'blade' }]);
  assert.equal(one.state.hand.length, 2);
  assert.deepEqual(act(boned(list, ['long'], { hand: [{ type: 'bow' }, { type: 'bow' }] }), { type: 'kill', id: 1 }).event.kept, []);
  assert.equal(act(boned(list.slice(1), ['long']), { type: 'kill', id: 2 }).event.kept.length, 1, '9 具只留一魂');
  assert.deepEqual(act(board(list), { type: 'kill', id: 1 }).event.kept, [{ id: 10, type: 'blade' }]);
});

test('rules:2 不改輸入、JSON 來回照樣能玩、歷史可重播、chain 與 act 一致', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { end, seen } = boneRun(seed, (s) => s.offer[seed % 3]);
    for (const { s, a, r } of seen) {
      const copy = JSON.stringify(s);
      freeze(s);
      assert.deepEqual(act(JSON.parse(copy), a), r);
      assert.deepEqual(act(s, a), r);
      assert.equal(JSON.stringify(s), copy);
      if (a.type === 'kill') assert.deepEqual(r.event.waves, chain(s, a.id).waves);
    }
    assert.deepEqual(replay({ seed, rules: 2, history: end.history }), end);
  }
});

test('miss 不推薦走了會輸或漏更多人的走法，新舊規則都一樣', () => {
  // 殺 1 連不長、但先解決最下面的 2；殺 3 連很長卻放 2 走掉
  let told = 0, kinds = new Set();
  for (const rules of [1, 2]) for (let seed = 1; seed <= 250; seed++) {
    const pick = (s) => (seed % 2 ? { type: 'kill', id: foes(s).reduce((m, u) => (u.row > m.row ? u : m)).id } : firstKill(s));
    let s = create({ seed, rules });
    while (s.phase === 'play') s = act(s, s.offer ? { type: 'bone', id: s.offer[seed % 3] } : pick(s)).state;
    const { miss } = summary(s);
    if (!miss) continue;
    told++;
    kinds.add(rules);
    let at = create({ seed, rules });
    let i = 0;
    while (at.turn < miss.turn || at.offer) at = act(at, s.history[i++]).state;
    while (s.history[i].type === 'place') at = act(at, s.history[i++]).state;
    const did = act(at, s.history[i]), better = act(at, { type: 'kill', id: miss.id });
    assert.equal(better.event.count, miss.count, '換成帶骨頭的盤面重算');
    if (better.event.kingDead) continue;
    assert.notEqual(better.state.phase, 'lost');
    assert.ok(better.event.leaked.length <= did.event.leaked.length);
  }
  assert.ok(told > 100 && kinds.size === 2, `${told}`);
});

test('miss 固定盤面：連更長但會讓命歸零的那一刀不提', () => {
  // 改版前種子 2 會推薦第 3 回合殺 44（連 7 具），但那一刀當場漏光輸掉
  let s = createRun({ seed: 2 });
  let trap = null;
  while (s.phase === 'play') {
    if (s.turn === 3) trap = act(s, { type: 'kill', id: 44 });
    s = act(s, firstKill(s)).state;
  }
  assert.deepEqual([trap.event.count, trap.state.phase, trap.state.lives, s.phase], [7, 'lost', 0, 'lost']);
  const { miss } = summary(s);
  assert.ok(!miss || miss.turn !== 3 || miss.id !== 44);
});

test('存檔：舊檔沒有 rules 當原版、新檔接得回來、壞檔不當機、combos 只收認得的', () => {
  const box = new Map();
  globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  try {
    assert.deepEqual(load(), { data: fresh(), state: null });
    // 改版前的存檔
    let old = createRun({ seed: 9 });
    for (let i = 0; i < 3; i++) old = act(old, bestKill(old)).state;
    box.set(KEY, JSON.stringify({ v: 1, best: 12, wins: 3, games: 8, muted: true, taughtKill: true, last: { best: 9, hp: 4 }, run: { seed: 9, history: old.history } }));
    const was = load();
    assert.deepEqual(was.state, old);
    assert.equal(was.state.rules, 1);
    assert.deepEqual([was.data.best, was.data.wins, was.data.games, was.data.muted, was.data.taughtKill, was.data.taughtBone, was.data.combos], [12, 3, 8, true, true, false, {}]);
    // 新檔：停在選骨中也接得回來
    let s = create({ seed: 9 });
    s = act(s, { type: 'kill', id: s.hint }).state;
    for (const next of [(x) => x, (x) => act(x, { type: 'bone', id: x.offer[1] }).state, (x) => act(x, bestKill(x)).state]) {
      s = next(s);
      save({ ...fresh(), taughtBone: true, combos: { 'recoil+wrap': 14 } }, s);
      const back = load();
      assert.deepEqual(back.state, s);
      assert.deepEqual([back.data.combos, back.data.taughtBone], [{ 'recoil+wrap': 14 }, true]);
    }
    assert.equal(JSON.parse(box.get(KEY)).run.rules, 2);
    save(fresh(), old);
    assert.equal(load().state.rules, 1);
    // 壞檔
    for (const text of ['', '{', 'null', '5', '[]', '"x"', '{"run":5,"combos":7}', '{"run":{"seed":1}}', '{"combos":null,"last":3}']) {
      box.set(KEY, text);
      const { data, state } = load();
      assert.equal(state, null);
      assert.deepEqual(data.combos, {});
    }
    const run = { seed: 9, rules: 2, history: s.history };
    assert.ok(replay(run));
    for (const bad of [{ rules: 4 }, { rules: '2' }, { rules: 1 }, { history: [...s.history, { type: 'bone', id: s.bones[0] }] }, { history: [{ type: 'bone', id: 'long' }] },
      { history: [null] }, { history: s.history.map((a) => (a.type === 'bone' ? { ...a, id: 'zzz' } : a)) }]) assert.equal(replay({ ...run, ...bad }), null, JSON.stringify(bad));
    box.set(KEY, JSON.stringify({ combos: { 'recoil+wrap': 11, 'wrap+recoil': 9, 'recoil+recoil': 9, zzz: 5, 'long+twin': -3, 'wrap+long': 'x', 'twin+burst': 1.5 } }));
    assert.deepEqual(load().data.combos, { 'recoil+wrap': 11 });
  } finally { delete globalThis.localStorage; }
});

/* ==================== 號令王（boss 2） ==================== */
const orderRun = (seed, pick = bestKill, each = () => {}) => {
  let s = create({ seed, boss: 2 });
  while (s.phase === 'play') {
    const a = s.offer ? { type: 'bone', id: s.offer[0] } : pick(s);
    const r = act(s, a);
    assert.ok(r.event);
    each(s, a, r);
    s = r.state;
  }
  return s;
};

test('號令王：標整排敵人（至少 2 人的排），不標亡靈與預告；結束後不標；boss 1 沒有號令', () => {
  for (let seed = 1; seed <= 60; seed++) {
    orderRun(seed, bestKill, (s, a, r) => {
      const { state } = r;
      assert.deepEqual(create({ seed, boss: 2 }), create({ seed, boss: 2 }));
      if (state.phase !== 'play') { assert.deepEqual(state.order, []); return; }
      const count = (row) => foes(state).filter((u) => u.row === row).length;
      const open = [...Array(ROWS).keys()].filter((row) => count(row) >= 2);
      const rows = new Set(state.order.map((id) => unitOf(state, id).row));
      assert.ok(state.order.every((id) => !unitOf(state, id).mine));
      assert.ok([...rows].every((row) => open.includes(row)));
      assert.equal(rows.size, Math.min(open.length, rulesOf(state).orderRows));
      assert.equal(state.order.length, [...rows].reduce((n, row) => n + count(row), 0), '整排都標');
    });
    const { end, seen } = boneRun(seed);
    assert.deepEqual([end.boss, end.order], [1, []]);
    assert.ok(seen.every(({ r }) => r.state.order.length === 0 && r.event.ordered.length === 0));
  }
  assert.ok(create({ seed: 3, boss: 2 }).order.length >= 2, '第 1 回合就標');
  assert.equal(create({ seed: 3, rules: 1, boss: 2 }).boss, 1, '原版沒有號令王');
});

test('號令王：前進後還活著、還在場的被標者各轉一格，沒標的不轉；自己轉的合計 180 度', () => {
  const list = [[1, 'bow', UP, 0, 0], [2, 'bow', LEFT, 2, 1], [3, 'spear', DOWN, 2, 3], [4, 'bow', UP, 5, 4], [9000, 'bow', UP, 4, 2, true]];
  const s = { ...boned(list, []), boss: 2, order: [2, 3, 4] };
  const turn = act(s, { type: 'turn', id: 2 });
  assert.deepEqual(turn.event.ordered, [2, 3], '走出去的不算');
  assert.deepEqual([1, 2, 3, 9000].map((id) => unitOf(turn.state, id).dir), [UP, RIGHT, LEFT, UP]);
  // 殺 2：往左射空，只有他倒下
  const kill = act(s, { type: 'kill', id: 2 });
  assert.deepEqual(kill.event.ordered, [3]);
  assert.equal(unitOf(kill.state, 3).dir, LEFT);
  assert.notDeepEqual(kill.state.order, s.order, '接著標下一批');
});

test('號令王：撿骨與放亡靈不觸發號令，也不換標', () => {
  let bones = 0, places = 0;
  for (let seed = 1; seed <= 20; seed++) {
    orderRun(seed, (s) => {
      const free = Array.from({ length: COLS }, (_, col) => ({ row: 5, col })).find((c) => !s.units.some((u) => u.row === 5 && u.col === c.col) && !(s.king?.row === 5 && s.king.col === c.col));
      return s.hand.length && free ? { type: 'place', hand: 0, ...free, dir: UP } : bestKill(s);
    }, (s, a, r) => {
      if (a.type !== 'bone' && a.type !== 'place') return;
      if (a.type === 'bone') bones++; else places++;
      assert.deepEqual([r.event.ordered, r.state.order], [[], s.order]);
      for (const u of s.units) assert.equal(unitOf(r.state, u.id).dir, u.dir);
    });
  }
  assert.ok(bones > 20 && places > 10);
});

test('號令王：來敵、亂數、骨頭供應和 boss 1 同種子完全相同', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const rows = { 1: {}, 2: {} };
    for (const boss of [1, 2]) {
      let s = create({ seed, boss });
      while (s.phase === 'play') {
        rows[boss][s.turn] = [s.preview, s.rng, s.turn === 1 ? s.units : null, s.offer];
        s = act(s, s.offer ? { type: 'bone', id: s.offer[0] } : { type: 'kill', id: foes(s).reduce((m, u) => (u.row > m.row ? u : m)).id }).state;
      }
    }
    for (const t of Object.keys(rows[1])) if (rows[2][t]) assert.deepEqual(rows[2][t].slice(0, 3), rows[1][t].slice(0, 3));
    const offer = (boss) => { const s = create({ seed, boss }); return act(s, { type: 'kill', id: s.hint }).state.offer; };
    assert.deepEqual(offer(1), offer(2));
  }
});

test('號令王：不改輸入、重播與存檔接得回來；結算照同一位國王重播', () => {
  const box = new Map();
  globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  try {
    for (let seed = 1; seed <= 20; seed++) {
      const end = orderRun(seed, firstKill, (s, a, r) => {
        const copy = JSON.stringify(s);
        freeze(s);
        assert.deepEqual(act(JSON.parse(copy), a), r);
        assert.equal(JSON.stringify(s), copy);
      });
      assert.deepEqual(replay({ seed, rules: 2, boss: 2, history: end.history }), end);
      const { miss, tip } = summary(end);
      if (end.phase === 'lost') assert.match(tip, /漏掉|走掉/);
      if (!miss) continue;
      let at = create({ seed, boss: 2 });
      let i = 0;
      while (at.turn < miss.turn || at.offer) at = act(at, end.history[i++]).state;
      assert.equal(chain(at, miss.id).count, miss.count);
    }
    const start = create({ seed: 4, boss: 2 });
    const mid = act(start, { type: 'kill', id: start.hint }).state;
    save({ ...fresh(), bossWins: { 1: 3, 2: 1 } }, mid);
    assert.deepEqual([load().state, load().data.bossWins], [mid, { 1: 3, 2: 1 }]);
    assert.equal(replay({ seed: 4, history: [] }).boss, 1, '沒有 boss 欄就是第一位');
    for (const bad of [{ boss: 3 }, { boss: '2' }, { boss: 2, rules: 1 }]) assert.equal(replay({ seed: 4, rules: 2, history: [], ...bad }), null);
    // 舊檔的勝場算第一位；壞欄位當 0
    const wins = (raw) => { box.set(KEY, JSON.stringify(raw)); return load().data.bossWins; };
    assert.deepEqual(wins({ wins: 5 }), { 1: 5, 2: 0 });
    assert.deepEqual(wins({ wins: 5, bossWins: { 1: 'x', 2: -1 } }), { 1: 0, 2: 0 });
    assert.deepEqual(wins({ bossWins: 7 }), { 1: 0, 2: 0 });
  } finally { delete globalThis.localStorage; }
});

test('號令王：先動別人等一回合、下一刀不輸給錯過的那刀，就不算可惜；當場砍死國王仍算', () => {
  // 單數回合只殺連最短的，雙數回合殺最長：就是照「等他」的打法
  const shortest = (s) => ({ type: 'kill', id: foes(s).reduce((m, u) => (chain(s, u.id).count < chain(s, m.id).count ? u : m)).id });
  const main = (a) => a.type === 'kill' || a.type === 'turn';
  let waited = 0, told = 0, slain = 0;
  const R = rulesOf({ rules: 2, boss: 2 });
  const { kingHp } = R;
  // 血少的國王才常出現「錯過砍死」，兩種血量都驗
  try { for (const hp of [kingHp, 35]) for (let seed = 1; seed <= 300; seed++) {
    R.kingHp = hp;
    const steps = [];
    const end = orderRun(seed, (s) => (s.turn % 2 ? shortest(s) : bestKill(s)), (s, a, r) => { if (main(a)) steps.push({ s, a, r }); });
    if (end.phase !== 'lost') continue;
    // 第 i 步有沒有「錯過更好的」，以及下一步有沒有補回來
    const better = steps.map(({ s, a, r }, i) => {
      const next = steps[i + 1]?.r.event;
      const picks = foes(s).map((u) => ({ id: u.id, c: chain(s, u.id), after: act(s, { type: 'kill', id: u.id }) }));
      const dead = picks.filter((p) => p.c.kingDead);
      if (dead.length) return { turn: s.turn, ids: dead.map((p) => p.id), dead: true, made: false };
      const safe = picks.filter((p) => p.after.state.phase !== 'lost' && p.after.event.leaked.length <= r.event.leaked.length);
      const most = (key, on) => {
        const max = Math.max(...safe.map((p) => p.c[key]));
        return on && max >= r.event[key] + RULES.missBy ? safe.find((p) => p.c[key] === max) : null;
      };
      const p = most('kingDmg', !!s.king) || most('count', true);
      return p && { turn: s.turn, ids: [p.id], made: !!next && (next.count >= p.c.count || next.kingDmg >= p.c.kingDmg) };
    }).filter(Boolean);
    const want = better.filter((b) => !b.made).at(-1);
    if (better.at(-1)?.made) waited++;
    const { miss, note } = summary(end);
    assert.equal(miss?.turn, want?.turn, `種子 ${seed}`);
    if (!want) { assert.ok(note); continue; }
    told++;
    if (want.dead) slain++;
    assert.ok(want.ids.includes(miss.id));
  } } finally { R.kingHp = kingHp; }
  assert.ok(waited > 5 && told > 20 && slain > 0, `補回 ${waited}／可惜 ${told}／錯過砍死 ${slain}`);
});

test('結算文字：號令王局一律寫「號令王」，其他局寫「國王」', () => {
  const texts = { 1: new Set(), 2: new Set() };
  for (const boss of [1, 2]) for (const low of [false, true]) for (const pick of [bestKill, firstKill]) for (let seed = 1; seed <= 200; seed++) {
    const R = rulesOf({ rules: 2, boss });
    const { kingHp } = R;
    if (low) R.kingHp = 35; // 血少才看得到勝局與「當場倒下」
    try {
    let s = create({ seed, boss });
    while (s.phase === 'play') s = act(s, s.offer ? { type: 'bone', id: s.offer[0] } : pick(s)).state;
    const { tip, note, miss } = summary(s);
    for (const t of [tip, note, miss?.text ?? '']) if (t.includes('王')) texts[boss].add(t.replace(/\d+/g, 'N'));
    } finally { R.kingHp = kingHp; }
  }
  assert.ok(texts[1].size > 5 && texts[2].size > 5);
  for (const t of texts[1]) assert.ok(t.includes('國王') && !t.includes('號令'), t);
  for (const t of texts[2]) assert.ok(t.includes('號令王') && !/國王|王王/.test(t), t);
  for (const part of ['走掉了', '還剩', '多掉', '當場倒下', '當場砍倒', '的血燒乾', '也扣號令王']) assert.ok([...texts[2]].some((t) => t.includes(part)), part);
});

/* ==================== rules:3 護駕 ==================== */
// 舊局逐步結果的指紋：state、event、summary 全部算進去，只去掉 rules:3 才有的新欄位
const stripNew = ({ guards, guarded, left, kingHits, ...rest }) => rest;
function fingerprint(sim, rules, boss, tweak = (x) => x) {
  const h = createHash('sha256');
  const add = (x) => h.update(JSON.stringify(tweak(stripNew(x))));
  for (let seed = 1; seed <= 120; seed++) {
    let s = sim.createRun({ seed, rules, boss });
    let x = seed * 7919;
    const rnd = (n) => ((x = (Math.imul(x, 1103515245) + 12345) >>> 0) >>> 8) % n;
    add(s);
    while (s.phase === 'play') {
      const list = s.units.filter((u) => !u.mine);
      let a;
      if (s.offer) a = { type: 'bone', id: s.offer[rnd(3)] };
      else if (s.hand.length && rnd(3)) a = { type: 'place', hand: 0, row: rnd(6), col: rnd(5), dir: rnd(4) };
      else if (seed % 3 && rnd(5)) a = { type: 'kill', id: list.reduce((m, u) => (sim.chain(s, u.id).count > sim.chain(s, m.id).count ? u : m)).id };
      else a = { type: rnd(2) ? 'kill' : 'turn', id: list[rnd(list.length)].id };
      const r = sim.act(s, a);
      if (!r.event) continue;
      add(r.event);
      add(r.state);
      s = r.state;
    }
    add(sim.summary(s));
  }
  return h.digest('hex');
}
const NOW = { createRun: newRun, act, chain, summary };
test('舊局固定指紋：rules:1、rules:2、號令王逐步結果與結算和改版前完全相同', () => {
  // 由改版前的 sim.js 跑同一個 fingerprint 得到
  assert.equal(fingerprint(NOW, 1, 1), '9b8c6bfaf1a14c36b36d24089dd7469dfa9f94083e6ea0ea00ce022c51d2e846');
  assert.equal(fingerprint(NOW, 2, 1), '36714a2dca9485a6fc6f657f6a4e80215f2b16e4bedf4767c6e97c95438b2eae');
  assert.equal(fingerprint(NOW, 2, 2), 'ed410ed6c171c41f518c45c981c29beb68569e52bea85062557b4bcd19730477');
});
test('rules:3 的號令王局和 rules:2 完全相同，也沒有護衛', () => {
  const same = (x) => ({ ...x, rules: 2 });
  assert.equal(fingerprint(NOW, 3, 2, same), fingerprint(NOW, 2, 2, same));
  assert.equal(rulesOf(newRun({ rules: 3, boss: 2 })), rulesOf(newRun({ rules: 2, boss: 2 })));
});

const guardBoard = (list, king = { row: 2, col: 2, hp: 50, max: 85 }, extra = {}) => ({
  ...newRun({ seed: 1 }), turn: 9, preview: [], hint: null, king, kingHp: king ? king.hp : 85,
  units: list.map(([id, type, dir, row, col, tag]) => ({ id, type, dir, row, col, mine: tag === 'mine', ...(tag === 'guard' && { guard: true }) })), ...extra,
});
// 照 pick 打完一局；預設殺最長，偶爾轉人、放亡靈
// sloppy：每三步隨便殺一個，讓它常輸、留下可惜的步
function guardRun(seed, each = () => {}, sloppy = false) {
  let s = newRun({ seed });
  let n = 0;
  while (s.phase === 'play') {
    n++;
    let a = { type: 'bone', id: s.offer?.[0] };
    if (!s.offer) {
      a = bestKill(s);
      if (sloppy && n % 3 === 0) a = { type: 'kill', id: s.units.find((u) => !u.mine).id };
      const free = [...Array(30).keys()].map((i) => ({ row: Math.floor(i / 5), col: i % 5 }))
        .filter((c) => !s.units.some((u) => u.row === c.row && u.col === c.col) && !(s.king?.row === c.row && s.king.col === c.col));
      const turnable = s.units.filter(canTurn);
      if (s.hand.length) a = { type: 'place', hand: 0, ...free[(seed * n) % free.length], dir: n % 4 };
      else if ((seed + n) % 9 === 0 && turnable.length) a = { type: 'turn', id: turnable[0].id };
    }
    const r = act(s, a);
    assert.ok(r.event, JSON.stringify(a));
    each(s, a, r);
    s = r.state;
  }
  return s;
}

test('護駕：預設就是 rules:3，國王 84 血；開局、來敵、骨頭和 rules:2 相同', () => {
  const s = newRun({ seed: 5 });
  assert.deepEqual([s.rules, s.boss, s.kingHp, s.kingMax, s.guards], [3, 1, 84, 84, []]);
  const old = create({ seed: 5 });
  assert.deepEqual([s.units, s.preview, s.rng, s.hint], [old.units, old.preview, old.rng, old.hint]);
  const step = (x) => act(x, { type: 'kill', id: x.hint }).state;
  assert.deepEqual([step(s).offer, step(s).rng, step(s).preview], [step(old).offer, step(old).rng, step(old).preview]);
});

test('護衛：照預告的落點、兵種、方向來；國王進場後下一次前進才開始；亂數不受影響', () => {
  let came = 0;
  let same = 0; // 護衛在場時和 rules:2 比過幾次亂數
  const types = new Set();
  const posts = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const ids = new Set();
    const rng = new Map();
    let old = create({ seed });
    while (old.phase === 'play') {
      rng.set(old.turn, [old.rng, old.preview]);
      old = act(old, old.offer ? { type: 'bone', id: old.offer[0] } : bestKill(old)).state;
    }
    guardRun(seed, (s, a, { state, event }) => {
      if (rng.has(state.turn) && state.phase === 'play') {
        assert.deepEqual([state.rng, state.preview], rng.get(state.turn));
        if (state.guards.length) same++;
      }
      if (a.type === 'place' || a.type === 'bone') {
        assert.deepEqual([state.guards, event.guarded, event.left], [s.guards, [], []]);
        return;
      }
      if (event.kingEntered) assert.deepEqual(event.guarded, [], '進場那一回合還沒有護衛');
      if (state.phase !== 'play') return assert.deepEqual([state.guards, event.guarded], [[], []]);
      // 前進後空著的落點都來，被站住的不來
      const others = state.units.filter((u) => !event.guarded.includes(u.id));
      const free = s.guards.filter((g) => !others.some((u) => u.row === g.row && u.col === g.col));
      assert.deepEqual(event.guarded, free.map((g) => g.id));
      for (const g of free) {
        assert.deepEqual(unitOf(state, g.id), { ...g, mine: false, guard: true });
        assert.ok(!ids.has(g.id) && g.id >= 8000 && g.id < 9000, '編號不重複');
        ids.add(g.id);
        came++;
        // 兵器真的對著國王：空盤上只有他和國王也打得到
        const only = { ...state, units: [unitOf(state, g.id)], bones: [] };
        assert.deepEqual(targets(only, only.units[0]), ['king']);
        types.add(g.type);
        posts.add(`${g.row - state.king.row},${g.col - state.king.col}`);
      }
      assert.ok(others.every((u) => !u.guard || ids.has(u.id)));
      if (!state.king) assert.deepEqual(state.guards, []);
      else if (state.king.row < ROWS - 2) assert.equal(state.guards.length, 2);
      else if (state.king.row === ROWS - 1) assert.deepEqual(state.guards, [], '下一步國王就走掉');
      for (const g of state.guards) {
        assert.ok(g.row >= 0 && g.row < ROWS && g.col >= 0 && g.col < COLS);
        assert.deepEqual(Object.keys(g), ['id', 'type', 'dir', 'row', 'col']);
      }
      const at = state.units.map((u) => `${u.row},${u.col}`).concat(state.king ? `${state.king.row},${state.king.col}` : []);
      assert.equal(new Set(at).size, at.length, '一格一人');
    });
  }
  assert.ok(came > 300 && same > 100, `${came} ${same}`);
  assert.deepEqual([types.size, [...posts].sort()], [3, ['0,-1', '0,1', '1,0']]);
});

test('護衛：落點有人（含亡靈）就不來；國王倒了也不來', () => {
  const guards = [{ id: 8090, type: 'spear', dir: RIGHT, row: 3, col: 1 }, { id: 8091, type: 'bow', dir: UP, row: 4, col: 2 }];
  const far = [1, 'blade', UP, 0, 4];
  const walk = (tag) => act(guardBoard([far, [2, 'bow', LEFT, 2, 1, tag]], undefined, { guards }), { type: 'turn', id: 1 });
  for (const tag of ['mine', undefined]) {
    const { state, event } = walk(tag);
    assert.deepEqual(event.guarded, [8091]);
    assert.equal(unitOf(state, 8090), undefined);
    assert.equal(unitOf(state, 2).row, 3);
  }
  const dead = act(guardBoard([[1, 'bow', RIGHT, 2, 0]], { row: 2, col: 2, hp: 4, max: 85 }, { guards }), { type: 'kill', id: 1 });
  assert.equal(dead.state.phase, 'won');
  assert.deepEqual([dead.state.guards, dead.event.guarded, dead.state.units], [[], [], []]);
});

test('護衛：不能轉、可點殺、會被連鎖打到；跟著前進，走出底線不扣命', () => {
  const s = guardBoard([[8080, 'spear', RIGHT, 2, 1, 'guard'], [2, 'bow', RIGHT, 2, 0], [3, 'bow', UP, 1, 4, 'mine']]);
  assert.deepEqual(s.units.map(canTurn), [false, true, false]);
  assert.equal(canTurn(undefined), false);
  assert.deepEqual(act(s, { type: 'turn', id: 8080 }), { state: s, event: null });
  const shot = act(s, { type: 'kill', id: 8080 });
  assert.deepEqual([shot.event.count, shot.event.kingHits, shot.state.kills], [1, 1, 1]);
  assert.deepEqual(chain(s, 2).waves.map((w) => w.map((x) => x.id)), [[2], [8080]]);
  const low = guardBoard([[8080, 'spear', UP, 5, 1, 'guard'], [2, 'bow', RIGHT, 5, 0], [3, 'bow', UP, 0, 4]]);
  const { state, event } = act(low, { type: 'turn', id: 3 });
  assert.deepEqual([event.left, event.leaked, state.lives], [[8080], [2], 2]);
  assert.equal(event.livesAfter, 2);
  assert.equal(act(s, { type: 'turn', id: 2 }).state.units.find((u) => u.id === 8080).row, 3);
});

test('kingHits：幾人砍到國王就多扣幾次 3；一個人只算一次；rules:2 整串仍只加一次', () => {
  const list = [[1, 'spear', RIGHT, 2, 0], [2, 'spear', RIGHT, 2, 1, 'guard'], [3, 'blade', RIGHT, 3, 2, 'guard']];
  const s = guardBoard([...list, [4, 'spear', DOWN, 1, 1]]);
  // 4 往下打到 2；1 的槍打到 2 並捅到國王，2 再捅國王
  const c = chain(s, 1);
  assert.deepEqual([c.count, c.kingHits, c.kingHit, c.kingDmg], [2, 2, true, 8]);
  assert.equal(chain({ ...s, rules: 2 }, 1).kingDmg, 5);
  assert.equal(chain({ ...s, rules: 2 }, 1).kingHits, 2);
  const r = act(s, { type: 'kill', id: 1 });
  assert.deepEqual([r.event.kingHits, r.event.kingDmg, r.state.king.hp, r.state.kingHp], [2, 8, 42, 42]);
  // 沒人砍到只扣具數；扣血不超過剩血
  assert.deepEqual([chain(guardBoard([[1, 'bow', LEFT, 2, 1]]), 1).kingHits, chain(guardBoard([[1, 'bow', LEFT, 2, 1]]), 1).kingDmg], [0, 1]);
  const weak = chain(guardBoard(list, { row: 2, col: 2, hp: 7, max: 85 }), 1);
  assert.deepEqual([weak.kingDmg, weak.kingDead], [7, true]);
  // 亡靈的箭和屍爆同時掃到國王，也只算一個人
  const burst = guardBoard([[1, 'bow', DOWN, 1, 3], [2, 'bow', LEFT, 2, 3, 'mine']], undefined, { bones: ['twin', 'burst'] });
  assert.equal(chain(burst, 1).kingHits, 1);
});

test('護駕：不改輸入、JSON 來回照樣能玩、每一步存檔都接得回來', () => {
  const box = new Map();
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) } });
  try {
    let withGuards = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      guardRun(seed, (s, a, r) => {
        const copy = freeze(JSON.parse(JSON.stringify(s)));
        assert.deepEqual(act(copy, a), r);
        if (a.type === 'kill') {
          const c = chain(copy, a.id);
          for (const k of ['count', 'kingHit', 'kingHits', 'kingDmg', 'kingDead', 'waves']) assert.deepEqual(r.event[k], c[k]);
        }
        save({ ...fresh(), taughtGuard: true }, r.state);
        const back = load();
        assert.deepEqual(back.state, r.state);
        assert.equal(back.data.taughtGuard, true);
        if (r.state.units.some((u) => u.guard)) withGuards++;
      });
    }
    assert.ok(withGuards > 10);
    assert.equal(fresh().taughtGuard, false);
    box.set(KEY, JSON.stringify({ v: 1, wins: 2 }));
    assert.equal(load().data.taughtGuard, false);
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage;
  }
});

test('護駕結算：推薦的走法合法、不會當場輸、不漏更多人；kingHits 是一串最多幾人', () => {
  let named = 0;
  let guards = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const steps = [];
    const end = guardRun(seed, (s, a, r) => steps.push({ s, a, r }), true);
    const sum = summary(end);
    assert.equal(sum.kingHits, Math.max(0, ...steps.map(({ r }) => r.event.kingHits || 0)));
    if (!sum.miss) continue;
    named++;
    const at = steps.find(({ s, a }) => s.turn === sum.miss.turn && (a.type === 'kill' || a.type === 'turn'));
    const better = act(at.s, { type: 'kill', id: sum.miss.id });
    assert.ok(better.event, '走得了');
    assert.equal(better.event.count, sum.miss.count);
    assert.notEqual(better.state.phase, 'lost');
    if (!better.event.kingDead) assert.ok(better.event.leaked.length <= at.r.event.leaked.length);
    const who = unitOf(at.s, sum.miss.id);
    assert.equal(sum.miss.text.includes('護衛'), !!who.guard);
    if (who.guard) guards++;
  }
  assert.ok(named > 20 && guards > 0, `${named} ${guards}`);
});

test('護駕：先養護衛、下一刀就賺回來的，結算不說可惜', () => {
  let seen = 0;
  let kept = 0;
  for (let seed = 1; seed <= 400; seed++) {
    let s = newRun({ seed });
    const steps = [];
    for (let n = 0; s.phase === 'play' && n < 80; n++) {
      const foes = s.units.filter((u) => !u.mine);
      const a = s.offer ? { type: 'bone', id: s.offer[seed % 3] } : { type: 'kill', id: foes[(seed * 7 + n * 5) % foes.length].id };
      const r = act(s, a);
      if (a.type === 'kill') steps.push({ before: s, event: r.event });
      s = r.state;
    }
    const { miss } = summary(s);
    if (s.phase !== 'lost' || !miss) continue;
    seen++;
    const i = steps.findIndex((x) => x.before.turn === miss.turn);
    const could = chain(steps[i].before, miss.id);
    const next = steps[i + 1]?.event;
    if (could.kingDead || !next) continue;
    kept++;
    assert.ok(next.count < could.count && next.kingDmg < could.kingDmg, `種子 ${seed} 第 ${miss.turn} 回合`);
  }
  assert.ok(seen > 30 && kept > 5, `樣本太少 ${seen} ${kept}`);
});
