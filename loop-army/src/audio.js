let ctx, out, muted = false;
export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.35; out.connect(ctx.destination);
}
export const toggleMute = () => { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.35; return muted; };
function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
function noise(dur, vol, freq) {
  if (!ctx) return;
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start();
}
export const sfx = {
  hit: v => { noise(0.07, 0.5 * v, 2600); tone('square', 190, 90, 0.06, 0.12 * v); },
  boom: () => { noise(0.5, 1.4, 420); tone('sine', 110, 32, 0.45, 0.9); },
  dodge: () => noise(0.16, 0.35, 5200),
  shield: () => { tone('sine', 420, 840, 0.22, 0.3); tone('triangle', 630, 1260, 0.25, 0.15); },
  block: () => { tone('triangle', 1250, 700, 0.25, 0.4); noise(0.1, 0.5, 6000); },
  death: () => { tone('sawtooth', 320, 45, 0.55, 0.4); noise(0.3, 0.5, 900); },
  awaken: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.4, 0.35, i * 0.07)),
  rewind: () => { tone('sawtooth', 90, 1300, 0.85, 0.13); noise(0.7, 0.2, 3000); },
  buy: () => { tone('triangle', 660, 660, 0.1, 0.3); tone('triangle', 990, 990, 0.2, 0.3, 0.07); },
  pylon: () => tone('square', 70, 210, 0.6, 0.25),
  win: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.9, 0.35, i * 0.12)),
};
