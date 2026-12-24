import test from 'node:test';
import assert from 'node:assert/strict';
import { COLS, ROWS, TYPES, TYPE_INFO, RULES, createRun, reach, targets, chain, act, summary } from '../src/sim.js';

const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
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
    assert.deepEqual(run(line(5)).event.kept, { id: 5, type: 'bow' });
    assert.equal(run(line(4)).event.kept, undefined);
    const tie = run(CHAIN5); // 最後一波是 4 與 5，同列取左邊的 4
    assert.equal(tie.event.count, 5);
    assert.deepEqual(tie.event.kept, { id: 4, type: 'bow' });
    assert.deepEqual(tie.state.hand, [{ type: 'bow' }]);
    const full = Array.from({ length: RULES.handMax }, () => ({ type: 'blade' }));
    const r = run(line(5), { hand: full });
    assert.equal(r.event.kept, undefined);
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
  assert.deepEqual(c.waves[0][0], { id: 1, hits: [2], king: { hit: true }, order: 1 });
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
      const all = foes(s).map((u) => ({ id: u.id, type: u.type, ...chain(s, u.id) }));
      const did = a.type === 'kill' ? chain(s, a.id) : { count: Infinity, kingDmg: Infinity };
      const grade = (c) => (c.kingDead ? 3 : s.king && c.kingDmg >= did.kingDmg + 4 ? 2 : c.count >= did.count + 4 ? 1 : 0);
      const top = Math.max(...all.map(grade));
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
