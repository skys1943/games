// 音色庫：每個名字對應一段事先算好的波形。遊戲中只播放緩衝，手機負擔低。
import { SR, rng, buf, noise, filter, decay, shape, sweep, modes, add, drive, finish, sustained } from './dsp.js';

const gauss = (f, c, w) => Math.exp(-(((f - c) / w) ** 2));
const hump = (k, e = 1) => (p) => Math.sin(Math.PI * p ** k) ** e;

// 不規則顆粒：碎石、火星、電弧
function granular(sec, r, rate, lenS) {
  const b = noise(sec, r);
  const k = Math.exp(-1 / (lenS * SR));
  let v = 0;
  for (let i = 0; i < b.length; i++) {
    if (r() < rate / SR) v = Math.min(1.4, v + 0.3 + r() * 0.8);
    v *= k;
    b[i] *= v;
  }
  return b;
}

// 骨頭：短促、乾、不成倍數
function bone(r, count, sec, low = 600) {
  const b = buf(sec);
  for (let i = 0; i < count; i++) {
    const at = r() ** 2 * sec * 0.6;
    const f = low + r() * low * 3;
    modes(b, at, 0.4 + r() * 0.6, [[f, 1, 0.009], [f * 1.7, 0.7, 0.006], [f * 2.6, 0.4, 0.003]], r);
    add(b, decay(noise(0.012, r), 0, 0.0025), 0.6, at);
  }
  return filter(b, 'hp', 220);
}

// 喉嚨：不穩的低頻脈衝串經過母音共鳴
function throat(sec, r, pitch, forms, rough) {
  const src = buf(sec);
  let ph = 0, wob = 0;
  for (let i = 0; i < src.length; i++) {
    if ((i & 63) === 0) wob = wob * 0.9 + (r() - 0.5) * rough;
    ph += (pitch(i / src.length) * (1 + wob)) / SR;
    if (ph >= 1) ph -= 1;
    src[i] = (1 - ph) ** 5 - 0.166 + (r() - 0.5) * 0.25 * (1 - ph);
  }
  const out = buf(sec);
  for (const [f, q, g] of forms) add(out, filter(src.slice(), 'bp', f, q), g);
  return drive(out, 2.5);
}

// 鐘：帶小三度的青銅泛音；每個泛音都成對微偏，聽起來會「嗡——嗡——」
const BRONZE = [[0.5, 0.75, 1.5], [1, 0.8, 1.15], [1.19, 0.6, 0.9], [1.5, 0.35, 0.65], [2, 0.8, 0.7], [2.52, 0.35, 0.4], [3.01, 0.32, 0.32], [4.1, 0.26, 0.22], [5.43, 0.18, 0.14], [6.8, 0.12, 0.09], [8.4, 0.09, 0.06]];
function bronze(sec, f, long, r, bright = 1) {
  const b = buf(sec);
  modes(b, 0, 1, BRONZE.map(([m, g, d]) => [f * m, g * (m > 2 ? bright : 1), d * long]), r);
  return modes(b, 0, 0.5, BRONZE.slice(0, 7).map(([m, g, d]) => [f * m * 1.004 + 0.7, g, d * long]), r);
}

// 電弧：尖、乾、斷續
function arc(r, sec, top) {
  const b = decay(filter(granular(sec, r, 750, 0.0007), 'hp', 1900), 0, sec * 0.28);
  add(b, decay(filter(noise(0.05, r), 'hp', 1200), 0, 0.005), 1.4);
  const w = sweep(0.12, top, 380, 0.014, 0.03, 0.0005);
  for (let i = 0; i < w.length; i++) w[i] *= Math.sign(Math.sin((i / SR) * 6.283 * 118)) * 0.5 + 0.7;
  return drive(add(b, w, 0.7), 2.2);
}

const one = {
  // ---- 介面 ----
  tick: (r) => add(modes(buf(0.09), 0, 1, [[520, 1, 0.012], [1310, 0.5, 0.008], [2900, 0.25, 0.004]], r), decay(filter(noise(0.02, r), 'lp', 3000), 0, 0.003), 0.6),
  dull: (r) => modes(add(buf(0.16), decay(filter(noise(0.1, r), 'lp', 900), 0, 0.012), 1.2), 0, 0.8, [[172, 1, 0.024], [263, 0.6, 0.018], [611, 0.3, 0.008]], r),
  // ---- 低頻衝擊 ----
  thud(r) {
    const b = drive(sweep(0.34, 180, 50, 0.026, 0.07), 2.2);
    modes(b, 0, 0.75, [[215, 0.8, 0.05], [342, 0.8, 0.036], [575, 0.6, 0.024], [910, 0.4, 0.012]], r); // 中頻肉身，手機喇叭也聽得到
    return add(b, decay(filter(noise(0.2, r), 'lp', 1000), 0.001, 0.03), 1.4);
  },
  sub(r) {
    const b = drive(sweep(0.8, 128, 35, 0.05, 0.19), 2.6);
    modes(b, 0, 0.7, [[150, 0.8, 0.1], [236, 0.8, 0.075], [395, 0.6, 0.045], [640, 0.4, 0.025]], r);
    return add(b, decay(filter(noise(0.4, r), 'lp', 700), 0.002, 0.07), 1.5);
  },
  boom(r) {
    const b = drive(sweep(1.7, 175, 34, 0.07, 0.32), 3.2);
    add(b, decay(filter(noise(1.7, r), 'lp', (p) => 3400 * (1 - p) ** 7 + 110), 0.002, 0.24), 2.4);
    return add(b, decay(filter(granular(1.4, r, 45, 0.012), 'bp', 900, 0.6), 0.03, 0.35), 1.3, 0.05);
  },
  // ---- 雷 ----
  zap1: (r) => arc(r, 0.3, 5200),
  zap2: (r) => arc(r, 0.26, 6400),
  zap3: (r) => arc(r, 0.34, 4400),
  thunder(r) {
    const b = arc(r, 1.3, 5000);
    add(b, decay(filter(noise(1.3, r), 'lp', (p) => 4200 * (1 - p) ** 6 + 120), 0.002, 0.16), 2);
    return add(b, decay(filter(granular(1.2, r, 38, 0.02), 'lp', 420), 0.02, 0.35), 3.2, 0.05);
  },
  // ---- 刃 ----
  blade(r) {
    const b = shape(filter(noise(0.42, r), 'bp', (p) => 700 + 5200 * Math.sin(Math.PI * p ** 0.7) ** 2, 1.5), hump(0.5, 1.6));
    return modes(b, 0.05, 0.22, [[2310, 1, 0.12], [3470, 0.9, 0.1], [4830, 0.7, 0.08], [6250, 0.5, 0.05]], r);
  },
  slice(r) {
    const b = decay(filter(granular(0.24, r, 420, 0.004), 'bp', (p) => 3600 - 2400 * p, 0.9), 0.001, 0.045);
    return modes(b, 0, 0.35, [[1870, 1, 0.03], [2950, 0.8, 0.024], [4410, 0.6, 0.016]], r);
  },
  // ---- 火 ----
  firefall: (r) => shape(add(filter(noise(0.6, r), 'bp', (p) => 2600 - 2150 * p, 0.8), filter(granular(0.6, r, 120, 0.006), 'lp', 1400), 0.9), (p) => p ** 1.6 * Math.min(1, (1 - p) * 14)),
  fireburst(r) {
    const b = decay(filter(noise(1.3, r), 'lp', (p) => 4600 * (1 - p) ** 5 + 180), 0.004, 0.26);
    add(b, drive(sweep(1, 170, 38, 0.06, 0.2), 3), 0.5);
    return add(b, decay(filter(granular(1.2, r, 70, 0.005), 'bp', 2300, 0.7), 0.03, 0.4), 0.8, 0.05);
  },
  ember: (r) => add(shape(filter(noise(0.3, r), 'bp', (p) => 1300 - 800 * p, 0.7), hump(0.3, 1.6)), sweep(0.25, 130, 60, 0.03, 0.05), 0.7),
  sizzle: (r) => decay(filter(granular(0.3, r, 260, 0.002), 'hp', 2400), 0.004, 0.07),
  // ---- 土、石、骨 ----
  bone1: (r) => bone(r, 6, 0.2),
  bone2: (r) => bone(r, 9, 0.28, 480),
  bone3: (r) => bone(r, 5, 0.16, 760),
  bones: (r) => add(bone(r, 26, 0.95, 520), bone(r, 8, 0.7, 300), 0.7, 0.12),
  dirt(r) {
    const b = shape(filter(granular(1.1, r, 85, 0.014), 'lp', (p) => 620 + 900 * p), hump(0.6, 1.2));
    return add(b, shape(filter(granular(1, r, 40, 0.004), 'bp', 1700, 0.8), hump(0.8)), 0.5, 0.08);
  },
  stone(r) { // 石塊碎落
    const b = decay(filter(noise(1, r), 'lp', (p) => 2200 * (1 - p) ** 4 + 160), 0.001, 0.09);
    for (let i = 0; i < 18; i++) modes(b, 0.02 + r() ** 1.6 * 0.7, (0.25 + r() * 0.35) * (1 - i / 26), [[300 + r() * 900, 1, 0.012], [900 + r() * 1600, 0.6, 0.007]], r);
    return b;
  },
  flesh1: (r) => decay(filter(granular(0.26, r, 210, 0.007), 'lp', (p) => 1900 - 1300 * p), 0.001, 0.055),
  flesh2: (r) => decay(filter(granular(0.4, r, 120, 0.011), 'lp', (p) => 1100 - 700 * p), 0.004, 0.09),
  // ---- 鐵 ----
  clang(r) {
    const b = modes(buf(0.7), 0, 1, [[873, 0.8, 0.15], [1490, 1, 0.13], [2261, 0.9, 0.1], [3390, 0.7, 0.07], [4730, 0.5, 0.05]], r);
    return add(b, decay(filter(noise(0.04, r), 'hp', 2200), 0, 0.005), 1.5);
  },
  shatter(r) { // 盾裂：木、鐵一起飛
    const b = drive(add(decay(noise(0.9, r), 0, 0.022), modes(buf(0.9), 0, 1, [[247, 1, 0.16], [389, 0.9, 0.12], [1310, 0.8, 0.09], [2140, 0.7, 0.07]], r), 0.9), 2);
    for (let i = 0; i < 14; i++) modes(b, 0.05 + r() ** 1.5 * 0.55, 0.35 * r() + 0.12, [[1500 + r() * 3000, 1, 0.03], [420 + r() * 500, 0.8, 0.012]], r);
    return b;
  },
  scrape(r) { // 沉重的鐵拖過石頭，往上翹
    const b = shape(filter(granular(0.9, r, 380, 0.003), 'bp', (p) => 700 + 1700 * p, 2.2), (p) => p ** 0.7 * Math.min(1, (1 - p) * 9));
    return add(b, shape(filter(granular(0.9, r, 60, 0.016), 'lp', 380), hump(0.8)), 1.4);
  },
  creak(r) { // 木與皮帶繃緊
    const b = throat(0.55, r, (p) => 48 + 95 * p * p, [[520, 7, 1], [1240, 8, 0.8], [2300, 8, 0.4]], 0.12);
    return shape(b, hump(0.7));
  },
  glint(r) {
    const b = buf(1.1);
    [1047, 1568, 2093, 3136].forEach((f, i) => modes(b, i * 0.055, 0.8 - i * 0.12, [[f, 1, 0.2], [f * 2.76, 0.35, 0.09], [f * 1.003, 0.6, 0.18]], r));
    return b;
  },
  // ---- 鐘 ----
  great(r) { // 喪鐘：槌擊、石板震動、六秒長鳴
    const b = bronze(6, 131, 1.35, r, 1.15);
    add(b, drive(sweep(1.4, 150, 33, 0.07, 0.3), 3), 1.5);
    add(b, decay(filter(noise(0.3, r), 'lp', 2600), 0, 0.02), 3);
    modes(b, 0, 0.9, [[437, 1, 0.09], [811, 0.8, 0.06], [1377, 0.6, 0.04], [2260, 0.4, 0.025]], r);
    return drive(b, 0.5);
  },
  bell: (r) => bronze(4.5, 262, 1.1, r, 0.8),
  crackbell(r) { // 鐘裂開
    const b = drive(modes(buf(2.2), 0, 1, [[139, 0.8, 0.5], [196, 0.7, 0.4], [311, 0.9, 0.3], [466, 1, 0.26], [747, 0.9, 0.2], [1181, 0.8, 0.15], [1873, 0.7, 0.1], [2790, 0.5, 0.07]], r), 1.8);
    add(b, decay(noise(0.4, r), 0, 0.04), 1.4);
    for (let i = 0; i < 20; i++) modes(b, 0.06 + r() ** 1.4 * 1.1, 0.15 + r() * 0.25, [[900 + r() * 2600, 1, 0.07], [1900 + r() * 3000, 0.5, 0.04]], r);
    return b;
  },
  chime(r) { // 懸鐘：小口、清亮、收得快
    const b = bronze(2.6, 494, 0.95, r, 1.3);
    modes(b, 0, 0.5, [[3120, 1, 0.12], [4710, 0.7, 0.07], [6900, 0.4, 0.03]], r);
    return add(b, decay(filter(noise(0.03, r), 'hp', 2500), 0, 0.003), 0.8);
  },
  chain(r) { // 鎖鏈嘩啦收緊
    const b = buf(0.75);
    for (let i = 0; i < 22; i++) {
      const f = 1300 + r() * 1500;
      modes(b, 0.55 * (i / 22) ** 0.7 + r() * 0.02, 0.25 + r() * 0.5, [[f, 1, 0.03], [f * 1.47, 0.8, 0.022], [f * 2.31, 0.6, 0.015], [f * 3.3, 0.3, 0.009]], r);
    }
    return modes(b, 0.55, 1, [[412, 0.8, 0.09], [977, 1, 0.08], [2140, 0.7, 0.05]], r);
  },
  // ---- 木、玻璃、冰 ----
  wood: (r) => add(modes(buf(0.35), 0, 1, [[128, 1, 0.055], [223, 0.9, 0.04], [391, 0.8, 0.026], [702, 0.5, 0.014]], r), decay(filter(noise(0.1, r), 'bp', 1100, 0.7), 0, 0.012), 1.3),
  splinter(r) { // 棺板爆開
    const b = decay(filter(noise(1, r), 'bp', (p) => 1700 - 1200 * p, 0.6), 0, 0.05);
    add(b, one.wood(r), 1.1);
    for (let i = 0; i < 16; i++) { const f = 230 + r() * 700; modes(b, 0.03 + r() ** 1.5 * 0.65, 0.5 * (1 - i / 24), [[f, 1, 0.022], [f * 1.8, 0.8, 0.014], [f * 3.4, 0.5, 0.006]], r); }
    return b;
  },
  glass(r) {
    const b = decay(filter(noise(0.6, r), 'hp', 3000), 0, 0.01);
    for (let i = 0; i < 9; i++) modes(b, r() ** 2 * 0.3, 0.3 + r() * 0.5, [[2300 + r() * 2600, 1, 0.05], [5200 + r() * 3000, 0.5, 0.025]], r);
    return b;
  },
  ice(r) { // 結霜：細裂紋一路爬上去
    const b = buf(0.6);
    for (let i = 0; i < 30; i++) { const k = i / 30; modes(b, k ** 0.8 * 0.45, 0.25 + k * 0.5, [[2400 + k * 3600 + r() * 700, 1, 0.012 + k * 0.025], [6200 + r() * 3500, 0.4, 0.008]], r); }
    return add(b, shape(filter(noise(0.55, r), 'hp', 4200), (p) => p * (1 - p)), 0.8);
  },
  iceburst(r) {
    const b = add(decay(noise(0.8, r), 0, 0.012), sweep(0.3, 240, 90, 0.02, 0.05), 0.8);
    for (let i = 0; i < 24; i++) modes(b, 0.005 + r() ** 1.8 * 0.5, 0.2 + r() * 0.4, [[1700 + r() * 4200, 1, 0.03], [4000 + r() * 4500, 0.5, 0.015]], r);
    return b;
  },
  // ---- 吞雷管、火浪、皮 ----
  beam(r) { // 雷柱：一整片撕過去，不是一下
    const b = shape(filter(granular(1.1, r, 1500, 0.0011), 'hp', 900), (p) => Math.min(1, p * 60) * (1 - p) ** 2.2);
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const p = i / b.length;
      ph += (150 - 95 * p) / SR;
      b[i] += ((ph % 1) - 0.5) * 1.5 * (1 - p) ** 2 * Math.min(1, p * 90);
    }
    add(b, decay(noise(0.2, r), 0, 0.012), 2);
    return drive(add(b, sweep(1, 210, 36, 0.09, 0.26), 0.9), 2.6);
  },
  firewave: (r) => shape(add(filter(noise(1.7, r), 'lp', (p) => 380 + 2600 * Math.sin(Math.PI * p) ** 2), filter(granular(1.7, r, 55, 0.007), 'bp', 1500, 0.7), 1.2), hump(0.55, 1.1)),
  skin: (r) => shape(filter(granular(0.4, r, 130, 0.006), 'bp', (p) => 2700 - 1500 * p, 0.8), hump(0.5)),
  // ---- 風、氣 ----
  whoosh: (r) => shape(filter(noise(0.42, r), 'bp', (p) => 240 + 760 * Math.sin(Math.PI * p) ** 2, 0.9), hump(0.75, 2)),
  suck: (r) => shape(add(filter(noise(0.5, r), 'bp', (p) => 260 + 2400 * p ** 3, 1), sweep(0.5, 45, 160, 0.4, 3), 0.5), (p) => p ** 3 * Math.min(1, (1 - p) * 40)),
  fall: (r) => shape(add(sweep(0.8, 980, 210, 0.5, 9), filter(noise(0.8, r), 'bp', (p) => 1900 - 1300 * p, 2), 1.6), (p) => p ** 1.2 * Math.min(1, (1 - p) * 16)),
  soul(r) { // 魂彈：空心的哀鳴
    const b = buf(0.8);
    for (const [m, g] of [[1, 1], [1.5, 0.5], [2.03, 0.4], [3.1, 0.15]]) add(b, sweep(0.8, 620 * m, 250 * m, 0.22, 0.24, 0.02), g);
    return add(b, shape(filter(noise(0.7, r), 'bp', 900, 3), hump(0.4)), 0.9);
  },
  chant: (r) => shape(throat(0.8, r, (p) => 92 + 10 * Math.sin(p * 40), [[340, 6, 1], [760, 8, 0.7], [2500, 9, 0.35]], 0.03), hump(0.8, 0.8)),
  rip(r) { // 撕裂
    const b = shape(filter(granular(0.8, r, 420, 0.003), 'bp', (p) => 900 + 3200 * p, 0.8), (p) => Math.min(1, p * 5) * (1 - p) ** 0.6);
    return add(b, bone(r, 12, 0.6, 700), 0.4);
  },
  // ---- 喉嚨 ----
  groan: (r) => shape(throat(1.2, r, (p) => 60 + 36 * Math.sin(Math.PI * p ** 0.7), [[410, 5, 1], [930, 7, 0.6], [2300, 6, 0.25]], 0.06), hump(0.7, 1.2)),
  snarl: (r) => shape(throat(0.42, r, (p) => 72 + 90 * p, [[700, 4, 1], [1450, 5, 0.9], [2800, 5, 0.6]], 0.18), (p) => Math.min(1, p * 8) * (1 - p) ** 0.5),
  gasp: (r) => shape(throat(0.32, r, (p) => 160 - 70 * p, [[620, 4, 1], [1150, 6, 0.7], [2500, 6, 0.4]], 0.05), (p) => Math.min(1, p * 20) * (1 - p) ** 1.6),
  grunt: (r) => shape(throat(0.28, r, (p) => 138 - 48 * p, [[540, 4, 1], [1020, 5, 0.8], [2650, 6, 0.3]], 0.03), (p) => Math.min(1, p * 25) * (1 - p) ** 1.8),
  roar(r) { // 鐘裡傳出來的吼
    const b = shape(throat(2.2, r, (p) => 40 + 34 * Math.sin(Math.PI * p ** 0.5), [[290, 3, 1], [660, 4, 0.9], [1500, 4, 0.5], [2700, 4, 0.3]], 0.09), (p) => Math.min(1, p * 14) * (1 - p) ** 0.9);
    return add(b, bronze(2.2, 98, 0.5, r, 0.4), 0.16);
  },
  heart(r) {
    const b = drive(sweep(0.5, 98, 46, 0.03, 0.055, 0.004), 2);
    return filter(add(b, drive(sweep(0.25, 118, 54, 0.02, 0.04, 0.004), 2), 0.7, 0.19), 'lp', 480);
  },
  // ---- 音樂用 ----
  drum(r) { // 大皮鼓：低、鬆
    const b = drive(sweep(1.2, 104, 49, 0.04, 0.22), 2);
    modes(b, 0, 0.45, [[98, 0.8, 0.13], [153, 0.6, 0.1], [241, 0.45, 0.06]], r);
    return add(b, decay(filter(noise(0.2, r), 'lp', 1100), 0, 0.02), 1.2);
  },
  frame(r) { // 框鼓
    const b = drive(sweep(0.4, 235, 132, 0.02, 0.075), 1.7);
    return add(b, decay(filter(noise(0.14, r), 'bp', 1900, 0.5), 0, 0.02), 1);
  },
  clack: (r) => bone(r, 2, 0.1, 1100),
  chop(r) { // 低弦短弓
    const b = sustained(1, 65, 34, [{ detune: 0, vib: 1, depth: 0, gain: 1 }, { detune: 1, vib: 1, depth: 0, gain: 0.6 }], (p, f) => (1 / p ** 0.85) * (0.35 + gauss(f, 240, 160) + 0.8 * gauss(f, 720, 300)) * (f > 2300 ? 0.4 : 1), r);
    add(b, decay(filter(noise(0.1, r), 'bp', 2100, 0.7), 0.004, 0.02), 1.6);
    return drive(decay(b, 0.008, 0.17), 1.5);
  },
};

const voices3 = (d, vib, depth) => [-d, 0, d].map((x, i) => ({ detune: x, vib: vib + i * 0.5, depth, gain: i === 1 ? 1 : 0.75 }));

// 重的持續音寫成 generator：每 yield 一次就可以讓出主執行緒，手機才不會頓
function* sus(sec, f0, partials, voices, amp, r) {
  const b = buf(sec);
  for (const v of voices) { add(b, sustained(sec, f0, partials, [v], amp, r)); yield; }
  return b;
}

const loops = {
  // 遊戲中的連續聲
  fire(r) {
    const b = filter(noise(2, r), 'lp', 420, 0.7, true);
    add(b, filter(granular(2, r, 16, 0.05), 'bp', 620, 0.8, true), 1.1);
    return add(b, filter(granular(2, r, 34, 0.003), 'bp', 2500, 0.7, true), 1.2);
  },
  arcs: (r) => add(filter(granular(1.5, r, 210, 0.0012), 'hp', 1700, 0.7, true), sustained(1.5, 118, 24, [{ detune: 0, vib: 2, depth: 0.05, gain: 1 }], (p) => 0.09 / p ** 0.5, r)),
  tearing: (r) => add(filter(granular(2, r, 300, 0.004), 'bp', 1500, 0.8, true), filter(granular(2, r, 45, 0.02), 'lp', 500, 0.8, true), 1.6),
  *domehum(r) { return yield* sus(2, 131, 9, voices3(1.5, 3, 0.04), (p) => [0, 0.9, 1, 0.35, 0.6, 0.3, 0.3, 0.1, 0.2, 0.1][p], r); },
  *whine(r) { return yield* sus(2, 220, 14, voices3(1, 7, 0.05), (p) => (p % 2 ? 1 : 0.45) / p ** 0.8, r); },
  *horde(r) { // 遠處一大群死人
    const b = buf(3);
    for (let i = 0; i < 9; i++) {
      const f0 = 55 + r() * 45;
      const v = shape(throat(1.1, r, (p) => f0 + 30 * Math.sin(Math.PI * p), [[330 + r() * 260, 5, 1], [850 + r() * 300, 7, 0.5]], 0.07), hump(0.8));
      const o = Math.floor(r() * b.length), g = 0.4 + r() * 0.6;
      for (let j = 0; j < v.length; j++) b[(o + j) % b.length] += v[j] * g;
      yield;
    }
    return b;
  },
  // 音樂持續音
  wind: (r) => filter(add(filter(noise(4, r), 'bp', 420, 2.5, true), filter(noise(4, r), 'bp', 760, 6, true), 0.7), 'lp', 1600, 0.7, true),
  *bass(r) { return yield* sus(2, 65, 40, voices3(0.5, 5, 0.02), (p, f) => (1 / p) * (0.3 + 1.1 * gauss(f, 210, 120) + 0.7 * gauss(f, 460, 200) + 0.25 * gauss(f, 1200, 400)), r); },
  *strings(r) { return yield* sus(2, 262, 18, voices3(1.5, 5.5, 0.03), (p, f) => (1 / p) * (0.5 + 0.6 * gauss(f, 900, 500) + 0.35 * gauss(f, 2600, 700)), r); },
  *choir(r) { return yield* sus(2, 131, 26, voices3(1, 5, 0.045), (p, f) => p ** -0.45 * (gauss(f, 400, 160) + 0.5 * gauss(f, 780, 150) + 0.1 * gauss(f, 2650, 350) + 0.05), r); },
  *horn(r) { return drive(finish(yield* sus(2, 98, 34, voices3(0.5, 4.5, 0.01), (p, f) => p ** -0.7 * (0.35 + gauss(f, 480, 380)) * (f > 2300 ? 0.3 : 1), r), 0.9, true), 1.6); },
  flute: (r) => add(sustained(2, 392, 6, [{ detune: 0, vib: 4.5, depth: 0.05, gain: 1 }], (p) => [0, 1, 0.28, 0.16, 0.05, 0.03, 0.01][p], r), filter(noise(2, r), 'bp', 1150, 1.2, true), 0.3),
};

// 第三座墓的音色。放在最後，前面音色的亂數種子才不會跟著變
const late = {
  revbell: (r) => shape(bronze(2.4, 262, 1.1, r, 0.8).reverse(), (p) => p ** 1.4 * Math.min(1, (1 - p) * 26)), // 倒放的鐘：由無到有，然後被掐斷
  gritstring(r) { // 弓死死壓著低弦刮過去，音高幾乎壓碎
    const b = sustained(1.9, 65, 46, [{ detune: 0, vib: 1, depth: 0, gain: 1 }, { detune: 2.6, vib: 3, depth: 0.03, gain: 0.8 }], (p, f) => (1 / p ** 0.5) * (0.15 + gauss(f, 420, 260) + 0.9 * gauss(f, 1900, 700)), r);
    const g = granular(1.9, r, 520, 0.0035);
    let env = 0;
    for (let i = 0; i < b.length; i++) { env += (Math.abs(g[i]) - env) * 0.02; b[i] *= 0.25 + env * 5; }
    add(b, filter(g, 'bp', 1500, 1.4), 5);
    return drive(shape(b, hump(0.55, 0.8)), 1.2);
  },
  whisper(r) { // 很多人湊在耳邊唸一個聽不清的名字
    const b = buf(1.5);
    for (const [f, q, g, sp] of [[520, 5, 1, 7.1], [1250, 6, 0.9, 5.3], [2700, 7, 0.7, 8.7]]) add(b, shape(filter(noise(1.5, r), 'bp', (p) => f * (1 + 0.25 * Math.sin(p * sp * 3)), q), (p) => Math.max(0, Math.sin(p * Math.PI * sp)) ** 1.5), g);
    return shape(b, hump(0.8, 0.8));
  },
  // ---- 命中的起音：每招一種材質 ----
  volthit(r) { // 電裂：極短、極尖，停得乾脆
    const b = decay(filter(granular(0.13, r, 1300, 0.0005), 'hp', 2300), 0, 0.022);
    return drive(add(b, decay(filter(noise(0.03, r), 'hp', 1700), 0, 0.003), 1.5), 1.6);
  },
  cleave(r) { // 切肉：刃口先咬進去一下，後面是悶而寬的一記剁
    const b = drive(sweep(0.5, 210, 62, 0.03, 0.085), 2.2);
    modes(b, 0.004, 0.6, [[168, 1, 0.07], [287, 0.9, 0.05], [463, 0.6, 0.03]], r);
    add(b, decay(filter(noise(0.4, r), 'lp', (p) => 1500 * (1 - p) ** 3 + 180), 0.003, 0.05), 1.8);
    add(b, decay(filter(granular(0.3, r, 260, 0.004), 'bp', (p) => 3300 - 2300 * p, 1), 0.001, 0.022), 1.3);
    return modes(b, 0, 0.12, [[2140, 1, 0.035], [3260, 0.7, 0.025]], r);
  },
  scorch(r) { // 悶燒：火舌舔上來，沒有尖的起音
    const b = decay(filter(noise(0.42, r), 'bp', (p) => 720 - 420 * p, 0.8), 0.018, 0.08);
    return add(b, decay(filter(granular(0.4, r, 110, 0.003), 'bp', 1500, 0.8), 0.01, 0.09), 0.4);
  },
  claw(r) { // 三道爪痕：乾骨頭刮過去
    const b = buf(0.24);
    for (let i = 0; i < 3; i++) add(b, shape(filter(granular(0.1, r, 520, 0.0016), 'bp', (p) => 1250 + 700 * p + i * 130, 3), hump(0.5, 1.2)), 1 - i * 0.18, i * 0.042);
    return add(b, bone(r, 5, 0.16, 820), 0.35, 0.01);
  },
  boneburst(r) { // 骨爆：一聲折斷，碎骨往外彈
    const b = decay(filter(noise(0.6, r), 'lp', (p) => 2600 * (1 - p) ** 4 + 200), 0, 0.035);
    modes(b, 0, 0.9, [[310, 1, 0.045], [540, 0.9, 0.03], [1130, 0.6, 0.014]], r);
    return add(b, bone(r, 16, 0.55, 430), 0.8, 0.012);
  },
  inkwet(r) { // 墨：濕、黏，尾巴冒一個泡
    const b = decay(filter(granular(0.3, r, 170, 0.008), 'lp', 850), 0.002, 0.05);
    return add(b, sweep(0.16, 210, 520, 0.05, 0.03, 0.006), 0.5, 0.05);
  },
  // ---- 擊殺收尾 ----
  char(r) { // 焦裂：一聲脆斷，殘電再跳兩下
    const b = decay(filter(granular(0.5, r, 240, 0.0011), 'bp', 1700, 0.9), 0, 0.1);
    for (const [at, g] of [[0, 1], [0.15, 0.5], [0.27, 0.32]]) add(b, decay(filter(noise(0.04, r), 'bp', 1900, 0.8), 0, 0.0045), g * 1.5, at);
    return modes(b, 0, 0.3, [[1420, 1, 0.012], [2380, 0.7, 0.008]], r);
  },
  sever(r) { // 斷開：骨頭先折，肉被扯開，重的落下
    const b = modes(buf(0.62), 0, 1, [[236, 1, 0.05], [402, 0.9, 0.032], [710, 0.6, 0.018]], r);
    add(b, decay(filter(noise(0.05, r), 'bp', 1300, 0.6), 0, 0.007), 1.6);
    add(b, shape(filter(granular(0.3, r, 190, 0.007), 'lp', (p) => 1500 - 1000 * p), hump(0.5)), 1.5, 0.03);
    return add(b, drive(sweep(0.36, 150, 52, 0.03, 0.07), 2), 0.8, 0.2);
  },
  ash(r) { // 化灰：長長一口嘶聲，越來越細
    const b = shape(filter(noise(1.15, r), 'bp', (p) => 3300 + 2600 * p, 1), (p) => Math.min(1, p * 9) * (1 - p) ** 2.2);
    return add(b, shape(filter(granular(1.1, r, 60, 0.002), 'bp', 2900, 1), (p) => (1 - p) ** 1.5), 0.5);
  },
  scatter(r) { // 散骨：一塊塊落地彈開，越彈越密越小
    const b = buf(0.85);
    for (let i = 0; i < 15; i++) { const p = i / 15, f = 620 + r() * 780; modes(b, 0.02 + p ** 0.75 * 0.62 + r() * 0.02, (1 - p) ** 0.8 * (0.5 + r() * 0.5), [[f, 1, 0.014], [f * 1.63, 0.7, 0.009], [f * 2.7, 0.35, 0.004]], r); }
    return filter(b, 'hp', 380);
  },
  platecrack(r) { // 鐵甲繃裂：先是金屬被撐到嘎吱作響，啪地斷開，碎片一塊塊砸在石板上彈幾下
    const b = shape(filter(granular(0.16, r, 420, 0.003), 'bp', (p) => 700 + 1500 * p, 2.5), (p) => p ** 2);
    const o = buf(1.7); add(o, b, 0.8);
    add(o, decay(filter(noise(0.3, r), 'lp', (p) => 5200 * (1 - p) ** 4 + 260), 0, 0.03), 2, 0.13);
    modes(o, 0.13, 1, [[187, 1, 0.16], [311, 0.9, 0.12], [523, 0.7, 0.09], [871, 0.5, 0.06], [1433, 0.35, 0.035]], r);
    for (let i = 0; i < 7; i++) { // 每片落地：悶的一下加短短的鐵聲，之後越彈越小
      const f = 330 + r() * 620, at = 0.62 + r() * 0.36;
      for (let k = 0; k < 3; k++) { const t = at + [0, 0.17, 0.27][k] * (0.8 + r() * 0.4), g = 0.42 * 0.42 ** k; modes(o, t, g, [[f, 1, 0.05], [f * 1.52, 0.8, 0.036], [f * 2.76, 0.45, 0.02], [f * 4.1, 0.2, 0.01]], r); add(o, decay(filter(noise(0.05, r), 'lp', 900), 0, 0.012), g * 1.3, t); }
    }
    return filter(o, 'hp', 70);
  },
};

/** 有音高音色的原始頻率，供換算播放速度。 */
export const BASE = { chop: 65, bass: 65, strings: 262, choir: 131, horn: 98, flute: 392, bell: 262, chime: 494, great: 131, drum: 49, frame: 132, revbell: 262, gritstring: 65 };
export const LOOPS = new Set(Object.keys(loops));
export const NAMES = [...Object.keys(one), ...Object.keys(loops), ...Object.keys(late)];
/** 分批算的順序：先介面與標題曲，再來是第一場馬上要用的。 */
export const WARM = [...new Set(['tick', 'wind', 'bass', 'flute', 'bell', 'choir', 'drum', 'chop', 'zap1', 'thud', 'flesh1', 'blade', 'slice', 'volthit', 'cleave', 'scorch', 'claw', 'inkwet', 'char', 'sever', 'ash', 'scatter', ...NAMES])];

const cache = new Map();
export const ready = (name) => cache.has(name);
const jobs = new Map();
/** 算一小段；算完回傳 true。 */
export function work(name) {
  if (cache.has(name)) return true;
  const isLoop = LOOPS.has(name);
  let job = jobs.get(name);
  if (!job) {
    const make = isLoop ? loops[name] : one[name] ?? late[name];
    if (!make) throw new Error('沒有這個音色：' + name);
    job = make(rng(1471 + NAMES.indexOf(name) * 6101));
    if (typeof job.next === 'function') { jobs.set(name, job); return false; }
  }
  if (job.next) {
    const { done, value } = job.next();
    if (!done) return false;
    jobs.delete(name);
    job = value;
  }
  cache.set(name, finish(job, 0.9, isLoop));
  return true;
}
/** 取得（必要時當場算完）某個音色。 */
export function sample(name) {
  while (!work(name));
  return cache.get(name);
}

/** 石墓的殘響：早期反射＋越來越暗的尾巴，左右不同。 */
export function impulse(rate, seconds = 2.2) {
  const n = Math.round(rate * seconds);
  return [53, 131].map((seed) => {
    const r = rng(seed);
    const b = new Float32Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const p = i / n;
      lp += (r() * 2 - 1 - lp) * (0.42 * (1 - p) ** 2 + 0.05);
      b[i] = lp * Math.exp(-p * 6) * Math.min(1, i / (rate * 0.016)) * (1 - p);
    }
    for (let k = 0; k < 9; k++) b[Math.floor(rate * (0.013 + r() * 0.1))] += (r() - 0.5) * 0.8;
    let e = 0;
    for (const v of b) e += v * v;
    const g = 1 / Math.sqrt(e);
    for (let i = 0; i < n; i++) b[i] *= g;
    return b;
  });
}
