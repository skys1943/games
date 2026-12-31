// 把混音台、音效、持續聲、音樂接在任一種 AudioContext 上（即時或離線都一樣）。
import { createMixer } from './mixer.js';
import { createSfx } from './sfx.js';
import { createBeds } from './beds.js';
import { createMusic } from './music.js';
import { battleHeat, songFor, tension, isCalm } from './score.js';

const QUIET = new Set(['title', 'win', 'dead']);

export function createEngine(ctx, { seed = 1, missing, tracks } = {}) {
  const mix = createMixer(ctx, { missing });
  const sfx = createSfx(mix, seed);
  const beds = createBeds(mix, sfx);
  const music = createMusic(mix, tracks);
  let scene = null, paused = false, tomb = 1;

  const tick = () => { sfx.flush(); beds.watchdog(); music.tick(); };
  return {
    mix, sfx, music, tick,
    event(e, g) {
      if (!e) return;
      if (g?.tomb) tomb = g.tomb;
      if (g?.player) sfx.listen(g.player);
      sfx.event(e);
      if (e.type === 'bossPhase') music.phase = e.n;
    },
    flush: sfx.flush,
    update(g, dt = 1 / 60) {
      if (g?.player) sfx.listen(g.player);
      // 標題背後的示範世界、結算後的殘局都不出持續聲
      if (!g || paused || QUIET.has(scene)) {
        beds.quiet();
        mix.tone(paused ? 380 : undefined);
      } else {
        const low = beds.update(g);
        const dark = g.room?.dark && g.phase === 'wave';
        mix.tone(dark ? 520 : low ? 1500 : undefined); // 燈滅：音樂像被蓋住
        music.place = { room: g.room?.id, tension: tension(g), calm: isCalm(g) };
        music.play(songFor(scene, g));
        music.phase = g.boss?.phase;
        music.follow(battleHeat(g), Math.min(0.1, dt));
      }
      tick();
    },
    scene(name, g) {
      scene = name;
      if (g?.tomb) tomb = g.tomb;
      if (name !== 'boss') music.phase = 1;
      music.play(songFor(name, { tomb }));
      music.tick();
    },
    pause(on) {
      paused = on;
      if (on) beds.quiet();
      mix.tone(on ? 380 : undefined);
    },
  };
}
