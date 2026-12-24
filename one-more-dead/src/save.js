import { MOONS, RELICS, RELIC_ORDER, RELIC_START, TRAITS, TYPES, rulesFor, total } from './sim.js';

export const KEY = 'one-more-dead-v1';
const PHASES = ['choose', 'vanguard', 'final', 'won', 'lost'];
const KINDS = ['fight', 'dig', 'vanguard', 'final'];

export const defaults = () => ({
  v: 1, unlocked: 1, best: {}, best2: {}, bestOld: {}, wins: 0, runs: 0, raised: 0, muted: false,
  relicsOpen: RELIC_START, seen: {}, relicWins: {}, run: null,
});

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isCount = (x) => Number.isSafeInteger(x) && x >= 0;
const count = (x, fallback = 0) => (isCount(x) ? x : fallback);
const isArmy = (a) => isObj(a) && TYPES.every((t) => isCount(a[t]));
const isGroup = (g) => isObj(g) && TYPES.includes(g.type) && isCount(g.n);
const isMoon = (id) => MOONS.some((m) => m.id === id);
const isRelic = (id) => typeof id === 'string' && Object.hasOwn(RELICS, id);
const isRelics = (list) => Array.isArray(list) && list.every(isRelic) && new Set(list).size === list.length;
const counts = (x, isKey) => Object.fromEntries(Object.entries(isObj(x) ? x : {}).filter(([k, n]) => isKey(k) && isCount(n)));

function isNext(n) {
  if (n === null) return true;
  if (!isObj(n)) return false;
  if (n.kind === 'final') return true;
  if (n.kind === 'vanguard') return isArmy(n.foe);
  return n.kind === 'groups' && Array.isArray(n.groups) && n.groups.length === 3
    && n.groups.every((g) => isObj(g) && TYPES.includes(g.type) && (g.n === null || isCount(g.n)));
}

/** 初月第三版規則多出來的欄位：先鋒夜在場邊等的群，與每群養了幾夜。 */
function isKept(r) {
  const okay = (g) => g.kept === undefined || (isCount(g.kept) && g.kept > 0);
  if (r.rules !== 3) return r.held === undefined;
  return Array.isArray(r.held) && r.held.length <= (r.phase === 'vanguard' ? 3 : 0) && r.held.every((g) => isGroup(g) && okay(g))
    && new Set(r.held.map((g) => g.type)).size === r.held.length && r.groups.every(okay);
}

/** 第二版規則多出來的欄位；舊局沒有 rules，不檢查。 */
function isRules(r) {
  if (r.rules === undefined) return true;
  return (r.rules === 2 || r.rules === rulesFor(r.moon)) && isKept(r) && isRelics(r.relics) && isRelics(r.pool)
    && (r.offer === null || (isRelics(r.offer) && r.offer.length > 0 && r.offer.length <= 3 && r.offer.every((id) => !r.relics.includes(id))
      && r.phase !== 'won' && r.phase !== 'lost'))
    && Array.isArray(r.picks) && r.picks.length === r.relics.length
    && r.picks.every((p, i) => isObj(p) && isCount(p.night) && p.id === r.relics[i])
    && isCount(r.digsLeft) && r.digsLeft <= (r.relics.includes('shovel') ? RELICS.shovel.digs : 0)
    && (r.streak === null || TYPES.includes(r.streak)) && isArmy(r.back)
    && r.groups.every((g) => g.back === undefined || (isCount(g.back) && g.back <= g.n))
    && r.history.every((h) => (h.foe === undefined || isArmy(h.foe)) && (h.king === undefined || isCount(h.king)));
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
      && (h.army === undefined || isArmy(h.army)))
    && isRules(r);
}

// 舊存檔沒有特性：當成 null，放走的人就是投靠的人
const traitOf = (g) => (Object.hasOwn(TRAITS, g.trait ?? '') ? g.trait : null);
const withTrait = (g) => ({ ...g, trait: traitOf(g) });
function upgrade(r) {
  return {
    ...r,
    groups: r.groups.map(withTrait),
    ...(r.held ? { held: r.held.map(withTrait) } : {}),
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
  // 沒有 bestOld 的是第一版存檔：最佳兵力不可比，整份移過去
  const old = !Object.hasOwn(raw, 'bestOld');
  const isKey = (id) => isMoon(Number(id));
  // 沒有 best2 的是初月改規則前的存檔：初月的最佳兵力移過去，其他血月照舊
  const best = old ? {} : counts(raw.best, isKey);
  const best2 = counts(raw.best2, isKey);
  if (!Object.hasOwn(raw, 'best2') && best[1] !== undefined) {
    best2[1] = best[1];
    delete best[1];
  }
  const unlocked = isMoon(raw.unlocked) ? raw.unlocked : 1;
  const runs = count(raw.runs);
  return {
    v: 1,
    // runs 在開局時就加一，所以第一版要開過第二局（或已解鎖）才確定打完過一局
    unlocked: old && (unlocked > 1 || runs > 1) ? Math.max(unlocked, FIRST_OPEN) : unlocked,
    best, best2,
    bestOld: counts(old ? raw.best : raw.bestOld, isKey),
    wins: count(raw.wins), runs, raised: count(raw.raised),
    muted: raw.muted === true,
    relicsOpen: isCount(raw.relicsOpen) ? Math.min(RELIC_ORDER.length, Math.max(RELIC_START, raw.relicsOpen)) : RELIC_START,
    seen: counts(raw.seen, isRelic), relicWins: counts(raw.relicWins, isRelic),
    run: isRun(raw.run) ? upgrade(raw.run) : null,
  };
}

const FIRST_OPEN = 4; // 打完第一局開放到血月 4；贏過 2～4 任一輪開放 5

/** 這一局的最佳兵力記在哪一欄：規則不同的兵力不可比。best2 只放 rules:2 的初月，bestOld 是沒有 rules 的舊局。 */
export const bestField = (run) => (run.rules === undefined ? 'bestOld' : run.rules === rulesFor(run.moon) ? 'best' : 'best2');

/**
 * 一局結束時結算一次：勝場、最佳兵力、血月與遺物解鎖。不改動輸入，回傳 {data, relic:新解鎖的遺物 id|null, moons:[新開放的血月]}。
 * runs 與 raised 仍由畫面端在開局與每夜累加。
 */
export function settleRun(data, run) {
  if (run?.phase !== 'won' && run?.phase !== 'lost') return { data, relic: null, moons: [] };
  const won = run.phase === 'won';
  const unlocked = Math.max(data.unlocked, won && run.moon >= 2 ? MOONS.length : FIRST_OPEN);
  const relicsOpen = Math.min(RELIC_ORDER.length, data.relicsOpen + 1);
  const field = bestField(run);
  const bump = (counter) => (run.relics ?? []).reduce((c, id) => ({ ...c, [id]: (c[id] ?? 0) + 1 }), counter);
  return {
    data: {
      ...data, unlocked, relicsOpen, wins: data.wins + won,
      [field]: won ? { ...data[field], [run.moon]: Math.max(data[field][run.moon] ?? 0, total(run.army)) } : data[field],
      seen: bump(data.seen), relicWins: won ? bump(data.relicWins) : data.relicWins,
    },
    relic: relicsOpen > data.relicsOpen ? RELIC_ORDER[data.relicsOpen] : null,
    moons: MOONS.map((m) => m.id).filter((id) => id > data.unlocked && id <= unlocked),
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
