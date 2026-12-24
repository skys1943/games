// PROTOTYPE - NOT FOR PRODUCTION
// Question: 「這一世會變成什麼裝備？」能不能讓人想再轉生一次？
// Date: 2026-12-23
'use strict';
const RAR = [
  { n: '普通', c: '#aab6d6', m: 1, w: 60 }, { n: '精良', c: '#5fd38a', m: 1.35, w: 26 },
  { n: '稀有', c: '#59a8ff', m: 1.8, w: 10 }, { n: '史詩', c: '#c77dff', m: 2.5, w: 3.2 },
  { n: '傳說', c: '#ffcf4d', m: 3.5, w: 0.8 },
];
const PRE = ['河岸', '月紋', '渡魂', '冥鐵', '彼岸'];
const KINDS = { weapon: ['劍', '斧', '矛', '錘'], armor: ['胸甲', '鱗衣'], trinket: ['護符', '魂燈'] };
const TYPE = { weapon: '武器', armor: '護甲', trinket: '飾品' };
const AFF = {
  dmg: { n: '傷害', lo: 8, hi: 20 }, hp: { n: '生命', lo: 10, hi: 25 }, crit: { n: '爆擊率', lo: 3, hi: 7 },
  cd: { n: '爆擊傷害', lo: 15, hi: 40 }, spd: { n: '攻擊速度', lo: 4, hi: 10 },
  gold: { n: '金幣', lo: 10, hi: 30 }, luck: { n: '稀有度', lo: 8, hi: 20 },
};
const SPECIES = {
  human: { n: '人類', rule: '升級便宜三成。打怪練功，武藝越高越強', gear: '劍', abil: '武器傷害 +30%', slots: [1, 1, 1], need: 0 },
  slime: { n: '史萊姆', rule: '沒有裝備欄。吞裝備變強，吞越多越強', gear: '披風', abil: '分解時留下 4% 數值、2% 詞綴，有上限', slots: [0, 0, 0], need: 1 },
  bone: { n: '骷髏', rule: '四隻手、沒護甲、很脆。每次倒下都更硬', gear: '骨手', abil: '多一個武器欄（發揮一半），滿 6 欄改加武器傷害 15%', slots: [4, 0, 1], need: 2 },
  mimic: { n: '寶箱怪', rule: '等人上門，必掉寶。名聲越高，裝備越好', gear: '戒指', abil: '稀有度 +40%', slots: [1, 1, 2], need: 3 },
};
const SP = Object.keys(SPECIES);
const STANCE = {
  rage: { n: '猛攻', d: ['傷害 +30%', '生命 −20%'], trait: '狂', c: '#ff7b6b', td: '爆擊率 +8%、爆擊傷害 +40%' },
  guard: { n: '穩守', d: ['生命 +50%、頭目較不痛', '傷害 −20%'], trait: '守', c: '#7fb4ff', td: '生命 +30%、每秒回血 +1.5%' },
  greed: { n: '貪寶', d: ['掉寶、金幣、稀有度多', '傷害 −20%、生命 −25%'], trait: '貪', c: '#ffcf4d', td: '金幣 +50%、掉寶 +20%' },
};
const ST = Object.keys(STANCE);
const SOULNAME = {
  human: { rage: '狂血劍', guard: '守誓劍', greed: '黃金劍' }, slime: { rage: '蝕心披風', guard: '凝膠披風', greed: '吞金披風' },
  bone: { rage: '裂骨手', guard: '抱骨手', greed: '摸金手' }, mimic: { rage: '獠牙戒', guard: '箱甲戒', greed: '貪吃戒' },
};
const ENEMY = {
  hound: { n: '骨犬', a: '盜賊', hp: 0.8, atk: 0.6, iv: 0.7, note: '快速連咬' },
  archer: { n: '冥河弓手', a: '遊俠', hp: 0.7, atk: 0.9, iv: 1.5, note: '從後排放箭' },
  golem: { n: '石像守衛', a: '鐵騎士', hp: 1.5, atk: 2.2, iv: 2.4, note: '有護甲，蓄力重擊' },
  wraith: { n: '怨靈', a: '巫師', hp: 1, atk: 0.8, iv: 1.2, note: '會閃避，讓你變慢' },
};
const BOSS = {
  ferry: { n: '擺渡人', trait: 'none', iv: 1.2, atk: 1, note: '只渡有前世的人' },
  cerb: { n: '三頭犬', trait: 'triple', iv: 0.45, atk: 0.5, note: '攻擊極快：血少的撐不住' },
  king: { n: '石棺王', trait: 'armor', iv: 1.8, atk: 1.4, note: '厚護甲：小傷害幾乎打不動' },
  banshee: { n: '鏡中女妖', trait: 'dodge', iv: 1.1, atk: 1, note: '四成閃避：只有爆擊必中' },
  spider: { n: '織命蛛', trait: 'regen', iv: 1, atk: 0.9, note: '持續回血：傷害要夠快' },
  wheel: { n: '輪迴之主', trait: 'cycle', iv: 1, atk: 1, note: '每掉兩成血就換一種能力' },
};
const TRAITN = { none: '蓄勢', triple: '急攻', armor: '護甲', dodge: '閃避', regen: '回血' };
const CYCLE = ['none', 'triple', 'armor', 'dodge', 'regen'];
