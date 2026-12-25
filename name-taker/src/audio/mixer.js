// 混音台：匯流排、殘響、限幅、同時發聲數上限、音色緩衝。
import { SR } from './dsp.js';
import { sample, ready, impulse, LOOPS } from './bank.js';

export const MAX_SFX = 40;
export const MAX_MUSIC = 40;
const CROWD = 0.72; // 一般音效壓低一截，喪鐘與頭目預警才突得出來
const MUSIC_TRIM = 0.38;
const PANS = [-0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7];
const WETS = [0.12, 0.45];
const STACK = 0.045; // 這段時間內的同一個音色算同音疊加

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

/** missing(name)：給了就代表音色可能還沒算好，沒好的先不出聲並通知對方趕工。 */
export function createMixer(ctx, { missing = null } = {}) {
  let fixed = 0;
  const OPEN = Math.min(18000, ctx.sampleRate / 2);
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

  const filterTo = (type, f, to) => {
    const n = ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = 0.5;
    n.connect(to);
    return n;
  };
  const verb = ctx.createConvolver();
  verb.normalize = false;
  const fillVerb = () => {
    const ir = impulse(ctx.sampleRate);
    const b = ctx.createBuffer(2, ir[0].length, ctx.sampleRate);
    ir.forEach((d, i) => b.getChannelData(i).set(d));
    verb.buffer = b;
  };
  // 即時模式晚一點再算殘響，解鎖那一下才不會頓
  if (missing) setTimeout(fillVerb, 60);
  else fillVerb();
  verb.connect(master);
  const room = filterTo('highpass', 170, verb); // 低頻不進殘響，免得糊成一團

  // 音效分兩條：crowd 會被喪鐘這種重擊壓低，heavy 不會
  const sfx = gain(0.9, master);
  const sfxSend = gain(0.9, room);
  const crowd = gain(1, gain(CROWD, sfx));
  const crowdSend = gain(1, gain(CROWD, sfxSend));
  // 音樂：音量 → 被重擊壓低 → 低通（低血、暫停）；殘響送出也走同樣的路，否則抽空時尾音還在
  const musicLP = filterTo('lowpass', OPEN, master);
  const duck = gain(1, musicLP);
  const music = gain(0.6 * MUSIC_TRIM, duck);
  const sendLP = filterTo('lowpass', OPEN, room);
  const sendDuck = gain(1, sendLP);
  const musicSend = gain(0.6 * MUSIC_TRIM, sendDuck);

  // 固定的位置格：7 個左右 × 2 種殘響。事件再多也不會多長出節點
  const strip = (to, send, pan, wet) => {
    const g = gain(1);
    let last = g;
    if (ctx.createStereoPanner && pan) {
      last = ctx.createStereoPanner();
      last.pan.value = pan;
      g.connect(last);
    }
    last.connect(to);
    last.connect(gain(wet, send));
    fixed += 3;
    return g;
  };
  const grid = WETS.map((w) => PANS.map((p) => strip(crowd, crowdSend, p, w)));
  const heavy = strip(sfx, sfxSend, 0, 0.55);

  const buffers = new Map();
  /** 沒算好就回傳 null（只有即時模式會）。 */
  const buffer = (name) => {
    let b = buffers.get(name);
    if (!b) {
      if (missing && !ready(name)) { missing(name); return null; }
      const d = sample(name);
      b = ctx.createBuffer(1, d.length, SR);
      b.getChannelData(0).set(d);
      buffers.set(name, b);
    }
    return b;
  };

  const live = { sfx: [], music: [] };
  const dropped = { sfx: 0, music: 0, key: 0 }; // key＝不該掉的重要音
  let nodes = 0;
  /** 回傳 0＝不准播；其餘為同音疊加後的音量倍率。 */
  function claim(name, pool, t, end, prio) {
    const now = ctx.currentTime;
    const list = (live[pool] = live[pool].filter((v) => v.end > now));
    let busy = 0, same = 0;
    for (const v of list) {
      if (v.t < end && v.end > t) busy++;
      if (v.name === name && Math.abs(v.t - t) < STACK) same++;
    }
    if (busy >= (pool === 'sfx' ? MAX_SFX : MAX_MUSIC) * prio || (pool === 'sfx' && same >= 4)) { dropped[pool]++; if (prio >= 0.95) dropped.key++; return 0; }
    list.push({ name, t, end });
    return pool === 'sfx' ? 1 / (1 + same * 0.6) : 1;
  }

  /**
   * 播放一個音色。out 是 AudioNode 或 spot() 的回傳值。
   * o = {gain, rate, t, attack, dur, release, lp, prio, pool, rateTo}
   * dur 只對循環音色或要提早截斷時有用。回傳音源或 null（額滿時捨棄）。
   */
  function play(name, out, o = {}) {
    const { rate = 1, attack = 0, release = 0.05, lp = 0, prio = 1, pool = 'sfx' } = o;
    const b = buffer(name);
    if (!b) return null;
    const t = Math.max(o.t ?? 0, ctx.currentTime);
    const loop = LOOPS.has(name);
    const natural = b.duration / rate;
    const dur = loop ? o.dur || 1 : Math.min(natural, o.dur ? o.dur + release : natural);
    const end = t + dur + (loop ? release : 0);
    const k = claim(name, pool, t, end, prio);
    if (!k) return null;
    const g = (o.gain ?? 1) * k * (out.level ?? 1);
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
    vol.connect(out.node ?? out);
    const used = f ? 3 : 2;
    nodes += used;
    src.start(t, loop ? (t * 0.37) % b.duration : 0);
    src.stop(end + 0.01);
    src.onended = () => { nodes -= used; src.disconnect(); f?.disconnect(); vol.disconnect(); };
    return src;
  }

  /** 一次事件的輸出口：左右位置、音量、殘響多寡。 */
  function spot({ pan = 0, gain: level = 1, wet = 0.2, big = false }) {
    if (big) return { node: heavy, level };
    let i = 0;
    PANS.forEach((p, j) => { if (Math.abs(p - pan) < Math.abs(PANS[i] - pan)) i = j; });
    return { node: grid[wet > 0.3 ? 1 : 0][i], level };
  }

  function dip(params, state, depth, hold, back, t) {
    // 淺的壓低不可以把正在進行的深壓低蓋掉
    if (t < state.until && depth > state.depth) return;
    state.until = t + hold;
    state.depth = depth;
    for (const p of params) {
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t);
      else p.cancelScheduledValues(t);
      p.setTargetAtTime(depth, t, 0.01);
      p.setTargetAtTime(1, t + hold, back);
    }
  }
  const duckState = { music: { until: 0, depth: 1 }, crowd: { until: 0, depth: 1 } };

  const vol = { master: 0.8, music: 0.6, sfx: 0.9 };
  let muted = false;
  function apply() {
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : vol.master, t, 0.02);
    for (const p of [music.gain, musicSend.gain]) p.setTargetAtTime(vol.music * MUSIC_TRIM, t, 0.03);
    for (const p of [sfx.gain, sfxSend.gain]) p.setTargetAtTime(vol.sfx, t, 0.02);
  }
  let tone = OPEN;

  return {
    ctx, gain, play, spot, dropped, buffer, sfx, crowd, music, musicSend,
    /** 重擊時把音樂壓下去再放回來。 */
    duckMusic: (depth, hold, back, t = ctx.currentTime) => dip([duck.gain, sendDuck.gain], duckState.music, depth, hold, back, t),
    /** 連其他音效一起讓路。 */
    duckCrowd: (depth, hold, back, t = ctx.currentTime) => dip([crowd.gain, crowdSend.gain], duckState.crowd, depth, hold, back, t),
    setVolumes(v) { Object.assign(vol, v); apply(); },
    mute(b) { muted = b; apply(); },
    /** 音樂低通：暫停最悶、低血次之。 */
    tone(f = OPEN) {
      if (f === tone) return;
      tone = f;
      for (const x of [musicLP, sendLP]) x.frequency.setTargetAtTime(f, ctx.currentTime, 0.1);
    },
    voices: () => live.sfx.filter((v) => v.t <= ctx.currentTime && v.end > ctx.currentTime).length,
    nodes: () => nodes + fixed,
  };
}
