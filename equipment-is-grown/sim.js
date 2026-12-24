// PROTOTYPE - NOT FOR PRODUCTION
// 規則：遺傳、田地、雜交、守衛戰鬥、離線。只改 state，不畫圖；畫面效果透過 fxHook 通知。
'use strict';
const FIRST_DROPS = { 2: 'thunder', 4: 'poison', 7: 'light', 11: 'earth' }; // 第幾隻必掉，保證早期湊得到原生種
const pick = a => a[Math.floor(rng() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let fxHook = () => {}; // (種類, 資料)；離線計算時不會呼叫
const emit = (k, d) => { if (!state.rep) fxHook(k, d); };

// ---- 物件 ------------------------------------------------------------------------------
/** 建立一顆種子或一件裝備；兩者基因欄位相同 */
function mk(sp, o = {}) { return { id: state.nid++, sp, form: 'seed', vig: 1, aff: [], gen: 1, par: null, line: '', hue: 0, m: 0, lock: 0, ...o }; }
const known = sp => !!state.disc[sp];
const affSum = it => it.aff.reduce((s, a) => s + a[1], 0);
/** 稀有品：雜交種、突變、上鎖，或詞綴總等級 6 以上。這些動手前都要確認 */
const isRare = it => SPEC[it.sp].tier > 0 || !!it.m || !!it.lock || affSum(it) >= 6;
const affOf = (it, k) => { const a = it.aff.find(a => a[0] === k); return a ? a[1] * AFF[k].per : 0; };
const snap = (it, deep = 1) => ({ sp: it.sp, hue: it.hue, gen: it.gen, vig: it.vig, m: it.m, line: it.line, par: deep && it.par ? it.par.map(p => snap(p, deep - 1)) : null });
function newState() {
  return { v: 1, t: 0, nid: 1, seedv: 0, size: tune.size_start, tiles: [], links: [], seeds: [], gear: [], eq: [null, null], fert: 0, auto: false,
    floor: 1, maxFloor: 1, cleared: 0, kills: 0, floorK: 0, disc: {}, fails: {}, harvests: 0, crosses: 0, mutations: 0, lineN: 0, lost: 0, won: false,
    g: { hp: tune.guard_hp, cd: .5, rest: 0, venom: 0 }, foe: null, foeT: 1, rep: null, at: 0 };
}

// ---- 遺傳 ------------------------------------------------------------------------------
function mutate(it) {
  const free = AFKEYS.filter(k => !it.aff.some(a => a[0] === k));
  if (it.aff.length < tune.affix_slots && free.length) it.aff.push([it.mk = pick(free), 1 + Math.floor(rng() * 3)]);
  else { const a = pick(it.aff); a[1] = Math.min(tune.affix_max, a[1] + 2); it.mk = a[0]; }
  it.m = 1; it.hue = clamp(it.hue + (rng() < .5 ? -1 : 1) * (30 + rng() * 40), -120, 120); state.mutations++;
  return it;
}
/** 兩株雜交可能長出什麼與機率：[{sp,p,rec}] */
function outcomes(a, b) {
  if (a === b) return [{ sp: a, p: 1 }];
  const r = recipeOf(a, b); if (!r) return [{ sp: a, p: .5 }, { sp: b, p: .5 }];
  let p = SPEC[r].tier === 2 ? tune.legend_chance : tune.hybrid_chance;
  if (!known(r)) p += (state.fails[r] || 0) * tune.pity_step;
  if (!SPKEYS.some(k => SPEC[k].tier && known(k))) p = 1; // 第一次雜交必成功
  p = Math.min(1, p); const o = [{ sp: r, p, rec: 1 }];
  if (p < 1) o.push({ sp: a, p: (1 - p) / 2 }, { sp: b, p: (1 - p) / 2 });
  return o;
}
function crossItems(A, B, mut) {
  const out = outcomes(A.sp, B.sp); let r = rng(), sp = out[out.length - 1].sp;
  for (const o of out) { if (r < o.p) { sp = o.sp; break; } r -= o.p; }
  const rec = recipeOf(A.sp, B.sp); if (rec && !known(rec)) state.fails[rec] = sp === rec ? 0 : (state.fails[rec] || 0) + 1;
  const aff = [];
  for (const k of new Set([...A.aff, ...B.aff].map(a => a[0]))) {
    const x = (A.aff.find(a => a[0] === k) || [0, 0])[1], y = (B.aff.find(a => a[0] === k) || [0, 0])[1];
    if (x && y) aff.push([k, Math.min(tune.affix_max, Math.max(x, y) + (rng() < tune.inherit_up ? 1 : 0))]);
    else if (rng() < tune.inherit_one) aff.push([k, x || y]);
  }
  if (!aff.length && (A.aff[0] || B.aff[0])) aff.push([...(A.aff[0] || B.aff[0])]);
  aff.sort((p, q) => q[1] - p[1]); aff.length = Math.min(aff.length, tune.affix_slots);
  const strong = B.gen > A.gen ? B : A, weak = strong === A ? B : A;
  const it = mk(sp, { aff, vig: Math.round((A.vig + B.vig) / 2) + Math.floor(rng() * 3), gen: Math.max(A.gen, B.gen) + 1, par: [snap(A), snap(B)],
    line: strong.line || weak.line || LINES[state.lineN++ % LINES.length], hue: clamp((A.hue + B.hue) / 2 + (rng() - .5) * 16, -120, 120) });
  const pm = tune.mutate_cross + affOf(A, 'wild') + affOf(B, 'wild');
  if (rng() < pm * (mut ? tune.mutagen_mult : 1)) mutate(it);
  return it;
}
function selfSeed(it, mut) { // 收成時留下的同血統種子
  const s = mk(it.sp, { ...JSON.parse(JSON.stringify(it)), id: state.nid++, form: 'seed', lock: 0 });
  if (rng() < .3) s.vig++;
  if (rng() < (tune.mutate_self + affOf(it, 'wild')) * (mut ? tune.mutagen_mult : 1)) mutate(s);
  return s;
}

// ---- 袋子 ------------------------------------------------------------------------------
const itemPower = it => (SPEC[it.sp].atk + SPEC[it.sp].hp * .5) * (1 + tune.vig_gain * (it.vig - 1)) * (1 + affSum(it) * .04);
const byRank = (a, b) => (SPEC[b.sp].tier - SPEC[a.sp].tier) || SPKEYS.indexOf(a.sp) - SPKEYS.indexOf(b.sp) || itemPower(b) - itemPower(a);
const scrapValue = it => [1, 3, 10][SPEC[it.sp].tier] + Math.floor(it.vig / 4) + (it.m ? 2 : 0);
function addItem(it) {
  const bag = it.form === 'gear' ? state.gear : state.seeds; bag.push(it);
  if (bag.length > tune.bag_cap) { // 滿了只會自動堆肥最差的普通品，稀有品永遠保留
    let w = null; for (const x of bag) if (x !== it && !isRare(x) && (!w || itemPower(x) < itemPower(w))) w = x;
    if (w) { bag.splice(bag.indexOf(w), 1); state.fert += scrapValue(w); emit('compost', w); }
  }
  bag.sort(byRank); return it;
}
const findItem = id => state.seeds.find(i => i.id === id) || state.gear.find(i => i.id === id) || null;
function takeItem(it) { for (const b of [state.seeds, state.gear]) { const i = b.indexOf(it); if (i >= 0) b.splice(i, 1); } }

// ---- 田 --------------------------------------------------------------------------------
function around(i, n = state.size) { const x = i % n, y = (i / n) | 0, o = []; if (x) o.push(i - 1); if (x < n - 1) o.push(i + 1); if (y) o.push(i - n); if (y < n - 1) o.push(i + n); return o; }
const growNeed = it => [tune.grow_native, tune.grow_hybrid, tune.grow_legend][SPEC[it.sp].tier] / (1 + affOf(it, 'early'));
function crossNeed(a, b) { const t = (SPEC[a.sp].tier > 0) + (SPEC[b.sp].tier > 0); return [tune.cross_native, tune.cross_mixed, tune.cross_hybrid][t] / (1 + affOf(a, 'bond') + affOf(b, 'bond')); }
const plantAt = i => state.tiles[i] || null;
/** 開過花（已知品種）且長到一定程度才會雜交 */
const canCross = p => p && known(p.it.sp) && p.g >= tune.cross_from;
function relink() {
  const n = state.size, L2 = [];
  for (let i = 0; i < n * n; i++) for (const j of around(i)) if (j > i) {
    const a = plantAt(i), b = plantAt(j); if (!a || !b) continue;
    L2.push(Object.assign(state.links.find(l => l.a === a.it.id && l.b === b.it.id) || { a: a.it.id, b: b.it.id, t: 0, done: 0 }, { i, j }));
  }
  state.links = L2;
}
function plant(i, it) {
  if (plantAt(i)) return false;
  takeItem(it); state.tiles[i] = { it: { ...it, form: 'seed' }, g: 0, mut: 0 }; relink(); emit('plant', { i }); return true;
}
const activeLinks = i => state.links.filter(l => (l.i === i || l.j === i) && !l.done && canCross(plantAt(l.i)) && canCross(plantAt(l.j)));
function discover(sp, it) { state.disc[sp] = { t: state.t, best: 0, n: 0 }; state.fails[sp] = 0; state.fert += SPEC[sp].tier * 5; emit('discover', { sp, it }); }
/** 收成：回傳裝備；同時把同血統種子放回袋子（或自動補種） */
function harvest(i) {
  const p = plantAt(i); if (!p || p.g < 1 || !known(p.it.sp)) return null;
  const gear = mk(p.it.sp, { ...JSON.parse(JSON.stringify(p.it)), id: state.nid++, form: 'gear' });
  const s = selfSeed(p.it, p.mut), extra = rng() < affOf(p.it, 'fertile') ? selfSeed(p.it, p.mut) : null;
  const d = state.disc[p.it.sp]; d.n++; d.best = Math.max(d.best, p.it.gen);
  state.tiles[i] = null; state.harvests++; relink(); addItem(gear); if (extra) addItem(extra);
  if (state.auto) plant(i, s); else addItem(s);
  emit('harvest', { i, gear, seed: s, extra }); return gear;
}
function uproot(i) { const p = plantAt(i); if (!p) return; state.tiles[i] = null; relink(); addItem(p.it); emit('uproot', { i }); }
const expandCost = () => state.size >= tune.size_max ? 0 : state.size === 4 ? tune.expand_cost_1 : tune.expand_cost_2;
function expand() {
  const c = expandCost(); if (!c || state.fert < c) return false; state.fert -= c;
  const n = state.size, t = []; for (let i = 0; i < n * n; i++) if (state.tiles[i]) t[((i / n) | 0) * (n + 1) + i % n] = state.tiles[i];
  state.size++; state.tiles = t; relink(); emit('expand', {}); return true;
}
function finishCross(l) {
  const A = plantAt(l.i), B = plantAt(l.j); l.done = 1; state.crosses++;
  const child = crossItems(A.it, B.it, A.mut || B.mut);
  const free = [...new Set([...around(l.i), ...around(l.j)])].filter(k => !plantAt(k));
  if (state.rep) state.rep.cross++;
  let to = -1; if (free.length) { to = pick(free); state.tiles[to] = { it: child, g: 0, mut: 0 }; relink(); } else addItem(child);
  emit('cross', { l, child, to });
}
function farmStep(dt) {
  for (let i = 0; i < state.size * state.size; i++) {
    const p = state.tiles[i]; if (!p || p.g >= 1) continue;
    p.g += dt / growNeed(p.it); if (p.g >= 1) { p.g = 1; if (state.rep) state.rep.ripe++; emit('ripe', { i }); }
  }
  for (const l of [...state.links]) {
    if (l.done) continue; const a = plantAt(l.i), b = plantAt(l.j); if (!canCross(a) || !canCross(b)) continue;
    l.t += dt / crossNeed(a.it, b.it); if (l.t >= 1) finishCross(l);
  }
}

// ---- 守衛 ------------------------------------------------------------------------------
const zoneOf = f => ZONES[Math.floor((f - 1) / 5) % ZONES.length];
const checkpoint = f => Math.floor((f - 1) / 5) * 5 + 1;
function elemMult(sp, z) { const e = SPEC[sp].el; return e.some(x => z.weak.includes(x)) ? tune.weak_mult : e.every(x => z.res.includes(x)) ? tune.resist_mult : 1; }
/** 守衛穿上 eq 之後在某一區的能力與「戰力」 */
function calc(eq, z = zoneOf(state.floor)) {
  let atk = tune.guard_atk, hp = tune.guard_hp; const f = {}; for (const k of AFKEYS) f[k] = 0;
  for (const it of eq) if (it) {
    const s = SPEC[it.sp], k = 1 + tune.vig_gain * (it.vig - 1); atk += s.atk * k * elemMult(it.sp, z); hp += s.hp * k;
    for (const [a, lv] of it.aff) f[a] += lv * AFF[a].per;
  }
  atk *= 1 + f.sharp; hp *= 1 + f.sturdy; const rate = 1 + f.swift;
  const dps = atk * rate * (1 + f.crit) * (1 + f.echo), ehp = hp * (1 + f.thorn * .15) + f.leech * dps * 6;
  return { atk, hp, rate, f, dps, power: Math.round(Math.sqrt(dps * ehp) * 2) };
}
/** 換上 it 最划算的位置與前後戰力 */
function bestSwap(it) {
  const now = calc(state.eq), slots = !state.eq[0] ? [0] : !state.eq[1] ? [1] : [0, 1]; let b = null;
  for (const s of slots) { const e = [...state.eq]; e[s] = it; const c = calc(e); if (!b || c.power > b.after.power) b = { slot: s, before: now, after: c }; }
  b.pct = Math.round((b.after.power / b.before.power - 1) * 100); return b;
}
function equip(it, slot) {
  const b = bestSwap(it); if (slot == null) slot = b.slot;
  const old = state.eq[slot], before = calc(state.eq); takeItem(it); state.eq[slot] = it; if (old) addItem(old);
  const after = calc(state.eq); state.g.hp = Math.min(after.hp, state.g.hp + Math.max(0, after.hp - before.hp));
  emit('equip', { it, old, before, after });
}
function spawn() {
  const z = zoneOf(state.floor), boss = state.floor % 5 === 0, k = boss ? z.boss : pick(z.foes), d = FOES[k], f = state.floor - 1;
  const hp = tune.foe_hp * Math.pow(tune.foe_hp_growth, f) * (boss ? tune.boss_hp : d.hp);
  state.foe = { k, boss, hp, max: hp, atk: tune.foe_atk * Math.pow(tune.foe_atk_growth, f) * (boss ? tune.boss_atk : d.atk), cd: d.iv, block: d.guard || 0 };
  emit('spawn', {});
}
function dropSeed(sp) {
  const zi = Math.floor((state.floor - 1) / 5);
  if (!sp) {
    const hy = SPKEYS.filter(k => SPEC[k].tier === 1 && known(k)), lg = SPKEYS.filter(k => SPEC[k].tier === 2 && known(k)), r = rng();
    if (lg.length && zi >= 4 && r < .02) sp = pick(lg); else if (hy.length && r < .02 + zi * tune.hybrid_drop) sp = pick(hy);
    else { const c = k => state.seeds.filter(s => s.sp === k).length + state.tiles.filter(p => p && p.it.sp === k).length; const a = pick(NATIVES), b = pick(NATIVES); sp = c(a) <= c(b) ? a : b; }
  }
  const n = Math.min(3, 1 + Math.floor(rng() * (1.3 + zi * .4))), aff = [];
  for (let i = 0; i < n; i++) { const k = pick(AFKEYS.filter(k => !aff.some(a => a[0] === k))); aff.push([k, 1 + Math.floor(rng() * (1.6 + zi * .5))]); }
  aff.sort((p, q) => q[1] - p[1]);
  const it = mk(sp, { vig: 1 + Math.floor(state.floor / 3) + Math.floor(rng() * 2), aff });
  if (SPEC[sp].tier === 0 && !known(sp)) state.disc[sp] = { t: state.t, best: 0, n: 0, seen: 1 };
  addItem(it); if (state.rep) state.rep.seeds.push(sp); emit('drop', { it }); return it;
}
function foeDown() {
  const e = state.foe, off = state.rep ? tune.offline_drop : 1; state.kills++; state.foe = null; state.foeT = tune.spawn_gap; state.g.venom = 0;
  if (state.rep) state.rep.kills++;
  emit('kill', { e });
  if (FIRST_DROPS[state.kills]) dropSeed(FIRST_DROPS[state.kills]);
  else if (!e.boss && rng() < tune.seed_drop * (1 + calc(state.eq).f.luck) * off) dropSeed();
  let fert = 0; if (rng() < tune.fert_drop * off) fert = 1 + (rng() < .1 * zoneIndex() ? 1 : 0);
  if (e.boss) { dropSeed(); dropSeed(); fert += 5 + state.floor; }
  if (fert) { state.fert += fert; if (state.rep) state.rep.fert += fert; emit('fert', { n: fert }); }
  if (++state.floorK >= (e.boss ? 1 : tune.floor_kills)) {
    if (e.boss) { const first = state.floor > state.cleared; state.cleared = Math.max(state.cleared, state.floor); emit('bossdown', { first }); }
    state.floor++; state.floorK = 0; state.maxFloor = Math.max(state.maxFloor, state.floor); emit('floor', {});
  }
}
const zoneIndex = () => Math.floor((state.floor - 1) / 5);
function battleStep(dt) {
  const g = state.g, st = battleStep.c && battleStep.k === battleKey() ? battleStep.c : (battleStep.k = battleKey(), battleStep.c = calc(state.eq));
  if (g.rest > 0) {
    g.rest -= dt; g.hp = Math.min(st.hp, g.hp + st.hp / tune.rest_time * dt);
    if (g.rest <= 0) { g.rest = 0; g.hp = st.hp; g.cd = .5; state.foe = null; state.foeT = .5; emit('wake', {}); }
    return;
  }
  if (!state.foe) { state.foeT -= dt; g.hp = Math.min(st.hp, g.hp + st.hp * tune.heal_between * dt / tune.spawn_gap); if (state.foeT <= 0) spawn(); return; }
  const e = state.foe, d = FOES[e.k], z = zoneOf(state.floor);
  g.cd -= dt; e.cd -= dt;
  if (g.cd <= 0) {
    g.cd += 1 / st.rate; const n = rng() < st.f.echo ? 2 : 1;
    for (let i = 0; i < n; i++) {
      if (e.block) { e.block = 0; emit('hit', { foe: 1, txt: '擋下' }); continue; }
      if (d.dodge && rng() < d.dodge) { emit('hit', { foe: 1, txt: '閃避' }); continue; }
      const crit = rng() < st.f.crit, dmg = st.atk * (crit ? 2 : 1) * (.9 + rng() * .2);
      e.hp -= dmg; g.hp = Math.min(st.hp, g.hp + dmg * st.f.leech);
      const ms = state.eq.filter(Boolean).map(w => elemMult(w.sp, z));
      emit('hit', { foe: 1, n: Math.round(dmg), crit, weak: ms.some(m => m > 1), res: ms.length && ms.every(m => m < 1) });
    }
  }
  if (e.hp <= 0) { foeDown(); return; }
  if (e.cd <= 0) {
    e.cd += d.iv; const dmg = e.atk * (.9 + rng() * .2); g.hp -= dmg; if (d.venom) g.venom = 3;
    if (st.f.thorn) e.hp -= dmg * st.f.thorn; emit('hit', { foe: 0, n: Math.max(1, Math.round(dmg)) });
  }
  if (g.venom > 0) { g.venom -= dt; g.hp -= st.hp * d.venom * dt; }
  if (g.hp <= 0) {
    g.hp = 0; g.rest = tune.rest_time; g.venom = 0; state.lost++; if (state.rep) state.rep.lost++;
    const boss = e.boss; state.lastLoss = { floor: state.floor, boss, k: e.k }; state.floor = checkpoint(state.floor); state.floorK = 0; state.foe = null; emit('faint', { boss, k: e.k });
  }
}
const battleKey = () => zoneIndex() + '|' + state.eq.map(e => e ? e.id : 0).join();
/** 離線結算：用較粗的時間步跑同一套規則 */
function runOffline(sec) {
  const s = Math.min(sec, tune.offline_cap_h * 3600), rep = { away: sec, used: s, kills: 0, fert: 0, seeds: [], ripe: 0, cross: 0, lost: 0, from: state.maxFloor };
  state.rep = rep; for (let t = 0; t < s; t += .2) { farmStep(.2); battleStep(.2); state.t += .2; }
  state.rep = null; rep.to = state.maxFloor; return rep;
}
