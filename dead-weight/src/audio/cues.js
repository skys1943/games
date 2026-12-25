// 手感提示：順勢窗口的「叮」、蓄力的持續聲與滿蓄的「鏘」。直接看遊戲狀態，不等事件。
const semi = (n) => 2 ** (n / 12);

/** 順勢每一層的音高（D、A、高八度 D），提示音與確認音共用，玩家可以跟著唱。 */
export const FLOW_NOTES = [0, 7, 12];
export const flowRate = (n) => semi(FLOW_NOTES[Math.max(1, Math.min(3, n)) - 1]);

// 尾端 → 蓄力聲：[音色, 音量, 起始速度, 滿蓄速度]
export const CHARGE = {
  bone: ['whirl', 0.5, 0.75, 1.5],
  spear: ['strain', 0.2, 0.75, 1.5],
  shield: ['hum', 0.24, 0.8, 1.34],
  archer: ['tension', 0.5, 0.5, 1.5],
  bloat: ['gurgle', 0.45, 0.65, 1.35],
  fire: ['flame', 0.85, 0.8, 1.7],
  butcher: ['growl', 0.34, 0.6, 1.1],
};

export function createCues(mix, sfx, loops) {
  let flowT = null, charge = 0, kind = null;

  function release() {
    if (kind) loops.set('charge:' + kind, 0, { down: 0.03 });
    kind = null;
    charge = 0;
  }

  return {
    update(g) {
      const p = g.player;
      const t = p.flowT ?? null;
      if (t !== null && flowT === null) sfx.ting((p.flow || 0) + 1);
      flowT = t;
      if (p.act !== 'charge') return release();
      const now = p.special in CHARGE ? p.special : 'bone';
      if (now !== kind) { release(); kind = now; }
      const c = p.charge || 0;
      const [sound, gain, from, to] = CHARGE[kind];
      // 滿蓄後稍微收一點，讓「鏘」後的短窗口聽得出來已經到頂
      loops.set('charge:' + kind, gain * (c >= 1 ? 0.75 : 0.35 + 0.65 * c), { sound, rate: from + (to - from) * c, up: 0.05, wet: 0.1 });
      if (c >= 1 && charge < 1) sfx.full(kind);
      charge = c;
    },
    quiet() { release(); flowT = null; },
  };
}
