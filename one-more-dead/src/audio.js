// 全部用 WebAudio 即時合成，沒有任何音檔。首次觸控才啟動。
export function createAudio() {
  let ac, master, noise, muted = false;
  function init() { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ac = new A(); } catch { return; } master = ac.createGain(); master.gain.value = muted ? 0 : .5; const c = ac.createDynamicsCompressor(); master.connect(c); c.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const env = (v, a, d, t) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(master); return g; };
  function tone(f0, f1, v, a, d, dt = 0, type = 'sine') { const t = ac.currentTime + dt, o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); o.connect(env(v, a, d, t)); o.start(t); o.stop(t + a + d + .05); }
  function hiss(freq, q, v, a, d, dt = 0, to) { const t = ac.currentTime + dt, s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(freq, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + a + d); s.connect(b); b.connect(env(v, a, d, t)); s.start(t, Math.random()); s.stop(t + a + d + .05); }
  const bone = (dt = 0) => { for (let i = 0; i < 3; i++) hiss(1100 + Math.random() * 1600, 9, .5, .002, .05, dt + i * .045); tone(320, 140, .1, .002, .07, dt, 'triangle'); };
  const S = {
    tap() { bone(); }, bone() { bone(); bone(.09); },
    clash() { hiss(2600, 1.2, .3, .002, .16); hiss(320, .8, .6, .003, .22); for (const f of [1370, 2140, 3310]) tone(f * (.94 + Math.random() * .12), f * .97, .035, .001, .24, Math.random() * .05, 'triangle'); },
    horn() { tone(98, 104, .16, .12, .5, 0, 'sawtooth'); tone(147, 155, .07, .16, .45, 0, 'sawtooth'); },
    hush() { hiss(500, .6, .12, .3, .7, 0, 120); },
    rise() { [220, 261.6, 329.6, 440, 523.3, 659.3].forEach((f, i) => { tone(f, f * 1.01, .085, .08, 1.1, .1 + i * .17); tone(f * 2.003, f * 2.01, .03, .05, .8, .1 + i * .17, 'triangle'); }); hiss(700, 1.4, .13, .8, .9, 0, 3400); bone(.4); bone(.8); bone(1.15); },
    mult(n = 2) { const k = Math.min(1, Math.log2(n) / 5); tone(70, 28, .8, .003, .45 + k * .5); hiss(1900, .9, .28, .002, .22); hiss(240, .7, .5, .003, .3 + k * .3); for (let i = 0, m = 2 + Math.round(k * 5); i < m; i++) { const f = 392 * 2 ** ([0, 4, 7, 12, 16, 19, 24][i] / 12); tone(f, f * 1.004, .09, .004, .9 + k * .5, i * .045, 'triangle'); } },
    loot() { hiss(300, .7, .22, .25, .8, 0, 2400); [146.8, 220, 293.7].forEach((f, i) => { tone(f * 2, f * 2.01, .09, .01, 1.1, .06 + i * .12, 'triangle'); tone(f * 5.4, f * 5.4, .03, .004, .9, .06 + i * .12); }); },
    take() { hiss(900, 1.2, .3, .004, .14); [440, 660, 1174].forEach((f, i) => tone(f, f, .09, .004, .8, i * .06, 'triangle')); tone(110, 55, .5, .004, .4); },
    drum(n = 1) { for (let i = 0; i < n; i++) { tone(86, 36, .75, .004, .5, i * .36); hiss(130, .8, .4, .003, .16, i * .36); } },
    dig() { for (let i = 0; i < 3; i++) hiss(420, .8, .5, .03, .2, i * .24, 180); },
    win() { [220, 277.2, 329.6, 440, 554.4].forEach((f, i) => tone(f, f, .1, .06, 2, i * .12, 'triangle')); tone(55, 55, .4, .05, 2.2); },
    lose() { [220, 207.7, 174.6, 110].forEach((f, i) => tone(f, f * .97, .12, .05, 1, i * .28, 'sawtooth')); tone(60, 30, .7, .01, 1.7); }
  };
  return { init, play(n, a) { if (ac && !muted && ac.state === 'running') S[n]?.(a); }, mute(v) { muted = v; if (master) master.gain.value = v ? 0 : .5; }, hidden(v) { if (!ac) return; v ? ac.suspend() : ac.resume(); } };
}
