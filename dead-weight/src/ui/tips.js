// 死亡畫面：誰殺的，以及一句照死因給的建議。
const CAUSE = {
  bone: ['骨兵', ['他舉刀到砍下有半秒。看到就掃，或往旁邊走。', '別讓三個人同時貼上來。邊退邊掃，鏈尾打得比刀遠。']],
  spear: ['槍兵', ['他專挑你掃完那一下刺。第三下砸地前先看他站哪。', '突刺只走直線，橫著走就躲得掉。']],
  shield: ['盾兵', ['正面掃不動他。繞過去，讓他夾在你和死人中間，再扯。', '砸地能敲碎盾。前兩下打別人，第三下留給他。']],
  archer: ['弓手', ['先處理弓手：把尾端那具擲過去就好。', '掛著盾兵的屍體，能從背後替你擋一箭。']],
  bloat: ['脹屍', ['他慢。別站在他嘴前，掃完就退。', '脹屍掛上鏈很重，擲出去是一大團毒。']],
  fire: ['火祭', ['火罐落地前地上會先亮。看到圈就走。', '火祭的屍體很輕，擲出去會大爆炸。']],
  butcher: ['砍鏈人', ['直劈會砍斷鏈子，但劈空時斧頭會卡住。那時候打他。', '他也拉得倒：把鏈子放長，繞到他另一邊再扯。']],
  poison: ['毒', ['地上的綠霧會一直扣血，扯一下就能衝出去。']],
  burn: ['火', ['地上的火會燒你，擲火祭時站遠一點。']],
};
CAUSE.fireZone = CAUSE.burn;
const ALIAS = { pot: 'fire', arrow: 'archer', axe: 'butcher', boss: 'butcher', burning: 'burn', flame: 'burn', vomit: 'bloat' };
const GENERAL = ['掛滿了就別亂掃：扯一下，衝出來再打。', '太重走不動時，把最尾端那具擲掉。'];

export function deathReport(by, { runs = 0, weight = 0 } = {}, names = {}) {
  const key = ALIAS[by] ?? by;
  const [name, tips] = CAUSE[key] ?? [names[by]?.name ?? '', GENERAL];
  // 每次給不同的一句；太重時偶爾提醒減重
  const pool = weight >= 6 && runs % 3 === 2 ? GENERAL : tips;
  return { name, tip: pool[runs % pool.length] };
}
