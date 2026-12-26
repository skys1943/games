// 持續聲：火雨、火牆與火浪、雷網與雷球、吞雷管蓄力、鐘罩蓄力、撕名漸強、屍群底噪、低血心跳。全部由遊戲狀態推動。
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ACTIVE = new Set(['wave', 'relic', 'door', 'enter', 'bossIntro', 'boss', 'take', 'taking', 'finale']);

/** 由遊戲狀態算出各持續聲的音量與音高；純函式，可在 Node 測。 */
export function bedLevels(g) {
  const p = g.player || { x: 0, z: 0 };
  const out = { fire: 0, arcs: 0, domehum: 0, tearing: 0, horde: 0, whine: 0 };
  const rate = { fire: 1, arcs: 1, domehum: 1, tearing: 1, horde: 1, whine: 1 };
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
  for (const w of g.waves || []) fire += 1.3 * Math.min(1, Math.max(0, w.dur - w.t) / 0.3) * near(w.x, w.z, 9);
  out.fire = 0.62 * (1 - Math.exp(-fire * 1.2));
  out.arcs = g.web?.length ? Math.min(0.2, 0.09 + g.web.length * 0.025) : 0;
  let orb = 0;
  for (const o of g.orbs || []) orb += Math.min(1, o.t / 0.15, Math.max(0, o.dur - o.t) / 0.4) * near(o.x, o.z, 8);
  if (orb > 0.01) { out.arcs = Math.max(out.arcs, 0.3 * (1 - Math.exp(-orb * 1.3))); rate.arcs = 1.3; }
  if (p.charge > 0) { // 吞雷管：越滿越尖，滿了就繃在最高處
    out.whine = 0.06 + 0.26 * p.charge ** 1.5;
    rate.whine = 0.7 + 1.5 * p.charge ** 1.3;
    out.arcs = Math.max(out.arcs, 0.22 * p.charge ** 2);
  }
  const b = g.boss;
  if (b?.copying > 0) { // 抄錄：筆越寫越急
    const k = clamp(b.copying, 0, 1);
    out.tearing = 0.12 + 0.3 * k;
    rate.tearing = 1.2 + 0.9 * k;
    out.whine = Math.max(out.whine, 0.05 + 0.16 * k);
    rate.whine = 0.6 + 0.8 * k;
  }
  // 名刃繞著你轉：一圈細細的鐵鳴
  const spin = (g.blades ?? []).filter((o) => o.state !== 'fly').length;
  if (spin) { out.whine = Math.max(out.whine, 0.05 + spin * 0.012); rate.whine = Math.max(rate.whine, 1.5); }
  if (g.tide?.on) { out.domehum = 0.3; rate.domehum = 0.5; }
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
  out.horde = g.phase === 'finale' ? 0.2 + Math.min(0.3, n * 0.01) : clamp((n - 10) * 0.008, 0, 0.2) + (g.room?.dark && g.phase === 'wave' ? 0.2 : 0);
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
  let lastUpdate = -1, nextBeat = 0, full = false;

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
      const charged = p?.charge >= 1;
      if (charged && !full) sfx.charged();
      full = charged;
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
