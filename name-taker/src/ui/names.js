// 介面用的名稱與文字整理。只讀資料表，不碰 DOM。
import { COMBOS, KINDS, MOVES, RELICS, REWARDS, ROOMS, SKILLS } from '../sim/index.js';

const word = (o) => (typeof o === 'string' ? o : o?.name);
export const relicOf = (id) => ({ name: RELICS[id]?.name ?? id, desc: RELICS[id]?.desc ?? '' });
/** 裝備改哪一招：{id, name}；資料沒寫就是 null。 */
export const skillOf = (relic) => {
  const id = RELICS[relic]?.skill;
  return id ? { id, name: SKILLS[id]?.name ?? (id === 'roll' ? '翻滾' : id) } : null;
};
export const roomOf = (id) => ({ name: ROOMS?.[id]?.name ?? id ?? '', desc: ROOMS?.[id]?.desc ?? '' });
/** 門上的獎賞：icon 是招式 id，或 'heal'、'any'。 */
export const rewardOf = (id) => (id ? { icon: id, name: { heal: '回血', any: '三選一' }[id] ?? `改${SKILLS[id]?.name ?? '翻滾'}`, desc: REWARDS?.[id]?.desc ?? '' } : null);
/** 還沒拿過幾件裝備、沒湊過幾種共鳴。 */
export const unseen = (seen) => ({
  relics: Object.keys(RELICS).filter((id) => !seen.relics[id]).length,
  combos: Object.keys(COMBOS).filter((id) => !seen.combos[id]).length,
});
export const comboOf = (id) => ({ name: COMBOS[id]?.name ?? id, desc: COMBOS[id]?.desc ?? '' });
export const moveName = (id) => word(MOVES[id]) ?? '';
/** 奪來的名：id 是招，owner 是原本的主人。 */
export const NAMES = { toll: { name: '喪鐘', owner: '喪鐘王', desc: '巨鐘砸下，連響三圈。' } };
export const nameOf = (id) => NAMES[id]?.name ?? id;

/** 撿了這件，會跟身上哪幾件湊成什麼。 */
export function pairsOf(id, worn) {
  return Object.keys(COMBOS).flatMap((key) => {
    const pair = key.split('+');
    if (!pair.includes(id)) return [];
    const other = pair.find((o) => o !== id);
    return worn.includes(other) ? [{ id: key, with: relicOf(other).name, ...comboOf(key) }] : [];
  });
}

export function clock(t) {
  const s = Math.floor(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 死在誰的哪一招之下。by 可能是頭目招式、敵人種類，或敵人招式。 */
export function killerOf(by) {
  const id = typeof by === 'object' && by ? by.move ?? by.kind : by;
  if (MOVES[id]) return { who: '喪鐘王', what: moveName(id) };
  if (KINDS[id]) return { who: word(KINDS[id]), what: '' };
  return { who: '', what: '' };
}
const HINT = {
  slam: '地上亮起大圈就往外滾。', sweep: '他掄起鐘槌時，貼到背後最安全。', rings: '音波是一圈線，迎著它翻滾或斬行就穿得過去。',
  bells: '落鐘的影子停下來之前，不要站在圈裡。', dome: '鐘罩只有斬行破得了，破了他會大暈。', knock: '叩墓叫出來的爬屍，丟一場火雨在墓口。',
  crawler: '爬屍成群才危險，火雨丟在牠們腳下。', ghoul: '啃骨鬼蹲下就是要撲，往旁邊翻滾。', shield: '雷打在盾上會彈回來。先斬行破盾，再換別招。',
  caster: '咒祭站得遠，用鏈雷先打掉。', bellking: '他掄槌之前地上會先亮，看到就滾。',
};
export const hintOf = (by) => HINT[typeof by === 'object' && by ? by.move ?? by.kind : by] ?? '翻滾時不會受傷，有兩次。';
