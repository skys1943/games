// 死亡畫面：誰殺的，以及一句照死因給的建議。
// 每句可以帶條件：when 是玩家最後那幾秒真的在做的事，沒帶的誰都適用。
// swing＝正在掃或剛掃完　still＝幾乎沒動　tired＝按著不放甩到累　heavy＝鏈子很重　alone＝鏈上只剩一具
const CAUSE = {
  bone: ['骨兵', [
    { when: 'still', text: '他舉刀到砍下有半秒。看到地上亮紅就往旁邊走。' },
    { when: 'swing', text: '掃完有空檔。貼上來的人多時，先扯出去再掃。' },
    { text: '別讓三個人同時貼上來。邊退邊掃，鏈尾打得比刀遠。' },
  ]],
  spear: ['槍兵', [
    { when: 'swing', text: '他專挑你掃完那一下刺。出手前先看他站哪。' },
    { when: 'still', text: '突刺只走直線。看到長條亮起，橫著走就躲得掉。' },
    { text: '槍兵的突刺很長，直直後退躲不掉，要往旁邊走。' },
  ]],
  shield: ['盾兵', [
    { when: 'swing', text: '正面掃不動他。繞過去，讓他夾在你和死人中間，再扯。' },
    { text: '砸地能敲碎盾。別站在他正前方等他撞。' },
  ]],
  archer: ['弓手', [
    { when: 'still', text: '站著不動最好射。橫著走，再把尾端那具擲過去。' },
    { text: '先處理弓手：擲一具過去，或扯到他面前。' },
    { text: '掛著盾兵的屍體，能從背後替你擋一箭。' },
  ]],
  bloat: ['脹屍', [{ text: '他慢。別站在他嘴前，也別踩地上的毒。' }, { text: '脹屍適合從遠一點打，鏈尾搆得到就好。' }]],
  fire: ['火祭', [{ when: 'still', text: '火罐落地前地上會先亮。看到圈就走。' }, { text: '先殺火祭。他很脆，擲一具過去就倒。' }]],
  butcher: ['砍鏈人', [
    { when: 'heavy', text: '鏈子越長越容易被他砍斷。先擲掉一兩具再打。' },
    { text: '縱劈砍空時，斧頭會卡在地上。那時候打他。' },
    { text: '他也拉得倒：把鏈子放長，繞到他另一邊再扯。' },
  ]],
};
const ALIAS = { pot: 'fire', arrow: 'archer', axe: 'butcher', boss: 'butcher', vomit: 'bloat', poison: 'bloat' };
const GENERAL = [{ text: '被圍住就扯：衝出去的那一下打不到你。' }];
const ANY = {
  tired: '按著不放會累，越甩越慢。甩到底再按一次，才會順。',
  heavy: '太重走不動時，把尾端那具擲掉。',
};

/** doing：玩家最後幾秒的行為，例如 {swing:true, heavy:true}。 */
export function deathReport(by, { runs = 0, doing = {} } = {}, names = {}) {
  const kind = ALIAS[by] ?? by;
  const [name, tips] = CAUSE[kind] ?? [names[by]?.name ?? '', GENERAL];
  const fits = tips.filter((t) => !t.when || doing[t.when]).map((t) => t.text);
  const exact = tips.filter((t) => t.when && doing[t.when]).map((t) => t.text);
  for (const k in ANY) if (doing[k]) exact.push(ANY[k]);
  // 對得上行為的優先；連死幾次就換一句
  const pool = [...new Set([...exact, ...fits])];
  return { kind, name, tip: pool[runs % Math.max(1, exact.length || pool.length)] };
}
