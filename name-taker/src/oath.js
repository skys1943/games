// 破關後的「墓誌」難度：每一層多一條規則，層數是累加的（第 3 層＝前三條都有）。不加怪物血量。純資料與純函式，不碰畫面與存檔。
// 規格 docs/oath.md；規則寫在 src/sim/oath.js。line＝破了這一層，碑上多出來的那一句。
export const OATHS = [
  { id: 'grave', name: '不瞑', desc: '大一點的敵人死後，屍體會炸。別站在屍體旁，或起屍把他叫走。', line: '此人殺人無數' },
  { id: 'gate', name: '守門', desc: '每一間都有一名菁英。', line: '門都攔不住他' },
  { id: 'bounce', name: '回彈', desc: '敵人的魂彈撞到牆會彈回來一次。', line: '箭都繞著他走' },
  { id: 'knell', name: '落鐘', desc: '每隔一陣子，你腳下會落一口鐘。別站著不動。', line: '鐘為他響了很久' },
  { id: 'veil', name: '蒙面', desc: '每一間會來一個打不傷的人，追著你跑。清光其他人，他才會倒。', line: '沒有臉的人記得他' },
  { id: 'strike', name: '除名', desc: '每一間開打，你有一招被封住十秒。', line: '他的名字被劃掉過' },
  { id: 'echo', name: '餘響', desc: '打王的時候，牆邊會傳來另一位王的音波。', line: '三個王為他守墓' },
  { id: 'tide', name: '無赦', desc: '撕下名之後的屍潮，會殺死你。', line: '最後，沒有人敢刻他的名' },
];
export const OATH_MAX = OATHS.length;
/** 每一層多賺一成半殘字。 */
export const oathRate = (n) => 1 + 0.15 * n;
export const clampOath = (n) => Math.min(OATH_MAX, Math.max(0, Math.floor(+n) || 0));
/** 帶著第 n 層時有哪些規則。 */
export const rulesOf = (n) => OATHS.slice(0, clampOath(n));
/** 這條規則現在有沒有開。g.oath＝層數。 */
export const LAYER = Object.fromEntries(OATHS.map((o, i) => [o.id, i + 1]));
export const sworn = (g, id) => g.oath >= LAYER[id];

/** 存檔裡的那一塊：free＝破過三座墓（第一層開了）；done＝破過的最高一層；on＝下一場帶第幾層；best＝每層最快秒數。 */
export const emptyOath = () => ({ free: false, done: 0, on: 0, best: {} });
/** 現在最高能選到第幾層。 */
export const openOf = (o) => (o.free ? Math.min(OATH_MAX, o.done + 1) : 0);
/** 點第 n 層：選到那一層；點的就是現在這層，退一層。點不到的不動。 */
export function pickOath(o, n) {
  if (!(n >= 1) || n > openOf(o)) return o;
  return { ...o, on: o.on === n ? n - 1 : n };
}
/** 破了三座墓：記下這一層，下一場帶第幾層不自動改，由玩家選。回傳 {oath, first}，first＝新破的層（沒有是 0）。 */
export function winOath(o, n, time = 0) {
  const out = { ...o, free: true, best: { ...o.best } };
  const first = n > o.done ? n : 0;
  out.done = Math.max(o.done, n);
  if (n && time > 0 && !(out.best[n] <= time)) out.best[n] = time;
  return { oath: out, first };
}
