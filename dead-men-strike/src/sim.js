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

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const ALLY_ID = 9000; // 放下的亡靈編號從這裡起算，不佔用來敵編號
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

export function createRun({ seed = 1 } = {}) {
  const s = {
    v: 1, seed: seed >>> 0, rng: seed >>> 0, turn: 1, phase: 'play', lives: RULES.lives,
    units: [], king: null, kingHp: RULES.kingHp, kingMax: RULES.kingHp, preview: [], hand: [], best: 0, kills: 0, hint: null, history: [],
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
  return s;
}

/* ---------- 出手與連鎖 ---------- */
function gridOf(state) {
  const g = new Array(ROWS * COLS).fill(null);
  for (const u of state.units) g[u.row * COLS + u.col] = u;
  if (state.king && inside(state.king.row, state.king.col)) g[state.king.row * COLS + state.king.col] = 'king';
  return g;
}
// 掃過的格子（列*COLS+欄）。g 裡只剩活著的人，死人已清掉，所以不擋弓。
function sweep(g, u) {
  const out = [];
  if (u.type === 'blade') {
    for (const d of [(u.dir + 3) % 4, (u.dir + 1) % 4]) {
      const r = u.row + DR[d], c = u.col + DC[d];
      if (inside(r, c)) out.push(r * COLS + c);
    }
    return out;
  }
  let r = u.row + DR[u.dir], c = u.col + DC[u.dir];
  for (let n = 1; inside(r, c); n++) {
    out.push(r * COLS + c);
    if (u.type === 'spear' ? n === 2 : g[r * COLS + c]) break;
    r += DR[u.dir];
    c += DC[u.dir];
  }
  return out;
}

export function reach(state, unit) {
  return sweep(gridOf(state), unit).map((i) => ({ row: Math.floor(i / COLS), col: i % COLS }));
}
export function targets(state, unit) {
  const g = gridOf(state);
  return sweep(g, unit).filter((i) => g[i]).map((i) => (g[i] === 'king' ? 'king' : g[i].id));
}

// 同一波的順序：由上到下、同列由右到左；所以最後一具就是「最下、再最左」那位。
const waveOrder = (a, b) => a.row - b.row || b.col - a.col;

export function chain(state, unitId) {
  const first = state.units.find((u) => u.id === unitId);
  const res = { waves: [], count: 0, kingDead: false, kingHit: false, kingDmg: 0 };
  if (!first) return res;
  const g = gridOf(state);
  g[first.row * COLS + first.col] = null;
  let wave = [first];
  while (wave.length) {
    const struck = new Map();
    const shown = [];
    for (const u of wave) {
      const order = ++res.count;
      const hits = [];
      let king = null;
      for (const i of sweep(g, u)) {
        const t = g[i];
        if (!t) continue;
        if (t === 'king') {
          king = { hit: true };
          res.kingHit = true;
        } else {
          hits.push(t.id);
          struck.set(i, t);
        }
      }
      shown.push({ id: u.id, hits, king, order });
    }
    res.waves.push(shown);
    for (const i of struck.keys()) g[i] = null;
    wave = [...struck.values()].sort(waveOrder);
  }
  // 整串結束才結算一次；國王在連鎖途中一直站著、照樣擋箭
  const hp = state.king ? state.king.hp : state.kingHp - 1;
  res.kingDmg = Math.min(hp, res.count + (res.kingHit ? RULES.kingBonus : 0));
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
  };
  const event = {
    kind: action.type, advanced: [], leaked: [], entered: [], kingEntered: false,
    livesBefore: s.lives, livesAfter: s.lives,
  };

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
    unit.dir = (unit.dir + 1) % 4;
  } else if (action.type === 'kill') {
    const c = chain(s, unit.id);
    const dead = new Set(c.waves.flat().map((x) => x.id));
    const last = c.waves.at(-1).at(-1);
    event.waves = c.waves;
    event.count = c.count;
    event.kingDead = c.kingDead;
    event.kingHit = c.kingHit;
    event.kingDmg = c.kingDmg;
    s.kingHp = (s.king ? s.king.hp : s.kingHp) - c.kingDmg;
    if (s.king) s.king.hp = s.kingHp;
    if (c.count >= RULES.keepAt && s.hand.length < RULES.handMax) {
      const { id, type } = s.units.find((u) => u.id === last.id);
      event.kept = { id, type };
      s.hand.push({ type });
    }
    s.kills += s.units.filter((u) => dead.has(u.id) && !u.mine).length;
    s.units = s.units.filter((u) => !dead.has(u.id));
    s.best = Math.max(s.best, c.count);
  } else return no;

  s.history.push({ type: action.type, id: action.id });
  s.hint = null;
  if (event.kingDead) {
    s.king = null;
    s.phase = 'won';
    return { state: s, event };
  }
  advance(s, event);
  return { state: s, event };
}

function advance(s, event) {
  const stay = [];
  for (const u of s.units) {
    u.row++;
    if (u.row < ROWS) {
      stay.push(u);
      event.advanced.push(u.id);
    } else if (!u.mine) event.leaked.push(u.id);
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
    return;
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
  s.preview = previewFor(s, s.turn + 1);
}

/* ---------- 結算 ---------- */
// 這一回合點別人能好多少：砍死國王 > 國王多掉血 > 連更長。轉人是養局，只有錯過砍死國王才算可惜。
function missed(s, a) {
  const all = s.units.filter((u) => !u.mine).map((u) => ({ u, ...chain(s, u.id) }));
  const top = (key) => all.reduce((m, c) => (c[key] > m[key] ? c : m));
  const tell = (c, text) => ({
    turn: s.turn, id: c.u.id, count: c.count,
    text: `第 ${s.turn} 回合若殺另一名${TYPE_INFO[c.u.type].name}兵，會連 ${c.count} 具${text}`,
  });
  const kill = top('kingDead');
  if (kill.kingDead) return tell(kill, '，國王當場倒下');
  if (a.type !== 'kill') return null;
  const did = chain(s, a.id);
  if (s.king) {
    const hurt = top('kingDmg');
    const more = hurt.kingDmg - did.kingDmg;
    if (more >= RULES.missBy) return tell(hurt, `，國王多掉 ${more} 血`);
  }
  const long = top('count');
  return long.count >= did.count + RULES.missBy ? tell(long, `（你連了 ${did.count} 具）`) : null;
}

export function summary(state) {
  const out = { result: state.phase, best: state.best, kills: state.kills, turns: state.turn, tip: '', miss: null, note: '' };
  let s = createRun({ seed: state.seed });
  let leaked = 0;
  let hits = 0; // 有幾串砍到國王
  let last = 0;
  let struckDown = false; // 最後一串有人砍到他，還是血自己燒乾
  let met = false;
  for (const a of state.history) {
    if (a.type !== 'place' && state.phase === 'lost') out.miss = missed(s, a) || out.miss;
    const r = act(s, a);
    if (!r.event) break;
    leaked += r.event.leaked.length;
    if (r.event.kingHit) hits++;
    if (r.event.kingDead) {
      last = r.event.count;
      struckDown = r.event.kingHit;
    }
    met ||= !!r.state.king;
    s = r.state;
  }
  if (state.phase === 'won') {
    out.tip = struckDown
      ? `最後一串連 ${last} 具，當場砍倒國王；全程漏掉 ${leaked} 人`
      : `最後一串連 ${last} 具，把國王的血燒乾；全程漏掉 ${leaked} 人`;
  } else if (state.phase === 'lost' && state.lives > 0) {
    out.tip = `國王帶著 ${s.kingHp} 血走掉了，${hits ? `你有 ${hits} 串砍到他` : '沒有一串砍到他'}`;
  } else if (state.phase === 'lost') {
    out.tip = `一共漏掉 ${leaked} 人，命用完了` + (met ? `；國王還剩 ${s.kingHp} 血` : '，沒等到國王');
  } else out.tip = `目前最長連 ${state.best} 具`;
  // 沒有「錯過的那一刀」可說時，也給一句下一局用得上的
  if (state.phase === 'lost' && !out.miss) {
    if (state.hand.length) out.note = `手上還有 ${state.hand.length} 具亡靈沒放。放下去被打到，每具也扣國王 1 血`;
    else if (state.lives === 0) out.note = `漏掉的 ${leaked} 人都從最下面一列走出去。按鈕寫「會漏」時，先處理最下面的人`;
    else out.note = `離贏差 ${state.kingHp} 血：平均每回合再多倒 ${Math.ceil(state.kingHp / state.turn)} 具就夠了`;
  }
  return out;
}
