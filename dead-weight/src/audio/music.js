// 音樂播放：提前一小段時間排音符，各層音量跟著戰況走，換場時交叉淡化。
import { BASE } from './bank.js';
import { SONGS, STYLES, barNotes, layerGain } from './score.js';
import { rng } from './dsp.js';

const LOOKAHEAD = 0.32;
const LAYERS = ['base', 'metal', 'strings', 'brass', 'choir'];
const FADE = { title: 1.4, battle: 0.7, boss: 0.35, win: 0.8, dead: 1.2 };

// 樂器 → 音色與音量
const VOICES = {
  cello: { s: 'cello', g: 0.34, a: 0.16, r: 0.35 },
  strings: { s: 'strings', g: 0.5, a: 0.02, r: 0.08 },
  choir: { s: 'choir', g: 0.5, a: 0.5, r: 0.7 },
  brass: { s: 'brass', g: 0.42, a: 0.05, r: 0.16 },
  pluck: { s: 'pluck', g: 0.5 },
  taiko: { s: 'taiko', g: 0.7 },
  tom: { s: 'tom', g: 0.42 },
  stick: { s: 'stick', g: 0.4 },
  anvil: { s: 'anvil', g: 0.4 },
  bell: { s: 'bell', g: 0.4 },
  chain: { s: 'rattle1', g: 0.22 },
  cage: { s: 'dent', g: 0.3 },
  creak: { s: 'creak', g: 0.5 },
  drip: { s: 'drip', g: 0.35 },
  blaze: { s: 'ignite', g: 0.3 },
  march: { s: 'stick', g: 0.55 },
};
const hz = (m) => 73.5 * 2 ** ((m - 38) / 12);

export function createMusic(mix) {
  const { ctx } = mix;
  const r = rng(5);
  let deck = null; // 現在這首
  let heat = 0;
  let phase = 1;
  let theme = null; // 場景：決定戰鬥曲的調、速度與打擊組
  let resting = false; // 清場後退場，只剩環境聲

  function open(name) {
    const style = (name === 'battle' && STYLES[theme]) || null;
    const song = style ? { ...SONGS[name], bpm: style.bpm, wet: style.wet } : SONGS[name];
    const t = ctx.currentTime;
    const bus = mix.gain(0, mix.music);
    const send = mix.gain(song.wet, mix.musicSend);
    bus.connect(send);
    bus.gain.setTargetAtTime(1, t, name === 'title' ? 0.5 : 0.06);
    const layers = {};
    for (const l of LAYERS) layers[l] = mix.gain(l === 'base' ? 1 : 0, bus);
    return { name, song, style: style ? theme : null, bus, send, layers, level: { base: 1 }, start: t + (deck ? FADE[name] * 0.5 : 0.08), beat: 0, queue: [], bar: 0, nodes: new Set() };
  }

  function close(d, fade) {
    const t = ctx.currentTime;
    d.bus.gain.cancelScheduledValues(t);
    d.bus.gain.setTargetAtTime(0, t, fade / 4);
    d.closeAt = t + fade * 1.3;
    old.push(d);
  }
  let old = [];

  function play(name) {
    if (!SONGS[name] || deck?.name === name) return;
    const prev = deck;
    if (prev) close(prev, FADE[name]);
    deck = open(name);
    if (name === 'boss') { phase = 1; resting = false; }
  }

  function setTheme(v) {
    if (v === theme) return;
    theme = v;
    if (deck?.name === 'battle' && deck.style !== v && !resting) reopen();
  }
  function reopen(fade = FADE[deck.name]) {
    close(deck, fade);
    deck = open(deck.name);
  }
  function rest(on) {
    if (on === resting || !deck || (deck.name !== 'battle' && deck.name !== 'boss')) return;
    resting = on;
    if (on) {
      deck.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.9);
      heat = 0;
    } else reopen();
  }

  function note(d, n, t) {
    const v = VOICES[n.i];
    const spb = 60 / d.song.bpm;
    const held = v.r !== undefined;
    const base = BASE[v.s] || 1;
    const rate = n.m ? hz(n.m) / base : 0.96 + r() * 0.08;
    const dur = n.d * spb;
    const src = mix.play(v.s, d.layers[n.l], {
      t: t + (held ? 0 : r() * 0.006), rate, pool: 'music',
      gain: v.g * n.v * (0.94 + r() * 0.12),
      attack: held ? Math.min(v.a, dur * 0.3) : 0,
      dur: held || n.i === 'pluck' ? dur : 0,
      release: held ? v.r : 0.12,
      prio: n.i === 'stick' || n.i === 'tom' ? 0.7 : 1,
    });
    if (src) {
      d.nodes.add(src);
      const done = src.onended;
      src.onended = () => { d.nodes.delete(src); done(); };
    }
  }

  function tick() {
    const now = ctx.currentTime;
    old = old.filter((d) => {
      if (now < d.closeAt) return true;
      for (const s of d.nodes) s.stop();
      d.bus.disconnect();
      d.send.disconnect();
      return false;
    });
    const d = deck;
    if (!d) return;
    if (resting) {
      // 尾音淡完就好；拍子不用再排
      d.queue = [];
      return;
    }
    const layered = d.name === 'battle';
    for (const l of LAYERS) {
      const target = l === 'base' ? 1 : layered ? layerGain(l, heat) : 0;
      if (Math.abs(target - (d.level[l] ?? 0)) > 0.01) {
        d.level[l] = target;
        d.layers[l].gain.setTargetAtTime(target, now, 0.45);
      }
    }
    const spb = 60 / d.song.bpm;
    // 分頁被凍結太久：不補播，直接接到現在這一拍
    const behind = Math.floor((now - d.start) / (spb * d.song.beats));
    if (behind > d.bar) { d.bar = behind; d.queue = []; }
    for (;;) {
      if (!d.queue.length) {
        const barAt = d.start + d.bar * spb * d.song.beats;
        if (barAt > now + LOOKAHEAD) break;
        d.queue = barNotes(d.name, d.bar, { phase, style: d.style }).map((n) => ({ n, at: barAt + n.t * spb }));
        d.bar++;
      }
      const next = d.queue[0];
      if (next.at > now + LOOKAHEAD) break;
      d.queue.shift();
      if (next.at < now - 0.05 || (d.level[next.n.l] ?? 0) < 0.02) continue;
      note(d, next.n, next.at);
    }
  }

  return {
    play, tick, rest,
    get resting() { return resting; },
    set theme(v) { setTheme(v); },
    /** 升得快、退得慢，免得殺光一批人音樂就斷掉。 */
    follow(v, dt) { heat += (v - heat) * (1 - Math.exp(-dt / (v > heat ? 0.25 : 2.2))); },
    set phase(v) { phase = v; },
    get name() { return deck?.name; },
    jump(bar) { if (deck) { deck.start = ctx.currentTime + 0.05 - bar * (60 / deck.song.bpm) * deck.song.beats; deck.bar = bar; deck.queue = []; } },
  };
}
