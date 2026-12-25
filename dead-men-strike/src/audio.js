// 全部用 WebAudio 即時合成，沒有音檔。首次觸控才啟動。
const SCALE = [0, 2, 3, 5, 7, 8, 10]; // 小調音階：連鎖每多一具就往上一階

export function createAudio() {
  let ac = null;
  let master = null;
  let noise = null;
  let muted = false;

  function init() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume();
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      ac = new Context();
    } catch {
      return;
    }
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.5;
    const squash = ac.createDynamicsCompressor();
    master.connect(squash);
    squash.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function envelope(volume, attack, decay, t) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(master);
    return g;
  }

  function tone(from, to, volume, decay, delay = 0, type = 'sine') {
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + decay);
    o.connect(envelope(volume, 0.003, decay, t));
    o.start(t);
    o.stop(t + decay + 0.06);
  }

  function hiss(freq, q, volume, decay, delay = 0, to = freq) {
    const t = ac.currentTime + delay;
    const s = ac.createBufferSource();
    const b = ac.createBiquadFilter();
    s.buffer = noise;
    s.loop = true;
    b.type = 'bandpass';
    b.Q.value = q;
    b.frequency.setValueAtTime(freq, t);
    b.frequency.exponentialRampToValueAtTime(to, t + decay);
    s.connect(b);
    b.connect(envelope(volume, 0.003, decay, t));
    s.start(t, Math.random());
    s.stop(t + decay + 0.06);
  }

  const pitch = (n, base = 196) => {
    const k = Math.min(n - 1, 20);
    return base * 2 ** ((SCALE[k % 7] + 12 * Math.floor(k / 7)) / 12);
  };

  const sounds = {
    pick() { tone(420, 300, 0.08, 0.06, 0, 'triangle'); },
    turn() {
      hiss(900, 2, 0.25, 0.12, 0, 1800);
      tone(240, 330, 0.08, 0.1, 0.04, 'triangle');
    },
    // 第 n 具出手：兵種決定揮擊聲，具數決定音高
    strike(n, type) {
      const whip = { spear: [900, 2600], bow: [2600, 700], blade: [1500, 5200] }[type];
      hiss(whip[0], 1.4, 0.32, 0.1, 0, whip[1]);
      tone(pitch(n), pitch(n) * 0.995, 0.2, 0.26, 0.02, 'triangle');
      tone(pitch(n) * 2, pitch(n) * 2, 0.05, 0.16, 0.02);
      if (n >= 10) tone(pitch(n) / 2, pitch(n) / 2, 0.08, 0.3, 0.02, 'sawtooth');
    },
    hit() {
      hiss(300, 0.8, 0.55, 0.12);
      tone(150, 52, 0.32, 0.13);
    },
    boom() {
      tone(96, 30, 0.8, 0.6);
      hiss(160, 0.6, 0.7, 0.45);
    },
    // 國王挨刀：扣越多血越低沉、越長
    wound(dmg) {
      const force = Math.min(1, dmg / 12);
      tone(190 - 90 * force, 60 - 25 * force, 0.25 + 0.4 * force, 0.14 + 0.35 * force);
      hiss(420, 0.8, 0.3 + 0.4 * force, 0.1 + 0.2 * force, 0, 160);
      const steel = dmg >= 5 ? [980, 1470, 2310] : [1240];
      for (const f of steel) tone(f, f * 0.98, 0.03 + 0.04 * force, 0.15 + 0.35 * force, 0, 'triangle');
    },
    whiff() { hiss(700, 1.2, 0.22, 0.3, 0, 240); },
    march() {
      for (const d of [0, 0.13]) {
        tone(74, 44, 0.3, 0.12, d);
        hiss(180, 1, 0.2, 0.08, d);
      }
    },
    leak() { tone(196, 88, 0.22, 0.5, 0, 'sawtooth'); },
    soul() { [392, 523, 659, 784].forEach((f, i) => tone(f, f, 0.1, 0.4, i * 0.07)); },
    place() {
      tone(98, 196, 0.25, 0.35, 0, 'triangle');
      hiss(500, 3, 0.2, 0.4, 0, 1600);
    },
    // 號令：一記大鼓，所有人同時轉身
    order() {
      tone(118, 46, 0.75, 0.34);
      hiss(240, 0.8, 0.45, 0.1);
      hiss(1300, 2, 0.14, 0.16, 0.05, 2400);
    },
    // 骨頭：乾乾的敲擊聲
    bone() {
      for (const [f, d] of [[1150, 0], [820, 0.045]]) {
        tone(f, f * 0.8, 0.16, 0.05, d, 'triangle');
        hiss(f * 2, 5, 0.16, 0.035, d);
      }
    },
    bonePick() {
      [620, 930, 780, 1240].forEach((f, i) => {
        tone(f, f * 0.85, 0.15, 0.07, i * 0.055, 'triangle');
        hiss(f * 2.2, 5, 0.14, 0.04, i * 0.055);
      });
      tone(98, 147, 0.25, 0.6, 0.1, 'sawtooth');
    },
    burst() {
      tone(130, 34, 0.6, 0.35);
      hiss(700, 0.6, 0.6, 0.28, 0, 160);
      for (let i = 0; i < 5; i++) hiss(2400 + i * 500, 6, 0.12, 0.04, 0.05 + i * 0.04);
    },
    king() {
      tone(65, 62, 0.4, 1.3, 0, 'sawtooth');
      tone(98, 92, 0.25, 1.3, 0.05, 'sawtooth');
    },
    win() { [262, 330, 392, 523, 659].forEach((f, i) => tone(f, f, 0.16, 0.9, i * 0.12, 'triangle')); },
    lose() { [220, 185, 147, 110].forEach((f, i) => tone(f, f * 0.97, 0.18, 0.8, i * 0.2, 'triangle')); },
  };

  return {
    init,
    play(name, ...args) {
      if (ac && !muted && ac.state === 'running') sounds[name]?.(...args);
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    pause() { if (ac?.state === 'running') ac.suspend(); },
    resume() { if (ac?.state === 'suspended') ac.resume(); },
  };
}
