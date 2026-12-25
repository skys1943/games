// 介面用的名稱與文字整理。只讀資料表，不碰 DOM。
import { COMBOS, KINDS, MOVES, RELICS, REWARDS, ROOMS, SKILLS } from '../sim/index.js';

const word = (o) => (typeof o === 'string' ? o : o?.name);
export const relicOf = (id) => ({ name: RELICS[id]?.name ?? id, desc: RELICS[id]?.desc ?? '' });
/** 裝備改哪一招：{id, name}；資料沒寫就是 null。 */
export const skillOf = (relic) => {
  const id = RELICS[relic]?.skill;
  return id ? { id, name: SKILLS[id]?.name ?? NAMES[id]?.name ?? (id === 'roll' ? '翻滾' : id) } : null;
};
export const roomOf = (id) => ({ name: ROOMS?.[id]?.name ?? id ?? '', desc: ROOMS?.[id]?.desc ?? '' });
/** 門上的獎賞：icon 是招式 id，或 'heal'、'any'。 */
export const rewardOf = (id) => (id ? { icon: id, name: { heal: '回血', any: '三選一' }[id] ?? `改${SKILLS[id]?.name ?? NAMES[id]?.name ?? '翻滾'}`, desc: REWARDS?.[id]?.desc ?? '' } : null);
/** 還沒拿過幾件裝備、沒湊過幾種共鳴。 */
export const unseen = (seen) => ({
  relics: Object.keys(RELICS).filter((id) => !seen.relics[id]).length,
  combos: Object.keys(COMBOS).filter((id) => !seen.combos[id]).length,
});
export const comboOf = (id) => ({ name: COMBOS[id]?.name ?? id, desc: COMBOS[id]?.desc ?? '' });
export const moveName = (id) => word(MOVES[id]) ?? '';
/** 奪來的名：id 是招，owner 是原本的主人。 */
export const NAMES = { toll: { name: '喪鐘', owner: '喪鐘王', desc: '巨鐘砸下，連響三圈。' },
  edict: { name: '落款', owner: '抄經王', desc: '走過的路留下字，再按一次整條炸開。' },
};
export const isBossRoom = (id) => id === 'boss' || id === 'boss2';
export const TOMBS = { 1: '沉鐘墓', 2: '浸書墓' };
/** 頭目房與下一座墓的稱呼。 */
export const bossOf = (id) => (id === 'boss2' || id === 'scribe' || id === 2 ? '抄經王' : '喪鐘王');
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
  if (id === 'shock') return { who: '', what: '自己的雷' };
  if (id === 'shelf') return { who: '', what: '倒下的書架' };
  if (id === 'hookline') return { who: '裝訂僧', what: '' };
  if (MOVES[id]) return { who: SCRIBE.has(id) ? '抄經王' : '喪鐘王', what: moveName(id) };
  if (KINDS[id]) return { who: word(KINDS[id]), what: '' };
  return { who: '', what: '' };
}
const SCRIBE = new Set(['quill', 'inscribe', 'copy', 'mine', 'scrolls', 'tide', 'erase']);
const HINT = {
  quill: '四支筆刺出三道直線，站在線與線中間。', inscribe: '他在你走過的路上寫字，別繞圈，往沒走過的地方去。', copy: '他舉筆時斬行打得斷。',
  mine: '他抄的是你最常用的那一招。換著用，或趁舉筆時斬斷。', scrolls: '經卷夾過來時找缺口，來不及就斬行穿過去。', tide: '水變黑時，只有紙頁上站得住。', erase: '被封住的招，打痛他就會還你。',
  shock: '水深時雷會導到你身上。站上書堆再放雷。', shelf: '書架往哪邊倒，就別站在哪邊。', hookline: '裝訂僧拉線前地上會亮一條，往旁邊走。',
  inkling: '墨童死了留下墨，別的踩到會分裂。用火燒掉墨。', binder: '裝訂僧把兩個人綁在一起，先斬斷線。', scribe: '他舉筆就是要抄你的招，斬行打得斷。',
  slam: '地上亮起大圈就往外滾。', sweep: '他掄起鐘槌時，貼到背後最安全。', rings: '音波是一圈線，迎著它翻滾或斬行就穿得過去。',
  bells: '落鐘的影子停下來之前，不要站在圈裡。', dome: '鐘罩只有斬行破得了，破了他會大暈。', knock: '叩墓叫出來的爬屍，丟一場火雨在墓口。',
  crawler: '爬屍成群才危險，火雨丟在牠們腳下。', ghoul: '啃骨鬼蹲下就是要撲，往旁邊翻滾。', shield: '雷打在盾上會彈回來。先斬行破盾，再換別招。',
  caster: '咒祭站得遠，用鏈雷先打掉。', bellking: '他掄槌之前地上會先亮，看到就滾。',
};
export const hintOf = (by) => HINT[typeof by === 'object' && by ? by.move ?? by.kind : by] ?? '翻滾時不會受傷，有兩次。';
