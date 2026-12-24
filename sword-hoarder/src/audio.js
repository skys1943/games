// 掛著聽的遊戲，音量刻意壓低，同類音效也限制頻率。
let ctx, out, muted = false; const lastAt = {};
export function initAudio() { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.16; out.connect(ctx.destination); } ctx.resume(); }
export const setMuted = v => { muted = v; if (out) out.gain.value = v ? 0 : 0.16; };
function tone(type, a, b, dur, vol, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
const SOUND = {
  loot: [0.09, () => tone('triangle', 700 + Math.random() * 500, 1500, 0.09, 0.25)],
  kill: [0.12, () => tone('square', 170, 60, 0.07, 0.12)],
  quake: [0.6, () => tone('sine', 95, 34, 0.35, 0.6)],
  buy: [0.04, () => { tone('triangle', 620, 620, 0.07, 0.4); tone('triangle', 930, 930, 0.13, 0.4, 0.06); }],
  merge: [0.1, () => { tone('triangle', 420, 840, 0.16, 0.4); tone('square', 1300, 1250, 0.12, 0.08, 0.1); }],
  boss: [1, () => { tone('sawtooth', 95, 70, 0.7, 0.4); tone('sawtooth', 142, 100, 0.7, 0.25, 0.12); }],
  fail: [1, () => tone('sawtooth', 260, 70, 0.6, 0.35)],
  win: [0.5, () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.35, 0.5, i * 0.08))],
  melt: [1, () => [196, 294, 392, 587, 784, 1175].forEach((f, i) => tone('triangle', f, f * 1.01, 0.9, 0.5, i * 0.13))],
};
export function play(n) { if (!ctx || muted || document.hidden) return; const [gap, fn] = SOUND[n]; if (ctx.currentTime - (lastAt[n] ?? -9) < gap) return; lastAt[n] = ctx.currentTime; fn(); }
