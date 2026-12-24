// 裝備產生、角色能力計算與比較。純函式，亂數由外部傳入。
import { AFFIXES, AFFIX, BASES, SLOTS, RARE_NAME, PLAYER, GROW, BAG } from './data.js';
const pick = (r, a) => a[r() * a.length | 0];
export const maxTier = lv => Math.min(5, 1 + Math.floor((lv - 1) / 2));
const COUNT = [[0, 0], [1, 2], [3, 5]];
export function rollItem(r, { lv, rarity, slot, id }) {
  slot ??= pick(r, SLOTS)[0];
  const base = pick(r, BASES[slot]), g = GROW.gear ** (lv - 1), it = { id, slot, lv, rarity, name: base[0], base: {}, aff: [] };
  if (slot === 'weapon') { it.min = Math.round(base[1] * g); it.max = Math.round(base[2] * g); }
  else for (const [k, v] of Object.entries(base[1])) it.base[k] = AFFIX[k].pct ? v : +(v * g).toFixed(1);
  const [lo, hi] = COUNT[rarity], n = lo + (r() * (hi - lo + 1) | 0), pool = AFFIXES.filter(a => a.slots.includes(slot));
  for (let i = 0; i < n && pool.length; i++) {
    const a = pool.splice(r() * pool.length | 0, 1)[0], tier = Math.max(1, maxTier(lv) - (r() * 2 | 0)), [x, y] = a.v[tier - 1], v = x + (y - x) * r();
    it.aff.push({ k: a.key, t: tier, v: a.pct ? Math.round(v * 100) / 100 : Math.max(0.1, v >= 10 ? Math.round(v) : +v.toFixed(1)) });
  }
  if (rarity === 2) it.name = RARE_NAME(r) + '・' + base[0];
  return it;
}
export function rollRarity(r, bonus = 0, floor = 0) {
  const x = r() / (1 + bonus);
  return Math.max(floor, x < 0.09 ? 2 : x < 0.42 ? 1 : 0);
}
export function derive(equip) {
  const s = { phys: 0, fire: 0, dmg: 0, aspd: 0, cspd: 0, crit: 0, critMult: 0, area: 0, proj: 0, life: 0, lifePct: 0, armor: 0, loh: 0, regen: 0, mana: 0, mregen: 0, move: 0, dodgeCd: 0, rarity: 0 };
  for (const it of Object.values(equip)) if (it) { for (const k in it.base) s[k] += it.base[k]; for (const a of it.aff) s[a.k] += a.v; }
  const w = equip.weapon, [lo, hi] = w ? [w.min, w.max] : PLAYER.fist;
  return {
    min: lo + s.phys + s.fire, max: hi + s.phys + s.fire, fireShare: s.fire / ((lo + hi) / 2 + s.phys + s.fire), dmg: 1 + s.dmg, aspd: 1 + s.aspd, cspd: 1 + s.cspd,
    crit: Math.min(0.75, PLAYER.crit + s.crit), critMult: PLAYER.critMult + s.critMult, area: 1 + s.area, proj: 1 + s.proj,
    life: Math.round((PLAYER.life + s.life) * (1 + s.lifePct)), armor: s.armor, loh: s.loh, regen: PLAYER.regen + s.regen,
    mana: Math.round(PLAYER.mana + s.mana), mregen: PLAYER.mregen + s.mregen, move: 1 + Math.min(0.5, s.move), dodgeCd: 1 - Math.min(0.5, s.dodgeCd), rarity: s.rarity,
  };
}
// 第一件掉落的武器保證明顯比起始武器好
export function giftWeapon(r, equip, id) { let it; for (let i = 0; i < 400; i++) { it = rollItem(r, { lv: 1, rarity: 1, slot: 'weapon', id }); const k = compare(equip, it, 1).atk; if (k >= 0.2 && k <= 0.45) return it; } const w = equip.weapon; if (w) { it.min = Math.max(it.min, Math.ceil(w.min * 1.25)); it.max = Math.max(it.max, Math.ceil(w.max * 1.25)); } return it; }
export const reduce = (armor, lv) => armor / (armor + 55 * GROW.gear ** (lv - 1));
// 一眼看懂的兩個總分：攻擊（每秒平均傷害）與生存（能承受的傷害）
export function power(st, lv = 1) {
  const speed = (st.aspd * 2 + st.cspd) / 3;
  return { atk: (st.min + st.max) / 2 * st.dmg * speed / PLAYER.atk.time * (1 + st.crit * (st.critMult - 1)) * (1 + (st.proj - 1) * 0.35 + (st.area - 1) * 0.35), def: (st.life + st.regen * 6 + st.loh * 8) / (1 - reduce(st.armor, lv)) };
}
export function compare(equip, it, lv) {
  const a = power(derive(equip), lv), b = power(derive({ ...equip, [it.slot]: it }), lv);
  const m = e => { const s = derive(e); return s.mana + s.mregen * 8; };
  return { atk: b.atk / a.atk - 1, def: b.def / a.def - 1, mana: m({ ...equip, [it.slot]: it }) / m(equip) - 1 };
}
// 攻擊加生存有賺，或只加魔力而沒有損失，就算升級
export const better = k => k.atk + k.def > 0.01 || k.mana > 0.03 && k.atk > -0.005 && k.def > -0.005;
export function addToBag(bag, it) { if (bag.length >= BAG) return false; bag.push(it); return true; }
export function equipItem(hero, id) {
  const i = hero.bag.findIndex(x => x.id === id); if (i < 0) return false;
  const it = hero.bag[i], old = hero.equip[it.slot];
  if (old) hero.bag[i] = old; else hero.bag.splice(i, 1);
  hero.equip[it.slot] = it; return true;
}
export function unequip(hero, slot) { const it = hero.equip[slot]; if (!it || !addToBag(hero.bag, it)) return false; hero.equip[slot] = null; return true; }
export const fmtAffix = (k, v) => `${AFFIX[k].name} +${AFFIX[k].pct ? Math.round(v * 100) + '%' : +v.toFixed(1)}`;
