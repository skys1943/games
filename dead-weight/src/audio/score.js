// 樂譜：純資料與純函式。barNotes(曲, 第幾小節, {phase}) → 這一小節的音符。
// 音符 = {t(拍), i(樂器), l(層), m(MIDI 音高), d(拍長), v(力度)}
// 主調 D 弗里吉安；所有曲子共用「D–Eb–D–A–Bb」這個下墜動機。
import { rng } from './dsp.js';

export const SONGS = {
  title: { bpm: 58, beats: 4, form: 16, wet: 0.75 },
  battle: { bpm: 104, beats: 4, form: 32, wet: 0.28 },
  boss: { bpm: 142, beats: 4, form: 24, wet: 0.25 },
  win: { bpm: 72, beats: 4, form: 16, wet: 0.6 },
  dead: { bpm: 46, beats: 4, form: 8, wet: 0.8 },
};

/**
 * 戰鬥曲的場景變奏：換調（key，半音）、換速度、換打擊組、換低弦走法。
 * kit 把鼓與敲擊換成當地的東西；extra 是只有這裡才有的聲音。
 */
export const STYLES = {
  ash: { bpm: 104, key: 0, wet: 0.28, kit: {} },
  cage: { bpm: 112, key: 3, wet: 0.24, kit: { anvil: 'cage', stick: 'march' }, thin: 'taiko', extra: 'cage' },
  gallows: { bpm: 92, key: -2, wet: 0.45, kit: { anvil: 'creak' }, thin: 'stick', extra: 'gallows' },
  firepit: { bpm: 122, key: 5, wet: 0.2, kit: { stick: 'tom' }, extra: 'firepit' },
  well: { bpm: 84, key: -4, wet: 0.75, kit: { stick: 'drip', anvil: 'bell' }, thin: 'pluck', extra: 'well' },
  block: { bpm: 100, key: 1, wet: 0.35, kit: { stick: 'march' }, extra: 'block' },
};

/** 各層在 0..1 的緊張度下的音量。base 永遠在。 */
const GATES = { base: [-1, 0], metal: [0.12, 0.3], strings: [0.3, 0.5], brass: [0.52, 0.72], choir: [0.7, 0.92] };
export function layerGain(layer, heat) {
  const [a, b] = GATES[layer] || GATES.base;
  return Math.max(0, Math.min(1, (heat - a) / (b - a)));
}

/** 戰況 → 緊張度：附近敵人數、連擊、血量、獎勵時間。 */
export function battleHeat(g) {
  if (g.phase === 'victoryLap') return 1;
  if (g.phase === 'choose') return 0.05;
  const p = g.player || { x: 0, z: 0 };
  let near = 0;
  for (const e of g.enemies || []) {
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    near += d < 6 ? 1 : d < 12 ? 0.5 : 0.15;
  }
  const waves = g.waveMax ? (0.18 * (g.wave || 0)) / g.waveMax : 0;
  const low = p.hpMax && p.hp / p.hpMax < 0.3 ? 0.12 : 0;
  return Math.min(1, near * 0.085 + Math.min(0.4, (g.combo || 0) * 0.03) + waves + low);
}

function writer() {
  const out = [];
  const w = (t, i, l, m, d, v) => out.push({ t, i, l, m, d, v });
  w.out = out;
  w.chord = (t, i, l, ms, d, v) => ms.forEach((m) => w(t, i, l, m, d, v / Math.sqrt(ms.length)));
  return w;
}

// ---------- 標題：緩慢低弦、遠鐘、人聲墊 ----------
const TITLE = [
  [26, [62, 65, 69]], [26, [62, 65, 69]], [22, [62, 65, 70]], [22, [58, 65, 70]],
  [19, [62, 67, 70]], [19, [58, 62, 67]], [21, [61, 64, 69]], [21, [57, 64, 69]],
  [26, [62, 65, 69]], [27, [63, 67, 70]], [22, [62, 65, 70]], [19, [58, 62, 67]],
  [17, [60, 65, 69]], [15, [58, 63, 67]], [21, [57, 62, 64]], [21, [57, 61, 64]],
];
const TITLE_TUNE = { 2: [[0, 57, 3]], 3: [[0, 58, 2], [2, 57, 2]], 4: [[0, 55, 3]], 5: [[1, 53, 1], [2, 55, 2]], 6: [[0, 52, 4]], 8: [[0, 50, 2], [2, 57, 2]], 9: [[0, 58, 3], [3, 57, 1]], 10: [[0, 62, 3]], 11: [[0, 58, 1.5], [1.5, 57, 0.5], [2, 55, 2]], 12: [[0, 57, 3]], 13: [[0, 55, 2], [2, 51, 2]], 14: [[0, 50, 4]], 15: [[0, 49, 3]] };

function title(w, bar) {
  const b = bar % 16;
  const [root, chord] = TITLE[b];
  w(0, 'cello', 'base', root + 12, 4.3, 0.85);
  w(0, 'cello', 'base', root + (b % 4 === 3 ? 24 : 19), 4.3, 0.42);
  if (bar >= 1) w.chord(0, 'choir', 'base', chord, 4.4, b < 8 ? 0.42 : 0.6);
  for (const [t, m, d] of TITLE_TUNE[b] || []) w(t, 'cello', 'base', m, d + 0.15, 0.62);
  if (b >= 8 && b < 14) w(0, 'strings', 'base', chord[2] + 12, 4.4, 0.13);
  if (b % 8 === 0) w(0, 'bell', 'base', 50, 8, 0.75);
  if (b % 8 === 3) w(2, 'bell', 'base', 45, 8, 0.42);
  if (b === 10 || b === 14) w(1, 'bell', 'base', 57, 8, 0.3);
  if (b % 4 === 1) w(3, 'chain', 'base', 0, 1, 0.3);
  if (b % 8 === 7) [2, 3, 3.5].forEach((t, i) => w(t, 'taiko', 'base', 33, 1, 0.3 + i * 0.12));
}

// ---------- 戰鬥 ----------
const RIFF_A = [38, 38, 39, 38, 41, 38, 39, 36];
const RIFF_B = [38, 45, 38, 44, 38, 43, 41, 39];
const RIFF_C = [38, null, null, 38, 39, null, 36, null];
// 段落：A 固定音型、B 換根音推進、C 半速壓迫、D 全開
function battle(w, bar, _o, r) {
  const b = bar % 32;
  const sec = 'AABACDBD'[b >> 2];
  const in4 = b % 4;
  const shift = sec === 'B' ? [0, -4, -2, 1][in4] : sec === 'D' ? [0, 0, 3, 1][in4] : sec === 'C' ? [0, 0, -4, -4][in4] : in4 === 3 ? 1 : 0;
  const half = sec === 'C';
  const fill = in4 === 3;
  const riff = half ? RIFF_C : sec === 'A' ? RIFF_A : RIFF_B;
  riff.forEach((m, i) => {
    if (m === null) return;
    w(i / 2, 'pluck', 'base', m + shift, half ? 1.4 : 0.5, i === 0 ? 1 : i % 4 === 3 ? 0.88 : 0.68);
    if (sec === 'D') w(i / 2, 'pluck', 'strings', m + shift + 12, 0.4, 0.5);
  });
  w(0, 'cello', 'base', 26 + shift + 12, 4.1, half ? 0.6 : 0.34);
  // 大鼓
  const drum = half ? [[0, 1], [2.5, 0.7]] : sec === 'B' ? [[0, 1], [0.75, 0.55], [1.5, 0.8], [2.5, 0.9], [3.25, 0.6]] : sec === 'D' ? [[0, 1], [0.5, 0.55], [1.5, 0.85], [2, 0.95], [3, 0.8], [3.5, 0.65]] : [[0, 1], [1.5, 0.7], [2, 0.85], [3.5, 0.6]];
  for (const [t, v] of drum) w(t, 'taiko', 'base', 33, 1, v);
  if (fill) [2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].forEach((t, i) => w(t, 'tom', 'metal', 45 - (i >> 1) * 2, 0.4, 0.45 + i * 0.07));
  // 金屬：二、四拍重擊，十六分細碎
  if (!half) for (const t of [1, 3]) w(t, 'anvil', 'metal', 62, 1, 0.55);
  else w(2, 'anvil', 'metal', 50, 2, 0.75);
  for (let i = 0; i < 16; i++) {
    const v = i % 4 === 2 ? 0.55 : i % 2 ? 0.2 : 0.32;
    if (!half || i % 4 === 0) if (r() < 0.86) w(i / 4, 'stick', 'metal', 0, 0.2, v);
  }
  if (in4 === 1) w(3.5, 'chain', 'metal', 0, 1, 0.6);
  // 高弦
  if (half) w.chord(0, 'strings', 'strings', [62 + shift, 63 + shift], 4.2, 0.4);
  else for (let i = 0; i < 8; i++) w(i / 2, 'strings', 'strings', 62 + shift + [0, 0, 1, 0, 3, 0, 1, -2][(i + (b % 2) * 4) % 8], 0.3, i % 4 === 0 ? 0.55 : 0.38);
  // 銅管與人聲：同一個動機，拉長
  const call = [[[0, 50, 2.5], [2.5, 51, 1.5]], [[0, 50, 4]], [[0, 57, 2], [2, 58, 2]], [[0, 56, 2.5], [2.5, 55, 1.5]]][in4];
  for (const [t, m, d] of call) w.chord(t, 'brass', 'brass', [m - 12, m - 5], d, sec === 'A' ? 0.65 : 0.85);
  if (in4 % 2 === 0) w.chord(0, 'choir', 'choir', [62 + shift, 65 + shift, 69 + shift], 7.8, 0.85);
  if (b % 8 === 0) w(0, 'bell', 'base', 38, 6, 0.4);
}

// ---------- 頭目：3+3+2，小二度銅管、鐵砧；phase 2 加倍 ----------
function boss(w, bar, { phase = 1 }, r) {
  const b = bar % 24;
  const sec = 'ABACBC'[b >> 2];
  const in4 = b % 4;
  const shift = sec === 'A' ? [0, 0, 1, 0][in4] : sec === 'B' ? [3, 3, 1, 1][in4] : [6, 5, 1, 0][in4];
  const angry = phase > 1;
  const riff = [38, 38, 39, 38, 38, 44, 38, 39];
  riff.forEach((m, i) => {
    const acc = i === 0 || i === 3 || i === 6;
    w(i / 2, 'pluck', 'base', m + shift, 0.45, acc ? 1 : 0.6);
    if (angry) {
      w(i / 2 + 0.25, 'pluck', 'base', m + shift + 12, 0.25, 0.42);
      if (acc) w(i / 2, 'pluck', 'base', m + shift + 12, 0.4, 0.5);
    }
  });
  for (const [t, v] of [[0, 1], [1.5, 0.92], [3, 0.95]]) w(t, 'taiko', 'base', 33, 1, v);
  if (angry) for (let i = 0; i < 8; i++) w(i / 2 + 0.25, 'tom', 'base', 45 + [0, -3, 2, -5][i % 4], 0.3, 0.42 + r() * 0.14);
  if (in4 === 3) [2, 2.5, 3, 3.25, 3.5, 3.75].forEach((t, i) => w(t, 'taiko', 'base', 36 + i, 0.5, 0.55 + i * 0.07));
  // 鐵砧：他的斧
  for (const t of sec === 'C' ? [0, 1, 2, 3] : [1, 3]) w(t, 'anvil', 'base', sec === 'C' ? 55 : 62, 1, 0.55);
  if (angry) w(2.5, 'anvil', 'base', 68, 1, 0.42);
  for (let i = 0; i < 8; i++) w(i / 2, 'stick', 'base', 0, 0.2, i % 2 ? 0.45 : 0.25);
  // 不協和銅管團塊
  if (sec === 'A') {
    if (in4 % 2 === 0) w.chord(0, 'brass', 'base', [38, 45, 46], 1.2, 1);
    if (in4 === 1) w.chord(1.5, 'brass', 'base', [39, 44, 50], 2.3, 0.95);
  } else if (sec === 'B') {
    w.chord(0, 'brass', 'base', [38 + shift, 45 + shift, 51 + shift], 1.3, 1);
    w.chord(1.5, 'brass', 'base', [39 + shift, 45 + shift, 50 + shift], 2.2, 0.85);
  } else {
    w.chord(0, 'brass', 'base', [38 + shift, 44 + shift, 49 + shift, 50 + shift], 3.8, 1.15);
  }
  w(0, 'cello', 'base', 38 + shift, 4.1, 0.45);
  if (angry) {
    if (in4 % 2 === 0) w.chord(0, 'choir', 'base', [62 + shift, 63 + shift, 68 + shift], 7.6, 0.9);
    for (let i = 0; i < 16; i++) w(i / 4, 'strings', 'base', 74 + shift + [0, 1, 0, -1][i % 4], 0.2, i % 4 ? 0.2 : 0.34);
  } else if (sec === 'C') w.chord(0, 'strings', 'base', [74, 75], 4, 0.3);
  if (b % 8 === 0) w(0, 'bell', 'base', 32, 6, 0.6);
}

// ---------- 勝利：沉重，但第一次出現大三度 ----------
const WIN = [[38, [62, 66, 69]], [43, [62, 67, 71]], [34, [62, 65, 70]], [36, [60, 64, 67]], [38, [62, 66, 69]], [31, [62, 67, 70]], [33, [61, 64, 69]], [38, [62, 66, 69]]];
const WIN_TUNE = [[[0, 57, 1.5], [1.5, 62, 2.5]], [[0, 64, 1], [1, 62, 3]], [[0, 65, 2], [2, 62, 2]], [[0, 64, 4]], [[0, 66, 1.5], [1.5, 69, 2.5]], [[0, 67, 2], [2, 62, 2]], [[0, 64, 2], [2, 61, 2]], [[0, 62, 4]]];
function win(w, bar) {
  const b = bar % 8;
  const full = bar % 16 >= 8;
  const [root, ch] = WIN[b];
  w(0, 'cello', 'base', root, 4.2, 0.8);
  w(0, 'cello', 'base', root + 7, 4.2, 0.4);
  w.chord(0, 'choir', 'base', ch, 4.3, full ? 1 : 0.8);
  for (const [t, m, d] of WIN_TUNE[b]) w(t, full ? 'brass' : 'cello', 'base', full ? m - 12 : m, d + 0.1, full ? 0.5 : 0.62);
  if (full) for (const [t, m, d] of WIN_TUNE[b]) w(t, 'strings', 'base', m + 12, d + 0.1, 0.26);
  w(0, 'taiko', 'base', 33, 1, 0.8);
  if (b % 2) w(3, 'taiko', 'base', 33, 1, 0.5);
  if (b % 4 === 0) w(0, 'bell', 'base', 50, 8, 0.6);
  if (b % 4 === 2) w(0, 'bell', 'base', 57, 8, 0.42);
  if (full) w(2, 'anvil', 'base', 62, 2, 0.3);
}

// ---------- 死亡：動機往下沉，剩心跳與鐘 ----------
function dead(w, bar) {
  const b = bar % 8;
  const low = [38, 37, 36, 34, 38, 39, 33, 26 + 12][b];
  w(0, 'cello', 'base', low, 4.4, 0.85);
  w(0, 'cello', 'base', low + 7 - (b === 5 ? 1 : 0), 4.4, 0.35);
  const tune = [[0, 57], [0, 56], [1, 55], [0, 53], [0, 50], [1, 51], [0, 49], [0, 50]][b];
  w(tune[0], 'cello', 'base', tune[1], 3.2, 0.55);
  if (b % 2) w.chord(0, 'choir', 'base', b === 5 ? [58, 63] : [57, 62], 4.4, 0.55);
  if (b % 4 === 0) w(0, 'bell', 'base', 38, 8, 0.65);
  if (b % 4 === 2) w(2, 'chain', 'base', 0, 1, 0.4);
  if (b % 2 === 0) { w(0, 'taiko', 'base', 28, 1, 0.5); w(0.4, 'taiko', 'base', 28, 1, 0.32); }
}

// 各地獨有的節奏，疊在共同骨架上
const EXTRA = {
  cage(w, b) { // 一排鐵籠輪流被撞：三對四
    for (let i = 0; i < 3; i++) w((i * 4) / 3, 'cage', 'base', 50 + [0, 3, -2][(i + b) % 3], 1, 0.55);
  },
  gallows(w, b) { // 三拍晃一次的繩子，高弦拖長音
    if (b % 3 === 0) w(0, 'creak', 'base', 0, 2, 0.7);
    if (b % 4 === 0) w.chord(0, 'strings', 'base', [74, 75], 15, 0.3);
    if (b % 2) w(2, 'cello', 'base', 57 + [0, 1, -2, -4][(b >> 1) % 4], 2, 0.6);
  },
  firepit(w, b) { // 部落鼓，十六分滾動
    for (const [t, m, v] of [[0.5, 45, 0.6], [0.75, 45, 0.45], [1.25, 40, 0.7], [2.25, 45, 0.6], [2.75, 40, 0.75], [3.25, 47, 0.55], [3.75, 45, 0.7]]) w(t, 'tom', 'base', m, 0.4, v);
    if (b % 4 === 0) w(0, 'blaze', 'base', 0, 2, 0.8);
  },
  well(w, b) { // 每一句都從井底再回來一次
    const m = [62, 65, 63, 57][b % 4];
    [0, 1.5, 3].forEach((t, i) => w(t, 'bell', 'base', m, 3, 0.5 * 0.5 ** i));
    if (b % 2 === 0) w.chord(0, 'choir', 'base', [50, 57], 7.8, 0.5);
  },
  block(w, b) { // 行刑前的滾鼓
    const len = b % 4 === 3 ? 16 : 6;
    for (let i = 0; i < len; i++) w(4 - (len - i) * 0.125 - 0.01, 'march', 'base', 0, 0.2, 0.15 + (0.45 * i) / len);
    if (b % 4 === 0) w(0, 'brass', 'base', 38, 3.5, 0.5);
  },
};
const PITCHED = new Set(['pluck', 'cello', 'strings', 'brass', 'choir', 'bell']);

function restyle(w, bar, style) {
  if (style.extra) EXTRA[style.extra](w, bar % 32);
  return w.out.filter((n) => !(n.i === style.thin && (n.t * 2) % 2 !== 0)).map((n) => {
    const swap = style.kit[n.i];
    // 換過的打擊組有自己的音高
    const m = swap ? { cage: 50, bell: 50, tom: 57, drip: 86, march: 0, creak: 0 }[swap] : n.m;
    return { ...n, i: swap || n.i, m: PITCHED.has(swap || n.i) && m ? m + style.key : m, v: swap === 'tom' ? n.v * 0.6 : n.v };
  });
}

const WRITERS = { title, battle, boss, win, dead };

export function barNotes(song, bar, opts = {}) {
  const w = writer();
  WRITERS[song](w, bar, opts, rng(bar * 131 + song.length * 17));
  const notes = STYLES[opts.style] && song === 'battle' ? restyle(w, bar, STYLES[opts.style]) : w.out;
  return notes.sort((a, b) => a.t - b.t);
}
