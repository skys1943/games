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
  assert.deepEqual(next.best, { runs: 0, wins: 0, wave: 0, kills: 12, time: 0 });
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
  assert.deepEqual(a.data.best, { runs: 3, wins: 2, wave: 3, kills: 30, time: 200 });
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

test('教學句：學過的不再出現', () => {
  const l = createLessons(['move', 'rain', 'dash', 'raise', 'roll', 'relic', 'dome', 'take', 'toll'], () => assert.fail('不該再記'));
  l.update(world({ phase: 'take' }), [{ type: 'taken' }], 1);
  assert.equal(l.current, null);
});

test('大字用到的字都在筆刷字表裡', async () => {
  const { readFileSync } = await import('node:fs');
  const { RELICS, COMBOS, MOVES, KINDS } = await import('../src/sim/index.js');
  const chars = readFileSync(new URL('../tools/font-chars.txt', import.meta.url), 'utf8');
  const big = ['奪名者', '開始', '返回', '繼續', '再來一場', '設定', '操作', '暫停', '喪鐘', '喪鐘王', '鐘罩破', '死在手下之下你倒下了', '第一二三波',
    ...[RELICS, COMBOS, MOVES, KINDS].flatMap((t) => Object.values(t).map((o) => o.name))];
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
