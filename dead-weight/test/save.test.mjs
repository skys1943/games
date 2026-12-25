import test from 'node:test';
import assert from 'node:assert/strict';
import { createSave, normalize, defaults, KEY, BAD_KEY } from '../src/save.js';
import { nearDrop, plateOf, totalsOf, wornOf } from '../src/ui/kit.js';
import { createLedger } from '../src/ui/ledger.js';
import { clampTag } from '../src/ui/place.js';
import { deathReport } from '../src/ui/tips.js';
import { createTutorial, STEPS } from '../src/ui/tutorial.js';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), m };
};

test('沒有存檔時用預設值', () => {
  const s = createSave(memory());
  assert.deepEqual(s.data, defaults());
  assert.equal(s.recovered, false);
});

test('設定寫入後重開還在', () => {
  const st = memory();
  const s = createSave(st);
  s.setting('music', 0.2);
  s.setting('flash', false);
  s.setting('quality', 'low');
  const again = createSave(st).data.settings;
  assert.equal(again.music, 0.2);
  assert.equal(again.flash, false);
  assert.equal(again.quality, 'low');
});

test('壞檔會備份，不當機', () => {
  for (const bad of ['{壞掉', 'null', '[]', '3', '{"settings":{}}']) {
    const st = memory({ [KEY]: bad });
    const s = createSave(st);
    assert.deepEqual(s.data, defaults());
    assert.equal(s.recovered, true);
    assert.equal(st.m.get(BAD_KEY), bad);
  }
});

test('比較新的版本先備份，再讀看得懂的欄位', () => {
  const st = memory({ [KEY]: JSON.stringify({ v: 9, best: { kills: 77 }, extra: 1 }) });
  const s = createSave(st);
  assert.equal(s.data.best.kills, 77);
  assert.equal(s.data.v, 2);
  assert.ok(st.m.has(BAD_KEY));
});

test('數值超出範圍或型別錯誤會被修正', () => {
  const d = normalize({
    v: 1,
    settings: { master: 9, music: -3, sfx: 'x', shake: NaN, flash: 'no', quality: 'ultra' },
    best: { kills: 'many', hit: 12 },
    seen: { kinds: { bone: 3, spear: 'x' }, gear: [] },
  });
  assert.equal(d.settings.master, 1);
  assert.equal(d.settings.music, 0);
  assert.equal(d.settings.sfx, 0.9);
  assert.equal(d.settings.shake, 1);
  assert.equal(d.settings.flash, true);
  assert.equal(d.settings.quality, 'auto');
  assert.deepEqual(d.best, { runs: 0, wins: 0, wave: 0, kills: 0, hit: 12, time: 0 });
  assert.deepEqual(d.seen.kinds, { bone: 3 });
});

test('最佳紀錄只往上，過關時間只往下', () => {
  const s = createSave(memory());
  assert.deepEqual(s.finish({ wave: 3, kills: 20, hit: 90 }), ['wave', 'kills', 'hit']);
  assert.deepEqual(s.finish({ wave: 2, kills: 25, hit: 50 }), ['kills']);
  assert.ok(s.finish({ wave: 6, kills: 60, hit: 200, time: 300, win: true }).includes('time'));
  assert.ok(!s.finish({ time: 400, win: true }).includes('time'));
  assert.deepEqual(s.data.best, { runs: 4, wins: 2, wave: 6, kills: 60, hit: 200, time: 300 });
});

test('見過的東西會記下來', () => {
  const st = memory();
  const s = createSave(st);
  assert.equal(s.see('kinds', 'bone'), true);
  assert.equal(s.see('kinds', 'bone'), false);
  s.see('gear', 'x');
  s.write();
  assert.deepEqual(createSave(st).data.seen, { kinds: { bone: 2 }, relics: {}, gear: { x: 1 } });
});

test('存不進去（無痕模式、空間滿）不當機', () => {
  const s = createSave({ getItem() { throw new Error('no'); }, setItem() { throw new Error('full'); } });
  assert.equal(s.setting('sfx', 0.1), 0.1);
  assert.equal(s.writable, false);
  assert.equal(createSave(undefined).setting('sfx', 0.3), 0.3);
});

const world = (x = 0, corpses = 1) => ({ player: { x, z: 0, flow: 0, charge: 0 }, enemies: [], corpses: Array(corpses).fill({}) });

test('教學依序走，做到才換下一句', () => {
  const log = [];
  const t = createTutorial({ step: 0, done: false }, (step, done) => log.push([step, done]));
  assert.equal(t.current.id, 'move');
  t.update(world(0), [], 0.1);
  t.update(world(0), [{ type: 'sweep' }, { type: 'hurl' }], 5);
  assert.equal(t.current.id, 'move', '還沒走就不換');
  for (let i = 1; i <= 8; i++) t.update(world(i * 0.5), [], 0.2);
  t.update(world(4), [], 1);
  assert.equal(t.current.id, 'sweep');
  const act = (events, corpses = 1) => {
    t.update(world(4, corpses), events, 0.1);
    t.update(world(4, corpses), [], 2);
  };
  act([{ type: 'sweep' }]);
  assert.equal(t.current.id, 'flow');
  act([{ type: 'sweep' }]);
  assert.equal(t.current.id, 'flow', '亂按不算順勢');
  act([{ type: 'flow', n: 1 }]);
  assert.equal(t.current.id, 'charge');
  const spin = world(4);
  Object.assign(spin.player, { act: 'charge', charge: 0.9 });
  t.update(spin, [], 0.1);
  assert.equal(t.current.id, 'charge', '還沒放開');
  act([]);
  assert.equal(t.current.id, 'hook');
  act([], 1);
  assert.equal(t.current.id, 'hook');
  act([{ type: 'hook' }], 2);
  assert.equal(t.current.id, 'yank');
  act([{ type: 'yank', full: false }], 2);
  assert.equal(t.current.id, 'yank', '空扯不算學會');
  act([{ type: 'yank', full: true }], 2);
  assert.equal(t.current.id, 'hurl');
  act([{ type: 'hurl' }], 1);
  assert.equal(t.current, null);
  assert.deepEqual(log.at(-1), [STEPS.length, true]);
});

test('同一句最多停 12 秒，之後時機對了才再出現', () => {
  const t = createTutorial({ step: 1, done: false }, () => {});
  const run = (g, seconds) => { for (let i = 0; i < seconds * 10; i++) t.update(g, [], 0.1); };
  run(world(), 11);
  assert.equal(t.visible, true);
  run(world(), 2);
  assert.equal(t.visible, false);
  run(world(), 20);
  assert.equal(t.visible, false, '沒有敵人，不用提醒怎麼掃');
  run({ ...world(), enemies: [{}] }, 1);
  assert.equal(t.visible, true);
});

test('教學做完就不再出現，做一半會接著', () => {
  assert.equal(createTutorial({ step: 0, done: true }, () => {}).current, null);
  assert.equal(createTutorial({ step: 5, done: false }, () => {}).current.id, 'yank');
  assert.equal(createTutorial({ step: 99, done: false }, () => {}).current, null);
});

const fight = (over = {}) => ({ t: 1, phase: 'play', player: { x: 0, z: 0, act: 'idle', weight: 1 }, corpses: [{ id: 1, kind: 'bone', name: '第一個', forever: true }], ...over });

test('帳本：掛過誰最多、最大一擊用誰打、致命那一招', () => {
  const l = createLedger();
  const g = fight();
  l.before(g);
  g.corpses.push({ id: 2, kind: 'spear' }, { id: 3, kind: 'spear' }, { id: 4, kind: 'fire' });
  l.after(g, [{ type: 'hit', dmg: 20, source: 'sweep' }]);
  assert.deepEqual(l.summary().best, { dmg: 20, kind: 'bone', name: '第一個' });
  l.before(g);
  g.corpses.pop(); // 打完就碎了，還是要算他打的
  l.after(g, [{ type: 'hit', dmg: 50, source: 'slam' }, { type: 'warn', kind: 'spear', move: 'thrust' }]);
  l.after(g, [{ type: 'burst', kind: 'bloat' }, { type: 'hit', dmg: 90, source: 'burst' }, { type: 'dead', by: 'spear' }]);
  const s = l.summary();
  assert.deepEqual(s.most, { kind: 'spear', n: 2 });
  assert.equal(s.best.kind, 'bloat');
  assert.deepEqual(s.killer, { by: 'spear', move: 'thrust' });
});

test('死因建議只講玩家真的做過的事', () => {
  for (let runs = 0; runs < 6; runs++) {
    assert.doesNotMatch(deathReport('spear', { runs, doing: {} }).tip, /掃完/);
    assert.doesNotMatch(deathReport('bone', { runs, doing: { still: true } }).tip, /掃完|累|太重/);
  }
  assert.match(deathReport('spear', { doing: { swing: true } }).tip, /掃完/);
  assert.equal(deathReport('poison').kind, 'bloat');
});

test('名牌夾在畫面內，也不壓到按鈕', () => {
  const area = { left: 8, top: 8, right: 836, bottom: 382 };
  const button = { left: 700, top: 260, right: 830, bottom: 380 };
  assert.deepEqual(clampTag(-300, 900, 100, 40, [], area), { x: 8, y: 342 });
  assert.deepEqual(clampTag(300, 100, 100, 40, [button], area), { x: 300, y: 100 });
  for (const [x, y] of [[720, 300], [900, 500], [650, 350], [780, 240]]) {
    const p = clampTag(x, y, 100, 40, [button], area);
    assert.ok(p.x >= 8 && p.x + 100 <= 836 && p.y >= 8 && p.y + 40 <= 382);
    assert.ok(p.x + 100 <= button.left || p.x >= button.right || p.y + 40 <= button.top || p.y >= button.bottom, JSON.stringify(p));
  }
});

test('第一版存檔升級：原有進度都在，贏過的人直接開到第二重', () => {
  const v1 = {
    v: 1,
    settings: { master: 0.4, music: 0.1, sfx: 0.6, shake: 0.5, flash: false, numbers: false, quality: 'mid' },
    tutorial: { step: 6, done: true },
    best: { runs: 12, wins: 1, wave: 6, kills: 140, hit: 800, time: 333 },
    seen: { kinds: { bone: 90 }, relics: { guillotine: 2 }, gear: { barbs: 1 } },
  };
  const st = memory({ [KEY]: JSON.stringify(v1) });
  const s = createSave(st);
  const { v, meta, story, ...rest } = s.data;
  const { v: old, ...kept } = v1;
  assert.equal(v, 2);
  assert.equal(old, 1);
  assert.deepEqual(rest, kept);
  assert.deepEqual(meta, { heat: 1, heatMax: 2, crypt: null });
  assert.deepEqual(story, { intro: false });
  assert.equal(s.recovered, false);
  assert.ok(!st.m.has(BAD_KEY));
  s.write();
  assert.equal(JSON.parse(st.m.get(KEY)).v, 2);
});

test('墓窖、重數、看過開場會存起來；壞掉的墓窖當成空的', () => {
  const st = memory();
  const s = createSave(st);
  s.intro();
  s.meta({ heatMax: 3, heat: 2, crypt: { kind: 'bone', relic: 'guillotine', name: '監斬官 烏剌', level: 3, trips: 1, affixes: [{ id: 'sweep', v: 0.4 }] } });
  const again = createSave(st).data;
  assert.equal(again.story.intro, true);
  assert.equal(again.meta.heat, 2);
  assert.equal(again.meta.crypt.name, '監斬官 烏剌');
  assert.equal(again.meta.crypt.affixes[0].id, 'sweep');
  s.meta({ crypt: { kind: '不存在' } });
  assert.equal(createSave(st).data.meta.crypt, null);
});

test('吊牌：跟身上同一格比較；五波模式的裝備 id 也能用', () => {
  const g = { player: { gear: ['barbs'] }, corpses: [], near: { id: 5 }, drops: [{ id: 5, gear: { id: 'x', name: '割麥人的 犬鏈', slot: 'chain', tier: 'bloody', relic: null, level: 1, affixes: [{ id: 'sweep', v: 0.2 }] } }] };
  const worn = wornOf(g);
  assert.equal(worn.chain.name, '倒刺鏈');
  assert.equal(worn.hook, null);
  const drop = nearDrop(g);
  const p = plateOf(drop.gear, worn.chain);
  assert.equal(p.versus, '倒刺鏈');
  assert.ok(p.lines.some((l) => l.sign === -1 && l.text.includes('倒刺鏈')), '會失去名器效果要講');
  assert.ok(p.lines.some((l) => l.sign === 1 && l.text === '掃的傷害 +20%'));
  g.player.gears = { chain: drop.gear };
  assert.deepEqual(totalsOf(g), ['掃的傷害 +20%']);
  assert.equal(nearDrop({ near: null }), null);
});
