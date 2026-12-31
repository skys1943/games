// 聲音對外介面，見 docs/contract.md。
// 沒有 AudioContext、尚未 unlock、或合成途中出錯，都不可影響遊戲。
import { createEngine } from './engine.js';
import { loadTracks } from './tracks.js';
import { WARM, ready, work } from './bank.js';

const SCENES = new Set(['title', 'battle', 'boss', 'win', 'dead']);
const unit = (v) => Math.max(0, Math.min(1, v));

/** 分批算音色：每次最多佔用約 10ms，被點名的插隊。 */
export function createWarmer(delay = 200) {
  const todo = [...WARM];
  let timer = 0, failed = null;
  const run = () => {
    timer = 0;
    const until = performance.now() + 10;
    try {
      while (todo.length && performance.now() < until) if (work(todo[0])) todo.shift();
    } catch (err) {
      failed = err;
      console.warn('音色合成失敗：', err);
      return;
    }
    if (todo.length) timer = setTimeout(run, 12);
  };
  timer = setTimeout(run, delay);
  timer?.unref?.();
  return {
    hurry(name) {
      const i = todo.indexOf(name);
      if (i > 0) { todo.splice(i, 1); todo.unshift(name); }
    },
    done: () => !failed && WARM.every(ready),
  };
}

/** tracks＝{bg, boss} 音檔內容；不給就全部用合成曲。 */
export function createAudio({ tracks } = {}) {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  const volumes = { master: 0.8, music: 0.6, sfx: 0.9 };
  let ctx = null, engine = null, broken = null;
  let unlockedAt = -1e9;
  let scene = null, muted = false, paused = false, queued = false;

  // 剛解鎖的瞬間 context 還沒轉成 running，但「開始」那一聲要留住
  const awake = () => engine && (ctx.state === 'running' || performance.now() - unlockedAt < 400);

  function safe(fn) {
    if (broken) return;
    try { fn(); } catch (err) {
      broken = err;
      console.warn('聲音已停用：', err);
    }
  }

  const warmer = Ctor && typeof document !== 'undefined' ? createWarmer() : null;
  if (warmer) {
    document.addEventListener('visibilitychange', () => safe(() => {
      if (!ctx) return;
      const p = document.hidden ? ctx.suspend() : ctx.resume();
      p?.catch?.(() => {});
    }));
  }

  return {
    /** 必須在使用者手勢裡呼叫；重複呼叫無妨（iOS 中斷後可再叫一次）。 */
    unlock() {
      if (!Ctor) return;
      safe(() => {
        if (!ctx) {
          ctx = new Ctor({ latencyHint: 'interactive' });
          engine = createEngine(ctx, { seed: (Math.random() * 1e9) | 0, missing: warmer?.hurry, tracks: loadTracks(ctx, tracks) });
          engine.mix.setVolumes(volumes);
          engine.mix.mute(muted);
          if (paused) engine.pause(true);
          if (scene) engine.scene(scene);
          const timer = setInterval(() => safe(() => { if (ctx.state === 'running') engine.tick(); }), 70);
          timer?.unref?.();
        }
        if (ctx.state !== 'running') {
          unlockedAt = performance.now();
          ctx.resume()?.catch?.(() => {});
        }
      });
    },
    setVolumes(v) {
      for (const k of ['master', 'music', 'sfx']) if (Number.isFinite(v?.[k])) volumes[k] = unit(v[k]);
      if (engine) safe(() => engine.mix.setVolumes(volumes));
    },
    /** e 為契約事件；另收 {type:'click'}、{type:'hover'} 給介面按鈕用。 */
    event(e, g) {
      // 音訊還沒開始跑就丟掉，免得解鎖瞬間全部一起響
      if (!awake()) return;
      safe(() => engine.event(e, g));
      if (!queued) {
        queued = true;
        queueMicrotask(() => { queued = false; safe(() => engine.flush()); });
      }
    },
    update(g, dt) {
      if (engine && ctx.state === 'running') safe(() => engine.update(g, dt));
    },
    /** g 可不給；給了就依第幾座墓選曲。 */
    scene(name, g) {
      if (!SCENES.has(name)) return;
      scene = name;
      if (engine) safe(() => engine.scene(name, g));
    },
    mute(b) {
      muted = !!b;
      if (engine) safe(() => engine.mix.mute(muted));
    },
    /** 暫停時音樂變悶、持續聲停。 */
    pause(b) {
      paused = !!b;
      if (engine) safe(() => engine.pause(paused));
    },
    /** 測試與除錯用。 */
    status: () => ({ supported: !!Ctor, state: ctx?.state ?? 'none', scene, song: engine?.music.name, track: engine?.music.track, warm: warmer?.done() ?? null, error: broken, voices: engine?.mix.voices() ?? 0, nodes: engine?.mix.nodes() ?? 0 }),
  };
}
