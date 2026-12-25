// 把混音台、音效、持續聲、環境、音樂接在任一種 AudioContext 上（即時或離線都一樣）。
import { createMixer } from './mixer.js';
import { createLoops } from './loops.js';
import { createSfx } from './sfx.js';
import { createDrag } from './drag.js';
import { createCues } from './cues.js';
import { createAmbience } from './ambience.js';
import { createMusic } from './music.js';
import { battleHeat } from './score.js';

export function createEngine(ctx, { seed = 1 } = {}) {
  const mix = createMixer(ctx);
  const loops = createLoops(mix);
  const sfx = createSfx(mix, seed);
  const drag = createDrag(mix, sfx, loops);
  const cues = createCues(mix, sfx, loops);
  const ambience = createAmbience(mix, loops, seed + 2);
  const music = createMusic(mix);
  let paused = false, muffled = false, lastUpdate = -1, theme = null;

  function muffle(on) {
    if (on === muffled) return;
    muffled = on;
    mix.muffle(on);
  }
  // 遊戲停住時（暫停、切頁、死亡畫面），跟身體有關的持續聲不可卡住
  function still() {
    drag.quiet();
    cues.quiet();
  }

  return {
    mix, sfx, music, loops,
    event(e, g) {
      if (!e) return;
      if (g?.player) sfx.listen(g.player);
      sfx.event(e, g);
      if (e.type === 'bossPhase') music.phase = Math.max(2, e.n || 2);
      if (e.type === 'clear' && e.stage) music.rest(true);
      if (e.type === 'stage' || e.type === 'wave') music.rest(false);
    },
    flush: sfx.flush,
    update(g, dt) {
      lastUpdate = ctx.currentTime;
      if (g?.player) sfx.listen(g.player);
      sfx.flush();
      const title = music.name === 'title';
      if (!g || dt === 0 || paused || title) still();
      else {
        drag.update(g);
        cues.update(g);
        music.follow(battleHeat(g), Math.min(0.1, dt || 1 / 60));
        if (g.phase === 'victoryLap') music.rest(false);
      }
      if (g) {
        theme = g.arena?.theme ?? null;
        if (!title) music.theme = theme;
        ambience.update(theme, title || paused || music.name === 'dead' || music.name === 'win' ? 0.4 : music.resting ? 1.35 : 1);
      }
      muffle(paused || dt === 0);
      this.tick();
    },
    // 由計時器呼叫：就算遊戲迴圈停了，音樂也要繼續
    tick() {
      sfx.flush();
      if (lastUpdate >= 0 && ctx.currentTime - lastUpdate > 0.25) still();
      loops.sweep();
      mix.sweep();
      music.tick();
    },
    scene(name) { music.play(name); music.tick(); },
    pause(on) { paused = on; if (on) still(); muffle(on); },
  };
}
