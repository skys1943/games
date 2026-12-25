// 純運算的合成工具：不碰 WebAudio，Node 可直接跑。
export const SR = 32000;
const TAU = Math.PI * 2;
const TABLE = 8192;
const SINE = Float32Array.from({ length: TABLE }, (_, i) => Math.sin((i / TABLE) * TAU));

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const buf = (sec) => new Float32Array(Math.max(1, Math.round(sec * SR)));

export function noise(sec, r) {
  const b = buf(sec);
  for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1;
  return b;
}

/**
 * 雙二階濾波，直接改寫 b。freq 可以是數字或 (0..1 進度)→Hz。
 * loop=true 時先空跑一圈，讓循環接點沒有瞬態。
 */
export function filter(b, type, freq, q = 0.707, loop = false) {
  const moving = typeof freq === 'function';
  let b0, b1, b2, a1, a2;
  const set = (f) => {
    const w = (TAU * Math.min(Math.max(f, 10), SR * 0.47)) / SR;
    const c = Math.cos(w);
    const al = Math.sin(w) / (2 * q);
    const a0 = 1 + al;
    if (type === 'lp') [b0, b1] = [(1 - c) / 2 / a0, (1 - c) / a0];
    else if (type === 'hp') [b0, b1] = [(1 + c) / 2 / a0, -(1 + c) / a0];
    else [b0, b1] = [al / a0, 0];
    b2 = type === 'bp' ? -b0 : b0;
    a1 = (-2 * c) / a0;
    a2 = (1 - al) / a0;
  };
  if (!moving) set(freq);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const n = b.length;
  for (let pass = loop ? 0 : 1; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      if (moving && (i & 31) === 0) set(freq(i / n));
      const x = b[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      if (pass) b[i] = y;
    }
  }
  return b;
}

/** 起音 a 秒，之後以時間常數 d 指數衰減。 */
export function decay(b, a, d) {
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] *= (a > 0 ? Math.min(1, t / a) : 1) * Math.exp(-Math.max(0, t - a) / d);
  }
  return b;
}

export function shape(b, fn) {
  for (let i = 0; i < b.length; i++) b[i] *= fn(i / b.length, i / SR);
  return b;
}

/** 頻率由 f0 以時間常數 k 滑到 f1 的正弦。 */
export function sweep(sec, f0, f1, k, d, a = 0.001) {
  const b = buf(sec);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    ph += (TAU * (f1 + (f0 - f1) * Math.exp(-t / k))) / SR;
    b[i] = Math.sin(ph);
  }
  return decay(b, a, d);
}

/** 模態合成：partials = [[頻率, 音量, 衰減秒], ...]，疊到 out 的 at 秒處。 */
export function modes(out, at, gain, partials, r) {
  const start = Math.round(at * SR);
  for (const [f, g, d] of partials) {
    if (f > SR * 0.46) continue;
    const w = (TAU * f) / SR;
    const k = Math.exp(-1 / (d * SR));
    const c = 2 * Math.cos(w) * k;
    const k2 = k * k;
    const ph = r ? r() * TAU : 0;
    let y1 = Math.sin(ph - w) / k;
    let y2 = Math.sin(ph - 2 * w) / k2;
    const end = Math.min(out.length, start + Math.round(d * 7 * SR));
    for (let i = start; i < end; i++) {
      const y = c * y1 - k2 * y2;
      y2 = y1; y1 = y;
      out[i] += y * gain * g * Math.min(1, (i - start) / 12);
    }
  }
  return out;
}

export function add(out, src, gain = 1, at = 0) {
  const o = Math.round(at * SR);
  const n = Math.min(src.length, out.length - o);
  for (let i = 0; i < n; i++) out[i + o] += src[i] * gain;
  return out;
}

export function drive(b, amount) {
  const k = 1 / Math.tanh(amount);
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * amount) * k;
  return b;
}

/** 峰值正規化。一次性音效順便去直流，並在尾端淡出 8ms，避免喀噠聲。 */
export function finish(b, peak = 0.9, loop = false) {
  let mean = 0;
  for (const v of b) mean += v;
  mean /= b.length;
  let m = 1e-9;
  for (let i = 0; i < b.length; i++) {
    if (loop) b[i] -= mean;
    m = Math.max(m, Math.abs(b[i]));
  }
  const g = peak / m;
  const tail = Math.round(0.008 * SR);
  for (let i = 0; i < b.length; i++) {
    b[i] *= g * (loop ? 1 : Math.min(1, (b.length - 1 - i) / tail));
  }
  return b;
}

/**
 * 無縫持續音：所有頻率取 1/sec Hz 的整數倍，所以首尾相接。
 * voices = [{detune(Hz), vib(Hz), depth(弧度×泛音數), gain}]；amp(n, 頻率) 為泛音音量。
 */
export function sustained(sec, f0, partials, voices, amp, r) {
  const b = buf(sec);
  const n = b.length;
  const snap = (f) => Math.round(f * sec) / sec;
  const wobble = new Float32Array(n);
  for (const v of voices) {
    const base = snap(f0 + v.detune);
    const vib = Math.max(1 / sec, snap(v.vib));
    const vph = r() * TAU;
    // 相位以「正弦表格數」為單位，泛音只要乘上倍數
    for (let i = 0; i < n; i++) wobble[i] = (v.depth * Math.sin((TAU * vib * i) / SR + vph) * TABLE) / TAU;
    for (let p = 1; p <= partials; p++) {
      const f = base * p;
      if (f > SR * 0.42) break;
      const g = amp(p, f) * v.gain;
      if (g < 0.0008) continue;
      const ph = r() * TABLE + TABLE * 8;
      const w = (TABLE * f) / SR;
      for (let i = 0; i < n; i++) b[i] += g * SINE[(ph + w * i + p * wobble[i]) & (TABLE - 1)];
    }
  }
  return b;
}
