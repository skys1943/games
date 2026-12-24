// 〈殺一個，多一個〉規則層：純函式，不碰 DOM、不用 Math.random。
// 約定：army／king／foe 是 {spear,horse,bow}；before／after／survivors／gained／kingGain（preview 與 history）是總人數。
// event 的 lost／gained 是 {spear,horse,bow}；人數都是未放大的原始值，顯示時自行乘 MOONS 的 scale。

export const TYPES = ['spear', 'horse', 'bow'];
export const SIZES = ['small', 'mid', 'big'];
export const TYPE_NAMES = { spear: '槍兵', horse: '騎兵', bow: '弓兵' };
const BEATS = { spear: 'horse', horse: 'bow', bow: 'spear' };

export const RULES = {
  startArmy: 10,
  startKing: { spear: 4, horse: 4, bow: 3 },
  base: 10,
  growth: 1.34,
  sizes: { small: [0.45, 0.65], mid: [0.7, 0.9], big: [1.0, 1.3] },
  strong: 0.5,
  weak: 1.5,
  dig: 0.1,
  vanguardNights: [4, 7],
  vanguardShare: 0.4,
  lastNight: 10,
  traitFrom: 2,
  twinGain: 2,
  loyalPass: 3,
  traitSizes: { twin: ['small', 'mid'], loyal: ['small', 'mid'], rebel: ['big'] },
  soloShare: 0.8,
  tricolorShare: 0.15,
};

export const RELICS = {
  furnace: { name: '熔爐', desc: '收編 ×1.35，而且全變成這一戰的主力兵種', gain: 1.35 },
  solo: { name: '獨旗', desc: '一種兵占全軍八成以上時，敵戰力 ×0.5', foe: 0.5 },
  spite: { name: '逆骨', desc: '打剋你的敵群，收編 ×3', gain: 3 },
  pact: { name: '血契', desc: '戰損超過三成仍打贏敵群，收編 ×7', gain: 7, left: 0.7 },
  coffin: { name: '小棺', desc: '小群收編 ×3，大群收編減半', gain: 3, big: 0.5 },
  crown: { name: '飢餓王冠', desc: '收編 ×5（先鋒不算），放走的投靠國王 ×4', gain: 5, king: 4 },
  nail: { name: '弒君釘', desc: '先鋒與決戰時，敵方最多的兵種戰力 ×0.35', foe: 0.35 },
  oath: { name: '同袍誓', desc: '打跟主力同兵種的群，放走的少一半', king: 0.5, keep: 2 },
  banners: { name: '百面旗', desc: '換旗不限次數，換旗那一戰敵戰力 ×0.75；旗手照樣全滅', foe: 0.75 },
  shovel: { name: '掘墓鏟', desc: '每局兩次，打得過也能挖墳，兵力 ×3.5', digs: 2, dig: 2.5 },
  tricolor: { name: '三色冠', desc: '三種兵各占 15% 以上時，敵戰力 ×0.5（先鋒不算）', foe: 0.5 },
  knife: { name: '小刀', desc: '打最小的，最大那群不投靠；歸月時回來少四分之一', back: 0.75 },
};
/** 解鎖順序；前 RELIC_START 件一開始就有。 */
export const RELIC_ORDER = Object.keys(RELICS);
export const RELIC_START = 8;

export const TRAITS = {
  twin: { name: '雙魂', desc: '殺一個，多兩個' },
  loyal: { name: '死忠', desc: '放走一個，國王多三個' },
  rebel: { name: '叛軍', desc: '放走也不投靠國王' },
};
/** 打贏這群，我方多幾人。 */
export const killGain = (g) => (g.trait === 'twin' ? g.n * RULES.twinGain : g.n);
/** 放走這群，國王多幾人（只看特性）。遺物與血月的影響看 preview().passes。 */
export const passGain = (g) => (g.trait === 'rebel' ? 0 : g.trait === 'loyal' ? g.n * RULES.loyalPass : g.n);

const moon = (id, name, desc, extra) => ({
  id, name, desc, scale: 10 ** (id - 1), reversed: false, fog: false, levy: 0, finalMult: 1,
  returns: 0, streak: 1, vanguardNights: RULES.vanguardNights, vanguardShare: RULES.vanguardShare, hunt: false, keep: 0, startKing: RULES.startKing, ...extra,
});
/** returns：放走的人明晚以幾倍回來；streak：連兩夜打同兵種的收編倍率；hunt：先鋒只派國王最多的那種兵；
 * keep：沒打的留在原地，每夜長成幾倍，長得比我方多就投靠國王（0＝當晚就投靠）。 */
export const MOONS = [
  moon(1, '初月', '沒打的留在原地長大，長得比你多就投靠國王', { keep: 1.4, startKing: { spear: 25, horse: 25, bow: 25 }, finalMult: 8 }),
  moon(2, '歸月', '沒選的明晚加倍回來攔你；明晚是先鋒或決戰時，照樣投靠國王', { returns: 2, finalMult: 5 }),
  moon(3, '獵月', '第 3、6、9 夜都有先鋒，只派國王最多的那種兵', { hunt: true, vanguardNights: [3, 6, 9], vanguardShare: 0.6, finalMult: 5 }),
  moon(4, '連斬月', '連兩夜打同一種兵，收編 ×1.5', { streak: 1.5, finalMult: 4 }),
  moon(5, '終月', '歸月與連斬同時出現', { returns: 2, streak: 1.5, finalMult: 5.6 }),
];
/** rules:2 的初月：沒打的當晚就投靠國王。只給存檔裡的舊局打完。 */
const FIRST_MOON_V2 = moon(1, '初月', '沒有額外規則', { finalMult: 3.2 });
/** 沒有 rules 欄的舊局用這張表打完。 */
const OLD_MOONS = [
  moon(1, '初月', '沒有額外規則', {}),
  moon(2, '逆月', '相剋顛倒：騎剋槍、弓剋騎、槍剋弓', { reversed: true }),
  moon(3, '霧月', '明晚看不出哪一群大、哪一群小', { fog: true }),
  moon(4, '徵月', '國王每夜自己徵兵 3%', { levy: 0.03 }),
  moon(5, '終月', '霧與徵兵 3% 同時出現', { fog: true, levy: 0.03 }),
];
/** 該局適用的血月：看 state.rules 與 state.moon。 */
export function moonOf(state) {
  if (state?.rules === 2 && state.moon === 1) return FIRST_MOON_V2;
  const table = state?.rules >= 2 ? MOONS : OLD_MOONS;
  return table[state?.moon - 1] ?? table[0];
}
const has = (s, id) => s.relics?.includes(id) ?? false;
const mapTypes = (fn) => Object.fromEntries(TYPES.map((t) => [t, fn(t)]));
const empty = () => mapTypes(() => 0);
const add = (a, b) => mapTypes((t) => a[t] + b[t]);
const sub = (a, b) => mapTypes((t) => a[t] - b[t]);
const only = (type, n) => ({ ...empty(), [type]: n });

export const total = (army) => TYPES.reduce((s, t) => s + army[t], 0);
export const mainType = (army) => TYPES.reduce((best, t) => (army[t] > army[best] ? t : best));

/** 第三個參數傳 state：只有舊局的逆月需要。 */
export function multiplier(myType, foeType, state = null) {
  if (myType === foeType) return 1;
  return (BEATS[myType] === foeType) !== moonOf(state).reversed ? RULES.strong : RULES.weak;
}

/** 依各兵種比例把 amount 個整數分完（最大餘數法），總和必等於 amount。 */
export function apportion(army, amount) {
  const sum = total(army);
  if (!sum || amount <= 0) return empty();
  const out = mapTypes((t) => Math.floor((army[t] * amount) / sum));
  const rest = (t) => (army[t] * amount) % sum;
  const order = [...TYPES].sort((a, b) => rest(b) - rest(a));
  for (let i = 0, left = amount - total(out); i < left; i++) out[order[i]]++;
  return out;
}

// mulberry32：狀態是一個 32 位元整數，可直接存進 JSON
function roller(rng) {
  let s = rng >>> 0;
  return {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    state: () => s,
  };
}

function hashSeed(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

function rollGroups(rng, night) {
  const r = roller(rng);
  const sizes = [...SIZES];
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [sizes[i], sizes[j]] = [sizes[j], sizes[i]];
  }
  const base = RULES.base * RULES.growth ** (night - 1);
  const groups = TYPES.map((type, i) => {
    const [lo, hi] = RULES.sizes[sizes[i]];
    return { type, size: sizes[i], n: Math.max(1, Math.round(base * (lo + (hi - lo) * r.next()))), trait: null };
  });
  if (night >= RULES.traitFrom) {
    const pick = (list) => list[Math.floor(r.next() * list.length)];
    const trait = pick(Object.keys(TRAITS));
    const size = pick(RULES.traitSizes[trait]);
    groups.find((g) => g.size === size).trait = trait;
  }
  return { groups, rng: r.state() };
}

const phaseOf = (night, m) => (night >= RULES.lastNight ? 'final' : m.vanguardNights.includes(night) ? 'vanguard' : 'choose');
function vanguardOf(king, m) {
  if (!m.hunt) return apportion(king, Math.round(total(king) * m.vanguardShare));
  const type = mainType(king);
  return only(type, Math.round(king[type] * m.vanguardShare));
}
const levied = (king, rate) => (rate ? add(king, apportion(king, Math.round(total(king) * rate))) : king);
const times = (x) => `×${+x.toFixed(2)}`;
const boost = (id, kind, effect) => ({ id, text: `${RELICS[id].name} ${effect}`, kind });

/** 以 main 為主力對上 foe 的有效戰力，含遺物與決戰倍率；所有勝負判定都走這裡。s 需要 army、moon、relics、rules。 */
function strength(s, foe, main, kind) {
  let effective = TYPES.reduce((n, t) => n + foe[t] * multiplier(main, t, s), 0);
  const boosts = [];
  if (s.relics?.length) {
    const cut = (id) => { effective *= RELICS[id].foe; boosts.push(boost(id, 'foe', `敵 ${times(RELICS[id].foe)}`)); };
    if (kind !== 'fight' && has(s, 'nail') && total(foe)) {
      const top = mainType(foe);
      effective -= foe[top] * multiplier(main, top, s) * (1 - RELICS.nail.foe);
      boosts.push(boost('nail', 'foe', `${TYPE_NAMES[top]} ${times(RELICS.nail.foe)}`));
    }
    const all = total(s.army);
    if (has(s, 'solo') && s.army[mainType(s.army)] >= all * RULES.soloShare) cut('solo');
    if (has(s, 'banners') && main !== mainType(s.army)) cut('banners');
    if (kind !== 'vanguard' && has(s, 'tricolor') && TYPES.every((t) => s.army[t] >= all * RULES.tricolorShare)) cut('tricolor');
  }
  if (kind === 'final') effective *= moonOf(s).finalMult;
  return { effective, boosts };
}

/** 能不能把 type 當旗手；看 army、bannerUsed、relics，不管現在是哪個階段。 */
export function canFlag(state, type) {
  return !flagProblem(state, type);
}
function flagProblem(s, type) {
  if (s.bannerUsed && !has(s, 'banners')) return '這一局換過旗了';
  if (!TYPES.includes(type) || !s.army[type]) return '沒有這種兵';
  if (type === mainType(s.army)) return '已經是主力';
  return null;
}

/** 大中小依實際人數重排；同數時照原本的大小。 */
function resize(groups) {
  const bySize = (a, b) => SIZES.indexOf(a.size) - SIZES.indexOf(b.size);
  const order = [...groups].sort((a, b) => a.n - b.n || bySize(a, b));
  return groups.map((g) => ({ ...g, size: SIZES[order.indexOf(g)] }));
}
/** 留下的群站回自己兵種的位置，其餘位置用新群。大中小沿用剛來時的：小群養大了還是小群（小棺照樣 ×3）。 */
const settleHeld = (fresh, held) => (held?.length ? fresh.map((g) => held.find((h) => h.type === g.type) ?? g) : fresh);

/** 明晚預告。初月平常只寫「空位會補上的新群」，因為誰留下要看今晚打誰；先鋒夜沒得選，就把留著的一起算進來。
 *  先鋒人數以國王「現在」的兵力估算，今晚放走的人還會再加進去；歸月回來的人看 preview().passes。 */
function forecast(s) {
  if (s.phase === 'final') return null;
  const m = moonOf(s);
  const night = s.night + 1;
  const phase = phaseOf(night, m);
  if (phase === 'final') return { kind: 'final' };
  if (phase === 'vanguard') return { kind: 'vanguard', foe: vanguardOf(s.king, m) };
  const groups = settleHeld(rollGroups(s.rng, night).groups, s.held);
  return { kind: 'groups', groups: m.fog ? groups.map((g) => ({ ...g, size: null, n: null, trait: null })) : groups };
}

/** back：歸月昨晚沒選、今晚回來的人。併入後大中小依實際人數重排。 */
function enterNight(s, night, back = null) {
  const m = moonOf(s);
  s.night = night;
  s.phase = phaseOf(night, m);
  s.groups = [];
  s.foe = null;
  if (s.rules >= 2) s.back = back ?? empty();
  if (s.phase === 'choose') {
    const rolled = rollGroups(s.rng, night);
    s.groups = settleHeld(rolled.groups, s.held);
    s.rng = rolled.rng;
    if (s.held) s.held = [];
    if (back) s.groups = resize(s.groups.map((g) => ({ ...g, n: g.n + back[g.type], back: back[g.type] })));
  } else {
    s.foe = s.phase === 'final' ? { ...s.king } : vanguardOf(s.king, m);
  }
  s.next = forecast(s);
  return s;
}

/** 三選一：只看種子、夜數、抽取池與已有的，不動用敵群的亂數。 */
function rollOffer(s) {
  const r = roller(hashSeed(`${s.seed}|relic|${s.night}`));
  const left = s.pool.filter((id) => !s.relics.includes(id));
  const out = [];
  while (out.length < 3 && left.length) out.push(...left.splice(Math.floor(r.next() * left.length), 1));
  return out.length ? out : null;
}

/** 新局用哪一版規則：初月是 3（養肥再吃），其他血月是 2。 */
export const rulesFor = (moonId) => (moonId === 1 ? 3 : 2);

/** rules:1 與初月的 rules:2 只給舊局重播用。 */
export function createRun({ seed = 1, moon: wanted = 1, pool = RELIC_ORDER.slice(0, RELIC_START), rules } = {}) {
  const moonId = MOONS[wanted - 1] ? wanted : 1;
  const version = rules ?? rulesFor(moonId);
  const s = {
    v: 1, ...(version >= 2 ? { rules: version } : {}), seed, rng: hashSeed(seed), moon: moonId, night: 1, phase: 'choose',
    army: only('spear', RULES.startArmy), king: { ...moonOf({ rules: version, moon: moonId }).startKing },
    groups: [], foe: null, next: null, bannerUsed: false, history: [],
    ...(version >= 2 ? {
      relics: [], offer: null, picks: [], pool: RELIC_ORDER.filter((id) => pool.includes(id)), digsLeft: 0, streak: null, back: empty(),
    } : {}),
    ...(version >= 3 ? { held: [] } : {}), // 先鋒夜時，留在場邊的群
  };
  // 第 1 夜至少兩群打得贏：不合格就沿著同一條亂數往下重抽
  do enterNight(s, 1);
  while (s.groups.filter((g) => strength(s, only(g.type, g.n), 'spear', 'fight').effective < RULES.startArmy).length < 2);
  return s;
}

/** 今晚放走的人明晚會不會回來（歸月，且明晚不是先鋒或決戰）。 */
const returnsTomorrow = (s) => moonOf(s).returns > 0 && phaseOf(s.night + 1, moonOf(s)) === 'choose';

/** 特性說明；歸月時死忠與叛軍講的是「回來」。 */
export function traitDesc(id, state) {
  return (state && ((returnsTomorrow(state) && RETURN_DESC[id]) || (moonOf(state).keep > 0 && RUN_DESC[id]))) || TRAITS[id].desc;
}
const RUN_DESC = { loyal: '跑一個，國王多三個', rebel: '跑了也不投靠國王' };
const RETURN_DESC = { loyal: '放走一個，明晚回來三個', rebel: '放走也不會回來' };

/** 沒打的這群會不會留下：長大後不超過我方戰後兵力 mine 才留；決戰前夜全部投靠。 */
const grown = (s, g, rate = moonOf(s).keep) => Math.round(g.n * rate);
const canStay = (s) => moonOf(s).keep > 0 && phaseOf(s.night + 1, moonOf(s)) !== 'final';

/** 遺物說明；初月的同袍誓與小刀管的是「留不留得住」，而第 9 夜一個都留不住。 */
export function relicDesc(id, state) {
  if (!state || !moonOf(state).keep) return RELICS[id].desc;
  const last = RULES.lastNight - 1;
  return (state.night === last && LAST_KEEP_DESC[id]) || (state.night >= last - 1 && LATE_DESC[id]) || KEEP_DESC[id] || RELICS[id].desc;
}
const KEEP_DESC = { oath: '打跟主力同兵種的群，沒打的都不會跑，還長成 2 倍（第 9 夜除外）', coffin: '小群收編 ×3，大群收編減半；小群養大了還是小群', knife: '打最小的，最大那群不會跑去國王' };
const LAST_KEEP_DESC = { oath: '打跟主力同兵種的群，今晚跑去國王的少一半' };
const LATE_DESC = { crown: '收編 ×5，但第 9 夜沒打的一定投靠國王，而且 ×4' };

/** 每一群沒被打時的去向；chosen 是被打的那群（挖墳為 null），mine 是我方戰後兵力。王冠只管投靠國王的人。 */
function passesOf(s, chosen, main, mine) {
  const m = moonOf(s);
  const back = returnsTomorrow(s);
  const boosts = [];
  const leaves = (g) => passGain(g) > 0;
  const stayable = canStay(s);
  const others = s.groups.filter((g) => g !== chosen);
  const sworn = has(s, 'oath') && chosen?.type === main;
  // 小刀比的是今晚實際人數；沒有養群的血月，小群與大群就是最少與最多的那群
  const [least, most] = m.keep ? [Math.min, Math.max].map((f) => s.groups.find((g) => g.n === f(...s.groups.map((x) => x.n))))
    : ['small', 'big'].map((size) => s.groups.find((g) => g.size === size));
  const small = has(s, 'knife') && chosen !== null && chosen === least;
  // 初月的同袍誓：沒打的都留下，而且長得更快；小刀：最大那群留下。決戰前夜留不住，照舊
  const bound = stayable && sworn;
  const rate = bound ? RELICS.oath.keep : m.keep;
  const pinned = stayable && !bound && small ? others.find((g) => g === most && grown(s, g) > mine) : null;
  const passed = stayable ? others.filter((g) => !bound && g !== pinned && grown(s, g) > mine) : others;
  const oath = sworn && passed.some(leaves);
  const spared = small && !stayable ? passed.find((g) => g === most && leaves(g)) : null;
  if (bound) boosts.push(boost('oath', 'king', `都留著 ${times(rate)}`));
  if (pinned) boosts.push(boost('knife', 'king', '大群留著'));
  const crowned = !back && has(s, 'crown') && passed.some(leaves);
  const who = back ? '回來' : '國王';
  if (oath) boosts.push(boost('oath', 'king', `${who} ${times(RELICS.oath.king)}`));
  if (spared) boosts.push(boost('knife', 'king', back ? `大群回來 ${times(RELICS.knife.back)}` : '大群不投靠'));
  if (crowned) boosts.push(boost('crown', 'king', `${who} ${times(RELICS.crown.king)}`));
  const base = (g) => (back && g.trait !== 'loyal' && g.trait !== 'rebel' ? g.n * m.returns : passGain(g));
  const passes = s.groups.map((g) => {
    if (g === chosen) return null;
    if (!passed.includes(g)) return { n: 0, back: 0, stay: grown(s, g, rate) };
    const n = Math.round(base(g) * (g !== spared ? 1 : back ? RELICS.knife.back : 0) * (oath ? RELICS.oath.king : 1) * (crowned ? RELICS.crown.king : 1));
    return { ...(back ? { n: 0, back: n } : { n, back: 0 }), ...(m.keep ? { stay: 0 } : {}) };
  });
  return { boosts, passes };
}

/** 收編的倍率與兵種；left 是這一戰活下來的人數（含換旗全滅的扣除）。 */
function gainOf(s, foe, group, main, before, left) {
  const boosts = [];
  let mult = 1;
  const up = (id, x) => { mult *= x; boosts.push(boost(id, 'gain', times(x))); };
  if (group) {
    if (group.trait === 'twin') { mult *= RULES.twinGain; boosts.push({ id: 'twin', text: `${TRAITS.twin.name} ${times(RULES.twinGain)}`, kind: 'gain' }); }
    if (has(s, 'spite') && multiplier(main, group.type, s) > 1) up('spite', RELICS.spite.gain);
    if (has(s, 'pact') && left < before * RELICS.pact.left) up('pact', RELICS.pact.gain);
    if (has(s, 'coffin') && group.size !== 'mid') up('coffin', group.size === 'small' ? RELICS.coffin.gain : RELICS.coffin.big);
    const { streak } = moonOf(s);
    if (streak > 1 && s.streak === group.type) { mult *= streak; boosts.push({ id: 'streak', text: `連斬 ${times(streak)}`, kind: 'gain' }); }
  }
  if (has(s, 'furnace') && RELICS.furnace.gain !== 1) up('furnace', RELICS.furnace.gain);
  if (has(s, 'crown') && s.phase !== 'vanguard') up('crown', RELICS.crown.gain);
  const base = total(foe);
  const n = base ? Math.max(1, Math.round(base * mult)) : 0;
  let gainedArmy = mult === 1 ? { ...foe } : apportion(foe, n);
  if (has(s, 'furnace') && foe[main] < base) {
    gainedArmy = only(main, n);
    boosts.push(boost('furnace', 'gain', `變${TYPE_NAMES[main]}`));
  }
  return { gainedArmy, gainMult: mult, boosts };
}

/** 唯一的結算處；preview 與 act 都從這裡取結果，畫面預告不會和實際不同。 */
function resolve(s, action) {
  const m = moonOf(s);
  const before = total(s.army);
  const mainBefore = mainType(s.army);
  const none = { boosts: [], gainBase: 0, gainMult: 1, passes: [] };
  const fail = (reason) => ({
    ok: false, reason, win: false, before, effective: 0, survivors: before, gained: 0, after: before,
    armyAfter: { ...s.army }, mainBefore, mainAfter: mainBefore, kingAfter: { ...s.king }, kingGain: 0, ...none,
  });
  if (s.phase === 'won' || s.phase === 'lost') return fail('這一局已經結束');
  if (action?.type === 'relic') {
    if (!s.offer) return fail('現在沒有遺物可挑');
    if (!s.offer.includes(action.id)) return fail('沒有這件遺物');
    const { reason, ...same } = fail('');
    return { ...same, ok: true, win: true };
  }
  if (s.offer) return fail('先挑一件遺物');

  const finish = (r) => {
    const kingAfter = r.kingAfter;
    return {
      ok: true, before, mainBefore, ...none, ...r,
      after: total(r.armyAfter), mainAfter: mainType(r.armyAfter), kingGain: total(kingAfter) - total(s.king),
      gained: total(r.gainedArmy),
    };
  };
  const joined = (passes) => s.groups.reduce((k, g, i) => (passes[i] ? add(k, only(g.type, passes[i].n)) : k), s.king);
  const returning = (passes) => s.groups.reduce((k, g, i) => (passes[i] ? add(k, only(g.type, passes[i].back)) : k), empty());

  if (action?.type === 'dig') {
    if (s.phase !== 'choose') return fail('避不開這一戰');
    const shovel = s.digsLeft > 0;
    if (!shovel && s.groups.some((g) => before > strength(s, only(g.type, g.n), mainBefore, 'fight').effective)) return fail('還有打得贏的敵人');
    const gainedArmy = only(mainBefore, Math.max(1, Math.round(before * (shovel ? RELICS.shovel.dig : RULES.dig))));
    const { passes, boosts } = passesOf(s, null, mainBefore, before + total(gainedArmy));
    return finish({
      win: true, effective: 0, survivors: before, gainedArmy, lost: empty(), foe: null, mainUsed: mainBefore,
      armyAfter: add(s.army, gainedArmy), kingAfter: levied(joined(passes), m.levy), passes, back: returning(passes), shovel,
      boosts: [...(shovel ? [boost('shovel', 'gain', `兵力 ${times(1 + RELICS.shovel.dig)}`)] : []), ...boosts],
    });
  }
  if (action?.type !== 'fight') return fail('不認得的行動');

  const { banner } = action;
  if (banner != null) {
    const problem = flagProblem(s, banner);
    if (problem) return fail(problem);
  }
  const group = s.phase === 'choose' ? s.groups[action.index] : null;
  if (s.phase === 'choose' && !group) return fail('沒有這一群');

  const mainUsed = banner ?? mainBefore;
  const foe = group ? only(group.type, group.n) : { ...s.foe };
  const { effective, boosts: foeBoosts } = strength(s, foe, mainUsed, group ? 'fight' : s.phase);
  const win = before > effective;
  const leaving = (mine) => (group ? passesOf(s, group, mainUsed, mine) : { passes: [], boosts: [] });
  const gainBase = total(foe);
  if (!win) {
    if (group) return { ...fail('打不過'), effective, foe, gainBase, passes: leaving(before).passes, boosts: foeBoosts };
    return finish({
      win, effective, survivors: 0, gainedArmy: empty(), lost: { ...s.army }, foe, mainUsed,
      armyAfter: empty(), kingAfter: { ...s.king }, boosts: foeBoosts, back: empty(),
    });
  }
  const left = apportion(s.army, Math.max(1, Math.floor(Math.sqrt(before ** 2 - effective ** 2))));
  if (banner != null) left[banner] = 0;
  const survivors = total(left);
  const { gainedArmy, gainMult, boosts } = gainOf(s, foe, group, mainUsed, before, survivors);
  const { passes, boosts: kingBoosts } = leaving(survivors + total(gainedArmy));
  let king = group ? joined(passes) : sub(s.king, foe);
  if (s.phase !== 'final') king = levied(king, m.levy);
  return finish({
    win, effective, survivors, gainedArmy, lost: sub(s.army, left), foe, mainUsed, gainBase, gainMult, passes,
    armyAfter: add(left, gainedArmy), kingAfter: king, back: returning(passes), boosts: [...foeBoosts, ...boosts, ...kingBoosts],
  });
}

/** 打不過的敵群回傳 ok:false、reason「打不過」，仍附 effective。先鋒與決戰避不開，所以打不過也是 ok:true、win:false。 */
export function preview(state, action) {
  const { ok, reason, win, before, effective, survivors, gained, after, armyAfter, mainBefore, mainAfter, kingAfter, kingGain,
    boosts, gainBase, gainMult, passes } = resolve(state, action);
  const later = { ...state, army: armyAfter, king: kingAfter, bannerUsed: state.bannerUsed || action?.banner != null };
  if (ok && action.type === 'relic') later.relics = [...state.relics, action.id];
  return {
    ok, ...(reason ? { reason } : {}), win, before, effective, survivors, gained, after,
    armyAfter, mainBefore, mainAfter, kingAfter, kingGain,
    boosts, gainBase, gainMult, passes,
    finalAfter: { ...finalOdds(later), flagWin: flagWins(later) },
  };
}

/** 不改動輸入。不合法的行動回傳原狀態與 event:null。 */
export function act(state, action) {
  const r = resolve(state, action);
  if (!r.ok) return { state, event: null };
  if (action.type === 'relic') return { state: takeRelic(state, action.id), event: { kind: 'relic', id: action.id } };
  const kind = action.type === 'dig' ? 'dig' : state.phase === 'choose' ? 'fight' : state.phase;
  const flagged = action.banner != null && kind !== 'dig';
  const passed = state.groups.flatMap((g, i) => (r.passes[i] ? [{
    type: g.type, n: r.passes[i].n, met: g.n, trait: g.trait ?? null, ...(r.passes[i].back ? { back: r.passes[i].back } : {}),
    ...(r.passes[i].stay ? { stay: r.passes[i].stay } : {}),
  }] : []));
  const isNew = state.rules >= 2;
  // 只換掉會變的部分，其餘與舊狀態共用（從不就地修改）
  const s = {
    ...state, army: { ...r.armyAfter }, king: { ...r.kingAfter }, bannerUsed: state.bannerUsed || flagged,
    history: [...state.history, {
      night: state.night, kind, ...(kind === 'fight' ? { type: state.groups[action.index].type } : {}),
      win: r.win, before: r.before, after: r.after, gained: r.gained, passed,
      ...(flagged ? { banner: action.banner } : {}),
      ...(state.phase === 'choose' ? {} : { army: { ...state.army } }), // 給結算驗算用
      ...(isNew && state.phase !== 'choose' ? { foe: { ...r.foe }, king: total(state.king) } : {}),
      ...(isNew && r.gainMult !== 1 ? { mult: r.gainMult } : {}),
    }],
  };
  if (isNew) {
    s.streak = kind === 'fight' ? state.groups[action.index].type : null;
    if (r.shovel) s.digsLeft = state.digsLeft - 1;
  }
  // 先鋒夜原封不動；其他夜把留下的群換成長大後的樣子，kept 是養了幾夜
  if (s.held && kind !== 'vanguard') {
    s.held = state.groups.flatMap((g, i) => (r.passes[i]?.stay ? [{ ...g, n: r.passes[i].stay, kept: (g.kept ?? 0) + 1 }] : []));
  }
  if (!r.win || kind === 'final') {
    s.phase = r.win ? 'won' : 'lost';
    s.groups = [];
    s.foe = null;
    s.next = null;
    if (isNew) s.back = empty();
    if (s.held) s.held = [];
  } else {
    enterNight(s, s.night + 1, total(r.back) ? r.back : null);
    if (isNew && (state.night === 1 || kind === 'vanguard') && s.phase !== 'final') s.offer = rollOffer(s);
  }
  return {
    state: s,
    event: {
      kind, win: r.win, mainUsed: r.mainUsed, foe: r.foe && { ...r.foe }, lost: r.lost, gained: { ...r.gainedArmy },
      passed: passed.map((p) => ({ ...p })), armyBefore: { ...state.army }, armyAfter: { ...r.armyAfter },
      kingBefore: { ...state.king }, kingAfter: { ...r.kingAfter },
      boosts: r.boosts, gainBase: r.gainBase, gainMult: r.gainMult, back: { ...r.back },
    },
  };
}

function takeRelic(state, id) {
  return {
    ...state, relics: [...state.relics, id], offer: null, picks: [...state.picks, { night: state.night, id }],
    digsLeft: state.digsLeft + (RELICS[id].digs ?? 0),
  };
}

/** 若現在就決戰；看 army、king、moon、relics、rules。banner 可指定當主力的兵種，不檢查能不能換旗。 */
export function finalOdds(state, banner = null) {
  const mine = total(state.army);
  const { effective } = strength(state, state.king, banner ?? mainType(state.army), 'final');
  return { win: mine > effective, mine, effective };
}

/** 換旗能不能打贏決戰。 */
const flagWins = (s) => TYPES.some((t) => canFlag(s, t) && finalOdds(s, t).win);

/** pct 是那批人留到最後的部分佔國王兵力的百分比（先鋒帶走的已扣除）；n 是當時投靠國王的人數。 */
export function summary(state) {
  const last = state.history.at(-1);
  const m = moonOf(state);
  const kingTotal = state.phase === 'won' ? last.king ?? last.gained : total(state.king);
  const kingShare = state.history
    .flatMap(({ night, passed }) => passed.filter((p) => p.n > 0).map(({ type, n }) => {
      const taken = state.history.filter((h) => h.kind === 'vanguard' && h.win && h.night > night && (!m.hunt || h.foe?.[type])).length;
      const stayed = n * (1 - m.vanguardShare) ** taken;
      return { night, type, n, pct: kingTotal ? Math.min(100, Math.round((stayed / kingTotal) * 100)) : 0 };
    }))
    .sort((a, b) => b.pct - a.pct || b.n - a.n)
    .slice(0, 3);
  return {
    result: state.phase, night: state.night, army: { ...state.army }, kingShare, relics: [...(state.relics ?? [])], tip: tipFor(state, last), turning: turningOf(state),
  };
}

function people(n, s) {
  const x = n * moonOf(s).scale;
  return x >= 1e8 ? `${+(x / 1e8).toFixed(1)}億` : x >= 1e4 ? `${+(x / 1e4).toFixed(1)}萬` : String(x);
}

/** 只說驗算過的事：換旗真的能贏才提換旗，國王最多的兵種看他實際的兵力。 */
function tipFor(state, last) {
  if (state.phase === 'won') {
    return state.bannerUsed ? '王城換了主人。下一輪血月，規則會變怪。' : '你連旗都沒換就贏了。下一輪血月，規則會變怪。';
  }
  if (state.phase !== 'lost') return '先看國王哪種兵最多，再決定誰當主力。';
  const isFinal = last.kind === 'final';
  const place = isFinal ? '決戰' : '先鋒戰';
  const foe = isFinal ? state.king : vanguardOf(state.king, moonOf(state));
  if (!last.army) return `國王最多的是${TYPE_NAMES[mainType(state.king)]}。`;
  const then = { ...state, army: last.army }; // 開戰前的兵力
  const need = (main) => strength(then, foe, main, last.kind).effective;
  const mine = total(last.army);
  const main = mainType(last.army);
  const flags = TYPES.filter((t) => canFlag(then, t) && mine > need(t)).sort((a, b) => need(a) - need(b));
  if (flags.length) return `${place}換旗成${TYPE_NAMES[flags[0]]}就能贏。`;
  const used = last.banner ?? main;
  const nailed = has(state, 'nail') ? mainType(foe) : null;
  const threat = TYPES.map((t) => ({ t, mult: multiplier(used, t, state), weight: foe[t] * multiplier(used, t, state) * (t === nailed ? RELICS.nail.foe : 1) }))
    .reduce((a, b) => (b.weight > a.weight ? b : a));
  const why = threat.mult > 1 ? `，他們剋你的${TYPE_NAMES[used]}` : threat.mult < 1 ? '，你剋他們，但人還是太多' : '';
  return `${place}還差 ${people(Math.floor(need(used)) - mine + 1, state)} 人。對你威脅最大的是${TYPE_NAMES[threat.t]}${why}。`;
}

const playing = (s) => s.phase !== 'won' && s.phase !== 'lost';

/** 遺物沿用玩家原本的選擇；對不上回 null。 */
function pickAgain(s, picks) {
  if (!s.offer) return s;
  const id = picks?.find((p) => p.night === s.night)?.id;
  return act(s, { type: 'relic', id }).event ? takeRelic(s, id) : null;
}

/** 從種子重播整局，回傳每一夜開打前的狀態與行動；對不上（舊版規則、改過的存檔）回 null。 */
function replay(state) {
  let s = createRun({ seed: state.seed, moon: state.moon, pool: state.pool, rules: state.rules ?? 1 });
  const steps = [];
  for (const h of state.history) {
    s = pickAgain(s, state.picks);
    if (!s) return null;
    // 每夜三群兵種不重複，用 type 就能還原 index，不必另外存
    const action = h.kind === 'dig' ? { type: 'dig' } : {
      type: 'fight',
      ...(h.kind === 'fight' ? { index: s.groups.findIndex((g) => g.type === h.type) } : {}),
      ...(h.banner ? { banner: h.banner } : {}),
    };
    steps.push({ state: s, action });
    const next = act(s, action);
    if (!next.event || next.state.history.at(-1).after !== h.after) return null;
    s = next.state;
  }
  const same = s.phase === state.phase && TYPES.every((t) => s.army[t] === state.army[t] && s.king[t] === state.king[t]);
  return same ? steps : null;
}

/** 避不開的戰鬥：能不換旗就不換，非換不可才換。 */
function forced(s) {
  const wins = (a) => { const p = preview(s, a); return p.ok && p.win; };
  return [{ type: 'fight' }, ...TYPES.map((banner) => ({ type: 'fight', banner }))].find(wins);
}
// 後續打法：先照玩家原本的選擇，走不通再試兩種簡單策略
const greedy = (score) => (s) => {
  const list = [0, 1, 2].map((index) => ({ type: 'fight', index })).map((a) => ({ a, p: preview(s, a) })).filter((x) => x.p.ok);
  return list.length ? list.reduce((x, y) => (score(y.p) > score(x.p) ? y : x)).a : { type: 'dig' };
};
const PLANS = [
  (s, original) => original,
  greedy((p) => p.after - p.kingGain),
  greedy((p) => p.after),
];

/** 照計畫推到底；真的打贏決戰才回傳（flagged 是計畫中換的旗），否則 null。 */
function playOut(start, plan, steps, picks) {
  let s = start;
  const flagged = []; // 這條路上換過的旗；百面旗可能不只一次
  while (playing(s)) {
    s = pickAgain(s, picks);
    if (!s) return null;
    const original = steps[s.night - 1]?.action;
    let action = s.phase === 'choose' ? plan(s, original) : null;
    if (s.phase !== 'choose') {
      const kept = plan === PLANS[0] && original ? preview(s, original) : null;
      action = kept?.ok && kept.win ? original : forced(s);
    }
    const next = action && act(s, action);
    if (!next?.event) return null;
    if (action.banner) flagged.push({ banner: action.banner, kind: next.event.kind, night: s.night });
    s = next.state;
  }
  return s.phase === 'won' ? { flagged } : null;
}

/** 輸了才找：離結局最近、改打另一群就能贏的那一夜。每個答案都實際推演到打贏決戰。 */
function turningOf(state) {
  if (state.phase !== 'lost') return null;
  const steps = replay(state);
  if (!steps) return null;
  const brief = ({ type, n, trait }) => ({ type, n, trait });
  for (const { state: s, action } of [...steps].reverse()) {
    if (s.phase !== 'choose') continue;
    for (const plan of PLANS) for (let index = 0; index < 3; index++) {
      if (index === action.index) continue;
      const next = act(s, { type: 'fight', index });
      const won = next.event && playOut(next.state, plan, steps, state.picks);
      if (!won) continue;
      const g = s.groups[index];
      const [flag] = won.flagged;
      const same = plan === PLANS[0] || steps.every((x) => x.state.night <= s.night || x.state.phase !== 'choose');
      const complete = steps.length === RULES.lastNight;
      const where = flag && (flag.kind === 'final' ? '決戰' : `第 ${flag.night} 夜`);
      const text = `第 ${s.night} 夜改打 ${people(g.n, s)} 個${TYPE_NAMES[g.type]}，`
        + (same && complete && won.flagged.length < 2 ? `${flag ? `${where}換旗成${TYPE_NAMES[flag.banner]}，` : ''}就能贏。` : '後面就還有贏的路。');
      return { night: s.night, chose: action.type === 'dig' ? null : brief(s.groups[action.index]), better: brief(g), index, text };
    }
  }
  return null;
}
