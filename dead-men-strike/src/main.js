// 控制流程：輸入 → 規則 → 演出 → 顯示。
import { COLS, ROWS, RULES, act, chain, createRun, reach, targets } from './sim.js';
import { createAudio } from './audio.js';
import { load, save } from './save.js';
import { createUI } from './ui.js';
import { createView } from './view.js';

const $ = (id) => document.getElementById(id);
const saved = load();
const data = saved.data;
let state = saved.state || createRun({ seed: newSeed() });
let busy = false;
let pickedId = null; // 選取的人：id 或 'king'
let hover = null; // 滑鼠底下的格子
let teachingLeak = false; // 畫面上正在說明漏人與魂燈
let turning = false; // 正在預覽「轉」：選取的人先畫成轉過的樣子
let placing = null; // 正在放的亡靈 {hand, row, col, dir}
let lastCount = 0;
let lastDmg = 0;
let justTurned = false;
let endedAt = 0; // 結局出現的時間
let newBest = false;
let overlayNow = null;
let shown = state; // 按鈕列顯示的狀態：連鎖演完，亡靈才出現在手上

const audio = createAudio();
audio.setMuted(data.muted);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const view = createView($('scene'), $('board'), { reduced, comboEl: $('tip') });
const ui = createUI({
  kill: () => perform('kill'),
  turn: askTurn,
  turnOk: () => perform('turn'),
  soul: takeSoul,
  spin,
  confirm: confirmPlace,
  cancel,
  mute() {
    data.muted = !data.muted;
    audio.setMuted(data.muted);
    save(data, state);
    render();
  },
  again: () => leaveEnd(newSeed()),
  retry: () => leaveEnd(state.seed),
});

function newSeed() {
  return Math.floor(Math.random() * 0xffffffff);
}
// 連點跳過演出時，最後一下可能正好落在剛冒出來的按鈕上，不算數
function leaveEnd(seed) {
  if (performance.now() - endedAt > 300) begin(seed);
}
function begin(seed) {
  state = createRun({ seed });
  pickedId = placing = hover = null;
  turning = false;
  lastCount = lastDmg = 0;
  justTurned = false;
  newBest = false;
  save(data, state);
  view.sync(state);
  render();
}

/* ---------- 查盤面 ---------- */
function at(cell) {
  if (!cell) return null;
  const { king } = state;
  if (king && king.row === cell.row && king.col === cell.col) return { id: 'king', type: 'king', ...king };
  return state.units.find((u) => u.row === cell.row && u.col === cell.col) || null;
}
function picked() {
  if (pickedId === 'king') return state.king && at(state.king);
  return state.units.find((u) => u.id === pickedId) || null;
}
function emptyCells() {
  const out = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) if (!at({ row, col })) out.push({ row, col });
  }
  return out;
}

// 放下的亡靈，現在殺誰第一刀就打得到
function triggersOf(ghost) {
  const field = { ...state, units: [...state.units, ghost] };
  return state.units.filter((u) => !u.mine && targets(field, u).includes(ghost.id));
}
// 第 2 回合教「轉」：轉完、大家前進後，直接點他本人就比現在任何一刀都長，而且預覽的第一刀不揮空
let turnHintFor = null;
let turnHintId = null;
function turnHint() {
  if (turnHintFor === state) return turnHintId;
  turnHintFor = state;
  turnHintId = null;
  if (data.taughtTurn || state.phase !== 'play' || state.turn !== 2) return null;
  const chains = (s) => s.units.filter((u) => !u.mine).map((u) => chain(s, u.id));
  let longest = Math.max(...chains(state).map((c) => c.count));
  for (const u of state.units) {
    if (u.mine) continue;
    const r = act(state, { type: 'turn', id: u.id });
    if (r.event.leaked.length) continue;
    const { count } = chain(r.state, u.id);
    if (count <= longest || !targets(r.state, r.state.units.find((x) => x.id === u.id)).length) continue;
    longest = count;
    turnHintId = u.id;
  }
  return turnHintId;
}

// 國王扣血的兩條規則，各在第一次用得到時說一次；回傳存檔裡的欄位名
function ruleToTeach() {
  if (!data.taughtBonus && state.king) return 'taughtBonus';
  if (!data.taughtDrain && lastDmg) return 'taughtDrain';
  return null;
}

// 轉的預覽：算的是「轉完、大家前進一步之後」，再退回一列畫在現在的位置上。
// 所以會打到下一排進場的人（畫在預告列，row 是 -1），走出底線的人則不算
function turnedView(unit) {
  const after = act(state, { type: 'turn', id: unit.id }).state;
  const back = (c) => ({ row: c.row - 1, col: c.col });
  const him = after.units.find((u) => u.id === unit.id);
  if (!him) return { gone: true, cells: [], hits: [], hitCells: [], second: [] };
  const taken = (c) => (after.king?.row === c.row && after.king.col === c.col)
    || after.units.some((u) => u.row === c.row && u.col === c.col);
  const cells = reach(after, him);
  return {
    cells: cells.map(back),
    hits: targets(after, him),
    hitCells: cells.filter(taken).map(back),
    second: secondWave(him, after).map((s) => ({ from: back(s.from), ids: s.ids, cells: s.cells.map(back) })),
  };
}
// 被第一刀打死的人，站起來各自會打到誰（只看到這一步，不說總數）
function secondWave(unit, base = state) {
  const field = { ...base, units: [...base.units.filter((u) => u.id !== unit.id), unit] };
  const cellOf = (id) => field.units.find((u) => u.id === id);
  return (chain(field, unit.id).waves[1] || []).map((s) => ({
    from: cellOf(s.id),
    ids: s.hits,
    cells: [...s.hits.map(cellOf), ...(s.king ? [base.king] : [])],
  })).filter((s) => s.cells.length);
}
// 這一步做下去會漏掉幾個人
function leaksIf(type, unit) {
  const { event } = act(state, { type, id: unit.id });
  return event ? event.leaked.length : 0;
}

/* ---------- 顯示 ---------- */
function render() {
  const playable = !busy && state.phase === 'play';
  let unit = null;
  const overlay = { unit: null, cells: [], hits: [], hitCells: [] };
  if (playable && placing) {
    overlay.empties = emptyCells();
    if (placing.row !== undefined) {
      overlay.ghost = true;
      unit = { id: 'ghost', mine: true, type: state.hand[placing.hand].type, row: placing.row, col: placing.col, dir: placing.dir };
    }
  } else if (playable) {
    unit = picked() || at(hover);
  }
  if (unit) {
    if (turning) {
      unit = { ...unit, dir: (unit.dir + 1) % 4 };
      overlay.turned = unit;
    }
    overlay.unit = unit;
    if (turning) Object.assign(overlay, turnedView(unit));
    else if (unit.type !== 'king') {
      overlay.cells = reach(state, unit);
      overlay.hits = targets(state, unit);
      overlay.second = secondWave(unit);
      overlay.hitCells = overlay.cells.filter(at);
      if (overlay.ghost) overlay.triggers = triggersOf(unit);
    }
  }
  const teachKill = !data.taughtKill && state.hint !== null;
  const teach = teachKill ? state.hint : turnHint();
  if (playable && !placing && !unit && teach !== null) {
    const u = state.units.find((x) => x.id === teach);
    overlay.point = { row: u.row, col: u.col, text: teachKill ? '殺他' : '轉他' };
  }
  const enemy = unit && unit.type !== 'king' && !unit.mine;
  const leaks = enemy ? { kill: leaksIf('kill', unit), turn: leaksIf('turn', unit) } : { kill: 0, turn: 0 };
  teachingLeak = !data.taughtLeak && (leaks.kill > 0 || leaks.turn > 0);
  overlayNow = overlay;
  view.setOverlay(overlay);
  document.body.classList.toggle('busy', busy);
  if (!busy) shown = state;
  ui.render({
    state: shown, data, busy, unit, placing, lastCount, lastDmg, justTurned, newBest, teachKill, rule: ruleToTeach(),
    portrait: view.portrait,
    turnHint: turnHint(),
    triggers: overlay.triggers || [],
    hits: overlay.hits,
    turning,
    gone: overlay.gone,
    leaks,
    teachLeak: teachingLeak,
    taughtHand: data.taughtHand,
    showEnd: !busy && state.phase !== 'play',
  });
}

/* ---------- 行動 ---------- */
// 「轉」先看結果，再確定
function askTurn() {
  const unit = picked() || at(hover);
  if (busy || placing || !unit || unit.id === 'king' || unit.mine) return;
  pickedId = unit.id;
  turning = true;
  audio.play('turn');
  render();
}
function perform(type) {
  const unit = picked() || at(hover);
  if (busy || placing || !unit || unit.id === 'king') return;
  commit({ type, id: unit.id });
}
async function commit(action) {
  const prev = state;
  const result = act(state, action);
  if (!result.event) return;
  const { event } = result;
  const record = data.best;
  const rule = ruleToTeach();
  if (rule && action.type !== 'place') data[rule] = true;
  // 教過一次就記在存檔，之後的局不再出現
  if (action.type === 'kill') data.taughtKill = true;
  if (action.type !== 'place' && turnHint() !== null) data.taughtTurn = true;
  if (teachingLeak && action.type !== 'place') data.taughtLeak = true;
  justTurned = action.type === 'turn';
  if (justTurned) lastCount = lastDmg = 0;
  state = result.state;
  if (event.count) {
    lastCount = event.count;
    lastDmg = event.kingDmg || 0;
    if (event.count > data.best) {
      newBest = true;
      data.best = event.count;
    }
  }
  if (state.phase !== 'play') {
    data.games++;
    data.before = data.last;
    data.last = { best: state.best, hp: state.kingHp };
    if (state.phase === 'won') data.wins++;
  }
  save(data, state);
  if (action.type === 'place') shown = state;
  busy = true;
  pickedId = placing = hover = null;
  turning = false;
  render();
  await view.play(prev, state, event, {
    record,
    sound: audio.play,
    slot: ui.slot,
    onKingHurt: ui.hurtKing,
    barPoint: ui.barPoint,
    onAdvance: () => ui.renderTop(state, data.muted),
  });
  busy = false;
  endedAt = performance.now();
  if (state.phase !== 'play') audio.play(state.phase === 'won' ? 'win' : 'lose');
  render();
}

/* ---------- 放亡靈 ---------- */
function takeSoul(i) {
  if (busy || !state.hand[i] || state.phase !== 'play') return;
  if (placing?.hand === i) {
    cancel();
    return;
  }
  // 已經擺了位置就只換人，不用重擺
  placing = { row: placing?.row, col: placing?.col, dir: placing?.dir ?? 0, hand: i };
  pickedId = null;
  turning = false;
  audio.play('pick');
  render();
}
function spin() {
  if (busy || placing?.row === undefined) return;
  placing.dir = (placing.dir + 1) % 4;
  audio.play('turn');
  render();
}
function confirmPlace() {
  if (busy || placing?.row === undefined) return;
  data.taughtHand = true;
  commit({ type: 'place', ...placing });
}
function cancel() {
  // 取消「轉」只退回選取，人還是選著的
  if (turning) {
    turning = false;
    render();
    return;
  }
  placing = null;
  pickedId = null;
  render();
}

/* ---------- 輸入 ---------- */
function tapCell(cell) {
  if (busy || state.phase !== 'play') return;
  const unit = at(cell);
  if (placing) {
    if (!cell || unit) return;
    if (placing.row === cell.row && placing.col === cell.col) {
      spin();
      return;
    }
    Object.assign(placing, cell);
    audio.play('pick');
    render();
    return;
  }
  if (turning) {
    turning = false;
    if (!unit || unit.id === pickedId) {
      render();
      return;
    }
  }
  if (unit && unit.id === pickedId && unit.id !== 'king' && !unit.mine) {
    perform('kill');
    return;
  }
  pickedId = unit && unit.id !== pickedId ? unit.id : null;
  if (unit) audio.play('pick');
  render();
}
$('scene').addEventListener('pointerdown', (e) => {
  audio.init();
  if (e.button > 0) return;
  if (busy) view.skip();
  else tapCell(view.cellAt(e.clientX, e.clientY));
});
$('scene').addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || busy) return;
  const cell = view.cellAt(e.clientX, e.clientY);
  if (cell?.row === hover?.row && cell?.col === hover?.col) return;
  hover = cell;
  render();
});
$('scene').addEventListener('pointerleave', (e) => {
  // 滑到按鈕上時保留最後指著的人，才按得到「殺」；離開視窗才清掉
  if (e.pointerType === 'mouse' && !e.relatedTarget && hover) {
    hover = null;
    render();
  }
});
document.addEventListener('pointerdown', audio.init, { capture: true });

function moveCursor(dRow, dCol) {
  const from = placing?.row !== undefined ? placing : picked() || { row: dRow > 0 ? -1 : ROWS, col: 2 };
  const pool = placing ? emptyCells() : [...state.units, ...(state.king ? [at(state.king)] : [])];
  let best = null;
  let bestCost = Infinity;
  for (const c of pool) {
    const ahead = (c.row - from.row) * dRow + (c.col - from.col) * dCol;
    const aside = Math.abs((c.row - from.row) * dCol) + Math.abs((c.col - from.col) * dRow);
    if (ahead <= 0 || ahead + aside * 2 >= bestCost) continue;
    best = c;
    bestCost = ahead + aside * 2;
  }
  if (!best) return;
  turning = false;
  if (placing) Object.assign(placing, { row: best.row, col: best.col });
  else pickedId = best.id;
  render();
}
const ARROWS = { ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowDown: [1, 0], ArrowLeft: [0, -1] };
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  audio.init();
  const space = e.key === ' ' || e.key === 'Enter';
  if (busy) {
    if (space) {
      e.preventDefault();
      view.skip();
    }
    return;
  }
  if (state.phase !== 'play') {
    if (space && document.activeElement?.tagName !== 'BUTTON') leaveEnd(newSeed());
    return;
  }
  if (e.key === 'Enter' && document.activeElement?.tagName === 'BUTTON') return;
  if (space) {
    e.preventDefault();
    if (placing) confirmPlace();
    else perform(turning ? 'turn' : 'kill');
  } else if (e.key === 'r' || e.key === 'R') {
    if (placing) spin();
    else if (turning) perform('turn');
    else askTurn();
  } else if (e.key === 'Escape') cancel();
  else if (e.key === '1' || e.key === '2') takeSoul(Number(e.key) - 1);
  else if (ARROWS[e.key]) {
    e.preventDefault();
    moveCursor(...ARROWS[e.key]);
  }
});
// 空白鍵放開時，瀏覽器會再按一次有焦點的按鈕；遊戲中不要
addEventListener('keyup', (e) => {
  if (e.key === ' ' && state.phase === 'play') e.preventDefault();
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    view.stop();
    audio.pause();
  } else {
    view.start();
    audio.resume();
  }
});
addEventListener('resize', view.resize);

view.resize();
view.sync(state);
render();
save(data, state);
view.start();

// 給測試用：只能讀，cell() 回傳格子在畫面上的位置
window.__game = {
  get state() { return state; },
  get data() { return data; },
  get busy() { return busy; },
  get placing() { return placing; },
  get pickedId() { return pickedId; },
  cell: view.cellRect,
  cast: view.cast,
  motion: view.motion,
  get turnHint() { return turnHint(); },
  get overlay() { return overlayNow; },
  rules: RULES,
  ready: true,
};
