// 存檔：壞檔先備份再開新局，絕不讓遊戲打不開。
import { SLOTS, AFFIX, BAG } from './data.js';
export const KEY = 'relic-grudge-v1';
const okItem = i => i && typeof i.id === 'string' && SLOTS.some(s => s[0] === i.slot) && Number.isFinite(i.lv) && [0, 1, 2, 3].includes(i.rarity) && typeof i.name === 'string' && i.name.length < 40 && Array.isArray(i.aff) && i.aff.every(a => AFFIX[a.k] && Number.isFinite(a.v)) && i.base && Object.entries(i.base).every(([k, v]) => AFFIX[k] && Number.isFinite(v)) && (i.slot !== 'weapon' || Number.isFinite(i.min) && Number.isFinite(i.max));
export function parse(text) {
  try { const d = JSON.parse(text), h = d.hero; if (d.v !== 1 || !Number.isInteger(h.level) || h.level < 1 || h.level > 999 || !Array.isArray(h.bag) || h.bag.length > BAG || !h.bag.every(okItem) || !Object.entries(h.equip).every(([k, i]) => !i || okItem(i) && i.slot === k)) return null; h.best = Math.max(h.best | 0, h.level); return d; } catch { return null; }
}
export const pack = (hero, opt) => JSON.stringify({ v: 1, hero, opt });
export function load(store) { try { const t = store.getItem(KEY); if (!t) return null; const d = parse(t); if (!d) store.setItem(KEY + '-broken', t); return d; } catch { return null; } }
export function save(store, hero, opt) { try { store.setItem(KEY, pack(hero, opt)); return true; } catch { return false; } }
// 匯出成一段好複製的文字
export const toCode = t => btoa(unescape(encodeURIComponent(t)));
export const fromCode = c => { try { return parse(decodeURIComponent(escape(atob(c.trim())))); } catch { return null; } };
