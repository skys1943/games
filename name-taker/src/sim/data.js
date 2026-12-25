// 〈奪名者〉規則資料。純資料，不碰畫面。
export const STEP = 1 / 60

export const SKILLS = {
  bolt: { id: 'bolt', name: '鏈雷', key: '左鍵', desc: '瞬發的雷，跳三個敵人。打在盾牌正面會彈回來。', charges: 3, cd: 2.8, gap: 0.28, range: 12, dmg: 42, jumps: 3, jumpR: 4.5, act: 0.22 },
  dash: { id: 'dash', name: '斬行', key: '右鍵', desc: '朝準心衝過去，穿過敵人、破盾，殺人退冷卻。', cd: 3, len: 6.5, dmg: 30, act: 0.2, refund: 0.5, refundMax: 1, w: 1.15, backDmg: 16 },
  rain: { id: 'rain', name: '火雨', key: 'Q', desc: '指定地點落火四秒，盾牌擋不住。', cd: 5.8, r: 3, dur: 4, delay: 0.5, dmg: 7, tick: 0.4, range: 12, act: 0.32 },
  raise: { id: 'raise', name: '起屍', key: 'E', desc: '地裡爬出亡僕替你挨打，旁邊屍體越多爬出越多。', cd: 8.5, life: 10, taunt: 6, range: 10, act: 0.36, n: 2, max: 4, hp: 32, dmg: 8 },
  name: { id: 'name', name: '奪來的名', key: 'R', desc: '王的招。撕下他的名字才有。', cd: 16, act: 0.7 },
  toll: { id: 'toll', name: '喪鐘', key: 'R', desc: '巨鐘砸下，連響三圈，震碎所有盾。', cd: 16, act: 0.7, delay: 0.35, gap: 0.35, r: [2.5, 4.5, 6.5], dmg: 40 },
}

// skill＝改哪一招
export const RELICS = {
  fork: { id: 'fork', skill: 'bolt', name: '岔舌戒', slot: '戒指', desc: '鏈雷每打中一個，就分岔成兩道。' },
  cloak: { id: 'cloak', skill: 'rain', name: '隨行火袍', slot: '披風', desc: '火雨跟著你走，燒得更久。' },
  boots: { id: 'boots', skill: 'dash', name: '焦痕長靴', slot: '靴子', desc: '斬行沿路留下四秒火牆。' },
  rod: { id: 'rod', skill: 'bolt', name: '引雷釘', slot: '護符', desc: '鏈雷能打自己的亡僕，亡僕炸出一圈雷，不會受傷。' },
  hilt: { id: 'hilt', skill: 'dash', name: '回身斬柄', slot: '手套', desc: '斬行後 1.2 秒內再按一次，斬回起點。' },
  mask: { id: 'mask', skill: 'raise', name: '殉葬面具', slot: '頭盔', desc: '亡僕倒下或時間到，就爆炸。' },
  orb: { id: 'orb', skill: 'bolt', name: '遊魂珠', slot: '項鍊', desc: '鏈雷最後一個目標身上留下雷球，持續電附近的敵人。' },
  beam: { id: 'beam', skill: 'bolt', name: '吞雷管', slot: '手甲', desc: '三格全滿時按住鏈雷蓄力，放開射出貫穿整排的雷柱。' },
  echo: { id: 'echo', skill: 'dash', name: '遲來的影', slot: '肩甲', desc: '斬行後 0.8 秒，影子照原路再斬一次。' },
  hook: { id: 'hook', skill: 'dash', name: '拖屍鉤', slot: '腰帶', desc: '斬過的小怪被拖到終點，堆成一團。' },
  wave: { id: 'wave', skill: 'rain', name: '傾火壺', slot: '腰瓶', desc: '火雨變成往準心推進的火浪，推著小怪走。' },
  crown: { id: 'crown', skill: 'rain', name: '灰燼冠', slot: '頭冠', desc: '火雨結束時，把附近敵人吸到中心再爆開。' },
  giant: { id: 'giant', skill: 'raise', name: '縫屍線', slot: '針', desc: '亡僕縫成一具會砸地的巨屍，屍體越多越大。' },
  leash: { id: 'leash', skill: 'raise', name: '牽魂索', slot: '鎖鏈', desc: '再按一次起屍，亡僕全撲向準心，撞飛敵人。' },
  frost: { id: 'frost', skill: 'roll', name: '霜骨踝', slot: '腳環', desc: '翻滾沿路結霜，踩到會凍住，凍住時挨打更痛。' },
  decoy: { id: 'decoy', skill: 'roll', name: '蛻下的皮', slot: '內襯', desc: '翻滾原地留下假人兩秒，敵人改打它。每五秒一具。' },
}

const C = (id, name, desc) => ({ id, name, desc, parts: id.split('+') })
export const COMBOS = {
  'boots+fork': C('boots+fork', '雷火牆', '鏈雷碰到火牆，整道牆放電。'),
  'boots+hilt': C('boots+hilt', '焚圈', '斬回時，兩道火牆之間整片燒起來。'),
  'cloak+boots': C('cloak+boots', '拖天火', '火雨期間斬行，終點砸下一顆大火球。'),
  'fork+rod': C('fork+rod', '雷網', '亡僕之間連著電弧，穿過的敵人被電。'),
  'cloak+mask': C('cloak+mask', '火葬', '亡僕爆炸的地方留下小火雨。'),
  'hilt+rod': C('hilt+rod', '換位', '斬行穿過亡僕，亡僕跟著斬一次。'),
  'mask+rod': C('mask+rod', '連環殉', '鏈雷打中亡僕就引爆，並馬上補一具。'),
  'cloak+rod': C('cloak+rod', '雷雨', '火雨裡每半秒落一道雷。'),
  'beam+fork': C('beam+fork', '雷樹', '雷柱打中的每個人，各再分出兩道雷。'),
  'orb+rod': C('orb+rod', '牽雷', '雷球黏在亡僕身上，跟著他走。'),
  'boots+echo': C('boots+echo', '雙焰', '影子斬過時，兩側也燒起火牆。'),
  'crown+hook': C('crown+hook', '聚殮', '斬行時，火雨移到斬行的終點。'),
  'frost+hook': C('frost+hook', '冰串', '被拖到終點的敵人全部凍住。'),
  'orb+wave': C('orb+wave', '雷鋒', '火浪推過時，沿路放電。'),
  'crown+mask': C('crown+mask', '葬火', '亡僕爆炸前，先把附近敵人吸過去。'),
  'giant+rod': C('giant+rod', '雷屍', '鏈雷打中巨屍，他立刻砸地放一圈雷。'),
  'boots+giant': C('boots+giant', '火蹄', '巨屍砸過的地方留下火圈。'),
  'leash+mask': C('leash+mask', '人肉火藥', '亡僕撲到定點就爆炸。'),
  'fork+frost': C('fork+frost', '霜導', '鏈雷打凍住的敵人，不算跳躍次數。'),
  'decoy+mask': C('decoy+mask', '假屍', '假人消失時爆炸。'),
}
export const comboOf = (a, b) => COMBOS[a + '+' + b] || COMBOS[b + '+' + a] || null

export const KINDS = {
  crawler: { id: 'crawler', name: '爬屍', desc: '血少，成群貼地湧來。', hp: 16, r: 0.45, speed: 5, dmg: 11, windup: 0.45, range: 2, recover: 0.7, turn: 9, power: 1 },
  ghoul: { id: 'ghoul', name: '啃骨鬼', desc: '蹲下之後會撲過來。', hp: 42, r: 0.5, speed: 6, dmg: 20, windup: 0.55, range: 5, recover: 0.9, turn: 8, power: 1 },
  shield: { id: 'shield', name: '盾屍', desc: '正面擋雷也擋亡僕。斬行把盾撞開，趁他重新舉起前換別招打死。', hp: 90, r: 0.65, speed: 2.8, dmg: 26, windup: 0.75, range: 2.3, recover: 1, turn: 2.6, power: 0.5 },
  caster: { id: 'caster', name: '咒祭', desc: '站在遠處放魂彈，或在你腳下畫圈。', hp: 45, r: 0.5, speed: 3.2, dmg: 14, windup: 0.7, range: 10.5, recover: 1.3, turn: 6, power: 0.9 },
  bellking: { id: 'bellking', name: '喪鐘王', desc: '頭是一口青銅鐘。', hp: 5200, r: 1.5, speed: 2.6, dmg: 24, windup: 0.9, range: 5, recover: 0.7, turn: 3, power: 0 },
}

export const MOVES = {
  slam: { id: 'slam', name: '砸鐘', desc: '往你站的地方砸下鐘槌。', windup: 0.95, r: 3.4, dmg: 32 },
  sweep: { id: 'sweep', name: '掃臂', desc: '前方扇形橫掃。', windup: 0.85, r: 5.4, arc: 2.5, dmg: 28 },
  rings: { id: 'rings', name: '三鳴', desc: '三圈音波往外擴，翻滾或斬行穿過。', windup: 0.8, dmg: 17 },
  bells: { id: 'bells', name: '落鐘', desc: '鐘從頭頂落下。', windup: 0.6, r: 1.9, dmg: 24 },
  dome: { id: 'dome', name: '鐘罩', desc: '罩住自己蓄力，斬行打得破。', windup: 4.2, dmg: 45 },
  knock: { id: 'knock', name: '叩墓', desc: '敲地叫出爬屍。', windup: 0.9, dmg: 0 },
}

// 波次、房型、門與掉落在 rooms.js
export const SHIELD_BACK = 2.6 // 盾被撞開後，幾秒重新舉起
export const SHIELD_DASH = 0.3 // 斬行只負責撞開盾：斬行與焚圈打盾屍只有三成傷害，要換別招收掉
export const MAX_ALIVE = 64
export const ELITE_HP = { ghoul: 170, shield: 240, caster: 200 }
export const RULES = { hp: 100, speed: 6, rollDur: 0.28, rollLen: 4, rollN: 2, rollCd: 2, hurtInv: 0.55, relicHeal: [16, 18, 12, 12, 36], melee: 7, ranged: 4, buffer: 0.18, finaleN: 48, finaleCd: 2.5 }
