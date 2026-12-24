// PROTOTYPE - NOT FOR PRODUCTION
// Question: 「這一世會變成什麼裝備？」能不能讓人想再轉生一次？
// Date: 2026-12-23
'use strict';
// 遊戲規則，全部跑在固定步進上。畫面效果放 fx，不影響結果。
const SAVE_KEY = 'reborn-as-gear-v1', HX = 230, BAG = 12, BOX = 6;
let fx = { nums: [], parts: [], ghosts: [], loots: [], bolts: [], shake: 0, msg: '', msgT: 0, flash: 0 };
const say = s => { fx.msg = s; fx.msgT = 3.5; };
const newLife = sp => ({
  species: sp, floor: 1, best: 1, kills: 0, spawned: 0, en: [], gold: 0, lifeT: 0, drops: 0, killsLife: 0, earned: 0,
  hero: { hp: 1e9, cd: 0.4, atkT: 9, hurtT: 9, deadT: 0, slowT: 0 },
  gear: { weapon: [], armor: [], trinket: [] }, belly: { n: 0, dmg: 0, hp: 0, aff: {}, seen: [] },
  bag: [], up: { dmg: 0, hp: 0, luck: 0 }, stT: { rage: 0, guard: 0, greed: 0 }, bestAff: null, rush: 1, walls: 0,
  art: 0, artK: 0, falls: 0, fame: 0, fameK: 0, cloak: { L: [], dmg: 0, hp: 0, all: 0, aff: {} },
});
function newGame() {
  return Object.assign({ t: 0, score: 0, gained: '', life: 1, stance: 'rage', souls: [null, null, null, null], box: [],
    codex: {}, auto: { eq: false, up: false, melt: 4, v: 2 }, eqOpen: false, seenA: false, seenS: false, fullN: 0, won: false, sci: false, rite: null, uid: 1, fused: 0 }, newLife('human'));
}
const isBoss = f => f % 10 === 0;
const bossKey = f => f % 100 === 0 ? 'wheel' : ['ferry', 'cerb', 'king', 'banshee', 'spider'][(f / 10 - 1) % 5];
const enemyHp = f => tune.enemy_hp * Math.pow(tune.enemy_growth, f - 1);
const enemyAtk = f => tune.enemy_atk * Math.pow(tune.enemy_growth, f - 1);
const need = () => isBoss(state.floor) ? 1 : state.species === 'mimic' ? Math.max(1, Math.round(tune.kills_per_floor * tune.mimic_kills)) : tune.kills_per_floor;
const upMult = l => Math.pow(tune.up_step, l) * Math.pow(tune.milestone, Math.floor(l / 10));
const upCost = k => Math.ceil(tune.up_cost * (k === 'luck' ? 2.5 * Math.pow(1.5, state.up.luck) : Math.pow(tune.up_growth, state.up[k])) * (state.species === 'human' ? tune.human_discount : 1));
const worn = () => state.souls.filter(Boolean);
function sets(list = worn()) {
  const sp = {}, tr = {};
  list.forEach(s => { sp[s.sp] = (sp[s.sp] || 0) + 1; tr[s.tr] = (tr[s.tr] || 0) + 1; });
  return { sp, tr, four: Object.keys(sp).length === 4, same: SP.find(k => sp[k] >= 3), mood: ST.find(k => tr[k] >= 3) };
}
const abilOf = (k, s = sets()) => (s.sp[k] || 0) * (s.same === k ? 2 : 1);
// 武器欄滿了以後多出來的手，改成武器傷害
const spareHands = (s = sets()) => Math.max(0, SPECIES[state.species].slots[0] + abilOf('bone', s) - tune.hand_max);
function slots() {
  const s = SPECIES[state.species].slots;
  return { weapon: Math.min(tune.hand_max, s[0] + abilOf('bone')), armor: s[1], trinket: s[2] };
}
// 人類靠打倒的怪、骷髏靠倒下的次數；史萊姆的成長在肚子裡，寶箱怪的在裝備等級上
const growth = () => state.species === 'human' ? 1 + state.art * tune.art_gain : state.species === 'bone' ? 1 + state.falls * tune.fall_gain : 1;
const fameNeed = () => Math.ceil(tune.fame_kills * Math.pow(tune.fame_growth, state.fame));
function train(n) { // 打倒 n 個敵人後的成長
  if (state.species === 'human') { state.artK += n; const up = Math.floor(state.artK / tune.art_kills); if (up > 0) { state.artK -= up * tune.art_kills; state.art += up; if (!quiet) pop(HX, 168, `武藝 ${state.art} 級`, '#ffd166', 20); } }
  if (state.species === 'mimic') { state.fameK += n; let up = 0; while (state.fameK >= fameNeed()) { state.fameK -= fameNeed(); state.fame++; up++; } if (up && !quiet) pop(HX, 168, `名聲 ${state.fame} 級`, '#ffd166', 20); }
}
function stats(gear = state.gear, belly = state.belly) {
  const s = sets(), a = { dmg: 0, hp: 0, crit: 0, cd: 0, spd: 0, gold: 0, luck: 0 }, sp = state.species;
  const add = (x, m = 1) => { if (x) a[x.k] += x.v * m; };
  let wd = 0, ah = 0, all = 0, soul = 1;
  gear.weapon.forEach((w, i) => { wd += w.dmg * (sp === 'bone' || i > 0 || sp === 'slime' ? tune.bone_share : 1); w.aff.forEach(x => add(x)); });
  gear.armor.forEach(w => { ah += w.hp; w.aff.forEach(x => add(x)); });
  gear.trinket.forEach(w => { all += w.all; w.aff.forEach(x => add(x)); });
  for (const k in belly.aff) a[k] += belly.aff[k];
  const cn = abilOf('slime', s), ck = state.cloak; // 披風：分解過的裝備留下一點能力
  if (cn) { wd += ck.dmg * 0.04 * cn; ah += ck.hp * 0.04 * cn; all += ck.all * 0.04 * cn; for (const k in ck.aff) a[k] += ck.aff[k] * 0.02 * cn; }
  let regen = tune.regen, hpM = 1, dM = 1, drop = 1, goldM = 1;
  worn().forEach(o => {
    soul *= o.p; add(o.aff);
    if (o.tr === 'rage') { a.crit += 8; a.cd += 40; }
    if (o.tr === 'guard') { hpM *= 1.3; regen += 1.5; }
    if (o.tr === 'greed') { goldM *= 1.5; drop *= 1.2; }
  });
  wd = (wd + belly.dmg) * (1 + 0.3 * abilOf('human', s) + tune.hand_over * spareHands(s)); ah += belly.hp;
  a.luck += 40 * abilOf('mimic', s) + state.up.luck * 4; goldM *= 1 + state.up.luck * 0.1;
  if (s.four) dM *= 2;
  if (s.mood === 'rage') dM *= 1.6;
  if (s.mood === 'guard') hpM *= 1.8;
  if (s.mood === 'greed') { goldM *= 2; a.luck += 60; }
  if (state.stance === 'rage') { dM *= 1.3; hpM *= 0.8; }
  if (state.stance === 'guard') { dM *= 0.8; hpM *= 1.5; }
  if (state.stance === 'greed') { dM *= tune.greed_dmg; hpM *= tune.greed_hp; drop *= 1.6; goldM *= 1.4; a.luck += 30; }
  if (sp === 'bone') hpM *= tune.bone_hp;
  if (sp === 'slime') hpM *= 1.2;
  const gr = growth(); dM *= gr; hpM *= gr;
  const dmg = (tune.hero_dmg + wd) * upMult(state.up.dmg) * soul * (1 + a.dmg / 100) * (1 + all) * dM;
  const hp = (tune.hero_hp + ah) * upMult(state.up.hp) * soul * (1 + a.hp / 100) * (1 + all) * hpM;
  const crit = Math.min(75, tune.crit + a.crit) / 100, cd = (tune.crit_dmg + a.cd) / 100;
  const spd = tune.hero_speed * (1 + Math.min(100, a.spd) / 100);
  return { dmg, hp, crit, cd, spd, soul, regen, drop, luck: a.luck, gold: goldM * (1 + a.gold / 100), dps: dmg * spd * (1 + crit * (cd - 1)) };
}

// ---- 裝備 ----
function roll(list, w) { let s = list.reduce((a, x) => a + w(x), 0) * rng(); for (const x of list) { s -= w(x); if (s <= 0) return x; } return list[list.length - 1]; }
function makeItem(ilvl, bonus = 0, type, minR = 0) {
  const lk = 1 + stats().luck / 100;
  let r = RAR.indexOf(roll(RAR, x => x.w * Math.pow(lk, RAR.indexOf(x) * tune.luck_power)));
  r = Math.min(4, Math.max(minR, r + bonus));
  if (!type) type = roll(state.species === 'bone' ? ['weapon', 'trinket'] : ['weapon', 'armor', 'trinket'], x => ({ weapon: state.species === 'bone' ? 75 : 42, armor: 36, trinket: 22 })[x]);
  const fl = ilvl; if (state.species === 'mimic') ilvl += state.fame;
  const m = RAR[r].m * (0.88 + rng() * 0.24), g = Math.pow(tune.gear_growth, ilvl), ki = Math.floor(rng() * KINDS[type].length);
  const it = { id: state.uid++, type, r, ilvl, fl, ki, n: PRE[r] + KINDS[type][ki], dmg: 0, hp: 0, all: 0, aff: [] };
  if (type === 'weapon') it.dmg = tune.weapon_dmg * g * m;
  if (type === 'armor') it.hp = tune.armor_hp * g * m;
  if (type === 'trinket') it.all = 0.06 * m;
  const pool = Object.keys(AFF);
  for (let i = 0; i < r; i++) {
    const k = pool.splice(Math.floor(rng() * pool.length), 1)[0], q = rng();
    it.aff.push({ k, v: Math.round((AFF[k].lo + (AFF[k].hi - AFF[k].lo) * q) * (1 + r * 0.1)), q: q + r * 0.25 });
  }
  return it;
}
function digest(b, it, share, affShare) {
  const top = [...(b.top || []), { r: it.r, s: gearScore(it) }].sort((x, y) => y.s - x.s).slice(0, 3);
  const o = { n: b.n + 1, dmg: b.dmg + it.dmg * share, hp: b.hp + it.hp * share, aff: Object.assign({}, b.aff), seen: b.seen, top };
  it.aff.forEach(x => { o.aff[x.k] = (o.aff[x.k] || 0) + x.v * affShare; });
  if (it.all) { o.aff.dmg = (o.aff.dmg || 0) + it.all * 100 * tune.eat_trinket; o.aff.hp = (o.aff.hp || 0) + it.all * 100 * tune.eat_trinket; }
  return o;
}
// 這件裝備會放到哪裡、換上後差多少
function plan(it) {
  const cap = slots()[it.type], cur = state.gear[it.type], base = stats(), mode = state.species === 'slime';
  const cmp = (g, b) => { const s = stats(g, b); const g_ = s.gold / base.gold, l = (100 + s.luck) / (100 + base.luck); return { d: s.dps / base.dps, h: s.hp / base.hp, g: g_, l: s.luck - base.luck, score: (s.dps / base.dps) * (s.hp / base.hp) * (state.stance === 'greed' ? Math.sqrt(g_ * l) : 1) }; };
  let best = null;
  for (let i = 0; i < cap; i++) {
    const arr = cur.slice(); if (i > cur.length) break; arr[i] = it;
    const c = cmp(Object.assign({}, state.gear, { [it.type]: arr }), state.belly); c.slot = i; c.act = 'wear';
    if (!best || c.score > best.score) best = c;
  }
  if (mode && !(best && best.score > 1.001)) { best = cmp(state.gear, digest(state.belly, it, tune.swallow, tune.eat_affix)); best.act = 'eat'; }
  return best || { act: 'none', d: 1, h: 1, g: 1, l: 0, score: 0 };
}
function noteAff(it) { it.aff.forEach(x => { if (!state.bestAff || x.q > state.bestAff.q) state.bestAff = { k: x.k, v: x.v, q: x.q }; }); }
function useItem(it) {
  const i = state.bag.indexOf(it); if (i < 0) return;
  const p = plan(it);
  if (p.act === 'none') { say(`${SPECIES[state.species].n}穿不了${TYPE[it.type]}，只能分解`); return; }
  state.bag.splice(i, 1); noteAff(it); state.eqOpen = true;
  if (p.act === 'eat') eat(it);
  else {
    const old = state.gear[it.type][p.slot]; state.gear[it.type][p.slot] = it;
    if (old) { if (state.species === 'slime') eat(old); else state.bag.splice(i, 0, old); }
    tone(520, 0.1, 'triangle', 0.25); tone(780, 0.16, 'triangle', 0.2);
  }
  pop(HX, 215, p.d >= 1.005 ? `傷害 +${Math.round((p.d - 1) * 100)}%` : p.h >= 1.005 ? `生命 +${Math.round((p.h - 1) * 100)}%` : '換上', '#5ff0d0', 24);
}
function eat(it) {
  state.belly = digest(state.belly, it, tune.swallow, tune.eat_affix);
  state.belly.seen = [{ type: it.type, ki: it.ki, r: it.r }, ...state.belly.seen].slice(0, 6);
  tone(180, 0.18, 'sine', 0.4); tone(300, 0.1, 'sine', 0.2);
}
function keepInCloak(it) { // 每類只留最好的幾件，舊的被擠掉
  const c = state.cloak, v = x => x.dmg + x.hp + x.all, x = { t: it.type, dmg: it.dmg, hp: it.hp, all: it.all, aff: it.aff.map(a => ({ k: a.k, v: a.v })) };
  const same = c.L.filter(o => o.t === x.t);
  if (same.length >= tune.cloak_cap) { const w = same.reduce((a, b) => v(b) < v(a) ? b : a); if (v(w) >= v(x)) return; c.L.splice(c.L.indexOf(w), 1); }
  c.L.push(x); c.dmg = c.hp = c.all = 0; c.aff = {};
  c.L.forEach(o => { c.dmg += o.dmg; c.hp += o.hp; c.all += o.all; o.aff.forEach(a => { c.aff[a.k] = (c.aff[a.k] || 0) + a.v; }); });
}
const meltGold = it => tune.gold_kill * 1.5 * Math.pow(tune.gold_growth, (it.fl || it.ilvl) - 1) * RAR[it.r].m * stats().gold;
function melt(it) {
  const i = state.bag.indexOf(it); if (i >= 0) state.bag.splice(i, 1);
  state.gold += meltGold(it);
  if (abilOf('slime')) keepInCloak(it);
}
// 自動分解：melt 是門檻，稀有度低於它、又沒比身上好的才分解
const MELT = { 0: '關', 2: '精良以下', 3: '稀有以下', 4: '史詩以下', 5: '含傳說' };
const isJunk = (it, lv = state.auto.melt) => it.r < lv && plan(it).score <= 1.001 && !forSoul(it);
// 會算進轉生倍率的 3 件不分解
const forSoul = (it, bag) => soulTop(bag).some(t => t.it === it);
const cycleMelt = () => { state.auto.melt = { 0: 2, 2: 3, 3: 4, 4: 5, 5: 0 }[state.auto.melt] ?? 2; say(state.auto.melt ? state.auto.melt === 5 ? '沒比身上好的全部分解，包括傳說' : `自動分解${MELT[state.auto.melt]}、又沒比身上好的裝備` : '自動分解已關閉'); };
function autoMelt() { state.bag.filter(it => isJunk(it)).forEach(melt); }
function meltJunk() {
  const list = state.bag.filter(it => isJunk(it, Math.max(2, state.auto.melt)));
  list.forEach(melt); if (list.length) tone(240, 0.12, 'sawtooth', 0.12);
  say(list.length ? `分解了 ${list.length} 件用不到的裝備` : '沒有可分解的雜物（稀有以上要個別分解）');
}
function gain(it) {
  if (state.bag.length >= BAG) { // 滿了：先犧牲用不到又最差的，會變強的盡量留
    const top = soulTop([...state.bag, it]).map(t => t.it), val = x => (top.includes(x) ? 2000 : plan(x).score > 1.001 ? 1000 : 0) + x.r * 12 + x.ilvl;
    const w = [...state.bag, it].reduce((a, b) => val(b) < val(a) ? b : a);
    melt(w); if (w === it) return;
    if (++state.fullN === 3) say('袋子常常全滿？按 D 調高自動分解的門檻');
  }
  state.bag.push(it);
}
function trimGear() { // 換前世裝後欄位變少，多的放回袋子
  const c = slots();
  for (const k in c) while (state.gear[k].length > c[k]) gain(state.gear[k].pop());
}

// ---- 前世裝 ----
const mainTrait = () => ST.reduce((a, b) => state.stT[b] > state.stT[a] ? b : a);
// 前世裝看死前最好的 3 件裝備：一件的分數＝稀有度 0～4，加上詞綴骰得多好（史萊姆看吞過的）
const rollOf = it => it.aff.length ? it.aff.reduce((a, x) => a + x.q - it.r * 0.25, 0) / it.aff.length : 0; // 成色 0～1
const gearScore = it => it.r + tune.soul_roll * rollOf(it) * it.r / 4;
// 身上＋袋子裡，這個種族穿得下的最好 3 件；自動換裝怎麼換，結果都不變
const asTop = x => ({ r: x.r, s: gearScore(x), it: x });
const soulTop = (bag = state.bag) => (state.species === 'slime' ? [...(state.belly.top || []), ...Object.values(state.gear).flat().map(asTop), ...bag.map(asTop)] : Object.values(dress(bag)).flat().map(asTop)).sort((x, y) => y.s - x.s).slice(0, 3);
const soulQ = () => soulTop().reduce((a, t) => a + t.s, 0) / 3;
const gearMult = q => tune.soul_gear0 + tune.soul_gear * q;
const depthMult = f => tune.soul_base * Math.pow(tune.soul_depth, f);
// 把 list 裡分數更高的換到身上會變怎樣（不改動現在的裝備）
function dress(list) {
  const c = slots(), g = {};
  for (const k in c) {
    g[k] = state.gear[k].slice();
    list.filter(x => x.type === k).sort((a, b) => gearScore(b) - gearScore(a)).forEach(x => {
      if (g[k].length < c[k]) { g[k].push(x); return; }
      let w = -1; g[k].forEach((o, i) => { if (gearScore(o) < gearScore(x) && (w < 0 || gearScore(o) < gearScore(g[k][w]))) w = i; });
      if (w >= 0) g[k][w] = x;
    });
  }
  return g;
}
function previewSoul() {
  const tr = mainTrait(), b = state.bestAff, p = depthMult(state.best) * gearMult(soulQ());
  return { id: 0, sp: state.species, tr, n: SOULNAME[state.species][tr], p, p0: p,
    aff: b ? { k: b.k, v: Math.round(b.v * tune.soul_affix) } : null, life: state.life, depth: state.best, plus: 0 };
}
const canRebirth = () => state.best >= tune.rebirth_floor && !state.rite;
const boxFull = () => !state.souls.includes(null) && state.box.length >= BOX;
const unlocked = k => state.life >= SPECIES[k].need;
function rebirth(next) {
  if (!canRebirth() || boxFull() || !unlocked(next)) return false;
  const s = previewSoul(), from = state.species; s.id = state.uid++;
  const key = s.sp + s.tr, fresh = !state.codex[key];
  state.codex[key] = (state.codex[key] || 0) + 1;
  const hole = state.souls.indexOf(null);
  if (hole >= 0) state.souls[hole] = s; else state.box.push(s);
  const keep = state.life + 1;
  Object.assign(state, newLife(next)); state.life = keep;
  state.rite = { t: 0, soul: s, from, to: next, fresh, boxed: hole < 0 };
  fx.nums = []; fx.ghosts = []; fx.loots = []; fx.bolts = [];
  [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(f, 0.5 + i * 0.25, 'triangle', 0.16));
  events.push({ t: state.t, rebirth: s.n }); save();
  return true;
}
const fuseCap = o => Math.pow(Math.max(1, o.p0), tune.fuse_cap); // 出生倍率越高，能熔到越高
const fuseResult = (a, b) => Math.max(a.p, Math.min(a.p * Math.pow(Math.max(1, b.p), tune.fuse_power), fuseCap(a)));
const total = list => list.reduce((p, o) => p * o.p, 1);
const mul = v => v < 100 ? v.toFixed(2) : num(v); // 倍率一律兩位小數，玩家自己乘也對得上
// 身上改成 list 後的實際傷害與生命（含能力、特性、詞綴、套裝、武器欄變少）
function power(list) {
  const old = state.souls; state.souls = list;
  const c = slots(), g = {}; for (const k in c) g[k] = state.gear[k].slice(0, c[k]);
  const s = stats(g); state.souls = old;
  return { d: s.dps, h: s.hp };
}
const gainOf = list => { const a = power(worn()), b = power(list); return { d: b.d / a.d, h: b.h / a.h }; };
const gainStr = g => `傷害 ×${mul(g.d)}　生命 ×${mul(g.h)}`;
// 這時轉生，身上總倍率會變多少；四格滿時取換下或熔掉的最高值
function afterRebirth(s = previewSoul()) {
  if (state.souls.includes(null)) return total(worn()) * s.p;
  return Math.max(...state.souls.map((o, i) => Math.max(total(state.souls.map((q, j) => j === i ? s : q)), total(fusedWorn(s, o)))));
}
// 熔合後身上會是哪些：a 吃掉 b；b 穿在身上而 a 沒有時，a 直接接手那一格
function fusedWorn(a, b) {
  const has = worn().includes(a), n = Object.assign({}, a, { p: fuseResult(a, b) });
  return state.souls.map(o => o === a ? n : o === b ? (has ? null : n) : o).filter(Boolean);
}
function swapSoul(s, i) { // 收藏的 s 換上第 i 格，舊的進收藏
  const old = state.souls[i], j = state.box.indexOf(s); if (j < 0) return;
  state.souls[i] = s; if (old) state.box[j] = old; else state.box.splice(j, 1);
  trimGear(); tone(520, 0.3, 'triangle', 0.25); save();
}
function fuse(a, b) {
  if (!a || !b || a === b) return;
  const at_ = state.souls.indexOf(b); if (at_ >= 0 && state.box.includes(a)) { state.box.splice(state.box.indexOf(a), 1); state.souls[at_] = a; state.box.push(b); }
  a.p = fuseResult(a, b); a.plus += 1 + b.plus; state.fused++;
  const i = state.souls.indexOf(b); if (i >= 0) state.souls[i] = null; else state.box.splice(state.box.indexOf(b), 1);
  trimGear(); tone(392, 0.4, 'triangle', 0.25); tone(587, 0.6, 'triangle', 0.2); save();
}
function wearSoul(s) {
  const i = state.souls.indexOf(s);
  if (i >= 0) { if (state.box.length < BOX) { state.souls[i] = null; state.box.push(s); } else say('魂匣滿了，先熔合一件'); }
  else {
    const h = state.souls.indexOf(null);
    if (h < 0) { ui.swap = s; ui.modal = 'swap'; return; }
    state.box.splice(state.box.indexOf(s), 1); state.souls[h] = s;
  }
  trimGear(); state.hero.hp = Math.min(state.hero.hp, stats().hp);
}

// ---- 升級 ----
function buy(k, quiet) {
  const c = upCost(k); if (state.gold < c) { if (!quiet) tone(140, 0.08, 'square', 0.1); return false; }
  const before = stats().hp; state.gold -= c; state.up[k]++;
  state.hero.hp *= stats().hp / before;
  if (state.up[k] % 10 === 0 && k !== 'luck') { pop(HX, 190, `里程碑 ×${tune.milestone}`, '#ffd166', 28); fx.flash = 0.35; tone(660, 0.3, 'triangle', 0.25); tone(990, 0.4, 'triangle', 0.2); }
  else if (!quiet) tone(440 + state.up[k] % 10 * 30, 0.08, 'triangle', 0.2);
  return true;
}

// ---- 戰鬥 ----
function pop(x, y, s, c, size = 18) { fx.nums.push({ x, y, s, c, size, t: 0 }); if (fx.nums.length > 40) fx.nums.shift(); }
function burst(x, y, c, n) { for (let i = 0; i < n; i++) { const a = i * 2.4 + state.t * 7, v = 60 + (i * 37) % 130; fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, c, t: 0 }); } if (fx.parts.length > 160) fx.parts.splice(0, fx.parts.length - 160); }
function spawn() {
  const f = state.floor, boss = isBoss(f); state.spawned++;
  let e;
  if (boss) {
    const k = bossKey(f), b = BOSS[k], hp = enemyHp(f) * tune.boss_hp;
    e = { k, boss: true, hp, max: hp, atk: enemyAtk(f) * tune.boss_atk * b.atk, iv: b.iv, trait: b.trait, x: 900, age: 0 };
    tone(90, 0.9, 'sawtooth', 0.2); say(`${b.n}：${b.note}`);
  } else {
    const pool = ['hound', 'archer', 'golem', 'wraith'].slice(0, f < 2 ? 1 : f < 3 ? 2 : f < 5 ? 3 : 4), k = pool[Math.floor(rng() * pool.length)], d = ENEMY[k];
    const hp = enemyHp(f) * d.hp * (state.species === 'mimic' ? tune.mimic_hp : 1);
    e = { k, hp, max: hp, atk: enemyAtk(f) * d.atk, iv: d.iv, x: 860 + (state.en.length ? 60 : 0), age: 0 };
  }
  e.cd = e.iv * 0.6; e.hurtT = 9; e.atkT = 9; e.fresh = true; e.id = state.uid++; state.en.push(e);
}
function traitOf(e) {
  if (!e.boss) return e.k === 'golem' ? 'armor' : e.k === 'wraith' ? 'dodge' : 'none';
  return e.trait === 'cycle' ? CYCLE[Math.min(4, Math.floor((1 - e.hp / e.max) * 5))] : e.trait;
}
function strike(s) {
  const h = state.hero, crit = rng() < s.crit; h.atkT = 0;
  let dmg = s.dmg * (0.92 + rng() * 0.16) * (crit ? s.cd : 1), first = true;
  while (state.en.length && dmg > 0) {
    const e = state.en[0], tr = traitOf(e);
    if (!first && e.x > 700) break;
    if (tr === 'dodge' && !crit && rng() < (e.boss ? 0.4 : 0.2)) { pop(e.x, 215, '閃避', '#9fb3e8', 17); break; }
    let d = dmg; if (state.species === 'mimic' && e.fresh) d *= tune.mimic_bite;
    e.fresh = false;
    if (e.k === 'ferry' && !worn().length) d *= tune.ferry_toll; // 擺渡人只渡有前世的人
    if (tr === 'armor') d = Math.max(d * 0.15, d - e.max * (e.boss ? 0.012 : 0.05));
    e.hp -= d; e.hurtT = 0;
    pop(e.x + (first ? 0 : 14), (e.boss ? 150 : 225) - (e.id % 3) * 10, num(d), crit ? '#ffd166' : '#ffffff', crit ? 28 : 19);
    if (e.hp > 0) break;
    dmg = -e.hp * 0.9; kill(e, first); first = false; // 溢出的傷害打到下一隻
  }
  if (state.t - (fx.hitT || 0) > 0.09) { fx.hitT = state.t; tone(crit ? 300 : 190, 0.06, 'square', crit ? 0.12 : 0.06); }
  if (crit) fx.shake = Math.max(fx.shake, 0.12);
}
function kill(e, oneShot) {
  state.en.shift(); state.kills++; state.killsLife++; train(e.boss ? 5 : 1);
  const s = stats(), h = state.hero;
  h.hp = Math.min(s.hp, h.hp + s.hp * tune.kill_heal / 100);
  state.rush = Math.min(2.6, e.age < 1.6 ? state.rush + 0.12 : 1);
  const g = tune.gold_kill * Math.pow(tune.gold_growth, state.floor - 1) * (e.boss ? 15 : 1) * s.gold; state.gold += g; state.earned += g;
  fx.ghosts.push({ k: e.k, boss: e.boss, x: e.x, t: 0, adv: state.species === 'mimic' && !e.boss }); burst(e.x, 290, '#ffd166', e.boss ? 40 : 7);
  const mimic = state.species === 'mimic', n = e.boss ? 2 : 1;
  for (let i = 0; i < n; i++) {
    let it = null;
    if (state.life === 1 && state.killsLife === 2) it = makeItem(state.floor, 0, 'weapon', 1);
    else if (state.life === 1 && state.killsLife === 5) it = makeItem(state.floor, 0, 'armor', 1);
    else if (e.boss || mimic || rng() < tune.drop_chance * s.drop) it = makeItem(state.floor, (e.boss ? 1 : 0) + (mimic && rng() < tune.mimic_tier ? 1 : 0));
    if (!it) continue;
    state.drops++; gain(it); fx.loots.push({ it, x: e.x + i * 40, t: 0 });
    if (it.r >= 3) { fx.flash = 0.25; [523, 659, 988].forEach((f, j) => tone(f, 0.3 + j * 0.15, 'triangle', 0.18)); } else tone(600 + it.r * 120, 0.09, 'triangle', 0.13);
  }
  if (e.boss) { state.walls = 0; fx.shake = 0.5; say(`打倒 ${BOSS[e.k].n}！`); [196, 262, 330, 392].forEach((f, i) => tone(f, 0.4 + i * 0.1, 'triangle', 0.2)); }
  if (e.k === 'wheel' && !state.won) { state.won = true; state.gained = '輪迴之主倒下了'; scene = 'results'; save(); }
}
function hurt(d) {
  const h = state.hero; h.hp -= d; h.hurtT = 0;
  if (h.hp > 0) return;
  h.hp = 0; h.deadT = 1.6; state.falls++; if (isBoss(state.floor)) state.walls++;
  tone(110, 0.6, 'sawtooth', 0.2); fx.shake = 0.3;
}
const enrageAt = () => tune.boss_enrage + (state.stance === 'guard' ? tune.guard_enrage : 0);
function update(dt) {
  state.t += dt;
  if (state.rite) { state.rite.t += dt; if (state.rite.t > 4) { const r = state.rite; state.rite = null; say(`第 ${state.life} 世從第 1 層開始，前世裝會一直跟著你`); if (r.boxed && !quiet) { ui.swap = r.soul; ui.modal = 'swap'; } } return; }
  const h = state.hero, s = stats(); state.lifeT += dt; state.stT[state.stance] += dt;
  h.atkT += dt; h.hurtT += dt; h.slowT -= dt; h.hp = Math.min(h.hp, s.hp);
  if (h.deadT > 0) {
    h.deadT -= dt;
    if (h.deadT <= 0) { state.floor = Math.max(1, state.floor - tune.fall_back); state.en = []; state.kills = state.spawned = 0; state.rush = 1; h.hp = stats().hp; h.cd = 0.4; say(state.species === 'bone' ? `重組第 ${state.falls} 次，傷害與生命 +${Math.round((growth() - 1) * 100)}%` : `退回第 ${state.floor} 層休息，什麼都沒掉`); }
    return;
  }
  h.hp = Math.min(s.hp, h.hp + s.hp * s.regen / 100 * dt);
  const n = need(), gap = state.species === 'mimic' ? 260 : 110, tail = state.en[state.en.length - 1];
  if (state.spawned < n && state.en.length < 3 && (!tail || tail.x < 860 - gap)) spawn();
  state.en.forEach((e, i) => {
    const stop = e.boss ? 480 : 380 + i * 88;
    e.age += dt; e.hurtT += dt; e.atkT += dt;
    if (e.x > stop) e.x = Math.max(stop, e.x - tune.walk_speed * state.rush * dt);
    const ready = e.x <= stop + 1 && (i === 0 || e.k === 'archer');
    if (!ready || h.deadT > 0) return;
    const tr = traitOf(e);
    if (e.boss && tr === 'regen') e.hp = Math.min(e.max, e.hp + e.max * 0.012 * dt);
    e.cd -= dt * (e.trait === 'cycle' && tr === 'triple' ? 2 : 1);
    if (e.cd > 0) return;
    e.cd = e.iv; e.atkT = 0;
    if (e.k === 'archer') fx.bolts.push({ x: e.x, t: 0 });
    if (e.k === 'wraith') h.slowT = 2;
    if (e.k === 'golem') fx.shake = Math.max(fx.shake, 0.1);
    const rage = enrageAt(); hurt(e.atk * (e.boss && state.stance === 'guard' ? tune.guard_boss : 1) * (e.boss && e.age > rage ? 1 + (e.age - rage) * 0.1 : 1));
  });
  if (h.deadT > 0) return;
  h.cd -= dt * s.spd * (h.slowT > 0 ? 0.75 : 1);
  const f = state.en[0];
  if (h.cd <= 0) { if (f && f.x <= (f.boss ? 490 : 400)) { h.cd = 1; strike(s); } else h.cd = 0; }
  if (state.kills >= n && !state.en.length) {
    state.floor++; state.kills = state.spawned = 0;
    if (state.floor > state.best) { state.best = state.floor; if (state.best === tune.rebirth_floor) say('可以轉生了：按 R 看看這一世會變成什麼'); }
    state.score = Math.max(state.score, state.best);
  }
  if (Math.floor(state.t) !== Math.floor(state.t - dt)) autoMelt();
  if (Math.floor(state.t * 2) !== Math.floor((state.t - dt) * 2)) {
    if (state.auto.eq) { const it = state.bag.find(x => plan(x).score > 1.001); if (it) useItem(it); }
    if (state.auto.up && state.life > 1) for (let i = 0; i < 5; i++) { const k = ['dmg', 'hp', 'luck'].reduce((a, b) => upCost(b) < upCost(a) ? b : a); if (!buy(k, true)) break; }
  }
  if (Math.floor(state.t / 10) !== Math.floor((state.t - dt) / 10)) save();
}
function updateFx(dt) {
  const age = a => { for (let i = a.length - 1; i >= 0; i--) { a[i].t += dt; if (a[i].t > 1.1) a.splice(i, 1); } };
  [fx.nums, fx.ghosts, fx.loots, fx.bolts, fx.parts].forEach(age);
  fx.parts.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; });
  fx.shake = Math.max(0, fx.shake - dt); fx.flash = Math.max(0, fx.flash - dt); fx.msgT -= dt;
}

// ---- 存檔與離線（檢查模式不讀寫） ----
const canSave = () => params.get('manual') !== '1' && !CHEAP && !params.get('scene');
function save() {
  if (!canSave() || !state || quiet) return;
  const o = Object.assign({}, state, { en: [], rite: null, seed, savedAt: simWall || Date.now() }); // 記「算到哪一刻」，背景停住的時間才不會漏
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); } catch (e) { /* 存不了就只玩這一次 */ }
}
function load() {
  if (!canSave()) return null;
  try { const o = JSON.parse(localStorage.getItem(SAVE_KEY)); return o && o.hero ? o : null; } catch (e) { return null; }
}
// 離開的時間（切到背景、縮到最小、關掉再開）都走這裡：
// 前 catchup_min 分鐘照正常規則快轉，剩下的用離線結算。
let quiet = false, simWall = 0;
function resume(o) {
  state = Object.assign(newGame(), o); state.auto = Object.assign(newGame().auto, o.auto); /* 舊存檔補上新設定 */
  if (!(o.auto && o.auto.v)) state.auto.melt = 4;
  if (state.auto.melt === 4.5) state.auto.melt = 5; // 舊的「含較差傳說」併入「含傳說」
  if (state.life > 1 || state.gear.weapon.length) state.eqOpen = true;
  // 舊存檔：前世裝補上出生倍率（舊公式），疊過頭的壓回上限；史萊姆補上吞過最好的
  [...state.souls, ...state.box].forEach(s => { if (s && !s.p0) { s.p0 = 2 * Math.pow(1.012, s.depth); s.p = Math.min(s.p, Math.max(s.p0, fuseCap(s))); } });
  if (!state.belly.top) state.belly.top = state.belly.seen.map(x => ({ r: x.r, s: x.r })).sort((a, b) => b.s - a.s).slice(0, 3);
  state.en = []; state.kills = state.spawned = 0; state.hero.deadT = 0;
  return comeBack((Date.now() - o.savedAt) / 1000);
}
function comeBack(away) {
  if (!(away > 0)) return null;
  const from = state.floor, k0 = state.killsLife, g0 = state.earned, t0 = performance.now(), sc = scene;
  const want = Math.floor(Math.min(away, tune.catchup_min * 60) / STEP); let n = 0;
  scene = 'play'; quiet = true;
  while (n < want && scene === 'play') {
    update(STEP); n++;
    if (n % 600 === 0) { fx.nums = []; fx.ghosts = []; fx.loots = []; fx.bolts = []; fx.parts = []; if (performance.now() - t0 > 2000) break; } // 太慢就交給離線結算
  }
  quiet = false; const won = scene === 'results'; if (!won) scene = sc;
  fx.nums = []; fx.ghosts = []; fx.loots = []; fx.bolts = []; fx.parts = []; fx.shake = fx.flash = 0; fx.msgT = 0;
  const ran = n * STEP, rest = won ? 0 : away - ran, r = rest > 30 ? settle(rest) : { sec: 0, kills: 0, gold: 0, kept: [], sold: 0 };
  simWall = Date.now(); save();
  if (won) return null;
  if (away < 60) { if (away > 5) say(`補上離開的 ${clockStr(away)}`); return null; }
  return { away, ran, from, to: state.floor, sec: r.sec, kills: state.killsLife - k0 + r.kills, gold: state.earned - g0 + r.gold, kept: r.kept, sold: r.sold };
}
function settle(away) {
  const sec = Math.min(away, tune.away_hours * 3600), s = stats(), f = Math.max(1, isBoss(state.floor) ? state.floor - 1 : state.floor);
  const kills = Math.floor(sec * tune.away_rate / (enemyHp(f) / s.dps + 0.9)), g = kills * tune.gold_kill * Math.pow(tune.gold_growth, f - 1) * s.gold;
  train(kills); if (state.walls) state.falls += Math.floor(sec * tune.away_rate / 40);
  state.gold += g; const gold0 = state.gold;
  const finds = []; for (let i = 0; i < Math.min(150, Math.floor(kills * tune.drop_chance * s.drop)); i++) finds.push(makeItem(f));
  finds.sort((a, b) => b.r - a.r || plan(b).score - plan(a).score);
  // 和平常一樣處理：先換上變強的，再分解用不到的，裝不下的折成金幣
  const kept = []; let sold = 0; quiet = true;
  for (const it of finds) {
    if (state.auto.eq && plan(it).score > 1.001) { state.bag.push(it); useItem(it); kept.push(it); }
    else if (isJunk(it) || state.bag.length >= BAG) { melt(it); sold++; } else { state.bag.push(it); kept.push(it); }
  }
  autoMelt(); while (state.bag.length > BAG) melt(state.bag[state.bag.length - 1]);
  quiet = false; fx.nums = [];
  return { sec, kills, gold: g + state.gold - gold0, kept, sold };
}

// ---- 數字 ----
function num(v) {
  if (!isFinite(v)) return '無限';
  if (state && state.sci && v >= 1e4) { const e = Math.floor(Math.log10(v)); return (v / Math.pow(10, e)).toFixed(2) + 'e' + e; }
  if (v < 10) return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1); if (v < 1e4) return String(Math.round(v));
  const U = ['', '萬', '億', '兆', '京', '垓', '秭']; let i = 0; while (v >= 1e4 && i < U.length - 1) { v /= 1e4; i++; }
  return (v < 100 ? v.toFixed(2) : v < 1000 ? v.toFixed(1) : String(Math.round(v))) + U[i];
}
const clockStr = s => s >= 3600 ? `${Math.floor(s / 3600)} 小時 ${Math.floor(s % 3600 / 60)} 分` : `${Math.floor(s / 60)} 分 ${Math.floor(s % 60)} 秒`;
