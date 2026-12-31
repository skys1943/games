// 音樂播放：有音檔的曲子循環播音檔（見 tracks.js），其餘提前一小段時間排音符，各層音量跟著戰況走，換場時交叉淡化。
import { BASE } from './bank.js';
import { SONGS, LAYERS, barNotes, layerGain, tempo } from './score.js';
import { rng } from './dsp.js';

const LOOKAHEAD = 0.32;
const FADE = { title: 1.4, battle: 0.8, boss: 0.5, scribe: 0.5, faceless: 1.1, nameless: 0.5, kneel: 0.7, finale: 0.5, win: 0.9, dead: 1.2 };

// 樂器 → 音色與音量。a＝起音，r＝收音（有 r 的是持續音）
const VOICES = {
  bass: { s: 'bass', g: 0.4, a: 0.14, r: 0.4 },
  strings: { s: 'strings', g: 0.42, a: 0.02, r: 0.07 },
  choir: { s: 'choir', g: 0.46, a: 0.3, r: 0.6 },
  horn: { s: 'horn', g: 0.4, a: 0.05, r: 0.18 },
  flute: { s: 'flute', g: 0.36, a: 0.14, r: 0.35 },
  wind: { s: 'wind', g: 0.3, a: 3, r: 3 },
  gale: { s: 'wind', g: 0.75, a: 1.6, r: 1.6 },
  chant: { s: 'choir', g: 0.62, a: 0.12, r: 0.3 },
  farbell: { s: 'chime', g: 0.75 },
  tock: { s: 'wood', g: 0.3 },
  chop: { s: 'chop', g: 0.46 },
  drum: { s: 'drum', g: 0.72 },
  frame: { s: 'frame', g: 0.38 },
  clack: { s: 'clack', g: 0.24 },
  bell: { s: 'bell', g: 0.36 },
  toll: { s: 'great', g: 0.34 },
  swell: { s: 'revbell', g: 0.3 }, // 倒放的鐘：開始得早，收在下一個重音上
  scrape: { s: 'gritstring', g: 0.24 },
  murmur: { s: 'whisper', g: 0.24 },
};
const hz = (m) => 65.41 * 2 ** ((m - 36) / 12);

export function createMusic(mix, tracks = null) {
  const { ctx } = mix;
  const r = rng(5);
  let deck = null; // 現在這首
  let want = null; // 該放的曲子；音檔還在解碼時會跟 deck 不同
  let old = [];
  let heat = 0;
  let phase = 1;
  let place = {}; // {room, tension, calm}

  function open(name) {
    const song = SONGS[name];
    const t = ctx.currentTime;
    const bus = mix.gain(0, mix.music);
    const send = mix.gain(song.wet, mix.musicSend);
    bus.connect(send);
    bus.gain.setTargetAtTime(song.gain, t, name === 'title' ? 0.4 : 0.08);
    const layers = {};
    for (const l of LAYERS) layers[l] = mix.gain(l === 'base' ? 1 : 0, bus);
    return { name, song, bus, send, layers, level: { base: 1 }, next: t + (deck ? FADE[name] * 0.4 : 0.08), bar: 0, queue: [], nodes: new Set() };
  }

  function openTrack(name, track) {
    const t = ctx.currentTime;
    const bus = mix.gain(0, mix.music);
    bus.gain.setTargetAtTime(track.gain, t, name === 'title' ? 0.4 : 0.08);
    const base = mix.gain(1, bus);
    const src = ctx.createBufferSource();
    src.buffer = track.buffer;
    src.loop = true;
    src.loopStart = track.loopStart;
    src.loopEnd = track.loopEnd;
    src.connect(base);
    src.onended = () => src.disconnect();
    src.start(t + (deck ? FADE[name] * 0.4 : 0.08), track.start);
    return { name, track, bus, send: base, layers: {}, level: { base: 1 }, nodes: new Set([src]) };
  }

  function close(d, fade) {
    const t = ctx.currentTime;
    d.bus.gain.cancelScheduledValues(t);
    d.bus.gain.setTargetAtTime(0, t, fade / 4);
    d.closeAt = t + fade * 1.4;
    old.push(d);
  }

  function play(name) {
    if (!SONGS[name]) return;
    want = name;
    if (deck?.name === name) return;
    const track = tracks?.get(name);
    if (track === null) return; // 還在解碼，tick 會再試
    if (track && deck?.track === track) { // 同一個音檔：接著放，不重頭
      deck.name = name;
      return;
    }
    if (deck) close(deck, FADE[name]);
    deck = track ? openTrack(name, track) : open(name);
    if (SONGS[name].layered) heat = 0;
  }

  function note(d, n, t, spb) {
    const v = VOICES[n.i];
    const held = v.r !== undefined;
    const base = BASE[v.s];
    const rate = n.m && base ? hz(n.m) / base : n.i === 'gale' ? 1.7 + r() * 0.3 : n.i === 'tock' ? 2.2 * 2 ** ((n.m - 60) / 12) : 0.95 + r() * 0.1;
    const dur = n.d * spb;
    const src = mix.play(v.s, d.layers[n.l], {
      t: t + (held ? 0 : r() * 0.006), rate, pool: 'music',
      gain: v.g * n.v * (0.94 + r() * 0.12),
      attack: held ? Math.min(v.a, dur * 0.3) : 0,
      dur: held || n.i === 'chop' ? dur : 0,
      release: held ? Math.min(v.r, dur * 0.5) : 0.1,
      prio: n.i === 'clack' || n.i === 'frame' ? 0.75 : 1,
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
      for (const n of [d.bus, d.send, ...Object.values(d.layers)]) n.disconnect();
      return false;
    });
    if (want && deck?.name !== want) play(want);
    const d = deck;
    if (!d) return;
    if (d.track) {
      const target = SONGS[d.name].layered && place.calm ? d.track.calm : 1;
      if (target !== d.level.base) {
        d.level.base = target;
        d.send.gain.setTargetAtTime(target, now, 0.7);
      }
      return;
    }
    if (d.song.layered) for (const l of LAYERS) {
      const target = layerGain(l, heat, place.calm);
      if (Math.abs(target - (d.level[l] ?? 0)) > 0.01) {
        d.level[l] = target;
        d.layers[l].gain.setTargetAtTime(target, now, place.calm ? 0.7 : 0.4);
      }
    }
    // 分頁被凍結太久：不補播，從現在接著下一小節
    if (d.next < now - 0.5 && !d.queue.length) d.next = now + 0.05;
    for (;;) {
      if (!d.queue.length) {
        if (d.next > now + LOOKAHEAD) break;
        const spb = 60 / tempo(d.name, phase);
        d.queue = barNotes(d.name, d.bar, { phase, ...place }).map((n) => ({ n, spb, at: d.next + n.t * spb }));
        d.next += spb * d.song.beats;
        d.bar++;
      }
      const q = d.queue[0];
      if (q.at > now + LOOKAHEAD) break;
      d.queue.shift();
      if (q.at < now - 0.05 || (d.level[q.n.l] ?? 0) < 0.02) continue;
      note(d, q.n, q.at, q.spb);
    }
  }

  return {
    play, tick,
    /** 升得快、退得慢，免得殺光一批人音樂就斷掉。 */
    follow(v, dt) { heat += (v - heat) * (1 - Math.exp(-dt / (v > heat ? 0.3 : 1.8))); },
    /** 現在的房間、守燈緊張度、是否在選門。 */
    set place(v) { place = v; },
    set phase(v) { phase = Math.max(1, Math.min(3, v || 1)); },
    get phase() { return phase; },
    get name() { return want ?? undefined; },
    /** 正在放的音檔；放合成曲時為 undefined。 */
    get track() { return deck?.track?.id; },
    get heat() { return heat; },
  };
}
