// 〈奪名者〉規則資料。純資料，不碰畫面。
export const STEP = 1 / 60

export const SKILLS = {
  bolt: { id: 'bolt', name: '鏈雷', key: '左鍵', desc: '跳三個敵人，沿路打散魂彈。打在盾牌正面會彈回來。', charges: 3, cd: 2.1, gap: 0.28, range: 12, dmg: 42, jumps: 3, jumpR: 4.5, act: 0.22 },
  dash: { id: 'dash', name: '斬行', key: '右鍵', desc: '朝準心衝過去，穿過敵人、破盾，殺人退冷卻。', cd: 3, len: 6.5, dmg: 30, act: 0.2, refund: 0.5, refundMax: 1, w: 1.15, backDmg: 16 },
  rain: { id: 'rain', name: '火雨', key: 'Q', desc: '落火四秒，盾牌擋不住；燒掉魂彈、捲軸和墨水。', cd: 4.2, r: 3, dur: 4, delay: 0.5, dmg: 7, tick: 0.4, range: 12, act: 0.32 },
  raise: { id: 'raise', name: '起屍', key: 'E', desc: '地裡爬出亡僕替你挨打，旁邊屍體越多爬出越多。', cd: 8, life: 10, taunt: 6, range: 10, act: 0.36, n: 2, max: 4, hp: 32, dmg: 8 },
  name: { id: 'name', name: '奪來的名', key: 'R', desc: '王的招。撕下他的名字才有。', cd: 16, act: 0.7 },
  toll: { id: 'toll', name: '喪鐘', key: 'R', desc: '巨鐘砸下，連響三圈，震碎所有盾。', cd: 13, act: 0.7, delay: 0.35, gap: 0.35, r: [2.5, 4.5, 6.5], dmg: 40 },
  name2: { id: 'name2', name: '第二個名', key: 'F', desc: '從另一位王身上撕下來的招。', cd: 16, act: 0.3 },
  edict: { id: 'edict', name: '落款', key: 'F', desc: '走過的路留下字，再按一次從頭炸到尾，會破盾。', cd: 13, act: 0.3, dur: 5, step: 0.9, max: 28, gap: 0.04, r: 1.9, dmg: 45, each: 4 },
  seize: { id: 'seize', name: '奪', key: 'R', desc: '扯下前方敵人的名，變成刀刃繞著你轉，再按一次全部射出。', cd: 12, act: 0.3, r: 7, arc: 1.571, max: 8, min: 3, dmg: 120, orbit: 12, blade: 65, dur: 6, v: 24, fly: 0.75 },
  // 刻碑買來的招，走「名」那兩格。rise＝升起秒數、stand＝站幾秒、fall＝倒下到砸中；r＝碑的半徑、push＝升起震開的半徑
  stele: { id: 'stele', name: '立碑', key: 'R', desc: '立起石碑擋彈擋路，再按一次，碑朝準心倒下砸扁一排。', cd: 13, act: 0.3, range: 9, rise: 0.3, stand: 6, fall: 0.25, r: 0.9, push: 2, riseDmg: 20, len: 7, w: 1.3, dmg: 130, stun: 0.8, rubble: 1.5, slow: 0.7 },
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
  tongue: { id: 'tongue', tomb: 2, skill: 'toll', name: '鐘舌', slot: '墜子', desc: '喪鐘留在原地六秒，任何招打到就再響，最多三次。' },
  pall: { id: 'pall', tomb: 2, skill: 'toll', name: '蒙喪布', slot: '面紗', desc: '敲鐘後罩上鐘罩四秒，擋下一次傷害並震開敵人。' },
  loop: { id: 'loop', tomb: 2, skill: 'edict', name: '圈赦筆', slot: '指套', desc: '字路繞回起點就封口，圈裡一起炸，傷害加倍。' },
  margin: { id: 'margin', tomb: 2, skill: 'edict', name: '眉批', slot: '書籤', desc: '落款的字被敵人踩到就自己炸，不用等。' },
  nail: { id: 'nail', tomb: 2, skill: 'bolt', name: '穿喉釘', slot: '釘囊', desc: '鏈雷釘住第一個目標，下一發必經過他，釘子炸開。' },
  moon: { id: 'moon', tomb: 2, skill: 'dash', name: '缺月刃', slot: '佩刀', desc: '斬行終點往前甩出一道寬刀氣。' },
  coal: { id: 'coal', tomb: 2, skill: 'rain', name: '火種袋', slot: '腰袋', desc: '燒死的敵人掉火種，踩到就在腳下起火雨。' },
  bind: { id: 'bind', tomb: 2, skill: 'raise', name: '同命線', slot: '手繩', desc: '亡僕綁住最近的敵人，他受的傷，敵人受三倍。' },
  // 第三批：lock＝在刻碑裡刻開才會掉（src/meta.js 的 LOTS）
  ward: { id: 'ward', lock: true, skill: 'bolt', name: '歸雷環', slot: '臂環', desc: '鏈雷打中五次就穿上雷甲，擋一次傷害並放一圈雷。' },
  shell: { id: 'shell', lock: true, skill: 'rain', name: '灰燼殼', slot: '胸甲', desc: '站在自己的火雨裡挨打不受傷，那團火立刻炸開。' },
  sigil: { id: 'sigil', lock: true, skill: 'dash', name: '刻名刀', slot: '刀鐔', desc: '斬過的敵人刻上名，下一次雷或火打到就引爆。' },
  hunger: { id: 'hunger', lock: true, skill: 'rain', name: '餓火', slot: '灰盒', desc: '火雨裡每死一個敵人，火就燒得更大更久。' },
  choir: { id: 'choir', lock: true, skill: 'raise', name: '啞唱班', slot: '響板', desc: '亡僕站在原地，一起朝你的準心放魂彈。' },
  flash: { id: 'flash', lock: true, skill: 'roll', name: '閃骨', slot: '踝骨', desc: '翻滾躲過攻擊，鏈雷與斬行立刻補滿，敵人慢一秒。' },
  maw: { id: 'maw', lock: true, skill: 'seize', name: '掌中口', slot: '手套內裡', desc: '「奪」變成整圈，沒死的敵人全被扯到面前。' },
  return: { id: 'return', lock: true, skill: 'seize', name: '歸刃索', slot: '刀穗', desc: '射出的名刃會折回手上，回程再打一次。' },
  // 第四批（docs/gear4.md）。骨牌座、記恨碑改〈立碑〉，帶著立碑才掉，不用刻
  recoil: { id: 'recoil', lock: true, skill: 'bolt', name: '回燈索', slot: '燈鏈', desc: '鏈雷跳完會竄回你手上，沿路的敵人再挨一次。' },
  seam: { id: 'seam', lock: true, skill: 'dash', name: '縫裂刀', slot: '小刀', desc: '斬行留下裂痕五秒，下一刀跟它交叉，交點就炸開。' },
  coffin: { id: 'coffin', lock: true, skill: 'rain', name: '墜棺', slot: '棺釘', desc: '火雨先砸下一具燒紅的棺，砸暈敵人，火燒得短一點。' },
  vigil: { id: 'vigil', lock: true, skill: 'raise', name: '守靈圈', slot: '紙錢串', desc: '亡僕繞著你轉，擋魂彈、替你挨一半的打，撞到就咬。' },
  ram: { id: 'ram', lock: true, skill: 'roll', name: '撞棺肩', slot: '護肩', desc: '翻滾把小怪撞飛，飛出去的人撞到誰，誰也受傷。' },
  grave: { id: 'grave', lock: true, skill: 'roll', name: '踏骨靴', slot: '鞋釘', desc: '翻滾碾過屍體，屍體噴出一圈骨刺。' },
  domino: { id: 'domino', skill: 'stele', name: '骨牌座', slot: '碑座', desc: '碑倒下後，盡頭再立起一座，可以接著推，最多三座。' },
  ledger: { id: 'ledger', skill: 'stele', name: '記恨碑', slot: '碑帖', desc: '碑記住擋下的魂彈，倒下時朝前面全部還回去。' },
}

/** 流派核心（docs/build.md）：清完第一間三選一，一場一個，不能換。skill＝主力招；cost＝代價；grow＝走進第二、第三座墓時各長一級，數值在 cores.js 的 CORE */
export const CORES = {
  solo: { id: 'solo', skill: 'bolt', name: '獨雷', desc: '按住鏈雷蓄力，越久越重、跳得越多，打中的人身上都會炸開。', cost: '鏈雷只剩一發，蓄力時走得慢。', grow: ['蓄滿時，雷跳完再從天上劈一輪。', '蓄滿一次放出三道雷。'] },
  walk: { id: 'walk', skill: 'rain', name: '走火', desc: '火雨跟著你走，站著不動就越燒越大。', cost: '斬行冷卻多兩秒。', grow: ['燒死的敵人，原地再燒一團火。', '火燒到最大時，往外噴出一圈火。'] },
  lead: { id: 'lead', skill: 'raise', name: '領屍', desc: '亡僕多爬出兩具，往你的準心撲。鏈雷打到亡僕，他就發狂。', cost: '鏈雷打敵人只剩一半傷害。', grow: ['亡僕殺死的敵人，有的會跟著爬起來。', '屍群再多四具，發狂的會炸開。'] },
  chain: { id: 'chain', skill: 'dash', name: '連斬', desc: '斬行能存三刀，連著斬中，一刀比一刀長、比一刀重。', cost: '火雨不會自己好，斬死五個才有一次。', grow: ['疊滿後，每一刀都甩出刀氣。', '每一刀過後，影子再斬一次。'] },
  tumble: { id: 'tumble', skill: 'roll', name: '滾骨', desc: '翻滾撞傷沿路的敵人，留下殘影，一會兒炸開。翻滾多存一次、好得快。', cost: '翻滾躲得掉攻擊的時間少一半。', grow: ['殘影炸得更大，炸兩次。', '翻滾撞死一個，就還你一次翻滾。'] },
  warden: { id: 'warden', skill: 'stele', name: '守碑', desc: '馬上學會立碑，冷卻少一半，碑倒得更遠。', cost: '奪來的名只留得住一個。', grow: ['碑倒下後，盡頭再立起一座。', '一次倒下三座，扇形砸開。'] },
}
/** 菁英的名（docs/torn.md）：撕下來換掉一個基本招的打法，只有這一場。kind＝誰的名、skill＝換掉哪一招、cost＝失去什麼、mute＝帶著時沒作用的裝備 */
export const TORN = {
  volley: { id: 'volley', kind: 'caster', skill: 'rain', name: '唸彈', desc: '一口氣吐出九顆魂彈，邊吐邊跟著準心轉。', cost: '地上不再有火，盾牌正面擋得住。', mute: ['cloak', 'wave', 'shell', 'hunger'] },
  brand: { id: 'brand', kind: 'caster', skill: 'bolt', name: '咒圈', desc: '在準心畫下咒圈，慢半拍炸開，不怕盾牌。', cost: '雷不再跳，跑得快的會躲掉。', mute: ['fork', 'beam'] },
  pounce: { id: 'pounce', kind: 'ghoul', skill: 'dash', name: '撲咬', desc: '跳到準心的位置，落地咬傷一圈，咬死人退冷卻。', cost: '沿路不再斬人，也撞不開盾。', mute: [] },
  hounds: { id: 'hounds', kind: 'ghoul', skill: 'raise', name: '屍犬', desc: '爬出一群屍犬追咬。再按一次，全部往準心撲。', cost: '敵人不理牠們，不會替你挨打。', mute: ['giant', 'bind', 'choir', 'vigil'] },
  bulwark: { id: 'bulwark', kind: 'shield', skill: 'dash', name: '頂盾', desc: '舉盾直衝，把前面的人整排推走，撞上牆就砸扁。', cost: '不再穿過敵人，背後會挨打。', mute: [] },
  phalanx: { id: 'phalanx', kind: 'shield', skill: 'raise', name: '屍盾', desc: '亡僕舉盾站成一排，擋路擋彈。再按一次，整排往前推。', cost: '亡僕不再追著人咬。', mute: ['giant', 'leash', 'vigil'] },
}
/** 身上最多帶幾個菁英的名（王的名另外算）；OWNERS＝菁英的短名，門與撕名畫面用 */
export const TORN_CAP = 2, OWNERS = { ghoul: '莫葛', shield: '赫敦', caster: '奧榭' }
/** 整張撕下：招變得更強（what），但那個菁英跟著你，直到丟掉那個名（GRUDGES）。規格 docs/omen.md */
export const WHOLE = {
  volley: '一口氣吐十六顆，左右兩排。',
  brand: '炸開之後，旁邊再炸兩圈。',
  pounce: '落地之後，再往外掀一大圈。',
  hounds: '一次爬出七隻，撲下去咬得更大口。',
  bulwark: '衝得更遠，砸開一大片。',
  phalanx: '前後站成兩排。',
}
export const GRUDGES = {
  ghoul: { id: 'ghoul', name: '餓', desc: '打的時候血一直掉，殺人才補得回來。' },
  shield: { id: 'shield', name: '不退', desc: '翻滾少一次，也回得比較慢。' },
  caster: { id: 'caster', name: '念', desc: '每隔一陣子，他從牆邊朝你吐三顆魂彈。' },
}
/** 墓相：破過三座墓之後，每座墓帶一條，整座墓連王的房間都算。bad＝壞處、good＝好處。規格 docs/omen.md */
export const OMENS = {
  bones: { id: 'bones', name: '爆骨', bad: '大一點的敵人死後會炸，炸到你會痛。', good: '也炸敵人，一個接一個。' },
  knell: { id: 'knell', name: '喪鐘', bad: '每隔一陣子，你頭上落下一口鐘。', good: '鐘也砸敵人；每間多掛兩口能敲的鐘。' },
  shade: { id: 'shade', name: '照影', bad: '每一批都混著蒙面人，只有倒影打得傷。', good: '你出招，對面的倒影也出招。' },
  dark: { id: 'dark', name: '熄燈', bad: '敵人都走得比較快。', good: '每次掉落多一件可以挑。' },
  coffin: { id: 'coffin', name: '開棺', bad: '每間多兩具石棺，一直爬出人。', good: '打破一具，爬出兩個亡僕幫你，還回一點血。' },
  guard: { id: 'guard', name: '守靈', bad: '每間都有菁英，王的房間也會來一位。', good: '每間都有名可以撕。' },
}
/** 身上最多帶幾件裝備；滿了再撿就要換掉一件，或拿去換血、換殘字 */
export const CAP = 8, SALVAGE = { heal: 12, ink: 15 }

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
  'boots+moon': C('boots+moon', '燒月', '刀氣飛過的地方燒成一道火牆。'),
  'echo+moon': C('echo+moon', '雙月', '影子斬完，也甩出一道刀氣。'),
  'frost+nail': C('frost+nail', '冰釘', '鏈雷釘住的敵人，同時凍住。'),
  'coal+orb': C('coal+orb', '燐火', '火種自己飄向最近的敵人，碰到就燒。'),
  'bind+mask': C('bind+mask', '同葬', '亡僕爆炸時，綁著的敵人原地也炸。'),
  'rod+tongue': C('rod+tongue', '雷鐘', '鏈雷會跳過留著的鐘，鐘響時放一圈雷。'),
  'decoy+margin': C('decoy+margin', '假款', '假人腳下寫著一圈字，踩到就炸。'),
  'boots+loop': C('boots+loop', '火牢', '封口的圈燒四秒。'),
  'cloak+shell': C('cloak+shell', '火甲', '灰燼殼炸開後，原地留下一圈小火雨。'),
  'fork+sigil': C('fork+sigil', '連名', '刻名引爆時，周圍的敵人也被刻上。'),
  'choir+rod': C('choir+rod', '齊誦', '鏈雷打中一個亡僕，全班同時放一輪魂彈。'),
  'flash+ward': C('flash+ward', '迅雷', '翻滾閃過攻擊，立刻穿上雷甲。'),
  'maw+return': C('maw+return', '收割', '折回的名刃每打中一個，就多留一片。'),
  'fork+recoil': C('fork+recoil', '雷歸', '每一道分岔的盡頭，都有雷竄回來。'),
  'ledger+recoil': C('ledger+recoil', '催債', '回程的雷經過碑，碑多記三筆。'),
  'boots+seam': C('boots+seam', '焦十字', '裂痕炸開的地方，留下一團火。'),
  'echo+seam': C('echo+seam', '自縫', '影子斬過的路也會裂開，也能交叉。'),
  'coffin+crown': C('coffin+crown', '重葬', '棺落下之前，先把附近敵人吸過去。'),
  'coffin+mask': C('coffin+mask', '棺裡有人', '棺砸開後，爬出一具亡僕。'),
  'rod+vigil': C('rod+vigil', '雷環', '鏈雷打中一個守靈的亡僕，整圈一起放雷。'),
  'choir+vigil': C('choir+vigil', '繞唱', '守靈的亡僕邊繞邊唱，魂彈往外散開。'),
  'frost+ram': C('frost+ram', '冰撞', '撞飛的人會結冰，撞到誰，誰也結冰。'),
  'hook+ram': C('hook+ram', '串骨', '拖到終點的那堆人，一撞全部飛出去，傷害加倍。'),
  'grave+mask': C('grave+mask', '群葬', '亡僕爆炸時，旁邊的屍體也噴骨刺。'),
  'coal+grave': C('coal+grave', '燐骨', '噴過骨刺的屍體會掉火種。'),
  'boots+domino': C('boots+domino', '燒碑', '碑倒下的那一條，燒成一道火牆。'),
  'domino+ledger': C('domino+ledger', '碑林', '下一座碑接著記上一座的帳，越推射得越多。'),
}
export const comboOf = (a, b) => COMBOS[a + '+' + b] || COMBOS[b + '+' + a] || null

// 預告長度（windup、curse）照一般人調：看到到動手約 0.45 秒，走位與瞄準也慢半拍。改之前先跑 dev/tomb1.mjs，那種機器人要有五到七成見得到喪鐘王、一到兩成打贏
export const KINDS = {
  crawler: { id: 'crawler', name: '爬屍', desc: '血少，成群貼地湧來。', hp: 16, r: 0.45, speed: 5, dmg: 11, windup: 0.65, range: 2, recover: 0.7, turn: 9, power: 1, bite: true },
  ghoul: { id: 'ghoul', name: '啃骨鬼', desc: '蹲下之後會撲過來。', hp: 42, r: 0.5, speed: 6, dmg: 20, windup: 0.8, elite: 0.9, range: 5, recover: 0.9, turn: 8, power: 1 },
  shield: { id: 'shield', name: '盾屍', desc: '正面擋雷也擋亡僕。斬行把盾撞開，趁他重新舉起前換別招打死。', hp: 90, r: 0.65, speed: 2.8, dmg: 26, windup: 1, range: 2.3, recover: 1, turn: 2.6, power: 0.5 },
  caster: { id: 'caster', name: '咒祭', desc: '站在遠處放魂彈，或在你腳下畫圈。', hp: 45, r: 0.5, speed: 3.2, dmg: 14, windup: 1.1, curse: 1.35, orbV: 4.6, range: 10.5, recover: 1.3, turn: 6, power: 0.9 },
  inkling: { id: 'inkling', name: '墨童', desc: '死後留下一灘墨，別的墨童踩到就多一隻。火燒得掉。', hp: 22, r: 0.42, speed: 5.6, dmg: 11, windup: 0.45, range: 2, recover: 0.7, turn: 9, power: 1, bite: true },
  binder: { id: 'binder', name: '裝訂僧', desc: '用線把兩個同伴綁在一起分擔傷害。斬行切得斷線。', hp: 80, r: 0.55, speed: 3, dmg: 12, windup: 0.8, range: 5.5, recover: 1.4, turn: 5, power: 0.8 },
  bellking: { id: 'bellking', name: '喪鐘王', desc: '頭是一口青銅鐘。', hp: 5200, r: 1.5, speed: 2.6, dmg: 24, windup: 0.9, range: 5, recover: 0.7, turn: 3, power: 0 },
  scribe: { id: 'scribe', name: '抄經王', desc: '四隻手各握一支筆，會抄你最常用的招。', hp: 12500, r: 1.4, speed: 2.5, dmg: 22, windup: 0.8, range: 6, recover: 0.6, turn: 3.2, power: 0 },
  // t3：動作在 tomb3.js
  statue: { id: 'statue', name: '無面像', desc: '你看著他，他就是石頭；別過頭，他就衝過來。斬行穿過石頭會打裂。', hp: 110, r: 0.6, speed: 7.5, dmg: 24, windup: 0.6, range: 2.5, recover: 1.1, turn: 12, power: 0.3, t3: true },
  thief: { id: 'thief', name: '拾名鬼', desc: '不打你，偷走你一招就跑。殺了他，所有招立刻能用。', hp: 40, r: 0.45, speed: 7.5, dmg: 0, windup: 0.35, range: 1.9, recover: 0.7, turn: 10, power: 1, t3: true },
  nameless: { id: 'nameless', name: '無名王', desc: '上一個奪名者，會撕走你的名拿來打你。', hp: 10600, r: 0.9, speed: 5.6, dmg: 24, windup: 0.6, range: 4, recover: 0.4, turn: 7, power: 0, scale: 1.7 },
}

export const MOVES = {
  slam: { id: 'slam', name: '砸鐘', desc: '往你站的地方砸下鐘槌。', windup: 1.25, r: 3.4, dmg: 32 },
  sweep: { id: 'sweep', name: '掃臂', desc: '前方扇形橫掃。', windup: 1.15, r: 5.4, arc: 2.5, dmg: 28 },
  rings: { id: 'rings', name: '三鳴', desc: '三圈音波往外擴，翻滾或斬行穿過。', windup: 1.1, dmg: 17 },
  bells: { id: 'bells', name: '落鐘', desc: '鐘從頭頂落下。', windup: 0.95, r: 1.9, dmg: 24 },
  dome: { id: 'dome', name: '鐘罩', desc: '罩住自己蓄力，斬行打得破。', windup: 4.2, dmg: 45 },
  knock: { id: 'knock', name: '叩墓', desc: '敲地叫出爬屍。', windup: 0.9, dmg: 0 },
  // 抄經王（who＝誰的招）
  quill: { id: 'quill', who: 'scribe', name: '四筆', desc: '三道筆鋒往前刺。', windup: 0.8, len: 8, w: 1.4, fan: 0.42, dmg: 22 },
  inscribe: { id: 'inscribe', who: 'scribe', name: '落款', desc: '你走過的路會寫上字，過一會兒炸開。別往回走。', windup: 0.6, dur: 4, step: 1.1, fuse: 1.2, r: 1.1, dmg: 18 },
  copy: { id: 'copy', who: 'scribe', name: '抄錄', desc: '舉筆抄你最常用的招，斬行打得斷。', windup: 1.8, stun: 4, look: 10 },
  mine: { id: 'mine', who: 'scribe', name: '你的招', desc: '用抄來的招打你。', windup: 0.8, dmg: 32 },
  scrolls: { id: 'scrolls', who: 'scribe', name: '捲軸牆', desc: '兩道捲軸往中間夾，從缺口或翻滾、斬行穿過去。', windup: 1.1, v: 4.6, gapW: 3.6, dmg: 20 },
  tide: { id: 'tide', who: 'scribe', name: '墨潮', desc: '墨水淹上來，站到紙頁上。', windup: 0.7, warn: 1.8, on: 3.5, r: 1.8, tick: 0.5, dmg: 7 },
  erase: { id: 'erase', who: 'scribe', name: '除名', desc: '封住你最常用的招，打痛他就會解開。', windup: 0.8, dur: 8, need: 0.06 },
  // 無名王。seize 的 empty＝兩格都沒有名時的傷害；held 的 need＝打掉幾成血就鬆手
  lunge: { id: 'lunge', who: 'nameless', name: '斬行', desc: '直直衝過來，越到後面連得越多。', windup: 0.6, len: 9, w: 1.6, dmg: 24 },
  flurry: { id: 'flurry', who: 'nameless', name: '四斬', desc: '連砍三刀，第三刀會停一下。', windup: 0.4, pause: 0.35, stride: 1.9, r: 4, arc: 2.2, hits: [17, 17, 28], dmg: 26 },
  seize: { id: 'seize', who: 'nameless', name: '奪', desc: '往前一抓，撕走你一個名。斬行穿過他就搶得回來。', windup: 1.1, r: 7, arc: 1.745, dmg: 10, empty: 26 },
  held: { id: 'held', who: 'nameless', name: '你的名', desc: '拿你的名打你。斬行穿過他，或打痛他，把名搶回來。', windup: 0.9, need: 0.07, guard: 0.08, dmg: 18, ring: 20, blades: 6, fan: 0.3, v: 9, write: 2.6, step: 1.1, fuse: 1.1, r: 1.3, glyph: 20, stele: 28 },
  banner: { id: 'banner', who: 'nameless', name: '倒影', desc: '分出兩個假身一起斬。真身腳下的影子比較深。', windup: 0.7, lunge: 0.8, dmg: 18 },
  blank: { id: 'blank', who: 'nameless', name: '抹面', desc: '四周全暗，他繞到你背後斬過來。', windup: 0.8, dur: 6, lunge: 0.7, dmg: 24 },
}

// 波次、房型、門與掉落在 rooms.js
export const SHIELD_BACK = 2.6 // 盾被撞開後，幾秒重新舉起
export const SHIELD_DASH = 0.3 // 斬行只負責撞開盾：斬行與焚圈打盾屍只有三成傷害，要換別招收掉
/** 頭目判斷一律用這個，不要寫死種類 */
export const isBoss = (e) => e.kind === 'bellking' || e.kind === 'scribe' || e.kind === 'nameless'
export const MAX_ALIVE = 64
export const ELITE_HP = { ghoul: 170, shield: 240, caster: 200 }
export const RULES = { hp: 100, speed: 6, rollDur: 0.28, rollLen: 4, rollN: 2, rollCd: 2, hurtInv: 0.55, relicHeal: [42, 38, 32, 30, 45, 20, 20, 40, 20, 20, 40], melee: 7, ranged: 2, buffer: 0.18, finaleN: 48, finaleCd: 2.2 }
