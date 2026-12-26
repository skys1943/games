// 樂譜：純資料與純函式。barNotes(曲, 第幾小節, {phase}) → 這一小節的音符。
// 音符 = {t(拍), i(樂器), l(層), m(MIDI 音高), d(拍長), v(力度)}
// 主調 C 小調（降五度的 F# 是墓的顏色）。共用動機「C–G–Ab–F#–G」：往上夠，夠不著，掉回來。
import { rng } from './dsp.js';

// battle、finale 的一拍是八分音符（12/8），其他是四分音符。bpm 可以隨階段變。
export const SONGS = {
  title: { bpm: 52, beats: 4, form: 16, wet: 0.85, gain: 0.9 },
  battle: { bpm: 318, beats: 12, form: 32, wet: 0.25, gain: 1.15, layered: true },
  boss: { bpm: [126, 140, 156], beats: 4, form: 24, wet: 0.24, gain: 1 },
  scribe: { bpm: [138, 152, 168], beats: 5, form: 24, wet: 0.32, gain: 1 },
  faceless: { bpm: 246, beats: 12, form: 16, wet: 0.62, gain: 0.85, layered: true },
  nameless: { bpm: [264, 288, 318], beats: 7, form: 24, wet: 0.36, gain: 0.85 },
  kneel: { bpm: 56, beats: 4, form: 4, wet: 0.8, gain: 1 },
  finale: { bpm: 366, beats: 12, form: 16, wet: 0.3, gain: 1 },
  win: { bpm: 63, beats: 4, form: 16, wet: 0.7, gain: 0.9 },
  dead: { bpm: 48, beats: 4, form: 12, wet: 0.85, gain: 0.9 },
};
export function tempo(song, phase = 1) {
  const { bpm } = SONGS[song];
  return Array.isArray(bpm) ? bpm[Math.max(0, Math.min(bpm.length, phase) - 1)] : bpm;
}

/** 戰鬥曲各層在 0..1 緊張度下的音量。base 永遠在。 */
const GATES = { perc: [0.1, 0.24], strings: [0.3, 0.46], horn: [0.5, 0.66], choir: [0.7, 0.88] };
export const LAYERS = ['base', 'room', ...Object.keys(GATES)];
/** calm＝清完房間、等你選門：底鼓退後，只剩房間的氣氛。 */
export function layerGain(layer, heat, calm = false) {
  if (layer === 'room') return 1;
  if (layer === 'base') return calm ? 0.4 : 1;
  if (calm) return 0;
  const [a, b] = GATES[layer];
  return Math.max(0, Math.min(1, (heat - a) / (b - a)));
}

const CALM = new Set(['relic', 'door', 'enter']);
export const isCalm = (g) => CALM.has(g.phase);
/** 守燈剩的時間 → 0..1，越接近尾聲越緊；其他房間為 0。 */
export const tension = (g) => (g.room?.id === 'hold' && g.phase === 'wave' ? Math.max(0, Math.min(1, 1 - (g.room.goal ?? 35) / 35)) : 0);
/** 戰況 → 緊張度：第幾間、場上敵人數、菁英、守燈倒數。選裝備與選門時退到最低。 */
export function battleHeat(g) {
  if (isCalm(g)) return 0.04;
  const n = g.enemies?.length || 0;
  const wave = [0.08, 0.08, 0.18, 0.28, 0.36, 0.44, 0.24, 0.34, 0.44, 0.26, 0.36, 0.46][Math.min(11, g.wave || 0)];
  const elite = g.enemies?.some?.((e) => e.elite) ? 0.14 : 0;
  return Math.min(1, wave + Math.min(0.5, n * 0.014) + elite + tension(g) * 0.25);
}

/** 每座墓各有自己的曲子；沒列的用第一座的。 */
const SONG_OF = { battle: { 3: 'faceless' }, boss: { 2: 'scribe', 3: 'nameless' } };
/** 遊戲狀態 → 現在該放哪一首。base 是外殼呼叫 scene() 指定的。 */
export function songFor(base, g) {
  if ((base !== 'battle' && base !== 'boss') || !g) return base;
  if (g.phase === 'take' || g.phase === 'taking') return 'kneel';
  if (g.phase === 'finale' || g.phase === 'win' || g.phase === 'dead') return g.phase;
  return SONG_OF[base][g.tomb] ?? base;
}

function writer() {
  const out = [];
  const w = (t, i, l, m, d, v) => out.push({ t, i, l, m, d, v });
  w.out = out;
  w.chord = (t, i, l, ms, d, v) => ms.forEach((m) => w(t, i, l, m, d, v / Math.sqrt(ms.length)));
  w.line = (i, l, notes, up, v) => notes.forEach(([t, m, d]) => w(t, i, l, m + up, d, v));
  return w;
}

// ---------- 標題：低鳴、風、遠鐘，一支孤單的笛 ----------
const TITLE_ROOT = [36, 36, 36, 32, 36, 36, 29, 31, 36, 36, 34, 32, 29, 32, 31, 31];
const TITLE_TUNE = {
  1: [[0, 60, 1.5], [1.5, 67, 2.5]], 2: [[0, 68, 1], [1, 66, 1], [2, 67, 2]], 5: [[1, 72, 1.5], [2.5, 70, 1.5]], 6: [[0, 68, 3], [3, 67, 1]], 7: [[0, 62, 3.5]],
  9: [[0, 60, 1.5], [1.5, 67, 2.5]], 10: [[0, 70, 2], [2, 74, 2]], 11: [[0, 72, 3]], 12: [[1, 68, 1], [2, 67, 1], [3, 65, 1]], 13: [[0, 63, 3]], 14: [[0, 62, 2], [2, 59, 2]],
};
function title(w, bar) {
  const b = bar % 16;
  const root = TITLE_ROOT[b];
  w(0, 'bass', 'base', root, 4.6, 0.8);
  if (b % 2 === 0) w(0, 'bass', 'base', 43, 8.6, 0.3);
  if (b % 4 === 0) w(0, 'wind', 'base', 0, 18, 0.8);
  w.line('flute', 'base', TITLE_TUNE[b] || [], 0, 0.7);
  if (b % 4 === 0) w(0, 'toll', 'base', 36, 8, 0.8);
  if (b % 8 === 3) w(2, 'bell', 'base', 55, 8, 0.32);
  if (b === 6 || b === 13) w(1, 'bell', 'base', 54, 8, 0.24);
  if (b >= 8 && b % 2 === 0) w.chord(0, 'choir', 'base', [[48, 51, 55], [46, 50, 53], [44, 48, 53], [43, 47, 50]][(b - 8) >> 1], 8.4, 0.5);
}

// ---------- 戰鬥：12/8，大鼓像很多人一起走路 ----------
const GALLOP = [[36, 0, 0, 36, 0, 39, 36, 0, 0, 43, 0, 42], [36, 0, 36, 39, 0, 36, 44, 0, 43, 42, 0, 39]];
const CALL = [[[0, 48, 6], [6, 55, 6]], [[0, 56, 3], [3, 54, 3], [6, 55, 6]], [[0, 60, 6], [6, 58, 6]], [[0, 56, 6], [6, 54, 3], [9, 55, 3]]];
function battle(w, bar, o, r) {
  ROOM_LAYER[Object.hasOwn(ROOM_LAYER, o.room) ? o.room : 'hall'](w, bar % 32, o);
  const b = bar % 32;
  const sec = 'AABACCBD'[b >> 2];
  const in4 = b % 4;
  const shift = { A: [0, 0, 0, -1], B: [0, -4, -2, -1], C: [5, 5, 0, 0], D: [-4, -2, 0, 1] }[sec][in4];
  GALLOP[sec === 'A' ? 0 : 1].forEach((m, i) => {
    if (m && o.room !== 'bells' && o.room !== 'flood' && !(o.room === 'pit' && i % 3)) w(i, 'chop', 'base', m + shift, 0.9, i % 6 === 0 ? 1 : i % 3 === 0 ? 0.85 : 0.6);
  });
  if (o.room !== 'bells' && o.room !== 'shelves') w(0, 'bass', 'base', 36 + shift, 12.4, 0.42);
  const drum = sec === 'D' ? [[0, 1], [2, 0.6], [3, 0.85], [6, 1], [8, 0.6], [9, 0.9], [11, 0.7]] : sec === 'B' ? [[0, 1], [3, 0.7], [5, 0.6], [6, 0.95], [9, 0.8]] : [[0, 1], [5, 0.55], [6, 0.9], [11, 0.5]];
  // 斷橋把鼓抽空，懸鐘半速，棺列改成慢步的儀式鼓
  const beat = o.room === 'pit' ? [[0, 1], [6, 0.5]] : o.room === 'bells' ? (b % 2 ? [[6, 0.6]] : [[0, 0.8]]) : o.room === 'shelves' ? [[0, 0.9], [7, 0.6]] : o.room === 'flood' ? [[0, 1], [4.5, 0.4], [9, 0.55]] : o.room === 'crypt' ? [[0, 1], [1, 0.5], [6, 0.9]] : drum;
  for (const [t, v] of beat) w(t, 'drum', 'base', 31, 2, v);
  // 框鼓與骨片
  for (const t of [3, 9]) w(t, 'frame', 'perc', 48, 1, 0.9);
  for (let i = 0; i < 12; i++) {
    if (r() < 0.86) w(i, 'clack', 'perc', 0, 0.3, i % 3 === 2 ? 0.7 : i % 3 ? 0.3 : 0.45);
    if (i % 3 && r() < 0.3) w(i, 'frame', 'perc', 52, 0.5, 0.34);
  }
  if (in4 === 3) [6, 7, 8, 9, 10, 11].forEach((t, i) => w(t, 'frame', 'perc', 53 - i, 0.6, 0.5 + i * 0.09));
  // 高弦：兩音來回磨
  for (let i = 0; i < 12; i++) w(i, 'strings', 'strings', 60 + shift + [0, 3, 0, 7, 6, 3, 0, 3, 0, 8, 7, 6][(i + (in4 % 2) * 6) % 12], 0.75, i % 3 === 0 ? 0.62 : 0.4);
  w.line('horn', 'horn', CALL[in4].map(([t, m, d]) => [t, m - 12, d]), sec === 'C' ? 5 : 0, 0.85);
  w.line('horn', 'horn', CALL[in4], sec === 'C' ? 5 : 0, 0.45);
  w.chord(0, 'choir', 'choir', [48 + shift, 55 + shift, 60 + shift, 63 + shift], 12, 1);
  if (b % 8 === 0) w(0, 'toll', 'base', 36, 12, 0.5);
}

// 每種房間自己的一層，疊在同一首戰鬥曲上
const ROOM_LAYER = {
  hall() {},
  pit(w, b) { // 斷橋：風從底下吹上來，笛子在對岸
    if (b % 2 === 0) w(0, 'gale', 'room', 0, 26, 1);
    w.line('flute', 'room', [[[0, 67, 5], [6, 66, 5]], [], [[0, 72, 9]], [[3, 63, 7]]][b % 4], 0, 0.5);
  },
  bells(w, b) { // 懸鐘：遠處一串鐘，永遠差半拍
    // 鐘琴走高音旋律；低弦停掉，拍子改成一小節四下（跟 12/8 的三連錯開）
    const tune = [[72, 79, 78, 75], [80, 79, null, 74], [84, null, 82, 79], [80, 78, 79, null]][b % 4];
    tune.forEach((m, i) => { if (m) w(i * 3, 'farbell', 'room', m, 6, 1 - i * 0.12); });
    if (b % 2) w(10.5, 'farbell', 'room', 91, 3, 0.4);
    if (b % 4 === 0) w(0, 'farbell', 'room', 48, 12, 0.7);
  },
  hold(w, b, o) { // 守燈：滴答越來越密，弦一直往上頂
    const n = o.tension > 0.75 ? 12 : o.tension > 0.4 ? 6 : 4;
    for (let i = 0; i < n; i++) w((i * 12) / n, 'tock', 'room', i % 2 ? 63 : 60, 0.4, 0.7 + o.tension * 0.4);
    const up = Math.round(o.tension * 9);
    w.chord(0, 'strings', 'room', [60 + up, 61 + up], 11.8, 0.35 + o.tension * 0.7);
  },
  crypt(w, b) { // 棺列：低音詠唱，像棺材裡的人在唸
    const c = [[[0, 36, 5], [6, 39, 2.6], [9, 38, 2.6]], [[0, 36, 11]], [[0, 36, 5], [6, 42, 2.6], [9, 41, 2.6]], [[0, 39, 5], [6, 36, 5]]][b % 4];
    w.line('chant', 'room', c, 0, 1);
    w.line('chant', 'room', c, 7, 0.6);
  },
  flood(w, b) { // 漲水：水滴落在空的地方，低音像水位一起一伏
    const drip = [[1, 79], [4.5, 75], [7, 84], [10, 78]];
    drip.forEach(([t, m], i) => { if ((b + i) % 3) w(t, 'farbell', 'room', m, 3, 0.75 - i * 0.1); });
    w(0, 'gale', 'room', 0, 12, b % 2 ? 1 : 0.6);
    w.chord(0, 'flute', 'room', b % 4 < 2 ? [60, 66] : [59, 65], 11.5, 0.9);
  },
  mirror(w, b) { // 鏡廊：前半小節一句，後半小節把它倒著、反著再說一次
    const say = [[0, 72], [1, 79], [2.5, 78]].slice(0, b % 4 === 3 ? 2 : 3);
    const up = [0, 3, -1, 0][b % 4];
    say.forEach(([t, m], i) => {
      w(t, 'farbell', 'room', m + up, 3, 0.9 - i * 0.15);
      w(11.5 - t, 'farbell', 'room', 151 - m + up, 3, 0.45 + i * 0.1);
    });
    if (b % 2) w.chord(0, 'flute', 'room', [60 + up, 61 + up], 11.5, 0.5);
  },
  crumble(w, b) { // 崩階：裂聲一格一格靠近，然後腳下一空
    [[0, 1], [1.5, 0.5], [2.5, 0.7], [3, 0.9], [3.5, 1.1]].forEach(([t, v]) => w(t + (b % 3) * 2, 'clack', 'room', 0, 0.3, v));
    [0, 1, 2].forEach((i) => w(6 + i * 1.5, 'tock', 'room', 55 - i * 5 - (b % 2) * 2, 0.4, 1 - i * 0.2));
    if (b % 2) w(9, 'drum', 'room', 24, 2, 1.1);
    w(0, 'gale', 'room', 0, 12, b % 2 ? 0.8 : 0.45);
  },
  shelves(w, b) { // 書牆：到處都是翻頁與筆尖，偶爾有人低聲唸
    for (let i = 0; i < 12; i++) if ((i * 5 + b) % 4) w(i, 'clack', 'room', 0, 0.2, i % 3 ? 0.6 : 1);
    [0, 1.5, 3, 7.5, 9].forEach((t, i) => w(t, 'tock', 'room', [67, 66, 63, 72, 66][(i + b) % 5], 0.4, 1.1));
    w.line('chant', 'room', b % 2 ? [[0, 48, 2.6], [3, 49, 2.6], [6, 48, 5.5]] : [[0, 43, 11]], 0, 0.95);
    w.chord(0, 'strings', 'room', [72, 73], 11, 0.35);
  },
};

// ---------- 無面墓：同一個動機倒過來走。鼓抽掉大半，只剩倒放的鐘、壓著的低人聲、刮弦 ----------
const BACK = [[[6, 67, 2.5], [9, 66, 2.8]], [[3, 68, 5], [9, 67, 2.8]], [[6, 60, 5.5]], [[2, 63, 3], [8, 62, 3.5]]];
function faceless(w, bar, o, r) {
  const b = bar % 16;
  const in4 = b % 4;
  const shift = [0, 0, -1, 0, 3, 3, 1, 0, -4, -4, -2, -1, 0, 1, 0, -1][b];
  ROOM_LAYER[Object.hasOwn(ROOM_LAYER, o.room) ? o.room : 'hall'](w, b, o);
  w(0, 'bass', 'base', 36 + shift, 12.5, 0.6);
  // 倒放的鐘在小節尾巴漲起來，收在下一小節第一拍
  w(3, 'swell', 'base', [60, 54, 63, 55][in4] + shift, 9, 0.85);
  if (in4 !== 2) w(0, 'drum', 'base', 29, 2, 0.95);
  w(in4 === 1 ? 7 : 8, 'drum', 'base', 29, 2, 0.45);
  w.line('chant', 'base', in4 % 2 ? [[1, 43, 4], [6, 42, 5]] : [[0, 36, 10]], shift, 0.7);
  if (b % 2 === 0) w(5, 'scrape', 'base', 36 + shift, 4, 0.5);
  if (b % 8 === 0) w(0, 'wind', 'base', 0, 60, 0.9);
  // 人多起來才有脈搏，而且重音落在不該落的地方
  for (const t of [2, 5, 7, 10]) w(t, 'frame', 'perc', 45, 0.7, t === 7 ? 0.95 : 0.5);
  for (let i = 0; i < 12; i++) if (r() < 0.45) w(i, 'clack', 'perc', 0, 0.3, 0.3 + r() * 0.4);
  if (in4 === 3) [7.5, 8, 8.5, 9, 9.75, 10.75].forEach((t, i) => w(t, 'frame', 'perc', 52 - i, 0.5, 0.9 - i * 0.1)); // 越打越慢，像往回倒
  for (const [t, m] of [[0, 48], [3, 49], [6, 54], [9, 48]]) w(t, 'scrape', 'strings', m + shift, 2.4, 0.72);
  for (let i = 0; i < 12; i++) if (i % 5 !== 4) w(i, 'chop', 'strings', 36 + shift + [0, 0, 6, 0, 1][i % 5], 0.7, i % 5 ? 0.55 : 0.95);
  w.chord(0, 'horn', 'horn', [36 + shift, 42 + shift], 5, 1);
  w.line('horn', 'horn', BACK[in4], -12 + shift, 0.8);
  w.chord(0, 'choir', 'choir', [48 + shift, 49 + shift, 55 + shift], 12, 1.1);
  w.line('choir', 'choir', BACK[in4], shift, 0.7);
}

// ---------- 無名王：7/8，跟你一樣快。一段只有腳步與刮弦；二段他身上的名開始唸；三段全部的名一起喊 ----------
const STOLEN = [[[0, 55, 1.8], [2, 54, 1.8], [4, 56, 2.8]], [[0, 55, 3.6], [4, 48, 2.8]], [[0, 51, 1.8], [2, 50, 1.8], [4, 48, 2.8]], [[2, 54, 1.8], [4, 55, 2.8]]];
function nameless(w, bar, { phase = 1 }, r) {
  const b = bar % 24;
  const sec = 'ABACBD'[b >> 2];
  const in4 = b % 4;
  const shift = { A: [0, 0, 0, 1], B: [-2, -2, -1, 1], C: [5, 5, 3, 1], D: [6, 6, 1, 0] }[sec][in4];
  // 二二三：斬、斬、斬過去
  for (const [t, v] of [[[0, 1], [4, 0.75]], [[0, 1], [2, 0.7], [4, 0.95], [6, 0.5]], [[0, 1], [2, 0.8], [3, 0.6], [4, 1], [5.5, 0.8]]][phase - 1]) w(t, 'drum', 'base', 31, 1, v);
  for (const t of phase === 2 ? [0, 2, 4] : [0, 4]) w(t, 'scrape', 'base', (t === 4 ? 49 : 48) + shift + (phase > 1 ? 12 : 0), 1.8, [0.8, 1.2, 1.25][phase - 1]);

  for (let i = 0; i < 7; i++) if (phase > 1 || i % 2 === 0) w(i, 'chop', 'base', 36 + shift + [0, 0, 6, 0, 0, 1, 7][i], 0.4, i === 0 ? 1 : phase > 1 ? 0.68 : 0.5);
  w(0, 'bass', 'base', 36 + shift, 7.3, phase > 1 ? 0.25 : 0.5);
  w.chord(0, 'chant', 'base', [36 + shift, 43 + shift], 6.8, 0.4);
  if (in4 % 2) w(1, 'swell', 'base', 67 + shift, 6, 0.8);
  if (in4 === 3) w(0, 'murmur', 'base', 0, 6, 0.9);
  if (phase < 3) for (let i = 0; i < 7; i++) if (r() < 0.5) w(i + 0.5, 'clack', 'base', 0, 0.2, 0.45);
  if (phase > 1) {
    w.line('choir', 'base', STOLEN[in4], shift, 1);
    if (phase < 3) w.line('chant', 'base', STOLEN[(in4 + 1) % 4], shift - 12, 0.7); // 別人的句子，晚一輪
    for (const t of [1, 3, 5, 6]) w(t, 'frame', 'base', 47, 0.6, 0.7);
    for (let i = 0; i < 7; i++) w(i, 'strings', 'base', 67 + shift + [0, 1, 0, 6, 0, 1, 7][i], 0.6, 0.45);
  }
  if (phase > 2) {
    for (let i = 1; i < 14; i += 2) w(i / 2, 'strings', 'base', 79 + shift + [0, 1, 0, -1][i % 4], 0.45, 0.85);
    w.line('horn', 'base', STOLEN[in4], shift, 0.7);
    w.line('strings', 'base', STOLEN[in4], 12 + shift, 1.1); // 人聲不加厚：越到最後越尖、越乾
    w.line('choir', 'base', STOLEN[in4], 12 + shift, 1);
  }
  if (in4 === 0) w(0, 'toll', 'base', 30, 7, phase > 1 ? 0.7 : 0.5);
  // 每四小節最後三拍全部停下來，只剩唸名字的聲音：他收刀，你也該收腳
  if (in4 === 3) w.out.splice(0, w.out.length, ...w.out.filter((n) => n.t < 4 || n.i === 'murmur').map((n) => (n.t + n.d > 4 && n.i !== 'murmur' ? { ...n, d: 4 - n.t } : n)));
}

// ---------- 喪鐘王：4/4，三段越來越快、越來越厚；每四小節他自己的鐘敲一下 ----------
function boss(w, bar, { phase = 1 }, r) {
  const b = bar % 24;
  const sec = 'ABACBD'[b >> 2];
  const in4 = b % 4;
  const shift = { A: [0, 0, 1, 0], B: [-4, -4, -2, -1], C: [6, 6, 5, 1], D: [0, 1, 3, 6] }[sec][in4];
  // 低弦：第一段八分，第二段起十六分
  const n = phase > 1 ? 16 : 8;
  const riff = phase > 1 ? [0, 0, 7, 0, 6, 0, 0, 3, 0, 0, 8, 0, 7, 0, 6, 1] : [0, 0, 6, 0, 0, 7, 0, 1];
  for (let i = 0; i < n; i++) w((i * 4) / n, 'chop', 'base', 36 + shift + riff[i], 0.4, i % (n / 4) === 0 ? 1 : 0.6);
  if (phase > 2) for (let i = 0; i < 8; i++) w(i / 2, 'chop', 'base', 48 + shift + [0, 1, 0, 6][i % 4], 0.3, 0.55);
  w(0, 'bass', 'base', 36 + shift, 4.2, 0.5);
  // 鼓
  const kit = [[[0, 1], [1.5, 0.8], [2, 0.95], [3.5, 0.6]], [[0, 1], [0.75, 0.6], [1.5, 0.8], [2, 1], [2.75, 0.6], [3.5, 0.7]], [[0, 1], [0.5, 0.6], [1, 0.85], [1.5, 0.65], [2, 1], [2.5, 0.65], [3, 0.9], [3.5, 0.7]]][phase - 1];
  for (const [t, v] of kit) w(t, 'drum', 'base', 31, 1, v);
  for (const t of [1, 3]) w(t, 'frame', 'base', 46, 1, 0.95);
  if (phase > 1) for (let i = 0; i < 8; i++) w(i / 2 + 0.25, 'frame', 'base', 50 + (i % 3) * 2, 0.3, 0.32 + r() * 0.14);
  for (let i = 0; i < 8; i++) w(i / 2, 'clack', 'base', 0, 0.2, i % 2 ? 0.55 : 0.3);
  if (in4 === 3) [2, 2.5, 3, 3.25, 3.5, 3.75].forEach((t, i) => w(t, 'frame', 'base', 45 + i, 0.4, 0.55 + i * 0.08));
  // 號角：小二度相撞
  const horns = sec === 'A' || sec === 'C' ? [[0, [36, 42, 43], 1.3], [1.5, [36, 43, 44], 2.3]] : [[0, [36, 43, 48], 1.8], [2, [36, 42, 49], 1.8]];
  for (const [t, c, d] of horns) w.chord(t, 'horn', 'base', c.map((m) => m + shift + (phase > 2 ? 12 : 0)), d, phase > 1 ? 1.05 : 0.8);
  if (phase > 1) {
    for (let i = 0; i < 16; i++) w(i / 4, 'strings', 'base', 72 + shift + [0, 1, 0, -1][i % 4], 0.2, i % 4 ? 0.26 : 0.42);
  } else if (sec !== 'A') w.chord(0, 'strings', 'base', [67 + shift, 68 + shift], 4, 0.34);
  if (phase > 2) w.line('choir', 'base', CALL[in4].map(([t, m, d]) => [t / 3, m, d / 3]), 12, 1);
  else if (phase > 1 && in4 % 2 === 0) w.chord(0, 'choir', 'base', [48, 54, 55], 7.8, 0.85);
  if (in4 === 0) w(0, 'toll', 'base', phase > 2 ? 37 : 36, 8, 0.75);
}

// ---------- 抄經王：5/4，永遠多一拍；筆尖不停，人聲一句一句跟著唸 ----------
const VERSE = [[[0, 48, 1.4], [1.5, 49, 0.9], [2.5, 48, 2.3]], [[0, 51, 1.4], [1.5, 49, 0.9], [2.5, 46, 2.3]], [[0, 48, 0.9], [1, 54, 1.4], [2.5, 53, 2.3]], [[0, 51, 0.9], [1, 49, 0.9], [2, 48, 2.8]]];
function scribe(w, bar, { phase = 1 }, r) {
  const b = bar % 24;
  const sec = 'AABACB'[b >> 2];
  const in4 = b % 4;
  const shift = { A: [0, 0, 1, 0], B: [5, 5, 6, 1], C: [-4, -4, 1, 1] }[sec][in4];
  const n = phase > 1 ? 20 : 10;
  const pen = [0, 1, 0, 6, 0, 0, 1, 7, 6, 1];
  for (let i = 0; i < n; i++) w((i * 5) / n, 'tock', 'base', 60 + shift + pen[i % 10], 0.3, i % 4 ? 0.55 : 0.95);
  for (let i = 0; i < 5; i++) w(i, 'chop', 'base', 36 + shift + [0, 0, 6, 0, 1][i], 0.7, i === 0 || i === 3 ? 1 : 0.6);
  if (phase > 1) for (let i = 0; i < 5; i++) w(i + 0.5, 'chop', 'base', 36 + shift + [0, 7, 6, 0, 1][i], 0.4, 0.6);
  w(0, 'bass', 'base', 36 + shift, 5.2, 0.55);
  // 三加二：鼓落在第一與第四拍，聽起來總是差一步
  for (const [t, v] of [[[0, 1], [3, 0.85]], [[0, 1], [1.5, 0.6], [3, 0.95], [4.5, 0.6]], [[0, 1], [1, 0.65], [1.5, 0.7], [3, 1], [4, 0.75], [4.5, 0.7]]][phase - 1]) w(t, 'drum', 'base', 31, 1, v);
  for (let i = 0; i < 10; i++) w(i / 2, 'clack', 'base', 0, 0.2, i % 2 ? 0.5 : 0.28);
  if (phase > 1) for (const t of [2, 4]) w(t, 'frame', 'base', 50, 1, 0.8 + r() * 0.1);
  w.line('chant', 'base', VERSE[in4], shift, 0.9);
  if (phase > 1) w.line('choir', 'base', VERSE[in4].map(([t, m, d]) => [Math.min(4.5, t + 0.5), m, d]), 12 + shift, 0.75); // 晚半拍，像有人在抄
  w.chord(0, 'strings', 'base', [67 + shift, 73 + shift], 5, phase > 2 ? 0.55 : 0.3);
  if (phase > 2) {
    for (let i = 0; i < 10; i++) w(i / 2, 'strings', 'base', 72 + shift + pen[i], 0.4, 0.45);
    w.chord(0, 'horn', 'base', [36, 42, 48].map((m) => m + shift), 2.6, 1.25);
    w.chord(3, 'horn', 'base', [36, 43, 49].map((m) => m + shift), 1.8, 1.2);
    w.line('choir', 'base', VERSE[in4], 24 + shift, 1.1); // 第三段：上面再疊一個八度，像整座墓一起唸
    for (let i = 0; i < 10; i++) w(i / 2 + 0.25, 'frame', 'base', 54 + (i % 3) * 2, 0.3, 0.6);
  }
  if (in4 === 0) w(0, 'bell', 'base', 48, 8, 0.7);
}

// ---------- 跪下等你撕名：只剩心跳、風、一個壓著的音 ----------
function kneel(w, bar) {
  if (bar % 4 === 0) w(0, 'wind', 'base', 0, 18, 1);
  w(0, 'bass', 'base', 36, 4.4, 0.7);
  w(0, 'bass', 'base', bar % 2 ? 42 : 43, 4.4, 0.4);
  w(0, 'drum', 'base', 26, 1, 0.6);
  w(0.45, 'drum', 'base', 26, 1, 0.4);
  w(2, 'drum', 'base', 26, 1, 0.5);
  w.chord(0, 'strings', 'base', [72, 73], 4.4, 0.2);
}

// ---------- 屍潮：同一個動機翻成號角與人聲，全開 ----------
const HYMN = [
  [[0, 60, 3], [3, 67, 9]], [[0, 68, 3], [3, 66, 3], [6, 67, 6]], [[0, 72, 6], [6, 70, 6]], [[0, 68, 6], [6, 67, 6]],
  [[0, 63, 3], [3, 70, 9]], [[0, 72, 3], [3, 71, 3], [6, 72, 6]], [[0, 75, 6], [6, 74, 6]], [[0, 71, 12]],
];
const HYMN_CH = [[36, [48, 55, 63]], [32, [51, 56, 60]], [29, [53, 56, 60]], [31, [50, 55, 59]], [39, [51, 58, 63]], [32, [51, 56, 60]], [36, [51, 55, 60]], [31, [50, 55, 59]]];
function finale(w, bar, _o, r) {
  const b = bar % 8;
  const second = bar % 16 >= 8;
  const [root, ch] = HYMN_CH[b];
  for (let i = 0; i < 12; i++) {
    w(i, 'chop', 'base', root + (root < 34 ? 12 : 0) + [0, 0, 7, 0, 12, 7][i % 6], 0.8, i % 3 === 0 ? 1 : 0.6);
    w(i, 'strings', 'base', ch[i % 3] + 12 + (second ? 12 : 0), 0.8, i % 3 === 0 ? 0.55 : 0.36);
    if (r() < 0.9) w(i, 'clack', 'base', 0, 0.3, i % 3 === 0 ? 0.6 : 0.35);
  }
  w(0, 'bass', 'base', root, 12.4, 0.6);
  for (const [t, v] of [[0, 1], [2, 0.6], [3, 0.85], [6, 1], [8, 0.6], [9, 0.9], [10, 0.5], [11, 0.7]]) w(t, 'drum', 'base', 31, 2, v);
  for (const t of [3, 9]) w(t, 'frame', 'base', 48, 1, 1);
  w.line('horn', 'base', HYMN[b], -12, 0.95);
  w.line('choir', 'base', HYMN[b], 0, 0.95);
  w.chord(0, 'choir', 'base', ch, 12, 0.7);
  if (b % 4 === 0) w(0, 'toll', 'base', 36, 12, 0.8);
}

// ---------- 勝：六小節一句，之後只留餘燼般的底色 ----------
const WIN = [[36, [48, 55, 63]], [32, [51, 56, 60]], [39, [51, 58, 67]], [29, [53, 56, 60]], [31, [50, 55, 59]], [36, [48, 55, 64]]];
const WIN_TUNE = [[[0, 60, 1], [1, 67, 3]], [[0, 68, 1], [1, 72, 3]], [[0, 70, 2], [2, 67, 2]], [[0, 68, 2], [2, 65, 2]], [[0, 67, 2], [2, 71, 2]], [[0, 72, 6]]];
function win(w, bar) {
  if (bar < 6) {
    const [root, ch] = WIN[bar];
    w(0, 'bass', 'base', root, 4.4, 0.9);
    w.chord(0, 'choir', 'base', ch, 4.4, 1);
    w.line('horn', 'base', WIN_TUNE[bar], -12, 0.7);
    w.line('strings', 'base', WIN_TUNE[bar], 0, 0.42);
    w(0, 'drum', 'base', 31, 2, 0.9);
    if (bar % 2) w(3, 'drum', 'base', 31, 1, 0.5);
    if (bar === 0 || bar === 5) w(0, 'toll', 'base', 36, 8, 0.9);
    return;
  }
  const b = (bar - 6) % 4;
  if (b === 0) w(0, 'wind', 'base', 0, 18, 0.6);
  w(0, 'bass', 'base', [36, 36, 32, 34][b], 4.5, 0.6);
  w.chord(0, 'choir', 'base', [[48, 55, 64], [48, 55, 62], [51, 56, 60], [50, 53, 58]][b], 4.5, 0.4);
  if (b % 2) w(1, 'bell', 'base', b === 1 ? 67 : 65, 8, 0.24);
}

// ---------- 敗：動機反過來往下掉，剩風 ----------
const DEAD_TUNE = [[[0, 67, 1], [1, 66, 1], [2, 68, 2]], [[0, 67, 1], [1, 60, 3]], [[0, 63, 2], [2, 62, 2]], [[0, 60, 4]]];
function dead(w, bar) {
  if (bar < 4) {
    w.line('flute', 'base', DEAD_TUNE[bar], -12, 0.75);
    w(0, 'bass', 'base', [36, 32, 31, 36][bar], 4.5, 0.95);
    w.chord(0, 'choir', 'base', [[48, 51, 54], [48, 51, 56], [47, 50, 55], [48, 51, 55]][bar], 4.5, 0.55);
    if (bar % 3 === 0) w(0, 'toll', 'base', 35, 8, 0.8);
    if (bar === 0) w(0, 'wind', 'base', 0, 18, 0.7);
    return;
  }
  const b = (bar - 4) % 4;
  if (b === 0) w(0, 'wind', 'base', 0, 18, 1);
  w(0, 'bass', 'base', b === 3 ? 35 : 36, 4.5, 0.6);
  if (b === 2) w(0, 'toll', 'base', 35, 8, 0.45);
}

const WRITERS = { title, battle, boss, scribe, faceless, nameless, kneel, finale, win, dead };
export function barNotes(song, bar, { phase = 1, room = 'hall', tension: tight = 0 } = {}) {
  const w = writer();
  const opts = { phase: Math.max(1, Math.min(3, phase)), room, tension: tight };
  WRITERS[song](w, bar, opts, rng(bar * 137 + song.length * 19));
  return w.out.sort((a, b) => a.t - b.t);
}
