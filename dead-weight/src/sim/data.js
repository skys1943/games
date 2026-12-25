// 所有名稱、說明與可調數值。數值集中在這裡，方便平衡。

export const KINDS = {
  bone: { id: 'bone', name: '骨兵', hp: 34, weight: 1, r: 0.42, speed: 3.0, wear: 13, move: '快掃', hold: '掄一整圈，全部掃開', desc: '掛在尾端：掃得特別快。' },
  spear: { id: 'spear', name: '槍兵', hp: 40, weight: 1, r: 0.42, speed: 3.1, wear: 11, move: '掃更遠，砸地變長刺', hold: '人跟著長刺衝出去', desc: '掛在尾端：掃得更遠，砸地變成貫穿整排的長刺，能破盾。' },
  shield: { id: 'shield', name: '盾兵', hp: 60, weight: 1.6, r: 0.5, speed: 2.1, wear: 18, move: '掃到就拍飛', hold: '舉盾全擋，放開震飛', desc: '掛在尾端：把人拍飛去撞牆，也能把箭和飛斧打回去；還會從背後替你擋一次。' },
  archer: { id: 'archer', name: '弓手', hp: 26, weight: 0.8, r: 0.4, speed: 2.9, wear: 9, move: '掃出一排箭', hold: '瞄準處落下箭雨', desc: '掛在尾端：掃的時候往外灑箭。擲出去時，箭袋會射向遠處的敵人。' },
  bloat: { id: 'bloat', name: '脹屍', hp: 90, weight: 2.4, r: 0.7, speed: 1.5, wear: 20, move: '慢掃，砸地成毒池', hold: '把人吸過來再砸飛', desc: '掛在尾端：掃得慢但很痛，砸地震出毒池。擲出去是一大片毒雲。' },
  fire: { id: 'fire', name: '火祭', hp: 30, weight: 0.8, r: 0.4, speed: 2.7, wear: 6, move: '掃過點燃，砸地爆炸', hold: '邊走邊燒，放開成火環', desc: '掛在尾端：掃到誰，誰就著火；砸地會爆炸。很脆。' },
  butcher: { id: 'butcher', name: '砍鏈人', hp: 44000, weight: 5, r: 1.15, speed: 2.5, wear: 999, move: '三百度橫掃，全場震', hold: '全場震，血少的處決', desc: '他砍過很多條鏈子。現在輪到他被拖著走。' },
}

export const RELICS = {
  guillotine: { id: 'guillotine', name: '斷頭閘', kind: 'bone', holder: '監斬官 烏剌', desc: '砸地的尾端範圍加倍，並處決血量兩成以下的敵人。' },
  emberspear: { id: 'emberspear', name: '燃燼長槍', kind: 'spear', holder: '守灰人 葛燼', desc: '掃過的弧線留下 2 秒火牆。' },
  soulsickle: { id: 'soulsickle', name: '回魂鐮', kind: 'bone', holder: '收魂的 莫歸', desc: '擲出去會飛回來，重新接上鏈。' },
}

export const GEAR = {
  barbs: { id: 'barbs', slot: 'chain', name: '倒刺鏈', desc: '掃過的活人可能被鉤住 1.2 秒，跟著一起甩。' },
  redhot: { id: 'redhot', slot: 'chain', name: '燒紅鏈', desc: '鏈身也會傷人，並點燃碰到的敵人。' },
  long: { id: 'long', slot: 'chain', name: '長鏈', desc: '上限多 2 具，但掃得比較慢。' },
  freshhook: { id: 'freshhook', slot: 'hook', name: '收屍鉤', desc: '剛鉤上的屍體「新鮮」3 秒，傷害變成 2 倍。' },
  rebound: { id: 'rebound', slot: 'hook', name: '回手鉤', desc: '滿扯打中 3 人以上，扯立刻可以再用。' },
  greedy: { id: 'greedy', slot: 'hook', name: '貪鉤', desc: '鏈子滿了也照鉤，把最前面那具擠碎爆炸。' },
  coffin: { id: 'coffin', slot: 'shackle', name: '空棺', desc: '只能掛 1 具，但傷害 4 倍，永遠砸不碎。' },
  twin: { id: 'twin', slot: 'shackle', name: '雙頭枷', desc: '砸地時，前後各砸一次。' },
  light: { id: 'light', slot: 'shackle', name: '輕骨枷', desc: '屍體重量減半、碎得更快，碎裂範圍加倍。' },
}

export const ARENA = { hw: 17, hh: 12 }

export const PLAYER = {
  r: 0.4, hp: 100, speed: 5.4, accel: 75, baseCap: 4,
  slowPerWeight: 0.04, slowMax: 0.25,
  buffer: 0.15, comboWindow: 0.55,
  sweepArc: (170 * Math.PI) / 180,
  yankDist: 4.4, yankTime: 0.2, yankInv: 0.25, yankCd: 0.85, yankChain: 0.34, fullTaut: 0.6,
  hurlTime: 0.3, hurlRange: 7.5, hurlMax: 10.5, hurlFlight: 0.42,
  hurtInv: 0.55, waveHeal: 22,
}

export const CHAIN = { base: 1.7, per: 1.05, baseSegs: 5, perSegs: 3, handY: 1.0, groundY: 0.12, bodyR: 0.55 }

export const DAMAGE = {
  sweep: 13, slam: 27, yank: 17, yankMul: 2, inner: 1, crumble: 16, crumbleR: 1.5, crush: 7,
  slamHalfWidth: 1.0, hookRange: 6.5, looseTime: 12, burn: 7, poison: 6, stuckMul: 2,
}

/** 尾端那個人決定你的招。掃：時間／傷害／弧度／擊退倍率；砸地：形狀 */
export const TAIL = {
  bone: { windup: 0.7, time: 0.76 },
  spear: { tip: 1.4, thrust: 1.6, slamW: 0.6, slamMul: 1.25 },
  shield: { knock: 3, noBounce: true },
  archer: { arrows: 6 },
  bloat: { windup: 1.35, time: 1.4, dmg: 1.8, slamR: 3, slamMul: 1.3, slamPool: true },
  fire: { ignite: true, slamR: 2.6, slamMul: 1.4, slamWear: 2 },
  butcher: { arc: (300 * Math.PI) / 180, quake: 0.4 },
}
export const WALL = { dmg: 30, speed: 7 }

/** 越後面的死人越能打：在第幾處掛上的，傷害就乘多少。逼你換掉舊的 */
export const GRADE = [1, 1.25, 1.7, 2.4]

/** 一局內的成長：連續不落空、殺人數、鏈重，三者相乘 */
export const GROWTH = { perStreak: 0.11, streakMax: 30, streakAct: 10, hold: 3.5, perKill: 0.006, perKillAct: 0.0015, perWeight: 0.2 }

/** 順勢：收招窗內重新按下。mul 依層數；spoil＝按太早時，收招多拖的時間 */
export const FLOW = { mul: [1, 1.35, 1.7, 2.2], early: 0.13, len: 0.18, yankAt: 0.2, yankLen: 0.2, speed: 0.8, gap: 0.5, spoil: 0.12 }

/** 掄圓：按住 hold 秒後開始轉，full 秒蓄滿，剛滿的 perfect 秒內放開算順勢 */
export const WHIRL = { hold: 0.3, full: 0.8, perfect: 0.2, move: 0.55, dur: 1.3 }

/** 按住放開的絕招。mul＝沒蓄與蓄滿的倍率，source＝算哪一類傷害（吃哪種詞綴），wear＝每打到一人耗多少尾端耐久（最多算 3 人） */
export const SPECIAL = {
  wear: 2.5,
  bone: { source: 'sweep', mul: [1.2, 1.8], knock: 1.6 },
  spear: { source: 'slam', mul: [1, 1.6], base: 30, dash: [3.7, 6.5], time: 0.26, stretch: 1.25, w: 0.75 },
  shield: { source: 'sweep', mul: [1, 1.6], base: 21, r: [4, 6], arc: (140 * Math.PI) / 180, push: 24, blockMul: 0.03, blockMax: 1.5 },
  archer: { source: 'sweep', mul: [1, 1.6], base: 6, r: 2.6, time: 1.2 },
  bloat: { source: 'slam', mul: [1, 1.6], base: 25, windup: 0.42, r: [3, 4], pull: 9 },
  fire: { source: 'sweep', mul: [1, 1.6], base: 21, r: [3.4, 5], ringSpeed: 20, aura: 2.6, auraDmg: 4, auraEvery: 0.25, auraMax: 2.5, auraWear: 0.35 },
  butcher: { source: 'slam', mul: [0.8, 1.3], base: 22, execute: 0.25 },
}

export const MAX_ATTACKERS = 3
