// 持續聲的共用池：需要時才開，安靜超過兩秒就關掉，手機不必一直算靜音。
export function createLoops(mix) {
  const { ctx } = mix;
  const live = new Map();

  /** key 讓同一個音色能同時擔任兩種用途；sound 省略時就是 key。 */
  function set(key, gain, { rate, sound = key, up = 0.035, down = 0.08, wet = 0 } = {}) {
    const t = ctx.currentTime;
    let l = live.get(key);
    if (!l) {
      if (gain < 0.004) return;
      const src = ctx.createBufferSource();
      src.buffer = mix.buffer(sound);
      src.loop = true;
      if (rate) src.playbackRate.value = rate;
      const out = mix.gain(0, mix.sfx);
      src.connect(out);
      const send = wet ? mix.gain(wet, mix.sfxSend) : null;
      if (send) out.connect(send);
      src.start(t, (live.size * 0.71) % src.buffer.duration);
      live.set(key, (l = { src, out, send, gain: 0, rate, still: t }));
    }
    if (Math.abs(gain - l.gain) > 0.003 || (gain === 0 && l.gain !== 0)) {
      l.out.gain.setTargetAtTime(gain, t, gain > l.gain ? up : down);
      l.gain = gain;
      l.still = t + down * 6;
    }
    if (rate && Math.abs(rate - (l.rate || 0)) > 0.01) {
      l.src.playbackRate.setTargetAtTime(rate, t, 0.06);
      l.rate = rate;
    }
  }

  function sweep() {
    for (const [key, l] of live) {
      if (l.gain > 0 || ctx.currentTime < l.still + 2) continue;
      l.src.stop();
      l.src.disconnect();
      l.out.disconnect();
      l.send?.disconnect();
      live.delete(key);
    }
  }

  return { set, sweep, has: (k) => live.has(k), keys: () => [...live.keys()], size: () => live.size };
}
