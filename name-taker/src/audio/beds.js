// 持續聲：火雨與火牆、雷網、鐘罩蓄力、撕名漸強、屍群底噪、低血心跳。全部由遊戲狀態推動。
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ACTIVE = new Set(['wave', 'relic', 'bossIntro', 'boss', 'take', 'taking', 'finale']);

/** 由遊戲狀態算出各持續聲的音量與音高；純函式，可在 Node 測。 */
export function bedLevels(g) {
  const p = g.player || { x: 0, z: 0 };
  const out = { fire: 0, arcs: 0, domehum: 0, tearing: 0, horde: 0 };
  const rate = { fire: 1, arcs: 1, domehum: 1, tearing: 1, horde: 1 };
  if (!ACTIVE.has(g.phase)) return { gain: out, rate };
  const near = (x, z, ref) => 1 / (1 + (Math.hypot(x - p.x, z - p.z) / ref) ** 2);
  // 火：每一塊都算，總和有上限；快熄時變小
  let fire = 0;
  for (const f of g.rains || []) {
    if (!(f.t > 0)) continue;
    const life = Math.min(1, f.t / 0.3, Math.max(0, f.dur - f.t) / 0.5);
    fire += life * (f.small ? 0.5 : 1) * near(f.x, f.z, 9);
  }
  for (const w of g.walls || []) fire += 0.45 * Math.min(1, Math.max(0, w.dur - w.t) / 0.5) * near((w.x1 + w.x2) / 2, (w.z1 + w.z2) / 2, 8);
  out.fire = 0.62 * (1 - Math.exp(-fire * 1.2));
  out.arcs = g.web?.length ? Math.min(0.2, 0.09 + g.web.length * 0.025) : 0;
  const b = g.boss;
  if (b && b.move === 'dome' && b.act === 'windup') { // 越滿越高越大聲，聽得出要爆了
    const k = clamp(b.actT / (b.actDur || 4), 0, 1);
    out.domehum = 0.18 + 0.5 * k ** 1.5;
    rate.domehum = 0.75 + 0.75 * k * k;
  }
  if (g.phase === 'taking') {
    const k = clamp((g.phaseT || 0) / (g.phaseDur || 2), 0, 1);
    out.tearing = 0.1 + 0.8 * k * k;
    rate.tearing = 0.6 + 1.1 * k;
    out.domehum = 0.45 * k ** 2;
    rate.domehum = 0.5 * 2 ** (k * 2);
  }
  const n = g.enemies?.length || 0;
  out.horde = g.phase === 'finale' ? 0.2 + Math.min(0.3, n * 0.01) : clamp((n - 10) * 0.008, 0, 0.2);
  return { gain: out, rate };
}

/** 心跳間隔（秒）；血量高於三成回傳 0。 */
export function heartGap(hp, max) {
  const f = max > 0 ? hp / max : 1;
  return hp > 0 && f <= 0.3 ? 0.55 + f * 1.4 : 0;
}

export function createBeds(mix, sfx) {
  const { ctx } = mix;
  const loops = new Map();
  let lastUpdate = -1, nextBeat = 0;

  function set(name, gain, rate) {
    let l = loops.get(name);
    if (!l) {
      if (gain < 0.004) return;
      const b = mix.buffer(name);
      if (!b) return;
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.loop = true;
      const out = mix.gain(0, mix.crowd);
      src.connect(out);
      src.start();
      loops.set(name, (l = { src, out, gain: 0, rate: 1 }));
    }
    const t = ctx.currentTime;
    if (Math.abs(gain - l.gain) > 0.004 || (gain === 0 && l.gain !== 0)) {
      l.out.gain.setTargetAtTime(gain, t, gain > l.gain ? 0.04 : 0.09);
      l.gain = gain;
    }
    if (rate && Math.abs(rate - l.rate) > 0.01) {
      l.src.playbackRate.setTargetAtTime(rate, t, 0.04);
      l.rate = rate;
    }
  }
  const quiet = () => { for (const name of loops.keys()) set(name, 0); };

  return {
    /** 回傳是否低血，讓引擎把音樂蒙起來。 */
    update(g) {
      const t = ctx.currentTime;
      lastUpdate = t;
      const { gain, rate } = bedLevels(g);
      for (const name in gain) set(name, gain[name], rate[name]);
      if (gain.fire > 0.08) sfx.ember(gain.fire);
      const p = g.player;
      const gap = p && ACTIVE.has(g.phase) ? heartGap(p.hp, p.hpMax) : 0;
      if (gap && t >= nextBeat) {
        sfx.heartbeat(1 - p.hp / p.hpMax / 0.3);
        nextBeat = t + gap;
      }
      return gap > 0;
    },
    quiet,
    // 遊戲停止更新（切頁）時，持續聲不可卡住
    watchdog() { if (lastUpdate >= 0 && ctx.currentTime - lastUpdate > 0.25) quiet(); },
  };
}
