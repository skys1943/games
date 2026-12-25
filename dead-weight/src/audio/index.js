// 聲音對外介面，見 docs/contract.md。
// 沒有 AudioContext、尚未 unlock、或合成途中出錯，都不可影響遊戲。
import { createEngine } from './engine.js';
import { NAMES, sample } from './bank.js';

const SCENES = new Set(['title', 'battle', 'boss', 'win', 'dead']);
const unit = (v) => Math.max(0, Math.min(1, v));

export function createAudio() {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  const volumes = { master: 0.8, music: 0.6, sfx: 0.9 };
  let ctx = null, engine = null, timer = 0, broken = null;
  let unlockedAt = -1e9;
  let scene = null, muted = false, paused = false, queued = false, bossPhase = 1;

  // 剛解鎖的瞬間 context 還沒轉成 running，但「開始」那一聲要留住
  const awake = () => engine && (ctx.state === 'running' || performance.now() - unlockedAt < 400);

  function safe(fn) {
    if (broken) return;
    try { fn(); } catch (err) {
      broken = err;
      console.warn('聲音已停用：', err);
    }
  }

  // 標題畫面閒著時分批算音色，按下開始才不會頓一下
  if (Ctor && typeof document !== 'undefined') {
    const todo = [...NAMES];
    const warm = () => {
      if (!todo.length) return;
      safe(() => sample(todo.shift()));
      setTimeout(warm, 16);
    };
    setTimeout(warm, 300);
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
          engine = createEngine(ctx, { seed: (Math.random() * 1e9) | 0 });
          engine.mix.setVolumes(volumes);
          engine.mix.mute(muted);
          if (paused) engine.pause(true);
          if (scene) engine.scene(scene);
          if (bossPhase > 1) engine.music.phase = bossPhase;
          timer = setInterval(() => safe(() => { if (ctx.state === 'running') engine.tick(); }), 70);
          timer?.unref?.();
        }
        if (ctx.state !== 'running') {
          unlockedAt = performance.now();
          ctx.resume()?.catch?.(() => {});
        }
      });
    },
    setVolumes(v = {}) {
      for (const k of ['master', 'music', 'sfx']) if (Number.isFinite(v?.[k])) volumes[k] = unit(v[k]);
      if (engine) safe(() => engine.mix.setVolumes(volumes));
    },
    /** e 為契約事件；另收 {type:'click'}、{type:'hover'} 給介面按鈕用。 */
    event(e, g) {
      if (e?.type === 'bossPhase') bossPhase = 2;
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
    scene(name) {
      if (!SCENES.has(name)) return;
      if (name !== scene) bossPhase = 1;
      scene = name;
      if (engine) safe(() => engine.scene(name));
    },
    mute(b) {
      muted = !!b;
      if (engine) safe(() => engine.mix.mute(muted));
    },
    /** 契約外的附加功能：暫停時音樂變悶、拖行聲停。 */
    pause(b) {
      paused = !!b;
      if (engine) safe(() => engine.pause(paused));
    },
    /** 測試與除錯用。 */
    status: () => ({ supported: !!Ctor, state: ctx?.state ?? 'none', scene, error: broken, voices: engine?.mix.voices() ?? 0 }),
  };
}
