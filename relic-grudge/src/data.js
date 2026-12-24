// 所有數值集中在這裡，調手感改這個檔。
export const SLOTS = [['weapon', '武器'], ['off', '副手'], ['head', '頭盔'], ['chest', '胸甲'], ['hands', '手套'], ['feet', '鞋子'], ['ring', '戒指'], ['neck', '護符']];
export const SLOT_NAME = Object.fromEntries(SLOTS);
export const RARITY = [{ name: '普通', col: '#d8d4c8' }, { name: '魔法', col: '#7fa8ff' }, { name: '稀有', col: '#ffd75e' }, { name: '傳奇', col: '#ff8a3c' }];
export const BAG = 40;

export const PLAYER = {
  r: 0.45, speed: 5.6, life: 110, mana: 60, regen: 1.2, mregen: 3.5, crit: 0.05, critMult: 1.6, fist: [5, 8],
  atk: { time: 0.46, hit: 0.18, range: 2.5, arc: 1.15, mult: 1, mana: 4 },
  dodge: { time: 0.35, safe: 0.25, cd: 2, speed: 14 },
  potion: { max: 3, heal: 0.45, kills: [10, 20] },
};
export const SKILLS = {
  fireball: { name: '火球', cost: 9, time: 0.42, fire: 0.2, mult: 1.5, splash: 2.1, splashMult: 0.6, speed: 15, range: 15, desc: '射出火球，命中後爆炸，波及周圍的敵人。' },
  whirl: { name: '旋風斬', cost: 3.1, tick: 0.2, mult: 0.48, r: 2.7, move: 0.85, desc: '按住持續旋轉，可以邊移動邊砍周圍的敵人。' },
};
// swing 近身扇形、slam 原地圓形、leap 跳到預警圈
export const MOBS = {
  soldier: { name: '骷髏兵', hp: 36, dmg: 15, speed: 3.1, r: 0.45, stun: 0.22, attacks: [
    { kind: 'swing', name: '劈砍', range: 1.9, wind: 0.5, mult: 1, rest: 0.75, w: 3 },
    { kind: 'slam', name: '重劈', range: 2.2, wind: 0.85, mult: 2, r: 2.3, rest: 1.1, w: 1 }] },
  ghoul: { name: '食屍鬼', hp: 24, dmg: 11, speed: 5, r: 0.4, stun: 0.3, attacks: [
    { kind: 'swing', name: '爪擊', range: 1.6, wind: 0.36, mult: 1, rest: 0.6, w: 3 },
    { kind: 'leap', name: '撲擊', range: 7, min: 3, wind: 0.7, mult: 1.7, r: 1.7, rest: 1, w: 2 }] },
  keeper: { name: '掘墓隊長', hp: 720, dmg: 22, speed: 2.9, r: 0.8, stun: 0, size: 1.65, attacks: [
    { kind: 'swing', name: '橫掃', range: 2.9, wind: 0.6, mult: 1, rest: 0.7, w: 3 },
    { kind: 'slam', name: '震地', range: 4, wind: 1, mult: 1.9, r: 4.4, rest: 1.2, w: 2 },
    { kind: 'leap', name: '墜擊', range: 11, min: 4, wind: 1, mult: 1.7, r: 3, rest: 1.2, w: 3 }] },
};
export const ELITE = { hp: 4.2, dmg: 1.35, size: 1.28, names: ['碎顎', '無眠者', '老哈根', '啃碑人', '灰指', '斷鐘', '守夜的瑪莎', '第三個兒子'] };
export const GROW = { hp: 1.27, dmg: 1.19, gear: 1.17 };

// 詞綴：v 是五階的 [最小, 最大]；pct 以百分比顯示
const A = (key, name, slots, v, pct = false) => ({ key, name, slots: slots.split(' '), v, pct });
const T = (a, k = 1.55, w = 0.35) => Array.from({ length: 5 }, (_, i) => { const lo = a * k ** i; return [lo, lo * (1 + w)]; });
export const AFFIXES = [
  A('phys', '物理傷害', 'weapon ring neck hands', T(2.2)),
  A('fire', '火焰傷害', 'weapon ring neck', T(2.6)),
  A('dmg', '全傷害', 'weapon off neck', T(0.08, 1.35), true),
  A('aspd', '攻擊速度', 'weapon hands ring', T(0.06, 1.25), true),
  A('cspd', '施法速度', 'off ring neck', T(0.07, 1.25), true),
  A('crit', '暴擊率', 'weapon hands neck', T(0.03, 1.3), true),
  A('critMult', '暴擊傷害', 'weapon ring neck', T(0.15, 1.35), true),
  A('area', '技能範圍', 'off head', T(0.07, 1.3), true),
  A('proj', '投射物傷害', 'off hands', T(0.1, 1.35), true),
  A('life', '生命', 'off head chest hands feet ring neck', T(12, 1.5)),
  A('lifePct', '最大生命', 'chest neck', T(0.05, 1.3), true),
  A('armor', '護甲', 'off head chest hands feet', T(9, 1.55)),
  A('loh', '擊中回血', 'weapon ring hands', T(0.8, 1.45)),
  A('regen', '每秒回血', 'chest head neck', T(1.1, 1.5)),
  A('mana', '魔力', 'off head ring neck', T(9, 1.35)),
  A('mregen', '每秒回魔', 'off head ring', T(0.8, 1.4)),
  A('move', '移動速度', 'feet', T(0.06, 1.25), true),
  A('dodgeCd', '翻滾冷卻縮短', 'feet', T(0.08, 1.25), true),
  A('rarity', '稀有裝備機率', 'head ring neck', T(0.1, 1.4), true),
];
export const AFFIX = Object.fromEntries(AFFIXES.map(a => [a.key, a]));
// 各部位的底材：名稱與固定能力
export const BASES = {
  weapon: [['鏽劍', 7, 11], ['處刑劍', 8, 13], ['祭司短劍', 9, 11]],
  off: [['裂木盾', { armor: 14 }], ['禱文書', { mana: 12 }]],
  head: [['破皮帽', { armor: 7, life: 6 }], ['鐵面', { armor: 13 }]],
  chest: [['壽衣', { armor: 10, life: 14 }], ['鎖甲', { armor: 24 }]],
  hands: [['裹屍布手套', { armor: 6 }], ['釘刺護手', { armor: 4, phys: 1 }]],
  feet: [['送葬靴', { armor: 5, move: 0.04 }], ['鐵履', { armor: 11 }]],
  ring: [['骨戒', { life: 8 }], ['銅戒', { mana: 8 }]],
  neck: [['齒鍊', { regen: 0.8 }], ['蠟封護符', { mregen: 0.6 }]],
};
const PRE = ['哀嚎', '灰燼', '墳土', '黑霜', '無名', '血誓', '枯骨', '夜禱'], SUF = ['之約', '之牙', '遺願', '低語', '殘響', '之手', '懺悔', '守望'];
export const RARE_NAME = r => PRE[r() * PRE.length | 0] + SUF[r() * SUF.length | 0];
