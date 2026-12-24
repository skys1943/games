// 平衡驗收：四種機器人固定種子對打。2 條執行緒。
// 用法：node test/balance.mjs [局數] ['{"kingTurn":12}' 暫時覆寫 RULES，只供試數值]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { RULES, ROWS, COLS, createRun, chain, act } from '../src/sim.js';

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
const foes = (s) => s.units.filter((u) => !u.mine);
function empties(s) {
  const used = new Set(s.units.map((u) => u.row * COLS + u.col));
  if (s.king) used.add(s.king.row * COLS + s.king.col);
  const out = [];
  for (let i = 0; i < ROWS * COLS; i++) if (!used.has(i)) out.push({ row: Math.floor(i / COLS), col: i % COLS });
  return out;
}
const one = (r, list) => list[Math.floor(r() * list.length)];
const longest = (s) => foes(s).map((u) => ({ id: u.id, ...chain(s, u.id) }))
  .reduce((a, b) => (b.kingDead > a.kingDead || (b.kingDead === a.kingDead && b.count > a.count) ? b : a));

function placeRandom(s, r) {
  const cells = empties(s);
  return cells.length ? { type: 'place', hand: 0, ...one(r, cells), dir: Math.floor(r() * 4) } : null;
}
const bots = {
  // 亂點：殺或轉各半，手上亡靈隨機放
  random(s, r) {
    const spot = s.hand.length && r() < 0.5 ? placeRandom(s, r) : null;
    return [spot || { type: r() < 0.5 ? 'kill' : 'turn', id: one(r, foes(s)).id }];
  },
  greedy(s, r) {
    const spot = s.hand.length ? placeRandom(s, r) : null;
    return [spot || { type: 'kill', id: longest(s).id }];
  },
  casual: (s) => casual(s),
  think: (s) => think(s),
};

/* ---------- 一般玩家：只看當下，最像真人的基準 ---------- */
const leaksAfter = (s, dead) => foes(s).filter((u) => u.row === ROWS - 1 && !dead.has(u.id)).length;
function casualKill(s) {
  let best = null;
  for (const u of foes(s)) {
    const c = chain(s, u.id);
    const hit = s.king ? c.kingDmg : 0; // 進場前掉的血跟連鎖長度同方向，不另外加分
    const v = c.kingDead ? 1e3 : c.count + hit * 2 - leaksAfter(s, new Set(c.waves.flat().map((x) => x.id))) * 4;
    if (!best || v > best.v) best = { v, a: { type: 'kill', id: u.id } };
  }
  return best;
}
const maxCount = (s) => Math.max(...foes(s).map((u) => chain(s, u.id).count));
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
    const leaks = leaksAfter(s, new Set()) * 4;
    for (const u of foes(s)) {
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
    const c = chain(s, a.id);
    if (c.kingDead) return { win: true };
    const dead = new Set(c.waves.flat().map((x) => x.id));
    units = units.filter((u) => !dead.has(u.id));
    count = c.count;
    dmg = c.kingDmg;
    if (count >= RULES.keepAt && s.hand.length < RULES.handMax) gain = 1;
  }
  let leaks = 0;
  const next = [];
  for (const u of units) {
    if (u.row + 1 >= ROWS) { if (!u.mine) leaks++; continue; }
    next.push({ ...u, row: u.row + 1, dir: a.type === 'turn' && u.id === a.id ? (u.dir + 1) % 4 : u.dir });
  }
  for (const p of s.preview) next.push({ ...p, row: 0, mine: false });
  let king = s.king && { ...s.king, row: s.king.row + 1, hp: s.king.hp - dmg };
  if (s.turn + 1 === RULES.kingTurn) king = { row: 0, col: RULES.kingCol, hp: s.kingHp - dmg, max: s.kingMax };
  return { win: false, count, dmg, leaks, lives: s.lives - leaks, souls: s.hand.length + gain, units: next, king, kingHp: s.kingHp - dmg };
}
const ROW_RISK = [0, 0.05, 0.2, 0.6, 1.6, 4];
const SOUL = 5;
const LIFE = 14;
const HURT = 1.5; // 國王 1 滴血值多少
function risk(units, dead) {
  let x = 0;
  for (const u of units) if (!u.mine && !dead.has(u.id)) x += ROW_RISK[u.row];
  return x;
}
function value(p) {
  if (p.win) return 1e6;
  if (p.lives <= 0 || (p.king && p.king.row >= ROWS)) return -1e6 + p.count;
  let best = -1e9;
  for (const u of p.units) {
    if (u.mine) continue;
    const c = chain(p, u.id);
    let v;
    if (c.kingDead) v = 1000;
    else {
      const dead = new Set(c.waves.flat().map((x) => x.id));
      let out = 0;
      for (const w of p.units) if (!w.mine && w.row === ROWS - 1 && !dead.has(w.id)) out++;
      v = c.count * 0.3 + c.kingDmg * HURT - risk(p.units, dead) - out * LIFE - (out >= p.lives ? 500 : 0)
        + (c.count >= RULES.keepAt && p.souls < RULES.handMax ? SOUL * 0.6 : 0);
    }
    if (v > best) best = v;
  }
  return best + p.dmg * HURT - p.leaks * LIFE * (p.king ? 0.5 : 1) + p.souls * SOUL;
}
function bestMove(s) {
  let best = { v: -Infinity, a: null };
  for (const u of foes(s)) {
    for (const type of ['kill', 'turn']) {
      if (type === 'turn' && u.row === ROWS - 1) continue;
      const a = { type, id: u.id };
      const v = value(project(s, a));
      if (v > best.v) best = { v, a };
    }
  }
  return best.a ? best : { v: -1e9, a: { type: 'kill', id: foes(s)[0].id } };
}
function think(s) {
  let top = bestMove(s);
  let acts = [top.a];
  if (s.hand.length && top.v < 900) {
    // 每種放法先看「放完馬上殺」有多好，再挑前幾名完整往後看
    const tries = [];
    const seen = new Set();
    s.hand.forEach((h, hand) => {
      if (seen.has(h.type)) return;
      seen.add(h.type);
      for (const cell of empties(s)) {
        for (let dir = 0; dir < 4; dir++) {
          const unit = { id: -1, type: h.type, dir, ...cell, mine: true };
          const after = { ...s, units: [...s.units, unit], hand: s.hand.filter((_, i) => i !== hand) };
          const c = longest(after);
          tries.push({ a: { type: 'place', hand, ...cell, dir }, after, q: c.kingDead ? 1e3 : c.count + c.kingDmg });
        }
      }
    });
    tries.sort((a, b) => b.q - a.q);
    for (const t of tries.slice(0, s.king ? 30 : 10)) {
      const m = bestMove(t.after);
      if (m.v > top.v + 0.5) { top = m; acts = [t.a, m.a]; }
    }
  }
  return acts;
}

function play(kind, seed) {
  const r = rand(seed * 7919 + 13);
  let s = createRun({ seed });
  const out = { won: false, turns: 0, chains: [], kill: 0, turn: 0, place: 0, hits: 0, differ: 0, king: false, leaked: 0 };
  while (s.phase === 'play') {
    for (const a of bots[kind](s, r)) {
      if (kind === 'think' && a.type !== 'place') {
        if (a.type === 'turn' || chain(s, a.id).count < longest(s).count) out.differ++;
      }
      const { state, event } = act(s, a);
      if (!event) throw new Error(`機器人 ${kind} 走了不合法的一步 ${JSON.stringify(a)}`);
      out[a.type]++;
      if (event.kingHit) out.hits++;
      if (a.type === 'kill') out.chains.push(event.count);
      out.leaked += event.leaked.length;
      // 國王走掉後狀態裡沒有他，剩血要在行動當下算
      if (s.king) out.hpLeft = Math.max(0, s.king.hp - (event.kingDmg || 0)) / s.king.max;
      else if (state.king) out.hpLeft = state.king.hp / state.king.max;
      s = state;
      out.king ||= !!s.king;
    }
  }
  out.won = s.phase === 'won';
  out.byLives = s.phase === 'lost' && s.lives === 0;
  out.turns = s.turn;
  out.best = s.best;
  return out;
}

if (!isMainThread) {
  Object.assign(RULES, workerData.rules);
  const res = {};
  for (const [name, kind, n, rules] of workerData.jobs) {
    const keep = RULES.keepAt;
    Object.assign(RULES, rules);
    res[name] = [];
    for (let i = workerData.part; i < n; i += 2) res[name].push(play(kind, 1000 + i));
    RULES.keepAt = keep;
  }
  parentPort.postMessage(res);
} else {
  const t0 = Date.now();
  const n = Number(process.argv[2]) || 300;
  const rules = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  const jobs = [
    ['亂點', 'random', n, {}], ['貪心', 'greedy', n, {}], ['一般玩家', 'casual', n, {}],
    ['會想的', 'think', n, {}], ['會想的（無留魂）', 'think', n, { keepAt: 999 }],
  ];
  const parts = await Promise.all([0, 1].map((part) => new Promise((ok, bad) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part, jobs, rules } });
    w.on('message', ok);
    w.on('error', bad);
  })));
  const all = Object.fromEntries(jobs.map(([k]) => [k, [...parts[0][k], ...parts[1][k]]]));
  const pct = (x) => Math.round(x * 1000) / 10;
  const share = (list, f) => pct(list.filter(f).length / list.length);
  const mid = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  const add = (list, f) => list.reduce((x, g) => x + f(g), 0);
  const stat = {};
  for (const [k, g] of Object.entries(all)) {
    stat[k] = {
      win: share(g, (x) => x.won), 命盡: share(g, (x) => x.byLives), 見到國王: share(g, (x) => x.king),
      連鎖中位: mid(g.flatMap((x) => x.chains)), 連10局: share(g, (x) => x.best >= 10),
      轉占: pct(add(g, (x) => x.turn) / add(g, (x) => x.turn + x.kill)), 放魂局: share(g, (x) => x.place),
      平均回合: Math.round(add(g, (x) => x.turns) / g.length * 10) / 10,
      輸局王剩血: pct(mid(g.filter((x) => !x.won && x.king).map((x) => x.hpLeft)) ?? 0), 砍王均: Math.round(add(g, (x) => x.hits) / Math.max(1, g.filter((x) => x.king).length) * 10) / 10,
      漏人均: Math.round(add(g, (x) => x.leaked) / g.length * 10) / 10,
    };
  }
  console.table(stat);
  const T = stat['會想的'];
  const G = stat['貪心'];
  const g = all['會想的'];
  console.log(`會想的與「殺當下最長」選擇不同的回合：${pct(add(g, (x) => x.differ) / add(g, (x) => x.turn + x.kill))}%`);
  const checks = [
    ['亂點勝率 <8%', stat['亂點'].win, (x) => x < 8],
    ['貪心勝率 15～35%', G.win, (x) => x >= 15 && x <= 35],
    ['會想的勝率 55～80%', T.win, (x) => x >= 55 && x <= 80],
    ['會想的比貪心高 ≥25 點', T.win - G.win, (x) => x >= 25],
    ['會想的「轉」占 10～40%', T.轉占, (x) => x >= 10 && x <= 40],
    ['放過亡靈的局 ≥50%', T.放魂局, (x) => x >= 50],
    ['拿掉留魂至少掉 10 點', T.win - stat['會想的（無留魂）'].win, (x) => x >= 10],
    ['連鎖中位數 3～7（會想的）', T.連鎖中位, (x) => x >= 3 && x <= 7],
    ['連鎖中位數 3～7（貪心）', G.連鎖中位, (x) => x >= 3 && x <= 7],
    ['連 10 具以上的局 ≥50%（會想的）', T.連10局, (x) => x >= 50],
  ];
  console.log(`參考：貪心見到國王的局 ${G.見到國王}%（希望 ≥50%）；「輸局王剩血」是輸掉且見過國王的局，剩血比例的中位數（%）`);
  const C = stat['一般玩家'];
  const goal = (x, lo, hi) => (x >= lo && x <= hi ? '達標' : '未達');
  console.log(`一般玩家：勝率 ${C.win}%（目標 25～50%，${goal(C.win, 25, 50)}）、看到國王 ${C.見到國王}%、見王局平均砍王 ${C.砍王均} 次、輸局國王剩血中位 ${C.輸局王剩血}%`);
  console.log(`會想的新目標 55～85%：${T.win}%，${goal(T.win, 55, 85)}（下面仍照原門檻 55～80% 判定）`);
  let bad = 0;
  for (const [name, v, ok] of checks) {
    if (!ok(v)) bad++;
    console.log(`${ok(v) ? '通過' : '沒過'}  ${name}：${Math.round(v * 10) / 10}`);
  }
  console.log(`${n} 局／種，${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
  if (bad) process.exitCode = 1;
}
