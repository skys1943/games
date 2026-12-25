// 控制流程：輸入 → 規則 → 演出 → 顯示。
import { BONES, BONE_INFO, COLS, ROWS, RULES, act, canTurn, chain, createRun, rulesOf, swings, targets } from './sim.js';
import { createAudio } from './audio.js';
import { fresh, load, replay, save as saveMain } from './save.js';
import { createTitle } from './title.js';
import { createUI } from './ui.js';
import { createView, trace } from './view.js';

const $ = (id) => document.getElementById(id);
// 網址加 ?plain：玩沒有骨頭的原版，存檔另外放，不碰正式進度
const plain = new URLSearchParams(location.search).has('plain');
const PLAIN_KEY = 'dead-men-strike-v1-plain';
const RULESET = plain ? 1 : 3;
const saved = plain ? loadPlain() : load();
const data = saved.data;
let state = saved.state || createRun({ seed: newSeed(), rules: RULESET });
let busy = false;
let pickedId = null; // 選取的人：id 或 'king'
let hover = null; // 滑鼠底下的格子
let teachingLeak = false; // 畫面上正在說明漏人與魂燈
let teachingPlus = false; // 畫面上正在說明「＋」
let teachingWait = false; // 畫面上正在說明「等他」
let turning = false; // 正在預覽「轉」：選取的人先畫成轉過的樣子
let placing = null; // 正在放的亡靈 {hand, row, col, dir}
let lastCount = 0;
let lastDmg = 0;
let justTurned = false;
let endedAt = 0; // 結局出現的時間
let newBest = false;
let overlayNow = null;
let bonePick = null; // 選骨時點著的那根
let lifting = false; // 撿起的骨牌正在飛；緊接著還有第二次可撿時，直接換上新的三張
let boneNote = null; // 正在看哪根已撿骨頭的說明（'next' 是還沒撿的第二根）
let comboWas = null; // 這組骨頭在這局之前的最長連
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
  bone: pickBone,
  takeBone,
  boneNote: showBone,
  mute() {
    data.muted = !data.muted;
    audio.setMuted(data.muted);
    save(data, state);
    render();
  },
  again: () => leaveEnd(newSeed(), RULESET, nextBoss()),
  other: () => leaveEnd(newSeed(), RULESET, 3 - nextBoss()),
  retry: () => leaveEnd(state.seed, state.rules, state.boss),
});

// 標題：每次載入先出現，?plain 不出。按開始前，遊戲不吃任何輸入，畫面也先停著省電
const title = plain ? null : createTitle({
  reduced,
  onSound() {
    audio.init();
    audio.play('hit');
    audio.play('soul');
  },
  onStart: enter,
});
const blocked = () => !!title?.visible;
function enter() {
  document.activeElement?.blur();
  $('app').inert = $('end').inert = false;
  // 上一局已經打完：直接開新的一局，不必再看一次舊結局
  if (state.phase !== 'play') begin(newSeed(), RULESET, nextBoss());
  if (!document.hidden) view.start();
}
function showTitle() {
  const going = state.phase === 'play' && state.history.length > 0;
  const boss = state.phase === 'play' ? state.boss : nextBoss();
  $('app').inert = $('end').inert = true;
  title.show({ mode: going ? 'continue' : 'new', turn: state.turn, best: data.best, wins: data.wins, king: boss === 2 ? '號令王' : '國王' });
}

function loadPlain() {
  const data = fresh();
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(PLAIN_KEY));
  } catch { /* 壞檔：當作沒有存檔 */ }
  if (!raw || typeof raw !== 'object') return { data, state: null };
  const num = (x) => (Number.isInteger(x) && x >= 0 && x < 1e9 ? x : 0);
  for (const key of ['best', 'wins', 'games']) data[key] = num(raw[key]);
  for (const key of Object.keys(data)) if (typeof data[key] === 'boolean') data[key] = raw[key] === true;
  for (const key of ['last', 'before']) {
    if (raw[key] && typeof raw[key] === 'object') data[key] = { best: num(raw[key].best), hp: num(raw[key].hp) };
  }
  const state = replay(raw.run);
  return { data, state: state?.rules === 1 ? state : null };
}
function save(data, state) {
  if (!plain) {
    saveMain(data, state);
    return;
  }
  data.run = { seed: state.seed, rules: state.rules, history: state.history };
  try {
    localStorage.setItem(PLAIN_KEY, JSON.stringify(data));
  } catch { /* 存不了就照玩 */ }
}
function newSeed() {
  return Math.floor(Math.random() * 0xffffffff);
}
// 連點跳過演出時，最後一下可能正好落在剛冒出來的按鈕上，不算數
function leaveEnd(seed, rules, boss) {
  if (performance.now() - endedAt > 300) begin(seed, rules, boss);
}
// 贏過第一位國王，號令王才會來；剛開放時主按鈕是挑戰他，之後預設再打同一位
const unlocked = () => !plain && data.bossWins[1] > 0;
const herald = () => unlocked() && state.phase === 'won' && state.boss === 1 && data.bossWins[1] === 1 && !data.bossWins[2];
const nextBoss = () => (herald() ? 2 : unlocked() ? state.boss : 1);
// 贏過的人來打號令王，不必再教「殺他」「轉他」
function skipBasics() {
  if (state.boss === 2 && data.wins > 0) data.taughtKill = data.taughtTurn = true;
}
function begin(seed, rules, boss) {
  state = createRun({ seed, rules, boss });
  skipBasics();
  pickedId = placing = hover = bonePick = boneNote = comboWas = null;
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

// 一個人現在出手會做的每一下，攤成畫得出來的樣子（見 view.js 的 trace）
function lookAt(field, unit) {
  const list = swings(field, unit).map((swing) => ({ swing, marks: trace(unit, swing) }));
  // 同一格被打到兩次時，本來就打得到的優先，不算骨頭的功勞
  const cells = new Map();
  for (const { marks } of list) {
    for (const m of marks) {
      const key = m.row * COLS + m.col;
      if (!cells.has(key) || (cells.get(key).bone && !m.bone)) cells.set(key, m);
    }
  }
  const taken = (c) => (field.king?.row === c.row && field.king.col === c.col)
    || field.units.some((u) => u.row === c.row && u.col === c.col);
  const all = [...cells.values()];
  return { swings: list, cells: all, hits: targets(field, unit), hitCells: all.filter(taken) };
}
// 放下的亡靈，現在殺誰第一刀就打得到
function triggersOf(ghost) {
  const field = { ...state, units: [...state.units.filter((u) => u.id !== ghost.id), ghost] };
  return state.units.filter((u) => !u.mine && targets(field, u).includes(ghost.id)).map((u) => {
    const mark = lookAt(field, u).cells.find((c) => c.row === ghost.row && c.col === ghost.col);
    return { ...u, shift: mark.shift };
  });
}
// 選骨示範：找一個「有了這根骨頭會多打到最多人」的人，亮出多打到的格子。
// 屍爆要有自己的亡靈才看得出來，就假裝放一具在最能炸的空格
let demoFor = null;
let demoNow = null;
function demoOf(id) {
  if (demoFor?.state === state && demoFor.id === id) return demoNow;
  demoFor = { state, id };
  const base = { ...state, offer: null };
  const field = { ...base, bones: [...state.bones, id] };
  let pool = state.units.filter((u) => !u.mine);
  if (id === 'burst') {
    const type = state.hand[0]?.type || 'spear';
    pool = [...state.units.filter((u) => u.mine), ...emptyCells().map((c) => ({ id: 'ghost', mine: true, type, dir: 0, ...c }))];
  }
  let top = null;
  for (const unit of pool) {
    const old = targets(base, unit);
    const look = lookAt(field, unit);
    const more = look.hits.filter((h) => !old.includes(h));
    const score = more.length * 100 + look.cells.filter((c) => c.bone === id).length;
    if (!top || score > top.score) top = { score, unit, more, look };
  }
  demoNow = top?.score ? { id, unit: top.unit, more: top.more, ...top.look } : { id, unit: null, more: [] };
  return demoNow;
}
// 第 2 回合教「轉」：轉完、大家前進後，直接點他本人就比現在任何一刀都長，而且預覽的第一刀不揮空
let turnHintFor = null;
let turnHintId = null;
function turnHint() {
  if (turnHintFor === state) return turnHintId;
  turnHintFor = state;
  turnHintId = null;
  if (data.taughtTurn || state.phase !== 'play' || state.offer || state.turn !== 2) return null;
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
  if (!data.taughtGuard && state.units.some((u) => u.guard)) return 'taughtGuard';
  if (!data.taughtBonus && state.king) return 'taughtBonus';
  if (!data.taughtDrain && lastDmg) return 'taughtDrain';
  // 國王還差 2 回合到，先說清楚放他過去會怎樣
  if (!data.taughtDoom && state.rules !== 1 && state.turn >= rulesOf(state).kingTurn - 2) return 'taughtDoom';
  return null;
}

// 轉的預覽：算的是「轉完、大家前進一步之後」，再退回一列畫在現在的位置上。
// 所以會打到下一排進場的人（畫在預告列，row 是 -1），走出底線的人則不算
function turnedView(unit) {
  const { state: after, event } = act(state, { type: 'turn', id: unit.id });
  const back = (c) => ({ ...c, row: c.row - 1 });
  const him = after.units.find((u) => u.id === unit.id);
  const landing = after.units.filter((u) => event.guarded.includes(u.id)).map((u) => ({ ...back(u), come: true }));
  if (!him) return { landing, gone: true, swings: [], cells: [], hits: [], hitCells: [], second: [] };
  const look = lookAt(after, him);
  return {
    landing,
    faces: Object.fromEntries(after.units.map((u) => [u.id, u.dir])), // 號令也轉了別人，整盤都畫成轉完的樣子
    swings: look.swings.map(({ swing, marks }) => ({ swing, marks: marks.map(back) })),
    cells: look.cells.map(back),
    hits: look.hits,
    hitCells: look.hitCells.map(back),
    second: secondWave(him, after).map((s) => ({ from: back(s.from), ids: s.ids, cells: s.cells.map(back) })),
  };
}
// 畫面上看得到的兩波一共幾具（含他自己），以及後面還有沒有。第三波以後有幾具不說
function sightOf(unit, base = state) {
  const { waves } = chain(base, unit.id);
  const sight = { count: waves.slice(0, 3).flat().length, more: waves.length > 3, king: waves[0][0].king };
  // 護駕的規則：看得到的兩波裡幾個人砍到國王、照結算會掉幾血；第三波才砍到的只說「＋」
  const { guards, kingBonus } = rulesOf(base);
  if (guards && base.king) {
    sight.kingHits = waves.slice(0, 2).flat().filter((s) => s.king).length;
    sight.kingDmg = Math.min(base.king.hp, sight.count + kingBonus * sight.kingHits);
    sight.kingMore = sight.kingDmg < base.king.hp && (sight.more || !!waves[2]?.some((s) => s.king));
  }
  return sight;
}
// 這回合動了別人、沒有人死：大家前進、被標記的都轉身、新一排進場之後的盤面
let passedFor = null;
let passedNow = null;
function passed() {
  if (passedFor === state) return passedNow;
  passedFor = state;
  // 規則層沒有「什麼都不做」：借一個人轉一格來前進，再把他轉回來。命先借多一點，漏人不會打斷推演
  const who = state.units.find((u) => !u.mine);
  const { state: after } = act({ ...state, lives: 99 }, { type: 'turn', id: who?.id });
  passedNow = after.phase === 'play' && after !== state ? after : null;
  const same = passedNow?.units.find((u) => u.id === who.id);
  if (same) same.dir = (same.dir + 3) % 4;
  return passedNow;
}
// 對上號令王：先不動這個人，等他轉完再殺，看得到的兩波會怎樣。畫法同上，退回一列
function waitView(unit) {
  if (state.boss !== 2 || unit.mine) return null;
  const none = { cells: [], hits: [], hitCells: [], second: [] };
  const after = passed();
  if (!after) return { ...none, over: true }; // 再等，國王就走過底線了
  const him = after.units.find((u) => u.id === unit.id);
  if (!him) return { ...none, gone: true };
  const look = lookAt(after, him);
  const back = (c) => ({ ...c, row: c.row - 1 });
  const sight = sightOf(him, after);
  const now = sightOf(unit);
  return {
    dir: him.dir,
    sight,
    // 沒被標記、結果也一樣的人不必再畫一次
    draw: state.order.includes(unit.id) || sight.count !== now.count || !!sight.king !== !!now.king,
    hits: look.hits,
    cells: look.cells.map(back),
    hitCells: look.hitCells.map(back),
    second: secondWave(him, after).map((s) => ({ from: back(s.from), ids: s.ids, cells: s.cells.map(back) })),
  };
}
// 「等他」：等一回合再殺，比現在任何一刀都長的那一位；沒有就是 null。
// 看得到的兩波與整串都要更長，而且真的有一步（動別人）走完之後仍然更長，才敢說
let waitHintFor = null;
let waitHintId = null;
function waitHint() {
  if (waitHintFor === state) return waitHintId;
  waitHintFor = state;
  waitHintId = null;
  if (state.boss !== 2 || state.phase !== 'play' || state.offer) return null;
  const enemies = state.units.filter((u) => !u.mine);
  const now = enemies.map((u) => chain(state, u.id));
  if (now.some((c) => c.kingDead)) return null;
  const after = passed();
  if (!after) return null;
  const seen = Math.max(...enemies.map((u) => sightOf(u).count));
  const long = Math.max(...now.map((c) => c.count));
  const better = enemies.map((u) => after.units.find((x) => x.id === u.id))
    .filter((u) => u && sightOf(u, after).count > seen && chain(after, u.id).count > long)
    .sort((a, b) => sightOf(b, after).count - sightOf(a, after).count);
  for (const u of better) {
    const real = enemies.some((x) => x.id !== u.id && ['turn', 'kill'].some((type) => {
      const r = act(state, { type, id: x.id });
      return r.state.phase === 'play' && r.state.units.some((y) => y.id === u.id) && chain(r.state, u.id).count > long;
    }));
    if (real) {
      waitHintId = u.id;
      break;
    }
  }
  return waitHintId;
}
// 被第一刀打死的人，站起來各自會打到誰（只看到這一步，不說總數）
function secondWave(unit, base = state) {
  const field = { ...base, units: [...base.units.filter((u) => u.id !== unit.id), unit] };
  const cellOf = (id) => field.units.find((u) => u.id === id);
  return (chain(field, unit.id).waves[1] || []).map((s) => {
    const from = cellOf(s.id);
    const struck = [...s.hits.map(cellOf), ...(s.king ? [base.king] : [])];
    const marks = s.swings.flatMap((w) => trace(from, w));
    const cells = struck.map((v) => {
      const here = marks.filter((m) => m.row === v.row && m.col === v.col);
      return here.find((m) => !m.bone) || here[0];
    });
    return { from, ids: s.hits, cells };
  }).filter((s) => s.cells.length);
}
// 這一步做下去會漏掉幾個人
function leaksIf(type, unit) {
  const { event } = act(state, { type, id: unit.id });
  return event ? event.leaked.length : 0;
}

/* ---------- 顯示 ---------- */
function render() {
  const picking = !!state.offer && (!busy || lifting);
  const playable = !busy && !picking && state.phase === 'play';
  let unit = null;
  const overlay = { unit: null, cells: [], hits: [], hitCells: [] };
  const demo = picking && bonePick ? demoOf(bonePick) : null;
  if (demo?.unit) {
    const { unit: who, swings: list, cells, hits, hitCells } = demo;
    Object.assign(overlay, { unit: who, swings: list, cells, hits, hitCells, ghost: who.id === 'ghost' });
  }
  if (playable && placing) {
    overlay.empties = emptyCells();
    // 桌機還沒放之前，滑到空格就先看；原版維持點了才看
    const spot = placing.row !== undefined ? placing : state.rules !== 1 && hover && !at(hover) ? hover : null;
    if (spot) {
      overlay.ghost = true;
      unit = { id: 'ghost', mine: true, type: state.hand[placing.hand].type, row: spot.row, col: spot.col, dir: placing.dir };
    }
  } else if (playable) {
    unit = picked() || at(hover);
  }
  if (unit) {
    if (turning) {
      const look = turnedView(unit);
      // 走出底線的人沒有「之後」，就只畫轉過的樣子；被標記的人會再多轉一格
      if (look.gone) look.faces = { [unit.id]: (unit.dir + 1) % 4 };
      Object.assign(overlay, look);
      unit = { ...unit, dir: look.faces[unit.id] };
    }
    overlay.unit = unit;
    if (turning) overlay.turned = unit;
    else if (unit.type !== 'king') {
      Object.assign(overlay, lookAt(state, unit));
      overlay.second = secondWave(unit);
      overlay.wait = waitView(unit);
      if (overlay.ghost) overlay.triggers = triggersOf(unit);
      // 屍爆：現在沒人第一刀打得到他，就只淡淡畫出範圍，不標誰會倒
      if (unit.mine && state.bones.includes('burst') && !triggersOf(unit).length) {
        Object.assign(overlay, { idle: true, hits: [], hitCells: [], second: [] });
      }
      if (state.rules !== 1 && !unit.mine) overlay.sight = sightOf(unit);
    }
  }
  const teachKill = !data.taughtKill && state.hint !== null;
  const teach = teachKill ? state.hint : turnHint();
  if (playable && !placing && !unit && teach !== null) {
    const u = state.units.find((x) => x.id === teach);
    overlay.point = { row: u.row, col: u.col, text: teachKill ? '殺他' : '轉他' };
  }
  const idle = playable && !placing && !unit;
  if (idle && teach === null && waitHint() !== null) {
    const u = state.units.find((x) => x.id === waitHint());
    overlay.point = { row: u.row, col: u.col, text: '等他', wait: true };
  }
  teachingWait = !!overlay.point?.wait && !data.taughtWait && data.taughtOrder && !ruleToTeach();
  // 最下面一列的敵人：這回合不處理就走出去
  if (idle && state.king) overlay.leash = state.units.filter((u) => u.guard && targets(state, u).includes('king')).map((u) => u.id);
  if (idle && state.rules !== 1) {
    const edge = state.units.filter((u) => !u.mine && !u.guard && u.row === ROWS - 1);
    if (edge.length) overlay.edge = { cells: edge.map(({ row, col }) => ({ row, col })), last: state.lives === 1 };
  }
  const enemy = unit && unit.type !== 'king' && !unit.mine;
  const leaks = enemy ? { kill: leaksIf('kill', unit), turn: leaksIf('turn', unit) } : { kill: 0, turn: 0 };
  teachingLeak = !data.taughtLeak && (leaks.kill > 0 || leaks.turn > 0);
  teachingPlus = !data.taughtPlus && !teachingLeak && !!(overlay.wait && (overlay.sight?.more || overlay.wait.sight?.more));
  overlayNow = overlay;
  // 選骨時下方要放得下骨牌，棋盤讓一點位置
  const resized = document.body.classList.contains('picking') !== picking;
  document.body.classList.toggle('picking', picking);
  view.setOverlay(overlay);
  document.body.classList.toggle('busy', busy);
  if (!busy) shown = state;
  ui.render({
    state: shown, data, busy, unit, placing, lastCount, lastDmg, justTurned, newBest, teachKill, rule: ruleToTeach(),
    portrait: view.portrait,
    picking,
    bonePick,
    demo,
    boneNote,
    comboWas,
    wait: overlay.wait,
    teachWait: teachingWait,
    teachPlus: teachingPlus,
    idle: overlay.idle,
    sight: overlay.sight,
    boss: { unlocked: unlocked(), herald: herald(), next: nextBoss(), wins: data.bossWins },
    helped: BONES.filter((id) => overlay.hitCells.some((c) => c.bone === id)), // 哪幾根骨頭多打到人
    extra: overlay.hitCells.filter((c) => c.bone).length,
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
  if (resized) view.resize();
}

/* ---------- 行動 ---------- */
// 「轉」先看結果，再確定
function askTurn() {
  const unit = picked() || at(hover);
  if (busy || state.offer || placing || !unit || unit.id === 'king' || !canTurn(unit)) return;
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
  if (teachingPlus && action.type !== 'place') data.taughtPlus = true;
  if (teachingWait && action.type !== 'place') data.taughtWait = true;
  if (action.type !== 'place' && state.boss === 2) data.taughtOrder = true;
  if (teachingLeak && action.type !== 'place') data.taughtLeak = true;
  boneNote = null;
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
    data.last = { best: state.best, hp: state.kingHp, boss: state.boss };
    if (state.phase === 'won') {
      data.wins++;
      data.bossWins[state.boss]++;
    }
    // 湊滿兩根才記這組的最長連
    if (state.bones.length === 2) {
      const pair = BONES.filter((id) => state.bones.includes(id)).join('+');
      comboWas = data.combos[pair] || 0;
      data.combos[pair] = Math.max(comboWas, state.best);
    }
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

/* ---------- 撿骨頭 ---------- */
function pickBone(i) {
  const id = state.offer?.[i];
  if (busy || !id || id === bonePick) return;
  bonePick = id;
  audio.play('bone');
  render();
}
async function takeBone() {
  if (busy || !state.offer || !bonePick) return;
  const { state: next, event } = act(state, { type: 'bone', id: bonePick });
  if (!event) return;
  const flying = reduced ? null : ui.liftBone(event.id);
  state = next;
  data.taughtBone = true;
  save(data, state);
  shown = state;
  busy = lifting = true;
  bonePick = null;
  audio.play('bonePick');
  render();
  await ui.landBone(flying, event.id);
  busy = lifting = false;
  render();
}
function showBone(id) {
  if (busy) return;
  boneNote = boneNote === id ? null : id;
  audio.play('pick');
  render();
}

/* ---------- 放亡靈 ---------- */
function takeSoul(i) {
  if (busy || state.offer || !state.hand[i] || state.phase !== 'play') return;
  boneNote = null;
  if (placing?.hand === i) {
    cancel();
    return;
  }
  // 已經擺了位置就只換人，不用重擺
  placing = { row: placing?.row, col: placing?.col, dir: placing?.dir ?? 0, hand: i };
  pickedId = hover = null;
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
  return commit({ type: 'place', ...placing });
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
  if (busy || state.offer || state.phase !== 'play') return;
  boneNote = null;
  const unit = at(cell);
  if (placing) {
    if (unit && unit.id !== 'king' && !unit.mine && placing.row !== undefined) {
      // 擺好了就直接點敵人：等於先按「放好」，再選他
      confirmPlace().then(() => {
        if (busy || state.phase !== 'play' || pickedId !== null) return;
        pickedId = unit.id;
        render();
      });
      return;
    }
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
  // 再按同一人是殺，但要等放開才算：按住滑走只是換人看
  if (unit && unit.id === pickedId && unit.id !== 'king' && !unit.mine) {
    press.kill = unit.id;
    return;
  }
  pickedId = unit && unit.id !== pickedId ? unit.id : null;
  if (unit) audio.play('pick');
  render();
}
// 按住的那根手指：kill 是放開時要殺的人，滑到別人身上就取消
let press = null;
$('scene').addEventListener('pointerdown', (e) => {
  audio.init();
  if (e.button > 0 || !e.isPrimary || blocked()) return;
  press = null;
  if (busy) {
    view.skip();
    return;
  }
  const cell = view.cellAt(e.clientX, e.clientY);
  press = { id: e.pointerId, cell, kill: null };
  tapCell(cell);
});
$('scene').addEventListener('pointermove', (e) => {
  if (blocked() || busy || state.offer) return;
  const cell = view.cellAt(e.clientX, e.clientY);
  if (e.pointerId === press?.id) slide(cell, e);
  if (e.pointerType !== 'mouse') return;
  if (cell?.row === hover?.row && cell?.col === hover?.col) return;
  hover = cell;
  render();
});
// 按住滑動：滑到誰就選誰。要真的進到那格裡面一點才換，手指抖一下不算
function slide(cell, e) {
  if (cell?.row === press.cell?.row && cell?.col === press.cell?.col) return;
  if (cell) {
    const box = view.cellRect(cell.row, cell.col);
    const edge = box.size * 0.12;
    if (e.clientX < box.x + edge || e.clientX > box.x + box.size - edge || e.clientY < box.y + edge || e.clientY > box.y + box.size - edge) return;
  }
  press.cell = cell;
  press.kill = null;
  const unit = at(cell);
  if (!unit || placing || state.phase !== 'play' || unit.id === pickedId) return;
  turning = false;
  boneNote = null;
  pickedId = unit.id;
  audio.play('pick');
  render();
}
addEventListener('pointerup', (e) => {
  if (e.pointerId !== press?.id) return;
  const { kill } = press;
  press = null;
  if (kill !== null && kill === pickedId && !busy) perform('kill');
});
addEventListener('pointercancel', (e) => {
  if (e.pointerId === press?.id) press = null;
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
  if (blocked() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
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
    if (space && document.activeElement?.tagName !== 'BUTTON') leaveEnd(newSeed(), RULESET, nextBoss());
    return;
  }
  if (state.offer) {
    const n = state.offer.indexOf(bonePick);
    if (e.key >= '1' && e.key <= '3') pickBone(Number(e.key) - 1);
    else if (ARROWS[e.key]) {
      e.preventDefault();
      const step = ARROWS[e.key][0] + ARROWS[e.key][1];
      pickBone(n < 0 ? 0 : (n + step + 3) % 3);
    } else if (space) {
      e.preventDefault();
      // 用 Tab 走到別張骨牌上時，先選那張
      const at = ui.focusedBone();
      if (at >= 0 && at !== n) pickBone(at);
      else takeBone();
    }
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
    if (!blocked()) view.start();
    audio.resume();
  }
});
addEventListener('resize', view.resize);

skipBasics();
view.resize();
view.sync(state);
render();
save(data, state);
if (title) showTitle();
else view.start();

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
  get waitHint() { return waitHint(); },
  rules: RULES,
  get runRules() { return rulesOf(state); },
  get bonePick() { return bonePick; },
  get demo() { return bonePick ? demoOf(bonePick) : null; },
  boneInfo: BONE_INFO,
  plain,
  links: view.links,
  shouts: view.shouts,
  marks: view.marks,
  landing: view.landing,
  blows: view.blows,
  get titleVisible() { return blocked(); },
  bubble: view.bubble,
  ready: true,
};
