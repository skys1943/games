// 假資料：第六夜、連斬月（決戰國王×4）、遺物「逆骨＋血契」、昨夜打的是騎。數字用正式版規則算出，彼此對得起來
export const BASE={mine:46,army:{spear:37,horse:4,bow:5},king:88,kingArmy:{spear:18,horse:44,bow:26},odds:[46,316],moon:'國王×4',night:'六',vanguard:[4,7],now:6,last:10,next:'明晚先鋒 55～60',nextBy:['horse','bow'],relics:[['spite','逆骨','打剋你的敵群，收編 ×3'],['pact','血契','戰損超過三成仍打贏，收編 ×7']]};
export const DATA=[
 {t:'spear',name:'槍',n:34,rel:'同兵種，不相剋',relc:'eq',sign:'平',trait:'',mult:7,tier:1,fac:[['血契',7]],lost:16,left:30,gain:238,after:268,army:{spear:262,horse:3,bow:3},king:138,kingArmy:{spear:18,horse:66,bow:54},odds:[268,528]},
 {t:'horse',name:'騎',n:22,rel:'槍剋騎，敵戰力 ÷2',relc:'good',sign:'剋',trait:'雙魂',mult:3,tier:0,fac:[['雙魂',2],['連斬',1.5]],lost:2,left:44,gain:66,after:110,army:{spear:35,horse:70,bow:5},king:150,kingArmy:{spear:52,horse:44,bow:54},odds:[110,596]},
 {t:'bow',name:'弓',n:28,rel:'弓剋槍，敵戰力 ×1.5',relc:'bad',sign:'險',trait:'',mult:21,tier:2,fac:[['逆骨',3],['血契',7]],lost:28,left:18,gain:588,after:606,army:{spear:14,horse:2,bow:590},king:144,kingArmy:{spear:52,horse:66,bow:26},odds:[606,604]}];
