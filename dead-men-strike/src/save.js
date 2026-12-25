// 存檔：最佳紀錄、靜音，以及進行中的一局。
// 局只存種子、規則版本與行動紀錄，讀取時照規則重演；重演不了（壞檔或規則改過）就開新局。
import { COMBOS, act, createRun } from './sim.js';

export const KEY = 'dead-men-strike-v1';

// combos：每組骨頭的最長連，鍵見 sim.js 的 COMBOS，如 {'recoil+wrap': 12}
// bossWins：打贏第幾位國王各幾次；舊檔沒有這欄，原本的勝場都算第一位
// last 是最近打完的一局、before 是再前一局，結局拿來比：{best 最長連鎖, hp 國王剩幾血, boss 第幾位國王（舊檔沒有就當 1）}
export const fresh = () => ({ v: 1, best: 0, wins: 0, games: 0, muted: false, taughtHand: false, taughtKill: false, taughtTurn: false, taughtDrain: false, taughtBonus: false, taughtLeak: false, taughtBone: false, taughtOrder: false, taughtDoom: false, taughtWait: false, taughtPlus: false, taughtGuard: false, combos: {}, bossWins: { 1: 0, 2: 0 }, last: null, before: null, run: null });

const count = (x) => (Number.isInteger(x) && x >= 0 && x < 1e9 ? x : 0);

export function replay(run) {
  if (!run || !Number.isInteger(run.seed) || !Array.isArray(run.history)) return null;
  const rules = run.rules ?? 1; // 改版前的存檔沒有這欄
  if (![1, 2, 3].includes(rules)) return null;
  const boss = run.boss ?? 1; // 有號令王之前的存檔沒有這欄
  if (boss !== 1 && !(boss === 2 && rules !== 1)) return null;
  try {
    let state = createRun({ seed: run.seed, rules, boss });
    for (const action of run.history) {
      const r = act(state, action);
      if (!r.event) return null;
      state = r.state;
    }
    return state;
  } catch {
    return null;
  }
}

export function load() {
  const data = fresh();
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY));
  } catch { /* 壞檔或不能用 localStorage：當作沒有存檔 */ }
  if (!raw || typeof raw !== 'object') return { data, state: null };
  data.best = count(raw.best);
  data.wins = count(raw.wins);
  data.games = count(raw.games);
  data.muted = raw.muted === true;
  for (const key of ['taughtHand', 'taughtKill', 'taughtTurn', 'taughtDrain', 'taughtBonus', 'taughtLeak', 'taughtBone', 'taughtOrder', 'taughtDoom', 'taughtWait', 'taughtPlus', 'taughtGuard']) data[key] = raw[key] === true;
  for (const key of ['last', 'before']) {
    if (raw[key] && typeof raw[key] === 'object') data[key] = { best: count(raw[key].best), hp: count(raw[key].hp), boss: raw[key].boss === 2 ? 2 : 1 };
  }
  data.bossWins = { 1: count(raw.bossWins ? raw.bossWins[1] : raw.wins), 2: count(raw.bossWins?.[2]) };
  for (const key of COMBOS) {
    const best = count(raw.combos?.[key]);
    if (best) data.combos[key] = best;
  }
  return { data, state: replay(raw.run) };
}

export function save(data, state) {
  data.run = state ? { seed: state.seed, rules: state.rules, boss: state.boss, history: state.history } : null;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* 無痕模式或空間滿了：照玩，只是不記 */ }
}
