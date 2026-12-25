// 存檔與教學句的規則：不需要瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { BAD_KEY, KEY, VERSION, createSave, defaults, normalize } from '../src/save.js';
import { createLessons } from '../src/ui/lessons.js';

const box = (init = {}) => {
  const map = new Map(Object.entries(init));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
};

test('沒有存檔時用預設值，寫入後讀得回來', () => {
  const s = box();
  const a = createSave(s);
  assert.deepEqual(a.data, defaults());
  a.setting('music', 0.2);
  a.setting('numbers', false);
  a.lesson('move');
  a.lesson('move');
  assert.equal(a.take('toll'), true);
  assert.equal(a.take('toll'), false);
  const b = createSave(s);
  assert.equal(b.data.settings.music, 0.2);
  assert.equal(b.data.settings.numbers, false);
  assert.deepEqual(b.data.lessons, ['move']);
  assert.deepEqual(b.data.names, ['toll']);
  assert.equal(b.data.v, VERSION);
});

test('壞掉的存檔不會當機，原文另存一份', () => {
  for (const bad of ['{"v":1,"names":["to', 'null', '[1,2]', '"x"']) {
    const s = box({ [KEY]: bad });
    const a = createSave(s);
    assert.deepEqual(a.data, defaults());
    assert.equal(a.recovered, true);
    assert.equal(s.map.get(BAD_KEY), bad);
    assert.equal(a.write(), true);
    assert.equal(createSave(s).recovered, false);
  }
});

test('缺欄位、型別錯、沒有版本號、版本比較新的檔都讀得進來', () => {
  const old = normalize({ names: ['toll'], settings: { master: 9, music: 'x', quality: 'ultra', flash: 0 } });
  assert.deepEqual(old.names, ['toll']);
  assert.equal(old.settings.master, 1);
  assert.equal(old.settings.music, defaults().settings.music);
  assert.equal(old.settings.quality, 'auto');
  assert.equal(old.settings.flash, true);
  const next = normalize({ v: 99, names: ['toll', 'toll', 3, null], best: { kills: 12, time: -4, wave: NaN }, seen: { relics: { fork: 2, bad: 'x' }, other: {} }, extra: 1 });
  assert.equal(next.v, VERSION);
  assert.deepEqual(next.names, ['toll']);
  assert.deepEqual(next.best, { runs: 0, wins: 0, wave: 0, kills: 12, time: 0, bell: 0 });
  assert.deepEqual(next.seen, { relics: { fork: 2 }, combos: {} });
});

test('不能寫入時照樣能玩', () => {
  const a = createSave({ getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } });
  assert.equal(a.take('toll'), true);
  assert.equal(a.writable, false);
  assert.deepEqual(a.data.names, ['toll']);
  assert.equal(createSave(undefined).writable, false);
});

test('紀錄：第一場不標新紀錄，獲勝記最快時間', () => {
  const a = createSave(box());
  assert.deepEqual(a.finish({ wave: 2, kills: 30, time: 80 }), []);
  assert.deepEqual(a.finish({ wave: 3, kills: 20, time: 200, win: true }), ['time', 'wave']);
  assert.deepEqual(a.finish({ wave: 3, kills: 20, time: 260, win: true }), []);
  assert.deepEqual(a.data.best, { runs: 3, wins: 2, wave: 3, kills: 30, time: 200, bell: 0 });
});

test('舊存檔沒有「上一場的裝備」也讀得進來，進度都在；新的存得回去', () => {
  // 里程碑 1 實際寫出的格式
  const old = { v: 1, settings: { master: 0.5, music: 0.7, sfx: 0.9, shake: 1, flash: true, numbers: true, quality: 'auto' }, lessons: ['move', 'rain'], names: ['toll'], best: { runs: 4, wins: 1, wave: 3, kills: 131, time: 212.5 }, seen: { relics: { fork: 2, boots: 1 }, combos: { 'boots+fork': 1 } } };
  const s = box({ [KEY]: JSON.stringify(old) });
  const a = createSave(s);
  assert.equal(a.recovered, false);
  assert.deepEqual(a.data, { ...old, v: VERSION, best: { ...old.best, time: 0, bell: 212.5 }, last: [] });
  a.carry(['orb', 'beam', 'orb', 3]);
  assert.deepEqual(createSave(s).recent(), ['orb', 'beam']);
  assert.deepEqual(normalize({ last: 'fork' }).last, []);
  assert.deepEqual(normalize({ last: ['fork', 'rod'] }).last, [['fork', 'rod']]);
  assert.deepEqual(normalize({ last: [['fork'], 3, null, []] }).last, [['fork']]);
});

test('記最近四場的裝備：同一場只佔一格，重複的保留，第五場擠掉最舊的', () => {
  const s = box();
  const a = createSave(s);
  a.carry(['fork']);
  a.carry(['fork', 'rod']);
  a.begin();
  a.begin(); // 什麼都沒撿就重來，不佔格
  a.carry(['fork']);
  assert.deepEqual(a.recent(), ['fork', 'rod', 'fork']);
  for (const id of ['orb', 'hook', 'mask']) { a.begin(); a.carry([id]); }
  assert.deepEqual(a.recent(), ['fork', 'orb', 'hook', 'mask']);
  const b = createSave(s); // 重開後另起一格
  b.carry(['wave']);
  assert.deepEqual(b.recent(), ['orb', 'hook', 'mask', 'wave']);
});

test('數得出還有幾件裝備、幾種共鳴沒拿過', async () => {
  const { unseen, skillOf } = await import('../src/ui/names.js');
  const { RELICS, COMBOS } = await import('../src/sim/index.js');
  const all = unseen({ relics: {}, combos: {} });
  assert.deepEqual(all, { relics: Object.keys(RELICS).length, combos: Object.keys(COMBOS).length });
  assert.deepEqual(unseen({ relics: { fork: 1, gone: 3 }, combos: { 'boots+fork': 2 } }), { relics: all.relics - 1, combos: all.combos - 1 });
  for (const id in RELICS) assert.match(skillOf(id).name, /^(鏈雷|斬行|火雨|起屍|翻滾)$/);
});

test('每件裝備、每種房型都有自己的圖示', async () => {
  const { relicIcon, roomIcon, comboIcon } = await import('../src/ui/icons.js');
  const { RELICS, ROOMS, COMBOS } = await import('../src/sim/index.js');
  for (const [table, icon] of [[RELICS, relicIcon], [ROOMS, roomIcon], [COMBOS, comboIcon]]) {
    const bodies = Object.keys(table).map((id) => icon(id).replace(/class="ico [^"]*"/, ''));
    assert.equal(new Set(bodies).size, bodies.length);
  }
});

const world = (more = {}) => ({
  phase: 'wave', player: { x: 0, z: 0, act: 'idle', cd: { name: { id: null } } }, enemies: [], rings: [], drops: [], boss: null, ...more,
});
test('教學句：做到就換下一句，看不到對象就不出現', () => {
  const learned = [];
  const l = createLessons([], (id) => learned.push(id));
  const g = world();
  l.update(g, [], 1 / 60);
  assert.equal(l.current, 'move');
  g.player.x = 5;
  l.update(g, [{ type: 'bolt', source: 'player' }], 1 / 60);
  assert.deepEqual(learned, ['move']);
  for (let i = 0; i < 90; i++) l.update(g, [], 1 / 60);
  assert.equal(l.current, null, '沒有敵人就不教火雨');
  g.enemies = Array.from({ length: 6 }, (_, i) => ({ id: i, kind: 'crawler', act: 'walk', x: i, z: 1 }));
  l.update(g, [], 1 / 60);
  assert.equal(l.current, 'rain');
  g.enemies.push({ id: 9, kind: 'shield', act: 'walk', shieldUp: true, x: 1, z: 1 });
  l.update(g, [{ type: 'cast', skill: 'rain' }], 1 / 60);
  for (let i = 0; i < 90; i++) l.update(g, [], 1 / 60);
  assert.equal(l.current, 'dash');
});

test('教學句：新房、選門、新裝備各教一次', () => {
  const learned = [];
  const l = createLessons(['move'], (id) => learned.push(id));
  const g = world({ room: { id: 'crypt', t: 0 } });
  l.update(g, [], 1 / 60);
  assert.equal(l.current, 'crypt');
  l.update(g, [{ type: 'coffinBreak', id: 1 }], 1 / 60);
  for (let i = 0; i < 90; i++) l.update(g, [], 1 / 60);
  assert.equal(l.current, null);
  Object.assign(g, { phase: 'door', doors: [{ id: 1 }] });
  l.update(g, [], 1 / 60);
  assert.equal(l.current, 'door');
  Object.assign(g, { phase: 'wave', doors: [], room: { id: 'hold', t: 0 } });
  l.update(g, [{ type: 'enter' }], 1);
  l.update(g, [], 1 / 60);
  assert.equal(l.current, 'hold');
  g.room.t = 10;
  l.update(g, [], 1);
  l.update(g, [], 1);
  g.player.relics = ['beam'];
  l.update(g, [], 1 / 60);
  assert.equal(l.current, 'beam');
  assert.deepEqual(learned, ['crypt', 'door', 'hold']);
});

test('教學句：啃骨鬼在近處蹲下就插隊教翻滾，字留得夠久，滾過才算學會', () => {
  const learned = [];
  const l = createLessons([], (id) => learned.push(id));
  const g = world();
  const run = (n, events = []) => { for (let i = 0; i < n; i++) l.update(g, i ? [] : events, 1 / 60); };
  run(1, [{ type: 'roll' }]);
  assert.equal(l.current, 'move', '還沒看到他蹲下，滾了不算');
  g.enemies = [{ id: 1, kind: 'ghoul', act: 'windup', x: 9, z: 0 }];
  run(1);
  assert.equal(l.current, 'move', '太遠不教');
  g.enemies[0].x = 6;
  run(1);
  assert.equal(l.current, 'ghoul');
  g.enemies[0].act = 'attack';
  run(120);
  assert.equal(l.current, 'ghoul', '撲完兩秒後還讀得到');
  run(1, [{ type: 'roll' }]);
  assert.ok(learned.includes('ghoul'));
  run(90);
  g.enemies[0].act = 'windup';
  run(1);
  assert.equal(l.current, 'move');
});

test('教學句：雷打到石棺才教雷打不動，打盾不算', () => {
  const learned = [];
  const l = createLessons(['move', 'crypt'], (id) => learned.push(id));
  const g = world({ room: { id: 'crypt', t: 0 }, arena: { props: [{ id: 5, kind: 'coffin' }] } });
  l.update(g, [{ type: 'block', id: 9 }], 1 / 60);
  assert.equal(l.current, null);
  l.update(g, [{ type: 'block', id: 5 }], 1 / 60);
  assert.equal(l.current, 'coffin');
  l.update(g, [{ type: 'coffinHit', id: 5 }], 1 / 60);
  assert.deepEqual(learned, ['coffin']);
});

test('教學句：學過的不再出現', () => {
  const l = createLessons(['move', 'rain', 'dash', 'raise', 'roll', 'relic', 'dome', 'take', 'toll'], () => assert.fail('不該再記'));
  l.update(world({ phase: 'take' }), [{ type: 'taken' }], 1);
  assert.equal(l.current, null);
});

test('大字用到的字都在筆刷字表裡', async () => {
  const { readFileSync } = await import('node:fs');
  const { RELICS, COMBOS, MOVES, KINDS, ROOMS } = await import('../src/sim/index.js');
  const chars = readFileSync(new URL('../tools/font-chars.txt', import.meta.url), 'utf8');
  const big = ['奪名者', '開始', '返回', '繼續', '再來一場', '設定', '操作', '暫停', '喪鐘', '喪鐘王', '鐘罩破', '死在手下之下你倒下了', '第一二三波', '燈滅了', '燈快滅了', '燈還亮著', '棺全破了',
    ...[RELICS, COMBOS, MOVES, KINDS, ROOMS].flatMap((t) => Object.values(t).map((o) => o.name))];
  const missing = [...new Set(big.join(''))].filter((c) => !chars.includes(c));
  assert.deepEqual(missing, []);
});

test('自動瞄準：火雨丟最密的一群，斬行先破盾，沒有敵人就往走的方向', async () => {
  const { autoAim } = await import('../src/ui/aim.js');
  const foe = (x, z, more = {}) => ({ kind: 'crawler', act: 'walk', hp: 10, x, z, ...more });
  const g = { player: { x: 0, z: 0, a: 0 }, boss: null, enemies: [foe(-2, 0), foe(6, 0), foe(6.5, 1), foe(7, 0)] };
  assert.ok(autoAim(g, 'rain').x > 6);
  assert.equal(autoAim(g, 'bolt').x, -2);
  g.enemies.push(foe(0, 4, { kind: 'shield', shieldUp: true }));
  assert.equal(autoAim(g, 'dash').z, 4);
  const mid = autoAim(g, 'raise');
  assert.ok(mid.x < 0 && mid.x > -2);
  g.enemies = [];
  assert.ok(autoAim(g, 'dash', { x: 1, z: 0 }).x > 6);
});

test('自動瞄準：棺列附近沒有一群敵人時先打石棺；牽魂索再按撲向最密的一群', async () => {
  const { autoAim } = await import('../src/ui/aim.js');
  const foe = (x, z) => ({ kind: 'crawler', act: 'walk', hp: 10, x, z });
  const g = { player: { x: 0, z: 0, a: 0, cd: { raise: { again: 0 } } }, boss: null, enemies: [foe(5, 0)], arena: { props: [{ kind: 'coffin', x: 0, z: -4, dead: false }, { kind: 'coffin', x: 0, z: 2, dead: true }] } };
  assert.deepEqual(autoAim(g, 'dash'), { x: 0, z: -4 });
  assert.deepEqual(autoAim(g, 'rain'), { x: 0, z: -4 });
  assert.equal(autoAim(g, 'bolt').x, 5);
  g.enemies = [foe(1, 0), foe(9, 0), foe(9.5, 0), foe(10, 0)];
  assert.equal(autoAim(g, 'dash').x, 1);
  assert.ok(autoAim(g, 'raise').x < 1);
  g.player.cd.raise.again = 3;
  assert.ok(autoAim(g, 'raise').x > 8);
});

test('自動瞄準：鏈雷有別人可打時不打舉著的盾', async () => {
  const { autoAim } = await import('../src/ui/aim.js');
  const g = { player: { x: 0, z: 0, a: 0 }, enemies: [{ kind: 'shield', shieldUp: true, stun: 0, x: 2, z: 0, hp: 9 }, { kind: 'ghoul', stun: 0, x: 0, z: 5, hp: 9 }] };
  assert.equal(autoAim(g, 'bolt').z, 5);
  g.enemies.pop();
  assert.equal(autoAim(g, 'bolt').x, 2);
});

test('第一版存檔的最快秒數變成打倒喪鐘王的紀錄，再讀一次不會又搬', () => {
  const old = normalize({ v: 1, names: ['toll'], best: { runs: 9, wins: 2, wave: 5, kills: 400, time: 320 } });
  assert.deepEqual(old.best, { runs: 9, wins: 2, wave: 5, kills: 400, time: 0, bell: 320 });
  assert.deepEqual(normalize({ ...old, best: { ...old.best, time: 600 } }).best, { ...old.best, time: 600 });
});

test('撕到喪鐘時記下最快秒數，落款不算', () => {
  const s = box();
  const a = createSave(s);
  a.take('toll', 300);
  a.take('toll', 340);
  a.take('edict', 100);
  assert.equal(a.data.best.bell, 300);
  a.take('toll', 280);
  assert.equal(createSave(s).data.best.bell, 280);
  assert.deepEqual(a.data.names, ['toll', 'edict']);
});
