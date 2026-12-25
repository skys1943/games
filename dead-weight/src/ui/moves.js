// 尾端那個人決定你的招。規則檔給了就用規則檔的，沒給才用這裡的。
import { lookup } from './names.js';

// 種類：[點的名字, 點的說明, 按住的名字, 按住的說明]
const FALLBACK = {
  bone: ['快掃', '掃得特別快', '掄圓', '掄圓掃一整圈'],
  spear: ['長刺', '往前直刺，一次串一排', '衝刺', '挺槍衝過去'],
  shield: ['拍飛', '整面盾拍過去，把人打飛', '反拍', '舉盾擋住再反拍'],
  archer: ['灑箭', '掃到哪，箭灑到哪', '箭雨', '指哪裡，箭雨落哪裡'],
  bloat: ['震地', '落地一震，整圈人倒', '吸人', '吸過來，再震地'],
  fire: ['點燃', '掃過的地方燒起來', '火環', '身邊炸開一圈火'],
  butcher: ['橫掃', '三百度橫掃，全場震', '全場震', '一斧震倒全場'],
};

/** 尾端是誰：優先看規則給的 kind，再看鏈尾。 */
export function tailOf(g) {
  const last = g.corpses.at(-1);
  return { kind: g.player.tail ?? last?.kind ?? null, corpse: last ?? null };
}
/** {name, text} 是點一下的招；hold 是按住放開的絕招。規則的 hold 可以是字串或 {name, text}。 */
export function moveOf(KINDS, kind) {
  const k = lookup(KINDS, kind);
  const [name, text, holdName, holdText] = FALLBACK[kind] ?? ['', '', '', ''];
  const hold = typeof k.hold === 'object' ? k.hold : { text: k.hold };
  return {
    name: k.moveName ?? name, text: k.move ?? text,
    hold: { name: hold?.name ?? k.holdName ?? holdName, text: hold?.text ?? hold?.desc ?? holdText },
  };
}

/** 敵人的招式，死亡畫面用。 */
const DEADLY = {
  slash: '揮刀', thrust: '突刺', bash: '盾撞', shoot: '放箭', vomit: '嘔毒', throw: '火罐',
  guillotine: '斷頭閘', emberthrust: '燃燼長槍', reap: '回魂鐮',
  cleave: '橫劈', chop: '縱劈', charge: '衝撞', axe: '迴旋斧',
};
const USUAL = { bone: 'slash', spear: 'thrust', shield: 'bash', archer: 'shoot', bloat: 'vomit', fire: 'throw', butcher: 'cleave' };
export const deadlyMove = (move, by) => DEADLY[move] ?? DEADLY[USUAL[by]] ?? '';
