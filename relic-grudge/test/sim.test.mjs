import test from 'node:test'; import assert from 'node:assert/strict';
import { rng, newGame, step, idle, revive, nextMap, autoTarget, refresh, DT } from '../src/sim.js';
import { rollItem, derive, compare, equipItem, unequip, maxTier, rollRarity } from '../src/loot.js';
import { field, fits } from '../src/map.js'; import { AFFIX, SLOTS, BAG, PLAYER, MOBS } from '../src/data.js';
import { parse, pack, load, save, toCode, fromCode, KEY } from '../src/save.js'; import { playMap } from './bot.mjs';
const run = (G, c, t) => { for (let i = 0; i < t / DT; i++) step(G, c, DT); };
// 清空場地，只留一隻站在玩家旁邊的怪
const arena = (type = 'soldier', d = 1.5) => { const G = newGame(5), m = G.mobs.find(m => m.type === type); G.mobs = [m]; Object.assign(m, { x: G.p.x + d, z: G.p.z, elite: false, hp: 1e6, max: 1e6, st: 'sleep' }); G.ev.length = 0; return [G, m]; };

test('詞綴數量、階級上限與部位都符合規則', () => {
  const r = rng(3); for (let i = 0; i < 4000; i++) { const rarity = i % 3, lv = 1 + i % 12, it = rollItem(r, { lv, rarity, id: 'x' }); const [lo, hi] = [[0, 0], [1, 2], [3, 5]][rarity];
    assert.ok(it.aff.length >= lo && it.aff.length <= hi); assert.equal(new Set(it.aff.map(a => a.k)).size, it.aff.length); for (const a of it.aff) { assert.ok(a.t <= maxTier(lv) && a.t >= 1); assert.ok(AFFIX[a.k].slots.includes(it.slot)); assert.ok(a.v > 0); } }
});
test('每個部位都有足夠詞綴可湊滿稀有裝備的下限', () => { for (const [s] of SLOTS) assert.ok(Object.values(AFFIX).filter(a => a.slots.includes(s)).length >= 3, s); });
test('稀有度加成會提高好裝備比例', () => { const n = b => { const r = rng(9); let c = 0; for (let i = 0; i < 9000; i++) c += rollRarity(r, b) === 2; return c; }; assert.ok(n(1) > n(0) * 1.6); });
test('換裝會交換背包位置，比較數字與實際換上後一致', () => {
  const G = newGame(1), it = rollItem(rng(4), { lv: 5, rarity: 2, slot: 'weapon', id: 'w' }), old = G.hero.equip.weapon, k = compare(G.hero.equip, it, 1); G.hero.bag.push(it);
  assert.ok(k.atk > 0); assert.ok(equipItem(G.hero, 'w')); assert.equal(G.hero.equip.weapon, it); assert.deepEqual(G.hero.bag, [old]);
  assert.ok(compare(G.hero.equip, old, 1).atk < 0);
});
test('背包滿時不能卸下，也撿不起來且裝備留在地上', () => {
  const G = newGame(1); for (let i = 0; i < BAG; i++) G.hero.bag.push(rollItem(rng(i), { lv: 1, rarity: 0, id: 'b' + i })); assert.equal(unequip(G.hero, 'weapon'), false); assert.ok(G.hero.equip.weapon);
  G.mobs = []; G.drops.push({ id: 999, x: G.p.x, z: G.p.z, item: rollItem(rng(2), { lv: 1, rarity: 1, id: 'd' }), age: 1 }); step(G, { ...idle(), pickNear: true }); assert.equal(G.drops.length, 1); assert.ok(G.ev.some(e => e.t === 'full'));
});
test('200 張隨機地圖：所有怪都走得到，出生點附近安全', () => { for (let s = 1; s <= 200; s++) { const G = newGame(s), f = field(G.map, G.p.x, G.p.z); assert.ok(G.mobs.some(m => m.boss)); for (const m of G.mobs) { assert.ok(f[(m.z | 0) * G.map.W + (m.x | 0)] > 0, `seed ${s}`); assert.ok(Math.hypot(m.x - G.p.x, m.z - G.p.z) > 9.5); } } });
test('點地面可以繞過障礙走到頭目間', () => { for (const s of [2, 5, 9, 13]) { const G = newGame(s), b = G.map.rooms.find(q => q.kind === 'boss'); G.mobs = []; const c = { ...idle(), go: { x: b.x + 0.5, z: b.z + 0.5 } }; run(G, c, 60); assert.ok(Math.hypot(G.p.x - b.x, G.p.z - b.z) < 2, `seed ${s}`); assert.ok(fits(G.map, G.p.x, G.p.z, 0.4)); } });
test('普攻、旋風斬、火球都會造成傷害', () => {
  for (const k of ['atk', 0, 1]) { const [G, m] = arena(); G.p.life = 1e6; const c = idle(); if (k === 'atk') c.atk = true; else c.sk[k] = true; run(G, c, 1); assert.ok(m.hp < m.max, String(k)); }
});
test('火球爆炸會波及旁邊的怪', () => { const [G, m] = arena('soldier', 4); const b = { ...m, id: 7777, x: m.x + 0.5, z: m.z + 1.2 }; G.mobs.push(b); step(G, { ...idle(), sk: [false, true, false, false], aim: { x: m.x, z: m.z } }); run(G, idle(), 0.8); assert.ok(m.hp < m.max && b.hp < b.max); });
test('魔力不足不能施法，普攻命中會回魔', () => { const [G, m] = arena(); G.p.mana = 1; G.st.mregen = 0; run(G, { ...idle(), sk: [false, true, false, false] }, 0.5); assert.equal(m.hp, m.max); assert.ok(G.ev.some(e => e.t === 'nomana')); run(G, { ...idle(), atk: true }, 0.4); assert.ok(G.p.mana > 1); });
test('翻滾前段無敵、之後會受傷，而且有冷卻', () => {
  const hit = t => { const [G, m] = arena('soldier', 1); m.st = 'wind'; m.atk = MOBS.soldier.attacks[0]; m.t = m.atk.wind; m.a = -Math.PI / 2; G.p.st = 'dodge'; G.p.t = t; const l = G.p.life; step(G, idle()); return l - G.p.life; };
  assert.ok(hit(0.05) <= 0); assert.ok(hit(0.3) > 0);
  const G = newGame(5); G.mobs = []; step(G, { ...idle(), dodge: true }); assert.equal(G.p.st, 'dodge'); run(G, idle(), 0.5); step(G, { ...idle(), dodge: true }); assert.equal(G.p.st, 'free'); run(G, idle(), PLAYER.dodge.cd); step(G, { ...idle(), dodge: true }); assert.equal(G.p.st, 'dodge');
});
test('重攻擊都有至少 0.6 秒預警', () => { for (const d of Object.values(MOBS)) for (const k of d.attacks) if (k.kind !== 'swing') assert.ok(k.wind + (k.kind === 'leap' ? 0.32 : 0) >= 0.6); });
test('死亡不掉裝備，復活後怪物數不變、血量回滿', () => { const [G, m] = arena(); G.p.life = 1; m.hp = 500; run(G, idle(), 4); assert.equal(G.p.st, 'dead'); assert.ok(G.ev.find(e => e.t === 'death').by); const eq = G.hero.equip.weapon; revive(G); assert.equal(G.p.st, 'free'); assert.equal(G.p.life, G.st.life); assert.equal(G.hero.equip.weapon, eq); assert.equal(m.hp, 500); assert.equal(m.st, 'sleep'); });
test('自動瞄準優先選搖桿方向上的怪', () => { const [G, m] = arena('soldier', 3); const b = { ...m, id: 8888, x: G.p.x - 4, z: G.p.z }; G.mobs.push(b); assert.equal(autoTarget(G, 0, 0, 9), m); assert.equal(autoTarget(G, -1, 0, 9), b); });
test('頭目必掉稀有裝備並開啟出口，下一張圖更難', () => { const G = newGame(6), b = G.mobs.find(m => m.boss); G.p.x = b.x - 1.5; G.p.z = b.z; G.mobs = [b]; b.hp = 1; run(G, { ...idle(), atk: true }, 1); assert.ok(G.portal); assert.ok(G.drops.some(d => d.item.rarity === 2)); nextMap(G); assert.equal(G.level, 2); assert.equal(G.hero.best, 2); assert.equal(G.portal, null); assert.ok(G.mobs.find(m => m.boss).max > b.max); });
test('存檔往返一致；壞檔會備份而不是讓遊戲壞掉', () => {
  const G = newGame(8); G.hero.bag.push(rollItem(rng(2), { lv: 3, rarity: 2, id: 'q' })); const mem = {}, st = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  assert.ok(save(st, G.hero, { mute: true })); assert.deepEqual(load(st).hero, JSON.parse(JSON.stringify(G.hero))); assert.deepEqual(fromCode(toCode(pack(G.hero, {}))).hero, JSON.parse(JSON.stringify(G.hero)));
  for (const bad of ['', '{', '{"v":1}', '{"v":1,"hero":{"level":1,"equip":{},"bag":[{"id":"a"}]}}']) { mem[KEY] = bad || ' '; assert.equal(load(st), null); assert.equal(mem[KEY + '-broken'], bad || ' '); } assert.equal(fromCode('亂打'), null); assert.equal(parse('null'), null);
  assert.ok(!save({ setItem() { throw new Error('滿了'); } }, G.hero, {}));
});
test('機器人能打完前兩張圖，不會卡住', () => { for (const s of [77, 154]) { const G = newGame(s); for (let i = 0; i < 2; i++) { assert.ok(playMap(G, 700).ok, `seed ${s} 圖 ${i + 1}`); nextMap(G); } } });
test('保底的第一把武器一定明顯比較強', () => { for (let s = 1; s <= 150; s++) { const G = newGame(s); G.kills = 2; const m = G.mobs.find(m => !m.boss && !m.elite); G.mobs = [m]; Object.assign(m, { x: G.p.x + 1.3, z: G.p.z, hp: 0.1 }); run(G, { ...idle(), atk: true }, 0.5); const d = G.drops.find(d => d.item.slot === 'weapon'); assert.ok(d, `seed ${s}`); assert.ok(compare(G.hero.equip, d.item, 1).atk >= 0.18, `seed ${s}`); } });
test('第一張圖的第一群怪不會用重攻擊', () => { for (let s = 1; s <= 60; s++) { const G = newGame(s), q = G.map.rooms[1]; for (const m of G.mobs) if (Math.abs(m.x - q.x) < q.w / 2 && Math.abs(m.z - q.z) < q.h / 2) assert.ok(m.gentle); } });
test('生命藥水每 10 殺補一瓶，魔力藥水每 20 殺補一瓶', () => { const G = newGame(3); G.p.pot = [0, 0]; const src = G.mobs.filter(m => !m.boss).slice(0, 20); const at = n => { G.mobs = src.slice(n - 10, n).map(m => Object.assign(m, { x: G.p.x + 1.2, z: G.p.z, hp: 0.01 })); run(G, { ...idle(), atk: true }, 0.6); return [...G.p.pot]; }; assert.deepEqual(at(10), [1, 0]); assert.deepEqual(at(20), [2, 1]); });
