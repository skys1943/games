// 存檔：設定、教學進度、奪到的名、紀錄、見過的裝備與共鳴。不碰 DOM，storage 由外面給，Node 可直接測。
import { ARTS, ITEMS, STARTS, artsOf, buy, emptyMeta, gearOf, maxOf, nextGoal, wear } from './meta.js';
import { COMBOS, CORES, OMENS, RELICS, TORN, TORN_CAP } from './sim/data.js';
import { WORD_IDS, heard } from './story.js';
import { OATH_MAX, clampOath, emptyOath, openOf, pickOath, winOath } from './oath.js';

// 鍵名不跟著版本走，換了等於清空玩家的進度
export const KEY = 'name-taker-v1';
export const BAD_KEY = 'name-taker-v1-bad';
export const VERSION = 4; // 2：獲勝改成破兩座墓，舊的最快紀錄搬到 best.bell。3：改成破三座墓，搬到 best.two；多了 carry、seen.kinds、seen.rooms。4：多了 meta（場外養成）
const GIFT = { run: 30, runs: 10, name: 80 }; // 第 4 版之前的老玩家轉檔時送的殘字：每場、最多算幾場、每個名
const RUNS = 4; // 記最近幾場的裝備
export const QUALITIES = ['auto', 'high', 'mid', 'low'];

export function defaults() {
  return {
    v: VERSION,
    settings: { master: 0.8, music: 0.7, sfx: 0.9, shake: 1, flash: true, numbers: true, quality: 'auto' },
    lessons: [], // 已經做到的教學句
    names: [], // 奪到的名，例如 ['toll']
    carry: [], // 下一場帶哪兩個（奪來的名，或刻碑買到的招），順序＝R、F 兩格
    best: { runs: 0, wins: 0, wave: 0, kills: 0, time: 0, bell: 0, two: 0 }, // time＝破三座墓最快秒數、two＝破兩座墓最快秒數、bell＝打倒喪鐘王最快秒數，0＝還沒有
    seen: { relics: {}, combos: {}, kinds: {}, rooms: {}, cores: {}, torn: {}, omens: {}, words: {} }, // id → 撿過幾次；words＝聽過誰生前的話
    truth: false, // 看過真結局
    camp: null, // 存點：打過一位王之後 { tomb: 2|3, relics, names, taken, t, kills }，從那座墓接著打；有的話多記 core（流派核心）、start（起手）、revive（true＝未亡用掉了）、oath（墓誌第幾層）、torn（撕來的菁英名，最多兩個）、wholes（其中整張撕下的）
    meta: emptyMeta(), // 場外養成：殘字、刻了什麼、帶著哪個起手
    oath: emptyOath(), // 墓誌：開了沒、破到第幾層、下一場帶第幾層、每層最快秒數
    lately: [], // 最近一場走過的墓相，下一場盡量給別條
    last: [], // 最近四場各拿過哪些裝備與核心，舊的在前：[[id, …], …]；下一場少掉這些
  };
}

const isObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const number = (v, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const isArt = (id) => Object.hasOwn(ARTS, id);
/** 能帶進「名」那兩格的全部：奪到的名在前，刻到的招在後。 */
const poolOf = (data) => [...data.names, ...artsOf(data.meta)];
const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((o) => typeof o === 'string' && o && o.length < 40))].slice(0, 160) : []);

/** 撕來的菁英名：只收認得的，同一招只留一個，最多兩個。 */
const tornIds = (v) => ids(v).filter((id) => Object.hasOwn(TORN, id)).filter((id, i, L) => L.findIndex((o) => TORN[o].skill === TORN[id].skill) === i).slice(0, TORN_CAP);

/** 整張撕下的：一定是身上有的名。 */
const wholeIds = (c) => { const own = tornIds(c.torn); return ids(c.wholes).filter((id) => own.includes(id)); };

/** 一場一個陣列；只記一場的舊寫法（直接放 id）當成一場。 */
const loadouts = (v) => {
  if (!Array.isArray(v)) return [];
  const runs = v.some((o) => typeof o === 'string') ? [v] : v;
  return runs.map(ids).filter((o) => o.length).slice(-RUNS);
};

/** 場外養成：不認得的 id、超過的格數、沒買卻帶著的起手都不要。 */
function metaOf(raw) {
  const out = emptyMeta();
  if (!isObject(raw)) return out;
  out.coins = Math.floor(number(raw.coins, 0));
  out.total = Math.max(out.coins, Math.floor(number(raw.total, 0)));
  if (isObject(raw.owned)) for (const id of Object.keys(ITEMS)) {
    const n = Object.hasOwn(raw.owned, id) ? Math.floor(number(raw.owned[id], 0, 0, maxOf(id))) : 0;
    if (n) out.owned[id] = n;
  }
  if (typeof raw.start === 'string' && Object.hasOwn(STARTS, raw.start) && out.owned[raw.start]) out.start = raw.start;
  return out;
}

/** 墓誌：done 0～8，on 不可超過選得到的，best 只收 1～8 層的正數。沒有這塊（舊存檔）就看他是不是破過三座墓。 */
function oathOf(raw, won) {
  const out = emptyOath();
  if (!isObject(raw)) return { ...out, free: won };
  out.done = clampOath(number(raw.done, 0));
  out.free = raw.free === true || out.done > 0;
  out.on = Math.min(openOf(out), clampOath(number(raw.on, 0)));
  if (isObject(raw.best)) for (let n = 1; n <= OATH_MAX; n++) if (number(raw.best[n], 0) > 0) out.best[n] = raw.best[n];
  return out;
}

/** 把任何來源整理成目前版本的格式；看不懂的欄位用預設值，看得懂的都留下。 */
const HOME = { toll: ['bellking', 'boss'], edict: ['scribe', 'boss2'] }; // 名 → 主人與他的房間
export function normalize(raw) {
  const out = defaults();
  if (!isObject(raw)) return out;
  const s = isObject(raw.settings) ? raw.settings : {};
  for (const k of ['master', 'music', 'sfx', 'shake']) out.settings[k] = number(s[k], out.settings[k], 0, 1);
  for (const k of ['flash', 'numbers']) if (typeof s[k] === 'boolean') out.settings[k] = s[k];
  if (QUALITIES.includes(s.quality)) out.settings.quality = s.quality;
  out.lessons = ids(raw.lessons);
  out.names = ids(raw.names).filter((id) => !isArt(id)); // 刻來的招不算奪來的名
  out.last = loadouts(raw.last);
  out.lately = ids(raw.lately).filter((id) => Object.hasOwn(OMENS, id)).slice(0, 3);
  const c = raw.camp;
  if (isObject(c) && (c.tomb === 2 || c.tomb === 3)) out.camp = { tomb: c.tomb, relics: ids(c.relics), names: ids(c.names).slice(0, 2), taken: ids(c.taken), t: number(c.t, 0), kills: Math.floor(number(c.kills, 0)), ...(typeof c.core === 'string' && Object.hasOwn(CORES, c.core) ? { core: c.core } : null), ...(typeof c.start === 'string' && Object.hasOwn(STARTS, c.start) ? { start: c.start } : null), ...(c.revive === true ? { revive: true } : null), ...(clampOath(number(c.oath, 0)) ? { oath: clampOath(number(c.oath, 0)) } : null), ...(tornIds(c.torn).length ? { torn: tornIds(c.torn) } : null), ...(wholeIds(c).length ? { wholes: wholeIds(c) } : null) };
  const b = isObject(raw.best) ? raw.best : {};
  for (const k in out.best) out.best[k] = number(b[k], 0);
  const v = number(raw.v, 1);
  out.meta = metaOf(raw.meta);
  // 沒寫過（舊存檔）就帶前兩個；只能帶已經奪到或刻到的
  out.carry = (Array.isArray(raw.carry) ? ids(raw.carry) : out.names).filter((id) => poolOf(out).includes(id)).slice(0, 2);
  if (v < 4) {
    const gift = Math.floor(Math.min(GIFT.runs, out.best.runs) * GIFT.run + out.names.length * GIFT.name);
    out.meta.coins += gift;
    out.meta.total += gift;
  }
  if (v === 2) {
    out.best.two = out.best.time;
    out.best.time = 0;
  }
  if (v < 2) {
    // 第一版的獲勝就是打倒喪鐘王
    out.best.bell = out.best.time;
    out.best.time = 0;
  }
  out.oath = oathOf(raw.oath, out.best.time > 0 || out.names.includes('seize'));
  const seen = isObject(raw.seen) ? raw.seen : {};
  for (const group in out.seen) {
    if (!isObject(seen[group])) continue;
    for (const [id, n] of Object.entries(seen[group])) {
      if (group === 'words' && !WORD_IDS.includes(id)) continue;
      if (id !== '__proto__' && number(n, 0) >= 1) out.seen[group][id] = Math.floor(n);
    }
  }
  out.truth = raw.truth === true;
  if (v < 3) for (const id of out.names) { // 奪過他的名，就一定見過他
    if (!HOME[id]) continue;
    out.seen.kinds[HOME[id][0]] ??= 1;
    out.seen.rooms[HOME[id][1]] ??= 1;
  }
  return out;
}

export function createSave(storage) {
  let data = defaults();
  let writable = true;
  let walking = false; // 這一場已經記了墓相
  let carrying = false; // 這一場已經佔了 last 的最後一格
  let recovered = false; // 讀到壞檔，已另存一份

  let real = null; // 測試網址假裝聽過幾句時，真正的那份；寫檔用它

  let carved = 0; // 上一次 finish 新破了墓誌第幾層

  let text = null;
  try { text = storage?.getItem(KEY) ?? null; } catch { writable = false; }
  if (!storage) writable = false;
  if (text) {
    try {
      const raw = JSON.parse(text);
      if (!isObject(raw)) throw new Error('存檔不是物件');
      data = normalize(raw);
    } catch {
      recovered = true;
      try { storage.setItem(BAD_KEY, text); } catch { /* 空間不夠就算了 */ }
    }
  }

  function write() {
    try {
      storage.setItem(KEY, JSON.stringify(real ? { ...data, seen: { ...data.seen, words: real.words }, truth: real.truth } : data));
      writable = true;
    } catch {
      writable = false;
    }
    return writable;
  }

  return {
    get data() { return data; },
    get writable() { return writable; },
    get recovered() { return recovered; },
    /** 剛結束的這場新破了墓誌第幾層，0＝沒有。 */
    get carved() { return carved; },
    write,
    setting(name, value) {
      data = normalize({ ...data, settings: { ...data.settings, [name]: value } });
      write();
      return data.settings[name];
    },
    lesson(id) {
      if (data.lessons.includes(id)) return;
      data.lessons.push(id);
      write();
    },
    /** 撕到名字當下就存，之後死了也不會丟。time＝這場打了幾秒。回傳是不是第一次。 */
    take(id, time = 0) {
      if (isArt(id)) return false;
      const first = !data.names.includes(id);
      if (id === 'toll' && time > 0 && (!data.best.bell || time < data.best.bell)) data.best.bell = time;
      if (first) {
        data.names.push(id);
        if (data.carry.length < 2) data.carry.push(id);
      }
      write();
      return first;
    },
    /** 標題上能選的全部：奪到的名在前，刻到的招在後。 */
    pool: () => poolOf(data),
    /** 刻開了、但從來沒撿過的裝備，給 createGame 的 fresh。 */
    fresh: () => gearOf(data.meta).filter((id) => !data.seen.relics[id]),
    /** 從來沒撿過的裝備、沒湊過的共鳴、沒選過的核心，給 createGame 的 unseen：掉落會優先給。 */
    unseen: () => ({ relics: Object.keys(RELICS).filter((id) => !data.seen.relics[id]), combos: Object.keys(COMBOS).filter((id) => !data.seen.combos[id]), cores: Object.keys(CORES).filter((id) => !data.seen.cores[id]) }),
    /** 標題選名：沒帶的換掉先前選的那個；已經帶著的，兩格對調。 */
    bring(id) {
      if (!poolOf(data).includes(id)) return;
      if (data.carry.includes(id)) data.carry.reverse();
      else data.carry = [...data.carry, id].slice(-2);
      write();
    },
    /** 打過一位王就記下存點；已經有更深的就不蓋掉。 */
    pitch(camp) {
      if (data.camp && data.camp.tomb > camp.tomb) return;
      data = normalize({ ...data, camp });
      write();
    },
    /** 殘字入帳並寫檔；回傳入了多少。 */
    earn(n) {
      const got = Math.floor(number(n, 0));
      if (!got) return 0;
      data.meta = { ...data.meta, coins: data.meta.coins + got, total: data.meta.total + got };
      write();
      return got;
    },
    /** 刻下一格；回傳有沒有買成。刻到招時還有空格就直接帶上。 */
    buy(id) {
      const next = Object.hasOwn(ITEMS, id) ? buy(data.meta, id, data.names) : null;
      if (!next) return false;
      data.meta = next;
      if (isArt(id) && data.carry.length < 2 && !data.carry.includes(id)) data.carry = [...data.carry, id];
      write();
      return true;
    },
    /** 帶上或放下起手；回傳現在帶著哪個。 */
    wear(id) {
      if (Object.hasOwn(STARTS, id)) data.meta = wear(data.meta, id);
      write();
      return data.meta.start;
    },
    /** 墓誌點第 n 層：選到那一層，點現在這層就退一層；回傳現在第幾層。 */
    swear(n) {
      data.oath = pickOath(data.oath, n);
      write();
      return data.oath.on;
    },
    /** 什麼都沒刻過、連最便宜的都買不起時，補到剛好買得起；回傳補了多少。 */
    mercy() {
      if (Object.keys(data.meta.owned).length) return 0;
      return this.earn(nextGoal(data.meta, data.names).left);
    },
    /** 破完第二座墓的最快秒數。 */
    passTwo(time) {
      if (!(time > 0) || (data.best.two && time >= data.best.two)) return;
      data.best.two = time;
      write();
    },
    /** 記下撿過的東西，跟著下一次寫入一起存。回傳是不是第一次。 */
    see(group, id) {
      if (!id || !data.seen[group]) return false;
      const n = data.seen[group][id] || 0;
      data.seen[group][id] = n + 1;
      return !n;
    },
    /** 撕到名：聽到那個人的一句話。回傳 null＝以前聽過，不然就是現在有幾筆。 */
    hear(id) {
      if (!WORD_IDS.includes(id)) return null;
      const first = this.see('words', id);
      write();
      return first ? heard(data.seen.words).length : null;
    },
    /** 真結局看完或跳過。 */
    sawTruth() {
      data.truth = true;
      write();
    },
    /** 測試網址：這一頁假裝聽過這幾句；之後聽到的、看過的也只留在這一頁，存檔維持原樣。 */
    pretend(list, truth = false) {
      real ??= { words: data.seen.words, truth: data.truth };
      data.seen.words = Object.fromEntries(WORD_IDS.filter((id) => list.includes(id)).map((id) => [id, 1]));
      data.truth = truth;
    },
    /** 開新的一場：之後的 carry 另起一格。 */
    begin() { carrying = walking = false; },
    /** 走進一座有墓相的墓；每場的第一條蓋掉上一場的。 */
    walk(id) {
      data.lately = ids([...(walking ? data.lately : []), id]).slice(0, 3);
      walking = true;
    },
    /** 最近幾場拿過的裝備攤成一列，重複的留著，給 createGame 的 last。 */
    recent: () => data.last.flat(),
    /** 這場目前拿了哪幾件（核心的 id 放最後）。撿的當下就寫，中途關掉也算數。 */
    carry(relics) {
      data.last = loadouts([...(carrying ? data.last.slice(0, -1) : data.last), relics]);
      carrying = true;
      write();
    },
    /** 一場結束，回傳破了哪些紀錄（第一場不算）。tombs＝這個版本破幾座墓算獲勝，紀錄分開記。timed＝false 是從存點接著打的，不算最快紀錄。獲勝後存點作廢。oath＝這場帶的墓誌層數，破了就記下來，新破的層看 save.carved。 */
    finish({ wave = 0, kills = 0, time = 0, win = false, tombs = 3, timed = true, oath = 0 }) {
      const clock = tombs > 2 ? 'time' : 'two';
      const b = data.best;
      const first = b.runs === 0;
      const broke = [];
      b.runs += 1;
      carved = 0;
      if (win) {
        b.wins += 1;
        data.camp = null;
        if (tombs > 2) {
          const won = winOath(data.oath, clampOath(oath), timed ? time : 0);
          data.oath = won.oath;
          carved = won.first;
        }
        if (timed && (!b[clock] || time < b[clock])) {
          b[clock] = time;
          broke.push('time');
        }
      }
      for (const [k, v] of Object.entries({ wave, kills })) {
        if (v > b[k]) {
          b[k] = v;
          broke.push(k);
        }
      }
      write();
      return first ? [] : broke;
    },
  };
}
