// 程式合成音效；同類音效限制頻率，避免打群怪時爆音。
let ctx, out, noise, muted = false; const last = {}, VOL = 0.3;
export function initAudio() { try { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = muted ? 0 : VOL; out.connect(c).connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ctx.resume(); } catch { ctx = null; } }
export const setMuted = v => { muted = v; if (out) out.gain.value = v ? 0 : VOL; };
function tone(type, a, b, dur, vol, delay = 0) { const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); }
function hiss(f, to, dur, vol, q = 1, type = 'bandpass') { const t = ctx.currentTime, s = ctx.createBufferSource(), k = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; k.type = type; k.Q.value = q; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(k).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); }
const S = {
  swing: [0.08, () => hiss(900, 2600, 0.13, 0.35)], spin: [0.15, () => hiss(600, 1700, 0.17, 0.3)],
  hit: [0.045, () => { hiss(1900, 500, 0.07, 0.8, 0.8); tone('triangle', 190, 70, 0.08, 0.5); }], crit: [0.08, () => { hiss(3200, 700, 0.13, 1, 0.7); tone('square', 300, 70, 0.12, 0.35); }],
  kill: [0.07, () => { [0, 0.04, 0.09].forEach(d => tone('square', 700 + Math.random() * 900, 260, 0.035, 0.16, d)); hiss(700, 200, 0.16, 0.5); }],
  cast: [0.1, () => { hiss(500, 1500, 0.24, 0.45); tone('sawtooth', 130, 300, 0.2, 0.15); }], boom: [0.08, () => { hiss(900, 60, 0.45, 1.3, 0.6, 'lowpass'); tone('sine', 120, 34, 0.4, 0.9); }],
  slam: [0.12, () => { hiss(400, 50, 0.35, 1.1, 0.6, 'lowpass'); tone('sine', 90, 30, 0.35, 0.9); }], windup: [0.2, () => tone('sawtooth', 90, 150, 0.3, 0.12)],
  hurt: [0.15, () => { tone('sawtooth', 210, 85, 0.17, 0.4); hiss(500, 200, 0.12, 0.5); }], dodge: [0.1, () => hiss(400, 1400, 0.22, 0.4)], evade: [0.3, () => tone('triangle', 900, 1500, 0.16, 0.25)],
  potion: [0.1, () => [420, 560, 760].forEach((f, i) => tone('sine', f, f * 1.2, 0.12, 0.4, i * 0.07))], nomana: [0.5, () => tone('square', 140, 110, 0.12, 0.2)],
  drop0: [0.05, () => tone('triangle', 420, 300, 0.09, 0.3)], drop1: [0.05, () => { tone('triangle', 660, 660, 0.12, 0.4); tone('triangle', 990, 990, 0.2, 0.3, 0.07); }], drop2: [0.05, () => [523, 784, 1047, 1568].forEach((f, i) => tone('triangle', f, f, 0.5, 0.5, i * 0.08))],
  pick: [0.03, () => { tone('triangle', 520, 780, 0.07, 0.35); }], equip: [0.05, () => { hiss(2400, 1200, 0.08, 0.5); tone('triangle', 300, 420, 0.1, 0.4, 0.04); }], ui: [0.03, () => tone('triangle', 480, 420, 0.04, 0.2)],
  wake: [1.2, () => tone('sawtooth', 75, 120, 0.35, 0.16)], boss: [2, () => { tone('sawtooth', 70, 48, 1.3, 0.5); tone('sawtooth', 105, 71, 1.3, 0.35, 0.1); }],
  death: [1, () => [220, 196, 147, 98].forEach((f, i) => tone('sawtooth', f, f * 0.94, 0.5, 0.28, i * 0.2))], portal: [1, () => [196, 294, 392, 587].forEach((f, i) => tone('sine', f, f * 1.01, 1.2, 0.4, i * 0.12))],
};
export function play(n) { if (!ctx || muted || !S[n]) return; const [gap, f] = S[n]; if (ctx.currentTime - (last[n] ?? -9) < gap) return; last[n] = ctx.currentTime; f(); }
