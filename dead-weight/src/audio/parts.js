// 組成音色的零件：鐵環、骨裂、顆粒、喉嚨。
import { SR, buf, noise, filter, decay, modes, add, drive } from './dsp.js';

export const gauss = (f, c, w) => Math.exp(-(((f - c) / w) ** 2));

// 單一鐵環：不成倍數的高頻模態
export function link(r, size = 1) {
  const f = (1500 + r() * 1300) / size;
  return [1, 1.47, 2.09, 2.56, 3.31, 4.2].map((m, i) => [
    f * m * (0.97 + r() * 0.06), (0.4 + r() * 0.6) / (1 + i * 0.35), (0.028 + r() * 0.06) * size / (1 + i * 0.25),
  ]);
}

export function clinks(sec, count, r, { size = 1, front = 1.6, loud = 0.5 } = {}) {
  const b = buf(sec);
  for (let i = 0; i < count; i++) {
    const at = (r() ** front) * sec * 0.82;
    modes(b, at, (loud + r() * (1 - loud)) * (1 - (at / sec) * 0.7), link(r, size * (0.8 + r() * 0.5)), r);
  }
  return b;
}

export function crack(r, count, sec) {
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
export function grains(sec, r, rate, lenS) {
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
export function granular(sec, r, rate, lenS) {
  const env = grains(sec, r, rate, lenS);
  const b = noise(sec, r);
  for (let i = 0; i < b.length; i++) b[i] *= env[i];
  return b;
}

// 喉嚨：不穩的低頻脈衝串經過母音共鳴
export function throat(sec, r, pitch, forms, rough) {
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

/** 疊到循環緩衝，超過尾端就繞回開頭。 */
export function wrapAdd(b, src, gain, at) {
  const o = Math.floor(at * SR);
  for (let i = 0; i < src.length; i++) b[(o + i) % b.length] += src[i] * gain;
  return b;
}
