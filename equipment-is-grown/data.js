// PROTOTYPE - NOT FOR PRODUCTION
// 品種、詞綴、地城分區、敵人的資料表。
'use strict';
const ELEM = {
  fire: { n: '火' }, ice: { n: '冰' }, thunder: { n: '雷' },
  poison: { n: '毒' }, light: { n: '光' }, earth: { n: '土' },
};
// tier: 0 原生（普通）、1 一代雜交（稀有）、2 二代雜交（傳說）
const SPEC = {
  fire: { n: '炎劍', tier: 0, el: ['fire'], atk: 12, hp: 8, d: '剛出土時會打噴嚏，噴出小火星。' },
  ice: { n: '冰弓', tier: 0, el: ['ice'], atk: 11, hp: 7, d: '葉子上永遠結著一層薄霜。' },
  thunder: { n: '雷槌', tier: 0, el: ['thunder'], atk: 13, hp: 9, d: '長得很快，但是很吵。' },
  poison: { n: '毒匕', tier: 0, el: ['poison'], atk: 11, hp: 6, d: '蝸牛都繞路走。' },
  light: { n: '光杖', tier: 0, el: ['light'], atk: 9, hp: 14, d: '晚上不用另外點燈。' },
  earth: { n: '岩盾', tier: 0, el: ['earth'], atk: 5, hp: 28, d: '根扎得最深，很難拔。' },

  fire_ice: { n: '霜火弩', tier: 1, par: ['fire', 'ice'], atk: 24, hp: 14, d: '一半發燙、一半結霜，剛好可以暖手。' },
  fire_thunder: { n: '爆雷戰斧', tier: 1, par: ['fire', 'thunder'], atk: 27, hp: 14, d: '落地之前會先響一聲。' },
  fire_poison: { n: '蝕焰彎刀', tier: 1, par: ['fire', 'poison'], atk: 25, hp: 13, d: '火焰是綠色的，聞起來像燒焦的薄荷。' },
  fire_light: { n: '曦陽長槍', tier: 1, par: ['fire', 'light'], atk: 23, hp: 20, d: '總是朝著日出的方向長。' },
  fire_earth: { n: '熔岩巨劍', tier: 1, par: ['fire', 'earth'], atk: 22, hp: 32, d: '裂縫裡還在流動。' },
  ice_thunder: { n: '霜雷飛錨', tier: 1, par: ['ice', 'thunder'], atk: 25, hp: 15, d: '明明是錨，卻老是想飛走。' },
  ice_poison: { n: '寒毒吹箭', tier: 1, par: ['ice', 'poison'], atk: 24, hp: 12, d: '風一吹會自己吹口哨。' },
  ice_light: { n: '月霜豎琴', tier: 1, par: ['ice', 'light'], atk: 21, hp: 24, d: '半夜偶爾會自己彈起來。' },
  ice_earth: { n: '冰晶塔弩', tier: 1, par: ['ice', 'earth'], atk: 19, hp: 36, d: '像一座迷你的雪山。' },
  thunder_poison: { n: '毒電連枷', tier: 1, par: ['thunder', 'poison'], atk: 27, hp: 12, d: '甩起來會滋滋作響。' },
  thunder_light: { n: '天雷權杖', tier: 1, par: ['thunder', 'light'], atk: 23, hp: 21, d: '下雨天會特別有精神。' },
  thunder_earth: { n: '震地拳套', tier: 1, par: ['thunder', 'earth'], atk: 21, hp: 34, d: '收成時要小心，它會握手。' },
  poison_light: { n: '幽光鐮刀', tier: 1, par: ['poison', 'light'], atk: 24, hp: 18, d: '收割裝備用的裝備。' },
  poison_earth: { n: '刺藤圓盾', tier: 1, par: ['poison', 'earth'], atk: 16, hp: 40, d: '不喜歡被摸，但喜歡被澆水。' },
  light_earth: { n: '聖輝壁壘', tier: 1, par: ['light', 'earth'], atk: 14, hp: 46, d: '站在它後面會覺得很安心。' },

  aurora: { n: '極光星弓', tier: 2, par: ['fire_ice', 'thunder_light'], atk: 50, hp: 38, d: '拉弓時，整座地城都看得到天空。' },
  dragon: { n: '龍鱗樹劍', tier: 2, par: ['fire_earth', 'poison_earth'], atk: 45, hp: 70, d: '年輪裡睡著一條龍。' },
  eclipse: { n: '永夜月鐮', tier: 2, par: ['ice_light', 'poison_light'], atk: 52, hp: 34, d: '它一長成，月亮就少了一塊。' },
};
for (const k in SPEC) {
  const s = SPEC[k]; s.k = k;
  if (!s.el) s.el = [...new Set(s.par.flatMap(p => SPEC[p].el))];
}
const SPKEYS = Object.keys(SPEC);
const NATIVES = SPKEYS.filter(k => SPEC[k].tier === 0);
const TIER = [
  { n: '普通', c: '#c9c3dc' }, { n: '稀有', c: '#7fd0ff' }, { n: '傳說', c: '#ffc857' },
];
function recipeOf(a, b) { // 兩個親代的配方品種，沒有就回傳 null
  return SPKEYS.find(k => SPEC[k].par && ((SPEC[k].par[0] === a && SPEC[k].par[1] === b) || (SPEC[k].par[0] === b && SPEC[k].par[1] === a))) || null;
}

// per: 每級效果。farm: 在田裡生效的詞綴
const AFF = {
  sharp: { n: '鋒利', per: 0.06, d: '攻擊' }, sturdy: { n: '厚實', per: 0.08, d: '生命' },
  swift: { n: '迅捷', per: 0.05, d: '攻速' }, crit: { n: '爆擊', per: 0.04, d: '爆擊率' },
  echo: { n: '連擊', per: 0.04, d: '連擊率' }, leech: { n: '吸血', per: 0.02, d: '傷害回血' },
  thorn: { n: '荊棘', per: 0.12, d: '反彈傷害' }, luck: { n: '幸運', per: 0.08, d: '種子掉落' },
  early: { n: '早熟', per: 0.08, d: '生長速度', farm: 1 }, fertile: { n: '多產', per: 0.08, d: '多收種子', farm: 1 },
  bond: { n: '親和', per: 0.1, d: '雜交速度', farm: 1 }, wild: { n: '善變', per: 0.03, d: '突變率', farm: 1 },
};
const AFKEYS = Object.keys(AFF);
const LINES = ['星火', '夜露', '苔光', '霧根', '月牙', '銅鈴', '螢尾', '石心', '雨燕', '深井', '晨霜', '燈芯', '琥珀', '薄荷', '黑土', '流螢'];

const FOES = {
  slime: { n: '苔蘚史萊姆', hp: 1, atk: 1, iv: 1.4 },
  bat: { n: '提燈蝙蝠', hp: 0.75, atk: 0.65, iv: 0.85 },
  bone: { n: '骷髏園丁', hp: 1, atk: 1.1, iv: 1.5, guard: 1 },     // 擋掉第一下
  wisp: { n: '迷路鬼火', hp: 0.85, atk: 0.9, iv: 1.2, dodge: 0.2 },  // 會閃避
  golem: { n: '石磚魔像', hp: 1.5, atk: 1.6, iv: 2.2 },
  shroom: { n: '暴躁蘑菇', hp: 1.1, atk: 0.7, iv: 1.5, venom: 0.012 }, // 持續中毒
  radish: { n: '蘿蔔大王', boss: 1, iv: 1.4 },
  spider: { n: '骨頭蜘蛛', boss: 1, iv: 1.1 },
  turtle: { n: '熔岩陸龜', boss: 1, iv: 1.9 },
  eye: { n: '雷雲獨眼', boss: 1, iv: 1.3 },
  flower: { n: '貪吃霸王花', boss: 1, iv: 1.5 },
  heart: { n: '地城之心', boss: 1, iv: 1.4 },
};
const ZONES = [
  { n: '苔蘚地窖', foes: ['slime', 'bat'], boss: 'radish', weak: ['fire', 'light'], res: ['earth'], c: ['#1d3a3a', '#122326'] },
  { n: '白骨迴廊', foes: ['bone', 'wisp'], boss: 'spider', weak: ['thunder', 'light'], res: ['poison'], c: ['#353050', '#1b182e'] },
  { n: '熔爐深井', foes: ['golem', 'slime'], boss: 'turtle', weak: ['ice', 'earth'], res: ['fire'], c: ['#4a2430', '#24121c'] },
  { n: '雷雲石窟', foes: ['wisp', 'golem'], boss: 'eye', weak: ['earth', 'poison'], res: ['thunder'], c: ['#28356a', '#141b38'] },
  { n: '腐花溫室', foes: ['shroom', 'bat'], boss: 'flower', weak: ['fire', 'ice'], res: ['poison'], c: ['#26432c', '#132318'] },
  { n: '永夜王座', foes: ['bone', 'shroom', 'golem'], boss: 'heart', weak: ['light', 'ice'], res: ['earth'], c: ['#40204f', '#1c0f28'] },
];
