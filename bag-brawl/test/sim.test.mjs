import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/sim.js';
const { createSim, newGame, step, compute, place, unplace, HZ } = S;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m || ''} ${a} ≠ ${b}`);
const bare = (size = 0) => { const g = newGame(); g.bag = []; g.stash = []; g.size = size; return g; };
const put = (g, type, x, y, r = 0, o = {}) => { const it = { ...S.makeItem(g, type, 1, 0, () => 0), x, y, r, ...o }; g.bag.push(it); return it; };
const w = (g, it) => compute(g).items.find(i => i.id === it.id);

test('旋轉四次回到原形，且不會轉出負座標', () => {
  for (const type of Object.keys(S.TYPES)) {
    const key = c => c.map(String).sort().join('|');
    for (let r = 0; r < 4; r++) assert.ok(S.cellsOf({ type }, r).flat().every(v => v >= 0));
    assert.equal(key(S.cellsOf({ type }, 4)), key(S.cellsOf({ type }, 0)));
  }
});
test('超出背包放不進去，且狀態不變', () => {
  const s = createSim(), before = JSON.stringify(s.g);
  assert.equal(place(s, s.g.bag[0].id, 0, 3, 0), false); assert.equal(JSON.stringify(s.g), before);
});
test('蓋到別的裝備時，被蓋到的退回暫存區，總數不變', () => {
  const s = createSim(), sword = s.g.bag[0], dagger = s.g.stash.find(i => i.type === 'dagger');
  assert.ok(place(s, dagger.id, 2, 1, 0)); assert.deepEqual(s.g.bag.map(i => i.id), [dagger.id]); assert.ok(s.g.stash.some(i => i.id === sword.id)); assert.equal(s.g.bag.length + s.g.stash.length, 5);
});
test('隨機亂擺 3000 次：不重疊、不遺失、不重複', () => {
  const s = createSim(newGame(), 3); s.g.size = 3; for (const t of Object.keys(S.TYPES)) s.g.stash.push(S.makeItem(s.g, t, 1, 0, s.rnd));
  const all = [...s.g.bag, ...s.g.stash].map(i => i.id).sort().join();
  for (let n = 0; n < 3000; n++) {
    const list = [...s.g.bag, ...s.g.stash], it = list[(s.rnd() * list.length) | 0];
    if (s.rnd() < 0.1) unplace(s, it.id); else place(s, it.id, (s.rnd() * 8) | 0, (s.rnd() * 6) | 0, (s.rnd() * 4) | 0);
    const cells = s.g.bag.flatMap(i => S.cellsOf(i).map(([a, b]) => `${i.x + a},${i.y + b}`)); assert.equal(new Set(cells).size, cells.length);
    assert.equal([...s.g.bag, ...s.g.stash].map(i => i.id).sort().join(), all);
  }
});
test('磨刀石：貼著有效且可疊加，斜角無效', () => {
  const g = bare(), a = put(g, 'sword', 1, 0), base = w(g, a).dmg;
  put(g, 'whet', 2, 3); near(w(g, a).dmg, base, '斜角'); g.bag[1].y = 2; near(w(g, a).dmg, base * 1.15); put(g, 'whet', 0, 0); near(w(g, a).dmg, base * 1.3);
});
test('毒藥只影響同一欄的下方', () => {
  const g = bare(), a = put(g, 'dagger', 1, 2), p = put(g, 'poison', 1, 0); assert.ok(w(g, a).poison > 0);
  p.x = 2; assert.equal(w(g, a).poison, 0); p.x = 1; p.y = 3; a.y = 0; assert.equal(w(g, a).poison, 0);
});
test('同屬性寶石不疊加；浸染後再貼同屬性 ×1.5', () => {
  const g = bare(), a = put(g, 'sword', 1, 0); put(g, 'fire', 0, 0); const one = w(g, a).el.fire; put(g, 'fire', 0, 1); near(w(g, a).el.fire, one);
  a.elem = 'fire'; near(w(g, a).el.fire, one * 1.5); g.bag.length = 1; near(w(g, a).el.fire, 1);
});
test('箭袋讓弓變快，鈴鐺只連動相鄰武器', () => {
  const g = bare(3), b = put(g, 'bow', 0, 0), cd = w(g, b).cd; put(g, 'quiver', 2, 0); assert.ok(w(g, b).cd < cd);
  const bell = put(g, 'bell', 2, 2); put(g, 'dagger', 5, 0); assert.deepEqual(compute(g).items.find(i => i.id === bell.id).ring, [b.id]);
});
test('位置詞綴：角落、空格、同排、相鄰', () => {
  const g = bare(1), a = put(g, 'dagger', 0, 0, 0, { aff: [{ k: 'corner', v: 30 }] }), T = S.TYPES.dagger;
  near(w(g, a).dmg, T.dmg * 1.3); a.x = 2; near(w(g, a).dmg, T.dmg);
  a.aff = [{ k: 'lonely', v: 5 }]; near(w(g, a).dmg, T.dmg * 1.25, '頂邊的匕首周圍 5 個空格');
  a.aff = [{ k: 'row', v: 10 }]; put(g, 'sword', 5, 0); near(w(g, a).dmg, T.dmg * 1.1);
  a.aff = [{ k: 'neigh', v: 10 }]; put(g, 'helm', 0, 0); near(w(g, a).cd, T.cd / 1.1);
});
test('浸染滿 30 分鐘才成立，寶石還在，之後貼別種寶石不會改變', () => {
  const s = createSim(bare()); const a = put(s.g, 'sword', 1, 0), f = put(s.g, 'fire', 0, 0); S.refresh(s); s.noProgress = true;
  for (let i = 0; i < (S.INFUSE - 5) * HZ; i++) step(s); assert.equal(S.find(s.g, a.id).elem, null);
  for (let i = 0; i < 10 * HZ; i++) step(s); assert.equal(a.elem, 'fire'); assert.ok(S.find(s.g, f.id));
  f.type = 'ice'; S.refresh(s); S.offline(s, 8 * 3600); assert.equal(a.elem, 'fire');
});
test('傳承：一半熟練度，舊裝消失，不同種或上鎖不行', () => {
  const s = createSim(), g = s.g, a = g.bag[0], b = S.makeItem(g, 'sword', 5, 1, s.rnd); g.stash.push(b); a.xp = 1000;
  assert.equal(S.inherit(s, a.id, g.stash[0].id), false); a.lock = true; assert.equal(S.inherit(s, a.id, b.id), false); a.lock = false;
  assert.ok(S.inherit(s, a.id, b.id)); assert.equal(b.xp, 500); assert.equal(S.find(g, a.id), undefined);
});
test('暫存區滿了：養過和上鎖的不會被自動分解', () => {
  const s = createSim(bare()), g = s.g; for (let i = 0; i < S.STASH; i++) g.stash.push({ ...S.makeItem(g, 'dagger', 1, 0, s.rnd), xp: i % 2 ? 0 : 100, lock: i % 2 === 1 });
  const ids = g.stash.map(i => i.id); for (let i = 0; i < 50; i++) S.addDrop(s, S.makeItem(g, 'sword', 90, 1, s.rnd));
  for (const id of ids) assert.ok(S.find(g, id)); assert.equal(g.stash.length, S.STASH); assert.ok(g.mat > 0);
});
test('強化不能超過最高層、材料不足不能強化', () => {
  const s = createSim(), it = s.g.bag[0]; s.g.mat = 1e6; assert.equal(S.upgrade(s, it.id), false); s.g.best = 3; assert.ok(S.upgrade(s, it.id)); s.g.mat = 0; assert.equal(S.upgrade(s, it.id), false); assert.equal(it.ilvl, 2);
});
test('打輸退回前一層且不掉裝備；背包全空也不會卡死', () => {
  const s = createSim(); s.g.stage = s.g.best = 30; const ids = s.g.bag.map(i => i.id); for (let i = 0; i < 60 * HZ && !s.g.failed; i++) step(s);
  assert.equal(s.g.failed, 30); assert.equal(s.g.stage, 29); for (const id of ids) assert.ok(S.find(s.g, id));
  const e = createSim(bare()); for (let i = 0; i < 300 * HZ; i++) step(e); assert.equal(e.g.stage, 1);
});
test('首次打贏王擴充一次，重打不再擴充', () => {
  const s = createSim(); s.g.stage = s.g.best = 10; s.g.bag[0].ilvl = 120; S.refresh(s); while (s.g.stage === 10) step(s); assert.equal(s.g.size, 1);
  s.g.stage = 10; s.mobs = []; s.wave = 0; while (s.g.stage === 10) step(s); assert.equal(s.g.size, 1);
});
test('離線：上限 8 小時、不推進層數、暫存區不爆、數值有限', () => {
  const s = createSim(newGame(), 5), st = s.g.stage, r = S.offline(s, 99 * 3600);
  assert.equal(r.sec, S.OFFLINE_MAX); assert.equal(s.g.stage, st); assert.ok(s.g.stash.filter(i => i.rar < 3).length <= S.STASH_RARE); assert.ok(r.kills > 0 && Number.isFinite(s.g.mat)); assert.ok(r.levels > 0);
});
test('存檔往返後結果一致', () => {
  const s = createSim(newGame(), 9); for (let i = 0; i < 120 * HZ; i++) step(s); near(compute(JSON.parse(JSON.stringify(s.g))).power, compute(s.g).power);
});
test('只有近戰武器也能清光後排的怪', () => {
  const s = createSim(newGame(), 2); s.g.bag[0].ilvl = 30; S.refresh(s); for (let i = 0; i < 120 * HZ; i++) step(s); assert.equal(s.events.filter(e => e.type === 'rage').length, 0); assert.ok(s.g.best > 3);
});
test('第 1 層打輸不會進入練功狀態', () => {
  const s = createSim(bare()); for (let i = 0; i < 120 * HZ; i++) step(s); assert.ok(s.events.some(e => e.type === 'defeat')); assert.equal(s.g.failed, 0);
});
test('離線回來：武器、防具、寶石、輔助都留得到，且傳說優先於普通', () => {
  for (const best of [1, 40]) for (let k = 1; k <= 10; k++) {
    const s = createSim(newGame(), k); s.g.stage = s.g.best = best; s.g.bag[0].ilvl = best; for (let i = 0; i < 600; i++) S.addDrop(s, S.makeItem(s.g, Object.keys(S.TYPES)[(s.rnd() * 16) | 0], best, s.rnd() < 0.03 ? 3 : (s.rnd() * 3) | 0, s.rnd));
    const n = {}; for (const i of s.g.stash) n[S.TYPES[i.type].cat] = (n[S.TYPES[i.type].cat] || 0) + 1;
    for (const c of ['weapon', 'armor', 'gem', 'aux']) assert.ok(n[c] >= 1, `${best} 層種子 ${k} 缺 ${c}：${JSON.stringify(n)}`); assert.ok(s.g.stash.filter(i => i.rar >= 2).length >= 15);
  }
});
test('換裝比較：預估值等於真的換上去的結果，且不改動原狀態', () => {
  const s = createSim(newGame(), 4), g = s.g, it = S.makeItem(g, 'sword', 5, 2, s.rnd); g.stash.push(it); const before = JSON.stringify(g), [k] = S.swaps(g, it);
  assert.equal(k.o.type, 'sword'); assert.equal(JSON.stringify(g), before); assert.ok(place(s, it.id, k.x, k.y, k.r)); near(s.st.dps, k.st.dps); near(s.st.ehp, k.st.ehp); assert.ok(g.stash.includes(k.o));
  assert.equal(S.swaps(g, S.makeItem(g, 'armor', 1, 0, s.rnd)).length, 0);
});
test('原地旋轉：長劍在任何直放位置都能轉成橫的，不擠掉別人', () => {
  for (let x = 0; x < 5; x++) for (let y = 0; y < 2; y++) { const g = bare(), a = put(g, 'sword', x, y), to = S.rotated(g, a); assert.equal(to.r, 1, `${x},${y}`); assert.ok(S.fits(g, a, to.x, to.y, to.r)); }
  const g = bare(), a = put(g, 'sword', 4, 0); put(g, 'whet', 3, 1); const to = S.rotated(g, a); assert.equal(to.r, 1); assert.equal(S.overlaps(g, a, to.x, to.y, to.r).length, 0);
});
test('效果數值：與實際計算一致，位置詞綴會回報有沒有觸發', () => {
  const g = bare(), a = put(g, 'sword', 1, 0), base = w(g, a).dmg, m = put(g, 'whet', 2, 0, 0, { rar: 3, aff: [{ k: 'pow', v: 20 }, { k: 'corner', v: 30 }] }); let st = compute(g);
  near(w(g, a).dmg, base * (1 + 0.15 * S.effectOf(g, st, m).q)); assert.deepEqual(st.eff[m.id].act.map(v => +v.toFixed(2)), [0.2, 0]);
  const out = S.makeItem(g, 'whet', 1, 3, () => 0); out.aff = [{ k: 'pow', v: 20 }, { k: 'corner', v: 30 }]; near(S.effectOf(g, st, out).q, 1.75 * 1.2);
});
test('練功重打時掉寶率和推進時一樣；被自動分解的會回報是哪件、得到多少材料', () => {
  const rate = farm => { let kill = 0, drop = 0; for (let k = 1; k <= 4; k++) { const s = createSim(newGame(), k), g = s.g; g.stage = 9; g.best = 10; g.bag[0].ilvl = 60; g.failed = farm ? 10 : 0; g.failPow = 1e99; S.refresh(s); for (let i = 0; i < 900 * HZ; i++) { s.farmT = 0; if (!farm) g.stage = 9; step(s); for (const e of s.events) if (e.type === 'kill' && !e.m.boss) { kill++; drop += e.drops.length; for (const d of e.drops) if (!d.kept) assert.ok(d.lost && d.mat > 0); } s.events.length = 0; } } return drop / kill; };
  for (const r of [rate(true), rate(false)]) assert.ok(Math.abs(r - S.DROP) < 0.02, String(r));
});
test('拖到同形狀裝備上會自動對齊：任何方向、抓任何一格，都只換掉那一件', () => {
  for (const type of ['sword', 'axe', 'bow', 'staff', 'armor', 'dagger']) for (let r = 0; r < 4; r++) for (let r2 = 0; r2 < 4; r2++) {
    const g = bare(6), o = put(g, type, 2, 2, r); const it = { ...S.makeItem(g, type, 1, 0, () => 0), r: r2 };
    for (const [a, b] of S.cellsOf(o)) { const cx = o.x + a, cy = o.y + b, k = S.snap(g, it, cx, cy), c = S.cellsOf(it, k.r)[k.cell], key = (i, x, y, q) => S.cellsOf(i, q).map(([u, v]) => `${x + u},${y + v}`).sort().join('|'); assert.equal(key(it, cx - c[0], cy - c[1], k.r), key(o, o.x, o.y, o.r), `${type} ${r} ${r2}`); }
    assert.equal(S.snap(g, it, 0, 0), null);
  }
  const g = bare(); put(g, 'sword', 0, 0); assert.equal(S.snap(g, S.makeItem(g, 'whet', 1, 0, () => 0), 0, 0), null);
});
test('復原擺法：連續亂擺後逐步還原，成長保留、裝備不遺失、已分解的略過', () => {
  const s = createSim(newGame(), 8); s.g.size = 2; for (const t of Object.keys(S.TYPES)) s.g.stash.push(S.makeItem(s.g, t, 1, 0, s.rnd)); S.refresh(s);
  const key = () => S.snapshot(s.g).map(p => Object.values(p).join()).sort().join('|'), ids = () => [...s.g.bag, ...s.g.stash].map(i => i.id).sort().join(), all = ids(), hist = [];
  for (let n = 0; n < 300; n++) { const l = [...s.g.bag, ...s.g.stash], it = l[(s.rnd() * l.length) | 0], snap = S.snapshot(s.g), k = key(); if (place(s, it.id, (s.rnd() * 7) | 0, (s.rnd() * 6) | 0, (s.rnd() * 4) | 0)) hist.push([snap, k]); }
  s.g.bag[0].xp = 777; const grown = s.g.bag[0].id; while (hist.length) { const [snap, k] = hist.pop(); S.restore(s, snap); assert.equal(key(), k); assert.equal(ids(), all); } assert.equal(S.find(s.g, grown).xp, 777);
  const snap = S.snapshot(s.g), gone = s.g.bag[0].id; unplace(s, gone); S.salvage(s, gone); S.restore(s, snap); assert.equal(S.find(s.g, gone), undefined);
});
test('傳說永遠不會被自動分解；稀有最多撐到 60 件', () => {
  const s = createSim(bare()), g = s.g; for (let i = 0; i < S.STASH; i++) g.stash.push({ ...S.makeItem(g, 'dagger', 1, 0, s.rnd), xp: 100 });
  const legends = []; for (let i = 0; i < 80; i++) { const d = S.makeItem(g, 'axe', 1, i % 2 ? 3 : 2, s.rnd); if (d.rar === 3) legends.push(d); S.addDrop(s, d); }
  for (const d of legends) assert.ok(g.stash.includes(d)); assert.ok(g.stash.filter(i => i.rar === 2).length <= S.STASH_RARE - S.STASH);
});
test('一鍵分解：跳過養過、上鎖、花過材料、換上會變強的', () => {
  const s = createSim(), g = s.g; g.stash = []; g.best = 10; const mk = (rar, lv, o = {}) => { const i = { ...S.makeItem(g, 'sword', lv, rar, () => 0), ...o }; g.stash.push(i); return i; };
  const up = mk(1, 10), bad = mk(0, 1), kept = [mk(0, 1, { xp: 100 }), mk(0, 1, { lock: true }), mk(0, 1, { paid: true }), mk(2, 1)]; S.refresh(s); assert.ok(S.better(s, up)); S.salvageBelow(s, 1);
  assert.ok(!g.stash.includes(bad)); for (const i of [up, ...kept]) assert.ok(g.stash.includes(i));
});
test('傳承：用掉背包裡的那把，暫存區的直接補進原位', () => {
  const s = createSim(), g = s.g, a = g.bag[0], b = S.makeItem(g, 'sword', 1, 1, s.rnd); g.stash.push(b); a.r = 1; a.x = 1; a.y = 2; a.xp = 1000; assert.ok(S.inherit(s, a.id, b.id));
  assert.deepEqual([b.x, b.y, b.r], [1, 2, 1]); assert.ok(g.bag.includes(b) && !g.stash.includes(b)); assert.ok(s.st.dps > 0);
});
test('背包內對調：同形狀互換位置，方向各自配合，暫存區不變', () => {
  const s = createSim(bare(2)), g = s.g, a = put(g, 'sword', 0, 0), b = put(g, 'sword', 2, 5, 1); put(g, 'whet', 1, 0); S.refresh(s); assert.ok(place(s, a.id, 2, 5, 1)); const p = id => { const i = S.find(g, id); return [i.x, i.y, S.cellsOf(i).length, S.cellsOf(i)[2][1]]; };
  assert.deepEqual(p(a.id), [2, 5, 3, 0]); assert.deepEqual(p(b.id), [0, 0, 3, 2]); assert.equal(g.stash.length, 0); assert.equal(g.bag.length, 3); assert.equal(g.swapped, undefined);
});
test('重洗先付錢、不套用；升級試算與實際花費一致', () => {
  const s = createSim(), g = s.g, it = { ...S.makeItem(g, 'sword', 1, 2, s.rnd) }; g.stash.push(it); g.best = 30; g.mat = 400; const old = JSON.stringify(it.aff), c = S.rerollCost(it), n = S.rollOffer(s, it.id); assert.equal(JSON.stringify(it.aff), old); near(g.mat, 400 - c); S.setAffixes(s, it.id, n); assert.deepEqual(it.aff, n);
  const p = S.upgradePlan(g, it), m = g.mat; while (S.upgrade(s, it.id)); assert.equal(it.ilvl, p.to); near(m - g.mat, p.cost); assert.ok(p.to > 2 && p.to < 30);
});

// ---------- 傳說、背包形狀、轉生 ----------
const L = { rar: 3 }, fight = (s, sec, fn) => { for (let i = 0; i < sec * HZ; i++) { step(s); for (const e of s.events) fn?.(e); s.events.length = 0; } };
test('每種裝備都有傳說效果', () => assert.deepEqual(Object.keys(S.LEGEND).sort(), Object.keys(S.TYPES).sort()));
test('傳說：匕首、磨刀石斜角、毒藥四向、弓空格、鎧甲', () => {
  let g = bare(1), a = put(g, 'dagger', 0, 0, 0, L); const cd = w(g, a).cd; put(g, 'dagger', 3, 0); put(g, 'dagger', 5, 0); near(w(g, a).cd, cd / 1.5);
  g = bare(1); a = put(g, 'sword', 1, 0); const d = w(g, a).dmg, m = put(g, 'whet', 2, 3); near(w(g, a).dmg, d); m.rar = 3; assert.ok(w(g, a).dmg > d * 1.2);
  g = bare(1); a = put(g, 'dagger', 0, 0); const p = put(g, 'poison', 4, 1); assert.equal(w(g, a).poison, 0); p.rar = 3; assert.ok(w(g, a).poison > 0);
  g = bare(1); a = put(g, 'bow', 0, 0, 0, L); const open = w(g, a).dmg; for (let y = 0; y < 3; y++) for (let x = 2; x < 7; x++) put(g, 'fire', x, y).rar = 0; near(open, w(g, a).dmg * 1.8 / 1.1);
  g = bare(2); a = put(g, 'sword', 0, 0); const b0 = w(g, a).dmg; put(g, 'armor', 4, 0, 0, L); put(g, 'helm', 4, 4); near(w(g, a).dmg, b0 * 1.1);
});
test('傳說長劍：吸收相鄰武器，與擺放順序無關', () => {
  const g = bare(1), v = put(g, 'axe', 1, 0), v0 = w(g, v), a = put(g, 'sword', 0, 0), a0 = w(g, a).dmg; a.rar = 3; const a1 = w(g, a), alone = a0 * 2.1; near(a1.dmg, alone + 0.5 * v0.dmg / v0.cd * a1.cd); near(w(g, v).cd, v0.cd * 1.2); g.bag.reverse(); near(w(g, a).dmg, a1.dmg);
});
test('傳說戰鬥效果都真的會觸發', () => {
  const g = bare(6), big = { ilvl: 4 }; g.stage = g.best = 20; g.failed = 0; put(g, 'axe', 0, 0, 0, { ...L, ...big }); put(g, 'ice', 2, 0, 0, L); put(g, 'bolt', 2, 1, 0, L); put(g, 'fire', 1, 2, 0, L); put(g, 'sword', 3, 0, 0, { ilvl: 8 }); put(g, 'quiver', 4, 0, 0, L); put(g, 'shield', 4, 2, 0, { ...L, ilvl: 60 }); put(g, 'vial', 6, 0, 0, L); put(g, 'bell', 3, 3, 0, L); put(g, 'staff', 6, 1, 0, big); put(g, 'armor', 7, 1, 0, { ilvl: 60, rar: 3 });
  const s = createSim(g, 4), seen = new Set(); let hum = 0, sh = 0, ids = new Set(s.st.riposte[0].ids); assert.ok(ids.size > 0); for (let i = 0; i < 40; i++) { g.stage = 21 + (i % 8); g.failed = 0; fight(s, 5, e => seen.add(e.type)); hum = Math.max(hum, s.hum); sh = Math.max(sh, s.shield); }
  for (const t of ['exec', 'freeze', 'boom', 'block']) assert.ok(seen.has(t), t); assert.ok(hum > 0 && hum <= 10); assert.ok(sh > 0 && sh <= s.st.hp * 0.3 + 1e-6);
});
test('頭盔：血越少打越痛；護盾先扣', () => {
  const dmg = hp => { const g = bare(1); put(g, 'sword', 0, 0); put(g, 'helm', 3, 0, 0, L); const s = createSim(g, 1); s.st.items.find(i => i.type === 'sword').crit = 0; s.hp = s.st.hp * hp; let d = 0; for (let i = 0; i < 200 && !d; i++) { step(s); s.hp = s.st.hp * hp; for (const e of s.events) if (e.type === 'fire') d = e.hits[0].d; s.events.length = 0; } return d; }; near(dmg(0.5), dmg(1) * 1.3);
});
test('每種背包形狀：每一階都能擴充，裝備不會掉出去或重疊', () => {
  for (const k of Object.keys(S.SHAPES)) { const g = bare(); g.shape = k; g.size = 0; const { W, H, has } = S.board(g); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (has(x, y)) put(g, 'fire', x, y);
    let n = S.board(g).n; assert.ok(n >= 30 && n <= 36, k + n); while (g.size < S.maxSize(g)) { S.grow(g); assert.ok(S.board(g).n > n); n = S.board(g).n; for (const i of g.bag) assert.ok(S.fits(g, i, i.x, i.y, 0), k + g.size); assert.equal(new Set(g.bag.map(i => i.x + ',' + i.y)).size, g.bag.length); } assert.ok(n >= 68 && n <= 76, k + n); }
});
test('形狀特性：缺格不能放、雙袋不相鄰、環形貼洞加成', () => {
  const g = bare(); g.shape = 'twin'; assert.equal(S.fits(g, { type: 'fire' }, 4, 0, 0), false); const a = put(g, 'dagger', 3, 0); put(g, 'whet', 5, 0); assert.equal(compute(g).links.length, 0); const d = w(g, a).dmg; put(g, 'dagger', 6, 2); near(w(g, a).dmg, d * 1.2);
  const r = bare(); r.shape = 'ring'; const b = put(r, 'dagger', 0, 0), d0 = w(r, b).dmg; assert.equal(S.fits(r, { type: 'fire' }, 3, 2, 0), false); b.x = 1; b.y = 0; near(w(r, b).dmg, d0 * 1.2);
});
const ready = (best = 80) => { const s = createSim(newGame(), 6); s.g.stage = s.g.best = best; s.g.mat = 999; s.g.stash.push({ ...S.makeItem(s.g, 'axe', best, 3, s.rnd), xp: 5000, elem: 'fire', inf: {} }); S.refresh(s); return s; };
test('轉生：條件不符不能轉，狀態不變', () => {
  const s = ready(49), k = JSON.stringify(s.g), ax = s.g.stash.at(-1).id; assert.equal(S.rebirth(s, [ax], 'box'), false); assert.equal(JSON.stringify(s.g), k);
  const t = ready(), all = t.g.stash.map(i => i.id); assert.equal(S.rebirth(t, all.slice(0, 2), 'box'), false); assert.equal(S.rebirth(t, [all[0]], 'twin'), false); assert.equal(S.rebirth(t, [-5], 'box'), false); assert.equal(t.g.best, 80);
});
test('轉生：只帶走選的，熟練度與浸染還在，其餘重來', () => {
  const s = ready(), ax = s.g.stash.at(-1), aff = JSON.stringify(ax.aff); s.g.perm.tal.room = 1; assert.ok(S.rebirth(s, [ax.id], 'cross')); const g = s.g, it = S.find(g, ax.id);
  assert.deepEqual([g.stage, g.best, g.mat, g.failed, g.shape, g.size, g.perm.n, g.perm.top], [1, 1, 0, 0, 'cross', 1, 1, 80]); assert.deepEqual([it.ilvl, it.xp, it.elem, it.rar], [1, 5000, 'fire', 3]); assert.equal(JSON.stringify(it.aff), aff); assert.ok(g.bag.includes(it));
  const ids = [...g.bag, ...g.stash].map(i => i.id); assert.equal(ids.length, 6); assert.equal(new Set(ids).size, 6); for (const i of g.bag) assert.ok(S.fits(g, i, i.x, i.y, i.r)); assert.ok(g.perm.codex.axe); assert.equal(g.perm.picks.length, 3); assert.ok(s.st.dps > 0); fight(s, 60);
});
test('天賦：選項存檔、逐一選完、上限有效、效果成立', () => {
  const s = ready(); S.rebirth(s, [], 'box'); const p = JSON.stringify(s.g.perm.picks[0]); assert.equal(JSON.parse(JSON.stringify(s.g)).perm.picks[0].length, 3); assert.equal(JSON.stringify(s.g.perm.picks[0]), p); while (s.g.perm.picks.length) assert.ok(S.chooseTalent(s, 0)); assert.equal(S.chooseTalent(s, 0), null);
  assert.equal(Object.values(s.g.perm.tal).reduce((a, b) => a + b), 3); const g = bare(1), a = put(g, 'sword', 0, 0), d = w(g, a).dmg; g.perm.tal.power = 2; near(w(g, a).dmg, d * 1.8); g.perm.n = 1; g.perm.tal.rush = 1; g.perm.top = 60; g.stage = 30; assert.equal(S.wavesOf(g), 2); g.stage = 31; assert.equal(S.wavesOf(g), S.WAVES);
});
test('舊存檔可以直接載入', () => { const o = JSON.parse(JSON.stringify(newGame())); delete o.shape; delete o.perm; o.best = o.stage = 12; o.stash.push(S.makeItem(o, 'bell', 3, 3, () => 0)); const s = createSim(Object.assign(newGame(), o)); assert.equal(s.g.perm.top, 12); assert.ok(s.g.perm.codex.bell); fight(s, 30); });
test('王的名字和外型每 60 層循環一次，兩者一致', () => {
  const kind = n => { const s = createSim(); s.g.stage = s.g.best = n; s.gap = 0; while (!s.mobs.length) step(s); return s.mobs[0].kind; };
  for (let n = 10; n <= 60; n += 10) { assert.equal(S.bossName(n), S.bossName(n + 60)); assert.equal(kind(n), kind(n + 60), String(n)); }
});
