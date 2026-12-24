// 掛著聽的遊戲：音量壓低，同類音效限制頻率。
let ctx, out, muted = false; const lastAt = {};
export function initAudio() { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.15; out.connect(ctx.destination); } ctx.resume(); }
export const setMuted = v => { muted = v; if (out) out.gain.value = v ? 0 : 0.15; };
function tone(type, a, b, dur, vol, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
const SOUND = {
  pick: [0.03, () => tone('triangle', 420, 560, 0.06, 0.4)], put: [0.03, () => { tone('triangle', 260, 180, 0.09, 0.6); tone('square', 900, 700, 0.03, 0.08); }], turn: [0.03, () => tone('triangle', 640, 760, 0.05, 0.3)],
  no: [0.1, () => tone('square', 160, 110, 0.12, 0.15)], hit: [0.11, () => tone('square', 210, 90, 0.05, 0.08)], kill: [0.12, () => tone('square', 170, 60, 0.08, 0.12)],
  drop: [0.1, () => tone('triangle', 700, 1400, 0.12, 0.3)], rare: [0.4, () => [660, 880, 1320].forEach((f, i) => tone('triangle', f, f, 0.3, 0.45, i * 0.09))], bell: [0.3, () => { tone('sine', 1568, 1550, 0.6, 0.3); tone('sine', 2350, 2330, 0.4, 0.12); }],
  boss: [1, () => { tone('sawtooth', 95, 70, 0.7, 0.4); tone('sawtooth', 142, 100, 0.7, 0.25, 0.12); }], fail: [1, () => tone('sawtooth', 260, 70, 0.6, 0.35)],
  win: [0.5, () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.35, 0.5, i * 0.08))], up: [0.05, () => { tone('triangle', 520, 520, 0.07, 0.4); tone('triangle', 780, 780, 0.12, 0.4, 0.06); }],
};
export function play(n) { if (!ctx || muted || document.hidden) return; const [gap, fn] = SOUND[n]; if (ctx.currentTime - (lastAt[n] ?? -9) < gap) return; lastAt[n] = ctx.currentTime; fn(); }
