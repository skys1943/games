// 〈死人會補刀〉規則層：純函式，不碰 DOM、不用 Math.random，狀態可 JSON 化。
export const COLS = 5;
export const ROWS = 6;
export const TYPES = ['spear', 'bow', 'blade'];
export const TYPE_INFO = {
  spear: { name: '槍', desc: '刺前方連續兩格，會貫穿' },
  bow: { name: '弓', desc: '射中前方直線上第一個還活著的人，不限距離' },
  blade: { name: '刀', desc: '砍自己左手邊與右手邊各一格' },
};
export const RULES = {
  lives: 3,
  kingTurn: 7, // 第幾回合國王出現在列 0
  kingCol: 2,
  kingHp: 56, // 國王的血；每倒下一具扣 1 血，第 1 回合就開始算（進場前最少留 1 血）
  kingBonus: 3, // 連鎖裡有人砍到國王，整串再多扣幾血
  keepAt: 5, // 一次連鎖幾具以上留魂
  handMax: 2,
  openRows: 4, // 開局先站滿幾列
  openChain: 6, // 第 1 回合至少有一下能連幾具
  rowCount: [[3, 1], [4, 1]], // 每列人數：[人數, 權重]，人數至少 2
  typeWeight: [['spear', 4], ['bow', 3], ['blade', 4]],
  dirWeight: [[0, 1], [1, 1], [2, 1], [3, 1]],
  missBy: 4, // 結算時「多幾具（或讓國王多掉幾血）才算可惜」
};
// rules:2（撿骨頭）只寫和上面不同的；rules:1 是舊存檔與 ?plain，數值不可動
const RULES2 = {
  ...RULES,
  kingHp: 64,
  boneAt: 25, // 累計倒下幾具（含自己的亡靈）撿第二根骨頭
  twoAt: 10, // 一串幾具以上留兩魂
};
// rules:3（護駕，docs/guard.md）只改第一位國王；rules:2 是舊存檔，數值不可動
const RULES3 = {
  ...RULES2,
  kingHp: 84,
  guards: 2, // 國王進場後每回合叫幾名護衛；有護衛的規則裡，每個砍到國王的人各多扣 kingBonus
};
// 號令王（boss 2）只寫不同的，rules:2 與 3 共用
const RULES_ORDER = {
  ...RULES2,
  kingHp: 67,
  orderRows: 2, // 每回合標幾排
};
const boned = (rules) => rules === 2 || rules === 3; // 有骨頭的規則
export const rulesOf = (state) => (!boned(state.rules) ? RULES : state.boss === 2 ? RULES_ORDER : state.rules === 3 ? RULES3 : RULES2);

export const BONES = ['recoil', 'whirl', 'wrap', 'long', 'twin', 'burst'];
export const BONE_INFO = {
  recoil: { name: '回馬骨', desc: '槍兵弓兵揮空，轉身再打一次' },
  whirl: { name: '旋刀骨', desc: '刀兵連正前方也砍' },
  wrap: { name: '鬼牆骨', desc: '從左邊打出去，右邊回來' },
  long: { name: '長槍骨', desc: '槍刺到底' },
  twin: { name: '背箭骨', desc: '弓兵前後各射一箭' },
  burst: { name: '屍爆骨', desc: '你放下的亡靈一出手，周圍八格全倒' },
};
// 太強的一對永遠排在同一次三選一，所以一局不會同時拿到
const RIVALS = [['recoil', 'whirl']];
// 一局湊得出來的骨頭組合，鍵照 BONES 順序，如 'recoil+wrap'
export const COMBOS = BONES.flatMap((a, i) => BONES.slice(i + 1)
  .filter((b) => !RIVALS.some((p) => p.includes(a) && p.includes(b))).map((b) => `${a}+${b}`));

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const ALLY_ID = 9000; // 放下的亡靈編號從這裡起算，不佔用來敵編號
const GUARD_ID = 8000; // 護衛編號：8000 + 回合*10 + 第幾名
const inside = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const isInt = Number.isInteger;

/* ---------- 亂數：只在產生新列時使用 ---------- */
function roll(s) {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function pick(s, table) {
  let sum = 0;
  for (const [, w] of table) sum += w;
  let x = roll(s) * sum;
  for (const [v, w] of table) if ((x -= w) < 0) return v;
  return table[table.length - 1][0];
}
// 國王進場那回合中欄要空出來。編號由回合決定，與玩家行動無關。
function makeRow(s, firstId, kingRow) {
  const cols = [0, 1, 2, 3, 4];
  const n = pick(s, RULES.rowCount);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(roll(s) * (COLS - i));
    [cols[i], cols[j]] = [cols[j], cols[i]];
  }
  return cols.slice(0, n).sort((a, b) => a - b)
    .map((col) => ({ id: firstId + col, type: pick(s, RULES.typeWeight), dir: pick(s, RULES.dirWeight), col }))
    .filter((u) => !(kingRow && u.col === RULES.kingCol));
}
const previewFor = (s, turn) => makeRow(s, (ROWS + turn) * 10, turn === RULES.kingTurn);

// 骨頭供應：種子另起一組亂數洗牌，前三根第一次、後三根第二次；不碰 s.rng，所以來敵不受影響。
function boneOffer(seed, nth) {
  const s = { rng: (seed ^ 0x9e3779b9) >>> 0 };
  const list = BONES.slice();
  do {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(roll(s) * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  } while (RIVALS.some(([a, b]) => (list.indexOf(a) < 3) !== (list.indexOf(b) < 3)));
  return list.slice(nth * 3, nth * 3 + 3);
}
// 第一根在第一次殺之後，第二根在累計倒下 boneAt 具之後；勝負已定就不給。
function dealBones(s) {
  if (!boned(s.rules) || s.phase !== 'play' || s.offer) return;
  const n = s.bones.length;
  if (n === 0 || (n === 1 && s.felled >= rulesOf(s).boneAt)) s.offer = boneOffer(s.seed, n);
}

// 號令王（boss 2）：每回合標兩整排敵人，這回合結束、前進後各順時針轉一格。
// 只從至少 2 個敵人的排裡挑；用種子與回合雜湊，不碰 s.rng，所以來敵和 boss 1 相同。
function giveOrder(s) {
  s.order = [];
  if (s.boss !== 2) return;
  const rows = [];
  for (let row = 0; row < ROWS; row++) {
    const ids = s.units.filter((u) => u.row === row && !u.mine).map((u) => u.id);
    if (ids.length >= 2) rows.push(ids);
  }
  const h = { rng: (Math.imul(s.seed ^ 0x51ed270b, 0x9e3779b1) + Math.imul(s.turn, 0x85ebca6b)) >>> 0 };
  for (let n = 0; n < RULES_ORDER.orderRows && rows.length; n++) s.order.push(...rows.splice(Math.floor(roll(h) * rows.length), 1)[0]);
}

// 護衛：先算好下一次前進後要來的落點（座標是前進後的），畫面照著標；真的前進時格子有人就不來。
// 從國王左、右、下抽，抽到出界的就少一名。亂數同號令王另起一組，不碰 s.rng。
const POSTS = [[0, -1, 1], [0, 1, 3], [1, 0, 0]]; // 列差、欄差、面朝國王的方向
function callGuards(s) {
  s.guards = [];
  const { guards } = rulesOf(s);
  if (!guards || !s.king || s.king.row + 1 >= ROWS) return;
  const h = { rng: (Math.imul(s.seed ^ 0x1234567, 0x9e3779b1) + Math.imul(s.turn, 0x85ebca6b)) >>> 0 };
  const posts = POSTS.slice();
  for (let n = 0; n < guards; n++) {
    const [[dr, dc, face]] = posts.splice(Math.floor(roll(h) * posts.length), 1);
    const type = pick(h, RULES.typeWeight);
    const row = s.king.row + 1 + dr;
    const col = s.king.col + dc;
    // 刀側身，刀口才對著國王
    if (inside(row, col)) s.guards.push({ id: GUARD_ID + s.turn * 10 + n, type, dir: type === 'blade' ? (face + 1) % 4 : face, row, col });
  }
}
// 自己人不能點；護衛可以點殺，但不能轉
export const canTurn = (unit) => !!unit && !unit.mine && !unit.guard;

export function createRun({ seed = 1, rules = 3, boss = 1 } = {}) {
  const R = rulesOf({ rules, boss });
  const s = {
    v: 1, seed: seed >>> 0, rng: seed >>> 0, turn: 1, phase: 'play', lives: R.lives,
    units: [], king: null, kingHp: R.kingHp, kingMax: R.kingHp, preview: [], hand: [], best: 0, kills: 0, hint: null, history: [],
    rules: boned(rules) ? rules : 1, bones: [], offer: null, felled: 0,
    boss: boned(rules) && boss === 2 ? 2 : 1, order: [], guards: [],
  };
  let found = null;
  let fallback = null;
  for (let tries = 0; tries < 2000; tries++) {
    s.units = [];
    for (let row = 0; row < RULES.openRows; row++) {
      for (const u of makeRow(s, (row + 1) * 10, false)) {
        s.units.push({ id: u.id, type: u.type, dir: u.dir, row, col: u.col, mine: false });
      }
    }
    const top = bestKill(s);
    if (!fallback || top.count > fallback.count) fallback = { units: s.units, ...top };
    if (top.count >= RULES.openChain) { found = fallback; break; }
  }
  found ||= fallback;
  s.units = found.units;
  s.hint = found.id;
  s.preview = previewFor(s, 2);
  giveOrder(s);
  return s;
}

/* ---------- 出手與連鎖 ---------- */
function gridOf(state) {
  const g = new Array(ROWS * COLS).fill(null);
  for (const u of state.units) g[u.row * COLS + u.col] = u;
  if (state.king && inside(state.king.row, state.king.col)) g[state.king.row * COLS + state.king.col] = 'king';
  return g;
}
// 朝一個方向掃過的格子（列*COLS+欄），由近到遠。g 裡只剩活著的人，死人已清掉，所以不擋弓。
// 鬼牆只通左右；繞回自己那格就停，所以最多一圈、不會打到自己。
function ray(g, u, dir, range, pierce, wrap) {
  const out = [];
  let r = u.row, c = u.col;
  for (let n = 0; n < range; n++) {
    r += DR[dir];
    c += DC[dir];
    if (wrap) c = (c + COLS) % COLS;
    if (!inside(r, c) || (r === u.row && c === u.col)) break;
    const i = r * COLS + c;
    out.push(i);
    if (!pierce && g[i]) break;
  }
  return out;
}
// 這個人出手的每一下，照先後：原本那招、屍爆，全揮空才有回馬。cells 是格子編號。
function strikes(g, u, bones) {
  const { type, dir } = u;
  const has = (id) => bones.includes(id);
  const wrap = has('wrap');
  const back = (dir + 2) % 4;
  const shoot = (d) => (type === 'spear'
    ? ray(g, u, d, has('long') ? Infinity : 2, true, wrap)
    : ray(g, u, d, Infinity, false, wrap));
  const slash = (dirs) => dirs.flatMap((d) => ray(g, u, d % 4, 1, true, wrap));
  const out = [];
  const add = (kind, d, cells) => out.push({ type, dir: d, cells, kind });

  if (type === 'blade') add('main', dir, slash(has('whirl') ? [dir + 3, dir, dir + 1] : [dir + 3, dir + 1]));
  else add('main', dir, shoot(dir));
  if (type === 'bow' && has('twin')) add('main', back, shoot(back));
  if (u.mine && has('burst')) {
    const cells = [];
    for (let r = u.row - 1; r <= u.row + 1; r++) {
      for (let c = u.col - 1; c <= u.col + 1; c++) if (inside(r, c) && (r !== u.row || c !== u.col)) cells.push(r * COLS + c);
    }
    add('burst', dir, cells);
  }
  // 刀左右對稱，沒有回馬；背箭已經射過後面，也不必補
  const turns = type === 'spear' || (type === 'bow' && !has('twin'));
  if (has('recoil') && turns && !out.some((w) => w.cells.some((i) => g[i]))) add('recoil', back, shoot(back));
  return out;
}
const spot = (i) => ({ row: Math.floor(i / COLS), col: i % COLS });
const shown = (list) => list.map((w) => ({ ...w, cells: w.cells.map(spot) }));
const sweep = (list) => (list.length === 1 ? list[0].cells : [...new Set(list.flatMap((w) => w.cells))]);

export function swings(state, unit) {
  return shown(strikes(gridOf(state), unit, state.bones));
}
export function reach(state, unit) {
  return sweep(strikes(gridOf(state), unit, state.bones)).map(spot);
}
export function targets(state, unit) {
  const g = gridOf(state);
  return sweep(strikes(g, unit, state.bones)).filter((i) => g[i]).map((i) => (g[i] === 'king' ? 'king' : g[i].id));
}

// 同一波的順序：由上到下、同列由右到左；所以最後一具就是「最下、再最左」那位。
const waveOrder = (a, b) => a.row - b.row || b.col - a.col;

export function chain(state, unitId) {
  const first = state.units.find((u) => u.id === unitId);
  const res = { waves: [], count: 0, kingDead: false, kingHit: false, kingHits: 0, kingDmg: 0 };
  if (!first) return res;
  const g = gridOf(state);
  g[first.row * COLS + first.col] = null;
  let wave = [first];
  while (wave.length) {
    const struck = new Map();
    const entries = [];
    for (const u of wave) {
      const order = ++res.count;
      const hits = [];
      let king = null;
      const list = strikes(g, u, state.bones);
      for (const i of sweep(list)) {
        const t = g[i];
        if (!t) continue;
        if (t === 'king') {
          king = { hit: true };
          res.kingHit = true;
          res.kingHits++;
        } else {
          hits.push(t.id);
          struck.set(i, t);
        }
      }
      entries.push({ id: u.id, hits, king, order, swings: shown(list) });
    }
    res.waves.push(entries);
    for (const i of struck.keys()) g[i] = null;
    wave = [...struck.values()].sort(waveOrder);
  }
  // 整串結束才結算一次；國王在連鎖途中一直站著、照樣擋箭
  const hp = state.king ? state.king.hp : state.kingHp - 1;
  const { kingBonus, guards } = rulesOf(state);
  res.kingDmg = Math.min(hp, res.count + kingBonus * (guards ? res.kingHits : +res.kingHit));
  res.kingDead = !!state.king && res.kingDmg === hp;
  return res;
}

// 當下連最長的一下；能殺國王的優先，平手取先站上棋盤的人。
function bestKill(state) {
  let top = { id: null, count: 0, kingDead: false };
  for (const u of state.units) {
    if (u.mine) continue;
    const c = chain(state, u.id);
    if (c.kingDead > top.kingDead || (c.kingDead === top.kingDead && c.count > top.count)) {
      top = { id: u.id, count: c.count, kingDead: c.kingDead };
    }
  }
  return top;
}

/* ---------- 行動 ---------- */
export function act(state, action) {
  const no = { state, event: null };
  if (!state || state.phase !== 'play' || !action) return no;
  const s = {
    ...state,
    units: state.units.map((u) => ({ ...u })),
    king: state.king && { ...state.king },
    preview: state.preview.map((u) => ({ ...u })),
    hand: state.hand.map((h) => ({ ...h })),
    history: state.history.slice(),
    bones: state.bones.slice(),
    order: state.order.slice(),
    guards: state.guards.map((u) => ({ ...u })),
  };
  const R = rulesOf(s);
  const event = {
    kind: action.type, advanced: [], leaked: [], entered: [], kingEntered: false, ordered: [], guarded: [], left: [],
    livesBefore: s.lives, livesAfter: s.lives,
  };

  // 選骨時只能選骨；不耗回合
  if ((action.type === 'bone') !== !!s.offer) return no;
  if (action.type === 'bone') {
    if (!s.offer.includes(action.id)) return no;
    s.bones.push(action.id);
    s.offer = null;
    s.history.push({ type: 'bone', id: action.id });
    event.id = action.id;
    dealBones(s); // 第一刀就倒滿 boneAt 具時，第二根接著給
    return { state: s, event };
  }

  if (action.type === 'place') {
    const { hand, row, col, dir } = action;
    if (!isInt(hand) || !s.hand[hand] || !isInt(row) || !isInt(col) || !inside(row, col)) return no;
    if (!isInt(dir) || dir < 0 || dir > 3 || gridOf(s)[row * COLS + col]) return no;
    const [soul] = s.hand.splice(hand, 1);
    const id = ALLY_ID + s.history.filter((a) => a.type === 'place').length;
    s.units.push({ id, type: soul.type, dir, row, col, mine: true });
    s.history.push({ type: 'place', hand, row, col, dir });
    return { state: s, event };
  }

  const unit = s.units.find((u) => u.id === action.id);
  if (!unit || unit.mine) return no;
  if (action.type === 'turn') {
    if (!canTurn(unit)) return no;
    unit.dir = (unit.dir + 1) % 4;
  } else if (action.type === 'kill') {
    const c = chain(s, unit.id);
    const dead = new Set(c.waves.flat().map((x) => x.id));
    event.waves = c.waves;
    event.count = c.count;
    event.kingDead = c.kingDead;
    event.kingHit = c.kingHit;
    event.kingHits = c.kingHits;
    event.kingDmg = c.kingDmg;
    s.kingHp = (s.king ? s.king.hp : s.kingHp) - c.kingDmg;
    if (s.king) s.king.hp = s.kingHp;
    // 留最後站起來的那幾具；手快滿時優先留最後一具
    const souls = c.count < R.keepAt ? 0 : R.twoAt && c.count >= R.twoAt ? 2 : 1;
    const room = Math.min(souls, Math.max(0, R.handMax - s.hand.length));
    event.kept = room ? c.waves.flat().slice(-room).map(({ id }) => ({ id, type: s.units.find((u) => u.id === id).type })) : [];
    for (const { type } of event.kept) s.hand.push({ type });
    s.felled += c.count;
    s.kills += s.units.filter((u) => dead.has(u.id) && !u.mine).length;
    s.units = s.units.filter((u) => !dead.has(u.id));
    s.best = Math.max(s.best, c.count);
  } else return no;

  s.history.push({ type: action.type, id: action.id });
  s.hint = null;
  if (event.kingDead) {
    s.king = null;
    s.phase = 'won';
    s.order = [];
    s.guards = [];
    return { state: s, event };
  }
  advance(s, event);
  if (action.type === 'kill') dealBones(s);
  return { state: s, event };
}

function advance(s, event) {
  const stay = [];
  for (const u of s.units) {
    u.row++;
    if (u.row < ROWS) {
      stay.push(u);
      event.advanced.push(u.id);
    } else if (u.guard) event.left.push(u.id);
    else if (!u.mine) event.leaked.push(u.id);
  }
  s.units = stay;
  s.lives = Math.max(0, s.lives - event.leaked.length);
  event.livesAfter = s.lives;
  let kingLeft = false;
  if (s.king && ++s.king.row >= ROWS) {
    s.king = null;
    kingLeft = true;
  }
  if (kingLeft || s.lives === 0) {
    s.phase = 'lost';
    s.order = [];
    s.guards = [];
    return;
  }
  for (const u of s.units) {
    if (!s.order.includes(u.id)) continue;
    u.dir = (u.dir + 1) % 4;
    event.ordered.push(u.id);
  }
  s.turn++;
  for (const { id, type, dir, col } of s.preview) {
    s.units.push({ id, type, dir, row: 0, col, mine: false });
    event.entered.push(id);
  }
  if (s.turn === RULES.kingTurn) {
    s.king = { row: 0, col: RULES.kingCol, hp: s.kingHp, max: s.kingMax };
    event.kingEntered = true;
  }
  for (const u of s.guards) {
    if (!s.king || s.units.some((x) => x.row === u.row && x.col === u.col)) continue;
    s.units.push({ ...u, mine: false, guard: true });
    event.guarded.push(u.id);
  }
  s.preview = previewFor(s, s.turn + 1);
  giveOrder(s);
  callGuards(s);
}

/* ---------- 結算 ---------- */
// 這一回合點別人能好多少：砍死國王 > 國王多掉血 > 連更長。轉人是養局，只有錯過砍死國王才算可惜。
// 走了當場就輸的、比玩家那一步漏更多人的，都不推薦（當場砍死國王除外）。
// king 是這局國王的稱呼。sure：當場砍得死他，等一回合也補不回來。
function missed(s, a, king) {
  const all = s.units.filter((u) => !u.mine).map((u) => ({ u, ...chain(s, u.id) }));
  const top = (list, key) => list.reduce((m, c) => (c[key] > m[key] ? c : m));
  const tell = (c, text) => ({
    kingDmg: c.kingDmg, sure: c.kingDead,
    miss: {
      turn: s.turn, id: c.u.id, count: c.count,
      text: `第 ${s.turn} 回合若殺另一名${c.u.guard ? '護衛' : ''}${TYPE_INFO[c.u.type].name}兵，會連 ${c.count} 具${text}`,
    },
  });
  const kill = top(all, 'kingDead');
  if (kill.kingDead) return tell(kill, `，${king}當場倒下`);
  if (a.type !== 'kill') return null;
  const did = chain(s, a.id);
  const leaks = act(s, a).event.leaked.length;
  const safe = all.filter((c) => {
    const r = act(s, { type: 'kill', id: c.u.id });
    return r.state.phase !== 'lost' && r.event.leaked.length <= leaks;
  });
  if (!safe.length) return null;
  if (s.king) {
    const hurt = top(safe, 'kingDmg');
    const more = hurt.kingDmg - did.kingDmg;
    if (more >= RULES.missBy) return tell(hurt, `，${king}多掉 ${more} 血`);
  }
  const long = top(safe, 'count');
  return long.count >= did.count + RULES.missBy ? tell(long, `（你連了 ${did.count} 具）`) : null;
}

export function summary(state) {
  const out = { result: state.phase, best: state.best, kills: state.kills, turns: state.turn, tip: '', miss: null, note: '',
    kingHits: 0 }; // 一串最多幾人砍到國王
  let s = createRun({ seed: state.seed, rules: state.rules, boss: state.boss });
  let leaked = 0;
  let hits = 0; // 有幾串砍到國王
  let last = 0;
  let struckDown = false; // 最後一串有人砍到他，還是血自己燒乾
  let met = false;
  let regret = null; // 上一步錯過的那一刀，等看完這一步才決定算不算
  const king = state.boss === 2 ? '號令王' : '國王';
  for (const a of state.history) {
    const r = act(s, a);
    if (!r.event) break;
    if ((a.type === 'kill' || a.type === 'turn') && state.phase === 'lost') {
      // 號令王局常要先動別人、等一回合，護駕局常要先養護衛：這一刀不輸給上一步錯過的，就不算可惜
      const paid = regret && (state.boss === 2 || rulesOf(state).guards) && !regret.sure
        && (r.event.count >= regret.miss.count || r.event.kingDmg >= regret.kingDmg);
      if (regret && !paid) out.miss = regret.miss;
      regret = missed(s, a, king);
    }
    leaked += r.event.leaked.length;
    if (r.event.kingHit) hits++;
    out.kingHits = Math.max(out.kingHits, r.event.kingHits ?? 0);
    if (r.event.kingDead) {
      last = r.event.count;
      struckDown = r.event.kingHit;
    }
    met ||= !!r.state.king;
    s = r.state;
  }
  if (regret) out.miss = regret.miss;
  if (state.phase === 'won') {
    out.tip = struckDown
      ? `最後一串連 ${last} 具，當場砍倒${king}；全程漏掉 ${leaked} 人`
      : `最後一串連 ${last} 具，把${king}的血燒乾；全程漏掉 ${leaked} 人`;
  } else if (state.phase === 'lost' && state.lives > 0) {
    out.tip = `${king}帶著 ${s.kingHp} 血走掉了，${hits ? `你有 ${hits} 串砍到他` : '沒有一串砍到他'}`;
  } else if (state.phase === 'lost') {
    out.tip = `一共漏掉 ${leaked} 人，命用完了` + (met ? `；${king}還剩 ${s.kingHp} 血` : `，沒等到${king}`);
  } else out.tip = `目前最長連 ${state.best} 具`;
  // 沒有「錯過的那一刀」可說時，也給一句下一局用得上的
  if (state.phase === 'lost' && !out.miss) {
    if (state.hand.length) out.note = `手上還有 ${state.hand.length} 具亡靈沒放。放下去被打到，每具也扣${king} 1 血`;
    else if (state.lives === 0) out.note = `漏掉的 ${leaked} 人都從最下面一列走出去。按鈕寫「會漏」時，先處理最下面的人`;
    else out.note = `離贏差 ${state.kingHp} 血：平均每回合再多倒 ${Math.ceil(state.kingHp / state.turn)} 具就夠了`;
  }
  return out;
}
