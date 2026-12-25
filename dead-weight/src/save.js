// 存檔：設定、教學進度、最佳紀錄、見過的東西、局外進度（墓窖與重數）。不碰 DOM，storage 由外面給，Node 可直接測。
import { normalizeMeta } from './sim/meta.js';

// 鍵名不跟著版本走，換了等於清空玩家的進度
export const KEY = 'dead-weight-v1';
export const BAD_KEY = 'dead-weight-v1-bad';
export const VERSION = 2; // 1→2：多了 meta（墓窖、重數）與 story（看過開場沒）；其他欄位不變

export const QUALITIES = ['auto', 'high', 'mid', 'low'];

export function defaults() {
  return {
    v: VERSION,
    settings: { master: 0.8, music: 0.7, sfx: 0.9, shake: 1, flash: true, numbers: true, quality: 'auto' },
    tutorial: { learned: [], done: false },
    best: { runs: 0, wins: 0, wave: 0, kills: 0, hit: 0, time: 0 },
    seen: { kinds: {}, relics: {}, gear: {} },
    meta: { heat: 1, heatMax: 1, crypt: null },
    story: { intro: false, tips: [] },
  };
}

const isObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const number = (v, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const OLD_STEPS = ['move', 'sweep', 'flow', 'special', 'hook', 'yank', 'hurl'];
const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((o) => typeof o === 'string'))].slice(0, 32) : []);

/** 把任何來源整理成目前版本的格式；看不懂的欄位用預設值。 */
export function normalize(raw) {
  const out = defaults();
  if (!isObject(raw)) return out;

  const s = isObject(raw.settings) ? raw.settings : {};
  for (const k of ['master', 'music', 'sfx', 'shake']) out.settings[k] = number(s[k], out.settings[k], 0, 1);
  for (const k of ['flash', 'numbers']) if (typeof s[k] === 'boolean') out.settings[k] = s[k];
  if (QUALITIES.includes(s.quality)) out.settings.quality = s.quality;

  const t = isObject(raw.tutorial) ? raw.tutorial : {};
  if (Array.isArray(t.learned)) out.tutorial.learned = ids(t.learned);
  // 以前只記做到第幾句，照當時的順序換算（「掄圓」改名叫 special）
  else out.tutorial.learned = OLD_STEPS.slice(0, Math.floor(number(t.step, 0, 0, OLD_STEPS.length)));
  out.tutorial.done = t.done === true;

  const b = isObject(raw.best) ? raw.best : {};
  for (const k in out.best) out.best[k] = number(b[k], 0);

  const seen = isObject(raw.seen) ? raw.seen : {};
  for (const group in out.seen) {
    if (!isObject(seen[group])) continue;
    for (const [id, n] of Object.entries(seen[group])) {
      if (id !== '__proto__' && number(n, 0) > 0) out.seen[group][id] = Math.floor(n);
    }
  }
  out.meta = normalizeMeta(raw); // v1 沒有 meta：贏過的人直接開到第二重
  out.story.intro = raw.story?.intro === true;
  out.story.tips = ids(raw.story?.tips);
  return out;
}

export function createSave(storage) {
  let data = defaults();
  let writable = true;
  let recovered = false;

  function backup(text) {
    recovered = true;
    try {
      storage.setItem(BAD_KEY, text);
    } catch {
      // 備份寫不進去也不能擋住遊戲
    }
  }

  let text = null;
  try {
    text = storage?.getItem(KEY) ?? null;
  } catch {
    writable = false;
  }
  if (text !== null) {
    try {
      const raw = JSON.parse(text);
      // 壞掉，或是比這支程式還新的版本：先留一份原檔，再盡量讀
      if (!isObject(raw) || !Number.isInteger(raw.v) || raw.v > VERSION) backup(text);
      data = normalize(raw);
    } catch {
      backup(text);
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
    meta(change) {
      data = normalize({ ...data, meta: { ...data.meta, ...change } });
      write();
      return data.meta;
    },
    intro() {
      data.story.intro = true;
      write();
    },
    tip(id) {
      data.story.tips = ids([...data.story.tips, id]);
      write();
    },
    tutorial(learned, done) {
      data.tutorial = { learned, done };
      write();
    },
    /** 記下見過的東西（不立刻寫檔，跟著下一次寫入一起存）。 */
    see(group, id) {
      if (!id || !data.seen[group]) return false;
      const first = !data.seen[group][id];
      data.seen[group][id] = (data.seen[group][id] || 0) + 1;
      return first;
    },
    /** 一局結束。回傳這一局破了哪些紀錄。 */
    finish({ wave = 0, kills = 0, hit = 0, time = 0, win = false }) {
      const b = data.best;
      const broke = [];
      b.runs += 1;
      if (win) {
        b.wins += 1;
        if (!b.time || time < b.time) {
          b.time = time;
          broke.push('time');
        }
      }
      for (const [k, v] of Object.entries({ wave, kills, hit })) {
        if (v > b[k]) {
          b[k] = v;
          broke.push(k);
        }
      }
      write();
      return broke;
    },
  };
}
