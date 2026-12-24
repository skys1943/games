// 遊戲規則與數值。不碰畫面，亂數有種子，可直接在 node 跑。
export const HZ = 20, STASH = 40, STASH_RARE = 60, INFUSE = 1800, OFFLINE_MAX = 8 * 3600, MAX_MASTERY = 20, WAVES = 5, RAGE = 30, DROP = 0.1; // DROP：每殺一隻的掉寶率，推進、練功、離線都一樣
// 背包形狀：sizes 是逐步擴充的每一階，has 決定哪些格子存在。擴充後的形狀必須裝得下前一階（可平移）
export const SHAPES = {
  box: { name: '方包', need: 0, desc: '沒有特殊效果，最好擺', sizes: [[6, 5], [7, 5], [7, 6], [8, 6], [8, 7], [9, 7], [9, 8]], has: () => true },
  long: { name: '長條包', need: 1, desc: '同一排每有一件其他武器，武器傷害 +4%', sizes: [[10, 3], [12, 3], [14, 3], [14, 4, 7], [14, 4], [14, 5, 7], [14, 5]], has: (x, y, [w, h, last]) => !last || y < h - 1 || x < last },
  cross: { name: '十字包', need: 1, desc: '每件相鄰裝備，武器傷害 +4%', sizes: [[7, 7], [8, 7], [8, 8], [9, 8], [9, 9], [10, 9]], has: (x, y, [w, h]) => !((x < 2 || x >= w - 2) && (y < 2 || y >= h - 2)) },
  ring: { name: '環形包', need: 2, desc: '貼著中間空洞的裝備，效果 +20%', sizes: [[7, 6], [8, 6], [8, 7], [9, 7], [9, 8], [10, 8]], has: (x, y, z) => !inHole(x, y, z) },
  twin: { name: '雙袋', need: 3, desc: '左右各有同種武器時，那種武器傷害 +20%', sizes: [[9, 4], [9, 5], [11, 5], [11, 6], [13, 6]], has: (x, y, [w]) => x !== (w - 1) / 2 },
};
const inHole = (x, y, [w, h]) => { const a = (w - 4) >> 1, b = (h - 2) >> 1; return x >= a && x < a + 4 && y >= b && y < b + 2; };
const boards = new Map();
export function board(g) {
  const key = g.shape + g.size; if (boards.has(key)) return boards.get(key);
  const S = SHAPES[g.shape], z = S.sizes[g.size], [W, H] = z, has = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !!S.has(x, y, z); let n = 0; const corner = new Set(), hole = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (has(x, y)) { n++; const k = y * W + x; if ((!has(x - 1, y) || !has(x + 1, y)) && (!has(x, y - 1) || !has(x, y + 1))) corner.add(k); if (g.shape === 'ring' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inHole(x + a, y + b, z))) hole.add(k); }
  const b = { W, H, n, has, corner, hole }; boards.set(key, b); return b;
}
export const maxSize = g => SHAPES[g.shape].sizes.length - 1;
// 擴充一階；裝備跟著平移，維持原本的相對位置
export function grow(g) {
  const a = board(g); g.size++; const b = board(g);
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2]]) { let ok = true; for (let y = 0; y < a.H && ok; y++) for (let x = 0; x < a.W; x++) if (a.has(x, y) && !b.has(x + dx, y + dy)) { ok = false; break; } if (ok) { for (const i of g.bag) { i.x += dx; i.y += dy; } return true; } }
  throw new Error(`背包 ${g.shape} 無法擴充到第 ${g.size} 階`);
}
// 傳說專屬效果，每種裝備一個
export const LEGEND = {
  dagger: '背包裡每多一把匕首，攻速 +25%', sword: '吸收相鄰武器 50% 的傷害，但它們變慢 20%', axe: '敵人血量低於 25% 直接斬殺（王 10%）', bow: '同一排每個空格，傷害 +10%（最多 8 格）',
  staff: '同時帶有火、冰、雷時，三種效果加倍', shield: '格擋時，相鄰武器立刻打一次', helm: '血量越低，全部武器傷害越高，最多 +60%', armor: '背包裡每件防具，全部武器傷害 +5%',
  fire: '燃燒中的敵人死亡時爆炸，波及全場', ice: '相鄰武器每打 5 下，凍住敵人 1 秒（王 0.4 秒）', bolt: '相鄰武器的閃電改成打全場', whet: '斜角的武器也吃得到',
  poison: '毒改往上下左右四個方向流', quiver: '相鄰武器每第 4 次攻擊連射兩次', vial: '滿血時，多的回血變成護盾（最多三成血量）', bell: '每響一次全背包加速 5%，最多 10 層，換層歸零',
};
export const REBIRTH = 50;
export const TALENTS = {
  power: { name: '蠻力', max: 99, text: '全部武器傷害 +40%' }, tough: { name: '厚皮', max: 99, text: '血量 +40%' }, haste: { name: '快手', max: 5, text: '全部裝備速度 +8%' },
  legend: { name: '尋寶直覺', max: 3, text: '傳說掉落機率加倍（以原本機率計）' }, drop: { name: '順手牽羊', max: 3, text: '掉寶率 +3%' }, mat: { name: '拆解專家', max: 5, text: '擊殺與分解的材料 +50%' },
  learn: { name: '熟能生巧', max: 4, text: '熟練度累積快 50%' }, infuse: { name: '元素親和', max: 1, text: '浸染快一倍' }, soak: { name: '深度浸染', max: 5, text: '浸染過的武器傷害 +15%' },
  room: { name: '大背包', max: 2, text: '每輪開局，背包就大一級' }, rush: { name: '熟門熟路', max: 1, text: '重走舊路時，每層從 3 波再減為 2 波' },
};
export const tal = (g, k) => g.perm.tal[k] || 0;
export const GROW = 1.07, HP_GROW = 1.135, ATK_GROW = 1.1;
export const RARITY = [{ name: '普通', m: 1 }, { name: '精良', m: 1.25 }, { name: '稀有', m: 1.6 }, { name: '傳說', m: 2.1 }];
export const ELEM = { fire: '火', ice: '冰', bolt: '雷' };
const box = (w, h) => Array.from({ length: w * h }, (_, i) => [i % w, (i / w) | 0]);
// cells 是未旋轉時佔的格子；dmg/cd 為 1 級普通品質的基礎值
export const TYPES = {
  dagger: { name: '匕首', cat: 'weapon', cells: box(1, 2), dmg: 6, cd: 0.7, range: 2, w: 8, desc: '出手很快' },
  sword: { name: '長劍', cat: 'weapon', cells: box(1, 3), dmg: 14, cd: 1.1, range: 2, w: 9, desc: '攻守平均的主力' },
  axe: { name: '巨斧', cat: 'weapon', cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], dmg: 40, cd: 2, range: 2, splash: 0.5, w: 7, desc: '很慢但很痛，並波及其他敵人一半傷害' },
  bow: { name: '弓', cat: 'weapon', cells: [[0, 0], [1, 0], [1, 1], [1, 2], [0, 2]], dmg: 24, cd: 1.3, range: 9, crit: 0.15, w: 7, desc: '遠遠就能射，容易暴擊' },
  staff: { name: '法杖', cat: 'weapon', cells: box(1, 4), dmg: 19, cd: 1.6, range: 7, splash: 1, w: 7, desc: '每次都打到全場敵人' },
  shield: { name: '盾', cat: 'armor', cells: box(2, 2), hp: 45, block: 0.12, w: 6, desc: '有機會完全擋下攻擊' },
  helm: { name: '頭盔', cat: 'armor', cells: box(2, 1), hp: 30, crit: 0.04, w: 6, desc: '全部武器暴擊率提高' },
  armor: { name: '鎧甲', cat: 'armor', cells: box(2, 3), hp: 95, dr: 0.12, w: 5, desc: '血多，減少受到的傷害' },
  fire: { name: '火寶石', cat: 'gem', cells: box(1, 1), w: 5, desc: '相鄰武器附加燃燒；相鄰防具反傷' },
  ice: { name: '冰寶石', cat: 'gem', cells: box(1, 1), w: 5, desc: '相鄰武器增傷並讓敵人變慢；相鄰防具減傷' },
  bolt: { name: '雷寶石', cat: 'gem', cells: box(1, 1), w: 5, desc: '相鄰武器有機會放出連鎖閃電；相鄰防具提高格擋' },
  whet: { name: '磨刀石', cat: 'aux', cells: box(1, 1), w: 7, desc: '相鄰武器傷害提高，可疊加' },
  poison: { name: '毒藥', cat: 'aux', cells: box(1, 1), w: 5, desc: '毒往下滴：同一欄下方的武器都帶毒' },
  quiver: { name: '箭袋', cat: 'aux', cells: box(1, 2), w: 5, desc: '相鄰的弓攻速大增，其他武器提高暴擊' },
  vial: { name: '血瓶', cat: 'aux', cells: box(1, 1), cd: 5, w: 5, desc: '定時回血，相鄰武器攻擊時也會回血' },
  bell: { name: '鈴鐺', cat: 'aux', cells: box(1, 1), cd: 8, w: 4, desc: '定時敲響，讓相鄰武器立刻多打一次' },
};
// pos = 效果取決於擺放位置
export const AFFIX = {
  pow: { min: 10, max: 20, text: v => `效果 +${v}%` },
  haste: { min: 8, max: 16, only: i => !!TYPES[i].cd, text: v => `速度 +${v}%` },
  crit: { min: 5, max: 12, only: i => TYPES[i].cat === 'weapon', text: v => `暴擊率 +${v}%` },
  corner: { pos: 1, min: 20, max: 35, text: v => `碰到背包角落時，效果 +${v}%` },
  row: { pos: 1, min: 8, max: 14, text: v => `同一排每有一件其他武器，效果 +${v}%` },
  neigh: { pos: 1, min: 4, max: 8, only: i => !!TYPES[i].cd, text: v => `每件相鄰裝備，速度 +${v}%` },
  lonely: { pos: 1, min: 4, max: 7, text: v => `周圍每個空格，效果 +${v}%` },
};
export const MOBS = [
  { name: '史萊姆', hp: 1, atk: 1, cd: 1.6, spd: 3 }, { name: '蝙蝠', hp: 0.65, atk: 0.7, cd: 1, spd: 5 },
  { name: '骷髏兵', hp: 1.25, atk: 1.25, cd: 1.7, spd: 2.8 }, { name: '石頭人', hp: 2.2, atk: 1.7, cd: 2.6, spd: 1.9 },
];
export const BOSSES = ['史萊姆王', '巨翼蝙蝠', '骷髏將軍', '山岳石像', '熔岩暴君', '深淵之眼'];
export const isBoss = n => n % 10 === 0;
export const bossName = n => BOSSES[(n / 10 - 1) % BOSSES.length];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- 裝備 ----------
export const mastery = it => Math.min(MAX_MASTERY, Math.floor(Math.sqrt(it.xp / 90)));
export const masteryXp = l => l * l * 90;
export function cellsOf(it, r = it.r || 0) {
  let c = TYPES[it.type].cells, h = Math.max(...c.map(p => p[1])) + 1, w = Math.max(...c.map(p => p[0])) + 1;
  for (let i = 0; i < r; i++) { const hh = h; c = c.map(([x, y]) => [hh - 1 - y, x]); h = w; w = hh; }
  return c;
}
function rollAffixes(type, n, rnd) {
  const pool = Object.keys(AFFIX).filter(k => !AFFIX[k].only || AFFIX[k].only(type)), out = [];
  while (out.length < n && pool.length) { const k = pool.splice((rnd() * pool.length) | 0, 1)[0], a = AFFIX[k]; out.push({ k, v: Math.round(a.min + rnd() * (a.max - a.min)) }); }
  return out;
}
export const makeItem = (g, type, ilvl, rar, rnd) => ({ id: g.nextId++, type, ilvl, rar, aff: rollAffixes(type, rar, rnd), xp: 0, inf: {}, elem: null, lock: false, used: false, r: 0 });
export const isWeapon = it => TYPES[it.type].cat === 'weapon';
const scaled = it => ['weapon', 'armor'].includes(TYPES[it.type].cat);
// 等級可以花材料補，所以只算一半；用「跟最高層的差距」才能和沒有等級的寶石、輔助相比
export const score = (it, best) => (scaled(it) ? GROW ** ((it.ilvl - best) / 2) : 1) * RARITY[it.rar].m * (1 + it.aff.reduce((a, b) => a + b.v, 0) / 150);
export const salvageValue = it => Math.ceil(2 * [1, 2.5, 7, 20][it.rar] * GROW ** (it.ilvl - 1));
export const upgradeCost = it => Math.ceil(3 * [1, 1.4, 2, 3][it.rar] * GROW ** (it.ilvl - 1));
export const rerollCost = it => Math.ceil(12 * [1, 1, 2, 4][it.rar] * GROW ** (it.ilvl - 1));

export function newGame() {
  const g = { stage: 1, best: 1, failed: 0, failPow: 0, size: 0, mat: 0, auto: 0, nextId: 1, bag: [], stash: [], kills: 0, shape: 'box', perm: { n: 0, top: 1, tal: {}, codex: {}, picks: [] } };
  const plain = t => makeItem(g, t, 1, 0, () => 0);
  g.bag.push({ ...plain('sword'), x: 2, y: 0, used: true });
  g.stash.push(plain('whet'), plain('fire'), plain('dagger'), plain('helm'));
  return g;
}

// ---------- 擺放 ----------
export function fits(g, it, x, y, r) { const { has } = board(g); return cellsOf(it, r).every(([a, b]) => has(x + a, y + b)); }
export function overlaps(g, it, x, y, r) {
  const mine = new Set(cellsOf(it, r).map(([a, b]) => (x + a) + ',' + (y + b)));
  return g.bag.filter(o => o.id !== it.id && cellsOf(o).some(([a, b]) => mine.has((o.x + a) + ',' + (o.y + b))));
}
// 回傳擺完後的新 {bag, stash}，不改原狀態；放不下回傳 null
export function layoutWith(g, it, x, y, r) {
  if (!fits(g, it, x, y, r)) return null;
  const out = overlaps(g, it, x, y, r), ids = new Set([it.id, ...out.map(o => o.id)]);
  // 背包內互拖：剛好蓋到一件、且它塞得進原本的位置，就直接對調
  const from = g.bag.find(o => o.id === it.id);
  if (from && out.length === 1) {
    const o = out[0], k = [o.r, 0, 1, 2, 3].find(v => shape(o, v) === shape(from)), mine = new Set(cellsOf(it, r).map(([a, b]) => (x + a) + ',' + (y + b)));
    if (k !== undefined && !cellsOf(from).some(([a, b]) => mine.has((from.x + a) + ',' + (from.y + b)))) return { bag: [...g.bag.filter(b => !ids.has(b.id)), { ...o, x: from.x, y: from.y, r: k }, { ...it, x, y, r }], stash: g.stash, swapped: true };
  }
  return { bag: [...g.bag.filter(o => !ids.has(o.id)), { ...it, x, y, r }], stash: [...g.stash.filter(o => o.id !== it.id), ...out] };
}
// 原地旋轉：以中間那格為軸，放不下就往旁邊挪最多 2 格；先試 90 度，都不行才試下一個角度
export function rotated(g, it) {
  const mid = cellsOf(it).length >> 1, [px, py] = cellsOf(it)[mid], near = [];
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) near.push([dx, dy]); near.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  for (let k = 1; k < 4; k++) { const r = (it.r + k) % 4, [cx, cy] = cellsOf(it, r)[mid]; for (const [dx, dy] of near) { const x = it.x + px - cx + dx, y = it.y + py - cy + dy; if (fits(g, it, x, y, r) && !overlaps(g, it, x, y, r).length) return { x, y, r }; } }
  return null;
}
export const find = (g, id) => g.bag.find(i => i.id === id) || g.stash.find(i => i.id === id);
export function place(s, id, x, y, r) {
  const it = find(s.g, id), l = it && layoutWith(s.g, it, x, y, r); if (!l) return false;
  l.bag[l.bag.length - 1].used = true; s.g.bag = l.bag; s.g.stash = l.stash; refresh(s); return true;
}
export function unplace(s, id) { const g = s.g, i = g.bag.findIndex(o => o.id === id); if (i < 0) return false; g.stash.push(...g.bag.splice(i, 1)); refresh(s); return true; }

// 復原用：只記擺法。還原時已經不存在的裝備略過，其餘多出來的退回暫存區；熟練度等成長不受影響
export const snapshot = g => g.bag.map(({ id, x, y, r }) => ({ id, x, y, r }));
export function restore(s, snap) {
  const g = s.g, all = new Map([...g.bag, ...g.stash].map(i => [i.id, i])), bag = [];
  for (const p of snap) { const it = all.get(p.id); if (!it) continue; all.delete(p.id); bag.push(Object.assign(it, p)); }
  const old = new Set(g.stash.map(i => i.id)); g.stash = [...g.stash.filter(i => all.has(i.id)), ...[...all.values()].filter(i => !old.has(i.id))]; g.bag = bag; refresh(s);
}

// ---------- 擺法 → 能力 ----------
export function compute(g) {
  const { W, H, has, corner, hole } = board(g), grid = new Array(W * H).fill(-1), n = g.bag.length, legend = i => g.bag[i].rar === 3 && !g.plain, any = t => !g.plain && g.bag.some(i => i.type === t && i.rar === 3); // plain：平衡測試用，關掉傳說效果
  const cells = g.bag.map((it, i) => cellsOf(it).map(([a, b]) => { const c = [it.x + a, it.y + b]; grid[c[1] * W + c[0]] = i; return c; }));
  const adj = [], empty = [];
  for (let i = 0; i < n; i++) {
    const a = new Set(), e = new Set();
    for (const [x, y] of cells[i]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = x + dx, v = y + dy; if (!has(u, v)) continue; const o = grid[v * W + u];
      if (o < 0) e.add(v * W + u); else if (o !== i) a.add(o);
    }
    adj.push([...a]); empty.push(e.size);
  }
  const links = [], own = g.bag.map((it, i) => {
    let pow = 1, haste = 1, crit = 0; const act = [];
    for (const { k, v } of it.aff) {
      const p = v / 100, was = pow + haste + crit;
      if (k === 'pow') pow += p; else if (k === 'haste') haste += p; else if (k === 'crit') crit += p;
      else if (k === 'corner') { if (cells[i].some(([x, y]) => corner.has(y * W + x))) pow += p; }
      else if (k === 'lonely') pow += p * empty[i];
      else if (k === 'neigh') haste += p * adj[i].length;
      else if (k === 'row') { const ys = new Set(cells[i].map(c => c[1])); pow += p * g.bag.filter((o, j) => j !== i && isWeapon(o) && cells[j].some(c => ys.has(c[1]))).length; }
      act.push(pow + haste + crit - was); // 這條詞綴目前實際給了多少
    }
    if (hole.size && cells[i].some(([x, y]) => hole.has(y * W + x))) pow += 0.2;
    const m = mastery(it); haste += 0.08 * tal(g, 'haste');
    return { q: scaled(it) ? RARITY[it.rar].m * GROW ** (it.ilvl - 1) * (1 + m * 0.05) * pow : (1 + it.rar * 0.25) * (1 + m * 0.03) * pow, pow, haste, crit, act };
  });
  const st = { items: [], links, hp: 100 * GROW ** (g.best - 1), block: 0, dr: 1, thorns: 0, dps: 0, eff: {}, riposte: [], helm: any('helm') ? 0.6 : 0, explode: any('fire'), shield: any('vial'), hum: any('bell') };
  const armors = g.bag.filter(i => TYPES[i.type].cat === 'armor').length, all = (1 + 0.4 * tal(g, 'power')) * (1 + (any('armor') ? 0.05 * armors : 0)); // 所有武器共用的倍率
  g.bag.forEach((it, i) => { st.eff[it.id] = { q: own[i].q, haste: own[i].haste, soft: (1 + it.rar * 0.25) * own[i].pow, act: own[i].act }; });
  let globalCrit = 0.05;
  g.bag.forEach((it, i) => {
    const T = TYPES[it.type]; if (T.cat !== 'armor') return; const soft = (1 + it.rar * 0.25) * own[i].pow;
    st.hp += T.hp * own[i].q; if (T.block) st.block += T.block * soft; if (T.crit) globalCrit += T.crit * soft; if (T.dr) st.dr *= 1 - Math.min(0.4, T.dr * soft);
    for (const j of adj[i]) { const o = g.bag[j], q = own[j].q; if (TYPES[o.type].cat !== 'gem') continue; links.push({ from: o.id, to: it.id, kind: o.type });
      if (o.type === 'fire') st.thorns += 0.3 * q; if (o.type === 'ice') st.dr *= 1 - Math.min(0.2, 0.05 * q); if (o.type === 'bolt') st.block += 0.04 * q; }
  });
  st.hp *= 1 + 0.4 * tal(g, 'tough'); st.block = Math.min(0.5, st.block); st.dr = Math.max(0.3, st.dr);
  const mid = (W - 1) / 2, side = i => cells[i][0][0] < mid;
  g.bag.forEach((it, i) => {
    const T = TYPES[it.type], me = own[i];
    if (it.type === 'vial') st.items.push({ id: it.id, type: it.type, cd: T.cd / me.haste, heal: 0.05 * me.q });
    if (it.type === 'bell') st.items.push({ id: it.id, type: it.type, cd: T.cd / me.haste, pow: me.q, ring: adj[i].filter(j => isWeapon(g.bag[j])).map(j => g.bag[j].id) });
    if (T.cat !== 'weapon') return;
    const w = { id: it.id, type: it.type, el: { fire: 0, ice: 0, bolt: 0 }, poison: 0, leech: 0, range: T.range, splash: T.splash || 0 };
    let pow = 1, haste = me.haste, crit = globalCrit + (T.crit || 0) + me.crit; const near = [];
    if (it.type === 'dagger' && legend(i)) haste += 0.25 * (g.bag.filter(o => o.type === 'dagger').length - 1);
    const diag = g.bag.flatMap((o, j) => o.type === 'whet' && legend(j) && !adj[i].includes(j) && cells[i].some(([x, y]) => Math.abs(x - cells[j][0][0]) === 1 && Math.abs(y - cells[j][0][1]) === 1) ? [j] : []);
    for (const j of [...adj[i], ...diag]) {
      const o = g.bag[j], q = own[j].q, c = TYPES[o.type].cat; if (c !== 'gem' && !['whet', 'quiver', 'vial', 'bell'].includes(o.type)) continue;
      links.push({ from: o.id, to: it.id, kind: o.type });
      if (c === 'gem') { w.el[o.type] = Math.max(w.el[o.type], q); near.push(o.type); if (legend(j) && o.type === 'ice') w.freeze = true; if (legend(j) && o.type === 'bolt') w.boltAll = true; }
      if (o.type === 'whet') pow += 0.15 * q;
      if (o.type === 'quiver' && legend(j)) w.twice = true;
      if (o.type === 'quiver') { if (it.type === 'bow') haste += 0.35 * q; else crit += 0.06 * q; }
      if (o.type === 'vial') w.leech += 0.006 * q;
    }
    if (it.elem) w.el[it.elem] = w.el[it.elem] ? w.el[it.elem] * 1.5 : 1;
    g.bag.forEach((o, j) => { if (o.type !== 'poison') return; const [px, py] = cells[j][0]; if (cells[i].some(([x, y]) => (x === px && (y > py || legend(j))) || (y === py && legend(j)))) { w.poison = Math.max(w.poison, own[j].q); links.push({ from: o.id, to: it.id, kind: 'poison' }); } });
    if (it.type === 'staff' && legend(i) && w.el.fire && w.el.ice && w.el.bolt) for (const k in w.el) w.el[k] *= 2;
    if (it.type === 'axe' && legend(i)) w.exec = true;
    if (it.type === 'bow' && legend(i)) { let e = 0; for (const y of new Set(cells[i].map(c => c[1]))) for (let x = 0; x < W; x++) if (has(x, y) && grid[y * W + x] < 0) e++; pow += 0.1 * Math.min(8, e); }
    if (g.shape === 'long') { const ys = new Set(cells[i].map(c => c[1])); pow += 0.04 * g.bag.filter((o, j) => j !== i && isWeapon(o) && cells[j].some(c => ys.has(c[1]))).length; }
    if (g.shape === 'cross') pow += 0.04 * adj[i].length; if (g.shape === 'twin' && g.bag.some((o, j) => o.type === it.type && side(j) !== side(i))) pow += 0.2;
    if (it.elem) pow += 0.15 * tal(g, 'soak'); pow *= all; w.idx = i;
    w.near = near; w.crit = Math.min(1, crit); w.cd = Math.max(0.15, T.cd / haste); w.dmg = T.dmg * me.q * pow * (1 + 0.12 * w.el.ice); w.leech *= T.cd;
    st.items.push(w);
  });
  // 傳說長劍：用吸收前的數值算，跟擺放順序無關
  const ws = st.items.filter(w => w.idx != null), raw = new Map(ws.map(w => [w.idx, { d: w.dmg / w.cd, cd: w.cd }]));
  for (const w of ws) if (w.type === 'sword' && legend(w.idx)) for (const j of adj[w.idx]) { const v = ws.find(k => k.idx === j); if (!v) continue; w.dmg += 0.5 * raw.get(j).d * raw.get(w.idx).cd; v.cd = raw.get(j).cd * 1.2; links.push({ from: v.id, to: w.id, kind: 'drain' }); }
  for (const i in g.bag) if (g.bag[i].type === 'shield' && legend(i)) st.riposte.push({ id: g.bag[i].id, ids: adj[i].filter(j => isWeapon(g.bag[j])).map(j => g.bag[j].id) });
  // 顯示用的預估：觸發型效果以平均值計
  const est = (st.helm ? 1.18 : 1) * (st.explode ? 1.06 : 1) * (st.hum ? 1.15 : 1);
  for (const w of ws) { w.per = w.dmg * (1 + w.crit) * (1 + 0.25 * w.el.fire + 0.35 * w.poison + Math.min(1, 0.35 * w.el.bolt) * (w.boltAll ? 1.2 : 0.7)) * (w.twice ? 1.25 : 1) * (w.exec ? 1.25 : 1) * est; w.dps = w.per / w.cd; }
  for (const r of st.riposte) for (const id of r.ids) { const w = ws.find(k => k.id === id); w.dps += w.per * st.block * 0.6; }
  for (const b of st.items) if (b.type === 'bell') { b.dps = 0; for (const id of b.ring) b.dps += st.items.find(w => w.id === id).per * b.pow / b.cd; }
  st.dps = st.items.reduce((a, w) => a + (w.dps || 0), 0);
  st.heal = st.items.reduce((a, w) => a + (w.heal ? w.heal / w.cd : 0) + (w.leech ? w.leech / w.cd : 0), 0);
  st.ehp = st.hp / st.dr / (1 - st.block) * (1 + st.heal * 10) * (st.shield ? 1.12 : 1) * (ws.some(w => w.freeze) ? 1.12 : 1); st.power = st.dps * st.ehp;
  return st;
}
export function refresh(s) {
  const k = s.st ? s.hp / s.st.hp : 1; s.st = compute(s.g); s.hp = Math.min(1, k) * s.st.hp;
  const cd = {}; for (const w of s.st.items) cd[w.id] = Math.min(s.cd[w.id] ?? w.cd, w.cd); s.cd = cd;
  s.byId = new Map(s.g.bag.map(i => [i.id, i]));
}
export function createSim(g = newGame(), seed = 1) { const s = { g, rnd: rng(seed), events: [], mobs: [], cd: {}, wave: 0, gap: 0.5, t: 0, farmT: 0, mid: 1, noProgress: false, cnt: {}, hum: 0, shield: 0, ripT: 0 }; for (const i of [...g.bag, ...g.stash]) if (i.rar === 3) g.perm.codex[i.type] = true; g.perm.top = Math.max(g.perm.top, g.best); refresh(s); return s; }

// ---------- 戰鬥 ----------
function spawn(s) {
  const n = s.g.stage, hp = 26 * HP_GROW ** (n - 1), atk = 5 * ATK_GROW ** (n - 1) * Math.min(1, 0.4 + n * 0.12); s.t = 0; // 前 5 層較溫和，留時間給新手摸索
  const add = (kind, h, a, boss, i) => { const M = MOBS[kind]; s.mobs.push({ id: s.mid++, kind, boss, hp: h, max: h, atk: a, cd: M.cd, next: M.cd * (0.5 + s.rnd() * 0.5), spd: boss ? 2 : M.spd, x: 9 + i * 1.3, stop: 1.6 + i * 0.9, burn: 0, poison: 0, slow: 0, ice: 0 }); };
  if (isBoss(n)) { add((n / 10 - 1) % BOSSES.length % 4, hp * 16, atk * 3, true, 0); s.events.push({ type: 'boss', n }); return; }
  const top = Math.min(4, 1 + Math.floor((n + 3) / 5)), count = Math.min(4, 2 + (s.wave > 0) + (n > 6 && s.wave > 1));
  for (let i = 0; i < count; i++) { const k = (s.rnd() * top) | 0; add(k, hp * MOBS[k].hp, atk * MOBS[k].atk, false, i); }
}
function gainXp(s, sec) {
  let dirty = false; const learn = sec * (1 + 0.5 * tal(s.g, 'learn')), soak = sec * (1 + tal(s.g, 'infuse'));
  for (const it of s.g.bag) { const a = mastery(it); it.xp += learn; if (mastery(it) > a) { dirty = true; s.events.push({ type: 'mastery', id: it.id, lv: mastery(it) }); } }
  for (const w of s.st.items) if (w.near?.length) {
    const it = s.byId.get(w.id); if (it.elem) continue;
    for (const e of new Set(w.near)) { it.inf[e] = (it.inf[e] || 0) + soak; if (it.inf[e] >= INFUSE && !it.elem) { it.elem = e; it.inf = {}; dirty = true; s.events.push({ type: 'infuse', id: it.id, elem: e }); break; } }
  }
  if (dirty) refresh(s);
}
function rollItem(s, boss) {
  const rnd = s.rnd, keys = Object.keys(TYPES); let r = rnd() * keys.reduce((a, k) => a + TYPES[k].w, 0), type = keys[0];
  for (const k of keys) { r -= TYPES[k].w; if (r < 0) { type = k; break; } }
  const q = rnd(), L = (boss ? 0.15 : 0.02) * (1 + tal(s.g, 'legend')), rar = q < L ? 3 : boss ? (q < L + 0.45 ? 2 : 1) : q < L + 0.1 ? 2 : q < L + 0.4 ? 1 : 0;
  return makeItem(s.g, type, s.g.stage, rar, rnd);
}
// 沒養過（熟練度 0、沒浸染、沒花過材料）又沒上鎖的才能自動或一鍵分解
export const raised = i => mastery(i) > 0 || !!i.elem || !!i.paid;
const expendable = i => !i.lock && !raised(i);
export const gainMat = (g, it) => Math.ceil(salvageValue(it) * (1 + 0.5 * tal(g, 'mat')));
export const dropRate = g => DROP + 0.03 * tal(g, 'drop');
export function addDrop(s, it) {
  const g = s.g; if (it.rar === 3) g.perm.codex[it.type] = true; if (it.rar < g.auto) { const mat = gainMat(g, it); g.mat += mat; return { it, kept: false, lost: it, mat, auto: true }; }
  g.stash.push(it); if (g.stash.length <= STASH) return { it, kept: true };
  const same = {}; for (const i of g.stash) same[i.type] = (same[i.type] || 0) + 1; // 同種越多越不值得留
  const keep = i => score(i, g.best) / Math.sqrt(same[i.type]), top = g.stash.length > STASH_RARE ? 3 : 2; // 傳說永遠不自動分解；稀有放得下 60 件
  const worst = g.stash.filter(i => expendable(i) && i.rar < top).sort((a, b) => keep(a) - keep(b))[0]; if (!worst) return { it, kept: true };
  g.stash.splice(g.stash.indexOf(worst), 1); const mat = gainMat(g, worst); g.mat += mat;
  return { it, kept: worst !== it, lost: worst, mat };
}
function hurt(s, m, d) { m.hp -= d; }
const heal = (s, v) => { const over = s.hp + v - s.st.hp; s.hp = Math.min(s.st.hp, s.hp + v); if (over > 0 && s.st.shield) s.shield = Math.min(s.st.hp * 0.3, s.shield + over); };
function attack(s, w, k = 1, extra = false) {
  const front = s.mobs.filter(m => m.hp > 0 && m.x <= w.range).sort((a, b) => a.x - b.x); if (!front.length) return false;
  const crit = s.rnd() < w.crit, base = w.dmg * k * (crit ? 2 : 1) * (1 + s.st.helm * (1 - Math.max(0, s.hp) / s.st.hp)), hits = [], c = extra ? 0 : (s.cnt[w.id] = (s.cnt[w.id] || 0) + 1);
  const land = (m, d) => { hurt(s, m, d); m.burn += d * 0.25 * w.el.fire; m.poison += d * 0.35 * w.poison; if (w.el.ice) m.slow = 2; if (w.exec && m.hp > 0 && m.hp < m.max * (m.boss ? 0.1 : 0.25)) { m.hp = 0; s.events.push({ type: 'exec', m }); } hits.push({ m, d }); };
  if (w.freeze && c && c % 5 === 0) { front[0].ice = front[0].boss ? 0.4 : 1; s.events.push({ type: 'freeze', m: front[0] }); }
  land(front[0], base); if (w.splash) for (const m of s.mobs) if (m !== front[0] && m.hp > 0) land(m, base * w.splash);
  let chain = null; if (w.el.bolt && s.rnd() < 0.35 * w.el.bolt) { chain = s.mobs.find(m => m !== front[0] && m.hp > 0) || front[0]; for (const m of w.boltAll ? s.mobs : [chain]) hurt(s, m, base * 0.7); }
  if (w.leech) heal(s, w.leech * k * s.st.hp);
  s.events.push({ type: 'fire', id: w.id, item: w.type, crit, hits, chain, el: w.el, poison: w.poison }); if (w.twice && c && c % 4 === 0) attack(s, w, k, true); return true;
}
function endStage(s) {
  const g = s.g, n = g.stage, first = n >= g.best; s.wave = 0; s.hum = 0; s.hp = Math.min(s.st.hp, s.hp + s.st.hp * 0.35); s.events.push({ type: 'clear', n });
  if (s.noProgress) return;
  if (isBoss(n) && first && g.size < maxSize(g)) { grow(g); refresh(s); s.events.push({ type: 'grow', n: board(g).n }); }
  if (g.failed) return; // 練功中：同一層重複打
  g.stage++; if (g.stage > g.best) { g.best = g.stage; g.perm.top = Math.max(g.perm.top, g.best); refresh(s); } s.events.push({ type: 'stage', n: g.stage });
}
function defeat(s) {
  const g = s.g; s.events.push({ type: 'defeat', n: g.stage });
  if (!s.noProgress && g.stage > 1) { g.failed = Math.max(g.failed, g.stage); g.failPow = s.st.power; g.stage = Math.max(1, g.stage - 1); }
  s.mobs = []; s.wave = 0; s.gap = 1.5; s.hp = s.st.hp; s.farmT = 0; s.hum = s.shield = 0;
}
export function challenge(s) { const g = s.g; if (!g.failed) return false; g.stage = g.failed; g.failed = 0; s.mobs = []; s.wave = 0; s.gap = 0.5; s.hp = s.st.hp; s.farmT = 0; s.events.push({ type: 'stage', n: g.stage }); return true; }
// 轉生後，歷史最高層一半以內的層數只要打 3 波
export const wavesOf = g => g.perm.n && g.stage <= g.perm.top / 2 ? (tal(g, 'rush') ? 2 : 3) : WAVES;
export function step(s) {
  const dt = 1 / HZ, g = s.g;
  s.xpT = (s.xpT || 0) + dt; if (s.xpT >= 1) { s.xpT -= 1; gainXp(s, 1); }
  if (g.failed && !s.noProgress) { s.farmT += dt; if (s.farmT > 180 || (s.farmT > 5 && s.st.power > g.failPow * 1.12)) { challenge(s); s.events.push({ type: 'retry' }); return; } }
  if (!s.mobs.length) { if ((s.gap -= dt) > 0) return; spawn(s); s.gap = 0.4; }
  s.t += dt;
  const ring = [];
  for (const w of s.st.items) {
    if ((s.cd[w.id] -= dt * (1 + 0.05 * s.hum)) > 0) continue;
    if (w.type === 'vial') { heal(s, w.heal * s.st.hp); s.events.push({ type: 'heal', id: w.id }); s.cd[w.id] = w.cd; }
    else if (w.type === 'bell') { if (s.mobs.some(m => m.x <= 2)) { ring.push(w); s.cd[w.id] = w.cd; } else s.cd[w.id] = 0; }
    else s.cd[w.id] = attack(s, w) ? w.cd : 0;
  }
  s.ripT -= dt; for (const b of ring) { s.events.push({ type: 'bell', id: b.id }); if (s.byId.get(b.id).rar === 3) s.hum = Math.min(10, s.hum + 1); for (const id of b.ring) attack(s, s.st.items.find(w => w.id === id), b.pow); }
  const rage = s.t > RAGE ? 1 + (s.t - RAGE) * 0.15 : 1; if (rage > 1 && !s.raged) s.events.push({ type: 'rage' }); s.raged = rage > 1;
  s.mobs.sort((a, b) => a.x - b.x).forEach((m, i) => { m.stop = 1.6 + i * 0.9; }); // 前排倒下，後排要補上來
  for (const m of s.mobs) {
    for (const k of ['burn', 'poison']) if (m[k] > 0) { const d = Math.min(m[k], Math.max(m[k] * dt / 1.5, m.max * 0.0005)); m[k] -= d; m.hp -= d; }
    if (m.hp <= 0) continue; if ((m.ice -= dt) > 0) continue;
    const slow = m.slow > 0 ? 0.75 : 1; m.slow -= dt;
    if (m.x > m.stop) { m.x -= m.spd * dt * slow; continue; }
    if ((m.next -= dt * slow) > 0) continue; m.next = m.cd;
    if (s.rnd() < s.st.block) { s.events.push({ type: 'block', m }); if (s.ripT <= 0) for (const r of s.st.riposte) { s.ripT = 0.5; for (const id of r.ids) attack(s, s.st.items.find(w => w.id === id), 1, true); } continue; }
    const d = m.atk * rage * s.st.dr, soak = Math.min(s.shield, d); s.shield -= soak; s.hp -= d - soak; s.events.push({ type: 'hurt', m, d });
    if (s.st.thorns) hurt(s, m, d * s.st.thorns);
  }
  if (s.st.explode) for (const m of [...s.mobs]) if (m.hp <= 0 && m.burn > 0 && !m.boom) { m.boom = true; s.events.push({ type: 'boom', m }); for (const o of s.mobs) if (o !== m && o.hp > 0) o.hp -= m.max * 0.25; }
  for (const m of s.mobs) if (m.hp <= 0) {
    g.kills++; g.mat += 0.25 * GROW ** (g.stage - 1) * (m.boss ? 20 : 1) * (1 + 0.5 * tal(g, 'mat')); s.killed = (s.killed || 0) + 1; const drops = [];
    if (!s.noProgress) {
      const n = m.boss ? 2 : s.rnd() < dropRate(g) ? 1 : 0;
      for (let i = 0; i < n; i++) drops.push(addDrop(s, rollItem(s, m.boss)));
    }
    s.events.push({ type: 'kill', m, drops });
  }
  s.mobs = s.mobs.filter(m => m.hp > 0);
  if (s.hp <= 0) return defeat(s);
  if (!s.mobs.length) { s.wave++; if (isBoss(g.stage) || s.wave >= wavesOf(g)) endStage(s); }
}

// 拖到 (cx, cy) 時，若那格是同形狀的裝備，回傳對齊它所需的方向與抓取格；否則 null
export function snap(g, it, cx, cy, r = it.r) {
  const o = g.bag.find(b => b.id !== it.id && cellsOf(b).some(([a, q]) => b.x + a === cx && b.y + q === cy)); if (!o) return null;
  const k = [r, o.r, 0, 1, 2, 3].find(v => shape(it, v) === shape(o)); if (k === undefined) return null;
  return { r: k, cell: cellsOf(it, k).findIndex(([a, q]) => o.x + a === cx && o.y + q === cy) };
}
// 單件裝備的效果數值；不在背包裡的，不計位置詞綴
export const effectOf = (g, st, it) => st.eff[it.id] || { ...compute({ ...g, bag: [{ ...it, x: 0, y: 0, r: 0, aff: it.aff.filter(a => !AFFIX[a.k].pos) }] }).eff[it.id], act: null };

// ---------- 換裝比較 ----------
const shape = (it, r) => cellsOf(it, r).map(String).sort().join('|');
// 把 it 原地換到背包裡同形狀裝備的位置，各會變成怎樣；依戰力由高到低
export function swaps(g, it, sameType = false) {
  return g.bag.filter(o => o.id !== it.id && (!sameType || o.type === it.type)).flatMap(o => {
    const r = [o.r, 0, 1, 2, 3].find(k => shape(it, k) === shape(o)); if (r === undefined) return [];
    return [{ o, x: o.x, y: o.y, r, st: compute({ ...g, ...layoutWith(g, it, o.x, o.y, r) }) }];
  }).sort((a, b) => b.st.power - a.st.power);
}

// 原地換掉同形狀的裝備後，戰力會不會提升 2% 以上；同一種擺法只算一次
const memo = new WeakMap();
export function better(s, it) { let m = memo.get(s.st); if (!m) memo.set(s.st, m = new Map()); if (!m.has(it.id)) m.set(it.id, swaps(s.g, it)[0]?.st.power > s.st.power * 1.02); return m.get(it.id); }
// 武器、防具有空位可以直接放
export function hasRoom(g, it) { if (!scaled(it)) return false; const { W, H } = board(g); for (let r = 0; r < 4; r++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fits(g, it, x, y, r) && !overlaps(g, it, x, y, r).length) return true; return false; }

// ---------- 裝備操作 ----------
export function salvage(s, id) { const g = s.g, i = g.stash.findIndex(o => o.id === id); if (i < 0 || g.stash[i].lock) return 0; const v = gainMat(g, g.stash[i]); g.stash.splice(i, 1); g.mat += v; return v; }
export const junk = (s, rar) => s.g.stash.filter(i => expendable(i) && i.rar <= rar && !better(s, i));
export function salvageBelow(s, rar) { const ids = junk(s, rar).map(i => i.id); return { n: ids.length, mat: ids.reduce((a, id) => a + salvage(s, id), 0) }; }
export const canUpgrade = (g, it) => scaled(it) && it.ilvl < g.best;
export function upgrade(s, id) { const it = find(s.g, id); if (!it || !canUpgrade(s.g, it) || s.g.mat < upgradeCost(it)) return false; s.g.mat -= upgradeCost(it); it.ilvl++; it.paid = true; refresh(s); return true; }
// 目前材料最多能升到幾級、共花多少
export function upgradePlan(g, it) { let to = it.ilvl, cost = 0; while (to < g.best) { const c = upgradeCost({ ...it, ilvl: to }); if (cost + c > g.mat) break; cost += c; to++; } return { to, cost }; }
// 付錢洗出一組新詞綴，但先不套用，由玩家決定留舊或換新
export function rollOffer(s, id) { const it = find(s.g, id); if (!it || !it.rar || s.g.mat < rerollCost(it)) return null; s.g.mat -= rerollCost(it); it.paid = true; return rollAffixes(it.type, it.rar, s.rnd); }
export function setAffixes(s, id, aff) { const it = find(s.g, id); if (!it) return false; it.aff = aff; refresh(s); return true; }
// from 消失，一半熟練度給 to；from 裝在背包、to 在暫存區時，to 直接補進原位
export function inherit(s, from, to) {
  const g = s.g, a = find(g, from), b = find(g, to); if (!a || !b || a === b || a.type !== b.type || a.lock) return false;
  b.xp += a.xp / 2; b.used = true; const fill = g.bag.includes(a) && g.stash.includes(b); b.paid = true;
  g.bag = g.bag.filter(i => i !== a); g.stash = g.stash.filter(i => i !== a && !(fill && i === b)); if (fill) g.bag.push(Object.assign(b, { x: a.x, y: a.y, r: a.r })); refresh(s); return true;
}

// ---------- 轉生 ----------
export const keepLimit = g => Math.min(4, 1 + (g.perm.n >> 1));
export const pickCount = best => 1 + Math.max(0, Math.floor((best - REBIRTH) / 15));
export const shapesFor = n => Object.keys(SHAPES).filter(k => SHAPES[k].need <= n);
function talentOptions(g, rnd) { const pool = Object.keys(TALENTS).filter(k => tal(g, k) < TALENTS[k].max), out = []; while (out.length < 3 && pool.length) out.push(pool.splice((rnd() * pool.length) | 0, 1)[0]); return out; }
// 帶走 keep 指定的裝備（等級回 1，熟練度、浸染、詞綴都在），其餘重來
export function rebirth(s, keep, shapeKey) {
  const g = s.g; if (g.best < REBIRTH || keep.length > keepLimit(g) || !shapesFor(g.perm.n + 1).includes(shapeKey)) return false;
  const kept = keep.map(id => find(g, id)); if (kept.includes(undefined) || new Set(keep).size !== keep.length) return false;
  for (const i of [...g.bag, ...g.stash]) if (i.rar === 3) g.perm.codex[i.type] = true;
  const n = newGame(), base = g.nextId, count = pickCount(g.best); for (const i of [...n.bag, ...n.stash]) i.id += base;
  Object.assign(n, { nextId: base + n.nextId, auto: g.auto, sort: g.sort, shape: shapeKey, perm: { ...g.perm, n: g.perm.n + 1, top: Math.max(g.perm.top, g.best), picks: [...g.perm.picks] } });
  n.size = Math.min(maxSize(n), tal(g, 'room')); const sword = n.bag[0]; n.bag = [];
  for (const i of [...kept, sword]) { const it = { ...i, ilvl: 1, r: 0 }; delete it.x; delete it.y; const spot = spotFor(n, it); if (spot) n.bag.push(Object.assign(it, spot, { used: true })); else n.stash.push(it); }
  for (let i = 0; i < count; i++) n.perm.picks.push(null);
  for (const k of Object.keys(g)) delete g[k]; Object.assign(g, n); nextPick(s);
  Object.assign(s, { mobs: [], wave: 0, gap: 1, farmT: 0, hum: 0, shield: 0, cnt: {}, cd: {}, st: null }); refresh(s); s.hp = s.st.hp; return true;
}
function spotFor(g, it) { const { W, H } = board(g); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fits(g, it, x, y, 0) && !overlaps(g, it, x, y, 0).length) return { x, y }; return null; }
// 天賦一次抽一組，選完才抽下一組；選項存進存檔，重整也不會變
function nextPick(s) { const p = s.g.perm.picks; if (p.length && !p[0]) p[0] = talentOptions(s.g, s.rnd); }
export function chooseTalent(s, i) { const p = s.g.perm.picks, k = p[0]?.[i]; if (!k) return null; s.g.perm.tal[k] = tal(s.g, k) + 1; p.shift(); nextPick(s); if (k === 'room' && s.g.best === 1 && s.g.size < maxSize(s.g)) grow(s.g); refresh(s); return k; }

// ---------- 離線 ----------
export function offline(s, sec) {
  sec = Math.min(sec, OFFLINE_MAX); const g = s.g, probe = createSim(structuredClone(g), 99); probe.noProgress = true; probe.killed = 0;
  // 沒在練功時，目前這層可能還打不過，用前一層估比較保守
  if (!g.failed) probe.g.stage = Math.max(1, g.stage - 1); if (isBoss(probe.g.stage)) probe.g.stage = Math.max(1, probe.g.stage - 1);
  const stage = probe.g.stage, m0 = probe.g.mat; for (let i = 0; i < 120 * HZ; i++) { step(probe); probe.events.length = 0; }
  const kills = Math.floor(probe.killed / 120 * sec), mat0 = g.mat; g.mat += (probe.g.mat - m0) / 120 * sec; g.kills += kills;
  const lv = new Map(g.bag.map(i => [i.id, mastery(i)])), el = new Set(g.bag.filter(i => i.elem).map(i => i.id));
  gainXp(s, sec); s.events.length = 0;
  const keep = g.stage; g.stage = stage; const n = Math.floor(kills * dropRate(g)), before = new Set(g.stash.map(i => i.id)); for (let i = 0; i < n; i++) addDrop(s, rollItem(s, false)); g.stage = keep;
  return { sec, kills, drops: n, kept: g.stash.filter(i => !before.has(i.id)).length, mat: g.mat - mat0, levels: g.bag.reduce((a, i) => a + mastery(i) - lv.get(i.id), 0), infused: g.bag.filter(i => i.elem && !el.has(i.id)).map(i => ({ type: i.type, elem: i.elem })) };
}
