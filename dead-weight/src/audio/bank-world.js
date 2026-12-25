// 第一幕追加的音色：順勢鐵鳴、寶物、鐵門、各尾端材質、六個場景的環境聲。
import { SR, buf, noise, filter, decay, shape, sweep, modes, add, drive, sustained } from './dsp.js';
import { gauss, link, clinks, crack, granular, throat, wrapAdd } from './parts.js';

const TAU = Math.PI * 2;
const wave = (p, n, ph = 0) => Math.sin(TAU * n * p + ph); // 一圈內整數次，循環不斷
const pair = (d, vib, depth) => [{ detune: 0, vib, depth, gain: 1 }, { detune: d, vib: vib + 0.5, depth, gain: 0.8 }];

// 繩子、木頭：黏住再滑開的一串小爆裂
function stick(sec, r, rate, forms) {
  const src = buf(sec);
  for (let t = 0; t < sec;) {
    src[Math.min(src.length - 1, Math.floor(t * SR))] += 0.5 + r() * 0.5;
    t += (0.75 + r() * 0.5) / rate(t / sec);
  }
  const out = buf(sec);
  for (const [f, q, g] of forms) add(out, filter(src.slice(), 'bp', f, q), g);
  return out;
}

export const worldOne = {
  // ---- 順勢與寶物 ----
  chime(r) { // 鐵鳴：音高清楚，耳朵抓得到
    const b = modes(buf(2), 0, 1, [[588, 1, 0.42], [590, 0.4, 0.38], [1176, 0.6, 0.26], [1764, 0.32, 0.17], [2358, 0.2, 0.1], [3175, 0.16, 0.05]], r);
    return add(b, decay(filter(noise(0.03, r), 'hp', 2500), 0, 0.004), 0.7);
  },
  gold(r) { // 金鐘：泛音成倍數，跟其他生鏽的東西都不一樣
    const p = [[1, 1, 1.1], [2, 0.8, 0.9], [3, 0.55, 0.7], [4, 0.45, 0.5], [5, 0.3, 0.36], [6, 0.25, 0.26], [8, 0.18, 0.15], [10.1, 0.12, 0.08]];
    const b = modes(buf(4), 0, 1, p.flatMap(([m, g, d]) => [[294 * m, g, d], [294 * m + 0.9, g * 0.6, d * 0.9]]), r);
    return add(b, decay(filter(noise(0.02, r), 'hp', 3000), 0, 0.003), 0.8);
  },
  shimmer(r) {
    const b = buf(2.2);
    const scale = [0, 4, 7, 9, 12, 16, 19, 21, 24];
    for (let i = 0; i < 22; i++) {
      const f = 1176 * 2 ** (scale[Math.min(8, Math.floor((i / 22) * 7 + r() * 2))] / 12);
      modes(b, i * 0.06 + r() * 0.04, 0.3 + r() * 0.5, [[f, 1, 0.13], [f * 2.01, 0.3, 0.06]], r);
    }
    return b;
  },
  // ---- 尾端材質 ----
  shing: (r) => add(shape(filter(noise(0.45, r), 'bp', (p) => 2400 + 4200 * p, 3), (p) => Math.sin(Math.PI * p ** 0.5) ** 2),
    decay(modes(buf(0.45), 0, 1, [[2637, 1, 0.09], [3951, 0.7, 0.07], [5587, 0.5, 0.05]], r), 0.05, 0.1), 0.35),
  quiver(r) {
    const b = buf(0.42);
    for (let i = 0; i < 17; i++) {
      const f = 900 + r() * 1300;
      modes(b, r() * 0.32, 0.4 + r() * 0.6, [[f, 1, 0.01], [f * 2.4, 0.5, 0.005]], r);
    }
    return b;
  },
  slosh(r) {
    const b = shape(filter(granular(0.7, r, 90, 0.016), 'bp', (p) => 300 + 420 * Math.sin(Math.PI * p), 1.2), (p) => Math.sin(Math.PI * p ** 0.6));
    for (let i = 0; i < 7; i++) add(b, sweep(0.09, 160 + r() * 160, 420 + r() * 200, 0.04, 0.025, 0.004), 0.25 + r() * 0.25, r() * 0.5);
    return b;
  },
  rain(r) { // 箭雨：咻、咚，密到疏
    const b = buf(1.5);
    for (let i = 0; i < 30; i++) {
      const at = 0.1 + (i / 30) * 1.15 + r() * 0.04;
      const g = 0.5 + r() * 0.5;
      add(b, shape(filter(noise(0.09, r), 'bp', (p) => 4200 - 2200 * p, 3), (p) => p ** 2), g, at - 0.09);
      modes(b, at, g * 0.8, [[170 + r() * 90, 1, 0.02], [520 + r() * 200, 0.7, 0.012], [1500, 0.4, 0.005]], r);
    }
    return b;
  },
  // ---- 鐵門、籠子、繩子 ----
  dent(r) {
    const b = modes(buf(1.1), 0, 1, [[83, 1, 0.16], [131, 0.9, 0.2], [207, 0.8, 0.18], [349, 0.8, 0.15], [523, 0.6, 0.11], [881, 0.45, 0.07], [1490, 0.3, 0.04]], r);
    add(b, decay(filter(noise(0.1, r), 'lp', 2400), 0, 0.014), 2);
    return drive(b, 2);
  },
  gong(r) { // 整扇鐵門飛出去
    const b = buf(2.6);
    const m = Array.from({ length: 22 }, (_, i) => { const f = 58 * 1.19 ** i * (0.96 + r() * 0.08); return [f, 1 / (1 + i * 0.07), 0.62 / (1 + i * 0.13)]; });
    modes(b, 0, 1, m, r);
    add(b, decay(noise(0.2, r), 0, 0.02), 4);
    return drive(add(b, clinks(1.6, 26, r, { size: 1.8, front: 1.3 }), 1.4, 0.05), 1.4);
  },
  creak: (r) => shape(stick(0.95, r, (p) => 34 + 42 * Math.sin(Math.PI * p) ** 2, [[640, 7, 1], [1150, 9, 0.8], [2100, 8, 0.3]]), (p) => Math.sin(Math.PI * p) ** 0.7),
  swing(r) { // 鐵籠晃過去：軸承的呻吟
    const b = stick(1.5, r, (p) => 58 + 45 * Math.sin(Math.PI * p), [[311, 22, 1], [497, 26, 0.9], [823, 30, 0.7], [1390, 30, 0.4]]);
    return shape(b, (p) => Math.sin(Math.PI * p) ** 1.2);
  },
  ropecut(r) {
    const b = add(buf(0.5), decay(filter(noise(0.14, r), 'bp', 1700, 0.6), 0, 0.02), 2);
    add(b, stick(0.14, r, () => 210, [[900, 3, 1]]), 2);
    return add(b, shape(filter(noise(0.3, r), 'bp', (p) => 2600 - 1900 * p, 1.5), (p) => (1 - p) ** 2), 0.5, 0.04);
  },
  scream: (r) => shape(throat(1.5, r, (p) => 290 * (1 - 0.55 * p), [[720, 5, 1], [1240, 6, 0.8], [2700, 6, 0.4]], 0.05), (p) => Math.min(1, p * 15) * (1 - p) ** 0.8),
  snare: (r) => add(decay(filter(noise(0.22, r), 'bp', 2600, 0.5), 0, 0.035), sweep(0.22, 260, 175, 0.02, 0.03), 0.6),
  // ---- 環境點綴 ----
  crow(r) {
    const b = buf(1.5);
    for (const [at, len, g] of [[0, 0.3, 1], [0.42, 0.28, 0.85], [0.86, 0.4, 0.7]]) {
      add(b, shape(throat(len, r, (p) => 470 - 130 * p, [[1150, 4, 1], [1750, 5, 0.9], [3100, 5, 0.4]], 0.16), (p) => Math.min(1, p * 9) * (1 - p) ** 0.7), g, at);
    }
    return b;
  },
  drip: (r) => add(sweep(0.35, 620, 1350, 0.02, 0.045, 0.002), decay(filter(noise(0.03, r), 'hp', 2500), 0, 0.003), 0.3),
  bubble(r) {
    const b = sweep(0.55, 70, 210, 0.13, 0.12, 0.05);
    return add(b, decay(filter(noise(0.2, r), 'lp', 900), 0.002, 0.03), 0.9, 0.2);
  },
};

export const worldLoops = {
  // ---- 六處底噪 ----
  wind: (r) => shape(filter(noise(6, r), 'bp', (p) => 330 + 150 * wave(p, 1) + 90 * wave(p, 3, 1), 1.6, true), (p) => 0.6 + 0.25 * wave(p, 2, 2) + 0.15 * wave(p, 5)),
  sand: (r) => shape(filter(noise(5, r), 'hp', 3400, 0.7, true), (p) => (0.5 + 0.35 * wave(p, 1) + 0.15 * wave(p, 4, 1)) ** 2),
  flame: (r) => add(shape(filter(noise(3, r), 'lp', 330, 0.7, true), (p) => 0.75 + 0.15 * wave(p, 7) + 0.1 * wave(p, 17, 1)), filter(granular(3, r, 16, 0.004), 'bp', 1700, 0.8, true), 0.6),
  hollow: (r) => add(filter(noise(5, r), 'bp', (p) => 110 + 9 * wave(p, 1), 14, true), filter(noise(5, r), 'bp', (p) => 233 + 16 * wave(p, 2), 18, true), 0.7),
  crowd(r) { // 聽不懂的低語：一堆短母音
    const b = buf(6);
    for (let i = 0; i < 95; i++) {
      const f0 = 85 + r() * 110;
      const len = 0.14 + r() * 0.3;
      const v = 350 + r() * 420;
      const s = throat(len, r, (p) => f0 * (1.08 - 0.16 * p), [[v, 4, 1], [v * 2.1 + r() * 300, 6, 0.5]], 0.03);
      wrapAdd(b, shape(s, (p) => Math.sin(Math.PI * p)), 0.3 + r() * 0.7, r() * 6);
    }
    return filter(b, 'lp', 1300, 0.7, true);
  },
  // ---- 蓄力 ----
  whirl(r) { // 掄圓：每圈一次呼嘯，一圈剛好 1/3 秒
    const b = shape(filter(noise(2, r), 'bp', (p) => 420 + 260 * wave(p, 6), 1.3, true), (p) => (0.5 + 0.5 * wave(p, 6)) ** 2 + 0.05);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) wrapAdd(b, modes(buf(0.3), 0, 1, link(r, 1.3), r), 0.07, i / 3 + 0.04 + k * 0.022);
    return b;
  },
  strain: (r) => shape(sustained(2, 294, 14, pair(3, 6, 0.05), (p, f) => (p % 2 ? 1 : 0.35) * p ** -0.6 * (0.3 + gauss(f, 2200, 900)), r), (p) => 0.8 + 0.2 * wave(p, 16)),
  hum: (r) => drive(sustained(2, 73.5, 16, pair(1.5, 3, 0.02), (p, f) => 1 / p + 0.5 * gauss(f, 440, 120), r), 0.4),
  tension(r) {
    const b = buf(2);
    for (let i = 0; i < 64; i++) {
      const f = 760 + r() * 160;
      wrapAdd(b, modes(buf(0.08), 0, 1, [[f, 1, 0.006], [f * 1.9, 0.6, 0.004], [f * 3.1, 0.3, 0.002]], r), 0.5 + r() * 0.5, (i + r() * 0.4) / 32);
    }
    return b;
  },
  gurgle(r) {
    const b = filter(granular(2, r, 45, 0.02), 'lp', 480, 1.5, true);
    for (let i = 0; i < 26; i++) wrapAdd(b, sweep(0.14, 90 + r() * 90, 230 + r() * 260, 0.05, 0.03, 0.008), 0.25 + r() * 0.4, r() * 2);
    return b;
  },
  growl: (r) => drive(shape(sustained(2, 55, 34, pair(1.5, 4, 0.05), (p, f) => p ** -0.3 * (gauss(f, 300, 130) + 0.7 * gauss(f, 700, 200) + 0.3 * gauss(f, 1600, 400) + 0.08), r), (p) => 0.55 + 0.45 * wave(p, 54)), 0.5),
};
