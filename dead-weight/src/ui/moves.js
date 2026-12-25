// 尾端那個人決定你的招。規則檔給了就用規則檔的，沒給才用這裡的。
import { lookup } from './names.js';

const FALLBACK = {
  bone: ['快掃', '掃得特別快'],
  spear: ['長刺', '往前直刺，一次串一排'],
  shield: ['拍飛', '整面盾拍過去，把人打飛'],
  archer: ['灑箭', '掃到哪，箭灑到哪'],
  bloat: ['震地', '落地一震，整圈人倒'],
  fire: ['點燃', '掃過的地方燒起來'],
  butcher: ['橫掃', '三百度橫掃，全場震'],
};

/** 尾端是誰：優先看規則給的 kind，再看鏈尾。 */
export function tailOf(g) {
  const last = g.corpses.at(-1);
  return { kind: g.player.tail ?? last?.kind ?? null, corpse: last ?? null };
}
export function moveOf(KINDS, kind) {
  const k = lookup(KINDS, kind);
  const [name, text] = FALLBACK[kind] ?? ['', ''];
  return { name: k.moveName ?? name, text: k.move ?? text };
}

/** 敵人的招式，死亡畫面用。 */
const DEADLY = {
  slash: '揮刀', thrust: '突刺', bash: '盾撞', shoot: '放箭', vomit: '嘔毒', throw: '火罐',
  guillotine: '斷頭閘', emberthrust: '燃燼長槍', reap: '回魂鐮',
  cleave: '橫劈', chop: '縱劈', charge: '衝撞', axe: '迴旋斧',
};
const USUAL = { bone: 'slash', spear: 'thrust', shield: 'bash', archer: 'shoot', bloat: 'vomit', fire: 'throw', butcher: 'cleave' };
export const deadlyMove = (move, by) => DEADLY[move] ?? DEADLY[USUAL[by]] ?? '';
