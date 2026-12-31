// 存檔：設定、教學進度、奪到的名、紀錄、見過的裝備與共鳴。不碰 DOM，storage 由外面給，Node 可直接測。
// 鍵名不跟著版本走，換了等於清空玩家的進度
export const KEY = 'name-taker-v1';
export const BAD_KEY = 'name-taker-v1-bad';
export const VERSION = 3; // 2：獲勝改成破兩座墓，舊的最快紀錄搬到 best.bell。3：改成破三座墓，搬到 best.two；多了 carry、seen.kinds、seen.rooms
const RUNS = 4; // 記最近幾場的裝備
export const QUALITIES = ['auto', 'high', 'mid', 'low'];

export function defaults() {
  return {
    v: VERSION,
    settings: { master: 0.8, music: 0.7, sfx: 0.9, shake: 1, flash: true, numbers: true, quality: 'auto' },
    lessons: [], // 已經做到的教學句
    names: [], // 奪到的名，例如 ['toll']
    carry: [], // 下一場帶哪兩個名，順序＝R、F 兩格
    best: { runs: 0, wins: 0, wave: 0, kills: 0, time: 0, bell: 0, two: 0 }, // time＝破三座墓最快秒數、two＝破兩座墓最快秒數、bell＝打倒喪鐘王最快秒數，0＝還沒有
    seen: { relics: {}, combos: {}, kinds: {}, rooms: {} }, // id → 撿過幾次
    camp: null, // 存點：打過一位王之後 { tomb: 2|3, relics, names, taken, t, kills }，從那座墓接著打
    last: [], // 最近四場各拿過哪些裝備，舊的在前：[[id, …], …]；下一場少掉這些
  };
}

const isObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const number = (v, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((o) => typeof o === 'string' && o && o.length < 40))].slice(0, 160) : []);

/** 一場一個陣列；只記一場的舊寫法（直接放 id）當成一場。 */
const loadouts = (v) => {
  if (!Array.isArray(v)) return [];
  const runs = v.some((o) => typeof o === 'string') ? [v] : v;
  return runs.map(ids).filter((o) => o.length).slice(-RUNS);
};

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
  out.names = ids(raw.names);
  // 沒寫過（舊存檔）就帶前兩個；只能帶已經奪到的
  out.carry = (Array.isArray(raw.carry) ? ids(raw.carry) : out.names).filter((id) => out.names.includes(id)).slice(0, 2);
  out.last = loadouts(raw.last);
  const c = raw.camp;
  if (isObject(c) && (c.tomb === 2 || c.tomb === 3)) out.camp = { tomb: c.tomb, relics: ids(c.relics), names: ids(c.names).slice(0, 2), taken: ids(c.taken), t: number(c.t, 0), kills: Math.floor(number(c.kills, 0)) };
  const b = isObject(raw.best) ? raw.best : {};
  for (const k in out.best) out.best[k] = number(b[k], 0);
  const v = number(raw.v, 1);
  if (v === 2) {
    out.best.two = out.best.time;
    out.best.time = 0;
  }
  if (v < 2) {
    // 第一版的獲勝就是打倒喪鐘王
    out.best.bell = out.best.time;
    out.best.time = 0;
  }
  const seen = isObject(raw.seen) ? raw.seen : {};
  for (const group in out.seen) {
    if (!isObject(seen[group])) continue;
    for (const [id, n] of Object.entries(seen[group])) {
      if (id !== '__proto__' && number(n, 0) >= 1) out.seen[group][id] = Math.floor(n);
    }
  }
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
  let carrying = false; // 這一場已經佔了 last 的最後一格
  let recovered = false; // 讀到壞檔，已另存一份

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
      storage.setItem(KEY, JSON.stringify(data));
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
      const first = !data.names.includes(id);
      if (id === 'toll' && time > 0 && (!data.best.bell || time < data.best.bell)) data.best.bell = time;
      if (first) {
        data.names.push(id);
        if (data.carry.length < 2) data.carry.push(id);
      }
      write();
      return first;
    },
    /** 標題選名：沒帶的換掉先前選的那個；已經帶著的，兩格對調。 */
    bring(id) {
      if (!data.names.includes(id)) return;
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
    /** 開新的一場：之後的 carry 另起一格。 */
    begin() { carrying = false; },
    /** 最近幾場拿過的裝備攤成一列，重複的留著，給 createGame 的 last。 */
    recent: () => data.last.flat(),
    /** 這場目前拿了哪幾件。撿的當下就寫，中途關掉也算數。 */
    carry(relics) {
      data.last = loadouts([...(carrying ? data.last.slice(0, -1) : data.last), relics]);
      carrying = true;
      write();
    },
    /** 一場結束，回傳破了哪些紀錄（第一場不算）。tombs＝這個版本破幾座墓算獲勝，紀錄分開記。timed＝false 是從存點接著打的，不算最快紀錄。獲勝後存點作廢。 */
    finish({ wave = 0, kills = 0, time = 0, win = false, tombs = 3, timed = true }) {
      const clock = tombs > 2 ? 'time' : 'two';
      const b = data.best;
      const first = b.runs === 0;
      const broke = [];
      b.runs += 1;
      if (win) {
        b.wins += 1;
        data.camp = null;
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
