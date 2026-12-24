// 存檔：最佳紀錄、靜音，以及進行中的一局。
// 局只存種子與行動紀錄，讀取時照規則重演；重演不了（壞檔或規則改過）就開新局。
import { act, createRun } from './sim.js';

export const KEY = 'dead-men-strike-v1';

// last 是最近打完的一局、before 是再前一局，結局拿來比：{best 最長連鎖, hp 國王剩幾血}
export const fresh = () => ({ v: 1, best: 0, wins: 0, games: 0, muted: false, taughtHand: false, taughtKill: false, taughtTurn: false, taughtDrain: false, taughtBonus: false, taughtLeak: false, last: null, before: null, run: null });

const count = (x) => (Number.isInteger(x) && x >= 0 && x < 1e9 ? x : 0);

export function replay(run) {
  if (!run || !Number.isInteger(run.seed) || !Array.isArray(run.history)) return null;
  try {
    let state = createRun({ seed: run.seed });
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
  for (const key of ['taughtHand', 'taughtKill', 'taughtTurn', 'taughtDrain', 'taughtBonus', 'taughtLeak']) data[key] = raw[key] === true;
  for (const key of ['last', 'before']) {
    if (raw[key] && typeof raw[key] === 'object') data[key] = { best: count(raw[key].best), hp: count(raw[key].hp) };
  }
  return { data, state: replay(raw.run) };
}

export function save(data, state) {
  data.run = state ? { seed: state.seed, history: state.history } : null;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* 無痕模式或空間滿了：照玩，只是不記 */ }
}
