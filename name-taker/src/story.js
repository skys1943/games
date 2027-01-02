// 故事：九個名，每個第一次撕下時留一句生前的話，也還你一筆。九筆湊成主角牌上的字。規格 docs/story.md。純資料與純函式，不碰 DOM。
import { OWNERS, TORN } from './sim/data.js';

/** 每句話的順序＝筆順。who＝說的人。文字由老闆定，實作不改字。 */
export const WORDS = {
  pounce: { id: 'pounce', who: OWNERS.ghoul, line: '那年冬天沒東西吃。我那一份，都給那孩子了。' },
  hounds: { id: 'hounds', who: OWNERS.ghoul, line: '狗聞得出他在哪。我叫牠們別叫。' },
  bulwark: { id: 'bulwark', who: OWNERS.shield, line: '門破了沒關係。我還站著，就不算破。' },
  phalanx: { id: 'phalanx', who: OWNERS.shield, line: '我們排成一排，是不想讓他看見外面。' },
  volley: { id: 'volley', who: OWNERS.caster, line: '名字拆開來念，死就找不到他。' },
  brand: { id: 'brand', who: OWNERS.caster, line: '我畫了一個圈，叫他待在裡面，別出聲。' },
  toll: { id: 'toll', who: '喪鐘王', line: '鐘響一次，就少一個人。輪到他那天，我把鐘戴在頭上。' },
  edict: { id: 'edict', who: '抄經王', line: '死簿上有他。我抄了一千遍，每一遍都漏掉他。' },
  seize: { id: 'seize', who: '無名王', line: '總得有人坐在那裡，讓死以為那就是他。' },
};
export const WORD_IDS = Object.keys(WORDS);
export const TRUE_NAME = '昭';

/** 每一筆：100×100 的座標，照筆順。點跟點之間是直的，轉折處頓一下；w＝最粗的地方。 */
export const STROKES = {
  pounce: { w: 8, p: [[14, 20], [15, 82]] },
  hounds: { w: 8, p: [[14, 21], [40, 18], [39, 80]] },
  bulwark: { w: 6, p: [[17, 49], [37, 47]] },
  phalanx: { w: 6, p: [[16, 78], [38, 76]] },
  volley: { w: 8, p: [[50, 20], [86, 16], [82, 44], [74, 40]] },
  brand: { w: 7, p: [[66, 19], [60, 36], [46, 50]] },
  toll: { w: 8, p: [[52, 56], [55, 86]] },
  edict: { w: 8, p: [[52, 57], [86, 54], [81, 84]] },
  seize: { w: 6, p: [[56, 82], [82, 80]] },
};

/** 聽過哪幾句，照筆順。words＝存檔的 seen.words。 */
export const heard = (words) => WORD_IDS.filter((id) => words?.[id]);
export const whole = (words) => heard(words).length === WORD_IDS.length;
/** 這位菁英身上還有沒聽過的話。 */
export const silent = (words, kind) => WORD_IDS.some((id) => TORN[id]?.kind === kind && !words?.[id]);
