// 離線渲染：用同一套引擎把事件或音樂算成波形，供測試與畫圖。只在瀏覽器裡跑。
import { createEngine } from './engine.js';

/**
 * script(engine, t) 每 1/60（或 step）秒被呼叫一次，跟遊戲迴圈一樣。
 * 回傳 {rate, left, right}。
 */
export async function render(seconds, script, { rate = 44100, step = 1 / 60, seed = 1, volumes } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const engine = createEngine(ctx, { seed });
  if (volumes) engine.mix.setVolumes(volumes);
  const run = () => { script(engine, ctx.currentTime); engine.tick(); };
  run();
  for (let t = step; t < seconds - 0.01; t += step) ctx.suspend(t).then(() => { run(); ctx.resume(); });
  const out = await ctx.startRendering();
  return { rate, left: out.getChannelData(0), right: out.getChannelData(1) };
}

/** 單一時間點送出一批事件。 */
export function renderEvents(events, seconds = 2.5, g = { player: { x: 0, z: 0 } }, opts = {}) {
  let sent = false;
  return render(seconds, (en, t) => {
    if (!sent && t >= 0.05) { sent = true; for (const e of events) en.event(e, g); }
  }, { step: 0.01, ...opts });
}

/** 一首曲子從第 bar 小節開始；state(t) 回傳餵給 update 的遊戲狀態。 */
export function renderScene(name, seconds = 30, { bar = 0, state, phase = 1, ...opts } = {}) {
  let begun = false;
  return render(seconds, (en, t) => {
    if (!begun) {
      begun = true;
      en.scene(name);
      en.music.phase = phase;
      if (bar) en.music.jump(bar);
    }
    if (state) en.update(state(t), 1 / 60);
  }, opts);
}

/** 峰值、RMS、K 加權近似響度（最響 400ms）、頻譜重心、異常值。 */
export function measure({ rate, left, right }) {
  const n = left.length;
  let peak = 0, bad = 0, clipped = 0, sum = 0;
  const win = Math.round(rate * 0.1);
  const blocks = [];
  // 高通約 100Hz＋高頻略提，近似耳朵與手機喇叭的感受
  let lx = 0, hp = 0, acc = 0;
  const k = Math.exp((-2 * Math.PI * 100) / rate);
  for (let i = 0; i < n; i++) {
    const a = left[i], b = right[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) { bad++; continue; }
    const p = Math.max(Math.abs(a), Math.abs(b));
    if (p > peak) peak = p;
    if (p >= 0.999) clipped++;
    const m = (a + b) / 2;
    sum += (a * a + b * b) / 2;
    hp = k * (hp + m - lx);
    lx = m;
    acc += hp * hp;
    if ((i + 1) % win === 0) { blocks.push(acc / win); acc = 0; }
  }
  const db = (v) => 10 * Math.log10(v + 1e-12);
  let loud = 0;
  for (let i = 0; i + 1 < blocks.length; i++) {
    const s = blocks.slice(i, i + 4);
    loud = Math.max(loud, s.reduce((x, y) => x + y, 0) / 4);
  }
  return { peak, bad, clipped, rms: db(sum / n), loud: db(loud), centroid: centroid(left, rate), blocks: blocks.map(db) };
}

// 以 Goertzel 風格的粗頻帶能量求重心，免得帶 FFT 函式庫
export function bands(x, rate) {
  const edges = [40, 80, 160, 320, 640, 1280, 2560, 5120, 10240];
  const e = [];
  for (let b = 0; b < edges.length; b++) {
    const f = edges[b] * 1.2;
    const w = (2 * Math.PI * f) / rate;
    const al = Math.sin(w) / 1.6;
    const a0 = 1 + al, c = Math.cos(w);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, s = 0;
    for (let i = 0; i < x.length; i++) {
      const y = (al * (x[i] - x2) + 2 * c * y1 - (1 - al) * y2) / a0;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
      s += y * y;
    }
    e.push(s / x.length);
  }
  const total = e.reduce((p, q) => p + q, 0) || 1;
  return edges.map((f, i) => ({ f: f * 1.2, share: e[i] / total }));
}
const centroid = (x, rate) => 2 ** bands(x, rate).reduce((s, b) => s + b.share * Math.log2(b.f), 0);

/** 某一段時間裡單一頻率的強度（dB），用來確認提示音沒有被蓋住。 */
export function tone({ rate, left, right }, f, from, sec) {
  const a = Math.round(from * rate), n = Math.round(sec * rate);
  let re = 0, im = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    const v = ((left[a + i] || 0) + (right[a + i] || 0)) * w;
    re += v * Math.cos((2 * Math.PI * f * i) / rate);
    im += v * Math.sin((2 * Math.PI * f * i) / rate);
  }
  return 20 * Math.log10((2 * Math.hypot(re, im)) / n + 1e-9);
}
