// 混音台：匯流排、殘響、限幅、同時發聲數上限、音色緩衝。
import { SR } from './dsp.js';
import { sample, impulse, LOOPS } from './bank.js';

export const MAX_SFX = 44;
export const MAX_MUSIC = 40;
const MUSIC_TRIM = 0.46; // 音樂墊在打擊聲下面，不搶限幅器

// 最後一道保險：0.8 以下完全不動，以上平滑壓到 0.97 以內
function softClip() {
  const n = 2049;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    c[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17));
  }
  return c;
}

export function createMixer(ctx) {
  const gain = (v, to) => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };
  const clip = ctx.createWaveShaper();
  clip.curve = softClip();
  clip.connect(ctx.destination);
  const limiter = ctx.createDynamicsCompressor();
  for (const [k, v] of Object.entries({ threshold: -7, knee: 3, ratio: 20, attack: 0.002, release: 0.13 })) limiter[k].value = v;
  limiter.connect(clip);
  const master = gain(0.8, limiter);

  const sfx = gain(0.9, master);
  // 音樂：音量 → 被重擊壓低 → 暫停低通
  // 殘響送出也走同樣的壓低與低通，否則抽空時尾音還在
  const filterTo = (type, f, to) => {
    const n = ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = 0.5;
    n.connect(to);
    return n;
  };
  const musicLP = filterTo('lowpass', 18000, master);
  const duck = gain(1, musicLP);
  const music = gain(0.6 * MUSIC_TRIM, duck);

  const reverb = (seconds, to) => {
    const c = ctx.createConvolver();
    c.normalize = false;
    const ir = impulse(ctx.sampleRate, seconds);
    const b = ctx.createBuffer(2, ir[0].length, ctx.sampleRate);
    ir.forEach((d, i) => b.getChannelData(i).set(d));
    c.buffer = b;
    c.connect(to);
    return c;
  };
  // 音效與音樂共用一個殘響；兩條送出分別跟著自己的音量
  const room = filterTo('highpass', 170, reverb(1.7, master)); // 低頻不進殘響，免得糊成一團
  const sfxSend = gain(0.9, room);
  const sendLP = filterTo('lowpass', 18000, room);
  const sendDuck = gain(1, sendLP);
  const musicSend = gain(0.6 * MUSIC_TRIM, sendDuck);

  const buffers = new Map();
  const buffer = (name) => {
    let b = buffers.get(name);
    if (!b) {
      const d = sample(name);
      b = ctx.createBuffer(1, d.length, SR);
      b.getChannelData(0).set(d);
      buffers.set(name, b);
    }
    return b;
  };

  const live = { sfx: [], music: [] };
  const dropped = { sfx: 0, music: 0 };
  function claim(pool, max, t, end, prio) {
    const now = ctx.currentTime;
    const list = (live[pool] = live[pool].filter((v) => v.end > now));
    let busy = 0;
    for (const v of list) if (v.t < end && v.end > t) busy++;
    if (busy >= max * prio) { dropped[pool]++; return false; }
    list.push({ t, end });
    return true;
  }

  /**
   * 播放一個音色。o = {gain, rate, t, attack, dur, release, lp, prio, pool, detuneTo}
   * dur 只對循環音色或要提早截斷時有用。回傳音源或 null（額滿時捨棄）。
   */
  function play(name, out, o = {}) {
    const { gain: g = 1, rate = 1, attack = 0, release = 0.05, lp = 0, prio = 1, pool = 'sfx' } = o;
    const t = Math.max(o.t ?? ctx.currentTime, ctx.currentTime);
    const b = buffer(name);
    const loop = LOOPS.has(name);
    const natural = b.duration / rate;
    const dur = loop ? o.dur || 1 : Math.min(natural, o.dur ? o.dur + release : natural);
    const end = t + dur + (loop ? release : 0);
    if (!claim(pool, pool === 'sfx' ? MAX_SFX : MAX_MUSIC, t, end, prio)) return null;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.loop = loop;
    src.playbackRate.setValueAtTime(rate, t);
    if (o.rateTo) src.playbackRate.exponentialRampToValueAtTime(rate * o.rateTo, end);
    const vol = ctx.createGain();
    if (attack > 0) {
      vol.gain.setValueAtTime(0, t);
      vol.gain.linearRampToValueAtTime(g, t + attack);
    } else vol.gain.setValueAtTime(g, t);
    if (loop || o.dur || o.rateTo) {
      const off = Math.max(t + attack, end - release);
      vol.gain.setValueAtTime(g, off);
      vol.gain.linearRampToValueAtTime(0, Math.max(off + 0.001, end));
    }
    let f = null;
    if (lp) {
      f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      src.connect(f).connect(vol);
    } else src.connect(vol);
    vol.connect(out);
    src.start(t, loop ? (t * 0.37) % b.duration : 0);
    src.stop(end + 0.01);
    src.onended = () => { src.disconnect(); f?.disconnect(); vol.disconnect(); };
    return src;
  }

  /** 一次事件的輸出口：左右位置、遠近、殘響量。life 秒後自動拆線。 */
  function spot({ pan = 0, gain: g = 1, wet = 0.2, t = ctx.currentTime, life = 3 }) {
    const out = gain(g);
    let last = out;
    if (ctx.createStereoPanner && Math.abs(pan) > 0.02) {
      last = ctx.createStereoPanner();
      last.pan.value = Math.max(-0.75, Math.min(0.75, pan));
      out.connect(last);
    }
    last.connect(sfx);
    const send = gain(wet, sfxSend);
    last.connect(send);
    spots.push({ end: t + life, nodes: [out, last, send] });
    return out;
  }
  let spots = [];
  function sweep() {
    const now = ctx.currentTime;
    spots = spots.filter((s) => s.end > now || s.nodes.forEach((n) => n.disconnect()));
  }

  /** 重擊時把音樂壓下去再放回來。 */
  function duckMusic(depth, hold, back, t = ctx.currentTime) {
    for (const p of [duck.gain, sendDuck.gain]) {
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t);
      else p.cancelScheduledValues(t);
      p.setTargetAtTime(depth, t, 0.008);
      p.setTargetAtTime(1, t + hold, back);
    }
  }

  const vol = { master: 0.8, music: 0.6, sfx: 0.9 };
  let muted = false;
  function apply() {
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : vol.master, t, 0.02);
    music.gain.setTargetAtTime(vol.music * MUSIC_TRIM, t, 0.03);
    musicSend.gain.setTargetAtTime(vol.music * MUSIC_TRIM, t, 0.03);
    sfx.gain.setTargetAtTime(vol.sfx, t, 0.02);
    sfxSend.gain.setTargetAtTime(vol.sfx, t, 0.02);
  }

  return {
    ctx, gain, play, spot, sweep, dropped, duckMusic, buffer, sfx, sfxSend, music, musicSend,
    setVolumes(v) { Object.assign(vol, v); apply(); },
    mute(b) { muted = b; apply(); },
    muffle(on) {
      for (const f of [musicLP, sendLP]) f.frequency.setTargetAtTime(on ? 380 : 18000, ctx.currentTime, on ? 0.08 : 0.12);
    },
    voices: () => live.sfx.filter((v) => v.t <= ctx.currentTime && v.end > ctx.currentTime).length,
  };
}
