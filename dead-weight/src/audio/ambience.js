// 六個場景的環境聲：一兩層底噪，加上偶爾冒出來的遠處聲響。
import { rng } from './dsp.js';

// beds：[音色, 音量, 速度]；events：[招式, 最短間隔, 最長間隔]
export const PLACES = {
  ash: { beds: [['wind', 0.2, 1], ['sand', 0.1, 1]], events: [['gust', 5, 11], ['farChain', 9, 18]] },
  cage: { beds: [['wind', 0.13, 0.62], ['hollow', 0.05, 1.3]], events: [['cageSwing', 1.6, 3.6], ['farChain', 5, 12]] },
  gallows: { beds: [['wind', 0.2, 0.85]], events: [['rope', 1.3, 3.2], ['crow', 6, 14]] },
  firepit: { beds: [['flame', 0.27, 0.85], ['drag', 0.07, 0.5]], events: [['lava', 0.7, 2.2], ['flare', 5, 11]] },
  well: { beds: [['hollow', 0.12, 1]], events: [['drops', 1.8, 4.5], ['answer', 8, 16]] },
  block: { beds: [['crowd', 0.17, 0.9], ['wind', 0.09, 0.55]], events: [['farDrum', 5, 9], ['gasps', 8, 17]] },
};

export function createAmbience(mix, loops, seed = 3) {
  const { ctx, play } = mix;
  const r = rng(seed);
  let place = null, level = 1, next = [];

  // 遠處的聲音：悶、濕、偏一邊
  const far = (gain, pan = r() * 1.4 - 0.7, wet = 0.7) => mix.spot({ gain: gain * level, pan, wet, life: 7 });
  const say = (name, out, o) => play(name, out, { prio: 0.45, ...o });
  // 井底的回話：同一聲隔一拍、一拍比一拍悶
  function echo(name, out, o, times, gap) {
    for (let i = 0; i < times; i++) say(name, out, { ...o, t: ctx.currentTime + i * gap, gain: o.gain * 0.5 ** i, lp: 2600 * 0.6 ** i });
  }

  const do_ = {
    gust: () => say('ignite', far(0.16), { rate: 0.3 + r() * 0.1, lp: 900 }),
    farChain: () => say('slack', far(0.12), { rate: 0.8 + r() * 0.3, lp: 1800 }),
    cageSwing() {
      const out = far(0.2);
      const k = 0.7 + r() * 0.5;
      say('swing', out, { rate: k });
      say('swing', out, { rate: k * 0.86, gain: 0.7, t: ctx.currentTime + 1.05 / k }); // 晃回來
      if (r() < 0.4) say('clink4', out, { rate: 0.6, gain: 0.5, t: ctx.currentTime + 0.5 });
    },
    rope() {
      const out = far(0.36, undefined, 0.35);
      const k = 0.7 + r() * 0.4;
      say('creak', out, { rate: k });
      say('creak', out, { rate: k * 1.18, gain: 0.7, t: ctx.currentTime + 1 / k });
    },
    crow: () => say('crow', far(0.13), { rate: 0.85 + r() * 0.3, lp: 3200 }),
    lava: () => say('bubble', far(0.17, undefined, 0.3), { rate: 0.6 + r() * 0.7 }),
    flare: () => say('ignite', far(0.24), { rate: 0.55 + r() * 0.3 }),
    drops: () => echo('drip', far(0.2), { gain: 1, rate: 0.7 + r() * 0.5 }, 4, 0.31),
    answer: () => echo('groan', far(0.22), { gain: 1, rate: 0.55 + r() * 0.15 }, 4, 0.62),
    farDrum() {
      const out = far(0.2, 0);
      for (const d of [0, 0.5]) say('taiko', out, { rate: 0.62, lp: 500, t: ctx.currentTime + d });
    },
    gasps() {
      const out = far(0.16, 0);
      for (let i = 0; i < 4; i++) say('gasp', out, { rate: 0.7 + r() * 0.5, lp: 1500, t: ctx.currentTime + r() * 0.35 });
    },
  };

  function enter(name) {
    if (name === place) return;
    if (place) for (const [s] of PLACES[place].beds) loops.set('amb:' + s, 0, { down: 0.5 });
    place = name;
    next = PLACES[name]?.events.map(([, a, b]) => ctx.currentTime + 0.5 + (a + r() * (b - a)) * 0.5) ?? [];
  }

  return {
    /** volume：戰鬥中 1，清場後 1.35，標題與暫停更小。 */
    update(theme, volume) {
      enter(PLACES[theme] ? theme : null);
      level = volume;
      if (!place) return;
      const { beds, events } = PLACES[place];
      for (const [s, gain, rate] of beds) loops.set('amb:' + s, gain * volume, { sound: s, rate, up: 0.6, down: 0.4, wet: 0.15 });
      if (volume < 0.45) return;
      events.forEach(([what, a, b], i) => {
        if (ctx.currentTime < next[i]) return;
        do_[what]();
        next[i] = ctx.currentTime + a + r() * (b - a);
      });
    },
    get place() { return place; },
  };
}
