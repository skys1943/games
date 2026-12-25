// 音色庫：每個名字對應一段事先算好的波形。遊戲中只播放緩衝，手機負擔低。
import { SR, rng, buf, noise, filter, decay, shape, sweep, modes, add, drive, finish, sustained } from './dsp.js';

const gauss = (f, c, w) => Math.exp(-(((f - c) / w) ** 2));

// 單一鐵環：不成倍數的高頻模態
function link(r, size = 1) {
  const f = (1500 + r() * 1300) / size;
  return [1, 1.47, 2.09, 2.56, 3.31, 4.2].map((m, i) => [
    f * m * (0.97 + r() * 0.06), (0.4 + r() * 0.6) / (1 + i * 0.35), (0.028 + r() * 0.06) * size / (1 + i * 0.25),
  ]);
}

function clinks(sec, count, r, { size = 1, front = 1.6, loud = 0.5 } = {}) {
  const b = buf(sec);
  for (let i = 0; i < count; i++) {
    const at = (r() ** front) * sec * 0.82;
    modes(b, at, (loud + r() * (1 - loud)) * (1 - (at / sec) * 0.7), link(r, size * (0.8 + r() * 0.5)), r);
  }
  return b;
}

function crack(r, count, sec) {
  const b = buf(sec);
  for (let i = 0; i < count; i++) {
    const at = (r() ** 2) * sec * 0.5;
    const f = 600 + r() * 2000;
    modes(b, at, 0.4 + r() * 0.6, [[f, 1, 0.007], [f * 1.7, 0.7, 0.005], [f * 2.6, 0.4, 0.003]], r);
    add(b, decay(noise(0.012, r), 0, 0.0025), 0.7, at);
  }
  return filter(b, 'hp', 260);
}

// 不規則顆粒：布、肉、碎石
function grains(sec, r, rate, lenS) {
  const env = buf(sec);
  let v = 0;
  const k = Math.exp(-1 / (lenS * SR));
  for (let i = 0; i < env.length; i++) {
    if (r() < rate / SR) v = Math.min(1.4, v + 0.3 + r() * 0.8);
    v *= k;
    env[i] = v;
  }
  return env;
}
function granular(sec, r, rate, lenS) {
  const env = grains(sec, r, rate, lenS);
  const b = noise(sec, r);
  for (let i = 0; i < b.length; i++) b[i] *= env[i];
  return b;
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

const BELL = [[0.5, 0.7, 1.6], [1, 0.8, 1.2], [1.19, 0.65, 0.95], [1.5, 0.35, 0.7], [2, 0.75, 0.6], [2.52, 0.3, 0.35], [3.01, 0.26, 0.28], [4.1, 0.2, 0.2], [5.43, 0.13, 0.12]];

const one = {
  // ---- 低頻衝擊 ----
  thud(r) {
    const b = drive(sweep(0.4, 190, 47, 0.028, 0.085), 2.2);
    modes(b, 0, 0.75, [[205, 0.8, 0.055], [335, 0.8, 0.04], [560, 0.6, 0.026], [890, 0.4, 0.014]], r); // 中頻肉身，手機喇叭也聽得到
    return add(b, decay(filter(noise(0.2, r), 'lp', 900), 0.001, 0.035), 1.4);
  },
  sub(r) {
    const b = drive(sweep(0.7, 130, 36, 0.05, 0.17), 2.6);
    modes(b, 0, 0.7, [[150, 0.8, 0.1], [236, 0.8, 0.075], [395, 0.6, 0.045], [640, 0.4, 0.025]], r);
    return add(b, decay(filter(noise(0.4, r), 'lp', 700), 0.002, 0.07), 1.5);
  },
  boom(r) {
    const b = drive(sweep(1.7, 185, 36, 0.07, 0.3), 3.4);
    add(b, decay(filter(noise(1.7, r), 'lp', (p) => 3600 * (1 - p) ** 7 + 110), 0.002, 0.24), 2.6);
    return add(b, decay(filter(granular(1.4, r, 45, 0.012), 'bp', 900, 0.6), 0.03, 0.35), 1.3, 0.05);
  },
  // ---- 骨、肉、布 ----
  bone1: (r) => crack(r, 7, 0.22),
  bone2: (r) => crack(r, 11, 0.3),
  bone3: (r) => crack(r, 5, 0.18),
  bones(r) { // 整具散架
    const b = crack(r, 26, 0.95);
    for (let i = 0; i < 9; i++) {
      const f = 380 + r() * 900;
      modes(b, 0.12 + r() * 0.65, 0.35, [[f, 1, 0.02], [f * 2.7, 0.5, 0.01]], r);
    }
    return b;
  },
  flesh1: (r) => decay(filter(granular(0.3, r, 190, 0.007), 'lp', (p) => 1700 - 1200 * p), 0.001, 0.07),
  flesh2: (r) => decay(filter(granular(0.42, r, 120, 0.011), 'lp', (p) => 1100 - 700 * p), 0.004, 0.1),
  tear: (r) => shape(filter(granular(0.34, r, 330, 0.0035), 'bp', (p) => 1500 + 1900 * p, 0.8), (p) => Math.sin(Math.PI * p ** 0.55) ** 1.4),
  // ---- 鐵 ----
  clink1: (r) => modes(buf(0.4), 0, 1, link(r), r),
  clink2: (r) => modes(buf(0.4), 0, 1, link(r, 1.25), r),
  clink3: (r) => add(modes(buf(0.4), 0, 1, link(r, 1.1), r), modes(buf(0.3), 0, 1, link(r), r), 0.6, 0.035),
  clink4: (r) => modes(buf(0.4), 0, 1, link(r, 1.5), r),
  rattle1: (r) => clinks(0.55, 17, r, { front: 1.2 }),
  rattle2: (r) => clinks(0.75, 24, r, { size: 1.2, front: 1.4 }),
  rattle3: (r) => clinks(0.4, 10, r, { size: 0.95 }),
  slack(r) { // 鬆垮：低、慢、悶
    const b = clinks(0.7, 9, r, { size: 1.9, front: 1, loud: 0.3 });
    return filter(add(b, decay(filter(noise(0.5, r), 'lp', 500), 0.03, 0.12), 0.5), 'lp', 2600);
  },
  taut(r) { // 鏘：整條鏈瞬間繃直
    const b = buf(1.5);
    modes(b, 0, 1, [[318, 0.6, 0.3], [497, 0.7, 0.34], [811, 0.9, 0.3], [1243, 1, 0.26], [1867, 0.9, 0.2], [2711, 0.75, 0.15], [3643, 0.55, 0.1], [5120, 0.45, 0.06], [7010, 0.3, 0.035]], r);
    modes(b, 0.004, 0.5, [[821, 0.7, 0.3], [1259, 0.8, 0.24], [1893, 0.6, 0.2]], r); // 拍頻，讓它顫
    add(b, decay(filter(noise(0.05, r), 'hp', 1800), 0, 0.008), 2.2);
    return drive(add(b, clinks(0.4, 9, r, { front: 2.2 }), 0.6), 1.6);
  },
  lock(r) { // 喀、鏘
    const b = buf(0.36);
    const p = [[930, 1, 0.012], [2150, 0.8, 0.01], [3900, 0.6, 0.007]];
    modes(b, 0, 0.7, p, r);
    modes(b, 0.075, 1, [[640, 1, 0.022], [1510, 0.9, 0.028], [2870, 0.7, 0.03], [4400, 0.4, 0.02]], r);
    add(b, decay(noise(0.02, r), 0, 0.003), 0.8);
    return add(b, decay(noise(0.02, r), 0, 0.004), 1, 0.075);
  },
  clang(r) { // 盾：清脆、會彈開
    const b = buf(0.8);
    modes(b, 0, 1, [[1046, 0.8, 0.16], [1712, 1, 0.15], [2489, 0.9, 0.12], [3570, 0.7, 0.09], [4930, 0.5, 0.06], [6400, 0.35, 0.04]], r);
    return add(b, decay(filter(noise(0.04, r), 'hp', 2500), 0, 0.005), 1.5);
  },
  anvil(r) {
    const b = buf(1.2);
    modes(b, 0, 1, [[587, 0.5, 0.35], [1174, 0.9, 0.3], [1893, 0.8, 0.22], [2940, 0.75, 0.18], [4312, 0.5, 0.1], [6100, 0.3, 0.05]], r);
    return add(b, decay(noise(0.03, r), 0, 0.004), 1.4);
  },
  snap(r) { // 斬斷：斧刃、斷環、飛散
    const b = buf(1.3);
    add(b, decay(noise(0.12, r), 0, 0.018), 1.8);
    modes(b, 0, 1, [[233, 1, 0.3], [349, 0.8, 0.26], [1420, 0.9, 0.11], [2210, 0.8, 0.09], [3370, 0.7, 0.07]], r);
    return drive(add(b, clinks(1, 22, r, { front: 1.1 }), 0.55, 0.06), 2);
  },
  wail(r) { // 斷鏈後往下墜的金屬哭聲
    const b = buf(1.7);
    for (const [m, g] of [[1, 1], [1.498, 0.6], [2.02, 0.5], [2.98, 0.35], [4.1, 0.2]]) {
      let ph = r() * 6;
      for (let i = 0; i < b.length; i++) {
        const t = i / SR;
        const f = 196 * m * (0.56 + 0.44 * Math.exp(-t / 0.6)) * (1 + 0.012 * Math.sin(t * 33) * Math.min(1, t * 2));
        ph += (6.28318 * f) / SR;
        b[i] += g * Math.sin(ph) * Math.min(1, t / 0.05) * Math.exp(-t / 0.5);
      }
    }
    return drive(b, 1.6);
  },
  bell(r) {
    return modes(buf(5), 0, 1, BELL.map(([m, g, d]) => [220 * m, g, d]).concat([[221.3, 0.5, 1.1]]), r);
  },
  // ---- 風、火、氣 ----
  whoosh: (r) => shape(filter(noise(0.5, r), 'bp', (p) => 190 + 620 * Math.sin(Math.PI * p) ** 2, 1.1), (p) => Math.sin(Math.PI * p ** 0.8) ** 2),
  whip: (r) => shape(filter(noise(0.26, r), 'bp', (p) => 500 + 2300 * p ** 2, 1.4), (p) => p ** 2 * Math.min(1, (1 - p) * 7)),
  suck: (r) => shape(add(filter(noise(0.16, r), 'bp', (p) => 300 + 2600 * p ** 3, 1), sweep(0.16, 50, 190, 0.2, 1), 0.5), (p) => p ** 3 * Math.min(1, (1 - p) * 25)),
  blast(r) {
    const b = decay(filter(noise(1.5, r), 'lp', (p) => 5200 * (1 - p) ** 7 + 180), 0.002, 0.24);
    add(b, drive(sweep(1.2, 210, 33, 0.06, 0.24), 3), 0.55);
    return add(b, decay(filter(granular(1.3, r, 60, 0.006), 'bp', 1900, 0.8), 0.05, 0.4), 0.9, 0.08);
  },
  ignite: (r) => shape(filter(noise(0.6, r), 'bp', (p) => 350 + 1300 * Math.sin(Math.PI * p ** 0.6), 0.6), (p) => Math.sin(Math.PI * p ** 0.45) ** 1.6),
  shatter(r) {
    const b = decay(filter(noise(0.6, r), 'hp', 2600), 0, 0.02);
    for (let i = 0; i < 16; i++) {
      const f = 1900 + r() * 3500;
      modes(b, r() ** 2 * 0.32, 0.2 + r() * 0.4, [[f, 1, 0.025], [f * 1.83, 0.5, 0.015]], r);
    }
    return b;
  },
  gas: (r) => shape(add(filter(noise(1.3, r), 'bp', (p) => 1500 - 900 * p, 0.6), filter(granular(1.3, r, 22, 0.025), 'bp', 330, 2), 2), (p) => Math.min(1, p * 12) * (1 - p) ** 1.5),
  twang(r) {
    const b = modes(buf(0.4), 0, 1, [[147, 1, 0.06], [221, 0.7, 0.05], [441, 0.5, 0.035], [930, 0.3, 0.015]], r);
    return add(b, shape(filter(noise(0.28, r), 'bp', (p) => 3600 - 1800 * p, 3), (p) => Math.sin(Math.PI * p) ** 1.5), 0.6, 0.03);
  },
  tick: (r) => add(modes(buf(0.09), 0, 1, [[410, 1, 0.012], [980, 0.5, 0.007]], r), decay(filter(noise(0.02, r), 'lp', 3000), 0, 0.003), 0.7),
  // ---- 喉嚨、心 ----
  groan: (r) => shape(throat(1.3, r, (p) => 62 + 38 * Math.sin(Math.PI * p ** 0.7), [[430, 5, 1], [960, 7, 0.6], [2300, 6, 0.25]], 0.05), (p) => Math.sin(Math.PI * p ** 0.7) ** 1.2),
  gasp: (r) => shape(throat(0.34, r, (p) => 150 - 55 * p, [[640, 4, 1], [1150, 6, 0.7], [2500, 6, 0.4]], 0.04), (p) => Math.min(1, p * 20) * (1 - p) ** 1.6),
  roar: (r) => shape(throat(2, r, (p) => 44 + 34 * Math.sin(Math.PI * p ** 0.5), [[300, 3, 1], [690, 4, 0.9], [1500, 4, 0.5], [2700, 4, 0.3]], 0.09), (p) => Math.min(1, p * 14) * (1 - p) ** 0.9),
  heart(r) {
    const b = drive(sweep(0.5, 95, 44, 0.03, 0.055, 0.004), 2);
    return filter(add(b, drive(sweep(0.25, 115, 52, 0.02, 0.04, 0.004), 2), 0.7, 0.19), 'lp', 420);
  },
  // ---- 音樂用 ----
  taiko(r) {
    const b = drive(sweep(1.1, 118, 55, 0.035, 0.2), 2);
    modes(b, 0, 0.4, [[112, 0.8, 0.12], [171, 0.6, 0.09], [263, 0.4, 0.05]], r);
    return add(b, decay(filter(noise(0.2, r), 'lp', 1400), 0, 0.022), 1.1);
  },
  tom(r) {
    const b = drive(sweep(0.5, 210, 108, 0.025, 0.09), 1.8);
    return add(b, decay(filter(noise(0.1, r), 'bp', 1500, 0.6), 0, 0.014), 0.9);
  },
  stick: (r) => modes(add(buf(0.12), decay(filter(noise(0.08, r), 'bp', 2100, 1), 0, 0.01), 1), 0, 0.5, [[790, 1, 0.012], [1630, 0.5, 0.008]], r),
  pluck(r) { // 低弦短弓
    const b = sustained(1, 73.5, 34, [{ detune: 0, vib: 1, depth: 0, gain: 1 }, { detune: 0.8, vib: 1, depth: 0, gain: 0.6 }], (p, f) => (1 / p ** 0.9) * (0.35 + gauss(f, 260, 170) + 0.7 * gauss(f, 640, 260)) * (f > 2200 ? 0.4 : 1), r);
    add(b, decay(filter(noise(0.1, r), 'bp', 1900, 0.7), 0.004, 0.02), 1.5);
    return drive(decay(b, 0.009, 0.2), 1.3);
  },
};

const voices3 = (d, vib, depth) => [-d, 0, d].map((x, i) => ({ detune: x, vib: vib + i * 0.5, depth, gain: i === 1 ? 1 : 0.75 }));

const loops = {
  // 遊戲中的連續聲
  scrape(r) {
    const b = filter(granular(2, r, 260, 0.004), 'bp', 2100, 0.7, true);
    for (let i = 0; i < 46; i++) {
      const tmp = modes(buf(0.3), 0, 0.12 + r() ** 2 * 0.5, link(r, 1.1 + r() * 0.5), r);
      const o = Math.floor(r() * b.length);
      for (let j = 0; j < tmp.length; j++) b[(o + j) % b.length] += tmp[j];
    }
    return b;
  },
  drag: (r) => filter(granular(2, r, 70, 0.018), 'lp', 520, 0.8, true),
  crackle: (r) => add(filter(granular(2, r, 26, 0.003), 'bp', 2400, 0.7, true), filter(noise(2, r), 'lp', 380, 0.7, true), 0.45),
  hiss: (r) => add(filter(noise(2, r), 'bp', 1300, 0.6, true), filter(granular(2, r, 14, 0.02), 'bp', 290, 3, true), 3),
  // 音樂持續音
  cello: (r) => sustained(2, 73.5, 40, voices3(0.5, 5, 0.022), (p, f) => (1 / p) * (0.3 + 1.1 * gauss(f, 230, 130) + 0.8 * gauss(f, 480, 200) + 0.3 * gauss(f, 1200, 400)), r),
  strings: (r) => sustained(2, 294, 18, voices3(1.5, 5.5, 0.03), (p, f) => (1 / p) * (0.5 + 0.6 * gauss(f, 900, 500) + 0.35 * gauss(f, 2600, 700)), r),
  choir: (r) => sustained(2, 147, 26, voices3(1, 5, 0.045), (p, f) => p ** -0.4 * (gauss(f, 460, 170) + 0.55 * gauss(f, 860, 170) + 0.12 * gauss(f, 2650, 350) + 0.06), r),
  brass: (r) => drive(finish(sustained(2, 110, 36, voices3(1, 4.5, 0.012), (p, f) => p ** -0.55 * (0.35 + gauss(f, 620, 480)) * (f > 2600 ? 0.35 : 1), r), 0.9, true), 1.7),
};

/** 循環音色的原始音高，供換算播放速度。 */
export const BASE = { pluck: 73.5, cello: 73.5, strings: 294, choir: 147, brass: 110, bell: 220, anvil: 587, taiko: 55, tom: 108 };
export const LOOPS = new Set(Object.keys(loops));
export const NAMES = [...Object.keys(one), ...Object.keys(loops)];

const cache = new Map();
/** 取得（必要時才計算）某個音色。 */
export function sample(name) {
  let b = cache.get(name);
  if (!b) {
    const isLoop = LOOPS.has(name);
    const make = isLoop ? loops[name] : one[name];
    if (!make) throw new Error('沒有這個音色：' + name);
    b = finish(make(rng(977 + NAMES.indexOf(name) * 7919)), 0.9, isLoop);
    cache.set(name, b);
  }
  return b;
}

/** 殘響脈衝響應：早期反射＋越來越暗的尾巴，左右不同。 */
export function impulse(rate, seconds = 1.7) {
  const n = Math.round(rate * seconds);
  return [41, 97].map((seed) => {
    const r = rng(seed);
    const b = new Float32Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const p = i / n;
      lp += (r() * 2 - 1 - lp) * (0.5 * (1 - p) ** 2 + 0.05);
      b[i] = lp * Math.exp(-p * 6.2) * Math.min(1, i / (rate * 0.012)) * (1 - p);
    }
    for (let k = 0; k < 9; k++) b[Math.floor(rate * (0.009 + r() * 0.075))] += (r() - 0.5) * 0.9;
    let e = 0;
    for (const v of b) e += v * v;
    const g = 1 / Math.sqrt(e);
    for (let i = 0; i < n; i++) b[i] *= g;
    return b;
  });
}
