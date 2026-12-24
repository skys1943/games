import { MOONS, TRAITS, TYPES, total } from './sim.js';

export const KEY = 'one-more-dead-v1';
const PHASES = ['choose', 'vanguard', 'final', 'won', 'lost'];
const KINDS = ['fight', 'dig', 'vanguard', 'final'];

export const defaults = () => ({ v: 1, unlocked: 1, best: {}, wins: 0, runs: 0, raised: 0, muted: false, run: null });

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isCount = (x) => Number.isSafeInteger(x) && x >= 0;
const count = (x, fallback = 0) => (isCount(x) ? x : fallback);
const isArmy = (a) => isObj(a) && TYPES.every((t) => isCount(a[t]));
const isGroup = (g) => isObj(g) && TYPES.includes(g.type) && isCount(g.n);
const isMoon = (id) => MOONS.some((m) => m.id === id);

function isNext(n) {
  if (n === null) return true;
  if (!isObj(n)) return false;
  if (n.kind === 'final') return true;
  if (n.kind === 'vanguard') return isArmy(n.foe);
  return n.kind === 'groups' && Array.isArray(n.groups) && n.groups.length === 3
    && n.groups.every((g) => isObj(g) && TYPES.includes(g.type) && (g.n === null || isCount(g.n)));
}

function isRun(r) {
  return isObj(r) && r.v === 1 && isCount(r.rng) && isMoon(r.moon)
    && Number.isInteger(r.night) && r.night >= 1 && r.night <= 10 && PHASES.includes(r.phase)
    && isArmy(r.army) && isArmy(r.king) && (r.phase === 'lost' || total(r.army) > 0)
    && Array.isArray(r.groups) && r.groups.length === (r.phase === 'choose' ? 3 : 0) && r.groups.every(isGroup)
    && (r.phase === 'vanguard' || r.phase === 'final' ? isArmy(r.foe) : r.foe === null)
    && isNext(r.next) && typeof r.bannerUsed === 'boolean'
    && Array.isArray(r.history) && (r.history.length > 0 || r.phase === 'choose')
    && r.history.every((h) => isObj(h) && isCount(h.night) && KINDS.includes(h.kind) && typeof h.win === 'boolean'
      && isCount(h.before) && isCount(h.after) && isCount(h.gained) && Array.isArray(h.passed) && h.passed.every(isGroup)
      && (h.army === undefined || isArmy(h.army)));
}

// 舊存檔沒有特性：當成 null，放走的人就是投靠的人
const traitOf = (g) => (Object.hasOwn(TRAITS, g.trait ?? '') ? g.trait : null);
const withTrait = (g) => ({ ...g, trait: traitOf(g) });
function upgrade(r) {
  return {
    ...r,
    groups: r.groups.map(withTrait),
    next: r.next?.kind === 'groups' ? { ...r.next, groups: r.next.groups.map(withTrait) } : r.next,
    history: r.history.map((h) => ({
      ...h, passed: h.passed.map((p) => ({ ...withTrait(p), met: isCount(p.met) ? p.met : p.n })),
    })),
  };
}

/** 任何壞資料都不丟例外；只有那一局壞掉時，保留解鎖與紀錄。 */
export function load(storage) {
  let raw;
  try {
    raw = JSON.parse(storage.getItem(KEY));
  } catch {
    return defaults();
  }
  if (!isObj(raw) || raw.v !== 1) return defaults();
  const best = isObj(raw.best) ? raw.best : {};
  return {
    v: 1,
    unlocked: isMoon(raw.unlocked) ? raw.unlocked : 1,
    best: Object.fromEntries(Object.entries(best).filter(([id, n]) => isMoon(Number(id)) && isCount(n))),
    wins: count(raw.wins), runs: count(raw.runs), raised: count(raw.raised),
    muted: raw.muted === true,
    run: isRun(raw.run) ? upgrade(raw.run) : null,
  };
}

/** 存不進去（無痕模式、空間滿）回傳 false，不丟例外。 */
export function save(storage, data) {
  try {
    storage.setItem(KEY, JSON.stringify({ ...data, v: 1 }));
    return true;
  } catch {
    return false;
  }
}
