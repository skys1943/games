// 裝備的文字整理：吊牌、身上三格、總加成。只有規則，不碰 DOM。
import { GEAR } from '../sim/data.js';
import { AFFIXES, SLOTS, compare, describe, statsOf } from '../sim/loot.js';

/** 五波模式的裝備只有 id，補成跟掉落一樣的格式，介面就只要認一種。 */
export const asGear = (o) => (typeof o === 'string'
  ? { id: o, name: GEAR[o]?.name ?? o, slot: GEAR[o]?.slot ?? 'chain', tier: 'relic', relic: o, affixes: [], level: 1 }
  : o);

/** 身上三格：{chain, hook, shackle}，沒裝的是 null。陣列、以格子為鍵的物件都收。 */
export function wornOf(g) {
  const raw = g.player.gears ?? g.player.gear ?? [];
  const list = (Array.isArray(raw) ? raw : Object.values(raw)).filter(Boolean).map(asGear);
  return Object.fromEntries(Object.keys(SLOTS).map((slot) => [slot, list.findLast((o) => o.slot === slot) ?? null]));
}

/** 腳邊那件可以拿的；g.near 可能是掉落物本身，也可能只給 id。 */
export function nearDrop(g) {
  const near = g.near;
  if (!near) return null;
  if (near.gear) return near;
  return (g.drops ?? []).find((d) => d.id === (near.id ?? near)) ?? null;
}

/** 吊牌：每一行是 {text, sign, note}；sign 1 變好、-1 變差、0 一樣。 */
export function plateOf(gear, worn) {
  const d = describe(gear);
  const c = compare(worn, gear);
  const lines = [];
  if (d.fixed) lines.push({ text: d.fixed, sign: c.gain ? 1 : 0, note: '', fixed: true });
  if (c.lose) lines.push({ text: `失去「${c.lose}」`, sign: -1, note: '', fixed: true });
  for (const r of c.rows) {
    const text = r.to > 0 ? AFFIXES[r.id].text(r.to, r.kind) : `失去${r.label}`;
    const note = !worn ? '' : r.to > 0 ? (r.from > 0 && r.diff ? `原本 ${r.fromText}` : '') : r.fromText;
    lines.push({ text, sign: worn ? Math.sign(r.diff) : 0, note });
  }
  // 並排時左邊那欄：身上這件原本有什麼，換了會不會少掉
  const old = worn && describe(worn);
  const kept = new Set(gear.affixes.map((a) => `${a.id}/${a.kind ?? ''}`));
  const before = !worn ? [] : [
    ...(old.fixed ? [{ text: old.fixed, lost: !!c.lose, fixed: true }] : []),
    ...worn.affixes.map((a, i) => ({ text: old.lines[i], lost: !kept.has(`${a.id}/${a.kind ?? ''}`) })),
  ];
  // 右邊那欄：這件有什麼
  const after = lines.filter((l) => !l.text.startsWith('失去'));
  return { name: d.name, tier: gear.tier, tierName: d.tierName, slotName: d.slotName, versus: worn?.name ?? null, lines, before, after };
}

/** 總加成：身上三件，加上鏈上從墓窖帶出來的人。 */
export function totalsOf(g) {
  const s = statsOf([...Object.values(wornOf(g)), ...g.corpses.map((c) => c.buried).filter(Boolean)]);
  const out = [];
  for (const [id, a] of Object.entries(AFFIXES)) {
    if (id === 'kin') {
      for (const [kind, v] of Object.entries(s.kin)) if (v > 1) out.push(a.text(v - 1, kind));
      continue;
    }
    const v = id === 'yankCd' ? 1 - s.yankCd : ['crowd', 'reach', 'leech', 'flow'].includes(id) ? s[id] : s[id] - 1;
    if (v > 1e-6) out.push(a.text(v));
  }
  return out;
}
export const affixText = (affixes = []) => affixes.filter((a) => AFFIXES[a.id]).map((a) => AFFIXES[a.id].text(a.v, a.kind));
