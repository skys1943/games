// 存檔與教學句的規則：不需要瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { BAD_KEY, KEY, VERSION, createSave, defaults, normalize } from '../src/save.js';
import { ARTS, ITEMS, LOTS, emptyMeta, nextGoal, priceOf } from '../src/meta.js';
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
  assert.deepEqual(next.best, { runs: 0, wins: 0, wave: 0, kills: 12, time: 0, bell: 0, two: 0 });
  assert.deepEqual(next.seen, { relics: { fork: 2 }, combos: {}, kinds: {}, rooms: {}, cores: {}, torn: {}, omens: {}, words: {} });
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
  assert.deepEqual(a.data.best, { runs: 3, wins: 2, wave: 3, kills: 30, time: 200, bell: 0, two: 0 });
});

test('舊存檔沒有「上一場的裝備」也讀得進來，進度都在；新的存得回去', () => {
  // 里程碑 1 實際寫出的格式
  const old = { v: 1, settings: { master: 0.5, music: 0.7, sfx: 0.9, shake: 1, flash: true, numbers: true, quality: 'auto' }, lessons: ['move', 'rain'], names: ['toll'], best: { runs: 4, wins: 1, wave: 3, kills: 131, time: 212.5 }, seen: { relics: { fork: 2, boots: 1 }, combos: { 'boots+fork': 1 } } };
  const s = box({ [KEY]: JSON.stringify(old) });
  const a = createSave(s);
  assert.equal(a.recovered, false);
  assert.deepEqual(a.data, { ...old, v: VERSION, meta: { ...emptyMeta(), coins: 200, total: 200 }, best: { ...old.best, time: 0, bell: 212.5, two: 0 }, camp: null, oath: { free: false, done: 0, on: 0, best: {} }, last: [], lately: [], truth: false, carry: ['toll'], seen: { ...old.seen, kinds: { bellking: 1 }, rooms: { boss: 1 }, cores: {}, torn: {}, omens: {}, words: {} } });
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
  const locked = Object.keys(RELICS).filter((id) => RELICS[id].lock);
  const all = unseen({ relics: {}, combos: {} }, locked);
  assert.deepEqual(all, { relics: Object.keys(RELICS).length, combos: Object.keys(COMBOS).length, carve: 0 });
  assert.deepEqual(unseen({ relics: { fork: 1, gone: 3 }, combos: { 'boots+fork': 2 } }, locked), { relics: all.relics - 1, combos: all.combos - 1, carve: 0 });
  assert.deepEqual(unseen({ relics: {}, combos: {} }), { relics: 26, combos: 30, carve: 14 }); // 沒刻開的另外算
  for (const id in RELICS) assert.match(skillOf(id).name, /^(鏈雷|斬行|火雨|起屍|翻滾|喪鐘|落款|奪|立碑)$/);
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

test('教學句：招被偷、名被奪、蒙面的人與奪，都在用得到時才教', () => {
  const learned = [];
  const l = createLessons(['move', 'mirror'], (id) => learned.push(id));
  const g = world({ room: { id: 'mirror', t: 1 } });
  const step = (events = []) => { l.update(g, events, 1); l.update(g, [], 1); };
  g.enemies = [{ id: 1, kind: 'shield', act: 'walk', veiled: true, x: 3, z: 0 }];
  step();
  assert.equal(l.current, 'veil');
  g.player.stolen = { skill: 'dash', t: 0, dur: 8, by: 4 };
  step();
  assert.equal(l.current, 'thief', '招被偷要插隊');
  g.player.stolen = null;
  step([{ type: 'stealBack' }]);
  g.player.robbed = { slot: 'name', id: 'toll' };
  step();
  assert.equal(l.current, 'robbed');
  g.player.robbed = null;
  g.enemies = [];
  step([{ type: 'takeBack' }]);
  Object.assign(g, { phase: 'finale', tomb: 3 });
  g.player.cd.name2 = { id: 'seize' };
  step();
  assert.equal(l.current, 'seize');
  assert.deepEqual(learned.sort(), ['robbed', 'thief', 'veil']);
});

test('自動瞄準：石像不盯著打、斬行斬石頭、先追偷招的鬼、名刃甩向一群', async () => {
  const { autoAim } = await import('../src/ui/aim.js');
  const foe = (id, kind, x, z, more = {}) => ({ id, kind, act: 'walk', hp: 9, x, z, ...more });
  const g = { player: { x: 0, z: 0, a: 0, cd: { name: { id: 'seize', again: 3 } } }, boss: null, enemies: [foe(1, 'statue', 5, 0, { stone: 1 }), foe(2, 'crawler', 0, 7), foe(3, 'crawler', 0, 7.5)] };
  assert.equal(autoAim(g, 'bolt').z, 7);
  assert.equal(autoAim(g, 'dash').x, 5);
  assert.ok(autoAim(g, 'name').z > 7);
  g.enemies.push(foe(4, 'thief', -8, 0), foe(5, 'shield', 1, 0, { veiled: true }));
  g.player.stolen = { by: 4 };
  assert.equal(autoAim(g, 'bolt').x, -8);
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
  const big = ['奪名者', '開始', '返回', '繼續', '再來一場', '設定', '操作', '暫停', '喪鐘', '喪鐘王', '鐘罩破', '死在手下之下你倒下了', '第一二三波', '燈滅了', '燈快滅了', '燈還亮著', '棺全破了', '圖錄', '身上的裝備', '無面墓', '無名王', '搶回來了', '拿回來了', '封失奪', '第十一間',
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
  assert.deepEqual(old.best, { runs: 9, wins: 2, wave: 5, kills: 400, time: 0, bell: 320, two: 0 });
  assert.deepEqual(normalize({ ...old, best: { ...old.best, time: 600 } }).best, { ...old.best, time: 600 });
});

test('第二版存檔：破兩座墓的最快秒數搬到 two，名與裝備都在，帶前兩個名', () => {
  const old = { v: 2, settings: { master: 0.5 }, lessons: ['move'], names: ['toll', 'edict'], best: { runs: 20, wins: 3, wave: 8, kills: 900, time: 610, bell: 280 }, seen: { relics: { fork: 4 }, combos: { 'boots+fork': 2 } }, last: [['fork']] };
  const s = box({ [KEY]: JSON.stringify(old) });
  const a = createSave(s);
  assert.deepEqual(a.data.best, { runs: 20, wins: 3, wave: 8, kills: 900, time: 0, bell: 280, two: 610 });
  assert.deepEqual([a.data.names, a.data.carry, a.data.last, a.data.lessons], [['toll', 'edict'], ['toll', 'edict'], [['fork']], ['move']]);
  assert.deepEqual(a.data.seen, { relics: { fork: 4 }, combos: { 'boots+fork': 2 }, kinds: { bellking: 1, scribe: 1 }, rooms: { boss: 1, boss2: 1 }, cores: {}, torn: {}, omens: {}, words: {} });
  a.write();
  assert.deepEqual(createSave(s).data, a.data, '再讀一次不會又搬');
});

test('破兩座墓與破三座墓的紀錄分開記', () => {
  const s = box();
  const a = createSave(s);
  a.finish({ wave: 8, kills: 1, time: 700, win: true, tombs: 2 });
  assert.deepEqual([a.data.best.two, a.data.best.time], [700, 0]);
  a.passTwo(800);
  a.passTwo(650);
  assert.deepEqual(a.finish({ wave: 8, kills: 1, time: 900, win: true, tombs: 3 }), ['time']);
  const b = createSave(s).data.best;
  assert.deepEqual([b.two, b.time, b.wins], [650, 900, 2]);
});

test('帶哪兩個名：新的自動補進空格，滿了要自己選；再點帶著的就對調', () => {
  const s = box();
  const a = createSave(s);
  for (const id of ['toll', 'edict', 'seize']) a.take(id);
  assert.deepEqual(a.data.carry, ['toll', 'edict']);
  a.bring('seize');
  assert.deepEqual(a.data.carry, ['edict', 'seize']);
  a.bring('edict');
  assert.deepEqual(a.data.carry, ['seize', 'edict']);
  a.bring('沒有的名');
  assert.deepEqual(createSave(s).data.carry, ['seize', 'edict']);
  assert.deepEqual(normalize({ v: 3, names: ['toll'], carry: ['edict', 'toll', 'toll'] }).carry, ['toll']);
  assert.deepEqual(normalize({ v: 3, names: ['toll'], carry: [] }).carry, []);
});

test('圖錄：規則裡有的都在，沒見過的不透露名稱，只列這個版本玩得到的', async () => {
  const { codexPages } = await import('../src/ui/codex.js');
  const { TOMB_COUNT, playable, NAMES } = await import('../src/ui/names.js');
  const { RELICS, COMBOS, KINDS, ROOMS, CORES, TORN } = await import('../src/sim/index.js');
  const none = codexPages({ relics: {}, combos: {}, kinds: {}, rooms: {} }, [], emptyMeta()).filter((p) => p.id !== 'words'); // 「名牌」頁照故事規格寫明去撕誰，另外在 story.test.mjs 檢查
  const tables = [RELICS, COMBOS, { ...NAMES, ...ARTS, ...TORN }, KINDS, ROOMS, CORES];
  none.forEach((p, i) => assert.deepEqual(p.items.map((o) => o.id), Object.keys(tables[i]).filter(playable), p.name));
  for (const p of none) {
    assert.equal(p.got, 0);
    for (const o of p.items) {
      assert.equal(o.name, '？');
      assert.ok(o.desc.length > 4);
      const real = tables[none.indexOf(p)][o.id];
      assert.ok(!o.desc.includes(real.name), `${o.id} 洩漏名稱`);
    }
  }
  const all = (t) => Object.fromEntries(Object.keys(t).map((k) => [k, 1]));
  const full = codexPages({ relics: all(RELICS), combos: all(COMBOS), kinds: all(KINDS), rooms: all(ROOMS), cores: all(CORES), torn: all(TORN) }, Object.keys(NAMES), { ...emptyMeta(), owned: { stele: 1, ...all(LOTS) } }).filter((p) => p.id !== 'words');
  for (const p of full) {
    assert.equal(p.got, p.items.length);
    assert.equal(new Set(p.items.map((o) => o.icon.replace(/class="ico [^"]*"/, ''))).size, p.items.length, `${p.name} 圖示重複`);
    for (const o of p.items) assert.ok(o.name && o.desc, o.id);
  }
  if (TOMB_COUNT < 3) for (const word of ['無名王', '無面', '拾名鬼', '鏡廊', '崩階']) assert.ok(!JSON.stringify([none, full].flat().map((p) => p.items.map((o) => [o.name, o.desc, o.tag]))).includes(word), word);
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

test('頭目每一招都有一句怎麼躲，短到舉手時讀得完；水淺時不教水深', async () => {
  const { dodgeOf } = await import('../src/ui/names.js');
  const { MOVES } = await import('../src/sim/index.js');
  for (const id in MOVES) assert.ok(dodgeOf(id) && dodgeOf(id).length <= 14, `${id} ${dodgeOf(id)}`);
  const l = createLessons(['move'], () => {});
  const g = world({ room: { id: 'flood', t: 0 }, water: { deep: false, rising: false } });
  l.update(g, [], 1 / 60);
  assert.equal(l.current, null);
  g.water.rising = true;
  l.update(g, [], 1 / 60);
  assert.equal(l.current, 'flood');
  g.water.rising = false;
  l.update(g, [], 1 / 60);
  assert.equal(l.current, null);
});

test('存點：打過王就記，更深的不被蓋掉，壞資料丟掉，獲勝後作廢、接著打的不算最快紀錄', () => {
  const s = box();
  const a = createSave(s);
  assert.equal(a.data.camp, null);
  const two = { tomb: 2, relics: ['fork'], names: ['toll'], taken: ['toll'], t: 200, kills: 90 };
  a.pitch(two);
  assert.deepEqual(createSave(s).data.camp, two);
  a.pitch({ ...two, tomb: 3 });
  a.pitch(two);
  assert.equal(createSave(s).data.camp.tomb, 3);
  a.finish({ win: false });
  assert.equal(a.data.camp.tomb, 3);
  a.finish({ win: true, time: 100, timed: false });
  assert.equal(createSave(s).data.camp, null);
  assert.equal(a.data.best.wins, 1);
  assert.equal(a.data.best.time, 0);
  for (const camp of [{ tomb: 9 }, 'x', [], { relics: [] }]) assert.equal(normalize({ camp }).camp, null);
});

test('v3 轉到 v4：名、紀錄、存點都在，老玩家送一筆殘字而且只送一次', () => {
  const camp = { tomb: 3, relics: ['fork'], names: ['toll', 'edict'], taken: ['toll', 'edict'], t: 500, kills: 300 };
  const old = { ...defaults(), v: 3, names: ['toll', 'edict'], carry: ['edict', 'toll'], best: { runs: 25, wins: 0, wave: 8, kills: 300, time: 0, bell: 210, two: 505 }, camp, last: [['fork']] };
  delete old.meta;
  const s = box({ [KEY]: JSON.stringify(old) });
  const a = createSave(s);
  assert.equal(a.recovered, false);
  assert.deepEqual(a.data, { ...old, v: 4, meta: { ...emptyMeta(), coins: 460, total: 460 } }); // 30×10＋80×2
  a.lesson('move');
  assert.equal(createSave(s).data.meta.coins, 460);
  assert.equal(normalize({ ...defaults(), v: 3 }).meta.coins, 0); // 沒玩過就沒有
});

test('殘字：入帳、刻、帶上都立刻寫檔', () => {
  const s = box();
  const a = createSave(s);
  assert.equal(a.earn(-5), 0);
  assert.equal(a.earn(NaN), 0);
  assert.equal(a.buy('digger'), false);
  const cost = priceOf(emptyMeta(), 'digger');
  assert.equal(a.earn(cost + 7), cost + 7);
  assert.equal(createSave(s).data.meta.coins, cost + 7);
  assert.equal(a.buy('digger'), true);
  assert.equal(a.buy('digger'), false);
  for (const id of ['nothing', 'toString', '__proto__']) assert.equal(a.buy(id), false);
  assert.deepEqual(createSave(s).data.meta, { coins: 7, total: cost + 7, owned: { digger: 1 }, start: 'digger' });
  assert.equal(a.wear('digger'), null);
  assert.equal(a.wear('arson'), null); // 沒買
  assert.equal(a.wear('toString'), null);
  assert.equal(a.wear('digger'), 'digger');
  assert.equal(createSave(s).data.meta.start, 'digger');
  a.setting('music', 0.1);
  assert.equal(a.data.meta.coins, 7);
});

test('mercy：第一次什麼都買不起才補，剛好補到買得起', () => {
  const a = createSave(box());
  const low = nextGoal(emptyMeta());
  a.earn(low.cost - 3);
  assert.equal(a.mercy(), 3);
  assert.equal(a.mercy(), 0);
  assert.equal(a.buy(low.id), true);
  assert.equal(a.mercy(), 0); // 刻過就不補
});

test('壞掉的養成資料擋得住', () => {
  const m = normalize({ v: 4, meta: { coins: -5, total: 'x', owned: { hp: 99, roll: -1, pick: 0.5, digger: 1, hack: 3, revive: '1' }, start: 'arson' } }).meta;
  assert.deepEqual(m, { coins: 0, total: 0, owned: { hp: ITEMS.hp.costs.length, digger: 1 }, start: null });
  for (const meta of [null, 3, [], 'x', { owned: [], start: {} }]) assert.deepEqual(normalize({ v: 4, meta }).meta, emptyMeta());
  assert.equal(normalize({ v: 4, meta: { coins: 12.7 } }).meta.total, 12);
});

test('存點記得起手與未亡用掉了沒', () => {
  const s = box();
  const a = createSave(s);
  const camp = { tomb: 2, relics: [], names: ['toll'], taken: ['toll'], t: 1, kills: 1 };
  a.pitch({ ...camp, start: 'grudge', revive: true });
  assert.deepEqual(createSave(s).data.camp, { ...camp, start: 'grudge', revive: true });
  a.pitch({ ...camp, start: null, revive: false });
  assert.deepEqual(createSave(s).data.camp, camp);
  assert.equal(normalize({ camp: { ...camp, start: 'hp' } }).camp.start, undefined);
});

test('刻到的招：有空格就直接帶上，跟名一起選，存得回來；不算奪來的名', () => {
  const s = box();
  const a = createSave(s);
  a.take('toll');
  assert.equal(a.buy('stele'), false); // 買不起
  a.earn(1e4);
  assert.equal(a.buy('stele'), true);
  assert.deepEqual(a.data.carry, ['toll', 'stele']);
  assert.deepEqual(a.data.names, ['toll']);
  assert.equal(a.take('stele'), false); // 不可混進奪來的名
  a.take('edict');
  assert.deepEqual(a.pool(), ['toll', 'edict', 'stele']);
  assert.deepEqual(a.data.carry, ['toll', 'stele']);
  a.bring('edict');
  assert.deepEqual(a.data.carry, ['stele', 'edict']);
  a.setting('music', 0.3); // 設定會整份重整一次
  const b = createSave(s);
  assert.deepEqual(b.data.carry, ['stele', 'edict']);
  assert.deepEqual(b.data.names, ['toll', 'edict']);
  const full = createSave(box());
  for (const id of ['toll', 'edict']) full.take(id);
  full.earn(1e4);
  full.buy('stele');
  assert.deepEqual(full.data.carry, ['toll', 'edict']); // 兩格滿了就不搶
  assert.deepEqual(normalize({ v: 4, names: ['toll', 'stele'], carry: ['stele', 'toll'] }).carry, ['toll']); // 沒刻過不能帶
  assert.deepEqual(normalize({ v: 4, names: ['stele'] }).names, []);
});

test('刻開的裝備：沒撿過的列在 fresh；〈掌與索〉要先有無名王的名', () => {
  const a = createSave(box());
  a.earn(1e4);
  assert.deepEqual(a.fresh(), []);
  a.buy('storm');
  assert.deepEqual(a.fresh(), ['ward', 'shell']);
  a.see('relics', 'ward');
  assert.deepEqual(a.fresh(), ['shell']);
  assert.equal(a.buy('grasp'), false);
  a.take('seize');
  assert.equal(a.buy('grasp'), true);
  assert.deepEqual(a.fresh(), ['shell', 'maw', 'return']);
});

test('存點記得帶著的招', () => {
  const s = box();
  const camp = { tomb: 2, relics: ['ward'], names: ['stele', 'toll'], taken: ['toll'], t: 1, kills: 1 };
  createSave(s).pitch(camp);
  assert.deepEqual(createSave(s).data.camp, camp);
});

test('流派核心：選過的記得住，存點接著打時還在；舊存點沒有核心也讀得進來', async () => {
  const { CORES } = await import('../src/sim/data.js');
  const s = box();
  const a = createSave(s);
  assert.deepEqual(a.unseen().cores, Object.keys(CORES));
  assert.equal(a.see('cores', 'solo'), true);
  a.carry(['fork', 'solo']);
  assert.deepEqual(a.unseen().cores, Object.keys(CORES).filter((id) => id !== 'solo'));
  assert.deepEqual(a.recent(), ['fork', 'solo']);
  const camp = { tomb: 2, relics: ['fork'], names: ['toll'], taken: ['toll'], t: 1, kills: 1 };
  a.pitch({ ...camp, core: 'solo' });
  assert.equal(createSave(s).data.camp.core, 'solo');
  for (const core of [undefined, null, 'x', 'toString', 3]) assert.deepEqual(normalize({ camp: { ...camp, core } }).camp, camp);
  const full = { ...camp, relics: ['fork', 'rod', 'boots', 'hilt', 'cloak', 'mask', 'orb', 'beam', 'echo', 'hook', 'wave'] };
  assert.equal(normalize({ v: 4, camp: full }).camp.relics.length, 11); // 上限 8 件之前的存點，一件都不丟
});

test('撕來的菁英名：存點記得住，不認得的、同一招的、太多的都不收；舊存檔沒有也讀得進來', () => {
  const camp = { tomb: 2, relics: [], names: ['toll'], taken: ['toll'], t: 10, kills: 5 };
  assert.deepEqual(normalize({ v: 4, camp: { ...camp, torn: ['pounce', 'nope', 'bulwark', 'volley', 'brand'] } }).camp.torn, ['pounce', 'volley']);
  assert.equal('torn' in normalize({ v: 4, camp }).camp, false);
  assert.deepEqual(normalize({ v: 4 }).seen.torn, {});
  assert.deepEqual(normalize({ v: 4, seen: { torn: { volley: 2 } } }).seen.torn, { volley: 2 });
});

test('撕了菁英的名之後，提示句不再叫玩家用身上沒有的招', async () => {
  const { dodgeOf, hintOf, reword } = await import('../src/ui/names.js');
  const { KINDS, MOVES, SKILLS, TORN } = await import('../src/sim/index.js');
  const lines = [...Object.keys(KINDS), ...Object.keys(MOVES), 'grave', 'fall', 'blade', 'tile'].flatMap((id) => [hintOf(id), dodgeOf(id)]);
  for (const t of Object.values(TORN)) for (const line of lines) assert.ok(!reword(line, [t.id]).includes(SKILLS[t.skill].name), `${t.id}：${reword(line, [t.id])}`);
  assert.match(reword(hintOf('shield'), ['pounce']), /撲咬落在他身上/);
  assert.match(reword(hintOf('inkling'), ['volley']), /用唸彈先打死/);
  assert.equal(reword(hintOf('shield'), []), hintOf('shield'));
  for (const id in MOVES) for (const t in TORN) assert.ok(reword(dodgeOf(id), [t]).length <= 16, reword(dodgeOf(id), [t]));
});

test('存點記得哪個名是整張撕下的，只收身上有的；舊存點沒有這欄照讀', () => {
  const camp = { tomb: 2, relics: [], names: ['toll'], taken: ['toll'], t: 100, kills: 50, torn: ['pounce', 'volley'] };
  assert.deepEqual(normalize({ v: 4, camp: { ...camp, wholes: ['volley', 'hounds', 'nope'] } }).camp.wholes, ['volley']);
  assert.equal('wholes' in normalize({ v: 4, camp }).camp, false);
  assert.equal('wholes' in normalize({ v: 4, camp: { ...camp, torn: [], wholes: ['volley'] } }).camp, false);
  const save = createSave({ getItem: () => JSON.stringify({ v: 4, seen: { omens: { bones: 3 } } }), setItem() {} });
  assert.deepEqual(save.data.seen.omens, { bones: 3 });
  assert.equal(save.see('omens', 'dark'), true);
  assert.equal(save.see('omens', 'bones'), false);
  save.begin(); save.walk('dark'); save.walk('knell');
  assert.deepEqual(save.data.lately, ['dark', 'knell']);
  save.begin(); save.walk('guard');
  assert.deepEqual(save.data.lately, ['guard']);
  assert.deepEqual(normalize({ v: 4, lately: ['guard', 'nope'] }).lately, ['guard']);
});
