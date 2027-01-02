// 介面用的名稱與文字整理。只讀資料表，不碰 DOM。
import * as SIM from '../sim/index.js';
import { CORES as SIM_CORES, GRUDGES, OMENS, OWNERS, TORN, WHOLE } from '../sim/data.js';
import { ARTS, LOTS } from '../meta.js';
import { OATHS } from '../oath.js';

const { COMBOS, KINDS, MOVES, RELICS, REWARDS, ROOMS, SKILLS } = SIM;
/** 這個版本破幾座墓算獲勝。規則還沒寫就是兩座。 */
export const TOMB_COUNT = ((sim) => sim.TOMBS ?? 2)(SIM);
// 只有第三座墓才碰得到的東西；墓還沒開放就算資料表先寫了，介面也不提
const LATE = new Set(['mirror', 'crumble', 'boss3', 'statue', 'thief', 'nameless', 'seize']);
export const playable = (id) => TOMB_COUNT > 2 || !String(id).split('+').some((k) => LATE.has(k) || LATE.has(RELICS[k]?.skill));

/** 流派核心：skill 是主力招 {id, name}，grow 是第二、第三座墓各長出什麼。 */
export const coreOf = (id) => {
  const o = SIM_CORES[id];
  const skill = o?.skill ?? '';
  return { id, name: o?.name ?? id, desc: o?.desc ?? '', cost: o?.cost ?? '', grow: o?.grow ?? [], skill: { id: skill, name: SKILLS[skill]?.name ?? '翻滾' } };
};
export const CORE_IDS = Object.keys(SIM_CORES);
/** 走到第幾座墓就是第幾級。 */
export const levelName = (lv) => `第${'一二三'[lv - 1]}級`;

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
/** 這件裝備、或這種共鳴的哪一半，還沒在刻碑裡刻開（刻開了才會掉）。gear＝刻開的裝備 id。 */
export const sealedOff = (id, gear) => String(id).split('+').some((k) => RELICS[k]?.lock && !gear.includes(k));
/** 還沒拿過幾件裝備、沒湊過幾種共鳴；carve＝還有幾件要先刻開，不算在前兩個裡。 */
export const unseen = (seen, gear = []) => {
  const open = (id) => playable(id) && !sealedOff(id, gear);
  return {
    relics: Object.keys(RELICS).filter((id) => open(id) && !seen.relics[id]).length,
    combos: Object.keys(COMBOS).filter((id) => open(id) && !seen.combos[id]).length,
    carve: Object.keys(RELICS).filter((id) => playable(id) && sealedOff(id, gear)).length,
  };
};
/** 撿得到、但這個存檔還沒撿過的新刻裝備。 */
export const isFresh = (id, seen) => !!RELICS[id]?.lock && !seen.relics[id];
export const comboOf = (id) => ({ name: COMBOS[id]?.name ?? id, desc: COMBOS[id]?.desc ?? '' });
export const moveName = (id) => word(MOVES[id]) ?? '';
/** 菁英的名：skill 是換掉哪一招 {id, name}，owner 是原本的主人。 */
export const TORN_IDS = Object.keys(TORN);
export const tornInfo = (id) => { const o = TORN[id]; return { id, name: o.name, desc: o.desc, cost: o.cost, skill: { id: o.skill, name: SKILLS[o.skill]?.name ?? '' }, owner: OWNERS[o.kind] }; };
export const ownerOf = (kind) => OWNERS[kind] ?? '';
/** 這一招現在換成哪個菁英的名；沒有就是 null。 */
export const tornIn = (g, skill) => (g.player.torn ?? []).find((id) => TORN[id]?.skill === skill) ?? null;
/** 整張撕下（docs/omen.md）：more 是更強的內容，grudge 是跟著來的怨 {id, name, desc}。 */
export const wholeOf = (id) => ({ more: WHOLE[id] ?? '', grudge: GRUDGES[TORN[id]?.kind] ?? { id: '', name: '', desc: '' } });
export const isWhole = (p, id) => !!p.whole?.includes(id);
/** 現在纏著的怨，同一個菁英只算一次。 */
export const grudgesOn = (p) => [...new Set((p.whole ?? []).map((id) => TORN[id]?.kind))].filter((k) => GRUDGES[k]).map((k) => GRUDGES[k]);
/** 丟掉這個名之後，哪一個怨會走；沒有就是 null（另一個名也是他的就不會走）。 */
export const freedBy = (p, id) => (isWhole(p, id) && !(p.whole ?? []).some((o) => o !== id && TORN[o]?.kind === TORN[id].kind) ? GRUDGES[TORN[id].kind] : null);
/** 墓相。 */
export const OMEN_IDS = Object.keys(OMENS);
export const omenOf = (id) => OMENS[id] ?? null;
/** 奪來的名：id 是招，owner 是原本的主人。 */
export const NAMES = { toll: { name: '喪鐘', owner: '喪鐘王', desc: '巨鐘砸下，連響三圈。' },
  edict: { name: '落款', owner: '抄經王', desc: '走過的路留下字，再按一次整條炸開。' },
  seize: { name: '奪', owner: '無名王', desc: '撕下面前小怪的名，變成名刃繞著你轉。再按一次全部甩出去。' },
};
export const isBossRoom = (id) => id === 'boss' || id === 'boss2' || id === 'boss3';
export const TOMBS = { 1: '沉鐘墓', 2: '浸書墓', 3: '無面墓' };
export const TOMB_LINE = { 2: '藏書的墓淹了水，字還在動', 3: '碑上的字全被鑿掉，石像沒有臉' };
/** 每座墓的王身上那個名。 */
export const TOMB_NAME = { 1: 'toll', 2: 'edict', 3: 'seize' };
/** 頭目房與下一座墓的稱呼。 */
const THIRD = new Set(['boss3', 'nameless', 3]);
const SECOND = new Set(['boss2', 'scribe', 2]);
export const bossOf = (id) => (THIRD.has(id) ? '無名王' : SECOND.has(id) ? '抄經王' : '喪鐘王');
/** 「名」那兩格裡的招：奪來的名，或刻碑刻出來的招。 */
export const nameOf = (id) => NAMES[id]?.name ?? ARTS[id]?.name ?? id;
/** 刻碑裡的一樣東西怎麼稱呼：裝備與招只寫名字看不懂是什麼。 */
export const goalName = ({ id, name }) => `${LOTS[id] ? '新裝備' : ARTS[id] ? '新招' : ''}〈${name}〉`;

/** 撿了這件，會跟身上哪幾件湊成什麼。 */
export function pairsOf(id, worn) {
  return Object.keys(COMBOS).flatMap((key) => {
    const pair = key.split('+');
    if (!pair.includes(id)) return [];
    const other = pair.find((o) => o !== id);
    return worn.includes(other) ? [{ id: key, with: relicOf(other).name, ...comboOf(key) }] : [];
  });
}

const COUNT = '零一二三四五六七八';
/** 「第三層」。 */
export const layerOf = (n) => `第${COUNT[n]}層`;
export const vowOf = (n) => `墓誌・${layerOf(n)}`;
/** 破完一層，結算寫下一層是什麼。 */
export const nextVow = (n) => (OATHS[n] ? `下一層：〈${OATHS[n].name}〉${OATHS[n].desc}` : '八層都破了，碑上刻滿了。');

export function clock(t) {
  const s = Math.floor(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 死在誰的哪一招之下。by 可能是頭目招式、敵人種類，或敵人招式。 */
export function killerOf(by) {
  const id = typeof by === 'object' && by ? by.move ?? by.kind : by;
  if (id === 'shock') return { who: '', what: '自己的雷' };
  if (id === 'shelf') return { who: '', what: '倒下的書架' };
  if (id === 'fall' || id === 'crumble' || id === 'tile') return { who: '', what: '塌掉的地板' };
  if (id === 'blade' || id === 'blades') return { who: '無名王', what: '名刃' };
  if (id === 'stele') return { who: '無名王', what: nameOf('stele') };
  if (id === 'grave') return { who: '', what: '炸開的屍體' };
  if (id === 'bones') return { who: '', what: '爆開的骨頭' };
  if (id === 'grudge') return { who: '奧榭', what: '' };
  if (id === 'knell') return { who: '', what: '落下的鐘' };
  if (id === 'echo') return { who: '', what: '牆邊傳來的餘響' };
  if (id === 'hookline') return { who: '裝訂僧', what: '' };
  if (MOVES[id]) return { who: NAMELESS.has(id) ? '無名王' : SCRIBE.has(id) ? '抄經王' : '喪鐘王', what: moveName(id) };
  if (KINDS[id]) return { who: word(KINDS[id]), what: '' };
  return { who: '', what: '' };
}
const SCRIBE = new Set(['quill', 'inscribe', 'copy', 'mine', 'scrolls', 'tide', 'erase']);
const NAMELESS = new Set(['lunge', 'flurry', 'seize', 'held', 'banner', 'blank']);
const FELL = '地板先裂再塌，裂了就走。真的來不及，斬行飛得過去。';
const BLADE = '名刃是扇形飛來的，貼近他身邊或斬行穿過去。';
const HINT = {
  bones: '骨頭發白顫動就快走開，別追進屍體堆裡。讓敵人自己踩進去。', grudge: '你整張撕了他的名，他就一直跟著。牆邊亮起他的臉，就往旁邊走。丟掉那個名，他才會走。',
  grave: '大一點的敵人倒下就走開，火圈縮到屍體上才炸。起屍叫得走他。', knell: '鐘落在你站的地方。影子一出現就往旁邊走。', echo: '牆邊先亮起鐘影，音波才從那裡過來。迎著它翻滾穿過去。',
  stele: '碑會朝你倒下來，往長條的旁邊走。斬行穿過他，就搶得回來。',
  lunge: '地上亮出長條就往旁邊滾，別往後退。他後面會連斬，一次一次躲。', flurry: '他貼身會砍三下，第三下慢半拍，別急著滾。',
  seize: '他伸手前有一秒多。繞到背後，或滾出七步外，名字就不會被撕走。', held: '他用的是從你身上撕走的名。斬行穿過他就搶得回來。',
  banner: '三個裡面只有一個是真的，影子最深的那個。假的一碰就散。', blank: '燈暗的時候看他身上發光的名，他會繞到你背後。',
  statue: '石像要一直看著才不會動。別讓他繞到背後，斬行直接打裂。', thief: '拾名鬼偷了招就跑，殺了他，全部冷卻歸零。', nameless: '名字被撕走就用斬行穿過他，搶回來他還會暈。',
  fall: FELL, crumble: FELL, tile: FELL, blade: BLADE, blades: BLADE,
  quill: '四支筆刺出三道直線，站在線與線中間。', inscribe: '他在你走過的路上寫字，別繞圈，往沒走過的地方去。', copy: '他舉筆時斬行打得斷。',
  mine: '他抄的是你最常用的那一招。換著用，或趁舉筆時斬斷。', scrolls: '經卷夾過來時找缺口，來不及就斬行穿過去。', tide: '水變黑時，只有紙頁上站得住。', erase: '被封住的招，打痛他就會還你。',
  shock: '水深時雷會導到你身上。站上書堆再放雷。', shelf: '書架往哪邊倒，就別站在哪邊。', hookline: '裝訂僧拉線前地上會亮一條，往旁邊走。',
  inkling: '墨童死了留下墨，別的踩到會分裂。用火燒掉墨。', binder: '裝訂僧把兩個人綁在一起，先斬斷線。', scribe: '他舉筆就是要抄你的招，斬行打得斷。',
  slam: '地上亮起大圈就往外滾。', sweep: '他掄起鐘槌時，貼到背後最安全。', rings: '音波是一圈線，迎著它翻滾或斬行就穿得過去。',
  bells: '落鐘的影子停下來之前，不要站在圈裡。', dome: '鐘罩只有斬行破得了，破了他會大暈。', knock: '叩墓叫出來的爬屍，丟一場火雨在墓口。',
  crawler: '爬屍成群才危險，火雨丟在牠們腳下。', ghoul: '啃骨鬼蹲下就是要撲，往旁邊翻滾。', shield: '雷打在盾上會彈回來。先斬行破盾，再換別招。',
  caster: '咒祭站得遠，用鏈雷先打掉。', bellking: '他掄槌之前地上會先亮，看到就滾。',
};
/** 頭目招名下面那一行：一句話怎麼躲，要能在他舉手的時間內讀完。 */
const DODGE = {
  slam: '往圈外滾', sweep: '貼到他背後，或退遠', rings: '迎著音波翻滾穿過去', bells: '離開地上的影子', dome: '用斬行破罩', knock: '爬屍要來了，準備火雨',
  quill: '站到兩道線中間', inscribe: '走過的路會炸，別往回走', copy: '用斬行打斷他', mine: '他拿你的招打你，離開紅圈', scrolls: '從缺口穿過去', tide: '站上亮著的紙頁', erase: '打痛他，招就還你',
  lunge: '往旁邊滾，別往後退', flurry: '第三刀慢半拍，晚點再滾', seize: '繞到背後，或退到七步外', held: '斬行穿過他，搶回來', banner: '影子深的才是真的', blank: '看他身上發光的名',
};
export const dodgeOf = (id) => DODGE[id] ?? MOVES[id]?.desc ?? '';
/** 提示句裡的招已經被菁英的名換掉：改叫現在的名字；照原話做不到的整句換。先比對長的。 */
const SAY = {
  volley: [['用火燒掉墨', '趁還沒踩到，用唸彈先打死'], ['用火燒掉', '用唸彈先打死'], ['火雨丟在牠們腳下', '用唸彈掃過去'], ['丟一場火雨在墓口', '用唸彈掃過墓口'], ['火雨：丟在成群的死人腳下', '唸彈：對著成群的死人掃過去'], ['點一下燒最密的一群，拖著可以選落點', '點一下對著最密的一群掃，拖著可以轉方向']],
  brand: [['雷打在盾上會彈回來。先', '咒圈不怕盾。也可以'], ['盾會把雷彈回來。', '咒圈不怕盾。也可以：'], ['三格全滿時按住，亮了再放開，射出雷柱', '在準心畫圈，慢半拍炸開']],
  pounce: [['斬行從他身上穿過去，盾就破', '撲咬撞不開，但落地咬得傷他'], ['從他身上斬過去，盾就破', '撲咬撞不開，但落地咬得傷他'], ['先斬行破盾，再換別招', '撲咬落在他身上，照樣咬得傷'], ['也可以斬行破盾，再換別招', '撲咬落在他身上，也咬得傷'], ['斬行穿過他', '撲到他身上'], ['用斬行穿過去', '撲過去'], ['右鍵斬過去', '右鍵撲過去'], ['斬過那條線', '撲過那條線'], ['先斬斷線', '先撲斷線'], ['斬倒它', '撲倒它'], ['趁舉筆時斬斷', '趁舉筆時撲斷'], ['斬行穿過去', '撲過去']],
  bulwark: [['斬行從他身上穿過去，盾就破', '頂盾撞上去，盾就破'], ['從他身上斬過去，盾就破', '頂盾撞上去，盾就破'], ['斬行穿過他', '頂盾撞他'], ['裂谷用斬行或翻滾飛過去，把他們打下去就死', '用頂盾把他們推下裂谷，掉下去就死'], ['斬行飛得過去', '翻滾飛得過去'], ['用斬行穿過去', '用頂盾撞過去'], ['右鍵斬過去', '右鍵撞過去'], ['斬過那條線', '撞斷那條線'], ['先斬斷線', '先撞斷線'], ['斬倒它', '撞倒它'], ['趁舉筆時斬斷', '趁舉筆時撞斷'], ['斬行穿過去', '頂盾衝過去']],
  hounds: [['被圍就起屍，死人會去咬亡僕，不咬你', '叫出屍犬追咬，牠們不會替你擋'], ['被圍就叫亡僕，死人會去咬他們，不咬你', '叫出屍犬追咬，牠們不會替你擋'], ['起屍可以先把他叫走', ''], ['起屍叫得走他。', '']],
  phalanx: [['被圍就起屍，死人會去咬亡僕，不咬你', '被圍就立起屍盾，擋在你跟他們中間'], ['被圍就叫亡僕，死人會去咬他們，不咬你', '被圍就立起屍盾，擋在你跟他們中間']],
};
export function reword(text, torn) {
  for (const id of torn ?? []) { const o = tornInfo(id); for (const [a, b] of SAY[id] ?? []) text = text.replace(a, b); text = text.replaceAll(o.skill.name, o.name); }
  return text;
}
export const hintOf = (by) => HINT[typeof by === 'object' && by ? by.move ?? by.kind : by] ?? '翻滾時不會受傷，有兩次。';
