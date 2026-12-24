// 純遊戲規則：不碰畫面。s.g 是要存檔的進度，其餘是當下戰鬥狀態。
export const HZ = 30;
const DT = 1 / HZ;

// ---------- 武器 ----------
// dps：單把每秒傷害；w：重量。四種的打法不同，見 fight()
export const TYPES = [
  { id: 'sword', name: '劍', dps: 1.5, w: 1, how: '貼身旋轉，砍周圍所有怪' },
  { id: 'bow', name: '弓', dps: 2.2, w: 0.7, how: '遠距離射最近的怪' },
  { id: 'staff', name: '法杖', dps: 1.5, w: 0.8, how: '在怪群中引爆範圍魔法' },
  { id: 'hammer', name: '槌', dps: 1.2, w: 1.6, how: '震地打全場，對王 3 倍' },
  { id: 'spear', name: '長槍', dps: 2, w: 1.2, how: '刺出一直線，貫穿路徑上所有怪', at: 8 },
  { id: 'bomb', name: '炸彈', dps: 1.8, w: 1.1, how: '丟向最遠的怪，炸一大片', at: 15 },
  { id: 'orb', name: '雷珠', dps: 1.7, w: 0.6, how: '電流在怪之間連跳 6 隻', at: 25 },
];
export const unlocked = (g, t) => Math.max(g.top, g.best) >= (TYPES[t].at || 1);
export const TIERS = ['木', '鐵', '鋼', '金', '晶', '龍', '星', '神', '虛空', '創世'];
// 10 把合成 1 把：總傷害剩八成、重量剩四成。合成是減重手段，不是變強手段，身上掛越多越好
export const TIER_DMG = 8, TIER_W = 4, MERGE = 10;
export const tierName = t => TIERS[t] || `創世+${t - TIERS.length + 1}`;
// 同一種武器累積到這些數量，該種武器傷害各 ×1.5（合成後不會倒退，以最高紀錄計）
export const MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 100000];

// ---------- 升級 ----------
const bundle = l => Math.floor(1.6 ** l + l * 0.5);
export const UPGRADES = [
  { id: 'dmg', name: '磨刀', cost: 10, mul: 1.55, max: 999, desc: l => `所有武器傷害 ×${(1.25 ** l).toFixed(2)}` },
  { id: 'str', name: '力氣', cost: 15, mul: 1.6, max: 999, desc: l => `可負重 ×${(1.5 ** l).toFixed(1)}` },
  { id: 'drop', name: '撿破爛', cost: 25, mul: 1.9, max: 15, desc: l => `掉武器機率 ${Math.round((0.25 + 0.05 * l) * 100)}%` },
  { id: 'horde', name: '引怪', cost: 40, mul: 2, max: 15, desc: l => `怪物數量 +${20 * l}%` },
  { id: 'haste', name: '手速', cost: 60, mul: 2.2, max: 15, desc: l => `攻擊速度 +${10 * l}%` },
  { id: 'crit', name: '會心', cost: 120, mul: 2.3, max: 15, desc: l => `${4 * l}% 機率 5 倍傷害` },
  { id: 'gold', name: '貪財', cost: 80, mul: 2.4, max: 999, desc: l => `金幣 ×${(1.3 ** l).toFixed(2)}` },
  { id: 'multi', name: '整捆撿', cost: 50, mul: 2.3, max: 40, desc: l => `每次掉落 ${bundle(l)} 把武器` },
  { id: 'auto', name: '自動合成', cost: 600, mul: 1, max: 1, desc: l => (l ? '重到剩一半速度時，自動合成最低階的武器' : '未啟用') },
];
export const costOf = (u, l) => Math.ceil(u.cost * u.mul ** l);

// ---------- 奇物：打倒王三選一（本輪有效）；熔煉時三選一成為永久刻印。可重複疊加 ----------
export const RELICS = [
  { id: 'corpse', name: '屍爆', desc: '怪死掉會爆炸，傷害附近的怪，可以連鎖' },
  { id: 'storm', name: '天雷', desc: '每 2 秒降下落雷，劈 5 隻怪' },
  { id: 'clone', name: '影武者', desc: '多一個影子陪你打，所有傷害 ×1.6' },
  { id: 'giant', name: '巨大化', desc: '小怪變大，血 2 倍，金幣和掉落 3 倍' },
  { id: 'swarm', name: '百鬼夜行', desc: '怪物數量加倍' },
  { id: 'mad', name: '負重狂', desc: '超重不再是壞事：越重傷害越高，最多 +300%' },
  { id: 'belt', name: '巨人腰帶', desc: '可負重 ×3' },
  { id: 'magnet', name: '複製磁鐵', desc: '撿到的武器數量 ×2' },
  { id: 'midas', name: '點金手', desc: '金幣 ×3' },
  { id: 'rage', name: '狂暴', desc: '攻擊速度 ×1.5' },
  { id: 'blades', name: '劍舞', desc: '劍傷害 ×2.5，攻擊範圍 +40%' },
  { id: 'volley', name: '萬箭齊發', desc: '弓和長槍傷害 ×2.5' },
  { id: 'arcane', name: '大法陣', desc: '法杖和雷珠傷害 ×2.5，法杖範圍 +40%' },
  { id: 'quake', name: '天崩地裂', desc: '槌和炸彈傷害 ×2.5，槌擊讓怪停住 1 秒' },
];
export const relic = (g, id) => (g.relics[id] || 0) + (g.perma[id] || 0);
function offer(s, perm) {
  const pool = RELICS.map(r => r.id), opts = [];
  while (opts.length < 3) opts.push(pool.splice(Math.floor(s.rand() * pool.length), 1)[0]);
  s.g.picks.push({ perm, opts });
}
export function choose(s, i) {
  const p = s.g.picks[0], id = p?.opts[i]; if (!id) return null;
  const to = p.perm ? s.g.perma : s.g.relics; to[id] = (to[id] || 0) + 1; s.g.picks.shift(); refresh(s);
  return { id, perm: p.perm };
}

// ---------- 怪物 ----------
export const MONSTERS = [
  { name: '史萊姆', hp: 1, v: 1.2 }, { name: '蝙蝠', hp: 0.6, v: 3.2 }, { name: '毒菇', hp: 1.3, v: 0.6 },
  { name: '骷髏兵', hp: 1.6, v: 1.6 }, { name: '石像怪', hp: 2.6, v: 0.4 },
  { name: '寶箱怪', hp: 7, v: 4 }, // 隨機出現，會逃走
];
export const BOSSES = [{ name: '史萊姆王', kind: 0 }, { name: '骷髏將軍', kind: 3 }, { name: '石魔', kind: 4 }];
export const bossOf = stage => BOSSES[(stage / 10 - 1) % BOSSES.length];
export const CHEST = 5, CHEST_LIFE = 14;
export const KILLS = 14, BOSS_TIME = 30, PRESTIGE_STAGE = 20;
export const isBoss = stage => stage % 10 === 0;
export const hpOf = stage => 6 * 1.65 ** (stage - 1) * 1.007 ** ((stage - 1) ** 2);
export const goldOf = stage => 2 * 1.3 ** (stage - 1);

// ---------- 存檔結構 ----------
export const newGame = () => ({
  stage: 1, best: 1, top: 1, kills: 0, gold: 0, up: {}, souls: 0, melts: 0, time: 0, total: 0,
  bag: TYPES.map((_, i) => (i ? [] : [1])), peak: TYPES.map((_, i) => (i ? 0 : 1)), failed: 0,
  relics: {}, perma: {}, picks: [],
});
// 讀取舊版存檔：補上新武器欄位，並補發以前熔煉沒拿到的刻印
function upgrade(s) {
  const g = s.g; while (g.bag.length < TYPES.length) g.bag.push([]); while (g.peak.length < TYPES.length) g.peak.push(0);
  if (g.v !== 2) { for (let i = g.v ? 0 : Math.min(5, g.melts); i > 0; i--) offer(s, true); g.v = 2; }
}
export const lv = (g, id) => g.up[id] || 0;
export const countOf = (g, t) => g.bag[t].reduce((n, c) => n + (c || 0), 0);
export const totalWeapons = g => TYPES.reduce((n, _, t) => n + countOf(g, t), 0);
export const milestoneOf = n => MILESTONES.filter(m => n >= m).length;
export const heirloom = souls => 1 + 0.3 * souls;
export const heirCap = souls => 1 + 0.2 * souls;
export const HEIR_EVERY = 2.5; // 傳家寶每隔幾秒橫掃全場一次

export function stats(g) {
  const r = id => relic(g, id), KIND = ['blades', 'volley', 'arcane', 'quake', 'volley', 'quake', 'arcane'];
  const base = TYPES.map((T, t) => g.bag[t].reduce((n, c, i) => n + (c || 0) * TIER_DMG ** i, 0) * T.dps * 1.5 ** milestoneOf(g.peak[t]) * 2.5 ** r(KIND[t]));
  const weight = TYPES.reduce((n, T, t) => n + g.bag[t].reduce((k, c, i) => k + (c || 0) * TIER_W ** i, 0) * T.w, 0);
  const cap = 25 * 1.5 ** lv(g, 'str') * heirCap(g.souls) * 3 ** r('belt');
  const slow = Math.min(1, cap / weight); // 超重後，多撿的武器會被變慢抵銷，逼你練力氣或合成
  const all = 1.25 ** lv(g, 'dmg') * heirloom(g.souls) * 1.6 ** r('clone') * (1 + r('mad') * 0.75 * Math.min(4, Math.max(0, weight / cap - 1)));
  const pow = base.map(p => p * all);
  const haste = (1 + 0.1 * lv(g, 'haste')) * 1.5 ** r('rage') * slow, crit = 0.04 * lv(g, 'crit');
  const dps = pow.map(p => p * haste * (1 + crit * 4));
  return {
    heir: g.souls ? 15 * g.souls ** 1.5 * 1.25 ** lv(g, 'dmg') : 0, // 傳家寶自己的一擊，不靠身上的武器
    pow, weight, cap, slow, haste, crit, dps, total: dps.reduce((a, b) => a + b, 0),
    bossDps: dps.reduce((a, b) => a + b, 0) + dps[3] * 2,
    corpse: 0.3 * r('corpse'), storm: r('storm'), giant: r('giant'), stun: r('quake') > 0, nova: 4 * 1.4 ** r('arcane'),
    drop: 0.25 + 0.05 * lv(g, 'drop'), multi: bundle(lv(g, 'multi')) * 2 ** r('magnet'), rate: 1.5 * (1 + 0.2 * lv(g, 'horde')) * 2 ** r('swarm'),
    gold: 1.3 ** lv(g, 'gold') * heirloom(g.souls) * 3 ** r('midas'), reach: (2.8 + Math.min(5, Math.log10(1 + countOf(g, 0)) * 1.5)) * 1.4 ** r('blades'),
  };
}

export function mulberry(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function createSim(g = newGame(), seed = 1) {
  const s = { g, rand: mulberry(seed), mobs: [], id: 0, spawn: 0.3, cd: [0, 0, 0.6, 1.2, 0.3, 0.9, 0.5], bossT: 0, heirCd: 1, stormCd: 1, chestCd: 25, events: [], t: 0, earned: 0, found: 0, walk: 1 };
  upgrade(s); refresh(s); return s;
}
const refresh = s => { s.st = stats(s.g); };

function addWeapon(s, type, tier, n) {
  const g = s.g;
  for (let i = g.bag[type].length; i <= tier; i++) g.bag[type][i] = 0;
  g.bag[type][tier] += n; g.total += n; s.found += n;
  const now = countOf(g, type), before = milestoneOf(g.peak[type]);
  if (now > g.peak[type]) g.peak[type] = now;
  if (milestoneOf(g.peak[type]) > before) s.events.push({ type: 'milestone', weapon: type, n: MILESTONES[milestoneOf(g.peak[type]) - 1] });
}
export const baseTier = stage => Math.floor((stage - 1) / 25);

// 合成：某一種武器最低階的 10 把變 1 把高一階
export function merge(s, type) {
  const b = s.g.bag[type], i = b.findIndex(c => c >= MERGE);
  if (i < 0) return false;
  b[i] -= MERGE; b[i + 1] = (b[i + 1] || 0) + 1;
  refresh(s); return true;
}
// 按一次只合目前最低的那一階，而且減到不超重就停，保住身上的數量
export function slim(s, type) {
  const b = s.g.bag[type], i = b.findIndex(c => c >= MERGE); let n = 0;
  while (i >= 0 && b[i] >= MERGE && s.st.weight > s.st.cap) { merge(s, type); n++; }
  return n;
}
const OVER = 2; // 負重超過這個倍數才自動合成，平常留著大量武器才好看
export const canSlim = (s, type) => s.st.weight > s.st.cap && s.g.bag[type].some(c => c >= MERGE);

export function buy(s, id) {
  const u = UPGRADES.find(x => x.id === id), l = lv(s.g, id), c = costOf(u, l);
  if (l >= u.max || c > s.g.gold) return false;
  s.g.gold -= c; s.g.up[id] = l + 1; refresh(s); return true;
}

// ---------- 重生 ----------
export const soulsFor = best => (best < PRESTIGE_STAGE ? 0 : Math.floor(((best - 10) / 5) ** 1.3));
export function melt(s) {
  const g = s.g, n = soulsFor(g.best);
  if (!n) return 0;
  const keep = { souls: g.souls + n, melts: g.melts + 1, time: g.time, total: g.total, top: g.top, perma: g.perma, picks: g.picks.filter(p => p.perm), v: g.v };
  Object.assign(g, newGame(), keep);
  s.mobs = []; s.bossT = 0; s.spawn = 1; offer(s, true); refresh(s);
  return n;
}

// ---------- 關卡 ----------
function gotoStage(s, n) {
  const g = s.g, had = TYPES.map((_, t) => unlocked(g, t)); g.stage = n; g.kills = 0; g.best = Math.max(g.best, n); g.top = Math.max(g.top, n);
  TYPES.forEach((_, t) => { if (!had[t] && unlocked(g, t)) s.events.push({ type: 'unlock', weapon: t }); });
  s.mobs = isBoss(n) ? [] : s.mobs.filter(m => m.chest && m.hp > 0 && !m.dead); // 寶箱怪不會因為過關就消失
  s.spawn = 0.5; s.bossT = isBoss(n) ? BOSS_TIME : 0;
  if (isBoss(n)) {
    const hp = hpOf(n) * 45;
    s.mobs.push({ id: ++s.id, kind: bossOf(n).kind, boss: true, hp, max: hp, x: 15, z: 0, v: 3 });
  }
  s.events.push({ type: 'stage', n });
}
export function challenge(s) { if (s.g.failed) { const n = s.g.failed; s.g.failed = 0; gotoStage(s, n); } }

function kill(s, m) {
  const g = s.g, st = s.st, fat = m.boss || m.chest ? 1 : 3 ** st.giant, gold = goldOf(g.stage) * st.gold * (m.boss ? 30 : m.chest ? 15 : fat);
  g.gold += gold; s.earned += gold;
  const drops = [], tier = baseTier(g.stage), open = TYPES.map((_, t) => t).filter(t => unlocked(g, t)), many = m.boss ? 8 : m.chest ? 6 : 1, n = Math.floor(st.multi * fat);
  for (let i = many; i > 0; i--) if (many > 1 || s.rand() < st.drop) {
    const type = open[Math.floor(s.rand() * open.length)], t = tier + (s.rand() < (many > 1 ? 0.25 : 0.04) ? 1 : 0);
    addWeapon(s, type, t, n); drops.push({ type, tier: t, n });
  }
  if (drops.length) {
    if (lv(g, 'auto')) autoMerge(s);
    refresh(s);
  }
  s.events.push({ type: 'kill', m, gold, drops });
  if (m.boss) { offer(s, false); gotoStage(s, g.stage + 1); return; }
  if (m.chest) return;
  if (st.corpse) { s.events.push({ type: 'corpse', m }); for (const o of s.mobs) if (o !== m && o.hp > 0 && Math.hypot(o.x - m.x, o.z - m.z) < 3.6) hit(s, o, m.max * st.corpse, 5); }
  if (++g.kills >= KILLS) {
    if (g.failed && g.stage + 1 === g.failed) g.kills = 0; // 卡王：留在前一關練
    else gotoStage(s, g.stage + 1);
  }
}
function autoMerge(s) {
  for (let guard = 0; guard < 50; guard++) {
    const st = stats(s.g); if (st.weight <= st.cap * OVER) return;
    let pick = -1, low = 99;
    s.g.bag.forEach((b, t) => { const i = b.findIndex(c => c >= MERGE); if (i >= 0 && i < low) { low = i; pick = t; } });
    if (pick < 0) return;
    merge(s, pick); s.events.push({ type: 'merge', weapon: pick, tier: low + 1 });
  }
}

const dist = m => Math.hypot(m.x, m.z);
function hit(s, m, dmg, src) {
  if (m.hp <= 0) return;
  const crit = s.st.crit > 0 && s.rand() < s.st.crit;
  if (crit) dmg *= 5;
  m.hp -= dmg; m.flash = s.t;
  s.events.push({ type: 'hit', m, dmg, crit, src });
}
// 每種武器有自己的節奏；傷害 = 每秒傷害 × 間隔
const EVERY = [0.25, 0.4, 1.6, 2.4, 0.9, 1.9, 0.8];
function fight(s) {
  const st = s.st;
  if (st.heir && (s.heirCd -= DT) <= 0) {
    const all = s.mobs.filter(m => m.hp > 0 && dist(m) < 15);
    if (all.length) { s.heirCd = HEIR_EVERY; s.events.push({ type: 'heir' }); for (const m of all) hit(s, m, st.heir, 4); }
  }
  if (st.storm && (s.stormCd -= DT) <= 0) {
    const all = s.mobs.filter(m => m.hp > 0 && dist(m) < 17);
    if (all.length) { s.stormCd = 2; for (let i = 0; i < 5 && all.length; i++) { const m = all.splice(Math.floor(s.rand() * all.length), 1)[0]; s.events.push({ type: 'storm', m }); hit(s, m, st.total * 0.8 * st.storm, 6); } }
  }
  for (let t = 0; t < TYPES.length; t++) {
    s.cd[t] -= DT * st.haste;
    if (s.cd[t] > 0 || !st.pow[t]) continue;
    const near = s.mobs.filter(m => m.hp > 0 && dist(m) < (t ? 17 : st.reach + (m.boss ? 1.5 : 0)));
    if (!near.length) { s.cd[t] = 0; continue; }
    s.cd[t] += EVERY[t];
    const dmg = st.pow[t] * EVERY[t];
    if (t === 0) for (const m of near) hit(s, m, dmg, 0);
    if (t === 1) {
      // 一輪箭雨：射死最近的，剩下的箭繼續射下一隻
      let left = dmg; near.sort((a, b) => dist(a) - dist(b));
      for (const m of near.slice(0, 12)) { const use = Math.min(left, m.hp); hit(s, m, use, 1); left -= use; if (left <= 0) break; }
    }
    if (t === 2) {
      const score = m => near.filter(o => Math.hypot(o.x - m.x, o.z - m.z) < st.nova).length;
      const c = near.slice(0, 20).reduce((a, b) => (score(b) > score(a) ? b : a));
      s.events.push({ type: 'nova', x: c.x, z: c.z, r: st.nova });
      for (const m of near) if (Math.hypot(m.x - c.x, m.z - c.z) < st.nova) hit(s, m, dmg, 2);
    }
    if (t === 3) { s.events.push({ type: 'quake' }); for (const m of near) { if (st.stun && !m.boss) m.stun = s.t + HZ; hit(s, m, dmg * (m.boss ? 3 : 1), 3); } }
    const close = () => near.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    if (t === 4) {
      const c = close(), d = dist(c) || 1, ux = c.x / d, uz = c.z / d; s.events.push({ type: 'spear', x: ux * 15, z: uz * 15 });
      for (const m of near) if (m.x * ux + m.z * uz > 0 && Math.abs(m.x * uz - m.z * ux) < (m.boss ? 3 : 1.3)) hit(s, m, dmg, 7);
    }
    if (t === 5) {
      const c = near.reduce((a, b) => (dist(b) > dist(a) ? b : a)); s.events.push({ type: 'bomb', x: c.x, z: c.z });
      for (const m of near) if (Math.hypot(m.x - c.x, m.z - c.z) < 3.8) hit(s, m, dmg, 8);
    }
    if (t === 6) {
      let c = close(); const rest = new Set(near), path = [];
      for (let k = 0; k < 6 && c; k++) { path.push(c); rest.delete(c); hit(s, c, dmg, 9); const from = c; c = [...rest].filter(m => Math.hypot(m.x - from.x, m.z - from.z) < 7).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0]; }
      s.events.push({ type: 'chain', path });
    }
  }
}

export function step(s) {
  s.events.length = 0; s.t++;
  const g = s.g; g.time += DT;
  if (!s.mobs.length && isBoss(g.stage) && !s.bossT) gotoStage(s, g.stage); // 讀檔時剛好在王關
  const walk = Math.min(1, s.st.slow ** 0.5), boss = s.mobs.find(m => m.boss);
  s.walk = boss && dist(boss) < 5 ? 0 : walk;
  if (!isBoss(g.stage)) {
    s.spawn -= DT * walk;
    if (s.spawn <= 0 && s.mobs.length < 70) {
      s.spawn += 1 / s.st.rate;
      const kinds = Math.min(5, 2 + Math.floor(g.stage / 4)), kind = Math.floor(s.rand() * kinds), hp = hpOf(g.stage) * MONSTERS[kind].hp * 2 ** s.st.giant;
      const a = (s.rand() - 0.5) * 2.4; // 多半從前方湧來
      s.mobs.push({ id: ++s.id, kind, boss: false, hp, max: hp, x: Math.cos(a) * 17, z: Math.sin(a) * 13, v: MONSTERS[kind].v });
    }
  }
  if (!isBoss(g.stage) && (s.chestCd -= DT) <= 0) {
    s.chestCd = 40 + s.rand() * 35; const hp = hpOf(g.stage) * MONSTERS[CHEST].hp;
    s.mobs.push({ id: ++s.id, kind: CHEST, boss: false, chest: true, life: CHEST_LIFE, hp, max: hp, x: 16, z: 5, v: 4 }); s.events.push({ type: 'chest' });
  }
  for (const m of s.mobs) {
    if (m.chest) { // 在前方來回跑，一直看得到；時間到就逃走
      m.life -= DT; const a = 0.1 + Math.cos((CHEST_LIFE - m.life) * 1.2) * 0.85, r = m.life > 1.5 ? Math.max(6, dist(m) - DT * 5) : dist(m) + DT * 12; m.x = Math.cos(a) * r; m.z = Math.sin(a) * r;
      if (m.life <= 0) { m.dead = true; s.events.push({ type: 'chestGone' }); } continue;
    }
    if (m.stun > s.t) continue;
    const d = dist(m), stop = m.boss ? 4.2 : 1.7 + (m.id % 5) * 0.25;
    if (d <= stop) continue;
    const v = (m.v + 2.6 * walk) * DT; m.x -= m.x / d * v; m.z -= m.z / d * v;
  }
  fight(s);
  const stage = g.stage;
  for (const m of s.mobs) if (m.hp <= 0 && !m.dead) { m.dead = true; kill(s, m); if (g.stage !== stage) break; }
  s.mobs = s.mobs.filter(m => !m.dead);
  if (isBoss(g.stage) && s.bossT > 0) {
    s.bossT -= DT;
    if (s.bossT <= 0) {
      g.failed = g.stage; g.failPow = s.st.bossDps; s.events.push({ type: 'bossFail', n: g.stage });
      gotoStage(s, g.stage - 1);
    }
  } else if (g.failed && s.st.bossDps > g.failPow * 1.4) { s.events.push({ type: 'retry' }); challenge(s); } // 變強四成就自動再挑戰
  return s;
}

// 離線收益：用目前效率估算，最多 8 小時、五成效率
export function offline(s, sec) {
  const g = s.g, t = Math.min(sec, 8 * 3600) * 0.5;
  // 打得動的速度與怪出現的速度，取較慢者
  const farm = isBoss(g.stage) ? g.stage - 1 : g.stage, kps = Math.min(s.st.rate * Math.sqrt(s.st.slow), s.st.total / (hpOf(farm) * 1.4));
  const kills = kps * t, gold = kills * goldOf(farm) * s.st.gold, n = Math.floor(kills * s.st.drop * s.st.multi);
  g.gold += gold;
  const open = TYPES.map((_, t) => t).filter(t => unlocked(g, t));
  open.forEach((t, i) => { const c = Math.floor(n / open.length) + (i < n % open.length ? 1 : 0); if (c) addWeapon(s, t, baseTier(farm), c); });
  if (lv(g, 'auto')) for (let i = 0; i < 400; i++) { const st = stats(g); if (st.weight <= st.cap * OVER) break; autoMerge(s); if (!g.bag.some(b => b.some(c => c >= MERGE))) break; }
  s.events.length = 0; refresh(s);
  return { gold, weapons: n, sec: Math.min(sec, 8 * 3600) };
}
