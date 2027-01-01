// 圖錄的內容：六頁各有什麼、見過沒有。純資料，不碰 DOM；只列規則裡真的存在的東西。
import { COMBOS, KINDS, RELICS, ROOMS } from '../sim/index.js';
import { ARTS, artsOf, gearOf } from '../meta.js';
import { comboIcon, coreIcon, kindIcon, nameIcon, relicIcon, omenIcon, roomIcon, tornIcon } from './icons.js';
import { CORE_IDS, NAMES, comboOf, coreOf, playable, relicOf, roomOf, OMEN_IDS, omenOf, sealedOff, skillOf, TORN_IDS, tornInfo } from './names.js';

const BOSS = { bellking: '王', scribe: '王', nameless: '王' };

/** 每頁：{id, name, unit, got, items:[{id, seen, icon, name, desc, tag}]}。沒見過的不透露名稱與說明，只給一句去哪找。 */
export function codexPages(seen, names, meta) {
  const gear = gearOf(meta);
  const arts = artsOf(meta);
  const page = (id, name, unit, list) => ({ id, name, unit, items: list, got: list.filter((o) => o.seen).length });
  const item = (id, has, icon, name, desc, tag, hint) => (has ? { id, seen: true, icon, name, desc, tag } : { id, seen: false, icon, name: '？', desc: hint, tag: '' });
  return [
    page('relics', '裝備', '件', Object.keys(RELICS).filter(playable).map((id) => {
      const skill = skillOf(id);
      return item(id, seen.relics?.[id], relicIcon(id), relicOf(id).name, relicOf(id).desc, skill ? `改${skill.name}` : '', sealedOff(id, gear) ? `一件改變「${skill?.name}」的裝備。先在刻碑裡刻開，才會掉。` : skill ? `一件改變「${skill.name}」的裝備，還沒拿過。` : '還沒拿過。');
    })),
    page('combos', '共鳴', '種', Object.keys(COMBOS).filter(playable).map((id) => {
      const pair = id.split('+').map((r) => relicOf(r).name).join('＋');
      const known = id.split('+').every((r) => seen.relics?.[r]);
      return item(id, seen.combos?.[id], comboIcon(id), comboOf(id).name, comboOf(id).desc, pair, known ? `把${id.split('+').map((r) => `〈${relicOf(r).name}〉`).join('和')}一起帶在身上看看。` : sealedOff(id, gear) ? '要用到新裝備，先在刻碑裡刻開。' : '兩件裝備會互相呼應，還沒湊到。');
    })),
    page('names', '名', '個', [...Object.keys(NAMES).filter(playable).map((id) => item(id, names.includes(id), nameIcon(id), NAMES[id].name, NAMES[id].desc, `奪自${NAMES[id].owner}`, '還有一位王，名字還在他身上。')),
      ...Object.values(ARTS).map((o) => item(o.id, arts.includes(o.id), nameIcon(o.id), o.name, o.desc, '刻在自己碑上的招', '一個新招，在刻碑裡刻開。')),
      ...TORN_IDS.map((id) => { const o = tornInfo(id); return item(id, seen.torn?.[id], tornIcon(id), o.name, `${o.desc}${o.cost}`, `撕自${o.owner}・換掉${o.skill.name}`, `菁英「${o.owner}」身上的名。殺了他，清完那間就能撕。`); })]),
    page('kinds', '敵人', '種', Object.keys(KINDS).filter(playable).map((id) => item(id, seen.kinds?.[id], kindIcon(id), KINDS[id].name, KINDS[id].desc, BOSS[id] ?? '', BOSS[id] ? '一位王，還沒見過。' : '還沒遇過。'))),
    page('rooms', '房間', '間', [...Object.keys(ROOMS).filter(playable).map((id) => item(id, seen.rooms?.[id], roomIcon(id), roomOf(id).name, roomOf(id).desc, '', '還沒走進去過。')),
      ...(seen.omens ? OMEN_IDS : []).map((id) => item(id, seen.omens[id], omenIcon(id), omenOf(id).name, `${omenOf(id).bad}${omenOf(id).good}`, '墓相・整座墓都這樣', '一種墓相，還沒遇過。破過三座墓，每座墓才會有自己的規矩。'))]),
    page('cores', '流派', '種', CORE_IDS.map((id) => {
      const o = coreOf(id);
      return item(id, seen.cores?.[id], coreIcon(id), o.name, `${o.desc}${o.cost}`, `主力：${o.skill.name}`, '清完第一間，三種流派選一種。這種還沒選過。');
    })),
  ];
}
