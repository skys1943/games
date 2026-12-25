// 持續聲：拖鏈摩擦、屍體拖地、火與毒的底噪、低血心跳。全部由遊戲狀態推動。
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 由遊戲狀態算出各持續聲的音量與音高；純函式，可在 Node 測。 */
export function dragLevels(g) {
  const p = g.player || {};
  const playing = g.phase === 'play' || g.phase === 'victoryLap' || g.phase === undefined;
  const walk = Math.hypot(p.vx || 0, p.vz || 0);
  const tail = g.chain?.speed || 0;
  const v = clamp(Math.max(walk, tail * 0.55) / 7, 0, 1.6);
  const w = clamp(p.weight || 1, 0.5, 14);
  const bodies = Math.min(6, g.corpses?.length || 0);
  // 腳步停下就要安靜，所以低速時掉得比線性快
  const move = playing ? v ** 1.4 / (0.25 + v ** 1.4) : 0;
  const near = (kind) => {
    let m = 0;
    for (const z of g.zones || []) {
      if (z.kind === kind) m = Math.max(m, 1 / (1 + (Math.hypot(z.x - (p.x || 0), z.z - (p.z || 0)) / 5) ** 2));
    }
    return playing ? m : 0;
  };
  return {
    scrape: { gain: move * 0.3, rate: clamp(1.18 - w * 0.055, 0.5, 1.15) * (0.82 + 0.28 * Math.min(1, v)) },
    drag: { gain: move * clamp(0.22 + bodies * 0.09, 0, 0.7), rate: clamp(1.1 - w * 0.045, 0.5, 1.1) * (0.8 + 0.3 * Math.min(1, v)) },
    crackle: { gain: near('fire') * 0.35, rate: 1 },
    hiss: { gain: near('poison') * 0.16, rate: 1 },
  };
}

/** 心跳間隔（秒）；血量高於三成回傳 0。 */
export function heartGap(hp, max) {
  const f = max > 0 ? hp / max : 1;
  return hp > 0 && f <= 0.3 ? 0.55 + f * 1.5 : 0;
}

export function createDrag(mix, sfx) {
  const { ctx } = mix;
  const loops = new Map();
  let lastUpdate = -1, nextBeat = 0;

  function loop(name) {
    let l = loops.get(name);
    if (!l) {
      const src = ctx.createBufferSource();
      src.buffer = mix.buffer(name);
      src.loop = true;
      const out = mix.gain(0, mix.sfx);
      src.connect(out);
      src.start();
      loops.set(name, (l = { src, out, gain: 0 }));
    }
    return l;
  }

  function set(name, gain, rate) {
    if (gain < 0.004 && !loops.has(name)) return;
    const l = loop(name);
    const t = ctx.currentTime;
    if (Math.abs(gain - l.gain) > 0.003 || (gain === 0 && l.gain !== 0)) {
      l.out.gain.setTargetAtTime(gain, t, gain > l.gain ? 0.035 : 0.08);
      l.gain = gain;
    }
    if (rate && Math.abs(rate - (l.rate || 0)) > 0.01) {
      l.src.playbackRate.setTargetAtTime(rate, t, 0.06);
      l.rate = rate;
    }
  }

  const quiet = () => { for (const name of loops.keys()) set(name, 0); };

  return {
    update(g) {
      const t = ctx.currentTime;
      lastUpdate = t;
      for (const [name, l] of Object.entries(dragLevels(g))) set(name, l.gain, l.rate);
      const p = g.player;
      const gap = p && g.phase !== 'dead' && g.phase !== 'win' && g.phase !== 'choose' ? heartGap(p.hp, p.hpMax) : 0;
      if (gap && t >= nextBeat) {
        sfx.heartbeat(1 - p.hp / p.hpMax / 0.3);
        nextBeat = t + gap;
      }
    },
    quiet,
    // 遊戲停止更新（暫停、切頁）時，拖行聲不可卡住
    watchdog() { if (lastUpdate >= 0 && ctx.currentTime - lastUpdate > 0.25) { quiet(); return true; } return false; },
  };
}
