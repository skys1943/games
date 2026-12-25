// 把混音台、音效、拖行聲、音樂接在任一種 AudioContext 上（即時或離線都一樣）。
import { createMixer } from './mixer.js';
import { createSfx } from './sfx.js';
import { createDrag } from './drag.js';
import { createMusic } from './music.js';
import { battleHeat } from './score.js';

export function createEngine(ctx, { seed = 1 } = {}) {
  const mix = createMixer(ctx);
  const sfx = createSfx(mix, seed);
  const drag = createDrag(mix, sfx);
  const music = createMusic(mix);
  let paused = false, muffled = false;

  function muffle(on) {
    if (on === muffled) return;
    muffled = on;
    mix.muffle(on);
  }

  return {
    mix, sfx, music,
    event(e, g) {
      if (!e) return;
      if (g?.player) sfx.listen(g.player);
      sfx.event(e);
      if (e.type === 'bossPhase') music.phase = Math.max(2, e.n || 2);
    },
    flush: sfx.flush,
    update(g, dt) {
      if (g?.player) sfx.listen(g.player);
      sfx.flush();
      // 標題背後的示範世界不出拖行聲與心跳
      const still = !g || dt === 0 || paused || music.name === 'title';
      if (still) drag.quiet();
      else {
        drag.update(g);
        music.follow(battleHeat(g), Math.min(0.1, dt || 1 / 60));
      }
      muffle(paused || dt === 0);
      this.tick();
    },
    // 由計時器呼叫：就算遊戲迴圈停了，音樂也要繼續
    tick() {
      sfx.flush();
      drag.watchdog();
      mix.sweep();
      music.tick();
    },
    scene(name) { music.play(name); music.tick(); },
    pause(on) { paused = on; if (on) drag.quiet(); muffle(on); },
  };
}
