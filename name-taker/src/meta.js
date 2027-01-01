// 場外養成「刻碑」：賺多少殘字、能刻什麼、下一個還差多少。純資料與純函式，不碰畫面與存檔。
// 規格 docs/growth.md；價格與收入改之前先跑 dev/income.mjs。

/** 殘字：擊殺一個一枚（同一間最多算 killCap 個，免得賴著刷）、清完一間、撕下一位王的名。死了照樣留著。 */
export const EARN = { kill: 1, killCap: 40, clear: 15, king: { toll: 80, edict: 120, seize: 200 } };

/** 強化：輔助，有上限。costs 有幾格就能刻幾次。 */
export const UPGRADES = {
  hp: { id: 'hp', name: '厚棺', costs: [20, 120, 300], step: 4, desc: '血量上限加 4。' },
  roll: { id: 'roll', name: '碎步', costs: [450], desc: '翻滾多存一次。' },
  pick: { id: 'pick', name: '陪葬品', costs: [650], desc: '開場先從三件裝備裡選一件。' },
  revive: { id: 'revive', name: '未亡', costs: [800], hp: 20, desc: '每場一次，倒下時留 20 點血站起來，震開身邊的敵人。' },
};
/** 起手：改變開場打法，一次帶一種，有得有失。不帶就是原本的樣子。 */
export const STARTS = {
  digger: { id: 'digger', name: '掘墓人', cost: 80, desc: '每進一間，腳邊先爬出兩具亡僕。', cost2: '翻滾少存一次。' },
  headsman: { id: 'headsman', name: '執刑人', cost: 200, desc: '斬行穿過敵人後，下一發鏈雷不耗次數。', cost2: '鏈雷少存一發。' },
  arson: { id: 'arson', name: '縱火者', cost: 350, desc: '翻滾停下的地方燒起一小片火。', cost2: '血量上限少 20。' },
  grudge: { id: 'grudge', name: '記仇的人', cost: 500, desc: '挨打時放出一圈雷，三秒最多一次。', cost2: '起屍少爬出一具。' },
};
/** 新招：佔一格「名」，刻了就能帶出門，跟奪來的名一樣在標題選。id 就是招式 id。 */
export const ARTS = {
  stele: { id: 'stele', name: '立碑', cost: 150, desc: '把自己的碑立在準心，擋彈也擋路。再按一次，碑朝準心倒下，壓扁一整排。' },
};
/** 裝備：刻了之後才會掉。gear 是裝備 id；need＝要先撕下哪個名才刻得到。 */
export const LOTS = {
  storm: { id: 'storm', name: '雷與灰', cost: 60, gear: ['ward', 'shell'] },
  brand: { id: 'brand', name: '刻與餓', cost: 250, gear: ['sigil', 'hunger'] },
  bones: { id: 'bones', name: '唱與閃', cost: 350, gear: ['choir', 'flash'] },
  cross: { id: 'cross', name: '線與裂', cost: 300, gear: ['recoil', 'seam'] },
  wake: { id: 'wake', name: '棺與靈', cost: 400, gear: ['coffin', 'vigil'] },
  trample: { id: 'trample', name: '肩與骨', cost: 500, gear: ['ram', 'grave'] },
  grasp: { id: 'grasp', name: '掌與索', cost: 450, gear: ['maw', 'return'], need: 'seize' },
};
export const ITEMS = { ...UPGRADES, ...STARTS, ...ARTS, ...LOTS };

export const emptyMeta = () => ({ coins: 0, total: 0, owned: {}, start: null }); // owned：id → 刻到第幾格；start：帶著哪個起手
const costsOf = (id) => ITEMS[id]?.costs ?? (ITEMS[id] ? [ITEMS[id].cost] : []);
export const maxOf = (id) => costsOf(id).length;
export const levelOf = (meta, id) => Math.min(maxOf(id), meta.owned[id] || 0);
/** 下一格的價錢；刻滿了是 null。 */
export const priceOf = (meta, id) => costsOf(id)[levelOf(meta, id)] ?? null;
/** 還缺哪個名才刻得到；不缺是 null。names＝奪過的名。 */
export const needOf = (id, names = []) => (ITEMS[id]?.need && !names.includes(ITEMS[id].need) ? ITEMS[id].need : null);
export const canBuy = (meta, id, names = []) => { const c = priceOf(meta, id); return c !== null && meta.coins >= c && !needOf(id, names); };
/** 買下一格，回傳新的 meta；買不起或刻滿了回 null。第一次買到起手就直接帶上。 */
export function buy(meta, id, names = []) {
  if (!canBuy(meta, id, names)) return null;
  return { ...meta, coins: meta.coins - priceOf(meta, id), owned: { ...meta.owned, [id]: levelOf(meta, id) + 1 }, start: STARTS[id] ? id : meta.start };
}
/** 帶上起手；已經帶著就放下。 */
export const wear = (meta, id) => (STARTS[id] && levelOf(meta, id) ? { ...meta, start: meta.start === id ? null : id } : meta);

/** 刻開了哪些裝備，交給 createGame 的 gear。 */
export const gearOf = (meta) => Object.values(LOTS).flatMap((o) => (levelOf(meta, o.id) ? o.gear : []));
/** 刻到手的招，可以帶進「名」那兩格。 */
export const artsOf = (meta) => Object.keys(ARTS).filter((id) => levelOf(meta, id));

/** 還沒刻、而且刻得到的裡面最便宜的那個：{id, name, cost, left}，left＝還差多少，0＝現在就能刻；全刻滿回 null。 */
export function nextGoal(meta, names = []) {
  const list = Object.keys(ITEMS).filter((id) => !needOf(id, names)).map((id) => ({ id, name: ITEMS[id].name, cost: priceOf(meta, id) })).filter((o) => o.cost !== null).sort((a, b) => a.cost - b.cost);
  return list.length ? { ...list[0], left: Math.max(0, list[0].cost - meta.coins) } : null;
}
/** 交給 createGame 的 boons。 */
export const boonsOf = (meta) => ({ hp: levelOf(meta, 'hp') * UPGRADES.hp.step, roll: levelOf(meta, 'roll'), pick: levelOf(meta, 'pick') > 0, revive: levelOf(meta, 'revive') ? UPGRADES.revive.hp : 0 });

/** 一場賺多少。event 逐一餵規則事件；take 拿走還沒入帳的部分；sum 是這場到目前的明細（total 沒乘倍率，bonus＝倍率多出來的）。
 *  rate＝墓誌的倍率（src/oath.js 的 oathRate）；分幾次拿，總和都是 floor(total × rate)。 */
export function createTally(rate = 1) {
  const sum = { kills: 0, clears: 0, kings: 0, total: 0, bonus: 0, salvage: 0 };
  let room = 0;
  let paid = 0;
  const add = (key, n) => { sum[key] += n; sum.total += n; sum.bonus = Math.floor(sum.total * rate + 1e-6) - sum.total; }; // 1e-6：100 × 1.15 在電腦裡是 114.99…
  return {
    sum,
    event(e) {
      if (e.type === 'room' || e.type === 'finale' || e.type === 'boss') room = 0;
      else if ((e.type === 'die' || e.type === 'fall') && room < EARN.killCap) { room += 1; add('kills', EARN.kill); }
      else if (e.type === 'clear') add('clears', EARN.clear);
      else if (e.type === 'salvage' && e.kind === 'ink') add('salvage', e.n); // 裝備滿了，不拿，換成殘字
      else if (e.type === 'taken') add('kings', EARN.king[e.id] ?? 0);
    },
    take() { const all = sum.total + sum.bonus, n = all - paid; paid = all; return n; },
  };
}
