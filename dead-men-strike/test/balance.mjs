// 平衡驗收：固定種子讓機器人對打，結果和執行緒數無關。第一位國王量 rules:3（護駕）；門檻在 docs/guard.md、bones.md、order.md；rules:1（原版）只印出供參考。
// 用法：node test/balance.mjs [局數] ['{"kingHp":60}' 暫時覆寫 rules:3 的數值，只供試數值] [執行緒數，預設 4]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { BONES, BONE_INFO, COMBOS, ROWS, COLS, createRun, rulesOf, act, canTurn, swings, TYPES } from '../src/sim.js';

/* ---------- 機器人自己的亂數（與規則無關） ---------- */
function rand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* ---------- 快算連鎖 ---------- */
// 機器人一局要試幾萬串，用位元遮罩算；格子表直接問規則層的 swings，每次真的殺人時再和 act 的結果核對（見 play）
const tables = new Map();
function tableOf(bones) {
  const key = bones.join();
  if (!tables.has(key)) {
    const empty = { units: [], king: null, bones };
    const mask = (cells) => cells.reduce((m, c) => m | (1 << (c.row * COLS + c.col)), 0);
    tables.set(key, Array.from({ length: TYPES.length * 4 * 2 * ROWS * COLS }, (_, i) => {
      const cell = i % 30, code = (i - cell) / 30, type = TYPES[code >> 3];
      const list = swings(empty, { type, dir: (code >> 1) & 3, mine: !!(code & 1), row: Math.floor(cell / COLS), col: cell % COLS });
      // 弓只中第一個人，要留順序；其他的整片都中
      return list.map((w) => ({ again: w.kind === 'recoil', mask: mask(w.cells), order: type === 'bow' && w.kind !== 'burst' ? w.cells.map((c) => 1 << (c.row * COLS + c.col)) : null }));
    }));
  }
  return tables.get(key);
}
const boards = new WeakMap();
function boardOf(s) {
  let b = boards.get(s);
  if (!b) {
    b = { live: 0, king: 0, code: new Uint8Array(ROWS * COLS), table: tableOf(s.bones) };
    for (const u of s.units) {
      const i = u.row * COLS + u.col;
      b.live |= 1 << i;
      b.code[i] = TYPES.indexOf(u.type) * 8 + u.dir * 2 + (u.mine ? 1 : 0);
    }
    if (s.king && s.king.row < ROWS) b.king = 1 << (s.king.row * COLS + s.king.col);
    boards.set(s, b);
  }
  return b;
}
const bit = (u) => 1 << (u.row * COLS + u.col);
// 回傳和規則層 chain 同名的欄位；dead 是倒下的格子遮罩
function quick(s, u) {
  const { king, code, table, live: all } = boardOf(s);
  let live = (all | king) & ~bit(u);
  let wave = bit(u);
  let dead = wave;
  let count = 0;
  let kingHits = 0;
  while (wave) {
    let struck = 0;
    for (let w = wave; w; w &= w - 1) {
      const i = 31 - Math.clz32(w & -w);
      count++;
      let hit = 0;
      for (const x of table[code[i] * 30 + i]) {
        if (x.again && hit) break;
        if (x.order) { for (const c of x.order) if (live & c) { hit |= c; break; } } else hit |= live & x.mask;
      }
      if (hit & king) kingHits++;
      struck |= hit;
    }
    wave = struck & ~king;
    live &= ~wave;
    dead |= wave;
  }
  const hp = s.king ? s.king.hp : s.kingHp - 1;
  // rules:3 的第一位國王：砍到他的每個人各加一次；其他規則整串只加一次
  const each = s.rules === 3 && s.boss === 1;
  const kingHit = kingHits > 0;
  const kingDmg = Math.min(hp, count + rulesOf(s).kingBonus * (each ? kingHits : +kingHit));
  return { id: u.id, count, kingHit, kingHits, kingDmg, kingDead: !!s.king && kingDmg === hp, dead };
}
const foes = (s) => s.units.filter((u) => !u.mine);
const leaky = (u) => !u.mine && !u.guard; // 走出底線會扣命的
function empties(s) {
  const used = new Set(s.units.map((u) => u.row * COLS + u.col));
  if (s.king) used.add(s.king.row * COLS + s.king.col);
  const out = [];
  for (let i = 0; i < ROWS * COLS; i++) if (!used.has(i)) out.push({ row: Math.floor(i / COLS), col: i % COLS });
  return out;
}
const one = (r, list) => list[Math.floor(r() * list.length)];
const longest = (s) => foes(s).map((u) => quick(s, u))
  .reduce((a, b) => (b.kingDead > a.kingDead || (b.kingDead === a.kingDead && b.count > a.count) ? b : a));

function placeRandom(s, r) {
  const cells = empties(s);
  return cells.length ? { type: 'place', hand: 0, ...one(r, cells), dir: Math.floor(r() * 4) } : null;
}
const bots = {
  // 亂點：殺或轉各半，手上亡靈隨機放
  random(s, r) {
    const spot = s.hand.length && r() < 0.5 ? placeRandom(s, r) : null;
    const type = r() < 0.5 || !s.units.some(canTurn) ? 'kill' : 'turn';
    return [spot || { type, id: one(r, type === 'turn' ? s.units.filter(canTurn) : foes(s)).id }];
  },
  greedy(s, r) {
    const spot = s.hand.length ? placeRandom(s, r) : null;
    return [spot || { type: 'kill', id: longest(s).id }];
  },
  casual: (s) => casual(s),
  think: (s) => think(s),
  blind: (s) => think({ ...s, order: [] }), // 會想，但不看號令王標了誰
  long: (s) => think(s, longestMove),
};

/* ---------- 選骨 ---------- */
// 目前盤面（手上有亡靈時，再加上「放在最好的位置後」的盤面）最長連鎖的平均；同分看全體平均連幾具
function boneScore(s, id) {
  const now = { ...s, bones: [...s.bones, id] };
  const lens = foes(now).map((u) => quick(now, u).count);
  let long = Math.max(...lens);
  if (s.hand.length) {
    let top = 0;
    eachPlace(now, (after) => { top = Math.max(top, maxCount(after)); });
    long = (long + top) / 2;
  }
  return long + lens.reduce((a, b) => a + b, 0) / lens.length / 100;
}
const smartBone = (s) => s.offer.map((id) => ({ id, v: boneScore(s, id) })).reduce((a, b) => (b.v > a.v ? b : a)).id;
function eachPlace(s, f) {
  s.hand.forEach((h, hand) => {
    if (s.hand.findIndex((x) => x.type === h.type) < hand) return;
    for (const cell of empties(s)) for (let dir = 0; dir < 4; dir++) {
      f({ ...s, hand: s.hand.filter((_, i) => i !== hand), units: [...s.units, { id: -1, type: h.type, dir, ...cell, mine: true }] },
        { type: 'place', hand, ...cell, dir });
    }
  });
}

/* ---------- 一般玩家：只看當下，最像真人的基準 ---------- */
const leaksAfter = (s, dead) => s.units.filter((u) => leaky(u) && u.row === ROWS - 1 && !(dead & bit(u))).length;
function casualKill(s) {
  let best = null;
  for (const u of foes(s)) {
    const c = quick(s, u);
    const hit = s.king ? c.kingDmg : 0; // 進場前掉的血跟連鎖長度同方向，不另外加分
    const v = c.kingDead ? 1e3 : c.count + hit * 2 - leaksAfter(s, c.dead) * 4;
    if (!best || v > best.v) best = { v, a: { type: 'kill', id: u.id } };
  }
  return best;
}
const maxCount = (s) => Math.max(...foes(s).map((u) => quick(s, u).count));
function casual(s) {
  let now = maxCount(s);
  const acts = [];
  // 亡靈：放在讓當下最長連鎖變長最多的格子與面向；放哪都不會變長就先留著
  while (s.hand.length) {
    let top = { n: now };
    s.hand.forEach((h, hand) => {
      for (const cell of empties(s)) for (let dir = 0; dir < 4; dir++) {
        const after = { ...s, hand: s.hand.filter((_, i) => i !== hand),
          units: [...s.units, { id: -1 - acts.length, type: h.type, dir, ...cell, mine: true }] };
        const n = maxCount(after);
        if (n > top.n) top = { n, after, a: { type: 'place', hand, ...cell, dir } };
      }
    });
    if (!top.a) break;
    acts.push(top.a);
    now = top.n;
    s = top.after;
  }
  let best = casualKill(s);
  if (now <= 2) {
    const leaks = leaksAfter(s, 0) * 4;
    for (const u of s.units.filter(canTurn)) {
      const v = maxCount({ ...s, units: s.units.map((x) => (x === u ? { ...x, dir: (x.dir + 1) % 4 } : x)) }) - leaks;
      if (v > best.v) best = { v, a: { type: 'turn', id: u.id } };
    }
  }
  return [...acts, best.a];
}

/* ---------- 會想的：只看盤面、手牌、命、國王與預告列 ---------- */
// 自己推演下一回合的盤面：不呼叫 act，也不讀 rng，免得偷看到還沒預告的來敵。
function project(s, a) {
  let units = s.units;
  let gain = 0;
  let count = 0;
  let dmg = 0;
  if (a.type === 'kill') {
    const c = quick(s, s.units.find((u) => u.id === a.id));
    if (c.kingDead) return { win: true };
    units = units.filter((u) => !(c.dead & bit(u)));
    count = c.count;
    dmg = c.kingDmg;
    const R = rulesOf(s);
    if (count >= R.keepAt) gain = Math.min(R.twoAt && count >= R.twoAt ? 2 : 1, R.handMax - s.hand.length);
  }
  let leaks = 0;
  const next = [];
  for (const u of units) {
    if (u.row + 1 >= ROWS) { if (leaky(u)) leaks++; continue; }
    next.push({ ...u, row: u.row + 1, dir: (u.dir + (a.type === 'turn' && u.id === a.id ? 1 : 0) + (s.order.includes(u.id) ? 1 : 0)) % 4 });
  }
  for (const p of s.preview) next.push({ ...p, row: 0, mine: false });
  // 護衛只看畫面標出來的落點；有人站著就不來
  for (const g of s.guards) if (!next.some((u) => u.row === g.row && u.col === g.col)) next.push({ ...g, mine: false, guard: true });
  let king = s.king && { ...s.king, row: s.king.row + 1, hp: s.king.hp - dmg };
  if (s.turn + 1 === rulesOf(s).kingTurn) king = { row: 0, col: rulesOf(s).kingCol, hp: s.kingHp - dmg, max: s.kingMax };
  return { win: false, rules: s.rules, boss: s.boss, bones: s.bones, count, dmg, leaks, lives: s.lives - leaks, souls: s.hand.length + gain, units: next, king, kingHp: s.kingHp - dmg };
}
const ROW_RISK = [0, 0.05, 0.2, 0.6, 1.6, 4];
const SOUL = 5;
const LIFE = 14;
const HURT = 1.5; // 國王 1 滴血值多少
function risk(units, dead) {
  let x = 0;
  for (const u of units) if (leaky(u) && !(dead & bit(u))) x += ROW_RISK[u.row];
  return x;
}
function value(p) {
  if (p.win) return 1e6;
  if (p.lives <= 0 || (p.king && p.king.row >= ROWS)) return -1e6 + p.count;
  let best = -1e9;
  for (const u of p.units) {
    if (u.mine) continue;
    const c = quick(p, u);
    let v;
    if (c.kingDead) v = 1000;
    else {
      const { dead } = c;
      let out = 0;
      for (const w of p.units) if (leaky(w) && w.row === ROWS - 1 && !(dead & bit(w))) out++;
      v = c.count * 0.3 + c.kingDmg * HURT - risk(p.units, dead) - out * LIFE - (out >= p.lives ? 500 : 0)
        + (c.count >= rulesOf(p).keepAt && p.souls < rulesOf(p).handMax ? SOUL * 0.6 : 0);
    }
    if (v > best) best = v;
  }
  return best + p.dmg * HURT - p.leaks * LIFE * (p.king ? 0.5 : 1) + p.souls * SOUL;
}
function bestThink(s) {
  let best = { v: -Infinity, a: null };
  for (const u of foes(s)) {
    for (const type of ['kill', 'turn']) {
      if (type === 'turn' && (!canTurn(u) || u.row === ROWS - 1)) continue;
      const a = { type, id: u.id };
      const v = value(project(s, a));
      if (v > best.v) best = { v, a };
    }
  }
  return best.a ? best : { v: -1e9, a: { type: 'kill', id: foes(s)[0].id } };
}
// 每回合一定殺當下最長的（殺得死國王例外）；同長才往後看。用來量「會想」值多少
function longestMove(s) {
  const all = foes(s).map((u) => quick(s, u));
  const max = Math.max(...all.map((c) => c.count));
  return all.filter((c) => c.kingDead || c.count === max).map((c) => ({ type: 'kill', id: c.id }))
    .map((a) => ({ a, v: value(project(s, a)) })).reduce((a, b) => (b.v > a.v ? b : a));
}
function think(s, bestMove = bestThink) {
  let top = bestMove(s);
  let acts = [top.a];
  if (s.hand.length && top.v < 900) {
    // 每種放法先看「放完馬上殺」有多好，再挑前幾名完整往後看
    const tries = [];
    eachPlace(s, (after, a) => {
      const c = longest(after);
      tries.push({ a, after, q: c.kingDead ? 1e3 : c.count + c.kingDmg });
    });
    tries.sort((a, b) => b.q - a.q);
    for (const t of tries.slice(0, s.king ? 30 : 10)) {
      const m = bestMove(t.after);
      if (m.v > top.v + 0.5) { top = m; acts = [t.a, m.a]; }
    }
  }
  return acts;
}

// want：指定要撿的骨頭（第一根、第二根），沒指定的照機器人自己的選法
function play(kind, seed, rules, want = [], boss = 1) {
  const r = rand(seed * 7919 + 13);
  let s = createRun({ seed, rules, boss });
  const out = { turns: 0, chains: [], kill: 0, turn: 0, place: 0, bone: 0, hits: 0, most: 0, differ: 0, king: false, leaked: 0 };
  while (s.phase === 'play') {
    let acts;
    if (s.offer) {
      const id = want.find((b) => s.offer.includes(b))
        || (kind === 'random' || kind === 'greedy' ? one(r, s.offer) : smartBone(s));
      acts = [{ type: 'bone', id }];
    } else acts = bots[kind](s, r);
    for (const a of acts) {
      if (kind === 'think' && (a.type === 'kill' || a.type === 'turn')) {
        if (a.type === 'turn' || quick(s, s.units.find((u) => u.id === a.id)).count < longest(s).count) out.differ++;
      }
      const guess = a.type === 'kill' && quick(s, s.units.find((u) => u.id === a.id));
      const { state, event } = act(s, a);
      if (!event) throw new Error(`機器人 ${kind} 走了不合法的一步 ${JSON.stringify(a)}`);
      if (guess && ['count', 'kingHit', 'kingHits', 'kingDmg', 'kingDead'].some((k) => guess[k] !== event[k])) throw new Error(`快算和規則不同 ${JSON.stringify(s)}`);
      out[a.type]++;
      if (event.kingHit) out.hits++;
      out.most = Math.max(out.most, event.kingHits || 0);
      if (a.type === 'kill') out.chains.push(event.count);
      out.leaked += event.leaked.length;
      // 國王走掉後狀態裡沒有他，剩血要在行動當下算
      if (s.king) out.hpLeft = Math.max(0, s.king.hp - (event.kingDmg || 0)) / s.king.max;
      else if (state.king) out.hpLeft = state.king.hp / state.king.max;
      s = state;
      out.king ||= !!s.king;
    }
  }
  return Object.assign(out, { won: s.phase === 'won', byLives: s.phase === 'lost' && s.lives === 0, turns: s.turn, best: s.best, bones: s.bones });
}
// 開局會給的兩組骨頭（真的打到選骨才知道，這裡用試打取得）
function offersOf(seed) {
  let s = createRun({ seed });
  s = act(s, { type: 'kill', id: s.hint }).state;
  return [s.offer, BONES.filter((b) => !s.offer.includes(b))];
}
const FIRST = 1000; // 第一個種子
// 前 n 個「第一次就看得到這根」或「湊得出這組」的種子
function seedsFor(n, ok) {
  const out = [];
  for (let seed = FIRST; out.length < n; seed++) if (ok(offersOf(seed))) out.push(seed);
  return out;
}

/* ---------- 同一盤面換不換人 ---------- */
// 「換人」＝會想的那一手點的人（或殺改轉）不同；另列「最長換人」＝最長的那幾人完全換掉（同長不算）。
// 屍爆只量手上有亡靈時
function swapStats(part, parts, games) {
  const got = Object.fromEntries(BONES.map((b) => [b, { n: 0, swap: 0, long: 0 }]));
  const tops = (s, place) => {
    let max = 0;
    let ids = new Set();
    const see = (b) => {
      for (const u of foes(b)) {
        const { count } = quick(b, u);
        if (count > max) { max = count; ids = new Set(); }
        if (count === max) ids.add(u.id);
      }
    };
    if (place) eachPlace(s, see); else see(s);
    return ids;
  };
  const plan = (s) => { const a = think(s).at(-1); return a.type + a.id; };
  for (let i = part; i < games; i += parts) {
    let s = createRun({ seed: FIRST + i, rules: 1 });
    while (s.phase === 'play') {
      for (const place of s.hand.length ? [false, true] : [false]) {
        const before = tops(s, place);
        const did = plan(s);
        for (const b of place ? ['burst'] : BONES.filter((x) => x !== 'burst')) {
          const boned = { ...s, bones: [b] };
          got[b].n++;
          if (plan(boned) !== did) got[b].swap++;
          if (![...tops(boned, place)].some((id) => before.has(id))) got[b].long++;
        }
      }
      for (const a of casual(s)) s = act(s, a).state;
    }
  }
  return got;
}

if (!isMainThread) {
  const { jobs, part, threads, over, swapGames } = workerData;
  Object.assign(rulesOf({ rules: 3, boss: 1 }), over);
  const res = {};
  for (const { name, kind, rules, boss, seeds, want, keepAt } of jobs) {
    const R = rulesOf({ rules, boss });
    const keep = R.keepAt;
    if (keepAt) R.keepAt = keepAt;
    res[name] = seeds.filter((_, i) => i % threads === part).map((seed) => play(kind, seed, rules, want, boss));
    R.keepAt = keep;
  }
  parentPort.postMessage({ res, swap: swapStats(part, threads, swapGames) });
} else {
  const t0 = Date.now();
  const n = Number(process.argv[2]) || 600;
  const over = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  const threads = Math.max(1, Number(process.argv[4]) || 4);
  const seeds = (k) => Array.from({ length: k }, (_, i) => FIRST + i);
  const base = [['亂點', 'random'], ['貪心', 'greedy'], ['一般玩家', 'casual'], ['只挑最長', 'long'], ['會想的', 'think'], ['會想的（無留魂）', 'think', 999]];
  const per = Math.ceil(n / 2);
  const ORDER = [['號令 一般玩家', 'casual'], ['號令 只挑最長', 'long'], ['號令 會想的', 'think'], ['號令 會想但不看號令', 'blind']];
  const jobs = [
    ...base.map(([name, kind, keepAt]) => ({ name, kind, keepAt, rules: 3, seeds: seeds(n) })),
    ...base.map(([name, kind, keepAt]) => ({ name: `原版 ${name}`, kind, keepAt, rules: 1, seeds: seeds(per) })),
    ...ORDER.map(([name, kind]) => ({ name, kind, rules: 3, boss: 2, seeds: seeds(n) })),
    ...BONES.flatMap((b) => {
      const list = seedsFor(per, ([first]) => first.includes(b));
      return ['casual', 'think'].map((kind) => ({ name: `先拿 ${b} ${kind}`, kind, rules: 3, seeds: list, want: [b] }));
    }),
    ...COMBOS.map((key) => {
      const want = key.split('+');
      return { name: `組合 ${key}`, kind: 'think', rules: 3, want,
        seeds: seedsFor(per, ([first]) => first.includes(want[0]) !== first.includes(want[1])) };
    }),
  ];
  const parts = await Promise.all(Array.from({ length: threads }, (_, part) => new Promise((ok, bad) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part, threads, jobs, over, swapGames: 60 } });
    w.on('message', ok);
    w.on('error', bad);
  })));
  const all = Object.fromEntries(jobs.map(({ name }) => [name, parts.flatMap((p) => p.res[name])]));
  const pct = (x) => Math.round(x * 1000) / 10;
  const share = (list, f) => pct(list.filter(f).length / list.length);
  const mid = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  const add = (list, f) => list.reduce((x, g) => x + f(g), 0);
  const tidy = (x) => Math.round(x * 10) / 10;
  const stat = {};
  for (const { name: k } of jobs.slice(0, base.length * 2 + ORDER.length)) {
    const g = all[k];
    stat[k] = {
      win: share(g, (x) => x.won), 命盡: share(g, (x) => x.byLives), 見到國王: share(g, (x) => x.king),
      連鎖中位: mid(g.flatMap((x) => x.chains)), 連10局: share(g, (x) => x.best >= 10),
      轉占: pct(add(g, (x) => x.turn) / add(g, (x) => x.turn + x.kill)), 放魂局: share(g, (x) => x.place),
      兩根骨: share(g, (x) => x.bones.length === 2), 平均回合: tidy(add(g, (x) => x.turns) / g.length),
      輸局王剩血: pct(mid(g.filter((x) => !x.won && x.king).map((x) => x.hpLeft)) ?? 0),
      砍王均: tidy(add(g, (x) => x.hits) / Math.max(1, g.filter((x) => x.king).length)), 漏人均: tidy(add(g, (x) => x.leaked) / g.length),
    };
  }
  console.table(stat);
  const C = stat['一般玩家'], T = stat['會想的'], L = stat['只挑最長'];
  const g = all['會想的'];
  console.log(`參考：會想的與「殺當下最長」不同的回合 ${pct(add(g, (x) => x.differ) / add(g, (x) => x.turn + x.kill))}%；原版會想的比只挑最長高 ${tidy(stat['原版 會想的'].win - stat['原版 只挑最長'].win)} 點`);

  console.log('一局裡一串最多幾人砍到國王（全部的局；沒見到國王算 0 人）');
  console.table(Object.fromEntries(base.map(([name]) => {
    const most = all[name].map((x) => x.most);
    return [name, { 中位: mid(most), '≥2 人局%': pct(most.filter((x) => x >= 2).length / most.length), '≥3 人局%': pct(most.filter((x) => x >= 3).length / most.length), 最多: Math.max(...most) }];
  })));

  const avg = (C.win + T.win) / 2;
  const rate = (key) => Object.fromEntries(BONES.map((b) => {
    const sum = (k) => parts.reduce((x, p) => x + p.swap[b][k], 0);
    return [b, pct(sum(key) / sum('n'))];
  }));
  const swap = rate('swap'), swapLong = rate('long');
  const first = Object.fromEntries(BONES.map((b) => {
    const [c, t] = ['casual', 'think'].map((k) => share(all[`先拿 ${b} ${k}`], (x) => x.won));
    return [b, { 名稱: BONE_INFO[b].name, 一般: c, 會想: t, 與平均差: tidy((c + t) / 2 - avg), 換人: swap[b], 最長換人: swapLong[b] }];
  }));
  console.log(`每根骨頭先拿（各 ${per} 局；總平均 ${tidy(avg)}%）`);
  console.table(first);
  const combo = Object.fromEntries(COMBOS.map((key) => {
    const list = all[`組合 ${key}`];
    return [key, { 會想勝率: share(list, (x) => x.won), 最長連中位: mid(list.map((x) => x.best)), 最長連: Math.max(...list.map((x) => x.best)) }];
  }));
  console.log(`每組骨頭（會想的，各 ${per} 局）`);
  console.table(combo);

  const wins = Object.values(combo).map((x) => x.會想勝率);
  const [OC, OL, OT, OB] = ORDER.map(([name]) => stat[name].win);
  const checks = [
    ['一般玩家勝率 25～50%', C.win, (x) => x >= 25 && x <= 50],
    ['會想的勝率 60～88%', T.win, (x) => x >= 60 && x <= 88],
    ['會想的比只挑最長高 ≥20 點', T.win - L.win, (x) => x >= 20],
    ['亂點勝率 <8%', stat['亂點'].win, (x) => x < 8],
    ['一般玩家撿到第二根的局 ≥60%', C.兩根骨, (x) => x >= 60],
    ...BONES.map((b) => [`先拿${BONE_INFO[b].name}與平均差 15 點以內`, first[b].與平均差, (x) => Math.abs(x) <= 15]),
    ['最強的組合 <97%', Math.max(...wins), (x) => x < 97],
    ['最弱的組合 >25%', Math.min(...wins), (x) => x > 25],
    ['號令王：一般玩家 ≥10%', OC, (x) => x >= 10],
    ['號令王：會想的 60～88%', OT, (x) => x >= 60 && x <= 88],
    ['號令王：會想的比只挑最長高 ≥20 點', OT - OL, (x) => x >= 20],
    ['號令王：看號令比不看高 ≥15 點', OT - OB, (x) => x >= 15],
    ...BONES.map((b) => [`${BONE_INFO[b].name}讓最佳那刀換人 ≥15%`, swap[b], (x) => x >= 15]),
  ];
  let bad = 0;
  for (const [name, v, ok] of checks) {
    if (!ok(v)) bad++;
    console.log(`${ok(v) ? '通過' : '沒過'}  ${name}：${tidy(v)}`);
  }
  console.log(`${n} 局／種，${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
  if (bad) process.exitCode = 1;
}
