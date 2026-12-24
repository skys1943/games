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
};

export const TRAITS = {
  twin: { name: '雙魂', desc: '殺一個，多兩個' },
  loyal: { name: '死忠', desc: '放走一個，國王多三個' },
  rebel: { name: '叛軍', desc: '放走也不投靠國王' },
};
/** 打贏這群，我方多幾人。 */
export const killGain = (g) => (g.trait === 'twin' ? g.n * RULES.twinGain : g.n);
/** 放走這群，國王多幾人。 */
export const passGain = (g) => (g.trait === 'rebel' ? 0 : g.trait === 'loyal' ? g.n * RULES.loyalPass : g.n);

const moon = (id, name, desc, extra) => ({
  id, name, desc, scale: 10 ** (id - 1), reversed: false, fog: false, levy: 0, finalMult: 1, ...extra,
});
export const MOONS = [
  moon(1, '初月', '沒有額外規則', {}),
  moon(2, '逆月', '相剋顛倒：騎剋槍、弓剋騎、槍剋弓', { reversed: true }),
  moon(3, '霧月', '明晚看不出哪一群大、哪一群小', { fog: true }),
  moon(4, '徵月', '國王每夜自己徵兵 3%', { levy: 0.03 }),
  moon(5, '終月', '霧與徵兵 3% 同時出現', { fog: true, levy: 0.03 }),
];

const moonOf = (id) => MOONS.find((m) => m.id === id) || MOONS[0];
const mapTypes = (fn) => Object.fromEntries(TYPES.map((t) => [t, fn(t)]));
const empty = () => mapTypes(() => 0);
const add = (a, b) => mapTypes((t) => a[t] + b[t]);
const sub = (a, b) => mapTypes((t) => a[t] - b[t]);
const only = (type, n) => ({ ...empty(), [type]: n });
const addGroups = (king, groups) => groups.reduce((k, g) => add(k, only(g.type, passGain(g))), king);

export const total = (army) => TYPES.reduce((s, t) => s + army[t], 0);
export const mainType = (army) => TYPES.reduce((best, t) => (army[t] > army[best] ? t : best));

export function multiplier(myType, foeType, moonId = 1) {
  if (myType === foeType) return 1;
  return (BEATS[myType] === foeType) !== moonOf(moonId).reversed ? RULES.strong : RULES.weak;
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

const phaseOf = (night) => (night >= RULES.lastNight ? 'final' : RULES.vanguardNights.includes(night) ? 'vanguard' : 'choose');
const vanguardOf = (king) => apportion(king, Math.round(total(king) * RULES.vanguardShare));
const levied = (king, rate) => (rate ? add(king, apportion(king, Math.round(total(king) * rate))) : king);
const effectiveOf = (foe, main, moonId, extra = 1) =>
  TYPES.reduce((s, t) => s + foe[t] * multiplier(main, t, moonId), 0) * extra;

/** 明晚預告。先鋒人數以國王「現在」的兵力估算，今晚放走的人還會再加進去。 */
function forecast(s) {
  if (s.phase === 'final') return null;
  const night = s.night + 1;
  const phase = phaseOf(night);
  if (phase === 'final') return { kind: 'final' };
  if (phase === 'vanguard') return { kind: 'vanguard', foe: vanguardOf(s.king) };
  const { groups } = rollGroups(s.rng, night);
  return { kind: 'groups', groups: moonOf(s.moon).fog ? groups.map((g) => ({ ...g, size: null, n: null, trait: null })) : groups };
}

function enterNight(s, night) {
  s.night = night;
  s.phase = phaseOf(night);
  s.groups = [];
  s.foe = null;
  if (s.phase === 'choose') {
    const rolled = rollGroups(s.rng, night);
    s.groups = rolled.groups;
    s.rng = rolled.rng;
  } else {
    s.foe = s.phase === 'final' ? { ...s.king } : vanguardOf(s.king);
  }
  s.next = forecast(s);
  return s;
}

export function createRun({ seed = 1, moon: moonId = 1 } = {}) {
  const s = {
    v: 1, seed, rng: hashSeed(seed), moon: moonOf(moonId).id, night: 1, phase: 'choose',
    army: only('spear', RULES.startArmy), king: { ...RULES.startKing },
    groups: [], foe: null, next: null, bannerUsed: false, history: [],
  };
  // 第 1 夜至少兩群打得贏：不合格就沿著同一條亂數往下重抽
  do enterNight(s, 1);
  while (s.groups.filter((g) => effectiveOf(only(g.type, g.n), 'spear', s.moon) < RULES.startArmy).length < 2);
  return s;
}

/** 唯一的結算處；preview 與 act 都從這裡取結果，畫面預告不會和實際不同。 */
function resolve(s, action) {
  const m = moonOf(s.moon);
  const before = total(s.army);
  const mainBefore = mainType(s.army);
  const fail = (reason) => ({
    ok: false, reason, win: false, before, effective: 0, survivors: before, gained: 0, after: before,
    armyAfter: { ...s.army }, mainBefore, mainAfter: mainBefore, kingAfter: { ...s.king }, kingGain: 0,
  });
  if (s.phase === 'won' || s.phase === 'lost') return fail('這一局已經結束');

  const finish = (r) => {
    const kingAfter = r.kingAfter;
    return {
      ok: true, before, mainBefore, ...r,
      after: total(r.armyAfter), mainAfter: mainType(r.armyAfter), kingGain: total(kingAfter) - total(s.king),
      gained: total(r.gainedArmy),
    };
  };

  if (action?.type === 'dig') {
    if (s.phase !== 'choose') return fail('避不開這一戰');
    if (s.groups.some((g) => before > effectiveOf(only(g.type, g.n), mainBefore, s.moon))) return fail('還有打得贏的敵人');
    const gainedArmy = only(mainBefore, Math.max(1, Math.round(before * RULES.dig)));
    return finish({
      win: true, effective: 0, survivors: before, gainedArmy, lost: empty(), foe: null, mainUsed: mainBefore,
      armyAfter: add(s.army, gainedArmy), passed: s.groups, kingAfter: levied(addGroups(s.king, s.groups), m.levy),
    });
  }
  if (action?.type !== 'fight') return fail('不認得的行動');

  const { banner } = action;
  if (banner != null) {
    if (s.bannerUsed) return fail('這一局換過旗了');
    if (!TYPES.includes(banner) || !s.army[banner]) return fail('沒有這種兵');
    if (banner === mainBefore) return fail('已經是主力');
  }
  const group = s.phase === 'choose' ? s.groups[action.index] : null;
  if (s.phase === 'choose' && !group) return fail('沒有這一群');

  const mainUsed = banner ?? mainBefore;
  const foe = group ? only(group.type, group.n) : { ...s.foe };
  const effective = effectiveOf(foe, mainUsed, s.moon, s.phase === 'final' ? m.finalMult : 1);
  const win = before > effective;
  const gainedArmy = group ? only(group.type, killGain(group)) : foe;
  if (!win) {
    if (group) return { ...fail('打不過'), effective, foe };
    return finish({
      win, effective, survivors: 0, gainedArmy: empty(), lost: { ...s.army }, foe, mainUsed,
      armyAfter: empty(), passed: [], kingAfter: { ...s.king },
    });
  }
  const left = apportion(s.army, Math.max(1, Math.floor(Math.sqrt(before ** 2 - effective ** 2))));
  if (banner != null) left[banner] = 0;
  const passed = s.groups.filter((g) => g !== group);
  let king = s.phase === 'choose' ? addGroups(s.king, passed) : sub(s.king, foe);
  if (s.phase !== 'final') king = levied(king, m.levy);
  return finish({
    win, effective, survivors: total(left), gainedArmy, lost: sub(s.army, left), foe, mainUsed,
    armyAfter: add(left, gainedArmy), passed, kingAfter: king,
  });
}

/** 打不過的敵群回傳 ok:false、reason「打不過」，仍附 effective。先鋒與決戰避不開，所以打不過也是 ok:true、win:false。 */
export function preview(state, action) {
  const { ok, reason, win, before, effective, survivors, gained, after, armyAfter, mainBefore, mainAfter, kingAfter, kingGain } =
    resolve(state, action);
  return {
    ok, ...(reason ? { reason } : {}), win, before, effective, survivors, gained, after,
    armyAfter, mainBefore, mainAfter, kingAfter, kingGain,
  };
}

/** 不改動輸入。不合法的行動回傳原狀態與 event:null。 */
export function act(state, action) {
  const r = resolve(state, action);
  if (!r.ok) return { state, event: null };
  const kind = action.type === 'dig' ? 'dig' : state.phase === 'choose' ? 'fight' : state.phase;
  const passed = r.passed.map((g) => ({ type: g.type, n: passGain(g), met: g.n, trait: g.trait ?? null }));
  const s = structuredClone(state);
  s.army = { ...r.armyAfter };
  s.king = { ...r.kingAfter };
  if (action.banner != null && kind !== 'dig') s.bannerUsed = true;
  s.history.push({
    night: s.night, kind, ...(kind === 'fight' ? { type: state.groups[action.index].type } : {}),
    win: r.win, before: r.before, after: r.after, gained: r.gained, passed,
    ...(action.banner != null && kind !== 'dig' ? { banner: action.banner } : {}),
    ...(state.phase === 'choose' ? {} : { army: { ...state.army } }), // 給結算驗算用
  });
  if (!r.win || kind === 'final') {
    s.phase = r.win ? 'won' : 'lost';
    s.groups = [];
    s.foe = null;
    s.next = null;
  } else {
    enterNight(s, s.night + 1);
  }
  return {
    state: s,
    event: {
      kind, win: r.win, mainUsed: r.mainUsed, foe: r.foe && { ...r.foe }, lost: r.lost, gained: { ...r.gainedArmy },
      passed: passed.map((p) => ({ ...p })), armyBefore: { ...state.army }, armyAfter: { ...r.armyAfter },
      kingBefore: { ...state.king }, kingAfter: { ...r.kingAfter },
    },
  };
}

export function finalOdds(state) {
  const mine = total(state.army);
  const effective = effectiveOf(state.king, mainType(state.army), state.moon, moonOf(state.moon).finalMult);
  return { win: mine > effective, mine, effective };
}

/** pct 是那批人留到最後的部分佔國王兵力的百分比（先鋒帶走的已扣除）；n 是當時投靠國王的人數。 */
export function summary(state) {
  const last = state.history.at(-1);
  const kingTotal = state.phase === 'won' ? last.gained : total(state.king);
  const kingShare = state.history
    .flatMap(({ night, passed }) => passed.filter((p) => p.n > 0).map(({ type, n }) => {
      const taken = state.history.filter((h) => h.kind === 'vanguard' && h.win && h.night > night).length;
      const stayed = n * (1 - RULES.vanguardShare) ** taken;
      return { night, type, n, pct: kingTotal ? Math.min(100, Math.round((stayed / kingTotal) * 100)) : 0 };
    }))
    .sort((a, b) => b.pct - a.pct || b.n - a.n)
    .slice(0, 3);
  return { result: state.phase, night: state.night, army: { ...state.army }, kingShare, tip: tipFor(state, last) };
}

function people(n, moonId) {
  const x = n * moonOf(moonId).scale;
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
  const foe = isFinal ? state.king : vanguardOf(state.king);
  const need = (main) => effectiveOf(foe, main, state.moon, isFinal ? moonOf(state.moon).finalMult : 1);
  const parts = [];
  if (last.army) {
    const mine = total(last.army);
    const main = mainType(last.army);
    if (!state.bannerUsed) {
      const flags = TYPES.filter((t) => t !== main && last.army[t] > 0 && mine > need(t)).sort((a, b) => need(a) - need(b));
      if (flags.length) return `${place}換旗成${TYPE_NAMES[flags[0]]}就能贏。`;
    }
    parts.push(`${place}還差 ${people(Math.floor(need(last.banner ?? main)) - mine + 1, state.moon)} 人`);
  }
  parts.push(`國王最多的是${TYPE_NAMES[mainType(state.king)]}`);
  const joined = (h) => h.passed.reduce((n, p) => n + p.n, 0);
  const worst = state.history.reduce((a, b) => (joined(b) > joined(a) ? b : a));
  if (joined(worst)) parts.push(`第 ${worst.night} 夜放走最多，國王多了 ${people(joined(worst), state.moon)} 人`);
  return `${parts.join('。')}。`;
}
